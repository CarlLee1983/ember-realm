import { expect, test } from 'vitest'
import { barPixels } from './player-bars'

test('頭頂短條保持比例，剩一點與真正耗盡仍能分辨', () => {
  expect(barPixels(50, 100)).toBe(13)
  expect(barPixels(1, 999)).toBe(1)
  expect(barPixels(0, 999)).toBe(0)
  expect(barPixels(0, 0)).toBe(0)
  expect(barPixels(121, 120)).toBe(26)
})
