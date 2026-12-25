import { expect, test } from 'vitest'
import { parseMap } from '../core/map'
import { highlandsMap } from '../data/highlands-map'
import { project, unproject } from './iso'
import { staticGround } from './landscape-layout'
import { cliffLook, planEscarpments } from './escarpment'

test('相鄰斷崖共用頂面邊界，僅朝向谷底的兩側露出岩壁，後方道路不升高', () => {
  const map = parseMap(['====', '.^^.', '.^^.', '....'], { x: 0, y: 0 }, [])
  const ridge = planEscarpments(map, staticGround(map, 'canyon'))
  expect(ridge).toHaveLength(4)
  expect(ridge.flatMap(cell => cell.faces)).toHaveLength(4)
  const [back, left, right, front] = ridge
  expect(ridge.filter(c => c.sheltered)).toEqual([front])
  expect(back.faces).toHaveLength(0)
  expect(back.right).toEqual(right.back)
  expect(back.front).toEqual(right.left)
  expect(back.left).toEqual(left.back)
  expect(back.front).toEqual(left.right)
})

test('分區取景沿用跨區實體岩脊，地圖外填充的斷崖不參與輪廓', () => {
  const map = parseMap(['.=.', '^^^', '^^^'], { x: 0, y: 0 })
  const ground = staticGround(map, 'field')
  const regions = [{ id: 'field', x: 0, y: 0, width: 2, height: 2 }]
  const ridge = planEscarpments(map, ground, regions)
  expect(ridge).toHaveLength(2)
  const tile = ground.find(c => c.tile.x === 1 && c.tile.y === 1)!
  const halo = planEscarpments(map, [{ ...tile, owned: false }], regions)
  expect(halo).toEqual([ridge[1]])
  expect(halo[0].faces).toHaveLength(2)
  expect(ridge[0].faces).toHaveLength(1)
})

test('岩脊後緣低於路心，主峰與坡腳投影留在地表的取景範圍', () => {
  const map = parseMap(['.^^^^^', '^^=^^^', '^^^^^^', '^^^^^^'], { x: 0, y: 0 })
  const ridge = planEscarpments(map, staticGround(map, 'highlands'))
  const cell = ridge.find(c => c.at.x === 32 && c.at.y === 80)!
  // (3, 2) 正後方的路心 (2, 1) 在畫面 y = 48。
  expect(cell.back.y - cell.back.rise).toBeGreaterThan(48)
  for (const upper of [false, true]) {
    const cells = planEscarpments(highlandsMap, staticGround(highlandsMap, 'highlands'), undefined, upper)
    const extents = cells.flatMap(c => [c.back, c.front, c.left, c.right, ...c.faces.flatMap(f => f.edge)].map(v =>
      Math.max(Math.abs(c.at.x - v.x), Math.abs(c.at.y - v.y + v.rise))))
    expect(Math.max(...extents)).toBeLessThan(60)
    expect(cells.every(c => c.faces.every(f => f.b.x > f.a.x))).toBe(true)
  }
})

test('高地尖角保留格心與岩緣的間距，風化輪廓不能伸進岩後的可走格', () => {
  const cells = planEscarpments(highlandsMap, staticGround(highlandsMap, 'highlands'))
  for (const tile of [{ x: 63, y: 18 }, { x: 22, y: 44 }, { x: 56, y: 54 }]) {
    const { x, y } = project(tile)
    const c = cells.find(c => c.at.x === x && c.at.y === y + 32)!
    expect(c.back.y - c.back.rise - y).toBeGreaterThan(6)
  }
})

test('狹長斷崖不會沿全長再疊一道平行矮牆，寬厚山體仍形成岩台', () => {
  const map = parseMap(['^^^^^^^.', '^^^^^^^.', '........', '^^^^^^^.', '^^^^^^^.', '^^^^^^^.', '^^^^^^^.'], { x: 7, y: 0 })
  const shelf = planEscarpments(map, staticGround(map, 'canyon'), undefined, true)
  const narrow = shelf.filter(c => unproject(c.at).y < 3)
  expect(narrow.length).toBeLessThan(3)
  expect(shelf.length).toBeGreaterThan(narrow.length)
  for (const c of shelf) {
    const y = unproject(c.at).y
    expect(y === 0 || (y >= 3 && y <= 5)).toBe(true)
  }
})

test('高地寬闊岩台留出成片空隙，同一格納入鄰區取景時不改變露岩位置', () => {
  const ground = staticGround(highlandsMap, 'highlands')
  const ridge = planEscarpments(highlandsMap, ground)
  const plateau = ridge.filter(c => c.sheltered && !c.faces.length)
  const groups = plateau.filter(c => c.growth)
  expect(groups.length).toBeGreaterThan(0)
  expect(groups.length).toBeLessThan(plateau.length / 2)
  const point = unproject(groups[0].at)
  const halo = ground.find(c => c.tile.x === point.x && c.tile.y === point.y)!
  expect(planEscarpments(highlandsMap, [{ ...halo, owned: false }])).toEqual([groups[0]])
})

test('荒原兩塊與峽谷的崖頂是鏽蝕乾地貌，草原與沼澤不是', () => {
  for (const id of ['wastes', 'wastes-west', 'canyon']) expect(cliffLook(id).dry, id).toBe(true)
  for (const id of ['field', 'highlands', 'marsh', 'ferry']) expect(cliffLook(id).dry, id).toBe(false)
  const map = parseMap(['^^^', '^^^', '...'], { x: 0, y: 2 })
  const looks = (id: string) => new Set(planEscarpments(map, staticGround(map, id)).map(c => c.look))
  expect([...looks('wastes')]).toEqual([cliffLook('wastes')])
  expect([...looks('field')]).toEqual([cliffLook('field')])
})

test('地貌交界的崖頂互相咬合，不沿格線一刀切開', () => {
  const map = parseMap(Array.from({ length: 24 }, () => '^'.repeat(24) + '.'), { x: 24, y: 0 })
  const regions = [{ id: 'wastes', x: 0, y: 0, width: 12, height: 24 }, { id: 'canyon', x: 12, y: 0, width: 13, height: 24 }]
  const ground = staticGround(map, 'wastes').map(c => ({ ...c, id: c.tile.x < 12 ? 'wastes' : 'canyon' }))
  const cells = planEscarpments(map, ground, regions).map(c => ({ ...unproject(c.at), look: c.look }))
  expect(cells.some(c => c.x < 12 && c.look === cliffLook('canyon'))).toBe(true)
  expect(cells.some(c => c.x >= 12 && c.look === cliffLook('wastes'))).toBe(true)
  expect(cells.filter(c => c.x < 6).every(c => c.look === cliffLook('wastes'))).toBe(true)
})

test('據點沒有自己的地貌，裡面與邊上的崖頂跟著最近的野外圖', () => {
  const map = parseMap(Array.from({ length: 24 }, () => '^'.repeat(24) + '.'), { x: 24, y: 0 })
  const regions = [{ id: 'ferry', x: 0, y: 0, width: 25, height: 12 }, { id: 'wastes', x: 0, y: 12, width: 25, height: 12 }]
  const ground = staticGround(map, 'wastes').map(c => ({ ...c, id: c.tile.y < 12 ? 'ferry' : 'wastes' }))
  const cells = planEscarpments(map, ground, regions)
  expect(cells.every(c => c.look === cliffLook('wastes'))).toBe(true)
})
