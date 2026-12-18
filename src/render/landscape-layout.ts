import { inRect, isWalkable, terrainAt, type GameMap, type Point, type Tile, type Terrain } from '../core/map'
import { outdoorRegions, regionAt, toLocal } from '../core/overland'
import type { World } from '../core/world'
import { project, TILE, unproject } from './iso'
import { planLandmarks } from './map-decor'
import { bleed, span, type Chunk } from './landscape-stream'

type Cell = { id: string; tile: Tile; local: Tile; owned: boolean }
type Ground = Cell & { terrain: Terrain; city: boolean }
type Building = Cell & { size: number }

export function staticGround(map: GameMap, id: string): Ground[] {
  return map.terrain.flatMap((row, y) => row.map((terrain, x) => ({
    id, tile: { x, y }, local: { x, y }, owned: true, terrain, city: !!map.settlement,
  })))
}

export function staticBuildings(map: GameMap, id: string): Building[] {
  return planLandmarks(map).map(tile => ({ id, tile, local: tile, owned: true, size: tile.size }))
}

type Region = ReturnType<typeof outdoorRegions>[number]

/** 視野到達地區時才規劃其方陣；原點與室內配置沿用在地格，牆面則以實際通行格為準。 */
export class LandscapeLayout {
  private readonly plans = new Map<string, ReturnType<typeof planLandmarks>>()
  constructor(readonly world: World, private readonly map: GameMap) {}

  private plan(r: Region) {
    let result = this.plans.get(r.id)
    if (!result) {
      const terrain = this.map.terrain.slice(r.y, r.y + r.height).map(row => row.slice(r.x, r.x + r.width))
      result = planLandmarks({ ...this.world.maps[r.id], terrain })
      this.plans.set(r.id, result)
    }
    return result
  }

  section(chunk: Chunk) {
    const near = (at: Point, pad = 0) => at.x >= chunk.x - pad && at.x < chunk.x + span + pad
      && at.y >= chunk.y - pad && at.y < chunk.y + span + pad
    const ground: Ground[] = [], buildings: Building[] = [], exterior: Tile[] = []
    const visible = new Set<string>()
    const regions = outdoorRegions(this.world)
    // 反投影為包住畫布與光暈的格座標範圍，不逐塊巡覽整個物理世界。
    const halo = 164
    const left = chunk.x - halo, right = chunk.x + span + halo
    const top = chunk.y - halo, bottom = chunk.y + span + halo
    const y0 = Math.floor(top / TILE.height - right / TILE.width)
    const y1 = Math.ceil(bottom / TILE.height - left / TILE.width)
    for (let y = y0; y <= y1; y++) {
      const x0 = Math.ceil(Math.max(left * 2 / TILE.width + y, top * 2 / TILE.height - y))
      const x1 = Math.floor(Math.min(right * 2 / TILE.width + y, bottom * 2 / TILE.height - y))
      for (let x = x0; x <= x1; x++) {
        const tile = { x, y }, at = project(tile)
        const terrain = terrainAt(this.map, tile)
        const region = regions.find(r => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height)
        if (!terrain || (!region && terrain === 'cliff')) {
          exterior.push(tile)
          continue
        }
        const id = region?.id ?? regionAt(this.world, regions[0].id, tile)
        visible.add(id)
        if (near(at, 60 + bleed)) ground.push({
          id, tile, local: toLocal(this.world, id, tile), terrain, owned: near(at), city: !!this.world.maps[id].settlement,
        })
      }
    }
    for (const r of regions) {
      if (!visible.has(r.id)) continue
      for (const local of this.plan(r)) {
        const tile = { x: r.x + local.x, y: r.y + local.y }
        const half = (local.size - 1) / 2
        const center = project({ x: tile.x + half, y: tile.y + half })
        if (near(center, halo)) buildings.push({ tile, id: r.id, local, size: local.size, owned: near(center) })
      }
    }
    return { chunk, ground, buildings, exterior, regions: regions.filter(r => visible.has(r.id)),
      portals: this.map.portals.filter(p => near(project(p.at))) }
  }
}

export type LandscapeSection = ReturnType<LandscapeLayout['section']>

/** 反投影圖框，連四角之間的通行格也要避開。查實體地圖，區塊外的路和鄰區同樣有效。 */
function clearOfPaths(map: GameMap, x: number, y: number, width: number, height: number) {
  const left = x - width / 2 - 2, right = x + width / 2 + 2
  const top = y - height * .86 - 2, bottom = top + height + 4
  const x0 = unproject({ x: left, y: top }).x, x1 = unproject({ x: right, y: bottom }).x
  const y0 = unproject({ x: right, y: top }).y, y1 = unproject({ x: left, y: bottom }).y
  for (let j = y0; j <= y1; j++) {
    for (let i = x0; i <= x1; i++) if (isWalkable(map, { x: i, y: j })) return false
  }
  return true
}

/** 格邊每四像素沿世界座標取同一條裂線，鄰格反向描回，合併填色不留內縫。 */
function paintRim(ctx: CanvasRenderingContext2D, rim: Point[], stone: HTMLImageElement) {
  const scale = 227 / stone.width
  const strata = ctx.createPattern(stone, 'repeat')!
  ctx.save()
  for (const cap of [false, true]) {
    ctx.beginPath()
    for (const at of rim) {
      for (let i = 0; i < 32; i++) {
        const x = at.x + 4 * (i <= 8 ? i : i <= 24 ? 16 - i : i - 32)
        const y = at.y + 16 - 2 * Math.abs(i - 16)
        const fold = Math.sin(x * .071 + y * .043) + Math.cos(y * .13 - x * .029)
        const chip = Math.sin(x * .71 + y) + Math.cos(x + y * .31)
        const rise = cap ? 7 + 4 * Math.sin(x * .059 - y * .12) : 0
        const edge = y + Math.max(-13, 3.8 * fold + 1.6 * chip - rise)
        if (i === 0) ctx.moveTo(x, edge)
        else ctx.lineTo(x, edge)
      }
      ctx.closePath()
    }
    strata.setTransform({ a: scale, b: scale * (cap ? -.08 : .28), d: scale * (cap ? .46 : 1) })
    ctx.globalAlpha = cap ? .58 : .67
    ctx.shadowColor = cap ? 'transparent' : '#130f0cb0'
    ctx.shadowBlur = 7
    ctx.shadowOffsetY = 4
    ctx.fillStyle = strata
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.fillStyle = cap ? '#8995445a' : '#160f0b74'
    ctx.fill()
  }
  ctx.restore()
}

const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]]

/** 外圍的岩脊及遠景畫入地面。近處用低矮岩叢，後方沿山坡聚成林帶。 */
export function paintExterior(ctx: CanvasRenderingContext2D, section: LandscapeSection, world: World,
  map: GameMap, image: (key: string) => HTMLImageElement) {
  const regions = outdoorRegions(world)
  const props = [], rim: Point[] = []
  for (const tile of section.exterior) {
    const { x, y } = tile
    const seed = (Math.imul(x + 57, 73856093) ^ Math.imul(y + 41, 19349663)) >>> 0
    const grove = Math.sin(x * .61 + y * .27) + Math.cos(y * .73 - x * .31)
    const lip = directions.find(([dx, dy]) => isWalkable(map, { x: x + dx, y: y + dy }))
    // 第二排必須連到外緣，不能隔著區內峭壁在後方冒出一格獨立岩台。
    const shoulder = !lip && grove > .1 && directions.some(([dx, dy]) => {
      if (!isWalkable(map, { x: x + 2 * dx, y: y + 2 * dy })) return false
      const between = { x: x + dx, y: y + dy }
      return !regions.some(r => inRect(r, between)) && (terrainAt(map, between) ?? 'cliff') === 'cliff'
    })
    if (lip || shoulder) rim.push(project(tile))
    if (seed % 100 > (lip ? 66 : 36) + grove * 17) continue
    let d = Infinity, id = ''
    for (const r of regions) {
      const gap = Math.max(r.x - x, x - r.x - r.width + 1, r.y - y, y - r.y - r.height + 1)
      if (gap < d) { d = gap; id = r.id }
    }
    const dry = id === 'canyon' || id === 'wastes' || id === 'keep'
    const tree = !dry && d > 2 && grove > 0 && (seed >>> 8) % 3 === 0
    const species = id === 'highlands' ? 'pine' : id === 'marsh' || id === 'ferry' ? 'willow' : 'ash-tree'
    const at = project(tile)
    if (lip) {
      const grass = !dry && (seed >>> 11) % 3 === 0
      const width = (grass ? 19 : 28) + (seed >>> 9) % (grass ? 20 : 36)
      const height = width * .65
      // 圖框以中心靠向坡外，依朝向讓出半格；轉角和狹路仍檢查整個圖框。
      const [dx, dy] = lip
      const offset = Math.ceil(width / 4 + height / 2) - 12 + (seed >>> 13) % 7
      const cx = at.x - (dx - dy) * offset, cy = at.y - (dx + dy) * offset / 2 + height * .36
      if (clearOfPaths(map, cx, cy, width, height)) {
        props.push({ x: cx, y: cy, width, height, dry, seed,
          key: grass ? 'props/bank-flora' : 'props/ridge-growth' })
      }
      continue
    }
    const cx = at.x + (seed >>> 13) % 37 - 18, cy = at.y + (seed >>> 7) % 21 - 10
    const width = tree ? 94 + seed % 51 : 42 + (seed >>> 9) % 36 + Math.min(d, 5) * 6
    const height = tree ? width : width * .68
    if (!clearOfPaths(map, cx, cy, width, height)) continue
    props.push({ x: cx, y: cy, width, height, dry, seed, key: tree ? 'props/' + species : 'props/ridge-growth' })
  }
  if (rim.length) paintRim(ctx, rim, image('terrain/strata'))
  ctx.save()
  ctx.shadowColor = '#120d09aa'
  ctx.shadowOffsetY = 4
  ctx.shadowBlur = 7
  for (const { x, y, width, height, key, seed, dry } of props.sort((a, b) => a.y - b.y)) {
    ctx.save()
    ctx.translate(x, y)
    if (seed & 1) ctx.scale(-1, 1)
    const src = image(key)
    if (key === 'props/ridge-growth' || key === 'props/bank-flora') {
      const sw = src.width / 3, sh = src.height / 2
      const frame = key === 'props/bank-flora' ? 3 : (dry ? 3 : 0) + (seed >>> 16) % 3
      ctx.drawImage(src, frame % 3 * sw, frame >= 3 ? sh : 0, sw, sh, -width / 2, -height * .86, width, height)
    } else ctx.drawImage(src, -width / 2, -height * .86, width, height)
    ctx.restore()
  }
  ctx.restore()
}
