import { expect, test } from 'vitest'
import { VIEW } from './iso'
import { LandscapeStream, type Chunk } from './landscape-stream'

test('分數捲動及遠距回城都先鋪滿畫面，逐幀補一圈，再釋放舊區塊', () => {
  const live = new Set<Chunk>()
  const stream = new LandscapeStream(chunk => {
    live.add(chunk)
    return () => { expect(live.delete(chunk)).toBe(true) }
  })
  for (const scroll of [{ x: -32.5, y: 495.25 }, { x: 1.25, y: 513.5 }, { x: -8000, y: 3910.5 }]) {
    stream.update(scroll)
    const visible = [...live]
    for (let x = scroll.x; x <= scroll.x + VIEW.width; x += 32) {
      for (let y = scroll.y; y <= scroll.y + VIEW.height; y += 18) {
        if (!visible.some(c => x >= c.x && y >= c.y && x < c.x + 512 && y < c.y + 512))
          throw new Error(`地面有洞 ${x},${y}`)
      }
    }
    for (let i = 0; i < 25; i++) stream.update(scroll)
    expect(live.size).toBeLessThanOrEqual(25)
    expect(live.size).toBeGreaterThanOrEqual(16)
    const settled = stream.stats()
    expect(settled.pending).toBe(0)
    expect(settled.pixels).toBe(live.size * 774 * 774)
    stream.update(scroll)
    expect(stream.stats()).toEqual(settled)
  }
  stream.destroy()
  expect(live.size).toBe(0)
  expect(stream.stats().created).toBe(stream.stats().released)
})
