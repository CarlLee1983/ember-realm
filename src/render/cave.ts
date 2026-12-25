/** 天然洞窟的畫面：地面現場鋪貼圖，岩壁是烘焙好的圖塊，只載入鏡頭附近的。 */
import type Phaser from 'phaser'
import type { GameMap, Point } from '../core/map'
import { caveArt, type CaveArt } from '../data/cave-art'
import { caveChunk, caveFloors, caveScale, texelsPerCell, type CaveId } from '../data/caves'
import { deepScale, isoMatrix, rockDepth } from './cave-rock'
import { depthOf, project, VIEW } from './iso'
import type { View } from './ground-pieces'
import { groundBounds, lightPool, overlapping, paintInteriors } from './map-decor'

const root = () => import.meta.env.BASE_URL + 'detail/caves/'

/** 整層共用的圖：地面與暗岩貼圖、陰影遮罩、土路。 */
const shared = { ground: 'ground.webp', deep: 'deep.webp', shade: 'shade.png', road: 'road.webp' } as const

/** 場景 preload：共用圖很小，一次載完。 */
export function preloadCaves(scene: Phaser.Scene) {
  for (const id of Object.keys(caveFloors)) {
    for (const [name, file] of Object.entries(shared)) scene.load.image(`cave-${name}-${id}`, root() + id + '/' + file)
  }
}

/**
 * 鋪一塊地面：貼圖順著格線鋪、疊上土路，實心深處與牆腳蓋暗岩，再加火盆光暈。
 * ctx 在世界座標，view 是這塊畫布涵蓋的範圍。
 */
export function paintCaveGround(scene: Phaser.Scene, ctx: CanvasRenderingContext2D, map: GameMap, id: CaveId, view: View) {
  const source = (name: keyof typeof shared) => scene.textures.get(`cave-${name}-${id}`).getSourceImage() as HTMLImageElement
  const fill = (target: CanvasRenderingContext2D, name: 'ground' | 'deep', scale: number) => {
    const pattern = target.createPattern(source(name), 'repeat')!
    pattern.setTransform(new DOMMatrix().scale(scale))
    target.fillStyle = pattern
    target.fillRect(-64, -64, map.width * 32 + 128, map.height * 32 + 128)
  }
  ctx.save()
  ctx.fillStyle = '#0b090a'
  ctx.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top)
  ctx.save()
  ctx.transform(...isoMatrix)
  fill(ctx, 'ground', 32 / texelsPerCell)
  ctx.drawImage(source('road'), 0, 0, map.width * 32, map.height * 32)
  ctx.restore()
  // 樓層色調與光暈先畫：暗岩蓋在最上面，岩壁切片墊的底色（見 `cave-rock.ts`）才接得起來。
  paintInteriors(ctx, map, id)
  ctx.drawImage(deepRock(ctx, source('shade'), caveArt[id].shade, source('deep'), view), view.left, view.top, view.right - view.left, view.bottom - view.top)
  const [r, g, b] = caveFloors[id].glow
  for (const [x, y] of caveFloors[id].braziers) {
    lightPool(ctx, { x, y }, 140, `rgba(${r},${g},${b},.38)`)
    lightPool(ctx, { x, y }, 58, `rgba(${r},${g + 40},${b + 40},.3)`)
  }
  ctx.restore()
}

let mask: HTMLCanvasElement | undefined

/** 順著格線鋪的暗岩底圖；ctx 在世界座標。 */
function tiled(ctx: CanvasRenderingContext2D, deep: HTMLImageElement) {
  const pattern = ctx.createPattern(deep, 'repeat')!
  pattern.setTransform(new DOMMatrix(isoMatrix.slice()).scale(deepScale))
  return pattern
}

export const deepPattern = (scene: Phaser.Scene, ctx: CanvasRenderingContext2D, id: CaveId) =>
  tiled(ctx, scene.textures.get(`cave-deep-${id}`).getSourceImage() as HTMLImageElement)

/** 以陰影圖的透明度當遮罩裁出暗岩；回傳的畫布涵蓋 view，下次呼叫會重用。 */
function deepRock(ctx: CanvasRenderingContext2D, shade: HTMLImageElement, [left, top, width, height]: CaveArt['shade'], deep: HTMLImageElement, view: View) {
  mask ??= document.createElement('canvas')
  mask.width = ctx.canvas.width
  mask.height = ctx.canvas.height
  const m = mask.getContext('2d')!
  m.setTransform(ctx.getTransform())
  m.drawImage(shade, left, top, width, height)
  m.globalCompositeOperation = 'source-in'
  m.fillStyle = tiled(m, deep)
  m.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top)
  return mask
}

/** 地面分塊的邊長（世界座標像素）。 */
const groundTile = 512

/** 洞窟的地面分塊：蓋滿整張地圖的外接矩形，相鄰的重疊兩個像素。 */
export function groundTiles(map: GameMap): readonly View[] {
  const { left, top, width, height } = groundBounds(map)
  return overlapping(0, height, groundTile).flatMap(row => overlapping(0, width, groundTile)
    .map(column => ({ left: left + column.offset, top: top + row.offset, right: left + column.offset + column.span, bottom: top + row.offset + row.span })))
}

type Scroll = Readonly<{ x: number; y: number }>

/** 與鏡頭（外加 margin）重疊的地面分塊索引。 */
export const tilesNear = (tiles: readonly View[], scroll: Scroll, margin: number) => tiles.flatMap((tile, index) =>
  tile.left < scroll.x + VIEW.width + margin && tile.right > scroll.x - margin &&
  tile.top < scroll.y + VIEW.height + margin && tile.bottom > scroll.y - margin ? [index] : [])

/** 畫面上的一塊地面。 */
export interface GroundPiece {
  readonly pixels: number
  release(): void
}

let pieceCounter = 0

/** 把畫好的地面畫布放上場景；release 連紋理與畫布一起收掉。 */
export function showGround(scene: Phaser.Scene, canvas: HTMLCanvasElement, view: View): GroundPiece {
  // 直接使用畫布，避免 CanvasTexture 另存整張 ImageData。
  const key = 'cave-floor-' + pieceCounter++
  scene.textures.create(key, canvas)!.add('__BASE', 0, 0, 0, canvas.width, canvas.height)
  const image = scene.add.image(view.left, view.top, key).setOrigin(0, 0).setDisplaySize(view.right - view.left, view.bottom - view.top).setDepth(-1)
  return {
    pixels: canvas.width * canvas.height,
    release() {
      image.destroy()
      scene.textures.remove(key)
      // 這些畫布不是 Phaser 的 CanvasPool 建的，要自己縮小才會釋放。
      canvas.width = canvas.height = 1
    },
  }
}

/** 大型物件腳下的接觸陰影：一張放射漸層，各物件拉成自己的菱形大小。 */
export function contactShadow(scene: Phaser.Scene) {
  const key = 'cave-contact'
  if (scene.textures.exists(key)) return key
  const texture = scene.textures.createCanvas(key, 128, 128)!
  const ctx = texture.getContext()
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(8,5,4,.82)')
  gradient.addColorStop(.6, 'rgba(8,5,4,.55)')
  gradient.addColorStop(1, 'rgba(8,5,4,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  texture.refresh()
  return key
}

/** 只畫鏡頭附近的地面分塊；整張一次畫完的話，地面畫布比岩壁圖塊還佔記憶體。 */
export class CaveGround {
  private readonly shown = new Map<number, GroundPiece>()

  constructor(private readonly tiles: readonly View[], private readonly show: (tile: View) => GroundPiece,
    /** 照畫面的鋪法畫出某個範圍的地面，給 E2E 查接縫。 */
    readonly canvasFor?: (view: View) => HTMLCanvasElement) {}

  update(scroll: Scroll) {
    const keep = new Set(tilesNear(this.tiles, scroll, keepMargin))
    for (const [index, piece] of this.shown) {
      if (keep.has(index)) continue
      piece.release()
      this.shown.delete(index)
    }
    for (const index of tilesNear(this.tiles, scroll, loadMargin)) if (!this.shown.has(index)) this.shown.set(index, this.show(this.tiles[index]!))
  }

  get pixels() { return [...this.shown.values()].reduce((sum, piece) => sum + piece.pixels, 0) }

  destroy() {
    for (const piece of this.shown.values()) piece.release()
    this.shown.clear()
  }
}

const baseDepth = -.8

interface Loaded {
  readonly images: Phaser.GameObjects.Image[]
  readonly source: HTMLImageElement
}

/** 與鏡頭（外加 margin）重疊、清單裡有的圖塊。 */
export function chunksNear(id: CaveId, scroll: Scroll, margin: number) {
  const { chunks } = caveArt[id]
  const keys: string[] = []
  for (let cy = Math.floor((scroll.y - margin) / caveChunk); cy * caveChunk < scroll.y + VIEW.height + margin; cy++) {
    for (let cx = Math.floor((scroll.x - margin) / caveChunk); cx * caveChunk < scroll.x + VIEW.width + margin; cx++) {
      const key = cx + '_' + cy
      if (Object.hasOwn(chunks, key)) keys.push(key)
    }
  }
  return keys
}

/** 進視野前先載入；離得更遠才釋放，沿著邊界來回走不會反覆解碼。 */
export const loadMargin = 128
export const keepMargin = 320

export class CaveRocks {
  private readonly loaded = new Map<string, Loaded | null>()

  constructor(private readonly scene: Phaser.Scene, private readonly id: CaveId) {}

  update(scroll: Scroll) {
    const keep = new Set(chunksNear(this.id, scroll, keepMargin))
    for (const key of this.loaded.keys()) if (!keep.has(key)) this.release(key)
    for (const key of chunksNear(this.id, scroll, loadMargin)) if (!this.loaded.has(key)) void this.load(key)
  }

  /** 還在解碼的圖塊數。 */
  get pending() { return [...this.loaded.values()].filter(chunk => !chunk).length }

  get images(): Phaser.GameObjects.Image[] {
    return [...this.loaded.values()].flatMap(chunk => chunk?.images ?? [])
  }

  /** 立著、會遮住角色的切片（不含底圖）。 */
  get occluders() {
    return this.images.filter(image => image.depth > baseDepth)
  }

  /** 解碼後的圖塊像素數。 */
  get pixels() {
    return [...this.loaded.values()].reduce((sum, chunk) => sum + (chunk ? chunk.source.width * chunk.source.height : 0), 0)
  }

  destroy() {
    for (const key of this.loaded.keys()) this.release(key)
  }

  private textureKey(key: string) { return 'cave-rock-' + this.id + '-' + key }

  private async load(key: string) {
    this.loaded.set(key, null)
    const source = new Image()
    source.src = root() + this.id + '/' + key + '.webp'
    try {
      await source.decode()
    } catch (error) {
      // 中途釋放會讓解碼失敗；其他失敗留在清單外，下次靠近再試。
      if (this.loaded.get(key) === null) {
        console.warn('岩壁圖塊載入失敗：' + source.src, error)
        this.loaded.delete(key)
      }
      return
    }
    if (this.loaded.get(key) !== null) return
    const texture = this.scene.textures.addImage(this.textureKey(key), source)!
    const [cx, cy] = key.split('_').map(Number) as [number, number]
    const images = caveArt[this.id].chunks[key]!.rows.map(({ row, u, v, w, h, x, y }, index) => {
      texture.add(String(index), 0, u, v, w, h)
      // 底圖墊在地面貼花下面；切片依列號和角色排深度。
      return this.scene.add.image(cx * caveChunk + x / caveScale, cy * caveChunk + y / caveScale, texture.key, String(index))
        .setOrigin(0, 0).setScale(1 / caveScale).setDepth(row === null ? baseDepth : Math.max(rockDepth(row), baseDepth + .01))
    })
    this.loaded.set(key, { images, source })
  }

  private release(key: string) {
    const chunk = this.loaded.get(key)
    this.loaded.delete(key)
    if (!chunk) return
    for (const image of chunk.images) image.destroy()
    this.scene.textures.remove(this.textureKey(key))
    chunk.source.src = ''
  }
}

/** 火盆的落腳點與深度；畫面與地面光暈取同一份配置。 */
export const braziersOf = (id: CaveId) => caveFloors[id].braziers.map(([x, y]) => ({ at: project({ x, y }), depth: depthOf({ x, y }) }))
