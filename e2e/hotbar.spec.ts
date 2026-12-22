import { expect, test } from '@playwright/test'
import { saveVersion } from '../src/core/save'
import { emptyHotbar, enterTown, loadSave, selectPackItem, worldPoint, snapshotOf, noGear, starterSkills } from './support'

const townSpawn = { x: 11, y: 9 }

/** 站在野外的 1 級守爐衛，背包有 2 張回城卷軸、1 瓶 HP 藥水；第 6 格放回城卷軸、第 4 格放 HP 藥水。 */
const outsideSave = {
  version: saveVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 1, highestLevel: 1, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 60, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'field', x: 11, y: 2 },
  inventory: {
    gold: 0,
    pack: [
      { itemId: 'hp-potion', quantity: 1 },
      { itemId: 'return-scroll', quantity: 2 },
    ],
    ...noGear,
  },
  storage: [],
  learnedSkills: starterSkills,
  hotbar: emptyHotbar.map((_, slot) => (slot === 3 ? { kind: 'item', itemId: 'hp-potion' } : slot === 5 ? { kind: 'item', itemId: 'return-scroll' } : null)),
  companions: [],
  form: null,
  groundItems: [],
  visitedSettlements: ['ember-hearth'],
  bossRespawns: {},
  quests: {},
  casualMode: false,
  muted: false,
  rates: { exp: 1, gold: 1, drop: 1 },
}

const startOutside = (page: Parameters<typeof loadSave>[0]) => loadSave(page, outsideSave)

/** 站在城鎮出生點、背包只有一本戰意燃燒技能書的守爐衛（技能書的最低學習等級是 5 級）。 */
const bookSave = (level: number) => ({
  version: saveVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level, highestLevel: level, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 110, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'town', ...townSpawn },
  inventory: { gold: 0, pack: [{ itemId: 'book-battle-fervor', quantity: 1 }], ...noGear },
  storage: [],
  learnedSkills: starterSkills,
  hotbar: emptyHotbar,
  companions: [],
  form: null,
  groundItems: [],
  visitedSettlements: ['ember-hearth'],
  bossRespawns: {},
  quests: {},
  casualMode: false,
  muted: false,
  rates: { exp: 1, gold: 1, drop: 1 },
})

test('按數字鍵 6 使用回城卷軸：角色回到城鎮出生點，卷軸少一張，訊息欄提示', async ({ page }) => {
  await startOutside(page)
  expect(await snapshotOf(page)).toMatchObject({ mapId: 'field', player: await worldPoint(page, 'field', { x: 11, y: 2 }) })

  await page.keyboard.press('Digit6')

  await expect.poll(async () => snapshotOf(page)).toMatchObject({ mapId: 'town', player: await worldPoint(page, 'town', townSpawn) })
  const { inventory } = await snapshotOf(page)
  expect(inventory.pack.map(({ item, quantity }) => ({ id: item.id, quantity }))).toEqual([{ id: 'hp-potion', quantity: 1 }, { id: 'return-scroll', quantity: 1 }])
  await expect.poll(() => page.evaluate(() => window.__ember!.messages().slice(-3))).toEqual(['你使用了回城卷軸', '你回到了城鎮', '進入爐火鎮　·　安全區'])
})

test('按數字鍵 4 喝 HP 藥水：HP 增加、數量歸零後格子仍在，再按一次被拒並顯示原因', async ({ page }) => {
  await startOutside(page)

  await page.keyboard.press('Digit4')

  await expect.poll(async () => (await snapshotOf(page)).character?.hp).toBeGreaterThanOrEqual(110)
  expect((await snapshotOf(page)).hotbar[3]).toMatchObject({ kind: 'item', item: { id: 'hp-potion' }, quantity: 0 })

  // 核心事件要等場景下一幀才變成訊息；先等用藥的訊息出現再按第二次，否則被拒的訊息會排在它前面
  await expect.poll(() => page.evaluate(() => window.__ember!.messages().at(-1))).toContain('你使用了HP 藥水')

  await page.keyboard.press('Digit4')
  await expect.poll(() => page.evaluate(() => window.__ember!.messages().at(-1))).toBe('背包裡沒有這件道具')
})

test('沒有目標時按技能鍵：訊息欄顯示被拒原因，MP 不扣', async ({ page }) => {
  await enterTown(page)
  await expect(page.getByRole('log').getByText('Tab 背包')).toBeVisible()

  await page.keyboard.press('Digit1')

  await expect.poll(() => page.evaluate(() => window.__ember!.messages().at(-1))).toContain('射程內沒有目標')
  expect((await snapshotOf(page)).character?.mp).toBe(34)
})

test('新角色有預設快捷欄與起始配備：兩個起手技能在 1、2 格，HP 藥水、MP 藥水、回城卷軸在 4 到 6 格，綠色與勇氣藥水在 3、7 格', async ({ page }) => {
  await enterTown(page)

  const { hotbar, inventory } = await snapshotOf(page)
  expect(hotbar.map(slot => (slot?.kind === 'skill' ? slot.skill.name : slot?.kind === 'item' ? `${slot.item.name}×${slot.quantity}` : null))).toEqual([
    '烈焰重擊',
    '灰燼護體',
    '綠色藥水×3',
    'HP 藥水×2',
    'MP 藥水×1',
    '回城卷軸×1',
    '勇氣藥水×3',
    ...emptyHotbar.slice(7),
  ])
  expect(inventory.equipment.ring?.[0]?.id).toBe('hearth-ring')
  expect(inventory.pack.map(({ item }) => item.id)).toEqual(['hp-potion', 'hearth-cake', 'mp-potion', 'return-scroll', 'ember-waymark', 'green-potion', 'courage-potion'])
})

test('從背包視窗把藥水設到快捷欄第 7 格，再從技能視窗把技能設到第 8 格', async ({ page }) => {
  await enterTown(page)

  await page.keyboard.press('Tab')
  const bag = page.getByRole('dialog', { name: '背包' })
  await selectPackItem(page, 'HP 藥水')
  await bag.getByLabel('HP 藥水要設到的快捷欄格').selectOption({ value: '6' })
  await bag.getByRole('button', { name: '把HP 藥水設到快捷欄' }).click()
  await expect(bag.getByRole('status')).toHaveText('已把HP 藥水設到快捷欄第 7 格')
  expect((await snapshotOf(page)).hotbar[6]).toMatchObject({ kind: 'item', item: { id: 'hp-potion' } })

  await page.keyboard.press('KeyK')
  const skills = page.getByRole('dialog', { name: '技能' })
  await expect(skills.getByTestId('skill-item')).toHaveText([/烈焰重擊/, /灰燼護體/])
  await skills.getByRole('button', { name: '灰燼護體' }).click()
  await skills.getByLabel('灰燼護體要設到的快捷欄格').selectOption({ value: '7' })
  await skills.getByRole('button', { name: '把灰燼護體設到快捷欄' }).click()
  await expect(skills.getByRole('status')).toHaveText('已把灰燼護體設到快捷欄第 8 格')
  expect((await snapshotOf(page)).hotbar[7]).toMatchObject({ kind: 'skill', skill: { id: 'ash-ward' } })
})

test('技能視窗分已學與未學：未學的灰顯，列出最低學習等級、目前能不能學與技能書的來源', async ({ page }) => {
  await enterTown(page)

  await page.keyboard.press('KeyK')
  const skills = page.getByRole('dialog', { name: '技能' })

  await expect(skills.getByTestId('skill-item')).toHaveText([/烈焰重擊/, /灰燼護體/])
  await skills.getByRole('button', { name: '未學' }).click()
  const locked = skills.getByTestId('locked-skill-item')
  await expect(locked).toHaveText([/巨力術/, /戰意燃燒/, /岩膚術/, /祝刃術/, /引火/, /爐震/, /爐壁/, /回燼反擊/])
  await skills.getByRole('button', { name: '戰意燃燒' }).click()
  await expect(skills).toContainText('最低 5 級')
  await expect(locked.nth(1)).toContainText('等級不足')
  await expect(skills).toContainText('技能書　商人販售')
  await skills.getByRole('button', { name: '引火' }).click()
  await expect(skills).toContainText('技能書　商人販售')
  await skills.getByRole('button', { name: '爐震' }).click()
  await expect(skills).toContainText('技能書　怪物掉落')
  await expect(skills.getByRole('button', { name: /設到快捷欄/ })).toHaveCount(0)
  await skills.getByRole('button', { name: '被動' }).click()
  const passives = skills.getByTestId('locked-passive-item')
  await expect(passives).toHaveCount(1)
  await expect(passives).toContainText('殘燼不熄')
  await expect(skills).toContainText('被動・常駐')
  await expect(skills).toContainText('最低 35 級')
  await expect(passives).toContainText('等級不足')
  await expect(skills.getByRole('button', { name: /設到快捷欄/ })).toHaveCount(0)
  await expect(skills.getByTestId('passive-item')).toHaveCount(0)
})

test('學會被動技能後出現在被動區：說明俱在、沒有設到快捷欄的按鈕，也不在未學區', async ({ page }) => {
  await loadSave(page, { ...bookSave(35), learnedSkills: [...starterSkills, 'undying-ember'] })

  await page.keyboard.press('KeyK')
  const skills = page.getByRole('dialog', { name: '技能' })

  await expect(skills.getByTestId('skill-item')).toHaveText([/烈焰重擊/, /灰燼護體/])
  await skills.getByRole('button', { name: '未學' }).click()
  await expect(skills.getByTestId('locked-skill-item')).toHaveCount(8)
  await skills.getByRole('button', { name: '被動' }).click()
  await expect(skills.getByTestId('passive-item')).toHaveText([/殘燼不熄.*常駐/])
  await expect(skills).toContainText('HP 低於四成時')
  await expect(skills).toContainText('已學會，常駐生效')
  await expect(skills.getByRole('button', { name: /設到快捷欄/ })).toHaveCount(0)
  await expect(skills.getByTestId('locked-passive-item')).toHaveCount(0)
})

test('技能書等級不足：背包顯示「等級不足」，按使用被拒、書還在', async ({ page }) => {
  await loadSave(page, bookSave(4))

  await page.keyboard.press('Tab')
  const bag = page.getByRole('dialog', { name: '背包' })
  await selectPackItem(page, '技能書：戰意燃燒')
  await expect(bag.getByTestId('learn-status')).toHaveText('等級不足（戰意燃燒，最低 5 級）')
  await bag.getByRole('button', { name: '使用技能書：戰意燃燒' }).click()

  await expect(bag.getByRole('status')).toHaveText('等級不足，還不能使用這件道具')
  expect((await snapshotOf(page)).inventory.pack.map(({ item }) => item.id)).toEqual(['book-battle-fervor'])
  expect((await snapshotOf(page)).skills.map(skill => skill.id)).toEqual(['flame-strike', 'ash-ward'])
})

test('等級夠了用技能書學會戰意燃燒：訊息欄提示、書消耗、技能移到已學區，設到第 3 格後按數字鍵 3 使用', async ({ page }) => {
  await loadSave(page, bookSave(5))
  const before = (await snapshotOf(page)).character
  if (!before) throw new Error('應該已建角')

  await page.keyboard.press('Tab')
  const bag = page.getByRole('dialog', { name: '背包' })
  await selectPackItem(page, '技能書：戰意燃燒')
  await expect(bag.getByTestId('learn-status')).toHaveText('可學（戰意燃燒，最低 5 級）')
  await bag.getByRole('button', { name: '使用技能書：戰意燃燒' }).click()

  await expect.poll(() => page.evaluate(() => window.__ember!.messages().slice(-2))).toEqual(['你使用了技能書：戰意燃燒', '你學會了戰意燃燒'])
  const learned = await snapshotOf(page)
  expect(learned.skills.map(skill => skill.id)).toEqual(['flame-strike', 'ash-ward', 'battle-fervor'])
  expect(learned.inventory.pack).toEqual([])
  await page.keyboard.press('Tab')

  await page.keyboard.press('KeyK')
  const skills = page.getByRole('dialog', { name: '技能' })
  await expect(skills.getByTestId('skill-item')).toHaveText([/烈焰重擊/, /灰燼護體/, /戰意燃燒/])
  await skills.getByRole('button', { name: '未學' }).click()
  await expect(skills.getByTestId('locked-skill-item')).toHaveText([/巨力術/, /岩膚術/, /祝刃術/, /引火/, /爐震/, /爐壁/, /回燼反擊/])
  await skills.getByRole('button', { name: '被動' }).click()
  await expect(skills.getByTestId('locked-passive-item')).toHaveText([/殘燼不熄/])
  await skills.getByRole('button', { name: '已學' }).click()
  await skills.getByRole('button', { name: '戰意燃燒' }).click()
  await skills.getByLabel('戰意燃燒要設到的快捷欄格').selectOption({ value: '2' })
  await skills.getByRole('button', { name: '把戰意燃燒設到快捷欄' }).click()
  await expect(skills.getByRole('status')).toHaveText('已把戰意燃燒設到快捷欄第 3 格')
  await page.keyboard.press('KeyK')

  await page.keyboard.press('Digit3')
  await expect.poll(async () => (await snapshotOf(page)).buffs.map(buff => buff.skillId)).toEqual(['battle-fervor'])
  expect((await snapshotOf(page)).character?.derived.meleeDamage).toBeGreaterThan(before.derived.meleeDamage)
})

test('背包視窗的「使用」鈕喝 MP 藥水', async ({ page }) => {
  await enterTown(page)

  await page.keyboard.press('Tab')
  await selectPackItem(page, 'MP 藥水')
  await page.getByRole('dialog', { name: '背包' }).getByRole('button', { name: '使用MP 藥水' }).click()
  await expect.poll(async () => (await snapshotOf(page)).inventory.pack.map(({ item }) => item.id)).toEqual(['hp-potion', 'hearth-cake', 'return-scroll', 'ember-waymark', 'green-potion', 'courage-potion'])
})
