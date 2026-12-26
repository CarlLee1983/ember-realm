import type Phaser from 'phaser'
import { expect, test } from 'vitest'
import { world } from '../data/world'
import { unproject } from './iso'
import { groundBounds, masonry, paintLandscape, paintMosaic } from './map-decor'
import { floorTheme } from './floors'

test('備援地圖維持取景，外景不透明，原圖四角均在可走區外，依接地位置由遠到近繪製', () => {
  const scene = { textures: { get: (key: string) => ({ getSourceImage: () => ({ key, width: 1280 }) }) } } as unknown as Phaser.Scene
  for (const [id, map] of Object.entries(world.maps)) {
    const { left, top } = groundBounds(map)
    let state = { x: left, y: top, alpha: 1 }
    const stack: typeof state[] = []
    const feet: number[] = []
    const coast = ['port', 'shoal', 'dock', 'sluice', 'tower', 'tower-top'].includes(id)
    let tilePasses = 0
    const noop = () => {}
    const ctx = {
      save() { stack.push({ ...state }) },
      restore() { state = stack.pop()! },
      set globalAlpha(value: number) { state.alpha = value },
      translate(x: number, y: number) { state.x += x; state.y += y },
      transform: noop, scale: noop, beginPath: noop, rect: noop, moveTo: noop, lineTo: noop,
      closePath: noop, fill: noop, clip: noop, fillRect: noop,
      createLinearGradient: () => ({ addColorStop: noop }),
      drawImage({ key }: { key: string }, x: number, y: number, w: number, h: number) {
        if (key === 'maps/field') expect([x, y, w, h]).toEqual([465, 227, 405, 190])
        if (key === 'maps/meadow') expect([x, y, w, h]).toEqual([350, 174, 560, 248])
        if (!key.startsWith('props/')) return
        if (coast) expect(tilePasses, id).toBe(1)
        expect(state.alpha, id).toBe(1)
        feet.push(state.y)
        for (const dx of [x, x + w]) for (const dy of [y, y + h]) {
          const tile = unproject({ x: state.x + dx, y: state.y + dy })
          expect(map.terrain[tile.y]?.[tile.x], id).toBeUndefined()
        }
      },
    } as unknown as CanvasRenderingContext2D
    paintLandscape(scene, ctx, map, id, left, top, () => { tilePasses++ })
    expect(tilePasses, id).toBe(1)
    if (coast) expect(feet.length, id).toBeLessThanOrEqual(3)
    expect(feet.length, id).toBeGreaterThan(0)
    expect(feet, id).toEqual([...feet].sort((a, b) => a - b))
  }
})

test('備援石板兩側取圖留在 64 × 32 圖內，牆面與石帽仍以四倍密度繪製', () => {
  const draws: number[][] = []
  const noop = () => {}
  const context = {
    save: noop, restore: noop, scale: noop, translate: noop, transform: noop, fillRect: noop,
    beginPath: noop, moveTo: noop, lineTo: noop, fill: noop,
    drawImage: (_image: unknown, ...args: number[]) => draws.push(args),
  }
  const scene = { textures: {
    exists: () => false,
    createCanvas: (_key: string, width: number, height: number) => {
      expect([width, height]).toEqual([256, 256])
      return { context, refresh: noop }
    },
    get: () => ({ getSourceImage: () => ({ width: 64, height: 32 }) }),
  } } as unknown as Phaser.Scene
  masonry(scene, 'vault')
  const side = [16, 8, 32, 16, 0, 0, 32, 32]
  expect(draws).toEqual([side, side, [0, 0, 64, 32]])
})

test.each([
  { name: '完整高解析', field: [1792, 840, 651, 317.8, 567, 266], other: [1792, 840, 490, 243.6, 784, 347.2] },
  { name: '裁切高解析', field: [575, 275, 4, 4.8, 567, 266], other: [792, 356, 4, 4.6, 784, 347.2] },
  { name: '標準備援', field: [1280, 600, 465, 227, 405, 190], other: [1280, 600, 350, 174, 560, 248] },
])('$name 地景在整幅與串流繪製時都維持取景及鏡射單元', ({ field, other }) => {
  const frame = (id: string) => ['field', 'marsh', 'canyon'].includes(id) ? field : other
  const scene = { textures: { get: (key: string) => ({ getSourceImage() {
    const [naturalWidth, naturalHeight] = frame(key.slice(5))
    return { key, naturalWidth, naturalHeight }
  } }) } } as unknown as Phaser.Scene
  const noop = () => {}
  const draws = new Map<string, number[]>()
  const ctx = {
    save: noop, restore: noop, translate: noop, transform: noop, scale: noop, beginPath: noop,
    rect: noop, moveTo: noop, lineTo: noop, closePath: noop, fill: noop, clip: noop, fillRect: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    drawImage({ key }: { key: string }, ...args: number[]) {
      if (key.startsWith('maps/')) draws.set(key.slice(5), args)
    },
  } as unknown as CanvasRenderingContext2D
  for (const id of [...Object.keys(world.maps), 'meadow']) {
    const map = world.maps[id === 'meadow' ? 'field' : id]
    const { left, top } = groundBounds(map)
    for (const stream of [false, true]) {
      draws.clear()
      if (stream) paintMosaic(scene, ctx, map, id, { x: 0, y: 0, size: 512 })
      else paintLandscape(scene, ctx, map, id === 'meadow' ? 'field' : id, left, top)
      // 廢爐鍛坊沿用地城的底圖，不讀它自己名下的圖。
      if (id !== floorTheme(id)) expect(draws.has(id), id).toBe(false)
      const args = draws.get(floorTheme(id))!
      expect(args, id).toBeDefined()
      frame(id).slice(2).forEach((value, i) => expect(args[i], id).toBeCloseTo(value, 10))
      expect(args.slice(4)).toEqual([0, 0, 561, 249])
    }
  }
})
