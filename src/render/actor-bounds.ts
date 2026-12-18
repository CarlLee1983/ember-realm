import type Phaser from 'phaser'

export const feetOrigin = 94 / 96
export const actorAlphaThreshold = 32
export const actorHeadPadding = 2
export const minHitHalfWidth = 13
export interface ActorBounds {
  readonly halfWidth: number
  readonly height: number
}

const bounds = new WeakMap<HTMLImageElement, ActorBounds>()

/** 角色在圖中水平置中。每張原圖只讀一次，避免透明留白吃掉鄰格的點擊。 */
export function actorBounds(scene: Phaser.Scene, texture: string, scale: number): ActorBounds {
  const source = scene.textures.get(texture).getSourceImage() as HTMLImageElement
  let size = bounds.get(source)
  if (!size) {
    const { width, height } = source
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(source, 0, 0)
    const rgba = ctx.getImageData(0, 0, width, height).data
    let top = height, halfWidth = 0
    for (let i = 0; i < width * height; i++) {
      if (rgba[i * 4 + 3] < actorAlphaThreshold) continue
      top = Math.min(top, Math.floor(i / width))
      halfWidth = Math.max(halfWidth, Math.abs(i % width - width / 2))
    }
    size = { halfWidth, height: height * feetOrigin - top }
    bounds.set(source, size)
  }
  return { halfWidth: Math.max(minHitHalfWidth, Math.ceil(size.halfWidth * scale)), height: Math.ceil(size.height * scale) + actorHeadPadding }
}
