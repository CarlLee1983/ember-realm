import { inRect, isWalkable, terrainAt, type GameMap, type Point, type Tile, type Terrain } from '../core/map'
import { outdoorRegions, regionAt, toLocal, toWorld } from '../core/overland'
import type { World } from '../core/world'
import { floorTheme } from './floors'
import { project, TILE, unproject } from './iso'
import { planLandmarks, seaMarks } from './map-decor'
import { bleed, span, type Chunk } from './landscape-stream'
import { planGates } from './settlement-gates'
import { coastMaps } from './watercourse'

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

/** 離這一格最近的地區（棋盤距離），圖外的地貌跟著它。 */
function nearestRegion(regions: readonly Region[], { x, y }: Tile) {
  let gap = Infinity, nearest = regions[0]
  for (const r of regions) {
    const d = Math.max(r.x - x, x - r.x - r.width + 1, r.y - y, y - r.y - r.height + 1)
    if (d < gap) { gap = d; nearest = r }
  }
  return { region: nearest, gap }
}

// 水岸規劃以 terrain 為鍵快取，每次回戶外都要拿到同一份。
const shores = new WeakMap<GameMap['terrain'], GameMap['terrain']>()

/** 海岸地區外圍的格子畫成海：實體圖把各區以外都填成峭壁，只給畫面用的這份改成水。 */
export function withCoast(world: World, map: GameMap): GameMap {
  let terrain = shores.get(map.terrain)
  if (!terrain) {
    const regions = outdoorRegions(world)
    terrain = map.terrain.map((row, y) => row.map((kind, x) => {
      const { region, gap } = nearestRegion(regions, { x, y })
      return gap > 0 && coastMaps.has(region.id) ? 'water' : kind
    }))
    shores.set(map.terrain, terrain)
  }
  return { ...map, terrain }
}

/** 視野到達地區時才規劃其方陣；原點與室內配置沿用在地格，牆面則以實際通行格為準。 */
export class LandscapeLayout {
  private readonly plans = new Map<string, ReturnType<typeof planLandmarks>>()
  private readonly gates: ReturnType<typeof planGates>
  constructor(readonly world: World, private readonly map: GameMap) {
    this.gates = planGates(world).map(gate => ({ ...gate, center: toWorld(world, gate.id, gate.center) }))
  }

  private plan(r: Region) {
    let result = this.plans.get(r.id)
    if (!result) {
      // 被據點蓋住的格子不屬於這張圖；換成不放地標的地形，免得在據點裡再蓋一座。
      const terrain = this.map.terrain.slice(r.y, r.y + r.height).map((row, y) => row.slice(r.x, r.x + r.width)
        .map((kind, x) => (regionAt(this.world, r.id, { x: r.x + x, y: r.y + y }) === r.id ? kind : 'road')))
      result = planLandmarks({ ...this.world.maps[r.id], terrain })
      this.plans.set(r.id, result)
    }
    return result
  }

  section(chunk: Chunk) {
    const near = (at: Point, pad = 0) => at.x >= chunk.x - pad && at.x < chunk.x + span + pad
      && at.y >= chunk.y - pad && at.y < chunk.y + span + pad
    const ground: Ground[] = [], buildings: Building[] = [], exterior: Tile[] = [], sea: Tile[] = []
    // 路面照中線距離鋪，畫布外幾格的路也伸得進來；只收 `ground` 那一圈，相鄰區塊的重疊帶會對不上。
    const roads: Ground[] = []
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
        const outer = region ? undefined : nearestRegion(regions, tile).region
        if (outer && coastMaps.has(outer.id)) {
          // 海岸外圍是海，超出實體圖也一樣；擱著礁岩或海上物件的畫布才找得到它那一格。
          sea.push(tile)
          if (near(at, 60 + bleed)) {
            visible.add(outer.id)
            ground.push({ id: outer.id, tile, local: toLocal(this.world, outer.id, tile), terrain: 'water', owned: near(at), city: false })
          }
          continue
        }
        if (!terrain || (!region && terrain === 'cliff')) {
          exterior.push(tile)
          continue
        }
        const id = region?.id ?? regionAt(this.world, regions[0].id, tile)
        visible.add(id)
        const road = terrain === 'road' || terrain === 'rubble'
        if (!road && !near(at, 60 + bleed)) continue
        const cell = { id, tile, local: toLocal(this.world, id, tile), terrain, owned: near(at), city: !!this.world.maps[id].settlement }
        if (near(at, 60 + bleed)) ground.push(cell)
        if (road) roads.push(cell)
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
    return { chunk, ground, roads, buildings, exterior, sea, gates: this.gates.filter(gate => near(project(gate.center))),
      regions: regions.filter(r => visible.has(r.id)),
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
function paintRim(ctx: CanvasRenderingContext2D, rim: Point[], stone: HTMLImageElement, dry = false) {
  if (!rim.length) return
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
    ctx.globalAlpha = cap ? (dry ? .62 : .58) : .67
    ctx.shadowColor = cap ? 'transparent' : (dry ? '#22150eb0' : '#130f0cb0')
    ctx.shadowBlur = 7
    ctx.shadowOffsetY = 4
    ctx.fillStyle = strata
    ctx.fill()
    ctx.shadowColor = 'transparent'
    // 荒原（wastes/keep/canyon）使用暖灰褐覆塵岩帽，不再誤染苔綠
    ctx.fillStyle = cap
      ? (dry ? '#72543b68' : '#7b874454')
      : (dry ? '#281a1276' : '#160f0b6c')
    ctx.fill()
  }
  ctx.restore()
}

type ExteriorTone = 'green' | 'dry' | 'dry-relic'

const exteriorToneStyle: Readonly<Record<ExteriorTone, { readonly glaze: string; readonly fadeFrom: number; readonly fadeAlpha: number; readonly bed: string }>> = {
  green: { glaze: 'rgba(86, 82, 42, 0.24)', fadeFrom: 0.78, fadeAlpha: 0.62, bed: 'rgba(62, 58, 30, 0.36)' },
  dry: { glaze: 'rgba(92, 65, 42, 0.56)', fadeFrom: 0.74, fadeAlpha: 0.74, bed: 'rgba(90, 64, 42, 0.44)' },
  'dry-relic': { glaze: 'rgba(108, 76, 48, 0.42)', fadeFrom: 0.76, fadeAlpha: 0.68, bed: 'rgba(86, 60, 40, 0.46)' },
}

const exteriorAtlasCache = new WeakMap<HTMLImageElement, Partial<Record<ExteriorTone, HTMLCanvasElement>>>()

/** 對外圍邊界圖集做一次離屏色溫融合＋每列底緣羽化淡出，消除重複貼紙與橘岩色差。 */
function harmonizedExteriorSprite(src: HTMLImageElement, tone: ExteriorTone): HTMLImageElement | HTMLCanvasElement {
  if (typeof document === 'undefined' || typeof HTMLImageElement === 'undefined' || !(src instanceof HTMLImageElement)) {
    return src
  }
  let cache = exteriorAtlasCache.get(src)
  if (!cache) {
    cache = {}
    exteriorAtlasCache.set(src, cache)
  }
  const hit = cache[tone]
  if (hit) return hit

  const w = src.width || 1536
  const h = src.height || 768
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const tctx = canvas.getContext('2d')
  if (!tctx) return src

  const style = exteriorToneStyle[tone]
  tctx.drawImage(src, 0, 0, w, h)
  tctx.save()
  tctx.globalCompositeOperation = 'source-atop'
  tctx.fillStyle = style.glaze
  tctx.fillRect(0, 0, w, h)
  tctx.restore()

  const rowH = h / 2
  tctx.save()
  tctx.globalCompositeOperation = 'destination-out'
  for (let row = 0; row < 2; row++) {
    const ry = row * rowH
    const g = tctx.createLinearGradient(0, ry + rowH * style.fadeFrom, 0, ry + rowH * 0.96)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, `rgba(0,0,0,${style.fadeAlpha})`)
    tctx.fillStyle = g
    tctx.fillRect(0, ry + rowH * style.fadeFrom, w, rowH * (1 - style.fadeFrom))
  }
  tctx.restore()

  cache[tone] = canvas
  return canvas
}

const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]]

/** 外海零星的礁岩。離可走格與海上物件都留一段水面，才不像踩得上去的陸地。 */
export function paintReefs(ctx: CanvasRenderingContext2D, section: LandscapeSection, world: World,
  map: GameMap, image: (key: string) => HTMLImageElement) {
  const marks = outdoorRegions(world).flatMap(r => seaMarks(r.id).map(mark => ({ x: r.x + mark.x, y: r.y + mark.y })))
  for (const { x, y } of section.sea) {
    const seed = (Math.imul(x + 101, 73856093) ^ Math.imul(y + 67, 19349663)) >>> 0
    if (seed % 100 >= 4) continue
    const clear = (dx: number, dy: number) => !isWalkable(map, { x: x + dx, y: y + dy })
    if (![-3, -2, -1, 0, 1, 2, 3].every(dx => [-3, -2, -1, 0, 1, 2, 3].every(dy => clear(dx, dy)))) continue
    if (marks.some(mark => Math.max(Math.abs(mark.x - x), Math.abs(mark.y - y)) < 5)) continue
    const rocks = image('props/bank-flora')
    const w = rocks.width / 3, h = rocks.height / 2
    const at = project({ x, y })
    const width = 34 + (seed >>> 8) % 40, height = width * .75
    ctx.save()
    ctx.translate(at.x, at.y)
    if (seed & 512) ctx.scale(-1, 1)
    for (const reflected of [true, false]) {
      ctx.save()
      if (reflected) {
        ctx.globalAlpha = .28
        ctx.scale(1, -.5)
      }
      // 圖集下排中格是不帶草葉的深色岩塊。
      ctx.drawImage(rocks, w, h, w, h, -width / 2, -height * .8, width, height)
      ctx.restore()
    }
    ctx.restore()
  }
}

/** 外圍的岩脊及遠景畫入地面。近處用克制錯開、融色埋土的低矮岩叢，後方沿山坡聚成林帶。 */
export function paintExterior(ctx: CanvasRenderingContext2D, section: LandscapeSection, world: World,
  map: GameMap, image: (key: string) => HTMLImageElement) {
  const regions = outdoorRegions(world)
  const props: {
    x: number; y: number; width: number; height: number; key: string; seed: number; dry: boolean; frame: number; tone: ExteriorTone
  }[] = []
  const greenRim: Point[] = [], dryRim: Point[] = []
  for (const tile of section.exterior) {
    const { x, y } = tile
    const seed = (Math.imul(x + 57, 73856093) ^ Math.imul(y + 41, 19349663)) >>> 0
    const grove = Math.sin(x * .61 + y * .27) + Math.cos(y * .73 - x * .31)
    const { region: { id }, gap: d } = nearestRegion(regions, tile)
    const dry = id === 'canyon' || floorTheme(id) === 'wastes' || id === 'keep'
    const lip = directions.find(([dx, dy]) => isWalkable(map, { x: x + dx, y: y + dy }))
    // 第二排必須連到外緣，不能隔著區內峭壁在後方冒出一格獨立岩台。
    const shoulder = !lip && grove > .1 && directions.some(([dx, dy]) => {
      if (!isWalkable(map, { x: x + 2 * dx, y: y + 2 * dy })) return false
      const between = { x: x + dx, y: y + dy }
      return !regions.some(r => inRect(r, between)) && (terrainAt(map, between) ?? 'cliff') === 'cliff'
    })
    if (lip || shoulder) (dry ? dryRim : greenRim).push(project(tile))

    // 確定性去重與大幅降低邊緣（lip）貼圖密度，避免連格排隊複製貼紙感
    const staggered = ((x + y) & 1) === 0 || (seed % 7 === 0)
    if (lip && !staggered) continue
    if (seed % 100 > (lip ? 32 : 26) + grove * 14) continue

    const tree = !dry && d > 2 && grove > 0 && (seed >>> 8) % 3 === 0
    const species = id === 'highlands' ? 'pine' : id === 'marsh' || id === 'ferry' ? 'willow' : 'ash-tree'
    const at = project(tile)
    const scaleJitter = 0.78 + ((seed >>> 19) % 45) / 100 // 0.78..1.22
    const aspectJitter = 0.90 + ((seed >>> 24) % 20) / 100 // 0.90..1.09

    const pickDryProp = () => {
      // 大幅壓低高辨識度白枯枝（frame 5），並混入暗灰玄武岩／瓦礫
      if (floorTheme(id) === 'wastes' || id === 'keep') {
        const roll = (seed >>> 14) % 10
        if (roll < 4) {
          return { key: 'props/wastes-relics', frame: roll < 2 ? 4 : 3, tone: 'dry-relic' as const }
        }
      }
      const fRoll = (seed >>> 16) % 7
      const frame = fRoll === 6 ? 5 : fRoll < 3 ? 3 : 4
      return { key: 'props/ridge-growth', frame, tone: 'dry' as const }
    }

    if (lip) {
      const grass = !dry && (seed >>> 11) % 3 === 0
      const width = ((grass ? 19 : 26) + (seed >>> 9) % (grass ? 18 : 28)) * scaleJitter
      const height = width * .65 * aspectJitter
      // 圖框以中心靠向坡外，依朝向讓出半格；轉角和狹路仍檢查整個圖框。
      const [dx, dy] = lip
      const offset = Math.ceil(width / 4 + height / 2) - 12 + (seed >>> 13) % 7
      const cx = at.x - (dx - dy) * offset, cy = at.y - (dx + dy) * offset / 2 + height * .36
      if (clearOfPaths(map, cx, cy, width, height)) {
        if (grass) {
          props.push({ x: cx, y: cy, width, height, dry, seed, key: 'props/bank-flora', frame: 3, tone: 'green' })
        } else if (dry) {
          props.push({ x: cx, y: cy, width, height, dry, seed, ...pickDryProp() })
        } else {
          props.push({ x: cx, y: cy, width, height, dry, seed, key: 'props/ridge-growth', frame: (seed >>> 16) % 3, tone: 'green' })
        }
      }
      continue
    }
    const cx = at.x + (seed >>> 13) % 37 - 18, cy = at.y + (seed >>> 7) % 21 - 10
    const width = (tree ? 94 + seed % 51 : 40 + (seed >>> 9) % 32 + Math.min(d, 5) * 5) * scaleJitter
    const height = (tree ? width : width * .68) * aspectJitter
    if (!clearOfPaths(map, cx, cy, width, height)) continue
    if (tree) {
      props.push({ x: cx, y: cy, width, height, dry, seed, key: 'props/' + species, frame: 0, tone: 'green' })
    } else if (dry) {
      props.push({ x: cx, y: cy, width, height, dry, seed, ...pickDryProp() })
    } else {
      props.push({ x: cx, y: cy, width, height, dry, seed, key: 'props/ridge-growth', frame: (seed >>> 16) % 3, tone: 'green' })
    }
  }
  const stone = image('terrain/strata')
  if (greenRim.length) paintRim(ctx, greenRim, stone, false)
  if (dryRim.length) paintRim(ctx, dryRim, stone, true)
  const canGrad = typeof ctx.createRadialGradient === 'function'
  ctx.save()
  ctx.shadowColor = '#1a120c78'
  ctx.shadowOffsetX = 4
  ctx.shadowOffsetY = 4
  ctx.shadowBlur = 6
  for (const { x, y, width, height, key, seed, frame, tone } of props.sort((a, b) => a.y - b.y)) {
    if (canGrad) {
      ctx.save()
      ctx.shadowColor = 'transparent'
      ctx.translate(x, y + 1)
      ctx.scale(1, .46)
      const rBed = width * .54
      const bed = ctx.createRadialGradient(0, 0, 1, 0, 0, rBed)
      bed.addColorStop(0, exteriorToneStyle[tone].bed)
      bed.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = bed
      ctx.fillRect(-rBed, -rBed, rBed * 2, rBed * 2)
      ctx.restore()
    }
    ctx.save()
    ctx.translate(x, y)
    if (seed & 1) ctx.scale(-1, 1)
    const raw = image(key)
    const isAtlas = key === 'props/ridge-growth' || key === 'props/bank-flora' || key === 'props/wastes-relics'
    const src = isAtlas ? harmonizedExteriorSprite(raw, tone) : raw
    if (isAtlas) {
      const sw = raw.width / 3, sh = raw.height / 2
      ctx.drawImage(src, frame % 3 * sw, frame >= 3 ? sh : 0, sw, sh, -width / 2, -height * .86, width, height)
    } else ctx.drawImage(src, -width / 2, -height * .86, width, height)
    ctx.restore()
  }
  ctx.restore()
}
