import { expect, test } from '@playwright/test'
import { nextTo } from '../src/core/test-places'
import { saveVersion, continentLayoutVersion } from '../src/core/save'
import { enterSelectedCharacter, selectPackItem, clickGroundItem, clickTile, defeatNearestMonster, emptyHotbar, enterField, noGear, snapshotOf, starterSkills } from './support'

test('擊殺甲蟲後灰燼甲殼與金幣自動入袋，丟到地上的甲殼仍可點擊撿起', async ({ page }) => {
  await enterField(page)
  const initialWeight = (await snapshotOf(page)).inventory.weight
  await page.evaluate(() => window.__ember!.forceRandom(0.5))
  await defeatNearestMonster(page)
  // 素材在命中與入袋演出結束後才可操作。
  await expect.poll(() => page.evaluate(() => window.__ember!.messages())).toContain('灰燼甲殼 自動收進背包')
  const { inventory, groundItems } = await snapshotOf(page)
  expect(groundItems).toHaveLength(0)
  expect(inventory.pack.find(entry => entry.item.id === 'ash-shell')?.quantity).toBe(1)
  expect(inventory.weight).toBeCloseTo(initialWeight + 0.5)
  expect(inventory.pack.map(entry => entry.item.id)).toEqual(['hp-potion', 'hearth-cake', 'mp-potion', 'return-scroll', 'ember-waymark', 'green-potion', 'courage-potion', 'ash-shell'])
  expect(inventory.gold).toBeGreaterThan(0)
  const messages = await page.evaluate(() => window.__ember!.messages())
  expect(messages).toContain(`金幣 ×${inventory.gold} 自動收進背包`)

  await page.keyboard.press('Tab')
  await selectPackItem(page, '灰燼甲殼')
  await expect(page.getByTestId('inventory-gold')).toHaveText(String(inventory.gold))
  await expect(page.getByTestId('inventory-weight')).toContainText('18.1 / 596')
  await page.getByRole('button', { name: '丟棄灰燼甲殼' }).click()
  await page.getByRole('button', { name: '確認丟棄' }).click()
  await page.keyboard.press('Tab')
  const shell = (await snapshotOf(page)).groundItems.find(item => item.loot.kind === 'item' && item.loot.itemId === 'ash-shell')
  if (!shell) throw new Error('丟棄的甲殼沒有落地')
  await clickGroundItem(page, shell.id)
  await expect.poll(async () => (await snapshotOf(page)).groundItems).toHaveLength(0)
  expect((await snapshotOf(page)).inventory.pack).toEqual(inventory.pack.map(({ item, quantity }) => expect.objectContaining({ item, quantity })))
  await expect.poll(() => page.evaluate(() => window.__ember!.messages())).toContain('你撿起了灰燼甲殼')
})

/** 30 級守爐衛滿血（可扛住附近的巡邏怪）持餘燼長劍站在灰燼巢母旁（巢母是近野外首領），掉寶倍率拉到最高：巢母的兩件史詩各約 90% 掉出。 */
const bossSave = {
  version: saveVersion,
  continentLayoutVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 30, highestLevel: 30, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 400, mp: 40, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: nextTo('field', 'ash-broodmother'),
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
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), ['ember-realm:adventure', JSON.stringify(bossSave)] as const)
  await page.reload()
  await enterSelectedCharacter(page)
  await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
  await expect.poll(() => page.evaluate(() => window.__ember!.audio().loaded)).toBe(true)
  await page.evaluate(() => window.__ember!.forceRandom(0.01))
  const boss = (await snapshotOf(page)).monsters.find(monster => monster.name === '灰燼巢母')
  if (!boss) throw new Error('野外沒有灰燼巢母')

  const meter = page.getByRole('meter', { name: '灰燼巢母' })
  await expect(meter).toBeVisible()
  await clickTile(page, boss)

  await expect.poll(async () => (await snapshotOf(page)).monsters.some(monster => monster.name === '灰燼巢母'), { timeout: 60_000 }).toBe(false)
  await expect.poll(() => page.evaluate(() => window.__ember!.messages().some(text => text.startsWith('★★【史詩掉寶】')))).toBe(true)
  await expect(meter).toBeHidden()
  const epics = (await snapshotOf(page)).inventory.pack.flatMap(({ item }) => item.rarity === 'epic' ? [item.name] : [])
  expect(epics.length).toBeGreaterThan(0)
  const messages = await page.evaluate(() => window.__ember!.messages())
  expect(messages.some(text => epics.some(name => text === `★★【史詩掉寶】${name} 自動收進背包★★`))).toBe(true)
  await expect.poll(async () => (await page.evaluate(() => window.__ember!.hud())).floats).toContain(`★ ${epics[0]} ★`)
  expect((await page.evaluate(() => window.__ember!.audio())).cues['epic-drop']).toBe(epics.length)
})
