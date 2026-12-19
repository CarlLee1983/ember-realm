import type Phaser from 'phaser'
import type { Point } from '../core/map'
import type { Gait } from './creature-gaits'

// 圖格以 160 × 144 的比例計算，前後左右都留出武器、披風和模糊邊的空間。
const width = 292, height = 102
const footX = 104, footY = 28
let serial = 0

/** 使用已畫好的整格透明輪廓。人物翻面時只翻轉輪廓，日光仍從左上方照下。 */
export function paintActorShadow(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  flipX: boolean,
  gait: Gait,
  origin = 7 / 8,
) {
  const airborne = gait === 'wing' || gait === 'float'
  const spread = gait === 'wing' ? 10 : gait === 'float' ? 6 : 0
  const broad = gait === 'crawl' || gait === 'run' || gait === 'stomp'
  const facing = flipX ? -1 : 1
  ctx.clearRect(0, 0, width, height)
  if (!airborne) {
    // 讓最靠近地面的輪廓向腳下收攏。鞋尖、足爪與披風下襬各自接地，離地後自然淡出。
    ctx.save()
    ctx.setTransform(facing, 0, 0, .55, footX, footY + 1)
    ctx.filter = 'blur(1.6px)'
    ctx.drawImage(source, -80, -144 * origin, 160, 144)
    ctx.restore()
    ctx.save()
    ctx.globalCompositeOperation = 'destination-in'
    const near = ctx.createLinearGradient(0, footY - 14, 0, footY)
    near.addColorStop(0, 'transparent')
    near.addColorStop(.75, '#000c')
    near.addColorStop(1, '#000')
    ctx.fillStyle = near
    ctx.fillRect(0, 0, width, height)
    ctx.restore()
  }
  ctx.save()
  // 將高度換成地面上的投影距離。起點以世界腳點為準，空中生物多留離地間隙。
  ctx.setTransform(facing, 0, -.6, -.34, footX + spread, footY + spread * .48 - (airborne ? 0 : 2))
  ctx.filter = airborne ? 'blur(3.4px)' : 'blur(.92px)'
  ctx.drawImage(source, -80, -144 * origin, 160, 144)
  ctx.restore()

  ctx.save()
  ctx.globalCompositeOperation = 'source-in'
  const shade = ctx.createLinearGradient(footX, footY, footX + 60, footY + 34)
  shade.addColorStop(0, airborne ? '#14111555' : '#130f0f82')
  shade.addColorStop(1, airborne ? '#17141636' : '#1814134d')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, width, height)
  ctx.restore()

  // 接觸陰影在腳底最深，俯身和四足生物的支撐面較寬。
  ctx.save()
  ctx.translate(footX - (airborne ? 0 : 2), footY + (airborne ? 1 : broad ? -4 : -2))
  ctx.scale(broad ? 53 : 43, broad ? 20 : 15)
  const contact = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  contact.addColorStop(0, airborne ? '#160f112d' : '#130b09bf')
  contact.addColorStop(.42, airborne ? '#160f111e' : '#170f0f73')
  contact.addColorStop(.76, airborne ? '#160f1109' : '#170f0f28')
  contact.addColorStop(1, '#170f0f00')
  ctx.fillStyle = contact
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

/** 一個可見角色只用一張小畫布。只有換格、翻面或換造型時才重畫。 */
export function createActorShadow(image: Phaser.GameObjects.Image) {
  const { scene } = image
  const surface = scene.textures.createCanvas('cast-shadow-' + ++serial, width, height)!
  const shadow = scene.add.image(0, 0, surface.key)
    .setOrigin(footX / width, footY / height)
    .setDepth(-.75) // 地表 -1，傳送陣光 -0.5，角色與大物件按所在格排序。
  shadow.once('destroy', () => scene.textures.remove(surface.key))
  image.once('destroy', () => shadow.destroy())
  let pose = -1, mirrored = false, profile: Gait | undefined
  return {
    fade(alpha: number) { shadow.setAlpha(alpha) },
    update(at: Point, gait: Gait, revision: number) {
      shadow.setPosition(at.x, at.y)
      if (pose === revision && mirrored === image.flipX && profile === gait) return
      const source = image.texture.getSourceImage() as CanvasImageSource
      paintActorShadow(surface.getContext(), source, image.flipX, gait, image.originY)
      shadow.setScale(image.displayWidth / 160)
      pose = revision
      mirrored = image.flipX
      profile = gait
    },
    report() {
      return { canvas: surface.canvas, originX: footX, originY: footY, depth: shadow.depth,
        scale: shadow.scaleX, x: shadow.x, y: shadow.y }
    },
  }
}
