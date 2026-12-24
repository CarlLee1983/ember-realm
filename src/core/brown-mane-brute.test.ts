import { expect, it } from 'vitest'
import { adventureClasses } from '../adventure'
import { enhancementData } from '../data/enhancement'
import { equipmentSlots } from '../data/equipment'
import { huntKinds, huntWorld } from '../data/hunts'
import { profiles } from '../data/impact-profiles'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { crowdSkeletons } from '../data/monsters-wildlife'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { weaponTypes } from '../data/weapons'
import { trainingZones } from '../data/zones'
import { zoneFixture } from './balance-fixture'
import type { GameEvent } from './events'
import { createGame, type Game } from './game'
import { entryChance } from './loot'
import type { MonsterSpawn, Tile } from './map'
import { Pathfinder } from './pathfinding'
import { mulberry32, type Random } from './random'
import { chebyshev as gap } from './sight'
import { beside, gateTo, landing, packsOf, routeOf } from './test-places'
import { singleMapWorld } from './test-support'
import { openHall } from './test-worlds'

// 褐鬃蠻妖的驗收：10 級進場夾具加正式怪物資料，經核心入口操作。
// 分群與引怪用正式地圖，位置從地圖資料查；單挑、重擊與被圍的節奏用固定的空曠測試場。
const id = 'brown-mane-brute'
const smash = '掄棒重砸'
const seeds = [1, 2, 3, 4, 5, 6, 7, 8]
const classIds = ['warden', 'ashhunter', 'flamespeaker', 'smokewalker', 'bladedancer', 'lampbearer']
const stepMs = 250
const dungeon = huntWorld.maps.dungeon
const brutes = dungeon.monsterSpawns.filter(spawn => spawn.kind === id)
const finder = new Pathfinder(dungeon)
const packs = packsOf(brutes)
const fixtures = new Map(classIds.map(classId => [classId, zoneFixture(classId, 'dungeon')]))

/** spawns 給了就進固定的空曠測試場，只放這些怪；不給就是正式的地城。 */
interface Entry { at: Tile; spawns?: readonly MonsterSpawn[]; random?: Random; learned?: readonly string[] }

function enter(classId: string, { at, spawns, random = mulberry32(1), learned = [] }: Entry) {
  const world = spawns ? singleMapWorld({ ...openHall, monsterSpawns: spawns }) : huntWorld
  const save = fixtures.get(classId)!
  return createGame({
    world, random, monsterKinds: huntKinds, items, skills, classes: adventureClasses, weaponTypes, equipmentSlots,
    enhancement: enhancementData, ...(spawns ? {} : { quests }), hitReactions: true, idlePatrol: true, autoCollectLoot: true,
    save: { ...save, learnedSkills: [...save.learnedSkills, ...learned], player: { mapId: spawns ? 'main' : 'dungeon', ...at } },
  })
}

const playerOf = (game: Game) => game.snapshot().character!
const chasing = (game: Game) => game.snapshot().monsters.filter(monster => monster.mode === 'aggro' && monster.kind === id)
const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

it('褐鬃蠻妖分成 3 群、每群 2 到 3 隻，群與群隔開，可達且與其他生成點至少隔 3 格', () => {
  expect(packs.map(group => group.length).sort()).toEqual([2, 2, 3])
  for (const spawn of brutes) {
    expect(finder.reaches(dungeon.spawn, spawn.at), spawn.at.x + ',' + spawn.at.y).toBe(true)
    for (const other of dungeon.monsterSpawns) if (other !== spawn) expect(gap(other.at, spawn.at)).toBeGreaterThanOrEqual(3)
  }
})

it('是地城淺處的主動怪，被替換的淺處怪在地城其他位置仍遇得到', () => {
  const zone = trainingZones.find(zone => zone.id === 'dungeon')!
  expect(zone.shallow).toContain(id)
  expect(monsterKinds[id]).toMatchObject({ name: '褐鬃蠻妖', behaviour: 'aggressive' })
  const living = new Set(zone.maps.flatMap(({ mapId }) => huntWorld.maps[mapId]!.monsterSpawns.map(spawn => spawn.kind)))
  for (const kind of ['magma-imp', 'slag-bat', 'tile-slime', 'bellows-tick']) expect([...living]).toContain(kind)
})

it.each(seeds)('種子 %i：走近一群只引到那一群', seed => {
  for (const pack of packs) {
    const lead = pack.reduce((a, b) => (b.at.y < a.at.y ? b : a))
    const game = enter('warden', { at: beside(dungeon, lead.at), random: mulberry32(seed) })
    for (let elapsed = 0; elapsed < 3000; elapsed += stepMs) game.advance(stepMs)
    const pulled = chasing(game).length
    expect(pulled, lead.at.x + ',' + lead.at.y).toBeGreaterThanOrEqual(2)
    expect(pulled, lead.at.x + ',' + lead.at.y).toBeLessThanOrEqual(pack.length)
  }
})

it('任兩群都遠到沒有一格會同時落進兩群的警戒範圍，巡邏時也一樣', () => {
  const reach = (spawn: MonsterSpawn) => monsterKinds[id]!.sightRange! + spawn.patrolRadius!
  for (const [index, group] of packs.entries()) {
    for (const other of packs.slice(index + 1)) {
      for (const a of group) for (const b of other) expect(gap(a.at, b.at), JSON.stringify([a.at, b.at])).toBeGreaterThan(reach(a) + reach(b))
    }
  }
})

/** 最靠近的兩群之間：離其中一群的某隻剛好 4 格、離另一群最近的可走格。 */
const between = (() => {
  const pairs = packs.flatMap((a, index) => packs.slice(index + 1).flatMap(b => a.flatMap(from => b.map(to => ({ from: from.at, to: to.at })))))
  const { from, to } = pairs.reduce((best, pair) => (gap(pair.from, pair.to) < gap(best.from, best.to) ? pair : best))
  return routeOf(dungeon, from, to).find(tile => gap(tile, from) === 4)!
})()

it.each(seeds)('種子 %i：站在相鄰兩群之間、看得到其中一群的位置，只會引到同一群', seed => {
  const game = enter('warden', { at: between, random: mulberry32(seed) })
  const pulled = new Set<number>()
  for (let elapsed = 0; elapsed < 5000; elapsed += stepMs) {
    game.advance(stepMs)
    for (const monster of chasing(game)) pulled.add(monster.id)
  }
  const groupOf = (monsterId: number) => packs.findIndex(group => group.includes(dungeon.monsterSpawns[monsterId - 1]!))
  expect(pulled.size).toBeGreaterThan(0)
  expect(new Set([...pulled].map(groupOf)).size).toBe(1)
})

it.each(seeds)('種子 %i：沿主路走到南端出口，不會引到蠻妖', seed => {
  const exit = landing('ferry', 'dungeon')
  // 只走經過蠻妖地盤的那一段，前面的北廳另有測試。
  const route = routeOf(dungeon, landing('field', 'dungeon'), exit)
  const near = route.findIndex(tile => brutes.some(({ at }) => gap(at, tile) <= 7))
  const game = enter('warden', { at: route[near]!, random: mulberry32(seed) })
  game.dispatch({ type: 'move', to: exit })
  for (let elapsed = 0; elapsed < 8000; elapsed += stepMs) {
    game.advance(stepMs)
    expect(chasing(game)).toEqual([])
  }
  expect(game.snapshot().player).toMatchObject(exit)
})

/** 對怪物出手：普攻，焰語者改用主力法術火矢。 */
function strike(game: Game, classId: string, monsterId: number) {
  if (classId !== 'flamespeaker') return game.dispatch({ type: 'attack', monsterId })
  const slot = game.snapshot().hotbar.findIndex(entry => entry?.kind === 'skill' && entry.skill.id === 'firebolt')
  if (game.snapshot().castRemainingMs === undefined) game.dispatch({ type: 'use-hotbar', slot, monsterId })
}

/** 單挑一隻，回傳出手次數。 */
function duel(classId: string, seed: number) {
  const game = enter(classId, { at: { x: 11, y: 3 }, spawns: [{ kind: id, at: { x: 11, y: 4 } }], random: mulberry32(seed) })
  let swings = 0
  for (let elapsed = 0; elapsed < 30_000; elapsed += stepMs) {
    strike(game, classId, 1)
    game.advance(stepMs)
    for (const event of game.drainEvents()) {
      if (event.type === 'attack' && event.attacker.kind === 'player') swings++
      if (event.type === 'killed') return swings
    }
  }
  throw new Error('30 秒內打不倒：' + classId)
}

// 六職業的出手快慢不同，以全職業平均落在 6 到 7 下為準，單一職業不超出半下。
it('同區等級六職業平均 6 到 7 下打倒', () => {
  const swings = classIds.map(classId => mean(seeds.map(seed => duel(classId, seed))))
  expect(mean(swings)).toBeGreaterThanOrEqual(6)
  expect(mean(swings)).toBeLessThanOrEqual(7)
  for (const [index, value] of swings.entries()) {
    expect(value, classIds[index]).toBeGreaterThanOrEqual(5.5)
    expect(value, classIds[index]).toBeLessThanOrEqual(7.5)
  }
}, 30_000)

/** 亂數固定 0：怪物有重擊就放、命中必中。回傳剛起手的那一步。 */
function windUp(classId: string, learned: readonly string[] = []) {
  const game = enter(classId, { at: { x: 11, y: 3 }, spawns: [{ kind: id, at: { x: 11, y: 4 }, patrolRadius: 1 }], random: () => 0, learned })
  for (let elapsed = 0; elapsed < 10_000; elapsed += 100) {
    game.advance(100)
    const started = game.drainEvents().find(event => event.type === 'monster-spell-started')
    if (started) return { game, started }
  }
  throw new Error('沒有起手重擊')
}

function finishCast(game: Game) {
  const events: GameEvent[] = []
  for (let elapsed = 0; elapsed < 1500; elapsed += 100) {
    game.advance(100)
    events.push(...game.drainEvents())
  }
  return events
}

const smashes = (events: readonly GameEvent[]) => events.filter(event => event.type === 'monster-spell')

it('重擊前搖 1 秒並標出身周一圈；留在圈內挨打', () => {
  const { game, started } = windUp('warden')
  expect(started).toMatchObject({ name: smash, castMs: 1000 })
  expect(started.type === 'monster-spell-started' && started.tiles.length).toBe(9)
  const [hit] = smashes(finishCast(game))
  expect(hit).toMatchObject({ name: smash, targets: [{ target: { kind: 'player' } }] })
})

it('前搖中走出標出的範圍就打不到', () => {
  const { game } = windUp('warden')
  game.dispatch({ type: 'move', to: { x: 11, y: 1 } })
  expect(smashes(finishCast(game))).toMatchObject([{ name: smash, targets: [] }])
})

it('暈眩取消前搖中的重擊', () => {
  const { game } = windUp('warden', ['hearth-quake'])
  game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'hearth-quake' } })
  game.dispatch({ type: 'use-hotbar', slot: 0 })
  expect(game.snapshot().monsters[0]?.statuses.map(status => status.kind)).toContain('stun')
  expect(smashes(finishCast(game))).toEqual([])
})

it('沒有暈眩抗性，爐腹食人魔仍有 20', () => {
  expect(monsterKinds[id]!.statusResist?.stun ?? 0).toBe(0)
  expect(monsterKinds['kiln-ogre']!.statusResist?.stun).toBe(20)
})

it('沉默擋不住物理重擊', () => {
  const { game } = windUp('flamespeaker', ['hush'])
  game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'hush' } })
  game.dispatch({ type: 'use-hotbar', slot: 0, monsterId: 1 })
  expect(game.snapshot().monsters[0]?.statuses.map(status => status.kind)).toContain('silence')
  expect(smashes(finishCast(game))).toMatchObject([{ name: smash }])
})

it.each(classIds)('%s 被一群 3 隻圍住時喝水撐得住', classId => {
  const pack: readonly MonsterSpawn[] = [{ x: 8, y: 4 }, { x: 9, y: 7 }, { x: 7, y: 10 }].map(at => ({ kind: id, at, patrolRadius: 1 }))
  // 每場要模擬十幾秒到一分鐘的戰鬥，取前三個種子讓整支測試維持在 20 秒內。
  for (const seed of seeds.slice(0, 3)) {
    const game = enter(classId, { at: { x: 9, y: 4 }, spawns: pack, random: mulberry32(seed) })
    let killed = 0
    for (let elapsed = 0; elapsed < 120_000 && killed < pack.length; elapsed += stepMs) {
      const prey = chasing(game)[0]
      if (prey && (classId === 'flamespeaker' || game.snapshot().player.target === null)) strike(game, classId, prey.id)
      const { hp, derived } = playerOf(game)
      if (hp < derived.hpMax * 0.5) game.dispatch({ type: 'use-item', itemId: 'hp-potion' })
      game.advance(stepMs)
      for (const event of game.drainEvents()) {
        if (event.type === 'killed') killed++
        expect(event.type, String(seed)).not.toBe('player-died')
      }
    }
    expect(killed, String(seed)).toBe(pack.length)
  }
}, 30_000)

it('單隻獎勵高於骷髏，武器強化卷軸列為特產，機率在稀有度機率帶內', () => {
  const brute = monsterKinds[id]!
  for (const kind of crowdSkeletons) {
    const skeleton = monsterKinds[kind]!
    expect(brute.exp).toBeGreaterThan(skeleton.exp)
    expect(brute.loot!.gold!.min).toBeGreaterThan(skeleton.loot!.gold!.min)
    expect(brute.loot!.gold!.max).toBeGreaterThan(skeleton.loot!.gold!.max)
  }
  for (const itemId of ['weapon-enhance-scroll', 'blaze-weapon-scroll']) {
    const entry = brute.loot!.entries.find(entry => entry.itemId === itemId)!
    expect(entryChance(items, entry)).toBeCloseTo(itemId === 'weapon-enhance-scroll' ? 0.075 : 0.015, 8)
  }
})

it('肉身毛皮受擊、鈍器打擊聲與低沉叫聲', () => {
  expect(profiles[id]).toMatchObject({ body: 'fur', strike: 'blunt', cry: 'bellow' })
})
