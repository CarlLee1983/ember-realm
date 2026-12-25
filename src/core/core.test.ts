import { describe, expect, it } from 'vitest'
import { huntKinds, huntWorld } from '../data/hunts'
import { world } from '../data/world'
import { inRect, isWalkable, terrainAt, type GameMap, type Tile } from './map'
import { chebyshev } from './sight'
import { aggressive, cellsOf, crowding, gameAt, reach, rect, steps, walkableIn, walled } from './test-layout'
import { landing, packsOf, spawnOf } from './test-places'
import { distancesFrom } from './world-paths'

// 熄火礦坑 3F「熔核監工層」的格局驗收：西南上樓口 → 東北 14×14 監工鍛廳，純深處精銳與象翎偏室。
const core = world.maps.core!
const huntRoom = rect(5, 6, 13, 12)
const ante = rect(59, 22, 8, 8)
const hallway = rect(61, 16, 4, 6)
const bossRoom = rect(56, 2, 14, 14)
const quiet = [bossRoom, hallway, ante]

const reaches = (map: GameMap, from: Tile, to: Tile) => distancesFrom(map, [from]).has(to.x + ',' + to.y)
const stairs = core.portals.filter(portal => portal.to === 'shaft').map(portal => portal.at)
const arrival = landing('shaft', 'core')
const door = walkableIn(core, rect(hallway.x, hallway.y, hallway.width, 1))
const boss = spawnOf('core', 'snuffed-overseer')

describe('熔核監工層的格局', () => {
  it('72×72，沒有孤島，西南上樓口兩格寬且北側靠直牆', () => {
    expect([core.width, core.height]).toEqual([72, 72])
    expect(core.entrance).toEqual(arrival)
    expect(distancesFrom(core, [arrival]).size).toBe(walkableIn(core, rect(0, 0, 72, 72)).length)
    expect(stairs.map(at => [at.x - stairs[0]!.x, at.y - stairs[0]!.y])).toEqual([[0, 0], [1, 0]])
    for (const up of stairs) expect(terrainAt(core, { x: up.x, y: up.y - 1 })).toBe('building')
    expect(Math.min(...stairs.map(at => chebyshev(at, arrival)))).toBeLessThanOrEqual(3)
    expect(isWalkable(core, arrival) && !stairs.some(at => chebyshev(at, arrival) === 0)).toBe(true)
  })

  it('上樓口到首領房門口 80 到 95 步', () => {
    for (const up of stairs) {
      const best = Math.min(...door.map(cell => steps(core, up, cell)))
      expect(best).toBeGreaterThanOrEqual(80)
      expect(best).toBeLessThanOrEqual(95)
    }
  })

  it('8×8 前室、寬 4 長 6 的直廊、14×14 鍛廳，兩側各 4 根柱子、中間淨空 10 格寬', () => {
    expect(walkableIn(core, ante)).toHaveLength(64 - 2)
    expect(walkableIn(core, hallway)).toHaveLength(24)
    for (let y = hallway.y; y < hallway.y + hallway.height; y++) {
      expect(isWalkable(core, { x: hallway.x - 1, y }) || isWalkable(core, { x: hallway.x + hallway.width, y })).toBe(false)
    }
    expect(walkableIn(core, bossRoom)).toHaveLength(196 - 8)
    const pillars = cellsOf(bossRoom).filter(tile => terrainAt(core, tile) === 'ruin')
    expect(pillars.map(at => at.x)).toEqual([57, 68, 57, 68, 57, 68, 57, 68])
    expect(walkableIn(core, rect(58, 2, 10, 14))).toHaveLength(140)
  })

  it('前室到熄火監工腳邊鋪兩格寬的石道，前室內側兩角各一座火盆', () => {
    const lane = [hallway.x + 1, hallway.x + 2]
    for (let y = boss.y + 4; y < ante.y + ante.height - 2; y++) {
      expect(lane.map(x => terrainAt(core, { x, y })), String(y)).toEqual(['road', 'road'])
    }
    expect([ante.x, ante.x + ante.width - 1].map(x => terrainAt(core, { x, y: ante.y }))).toEqual(['ruin', 'ruin'])
  })

  it('首領房只有直廊一個入口，熄火監工走路距離比所有一般怪與獵物都遠', () => {
    expect(core.bossSpawns).toEqual([{ id: 'mine-boss', kind: 'snuffed-overseer', at: boss }])
    const cut = walled(core, tile => inRect(hallway, tile))
    expect(walkableIn(core, bossRoom).some(tile => reaches(cut, arrival, tile))).toBe(false)
    const distance = distancesFrom(core, [arrival])
    for (const spawn of huntWorld.maps.core!.monsterSpawns) {
      expect(distance.get(spawn.at.x + ',' + spawn.at.y)!).toBeLessThan(distance.get(boss.x + ',' + boss.y)!)
    }
  })

  it('站在鍛廳任一處被斷脈震爆瞄準，前搖期間都走得出半徑 4 的範圍', () => {
    const { radius } = huntKinds['snuffed-overseer']!.spells![0]!.skill.shape as { radius: number }
    const castMs = huntKinds['snuffed-overseer']!.spells![0]!.skill.castMs!
    const inside = walkableIn(core, bossRoom)
    expect(radius).toBe(4)
    const room = walled(core, tile => !inRect(bossRoom, tile))
    const walks = new Map(inside.map(tile => [tile, distancesFrom(room, [tile])] as const))
    for (const caster of inside) {
      for (const under of inside.filter(tile => chebyshev(tile, caster) <= radius)) {
        const out = inside.filter(tile => chebyshev(tile, caster) === radius + 1)
        const best = Math.min(...out.map(tile => walks.get(under)!.get(tile.x + ',' + tile.y)!))
        expect(best * 240, JSON.stringify([caster, under])).toBeLessThanOrEqual(castMs)
      }
    }
  })
})

const spawns = core.monsterSpawns
const elites = ['ember-miner', 'lodestone-maw', 'rock-centipede', 'vein-colossus']
const packs = packsOf(spawns)

describe('熔核監工層的怪物配置', () => {
  it('只放四種精銳，單隻或成對，約 36–46 格一隻（不含首領房、直廊與前室）', () => {
    expect([...new Set(spawns.map(spawn => spawn.kind))].sort()).toEqual(elites)
    for (const pack of packs) expect(pack.length, JSON.stringify(pack)).toBeLessThanOrEqual(2)
    const area = walkableIn(core, rect(0, 0, 72, 72)).filter(tile => !quiet.some(room => inRect(room, tile)))
    const perMonster = area.length / spawns.length
    expect(perMonster).toBeGreaterThanOrEqual(36)
    expect(perMonster).toBeLessThanOrEqual(46)
  })

  it('首領房、直廊與前室沒有一般怪，怪群碰不到這三處與上樓口落腳點', () => {
    const guarded = [...quiet.flatMap(room => walkableIn(core, room)), arrival, ...stairs]
    for (const pack of packs) {
      for (const spawn of pack) {
        expect(quiet.some(room => inRect(room, spawn.at)), JSON.stringify(spawn)).toBe(false)
        if (pack.length === 1 && !aggressive(spawn)) continue
        for (const tile of guarded) expect(chebyshev(spawn.at, tile), JSON.stringify([spawn, tile])).toBeGreaterThan(reach(spawn))
      }
    }
    expect(packs.filter(pack => pack.length === 2).flatMap(pack => crowding(spawns, pack))).toEqual([])
  })

  it('象翎獨佔西北角偏室：封住出口後只有牠走不到，且周圍主動怪碰不到偏室', () => {
    const quill = spawnOf('core', 'hunt-ivory-quill')
    expect(inRect(huntRoom, quill)).toBe(true)
    const around = rect(huntRoom.x - 1, huntRoom.y - 1, huntRoom.width + 2, huntRoom.height + 2)
    const shut = walled(core, tile => inRect(around, tile) && !inRect(huntRoom, tile))
    const reached = distancesFrom(shut, [arrival])
    const lost = huntWorld.maps.core!.monsterSpawns.filter(spawn => !reached.has(spawn.at.x + ',' + spawn.at.y))
    expect(lost.map(spawn => spawn.kind)).toEqual(['hunt-ivory-quill'])
    for (const spawn of spawns.filter(aggressive)) {
      for (const tile of walkableIn(core, huntRoom)) expect(chebyshev(spawn.at, tile), JSON.stringify([spawn, tile])).toBeGreaterThan(reach(spawn))
    }
  })

  it.each([
    ['門口', { x: boss.x, y: hallway.y }],
    ['直廊', { x: boss.x, y: hallway.y + hallway.height / 2 }],
    ['前室', { x: boss.x, y: ante.y + ante.height / 2 }],
  ])('站在%s一分鐘，沒有一般怪追來', (_, at) => {
    const game = gameAt('core', at)
    for (let second = 0; second < 60; second++) {
      game.advance(1000)
      for (const monster of game.snapshot().monsters.filter(monster => !monster.boss)) {
        expect(quiet.some(room => inRect(room, monster)), monster.kind).toBe(false)
      }
      expect(game.drainEvents().filter(event => event.type === 'attack' && event.attacker.kind === 'monster')).toEqual([])
    }
    expect(game.snapshot().player).toMatchObject(at)
  })
})
