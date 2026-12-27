import { expect, test, type Page } from '@playwright/test'
import { continentLayoutVersion, dungeonLayoutVersion, mineLayoutVersion, saveVersion, sluiceLayoutVersion, templeLayoutVersion, towerLayoutVersion } from '../src/core/save'
import { landing, spawnOf } from '../src/core/test-places'
import { loadSave, worldPoint, clickTile, emptyHotbar, enterField, enterTown, fieldNorthGate, fieldSouthGate, enterSelectedCharacter, snapshotOf, townGate, walkTo, walkThroughPortal, noGear, starterSkills, fieldEntrance } from './support'
import { monsterKinds } from '../src/data/monsters'
import { world } from '../src/data/world'

/** 戶外共用一張實體地圖，只統計玩家所在區域的 NPC 與怪物。 */
async function inRegion(page: Page) {
  const snapshot = await snapshotOf(page)
  const { mapId, player, monsters, npcs } = snapshot
  const { width, height } = world.maps[mapId]
  const origin = await worldPoint(page, mapId, { x: 0, y: 0 })
  const local = <T extends { x: number; y: number }>(point: T) => ({ ...point, x: point.x - origin.x, y: point.y - origin.y })
  const inside = ({ x, y }: { x: number; y: number }) => x >= 0 && x < width && y >= 0 && y < height
  return { ...snapshot, player: local(player), monsters: monsters.map(local).filter(inside), npcs: npcs.map(local).filter(inside) }
}

const storageKey = 'ember-realm:adventure'

/** 站在野外南端、離地城入口一步的 1 級劍士；最近的主動怪離這裡 6 格以上，視野碰不到。 */
const nearDungeonSave = {
  version: saveVersion,
  continentLayoutVersion,
  dungeonLayoutVersion,
  mineLayoutVersion,
  templeLayoutVersion,
  sluiceLayoutVersion,
  towerLayoutVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 1, highestLevel: 1, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 110, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'field', x: fieldSouthGate.x, y: fieldSouthGate.y + 1 },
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

test('從城鎮走出城門進入野外：在共用世界切換區域、顯示野外怪物、訊息欄提示；再走回北端的切換點回到城鎮', async ({ page }) => {
  await enterTown(page)
  const town = await inRegion(page)
  expect(town).toMatchObject({ mapId: 'town', monsters: [] })
  expect(town.npcs).toHaveLength(8)

  await walkThroughPortal(page, townGate, 'field')

  const field = await inRegion(page)
  expect(field.player).toMatchObject({ ...fieldEntrance, destination: null, target: null })
  expect(field.npcs).toEqual([])
  expect(field.monsters.slice(0, 5).map(monster => monster.kind)).toEqual(Array.from({ length: 5 }, () => 'ash-beetle'))
  expect((await page.evaluate(() => window.__ember!.messages())).slice(-2)).toEqual(['進入近野外（1 到 5 級）', '進入近野外　·　一般區'])

  await walkThroughPortal(page, fieldNorthGate, 'town')

  const back = await inRegion(page)
  expect(back).toMatchObject({ monsters: [], player: { x: 11, y: 18 } })
  expect(back.npcs).toHaveLength(8)
  expect(await page.evaluate(() => window.__ember!.messages().at(-1))).toBe('進入爐火鎮　·　安全區')
})

test('野外的怪物被打倒後，過了重生時間在出生點回來（同一個 id、滿 HP）', async ({ page }) => {
  const respawnMs = monsterKinds['ash-beetle'].respawnMs!
  // 每幀只推進有限的遊戲時間。慢機器要留足實際時間，另給進場、追擊和折返的餘裕。
  const respawnTimeout = respawnMs * 3
  test.setTimeout(respawnTimeout + 90_000)
  await page.clock.install()
  await enterField(page)
  const id = 1
  const home = await worldPoint(page, 'field', spawnOf('field', 'ash-beetle'))
  // 等甲蟲離開出生點，再固定畫面點擊牠當下的位置。
  await page.waitForFunction(({ id, home }) => {
    const beetle = window.__ember!.snapshot().monsters.find(m => m.id === id)
    return beetle && Math.hypot(beetle.x - home.x, beetle.y - home.y) > 0.5
  }, { id, home })
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  const { timeMs: beforeAttack, monsters } = await snapshotOf(page)
  const first = monsters.find(m => m.id === id)
  if (!first) throw new Error('場上沒有甲蟲')
  expect(first).toMatchObject({ kind: 'ash-beetle', mode: 'idle' })
  expect(first).not.toMatchObject(home)

  await clickTile(page, first)
  await page.clock.resume()
  await expect.poll(async () => (await snapshotOf(page)).player.target).toBe(id)
  await expect.poll(async () => (await snapshotOf(page)).monsters.some(monster => monster.id === id), { timeout: 30_000 }).toBe(false)

  // 追擊可能讓玩家站上出生點。先讓出，再取重生的第一幀，避免把下一段巡邏當成重生位置。
  await walkTo(page, await worldPoint(page, 'field', fieldEntrance))
  const respawned = await page.waitForFunction(id => {
    const { timeMs, monsters } = window.__ember!.snapshot()
    const beetle = monsters.find(m => m.id === id)
    return beetle && { timeMs, beetle }
  }, id, { timeout: respawnTimeout })
  const { timeMs, beetle } = (await respawned.jsonValue())!
  expect(timeMs - beforeAttack).toBeGreaterThanOrEqual(respawnMs)
  expect(beetle).toMatchObject({ id, ...home, kind: 'ash-beetle', hp: 30, maxHp: 30, mode: 'idle' })
})

test.describe('地城入口', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify(nearDungeonSave)] as const)
    await page.reload()
    await enterSelectedCharacter(page)
    await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
  })

  test('走進野外最南端的切換點到達地城：區分主動怪與被動獵物（首領移至四樓封印地庫），腳下有紅圈的主動怪外觀由快照的 behaviour 決定', async ({ page }) => {
    await walkThroughPortal(page, fieldSouthGate, 'dungeon')

    const dungeon = await snapshotOf(page)
    // 野外最南端通往地城 1F 的南口。
    expect(dungeon.player).toMatchObject(world.maps.field!.portals.find(portal => portal.at.x === fieldSouthGate.x && portal.at.y === fieldSouthGate.y)!.arrival)
    expect(new Set(dungeon.monsters.map(monster => monster.kind))).toEqual(new Set([
      'hunt-bone-swordsman', 'hunt-thorn-marten',
      'bellows-tick', 'chain-rat', 'grate-lurker', 'lock-jaw', 'tile-slime',
      'rust-skeleton', 'shield-skeleton', 'bow-skeleton',
    ]))
    const aggressive = new Set(['rust-skeleton', 'shield-skeleton', 'bow-skeleton'])
    for (const monster of dungeon.monsters) {
      expect(monster.behaviour, monster.kind).toBe(aggressive.has(monster.kind) ? 'aggressive' : 'passive')
    }
    expect(dungeon.monsters.some(monster => monster.boss)).toBe(false)
    expect((await page.evaluate(() => window.__ember!.messages())).slice(-3)).toEqual(['進入地城', '進入地城（10 到 15 級）', '進入地城　·　危險區'])
  })
})

test.describe('地城南端出口與第二據點餘燼渡', () => {
  const startAt = async (page: Page, player: { mapId: string; x: number; y: number }) => {
    await page.goto('/')
    await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify({ ...nearDungeonSave, player })] as const)
    await page.reload()
    await enterSelectedCharacter(page)
    await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
  }

  test('走進地城南端的切換點到達餘燼渡：每個必備 NPC 都在、沒有怪物、到訪清單多一筆', async ({ page }) => {
    // 南口通野外最南端，往南再走幾步就是餘燼渡北門。
    const south = world.maps.dungeon!.portals.filter(portal => portal.to === 'field').at(-1)!
    await startAt(page, { mapId: 'dungeon', x: south.at.x, y: south.at.y - 1 })

    await walkThroughPortal(page, south.at, 'field')
    await walkTo(page, await worldPoint(page, 'field', { x: 33, y: 77 }))
    await walkThroughPortal(page, { x: 11, y: 0 }, 'ferry')
    const ferry = await inRegion(page)
    expect(ferry.player).toMatchObject({ x: 11, y: 1 })
    expect(new Set(ferry.npcs.map(npc => npc.role))).toEqual(new Set(['merchant', 'storekeeper', 'teleporter', 'priest', 'recruiter', 'quest-giver', 'guard', 'ferryman']))
    expect(ferry.monsters).toEqual([])
    expect(ferry.settlements.map(({ id, visited, here }) => ({ id, visited, here }))).toEqual([
      { id: 'ember-hearth', visited: true, here: false },
      { id: 'ember-ferry', visited: true, here: true },
      { id: 'ashen-keep', visited: false, here: false },
      { id: 'port', visited: false, here: false },
    ])
    await expect.poll(() => page.evaluate(() => window.__ember!.messages())).toContain('發現據點：餘燼渡')
  })

  test('從餘燼渡南端的切換點走進鏽蝕荒原：怪物是第四區的、首領在荒原東南角的盡頭', async ({ page }) => {
    await startAt(page, { mapId: 'ferry', x: 11, y: 22 })

    await walkThroughPortal(page, { x: 11, y: 23 }, 'wastes')
    const wastes = await inRegion(page)
    expect(wastes.player).toMatchObject({ x: 11, y: 1 })
    expect(new Set(wastes.monsters.map(monster => monster.kind))).toEqual(new Set(['rust-claw', 'soot-bat', 'rust-jerboa', 'ruin-golem', 'rust-crown-lord', 'hunt-scorch-fang', 'hunt-cinder-crow', 'hunt-moss-tapir', 'hunt-kite-rider', 'hunt-gray-werewolf',
      'cactus-hen', 'dust-djinn', 'glass-scorpion', 'jar-hermit', 'mirage-witch', 'oxide-ram', 'sand-ray', 'scrap-scout', 'tin-scarab', 'wheel-reaver', 'wire-hound',
    ]))
    expect(wastes.monsters.find(monster => monster.kind === 'rust-crown-lord')).toMatchObject({ x: 93, y: 44, behaviour: 'passive', boss: true })
  })
})

for (const [offset, x] of [[0, 11], [1, 12]] as const) {
  const tx = 47 + offset
  test(`v8 舊角色存於熄燈聖殿南門第 ${x} 欄，搬回 1F 入口，南端已封成實牆`, async ({ page }) => {
    const { templeLayoutVersion: _, ...old } = nearDungeonSave
    await loadSave(page, { ...old, version: 8, player: { mapId: 'temple', x, y: 51 } })
    expect(await inRegion(page)).toMatchObject({ mapId: 'temple', player: landing('canyon', 'temple'), deathGrade: 'danger' })
    expect(world.maps.temple!.terrain[95]![tx]).toBe('building')
    expect(world.maps.temple!.portals.filter(p => p.to === 'port')).toEqual([])
  })
}

test('引燈港北門直接走進鹽風灘，再走回港內', async ({ page }) => {
  await loadSave(page, { ...nearDungeonSave, player: { mapId: 'port', x: 11, y: 3 }, visitedSettlements: ['ember-hearth', 'port'] })
  await walkTo(page, await worldPoint(page, 'shoal', { x: 13, y: 36 }))
  expect(await inRegion(page)).toMatchObject({ mapId: 'shoal', player: { x: 13, y: 36 }, deathGrade: 'normal', boundSettlement: 'port' })
  await walkTo(page, await worldPoint(page, 'port', { x: 11, y: 3 }))
  expect(await inRegion(page)).toMatchObject({ mapId: 'port', player: { x: 11, y: 3 }, deathGrade: 'safe' })
})
