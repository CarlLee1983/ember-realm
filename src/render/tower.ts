import { towerLookout } from '../data/tower-top-map'
import { project } from './iso'

export const beaconLamps = [
  { x: towerLookout.x - 2.8, y: towerLookout.y + 1.4, tilt: -.12, key: 'sea-lamp', size: 60 },
  { x: towerLookout.x - .9, y: towerLookout.y + 1.4, tilt: -.07, key: 'sea-lamp', size: 62 },
  { x: towerLookout.x + 3.1, y: towerLookout.y + 1.4, tilt: .09, key: 'sea-lamp', size: 65 },
]

const sail = project({ x: towerLookout.x - .7, y: towerLookout.y + 7.5 })
const span = 142
const left = sail.x - span / 2, top = sail.y - span * .88
export const replyLights = [[187, 314], [212, 302], [237, 290]].map(([u, v]) =>
  ({ x: left + span * u / 384, y: top + span * v / 384 }))

/** 船、反光與常亮的燈芯一併烘焙。關閉動態後仍能看到完整的回應。 */
export function paintOutlook(ctx: CanvasRenderingContext2D, boat: HTMLImageElement) {
  const { x, y } = sail
  ctx.save()
  const fog = ctx.createRadialGradient(x, y - 32, 12, x, y - 32, 190)
  fog.addColorStop(0, '#cde9e779')
  fog.addColorStop(1, '#a0d4dc00')
  ctx.fillStyle = fog
  ctx.fillRect(x - 190, y - 222, 380, 380)
  ctx.drawImage(boat, left, top, span, span)
  ctx.globalCompositeOperation = 'screen'
  for (const lamp of beaconLamps) {
    const foot = project(lamp)
    for (let i = 0; i < 32; i++) {
      const t = i / 32
      const px = foot.x + (x - foot.x) * t + 6 * Math.sin(i * 17)
      const py = foot.y + (y + 14 - foot.y) * t + 6
      ctx.fillStyle = i % 3 ? '#ffd47552' : '#fff7bd98'
      ctx.fillRect(px - 4, py, 3 + 9 * Math.cos(i) ** 2, 1.2)
    }
  }
  for (const point of replyLights) {
    const glow = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, 10)
    glow.addColorStop(0, '#fffbd1')
    glow.addColorStop(.15, '#ffc24c')
    glow.addColorStop(1, '#e2690000')
    ctx.fillStyle = glow
    ctx.fillRect(point.x - 17, point.y - 17, 34, 34)
    ctx.fillStyle = '#fffccd'
    ctx.fillRect(point.x - 1.5, point.y - 2, 3, 4)
    for (let i = 0; i < 12; i++) {
      ctx.globalAlpha = .7 - .05 * i
      ctx.fillRect(point.x - 4 + 2 * Math.sin(i * 7 + point.x), y + i * 3, 4 + i * .55, 1.3)
    }
    ctx.globalAlpha = 1
  }
  ctx.restore()
}

export const towerSigns = [
  { x: towerLookout.x, y: 28, key: 'blade', dy: -1 },
  { x: towerLookout.x, y: 32.5, key: 'sail', dy: 1 },
]

/** 刻痕保留直立輪廓，外圈箭尖沿地圖的 y 軸指向塔心與海側。 */
export function paintTowerSigns(ctx: CanvasRenderingContext2D) {
  for (const sign of towerSigns) {
    const { x, y } = project(sign)
    const sailing = sign.key === 'sail'
    const gold = sailing ? '#f8dc8e' : '#f8b091'
    ctx.save()
    ctx.translate(x, y)
    ctx.fillStyle = '#131c27bb'
    ctx.strokeStyle = gold
    ctx.beginPath()
    ctx.ellipse(0, 0, 30, 18, 0, 0, 2 * Math.PI)
    ctx.fill()
    ctx.stroke()
    ctx.beginPath()
    if (sailing) {
      ctx.moveTo(-17, 4)
      ctx.lineTo(16, 4)
      ctx.lineTo(9, 10)
      ctx.lineTo(-10, 10)
      ctx.closePath()
      ctx.moveTo(-1, -14)
      ctx.lineTo(-1, 2)
      ctx.lineTo(-13, 2)
      ctx.closePath()
      ctx.moveTo(1, -10)
      ctx.lineTo(1, 2)
      ctx.lineTo(13, 2)
      ctx.closePath()
    } else {
      ctx.rotate(.83)
      ctx.rect(-2, 5, 4, 11)
      ctx.rect(-10, 5, 20, 3)
      ctx.moveTo(-4, 5)
      ctx.lineTo(-4, -4)
      ctx.lineTo(0, -1)
      ctx.lineTo(4, -6)
      ctx.lineTo(4, 5)
      ctx.moveTo(-5, -8)
      ctx.lineTo(-1, -5)
      ctx.lineTo(3, -10)
      ctx.lineTo(-1, -18)
      ctx.closePath()
      ctx.rotate(-.83)
    }
    ctx.fillStyle = gold
    ctx.fill()
    ctx.scale(sign.dy, sign.dy)
    ctx.beginPath()
    ctx.moveTo(-21, 20)
    ctx.lineTo(-47, 24)
    ctx.lineTo(-40, 10)
    ctx.lineTo(-36, 18)
    ctx.closePath()
    ctx.lineWidth = 3
    ctx.strokeStyle = '#141823'
    ctx.stroke()
    ctx.fill()
    ctx.restore()
  }
}
