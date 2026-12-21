import { expect, test } from 'vitest'
import { isWalkable } from '../core/map'
import { planVeins } from './veins'
import { world } from '../data/world'
import { hallCenters, paintPlinth } from './hall-floor'

for (const id of ['dungeon', 'crypt', 'vault', 'mine', 'shaft', 'core']) {
  test(id + ' 的大廳石環留在開闊地面，不跨牆或深坑', () => {
    const map = world.maps[id]
    const centers = hallCenters(map)
    expect(centers.length).toBeGreaterThan(0)
    for (const { x, y } of centers) {
      for (let j = y - 2; j <= y + 2; j++) for (let i = x - 2; i <= x + 2; i++) {
        expect(isWalkable(map, { x: i, y: j })).toBe(true)
      }
    }
  })
}

test('地城主廳在狹口附近看得到石環', () => {
  expect(hallCenters(world.maps.dungeon).some(p => Math.hypot(p.x - 11, p.y - 10) <= 6)).toBe(true)
})

test('地庫祭壇的石座完整鋪滿三乘兩個阻擋格，沒有擴入前方通路', () => {
  const altar = planVeins(world.maps.vault, 'vault').find(bed => bed.altar)!
  const floors: number[][] = []
  const noop = () => {}
  const ctx = {
    save: noop, restore: noop, translate: noop, transform: noop, strokeRect: noop, fillRect: noop,
    drawImage: (_stone: HTMLImageElement, ...rect: number[]) => floors.push(rect.slice(-4)),
  } as unknown as CanvasRenderingContext2D
  paintPlinth(ctx, altar.tiles, { width: 256, height: 128 } as HTMLImageElement, 'vault')
  expect(floors).toHaveLength(2)
  expect(floors[0]).toEqual([1, 1, 94, 62])
  const [x, y, width, height] = floors[1]
  expect(x).toBeGreaterThan(1)
  expect(y).toBeGreaterThan(1)
  expect(x + width).toBeLessThan(95)
  expect(y + height).toBeLessThan(63)
})
