import { expect, test, type Page } from '@playwright/test'
import { continentLayoutVersion, dungeonLayoutVersion, mineLayoutVersion, saveVersion, sluiceLayoutVersion, templeLayoutVersion, towerLayoutVersion } from '../src/core/save'
import { nextTo } from '../src/core/test-places'
import { enterSelectedCharacter, clickTile, emptyHotbar, noGear, snapshotOf, starterSkills } from './support'

const storageKey = 'ember-realm:adventure'

const characterOf = (overrides: Record<string, unknown> = {}) => ({
  name: '阿水',
  classId: 'warden',
  level: 11,
  highestLevel: 11,
  exp: 5000,
  unspentPoints: 0,
  essenceUsed: 0,
  hp: 1,
  mp: 40,
  attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 },
  satiety: 1000,
  reputation: 0,
  recoveryRecords: [],
  nextRecordId: 1,
  ...overrides,
})

const saveOf = (player: { mapId: string; x: number; y: number }, character: Record<string, unknown>, gold = 5000) => ({
  version: saveVersion,
  continentLayoutVersion,
  dungeonLayoutVersion,
  mineLayoutVersion,
  templeLayoutVersion,
  sluiceLayoutVersion,
  towerLayoutVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character,
  player,
  inventory: { gold, pack: [], ...noGear },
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

async function load(page: Page, data: unknown) {
  await page.goto('/')
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify(data)] as const)
  await page.reload()
  await enterSelectedCharacter(page)
  await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
}

const messagesOf = (page: Page) => page.evaluate(() => window.__ember!.messages())
/** 點 NPC 所在的格子（NPC 站著不動，位置取自核心快照）。 */
async function clickNpc(page: Page, id: string) {
  const npc = (await snapshotOf(page)).npcs.find(other => other.id === id)
  if (!npc) throw new Error(`城鎮沒有 NPC ${id}`)
  await clickTile(page, npc)
}

const townPriest = { mapId: 'town', x: 13, y: 7 }

test('在地城（危險區）倒下：訊息帶區域分級與經驗損失，回城重生；找祭司花金幣復原經驗', async ({ page }) => {
  await load(page, saveOf(nextTo('dungeon', 'shield-skeleton'), characterOf(), 50_000))
  await expect.poll(async () => (await snapshotOf(page)).mapId, { timeout: 30_000 }).toBe('town')
  const died = await snapshotOf(page)
  expect(died.character).toMatchObject({ level: 11, exp: 5000 - 2794, recoveryRecords: [{ expLost: 2794, level: 11 }] })
  expect(await messagesOf(page)).toContain('你倒下了（危險區），在城鎮重生')
  expect(await messagesOf(page)).toContain('飽食度減少 100 點')
  await expect(page.getByRole('region', { name: '冒險狀態' }).getByText('飽食 90%')).toBeVisible()

  await clickNpc(page, 'priest')
  const priest = page.getByRole('dialog', { name: '祭司' })
  await expect(priest).toBeVisible()
  const row = priest.getByTestId('recovery-record')
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('損失 2794 點經驗')

  await row.getByRole('button', { name: '復原 2794 點經驗' }).click()

  await expect(priest.getByTestId('recovery-record')).toHaveCount(0)
  const after = await snapshotOf(page)
  expect(after.character).toMatchObject({ exp: 5000, recoveryRecords: [], satiety: 900 })
  expect(after.inventory.gold).toBe(50_000 - 17_323)
  expect((await messagesOf(page)).some(line => line.startsWith('祭司為你復原了 2794 點經驗'))).toBe(true)
})

test('惡名：祭司視窗顯示聲望與價格，贖罪每次補 100 並扣金幣；補到平凡上緣後按鈕停用', async ({ page }) => {
  await load(page, saveOf(townPriest, characterOf({ hp: 100, exp: 100, reputation: -150, level: 3, highestLevel: 3 }), 5000))
  await clickNpc(page, 'priest')
  const priest = page.getByRole('dialog', { name: '祭司' })
  await expect(priest.getByTestId('atone-reputation')).toHaveText('聲望 -150（惡名）')
  await expect(priest.getByTestId('atone-offer')).toContainText('170 金幣')

  await priest.getByRole('button', { name: '付 170 金幣贖罪' }).click()
  await expect(priest.getByTestId('atone-reputation')).toHaveText('聲望 -50（惡名）')
  await priest.getByRole('button', { name: '付 170 金幣贖罪' }).click()
  await expect(priest.getByTestId('atone-reputation')).toHaveText('聲望 50（平凡）')
  expect((await snapshotOf(page)).inventory.gold).toBe(5000 - 170 * 2)

  for (let i = 0; i < 5; i++) await priest.getByRole('button', { name: /贖罪$/ }).click()
  await expect(priest.getByTestId('atone-reputation')).toHaveText('聲望 500（平凡）')
  await expect(priest.getByRole('button', { name: '贖罪' })).toBeDisabled()
  await expect(priest.getByTestId('atone-note')).toContainText('上緣')
})

test('角色視窗顯示聲望與級名；商人對惡名收較高的價，受敬重則較低', async ({ page }) => {
  await load(page, saveOf({ mapId: 'town', x: 10, y: 9 }, characterOf({ hp: 150, reputation: -1 })))
  await page.keyboard.press('KeyC')
  await expect(page.getByTestId('info-reputation')).toHaveText('-1（惡名）')
  await page.keyboard.press('KeyC')

  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await expect(shop.getByTestId('stock-item').first()).toHaveText('36')
})

test('受敬重的商店價格較低', async ({ page }) => {
  await load(page, saveOf({ mapId: 'town', x: 10, y: 9 }, characterOf({ hp: 150, reputation: 600 })))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await expect(shop.getByTestId('stock-item').first()).toHaveText('27')
})

test('溫馴生物：明確點它才攻擊，擊殺後聲望大幅下降成惡名', async ({ page }) => {
  await load(page, saveOf({ mapId: 'field', x: 58, y: 6 }, characterOf({ hp: 150, level: 20, highestLevel: 20, exp: 0 })))
  const fawn = (await snapshotOf(page)).monsters.find(monster => monster.tame)
  expect(fawn).toBeDefined()
  expect(fawn).toMatchObject({ mode: 'idle' })

  const { reputation } = (await snapshotOf(page)).character!
  expect(reputation).toBe(0)
  const point = await page.evaluate(([x, y]) => window.__ember!.clientPointOf({ x: x!, y: y! }), [fawn!.x, fawn!.y])
  await page.mouse.click(point.x, point.y)

  await expect.poll(async () => (await snapshotOf(page)).character?.reputation, { timeout: 30_000 }).toBe(-300)
  expect((await snapshotOf(page)).character?.reputationTier).toBe('infamous')
})
