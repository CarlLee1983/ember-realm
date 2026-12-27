import { describe, expect, it } from 'vitest'
import { huntWorld } from '../data/hunts'
import { world } from '../data/world'
import { withoutBackDoors } from './balance-bot-support'
import { isWalkable, portalAt, terrainAt, type Tile } from './map'
import { Pathfinder } from './pathfinding'
import { findRoute } from './route'
import { chebyshev } from './sight'
import { aggressive, reach } from './test-layout'
import { landing } from './test-places'
import { distancesFrom } from './world-paths'

const lowerFloors = [
  { id: 'tower', size: 64, from: 'dock', to: 'tower-2f', kinds: ['beacon-hound', 'mirror-moth'] },
  { id: 'tower-2f', size: 60, from: 'tower', to: 'tower-3f', kinds: ['beacon-hound', 'mirror-moth'] },
  { id: 'tower-3f', size: 56, from: 'tower-2f', to: 'tower-4f', kinds: ['beacon-hound', 'mirror-moth'] },
] as const

const key = ({ x, y }: Tile) => x + ',' + y

describe('回燈塔 1F–3F 逐層收窄格局', () => {
  it.each(lowerFloors)('$id 為 $size×$size，無孤島、明確入口，上樓口為 2×1 嵌牆且標記 stairsDown + stairsDirection: up', ({ id, size, from, to }) => {
    const floor = world.maps[id]!
    expect([floor.width, floor.height]).toEqual([size, size])
    expect(floor.entrance).toEqual(landing(from, id))
    expect(floor.bossSpawns).toEqual([])
    const walkable = floor.terrain.flatMap((row, y) => row.map((_, x) => ({ x, y }))).filter(tile => isWalkable(floor, tile))
    expect(distancesFrom(floor, [floor.spawn]).size).toBe(walkable.length)

    const ups = floor.portals.filter(portal => portal.to === to)
    expect(ups).toHaveLength(2)
    expect(ups.every(portal => portal.stairsDown === true && portal.stairsDirection === 'up')).toBe(true)
    const uxs = [...new Set(ups.map(p => p.at.x))].sort((a, b) => a - b)
    const uys = [...new Set(ups.map(p => p.at.y))]
    expect([uxs[1]! - uxs[0]!, uys.length]).toEqual([1, 1])
    for (let x = uxs[0]! - 1; x <= uxs[1]! + 1; x++) {
      expect(terrainAt(floor, { x, y: uys[0]! - 1 }), `${id} (${x},${uys[0]! - 1})`).toBe('building')
    }

    if (id !== 'tower') {
      const downs = floor.portals.filter(portal => portal.to === from)
      expect(downs).toHaveLength(6)
      expect(downs.every(portal => !portal.stairsDown && portal.stairsDirection === 'down')).toBe(true)
      const dxs = [...new Set(downs.map(p => p.at.x))].sort((a, b) => a - b)
      const dys = [...new Set(downs.map(p => p.at.y))].sort((a, b) => a - b)
      expect([dxs[1]! - dxs[0]!, dys.length]).toEqual([1, 3])
      for (let x = dxs[0]! - 1; x <= dxs[1]! + 1; x++) {
        expect(terrainAt(floor, { x, y: dys[0]! - 1 }), `${id} down (${x},${dys[0]! - 1})`).toBe('building')
      }
    }
  })

  it('1F 西側棧橋玄關接往折桅船塢（單格切換點、落腳點零主動怪視野）', () => {
    const floor = world.maps.tower!
    expect(floor.spawn).toEqual(landing('dock', 'tower'))
    expect(floor.portals.filter(p => p.at.x === 0 || p.at.x === 1)).toEqual([{ at: { x: 1, y: 31 }, to: 'dock', arrival: { x: 2, y: 17 } }])
    const alcove = floor.terrain.flatMap((row, y) => row.map((_, x) => ({ x, y }))).filter(t => t.x >= 1 && t.x <= 6 && t.y >= 29 && t.y <= 34 && isWalkable(floor, t))
    expect(alcove.length).toBeGreaterThanOrEqual(20)
    for (const spawn of huntWorld.maps.tower!.monsterSpawns.filter(aggressive)) {
      expect(Math.min(...alcove.map(t => chebyshev(t, spawn.at)))).toBeGreaterThan(reach(spawn))
    }
  })

  it.each([['dock', 'tower'], ['tower', 'dock']])('平衡機器人排除後門後仍能從 %s 直達 %s', (from, to) => {
    const route = findRoute(withoutBackDoors(huntWorld), { from: { mapId: from, at: landing(to, from) }, to: { mapId: to }, level: 60 })
    expect(route?.legs.map(leg => leg.to)).toEqual([to])
  })

  it.each(lowerFloors)('$id 返程尋路不斜步踩回上樓口，落腳點零驚動，生成點距離 >= 3', ({ id, from, to, kinds }) => {
    const floor = world.maps[id]!
    const upPortals = floor.portals.filter(p => p.to === to)
    const steps = (origin: string) => distancesFrom(floor, [landing(origin, id)]).get(key(upPortals[0]!.at))!
    const dUp = steps(id === 'tower' ? 'sluice' : from)
    expect(dUp).toBeGreaterThanOrEqual(60)
    expect(dUp).toBeLessThanOrEqual(95)
    if (id === 'tower') expect(steps('dock')).toBeLessThan(dUp)

    const finder = new Pathfinder(floor, { avoidPortals: false })
    for (const origin of id === 'tower' ? ['sluice', 'dock'] : [from]) {
      const exit = floor.portals.find(p => p.to === origin)!.at
      for (const arrival of world.maps[to]!.portals.filter(p => p.to === id).map(p => p.arrival)) {
        const path = finder.findNearest(arrival, exit)
        expect(path.length).toBeGreaterThan(0)
        expect(path.at(-1)).toEqual(exit)
        expect(path.filter(t => portalAt(floor, t)?.to === to)).toEqual([])
      }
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
