import { describe, expect, it } from 'vitest'
import { huntKinds } from '../data/hunts'
import { towerLookout } from '../data/tower-top-map'
import { world } from '../data/world'
import { inRect, isWalkable, terrainAt, type Tile } from './map'
import { chebyshev } from './sight'
import { rect, walkableIn, walled } from './test-layout'
import { landing } from './test-places'
import { distancesFrom, key } from './world-paths'

const top = world.maps['tower-top']!
const boss = top.bossSpawns[0]!.at
const dais = rect(13, 13, 13, 12)

describe('回燈塔 7F 頂台與全塔跑屍驗證', () => {
  it('40×40 露天頂台，0 隻一般怪，北側 2×3 下樓口嵌於 4 格實牆，tower-boss 坐鎮中央高台', () => {
    expect([top.width, top.height]).toEqual([40, 40])
    expect(top.entrance).toEqual(landing('tower-6f', 'tower-top'))
    expect(top.monsterSpawns).toEqual([])
    expect(top.bossSpawns).toEqual([{ id: 'tower-boss', kind: 'last-watchman', at: boss }])
    expect(distancesFrom(top, [top.entrance!]).size).toBe(walkableIn(top, rect(0, 0, 40, 40)).length)

    const downs = top.portals.filter(p => p.to === 'tower-6f')
    expect(downs).toHaveLength(6)
    expect(downs.every(p => !p.stairsDown && p.stairsDirection === 'down')).toBe(true)
    const dxs = [...new Set(downs.map(p => p.at.x))].sort((a, b) => a - b)
    const dys = [...new Set(downs.map(p => p.at.y))].sort((a, b) => a - b)
    expect([dxs[1]! - dxs[0]!, dys.length]).toEqual([1, 3])
    for (let x = dxs[0]! - 1; x <= dxs[1]! + 1; x++) {
      expect(terrainAt(top, { x, y: dys[0]! - 1 })).toBe('building')
    }
  })

  it('中央高台淨空至少 10×10，足夠 2 秒前搖閃避半徑 3 的「熄光」', () => {
    const inside = walkableIn(top, dais)
    expect(inside).toHaveLength(13 * 12)
    const { radius } = huntKinds['last-watchman']!.spells![0]!.skill.shape as { radius: number }
    const castMs = huntKinds['last-watchman']!.spells![0]!.skill.castMs!
    expect([radius, castMs]).toEqual([3, 2000])
    const room = walled(top, tile => !inRect(dais, tile))
    const out = inside.filter(t => chebyshev(t, boss) === radius + 1)
    for (const under of inside.filter(t => chebyshev(t, boss) <= radius)) {
      const dist = distancesFrom(room, [under])
      const best = Math.min(...out.map(t => dist.get(key(t))!))
      expect(best * 240, JSON.stringify(under)).toBeLessThanOrEqual(castMs)
    }
  })

  it('東西兩條外環都能全程距首領 > 10 格直達望海臺', () => {
    const safeMap = {
      ...top,
      terrain: top.terrain.map((row, y) => row.map((kind, x) => chebyshev({ x, y }, boss) <= 10 ? 'pit' as const : kind)),
    }
    const westBlocked = walled(safeMap, t => t.x < 10 && t.y >= 12 && t.y <= 24)
    const eastBlocked = walled(safeMap, t => t.x > 29 && t.y >= 12 && t.y <= 24)
    expect(distancesFrom(westBlocked, [top.entrance!]).has(key(towerLookout))).toBe(true)
    expect(distancesFrom(eastBlocked, [top.entrance!]).has(key(towerLookout))).toBe(true)
    expect(isWalkable(top, towerLookout)).toBe(true)
  })

  it('引燈港心一路走到 7F 頂台 <= 3.5 分鐘（確保 5 分鐘地上掉裝保留期內撿得回）', () => {
    const chain: [string, string | null, string | null][] = [
      ['port', null, 'shoal'],
      ['shoal', 'port', 'dock'],
      ['dock', 'shoal', 'sluice'],
      ['sluice', 'dock', 'tower'],
      ['tower', 'sluice', 'tower-2f'],
      ['tower-2f', 'tower', 'tower-3f'],
      ['tower-3f', 'tower-2f', 'tower-4f'],
      ['tower-4f', 'tower-3f', 'tower-5f'],
      ['tower-5f', 'tower-4f', 'tower-6f'],
      ['tower-6f', 'tower-5f', 'tower-top'],
    ]
    let totalSteps = 0
    for (const [id, from, to] of chain) {
      const m = world.maps[id]!
      const start: Tile = from ? landing(from, id) : m.spawn
      const goal: Tile = m.portals.find(p => p.to === to)!.at
      const d = distancesFrom(m, [start]).get(key(goal))!
      totalSteps += d + 1
    }
    expect(totalSteps * 0.24).toBeLessThanOrEqual(210)
  })
})
