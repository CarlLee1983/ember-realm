/** 角色走到、或東西掉到牆後面：牆維持不透明，只在被遮住的部分蓋一層半透明的剪影和細邊，岩石的紋理還看得到。 */
import type Phaser from 'phaser'
import { panelDepth } from './theme'

export const silhouetteColors = { friend: '#4a7597', foe: '#9a4536', loot: '#b8953f' } as const
export type Side = keyof typeof silhouetteColors

/** 一位角色或一件掉落物目前畫著的圖；revision 在同一張畫布換格時遞增。 */
export interface Figure {
  readonly container: Phaser.GameObjects.Container
  readonly image: Phaser.GameObjects.Image
  readonly revision: number
}

type Box = Readonly<{ depth: number; left: number; top: number; width: number; height: number }>

/** 畫在角色之前、又疊到角色範圍的東西。 */
export function frontOf<T extends Box>(actor: Box, occluders: readonly T[]) {
  return occluders.filter(o => o.depth > actor.depth && o.left < actor.left + actor.width && o.left + o.width > actor.left
    && o.top < actor.top + actor.height && o.top + o.height > actor.top)
}

/** 輪廓畫布每個世界像素的像素數。 */
const scale = 1.5
/** 剪影內部與細邊的不透明度。 */
const fillAlpha = .36, edgeAlpha = .85
let next = 0
let shape: HTMLCanvasElement | undefined

type Occluder = Box & { readonly image: Phaser.GameObjects.Image }

interface Shade {
  readonly texture: Phaser.Textures.CanvasTexture
  readonly image: Phaser.GameObjects.Image
  state: string
  side: Side
}

function boxOf(image: Phaser.GameObjects.Image, x: number, y: number) {
  const { cutWidth, cutHeight } = image.frame
  // 左右翻面是繞著原點鏡射。
  const originX = image.flipX ? cutWidth - image.displayOriginX : image.displayOriginX
  return { left: x - originX * image.scaleX, top: y - image.displayOriginY * image.scaleY, width: cutWidth * image.scaleX, height: cutHeight * image.scaleY }
}

/** 把整片實色的剪影改成淡淡的內部加一圈實邊：向四方各挪一點疊起來、挖掉原形就是邊。 */
function outline(ctx: CanvasRenderingContext2D) {
  const { width, height } = ctx.canvas
  shape ??= document.createElement('canvas')
  shape.width = width
  shape.height = height
  shape.getContext('2d')!.drawImage(ctx.canvas, 0, 0)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.clearRect(0, 0, width, height)
  ctx.globalAlpha = edgeAlpha
  for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]] as const) ctx.drawImage(shape, dx, dy)
  ctx.globalCompositeOperation = 'destination-out'
  ctx.globalAlpha = 1
  ctx.drawImage(shape, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = fillAlpha
  ctx.drawImage(shape, 0, 0)
  ctx.globalAlpha = 1
}

export class Silhouettes {
  private readonly shades = new Map<Phaser.GameObjects.Image, Shade>()

  constructor(private readonly scene: Phaser.Scene) {}

  /** 目前顯示中的輪廓數。 */
  get shown() { return this.visible().length }

  /** 某一類目前顯示中的輪廓數。 */
  count(side: Side) { return this.visible().filter(shade => shade.side === side).length }

  private visible() { return [...this.shades.values()].filter(shade => shade.image.visible) }

  /** 每幀呼叫：figures 只給鏡頭附近的角色，occluders 是立在地上、不透明的牆。 */
  update(figures: readonly Readonly<{ figure: Figure; side: Side }>[], occluders: readonly Phaser.GameObjects.Image[]) {
    const walls: Occluder[] = occluders.map(image => ({ image, depth: image.depth, ...boxOf(image, image.x, image.y) }))
    const live = new Set<Phaser.GameObjects.Image>()
    for (const { figure: { container, image, revision }, side } of figures) {
      if (!container.visible || !image.visible || container.alpha < 1) continue
      const actor = { depth: container.depth, ...boxOf(image, container.x + image.x, container.y + image.y) }
      const front = frontOf(actor, walls)
      if (!front.length) continue
      live.add(image)
      const state = [actor.left, actor.top, image.texture.key, image.frame.name, image.flipX, revision, ...front.map(o => o.image.texture.key + o.image.frame.name)].join()
      const shade = this.shadeFor(image, side)
      shade.image.setVisible(true).setPosition(actor.left, actor.top)
      if (shade.state === state) continue
      shade.state = state
      this.paint(shade, image, actor, front, silhouetteColors[side])
    }
    for (const [key, shade] of this.shades) {
      if (live.has(key)) continue
      if (key.scene) shade.image.setVisible(false)
      else this.drop(key, shade)
    }
  }

  private shadeFor(owner: Phaser.GameObjects.Image, side: Side) {
    let shade = this.shades.get(owner)
    if (!shade) {
      const texture = this.scene.textures.createCanvas('silhouette-' + ++next, 1, 1)!
      const image = this.scene.add.image(0, 0, texture.key).setOrigin(0, 0).setScale(1 / scale).setDepth(panelDepth - 3)
      this.shades.set(owner, shade = { texture, image, state: '', side })
    }
    return shade
  }

  private drop(key: Phaser.GameObjects.Image, shade: Shade) {
    shade.image.destroy()
    this.scene.textures.remove(shade.texture.key)
    this.shades.delete(key)
  }

  private paint(shade: Shade, image: Phaser.GameObjects.Image, actor: Box, front: readonly Occluder[], color: string) {
    // 尺寸取 32 的倍數，換步態時不必每格重建畫布。
    const size = (side: number) => Math.ceil(side * scale / 32) * 32
    const { texture } = shade
    const width = size(actor.width), height = size(actor.height)
    if (texture.width !== width || texture.height !== height) {
      texture.setSize(width, height)
      shade.image.setTexture(texture.key)
    }
    const ctx = texture.getContext()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, width, height)
    ctx.setTransform(scale, 0, 0, scale, -actor.left * scale, -actor.top * scale)
    for (const { image: wall, left, top, width: w, height: h } of front) {
      const f = wall.frame
      ctx.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, f.cutWidth, f.cutHeight, left, top, w, h)
    }
    ctx.globalCompositeOperation = 'source-in'
    const f = image.frame
    ctx.save()
    if (image.flipX) {
      ctx.translate(actor.left * 2 + actor.width, 0)
      ctx.scale(-1, 1)
    }
    ctx.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, f.cutWidth, f.cutHeight, actor.left, actor.top, actor.width, actor.height)
    ctx.restore()
    ctx.fillStyle = color
    ctx.fillRect(actor.left, actor.top, actor.width, actor.height)
    outline(ctx)
    texture.refresh()
  }
}
