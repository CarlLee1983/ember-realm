import { expect, test } from 'vitest'
import { isWalkable, parseMap, terrainAt } from '../core/map'
import { world } from '../data/world'
import { staticGround } from './landscape-layout'
import { planWestShore } from './west-shore'

test('西岸的蘆葦與殘骸只在貼岸淺水，漂流木與枯叢只在路外的灰地，別的地圖沒有', () => {
  const map = world.maps['wastes-west']!
  const props = planWestShore(map, staticGround(map, 'wastes-west'))
  expect(new Set(props.map(p => p.kind))).toEqual(new Set(['reeds', 'wreck', 'anchor', 'drift', 'brush', 'bones']))
  for (const { tile, kind } of props) {
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([dx, dy]) => ({ x: tile.x + dx!, y: tile.y + dy! }))
    if (kind === 'reeds' || kind === 'wreck' || kind === 'anchor') {
      expect(terrainAt(map, tile)).toBe('water')
      expect(near.some(next => isWalkable(map, next))).toBe(true)
    } else {
      expect(terrainAt(map, tile)).toBe('ash')
      expect(near.map(next => terrainAt(map, next))).not.toContain('road')
      expect(near.map(next => terrainAt(map, next))).not.toContain('rubble')
    }
  }
  expect(planWestShore(map, staticGround(map, 'wastes'))).toEqual([])
  const open = parseMap(['~~~~', '~~~~'], { x: 0, y: 0 })
  expect(planWestShore(open, staticGround(open, 'wastes-west'))).toEqual([])
})
