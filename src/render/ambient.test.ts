import { expect, test } from 'vitest'
import { ambientFrame, visibleAccent } from './ambient'

test('動態風物按固定節奏更新，開啟減少動態後不再產生畫格', () => {
  expect(ambientFrame(1000, false)).toBe(ambientFrame(1010, false))
  expect(ambientFrame(1050, false)).toBeGreaterThan(ambientFrame(1000, false)!)
  expect(ambientFrame(1000, true)).toBeNull()
  expect(ambientFrame(1400, true)).toBeNull()
})

test('略過畫面外及人物身旁的前景裝飾', () => {
  const view = { scrollX: -200, scrollY: 40 }
  const feet = [{ x: 110, y: 160 }]
  expect(visibleAccent({ x: 110, y: 120 }, view, feet)).toBe(false)
  expect(visibleAccent({ x: 880, y: 120 }, view, feet)).toBe(false)
  expect(visibleAccent({ x: 60, y: 570 }, view, feet)).toBe(false)
  expect(visibleAccent({ x: -12, y: 120 }, view, feet)).toBe(true)
})
