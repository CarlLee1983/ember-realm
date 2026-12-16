import { expect, test } from '@playwright/test'
import { saveVersion } from '../src/core/save'
import { clickGroundItem, clickTile, defeatNearestMonster, emptyHotbar, enterField, noGear, openGame, snapshotOf, starterSkills } from './support'

test('擊殺甲蟲後撿起掉落的灰燼甲殼與金幣：訊息欄、背包視窗與金幣都反映出來', async ({ page }) => {
  await enterField(page)
  await defeatNearestMonster(page)

  const { groundItems } = await snapshotOf(page)
  const shell = groundItems.find(item => item.loot.kind === 'item' && item.loot.itemId === 'ash-shell')
  const coins = groundItems.find(item => item.loot.kind === 'gold')
  if (!shell || coins?.loot.kind !== 'gold') throw new Error('甲蟲必掉灰燼甲殼與金幣')

  await clickGroundItem(page, shell.id)
  await expect.poll(async () => (await snapshotOf(page)).inventory.pack.map(entry => entry.item.id), { timeout: 15_000 }).toEqual(['hp-potion', 'hearth-cake', 'mp-potion', 'return-scroll', 'ember-waymark', 'ash-shell'])
  await clickGroundItem(page, coins.id)
  await expect.poll(async () => (await snapshotOf(page)).inventory.gold, { timeout: 15_000 }).toBe(coins.loot.amount)

  const after = await snapshotOf(page)
  expect(after.groundItems.some(item => item.id === shell.id || item.id === coins.id)).toBe(false)
  const messages = await page.evaluate(() => window.__ember!.messages())
  expect(messages).toContain('你撿起了灰燼甲殼')
  expect(messages).toContain(`你撿起了金幣 ×${coins.loot.amount}`)

  await page.keyboard.press('KeyI')
  const inventory = page.getByRole('dialog', { name: '背包' })
  await expect(inventory.getByTestId('pack-item').filter({ hasText: '灰燼甲殼' })).toHaveCount(1)
  await expect(page.getByTestId('inventory-gold')).toHaveText(String(coins.loot.amount))
  await expect(page.getByTestId('inventory-weight')).toHaveText('8.1 / 90（9.0%）')
})

/** 30 級劍士持餘燼長劍站在灰燼巢母旁（巢母在野外 (22, 26)），掉寶倍率拉到最高：巢母的兩件史詩各約 90% 掉出。 */
const bossSave = {
  version: saveVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 30, highestLevel: 30, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 130, mp: 40, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'field', x: 22, y: 25 },
  inventory: { gold: 0, pack: [], ...noGear, equipment: { ...noGear.equipment, weapon: [{ itemId: 'cinder-blade', enhancement: 0 }], body: [{ itemId: 'leather-vest', enhancement: 0 }] } },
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
  rates: { exp: 1, gold: 1, drop: 50 },
}

// 亂數固定為 0.01：低於任何掉寶條目的機率，所以首領的史詩確定掉出。
test('擊倒首領掉出史詩：訊息欄用史詩層級的醒目訊息、角色旁浮出標示、播史詩音效', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), ['ember-realm:save', JSON.stringify(bossSave)] as const)
  await page.reload()
  await openGame(page)
  await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
  await expect.poll(() => page.evaluate(() => window.__ember!.audio().loaded)).toBe(true)
  await page.evaluate(() => window.__ember!.forceRandom(0.01))
  const boss = (await snapshotOf(page)).monsters.find(monster => monster.name === '灰燼巢母')
  if (!boss) throw new Error('野外沒有灰燼巢母')

  await clickTile(page, boss)

  await expect.poll(async () => (await snapshotOf(page)).monsters.some(monster => monster.name === '灰燼巢母'), { timeout: 60_000 }).toBe(false)
  const epics = (await snapshotOf(page)).groundItems.flatMap(item => (item.loot.kind === 'item' && item.loot.rarity === 'epic' ? [item.loot.name] : []))
  expect(epics.length).toBeGreaterThan(0)
  const messages = await page.evaluate(() => window.__ember!.messages())
  expect(messages.some(text => epics.some(name => text === `★★【史詩掉寶】${name}掉在地上了！★★`))).toBe(true)
  await expect.poll(async () => (await page.evaluate(() => window.__ember!.hud())).floats).toContain(`★ ${epics[0]} ★`)
  expect((await page.evaluate(() => window.__ember!.audio())).cues['epic-drop']).toBe(epics.length)
})
