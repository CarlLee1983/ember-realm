import type Phaser from 'phaser'
import { expect, test } from 'vitest'
import { physicalMap, toWorld, withOverland } from '../core/overland'
import { terrainAt } from '../core/map'
import { world } from '../data/world'
import { isOverlandRuinWall, paintOverlandRuinFoot, wastesRuinMask, wastesRuinProfile, wastesRuinTexture } from './overland-ruins'
import { staticGround } from './landscape-layout'

test('只有鏽蝕荒原的 ruin 格套用連續斷牆渲染', () => {
  expect(isOverlandRuinWall('wastes', 'ruin')).toBe(true)
  expect(isOverlandRuinWall('wastes', 'ash')).toBe(false)
  expect(isOverlandRuinWall('field', 'ruin')).toBe(false)
  expect(isOverlandRuinWall('dungeon', 'building')).toBe(false)
})

test('實體地圖上的 4-bit 鄰接遮罩與單圖計算一致，且斷牆高度維持 18..32 半埋風化範圍', () => {
  const single = world.maps.wastes
  const outdoors = withOverland(world)
  const shared = physicalMap(outdoors, 'wastes')
  let count = 0
  let connected = 0
  for (let y = 0; y < single.height; y++) {
    for (let x = 0; x < single.width; x++) {
      if (terrainAt(single, { x, y }) !== 'ruin') continue
      count++
      const m1 = wastesRuinMask(single, { x, y })
      const m2 = wastesRuinMask(shared, toWorld(outdoors, 'wastes', { x, y }))
      expect(m2).toBe(m1)
      if (m1 > 0) connected++
      const profile = wastesRuinProfile({ x, y }, m1)
      expect(profile.height).toBeGreaterThanOrEqual(18)
      expect(profile.height).toBeLessThanOrEqual(32)
      expect(profile.variant).toBeGreaterThanOrEqual(0)
      expect(profile.variant).toBeLessThanOrEqual(3)
    }
  }
  expect(count).toBeGreaterThan(20)
  expect(connected).toBeGreaterThan(count * .8)
})

test('wastesRuinTexture 以 v2 mask-height-variant 快取，並支援沒有新貼圖時的 fallback', () => {
  const cache = new Map<string, unknown>()
  const noop = () => {}
  const ctx = {
    save: noop, restore: noop, scale: noop, translate: noop, transform: noop,
    fillRect: noop, beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop,
    fill: noop, clip: noop, stroke: noop, drawImage: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
  }
  const scene = {
    textures: {
      exists: (k: string) => cache.has(k) || k === 'terrain/stone-1',
      createCanvas: (k: string, w: number, h: number) => {
        expect(w).toBe(64 * 3)
        expect(h).toBe((24 + 32) * 3)
        const tex = { getContext: () => ctx, refresh: noop }
        cache.set(k, tex)
        return tex
      },
      get: () => ({ getSourceImage: () => ({ width: 64, height: 32 }) }),
    },
  } as unknown as Phaser.Scene

  const k1 = wastesRuinTexture(scene, 5, 24, 2)
  const k2 = wastesRuinTexture(scene, 5, 24, 2)
  expect(k1).toBe('wastes-ruin-v2-5-24-2')
  expect(k2).toBe(k1)
  expect(cache.size).toBe(1)
})

test('paintOverlandRuinFoot 只在 wastes 斷牆鄰接可走格繪製積沙、投影與融合瓦礫', () => {
  const noop = () => {}
  let gradientCalls = 0
  let draws = 0
  const ctx = {
    save: noop, restore: noop, translate: noop, scale: noop, fillRect: noop,
    createRadialGradient: () => { gradientCalls++; return { addColorStop: noop } },
    drawImage: () => { draws++ },
  } as unknown as CanvasRenderingContext2D
  const relics = { width: 1536, height: 768 } as HTMLImageElement
  paintOverlandRuinFoot(ctx, world.maps.wastes, staticGround(world.maps.wastes, 'wastes'), relics)
  expect(gradientCalls).toBeGreaterThan(40)
  expect(draws).toBeGreaterThan(0)

  gradientCalls = 0
  draws = 0
  paintOverlandRuinFoot(ctx, world.maps.field, staticGround(world.maps.field, 'field'), relics)
  expect(gradientCalls).toBe(0)
  expect(draws).toBe(0)
})
