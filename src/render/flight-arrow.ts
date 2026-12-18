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

export function flightArrowTexture(scene: Phaser.Scene, cinder: boolean) {
  const key = cinder ? 'flight-arrow-cinder' : 'flight-arrow'
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, 128, 24)!
    const ctx = texture.getContext()
    ctx.translate(64, 12)
    drawFlightArrow(ctx, 128, cinder)
    texture.refresh()
  }
  return key
}
