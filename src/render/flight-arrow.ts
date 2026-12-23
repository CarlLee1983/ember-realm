import type Phaser from 'phaser'

export const arrowLength = 16

/** 原點在箭身中心，箭尖朝右。圖鑑與戰場共用同一比例。 */
export function drawFlightArrow(ctx: CanvasRenderingContext2D, length: number, cinder = false): void {
  ctx.save()
  ctx.scale(length / arrowLength, length / arrowLength)
  const shape = (color: string, x: number, y: number, ...points: number[]) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
    ctx.fill()
  }
  const edge = cinder ? '#82200e' : '#35211a'
  ctx.fillStyle = edge
  ctx.fillRect(-7.6, -.81, 13.2, 1.62)
  ctx.fillStyle = cinder ? '#ffbc45' : '#ffe2a2'
  ctx.fillRect(-7.6, -.51, 13.2, .91)
  shape(edge, -8, -1.25, -4.8, -1.25, -3.5, 0, -4.8, 1.25, -8, 1.25, -7.2, 0)
  shape(cinder ? '#ff5522' : '#cc4326', -7.5, -1, -5, -1, -4, 0, -5, 1, -7.5, 1, -6.9, 0)
  shape('#ffcc63', -7.3, 0, -5.7, -.4, -4, 0, -5.7, .4)
  shape(edge, 4, -1.25, 8, 0, 4, 1.25, 4.5, 0)
  shape(cinder ? '#ff7028' : '#9bb2be', 4.5, -.95, 7.7, 0, 4.5, .95, 4.9, 0)
  shape(cinder ? '#fff6a7' : '#faffff', 4.5, -.95, 7.7, 0, 4.9, .12)
  ctx.restore()
}

/** 圖中一世界像素畫成幾個圖素。 */
const detail = 8
const trailLength = 26
/** 戰場箭圖的全寬。箭身置中，箭尾後方留給尾跡，前方留白對稱。 */
export const flightArrowSize = arrowLength + 2 * trailLength
export const arrowHitArt = 'illustrations/effects/arrow-hit'

/** 飛過的距離放得下多長的尾跡，貼身射擊才不會蓋到射手身上。 */
export function arrowTrailStage(travelled: number) {
  const room = travelled - arrowLength / 2
  return room >= trailLength ? 2 : room >= trailLength / 2 ? 1 : 0
}

/** stage 是尾跡長度，0 沒有，2 為全長。 */
export function flightArrowTexture(scene: Phaser.Scene, cinder: boolean, stage = 0) {
  const key = (cinder ? 'flight-arrow-cinder' : 'flight-arrow') + (stage ? '-' + stage : '')
  if (!scene.textures.exists(key)) {
    const width = flightArrowSize * detail
    const texture = scene.textures.createCanvas(key, width, 24)!
    const ctx = texture.getContext()
    ctx.translate(width / 2, 12)
    if (stage) {
      const near = -arrowLength / 2 * detail, far = near - trailLength * detail * stage / 2
      const fade = ctx.createLinearGradient(near, 0, far, 0)
      const color = cinder ? '255,138,58' : '255,243,207'
      fade.addColorStop(0, 'rgba(' + color + ',.7)')
      fade.addColorStop(1, 'rgba(' + color + ',0)')
      ctx.fillStyle = fade
      ctx.beginPath()
      ctx.moveTo(near + 12, -7)
      ctx.lineTo(far, 0)
      ctx.lineTo(near + 12, 7)
      ctx.fill()
    }
    drawFlightArrow(ctx, arrowLength * detail, cinder)
    texture.refresh()
  }
  return key
}

/** 箭矢釘入的迸光。原點是落點，朝右為箭的去向，碎光多半往前穿出。 */
export function arrowHitTexture(scene: Phaser.Scene) {
  if (!scene.textures.exists(arrowHitArt)) {
    const texture = scene.textures.createCanvas(arrowHitArt, 160, 160)!
    const ctx = texture.getContext()
    ctx.translate(80, 80)
    const shard = (angle: number, from: number, to: number, width: number, color: string) => {
      ctx.save()
      ctx.rotate(angle)
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(from, 0)
      ctx.lineTo(from + (to - from) * .3, -width)
      ctx.lineTo(to, 0)
      ctx.lineTo(from + (to - from) * .3, width)
      ctx.fill()
      ctx.restore()
    }
    for (const [angle, to] of [[-.62, 54], [-.27, 68], [.3, 64], [.7, 50], [2.6, 34], [-2.5, 36]]) shard(angle, 12, to, 4, '#ffc65c')
    shard(0, -46, 76, 9, '#ffb03c')
    shard(0, -34, 60, 5, '#fffbe6')
    shard(Math.PI / 2, -26, 26, 5, '#fff0b4')
    texture.refresh()
  }
  return arrowHitArt
}
