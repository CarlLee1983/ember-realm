import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { huntKinds, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { world as baseWorld } from '../data/world'
import { zoneFixture } from './balance-fixture'
import { balanceGear } from './balance-game'
import { createGame } from './game'
import { walkable, type Tile } from './map'
import { outdoorRegions, physicalMap, toWorld, withOverland } from './overland'
import { mulberry32 } from './random'
import type { SaveData } from './save'
import { routeOf } from './test-places'
import { threats } from './test-roads'
import { distancesFrom, key } from './world-paths'

const world = withOverland(huntWorld)
const at = (mapId: string, tile: Tile) => toWorld(world, mapId, tile)
const land = physicalMap(world, 'town')
const local = (mapId: string) => huntWorld.maps[mapId]!
const dock = local('dock')
const portSpawn = physicalMap(world, 'port').spawn
const gates = (mapId: string, to: string) => local(mapId).portals.filter(p => p.to === to)
const fixture = zoneFixture('warden', 'dock')

function arrive(mapId: string, tile: Tile, save: SaveData = fixture, seed = 1) {
  return createGame({
    ...balanceGear, equipmentSlots: balanceGear.slots, world, monsterKinds: huntKinds, skills, classes, quests, random: mulberry32(seed),
    save: { ...save, player: { mapId, ...tile } },
  })
}

const walkTo = (game: ReturnType<typeof createGame>, to: Tile) => {
  expect(game.dispatch({ type: 'move', to })).toEqual({ ok: true })
  for (let t = 0; t < 120_000 && game.snapshot().player.destination; t += 200) game.advance(200)
  expect(game.snapshot().player).toMatchObject(to)
}

describe('折桅船塢在大陸上', () => {
  it('左上角 (2,184)、46×40', () => {
    // spec「大陸格局」表
    expect(outdoorRegions(world).find(r => r.id === 'dock')).toMatchObject({ x: 2, y: 184, width: 46, height: 40 })
  })

  it('整塊大陸沒有孤島：每張戶外圖可走的格子都從爐火鎮走得到', () => {
    const reached = distancesFrom(land, [physicalMap(world, 'town').spawn])
    for (const id of Object.keys(huntWorld.outdoors!)) {
      const map = local(id)
      const npcs = new Set(map.npcs.map(n => key(n.at)))
      const lost = map.terrain.flatMap((row, y) => row.flatMap((kind, x) =>
        walkable[kind] && !npcs.has(key({ x, y })) && !reached.has(key(at(id, { x, y }))) ? [key({ x, y })] : []))
      expect(lost, id).toEqual([])
    }
  })

  it('入口是引燈港南門外的落腳點，北口與引燈港成對', () => {
    expect(dock.entrance).toEqual({ x: 11, y: 1 })
    expect(gates('dock', 'port').map(p => [p.at, p.arrival])).toEqual([[{ x: 11, y: 0 }, { x: 11, y: 22 }], [{ x: 12, y: 0 }, { x: 12, y: 22 }]])
    expect(gates('port', 'dock').map(p => [p.at, p.arrival])).toEqual([[{ x: 11, y: 23 }, { x: 11, y: 1 }], [{ x: 12, y: 23 }, { x: 12, y: 1 }]])
  })

  it('從引燈港走進船塢再走回，不換場景', () => {
    const calm = arrive('port', { x: 11, y: 11 })
    walkTo(calm, at('dock', { x: 11, y: 3 }))
    walkTo(calm, at('port', { x: 11, y: 11 }))
    expect(calm.drainEvents().filter(e => e.type === 'map-changed')).toEqual([])
  })

  it('引燈港出生點到水道約 44 步、到回燈塔約 33 步', () => {
    const steps = (to: string) => gates('dock', to).map(p => routeOf(land, portSpawn, at('dock', p.at)).length - 1)
    // 票 23：白模 44 步與 33 步，上下 5% 或 2 步取較寬者。
    for (const count of steps('sluice')) expect(Math.abs(count - 44)).toBeLessThanOrEqual(2.2)
    for (const count of steps('tower')) expect(Math.abs(count - 33)).toBeLessThanOrEqual(2)
    expect(steps('sluice')).toHaveLength(2)
    expect(steps('tower')).toHaveLength(1)
  })

  it('水道入口在東南角、回燈塔入口在西側', () => {
    for (const { at: tile } of gates('dock', 'sluice')) {
      expect(tile.x).toBeGreaterThan(dock.width * .75)
      expect(tile.y).toBeGreaterThan(dock.height * .75)
    }
    for (const { at: tile } of gates('dock', 'tower')) expect(tile.x).toBeLessThan(3)
  })
})

describe('獨立場景的進出', () => {
  it('水道與回燈塔相通的門保留', () => {
    expect(gates('sluice', 'tower').map(p => [p.at, p.arrival])).toEqual([[{ x: 23, y: 39 }, { x: 11, y: 1 }], [{ x: 24, y: 39 }, { x: 12, y: 1 }]])
    expect(gates('tower', 'sluice').map(p => [p.at, p.arrival])).toEqual([[{ x: 11, y: 0 }, { x: 23, y: 38 }], [{ x: 12, y: 0 }, { x: 24, y: 38 }]])
  })

  it.each(['sluice', 'tower'])('船塢進 %s 再走回原處，各換一次場景', scene => {
    const enter = gates('dock', scene)[0]!
    const back = gates(scene, 'dock')[0]!
    const calm = arrive('dock', back.arrival)
    expect(calm.dispatch({ type: 'move', to: at('dock', enter.at) })).toEqual({ ok: true })
    calm.advance(500)
    expect(calm.snapshot()).toMatchObject({ mapId: scene, player: enter.arrival })
    expect(calm.dispatch({ type: 'move', to: back.at })).toEqual({ ok: true })
    calm.advance(500)
    expect(calm.snapshot()).toMatchObject({ mapId: 'dock', player: at('dock', back.arrival) })
    expect(calm.drainEvents().filter(e => e.type === 'map-changed').map(e => e.mapId)).toEqual([scene, 'dock'])
  })

  it('舊存檔站在塔 (10,1) 載入後仍留在塔內，走回主橋也不換場景', () => {
    // 票 23：(10,1) 改版前是一般橋面，改版後是回船塢的切換點；載入時挪到旁邊的橋面。
    const calm = arrive('tower', { x: 10, y: 1 })
    calm.advance(500)
    expect(calm.snapshot()).toMatchObject({ mapId: 'tower', player: { x: 11, y: 1 } })
    walkTo(calm, { x: 11, y: 3 })
    expect(calm.snapshot().mapId).toBe('tower')
    expect(calm.drainEvents().filter(e => e.type === 'map-changed')).toEqual([])
  })

  it('引燈港側城門與水道、回燈塔兩個入口的落腳點都不被主動怪看到', () => {
    const tiles = [...gates('port', 'dock'), ...gates('sluice', 'dock'), ...gates('tower', 'dock')].map(p => at('dock', p.arrival))
    expect(tiles).toHaveLength(5)
    expect(threats(world, 'dock', [...tiles, ...gates('dock', 'port').map(p => at('port', p.arrival))])).toEqual([])
  })
})

describe('折桅船塢的怪物配置', () => {
  const zone = huntWorld.zones.find(z => z.id === 'dock')!
  const spawns = baseWorld.maps.dock!.monsterSpawns
  const boss = dock.bossSpawns[0]!
  const distances = distancesFrom(dock, [dock.entrance!])
  const distance = (tile: Tile) => distances.get(key(tile))!

  it('密度、種類與溫馴比例和改版前相近', () => {
    const open = dock.terrain.flat().filter(kind => walkable[kind]).length
    // 改版前：614 格可走、13 個一般生成點，其中 1 個溫馴。
    const before = 13 / 614
    expect(spawns.length / open).toBeGreaterThan(before * 0.9)
    expect(spawns.length / open).toBeLessThan(before * 1.1)
    expect(new Set(spawns.map(s => s.kind))).toEqual(new Set([...zone.shallow, ...zone.deep, ...zone.tame]))
    const tame = spawns.filter(s => zone.tame.includes(s.kind)).length / spawns.length
    expect(tame).toBeGreaterThan(0.05)
    expect(tame).toBeLessThan(0.12)
  })

  it('首領沿用 id，比所有生成點離入口遠', () => {
    expect(dock.bossSpawns).toHaveLength(1)
    expect(boss).toMatchObject({ id: 'dock-boss', kind: 'severed-captain' })
    expect(Math.max(...spawns.map(s => distance(s.at)))).toBeLessThan(distance(boss.at))
  })

  it('首領在全圖可走格中離入口最遠（容許同距）', () => {
    // spec「首領放在該區離入口最遠處」
    expect(distance(boss.at)).toBe(Math.max(...distances.values()))
  })
})

describe('在船塢死亡與回城', () => {
  it('死亡回引燈港', () => {
    const raider = dock.monsterSpawns.find(s => s.kind === 'hook-raider')!
    const low = zoneFixture('warden', 'near-field')
    const game = arrive('dock', raider.at, low)
    for (let t = 0; t < 60_000 && game.snapshot().mapId !== 'port'; t += 200) game.advance(200)
    expect(game.drainEvents()).toContainEqual(expect.objectContaining({ type: 'player-died', mapId: 'dock' }))
    expect(game.snapshot()).toMatchObject({ mapId: 'port', player: portSpawn, boundSettlement: 'port' })
  })

  it('回城卷軸回引燈港', () => {
    const game = arrive('dock', dock.entrance!, { ...fixture, inventory: { ...fixture.inventory, pack: [{ itemId: 'return-scroll', enhancement: 0, quantity: 1 }] } })
    expect(game.snapshot()).toMatchObject({ zone: { id: 'dock' }, boundSettlement: 'port' })
    expect(game.dispatch({ type: 'use-item', itemId: 'return-scroll' })).toEqual({ ok: true })
    expect(game.snapshot()).toMatchObject({ mapId: 'port', player: portSpawn })
  })
})
