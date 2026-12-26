import { expect, test } from 'vitest'
import { world } from '../data/world'
import { underground } from './floors'
import { coastMaps } from './watercourse'
import { groundPieces, shows } from './ground-pieces'
import { project, TILE } from './iso'
import { groundBounds } from './map-decor'

// 峽谷是 48×68 的瘦長圖、tower-4f 是 52×52，邊長不到 72 格但整片畫布超過 1600 萬像素，一樣要切。
const oversized = (map: (typeof world.maps)[string]) =>
  map.width >= 72 || map.height >= 72 || groundBounds(map).strips.reduce((sum, strip) => sum + strip.pixelWidth * strip.pixelHeight, 0) > 16_000_000
const big = Object.entries(world.maps).filter(([, map]) => oversized(map))

test('邊長 72 格起或整片超過 1600 萬像素的地圖才把地面切塊；室內的大圖都是虛空一片漆黑的地城樓層或大型海岸水道', () => {
  expect(big.map(([id]) => id)).toEqual(expect.arrayContaining(['foundry', 'vault', 'cistern', 'sluice', 'tower', 'tower-2f', 'tower-3f', 'tower-4f', 'canyon']))
  for (const [id, map] of Object.entries(world.maps)) {
    expect(groundPieces(map).length > 0, id).toBe(oversized(map))
  }
  // 戶外圖由地景串流鋪底，不看這個切塊。
  for (const [id] of big) if (!world.outdoors?.[id]) expect(underground.has(id) || coastMaps.has(id), id).toBe(true)
})

test.each(big)('%s 的地面切塊不超過 1024 像素，落在外接矩形內的整數像素上', (_, map) => {
  const { width, height } = groundBounds(map)
  for (const piece of groundPieces(map)) {
    expect(Math.max(piece.pixelWidth, piece.pixelHeight)).toBeLessThanOrEqual(1024)
    expect(piece.pixelWidth).toBe(piece.width * 1.5)
    expect(piece.pixelHeight).toBe(piece.height * 1.5)
    // 起點落在整數像素上，相鄰兩塊畫出的重疊區才會逐點相同。
    expect(Number.isInteger(piece.offset * 1.5) && Number.isInteger(piece.offsetY * 1.5)).toBe(true)
    expect(piece.offset).toBeGreaterThanOrEqual(0)
    expect(piece.offsetY).toBeGreaterThanOrEqual(0)
    expect(piece.offset + piece.width).toBeLessThanOrEqual(width)
    expect(piece.offsetY + piece.height).toBeLessThanOrEqual(height)
  }
})

test.each(big)('%s 切掉的角落有上下兩塊底色墊著，接在室內色調起鋪的高度', (_, map) => {
  const { top, width, height } = groundBounds(map)
  const [upper, lower, ...rest] = groundPieces(map).map(piece => piece.backdrop)
  expect(upper).toEqual({ offset: 0, offsetY: 0, width, height: -3 * TILE.height - top })
  expect(lower).toEqual({ offset: 0, offsetY: upper!.height, width, height: height - upper!.height })
  expect(rest.every(each => each === undefined)).toBe(true)
})

test.each(big)('%s 的菱形地面連同外圍四格都有切塊蓋住，接縫兩側重疊', (_, map) => {
  const { left, top, width, height } = groundBounds(map)
  const pieces = groundPieces(map).filter(piece => !piece.backdrop)
  // 壁燈的光暈最遠照到菱形外不到四格。每四分之一格取一點，接縫上的點要同時落在兩側的切塊裡。
  const bare: string[] = []
  for (let v = -4; v <= map.height + 4; v += .25) for (let u = -4; u <= map.width + 4; u += .25) {
    const at = project({ x: u, y: v })
    const x = at.x - left, y = at.y - top
    if (x < 0 || y < 0 || x > width || y > height) continue
    if (!pieces.some(p => x >= p.offset && x <= p.offset + p.width && y >= p.offsetY && y <= p.offsetY + p.height)) bare.push(u + ',' + v)
  }
  expect(bare.slice(0, 5)).toEqual([])
  // 同一欄上下相鄰的兩塊重疊兩個世界像素。
  for (const piece of pieces) {
    const below = pieces.find(other => other.offset === piece.offset && other.offsetY > piece.offsetY)
    if (below) expect(below.offsetY).toBe(piece.offsetY + piece.height - 2)
  }
})

test('只有整塊落在範圍外的東西才略過，沒有範圍就整張都畫', () => {
  const view = { left: 0, top: 0, right: 100, bottom: 100 }
  expect(shows(undefined, { x: 9999, y: 9999 }, 0)).toBe(true)
  for (const at of [{ x: -10, y: 50 }, { x: 110, y: 50 }, { x: 50, y: -10 }, { x: 50, y: 110 }]) {
    expect(shows(view, at, 10), JSON.stringify(at)).toBe(true)
    expect(shows(view, at, 9), JSON.stringify(at)).toBe(false)
  }
})
