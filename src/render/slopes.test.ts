import { expect, test } from 'vitest'
import { parseMap } from '../core/map'
import { world } from '../data/world'
import { project } from './iso'
import { staticGround } from './landscape-layout'
import { slopeMask } from './slopes'

// 峽谷改成只有碎石小徑後，沒有正式地圖再同時具備峽谷地色與兩格寬路面，量路面混色改用固定的直路。
const map = parseMap(Array(52).fill(':::::::::::==:::::::::::::::'), { x: 11, y: 1 }, [])
const tiles = staticGround(map, 'canyon')

test('谷底大路在兩格之間連成一片，路肩逐漸淡入灰燼地', () => {
  const wear = (x: number) => slopeMask(map, tiles, project({ x, y: 8 }), 1, 1).road[0]
  expect(wear(11.5)).toBeGreaterThan(.5)
  expect(wear(12.5)).toBeLessThan(wear(11.5))
  expect(wear(12.5)).toBeGreaterThan(wear(13.5))
  expect(wear(13.5)).toBe(0)
})

test('同一片草地隨山勢明暗起伏，崖下右側背光，左側向陽', () => {
  const meadow = map.terrain.map(row => row.map(() => 'grass' as const))
  const sample = (x: number, cliff: boolean) => {
    const terrain = meadow.map(row => row.map((t, i) => cliff && i === 9 ? 'cliff' as const : t))
    const land = { ...map, terrain }
    return slopeMask(land, staticGround(land, 'field'), project({ x, y: 8 }), 1, 1).light[0]
  }
  expect(sample(11, true)).toBeLessThan(sample(11, false))
  expect(sample(7, true)).toBeGreaterThan(sample(7, false))
  expect(sample(7, false)).not.toBe(sample(11, false))
  expect(sample(9, true)).toBe(0)
})

test('分區兩側只保留各自的緩衝格時，重疊處的道路與明暗仍逐點一致', () => {
  const left = tiles.filter(cell => project(cell.tile).x < 60)
  const right = tiles.filter(cell => project(cell.tile).x >= -60)
  const a = slopeMask(map, left, { x: -510, y: 330 }, 87, 24)
  const b = slopeMask(map, right, { x: -6, y: 330 }, 87, 24)
  for (const channel of ['road', 'light'] as const) {
    expect(b[channel][87 * 5 + 1]).not.toBe(0)
    for (let row = 0; row < 24; row++) {
      const i = row * 87
      expect(a[channel].slice(i + 84, i + 87)).toEqual(b[channel].slice(i, i + 3))
    }
  }
})

test('市鎮道路、棧橋和不可走的地形不染上原野坡色與路面', () => {
  const ferry = world.maps.ferry
  const dock = slopeMask(ferry, staticGround(ferry, 'ferry'), project({ x: 18, y: 14 }), 30, 30)
  expect(dock.light.every(v => v === 0)).toBe(true)
  expect(dock.road.every(v => v === 0)).toBe(true)
  for (const terrain of ['stone', 'water', 'pit', 'cliff', 'building'] as const) {
    const ground = tiles.map(cell => cell.tile.x === 12 && cell.tile.y === 8 ? { ...cell, terrain } : cell)
    const at = slopeMask(map, ground, project({ x: 12, y: 8 }), 1, 1)
    expect(at.light[0], terrain).toBe(0)
    expect(at.road[0], terrain).toBe(0)
  }
})
