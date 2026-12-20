import type Phaser from 'phaser'
import { isWalkable, type GameMap, type Tile } from '../core/map'
import { project } from './iso'
import { lightPool } from './map-decor'

// 石環至少需五格寬，先選周圍最開闊的地點，同一座廳只鋪一次。
export function hallCenters(map: GameMap): Tile[] {
  const candidates: (Tile & { space: number })[] = []
  for (let y = 2; y < map.height - 2; y++) {
    next: for (let x = 2; x < map.width - 2; x++) {
      let space = 0
      for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
        if (isWalkable(map, { x: x + i, y: y + j })) space++
        else if (Math.abs(i) <= 2 && Math.abs(j) <= 2) continue next
      }
      candidates.push({ x, y, space })
    }
  }
  const centers: Tile[] = []
  for (const { x, y } of candidates.sort((a, b) => b.space - a.space)) {
    if (centers.every(p => Math.hypot(x - p.x, y - p.y) >= 12)) centers.push({ x, y })
  }
  return centers
}

export function paintHallFloor(ctx: CanvasRenderingContext2D, map: GameMap, id: string) {
  const color = id === 'vault' ? '#aa9ce83d' : id === 'crypt' ? '#90c9ca40' : '#9bbdee45'
  for (const tile of hallCenters(map)) {
    lightPool(ctx, tile, 145, color)
    const center = project(tile)
    ctx.save()
    ctx.translate(center.x, center.y)
    ctx.scale(1, .5)
    // 分塊鑲石，沿用底下石板的顆粒與裂紋。
    for (const radius of [53, 95]) {
      const step = Math.PI / (radius === 53 ? 8 : 16)
      for (let i = 0; i * step < Math.PI * 2; i++) {
        ctx.beginPath()
        ctx.arc(0, 0, radius, i * step, (i + .94) * step)
        ctx.lineWidth = radius === 53 ? 5 : 13
        ctx.strokeStyle = '#0b0c16a0'
        ctx.stroke()
        ctx.lineWidth -= 3
        ctx.strokeStyle = ['#b9ad8d54', '#bdb49942', '#948f8045', '#a8a69c31'][i % 4]
        ctx.stroke()
      }
    }
    ctx.restore()
  }
}

// 祭壇和棺槨的石階只占用原本的長方形阻擋格，第一格和末格是相對的兩角。
export function paintPlinth(ctx: CanvasRenderingContext2D, tiles: readonly Tile[], stone: HTMLImageElement, id: string) {
  const first = tiles[0], last = tiles[tiles.length - 1]
  const at = project(first)
  const w = (last.x - first.x + 1) * 32, h = (last.y - first.y + 1) * 32
  ctx.save()
  ctx.transform(1, .5, -1, .5, at.x, at.y - 16)
  for (const edge of [1, 5]) {
    const width = w - 2 * edge, height = h - 2 * edge
    ctx.fillStyle = '#100e18'
    ctx.fillRect(edge, edge, width, height)
    ctx.translate(-3, -3)
    ctx.drawImage(stone, stone.width / 4, stone.height / 4, stone.width / 2, stone.height / 2, edge, edge, width, height)
    ctx.fillStyle = id === 'vault' ? '#2c1d3abb' : '#0f2629b8'
    ctx.fillRect(edge, edge, width, height)
    ctx.strokeStyle = id === 'vault' ? '#d4ac6f9c' : '#aeb4a482'
    ctx.strokeRect(edge, edge, width, height)
  }
  ctx.restore()
}

// 斜光以大廳地坪為錨點，前方的牆和角色照常遮住光束。
export function skylightTexture(scene: Phaser.Scene) {
  const key = 'hall-skylight'
  if (scene.textures.exists(key)) return key
  const texture = scene.textures.createCanvas(key, 320, 300)!
  const ctx = texture.getContext()
  ctx.translate(120, 255)
  ctx.transform(1, 0, -.48, 1, 0, 0)
  for (const [x, width, opacity] of [[0, 88, .09], [-26, 23, .08], [14, 12, .06], [34, 7, .04]]) {
    const beam = ctx.createLinearGradient(x - width, 0, x + width, 0)
    beam.addColorStop(0, '#a8ceff00')
    beam.addColorStop(.5, 'rgba(185,215,255,' + opacity + ')')
    beam.addColorStop(1, '#a8ceff00')
    ctx.fillStyle = beam
    ctx.fillRect(x - width, -255, width * 2, 300)
  }
  ctx.resetTransform()
  ctx.globalCompositeOperation = 'destination-in'
  const fade = ctx.createLinearGradient(0, 0, 0, 300)
  fade.addColorStop(0, '#0000')
  fade.addColorStop(.54, '#000')
  fade.addColorStop(.78, '#000c')
  fade.addColorStop(1, '#0000')
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, 320, 300)
  texture.refresh()
  return key
}
