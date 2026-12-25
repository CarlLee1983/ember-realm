import { expect, it } from 'vitest'
import type { Point } from '../core/map'
import { castOutline } from './cast-ground'

const square = (radius: number) => {
  const side = 2 * radius + 1
  return Array.from({ length: side * side }, (_, i) => ({ x: i % side - radius, y: Math.floor(i / side) - radius }))
}

const covers = (loops: Point[][], { x, y }: Point) => loops.reduce((inside, loop) =>
  loop.reduce((odd, a, i) => {
    const b = loop[(i + 1) % loop.length]
    return a.y > y !== b.y > y && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x ? !odd : odd
  }, inside), false)

it('一格重砸的外緣是正圓', () => {
  const [rim, ...rest] = castOutline(square(1))
  expect(rest).toEqual([])
  for (const p of rim) expect(Math.hypot(p.x, p.y)).toBeCloseTo(1.5)
})

it.each([
  ['單格', [{ x: 0, y: 0 }]],
  ['半徑一', square(1)],
  ['半徑四', square(4)],
  ['直線', [0, 1, 2, 3].map(x => ({ x, y: 0 }))],
  ['斜線', [0, 1, 2, 3].map(i => ({ x: i, y: i }))],
  ['反斜線', [0, 1, 2, 3].map(i => ({ x: i, y: -i }))],
  ['缺角與中空', square(2).filter(({ x, y }) => (x || y) && !(x > 0 && y > 0))],
] as const)('%s：會中招的格心都在外緣內，旁邊的格心都在外面', (_name, tiles) => {
  const loops = castOutline(tiles)
  for (let y = -6; y <= 6; y++) {
    for (let x = -6; x <= 6; x++) {
      // 稍微偏離格線，避開射線剛好穿過頂點。
      expect(covers(loops, { x: x + .001, y: y + .002 }), x + ',' + y).toBe(tiles.some(t => t.x === x && t.y === y))
    }
  }
})
