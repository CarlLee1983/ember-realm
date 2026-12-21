import Phaser from 'phaser'
import type { Snapshot } from '../core/game'
import { terrainAt, type GameMap, type Point, type Tile } from '../core/map'
import { blockFloors, terrainArt } from '../data/art'
import { foregroundCovers, groundBounds, hasMasonry, landmark, lightPool, masonry, obscuresActor, paintInteriors, paintLandscape, paintPit, paintPitDepth, portalWarning, roomAt, seaMarks, summitTree } from './map-decor'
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
import { dungeonFloor, dungeonWalls, dungeonWallTexture, fixtureSize, underground } from './dungeon-terrain'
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
  }

  updateView(scroll: Point) {
    this.stream?.update(scroll)
  }

  stats() {
    const stats = this.stream?.stats() ?? { chunks: 0, pending: 0, pixels: 0, created: 0, released: 0, peakBuildMs: 0 }
    let foreground = 0
    for (const part of this.sections) foreground += part.foregroundCount
    return { ...stats, foreground }
  }

  occlusion(snapshot: Snapshot) {
    const feet = [snapshot.player, ...snapshot.npcs, ...snapshot.monsters, ...snapshot.companions.filter(c => !c.pending)].map(project)
    for (const part of this.sections) part.occlusion(snapshot.timeMs, feet)
  }

  covers(world: Point, depth: number) {
    for (const part of this.sections) if (part.covers(world, depth)) return true
    return false
  }

  destroy() {
    this.stream?.destroy()
    this.paint?.destroy()
    for (const part of this.sections) part.destroy()
    this.sections.clear()
  }
}

class MapSection {
  private readonly ambient: Ambient

  /** 建築所在的格子，給點擊判定算遮擋。 */
  private readonly foreground: { image: Phaser.GameObjects.Image; tiles: Tile[] }[] = []
  private readonly attachments: { parent: Phaser.GameObjects.Image; child: Phaser.GameObjects.Image }[] = []

  get foregroundCount() { return this.foreground.length }

  occlusion(timeMs: number, feet: Point[]) {
    for (const { image } of this.foreground) {
      const alpha = feet.some(point => obscuresActor(image, point)) ? .25 : 1
      if (image.alpha !== alpha) image.setAlpha(alpha)
    }
    for (const { parent, child } of this.attachments) {
      if (child.alpha !== parent.alpha) child.setAlpha(parent.alpha)
    }
    this.ambient.update(timeMs, feet)
  }

  private pixel?: CanvasRenderingContext2D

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
    return this.foreground.some(({ image, tiles }) => foregroundCovers(image, tiles, world, depth,
      (x, y) => this.alphaAt(image.frame, x, y)))
  }

  private obstacle(image: Phaser.GameObjects.Image, tiles: Tile[]) {
    this.ambient.register(image)
    this.foreground.push({ image: this.track(image), tiles })
  }

  private readonly objects: Phaser.GameObjects.GameObject[] = []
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
      for (const p of map.portals) lightPool(ctx, p.at, 88, '#4ef6ff68')
      this.paintDetails(ctx, ground)
      this.drawBuildings([ctx], buildings)
      this.install(ctx.canvas, left, top, edge, edge)
    } else this.drawGround()
    this.drawPortals(section?.portals ?? map.portals)
  }

  destroy() {
    this.ambient.destroy()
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
    const { left, top, height, strips } = groundBounds(this.map)
    const tiles = staticGround(this.map, this.mapId)
    const halls = underground.has(this.mapId)
    const walls = dungeonWalls(this.map, this.mapId)
    const veins = planVeins(this.map, this.mapId)
    const marks = seaMarks(this.mapId)
    const ground = strips.map(({ offset, width, pixelWidth, pixelHeight }) => {
      const canvas = document.createElement('canvas')
      canvas.width = pixelWidth
      canvas.height = pixelHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('無法建立地面畫布')
      ctx.save()
      ctx.scale(pixelWidth / width, pixelHeight / height)
      ctx.translate(-offset, 0)
      paintLandscape(this.scene, ctx, this.map, this.mapId, left, top, () => this.paintTiles(ctx, tiles))
      ctx.translate(-left, -top)
      if (halls) dungeonFloor(ctx, this.map, this.mapId, walls, {
        bones: this.scene.textures.exists('props/dungeon-bones') ? this.image('props/dungeon-bones') : undefined,
      })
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
      paintInteriors(ctx, this.map, this.mapId)
      for (const mark of marks) {
        if (mark.key === 'sea-lamp') lightPool(ctx, mark, 110, '#ffb454ac')
      }
      this.paintDetails(ctx, tiles)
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
      return { ctx, offset, width }
    })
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
    const occupied = new Set<number>()
    for (const wall of walls) {
      if (wall.x >= 0 && wall.y >= 0) occupied.add(wall.y * this.map.width + wall.x)
      const foot = project(wall)
      const height = wall.height + TILE.height
      const wallImage = this.scene.add.image(foot.x,foot.y,dungeonWallTexture(this.scene,wall))
        .setDisplaySize(TILE.width,height).setOrigin(.5,1-16/height).setDepth(depthOf(wall))
      this.obstacle(wallImage,[wall])
      if (wall.prop) {
        const size = fixtureSize[wall.prop]
        const propImage = this.scene.add.image(foot.x, foot.y - wall.height, 'props/' + wall.prop)
          .setDisplaySize(size, size).setOrigin(.5, .84).setDepth(depthOf(wall) + .1)
        this.obstacle(propImage, [wall])
        this.attachments.push({ parent: wallImage, child: propImage })
      }
      if (wall.torch) {
        const side = wall.torch.x > wall.x ? 1 : -1
        if (halls && this.scene.textures.exists('props/wall-sconce')) {
          const sconce = this.scene.add.image(foot.x + side * 15, foot.y - Math.round(wall.height * .4), 'props/wall-sconce')
            .setDisplaySize(34, 34).setOrigin(.5, .78).setFlipX(side > 0).setDepth(depthOf(wall) + .1)
          this.obstacle(sconce, [wall])
          this.attachments.push({ parent: wallImage, child: sconce })
        } else {
          const fire = this.scene.add.image(foot.x+side*16,foot.y-13,'props/watch-fire')
            .setDisplaySize(29,29).setOrigin(.5,.84).setDepth(depthOf(wall)+.1)
          this.obstacle(fire,[wall])
          this.attachments.push({ parent: wallImage, child: fire })
        }
      }
    }
    this.drawBuildings(ground.map(({ ctx }) => ctx), buildings.filter(({ tile }) =>
      !occupied.has(tile.y * this.map.width + tile.x)))
    for (const { ctx, offset, width } of ground) {
      ctx.restore()
      this.install(ctx.canvas, left + offset, top, width, height)
    }
  }

  private install(canvas: HTMLCanvasElement, x: number, y: number, width: number, height: number) {
    // 靜態地面直接使用畫布，避免 CanvasTexture 另存整張 ImageData。
    const key = `ground-${groundCounter++}`
    const texture = this.scene.textures.create(key, canvas)
    if (!texture) throw new Error(`地面紋理鍵重複：${key}`)
    texture.add('__BASE', 0, 0, 0, canvas.width, canvas.height)
    this.groundTextures.push({ key, canvas })
    this.track(this.scene.add.image(x, y, key).setOrigin(0, 0).setDisplaySize(width, height).setDepth(-1))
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
    const pits: Tile[] = []
    for (const { tile, id, local, terrain } of tiles) {
      if (terrain === 'pit' && !aboveSea(id, tile)) pits.push(tile)
      if (terrain === 'water' && moored(id, local)) paintSkiff(ctx, tile, this.image('props/boat'))
    }
    if (!pits.length) return
    paintPitDepth(ctx, map, pits, this.image('terrain/strata'))
    const rock = this.image('terrain/cliff-0')
    for (const tile of pits) paintPit(ctx, map, tile, rock)
  }

  private drawBuildings(contexts: CanvasRenderingContext2D[], buildings: LandscapeSection['buildings']) {
    for (const { tile: { x, y }, local, id, size, owned } of buildings) {
      const terrain = terrainAt(this.map, { x, y })!
      const tree = terrain === 'cliff' ? summitTree(id, local, size) : undefined
      if (terrain === 'cliff' && !tree) continue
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
      const prop = path.startsWith('props/')
      if (wall && (!prop || (!room && size === 1 && (local.x + local.y) % 3))) continue
      // 棺槨斜向伸展，棺底中心在原畫約 72% 處。四角須落在同一塊石座上。
      const coffin = path === 'props/sarcophagus'
      const scale = coffin ? .74 : wall && !room ? .72 : 1
      const w = tree?.width ?? (display ? 94 : TILE.width * size * scale)
      const h = tree || size === 1 || path === 'props/tower' || path === 'props/beacon' ? w : w * .8
      const plinth = id === 'crypt' && terrain === 'ruin' && size > 1
      const footY = at.y - (tree?.rise ?? (wall && !display ? 26 : plinth ? 6 : 0))
      for (const ctx of contexts) {
        if (plinth) paintPlinth(ctx, footprint, this.image('terrain/stone-1'), id)
        if (['props/forge', 'props/lamp', 'props/sea-lamp', 'props/watch-fire', 'props/campsite', 'props/altar', 'props/anvil'].includes(path)) {
          lightPool(ctx, center, 85 + size * 25, id === 'crypt' ? '#88ffe499' : '#ff872289')
        } else if (path === 'props/ore') lightPool(ctx, center, 105, '#cc76f469')
        if (!wall || display) {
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
      if (owned) this.obstacle(this.scene.add.image(at.x, footY, path)
        .setDisplaySize(w, h).setOrigin(.5, coffin ? .72 : prop ? .84 : .75).setDepth(depthOf(center)), footprint)
    }
  }

  private drawPortals(portals: GameMap['portals']) {
    const isUnderground = underground.has(this.mapId)
    for (const portal of portals) {
      const warning = portalWarning(this.mapId, portal.to)
      const at = project(portal.at)
      const down = (this.mapId === 'dungeon' && portal.to === 'crypt') || (this.mapId === 'crypt' && portal.to === 'vault')
        || (this.mapId === 'mine' && portal.to === 'shaft') || (this.mapId === 'shaft' && portal.to === 'core')
      const glow = this.track(this.scene.add.graphics().setDepth(-0.5))
      if (isUnderground) {
        const tint = down ? 0xffa642 : 0x8cd0e8
        glow.fillStyle(tint, 0.22).fillPoints(diamond(at, 0.80), true)
        glow.fillStyle(down ? 0xffdf99 : 0xd4f4ff, 0.26).fillPoints(diamond(at, 0.44), true)
        glow.lineStyle(1, tint, 0.65).strokePoints(diamond(at, 0.78), true)
      } else {
        glow.fillStyle(warning ? 0xe75928 : 0x25cbd2, 0.38).fillPoints(diamond(at), true)
        glow.fillStyle(warning ? 0xffd477 : 0xb0ffff, 0.48).fillPoints(diamond(at, 0.45), true)
        glow.lineStyle(1, warning ? 0xff9a55 : 0x93fff6).strokePoints(diamond(at, .92), true)
      }
      // 並排的兩格保留各自光圈，共用一座門及一份地名。
      const adjacent = (dx: number) => this.map.portals.some(other =>
        other.to === portal.to && other.at.y === portal.at.y && other.at.x === portal.at.x + dx)
      if (adjacent(-1)) continue
      const gate = project({ x: portal.at.x + (adjacent(1) ? .5 : 0), y: portal.at.y })
      const city = this.world ? !!this.world.maps[regionAt(this.world, this.mapId, portal.at)].settlement : !!this.map.settlement
      const stairKey = down ? 'props/stairs-down' : 'props/stairs-up'
      const useStairs = isUnderground && this.scene.textures.exists(stairKey)
      const size = useStairs ? (down ? 104 : 92) : city ? 90 : 75
      this.obstacle(this.scene.add.image(gate.x, gate.y, useStairs ? stairKey : city ? 'props/gate' : 'props/portal')
        .setOrigin(.5, useStairs ? (down ? .78 : .80) : .86).setDisplaySize(size, size).setDepth(depthOf(portal.at) - .25), [])
      // 船塢南門下方是海面。讓警示從門外往下排，避開兩欄進場路線與左上同伴欄。
      const label = (warning ? '↑ ' : useStairs ? (down ? '↓ ' : '↑ ') : '→ ') + this.nameOfMap(portal.to) + (warning ? '　' + warning : '')
      this.track(
        this.scene.add
          .text(gate.x, gate.y + (warning ? TILE.height : -size * (useStairs ? .72 : .82)), label, {
            ...panelLayout.labelFont, color: warning ? '#ffba74' : useStairs ? (down ? '#ffdc9e' : '#b7e7f5') : textColors.levelUp, stroke: textColors.outline, strokeThickness: 3,
            ...(warning && { backgroundColor: '#311610e0', align: 'center', padding: { x: 6, y: 4 } }),
          })
          .setOrigin(.5, warning ? 0 : 1)
          .setDepth(panelDepth - 1),
      )
    }
  }
}
