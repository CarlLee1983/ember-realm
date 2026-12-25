import type Phaser from 'phaser'
import { isWalkable, type GameMap, type Tile } from '../core/map'
import { project } from './iso'
import { lightPool } from './map-decor'

const found = new WeakMap<GameMap, Tile[]>()

// 石環至少需五格寬，先選周圍最開闊的地點，同一座廳只鋪一次。
export function hallCenters(map: GameMap): Tile[] {
  // 大地圖的地面分塊繪製，每塊都會問一次。
  const known = found.get(map)
  if (known) return known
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
  found.set(map, centers)
  return centers
}

export function paintHallFloor(ctx: CanvasRenderingContext2D, map: GameMap, id: string) {
  const glow = id === 'vault' ? '#b38eff48' : id === 'crypt' ? '#7fd6cb44' : id === 'shaft' ? '#6ec8ff46' : id === 'core' ? '#ff8b4248' : id === 'mine' ? '#ffbd6840' : '#9ebce842'
  const trim = id === 'vault' ? '#d4ad636e' : id === 'crypt' ? '#8abdb058' : id === 'shaft' ? '#7ab2d462' : id === 'core' ? '#df8e4e6e' : id === 'mine' ? '#c49d6458' : '#b8a98a52'
  for (const tile of hallCenters(map)) {
    lightPool(ctx, tile, 150, glow)
    const center = project(tile)
    ctx.save()
    ctx.translate(center.x, center.y)
    ctx.scale(1, .5)

    // 內圈石圓盤暗底，烘托雕刻石環層次。
    const disc = ctx.createRadialGradient(0, 0, 12, 0, 0, 102)
    disc.addColorStop(0, '#0909127a')
    disc.addColorStop(.86, '#0909122e')
    disc.addColorStop(1, '#09091200')
    ctx.fillStyle = disc
    ctx.beginPath()
    ctx.arc(0, 0, 102, 0, Math.PI * 2)
    ctx.fill()

    // 放射狀石板接縫，讓石環像真正鑿進地板而非畫上去的線。
    ctx.strokeStyle = '#090912aa'
    ctx.lineWidth = 2.2
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * 28, Math.sin(a) * 28)
      ctx.lineTo(Math.cos(a) * 90, Math.sin(a) * 90)
      ctx.stroke()
    }

    // 分塊鑲石外環與內環
    for (const radius of [53, 95]) {
      const step = Math.PI / (radius === 53 ? 8 : 16)
      for (let i = 0; i * step < Math.PI * 2; i++) {
        ctx.beginPath()
        ctx.arc(0, 0, radius, i * step, (i + .93) * step)
        ctx.lineWidth = radius === 53 ? 6 : 14
        ctx.strokeStyle = '#090a12b8'
        ctx.stroke()
        ctx.lineWidth -= 3.2
        ctx.strokeStyle = id === 'vault'
          ? ['#8d759e50', '#c4a26046', '#6b5e8048', '#89749638'][i % 4]
          : id === 'crypt'
            ? ['#6d8c834c', '#889e9240', '#5875704a', '#7c8f8636'][i % 4]
            : id === 'shaft'
              ? ['#5d7f9c50', '#7ca6c444', '#4e69804a', '#688ea838'][i % 4]
              : id === 'core'
                ? ['#9e634652', '#cf844848', '#7848364a', '#9c5a3e38'][i % 4]
                : ['#b8aa8a56', '#b8b09542', '#908b7c46', '#a4a09234'][i % 4]
        ctx.stroke()
      }
    }

    // 依樓層主題刻劃中央紋章：地城齒輪十字、墓廊葬鐘雙環、地庫八芒封印。
    ctx.strokeStyle = trim
    ctx.lineWidth = 1.6
    if (id === 'vault' || id === 'core') {
      for (const rot of [0, Math.PI / 4]) {
        ctx.save()
        ctx.rotate(rot)
        ctx.strokeRect(-26, -26, 52, 52)
        ctx.restore()
      }
      ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.stroke()
    } else if (id === 'crypt' || id === 'shaft') {
      ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2); ctx.stroke()
      ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.stroke()
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4
        ctx.beginPath()
        ctx.moveTo(Math.cos(a) * 19, Math.sin(a) * 19)
        ctx.lineTo(Math.cos(a) * 32, Math.sin(a) * 32)
        ctx.stroke()
      }
    } else {
      ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(-40, 0); ctx.lineTo(40, 0)
      ctx.moveTo(0, -40); ctx.lineTo(0, 40)
      ctx.stroke()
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
