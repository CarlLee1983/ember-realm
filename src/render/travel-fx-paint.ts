import type { TravelTimeline } from './travel-fx'

type Frame = NonNullable<ReturnType<TravelTimeline['sample']>>
type Surface = CanvasRenderingContext2D

const tint = {
  recall: ['#199bea', '#63f8ff', '#d8fff9'],
  hearth: ['#159981', '#ffd06a', '#fff3b7'],
  waystone: ['#933aff', '#eaa2ff', '#fff1ff'],
}

function glow(ctx: Surface, x: number, y: number, w: number, h: number, color: string, alpha: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(w, h)
  const falloff = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  falloff.addColorStop(0, color)
  falloff.addColorStop(0.45, color + '66')
  falloff.addColorStop(1, color + '00')
  ctx.fillStyle = falloff
  ctx.globalAlpha *= alpha
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

// 所有曲線以腳點為原點，以同一時鐘取樣，暫停不會讓星屑跳動。
export function paintTravel(ctx: Surface, frame: Frame, halo: CanvasImageSource) {
  const [shade, light, core] = tint[frame.travel]
  const t = frame.progress
  const leaving = frame.stage === 'depart'
  const ease = 1 - (1 - t) ** 3
  const radius = leaving ? 52 - 35 * t * t : 18 + 35 * ease
  const intensity = leaving ? 0.45 + t * 0.55 : 1 - t * t
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  glow(ctx, 0, 0, 78, 30, shade, 0.58 * intensity)
  glow(ctx, 0, 0, 53, 6, light, 0.55 * intensity)
  // 取原畫的底部法陣作地表亮紋，戒指另疊金色折光。
  ctx.globalAlpha = frame.reduced ? 0.36 : intensity * (frame.travel === 'hearth' ? 0.45 : 0.78)
  ctx.drawImage(halo, -49, -83, 98, 98)
  ctx.globalAlpha = intensity
  if (frame.reduced) {
    ctx.restore()
    return
  }

  const flare = leaving ? 0.1 + 0.9 * t * t : (1 - t) ** 4
  glow(ctx, 0, -39, 32, 85, shade, 0.67 * flare)
  glow(ctx, 0, -55, 8, 98, core, 0.65 * flare)
  // 斷續弧線在地面反向旋轉，交點向中央收束，再從新落點擴開。
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3 + (leaving ? t * t : -ease) * 0.85
    ctx.beginPath()
    ctx.ellipse(0, 0, radius, radius * 0.36, 0, angle, angle + 0.73)
    ctx.strokeStyle = light
    ctx.lineWidth = 0.85
    ctx.stroke()
    const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius * 0.36
    glow(ctx, x, y, 6, 2, core, 0.9)
  }

  // 光絲分批升起。離場沿螺線捲入，落地往外拋出再飄散。
  for (let i = 0; i < 34; i++) {
    const delay = i % 5 * 0.034
    if (t < delay) continue
    const p = (t - delay) / (1 - delay)
    const arc = leaving ? p * p : 1 - (1 - p) ** 2
    const angle = i * 2.4 + (leaving ? arc : -arc) * 1.4
    const length = 33 + i * 23 % 74
    const r = (23 + i * 19 % 42) * (leaving ? 1 - arc : 0.18 + 0.82 * arc)
    const x = Math.cos(angle) * r
    const y = Math.sin(angle) * r * 0.36 - length * (leaving ? arc : arc - 0.39 * p * p)
    const size = 0.6 + (i % 4) * 0.32
    ctx.globalAlpha = intensity * (leaving ? 0.52 + p * 0.48 : 1 - p ** 3)
    if (i % 3 === 0) {
      const tail = leaving ? 36 * arc : 32 * (1 - p)
      const streak = ctx.createLinearGradient(x, y, x, y + tail + 1)
      streak.addColorStop(0, light)
      streak.addColorStop(1, shade + '00')
      ctx.strokeStyle = streak
      ctx.lineWidth = size * 0.76
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.quadraticCurveTo(x, y + tail * 0.6, x + Math.sin(angle) * tail * 0.35, y + tail)
      ctx.stroke()
    }
    glow(ctx, x, y, 3 * size, 5 * size, light, 0.68)
    ctx.fillStyle = i % 2 ? light : core
    ctx.fillRect(x - size / 2, y - size, size, 2 * size)
  }
  ctx.restore()
}
