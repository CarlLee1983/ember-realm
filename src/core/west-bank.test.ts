import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { huntKinds, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { world as baseWorld } from '../data/world'
import { zoneFixture } from './balance-fixture'
import { balanceGear } from './balance-game'
import { createGame } from './game'
import { isWalkable, overlaps, portalAt, walkable, type Tile } from './map'
import { outdoorRegions, physicalMap, sameSpace, toWorld, withOverland } from './overland'
import { mulberry32 } from './random'
import type { SaveData } from './save'
import { chebyshev } from './sight'
import { routeOf } from './test-places'
import { isFloorZone } from './zones'
import { roadRoute, roadTiles, threats, walkRoute } from './test-roads'
import { distancesFrom, key } from './world-paths'

const world = withOverland(huntWorld)
const at = (mapId: string, tile: Tile) => toWorld(world, mapId, tile)
const land = physicalMap(world, 'town')
const spawnAt = (mapId: string) => physicalMap(world, mapId).spawn
const local = (mapId: string) => huntWorld.maps[mapId]!
const zoneOf = (id: string) => huntWorld.zones.find(z => z.id === id)!

function arrive(mapId: string, tile: Tile, save: SaveData = zoneFixture('warden', 'rust-waste'), seed = 1) {
  return createGame({
    ...balanceGear, equipmentSlots: balanceGear.slots, world, monsterKinds: huntKinds, skills, classes, quests,
    random: mulberry32(seed), save: { ...save, player: { mapId, ...tile } },
  })
}

describe('西岸、鹽風灘與引燈港在大陸上', () => {
  it('西岸 (42,114) 42×56、鹽風灘 (0,122) 42×38、引燈港 (2,160) 28×24，除了據點蓋過野外之外不重疊', () => {
    const regions = outdoorRegions(world)
    const place = (id: string) => regions.find(r => r.id === id)
    // spec「大陸格局」表
    expect(place('wastes-west')).toMatchObject({ x: 42, y: 114, width: 42, height: 56 })
    expect(place('shoal')).toMatchObject({ x: 0, y: 122, width: 42, height: 38 })
    expect(place('port')).toMatchObject({ x: 2, y: 160, width: 28, height: 24 })
    for (const id of ['wastes-west', 'shoal', 'port']) expect(sameSpace(world, id, 'ferry'), id).toBe(true)
    const overlapping = regions.flatMap((a, i) => regions.slice(i + 1)
      .filter(b => overlaps(a, b) && !world.maps[a.id]!.settlement === !world.maps[b.id]!.settlement)
      .map(b => a.id + '/' + b.id))
    expect(overlapping).toEqual([])
  })

  it('西岸屬鏽蝕荒原、綁定餘燼渡，不放首領與獵物；入口在荒原東塊那一側', () => {
    const zone = zoneOf('rust-waste')
    expect(zone.settlement).toBe('ember-ferry')
    expect(zone.maps.map(m => m.mapId)).toContain('wastes-west')
    const west = local('wastes-west')
    expect(west.bossSpawns).toEqual([])
    expect(west.monsterSpawns.filter(s => s.timerId)).toEqual([])
    expect(west.entrance!.x).toBeGreaterThan(west.width - 4)
    expect(portalAt(west, west.entrance!)).toBeUndefined()
  })

  it('引燈港北門接鹽風灘、南門接折桅船塢，船塢北口回引燈港', () => {
    const port = local('port')
    expect(port.portals.map(p => [p.at.y, p.to])).toEqual([[0, 'shoal'], [0, 'shoal'], [23, 'dock'], [23, 'dock']])
    expect(local('dock').portals.filter(p => p.at.y === 0).map(p => p.to)).toEqual(['port', 'port'])
  })

  it('餘燼渡到引燈港是白模的 118 步上下，且四條據點路線最長不超過最短的 1.6 倍，各走 20 到 40 秒', () => {
    const roads = [['town', 'ferry'], ['ferry', 'keep'], ['ferry', 'port'], ['town', 'keep']] as const
    const steps = roads.map(([a, b]) => routeOf(land, spawnAt(a), spawnAt(b)).length - 1)
    // spec「路線」表：白模 118 步，上下各留 5%。
    expect(steps[2]).toBeGreaterThanOrEqual(112)
    expect(steps[2]).toBeLessThanOrEqual(124)
    expect(Math.max(...steps) / Math.min(...steps)).toBeLessThanOrEqual(1.6)
    for (const count of steps) {
      expect(count * 240).toBeGreaterThanOrEqual(20_000)
      expect(count * 240).toBeLessThanOrEqual(40_000)
    }
  })
})

describe('戶外的多張圖是並排獵場，不是樓層', () => {
  it('荒原兩塊不是樓層，礦坑三層是', () => {
    expect(isFloorZone(world, zoneOf('rust-waste'))).toBe(false)
    expect(isFloorZone(world, zoneOf('dead-mine'))).toBe(true)
  })

  it('切區域矩形的多張圖不算樓層', () => {
    const [first, ...rest] = zoneOf('dead-mine').maps
    const rect = { x: 0, y: 0, width: 1, height: 1 }
    expect(isFloorZone(world, { ...zoneOf('dead-mine'), maps: [{ ...first!, rect }, ...rest] })).toBe(false)
  })
})

describe('聖殿南門封掉', () => {
  const temple = local('temple')
  const south = temple.height - 2 // 最底列是封住水門的牆
  const ends = temple.terrain[south]!.flatMap((kind, x) => kind === 'road' ? [{ x, y: south }] : [])

  it('聖殿沒有通往引燈港的切換點，南端主路兩格仍可站', () => {
    expect(temple.portals.filter(p => p.to === 'port')).toEqual([])
    expect(ends).toHaveLength(2)
    for (const at of ends) expect(isWalkable(temple, at)).toBe(true)
  })

  it.each(ends)('存檔站在聖殿南端 ($x, $y) 照常載入，走得回聖殿裡面', at => {
    const game = arrive('temple', at, zoneFixture('warden', 'dim-temple'))
    expect(game.snapshot()).toMatchObject({ mapId: 'temple', player: at })
    const inward = { x: at.x, y: at.y - 2 }
    expect(game.dispatch({ type: 'move', to: inward })).toEqual({ ok: true })
    game.advance(1000)
    expect(game.snapshot()).toMatchObject({ mapId: 'temple', player: inward })
  })
})

describe('官道與落腳點安全', () => {
  it.each(['wastes', 'wastes-west', 'shoal'])('%s 的官道兩側主動怪離路面夠遠或隔著擋視線的地形', id => {
    const road = roadTiles(world, id)
    expect(road.length).toBeGreaterThan(50)
    expect(threats(world, id, road)).toEqual([])
  })

  it('引燈港北門內外的落腳點不被主動怪看到', () => {
    const landings = (mapId: string, to: string) => local(mapId).portals.filter(p => p.to === to).map(p => at(to, p.arrival))
    const tiles = [...landings('port', 'shoal'), ...landings('shoal', 'port')]
    expect(tiles).toHaveLength(4)
    expect(threats(world, 'shoal', tiles)).toEqual([])
  })

  it('西岸與鹽風灘交界兩側 12 格內沒有主動怪', () => {
    const west = local('wastes-west')
    const border = west.terrain.flatMap((_, y) => isWalkable(west, { x: 0, y }) ? [at('wastes-west', { x: 0, y })] : [])
    expect(border.length).toBeGreaterThanOrEqual(2)
    const near = ['wastes-west', 'shoal'].flatMap(id => local(id).monsterSpawns
      .filter(s => huntKinds[s.kind]!.behaviour === 'aggressive')
      .filter(s => border.some(b => chebyshev(b, at(id, s.at)) < 12))
      .map(s => id + ' ' + s.kind))
    expect(near).toEqual([])
  })

  it.each([1, 2, 3])('種子 %i：沿官道從餘燼渡走到引燈港，沒有主動怪鎖定或出手', seed => {
    // 港口內部不改，北門那兩格是草地：官道走到鹽風灘南緣，接著從港裡的路面起算。
    const route = [
      ...roadRoute(land, spawnAt('ferry'), at('shoal', { x: 13, y: 37 })),
      ...roadRoute(land, at('port', { x: 11, y: 3 }), spawnAt('port')),
    ]
    const game = arrive('ferry', { x: 11, y: 3 }, zoneFixture('warden', 'rust-waste'), seed)
    expect(walkRoute(game, route, seed * 700)).toEqual([])
    expect(game.snapshot()).toMatchObject({ mapId: 'port' })
    expect(game.drainEvents().filter(e => e.type === 'attack' && e.attacker.kind === 'monster')).toEqual([])
  }, 60_000)
})

describe('怪物配置', () => {
  const open = (id: string) => baseWorld.maps[id]!.terrain.flat().filter(kind => walkable[kind]).length
  const zoneKinds = (id: string) => [...zoneOf(id).shallow, ...zoneOf(id).deep, ...zoneOf(id).tame].filter(k => !k.startsWith('hunt-'))

  it.each([
    // 改版前：鏽蝕荒原 1378 格可走、25 個一般生成點；鹽風灘 611 格、13 個。
    ['wastes-west', 'rust-waste', 25 / 1378],
    ['shoal', 'shoal', 13 / 611],
  ])('%s 的密度和改版前相近，種類是該區原有的', (mapId, zoneId, before) => {
    const spawns = baseWorld.maps[mapId]!.monsterSpawns
    expect(spawns.length / open(mapId)).toBeGreaterThan(before * 0.9)
    expect(spawns.length / open(mapId)).toBeLessThan(before * 1.1)
    expect(new Set(spawns.map(s => s.kind))).toEqual(new Set(zoneKinds(zoneId)))
  })

  it('鹽風灘首領沿用 id，離引燈港側入口比所有生成點都遠', () => {
    const shoal = local('shoal')
    const distances = distancesFrom(shoal, [shoal.entrance!])
    const boss = shoal.bossSpawns[0]!
    expect(shoal.bossSpawns).toHaveLength(1)
    expect(boss).toMatchObject({ id: 'shoal-boss', kind: 'shell-king' })
    expect(Math.max(...shoal.monsterSpawns.map(s => distances.get(key(s.at))!))).toBeLessThan(distances.get(key(boss.at))!)
  })
})

describe('回城與死亡', () => {
  it.each([
    ['wastes-west', 'rust-waste', 'ferry', 'ember-ferry'],
    ['shoal', 'shoal', 'port', 'port'],
  ])('在 %s 回城與死亡都回自己的據點', (mapId, zoneId, town, settlement) => {
    const save = zoneFixture('warden', zoneId)
    const entrance = local(mapId).entrance!
    const carrying = { ...save, inventory: { ...save.inventory, pack: [{ itemId: 'return-scroll', enhancement: 0, quantity: 1 }] } }
    const game = arrive(mapId, entrance, carrying)
    expect(game.snapshot()).toMatchObject({ mapId, boundSettlement: settlement })
    expect(game.dispatch({ type: 'use-item', itemId: 'return-scroll' })).toEqual({ ok: true })
    expect(game.snapshot()).toMatchObject({ mapId: town, player: spawnAt(town) })

    const prey = local(mapId).monsterSpawns.find(s => huntKinds[s.kind]!.behaviour === 'aggressive')!
    const wounded = arrive(mapId, prey.at, { ...save, character: { ...save.character, hp: 1 }, inventory: { ...save.inventory, equipment: {} } })
    for (let t = 0; t < 60_000 && wounded.snapshot().mapId !== town; t += 200) wounded.advance(200)
    expect(wounded.drainEvents()).toContainEqual(expect.objectContaining({ type: 'player-died', mapId }))
    expect(wounded.snapshot()).toMatchObject({ mapId: town, player: spawnAt(town) })
  })
})
