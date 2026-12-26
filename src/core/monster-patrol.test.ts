import { expect, it } from 'vitest'
import { classes } from '../data/classes'
import { huntKinds, hunts, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { trainingZones } from '../data/zones'
import { houndTrial } from '../dev-trials'
import { zoneFixture } from './balance-fixture'
import { balanceGear } from './balance-game'
import type { GameEvent } from './events'
import { createGame } from './game'
import { blocksSightAt, isWalkable, parseMap, portalAt, type GameMap, type Tile } from './map'
import { chebyshev } from './sight'
import { allySkills, castOn } from './test-allies'
import { landing, routeOf } from './test-places'
import { bossKind, collectUntil, createGameWithCharacter, gameOptionsOf, monsterKind, testSkills } from './test-support'
import { toWorld, withOverland } from './overland'
import { mapOf } from './world'

const world = withOverland(huntWorld)

function arrive(mapId: string, x: number, y: number, random: () => number = () => { throw new Error('巡邏不應取用戰鬥亂數') }, scene = world) {
  const save = zoneFixture('warden', 'scorch-canyon')
  save.player = { mapId, x, y }
  return createGame({
    ...balanceGear, equipmentSlots: balanceGear.slots, world: scene, monsterKinds: huntKinds, skills, classes, quests,
    idlePatrol: true, save, random,
  })
}

it('站在爐火鎮城門，鄰區的灰燼甲蟲會錯開起步，巡邏不取戰鬥亂數', () => {
  const game = arrive('town', 11, 18)
  // 超出巡邏啟動範圍（20 格）的甲蟲本來就不動。
  const { player, monsters: all } = game.snapshot()
  const group = all.filter(m => m.kind === 'ash-beetle' && chebyshev(m, player) <= 20)
  expect(group.length).toBeGreaterThanOrEqual(4)
  const starts = new Map<number, number>()
  for (let ms = 100; ms <= 4000; ms += 100) {
    game.advance(100)
    const { monsters } = game.snapshot()
    for (const home of group) {
      const m = monsters.find(other => other.id === home.id)!
      if (m.x !== home.x || m.y !== home.y) {
        expect(m.mode).toBe('idle')
        if (!starts.has(m.id)) starts.set(m.id, ms)
      }
    }
  }
  expect(starts.size).toBe(group.length)
  expect(new Set(starts.values()).size).toBeGreaterThanOrEqual(3)
})

function enter(map: GameMap) {
  const monsterKinds = {
    tame: monsterKind({ tame: true }), passive: monsterKind(), boss: bossKind(),
    guard: monsterKind({ behaviour: 'aggressive', moveSpeed: 2, sightRange: 4.5 }),
  }
  const options = { monsterKinds, random: () => 0, skills: { ...testSkills, taunt: allySkills.taunt }, learned: ['taunt'] }
  const save = createGameWithCharacter(map, options).save(new Date())!
  return createGame({ ...gameOptionsOf(map, options), save, idlePatrol: true })
}

it('首領在玩家靠近後先停留，再慢行一格、停步，持續在生成點兩格內被動巡邏', () => {
  const game = enter(parseMap(['...........'], { x: 0, y: 0 }, [], {
    bossSpawns: [{ id: 'boss', at: { x: 5, y: 0 }, kind: 'boss' }],
  }))
  const boss = () => game.snapshot().monsters[0]
  game.advance(1000)
  expect(boss().x).toBe(5)
  game.advance(1000)
  expect(Math.abs(boss().x - 5)).toBeCloseTo(0.5)
  game.advance(600)
  const stopped = boss().x
  expect(Math.abs(stopped - 5)).toBe(1)
  game.advance(1200)
  expect(boss().x).toBe(stopped)
  const positions = new Set<number>()
  for (let i = 0; i < 150; i++) {
    game.advance(100)
    const { x, mode } = boss()
    expect(mode).toBe('idle')
    expect(Math.abs(x - 5)).toBeLessThanOrEqual(2)
    positions.add(x)
  }
  expect(positions.size).toBeGreaterThan(1)
})

it('狹道兩隻只可輪流進入同一空格，避開玩家、生成點、NPC、落腳點、傳送門與安全區；首領無路時留在原地', () => {
  const at = (x: number) => ({ x, y: 0 })
  const game = enter(parseMap(['.............'], at(0), [1, 3, 5, 7, 9].map(x => ({ kind: x === 1 ? 'tame' : 'passive', at: at(x) })), {
    npcs: [{ role: 'storekeeper', id: 'store', name: '倉庫', at: at(4) }],
    portals: [{ at: at(8), to: 'main', arrival: at(6) }],
    safeZone: [{ ...at(10), width: 2, height: 1 }],
    bossSpawns: [{ id: 'boss', at: at(12), kind: 'boss' }],
  }))
  const moved = new Set<number>()
  for (let tick = 0; tick < 200; tick++) {
    game.advance(100)
    const positions = game.snapshot().monsters.map(m => m.x)
    expect(positions.slice(2)).toEqual([5, 7, 9, 12])
    expect(positions[0]).toBeGreaterThanOrEqual(1)
    expect(positions[1]).toBeLessThanOrEqual(3)
    expect(positions[1]! - positions[0]!).toBeGreaterThanOrEqual(1)
    if (positions[0] === 2) moved.add(1)
    if (positions[1] === 2) moved.add(3)
  }
  expect(moved).toEqual(new Set([1, 3]))
})

it('巡邏途中受嘲諷會原地轉追玩家，玩家退回安全區後走回生成點重新停留', () => {
  const game = enter(parseMap(['........'], { x: 1, y: 0 }, [{ kind: 'passive', at: { x: 5, y: 0 } }], {
    safeZone: [{ x: 0, y: 0, width: 1, height: 1 }],
  }))
  const monster = () => game.snapshot().monsters[0]
  collectUntil(game, () => Math.abs(monster().x - 5) > 0.25, 4000)
  const interrupted = monster().x
  expect(Number.isInteger(interrupted)).toBe(false)
  expect(castOn(game, 'taunt')).toEqual({ ok: true })
  expect(monster()).toMatchObject({ mode: 'aggro', x: interrupted })
  game.advance(500)
  expect(monster().x).toBeLessThan(4.5)
  game.dispatch({ type: 'move', to: { x: 0, y: 0 } })
  collectUntil(game, () => monster().mode === 'idle', 2000)
  expect(monster()).toMatchObject({ mode: 'idle', x: 5 })
  game.advance(900)
  expect(monster().x).toBe(5)
})

it('主動怪巡邏時發現玩家立即轉追，慢速怪的巡邏仍比追擊慢', () => {
  const game = enter(parseMap(['......'], { x: 0, y: 0 }, [{ kind: 'guard', at: { x: 5, y: 0 } }]))
  const monster = () => game.snapshot().monsters[0]
  collectUntil(game, () => monster().x < 5, 4000)
  const start = monster().x
  game.advance(200)
  expect(monster().mode).toBe('idle')
  expect(start - monster().x).toBeGreaterThan(0.22)
  expect(start - monster().x).toBeLessThan(0.4)
  collectUntil(game, () => monster().mode === 'aggro', 500)
  expect(monster().mode).toBe('aggro')
  expect(monster().x).toBeGreaterThan(4.45)
  expect(monster().x).toBeLessThanOrEqual(4.5)
})

it('地城的飛行怪和化身獵物也會巡邏，遠處獵物休眠', () => {
  const entry = landing('field', 'dungeon')
  const quarry = hunts.filter(h => h.mapId === 'dungeon').sort((a, b) => chebyshev(a.at, entry) - chebyshev(b.at, entry))
  expect(quarry.length).toBeGreaterThan(1)
  // 站在較近那隻獵物的死路外側。
  const near = routeOf(huntWorld.maps.dungeon, entry, quarry[0]!.at).at(-6)!
  const game = arrive('dungeon', near.x, near.y)
  const start = game.snapshot().monsters
  const moved = new Set<string>()
  function watch(watched: typeof game, homes: typeof start) {
    for (let i = 0; i < 40; i++) {
      watched.advance(100)
      for (const m of watched.snapshot().monsters) {
        const home = homes.find(other => other.id === m.id)!
        if (m.x === home.x && m.y === home.y) continue
        expect(Math.hypot(m.x - home.x, m.y - home.y)).toBeLessThanOrEqual(2)
        moved.add(m.kind)
      }
    }
  }
  watch(game, start)
  // 飛行怪在廢爐鍛坊。
  const door = landing('dungeon', 'foundry')
  const below = arrive('foundry', door.x, door.y)
  watch(below, below.snapshot().monsters)
  expect(moved.has('slag-bat')).toBe(true)
  expect(moved.has(quarry[0]!.kind)).toBe(true)
  expect(moved.has(quarry.at(-1)!.kind)).toBe(false)
})

it('鎖定巡邏中的被動怪後不再走下一步，近戰可追上、擊殺，重生後才重新巡邏', () => {
  const game = enter(parseMap(['.'.repeat(19)], { x: 0, y: 0 }, [{ kind: 'passive', at: { x: 16, y: 0 } }]))
  const monster = () => game.snapshot().monsters[0]
  collectUntil(game, () => !Number.isInteger(monster().x), 4000)
  expect(Number.isInteger(monster().x)).toBe(false)
  expect(game.dispatch({ type: 'attack', monsterId: 1 })).toEqual({ ok: true })
  game.advance(900)
  const stopped = monster().x
  expect(Number.isInteger(stopped)).toBe(true)
  game.advance(1800)
  expect(monster()).toMatchObject({ x: stopped, mode: 'idle' })
  const events = collectUntil(game, events => events.some(e => e.type === 'monster-respawned'), 20_000)
  expect(events).toContainEqual({ type: 'killed', monsterId: 1 })
  expect(events).toContainEqual({ type: 'monster-respawned', monsterId: 1 })
  const home = monster().x
  game.advance(900)
  expect(monster().x).toBe(home)
  collectUntil(game, () => monster().x !== home, 4000)
  expect(monster().x).not.toBe(home)
})

it('遠處休眠，玩家靠近才分別起步，離開範圍仍走完當步', () => {
  const game = enter(parseMap(Array(5).fill('.'.repeat(32)), { x: 0, y: 2 },
    [0, 4].map(y => ({ kind: 'passive', at: { x: 24, y } }))))
  const positions = () => game.snapshot().monsters.map(({ x, y }) => [x, y])
  const home = positions()
  game.advance(5000)
  expect(positions()).toEqual(home)
  game.dispatch({ type: 'move', to: { x: 4, y: 2 } })
  game.advance(1600)
  expect(positions()).toEqual(home)
  const starts = new Set<number>()
  const seen = new Set<number>()
  for (let ms = 0; ms < 3200; ms += 50) {
    game.advance(50)
    positions().forEach(([x, y], i) => {
      if (!seen.has(i) && (x !== home[i][0] || y !== home[i][1])) {
        seen.add(i)
        starts.add(ms)
      }
    })
    if (starts.size === 2) break
  }
  expect(starts.size).toBe(2)
  game.dispatch({ type: 'move', to: { x: 0, y: 2 } })
  game.advance(2000)
  const stopped = positions()
  expect(stopped.flat().every(Number.isInteger)).toBe(true)
  game.advance(3000)
  expect(positions()).toEqual(stopped)
})

it('正式八區首領都能在玩家附近被動巡邏，不取戰鬥亂數', () => {
  for (const [id, map] of Object.entries(huntWorld.maps)) {
    for (const spawn of map.bossSpawns) {
      const game = arrive(id, spawn.at.x, spawn.at.y - 2)
      const boss = () => game.snapshot().monsters.find(m => m.kind === spawn.kind)!
      const start = boss()
      game.advance(2000)
      const m = boss()
      expect(m, spawn.kind).toMatchObject({ mode: 'idle', behaviour: 'passive' })
      expect(Math.hypot(m.x - start.x, m.y - start.y), spawn.kind).toBeGreaterThan(0)
    }
  }
})

it('焦風峽谷東崖的裂風翼龍先預告吐息範圍，冷卻時追近肉搏', () => {
  const game = arrive('canyon', 37, 33, () => 0)
  const drake = game.snapshot().monsters.find(m => m.kind === 'rift-drake')
  expect(drake).toMatchObject(toWorld(withOverland(huntWorld), 'canyon', { x: 40, y: 33 }))
  const melee = (e: GameEvent) => e.type === 'attack' && e.attacker.kind === 'monster' &&
    e.attacker.id === drake!.id && !e.magic && !e.ranged
  const events = collectUntil(game, found => found.some(melee))
  expect(events.some(melee)).toBe(true)
  expect(events).toContainEqual(expect.objectContaining({
    type: 'monster-spell-started', monsterId: drake!.id, name: '裂風吐息', castMs: 1200,
    shape: expect.objectContaining({ kind: 'target-circle', radius: 1 }), center: toWorld(withOverland(huntWorld), 'canyon', { x: 37, y: 33 }),
  }))
})

function clearLineSpot(map: GameMap, kind: string, distance: number): { at: Tile; spawn: Tile } {
  const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const
  for (const spawn of map.monsterSpawns.filter(s => s.kind === kind)) {
    for (const [dx, dy] of dirs) {
      const steps = Array.from({ length: distance }, (_, i) => ({ x: spawn.at.x + dx * (i + 1), y: spawn.at.y + dy * (i + 1) }))
      if (steps.every(t => isWalkable(map, t) && !blocksSightAt(map, t) && !portalAt(map, t))) {
        return { at: steps.at(-1)!, spawn: spawn.at }
      }
    }
  }
  throw new Error(`${map.name} 找不到適合觀察 ${kind} 直線預告的站位`)
}

it('熔核監工層能從地圖資料找到噬岩巨蜈並看到碎岩穿刺的直線預告', () => {
  const spot = clearLineSpot(mapOf(huntWorld, 'core'), 'rock-centipede', 3)
  const game = arrive('core', spot.at.x, spot.at.y, () => 0)
  const monster = game.snapshot().monsters.find(m => m.kind === 'rock-centipede' && m.x === spot.spawn.x && m.y === spot.spawn.y)
  expect(monster).toBeDefined()
  const started = (e: GameEvent) => e.type === 'monster-spell-started' && e.monsterId === monster!.id
  const events = collectUntil(game, found => found.some(started))
  expect(events.find(started)).toMatchObject({ name: '碎岩穿刺', shape: { kind: 'line', length: 4, width: 1 } })
})

it('熄燈聖殿能從地圖資料找到墮翼石像鬼並看到墜翼震地的範圍預告', () => {
  const zone = trainingZones.find(z => z.id === 'dim-temple')!
  const mapEntry = zone.maps.find(({ mapId }) => mapOf(huntWorld, mapId).monsterSpawns.some(s => s.kind === 'fallen-gargoyle'))
  if (!mapEntry) throw new Error('dim-temple 找不到 fallen-gargoyle')
  const spot = clearLineSpot(mapOf(huntWorld, mapEntry.mapId), 'fallen-gargoyle', 2)
  const game = arrive(mapEntry.mapId, spot.at.x, spot.at.y, () => 0)
  const monster = game.snapshot().monsters.find(m => m.kind === 'fallen-gargoyle' && m.x === spot.spawn.x && m.y === spot.spawn.y)
  expect(monster).toBeDefined()
  const started = (e: GameEvent) => e.type === 'monster-spell-started' && e.monsterId === monster!.id
  const events = collectUntil(game, found => found.some(started))
  expect(events.find(started)).toMatchObject({ name: '墜翼震地', shape: { kind: 'self-circle', radius: 2 } })
})

it.each([
  ['marsh', 34, 24, 'marsh-hydra', '九首毒涎', { kind: 'single' }],
] as const)('%s 深處支路（%i, %i）能看到 %s 的攻擊預告', (mapId, x, y, kind, name, shape) => {
  const game = arrive(mapId, x, y, () => 0)
  const monster = game.snapshot().monsters.find(m => m.kind === kind)
  expect(monster).toBeDefined()
  const started = (e: GameEvent) => e.type === 'monster-spell-started' && e.monsterId === monster!.id
  const events = collectUntil(game, found => found.some(started))
  expect(events.find(started)).toMatchObject({ name, shape })
})

it('地獄犬先預警四格，獄火吐息命中後追近肉搏', () => {
  const game = arrive('vault', 6, 6, () => 0.5, withOverland(houndTrial()))
  const hound = game.snapshot().monsters.find(m => m.kind === 'hellhound')
  expect(hound).toMatchObject({ x: 6, y: 4, behaviour: 'aggressive' })
  const tiles = [5, 6, 7, 8].map(y => ({ x: 6, y }))
  game.advance(10)
  const events = game.drainEvents()
  expect(events.find(e => e.type === 'monster-spell-started')).toMatchObject({
    monsterId: hound!.id, name: '獄火吐息', castMs: 1200, center: { x: 6, y: 4 }, tiles,
    shape: { kind: 'line', length: 4, width: 1 },
  })
  game.advance(1190)
  expect(game.snapshot().monsters.find(m => m.id === hound!.id)?.casting).toMatchObject({ remainingMs: 10, tiles })
  expect(game.snapshot().monsters.find(m => m.id === hound!.id)).toMatchObject({ x: 6, y: 4 })
  game.advance(10)
  const hits = game.drainEvents()
  expect(hits.find(e => e.type === 'monster-spell')).toMatchObject({ tiles, targets: [{ target: { kind: 'player' } }] })
  expect(hits.find(e => e.type === 'attack')).toMatchObject({ magic: true, hit: true })
  const melee = (e: GameEvent) => e.type === 'attack' && e.attacker.kind === 'monster' &&
    e.attacker.id === hound!.id && !e.magic && !e.ranged
  expect(collectUntil(game, found => found.some(melee), 5000).some(melee)).toBe(true)
})

/** 從野外入口走到廢爐鍛坊下樓口旁的路線。 */
const downRoute = routeOf(huntWorld.maps.dungeon, landing('field', 'dungeon'), landing('foundry', 'dungeon'))

it.each([0, 20_000, 40_000, 60_000])('等候 %i 毫秒後走進地城的下樓口大廳，不會引來怪', delay => {
  const from = downRoute.at(-10)!
  const to = downRoute.at(-1)!
  const game = arrive('dungeon', from.x, from.y)
  game.advance(delay)
  expect(game.snapshot().monsters.some(m => m.mode === 'aggro')).toBe(false)
  game.dispatch({ type: 'move', to })
  for (let step = 0; step < 30; step++) {
    game.advance(100)
    expect(game.snapshot().monsters.some(m => m.mode === 'aggro')).toBe(false)
  }
  expect(game.snapshot().player).toMatchObject(to)
})

it('同種怪的巡邏半徑各依生成點設定，未指定的仍能走到兩格外', () => {
  const game = enter(parseMap(['.'.repeat(18)], { x: 0, y: 0 }, [
    { kind: 'passive', at: { x: 5, y: 0 } },
    { kind: 'passive', at: { x: 13, y: 0 }, patrolRadius: 1 },
  ]))
  const farthest = [0, 0]
  for (let i = 0; i < 300; i++) {
    game.advance(100)
    const [ordinary, guard] = game.snapshot().monsters
    farthest[0] = Math.max(farthest[0], Math.abs(ordinary.x - 5))
    farthest[1] = Math.max(farthest[1], Math.abs(guard.x - 13))
  }
  expect(farthest).toEqual([2, 1])
})

it('玩家佔住生成點讓怪物在鄰格重生，讓開後仍以原生成點為巡邏中心', () => {
  const home = { x: 5, y: 0 }
  const game = enter(parseMap(['.'.repeat(11)], { x: 4, y: 0 }, [
    { kind: 'passive', at: home, patrolRadius: 1 },
  ]))
  game.dispatch({ type: 'attack', monsterId: 1 })
  collectUntil(game, events => events.some(e => e.type === 'killed'), 5000)
  game.dispatch({ type: 'move', to: home })
  const events = collectUntil(game, events => events.some(e => e.type === 'monster-respawned'), 12_000)
  expect(events).toContainEqual({ type: 'monster-respawned', monsterId: 1 })
  expect(game.snapshot().player).toMatchObject(home)
  const respawnX = game.snapshot().monsters[0].x
  expect(Math.abs(respawnX - home.x)).toBe(1)
  game.dispatch({ type: 'move', to: { x: respawnX < home.x ? 10 : 0, y: 0 } })
  const positions = new Set<number>()
  for (let i = 0; i < 300; i++) {
    game.advance(100)
    const { x } = game.snapshot().monsters[0]
    expect(Math.abs(x - home.x)).toBeLessThanOrEqual(1)
    if (Number.isInteger(x)) positions.add(x)
  }
  expect(positions).toEqual(new Set([4, 5, 6]))
})

it('生態習性表覆蓋所有正式怪物與獵物，並正確區分輕快、掠食、重型與首領', async () => {
  const { patrolProfileOf } = await import('../data/patrol-profiles')
  for (const kind of Object.keys(huntKinds)) {
    const isBoss = !!huntKinds[kind]!.boss
    const profile = patrolProfileOf(kind, isBoss)
    if (isBoss) expect(profile.habit).toBe('boss')
    else expect(['flutter', 'critter', 'prowl', 'sentry', 'heavy']).toContain(profile.habit)
  }
  const moth = patrolProfileOf('ember-moth', false)
  const wolf = patrolProfileOf('ash-wolf', false)
  const golem = patrolProfileOf('slag-golem', false)
  expect(moth.pauseMinMs).toBeLessThan(wolf.pauseMinMs)
  expect(wolf.pauseMinMs).toBeLessThan(golem.pauseMinMs)
  expect(wolf.maxSteps).toBe(3)
  expect(golem.diagonal).toBe(false)
})

it('開放大陸野外怪物能自然漫步超過 2 格，且嚴守半徑上限與傳送落腳安全線', () => {
  const game = arrive('field', 11, 14)
  const start = game.snapshot().monsters
  const maxDist = new Map<number, number>()
  const arrivals = Object.values(world.maps).flatMap(m =>
    m.portals.filter(p => p.to === 'field' || p.to === 'town').map(p => toWorld(world, p.to, p.arrival)))
  for (let i = 0; i < 400; i++) {
    game.advance(100)
    for (const m of game.snapshot().monsters) {
      const home = start.find(s => s.id === m.id)!
      const d = Math.hypot(m.x - home.x, m.y - home.y)
      if (d > (maxDist.get(m.id) ?? 0)) maxDist.set(m.id, d)
      if (m.mode === 'idle' && !m.boss) {
        const cap = m.behaviour === 'aggressive' ? 3 : 4
        expect(d, `${m.kind}#${m.id}`).toBeLessThanOrEqual(cap + 1e-6)
      }
      if (m.mode === 'idle' && m.behaviour === 'aggressive') {
        const sight = huntKinds[m.kind]!.sightRange
        for (const a of arrivals) {
          if (Math.max(Math.abs(home.x - a.x), Math.abs(home.y - a.y)) > sight) {
            expect(Math.max(Math.abs(m.x - a.x), Math.abs(m.y - a.y)), m.kind).toBeGreaterThan(sight)
          }
        }
      }
    }
  }
  expect([...maxDist.values()].some(d => d > 2.01)).toBe(true)
}, 30_000)

it('斜向漫步不切牆角', () => {
  // (0,0) 的東側 (1,0) 與南側 (0,1) 皆為牆，東南 (1,1) 雖可走但不得斜切穿過牆角
  const map = parseMap([
    '.#...',
    '#....',
    '.....',
  ], { x: 4, y: 2 }, [{ kind: 'wolf', at: { x: 0, y: 0 } }])
  const monsterKinds = {
    wolf: { ...huntKinds['ash-wolf']!, behaviour: 'passive' as const, loot: undefined },
  }
  const options = { monsterKinds, random: () => 0, skills: testSkills }
  const save = createGameWithCharacter(map, options).save(new Date())!
  const game = createGame({ ...gameOptionsOf(map, options), save, idlePatrol: true })
  for (let i = 0; i < 150; i++) {
    game.advance(100)
    expect(game.snapshot().monsters[0]).toMatchObject({ x: 0, y: 0 })
  }
})

it('開闊空間的漫步偏好遠離其他怪物與避免連續原地折返', () => {
  const game = arrive('field', 11, 6)
  const beetles = game.snapshot().monsters.filter(m => m.kind === 'ash-beetle')
  const history = new Map<number, { x: number; y: number }[]>()
  for (let i = 0; i < 200; i++) {
    game.advance(100)
    for (const b of beetles) {
      const m = game.snapshot().monsters.find(o => o.id === b.id)!
      if (Number.isInteger(m.x) && Number.isInteger(m.y)) {
        const list = history.get(b.id) ?? []
        const last = list.at(-1)
        if (!last || last.x !== m.x || last.y !== m.y) {
          list.push({ x: m.x, y: m.y })
          history.set(b.id, list)
        }
      }
    }
  }
  const visitedVariety = [...history.values()].filter(list => new Set(list.map(p => `${p.x},${p.y}`)).size >= 3)
  expect(visitedVariety.length).toBeGreaterThanOrEqual(2)
})
