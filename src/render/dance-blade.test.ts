import type Phaser from 'phaser'
import { expect, test } from 'vitest'
import { danceBladeTexture, type DanceTrail } from './dance-blade'

const trails: DanceTrail[] = ['cut', 'reverse', 'pierce', 'finish', 'whirl', 'step', 'frenzy', 'awaken']

test('八種刀光各有六幀，重播時直接取用已載入的紋理', () => {
  const keys = new Set<string>()
  const scene = { textures: { exists: () => true } } as unknown as Phaser.Scene
  for (const trail of trails) {
    for (let frame = 0; frame < 6; frame++) {
      const key = danceBladeTexture(scene, trail, frame)
      keys.add(key)
      expect(danceBladeTexture(scene, trail, frame)).toBe(key)
    }
  }
  expect(keys.size).toBe(48)
})

test('新建的刀光每幀都有形狀，收尾時覆蓋的面積變小', () => {
  // 用多邊形面積估計各層用色量，透明度由場景另行處理。
  const areas = new Map<string, number>()
  const scene = { textures: {
    exists: (key: string) => areas.has(key),
    createCanvas(key: string) {
      let area = 0
      let path: [number, number][] = []
      const ctx = {
        beginPath() { path = [] },
        moveTo(x: number, y: number) { path.push([x, y]) },
        lineTo(x: number, y: number) { path.push([x, y]) },
        fill() {
          let sum = 0
          path.forEach(([x, y], i) => {
            const [u, v] = path[(i + 1) % path.length]
            sum += x * v - y * u
          })
          area += Math.abs(sum) / 2
        },
      }
      return { getContext: () => ctx, refresh: () => areas.set(key, area) }
    },
  } } as unknown as Phaser.Scene
  for (const trail of trails) {
    const frames = Array.from({ length: 6 }, (_, i) => areas.get(danceBladeTexture(scene, trail, i))!)
    for (const area of frames) expect(area, trail).toBeGreaterThan(0)
    expect(frames[5], trail).toBeLessThan(frames[0])
  }
})
