import type Phaser from 'phaser'

export type DanceTrail = 'cut' | 'reverse' | 'pierce' | 'finish' | 'whirl' | 'step' | 'frenzy' | 'awaken'

type Point = [number, number]
const size = 200

function draw(ctx: CanvasRenderingContext2D, trail: DanceTrail, progress: number) {
  const hot = trail === 'finish' || trail === 'awaken'
  const edge = hot ? '#ff411c' : '#ff922c'
  const gold = hot ? '#ffad32' : '#ffdb68'

  // 中線以畫幅百分比表示。刃尾追上刃尖，各層沿法線同時收窄。
  function blade(width: number, curve: (t: number) => Point) {
    const points = Array.from({ length: 33 }, (_, i) => {
      const t = i / 32
      const [x, y] = curve(t + (1 - t) * progress * .64)
      const radius = width * (1 - progress * .58) * Math.sin(Math.PI * t) * (.55 + t)
      return { x, y, radius }
    })
    const strip = points.map(({ x, y, radius }, i) => {
      const before = points[Math.max(0, i - 1)]
      const after = points[Math.min(32, i + 1)]
      const dx = after.x - before.x
      const dy = after.y - before.y
      const offset = radius / Math.hypot(dx, dy)
      return (side: number): Point => [
        (50 + x - side * dy * offset) * size / 100,
        (50 + y + side * dx * offset) * size / 100,
      ]
    })
    function layer(color: string, outer: number, inner: number) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(...strip[0](outer))
      for (let i = 1; i <= 32; i++) ctx.lineTo(...strip[i](outer))
      for (let i = 31; i > 0; i--) ctx.lineTo(...strip[i](inner))
      ctx.fill()
    }
    layer(edge + '38', 1.8, -1.8)
    layer(edge + 'dd', 1, -1)
    layer(gold, .72, -.8)
    layer('#ffffe8', .42, -.34)
  }

  function cut(sign: number) {
    blade(hot ? 4.8 : 4, t => [84 * t - 42, sign * (32 - 64 * t - 52 * (t - .5) ** 2)])
    blade(1.15, t => [67 * t - 39, sign * (30 - 48 * t + 32 * t * (1 - t))])
  }

  switch (trail) {
    case 'cut': cut(1); break
    case 'reverse': cut(-1); break
    case 'finish':
      cut(1)
      cut(-1)
      break
    case 'pierce':
      blade(3.1, t => [96 * t - 48, 0])
      for (const sign of [-1, 1]) blade(1, t => [68 * t - 35, sign * 8 * (1 - t)])
      break
    case 'step':
      for (const [start, end, y, width] of [[-36, 32, -13, 1.4], [-48, 46, -4, 2.6], [-39, 24, 5, 1], [-26, 39, 12, 1.6]]) {
        blade(width, t => [start + (end - start) * t, y * (1 - .36 * t)])
      }
      break
    case 'whirl':
      for (const sign of [-1, 1]) {
        blade(2.35, t => {
          const a = progress * Math.PI + 2.58 * t - .6
          return [sign * 45 * Math.cos(a), sign * 22.5 * Math.sin(a)]
        })
      }
      break
    case 'frenzy':
    case 'awaken':
      for (const sign of [-1, 1]) {
        blade(hot ? 3.8 : 3, t => [sign * (7 + 26 * Math.sin(2.8 * t)), 40 - 76 * t - progress * 8])
        if (hot) blade(1.6, t => [sign * (19 + 23 * Math.sin(2.6 * t)), 33 - 57 * t - progress * 12])
      }
  }
}

export function danceBladeTexture(scene: Phaser.Scene, trail: DanceTrail, frame: number): string {
  const key = `dance-${trail}-${frame}`
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, size, size)!
    draw(texture.getContext(), trail, frame / 5)
    texture.refresh()
  }
  return key
}
