import { expect, test } from 'vitest'
import { physicalMap, withOverland } from '../core/overland'
import { world } from '../data/world'
import { parseMap, type Point } from '../core/map'
import { staticGround } from './landscape-layout'
import { project } from './iso'
import { aboveSea, planWatercourses } from './watercourse'
import { towerLookout } from '../data/tower-top-map'

function inside(rings: Point[][], p: Point) {
  let wet = false
  for (const ring of rings) {
    let a = ring[ring.length - 1]
    for (const b of ring) {
      if ((a.y > p.y) !== (b.y > p.y) && p.x < a.x + (b.x - a.x) * (p.y - a.y) / (b.y - a.y)) wet = !wet
      a = b
    }
  }
  return wet
}

test('水岸保留島、細水道與單格水塘，僅角落相接的兩塘分開', () => {
  const map = parseMap(['~~~..', '~.~..', '~~~~.', '....~'], { x: 1, y: 1 })
  const ground = staticGround(map, 'field')
  const ponds = planWatercourses(map, ground)
  expect(ponds).toHaveLength(2)
  const rings = ponds.flatMap(p => p.rings)
  expect(rings).toHaveLength(3)
  for (const { tile, terrain } of ground) {
    expect(inside(rings, project(tile))).toBe(terrain === 'water')
  }
})

test('兩端區塊即使僅取得各自光暈的水格，也沿用同一條起伏岸線', () => {
  const row = '~'.repeat(24)
  const map = parseMap([row, row, row], { x: 0, y: 0 })
  const ground = staticGround(map, 'ferry')
  const left = planWatercourses(map, [{ ...ground[0], owned: false }])
  const right = planWatercourses({ ...map, terrain: [...map.terrain] }, [ground[23]])
  expect(left).toEqual(right)
  const [coast] = left[0].rings
  const heights = coast.map(p => p.y - p.x / 2).filter(h => h < 0)
  expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(5)
})

test('一塊畫布同時跨陸地與海岸時，不論順序都補外海', () => {
  const map = parseMap(['..', '..'], { x: 0, y: 0 })
  const [land, other] = staticGround(map, 'town')
  expect(planWatercourses(map, [land!, other!])).toEqual([])
  expect(planWatercourses(map, [land!, { ...other!, id: 'shoal' }])).toHaveLength(1)
})

test('大陸水格預留漣漪，岸線不淹到陸地或棧橋格心', () => {
  const map = physicalMap(withOverland(world), 'town')
  const ground = staticGround(map, 'town')
  const pools = planWatercourses(map, ground)
  const centers = ground.map(t => ({ p: project(t.tile), water: t.terrain === 'water' }))
  let wet = 0
  for (const { rings } of pools) {
    const points = rings.flat()
    const xs = points.map(p => p.x), ys = points.map(p => p.y)
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys)
    for (const { p, water } of centers) {
      if (p.x < left || p.x > right || p.y < top || p.y > bottom) continue
      if (!water) expect(inside(rings, p)).toBe(false)
      else if (inside(rings, p)) {
        wet++
        for (const [dx, dy] of [[7, 0], [-7, 0], [0, 3], [0, -3]]) {
          expect(inside(rings, { x: p.x + dx, y: p.y + dy }), JSON.stringify(p)).toBe(true)
        }
      }
    }
  }
  expect(wet).toBe(ground.filter(t => t.terrain === 'water').length)
})

test('方形小塘的四角收圓，兩側沿岸鼓出，避免直接沿用菱形切面', () => {
  const map = parseMap(['~~~', '~~~', '~~~'], { x: 0, y: 0 })
  const [{ rings: [ring] }] = planWatercourses(map, staticGround(map, 'town'))
  const xs = ring.map(p => p.x), ys = ring.map(p => p.y)
  const box = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys))
  let area = 0, a = ring[ring.length - 1]
  for (const b of ring) {
    area += (a.x * b.y - b.x * a.y) / 2
    a = b
  }
  // 菱形佔包圍框一半，橢圓約佔八成。
  expect(area / box).toBeGreaterThan(.7)
})

test('渡口水面延伸到木板下方，兩側水道保留橋心', () => {
  const map = parseMap(['~~=~~', '~~=~~', '~~=~~', '~~=~~', '~~=~~'], { x: 2, y: 2 })
  const rings = planWatercourses(map, staticGround(map, 'ferry')).flatMap(p => p.rings)
  for (let y = 1; y <= 3; y++) {
    expect(inside(rings, project({ x: 2, y }))).toBe(false)
    for (const x of [1.55, 2.45]) expect(inside(rings, project({ x, y }))).toBe(true)
  }
})

test('海岸六圖的外海包住四邊，塔內光井保留深坑，望海臺伸向海面', () => {
  for (const id of ['port', 'shoal', 'dock', 'sluice', 'tower', 'tower-top']) {
    const map = world.maps[id]
    const ground = staticGround(map, id)
    const rings = planWatercourses(map, ground).flatMap(p => p.rings)
    for (const tile of [{ x: -5, y: 12 }, { x: map.width + 10, y: 10 }, { x: 15, y: map.height + 4 }, { x: 15, y: -6 }]) {
      expect(inside(rings, project(tile)), id).toBe(true)
    }
    for (const { tile, terrain } of ground) {
      if (terrain === 'pit' && !aboveSea(id, tile)) continue
      expect(inside(rings, project(tile)), JSON.stringify({ id, tile })).toBe(terrain === 'water' || terrain === 'pit')
    }
    if (id === 'tower') {
      expect(inside(rings, project({ x: 30, y: 25 }))).toBe(false)
    }
    if (id === 'tower-top') {
      expect(inside(rings, project({ x: 19, y: 10 }))).toBe(false)
      expect(map.terrain[map.height - 1][towerLookout.x]).toBe('pit')
    }
  }
})
