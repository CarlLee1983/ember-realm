import { expect, test } from 'vitest'
import { foregroundCovers } from './map-decor'

const tile = { x: 5, y: 5 }
const image = {
  x: 0, y: 160, depth: 10, alpha: 1,
  displayOriginX: 32, displayOriginY: 48, scaleX: 2, scaleY: .5,
}
const point = { x: 10.5, y: 149.25 }

test('前景依原點與縮放取樣，只有實心位置阻擋點擊', () => {
  const solid = (x: number, y: number) => x === 37 && y === 26 ? 255 : 0
  expect(foregroundCovers(image, [tile], point, 9, solid)).toBe(true)
  expect(foregroundCovers(image, [tile], { ...point, x: 13 }, 9, solid)).toBe(false)
  expect(foregroundCovers(image, [tile], point, 9, () => null)).toBe(true)
})

test('淡出、深度不足或點在建築輪廓外時，無需讀取像素', () => {
  const unread = () => { throw Error('不應取樣') }
  expect(foregroundCovers({ ...image, alpha: .25 }, [tile], point, 9, unread)).toBe(false)
  expect(foregroundCovers(image, [tile], point, 10, unread)).toBe(false)
  expect(foregroundCovers(image, [tile], { x: 31, y: 165 }, 9, unread)).toBe(false)
})
