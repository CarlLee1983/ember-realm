import { afterEach, expect, test, vi } from 'vitest'
import { world } from '../data/world'
import { Ambient, signalGlow, ambientFrame, visibleAccent } from './ambient'

afterEach(() => { vi.unstubAllGlobals() })

test('染色過的火盆照原畫的鍵掛燈火，只看染色後的鍵就沒有', () => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) })
  let halos = 0
  const chain: unknown = new Proxy({}, { get: () => () => chain })
  const scene = { textures: { exists: () => true }, add: { graphics: () => chain, image: () => (halos++, chain) } }
  const ambient = new Ambient(scene as never, world.maps.vault!, 'vault', true)
  const image = { texture: { key: 'vault-props/watch-fire' }, x: 0, y: 0, originX: .5, originY: .5, displayWidth: 64, displayHeight: 64, flipX: false }

  ambient.register(image as never)
  expect(halos).toBe(0)
  ambient.register(image as never, 'props/watch-fire')
  expect(halos).toBe(1)
})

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
