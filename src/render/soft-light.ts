import type Phaser from 'phaser'

const colors = {
  fire: '255,156,52',
  portal: '116,255,237',
}

/** Canvas 不能依靠 WebGL 的 tint。每種顏色共用一張透明漸層，僅改變顯示尺寸和強度。 */
export function softLight(scene: Phaser.Scene, kind: keyof typeof colors, x: number, y: number) {
  const key = 'soft-light-' + kind
  if (!scene.textures.exists(key)) {
    const ctx = scene.textures.createCanvas(key, 128, 128)!.getContext()
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    const color = colors[kind]
    gradient.addColorStop(0, `rgba(${color},1)`)
    gradient.addColorStop(.28, `rgba(${color},.82)`)
    gradient.addColorStop(.65, `rgba(${color},.28)`)
    gradient.addColorStop(1, `rgba(${color},0)`)
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 128, 128)
  }
  return scene.add.image(x, y, key)
}
