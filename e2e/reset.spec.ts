import { expect, test, type Page } from '@playwright/test'
import { saveVersion, continentLayoutVersion } from '../src/core/save'
import { enterSelectedCharacter, selectPackItem, emptyHotbar, snapshotOf, noGear, starterSkills, fieldEntrance } from './support'

const storageKey = 'ember-realm:adventure'

/** 31 級、到過 33 級（升級池 4 點）、用過 1 顆餘燼精華（精華池 1 點）、背包有一個屬性重置道具的守爐衛；快捷欄第 1 格放著重置道具。 */
const veteran = {
  version: saveVersion,
  continentLayoutVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 31, highestLevel: 33, exp: 0, unspentPoints: 0, essenceUsed: 1, hp: 110, mp: 34, attributes: { str: 20, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'field', ...fieldEntrance },
  inventory: { gold: 0, pack: [{ itemId: 'attribute-reset', quantity: 1 }], ...noGear },
  storage: [],
  learnedSkills: starterSkills,
  hotbar: [{ kind: 'item', itemId: 'attribute-reset' }, ...emptyHotbar.slice(1)],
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

async function startVeteran(page: Page) {
  await page.goto('/')
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify(veteran)] as const)
  await page.reload()
  await enterSelectedCharacter(page)
  await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
}

const resetDialog = (page: Page) => page.getByRole('dialog', { name: '重置屬性' })

test('背包使用重置道具先開配點彈出層，三池剩餘量照最高等級與已用精華計算；取消不消耗道具', async ({ page }) => {
  await startVeteran(page)
  await page.keyboard.press('Tab')
  await selectPackItem(page, '屬性重置道具')

  await page.getByRole('button', { name: '使用屬性重置道具' }).click()

  await expect(resetDialog(page)).toBeVisible()
  await expect(page.getByTestId('reset-creation-remaining')).toHaveText('12')
  await expect(page.getByTestId('reset-level-remaining')).toHaveText('4')
  await expect(page.getByTestId('reset-essence-remaining')).toHaveText('1')
  await expect(page.getByTestId('reset-attribute-str')).toHaveText('10')
  await expect(page.getByRole('button', { name: '確認重置屬性' })).toBeDisabled()

  await page.getByRole('button', { name: '取消重置' }).click()

  await expect(resetDialog(page)).toBeHidden()
  expect(await snapshotOf(page)).toMatchObject({ character: { attributes: { str: 20 }, unspentPoints: 0 }, inventory: { pack: [{ quantity: 1 }] } })
})

test('按快捷欄數字鍵使用重置道具也開彈出層；分配完按確認才重置，屬性＝基礎＋新分配，已用精華不變', async ({ page }) => {
  await startVeteran(page)

  await page.keyboard.press('Digit1')
  await expect(resetDialog(page)).toBeVisible()
  for (let i = 0; i < 12; i++) await page.getByRole('button', { name: i < 8 ? '增加力量的建角點' : '增加體質的建角點' }).click()
  await expect(page.getByRole('button', { name: '增加力量的建角點' })).toBeDisabled()
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '增加智力的其餘點' }).click()
  await expect(page.getByTestId('reset-creation-remaining')).toHaveText('0')
  await expect(page.getByTestId('reset-level-remaining')).toHaveText('1')
  await expect(page.getByTestId('reset-essence-remaining')).toHaveText('1')
  await expect(page.getByTestId('reset-attribute-str')).toHaveText('18')
  expect((await snapshotOf(page)).character).toMatchObject({ attributes: { str: 20 } })

  await page.getByRole('button', { name: '確認重置屬性' }).click()

  await expect(resetDialog(page)).toBeHidden()
  expect(await snapshotOf(page)).toMatchObject({
    character: { attributes: { str: 18, dex: 8, con: 14, int: 9, spi: 6 }, unspentPoints: 2, essenceUsed: 1 },
    inventory: { pack: [] },
  })
})

test('重置彈出層比照建角畫面：十八項衍生數值隨分配預覽，每項屬性標出距下一個門檻還差幾點', async ({ page }) => {
  await startVeteran(page)
  await page.keyboard.press('Digit1')
  await expect(resetDialog(page).locator('[data-testid^="reset-stat-"]')).toHaveCount(18)
  await expect(page.getByTestId('reset-stat-meleeDamage')).toHaveText('14')
  await expect(page.getByTestId('reset-stat-hpMax')).toHaveText('410')
  await expect(page.getByTestId('reset-threshold-str')).toHaveText('再 2 點：負重上限')
  await expect(page.getByTestId('reset-threshold-con')).toHaveText('再 2 點：防禦、HP 回復、負重上限')

  for (let i = 0; i < 8; i++) await page.getByRole('button', { name: '增加力量的建角點' }).click()
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: '增加體質的建角點' }).click()

  await expect(page.getByTestId('reset-stat-meleeDamage')).toHaveText('17')
  await expect(page.getByTestId('reset-stat-meleeHit')).toHaveText('53')
  await expect(page.getByTestId('reset-stat-carryCapacity')).toHaveText('620')
  await expect(page.getByTestId('reset-threshold-str')).toHaveText('再 2 點：近戰傷害、近戰命中、負重上限')
  await expect(page.getByTestId('reset-threshold-con')).toHaveText('再 2 點：HP 上限、負重上限')
  expect((await snapshotOf(page)).character).toMatchObject({ derived: { meleeDamage: 18 } })
})

test('按右上角的關閉也不送指令：屬性與重置道具都不變', async ({ page }) => {
  await startVeteran(page)
  await page.keyboard.press('Digit1')
  for (let i = 0; i < 8; i++) await page.getByRole('button', { name: '增加力量的建角點' }).click()

  await resetDialog(page).getByRole('button', { name: '關閉' }).click()

  await expect(resetDialog(page)).toBeHidden()
  expect(await snapshotOf(page)).toMatchObject({ character: { attributes: { str: 20 }, reputation: 0, recoveryRecords: [], nextRecordId: 1 }, inventory: { pack: [{ item: { id: 'attribute-reset' }, quantity: 1 }] } })
})
