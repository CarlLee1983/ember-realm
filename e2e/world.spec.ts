import { expect, test, type Page } from '@playwright/test'
import { saveVersion } from '../src/core/save'
import { clickTile, emptyHotbar, enterField, enterTown, fieldNorthGate, fieldSouthGate, openGame, snapshotOf, townGate, walkThroughPortal, noGear, starterSkills } from './support'

const storageKey = 'ember-realm:save'

/** 站在野外南端、離地城入口一步的 1 級劍士；最近的主動怪離這裡 6 格以上，視野碰不到。 */
const nearDungeonSave = {
  version: saveVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 1, highestLevel: 1, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 110, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'field', x: 11, y: 54 },
  inventory: { gold: 0, pack: [], ...noGear },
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
}

test('從城鎮走出城門進入野外：快照的地圖換成野外、畫面重畫、怪物換成野外的、訊息欄提示；再走回北端的切換點回到城鎮', async ({ page }) => {
  await enterTown(page)
  const town = await snapshotOf(page)
  expect(town).toMatchObject({ mapId: 'town', monsters: [] })
  expect(town.npcs).toHaveLength(6)

  await walkThroughPortal(page, townGate, 'field')

  const field = await snapshotOf(page)
  expect(field.player).toMatchObject({ x: 11, y: 1, destination: null, target: null })
  expect(field.npcs).toEqual([])
  expect(field.monsters.slice(0, 5).map(monster => monster.kind)).toEqual(Array.from({ length: 5 }, () => 'ash-beetle'))
  expect((await page.evaluate(() => window.__ember!.messages())).slice(-2)).toEqual(['進入野外', '進入近野外（1 到 5 級）'])

  await walkThroughPortal(page, fieldNorthGate, 'town')

  const back = await snapshotOf(page)
  expect(back).toMatchObject({ monsters: [], player: { x: 11, y: 18 } })
  expect(back.npcs).toHaveLength(6)
  expect(await page.evaluate(() => window.__ember!.messages().at(-1))).toBe('進入城鎮')
})

test('野外的怪物被打倒後，過了重生時間在原處回來（同一個 id、滿 HP）', async ({ page }) => {
  test.setTimeout(120_000)
  await enterField(page)
  const first = (await snapshotOf(page)).monsters[0]
  if (!first) throw new Error('場上沒有怪物')
  const { id, x, y } = first

  await clickTile(page, first)
  await expect.poll(async () => (await snapshotOf(page)).monsters.some(monster => monster.id === id), { timeout: 30_000 }).toBe(false)

  await expect.poll(async () => (await snapshotOf(page)).monsters.find(monster => monster.id === id), { timeout: 60_000 }).toMatchObject({ x, y, hp: 30, mode: 'idle' })
})

test.describe('地城入口', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify(nearDungeonSave)] as const)
    await page.reload()
    await openGame(page)
    await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
  })

  test('走進野外最南端的切換點到達地城：一般怪物都是主動怪、最南端有被動的首領，腳下有紅圈的主動怪外觀由快照的 behaviour 決定', async ({ page }) => {
    await walkThroughPortal(page, fieldSouthGate, 'dungeon')

    const dungeon = await snapshotOf(page)
    expect(dungeon.player).toMatchObject({ x: 11, y: 1 })
    expect(new Set(dungeon.monsters.map(monster => monster.kind))).toEqual(new Set(['magma-imp', 'slag-bat', 'slag-golem', 'forge-colossus']))
    expect(dungeon.monsters.filter(monster => monster.kind !== 'forge-colossus').every(monster => monster.behaviour === 'aggressive')).toBe(true)
    expect(dungeon.monsters.find(monster => monster.kind === 'forge-colossus')).toMatchObject({ x: 21, y: 31, behaviour: 'passive', boss: true })
    expect((await page.evaluate(() => window.__ember!.messages())).slice(-2)).toEqual(['進入地城', '進入地城（10 到 15 級）'])
  })
})

test.describe('地城南端出口與第二據點餘燼渡', () => {
  const startAt = async (page: Page, player: { mapId: string; x: number; y: number }) => {
    await page.goto('/')
    await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify({ ...nearDungeonSave, player })] as const)
    await page.reload()
    await openGame(page)
    await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
  }

  test('走進地城南端的切換點到達餘燼渡：每個必備 NPC 都在、沒有怪物、到訪清單多一筆', async ({ page }) => {
    await startAt(page, { mapId: 'dungeon', x: 11, y: 38 })

    await walkThroughPortal(page, { x: 11, y: 39 }, 'ferry')
    const ferry = await snapshotOf(page)
    expect(ferry.player).toMatchObject({ x: 11, y: 1 })
    expect(new Set(ferry.npcs.map(npc => npc.role))).toEqual(new Set(['merchant', 'storekeeper', 'teleporter', 'priest', 'recruiter', 'quest-giver', 'guard']))
    expect(ferry.monsters).toEqual([])
    expect(ferry.settlements.map(({ id, visited, here }) => ({ id, visited, here }))).toEqual([
      { id: 'ember-hearth', visited: true, here: false },
      { id: 'ember-ferry', visited: true, here: true },
      { id: 'ashen-keep', visited: false, here: false },
    ])
    await expect.poll(() => page.evaluate(() => window.__ember!.messages())).toContain('發現據點：餘燼渡')
  })

  test('從餘燼渡南端的切換點走進鏽蝕荒原：怪物是第四區的、首領在最南端離大路一段的空地', async ({ page }) => {
    await startAt(page, { mapId: 'ferry', x: 11, y: 22 })

    await walkThroughPortal(page, { x: 11, y: 23 }, 'wastes')
    const wastes = await snapshotOf(page)
    expect(wastes.player).toMatchObject({ x: 11, y: 1 })
    expect(new Set(wastes.monsters.map(monster => monster.kind))).toEqual(new Set(['rust-claw', 'soot-bat', 'rust-jerboa', 'ruin-golem', 'rust-crown-lord']))
    expect(wastes.monsters.find(monster => monster.kind === 'rust-crown-lord')).toMatchObject({ x: 3, y: 50, behaviour: 'passive', boss: true })
  })
})
