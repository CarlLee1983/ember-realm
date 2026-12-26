import { describe, expect, it } from 'vitest'
import { huntKinds, huntWorld } from '../data/hunts'
import { world } from '../data/world'
import { inRect, isWalkable, terrainAt, type GameMap, type Tile } from './map'
import { chebyshev } from './sight'
import { cellsOf, gameAt, reach, rect, steps, walkableIn, walled } from './test-layout'
import { landing, spawnOf } from './test-places'
import { distancesFrom } from './world-paths'

// 逆潮水道 2F「深閘閥室」的格局驗收：64×64 全石磚＋銅邊暗水溝，雙線內渠環廊 → 東北 14×14 首領閥廳。
const cistern = world.maps.cistern!
const ante = rect(51, 22, 8, 8)
const hallway = rect(53, 16, 4, 6)
const bossRoom = rect(48, 2, 14, 14)
const arena = rect(50, 2, 10, 14)
const quiet = [bossRoom, hallway, ante]

const reaches = (map: GameMap, from: Tile, to: Tile) => distancesFrom(map, [from]).has(to.x + ',' + to.y)
const stairs = cistern.portals.filter(portal => portal.to === 'sluice').map(portal => portal.at)
const arrival = landing('sluice', 'cistern')
const door = walkableIn(cistern, rect(hallway.x, hallway.y, hallway.width, 1))
const boss = spawnOf('cistern', 'valve-colossus')

describe('深閘閥室的格局', () => {
  it('64×64，無水格、無孤島，西南上樓口兩格寬且北側靠直牆', () => {
    expect([cistern.width, cistern.height]).toEqual([64, 64])
    expect(cistern.entrance).toEqual(arrival)
    expect(cistern.terrain.flat().includes('water')).toBe(false)
    expect(distancesFrom(cistern, [arrival]).size).toBe(walkableIn(cistern, rect(0, 0, 64, 64)).length)
    expect(stairs.map(at => [at.x - stairs[0]!.x, at.y - stairs[0]!.y])).toEqual([[0, 0], [1, 0]])
    for (const up of stairs) expect(terrainAt(cistern, { x: up.x, y: up.y - 1 })).toBe('building')
    expect(Math.min(...stairs.map(at => chebyshev(at, arrival)))).toBeLessThanOrEqual(3)
    expect(isWalkable(cistern, arrival) && !stairs.some(at => chebyshev(at, arrival) === 0)).toBe(true)
  })

  it('上樓口到首領房門口 75 到 90 步，截斷西北或東南任一主走道仍到得了', () => {
    for (const up of stairs) {
      const best = Math.min(...door.map(cell => steps(cistern, up, cell)))
      expect(best).toBeGreaterThanOrEqual(75)
      expect(best).toBeLessThanOrEqual(90)
    }
    const nwCut = walled(cistern, tile => inRect(rect(18, 10, 6, 4), tile))
    const seCut = walled(cistern, tile => inRect(rect(37, 56, 6, 4), tile))
    expect(door.some(cell => reaches(nwCut, arrival, cell))).toBe(true)
    expect(door.some(cell => reaches(seCut, arrival, cell))).toBe(true)
  })

  it('8×8 前室、寬 4 長 6 直廊、14×14 閥廳，兩側各 4 根柱子、中間淨空 10 格寬', () => {
    expect(walkableIn(cistern, ante)).toHaveLength(64 - 2)
    expect(walkableIn(cistern, hallway)).toHaveLength(24)
    for (let y = hallway.y; y < hallway.y + hallway.height; y++) {
      expect(isWalkable(cistern, { x: hallway.x - 1, y }) || isWalkable(cistern, { x: hallway.x + hallway.width, y })).toBe(false)
    }
    expect(walkableIn(cistern, bossRoom)).toHaveLength(196 - 8)
    const pillars = cellsOf(bossRoom).filter(tile => terrainAt(cistern, tile) === 'ruin')
    expect(pillars.map(at => at.x)).toEqual([49, 60, 49, 60, 49, 60, 49, 60])
    expect(walkableIn(cistern, arena)).toHaveLength(140)
  })

  it('前室到閘心巨像腳邊鋪兩格寬石道，前室內側兩角各一座火盆', () => {
    const lane = [hallway.x + 1, hallway.x + 2]
    for (let y = boss.y + 4; y < ante.y + ante.height - 2; y++) {
      expect(lane.map(x => terrainAt(cistern, { x, y })), String(y)).toEqual(['road', 'road'])
    }
    expect([ante.x, ante.x + ante.width - 1].map(x => terrainAt(cistern, { x, y: ante.y }))).toEqual(['ruin', 'ruin'])
  })

  it('首領房只有直廊一個入口，閘心巨像走路距離比所有一般怪都遠', () => {
    expect(cistern.bossSpawns).toEqual([{ id: 'sluice-boss', kind: 'valve-colossus', at: boss }])
    const cut = walled(cistern, tile => inRect(hallway, tile))
    expect(walkableIn(cistern, bossRoom).some(tile => reaches(cut, arrival, tile))).toBe(false)
    const distance = distancesFrom(cistern, [arrival])
    for (const spawn of huntWorld.maps.cistern!.monsterSpawns) {
      expect(distance.get(spawn.at.x + ',' + spawn.at.y)!).toBeLessThan(distance.get(boss.x + ',' + boss.y)!)
    }
  })

  it('閘心噴流（半徑 3，前搖 2 秒）：從首領座與淨空區 3 格內皆可走得出範圍', () => {
    const { radius } = huntKinds['valve-colossus']!.spells![0]!.skill.shape as { radius: number }
    const castMs = huntKinds['valve-colossus']!.spells![0]!.skill.castMs!
    const inside = walkableIn(cistern, bossRoom)
    const center = walkableIn(cistern, arena)
    expect([radius, castMs]).toEqual([3, 2000])
    const room = walled(cistern, tile => !inRect(bossRoom, tile))
    const walks = new Map(inside.map(tile => [tile.x + ',' + tile.y, distancesFrom(room, [tile])] as const))
    const bossOut = inside.filter(tile => chebyshev(tile, boss) === radius + 1)
    for (const under of inside.filter(tile => chebyshev(tile, boss) <= radius)) {
      const best = Math.min(...bossOut.map(tile => walks.get(under.x + ',' + under.y)!.get(tile.x + ',' + tile.y)!))
      expect(best * 240, JSON.stringify(under)).toBeLessThanOrEqual(castMs)
    }
    for (const caster of inside) {
      const out = inside.filter(tile => chebyshev(tile, caster) === radius + 1)
      for (const under of center.filter(tile => chebyshev(tile, caster) <= 3)) {
        const best = Math.min(...out.map(tile => walks.get(under.x + ',' + under.y)!.get(tile.x + ',' + tile.y)!))
        expect(best * 240, JSON.stringify([caster, under])).toBeLessThanOrEqual(castMs)
      }
    }
  })
})

const spawns = cistern.monsterSpawns

describe('深閘閥室的怪物配置', () => {
  it('只放純深處 2 種怪（tide-caller、gear-guard），總數 >= 12，兩兩距離 >= 3', () => {
    expect([...new Set(spawns.map(spawn => spawn.kind))].sort()).toEqual(['gear-guard', 'tide-caller'])
    expect(spawns.length).toBeGreaterThanOrEqual(12)
    for (let i = 0; i < spawns.length; i++) {
      for (let j = i + 1; j < spawns.length; j++) {
        expect(chebyshev(spawns[i]!.at, spawns[j]!.at)).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('首領房、直廊與前室沒有一般怪，怪群碰不到這三處與上樓口落腳點', () => {
    const guarded = [...quiet.flatMap(room => walkableIn(cistern, room)), arrival, ...stairs]
    for (const spawn of spawns) {
      expect(quiet.some(room => inRect(room, spawn.at)), JSON.stringify(spawn)).toBe(false)
      for (const tile of guarded) {
        expect(chebyshev(spawn.at, tile), JSON.stringify([spawn, tile])).toBeGreaterThan(reach(spawn))
      }
    }
  })

  it.each([
    ['門口', { x: boss.x, y: hallway.y }],
    ['直廊', { x: boss.x, y: hallway.y + hallway.height / 2 }],
    ['前室', { x: boss.x, y: ante.y + ante.height / 2 }],
  ])('站在%s一分鐘，沒有一般怪追來', (_, at) => {
    const game = gameAt('cistern', at)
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
