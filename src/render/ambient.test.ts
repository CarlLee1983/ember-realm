import { expect, test } from 'vitest'
import { signalGlow, ambientFrame, visibleAccent } from './ambient'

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

test('航燈依序引路，船上三點稍後依序回應，減少動態時只保留烘焙亮點', () => {
  expect(signalGlow(0, 0)).toBeGreaterThan(signalGlow(0, 3))
  expect(signalGlow(3, 3)).toBeGreaterThan(signalGlow(3, 0))
  expect(signalGlow(3, 3)).toBeGreaterThan(signalGlow(3, 5))
  expect(signalGlow(6, 0)).toBeCloseTo(signalGlow(0, 0))
  expect(signalGlow(null, 4)).toBe(0)
})
