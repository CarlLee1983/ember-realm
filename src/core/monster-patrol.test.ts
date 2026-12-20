import { expect, it } from 'vitest'
import { classes } from '../data/classes'
import { huntId, huntKinds, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { zoneFixture } from './balance-fixture'
import { balanceGear } from './balance-game'
import type { GameEvent } from './events'
import { createGame } from './game'
import { parseMap, type GameMap } from './map'
import { allySkills, castOn } from './test-allies'
import { bossKind, collectUntil, createGameWithCharacter, gameOptionsOf, monsterKind, testSkills } from './test-support'
import { withOverland } from './overland'

const world = withOverland(huntWorld)

function arrive(mapId: string, x: number, y: number, random: () => number = () => { throw new Error('巡邏不應取用戰鬥亂數') }) {
  const save = zoneFixture('warden', 'scorch-canyon')
  save.player = { mapId, x, y }
  return createGame({
    ...balanceGear, equipmentSlots: balanceGear.slots, world, monsterKinds: huntKinds, skills, classes, quests,
    idlePatrol: true, save, random,
  })
}

it('站在爐火鎮城門，鄰區的灰燼甲蟲會錯開起步，巡邏不取戰鬥亂數', () => {
  const game = arrive('town', 11, 18)
  const group = game.snapshot().monsters.filter(m => m.kind === 'ash-beetle')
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
  const game = arrive('dungeon', 11, 1)
  const start = game.snapshot().monsters
  const moved = new Set<string>()
  for (let i = 0; i < 40; i++) {
    game.advance(100)
    for (const m of game.snapshot().monsters) {
      const home = start.find(other => other.id === m.id)!
      if (m.x === home.x && m.y === home.y) continue
      expect(Math.hypot(m.x - home.x, m.y - home.y)).toBeLessThanOrEqual(2)
      moved.add(m.kind)
    }
  }
  expect(moved.has('slag-bat')).toBe(true)
  expect(moved.has(huntId('thorn-marten'))).toBe(true)
  expect(moved.has(huntId('clay-shell'))).toBe(false)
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
  const game = arrive('canyon', 20, 39, () => 0)
  const drake = game.snapshot().monsters.find(m => m.kind === 'rift-drake')
  expect(drake).toMatchObject({ x: 25, y: 277 })
  const melee = (e: GameEvent) => e.type === 'attack' && e.attacker.kind === 'monster' &&
    e.attacker.id === drake!.id && !e.magic && !e.ranged
  const events = collectUntil(game, found => found.some(melee))
  expect(events.some(melee)).toBe(true)
  expect(events).toContainEqual(expect.objectContaining({
    type: 'monster-spell-started', monsterId: drake!.id, name: '裂風吐息', castMs: 1200,
    shape: expect.objectContaining({ kind: 'target-circle', radius: 1 }), center: { x: 22, y: 277 },
  }))
})

it.each([
  ['mine', 12, 38, 'rock-centipede', '碎岩穿刺', { kind: 'line', length: 4, width: 1 }],
  ['marsh', 14, 38, 'marsh-hydra', '九首毒涎', { kind: 'single' }],
  ['temple', 5, 44, 'fallen-gargoyle', '墜翼震地', { kind: 'self-circle', radius: 2 }],
] as const)('%s 深處支路（%i, %i）能看到 %s 的攻擊預告', (mapId, x, y, kind, name, shape) => {
  const game = arrive(mapId, x, y, () => 0)
  const monster = game.snapshot().monsters.find(m => m.kind === kind)
  expect(monster).toBeDefined()
  const started = (e: GameEvent) => e.type === 'monster-spell-started' && e.monsterId === monster!.id
  const events = collectUntil(game, found => found.some(started))
  expect(events.find(started)).toMatchObject({ name, shape })
})

it('地城東側地獄犬先預警四格，獄火吐息命中後追近肉搏', () => {
  const game = arrive('dungeon', 28, 23, () => 0.5)
  const hound = game.snapshot().monsters.find(m => m.kind === 'hellhound')
  expect(hound).toMatchObject({ x: 28, y: 21, behaviour: 'aggressive' })
  const tiles = [22, 23, 24, 25].map(y => ({ x: 28, y }))
  game.advance(10)
  const events = game.drainEvents()
  expect(events.find(e => e.type === 'monster-spell-started')).toMatchObject({
    monsterId: hound!.id, name: '獄火吐息', castMs: 1200, center: { x: 28, y: 21 }, tiles,
    shape: { kind: 'line', length: 4, width: 1 },
  })
  game.advance(1190)
  expect(game.snapshot().monsters.find(m => m.id === hound!.id)?.casting).toMatchObject({ remainingMs: 10, tiles })
  expect(game.snapshot().monsters.find(m => m.id === hound!.id)).toMatchObject({ x: 28, y: 21 })
  game.advance(10)
  const hits = game.drainEvents()
  expect(hits.find(e => e.type === 'monster-spell')).toMatchObject({ tiles, targets: [{ target: { kind: 'player' } }] })
  expect(hits.find(e => e.type === 'attack')).toMatchObject({ magic: true, hit: true })
  const melee = (e: GameEvent) => e.type === 'attack' && e.attacker.kind === 'monster' &&
    e.attacker.id === hound!.id && !e.magic && !e.ranged
  expect(collectUntil(game, found => found.some(melee), 5000).some(melee)).toBe(true)
})

it.each([0, 20_000, 40_000, 60_000])('等候 %i 毫秒後直走地城東側通往沉鐘墓廊的大路，不會引來中廳怪或地獄犬', delay => {
  const game = arrive('dungeon', 24, 18)
  game.advance(delay)
  expect(game.snapshot().monsters.some(m => m.mode === 'aggro')).toBe(false)
  expect(game.snapshot().monsters.find(m => m.kind === 'hellhound')).toMatchObject({ x: 28, y: 21 })
  game.dispatch({ type: 'move', to: { x: 33, y: 18 } })
  for (let step = 0; step < 30; step++) {
    game.advance(100)
    expect(game.snapshot().monsters.some(m => m.mode === 'aggro')).toBe(false)
    expect(game.snapshot().monsters.find(m => m.kind === 'hellhound')?.mode).toBe('idle')
  }
  expect(game.snapshot().player).toMatchObject({ x: 33, y: 18 })
})

it('東廊旁的小鬼與蝙蝠仍在一格內巡邏，玩家走近中廳時照常追擊', () => {
  const game = arrive('dungeon', 24, 18, () => 0.5)
  const guards = game.snapshot().monsters.filter(m => (m.kind === 'magma-imp' || m.kind === 'slag-bat') && m.x > 12)
  expect(guards.map(m => m.kind).sort()).toEqual(['magma-imp', 'slag-bat'])
  const moved = new Set<number>()
  for (let i = 0; i < 100; i++) {
    game.advance(100)
    const { monsters } = game.snapshot()
    for (const home of guards) {
      const m = monsters.find(other => other.id === home.id)!
      const distance = Math.hypot(m.x - home.x, m.y - home.y)
      expect(m.mode).toBe('idle')
      expect(distance).toBeLessThanOrEqual(1)
      if (distance > 0) moved.add(m.id)
    }
  }
  expect(moved.size).toBe(2)
  game.dispatch({ type: 'move', to: { x: 21, y: 18 } })
  game.advance(1200)
  for (const home of guards) {
    const guard = game.snapshot().monsters.find(m => m.id === home.id)!
    expect(guard.mode).toBe('aggro')
    expect(Math.hypot(guard.x - home.x, guard.y - home.y)).toBeGreaterThan(1)
  }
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
