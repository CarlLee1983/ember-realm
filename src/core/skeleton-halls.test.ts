import { describe, expect, it } from 'vitest'
import { adventureClasses } from '../adventure'
import { enhancementData } from '../data/enhancement'
import { equipmentSlots } from '../data/equipment'
import { huntKinds, huntWorld } from '../data/hunts'
import { items } from '../data/items'
import { crowdSkeletons } from '../data/monsters-wildlife'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { weaponTypes } from '../data/weapons'
import { zoneFixture } from './balance-fixture'
import { createGame, type Game } from './game'
import type { MonsterSpawn, Tile } from './map'
import { mulberry32 } from './random'
import { areaOf, gateTo, landing, packsOf, routeOf } from './test-places'
import { singleMapWorld } from './test-support'
import { openHall } from './test-worlds'
import type { World } from './world'

// 大廳怪群的節奏驗收：10 級進場夾具加正式怪物資料，經核心入口操作。種子固定，只斷言範圍。
// 引怪數與撤退用正式地圖，位置從地圖資料查；單挑與被圍的節奏用固定的空曠測試場。
const seeds = [1, 2, 3, 4, 5, 6, 7, 8]
const classIds = ['warden', 'ashhunter', 'flamespeaker', 'smokewalker', 'bladedancer', 'lampbearer']
const others = classIds.filter(id => id !== 'warden')
/** 決策間隔；與平衡機器人一樣不必每個核心步長都取快照。 */
const stepMs = 250

const fixtures = new Map(classIds.map(id => [id, zoneFixture(id, 'dungeon')]))

const dungeon = huntWorld.maps.dungeon
const skeletons = dungeon.monsterSpawns.filter(spawn => crowdSkeletons.includes(spawn.kind))
const arrivals = huntWorld.maps.field.portals.filter(portal => portal.to === 'dungeon').map(portal => portal.arrival)
const entry = landing('field', 'dungeon')
const stepsTo = (tile: Tile) => routeOf(dungeon, entry, tile).length

const stepsFromEntry = (hall: readonly MonsterSpawn[]) => Math.min(...hall.map(spawn => stepsTo(spawn.at)))

/** 從野外入口穿過大廳走到最遠那隻骷髏的通路：進入視野前一格，以及怪群範圍內那段的中點與末端。 */
function approach(hall: readonly MonsterSpawn[]) {
  const farthest = [...hall].sort((a, b) => stepsTo(b.at) - stepsTo(a.at))[0]!
  const route = routeOf(dungeon, entry, farthest.at)
  const sighted = route.findIndex(tile => hall.some(({ kind, at }) => Math.hypot(tile.x - at.x, tile.y - at.y) <= huntKinds[kind]!.sightRange!))
  const aisle = route.filter(areaOf(hall))
  const { x, y } = hall[0]!.at
  return { name: `${x},${y}`, hall, outside: route[sighted - 1]!, middle: aisle[Math.floor((aisle.length - 1) / 2)]!, deep: aisle.at(-1)! }
}

/** 八座大廳，離野外入口由近到遠。 */
const approaches = packsOf(skeletons).filter(pack => pack.length >= 5).map(approach)
  .sort((a, b) => stepsFromEntry(a.hall) - stepsFromEntry(b.hall))
const { hall, middle, deep } = approaches[0]!

function start(world: World, classId: string, seed: number, player: Tile & { mapId: string }) {
  return createGame({
    world, random: mulberry32(seed), monsterKinds: huntKinds, items, skills, classes: adventureClasses, weaponTypes, equipmentSlots,
    enhancement: enhancementData, hitReactions: true, idlePatrol: true, autoCollectLoot: true,
    ...(world.zones.length ? { quests } : {}),
    save: { ...fixtures.get(classId)!, player },
  })
}

/** 進正式的地城；spawns 給了就只留這些生成點。 */
function enter(classId: string, seed: number, at: Tile, spawns = dungeon.monsterSpawns) {
  const world = { ...huntWorld, maps: { ...huntWorld.maps, dungeon: { ...dungeon, monsterSpawns: spawns } } }
  return start(world, classId, seed, { mapId: 'dungeon', ...at })
}

/** 進固定的空曠測試場。 */
const spar = (classId: string, seed: number, at: Tile, spawns: readonly MonsterSpawn[]) =>
  start(singleMapWorld({ ...openHall, monsterSpawns: spawns }), classId, seed, { mapId: 'main', ...at })

const playerOf = (game: Game) => game.snapshot().character!
const chasing = (game: Game) => game.snapshot().monsters.filter(monster => monster.mode === 'aggro' && crowdSkeletons.includes(monster.kind))

function run(game: Game, ms: number) {
  for (let elapsed = 0; elapsed < ms; elapsed += stepMs) game.advance(stepMs)
}

/** 走到指定格，回傳花費的模擬時間。 */
function walkTo(game: Game, to: Tile) {
  game.dispatch({ type: 'move', to })
  let elapsed = 0
  let { player } = game.snapshot()
  while (elapsed < 20_000 && (player.x !== to.x || player.y !== to.y)) {
    game.advance(stepMs)
    elapsed += stepMs
    player = game.snapshot().player
  }
  expect(player).toMatchObject(to)
  return elapsed
}

/** 單挑一隻：只用普攻，焰語者改用火矢。回傳出手次數與打倒耗時。 */
function duel(classId: string, kind: string, seed: number) {
  const game = spar(classId, seed, { x: 11, y: 3 }, [{ kind, at: { x: 11, y: 4 } }])
  const firebolt = game.snapshot().hotbar.findIndex(entry => entry?.kind === 'skill' && entry.skill.id === 'firebolt')
  let swings = 0
  for (let elapsed = 0; elapsed < 30_000; elapsed += stepMs) {
    if (classId !== 'flamespeaker') game.dispatch({ type: 'attack', monsterId: 1 })
    else if (game.snapshot().castRemainingMs === undefined) game.dispatch({ type: 'use-hotbar', slot: firebolt, monsterId: 1 })
    game.advance(stepMs)
    for (const event of game.drainEvents()) {
      if (event.type === 'attack' && event.attacker.kind === 'player') swings++
      if (event.type === 'killed') return { swings, ms: elapsed + stepMs }
    }
  }
  throw new Error('30 秒內打不倒：' + classId + ' ' + kind)
}

const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

it.each(classIds)('%s 平均 3 到 4 下、約 3 秒打倒鏽劍骷髏，斷盾骷髏略硬', classId => {
  const rust = seeds.map(seed => duel(classId, 'rust-skeleton', seed))
  const shield = seeds.map(seed => duel(classId, 'shield-skeleton', seed))
  const swings = mean(rust.map(result => result.swings))
  expect(swings).toBeGreaterThanOrEqual(3)
  expect(swings).toBeLessThanOrEqual(4)
  expect(mean(rust.map(result => result.ms))).toBeGreaterThanOrEqual(1500)
  expect(mean(rust.map(result => result.ms))).toBeLessThanOrEqual(3500)
  expect(mean(shield.map(result => result.swings))).toBeGreaterThan(swings)
  expect(mean(shield.map(result => result.swings))).toBeLessThanOrEqual(5)
})

it.each(arrivals)('剛下樓站在 ($x, $y) 一分鐘，沒有骷髏追過來', arrival => {
  const game = enter('warden', 1, arrival)
  for (let elapsed = 0; elapsed < 60_000; elapsed += 500) {
    run(game, 500)
    expect(chasing(game)).toEqual([])
  }
})

describe.each(approaches)('以 $name 起算的大廳', ({ hall, outside, middle, deep }) => {
  // 5 隻的廳要全部引到才有 5 隻，所以深處只要求 4 隻。
  const crowd = hall.length >= 6 ? 5 : 4

  it.each(seeds)(`種子 %i：走到大廳中央引到 2 到 3 隻，衝到深處 ${crowd} 隻以上`, seed => {
    const game = enter('warden', seed, outside)
    walkTo(game, middle)
    run(game, 1000)
    expect(chasing(game).length).toBeGreaterThanOrEqual(2)
    expect(chasing(game).length).toBeLessThanOrEqual(3)
    walkTo(game, deep)
    run(game, 1000)
    expect(chasing(game).length).toBeGreaterThanOrEqual(crowd)
  })
})

const pack: readonly MonsterSpawn[] = [{ x: 8, y: 4 }, { x: 14, y: 4 }, { x: 11, y: 7 }].map(at => ({ kind: 'rust-skeleton', at }))

/** 被三隻圍住打到分出勝負；drinkBelow 是喝補血藥的 HP 比例，0 表示不喝。 */
function surrounded(classId: string, seed: number, { fight, drinkBelow }: { fight: boolean; drinkBelow: number }) {
  const game = spar(classId, seed, { x: 11, y: 4 }, pack)
  let lowest = 1
  let killed = 0
  for (let elapsed = 0; elapsed < 120_000 && killed < pack.length; elapsed += fight ? stepMs : 1000) {
    const prey = chasing(game)[0]
    if (fight && prey && game.snapshot().player.target === null) game.dispatch({ type: 'attack', monsterId: prey.id })
    const { hp, derived } = playerOf(game)
    if (hp < derived.hpMax * drinkBelow) game.dispatch({ type: 'use-item', itemId: 'hp-potion' })
    game.advance(fight ? stepMs : 1000)
    lowest = Math.min(lowest, playerOf(game).hp / derived.hpMax)
    for (const event of game.drainEvents()) {
      if (event.type === 'killed') killed++
      if (event.type === 'player-died') return { died: true, killed, lost: 1 }
    }
  }
  return { died: false, killed, lost: 1 - lowest }
}

it.each(seeds)('種子 %i：守爐衛被 3 隻圍住，只用普攻站得住但明顯掉血', seed => {
  const result = surrounded('warden', seed, { fight: true, drinkBelow: 0 })
  expect(result).toMatchObject({ died: false, killed: 3 })
  expect(result.lost).toBeGreaterThanOrEqual(0.25)
  expect(result.lost).toBeLessThanOrEqual(0.7)
})

it.each(others)('%s 被 3 隻圍住時喝水撐得住，站著不處理會死', classId => {
  for (const seed of seeds) {
    expect(surrounded(classId, seed, { fight: true, drinkBelow: 0.5 }), String(seed)).toMatchObject({ died: false, killed: 3 })
    expect(surrounded(classId, seed, { fight: false, drinkBelow: 0 }), String(seed)).toMatchObject({ died: true })
  }
  // 站著等死要模擬一分鐘以上、乘上 8 個種子，整套並行時會超過預設逾時。
}, 30_000)

it.each(classIds)('%s 被圍時退回樓梯走得掉，再下樓時沒有骷髏追著', classId => {
  const game = enter(classId, 1, middle)
  run(game, 3000)
  expect(chasing(game).length).toBeGreaterThan(0)
  game.dispatch({ type: 'move', to: gateTo('dungeon', 'field').at })
  for (let elapsed = 0; elapsed < 10_000 && game.snapshot().mapId === 'dungeon'; elapsed += stepMs) game.advance(stepMs)
  expect(game.snapshot().mapId).toBe('field')
  expect(playerOf(game).hp).toBeGreaterThan(0)
  run(game, 3000)
  game.dispatch({ type: 'move', to: gateTo('field', 'dungeon').at })
  for (let elapsed = 0; elapsed < 10_000 && game.snapshot().mapId === 'field'; elapsed += stepMs) game.advance(stepMs)
  expect(game.snapshot().mapId).toBe('dungeon')
  expect(chasing(game)).toEqual([])
})

/** 正式地圖上打 30 秒，把追擊或攻擊玩家的群外怪記進 outsiders。 */
function fightInHall(game: Game, outsiders: Set<string>) {
  function note(id: number) {
    const spawn = dungeon.monsterSpawns[id - 1]!
    if (!hall.includes(spawn)) outsiders.add(spawn.kind + ' ' + spawn.at.x + ',' + spawn.at.y)
  }
  for (let elapsed = 0; elapsed < 30_000; elapsed += stepMs) {
    const chasers = game.snapshot().monsters.filter(monster => monster.mode === 'aggro')
    for (const chaser of chasers) note(chaser.id)
    if (chasers[0] && game.snapshot().player.target === null) game.dispatch({ type: 'attack', monsterId: chasers[0].id })
    const { hp, derived } = playerOf(game)
    if (hp < derived.hpMax * 0.5) game.dispatch({ type: 'use-item', itemId: 'hp-potion' })
    game.advance(stepMs)
    for (const event of game.drainEvents()) {
      if (event.type === 'attack' && event.attacker.kind === 'monster') note(event.attacker.id)
      expect(event.type).not.toBe('player-died')
    }
  }
}

// 各種子出發前停留的時間不同，廳外的巡邏走到的位置也就不同。
it.each(seeds)('種子 %i：進廳後在中央與深處各打 30 秒，追擊與攻擊玩家的只有這一群', seed => {
  const game = enter('warden', seed, entry)
  run(game, (seed - 1) * 5000)
  const outsiders = new Set<string>()
  for (const at of [middle, deep]) {
    walkTo(game, at)
    fightInHall(game, outsiders)
  }
  expect([...outsiders]).toEqual([])
})

it('在最西側的斷盾哨位打 30 秒，不引到別的群', () => {
  const { at } = hall.filter(spawn => spawn.kind === 'shield-skeleton').reduce((west, spawn) => (spawn.at.x < west.at.x ? spawn : west))
  const outsiders = new Set<string>()
  fightInHall(enter('warden', 1, at), outsiders)
  expect([...outsiders]).toEqual([])
})

it('跑遠後骷髏照規則放棄追擊', () => {
  const game = enter('warden', 1, deep, skeletons)
  run(game, 1000)
  expect(chasing(game).length).toBeGreaterThan(0)
  walkTo(game, entry)
  run(game, 20_000)
  expect(chasing(game)).toEqual([])
})
