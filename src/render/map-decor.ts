import type Phaser from 'phaser'
import { trainingZones } from '../data/zones'
import { terrainAt, type GameMap, type Point, type Tile } from '../core/map'
import { blockFloors } from '../data/art'
import { BUILDING_HEIGHT, buildingCovers, PANEL_HEIGHT, project, TILE } from './iso'

const scenery: Record<string, readonly string[]> = {
  town: ['inn', 'ash-tree', 'stall', 'ash-tree', 'forge', 'lamp', 'town-sign'],
  ferry: ['boathouse', 'willow', 'ferry-cargo', 'lamp'],
  keep: ['tower', 'watch-fire', 'shrine', 'lamp'],
  meadow: ['ash-tree', 'campsite', 'town-sign'],
  field: ['ash-tree', 'willow', 'shrine'],
  highlands: ['pine', 'canyon-rock', 'pine', 'ash-tree'],
  crypt: ['pillar', 'stone-wall', 'shrine'],
  vault: ['ore', 'watch-fire', 'statue', 'pillar'],
  dungeon: ['stone-wall', 'watch-fire', 'pillar'],
  wastes: ['willow', 'canyon-rock', 'campsite'],
  mine: ['minecart', 'ore', 'lamp'],
  marsh: ['willow', 'boat', 'shrine'],
  canyon: ['canyon-rock', 'watch-fire', 'campsite'],
  temple: ['shrine', 'ore', 'watch-fire'],
}

export function decorImages(): readonly [string,string][] {
  const props = new Set([
    ...Object.values(scenery).flat(), ...shops.map(shop => shop.display),
    'portal', 'gate', 'well', 'water-reeds', 'bank-flora', 'ridge-growth', 'mooring', 'bell', 'tent', 'sarcophagus',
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
    path: id === 'field' && seed % 3 === 1 ? 'props/ash-tree' : 'props/pine',
    width: 68 + (seed >>> 5) % 40,
    rise: 19 + (seed >>> 2) % 9,
  }
}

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
  if (id === 'highlands') {
    if (tile.x >= 40 && tile.x <= 42 && tile.y >= 21 && tile.y <= 22) return size > 1 ? 'props/tent' : 'props/ferry-cargo'
    if (tile.x === 40 && tile.y === 26) return 'props/campsite'
    return seed % 3 ? 'props/pine' : 'props/canyon-rock'
  }
  if (id === 'crypt' || id === 'vault') {
    if (size === 1) return seed % 4 ? 'terrain/ruin-0' : 'props/lamp'
    if (id === 'crypt') {
      if (tile.x === 16 && tile.y === 3) return 'props/bell'
      if (tile.x < 10 || tile.y > 26) return 'props/sarcophagus'
      return tile.x < 18 ? 'props/pillar' : 'props/shrine'
    }
    return ['props/statue', 'props/ore', 'props/watch-fire', 'props/pillar'][seed % 4]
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
  if (region === 'field' || region === 'meadow') return tile.x > 24 || seed % 5 === 0 ? 'props/pine' : 'props/ash-tree'
  if (id === 'wastes') {
    const isolated = (tile.x + tile.y) % 2 === 1 && seed % 3 === 1
    return isolated ? 'props/canyon-rock' : 'terrain/ruin-0'
  }
  if (id === 'canyon') return seed % 5 ? 'props/canyon-rock' : size === 1 ? native : 'props/watch-fire'
  if (id === 'mine') {
    // 礦車只靠採掘點停放，避免整排礦車和照明混在一起。
    const cart = (tile.x === 8 && tile.y === 18) || (tile.x === 16 && tile.y === 31)
      || (tile.x === 19 && tile.y === 43) || (tile.x === 9 && tile.y === 48)
    return cart ? 'props/minecart' : 'props/ore'
  }
  if (id === 'keep' || id === 'dungeon') {
    if (size === 1) return seed % 5 ? 'terrain/ruin-0' : 'props/watch-fire'
    if (id === 'keep' && size === 3 && tile.y < 6 && tile.x < 9) return 'props/tower'
    if (id === 'keep') return ['props/tower', 'props/statue', 'props/watch-fire', 'props/pillar'][seed % 4]
    return ['props/forge', 'props/stone-wall', 'props/watch-fire', 'props/ore', 'props/pillar'][seed % 5]
  }
  if (!props || (size === 1 && seed % 3 === 0)) return native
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
  fill(id)
  mend(id)
  return { fill, mend }
}

/** 以原畫中央無物件的區塊鏡射鋪底，避免重複畫出可穿過的建築。 */
export function paintLandscape(scene: Phaser.Scene, ctx: CanvasRenderingContext2D, map: GameMap, id: string, left: number, top: number) {
  const { width, height } = groundBounds(map)
  const image = (key: string) => scene.textures.get(key).getSourceImage() as HTMLImageElement
  const { fill, mend } = paintMosaic(scene, ctx, map, id)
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
      const list = scenery[biome(id, y)]
      if (!list) continue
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

const regionalTint: Record<string, string> = {
  dungeon: '#2d0e0450',
  crypt: '#062c352c',
  vault: '#2609342c',
  highlands: '#c8832c17',
}

export function paintInteriors(ctx: CanvasRenderingContext2D, map: GameMap, id: string, outdoors = false) {
  if (!outdoors && regionalTint[id]) {
    ctx.fillStyle = regionalTint[id]
    const reach = (map.width + map.height) * TILE.width / 2
    ctx.fillRect(-reach, -TILE.height * 3, reach * 2, reach)
  }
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
  if (id === 'crypt') inlay(ctx, { x: 20, y: 18 }, 4, 4, '#09343868', '#7ac0ac90')
  if (id === 'vault') {
    inlay(ctx, { x: 29, y: 27 }, 5, 4, '#4b205059', '#d4ad67ac')
    lightPool(ctx, { x: 29, y: 27 }, 210, '#bc6dff82')
  }
  if (!outdoors) for (const portal of map.portals) lightPool(ctx, portal.at, 88, '#4ef6ff68')
}

export function hasMasonry(id: string, tile: Tile, terrain: string) {
  return terrain === 'building' && (['vault', 'crypt', 'dungeon', 'keep'].includes(id) || !!roomAt(id, tile))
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
  const shade: Record<string, string> = { vault: '#31253f99', crypt: '#1b333799', keep: '#37394577', dungeon: '#3e251e88' }
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.translate(32, 32)
    ctx.transform(side, -.5, 0, 1, 0, 0)
    ctx.drawImage(source, w / 4, h / 4, w / 2, h / 2, 0, 0, 32, 32)
    ctx.fillStyle = shade[id] ?? '#65422980'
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
  ctx.fillStyle = shade[id] ?? '#65422980'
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

/** 相機與地面共用世界座標。分段重疊兩個世界像素，讓分數縮放時的邊緣仍有相鄰地景。 */
export function groundBounds(map: GameMap) {
  const padX = 160, padY = 80
  const left = -map.height * TILE.width / 2 - padX
  const top = -TILE.height / 2 - BUILDING_HEIGHT - padY
  const width = (map.width + map.height) * TILE.width / 2 + padX * 2
  const height = (map.width + map.height) * TILE.height / 2 + BUILDING_HEIGHT + PANEL_HEIGHT + padY * 2
  const density = 1.5, maxWidth = 2048, overlap = 2
  const strips = []
  for (let offset = 0; offset < width; offset += maxWidth - overlap) {
    const span = Math.min(maxWidth, width - offset)
    strips.push({ offset, width: span, pixelWidth: span * density, pixelHeight: height * density })
    if (offset + span === width) break
  }
  return { left, top, width, height, strips }
}

type Obstacle = Pick<Phaser.GameObjects.Image,
  'x' | 'y' | 'depth' | 'alpha' | 'displayOriginX' | 'displayOriginY' | 'scaleX' | 'scaleY'>

/** 建築佔格可能超出裝飾圖。點擊時只對前方輪廓內的位置，換算回未旋轉的原圖取樣。 */
export function foregroundCovers(
  image: Obstacle, tiles: Tile[], world: Point, depth: number, alphaAt: (x: number, y: number) => number | null,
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
