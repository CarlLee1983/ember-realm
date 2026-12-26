import { expect, it } from 'vitest'
import { huntWorld } from '../data/hunts'
import { towerLookout } from '../data/tower-top-map'
import { world as baseWorld } from '../data/world'
import { connectionsFrom, outdoorRegions, physicalMap, regionAt, sameSpace, spaceOf, toLocal, toWorld, withOverland } from './overland'
import { inSafeZone, isWalkable, portalAt, walkable, type Terrain, type Tile } from './map'
import { distancesFrom, key } from './world-paths'
import { Pathfinder } from './pathfinding'
import { chebyshev } from './sight'
import { monsterRules } from '../data/monsters'

const world = withOverland(huntWorld)

it('十二區共用戶外座標，其餘場景與未啟用的內容世界仍獨立', () => {
  expect(world.maps).toBe(huntWorld.maps)
  expect(world.zones).toBe(huntWorld.zones)
  expect(outdoorRegions(huntWorld)).toEqual([])
  expect(physicalMap(huntWorld, 'town')).toBe(huntWorld.maps.town)
  expect(sameSpace(huntWorld, 'town', 'field')).toBe(false)
  expect(outdoorRegions(world).map(r => [r.id, r.x, r.y, r.width, r.height])).toEqual([
    // 據點排前面：矩形重疊的格子歸據點。
    ['town', 90, 4, 42, 20], ['ferry', 84, 106, 44, 24], ['keep', 182, 120, 48, 26], ['port', 2, 160, 28, 24],
    ['field', 60, 24, 72, 82], ['highlands', 132, 0, 98, 66], ['wastes', 84, 130, 98, 50],
    ['marsh', 150, 66, 80, 64], ['canyon', 182, 146, 48, 68], ['wastes-west', 42, 114, 42, 56], ['shoal', 0, 122, 42, 38], ['dock', 2, 184, 46, 40],
  ])
  expect(new Set(Object.keys(world.maps).map(id => spaceOf(world, id)))).toEqual(
    new Set(['overland', 'dungeon', 'foundry', 'crypt', 'vault', 'mine', 'shaft', 'core', 'temple', 'sanctum', 'altar', 'sluice', 'cistern', 'tower', 'tower-2f', 'tower-3f', 'tower-4f', 'tower-5f', 'tower-6f', 'tower-top']))
  const point = { x: 1.25, y: 0.5 }
  expect(toLocal(world, 'field', toWorld(world, 'field', point))).toEqual(point)
  expect(regionAt(world, 'town', toWorld(world, 'town', { x: 11, y: 19.5 }))).toBe('field')
  expect(regionAt(world, 'field', toWorld(world, 'town', { x: 11, y: 19.49 }))).toBe('town')
  expect(regionAt(world, 'dungeon', { x: 13, y: 20 })).toBe('dungeon')
})

it('指定入口跟著座標系走：世界資料的當地圖是當地座標，戶外的物理圖是大陸座標', () => {
  expect(world.maps.field!.entrance).toEqual({ x: 41, y: 1 })
  expect(physicalMap(world, 'field').entrance).toEqual({ x: 101, y: 25 })
  expect(physicalMap(world, 'marsh').entrance).toEqual({ x: 195, y: 118 })
  // 據點沒有入口，物理圖也不該沾到別張圖的。
  expect(physicalMap(world, 'town').entrance).toBeUndefined()
  // 獨立場景的當地座標就是它的世界座標。
  expect(physicalMap(world, 'dungeon').entrance).toEqual(huntWorld.maps.dungeon!.entrance)
})

const map = physicalMap(world, 'town')
const terrain = map.terrain.map(row => [...row])
for (const { at } of [...map.npcs, ...map.portals]) terrain[at.y][at.x] = 'cliff'
const blocked = { ...map, terrain }
const free = terrain.flatMap((row, y) => row.flatMap((kind, x) => walkable[kind] ? [{ x, y }] : []))
const owner = (p: Tile) => regionAt(world, 'town', p)

it('野外南緣的城門歸野外，斷崖、水岸阻擋捷徑，原圖與道路無重疊或空洞外洩', () => {
  expect([map.width, map.height]).toEqual([230, 224])
  const gap = toWorld(world, 'marsh', { x: 0, y: 9 })
  expect(map.terrain[gap.y][gap.x]).toBe('cliff')
  const shore = toWorld(world, 'town', { x: 17, y: 19 })
  expect(map.terrain[shore.y].slice(shore.x, shore.x + 9)).toEqual(Array(9).fill('water'))
  const occupied = new Set<string>()
  for (const r of outdoorRegions(world)) {
    const view = physicalMap(world, r.id)
    expect(view.terrain).toBe(map.terrain)
    expect(view.npcs).toBe(map.npcs)
    expect(view.monsterSpawns).toBe(map.monsterSpawns)
    expect(view.bossSpawns).toBe(map.bossSpawns)
    expect(view.safeZone).toBe(map.safeZone)
    expect(view.portals).toBe(map.portals)
    expect(inSafeZone(view, view.spawn)).toBe(!!view.settlement)
    expect(view.settlement).toBe(world.maps[r.id].settlement)
    expect(view.name).toBe(world.maps[r.id].name)
    expect(view.spawn).toEqual(toWorld(world, r.id, world.maps[r.id].spawn))
    for (let y = r.y; y < r.y + r.height; y++) {
      for (let x = r.x; x < r.x + r.width; x++) occupied.add(key({ x, y }))
    }
  }
  expect(occupied.size).toBe(34780)
  for (let x = 33; x < 37; x++) for (let y = 80; y < 82; y++) {
    const at = toWorld(world, 'field', { x, y })
    expect(map.terrain[at.y][at.x]).toBe('road')
    expect(owner(at)).toBe('field')
    expect(inSafeZone(map, at)).toBe(false)
  }
  expect(map.terrain.every((row, y) => row.every((kind, x) => occupied.has(key({ x, y })) || kind === 'cliff'))).toBe(true)
})

it('封住副本門、NPC 後四城可達每一格，仍可接近所有 NPC 與入口', () => {
  // 野外、風鳴高地、荒原兩塊、灰沼、焦風峽谷與鹽風灘依大陸白模重畫。
  expect(free).toHaveLength(20801)
  expect(map.npcs).toHaveLength(34)
  for (const id of ['town', 'ferry', 'keep', 'port']) {
    const d = distancesFrom(blocked, [physicalMap(world, id).spawn])
    expect(d.size).toBe(free.length)
    for (const { at: { x, y } } of [...map.npcs, ...map.portals]) {
      expect([{ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }].some(p => d.has(key(p)))).toBe(true)
    }
    if (id === 'town') expect(d.get(key(physicalMap(world, 'keep').spawn))).toBe(206)
    if (id !== 'ferry') expect(d.get(key(physicalMap(world, 'ferry').spawn))).toBe(id === 'town' ? 110 : 144)
  }
})

it('十五條接壤的切換點都接得通，引路可雙向到達，不多接其他區域', () => {
  const borders = new Map<string, number>()
  for (const p of free) for (const q of [{ x: p.x + 1, y: p.y }, { x: p.x, y: p.y + 1 }]) {
    if (!isWalkable(blocked, q) || owner(p) === owner(q)) continue
    const pair = owner(p) + '/' + owner(q)
    borders.set(pair, (borders.get(pair) ?? 0) + 1)
  }
  const expected = ['town/highlands', 'town/field', 'field/highlands', 'highlands/marsh', 'field/ferry', 'marsh/keep', 'ferry/wastes', 'marsh/wastes', 'wastes/keep', 'shoal/wastes-west', 'wastes-west/wastes', 'keep/canyon', 'shoal/port', 'wastes/canyon', 'port/dock']
  expect([...borders.keys()]).toEqual(expected)
  // 爐火鎮東門兩格、南門一段；高地到野外與灰沼各只有一格寬的小徑口；餘燼渡是四格寬的城門，引燈港南北兩門各兩格。荒原西岸與東塊之間照白模是一段開闊地。
  expect([...borders.values()]).toEqual([2, 7, 1, 1, 4, 2, 6, 6, 2, 6, 15, 2, 2, 2, 2])
  const finder = new Pathfinder(blocked)
  const routes = new Set<string>()
  for (const { id } of outdoorRegions(world)) for (const p of connectionsFrom(world, id)) {
    if (!p.walk) continue
    const start = toWorld(world, id, p.at)
    const end = toWorld(world, p.to, p.arrival)
    const path = finder.findNearest(start, end)
    expect(path.at(-1)).toEqual(end)
    expect(new Set([start, ...path].map(owner))).toEqual(new Set([id, p.to]))
    routes.add(id + '/' + p.to)
  }
  expect(routes).toEqual(new Set(expected.flatMap(pair => [pair, pair.split('/').reverse().join('/')])))
})

it('真副本門依世界座標落地，不落入 NPC 或另一道門', () => {
  expect(map.portals).toHaveLength(13)
  for (const [id, local] of Object.entries(world.maps)) {
    expect(connectionsFrom(huntWorld, id)).toEqual(local.portals.map(p => ({ ...p, walk: false })))
    const view = physicalMap(world, id)
    for (const p of local.portals) {
      const gate = portalAt(view, toWorld(world, id, p.at))
      if (sameSpace(world, id, p.to)) {
        expect(gate).toBeUndefined()
        continue
      }
      const target = physicalMap(world, p.to)
      const arrival = toWorld(world, p.to, p.arrival)
      expect(gate?.to).toBe(p.to)
      expect(gate?.arrival).toEqual(arrival)
      expect(isWalkable(target, arrival)).toBe(true)
      expect(portalAt(target, arrival)).toBeUndefined()
      expect(target.npcs.some(n => key(n.at) === key(arrival))).toBe(false)
    }
  }
})

it('戶外獵物與首領生成點可達、跨區留距，近深野外首領仍比一般怪更遠', () => {
  const spawns = [...map.monsterSpawns, ...map.bossSpawns]
  expect(spawns).toHaveLength(411)
  let closest = Infinity
  const placed = spawns.map(({ at }) => ({ at, region: owner(at) }))
  for (const [i, { at, region }] of placed.entries()) {
    expect(isWalkable(blocked, at)).toBe(true)
    expect(inSafeZone(map, at)).toBe(false)
    for (const other of placed.slice(i + 1)) if (other.region !== region) closest = Math.min(closest, chebyshev(at, other.at))
  }
  expect(closest).toBe(7)
  expect(closest).toBeGreaterThanOrEqual(monsterRules.minSpawnSpacing)
  const top = toWorld(world, 'field', { x: 0, y: 0 })
  const entrances = free.filter(p => p.y === top.y && isWalkable(blocked, { x: p.x, y: p.y - 1 }))
  const d = distancesFrom(blocked, entrances)
  for (const [lo, hi, boss, normal] of [[0, 36, 67, 59], [36, 82, 103, 100]]) {
    const inZone = ({ at }: { at: Tile }) => owner(at) === 'field' && at.y - top.y >= lo && at.y - top.y < hi
    expect(d.get(key(map.bossSpawns.find(inZone)!.at))).toBe(boss)
    expect(Math.max(...map.monsterSpawns.filter(inZone).map(s => d.get(key(s.at))!))).toBe(normal)
  }
})

it.each([
  ['dock', 'severed-captain', 41, 4, 11, '38,32', 57],
] as const)('%s 主路能繞過首領十格內的範圍，抵達南端', (id, kind, x, y, gateX, end, steps) => {
  const area = world.maps[id]
  const boss = { x, y }
  expect(area.bossSpawns).toEqual([{ id: id + '-boss', kind, at: boss }])
  const terrain: Terrain[][] = area.terrain.map((row, y) => row.map((kind, x) =>
    chebyshev({ x, y }, boss) <= 10 ? 'cliff' : kind))
  const route = distancesFrom({ ...area, terrain }, [{ x: gateX, y: 1 }, { x: gateX + 1, y: 1 }])
  expect(route.get(end)).toBe(steps)
})

it('shoal 走官道能繞過首領十格內的範圍，抵達荒原西岸接口', () => {
  const area = world.maps.shoal
  const boss = { x: 36, y: 7 }
  expect(area.bossSpawns).toEqual([{ id: 'shoal-boss', kind: 'shell-king', at: boss }])
  const terrain: Terrain[][] = area.terrain.map((row, y) => row.map((kind, x) =>
    chebyshev({ x, y }, boss) <= 10 ? 'cliff' : kind))
  const route = distancesFrom({ ...area, terrain }, [area.entrance!, { x: area.entrance!.x + 1, y: area.entrance!.y }])
  expect(route.get('41,18')).toBe(45)
})

it('tower-top 主路能繞過首領十格內的範圍，抵達望海臺', () => {
  const area = world.maps['tower-top']
  const boss = area.bossSpawns[0]!.at
  expect(area.bossSpawns).toEqual([{ id: 'tower-boss', kind: 'last-watchman', at: boss }])
  const terrain: Terrain[][] = area.terrain.map((row, y) => row.map((kind, x) =>
    chebyshev({ x, y }, boss) <= 10 ? 'pit' : kind))
  const route = distancesFrom({ ...area, terrain }, [area.entrance!])
  expect(route.has(key(towerLookout))).toBe(true)
})

it('兩種世界共三十一張圖、十二區與四據點，船塢經水道到回燈塔兩段雙門逐欄互通', () => {
  for (const gameWorld of [baseWorld, world]) {
    const maps = Object.values(gameWorld.maps)
    expect(maps).toHaveLength(31)
    expect(gameWorld.zones).toHaveLength(12)
    expect(maps.filter(m => m.settlement)).toHaveLength(4)
    for (const [from, to, left, next, bottom] of [
      ['dock', 'sluice', 38, 39, 32], ['sluice', 'tower', 39, 31, 79],
    ] as const) {
      for (const offset of [0, 1]) {
        const x = left + offset
        const nextX = next + offset
        expect(portalAt(physicalMap(gameWorld, from), toWorld(gameWorld, from, { x, y: bottom }))).toMatchObject({ to, arrival: toWorld(gameWorld, to, { x: nextX, y: 1 }) })
        expect(portalAt(physicalMap(gameWorld, to), toWorld(gameWorld, to, { x: nextX, y: 0 }))).toMatchObject({ to: from, arrival: toWorld(gameWorld, from, { x, y: bottom - 1 }) })
      }
    }
  }
})
