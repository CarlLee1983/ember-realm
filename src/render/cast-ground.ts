import type { Point, Tile } from '../core/map'
import type { enemySpell } from './enemy-spell'

export type CastFamily = NonNullable<ReturnType<typeof enemySpell>>

/** glow 是外緣與紋路的亮色，stain 是染在地面的底色。 */
const inks: Readonly<Record<CastFamily, { glow: string; stain: string }>> = {
  physical: { glow: '#ffc873', stain: '#8f3f1c' },
  hellfire: { glow: '#ffc05c', stain: '#a8320f' },
  fire: { glow: '#ffa54f', stain: '#a8320f' },
  wind: { glow: '#a6efdd', stain: '#2c7f78' },
  ice: { glow: '#ace4ff', stain: '#2d6d9e' },
  thunder: { glow: '#ffea95', stain: '#7a6a24' },
  venom: { glow: '#c4dc8a', stain: '#4a6b1e' },
  bind: { glow: '#ffd8b2', stain: '#7a5134' },
  lull: { glow: '#e2baff', stain: '#6a3f94' },
  hush: { glow: '#b8c0ff', stain: '#3f4a94' },
  arcane: { glow: '#ffabd6', stain: '#94306a' },
}

export const castGlow = (family: CastFamily) => parseInt(inks[family].glow.slice(1), 16)

/** 轉角再圓就會切掉最外角的格心，那一格仍會中招。 */
const cornerRadius = 1.5
const arcSteps = 10

/** 受擊格的外緣，每圈一個多邊形（格子座標）。凸角磨圓，格心都留在圈內；凹角維持原樣，不多標安全的格子。 */
export function castOutline(tiles: readonly Tile[]): Point[][] {
  const cells = new Set(tiles.map(t => t.x + ',' + t.y))
  const has = (x: number, y: number) => cells.has(x + ',' + y)
  const edges = new Map<string, { from: Point; to: Point }[]>()
  const add = (fromX: number, fromY: number, toX: number, toY: number) => {
    const key = fromX + ',' + fromY
    edges.set(key, [...edges.get(key) ?? [], { from: { x: fromX, y: fromY }, to: { x: toX, y: toY } }])
  }
  for (const { x, y } of tiles) {
    const [l, t, r, b] = [x - .5, y - .5, x + .5, y + .5]
    if (!has(x, y - 1)) add(l, t, r, t)
    if (!has(x + 1, y)) add(r, t, r, b)
    if (!has(x, y + 1)) add(r, b, l, b)
    if (!has(x - 1, y)) add(l, b, l, t)
  }
  const loops: Point[][] = []
  for (const starts of edges.values()) {
    while (starts.length) {
      let edge = starts.pop()!
      const first = edge.from
      const corners: Point[] = []
      for (;;) {
        const { from, to } = edge
        const closed = to.x === first.x && to.y === first.y
        const nexts = edges.get(to.x + ',' + to.y)!
        // 兩格只在角上相碰時右轉，各自成圈。
        const turn = (next: { to: Point }) => (to.x - from.x) * (next.to.y - to.y) - (to.y - from.y) * (next.to.x - to.x)
        const right = nexts.findIndex(next => turn(next) > 0)
        if (closed && right < 0) {
          corners.push(to)
          break
        }
        const [next] = nexts.splice(right < 0 ? 0 : right, 1)
        if (turn(next) !== 0) corners.push(to)
        edge = next
      }
      loops.push(roundCorners(corners))
    }
  }
  return loops
}

function roundCorners(corners: readonly Point[]): Point[] {
  return corners.flatMap((at, i) => {
    const before = corners[(i + corners.length - 1) % corners.length]
    const after = corners[(i + 1) % corners.length]
    const lengthIn = Math.hypot(at.x - before.x, at.y - before.y)
    const lengthOut = Math.hypot(after.x - at.x, after.y - at.y)
    const into = { x: (at.x - before.x) / lengthIn, y: (at.y - before.y) / lengthIn }
    const out = { x: (after.x - at.x) / lengthOut, y: (after.y - at.y) / lengthOut }
    if (into.x * out.y - into.y * out.x < 0) return [at]
    const r = Math.min(cornerRadius, lengthIn / 2, lengthOut / 2)
    return Array.from({ length: arcSteps + 1 }, (_, step) => {
      const angle = step / arcSteps * Math.PI / 2
      const along = r * (1 - Math.sin(angle)), away = r * (1 - Math.cos(angle))
      return { x: at.x - into.x * along + out.x * away, y: at.y - into.y * along + out.y * away }
    })
  })
}

function trace(ctx: CanvasRenderingContext2D, loops: readonly (readonly Point[])[]) {
  ctx.beginPath()
  for (const loop of loops) {
    loop.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))
    ctx.closePath()
  }
}

function randomFrom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = Math.imul(state, 1664525) + 1013904223 >>> 0
    return state / 2 ** 32
  }
}

/** 在格子座標裡畫地面痕跡，投影由呼叫端的變換負責。standable 是站得住的格子，牆與地圖外不畫。 */
export function paintCastGround(ctx: CanvasRenderingContext2D, tiles: readonly Tile[], standable: readonly Tile[], center: Point, family: CastFamily) {
  const { glow, stain } = inks[family]
  const loops = castOutline(tiles)
  const reach = Math.max(...tiles.map(t => Math.max(Math.abs(t.x - center.x), Math.abs(t.y - center.y)))) + .5
  ctx.beginPath()
  for (const { x, y } of standable) ctx.rect(x - .5, y - .5, 1, 1)
  ctx.clip()
  trace(ctx, loops)
  ctx.save()
  ctx.clip('evenodd')
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.fillStyle = stain
  ctx.globalAlpha = .34
  ctx.fill('evenodd')
  // 往外緣漸濃，站在邊上也看得出還在範圍內。
  ctx.strokeStyle = stain
  ctx.globalAlpha = .2
  for (const width of [1.6, 1, .5]) {
    ctx.lineWidth = width
    ctx.stroke()
  }
  ctx.translate(center.x, center.y)
  paintMarks(ctx, family, reach, glow, randomFrom(Math.imul(center.x + 7, 73856093) ^ Math.imul(center.y + 3, 19349663)))
  ctx.restore()
  trace(ctx, loops)
  ctx.lineJoin = 'round'
  ctx.strokeStyle = glow
  for (const [width, alpha] of [[.3, .16], [.16, .3], [.05, .95]]) {
    ctx.lineWidth = width
    ctx.globalAlpha = alpha
    ctx.stroke()
  }
}

type Random = () => number

function paintMarks(ctx: CanvasRenderingContext2D, family: CastFamily, reach: number, glow: string, random: Random) {
  switch (family) {
    case 'physical': return cracks(ctx, reach, random, '#1c0c06', glow, .75)
    case 'fire':
    case 'hellfire': return cracks(ctx, reach, random, '#2a0b05', '#ff8a2e', 1)
    case 'thunder': return cracks(ctx, reach, random, '#5a4a12', '#fff3b0', .95)
    case 'ice': return frost(ctx, reach, random, glow)
    case 'wind': return swirl(ctx, reach, glow)
    case 'venom': return bubbles(ctx, reach, random, glow)
    case 'bind': return chains(ctx, reach, glow)
    case 'lull': return sigil(ctx, reach, glow, 5)
    case 'hush': return sigil(ctx, reach, glow, 4)
    case 'arcane': return sigil(ctx, reach, glow, 6)
  }
}

function line(ctx: CanvasRenderingContext2D, points: readonly Point[], color: string, width: number, alpha: number) {
  ctx.beginPath()
  points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.globalAlpha = alpha
  ctx.stroke()
}

/** 由中心往外裂開，越外越細，每條帶一道岔口。 */
function cracks(ctx: CanvasRenderingContext2D, reach: number, random: Random, dark: string, light: string, strength: number) {
  const count = Math.round(6 + reach)
  const branch = (from: Point, heading: number, length: number, width: number) => {
    const steps = Math.max(3, Math.round(length / .35))
    const points = [from]
    let angle = heading
    for (let i = 0; i < steps; i++) {
      angle = heading + (random() - .5) * 1.3
      const last = points[points.length - 1]
      points.push({ x: last.x + Math.cos(angle) * length / steps, y: last.y + Math.sin(angle) * length / steps })
    }
    points.slice(1).forEach((to, i) => {
      const taper = width * (1 - i / steps * .75)
      line(ctx, [points[i], to], dark, taper * 2.4, .7)
    })
    points.slice(1).forEach((to, i) => {
      const taper = width * (1 - i / steps * .75)
      line(ctx, [points[i], to], light, taper * 2, .22 * strength)
      line(ctx, [points[i], to], light, taper * .8, .9 * strength)
    })
    return points
  }
  for (let i = 0; i < count; i++) {
    const heading = (i + (random() - .5) * .6) / count * Math.PI * 2
    const points = branch({ x: 0, y: 0 }, heading, reach * (.8 + random() * .3), .07)
    const fork = points[Math.floor(points.length * (.35 + random() * .25))]
    branch(fork, heading + (random() < .5 ? -.8 : .8), reach * .4, .045)
  }
}

function frost(ctx: CanvasRenderingContext2D, reach: number, random: Random, glow: string) {
  const count = Math.round(8 + reach * 1.5)
  for (let i = 0; i < count; i++) {
    const heading = (i + (random() - .5) * .3) / count * Math.PI * 2
    const at = (ahead: number, side: number) => ({
      x: Math.cos(heading) * ahead - Math.sin(heading) * side,
      y: Math.sin(heading) * ahead + Math.cos(heading) * side,
    })
    const tip = reach * (i % 2 ? .62 : .95)
    line(ctx, [at(.15, 0), at(tip, 0)], glow, .05, .8)
    for (let ahead = tip * .4; ahead < tip * .95; ahead += .32) {
      const barb = Math.min(.3, (tip - ahead) * .6)
      line(ctx, [at(ahead + barb, -barb), at(ahead, 0), at(ahead + barb, barb)], glow, .035, .65)
    }
  }
}

function swirl(ctx: CanvasRenderingContext2D, reach: number, glow: string) {
  for (let arm = 0; arm < 5; arm++) {
    const points = Array.from({ length: 28 }, (_, i) => {
      const t = i / 27
      const angle = arm / 5 * Math.PI * 2 + t * 2.6
      return { x: Math.cos(angle) * reach * (.15 + .85 * t), y: Math.sin(angle) * reach * (.15 + .85 * t) }
    })
    line(ctx, points, glow, .18, .16)
    line(ctx, points, glow, .05, .75)
    line(ctx, points.slice(8, 22).map(p => ({ x: p.x * .86, y: p.y * .86 })), glow, .03, .5)
  }
}

function bubbles(ctx: CanvasRenderingContext2D, reach: number, random: Random, glow: string) {
  const count = Math.round(8 + reach * reach * 2)
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2
    const away = Math.sqrt(random()) * reach
    const radius = .08 + random() * .2
    ctx.beginPath()
    ctx.arc(Math.cos(angle) * away, Math.sin(angle) * away, radius, 0, Math.PI * 2)
    ctx.fillStyle = ctx.strokeStyle = glow
    ctx.globalAlpha = .2
    ctx.fill()
    ctx.globalAlpha = .7
    ctx.lineWidth = .035
    ctx.stroke()
  }
}

function ring(ctx: CanvasRenderingContext2D, radius: number, width: number, alpha: number) {
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, Math.PI * 2)
  ctx.lineWidth = width
  ctx.globalAlpha = alpha
  ctx.stroke()
}

function chains(ctx: CanvasRenderingContext2D, reach: number, glow: string) {
  ctx.strokeStyle = glow
  for (const radius of [reach * .45, reach * .78]) {
    const links = Math.max(8, Math.round(radius * 14))
    for (let i = 0; i < links; i++) {
      const angle = i / links * Math.PI * 2
      ctx.beginPath()
      ctx.ellipse(Math.cos(angle) * radius, Math.sin(angle) * radius, radius * 3.6 / links, i % 2 ? .03 : .1, angle + Math.PI / 2, 0, Math.PI * 2)
      ctx.lineWidth = .045
      ctx.globalAlpha = .8
      ctx.stroke()
    }
  }
}

/** 法陣：雙圈夾刻痕，中間是 points 個角的星。 */
function sigil(ctx: CanvasRenderingContext2D, reach: number, glow: string, points: number) {
  ctx.strokeStyle = glow
  const outer = reach * .86, inner = reach * .7
  ring(ctx, outer, .05, .8)
  ring(ctx, inner, .035, .7)
  const at = (turn: number, radius: number) => ({ x: Math.cos(turn * Math.PI * 2) * radius, y: Math.sin(turn * Math.PI * 2) * radius })
  const ticks = points * 6
  for (let i = 0; i < ticks; i++) line(ctx, [at(i / ticks, inner + (outer - inner) * (i % 3 ? .55 : .15)), at(i / ticks, outer)], glow, .035, .65)
  for (let i = 0; i < points; i++) line(ctx, [at(i / points, inner), at((i + (points === 4 ? 1 : 2)) / points, inner)], glow, .045, .75)
}
