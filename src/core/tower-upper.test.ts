import { describe, expect, it } from 'vitest'
import { huntWorld } from '../data/hunts'
import { world } from '../data/world'
import { trainingZones } from '../data/zones'
import { isWalkable, portalAt, terrainAt, type Tile } from './map'
import { Pathfinder } from './pathfinding'
import { chebyshev } from './sight'
import { landing } from './test-places'
import { distancesFrom } from './world-paths'

const upperFloors = [
  { id: 'tower-4f', size: 52, from: 'tower-3f', to: 'tower-5f', kinds: ['backlit-guard', 'beacon-hound', 'mirror-moth'] },
  { id: 'tower-5f', size: 48, from: 'tower-4f', to: 'tower-6f', kinds: ['backlit-guard'] },
  { id: 'tower-6f', size: 44, from: 'tower-5f', to: 'tower-top', kinds: ['backlit-guard', 'flameless-keeper'] },
] as const

const key = ({ x, y }: Tile) => x + ',' + y

describe('回燈塔 4F–6F 格局', () => {
  it.each(upperFloors)('$id 為 $size×$size，無孤島、明確入口，上下雙向嵌牆樓口規格正確', ({ id, size, from, to }) => {
    const floor = world.maps[id]!
    expect([floor.width, floor.height]).toEqual([size, size])
    expect(floor.entrance).toEqual(landing(from, id))
    expect(floor.bossSpawns).toEqual([])
    const walkable = floor.terrain.flatMap((row, y) => row.map((_, x) => ({ x, y }))).filter(tile => isWalkable(floor, tile))
    expect(distancesFrom(floor, [floor.spawn]).size).toBe(walkable.length)

    const ups = floor.portals.filter(p => p.to === to)
    expect(ups).toHaveLength(2)
    expect(ups.every(p => p.stairsDown === true && p.stairsDirection === 'up')).toBe(true)
    const uxs = [...new Set(ups.map(p => p.at.x))].sort((a, b) => a - b)
    const uys = [...new Set(ups.map(p => p.at.y))]
    expect([uxs[1]! - uxs[0]!, uys.length]).toEqual([1, 1])
    for (let x = uxs[0]! - 1; x <= uxs[1]! + 1; x++) {
      expect(terrainAt(floor, { x, y: uys[0]! - 1 })).toBe('building')
    }

    const downs = floor.portals.filter(p => p.to === from)
    expect(downs).toHaveLength(6)
    expect(downs.every(p => !p.stairsDown && p.stairsDirection === 'down')).toBe(true)
    const dxs = [...new Set(downs.map(p => p.at.x))].sort((a, b) => a - b)
    const dys = [...new Set(downs.map(p => p.at.y))].sort((a, b) => a - b)
    expect([dxs[1]! - dxs[0]!, dys.length]).toEqual([1, 3])
    for (let x = dxs[0]! - 1; x <= dxs[1]! + 1; x++) {
      expect(terrainAt(floor, { x, y: dys[0]! - 1 })).toBe('building')
    }
  })

  it('4F 嚴守淺深分界（深處離入口皆遠於淺處）；5F–6F 為純深處且 6F >= 12 隻', () => {
    const towerZone = trainingZones.find(z => z.id === 'tower')!
    const f4 = world.maps['tower-4f']!
    const dist4 = distancesFrom(f4, [f4.entrance!])
    const s4 = f4.monsterSpawns.filter(s => towerZone.shallow.includes(s.kind)).map(s => dist4.get(key(s.at))!)
    const d4 = f4.monsterSpawns.filter(s => towerZone.deep.includes(s.kind)).map(s => dist4.get(key(s.at))!)
    expect(s4.length).toBeGreaterThanOrEqual(6)
    expect(d4.length).toBeGreaterThanOrEqual(8)
    expect(Math.min(...d4)).toBeGreaterThan(Math.max(...s4))

    for (const id of ['tower-5f', 'tower-6f'] as const) {
      const floor = world.maps[id]!
      expect(floor.monsterSpawns.filter(s => towerZone.shallow.includes(s.kind))).toEqual([])
      expect(floor.monsterSpawns.length).toBeGreaterThanOrEqual(12)
    }
  })

  it.each(upperFloors)('$id 返程尋路不斜步踩回上樓口，落腳點零驚動，生成點距離 >= 3', ({ id, from, to, kinds }) => {
    const floor = world.maps[id]!
    const upPortals = floor.portals.filter(p => p.to === to)
    const downPortals = floor.portals.filter(p => p.to === from)
    const dUp = distancesFrom(floor, [floor.entrance!]).get(key(upPortals[0]!.at))!
    expect(dUp).toBeGreaterThanOrEqual(55)
    expect(dUp).toBeLessThanOrEqual(85)

    const finder = new Pathfinder(floor, { avoidPortals: false })
    for (const arrival of world.maps[to]!.portals.filter(p => p.to === id).map(p => p.arrival)) {
      const path = finder.findNearest(arrival, downPortals[0]!.at)
      expect(path.length).toBeGreaterThan(0)
      expect(path.filter(t => portalAt(floor, t)?.to === to)).toEqual([])
    }

    const spawns = huntWorld.maps[id]!.monsterSpawns
    expect([...new Set(spawns.map(s => s.kind))].sort()).toEqual([...kinds].sort())
    const landings = floor.portals.flatMap(p => world.maps[p.to]!.portals.filter(back => back.to === id).map(back => back.arrival))
    for (let i = 0; i < spawns.length; i++) {
      for (let j = i + 1; j < spawns.length; j++) {
        expect(chebyshev(spawns[i]!.at, spawns[j]!.at)).toBeGreaterThanOrEqual(3)
      }
      for (const tile of [...floor.portals.map(p => p.at), ...landings]) {
        expect(chebyshev(spawns[i]!.at, tile), key(spawns[i]!.at)).toBeGreaterThan(5)
      }
    }
  })
})
