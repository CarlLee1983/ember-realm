import type Phaser from 'phaser'
import type { GameMap, Tile } from '../core/map'
import { depthOf, project, TILE } from './iso'
import { propLight, type VaultProp } from './map-decor'

/** 前室鋪到巨像腳邊的石道：地圖資料裡的兩格道路往北延伸到首領生成點前一格。 */
export function vaultRoad(map: GameMap): Tile[] {
  const golem = map.bossSpawns[0]
  const laid = map.terrain.flatMap((row, y) => row.flatMap((terrain, x) => terrain === 'road' ? [{ x, y }] : []))
  if (!golem || !laid.length) return []
  const columns = [...new Set(laid.map(tile => tile.x))]
  const from = golem.at.y + 1, to = Math.max(...laid.map(tile => tile.y))
  return Array.from({ length: to - from + 1 }, (_, i) => columns.map(x => ({ x, y: from + i }))).flat()
}

export function paintVaultRoad(ctx: CanvasRenderingContext2D, map: GameMap, stone?: HTMLImageElement) {
  const road = vaultRoad(map)
  const xs = road.map(tile => tile.x), ys = road.map(tile => tile.y)
  const west = Math.min(...xs), east = Math.max(...xs), north = Math.min(...ys), south = Math.max(...ys)
  for (const tile of road) {
    const at = project(tile)
    const seed = Math.abs(Math.imul(tile.x + 5, 73856093) ^ Math.imul(tile.y + 11, 19349663)) >>> 7
    ctx.save()
    ctx.translate(at.x, at.y)
    // 換到格面座標：一格是 32×32 的方形。
    ctx.transform(1, .5, -1, .5, 0, -16)
    if (stone) ctx.drawImage(stone, seed % 320, (seed >>> 4) % 320, 160, 160, 0, 0, 32, 32)
    ctx.fillStyle = ['#94849c8c', '#7f708e96', '#a394a882'][seed % 3]!
    ctx.fillRect(0, 0, 32, 32)
    // 每格兩塊長石板，隔排錯開接縫。
    ctx.fillStyle = '#0d0914b0'
    ctx.fillRect(0, 0, 32, 1.4)
    ctx.fillRect(tile.y % 2 ? 11 : 21, 0, 1.4, 32)
    ctx.fillStyle = '#e8dcf040'
    ctx.fillRect(0, 1.4, 32, 1)
    // 外側緣石。
    for (const [outer, x, y, w, h] of [
      [tile.x === west, 0, 0, 5, 32], [tile.x === east, 27, 0, 5, 32],
      [tile.y === north, 0, 0, 32, 5], [tile.y === south, 0, 27, 32, 5],
    ] as const) {
      if (!outer) continue
      ctx.fillStyle = '#171020e0'
      ctx.fillRect(x, y, w, h)
      ctx.fillStyle = '#c9a96a9c'
      ctx.fillRect(x + (w < h ? 2 : 0), y + (w < h ? 0 : 2), w < h ? 1.4 : w, w < h ? h : 1.4)
    }
    ctx.restore()
  }
}

/** 各大型物件原畫的底座中心（佔圖寬、圖高的比例）與顯示邊長（世界像素）；原畫是正方形，寬高一起縮放才不壓扁。 */
const fixtures: Readonly<Record<VaultProp, readonly [originX: number, originY: number, size: number]>> = {
  'props/sarcophagus': [.41, .775, 84],
  'props/weapon-rack': [.5, .8, 80],
  'props/ore': [.5, .815, 84],
  'props/statue': [.5, .84, 92],
  'props/pillar': [.5, .87, 96],
  // 前室右角的火盆前面擋著一面牆，要高到火焰露得出來。
  'props/watch-fire': [.5, .83, 96],
  'props/bell': [.5, .83, 184],
  'props/shrine': [.5, .8, 168],
  'props/forge': [.5, .81, 184],
}

export const isVaultProp = (path: string): path is VaultProp => Object.hasOwn(fixtures, path)

/** 原圖是暖色日光調，降飽和、壓暗成封印地庫的紫色調；另存一張，別的地圖照用原圖。 */
function gradedTexture(scene: Phaser.Scene, path: string) {
  const key = 'vault-' + path
  if (scene.textures.exists(key)) return key
  const source = scene.textures.get(path).getSourceImage() as HTMLImageElement
  const texture = scene.textures.createCanvas(key, source.width, source.height)!
  const ctx = texture.getContext()
  ctx.drawImage(source, 0, 0)
  for (const [mode, color, alpha] of [['saturation', '#808080', .32], ['multiply', '#b4a2d6', .85]] as const) {
    ctx.globalCompositeOperation = mode
    ctx.globalAlpha = alpha
    ctx.fillStyle = color
    ctx.fillRect(0, 0, source.width, source.height)
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(source, 0, 0)
  texture.refresh()
  return key
}

/** 佔格的 2:1 菱形墊一層暗影，物件中心下方再加深。 */
function paintContact(ctx: CanvasRenderingContext2D, center: Tile, size: number) {
  const at = project(center)
  const halfWidth = size * TILE.width / 2, halfHeight = size * TILE.height / 2
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(at.x, at.y - halfHeight)
  ctx.lineTo(at.x + halfWidth, at.y)
  ctx.lineTo(at.x, at.y + halfHeight)
  ctx.lineTo(at.x - halfWidth, at.y)
  ctx.closePath()
  ctx.fillStyle = '#08041060'
  ctx.fill()
  ctx.translate(at.x, at.y)
  ctx.scale(1, .5)
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, halfWidth * .9)
  shadow.addColorStop(0, '#05020ce6')
  shadow.addColorStop(.6, '#05020c8c')
  shadow.addColorStop(1, '#05020c00')
  ctx.fillStyle = shadow
  ctx.fillRect(-halfWidth, -halfWidth, halfWidth * 2, halfWidth * 2)
  ctx.restore()
}

/** 畫一件庫房物件：tile 是佔格左上角、size 是邊長；add 收下圖片、佔格與原畫鍵（燈火位置依原畫）。 */
export function drawVaultFixture(
  scene: Phaser.Scene, contexts: readonly CanvasRenderingContext2D[], tile: Tile, size: number, path: VaultProp,
  add: (image: Phaser.GameObjects.Image, tiles: Tile[], lightKey: string) => void,
) {
  const [originX, originY, side] = fixtures[path]
  const center = { x: tile.x + (size - 1) / 2, y: tile.y + (size - 1) / 2 }
  const at = project(center)
  for (const ctx of contexts) {
    paintContact(ctx, center, size)
    propLight(ctx, 'vault', path, center, size)
  }
  const image = scene.add.image(at.x, at.y, gradedTexture(scene, path))
    .setOrigin(originX, originY).setDisplaySize(side, side).setDepth(depthOf(center))
  const tiles = Array.from({ length: size * size }, (_, i) => ({ x: tile.x + i % size, y: tile.y + Math.floor(i / size) }))
  add(image, tiles, path)
}
