import type Phaser from 'phaser'
import { isWalkable, terrainAt, type GameMap, type Point, type Tile } from '../core/map'
import { underArch } from './boss-arch'
import { brickEdges } from './brick-edge'
import { caveZone, isMixedFloor } from './cave-zone'
import { floorTheme, underground } from './floors'
import { shows, type View } from './ground-pieces'
import { paintHallFloor } from './hall-floor'
import { depthOf, project } from './iso'
import { lightPool } from './map-decor'
import { behindStairwell, stairwells } from './stairwell'

const fixtureSize = {
  lamp: 54, ore: 54, pillar: 83, 'watch-fire': 42,
}
type Fixture = keyof typeof fixtureSize
const floorIds = ['dungeon', 'crypt', 'vault', 'mine', 'shaft', 'core', 'temple', 'sanctum', 'altar', 'cistern', 'tower-2f', 'tower-3f', 'tower-4f', 'tower-5f', 'tower-6f'] as const
export type DungeonFloorId = typeof floorIds[number]

/** 這張圖的地板與牆用哪一套配色；逆潮水道 1F 的水閘屋石牆沿用 2F 深閘閥室，回燈塔 1F／7F 樓梯核分別沿用 2F／6F，不在清單的沿用地城。 */
const dungeonFloorId = (id: string): DungeonFloorId =>
  id === 'sluice' ? 'cistern' : id === 'tower' ? 'tower-2f' : id === 'tower-top' ? 'tower-6f' : floorIds.find(each => each === id) ?? floorIds.find(each => each === floorTheme(id)) ?? 'dungeon'
export type WallAlcove = 'grate' | 'niche'

export type Wall = Tile & {
  floorId?: DungeonFloorId
  plinth?: boolean
  prop?: Fixture
  /** 這面牆上嵌著樓口：牆照畫但不掛陳設，門洞跟著它淡出。 */
  gate?: boolean
  torch?: Tile
  alcove?: WallAlcove
  pilaster?: boolean
  mask: number
  height: number
  pier: boolean
  edges: number
  /** 要畫的立面，位元同 edges；省略代表兩面都畫。 */
  faces?: number
  /** 只有牆頂、往交界淡出時，牆頂四角（上、右、下、左）的不透明度。 */
  fade?: readonly number[]
}

/** 牆格上掛的陳設與燈擺在哪裡。hall 是有壁燈圖的樓層，其他用小火盆。 */
export function wallFixtures(wall: Wall, hall: boolean) {
  const foot = project(wall), depth = depthOf(wall) + .1
  const fixtures: { key: string; x: number; y: number; size: number; originY: number; flipX: boolean; depth: number }[] = []
  if (wall.prop) fixtures.push({ key: 'props/' + wall.prop, x: foot.x, y: foot.y - wall.height, size: fixtureSize[wall.prop], originY: .84, flipX: false, depth })
  if (wall.torch) {
    const side = wall.torch.x > wall.x ? 1 : -1
    fixtures.push(hall
      ? { key: 'props/wall-sconce', x: foot.x + side * 15, y: foot.y - Math.round(wall.height * .4), size: 34, originY: .78, flipX: side > 0, depth }
      : { key: 'props/watch-fire', x: foot.x + side * 16, y: foot.y - 13, size: 29, originY: .84, flipX: false, depth })
  }
  return fixtures
}

const isWallCell = (map: GameMap, x: number, y: number) => {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) {
    // 地圖外緣視為實牆，但貼邊出口旁不要連成封閉邊緣。
    return !map.portals.some(p => Math.abs(p.at.x - x) + Math.abs(p.at.y - y) <= 1)
  }
  return map.terrain[y][x] === 'building'
}

// 只向遠側補一層邊牆，近側留給鏡頭。火盆懸在有路可走的牆面，不佔地格。
export function dungeonWalls(map: GameMap, id: string): Wall[] {
  const gatehouse = id === 'sluice' || id === 'tower' || id === 'tower-top'
  if (!underground.has(id) && !gatehouse) return []
  const inCave = caveZone(map, id)
  const floorId = dungeonFloorId(id)
  const walls: Wall[] = []
  const sites = stairwells(map, id)
  const start = gatehouse ? 0 : -1
  for (let y = start; y < map.height; y++) for (let x = start; x < map.width; x++) {
    const faces = [{ x: x + 1, y }, { x, y: y + 1 }].filter(p => isWalkable(map, p))
    if (x < 0 || y < 0) {
      if (!faces.length) continue
    } else if (map.terrain[y][x] !== 'building') continue
    if (inCave(x, y)) continue

    // 4-bit 鄰接遮罩：1=北(y-1)、2=東(x+1)、4=南(y+1)、8=西(x-1)
    const mask =
      (isWallCell(map, x, y - 1) ? 1 : 0) |
      (isWallCell(map, x + 1, y) ? 2 : 0) |
      (isWallCell(map, x, y + 1) ? 4 : 0) |
      (isWallCell(map, x - 1, y) ? 8 : 0)

    const edges = faces.reduce((bits, p) => bits | (p.x === x ? 1 : 2), 0)
    if (behindStairwell(sites, x, y)) {
      walls.push({ x, y, floorId, gate: true, height: x <= 0 || y <= 0 ? 96 : 56, pier: false, mask, edges })
      continue
    }
    // 首領房石拱門的拱腳自己畫，牆壓低才不會在淡出時露出來。
    if (underArch(id, x, y)) {
      walls.push({ x, y, floorId, height: 8, pier: false, mask, edges })
      continue
    }
    // 前景牆若蓋住傳送門，沿門口切低。保留實牆與碰撞，不靠玩家走近才淡出。
    const threshold = map.portals.some(({ at }) => {
      const dx = x - at.x, dy = y - at.y
      return dx + dy > 0 && dx + dy <= 4 && Math.abs(dx - dy) <= 1
    })
    if (threshold) {
      walls.push({ x, y, floorId, height: 8, pier: false, mask, edges })
      continue
    }
    // 避開前方有牆的凹槽，壁燈的光暈才不會浮在前景牆頂上。
    const torch = faces.find(p => isWalkable(map, { x: x + 1, y: y + 1 }) &&
      isWalkable(map, { x: p.x + 1, y: p.y + 1 }) && (x + y * 3 + (p.x === x ? x * 2 : 0)) % 4 === 0 &&
      !map.portals.some(portal => Math.hypot(portal.at.x - p.x, portal.at.y - p.y) < 2.1))

    // 遠側提高天際線；內牆保留原高度，避免擋住背後的通道。
    const height = x <= 0 || y <= 0 ? 96 : 56
    const pier = faces.length === 2

    // 直牆每 5 格立一處壁柱增加立體韻律，避免長走廊單調平整。
    const pilaster = !pier && !torch && faces.length === 1 && height >= 56 &&
      ((x + y * 2) % 5 === 1) && x > 0 && y > 0

    // 監牢鐵窗與墓室壁龕只放在面向走道的實牆上，避開轉角柱、壁燈與壁柱。
    let alcove: WallAlcove | undefined
    if (!pier && !torch && !pilaster && faces.length === 1 && height >= 56) {
      const hash = Math.abs(Math.imul(x + 17, 73856093) ^ Math.imul(y + 29, 19349663)) >>> 8
      if ((floorId === 'dungeon' || floorId === 'mine') && hash % 4 === 0) alcove = 'grate'
      else if ((floorId === 'crypt' || floorId === 'vault' || floorId === 'shaft' || floorId === 'core' || floorId === 'temple' || floorId === 'sanctum' || floorId === 'altar' || floorId === 'cistern' || floorId.startsWith('tower-')) && hash % 5 === 0) alcove = 'niche'
    }

    walls.push({ x, y, floorId, torch, alcove, pilaster, height, pier, mask, edges })
  }
  return isMixedFloor(id) ? brickEdges(map, walls, inCave) : walls
}

// 兩段烘焙共用地圖座標和亂數序列，石板與碎石在分段處接續。
function noise(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export interface DungeonFloorAssets {
  bones?: HTMLImageElement
}

const floorPalettes: Record<DungeonFloorId, { wash: string; road: string; curb: string; inlay: string; warm: string; cool: string }> = {
  dungeon: { wash: '#16111362', road: '#2d241f88', curb: '#100c0b', inlay: '#5a4e4266', warm: '#ff963488', cool: '#7898b028' },
  crypt: { wash: '#0c1b1d70', road: '#1d2d2c88', curb: '#091213', inlay: '#56786b66', warm: '#ff9b4070', cool: '#58d4c85a' },
  vault: { wash: '#140f2475', road: '#241a3299', curb: '#0b0812', inlay: '#c99f5488', warm: '#ff9c3b7a', cool: '#b078ff58' },
  mine: { wash: '#1a140f66', road: '#30251c8c', curb: '#120d0a', inlay: '#7d654666', warm: '#ffa03c8a', cool: '#6ea2c42a' },
  shaft: { wash: '#0d162472', road: '#1d2a3a8c', curb: '#09101a', inlay: '#6b9ab868', warm: '#ffaa4872', cool: '#68c8ff56' },
  core: { wash: '#1c101078', road: '#2c18169a', curb: '#0e0707', inlay: '#cf7d4688', warm: '#ff7a308e', cool: '#d9683850' },
  temple: { wash: '#16131c74', road: '#2b253096', curb: '#0d0b12', inlay: '#b5a27a7a', warm: '#e8d29c78', cool: '#9a8eb844' },
  sanctum: { wash: '#0c111c7a', road: '#1a223298', curb: '#070a12', inlay: '#6e84a870', warm: '#9ec4e86c', cool: '#5e88d852' },
  altar: { wash: '#120c1082', road: '#22161c9e', curb: '#080507', inlay: '#d4a64e8c', warm: '#e84c387e', cool: '#9c2c3856' },
  cistern: { wash: '#0a18207a', road: '#16283498', curb: '#060e14', inlay: '#c2925880', warm: '#f08c387a', cool: '#4eb8c858' },
  'tower-2f': { wash: '#0c181e72', road: '#1b2e3894', curb: '#081116', inlay: '#9cb8c67c', warm: '#f0c87872', cool: '#78d8e858' },
  'tower-3f': { wash: '#141a186a', road: '#26302c8c', curb: '#0c100f', inlay: '#b6c6bc7a', warm: '#eed09072', cool: '#78d4b854' },
  'tower-4f': { wash: '#18141076', road: '#2c251c96', curb: '#100d0a', inlay: '#d4ae6a82', warm: '#f8b45484', cool: '#6c88ae4c' },
  'tower-5f': { wash: '#1213167c', road: '#22252a9a', curb: '#0a0b0e', inlay: '#a89a7e7e', warm: '#e89e4e7c', cool: '#7c94ae50' },
  'tower-6f': { wash: '#0c0e1c82', road: '#1a1e349e', curb: '#060710', inlay: '#c2cce488', warm: '#e6c27874', cool: '#9ec4ff62' },
}

export function dungeonFloor(
  ctx: CanvasRenderingContext2D,
  map: GameMap,
  id: string,
  walls: Wall[],
  assets: DungeonFloorAssets = {},
  view?: View,
) {
  const floorId = dungeonFloorId(id)
  // 只畫得到這塊的才送進畫布。亂數照樣抽完，圖樣不因分塊而改變。
  const inView = (at: Point, reach: number) => shows(view, at, reach)
  const palette = floorPalettes[floorId]
  const random = noise(826)
  ctx.save()

  // 原畫保留岩面顆粒，空間外側沉入深邃地下黑暗。
  ctx.fillStyle = '#07070ef4'
  const reach = 64 * (map.width + map.height)
  ctx.beginPath()
  ctx.rect(-reach, -reach, 2 * reach, 2 * reach)
  for (const p of [{ x: 0, y: 0 }, { x: map.width, y: 0 }, { x: map.width, y: map.height }, { x: 0, y: map.height }]) {
    const at = project(p)
    if (!p.x && !p.y) ctx.moveTo(at.x, at.y - 16)
    else ctx.lineTo(at.x, at.y - 16)
  }
  ctx.closePath()
  ctx.fill('evenodd')

  // 地表石板紋理與不規則裂紋。
  ctx.save()
  ctx.transform(1, .5, -1, .5, 0, -16)
  ctx.fillStyle = palette.wash
  ctx.fillRect(0, 0, map.width * 32, map.height * 32)
  for (let y = 0; y < map.height * 32; y += 16) {
    for (let x = 0; x < map.width * 32;) {
      const w = Math.min(map.width * 32 - x, 16 * (1 + Math.floor(random() * 3)))
      const nick = .8 + random() * 2.6
      const dark = random() < .48, alpha = .1 + random() * .34, shine = random(), cracked = random() < .18
      if (!inView({ x: x - y, y: (x + y) / 2 - 16 }, 64)) {
        x += w
        continue
      }
      ctx.beginPath()
      ctx.moveTo(x + nick, y)
      ctx.lineTo(x + w - 1, y + .3)
      ctx.lineTo(x + w, y + 2)
      ctx.lineTo(x + w - .4, y + 14)
      ctx.lineTo(x + w - 2, y + 16)
      ctx.lineTo(x + .4, y + 15.6)
      ctx.lineTo(x, y + nick)
      ctx.closePath()
      ctx.fillStyle = dark ? '#0a0910a8' : floorId === 'crypt' ? '#7a9e9540' : floorId === 'vault' ? '#8c7da838' : floorId === 'shaft' ? '#6b8eb03c' : floorId === 'core' ? '#7d504438' : floorId === 'temple' ? '#9a8fa83c' : floorId === 'sanctum' ? '#6a7fa23c' : floorId === 'altar' ? '#6b485238' : floorId === 'cistern' ? '#4e74823c' : floorId === 'tower-2f' ? '#7a9cac3c' : floorId === 'tower-3f' ? '#8ea0983c' : floorId === 'tower-4f' ? '#9e8e743c' : floorId === 'tower-5f' ? '#6e76803c' : floorId === 'tower-6f' ? '#6874a03c' : '#b3a38d42'
      ctx.globalAlpha = alpha
      ctx.fill()
      ctx.globalAlpha = .62
      ctx.lineWidth = .9
      ctx.strokeStyle = '#07070eb0'
      ctx.stroke()
      ctx.fillStyle = '#ddd4bc32'
      ctx.fillRect(x + nick, y + .7, shine * (w - nick), .8)
      if (cracked) {
        ctx.beginPath()
        ctx.moveTo(x + nick, y)
        ctx.lineTo(x + w * .38, y + 5.5)
        ctx.lineTo(x + w * .31, y + 8.5)
        ctx.lineTo(x + w * .6, y + 14)
        ctx.stroke()
      }
      x += w
    }
  }

  // 雕鑿主通道（road）、磨損暗室（ash/rubble）與牆腳環境遮蔽（Baked AO）。
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const t = map.terrain[y][x]
      const tx = x * 32, ty = y * 32
      if (!inView(project({ x, y }), 64)) continue
      if (t === 'road') {
        ctx.fillStyle = palette.road
        ctx.fillRect(tx, ty, 32, 32)
        // 石磚接縫
        ctx.strokeStyle = '#0a081080'
        ctx.lineWidth = 1
        ctx.strokeRect(tx + 1, ty + 1, 30, 30)
        ctx.beginPath()
        ctx.moveTo(tx + 16, ty + 1); ctx.lineTo(tx + 16, ty + 31)
        ctx.moveTo(tx + 1, ty + 16); ctx.lineTo(tx + 31, ty + 16)
        ctx.stroke()
        // 主通道邊緣石緣壓邊
        const adj = (dx: number, dy: number) => map.terrain[y + dy]?.[x + dx] !== 'road'
        ctx.fillStyle = palette.curb
        if (adj(0, -1)) ctx.fillRect(tx, ty, 32, 3)
        if (adj(0, 1)) ctx.fillRect(tx, ty + 29, 32, 3)
        if (adj(-1, 0)) ctx.fillRect(tx, ty, 3, 32)
        if (adj(1, 0)) ctx.fillRect(tx + 29, ty, 3, 32)
        ctx.fillStyle = palette.inlay
        if (adj(0, -1)) ctx.fillRect(tx + 1, ty + 3, 30, 1.4)
        if (adj(0, 1)) ctx.fillRect(tx + 1, ty + 27.6, 30, 1.4)
        if (adj(-1, 0)) ctx.fillRect(tx + 3, ty + 1, 1.4, 30)
        if (adj(1, 0)) ctx.fillRect(tx + 27.6, ty + 1, 1.4, 30)
        // 地庫／聖壇金箔鑲線 / 外殿灰金鑲線 / 熔核青銅爐線 / 礦道鐵軌枕木 / 墓廊青苔石邊
        if (floorId === 'vault' || floorId === 'core' || floorId === 'altar' || floorId === 'temple' || floorId === 'cistern') {
          ctx.fillStyle = floorId === 'core' ? '#e08d4b58' : floorId === 'altar' ? '#d4a64e5a' : floorId === 'temple' ? '#c2ae8246' : floorId === 'cistern' ? '#c2925852' : '#d4aa5a55'
          ctx.fillRect(tx + 6, ty + 6, 20, 1)
          ctx.fillRect(tx + 6, ty + 25, 20, 1)
        } else if (floorId === 'mine' || floorId === 'shaft') {
          ctx.fillStyle = floorId === 'shaft' ? '#60788c66' : '#4a3a2a66'
          ctx.fillRect(tx + 5, ty + 14, 22, 4)
          ctx.fillStyle = floorId === 'shaft' ? '#90b4cc48' : '#85786c48'
          ctx.fillRect(tx + 8, ty + 2, 2, 28)
          ctx.fillRect(tx + 22, ty + 2, 2, 28)
        } else if (floorId === 'crypt' && (x * 7 + y * 13) % 5 === 0) {
          ctx.fillStyle = '#2d4d3a55'
          ctx.fillRect(tx + 2, ty + 2, 7, 4)
        }
      } else if (t === 'ash' || t === 'rubble') {
        // 凹陷暗角與灰燼塵堆，讓監室與偏室和主道拉開層次。
        const dust = ctx.createRadialGradient(tx + 16, ty + 16, 2, tx + 16, ty + 16, 22)
        dust.addColorStop(0, t === 'ash' ? '#100c0cd8' : '#1b1615c0')
        dust.addColorStop(1, '#100c0c00')
        ctx.fillStyle = dust
        ctx.fillRect(tx - 4, ty - 4, 40, 40)
        ctx.strokeStyle = '#07060cb8'
        ctx.lineWidth = .9
        ctx.beginPath()
        ctx.moveTo(tx + 5, ty + 8); ctx.lineTo(tx + 14, ty + 17); ctx.lineTo(tx + 24, ty + 14)
        ctx.moveTo(tx + 14, ty + 17); ctx.lineTo(tx + 18, ty + 27)
        ctx.stroke()
      }

      if (!isWalkable(map, { x, y })) continue
      // 每一條緊貼牆體的等角邊緣都烘焙深色接觸陰影（Baked Wall-Foot AO）。
      const blocked = (dx: number, dy: number) => {
        const nt = terrainAt(map, { x: x + dx, y: y + dy })
        return nt === undefined || nt === 'building' || nt === 'ruin'
      }
      if (blocked(0, -1)) {
        const g = ctx.createLinearGradient(0, ty, 0, ty + 16)
        g.addColorStop(0, '#04040ad8'); g.addColorStop(1, '#04040a00')
        ctx.fillStyle = g; ctx.fillRect(tx, ty, 32, 16)
      }
      if (blocked(0, 1)) {
        const g = ctx.createLinearGradient(0, ty + 32, 0, ty + 18)
        g.addColorStop(0, '#04040aa8'); g.addColorStop(1, '#04040a00')
        ctx.fillStyle = g; ctx.fillRect(tx, ty + 18, 32, 14)
      }
      if (blocked(-1, 0)) {
        const g = ctx.createLinearGradient(tx, 0, tx + 16, 0)
        g.addColorStop(0, '#04040ad4'); g.addColorStop(1, '#04040a00')
        ctx.fillStyle = g; ctx.fillRect(tx, ty, 16, 32)
      }
      if (blocked(1, 0)) {
        const g = ctx.createLinearGradient(tx + 32, 0, tx + 18, 0)
        g.addColorStop(0, '#04040aa0'); g.addColorStop(1, '#04040a00')
        ctx.fillStyle = g; ctx.fillRect(tx + 18, ty, 14, 32)
      }
    }
  }
  ctx.restore()

  paintHallFloor(ctx, map, id)

  // 用地圖外框裁掉牆外的碎石與地貼。
  ctx.beginPath()
  ctx.moveTo(0, -16)
  ctx.lineTo(map.width * 32, map.width * 16 - 16)
  ctx.lineTo((map.width - map.height) * 32, (map.width + map.height) * 16 - 16)
  ctx.lineTo(-map.height * 32, map.height * 16 - 16)
  ctx.closePath()
  ctx.clip()

  // 牆角碎石與暗部投射陰影。
  for (const wall of walls) {
    const at = project(wall)
    if (!inView(at, 128)) {
      // 16 顆碎石的亂數照抽：每顆 3 個，礦坑的顏色再多 1 個。
      for (let i = 0; i < 16 * (floorId === 'mine' ? 4 : 3); i++) random()
      continue
    }
    ctx.save()
    const shadeReach = wall.height * .95
    const shade = ctx.createRadialGradient(at.x, at.y + 13, 4, at.x, at.y + 13, shadeReach)
    shade.addColorStop(0, '#060711aa')
    shade.addColorStop(1, '#06071100')
    ctx.fillStyle = shade
    ctx.fillRect(at.x - shadeReach, at.y + 13 - shadeReach, shadeReach * 2, shadeReach * 2)
    ctx.translate(at.x, at.y + 5)
    ctx.scale(1, .52)
    const contact = ctx.createRadialGradient(0, 0, 14, 0, 0, 70)
    contact.addColorStop(0, '#05050de8')
    contact.addColorStop(.45, '#09071080')
    contact.addColorStop(1, '#09071000')
    ctx.fillStyle = contact
    ctx.fillRect(-70, -70, 140, 140)
    for (let i = 0; i < 16; i++) {
      const rx = random() * 76 - 38, ry = random() * 76 - 38, size = 1 + random() * 3.4
      ctx.fillStyle = '#09080fb8'
      ctx.fillRect(rx, ry, size, size)
      ctx.fillStyle = floorId === 'crypt' ? '#4a5a52' : floorId === 'vault' ? '#574e63' : floorId === 'shaft' ? '#4a5868' : floorId === 'core' ? '#59423c' : floorId === 'temple' ? '#524a58' : floorId === 'sanctum' ? '#424d5e' : floorId === 'altar' ? '#48363a' : floorId === 'cistern' ? '#3b525c' : floorId === 'tower-2f' ? '#4a5e68' : floorId === 'tower-3f' ? '#54625e' : floorId === 'tower-4f' ? '#5c5246' : floorId === 'tower-5f' ? '#444850' : floorId === 'tower-6f' ? '#3c425c' : random() < .5 ? '#6d5e4e' : '#4a433e'
      ctx.fillRect(rx, ry - 1.2, size * .8, size * .65)
    }
    ctx.restore()
  }

  // 非阻擋地面敘事細節：骸骨鐵鍊、潮濕水窪、青苔與鐵柵排水口。
  const torchPositions = walls.filter(w => w.torch).map(w => w.torch!)
  for (let y = 1; y < map.height - 1; y++) {
    for (let x = 1; x < map.width - 1; x++) {
      const t = map.terrain[y][x]
      if (!isWalkable(map, { x, y }) || t === 'road' || !inView(project({ x, y }), 64)) continue
      if (map.portals.some(p => Math.hypot(p.at.x - x, p.at.y - y) < 2.4)) continue
      const adjWalls = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .filter(([dx, dy]) => !isWalkable(map, { x: x + dx, y: y + dy })).length
      const seed = Math.abs(Math.imul(x + 31, 73856093) ^ Math.imul(y + 47, 19349663)) >>> 4
      const at = project({ x, y })

      // 遠離火把的死角略加冷暗遮罩，讓受光走道和陰影偏室形成探索張力。
      if (adjWalls >= 2 && torchPositions.every(tp => Math.hypot(tp.x - x, tp.y - y) > 4.2)) {
        ctx.save()
        ctx.translate(at.x, at.y)
        ctx.scale(1, .52)
        const gloom = ctx.createRadialGradient(0, 0, 4, 0, 0, 48)
        gloom.addColorStop(0, '#04050c7a')
        gloom.addColorStop(1, '#04050c00')
        ctx.fillStyle = gloom
        ctx.fillRect(-48, -48, 96, 96)
        ctx.restore()
      }

      // 墓廊／深井／暗燭迴廊／深閘閥室積水窪與青苔邊斑
      if ((floorId === 'crypt' || floorId === 'shaft' || floorId === 'sanctum' || floorId === 'cistern') && seed % 13 === 0) {
        ctx.save()
        ctx.translate(at.x + (seed % 9 - 4), at.y + ((seed >>> 3) % 5 - 2))
        ctx.scale(1, .5)
        const rx = 14 + (seed % 10)
        const pool = ctx.createRadialGradient(-2, -2, 2, 0, 0, rx)
        pool.addColorStop(0, '#0f272ec8')
        pool.addColorStop(.72, '#0a1b22aa')
        pool.addColorStop(1, '#0a1b2200')
        ctx.fillStyle = pool
        ctx.beginPath(); ctx.ellipse(0, 0, rx, rx * .85, 0, 0, Math.PI * 2); ctx.fill()
        ctx.strokeStyle = '#7bb9c430'
        ctx.lineWidth = .9
        ctx.beginPath(); ctx.ellipse(-rx * .2, -rx * .18, rx * .45, rx * .25, -.3, Math.PI, Math.PI * 1.9); ctx.stroke()
        ctx.restore()
      }

      // 牆角碎骨與鏽蝕鐵鍊
      if (assets.bones && adjWalls >= 2 && (t === 'ash' || t === 'rubble' || seed % 5 === 0)) {
        const size = 28 + (seed >>> 5) % 16
        const flip = (seed & 1) ? -1 : 1
        ctx.save()
        ctx.translate(at.x + ((seed >>> 2) % 9 - 4), at.y + ((seed >>> 6) % 5 - 2))
        ctx.globalAlpha = .86
        ctx.scale(flip, 1)
        ctx.drawImage(assets.bones, -size / 2, -size * .62, size, size)
        ctx.restore()
      }
    }
  }

  // 雙層暖色壁火光暈（內圈明亮金橘、外圈柔和擴散）。
  for (const wall of walls) {
    if (!wall.torch || !inView(project(wall.torch), 165)) continue
    lightPool(ctx, wall.torch, 165, palette.warm)
    lightPool(ctx, wall.torch, 72, '#ffd07870')
  }
  // 墓廊、地庫、深井與熔核補充冷暖對比的環境光暈。
  if (floorId === 'crypt') {
    for (const p of [{ x: 84, y: 77 }, { x: 81, y: 81 }, { x: 8, y: 8 }]) lightPool(ctx, p, 145, palette.cool)
  } else if (floorId === 'vault') {
    for (const p of [{ x: 61, y: 13 }, { x: 37, y: 34 }, { x: 8, y: 2 }]) lightPool(ctx, p, 160, palette.cool)
  } else if (floorId === 'shaft') {
    for (const p of [{ x: 66, y: 12 }, { x: 84, y: 12 }, { x: 62, y: 32 }, { x: 83, y: 32 }]) lightPool(ctx, p, 150, palette.cool)
  } else if (floorId === 'core') {
    for (const p of [{ x: 63, y: 7 }, { x: 35, y: 38 }, { x: 12, y: 39 }, { x: 52, y: 60 }]) lightPool(ctx, p, 165, palette.cool)
  } else if (floorId === 'temple') {
    for (const p of [{ x: 47, y: 16 }, { x: 47, y: 50 }, { x: 47, y: 76 }, { x: 8, y: 49 }]) lightPool(ctx, p, 160, palette.cool)
  } else if (floorId === 'sanctum') {
    for (const p of [{ x: 84, y: 12 }, { x: 48, y: 29 }, { x: 79, y: 44 }, { x: 13, y: 83 }]) lightPool(ctx, p, 160, palette.cool)
  } else if (floorId === 'altar') {
    for (const p of [{ x: 63, y: 7 }, { x: 36, y: 38 }, { x: 11, y: 11 }, { x: 62, y: 60 }]) lightPool(ctx, p, 165, palette.cool)
  } else if (floorId === 'cistern') {
    for (const p of [{ x: 55, y: 7 }, { x: 32, y: 32 }, { x: 11, y: 14 }, { x: 50, y: 53 }]) lightPool(ctx, p, 165, palette.cool)
  } else if (floorId === 'tower-2f') {
    for (const p of [{ x: 19, y: 31 }, { x: 34, y: 31 }, { x: 26, y: 19 }, { x: 39, y: 19 }]) lightPool(ctx, p, 160, palette.cool)
  } else if (floorId === 'tower-3f') {
    for (const p of [{ x: 17, y: 17 }, { x: 38, y: 17 }, { x: 17, y: 38 }, { x: 38, y: 38 }]) lightPool(ctx, p, 155, palette.cool)
  } else if (floorId === 'tower-4f') {
    for (const p of [{ x: 17, y: 33 }, { x: 35, y: 15 }, { x: 26, y: 24 }]) lightPool(ctx, p, 165, palette.warm)
  } else if (floorId === 'tower-5f') {
    for (const p of [{ x: 14, y: 14 }, { x: 32, y: 14 }, { x: 14, y: 32 }, { x: 32, y: 32 }]) lightPool(ctx, p, 150, palette.cool)
  } else if (floorId === 'tower-6f') {
    for (const p of [{ x: 14, y: 14 }, { x: 23, y: 23 }, { x: 14, y: 23 }, { x: 23, y: 14 }]) lightPool(ctx, p, 160, palette.cool)
  }

  ctx.restore()
}

const wallGlaze: Record<DungeonFloorId, { left: string; right: string; trim: string; moss: string }> = {
  dungeon: { left: 'rgba(42,27,21,.34)', right: 'rgba(18,16,24,.58)', trim: '#9c8364', moss: 'rgba(44,58,34,.22)' },
  crypt: { left: 'rgba(20,42,44,.42)', right: 'rgba(10,20,26,.64)', trim: '#7b8c80', moss: 'rgba(40,78,52,.36)' },
  vault: { left: 'rgba(30,20,44,.46)', right: 'rgba(14,10,26,.68)', trim: '#c7a15a', moss: 'rgba(36,24,52,.22)' },
  mine: { left: 'rgba(48,34,22,.36)', right: 'rgba(20,16,18,.60)', trim: '#a68256', moss: 'rgba(48,40,26,.24)' },
  shaft: { left: 'rgba(20,34,50,.44)', right: 'rgba(10,16,28,.66)', trim: '#789cb8', moss: 'rgba(36,64,74,.34)' },
  core: { left: 'rgba(48,22,18,.48)', right: 'rgba(20,10,12,.70)', trim: '#d4824a', moss: 'rgba(56,22,18,.26)' },
  temple: { left: 'rgba(46,38,52,.42)', right: 'rgba(18,15,24,.66)', trim: '#c2ae82', moss: 'rgba(44,38,48,.24)' },
  sanctum: { left: 'rgba(22,30,48,.48)', right: 'rgba(10,13,24,.70)', trim: '#7e94b8', moss: 'rgba(24,34,52,.30)' },
  altar: { left: 'rgba(34,20,24,.54)', right: 'rgba(12,7,10,.76)', trim: '#d6aa54', moss: 'rgba(48,16,20,.28)' },
  cistern: { left: 'rgba(18,40,52,.46)', right: 'rgba(8,18,26,.70)', trim: '#b88c52', moss: 'rgba(24,62,64,.36)' },
  'tower-2f': { left: 'rgba(34,54,66,.40)', right: 'rgba(14,24,32,.64)', trim: '#adc4d0', moss: 'rgba(46,74,82,.26)' },
  'tower-3f': { left: 'rgba(54,66,64,.36)', right: 'rgba(22,28,28,.60)', trim: '#bccac2', moss: 'rgba(52,78,68,.26)' },
  'tower-4f': { left: 'rgba(54,44,34,.42)', right: 'rgba(22,18,16,.68)', trim: '#d6b472', moss: 'rgba(52,44,34,.24)' },
  'tower-5f': { left: 'rgba(36,40,46,.48)', right: 'rgba(14,16,20,.74)', trim: '#a89a7e', moss: 'rgba(38,44,48,.26)' },
  'tower-6f': { left: 'rgba(26,32,58,.50)', right: 'rgba(10,12,26,.76)', trim: '#c2cce4', moss: 'rgba(32,38,68,.28)' },
}

/** 把牆面亮面的色調釉換算成乘色，讓牆面上的石造物件跟著樓層變色而不必另存圖；110 是石面貼圖的平均亮度。 */
export function glazeTint(mapId: string) {
  const [r, g, b, alpha] = wallGlaze[dungeonFloorId(mapId)].left.match(/[\d.]+/g)!.map(Number) as [number, number, number, number]
  return [r, g, b].reduce((tint, channel) => tint * 256 + Math.round(255 * (1 - alpha + alpha * channel / 110)), 0)
}

export interface DungeonWallAssets {
  masonry?: HTMLImageElement
  cap?: HTMLImageElement
  grate?: HTMLImageElement
}

function loadWallAssets(scene: Phaser.Scene): DungeonWallAssets {
  const get = (key: string) => scene.textures.exists(key)
    ? scene.textures.get(key).getSourceImage() as HTMLImageElement
    : undefined
  return {
    masonry: get('props/dungeon-masonry'),
    cap: get('props/dungeon-cap'),
    grate: get('props/iron-grate'),
  }
}

// 單格等角牆，優先使用手繪無縫石砌、岩土斷面與鐵柵石窗，僅快取少量外觀變體。
export function dungeonWallTexture(scene: Phaser.Scene, wall: Wall) {
  const floorId: DungeonFloorId = wall.floorId ?? 'dungeon'
  const variant = Math.abs(wall.x * 7 + wall.y * 11) % 4
  const { height: wallHeight, pier, plinth, alcove, pilaster, mask } = wall
  const { faces = 3, fade } = wall
  const key = ['underwall2', floorId, variant, wallHeight, wall.edges, mask, !!plinth, !!wall.prop, alcove ?? 'none', !!pilaster, faces, fade?.join('_') ?? 'solid'].join('-')
  if (scene.textures.exists(key)) return key

  const surface = scene.textures.createCanvas(key, 256, (wallHeight + 32) * 4)!
  const ctx = surface.getContext()
  const assets = loadWallAssets(scene)
  const fallbackStone = scene.textures.get('terrain/stone-1').getSourceImage() as HTMLImageElement
  const stone = assets.masonry ?? fallbackStone
  const cap = assets.cap
  const glaze = wallGlaze[floorId]
  const random = noise(variant + 482 + floorId.length * 37)

  ctx.scale(4, 4)

  // 左右兩面牆面（side=-1 左亮面、side=1 右暗面）
  for (const side of [-1, 1]) {
    if (fade || !(faces & (side < 0 ? 1 : 2))) continue
    ctx.save()
    ctx.translate(32, 32)
    ctx.transform(side, -.5, 0, 1, 0, 0)
    ctx.fillStyle = '#120e12'
    ctx.fillRect(0, 0, 32, wallHeight)

    // 從無縫石砌紋理依變體偏移連續取樣，避免每格機械重複。
    const sw = stone.width || 512, sh = stone.height || 512
    const cropW = assets.masonry ? sw * .34 : sw * .42
    const cropH = assets.masonry ? Math.min(sh, sh * (wallHeight / 96)) : sh * .65
    const sx = (variant * sw * .23 + (side > 0 ? sw * .31 : 0)) % (sw - cropW)
    const sy = (variant * sh * .17) % Math.max(1, sh - cropH)
    ctx.drawImage(stone, sx, sy, cropW, cropH, 0, 0, 32, wallHeight)

    // 分層色調釉層（左面受火把與環境微光較暖、右面沉入冷暗）。
    ctx.fillStyle = side < 0 ? glaze.left : glaze.right
    ctx.fillRect(0, 0, 32, wallHeight)

    // 牆腳濕氣與青苔漸層 + 基座裙石（Plinth Skirting）。
    const damp = ctx.createLinearGradient(0, wallHeight - 20, 0, wallHeight)
    damp.addColorStop(0, 'rgba(0,0,0,0)')
    damp.addColorStop(1, glaze.moss)
    ctx.fillStyle = damp
    ctx.fillRect(0, wallHeight - 20, 32, 20)

    if (wallHeight >= 24) {
      // 頂部檐影
      const cornice = ctx.createLinearGradient(0, 0, 0, 9)
      cornice.addColorStop(0, '#07060ce0')
      cornice.addColorStop(1, '#07060c00')
      ctx.fillStyle = cornice
      ctx.fillRect(0, 0, 32, 9)
      // 牆頂壓邊條
      ctx.fillStyle = side < 0 ? glaze.trim : '#564d4a'
      ctx.globalAlpha = side < 0 ? .65 : .42
      ctx.fillRect(0, 0, 32, 1.8)
      ctx.globalAlpha = 1
      ctx.fillStyle = '#0c0a10c8'
      ctx.fillRect(0, 2.1, 32, 1.4)
      // 封印地庫、熔核監工層、外殿、殘燼聖壇與深閘閥室專屬金屬裝飾腰線
      if ((floorId === 'vault' || floorId === 'core' || floorId === 'temple' || floorId === 'altar' || floorId === 'cistern') && wallHeight >= 56) {
        ctx.fillStyle = floorId === 'core' ? '#d984484d' : floorId === 'altar' ? '#d6aa544d' : floorId === 'temple' ? '#c2ae8240' : floorId === 'cistern' ? '#b88c524a' : '#cfa75a45'
        ctx.fillRect(0, 12, 32, 1.4)
        ctx.fillStyle = '#090710aa'
        ctx.fillRect(0, 13.4, 32, 1.2)
      }
      // 底部踢腳石座
      ctx.fillStyle = '#08070ec0'
      ctx.fillRect(0, wallHeight - 7, 32, 1.4)
      ctx.fillStyle = side < 0 ? 'rgba(155,140,120,.26)' : 'rgba(90,88,96,.18)'
      ctx.fillRect(0, wallHeight - 5.6, 32, 5.6)
    }

    // 垂直暗部衰減，強化上暗下沉的地下壓迫感。
    const falloff = ctx.createLinearGradient(0, 0, 0, wallHeight)
    falloff.addColorStop(0, '#060710cc')
    falloff.addColorStop(.35, '#12122018')
    falloff.addColorStop(.78, '#0b091228')
    falloff.addColorStop(1, '#05050ae0')
    ctx.fillStyle = falloff
    ctx.fillRect(0, 0, 32, wallHeight)

    // 監牢鐵柵石窗 / 墓室石刻壁龕（只畫在面向走道的一側）
    if (wallHeight >= 56 && !pier && (wall.edges & (side < 0 ? 1 : 2))) {
      if (alcove === 'grate' && assets.grate) {
        const gh = 28, gw = 24, gy = Math.round(wallHeight * .32)
        ctx.fillStyle = '#050508b8'
        ctx.fillRect(4, gy + 1, gw, gh)
        ctx.drawImage(assets.grate, (32 - gw) / 2, gy, gw, gh)
        // 鐵窗下緣微弱暗影
        ctx.fillStyle = '#07060ab0'
        ctx.fillRect(4, gy + gh - 1, gw, 2.2)
      } else if (alcove === 'niche') {
        const ny = Math.round(wallHeight * .36)
        ctx.fillStyle = '#08070de6'
        ctx.beginPath()
        ctx.arc(16, ny + 8, 7.5, Math.PI, Math.PI * 2)
        ctx.lineTo(23.5, ny + 24)
        ctx.lineTo(8.5, ny + 24)
        ctx.closePath()
        ctx.fill()
        ctx.strokeStyle = floorId === 'vault' ? '#8c7246aa' : floorId === 'core' ? '#a6623eaa' : floorId === 'shaft' ? '#587890aa' : floorId === 'temple' ? '#a6946faa' : floorId === 'sanctum' ? '#607aa0aa' : floorId === 'altar' ? '#b88844aa' : floorId === 'cistern' ? '#b88c52aa' : floorId === 'tower-2f' ? '#adc4d0aa' : floorId === 'tower-3f' ? '#bccac2aa' : floorId === 'tower-4f' ? '#d6b472aa' : floorId === 'tower-5f' ? '#a89a7eaa' : floorId === 'tower-6f' ? '#c2cce4aa' : '#616e6699'
        ctx.lineWidth = 2.2
        ctx.stroke()
        // 壁龕內弱燭反光
        const g = ctx.createRadialGradient(16, ny + 18, 1, 16, ny + 18, 9)
        g.addColorStop(0, floorId === 'vault' ? '#b37dff40' : floorId === 'core' ? '#ff8b4a42' : floorId === 'shaft' ? '#70caff38' : floorId === 'temple' ? '#e8d29c42' : floorId === 'sanctum' ? '#9ec4e83c' : floorId === 'altar' ? '#e84c3842' : floorId === 'cistern' ? '#4eb8c840' : floorId === 'tower-2f' ? '#78d8e840' : floorId === 'tower-3f' ? '#78d4b83c' : floorId === 'tower-4f' ? '#f8b45444' : floorId === 'tower-5f' ? '#e89e4e3c' : floorId === 'tower-6f' ? '#9ec4ff44' : '#7ae2d236')
        g.addColorStop(1, '#0000')
        ctx.fillStyle = g
        ctx.fillRect(8, ny + 8, 16, 16)
      }
    }

    // 微妙隨機石塊邊角磨損線
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = 'rgba(235,215,180,.08)'
      ctx.fillRect(random() * 24, random() * (wallHeight - 10) + 4, 4 + random() * 6, .7)
    }

    ctx.restore()
  }

  // 牆頂：改用手繪岩土斷面紋理，搭配四面壓頂石緣（mask）。
  ctx.beginPath()
  ctx.moveTo(0, 15.5)
  ctx.lineTo(31, 0)
  ctx.lineTo(33, 0)
  ctx.lineTo(64, 15.5)
  ctx.lineTo(64, 16.5)
  ctx.lineTo(32, 32)
  ctx.lineTo(0, 16.5)
  ctx.closePath()

  if (plinth) {
    ctx.fillStyle = '#4e423c'
    ctx.fill()
    ctx.save()
    ctx.clip()
    ctx.globalAlpha = .58
    ctx.drawImage(stone, 0, 0, stone.width || 512, (stone.height || 512) * .5, 0, 0, 64, 32)
    ctx.restore()
    ctx.strokeStyle = '#9c7e5a'
    ctx.lineWidth = 1.6
    ctx.stroke()
    if (wall.prop) {
      const shadow = ctx.createRadialGradient(32, 16, 0, 32, 16, 26)
      shadow.addColorStop(0, '#100a08d0')
      shadow.addColorStop(1, '#100a0800')
      ctx.fillStyle = shadow
      ctx.fill()
    }
    surface.refresh()
    return key
  }

  ctx.fillStyle = '#121017'
  ctx.fill()
  ctx.save()
  ctx.clip()

  if (cap) {
    const cw = cap.width || 512, ch = cap.height || 512
    const ox = (variant * cw * .27) % (cw - 128)
    const oy = (variant * ch * .19) % (ch - 96)
    ctx.drawImage(cap, ox, oy, 128, 96, 0, 0, 64, 32)
    // 實心內牆（四面皆牆）適度壓暗，保留岩層與碎石紋理層次。
    ctx.fillStyle = mask === 15 ? 'rgba(8,7,14,.42)' : 'rgba(10,9,16,.20)'
    ctx.fillRect(0, 0, 64, 32)
  } else if (wallHeight === 24) {
    ctx.globalAlpha = .2 + variant * .025
    ctx.drawImage(stone, 0, 0, 64, 32)
    ctx.globalAlpha = 1
  }

  // 依據 4-bit mask，在每一條面向走道的邊界畫立體壓頂石緣（N=1, E=2, S=4, W=8）。
  const copingEdges: [number, [number, number], [number, number], string, string][] = [
    [1, [32, 0], [64, 16], '#4d4642', '#9c8c78'],   // N (y-1)
    [2, [64, 16], [32, 32], '#3f3838', '#8b7b68'],  // E (x+1)
    [4, [32, 32], [0, 16], '#524943', '#b39e82'],   // S (y+1)
    [8, [0, 16], [32, 0], '#47403c', '#998975'],    // W (x-1)
  ]
  for (const [bit, [x1, y1], [x2, y2], body, rim] of copingEdges) {
    if (mask & bit) continue
    ctx.strokeStyle = '#07060cd8'
    ctx.lineWidth = 7
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke()
    ctx.strokeStyle = body
    ctx.lineWidth = 4.2
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke()
    ctx.strokeStyle = floorId === 'crypt' ? '#7b8c80b0' : floorId === 'vault' ? '#b89658b0' : floorId === 'shaft' ? '#789cb8b0' : floorId === 'core' ? '#c87e4ab0' : floorId === 'temple' ? '#b8a682b0' : floorId === 'sanctum' ? '#748cb0b0' : floorId === 'altar' ? '#d4a64eb0' : floorId === 'cistern' ? '#b88c52b0' : floorId === 'tower-2f' ? '#adc4d0b0' : floorId === 'tower-3f' ? '#bccac2b0' : floorId === 'tower-4f' ? '#d6b472b0' : floorId === 'tower-5f' ? '#a89a7eb0' : floorId === 'tower-6f' ? '#c2cce4b0' : rim
    ctx.lineWidth = 1.15
    ctx.globalAlpha = .68
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke()
    ctx.globalAlpha = 1
  }
  ctx.restore()

  // 轉角柱（pier）與直牆壁柱（pilaster）：取石砌貼圖立出柱頭、柱身、柱礎。
  if (pier || pilaster) {
    const sw = stone.width || 512, sh = stone.height || 512
    const drawCourse = (y: number, width: number, height: number, side: number) => {
      ctx.fillStyle = '#08070f96'
      ctx.fillRect(0, y + 1.5, width + 1.5, height)
      ctx.drawImage(stone, (variant * 64 + y * 3) % (sw - 48), (y * 5) % (sh - 32), 48, 32, 0, y, width, height - .5)
      ctx.fillStyle = side < 0 ? 'rgba(200,175,138,.22)' : 'rgba(18,16,26,.46)'
      ctx.fillRect(0, y, width, height - .5)
      ctx.fillStyle = side < 0 ? '#cfb48970' : '#7c6e6058'
      ctx.fillRect(0, y, width, .9)
      ctx.fillStyle = '#0d0b1280'
      ctx.fillRect(0, y + height - 1.6, width, 1.3)
    }
    if (pier) {
      for (const side of [-1, 1]) {
        ctx.save()
        ctx.translate(32, 32)
        ctx.transform(side, -.5, 0, 1, 0, 0)
        for (let y = 8; y < wallHeight - 8; y += 8) drawCourse(y, 8, 8, side)
        drawCourse(-2, 11.5, 6, side)
        drawCourse(4, 9.5, 4, side)
        drawCourse(wallHeight - 8, 9.5, 3, side)
        drawCourse(wallHeight - 5, 11.5, 5, side)
        ctx.restore()
      }
      ctx.beginPath()
      ctx.moveTo(20, 24); ctx.lineTo(32, 18); ctx.lineTo(44, 24); ctx.lineTo(32, 30)
      ctx.closePath()
      ctx.fillStyle = floorId === 'vault' ? '#584852' : floorId === 'core' ? '#543c38' : floorId === 'shaft' ? '#3f4f5c' : floorId === 'temple' ? '#4a4252' : floorId === 'sanctum' ? '#344056' : floorId === 'altar' ? '#3c262c' : floorId === 'cistern' ? '#2a3f4a' : floorId === 'tower-2f' ? '#3c4e58' : floorId === 'tower-3f' ? '#485652' : floorId === 'tower-4f' ? '#50463a' : floorId === 'tower-5f' ? '#3a3e44' : floorId === 'tower-6f' ? '#303650' : '#4f463e'
      ctx.fill()
      ctx.strokeStyle = glaze.trim
      ctx.lineWidth = .7
      ctx.stroke()
    } else if (pilaster) {
      const side = (wall.edges & 1) ? -1 : 1
      ctx.save()
      ctx.translate(32, 32)
      ctx.transform(side, -.5, 0, 1, 0, 0)
      ctx.translate(12, 0)
      for (let y = 8; y < wallHeight - 8; y += 8) drawCourse(y, 6, 8, side)
      drawCourse(-1, 8, 5, side)
      drawCourse(wallHeight - 5, 8, 5, side)
      ctx.restore()
    }
  }

  if (fade) fadeCap(ctx, fade)
  surface.refresh()
  return key
}

/** 牆頂依四角不透明度內插；每個像素只歸一格，半透明的相鄰牆頂疊起來才不會出現格線。 */
function fadeCap(ctx: CanvasRenderingContext2D, [top, right, bottom, left]: readonly number[]) {
  const image = ctx.getImageData(0, 0, 256, 128)
  for (let j = 0; j < 128; j++) {
    for (let i = 0; i < 256; i++) {
      const across = (i + .5) / 128 - 1, down = (j + .5) / 64
      const u = (down + across) / 2, v = (down - across) / 2
      const alpha = u < 0 || v < 0 || u >= 1 || v >= 1 ? 0 : (top! * (1 - u) + right! * u) * (1 - v) + (left! * (1 - u) + bottom! * u) * v
      const k = (j * 256 + i) * 4 + 3
      image.data[k] = image.data[k]! * alpha
    }
  }
  ctx.putImageData(image, 0, 0)
}
