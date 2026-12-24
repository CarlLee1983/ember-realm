import Phaser from 'phaser'
import type { Snapshot } from '../core/game'
import { terrainAt, type GameMap, type Point, type Tile } from '../core/map'
import { blockFloors, terrainArt } from '../data/art'
import { foregroundCovers, groundBounds, hasMasonry, landmark, lightPool, masonry, paintInteriors, paintLandscape, paintPit, paintPitDepth, portalWarning, propLight, roomAt, seaMarks, summitTree, deepStart } from './map-decor'
import { updateForeground, type ForegroundPiece } from './foreground'
import { moored, paintSkiff, paintWaterfront } from './waterfront'
import { aboveSea, coastMaps, paintWatercourses } from './watercourse'
import { paintEscarpments } from './escarpment'
import { paintSlopes } from './slopes'
import type { World } from '../core/world'
import { regionAt, spaceOf } from '../core/overland'
import { LandscapeLayout, paintExterior, staticBuildings, staticGround, type LandscapeSection } from './landscape-layout'
import { canvasContext, LandscapePaint } from './landscape-mix'
import { bleed, density, edge, LandscapeStream, pixels } from './landscape-stream'
import { hallCenters, paintPlinth, skylightTexture } from './hall-floor'
import { dungeonFloor, dungeonWalls, dungeonWallTexture, fixtureSize, glazeTint } from './dungeon-terrain'
import { drawBossArch, hasBossArch, paintBossArchLight } from './boss-arch'
import { drawVaultFixture, isVaultProp, paintVaultRoad } from './vault-look'
import { underground } from './floors'
import { groundPieces, shows } from './ground-pieces'
import { doorAt, doorDepth, leadsDown } from './portal-door'
import { CaveRocks, paintCaveGround, type CaveGround } from './cave'
import { caveBraziers, standOnCave, streamCaveGround } from './cave-layer'
import { caveFloors, isCave } from '../data/caves'
import { drawStairwell, stairwellLabelAt, stairwellOf, stairwells, type Stairwell } from './stairwell'
import { isOverlandRuinWall, paintOverlandRuinFoot, wastesRuinMask, wastesRuinProfile, wastesRuinTexture } from './overland-ruins'
import { drawEmbeddedSprite, fieldGroundDetailsKey, paintEntranceApron, paintFieldDetails, paintWastesDetails, paintWastesPitAccents, wastesRelicsKey } from './overland-details'
import { paintVein, planVeins } from './veins'
import { paintOutlook, paintTowerSigns } from './tower'
import { Ambient } from './ambient'
import { variantFor } from './art'
import { depthOf, project, TILE } from './iso'
import { panelDepth, panelLayout, textColors } from './theme'

type Vec = Phaser.Math.Vector2

/** 地面畫布紋理的流水號，換地圖時各自一個鍵。 */
let groundCounter = 0

export function diamond(center: Point, scale = 1): Vec[] {
  const halfW = (TILE.width / 2) * scale
  const halfH = (TILE.height / 2) * scale
  return [
    new Phaser.Math.Vector2(center.x, center.y - halfH),
    new Phaser.Math.Vector2(center.x + halfW, center.y),
    new Phaser.Math.Vector2(center.x, center.y + halfH),
    new Phaser.Math.Vector2(center.x - halfW, center.y),
  ]
}

/** 戶外同一物理空間共用一層。獨立副本與未合併地圖保留整張烘焙。 */
export class MapLayer {
  static readonly boundsFor = groundBounds
  private readonly sections = new Set<MapSection>()
  private readonly stream?: LandscapeStream
  private readonly paint?: LandscapePaint
  private readonly rocks?: CaveRocks

  constructor(scene: Phaser.Scene, map: GameMap, nameOfMap: (id: string) => string, mapId: string, world?: World) {
    if (world && spaceOf(world, mapId) === 'overland') {
      const layout = new LandscapeLayout(world, map)
      const paint = this.paint = new LandscapePaint(world, scene)
      this.stream = new LandscapeStream(chunk => {
        const part = new MapSection(scene, map, nameOfMap, mapId, world, layout.section(chunk), paint)
        this.sections.add(part)
        return () => {
          this.sections.delete(part)
          part.destroy()
        }
      })
    } else this.sections.add(new MapSection(scene, map, nameOfMap, mapId))
    if (isCave(mapId)) this.rocks = new CaveRocks(scene, mapId)
  }

  updateView(scroll: Point) {
    this.stream?.update(scroll)
    this.rocks?.update(scroll)
    for (const part of this.sections) part.updateView(scroll)
  }

  /** 立著、不透明的岩壁；角色走到後面畫輪廓。 */
  walls(): readonly Phaser.GameObjects.Image[] {
    return this.rocks?.occluders ?? []
  }

  stats() {
    const stats = this.stream?.stats() ?? { chunks: 0, pending: 0, pixels: 0, created: 0, released: 0, peakBuildMs: 0 }
    let foreground = 0
    for (const part of this.sections) foreground += part.foregroundCount
    return { ...stats, foreground, rock: { pixels: this.rocks?.pixels ?? 0, pending: this.rocks?.pending ?? 0 } }
  }

  occlusion(snapshot: Snapshot, scroll: Point) {
    const feet = [snapshot.player, ...snapshot.npcs, ...snapshot.monsters, ...snapshot.companions.filter(c => !c.pending)].map(project)
    for (const part of this.sections) part.occlusion(snapshot.timeMs, feet, scroll)
  }

  covers(world: Point, depth: number) {
    for (const part of this.sections) if (part.covers(world, depth)) return true
    return false
  }

  /** 鏡頭附近還有岩壁圖塊在解碼。 */
  get loadingRocks() { return (this.rocks?.pending ?? 0) > 0 }

  destroy() {
    this.rocks?.destroy()
    this.stream?.destroy()
    this.paint?.destroy()
    for (const part of this.sections) part.destroy()
    this.sections.clear()
  }
}

class MapSection {
  private readonly ambient: Ambient

  private readonly foreground: ForegroundPiece<Phaser.GameObjects.Image>[] = []

  get foregroundCount() { return this.foreground.length }

  updateView(scroll: Point) { this.caveGround?.update(scroll) }

  occlusion(timeMs: number, feet: Point[], scroll: Point) {
    updateForeground(this.foreground, feet, scroll)
    this.ambient.update(timeMs, feet)
  }

  private pixel?: CanvasRenderingContext2D

  /** 嵌牆樓口背後兩格的牆，門洞跟著它淡出。 */
  private readonly gateWalls = new Map<string, Phaser.GameObjects.Image>()

  // 前景都是未裁邊的 PNG 或牆面畫布。外層視窗建立的 PNG 無法通過 Phaser 的 instanceof 檢查。
  private alphaAt(frame: Phaser.Textures.Frame, x: number, y: number) {
    if (x < 0 || y < 0 || x >= frame.cutWidth || y >= frame.cutHeight) return 0
    const source = frame.source.image
    if (!source) return null
    if (!this.pixel) {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1
      const context = canvas.getContext('2d', { willReadFrequently: true })
      if (!context) return null
      this.pixel = context
    }
    this.pixel.clearRect(0, 0, 1, 1)
    this.pixel.drawImage(source, frame.cutX + x, frame.cutY + y, 1, 1, 0, 0, 1, 1)
    return this.pixel.getImageData(0, 0, 1, 1).data[3]
  }

  covers(world: Point, depth: number) {
    return this.foreground.some(({ image, tiles }) => image.visible && foregroundCovers(image, tiles, world, depth,
      (x, y) => this.alphaAt(image.frame, x, y)))
  }

  private obstacle(image: Phaser.GameObjects.Image, tiles: Tile[], { parent, lightKey }: { parent?: Phaser.GameObjects.Image; lightKey?: string } = {}) {
    this.ambient.register(image, lightKey)
    this.foreground.push({ image: this.track(image), tiles, parent })
  }

  private readonly objects: Phaser.GameObjects.GameObject[] = []
  private caveGround?: CaveGround

  private get cave() { return isCave(this.mapId) ? this.mapId : undefined }
  private readonly groundTextures: { key: string; canvas: HTMLCanvasElement }[] = []

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly map: GameMap,
    /** 切換點目標地圖的名稱。 */
    private readonly nameOfMap: (id: string) => string,
    private readonly mapId: string,
    private readonly world?: World,
    section?: LandscapeSection, paint?: LandscapePaint,
  ) {
    this.ambient = new Ambient(scene, map, mapId, !!section)
    if (section && world && paint) {
      const { chunk, ground, buildings, exterior, regions } = section
      const left = chunk.x - bleed, top = chunk.y - bleed
      const ctx = canvasContext(pixels)
      paint.paint(ctx, chunk, map)
      ctx.save()
      ctx.scale(density, density)
      ctx.translate(-left, -top)
      if (exterior.length) paintExterior(ctx, section, world, map, key => this.image(key))
      ctx.restore()
      paint.finish(ctx, exterior.length > 0)
      ctx.scale(density, density)
      ctx.translate(-left, -top)
      for (const cell of ground) {
        if (cell.owned) this.ambient.terrain(cell.tile, cell.terrain, cell.id, cell.city, cell.local)
      }
      this.paintTiles(ctx, ground, regions)
      for (const r of regions) {
        const at = project(r)
        ctx.save()
        ctx.translate(at.x, at.y)
        paintInteriors(ctx, world.maps[r.id], r.id, true)
        ctx.restore()
      }
      for (const p of map.portals) {
        const isDungeonGate = p.to === 'dungeon' || p.to === 'mine'
        lightPool(ctx, p.at, 88, isDungeonGate ? '#e8983c52' : '#4ef6ff68')
      }
      this.paintDetails(ctx, ground)
      this.drawBuildings([ctx], buildings)
      this.install(ctx.canvas, left, top, edge, edge)
    } else this.drawGround()
    this.drawPortals(section?.portals ?? map.portals)
  }

  destroy() {
    this.ambient.destroy()
    this.caveGround?.destroy()
    for (const object of this.objects) object.destroy()
    for (const { key, canvas } of this.groundTextures) {
      this.scene.textures.remove(key)
      // 這些畫布由地圖層建立，Phaser 只會縮小 CanvasPool 管理的畫布。
      canvas.width = canvas.height = 1
    }
    this.groundTextures.length = 0
  }

  private track<T extends Phaser.GameObjects.GameObject>(object: T): T {
    this.objects.push(object)
    return object
  }

  /** 依紋理寬度分段繪製，所有分段共用地圖原點，不會重新開始鋪紋理。 */
  private drawGround() {
    const { left, top, strips } = groundBounds(this.map)
    const tiles = staticGround(this.map, this.mapId)
    const { cave } = this
    const halls = underground.has(this.mapId) && !cave
    const walls = cave ? [] : dungeonWalls(this.map, this.mapId)
    const veins = planVeins(this.map, this.mapId)
    const marks = seaMarks(this.mapId)
    const pieces = groundPieces(this.map)
    // 大地圖直接畫進小塊，每塊只畫碰得到它的東西。
    const paint = ({ offset, offsetY, width, height, pixelWidth, pixelHeight, backdrop }: (typeof strips)[number] & Pick<(typeof pieces)[number], 'backdrop'>) => {
      const view = pieces.length ? { left: left + offset, top: top + offsetY, right: left + offset + width, bottom: top + offsetY + height } : undefined
      const seen = view ? tiles.filter(({ tile }) => shows(view, project(tile), 128)) : tiles
      const canvas = document.createElement('canvas')
      canvas.width = pixelWidth
      canvas.height = pixelHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('無法建立地面畫布')
      ctx.save()
      ctx.scale(pixelWidth / width, pixelHeight / height)
      ctx.translate(-offset, -offsetY)
      if (!cave) paintLandscape(this.scene, ctx, this.map, this.mapId, left, top, () => this.paintTiles(ctx, seen))
      ctx.translate(-left, -top)
      if (cave) paintCaveGround(this.scene, ctx, this.map, cave, view ?? { left, top, right: left + width, bottom: top + height })
      if (halls) dungeonFloor(ctx, this.map, this.mapId, walls, {
        bones: this.scene.textures.exists('props/dungeon-bones') ? this.image('props/dungeon-bones') : undefined,
      }, view)
      for (const wall of walls) {
        if (!halls) {
          const p = project(wall)
          const shade = ctx.createRadialGradient(p.x, p.y, 8, p.x, p.y, 48)
          shade.addColorStop(0, '#100c14c9')
          shade.addColorStop(1, '#100c1400')
          ctx.fillStyle = shade
          ctx.fillRect(p.x - 48, p.y - 48, 96, 96)
        }
        if (wall.prop === 'watch-fire' || wall.prop === 'lamp') lightPool(ctx, wall, 120, '#ff8a2b98')
      }
      if (!cave) paintInteriors(ctx, this.map, this.mapId)
      if (this.mapId === 'vault') paintVaultRoad(ctx, this.map, this.image('props/dungeon-masonry'))
      if (hasBossArch(this.mapId, this.map)) paintBossArchLight(ctx)
      for (const mark of marks) {
        if (mark.key === 'sea-lamp') lightPool(ctx, mark, 110, '#ffb454ac')
      }
      this.paintDetails(ctx, seen)
      if (this.mapId === 'tower') {
        paintTowerSigns(ctx)
        for (const at of [{ x: 15, y: 11 }, { x: 8, y: 19 }, { x: 22, y: 19 }, { x: 12, y: 26 }, { x: 19, y: 26 }]) {
          lightPool(ctx, at, 148, '#699bfc70')
        }
        paintOutlook(ctx, this.image('props/far-sail'))
      }
      for (const bed of veins) {
        paintVein(ctx, bed, this.image('props/ore'))
        if (bed.altar) paintPlinth(ctx, bed.tiles, this.image('terrain/stone-1'), this.mapId)
      }
      return { ctx, view, offset, offsetY, width, height, backdrop }
    }
    // 洞窟的地面隨鏡頭分塊繪製與釋放，其他地圖整張一次畫完。
    if (cave) this.caveGround = streamCaveGround(this.scene, this.map, area => paint(area).ctx)
    const ground = cave ? [] : (pieces.length ? pieces : strips).map(paint)
    for (const mark of marks) {
      const at = project(mark)
      this.obstacle(this.scene.add.image(at.x, at.y, 'props/' + mark.key)
        .setDisplaySize(mark.size, mark.size).setOrigin(.5, .84).setRotation(mark.tilt ?? 0).setDepth(depthOf(mark)), [])
    }
    for (const bed of veins) {
      if (!bed.altar) continue
      const at = project(bed.center)
      this.obstacle(this.scene.add.image(at.x, at.y - 6, 'props/altar')
        .setDisplaySize(98, 79).setOrigin(.5, .83).setDepth(depthOf(bed.center)), bed.tiles)
    }
    const buildings = staticBuildings(this.map,this.mapId)
    if (halls) {
      for (const center of hallCenters(this.map)) {
        const at = project(center)
        this.track(this.scene.add.image(at.x, at.y, skylightTexture(this.scene))
          .setOrigin(.375, .85).setDepth(depthOf(center) + .1))
      }
    }
    if (cave) for (const image of caveBraziers(this.scene, cave)) this.obstacle(image, [])
    const occupied = new Set<number>()
    for (const wall of walls) {
      if (wall.x >= 0 && wall.y >= 0) occupied.add(wall.y * this.map.width + wall.x)
      const foot = project(wall)
      const height = wall.height + TILE.height
      const wallImage = this.scene.add.image(foot.x,foot.y,dungeonWallTexture(this.scene,wall))
        .setDisplaySize(TILE.width,height).setOrigin(.5,1-16/height).setDepth(depthOf(wall))
      this.obstacle(wallImage,[wall])
      if (wall.gate) this.gateWalls.set(wall.x + ',' + wall.y, wallImage)
      if (wall.prop) {
        const size = fixtureSize[wall.prop]
        const propImage = this.scene.add.image(foot.x, foot.y - wall.height, 'props/' + wall.prop)
          .setDisplaySize(size, size).setOrigin(.5, .84).setDepth(depthOf(wall) + .1)
        this.obstacle(propImage, [wall], { parent: wallImage })
      }
      if (wall.torch) {
        const side = wall.torch.x > wall.x ? 1 : -1
        if (halls && this.scene.textures.exists('props/wall-sconce')) {
          const sconce = this.scene.add.image(foot.x + side * 15, foot.y - Math.round(wall.height * .4), 'props/wall-sconce')
            .setDisplaySize(34, 34).setOrigin(.5, .78).setFlipX(side > 0).setDepth(depthOf(wall) + .1)
          this.obstacle(sconce, [wall], { parent: wallImage })
        } else {
          const fire = this.scene.add.image(foot.x+side*16,foot.y-13,'props/watch-fire')
            .setDisplaySize(29,29).setOrigin(.5,.84).setDepth(depthOf(wall)+.1)
          this.obstacle(fire, [wall], { parent: wallImage })
        }
      }
    }
    if (hasBossArch(this.mapId, this.map)) {
      drawBossArch(this.scene, glazeTint(this.mapId), (image, tiles, parent) => this.obstacle(image, tiles, { parent }))
    }
    this.drawBuildings(ground.map(({ ctx }) => ctx), buildings.filter(({ tile }) =>
      !occupied.has(tile.y * this.map.width + tile.x) && !(cave && terrainAt(this.map, tile) === 'building')))
    for (const { ctx, offset, offsetY, width, height, backdrop } of ground) {
      ctx.restore()
      if (backdrop) this.install(ctx.canvas, left + backdrop.offset, top + backdrop.offsetY, backdrop.width, backdrop.height, -1.1)
      else this.install(ctx.canvas, left + offset, top + offsetY, width, height)
    }
  }

  private install(canvas: HTMLCanvasElement, x: number, y: number, width: number, height: number, depth = -1) {
    // 靜態地面直接使用畫布，避免 CanvasTexture 另存整張 ImageData。
    const key = `ground-${groundCounter++}`
    const texture = this.scene.textures.create(key, canvas)
    if (!texture) throw new Error(`地面紋理鍵重複：${key}`)
    texture.add('__BASE', 0, 0, 0, canvas.width, canvas.height)
    this.groundTextures.push({ key, canvas })
    this.track(this.scene.add.image(x, y, key).setOrigin(0, 0).setDisplaySize(width, height).setDepth(depth))
  }

  private image(key: string) {
    return this.scene.textures.get(key).getSourceImage() as HTMLImageElement
  }

  private paintTiles(ctx: CanvasRenderingContext2D, tiles: LandscapeSection['ground'], regions?: LandscapeSection['regions']) {
    ctx.save()
    const coast = coastMaps.has(this.mapId)
    for (const { tile, local, terrain, city } of tiles) {
      if (terrain === 'water') continue
      const source = this.image(variantFor(terrainArt[blockFloors[terrain] ?? terrain], local))
      const { x: cx, y: cy } = project(tile)
      // 道路和碎石疊印不同尺寸的地磚。水域及岩壁在整片地表完成後再畫。
      if (terrain === 'road' || terrain === 'rubble') {
        const strength = terrain === 'rubble' ? .12 : coast ? .62 : city ? .13 : .28
        for (const radius of [26, 34, 43]) {
          ctx.globalAlpha = strength / 2.5
          ctx.drawImage(source, cx - radius, cy - radius / 2, radius * 2, radius)
        }
      } else {
        ctx.globalAlpha = terrain === 'pit' ? .80 : terrain === 'vein' ? 1 : .11
        ctx.drawImage(source, cx - TILE.width / 2, cy - TILE.height / 2, TILE.width, TILE.height)
      }
    }
    ctx.restore()
    const image = (key: string) => this.image(key)
    if (regions) paintSlopes(ctx, this.map, tiles, image)
    paintWatercourses(ctx, this.map, tiles, image)
    paintEscarpments(ctx, this.map, tiles, image, regions)
    paintWaterfront(ctx, this.map, tiles, image)
  }

  private paintDetails(ctx: CanvasRenderingContext2D, tiles: LandscapeSection['ground']) {
    const { map } = this
    const maybeImage = (key: string) => this.scene.textures.exists(key) ? this.image(key) : undefined
    const groundDetails = maybeImage(fieldGroundDetailsKey)
    const wastesRelics = maybeImage(wastesRelicsKey)
    paintOverlandRuinFoot(ctx, map, tiles, wastesRelics)
    paintFieldDetails(ctx, map, tiles, deepStart, groundDetails)
    paintWastesDetails(ctx, map, tiles, wastesRelics)
    paintEntranceApron(ctx, map, map.portals, { fieldDetails: groundDetails, wastesRelics })
    const pits: Tile[] = []
    for (const { tile, id, local, terrain } of tiles) {
      if (terrain === 'pit' && !aboveSea(id, tile)) pits.push(tile)
      if (terrain === 'water' && moored(id, local)) paintSkiff(ctx, tile, this.image('props/boat'))
    }
    if (!pits.length) return
    paintPitDepth(ctx, map, pits, this.image('terrain/strata'))
    const rock = this.image('terrain/cliff-0')
    for (const tile of pits) paintPit(ctx, map, tile, rock)
    paintWastesPitAccents(ctx, map, tiles, wastesRelics)
  }

  private blendedTreeTexture(key: string, tone: 'meadow' | 'field' | 'summit'): string {
    const cacheKey = `${key}-tree-${tone}`
    if (this.scene.textures.exists(cacheKey)) return cacheKey
    if (typeof this.scene.textures.createCanvas !== 'function' || typeof HTMLImageElement === 'undefined') return key
    const src = this.image(key)
    if (!(src instanceof HTMLImageElement)) return key
    const w = src.width || 384, h = src.height || 384
    const surface = this.scene.textures.createCanvas(cacheKey, w, h)
    if (!surface) return key
    const ctx = surface.getContext()
    ctx.drawImage(src, 0, 0, w, h)

    // 1. 大氣色溫釉層：使樹冠色溫與所在草坡／深野／山丘一致
    ctx.save()
    ctx.globalCompositeOperation = 'source-atop'
    ctx.fillStyle = tone === 'summit'
      ? 'rgba(44, 54, 34, 0.28)'
      : tone === 'field'
        ? 'rgba(32, 46, 36, 0.24)'
        : 'rgba(96, 88, 40, 0.14)'
    ctx.fillRect(0, 0, w, h)

    // 2. 樹根泥苔覆底：壓深並染入泥苔色，消除亮褐裸根浮在草地上的感覺
    const rootShade = ctx.createLinearGradient(0, h * 0.72, 0, h * 0.90)
    rootShade.addColorStop(0, 'rgba(38, 42, 22, 0)')
    rootShade.addColorStop(1, 'rgba(38, 42, 22, 0.62)')
    ctx.fillStyle = rootShade
    ctx.fillRect(0, h * 0.72, w, h * 0.28)
    ctx.restore()

    // 3. 根尖微羽化淡出，讓最底端根尖自然溶入苔草
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    const rootFade = ctx.createLinearGradient(0, h * 0.80, 0, h * 0.93)
    rootFade.addColorStop(0, 'rgba(0,0,0,0)')
    rootFade.addColorStop(1, 'rgba(0,0,0,0.68)')
    ctx.fillStyle = rootFade
    ctx.fillRect(0, h * 0.80, w, h * 0.20)
    ctx.restore()

    surface.refresh()
    return cacheKey
  }

  private drawBuildings(contexts: CanvasRenderingContext2D[], buildings: LandscapeSection['buildings']) {
    for (const { tile: { x, y }, local, id, size, owned } of buildings) {
      const terrain = terrainAt(this.map, { x, y })!
      const tree = terrain === 'cliff' ? summitTree(id, local, size) : undefined
      if (terrain === 'cliff' && !tree) continue
      if (isOverlandRuinWall(id, terrain)) {
        const hasRelics = this.scene.textures.exists(wastesRelicsKey)
        const relicTex = hasRelics ? this.scene.textures.get(wastesRelicsKey) : undefined
        for (let j = y; j < y + size; j++) {
          for (let i = x; i < x + size; i++) {
            const tile = { x: i, y: j }
            const localTile = { x: local.x + (i - x), y: local.y + (j - y) }
            const mask = wastesRuinMask(this.map, tile)
            const profile = wastesRuinProfile(localTile, mask)
            if (owned) {
              const foot = project(tile)
              const texKey = wastesRuinTexture(this.scene, mask, profile.height, profile.variant)
              const totalH = profile.height + TILE.height
              const wallImg = this.scene.add.image(foot.x, foot.y, texKey)
                .setDisplaySize(TILE.width, totalH)
                .setOrigin(.5, 1 - 16 / totalH)
                .setDepth(depthOf(tile))
              this.obstacle(wallImg, [tile])
              // 偶爾在孤立殘墩或端點牆頂疊出風化玄武岩或鏽鐵件，跟著牆體同步淡出
              if (relicTex && profile.relicCell !== undefined) {
                const frameName = `relic-${profile.relicCell}`
                if (!relicTex.has(frameName)) {
                  const src = this.image(wastesRelicsKey)
                  const sw = (src.width || 1536) / 3, sh = (src.height || 768) / 2
                  relicTex.add(frameName, 0, (profile.relicCell % 3) * sw, Math.floor(profile.relicCell / 3) * sh, sw, sh)
                }
                const capImg = this.scene.add.image(foot.x, foot.y - profile.height + 6, wastesRelicsKey, frameName)
                  .setDisplaySize(32, 24)
                  .setOrigin(.5, .74)
                  .setFlipX((localTile.x + localTile.y) % 2 === 1)
                  .setTint(0xd8bf9f)
                  .setAlpha(0.92)
                  .setDepth(depthOf(tile) + .05)
                this.obstacle(capImg, [tile], { parent: wallImg })
              }
            }
          }
        }
        continue
      }
      const wall = hasMasonry(id, local, terrain)
      const room = roomAt(id, local)
      const display = room && local.y === room.y && (local.x === room.x + 2 || local.x === room.right - 2)
      const footprint: Tile[] = []
      for (let j = y; j < y + size; j++) {
        for (let i = x; i < x + size; i++) {
          const tile = { x: i, y: j }
          footprint.push(tile)
          if (!owned || !wall || display) continue
          const foot = project(tile)
          this.obstacle(this.scene.add.image(foot.x, foot.y, masonry(this.scene, id))
            .setDisplaySize(TILE.width, TILE.height * 2).setOrigin(.5, .75).setDepth(depthOf(tile)), [tile])
        }
      }
      const center = { x: x + (size - 1) / 2, y: y + (size - 1) / 2 }
      const at = project(center)
      const native = variantFor(terrainArt[terrain], local)
      const path = tree?.path ?? landmark(id, local, size, native)
      // 封印地庫的庫房物件自己擺放與染色。
      if (id === 'vault' && terrain === 'ruin' && isVaultProp(path)) {
        if (owned) {
          drawVaultFixture(this.scene, contexts, { x, y }, size, path,
            (image, tiles, lightKey) => this.obstacle(image, tiles, { lightKey }))
        }
        continue
      }
      if (this.cave) {
        if (owned) {
          const { shadow, image } = standOnCave(this.scene, this.cave, path, center, size)
          this.track(shadow)
          this.obstacle(image, footprint)
        }
        continue
      }
      const prop = path.startsWith('props/')
      if (wall && (!prop || (!room && size === 1 && (local.x + local.y) % 3))) continue
      // 棺槨斜向伸展，棺底中心在原畫約 72% 處。四角須落在同一塊石座上。
      const coffin = path === 'props/sarcophagus'
      const scale = coffin ? .74 : wall && !room ? .72 : 1
      const w = tree?.width ?? (display ? 94 : TILE.width * size * scale)
      const h = tree || size === 1 || path === 'props/tower' || path === 'props/beacon' ? w : w * .8
      const plinth = id === 'crypt' && terrain === 'ruin' && size > 1
      const footY = at.y - (tree?.rise ?? (wall && !display ? 26 : plinth ? 6 : 0))
      const isOverlandTree = (id === 'field' || id === 'highlands') && ['props/ash-tree', 'props/oak-tree', 'props/pine', 'props/dead-pine'].includes(path)
      const isFieldPoi = id === 'field' && ['props/tent', 'props/campsite', 'props/tower', 'props/watch-fire'].includes(path)
      const isDeepTree = id === 'field' && local.y >= deepStart
      const treeTone: 'meadow' | 'field' | 'summit' = tree ? 'summit' : isDeepTree ? 'field' : 'meadow'
      const groundDetails = (isOverlandTree || isFieldPoi) && this.scene.textures.exists(fieldGroundDetailsKey) ? this.image(fieldGroundDetailsKey) : undefined
      for (const ctx of contexts) {
        if (plinth) paintPlinth(ctx, footprint, this.image('terrain/stone-1'), id)
        propLight(ctx, id, path, center, size)
        if (!wall || display) {
          if (isFieldPoi) {
            // 據點壓實土座＋左上 → 右下斜向投射影，讓帳篷／哨塔／營火像長在營地上
            ctx.save()
            ctx.translate(at.x + w * 0.14, footY + w * 0.05)
            ctx.scale(1, .40)
            const rCast = w * .56
            const cast = ctx.createRadialGradient(0, 0, 2, 0, 0, rCast)
            cast.addColorStop(0, 'rgba(18, 14, 10, 0.54)')
            cast.addColorStop(.60, 'rgba(20, 16, 11, 0.22)')
            cast.addColorStop(1, 'rgba(0,0,0,0)')
            ctx.fillStyle = cast
            ctx.fillRect(-rCast, -rCast, rCast * 2, rCast * 2)
            ctx.restore()
            ctx.save()
            ctx.translate(at.x, footY + 2)
            ctx.scale(1, .46)
            const rPad = w * .50
            const pad = ctx.createRadialGradient(0, 0, 2, 0, 0, rPad)
            pad.addColorStop(0, 'rgba(116, 94, 58, 0.58)')
            pad.addColorStop(.65, 'rgba(92, 74, 46, 0.30)')
            pad.addColorStop(1, 'rgba(0,0,0,0)')
            ctx.fillStyle = pad
            ctx.fillRect(-rPad, -rPad, rPad * 2, rPad * 2)
            ctx.restore()
            if (groundDetails && (path === 'props/tent' || path === 'props/tower')) {
              const pBiome = isDeepTree ? 'field' : 'meadow'
              drawEmbeddedSprite(ctx, groundDetails, 1, at.x - w * 0.26, footY + 4, {
                width: Math.max(22, w * 0.22), height: Math.max(16, w * 0.16), biome: pBiome, flip: true, alpha: 0.78, anchorY: 0.82, seed: local.x * 7 + local.y,
              })
            }
          } else if (isOverlandTree) {
            // 1. 左上 → 右下斜向樹蔭投影
            ctx.save()
            ctx.translate(at.x + w * 0.18, footY + w * 0.06)
            ctx.scale(1, .38)
            const rCast = w * .58
            const cast = ctx.createRadialGradient(0, 0, 2, 0, 0, rCast)
            cast.addColorStop(0, treeTone === 'meadow' ? 'rgba(20, 16, 10, 0.46)' : 'rgba(10, 14, 10, 0.56)')
            cast.addColorStop(.55, treeTone === 'meadow' ? 'rgba(24, 18, 12, 0.18)' : 'rgba(12, 16, 12, 0.24)')
            cast.addColorStop(1, 'rgba(0,0,0,0)')
            ctx.fillStyle = cast
            ctx.fillRect(-rCast, -rCast, rCast * 2, rCast * 2)
            ctx.restore()
            // 2. 樹根草苔土床，消除樹幹與草地／山頭間的硬切邊
            ctx.save()
            ctx.translate(at.x, footY + 2)
            ctx.scale(1, .44)
            const rBed = w * .40
            const bed = ctx.createRadialGradient(0, 0, 1, 0, 0, rBed)
            bed.addColorStop(0, treeTone === 'meadow' ? 'rgba(72, 66, 36, 0.56)' : 'rgba(34, 38, 24, 0.64)')
            bed.addColorStop(1, 'rgba(0,0,0,0)')
            ctx.fillStyle = bed
            ctx.fillRect(-rBed, -rBed, rBed * 2, rBed * 2)
            ctx.restore()
            // 3. 樹根左右兩側嵌入低對比苔草／蕨叢，包住裸露根尖
            if (groundDetails) {
              const tSeed = Math.abs(Math.imul(local.x + 23, 73856093) ^ Math.imul(local.y + 37, 19349663)) >>> 4
              const brushCell = treeTone === 'meadow' ? 0 : 4
              const embedBiome = treeTone === 'meadow' ? 'meadow' : 'field'
              drawEmbeddedSprite(ctx, groundDetails, brushCell, at.x - w * 0.14, footY + 2, {
                width: Math.max(22, w * 0.28), height: Math.max(16, w * 0.20), biome: embedBiome, flip: (tSeed & 1) === 1, alpha: 0.74, anchorY: 0.80, seed: tSeed,
              })
              if (tSeed % 2 === 0 || tree) {
                drawEmbeddedSprite(ctx, groundDetails, tSeed % 3 === 0 ? 1 : brushCell, at.x + w * 0.15, footY + 4, {
                  width: Math.max(20, w * 0.24), height: Math.max(15, w * 0.18), biome: embedBiome, flip: (tSeed & 2) === 0, alpha: 0.72, anchorY: 0.80, seed: tSeed + 7,
                })
              }
            }
          } else {
            ctx.save()
            ctx.translate(at.x, footY + 1)
            ctx.scale(1, .4)
            const radius = w * .57
            const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius)
            shadow.addColorStop(0, '#180d09a6')
            shadow.addColorStop(.52, '#1a110e66')
            shadow.addColorStop(1, '#1a110e00')
            ctx.fillStyle = shadow
            ctx.fillRect(-radius, -radius, radius * 2, radius * 2)
            ctx.restore()
          }
        }
      }
      if (owned) {
        const treeSeed = Math.abs(Math.imul(local.x + 19, 73856093) ^ Math.imul(local.y + 43, 19349663)) >>> 5
        const isFieldTree = id === 'field' && isOverlandTree
        const scaleVar = isFieldTree ? 0.90 + (treeSeed % 23) / 100 : 1
        const jitterX = isFieldTree ? (treeSeed % 9) - 4 : 0
        const jitterY = isFieldTree ? ((treeSeed >>> 4) % 5) - 2 : 0
        const spriteKey = isOverlandTree ? this.blendedTreeTexture(path, treeTone) : path
        const img = this.scene.add.image(at.x + jitterX, footY + jitterY, spriteKey)
          .setDisplaySize(w * scaleVar, h * scaleVar)
          .setOrigin(.5, coffin ? .72 : prop ? .84 : .75)
          .setDepth(depthOf(center))
        if (isOverlandTree) {
          img.setFlipX((treeSeed & 1) === 1)
          // 僅疊加極細微 ±3% 個體色差，大氣色溫由 blendedTreeTexture 統一處理
          if (treeSeed % 3 === 0) img.setTint(0xf4f2eb)
          else if (treeSeed % 3 === 1) img.setTint(0xecf0e8)
        }
        this.obstacle(img, footprint)
      }
    }
  }

  private blendedEntranceTexture(key: string, isMine: boolean): string {
    const cacheKey = `${key}-blended`
    if (this.scene.textures.exists(cacheKey)) return cacheKey
    if (typeof this.scene.textures.createCanvas !== 'function' || typeof HTMLImageElement === 'undefined') return key
    const src = this.image(key)
    if (!(src instanceof HTMLImageElement)) return key
    const w = src.width || 384, h = src.height || 384
    const surface = this.scene.textures.createCanvas(cacheKey, w, h)
    if (!surface) return key
    const ctx = surface.getContext()
    ctx.drawImage(src, 0, 0, w, h)
    // 暖荒原褐灰 / 草苔色溫釉層，消除冷黑玄武岩與地面的色差
    ctx.save()
    ctx.globalCompositeOperation = 'source-atop'
    ctx.fillStyle = isMine ? 'rgba(128, 88, 52, 0.34)' : 'rgba(88, 84, 42, 0.16)'
    ctx.fillRect(0, 0, w, h)
    ctx.restore()
    // 底部柔和弧形羽化，消除坑口岩堆底緣硬切感
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    const startY = h * (isMine ? 0.80 : 0.83)
    const g = ctx.createLinearGradient(0, startY, 0, h * 0.96)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, isMine ? 'rgba(0,0,0,0.68)' : 'rgba(0,0,0,0.58)')
    ctx.fillStyle = g
    ctx.fillRect(0, startY, w, h - startY)
    ctx.restore()
    surface.refresh()
    return cacheKey
  }

  private drawStairwells(sites: readonly Stairwell[]) {
    const style = this.cave ? { tint: caveFloors[this.cave].tint, cave: true } : { tint: glazeTint(this.mapId) }
    for (const site of sites) {
      // 貼地的切片不登記成前景：角色站在旁邊時不淡出。
      drawStairwell(this.scene, site, style, (image, wall) => {
        if (wall) this.obstacle(image, [wall], { parent: this.gateWalls.get(wall.x + ',' + wall.y) })
        else this.track(image)
      })
      const down = site.kind === 'down', at = stairwellLabelAt(site.at)
      this.track(this.scene.add
        .text(at.x, at.y, (down ? '↓ ' : '↑ ') + this.nameOfMap(site.to), {
          ...panelLayout.labelFont, color: down ? '#ffdc9e' : '#b7e7f5', stroke: textColors.outline, strokeThickness: 3,
        })
        .setOrigin(.5, 1)
        .setDepth(panelDepth - 1))
    }
  }

  private drawPortals(portals: GameMap['portals']) {
    const isUnderground = underground.has(this.mapId)
    const sites = stairwells(this.map, this.mapId)
    this.drawStairwells(sites)
    for (const portal of portals) {
      const warning = portalWarning(this.mapId, portal.to)
      const at = project(portal.at)
      const down = leadsDown(this.mapId, portal)
      const city = this.world ? !!this.world.maps[regionAt(this.world, this.mapId, portal.at)].settlement : !!this.map.settlement
      const isDungeonEntrance = !city && !isUnderground && portal.to === 'dungeon' && this.scene.textures.exists('props/dungeon-entrance')
      const isMineEntrance = !city && !isUnderground && portal.to === 'mine' && this.scene.textures.exists('props/mine-entrance')
      const useWildEntrance = isDungeonEntrance || isMineEntrance
      // 石階本身就標出切換點，地名另在 drawStairwells 放。
      if (stairwellOf(sites, portal)) continue
      const glow = this.track(this.scene.add.graphics().setDepth(-0.5))
      if (isUnderground) {
        const tint = down ? 0xffa642 : 0x8cd0e8
        glow.fillStyle(tint, 0.22).fillPoints(diamond(at, 0.80), true)
        glow.fillStyle(down ? 0xffdf99 : 0xd4f4ff, 0.26).fillPoints(diamond(at, 0.44), true)
        glow.lineStyle(1, tint, 0.65).strokePoints(diamond(at, 0.78), true)
      } else if (useWildEntrance) {
        // 野外／荒原入口完全移除幾何菱形框線，改由地面土裙與柔和暖光自然引導
      } else if (city && (portal.to === 'dungeon' || portal.to === 'mine')) {
        // 據點城門使用收斂暖金光紋，消除刺眼青藍衝突
        const tint = 0xe2a856
        glow.fillStyle(tint, 0.24).fillPoints(diamond(at, 0.82), true)
        glow.fillStyle(0xffe0aa, 0.28).fillPoints(diamond(at, 0.42), true)
        glow.lineStyle(1, tint, 0.52).strokePoints(diamond(at, 0.80), true)
      } else {
        glow.fillStyle(warning ? 0xe75928 : 0x25cbd2, 0.38).fillPoints(diamond(at), true)
        glow.fillStyle(warning ? 0xffd477 : 0xb0ffff, 0.48).fillPoints(diamond(at, 0.45), true)
        glow.lineStyle(1, warning ? 0xff9a55 : 0x93fff6).strokePoints(diamond(at, .92), true)
      }
      // 並排的格子保留各自光圈。
      const door = doorAt(this.map.portals, portal)
      if (!door) continue
      const gate = project(door)
      const stairKey = down ? 'props/stairs-down' : 'props/stairs-up'
      const useStairs = isUnderground && this.scene.textures.exists(stairKey)
      const basePropKey = useStairs ? stairKey : isDungeonEntrance ? 'props/dungeon-entrance' : isMineEntrance ? 'props/mine-entrance' : city ? 'props/gate' : 'props/portal'
      const propKey = useWildEntrance ? this.blendedEntranceTexture(basePropKey, isMineEntrance) : basePropKey
      const size = useStairs ? (down ? 104 : 92) : useWildEntrance ? 108 : city ? 90 : 75
      const originY = useStairs ? (down ? .78 : .80) : useWildEntrance ? .84 : .86
      const portalImg = this.scene.add.image(gate.x, gate.y, propKey)
        .setOrigin(.5, originY).setDisplaySize(size, size).setDepth(doorDepth(portal, door, useStairs))
      this.obstacle(portalImg, [])
      // 船塢南門下方是海面。讓警示從門外往下排，避開兩欄進場路線與左上同伴欄。
      const label = (warning ? '↑ ' : useStairs ? (down ? '↓ ' : '↑ ') : '→ ') + this.nameOfMap(portal.to) + (warning ? '　' + warning : '')
      this.track(
        this.scene.add
          .text(gate.x, gate.y + (warning ? TILE.height : -size * (useStairs ? .76 : useWildEntrance ? .66 : .82)), label, {
            ...panelLayout.labelFont, color: warning ? '#ffba74' : useStairs ? (down ? '#ffdc9e' : '#b7e7f5') : useWildEntrance ? '#ffe0a8' : textColors.levelUp, stroke: textColors.outline, strokeThickness: 3,
            ...(warning && { backgroundColor: '#311610e0', align: 'center', padding: { x: 6, y: 4 } }),
          })
          .setOrigin(.5, warning ? 0 : 1)
          .setDepth(panelDepth - 1),
      )
    }
  }
}
