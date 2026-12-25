import { describe, expect, it } from 'vitest'
import { huntKinds, huntWorld } from '../data/hunts'
import { world } from '../data/world'
import { inRect, isWalkable, terrainAt, type GameMap, type Tile } from './map'
import { chebyshev } from './sight'
import { aggressive, cellsOf, crowding, gameAt, reach, rect, steps, walkableIn, walled } from './test-layout'
import { landing, packsOf, spawnOf } from './test-places'
import { distancesFrom } from './world-paths'

// 熄燈聖殿 3F「殘燼聖壇」的格局驗收：西南上樓口 → 東北 14×14 聖壇，純深處精銳與三間化身獵物密殿。
const altar = world.maps.altar!
const vaults = [
  { kind: 'hunt-cinder-titan', room: rect(5, 6, 13, 12) },
  { kind: 'hunt-frost-werewolf', room: rect(57, 54, 11, 12) },
  { kind: 'hunt-harbor-bulwark', room: rect(19, 48, 9, 9) },
]
const ante = rect(59, 22, 8, 8)
const hallway = rect(61, 16, 4, 6)
const bossRoom = rect(56, 2, 14, 14)
const arena = rect(58, 2, 10, 14)
const quiet = [bossRoom, hallway, ante]

const reaches = (map: GameMap, from: Tile, to: Tile) => distancesFrom(map, [from]).has(to.x + ',' + to.y)
const stairs = altar.portals.filter(portal => portal.to === 'sanctum').map(portal => portal.at)
const arrival = landing('sanctum', 'altar')
const door = walkableIn(altar, rect(hallway.x, hallway.y, hallway.width, 1))
const boss = spawnOf('altar', 'dimlight-highpriest')

describe('殘燼聖壇的格局', () => {
  it('72×72，沒有孤島，西南上樓口兩格寬且北側靠直牆', () => {
    expect([altar.width, altar.height]).toEqual([72, 72])
    expect(altar.entrance).toEqual(arrival)
    expect(distancesFrom(altar, [arrival]).size).toBe(walkableIn(altar, rect(0, 0, 72, 72)).length)
    expect(stairs.map(at => [at.x - stairs[0]!.x, at.y - stairs[0]!.y])).toEqual([[0, 0], [1, 0]])
    for (const up of stairs) expect(terrainAt(altar, { x: up.x, y: up.y - 1 })).toBe('building')
    expect(Math.min(...stairs.map(at => chebyshev(at, arrival)))).toBeLessThanOrEqual(3)
    expect(isWalkable(altar, arrival) && !stairs.some(at => chebyshev(at, arrival) === 0)).toBe(true)
  })

  it('上樓口到首領房門口 80 到 95 步', () => {
    for (const up of stairs) {
      const best = Math.min(...door.map(cell => steps(altar, up, cell)))
      expect(best).toBeGreaterThanOrEqual(80)
      expect(best).toBeLessThanOrEqual(95)
    }
  })

  it('8×8 前室、寬 4 長 6 的直廊、14×14 聖壇，兩側各 4 根柱子、中間淨空 10 格寬', () => {
    expect(walkableIn(altar, ante)).toHaveLength(64 - 2)
    expect(walkableIn(altar, hallway)).toHaveLength(24)
    for (let y = hallway.y; y < hallway.y + hallway.height; y++) {
      expect(isWalkable(altar, { x: hallway.x - 1, y }) || isWalkable(altar, { x: hallway.x + hallway.width, y })).toBe(false)
    }
    expect(walkableIn(altar, bossRoom)).toHaveLength(196 - 8)
    const pillars = cellsOf(bossRoom).filter(tile => terrainAt(altar, tile) === 'ruin')
    expect(pillars.map(at => at.x)).toEqual([57, 68, 57, 68, 57, 68, 57, 68])
    expect(walkableIn(altar, arena)).toHaveLength(140)
  })

  it('前室到熄燈大祭司腳邊鋪兩格寬的石道，前室內側兩角各一座火盆', () => {
    const lane = [hallway.x + 1, hallway.x + 2]
    for (let y = boss.y + 4; y < ante.y + ante.height - 2; y++) {
      expect(lane.map(x => terrainAt(altar, { x, y })), String(y)).toEqual(['road', 'road'])
    }
    expect([ante.x, ante.x + ante.width - 1].map(x => terrainAt(altar, { x, y: ante.y }))).toEqual(['ruin', 'ruin'])
  })

  it('首領房只有直廊一個入口，熄燈大祭司走路距離比所有一般怪與獵物都遠', () => {
    expect(altar.bossSpawns).toEqual([{ id: 'temple-boss', kind: 'dimlight-highpriest', at: boss }])
    const cut = walled(altar, tile => inRect(hallway, tile))
    expect(walkableIn(altar, bossRoom).some(tile => reaches(cut, arrival, tile))).toBe(false)
    const distance = distancesFrom(altar, [arrival])
    for (const spawn of huntWorld.maps.altar!.monsterSpawns) {
      expect(distance.get(spawn.at.x + ',' + spawn.at.y)!).toBeLessThan(distance.get(boss.x + ',' + boss.y)!)
    }
  })

  it('熄燈長夜（半徑 4，前搖 2 秒）：從首領座與淨空區 3 格內皆可走得出範圍', () => {
    const { radius } = huntKinds['dimlight-highpriest']!.spells![0]!.skill.shape as { radius: number }
    const castMs = huntKinds['dimlight-highpriest']!.spells![0]!.skill.castMs!
    const inside = walkableIn(altar, bossRoom)
    const center = walkableIn(altar, arena)
    expect([radius, castMs]).toEqual([4, 2000])
    const room = walled(altar, tile => !inRect(bossRoom, tile))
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

const spawns = altar.monsterSpawns
const elites = ['altar-griffin', 'cinder-giant', 'dimlight-knight', 'fallen-gargoyle']
const packs = packsOf(spawns)

describe('殘燼聖壇的怪物配置', () => {
  it('只放四種精銳，單隻或成對，約 36–46 格一隻（不含首領房、直廊與前室）', () => {
    expect([...new Set(spawns.map(spawn => spawn.kind))].sort()).toEqual(elites)
    for (const pack of packs) expect(pack.length, JSON.stringify(pack)).toBeLessThanOrEqual(2)
    const area = walkableIn(altar, rect(0, 0, 72, 72)).filter(tile => !quiet.some(room => inRect(room, tile)))
    const perMonster = area.length / spawns.length
    expect(perMonster).toBeGreaterThanOrEqual(36)
    expect(perMonster).toBeLessThanOrEqual(46)
  })

  it('首領房、直廊與前室沒有一般怪，怪群碰不到這三處與上樓口落腳點', () => {
    const guarded = [...quiet.flatMap(room => walkableIn(altar, room)), arrival, ...stairs]
    for (const pack of packs) {
      for (const spawn of pack) {
        expect(quiet.some(room => inRect(room, spawn.at)), JSON.stringify(spawn)).toBe(false)
        if (pack.length === 1 && !aggressive(spawn)) continue
        for (const tile of guarded) expect(chebyshev(spawn.at, tile), JSON.stringify([spawn, tile])).toBeGreaterThan(reach(spawn))
      }
    }
    expect(packs.filter(pack => pack.length === 2).flatMap(pack => crowding(spawns, pack))).toEqual([])
  })

  it.each(vaults)('獵物密殿 $kind 獨佔且封口後只有牠走不到，港灣盾將歸屬深處', ({ kind, room }) => {
    const quarry = spawnOf('altar', kind)
    expect(inRect(room, quarry)).toBe(true)
    const around = rect(room.x - 1, room.y - 1, room.width + 2, room.height + 2)
    const shut = walled(altar, tile => inRect(around, tile) && !inRect(room, tile))
    const reached = distancesFrom(shut, [arrival])
    const lost = huntWorld.maps.altar!.monsterSpawns.filter(spawn => !reached.has(spawn.at.x + ',' + spawn.at.y))
    expect(lost.map(spawn => spawn.kind)).toEqual([kind])
    for (const spawn of spawns.filter(aggressive)) {
      for (const tile of walkableIn(altar, room)) expect(chebyshev(spawn.at, tile), JSON.stringify([spawn, tile])).toBeGreaterThan(reach(spawn))
    }
    const zone = huntWorld.zones.find(zone => zone.id === 'dim-temple')!
    expect(zone.deep).toContain(kind)
    expect(zone.shallow).not.toContain(kind)
  })

  it.each([
    ['門口', { x: boss.x, y: hallway.y }],
    ['直廊', { x: boss.x, y: hallway.y + hallway.height / 2 }],
    ['前室', { x: boss.x, y: ante.y + ante.height / 2 }],
  ])('站在%s一分鐘，沒有一般怪追來', (_, at) => {
    const game = gameAt('altar', at)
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
