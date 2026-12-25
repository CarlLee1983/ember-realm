import { expect, it } from 'vitest'
import { huntWorld } from '../data/hunts'
import { world as baseWorld } from '../data/world'
import { connectionsFrom, outdoorRegions, physicalMap, regionAt, sameSpace, spaceOf, toLocal, toWorld, withOverland } from './overland'
import { inSafeZone, isWalkable, portalAt, walkable, type Terrain, type Tile } from './map'
import { distancesFrom, key } from './world-paths'
import { Pathfinder } from './pathfinding'
import { chebyshev } from './sight'
import { monsterRules } from '../data/monsters'

const world = withOverland(huntWorld)

it('七區共用戶外座標，其餘場景與未啟用的內容世界仍獨立', () => {
  expect(world.maps).toBe(huntWorld.maps)
  expect(world.zones).toBe(huntWorld.zones)
  expect(outdoorRegions(huntWorld)).toEqual([])
  expect(physicalMap(huntWorld, 'town')).toBe(huntWorld.maps.town)
  expect(sameSpace(huntWorld, 'town', 'field')).toBe(false)
  expect(outdoorRegions(world).map(r => [r.id, r.x, r.y, r.width, r.height])).toEqual([
    // 據點排前面：矩形重疊的格子歸據點。
    ['town', 84, 26, 42, 20], ['ferry', 84, 106, 44, 24], ['keep', 182, 120, 48, 26],
    ['field', 84, 46, 36, 60], ['wastes', 84, 130, 98, 50],
    ['marsh', 150, 66, 80, 64], ['canyon', 182, 146, 48, 68],
  ])
  expect(new Set(Object.keys(world.maps).map(id => spaceOf(world, id)))).toEqual(
    new Set(['overland', 'highlands', 'dungeon', 'foundry', 'crypt', 'vault', 'mine', 'shaft', 'core', 'temple', 'port', 'shoal', 'dock', 'sluice', 'tower']))
  const point = { x: 1.25, y: 0.5 }
  expect(toLocal(world, 'field', toWorld(world, 'field', point))).toEqual(point)
  expect(regionAt(world, 'town', toWorld(world, 'town', { x: 11, y: 19.5 }))).toBe('field')
  expect(regionAt(world, 'field', toWorld(world, 'town', { x: 11, y: 19.49 }))).toBe('town')
  expect(regionAt(world, 'dungeon', { x: 13, y: 20 })).toBe('dungeon')
})

it('指定入口跟著座標系走：世界資料的當地圖是當地座標，戶外的物理圖是大陸座標', () => {
  expect(world.maps.field!.entrance).toEqual({ x: 11, y: 1 })
  expect(physicalMap(world, 'field').entrance).toEqual({ x: 95, y: 47 })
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

it('野外的接道歸野外，斷崖、水岸阻擋捷徑，原圖與道路無重疊或空洞外洩', () => {
  expect([map.width, map.height]).toEqual([230, 214])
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
  expect(occupied.size).toBe(18108)
  for (let x = 9; x < 11; x++) for (let y = 56; y < 60; y++) {
    const at = toWorld(world, 'field', { x, y })
    expect(map.terrain[at.y][at.x]).toBe('road')
    expect(owner(at)).toBe('field')
    expect(inSafeZone(map, at)).toBe(false)
  }
  expect(map.terrain.every((row, y) => row.every((kind, x) => occupied.has(key({ x, y })) || kind === 'cliff'))).toBe(true)
})

it('封住副本門、NPC 後三城可達每一格，仍可接近所有 NPC 與入口', () => {
  // 荒原東塊、灰沼與焦風峽谷依大陸白模重畫，高地暫不併入。
  expect(free).toHaveLength(11396)
  expect(map.npcs).toHaveLength(26)
  for (const id of ['town', 'ferry', 'keep']) {
    const d = distancesFrom(blocked, [physicalMap(world, id).spawn])
    expect(d.size).toBe(free.length)
    for (const { at: { x, y } } of [...map.npcs, ...map.portals]) {
      expect([{ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }].some(p => d.has(key(p)))).toBe(true)
    }
    if (id === 'town') expect(d.get(key(physicalMap(world, 'keep').spawn))).toBe(220)
    if (id !== 'ferry') expect(d.get(key(physicalMap(world, 'ferry').spawn))).toBe(id === 'town' ? 76 : 144)
  }
})

it('八條接壤均有至少兩格可走，引路可雙向到達，不多接其他區域', () => {
  const borders = new Map<string, number>()
  for (const p of free) for (const q of [{ x: p.x + 1, y: p.y }, { x: p.x, y: p.y + 1 }]) {
    if (!isWalkable(blocked, q) || owner(p) === owner(q)) continue
    const pair = owner(p) + '/' + owner(q)
    borders.set(pair, (borders.get(pair) ?? 0) + 1)
  }
  // 票 19 放回：field/highlands 接壤（高地併回連續戶外前走切換點）。
  const expected = ['town/field', 'field/ferry', 'marsh/keep', 'ferry/wastes', 'marsh/wastes', 'wastes/keep', 'keep/canyon', 'wastes/canyon']
  expect([...borders.keys()]).toEqual(expected)
  // 首條接壤 15 格：野外西北角的林地佔掉世界座標 x = 2、3 兩格，道路不受影響。
  expect([...borders.values()]).toEqual([15, 2, 2, 6, 6, 2, 2, 2])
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
  expect(map.portals).toHaveLength(11)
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
  expect(spawns).toHaveLength(210)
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
  // 野外深處最遠的一般怪因 f0abb18 的新障礙多繞兩步（53 到 55），仍比首領的 56 近。
  for (const [lo, hi, boss, normal] of [[0, 28, 32, 28], [28, 56, 56, 55]]) {
    const inZone = ({ at }: { at: Tile }) => owner(at) === 'field' && at.y - top.y >= lo && at.y - top.y < hi
    expect(d.get(key(map.bossSpawns.find(inZone)!.at))).toBe(boss)
    expect(Math.max(...map.monsterSpawns.filter(inZone).map(s => d.get(key(s.at))!))).toBe(normal)
  }
})

it.each([
  ['shoal', 'shell-king', 29, 29, 11, '11,39', 44],
  ['dock', 'severed-captain', 29, 31, 11, '11,39', 46],
  ['sluice', 'valve-colossus', 6, 31, 23, '24,39', 44],
  ['tower', 'last-watchman', 15, 18, 11, '15,37', 54],
] as const)('%s 主路能繞過首領十格內的範圍，抵達南端', (id, kind, x, y, gateX, end, steps) => {
  const area = world.maps[id]
  const boss = { x, y }
  expect(area.bossSpawns).toEqual([{ id: id + '-boss', kind, at: boss }])
  const terrain: Terrain[][] = area.terrain.map((row, y) => row.map((kind, x) =>
    chebyshev({ x, y }, boss) <= 10 ? 'cliff' : kind))
  const route = distancesFrom({ ...area, terrain }, [{ x: gateX, y: 1 }, { x: gateX + 1, y: 1 }])
  expect(route.get(end)).toBe(steps)
})

it('兩種世界共二十一張圖、十二區與四據點，聖殿至回燈塔五段雙門逐欄互通', () => {
  for (const gameWorld of [baseWorld, world]) {
    const maps = Object.values(gameWorld.maps)
    expect(maps).toHaveLength(21)
    expect(gameWorld.zones).toHaveLength(12)
    expect(maps.filter(m => m.settlement)).toHaveLength(4)
    for (const [from, to, left, next, bottom] of [
      ['temple', 'port', 11, 11, 51], ['port', 'shoal', 11, 11, 23], ['shoal', 'dock', 11, 11, 39],
      ['dock', 'sluice', 11, 23, 39], ['sluice', 'tower', 23, 11, 39],
    ] as const) {
      for (const offset of [0, 1]) {
        const x = left + offset
        const nextX = next + offset
        expect(portalAt(physicalMap(gameWorld, from), { x, y: bottom })).toMatchObject({ to, arrival: { x: nextX, y: 1 } })
        expect(portalAt(physicalMap(gameWorld, to), { x: nextX, y: 0 })).toMatchObject({ to: from, arrival: { x, y: bottom - 1 } })
      }
    }
  }
})
