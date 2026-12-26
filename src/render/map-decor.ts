import type Phaser from 'phaser'
import { coastMaps } from './watercourse'
import { beaconLamps } from './tower'
import { trainingZones } from '../data/zones'
import { terrainAt, type GameMap, type Point, type Tile } from '../core/map'
import { blockFloors } from '../data/art'
import { BUILDING_HEIGHT, buildingCovers, PANEL_HEIGHT, project, TILE } from './iso'
import { floorTheme, underground } from './floors'
import { stairwellOf, stairwells } from './stairwell'

const scenery: Record<string, readonly string[]> = {
  town: ['inn', 'ash-tree', 'stall', 'ash-tree', 'forge', 'lamp', 'town-sign'],
  ferry: ['boathouse', 'willow', 'ferry-cargo', 'lamp'],
  keep: ['tower', 'watch-fire', 'shrine', 'lamp'],
  meadow: ['ash-tree', 'campsite', 'town-sign'],
  field: ['ash-tree', 'oak-tree', 'willow', 'shrine'],
  highlands: ['pine', 'canyon-rock', 'pine', 'ash-tree'],
  crypt: ['pillar', 'stone-wall', 'shrine'],
  vault: ['ore', 'watch-fire', 'statue', 'pillar'],
  dungeon: ['stone-wall', 'watch-fire', 'pillar'],
  wastes: ['willow', 'campsite'],
  mine: ['minecart', 'ore', 'lamp'],
  shaft: ['minecart', 'ore', 'lamp'],
  core: ['ore', 'forge', 'watch-fire', 'anvil'],
  marsh: ['willow', 'boat', 'shrine'],
  canyon: ['canyon-rock', 'watch-fire', 'campsite'],
  temple: ['shrine', 'ore', 'watch-fire'],
  port: ['far-sail', 'boat'],
  shoal: ['boat', 'far-sail'],
  dock: ['far-sail', 'boat'],
  sluice: ['boat', 'boat'],
  tower: ['boat'],
}

/** 水面上的導引物只參與前景淡出，不把航道或可看穿的水格算成牆。 */
export function seaMarks(id: string): readonly (Tile & { key: string, size: number, tilt?: number })[] {
  if (id === 'tower-top') return beaconLamps
  if (id === 'port') return [
    { x: 9, y: 1, key: 'sea-lamp', size: 63 },
    { x: 14, y: 1, key: 'sea-lamp', size: 63 },
    { x: 14, y: 22, key: 'pennant', size: 82 },
  ]
  if (id === 'shoal') return [
    { x: 10, y: 13, key: 'salt-post', size: 46 },
    { x: 12, y: 21, key: 'pennant', size: 74 },
    { x: 9, y: 36, key: 'pennant', size: 82 },
  ]
  return []
}

export function portalWarning(from: string, to: string) {
  if (from === 'dock' && to === 'sluice') return '危險區\n死亡扣經驗、掉裝風險加倍\n休閒模式不掉裝'
}

export function decorImages(): readonly [string,string][] {
  const props = new Set([
    ...Object.values(scenery).flat(), ...shops.map(shop => shop.display),
    'sea-lamp', 'pennant', 'salt-post', 'chart', 'beacon', 'ballista', 'anchor', 'hull', 'floodgate',
    'portal', 'gate', 'well', 'forge-dead', 'cold-anvil', 'cinder-heap', 'water-reeds', 'bank-flora', 'ridge-growth', 'mooring', 'bell', 'tent', 'sarcophagus',
    'dungeon-masonry', 'dungeon-cap', 'stairs-down', 'stairs-up', 'stairwell-down', 'stairwell-up', 'stairwell-down-cave', 'stairwell-up-cave', 'iron-grate', 'wall-sconce', 'dungeon-bones', 'boss-arch', 'gate-frame',
    'field-ground-details', 'oak-tree', 'dead-pine', 'wastes-ruin-masonry', 'wastes-relics', 'dungeon-entrance', 'mine-entrance',
  ])
  const keys = [...Object.keys(scenery).map(id => 'maps/' + id), ...Array.from(props, id => 'props/' + id)]
  return keys.map(key => [key, `${import.meta.env.BASE_URL}detail/${key}.png`])
}

export function preloadMapDecor(scene: Phaser.Scene, image: (key: string, url: string) => void = scene.load.image.bind(scene.load)) {
  for (const [key,url] of decorImages()) image(key,url)
}

/** 只合併同地形且完全被擋的方陣，點擊遮擋仍由原本的單格輪廓決定。 */
export function planLandmarks(map: GameMap) {
  const result: (Tile & { size: number })[] = []
  const used = new Set<number>()
  for (const [y, row] of map.terrain.entries()) {
    for (const [x, terrain] of row.entries()) {
      if (!blockFloors[terrain] || used.has(y * map.width + x)) continue
      let size = 1
      expand: for (let n = 2; n <= 3; n++) {
        for (let j = y; j < y + n; j++) {
          for (let i = x; i < x + n; i++) {
            if (terrainAt(map, { x: i, y: j }) !== terrain || used.has(j * map.width + i)) break expand
          }
        }
        size = n
      }
      for (let j = y; j < y + size; j++) {
        for (let i = x; i < x + size; i++) used.add(j * map.width + i)
      }
      result.push({ x, y, size })
    }
  }
  return result
}

export const deepStart = trainingZones.find(zone => zone.id === 'deep-field')!.maps[0].rect!.y

function biome(id: string, y: number) {
  return id === 'field' && y < deepStart ? 'meadow' : id
}

/** 樹根落在寬岩台內。獨立石柱和窄稜保留裸岩，讓人能看清坡腳。 */
export function summitTree(id: string, tile: Tile, size: number) {
  if (size !== 3 || (id !== 'field' && id !== 'highlands')) return
  const seed = Math.abs(Math.imul(tile.x + 13, 73856093) ^ Math.imul(tile.y + 71, 19349663)) >>> 9
  if (seed % 10 >= (id === 'field' ? 6 : 5)) return
  return {
    path: id === 'field'
      ? (seed % 4 === 0 ? 'props/oak-tree' : seed % 4 === 1 ? 'props/dead-pine' : seed % 4 === 2 ? 'props/ash-tree' : 'props/pine')
      : 'props/pine',
    width: 68 + (seed >>> 5) % 40,
    rise: 19 + (seed >>> 2) % 9,
  }
}

/** 封印地庫各庫房的範圍（左、上、右、下，格局見 `src/data/vault-map.ts`）與認路物件。 */
const vaultMarks = [
  [2, 2, 15, 15, 'pillar'], [5, 22, 12, 29, 'watch-fire'], [55, 38, 67, 49, 'sarcophagus'], [54, 8, 67, 19, 'bell'],
  [32, 50, 44, 62, 'ore'], [30, 27, 43, 39, 'shrine'], [28, 4, 40, 15, 'weapon-rack'], [5, 53, 17, 65, 'statue'], [5, 36, 16, 45, 'forge'],
] as const
export type VaultProp = `props/${(typeof vaultMarks)[number][4]}`

/** 沉鐘墓廊各廳室的範圍（左、上、右、下，格局見 `src/data/crypt-map.ts`）與認路物件，走道相連的兩間不重樣。 */
const cryptMarks = [
  [3, 5, 13, 12, 'lamp'], [28, 5, 35, 12, 'sarcophagus'], [52, 6, 59, 13, 'shrine'], [5, 25, 12, 32, 'pillar'],
  [26, 24, 33, 31, 'statue'], [44, 26, 51, 33, 'sarcophagus'], [5, 45, 12, 52, 'shrine'], [25, 44, 32, 51, 'pillar'],
  [78, 18, 88, 28, 'weapon-rack'], [59, 33, 69, 43, 'statue'], [79, 42, 89, 52, 'watch-fire'], [60, 54, 70, 64, 'sarcophagus'],
  [37, 63, 47, 73, 'ore'], [13, 80, 23, 90, 'statue'], [41, 80, 51, 90, 'shrine'], [74, 74, 88, 88, 'bell'],
] as const

export function landmark(id: string, tile: Tile, size: number, native: string) {
  const region = biome(id, tile.y)
  const props = scenery[region]
  const seed = Math.abs(Math.imul(tile.x + 1, 73856093) ^ Math.imul(tile.y + 1, 19349663)) >>> 9
  const room = roomAt(id, tile)
  if (room) {
    const corner = (tile.x === room.x || tile.x === room.right) && (tile.y === room.y || tile.y === room.bottom)
    if (tile.y === room.y && tile.x === room.x + 2) return 'props/' + room.display
    if (corner) return 'props/lamp'
    if (tile.y === room.y && tile.x === room.right - 2) {
      return 'props/' + { smith: 'forge', bakery: 'stall', shipyard: 'boat', warehouse: 'net-rack', armory: 'statue', chapel: 'pillar' }[room.kind]
    }
    return 'terrain/ruin-0'
  }
  // 廢爐鍛坊的廢牆格就是認路地標（下樓口大廳的大爐佔 3×3），實牆裡不擺陳設。
  if (id === 'foundry' && native.startsWith('terrain/ruin')) return size === 3 ? 'props/forge-dead' : ['props/cold-anvil', 'props/cinder-heap'][seed % 2]
  if (id === 'tower') {
    if (size === 2) return 'props/pillar'
    if (tile.y === 29 || tile.y === 34) return 'props/watch-fire'
    return ['props/pillar', 'props/stone-wall', 'props/watch-fire'][seed % 3]
  }
  if (id === 'tower-top') {
    if (size === 2) return 'props/pillar'
    if (tile.y === 33 || tile.y === 34) return tile.x === 16 || tile.x === 22 ? 'props/pillar' : 'props/watch-fire'
    return 'props/stone-wall'
  }
  if (id.startsWith('tower-')) {
    if (native.startsWith('terrain/ruin')) return ['props/pillar', 'props/watch-fire', 'props/shrine', 'props/stone-wall'][seed % 4]
    return native
  }
  if (id === 'sluice') {
    if (!native.startsWith('terrain/ruin')) return native
    if (size === 3) return 'props/floodgate'
    if (size === 2) return tile.y >= 67 ? 'props/bell' : tile.y >= 46 ? 'props/pillar' : 'props/stone-wall'
    return seed % 2 ? 'props/sea-lamp' : 'props/watch-fire'
  }
  if (id === 'cistern') {
    if (native.startsWith('terrain/ruin')) {
      if (tile.x >= 48 && tile.x <= 61 && tile.y >= 2 && tile.y <= 15) return 'props/pillar'
      if (tile.x >= 51 && tile.x <= 58 && tile.y >= 22 && tile.y <= 29) return 'props/watch-fire'
      return ['props/pillar', 'props/bell', 'props/shrine', 'props/statue'][seed % 4]
    }
    return native
  }
  if (id === 'dock') {
    if (size === 3) {
      if (tile.x === 13 && tile.y === 11 || tile.x === 8 || tile.x === 4 && tile.y === 10) return 'props/hull'
      if (tile.x === 16 && tile.y === 14) return 'props/net-rack'
      return tile.x === 4 ? 'props/boathouse' : 'props/ferry-cargo'
    }
    if (size === 2) {
      if (tile.x === 8 && tile.y === 14) return 'props/ballista'
      if (tile.x === 23 && tile.y === 12 || tile.x === 11 && tile.y === 23) return 'props/anchor'
      if (tile.x === 17 || tile.x === 4) return 'props/net-rack'
      return tile.y % 5 === 0 ? 'props/sea-lamp' : 'props/ferry-cargo'
    }
    if (tile.x === 20 && tile.y === 28) return 'props/anchor'
    return seed % 3 ? 'props/ferry-cargo' : 'props/sea-lamp'
  }
  if (id === 'shoal') {
    if (tile.x === 4 || (tile.x === 9 && (tile.y === 15 || tile.y === 18))) return 'props/salt-post'
    if (tile.x === 20 && tile.y === 8) return 'props/net-rack'
    return size > 1 ? 'props/stone-wall' : 'terrain/ruin-0'
  }
  if (id === 'port') {
    if (tile.x === 23) return 'props/sea-lamp'
    const west = tile.x < 11, north = tile.y < 11
    if (size === 3) return north ? west ? 'props/boathouse' : 'props/beacon'
      : west ? 'props/shrine' : 'props/tent'
    if (size === 2 && (tile.y === 3 || tile.y === 14)) return north
      ? west ? 'props/net-rack' : 'props/well'
      : west ? 'props/statue' : 'props/anvil'
    if (size === 2) return north ? west ? 'props/stall' : 'props/bell'
      : west ? 'props/altar' : 'props/weapon-rack'
    if (tile.x === 16 && tile.y === 6) return 'props/chart'
    if (tile.x === 7 || tile.x === 16) return 'props/sea-lamp'
    return north === west ? 'props/ferry-cargo' : 'terrain/ruin-0'
  }
  if (id === 'highlands') {
    if (tile.x >= 40 && tile.x <= 42 && tile.y >= 21 && tile.y <= 22) return size > 1 ? 'props/tent' : 'props/ferry-cargo'
    if (tile.x === 40 && tile.y === 26) return 'props/campsite'
    return seed % 3 ? 'props/pine' : 'props/canyon-rock'
  }
  // 墓廊與封印地庫的廢牆格就是認路物件，實牆裡不擺陳設。
  if (id === 'crypt' || id === 'vault') {
    const mark = (id === 'crypt' ? cryptMarks : vaultMarks)
      .find(([left, top, right, bottom]) => tile.x >= left && tile.x <= right && tile.y >= top && tile.y <= bottom)
    return mark && native.startsWith('terrain/ruin') ? 'props/' + mark[4] : native
  }
  if (id === 'town' || id === 'ferry') {
    if (size === 1) return 'props/' + ['ferry-cargo', 'lamp', 'ash-tree', 'town-sign', 'ferry-cargo'][seed % 5]
    if (id === 'ferry') {
      if (size === 3) return 'props/boathouse'
      return ['props/stall', 'props/willow', 'props/ferry-cargo'][seed % 3]
    }
    if (tile.x === 25 && tile.y === 12) return 'props/well'
    if (tile.x < 10) return tile.y > 10 ? 'props/stall' : size === 3 ? 'props/inn' : 'props/ash-tree'
    if (tile.y === 6 && tile.x >= 35) return 'props/ash-tree'
    if (tile.y < 10) return tile.x < 18 ? 'props/forge' : tile.x > 24 ? 'props/inn' : 'props/ash-tree'
    if (size === 3) return tile.x < 18 ? 'props/ash-tree' : 'props/shrine'
    return ['props/stall', 'props/ash-tree', 'props/ferry-cargo'][Math.floor((tile.x - 15) / 2)] ?? 'props/stall'
  }
  if (id === 'field') {
    if (tile.x === 6 && tile.y === 17 && size === 2) return 'props/tent'
    if (tile.x === 8 && tile.y === 18 && size === 1) return 'props/campsite'
    if (tile.x === 18 && tile.y === 27 && size === 2) return 'props/tower'
    if (tile.x === 20 && tile.y === 27 && size === 1) return 'props/watch-fire'
  }
  if (region === 'meadow') {
    if (tile.x > 24 && seed % 3 !== 0) return 'props/pine'
    return seed % 2 === 0 ? 'props/ash-tree' : 'props/oak-tree'
  }
  if (region === 'field') {
    const deepPick = seed % 10
    if (deepPick < 3) return 'props/pine'
    if (deepPick < 6) return 'props/dead-pine'
    if (deepPick < 8) return 'props/oak-tree'
    return 'props/ash-tree'
  }
  if (id === 'wastes') return 'terrain/ruin-0'
  if (id === 'canyon') return seed % 5 ? 'props/canyon-rock' : size === 1 ? native : 'props/watch-fire'
  if (id === 'mine' || id === 'shaft') {
    if (id === 'shaft' && size === 3) return 'props/ore'
    // 礦車只靠採掘點停放，避免整排礦車和照明混在一起。
    const cart = (tile.x + tile.y) % 3 === 0
    return cart ? 'props/minecart' : 'props/ore'
  }
  if (id === 'core' || id === 'altar') {
    if (native.startsWith('terrain/ruin')) {
      if (tile.x >= 56 && tile.x <= 69 && tile.y >= 2 && tile.y <= 15) return 'props/pillar'
      if (tile.x >= 59 && tile.x <= 66 && tile.y >= 22 && tile.y <= 29) return 'props/watch-fire'
    }
    return ['props/forge', 'props/anvil', 'props/watch-fire', 'props/ore'][seed % 4]
  }
  if (id === 'temple' && native.startsWith('terrain/ruin')) return 'props/pillar'
  if (id === 'sanctum' && native.startsWith('terrain/ruin')) return size === 3 ? 'props/shrine' : 'props/pillar'
  if (id === 'keep' || id === 'dungeon') {
    if (size === 1) return seed % 5 ? 'terrain/ruin-0' : 'props/watch-fire'
    if (id === 'keep' && size === 3 && tile.y < 6 && tile.x < 9) return 'props/tower'
    if (id === 'keep') return ['props/tower', 'props/statue', 'props/watch-fire', 'props/pillar'][seed % 4]
    return ['props/forge', 'props/stone-wall', 'props/watch-fire', 'props/ore', 'props/pillar'][seed % 5]
  }
  if (!props?.length || (size === 1 && seed % 3 === 0)) return native
  return 'props/' + props[seed % props.length]
}

export function paintMosaic(scene: Phaser.Scene, ctx: CanvasRenderingContext2D, map: GameMap, id: string, crop?: Point & { size: number }) {
  const { width, height } = groundBounds(map)
  const image = (key: string) => scene.textures.get(key).getSourceImage() as HTMLImageElement
  const w = 560, h = 248
  // 串流時只繪製落在畫布周圍的鏡射單元，原圖的取景與相位不變。
  let startX = 0, startY = 0, across = width + 220 + height * .12, down = height + 120 + width * .08
  if (crop) {
    const x = crop.x + 150, y = crop.y + 100 + width * .08
    const u = (x + .12 * y) / 1.0096, v = (y - .08 * x) / 1.0096
    startX = Math.floor((u - 80) / w) * w
    startY = Math.floor((v - crop.size * .08 - 60) / h) * h
    across = u + crop.size * 1.12 + 80
    down = v + crop.size + 60
  }
  function align(offset: number) {
    ctx.translate(-150 - offset, -100 - width * .08 - offset / 2)
    ctx.transform(1, .08, -.12, 1, 0, 0)
  }
  function fill(region: string, offset = 0) {
    const source = image('maps/' + region)
    const imageWidth = source.naturalWidth || source.width || 1792
    const imageHeight = source.naturalHeight || source.height
    const narrow = region === 'field' || region === 'marsh' || region === 'canyon'
    const [sx, sy, sw, sh] = narrow ? [465, 227, 405, 190] : [350, 174, w, h]
    // 裁切圖保留原圖解析度。先換算完整圖取景，再扣掉整數裁切起點。
    const [cw, ch, x, y] = narrow ? [575, 275, 647, 313] : [792, 356, 486, 239]
    const packed = imageWidth === cw && imageHeight === ch
    const scale = (packed ? 1792 : imageWidth) / 1280
    const left = sx * scale - (packed ? x : 0), top = sy * scale - (packed ? y : 0)
    ctx.save()
    align(offset)
    for (let j = startY / h; j * h < down + offset / 2; j++) {
      for (let i = startX / w; i * w < across + offset; i++) {
        ctx.save()
        ctx.translate((i + Math.abs(i % 2)) * w, (j + Math.abs(j % 2)) * h)
        ctx.scale(i % 2 ? -1 : 1, j % 2 ? -1 : 1)
        ctx.drawImage(source, left, top, sw * scale, sh * scale, 0, 0, w + 1, h + 1)
        ctx.restore()
      }
    }
    ctx.restore()
  }
  // 僅在鏡射接縫以錯位原畫補紋理，保留其他區域的路面細節。
  function mend(region: string) {
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    align(0)
    for (const vertical of [true, false]) {
      const stride = vertical ? w : h
      const radius = vertical ? 64 : 42
      for (let i = crop ? (vertical ? startX : startY) : stride; i < (vertical ? across : down); i += stride) {
        const mask = vertical ? ctx.createLinearGradient(i - radius, 0, i + radius, 0)
          : ctx.createLinearGradient(0, i - radius, 0, i + radius)
        mask.addColorStop(0, 'transparent')
        mask.addColorStop(.5, '#000')
        mask.addColorStop(1, 'transparent')
        ctx.fillStyle = mask
        if (vertical) ctx.fillRect(i - radius, startY, radius * 2, down - startY)
        else ctx.fillRect(startX, i - radius, across - startX, radius * 2)
      }
    }
    ctx.restore()
    ctx.save()
    ctx.globalCompositeOperation = 'destination-over'
    fill(region, 230)
    ctx.restore()
  }
  fill(floorTheme(id))
  mend(floorTheme(id))
  return { fill, mend }
}

/** 以原畫中央無物件的區塊鏡射鋪底，避免重複畫出可穿過的建築。 */
export function paintLandscape(scene: Phaser.Scene, ctx: CanvasRenderingContext2D, map: GameMap, id: string, left: number, top: number, paintTiles?: () => void) {
  const { width, height } = groundBounds(map)
  const image = (key: string) => scene.textures.get(key).getSourceImage() as HTMLImageElement
  const { fill, mend } = paintMosaic(scene, ctx, map, id)
  if (coastMaps.has(id)) {
    // 外海延伸到畫布邊緣，遠船必須在水面之後畫，朝北沿岸留出塔南側的回航視線。
    ctx.save()
    ctx.translate(-left, -top)
    paintTiles?.()
    ctx.shadowColor = '#061614bb'
    ctx.shadowOffsetY = 3
    ctx.shadowBlur = 5
    for (const [i, key] of scenery[floorTheme(id)].entries()) {
      const at = project(i === 0 ? { x: 8, y: -2 } : { x: -3, y: 15 })
      const size = i === 0 ? 54 : 42
      ctx.save()
      ctx.translate(at.x, at.y)
      if (i) ctx.scale(-1, 1)
      ctx.drawImage(image('props/' + key), -size / 2, -size * .86, size, size)
      ctx.restore()
    }
    ctx.restore()
    return
  }
  if (id === 'field') {
    const from = project({ x: 0, y: deepStart })
    const mask = ctx.createLinearGradient(from.x - left + 32, from.y - top - 64, from.x - left - 32, from.y - top + 64)
    mask.addColorStop(0, '#000')
    mask.addColorStop(1, 'transparent')
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = mask
    ctx.fillRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'destination-over'
    fill('meadow')
    // 只修補純草地，保留原本的分區混色帶。
    const limit = from.y - top - (from.x - left) / 2 - 90
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(width, 0)
    ctx.lineTo(width, limit + width / 2)
    ctx.lineTo(0, limit)
    ctx.closePath()
    ctx.clip()
    mend('meadow')
    ctx.restore()

    // 補紋在分區混色帶前逐漸回到原圖，裁切線兩側皆為同一份草地。
    const fade = ctx.createLinearGradient(from.x - left + 64, from.y - top - 128, from.x - left + 32, from.y - top - 64)
    fade.addColorStop(0, 'transparent')
    fade.addColorStop(.8, '#000')
    fade.addColorStop(.95, '#000')
    fade.addColorStop(1, 'transparent')
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'destination-over'
    fill('meadow')
    ctx.restore()
  }

  // 以各邊的外法線檢查整幅圖。靠遠側的是樹根，靠近側的是樹冠，兩者需要不同的退距。
  const props: (Point & { size: number, key: string, seed: number })[] = []
  for (let y = -10; y < map.height + 10; y++) {
    for (let x = -10; x < map.width + 10; x++) {
      const n = Math.abs(Math.imul(x + 57, 73856093) ^ Math.imul(y + 41, 19349663)) >>> 6
      if (n % 2) continue
      const size = 80 + (n >>> 8) % 70
      const back = (-Math.min(x, y) - .5) * TILE.height - size * (.14 + .25)
      const front = (Math.max(x - map.width, y - map.height) + .5) * TILE.height - size * (.86 + .25)
      const gap = Math.max(back, front)
      if (gap < 10 || gap > 100) continue
      const at = project({ x, y })
      const list = scenery[floorTheme(biome(id, y))]
      if (!list?.length) continue
      const key = id === 'field' && n % 8 ? 'ash-tree' : list[(n >>> 13) % list.length]
      const spacing = key === 'ash-tree' ? .36 : .4
      if (props.some(p => Math.hypot(p.x - at.x, p.y - at.y) <
        (size + p.size) * (p.key === key && key !== 'ash-tree' ? .76 : spacing))) continue
      props.push({ ...at, size, key, seed: n })
    }
  }
  ctx.save()
  ctx.translate(-left, -top)
  ctx.shadowColor = '#120d09aa'
  ctx.shadowOffsetY = 5
  ctx.shadowBlur = 10
  for (const { x, y, size, key, seed } of props.sort((a, b) => a.y - b.y)) {
    ctx.save()
    ctx.translate(x, y)
    if (seed % 4) ctx.scale(-1, 1)
    ctx.drawImage(image('props/' + key), -size / 2, -size * .86, size, size)
    ctx.restore()
  }
  ctx.restore()

  // 原畫和外景共享暮色。沿四條邊向外漸暗，角落自然疊深。
  for (const [x, y, dx, dy] of [
    [-.5, -.5, -1, -2], [-.5, -.5, 1, -2],
    [map.width - .5, map.height - .5, 1, 2], [map.width - .5, map.height - .5, -1, 2],
  ]) {
    const at = project({ x, y })
    const cx = at.x - left, cy = at.y - top
    const shade = ctx.createLinearGradient(cx, cy, cx + dx * 80, cy + dy * 80)
    shade.addColorStop(0, '#0c0d1300')
    shade.addColorStop(.11, '#0c0d134e')
    shade.addColorStop(.55, '#0c0d1385')
    shade.addColorStop(1, '#0c0d13b3')
    ctx.save()
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, width, height)
    ctx.restore()
  }
  if (paintTiles) {
    ctx.save()
    ctx.translate(-left, -top)
    paintTiles()
    ctx.restore()
  }
}


/** 美術範圍包含外牆。門、遮擋、通道仍由 terrainAt 決定。 */
const shops = [
  { map: 'town', kind: 'smith', x: 26, y: 1, right: 33, bottom: 7, rug: '#752e17', display: 'anvil' },
  { map: 'town', kind: 'bakery', x: 33, y: 12, right: 40, bottom: 18, rug: '#965526', display: 'bakery' },
  { map: 'ferry', kind: 'shipyard', x: 27, y: 2, right: 35, bottom: 8, rug: '#235557', display: 'net-rack' },
  { map: 'ferry', kind: 'warehouse', x: 33, y: 16, right: 41, bottom: 22, rug: '#584634', display: 'ferry-cargo' },
  { map: 'keep', kind: 'armory', x: 32, y: 2, right: 42, bottom: 8, rug: '#213d58', display: 'weapon-rack' },
  { map: 'keep', kind: 'chapel', x: 35, y: 15, right: 45, bottom: 23, rug: '#681734', display: 'altar' },
] as const

export function roomAt(id: string, tile: Tile) {
  return shops.find(room => room.map === id && tile.x >= room.x && tile.x <= room.right && tile.y >= room.y && tile.y <= room.bottom)
}

/** 以地圖格為單位將圖案織到地面，紋樣和包邊跟道路同向。 */
function inlay(ctx: CanvasRenderingContext2D, tile: Tile, width: number, height: number, cloth: string, trim: string) {
  const center = project(tile)
  ctx.save()
  ctx.translate(center.x, center.y)
  ctx.transform(1, .5, -1, .5, 0, 0)
  const w = width * TILE.width / 4, h = height * TILE.width / 4
  ctx.fillStyle = cloth
  ctx.fillRect(-w, -h, w * 2, h * 2)
  ctx.strokeStyle = trim
  for (const edge of [1, 6, 10]) {
    ctx.lineWidth = edge === 6 ? 2 : 1
    ctx.strokeRect(-w + edge, -h + edge, w * 2 - edge * 2, h * 2 - edge * 2)
  }
  for (let x = -w + 12; x < w - 8; x += 8) {
    ctx.fillStyle = trim
    ctx.fillRect(x, -h + 2, 3, 2)
    ctx.fillRect(x, h - 4, 3, 2)
  }
  ctx.rotate(Math.PI / 4)
  for (const r of [12, 17, 22]) {
    if (r * Math.SQRT2 < Math.min(w, h) - 9) ctx.strokeRect(-r, -r, 2 * r, 2 * r)
  }
  ctx.restore()
}

const fires = new Set(['props/forge', 'props/lamp', 'props/sea-lamp', 'props/watch-fire', 'props/campsite', 'props/altar', 'props/anvil'])

/** 會發光的陳設在腳下的地面鋪一圈光。 */
export function propLight(ctx: CanvasRenderingContext2D, id: string, path: string, at: Tile, size: number) {
  if (fires.has(path)) lightPool(ctx, at, 85 + size * 25, id === 'crypt' ? '#88ffe499' : '#ff872289')
  else if (path === 'props/ore') lightPool(ctx, at, 105, id === 'shaft' ? '#6ec6ff7a' : id === 'mine' ? '#ffbe486e' : '#cc76f469')
}

/** 光圈一次畫入地表，不攔截指標，也不蓋住角色與掉落物。 */
export function lightPool(ctx: CanvasRenderingContext2D, tile: Tile, radius: number, color: string) {
  const center = project(tile)
  ctx.save()
  ctx.translate(center.x, center.y)
  ctx.scale(1, .55)
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, radius)
  light.addColorStop(0, color)
  light.addColorStop(1, 'transparent')
  ctx.fillStyle = light
  ctx.globalCompositeOperation = 'screen'
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2)
  ctx.restore()
}

export function channelInlays(id: string): { teeth: Point[], lines: [Point, Point][] } {
  if (id === 'dock') return { teeth: [{ x: 11.5, y: 36 }], lines: [] }
  if (id === 'cistern') return {
    teeth: [],
    lines: [
      [{ x: 8, y: 26 }, { x: 8, y: 34 }],
      [{ x: 18, y: 11 }, { x: 23, y: 11 }],
      [{ x: 31, y: 19 }, { x: 31, y: 25 }],
      [{ x: 16, y: 56 }, { x: 22, y: 56 }],
      [{ x: 37, y: 57 }, { x: 42, y: 57 }],
      [{ x: 52, y: 43 }, { x: 52, y: 45 }],
      [{ x: 54, y: 30 }, { x: 54, y: 33 }],
    ],
  }
  if (id !== 'sluice') return { teeth: [], lines: [] }
  return {
    teeth: [{ x: 39.5, y: 3 }, { x: 39.5, y: 39 }, { x: 39.5, y: 74 }],
    lines: [
      [{ x: 24, y: 15 }, { x: 39, y: 15 }],
      [{ x: 40, y: 15 }, { x: 55, y: 15 }],
      [{ x: 24, y: 39 }, { x: 39, y: 39 }],
      [{ x: 40, y: 39 }, { x: 55, y: 39 }],
      [{ x: 24, y: 62 }, { x: 39, y: 62 }],
      [{ x: 40, y: 62 }, { x: 62, y: 62 }],
    ],
  }
}

/** 銅邊水位線只標支渠；雙齒跨過入口兩格，進閘前後都能看見。 */
function paintChannels(ctx: CanvasRenderingContext2D, id: string) {
  const { teeth, lines } = channelInlays(id)
  for (const [a, b] of lines) {
    const at = project(a)
    const span = (b.x - a.x + b.y - a.y) * TILE.width / 2
    ctx.save()
    ctx.transform(a.x === b.x ? -1 : 1, .5, a.x === b.x ? 1 : -1, .5, at.x, at.y)
    ctx.fillStyle = '#132627b8'
    ctx.fillRect(-3, -4, span + 6, 8)
    ctx.fillStyle = '#65c8bca6'
    ctx.fillRect(-3, -1, span + 6, 2)
    ctx.fillStyle = '#edbd72bb'
    for (let x = 0; x <= span; x += 8) ctx.fillRect(x, -5, 1.5, x % 32 === 0 ? 10 : 3)
    ctx.restore()
  }
  for (const tile of teeth) {
    const at = project(tile)
    lightPool(ctx, tile, 102, '#e6532066')
    ctx.save()
    ctx.transform(1, .5, -1, .5, at.x, at.y)
    for (const x of [-16, 16]) {
      ctx.beginPath()
      ctx.moveTo(x - 12, -10)
      ctx.lineTo(x, -2)
      ctx.lineTo(x + 12, -10)
      ctx.lineTo(x, 14)
      ctx.closePath()
      ctx.lineWidth = 4
      ctx.strokeStyle = '#30110c'
      ctx.stroke()
      ctx.fillStyle = '#bc441f'
      ctx.fill()
      ctx.lineWidth = 1
      ctx.strokeStyle = '#ffc575'
      ctx.stroke()
    }
    ctx.restore()
  }
}

export const regionalTint: Record<string, string> = {
  dungeon: '#2d0e0450',
  sluice: '#0b243836',
  crypt: '#062c352c',
  vault: '#2609342c',
  mine: '#2b180624',
  shaft: '#081b2c2a',
  core: '#2b0d082e',
  temple: '#1c15282c',
  sanctum: '#0b142830',
  altar: '#260b1032',
  cistern: '#071e2c32',
  'tower-2f': '#0c222e2c',
  'tower-3f': '#12201c28',
  'tower-4f': '#1e160c2e',
  'tower-5f': '#10131834',
  'tower-6f': '#0a0e2436',
  highlands: '#c8832c17',
}

export function paintInteriors(ctx: CanvasRenderingContext2D, map: GameMap, id: string, outdoors = false) {
  const tint = regionalTint[id] ?? regionalTint[floorTheme(id)]
  if (!outdoors && tint) {
    ctx.fillStyle = tint
    const reach = (map.width + map.height) * TILE.width / 2
    ctx.fillRect(-reach, -TILE.height * 3, reach * 2, reach)
  }
  if (id === 'dock' || id === 'sluice' || id === 'cistern') paintChannels(ctx, id)
  for (const shop of shops) {
    if (shop.map !== id || shop.right >= map.width) continue
    const center = { x: (shop.x + shop.right) / 2, y: (shop.y + shop.bottom) / 2 }
    inlay(ctx, center, shop.right - shop.x - 1, shop.bottom - shop.y - 1, '#29171055', '#37281fbb')
    inlay(ctx, center, shop.right - shop.x - 3, shop.bottom - shop.y - 3, shop.rug + 'c0', '#ebbc7380')
    // 室內地毯在兩格門口延伸成短墊，標明可由街道進店的位置。
    for (let x = shop.x + 1; x < shop.right; x++) {
      if (map.terrain[shop.bottom]?.[x] === 'road' && map.terrain[shop.bottom][x + 1] === 'road') {
        inlay(ctx, { x: x + .5, y: shop.bottom }, 1.9, 1.7, shop.rug + 'be', '#fcda8885')
      }
    }
    for (let y = shop.y + 1; y < shop.bottom; y++) {
      if (map.terrain[y]?.[shop.x] === 'road' && map.terrain[y + 1]?.[shop.x] === 'road') {
        inlay(ctx, { x: shop.x, y: y + .5 }, 1.7, 1.9, shop.rug + 'be', '#fcda8885')
      }
    }
    lightPool(ctx, { x: shop.x + 2, y: shop.y + 2 }, 180, '#ffc16865')
  }
  if (id === 'highlands') {
    lightPool(ctx, { x: 22, y: 22 }, 310, '#25789183')
    lightPool(ctx, { x: 19, y: 16 }, 150, '#fcdb945b')
  }
  if (id === 'vault') {
    inlay(ctx, { x: 8, y: 4 }, 5, 4, '#4b205059', '#d4ad67ac')
    lightPool(ctx, { x: 8, y: 2 }, 210, '#bc6dff82')
  }
  if (id === 'shaft') {
    inlay(ctx, { x: 70, y: 12 }, 6, 4, '#0c233468', '#6fb6d890')
    lightPool(ctx, { x: 70, y: 12 }, 200, '#5cc2ff58')
  }
  if (id === 'core') {
    inlay(ctx, { x: 63, y: 7 }, 6, 5, '#42191268', '#d4824ab0')
    lightPool(ctx, { x: 63, y: 7 }, 240, '#ff7d3a78')
  }
  if (id === 'altar') {
    inlay(ctx, { x: 63, y: 7 }, 6, 5, '#2b101668', '#d4a64eb8')
    lightPool(ctx, { x: 63, y: 7 }, 240, '#e84c3876')
  }
  if (id === 'cistern') {
    inlay(ctx, { x: 55, y: 7 }, 6, 5, '#0c243068', '#c29258b8')
    lightPool(ctx, { x: 55, y: 7 }, 240, '#f08c3876')
  }
  const stairs = stairwells(map, id)
  if (!outdoors) for (const portal of map.portals) if (!stairwellOf(stairs, portal)) lightPool(ctx, portal.at, 88, '#4ef6ff68')
}

export function hasMasonry(id: string, tile: Tile, terrain: string) {
  return terrain === 'building' && (underground.has(id) || id === 'keep' || id === 'sluice' || id === 'tower' || id === 'tower-top' || !!roomAt(id, tile))
}

/** 把原有石板投影成兩面磚牆與石帽，仍沿用 64×64 的單格深度和遮擋外框。 */
export function masonry(scene: Phaser.Scene, id: string) {
  const key = 'wall-' + id
  if (scene.textures.exists(key)) return key
  const density = 4
  const texture = scene.textures.createCanvas(key, TILE.width * density, TILE.height * 2 * density)!
  const ctx = texture.context
  ctx.scale(density, density)
  const source = scene.textures.get('terrain/stone-1').getSourceImage() as HTMLImageElement
  const w = source.naturalWidth || source.width, h = source.naturalHeight || source.height
  const shade: Record<string, string> = { vault: '#31253f99', crypt: '#1b333799', mine: '#3b2b2099', shaft: '#1c2b3c99', core: '#3c1e1a99', temple: '#332c3d99', sanctum: '#1a243899', altar: '#29181d99', cistern: '#142c3899', 'tower-2f': '#1c323e94', 'tower-3f': '#26323090', 'tower-4f': '#2c241b96', 'tower-5f': '#20242a9a', 'tower-6f': '#161c349c', keep: '#37394577', dungeon: '#3e251e88' }
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.translate(32, 32)
    ctx.transform(side, -.5, 0, 1, 0, 0)
    ctx.drawImage(source, w / 4, h / 4, w / 2, h / 2, 0, 0, 32, 32)
    ctx.fillStyle = shade[id] ?? shade[floorTheme(id)] ?? '#65422980'
    ctx.fillRect(0, 0, 32, 32)
    ctx.fillStyle = side === 1 ? '#160f09a0' : '#26180947'
    ctx.fillRect(0, 0, 32, 32)
    for (let row = 0; row < 4; row++) {
      ctx.fillStyle = '#170e0aba'
      ctx.fillRect(0, row * 8, 32, 1)
      for (let x = row % 2 * 8; x < 32; x += 16) ctx.fillRect(x, row * 8, 1, 8)
      ctx.fillStyle = '#ebd1a338'
      ctx.fillRect(0, row * 8 + 1, 32, 1)
    }
    ctx.fillStyle = '#130c0788'
    ctx.fillRect(0, 1, 32, 4)
    ctx.fillStyle = '#ffd48992'
    ctx.fillRect(0, 0, 32, 1)
    ctx.restore()
  }
  ctx.drawImage(source, 0, 0, TILE.width, TILE.height)
  ctx.globalCompositeOperation = 'source-atop'
  ctx.fillStyle = shade[id] ?? shade[floorTheme(id)] ?? '#65422980'
  ctx.beginPath()
  ctx.moveTo(32, 0)
  ctx.lineTo(64, 16)
  ctx.lineTo(32, 32)
  ctx.lineTo(0, 16)
  ctx.fill()
  ctx.globalCompositeOperation = 'source-over'
  texture.refresh()
  return key
}

/** 把 [from, to) 切成不超過 size 的段落，相鄰兩段重疊兩個世界像素。 */
export function overlapping(from: number, to: number, size: number) {
  const parts: { offset: number; span: number }[] = []
  for (let offset = from; offset < to; offset += size - 2) {
    parts.push({ offset, span: Math.min(size, to - offset) })
    if (offset + size >= to) break
  }
  return parts
}

/** 相機與地面共用世界座標。分段重疊兩個世界像素，讓分數縮放時的邊緣仍有相鄰地景。 */
export function groundBounds(map: GameMap) {
  const padX = 160, padY = 80
  const left = -map.height * TILE.width / 2 - padX
  const top = -TILE.height / 2 - BUILDING_HEIGHT - padY
  const width = (map.width + map.height) * TILE.width / 2 + padX * 2
  const height = (map.width + map.height) * TILE.height / 2 + BUILDING_HEIGHT + PANEL_HEIGHT + padY * 2
  const density = 1.5, maxSide = 2048, maxTexture = 4096
  // 整張高度放得進一張貼圖就不橫切，每多一列地板要多畫一輪。
  const rows = overlapping(0, height, height * density > maxTexture ? maxSide : height)
  const strips = rows.flatMap(row => overlapping(0, width, maxSide).map(({ offset, span }) =>
    ({ offset, offsetY: row.offset, width: span, height: row.span, pixelWidth: span * density, pixelHeight: row.span * density })))
  return { left, top, width, height, strips }
}

type Obstacle = Pick<Phaser.GameObjects.Image,
  'x' | 'y' | 'depth' | 'alpha' | 'displayOriginX' | 'displayOriginY' | 'scaleX' | 'scaleY'>

/** 建築佔格可能超出裝飾圖。點擊時只對前方輪廓內的位置，換算回未旋轉的原圖取樣。 */
export function foregroundCovers(
  image: Obstacle, tiles: readonly Tile[], world: Point, depth: number, alphaAt: (x: number, y: number) => number | null,
) {
  if (image.alpha !== 1 || image.depth <= depth || !tiles.some(tile => buildingCovers(tile, world))) return false
  const x = Math.floor((world.x - image.x) / image.scaleX + image.displayOriginX)
  const y = Math.floor((world.y - image.y) / image.scaleY + image.displayOriginY)
  return alphaAt(x, y) !== 0 // 無法取樣時保留原本的幾何遮擋。
}

type Foreground = Pick<Phaser.GameObjects.Image, 'x' | 'y' | 'depth' | 'displayWidth' | 'displayHeight' | 'originY'>

/** 用畫面上的樹冠、屋頂、牆面判斷遮擋，不能只看建築所在地格。 */
export function obscuresActor(front: Foreground, feet: Tile) {
  return front.depth * TILE.height / 2 > feet.y
    && Math.abs(front.x - feet.x) < front.displayWidth * .43 + 12
    && front.y - front.originY * front.displayHeight + 5 < feet.y
    && feet.y - 45 < front.y + (1 - front.originY) * front.displayHeight
}

const edgeDirections = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const

export function pitEdges(map: GameMap, at: Tile) {
  if (terrainAt(map, at) !== 'pit') return []
  return edgeDirections.filter(([dx, dy]) => terrainAt(map, { x: at.x + dx, y: at.y + dy }) !== 'pit')
}

/** 共用坑口裁切，岩層沿同一側連續取樣，分區繪製也保持相同紋理。 */
export function paintPitDepth(ctx: CanvasRenderingContext2D, map: GameMap, pits: readonly Tile[], strata: HTMLImageElement) {
  if (!pits.length) return
  ctx.save()
  ctx.beginPath()
  ctx.save()
  ctx.transform(1, .5, -1, .5, 0, -16)
  for (const { x, y } of pits) ctx.rect(x * 32, y * 32, 32, 32)
  ctx.restore()
  ctx.clip()
  ctx.fillStyle = '#080710'
  ctx.fill()
  for (const tile of pits) {
    const p = project(tile)
    for (const [dx, dy] of pitEdges(map, tile)) {
      if (dx + dy >= 0) continue
      const along = dx ? tile.y : tile.x
      const across = dx ? tile.x : tile.y
      ctx.save()
      ctx.transform(dx - dy, .5, 0, 1, p.x, p.y - 16)
      ctx.drawImage(strata, along % 8 * 192, across % 4 * 192, 192, 192, 0, 0, 32, 32)
      const shade = ctx.createLinearGradient(0, 0, 0, 32)
      shade.addColorStop(0, dx ? '#08071055' : '#08071088')
      shade.addColorStop(.55, '#080710cc')
      shade.addColorStop(1, '#080710')
      ctx.fillStyle = shade
      ctx.fillRect(0, 0, 32, 32)
      ctx.restore()
    }
  }
  ctx.restore()
}

/** 只在深坑外圈露出下陷的岩層。遠側顯示內壁，近側保留狹窄的斷面。 */
export function paintPit(ctx: CanvasRenderingContext2D, map: GameMap, tile: Tile, rock: HTMLImageElement) {
  for (const [dx, dy] of pitEdges(map, tile)) rockyEdge(ctx, tile, dx, dy, rock)
}

/** 以完整透明岩塊交疊，從遠到近排列。兩段地面各自繪製時也要得到相同的缺口。 */
function rockyEdge(ctx: CanvasRenderingContext2D, tile: Tile, dx: number, dy: number, rock: HTMLImageElement) {
  const at = project(tile)
  const across = dx - dy, down = dx + dy
  const deep = down < 0
  const seed = 17 * tile.x + 31 * tile.y + 7 * across + down
  ctx.save()
  ctx.lineCap = 'round'
  for (let i = 0; i < 6; i++) {
    const n = Math.imul(seed + i * 113, 19349663) >>> 4
    const t = (down < 0 ? i + .5 : 5.5 - i) / 6
    const x = at.x + across * TILE.width / 2 * t + (n % 7 - 3) * .45
    const y = at.y + down * TILE.height / 2 * (1 - t) + (n % 11 - 5) * .32
    const w = 7 + (n >>> 8) % 12
    const h = deep ? 12 + (n >>> 3) % 9 : w * (.45 + n % 5 * .04)
    const base = y + (deep ? h * .38 : 1)
    const shadow = ctx.createRadialGradient(x, base, 0, x, base, w * .7)
    shadow.addColorStop(0, '#120911f8')
    shadow.addColorStop(1, 'transparent')
    ctx.globalAlpha = .54 + (n >>> 14) % 27 / 100
    ctx.fillStyle = shadow
    ctx.beginPath()
    ctx.ellipse(x, base, w * .7, w * .54, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.drawImage(rock, x - w / 2, y - (deep ? 7 : h * .68), w, h)
  }
  ctx.restore()
}
