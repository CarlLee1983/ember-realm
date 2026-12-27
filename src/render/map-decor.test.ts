import { towerSigns, replyLights } from './tower'
import { cameraScroll } from './view-density'
import { artPaths, artUrl } from './art'
import { project, PANEL_HEIGHT } from './iso'
import { expect, test } from 'vitest'
import type Phaser from 'phaser'
import { world } from '../data/world'
import { physicalMap, withOverland } from '../core/overland'
import { fieldLandmarks } from '../data/field-map'
import { areas, lanes } from '../core/test-crypt'
import type { GameMap } from '../core/map'
import { blockFloors } from '../data/art'
import { channelInlays, portalWarning, seaMarks, groundBounds, paintInteriors, hasMasonry, landmark, masonry, obscuresActor, paintLandscape, paintPit, paintPitDepth, pitEdges, planLandmarks, preloadMapDecor, roomAt, summitTree } from './map-decor'
import { isPier } from './waterfront'
import { groundPieces } from './ground-pieces'
import { floorTheme } from './floors'

test('每張地圖和近野外都有獨立地景，換區前已排入載入佇列', () => {
  const urls: string[] = []
  preloadMapDecor({ load: { image: (_key: string, url: string) => urls.push(url) } } as unknown as Phaser.Scene)
  for (const id of [...Object.keys(world.maps), 'meadow']) {
    // 廢爐鍛坊沿用地城的底圖。
    expect(urls).toContain(`/detail/maps/${floorTheme(id)}.png`)
  }
  expect(urls.filter(url => url.startsWith('/detail/maps/'))).toHaveLength(new Set(Object.keys(world.maps).map(floorTheme)).size + 1)
  expect(urls).toContain('/detail/props/bank-flora.png')
  expect(urls).toContain('/detail/props/ridge-growth.png')
  expect(urls).toContain('/detail/props/mooring.png')
  for (const prop of ['far-sail', 'sea-lamp', 'pennant', 'salt-post', 'chart', 'beacon', 'ballista', 'hull', 'anchor', 'floodgate']) {
    expect(urls).toContain(`/detail/props/${prop}.png`)
  }
  for (const prop of ['field-ground-details', 'oak-tree', 'dead-pine', 'wastes-ruin-masonry', 'wastes-relics', 'dungeon-entrance', 'mine-entrance']) {
    expect(urls).toContain(`/detail/props/${prop}.png`)
  }
  expect(urls.filter(url => url.startsWith('/detail/props/'))).toHaveLength(72)
  expect(new Set(urls).size).toBe(urls.length)
})

test('高解析地景沿用原有取景與鏡射單元大小', () => {
  const scene = { textures: { get: () => ({ getSourceImage: () => ({}) }) } } as unknown as Phaser.Scene
  const noop = () => {}
  for (const [id, map] of Object.entries(world.maps)) {
    const draws: number[][] = []
    const ctx = {
      save: noop, restore: noop, translate: noop, transform: noop, scale: noop, beginPath: noop,
      rect: noop, moveTo: noop, lineTo: noop, closePath: noop, fill: noop, clip: noop, fillRect: noop,
      createLinearGradient: () => ({ addColorStop: noop }),
      drawImage: (_image: unknown, ...args: number[]) => draws.push(args),
    } as unknown as CanvasRenderingContext2D
    const { left, top } = groundBounds(map)
    paintLandscape(scene, ctx, map, id, left, top)
    const crop = ['field', 'marsh', 'canyon'].includes(id) ? [651, 317.8, 567, 266] : [490, 243.6, 784, 347.2]
    crop.forEach((value, i) => expect(draws[0][i], id).toBeCloseTo(value))
    expect(draws[0].slice(4)).toEqual([0, 0, 561, 249])
  }
})

test('大型地標的每個占地格都對應原有的遮擋物，且不重疊、不遺漏', () => {
  for (const [id, map] of Object.entries(world.maps)) {
    const cells: string[] = []
    for (const { x, y, size } of planLandmarks(map)) {
      for (let j = y; j < y + size; j++) {
        for (let i = x; i < x + size; i++) cells.push(`${i},${j}`)
      }
    }
    const expected = map.terrain.flatMap((row, y) => row.flatMap((terrain, x) =>
      blockFloors[terrain] ? [`${x},${y}`] : []))
    expect(cells.sort(), id).toEqual(expected.sort())
    if (id === 'town') expect(planLandmarks(map).some(({ size }) => size > 1)).toBe(true)
  }
})

test('擴建店舖有各自的室內裝飾，原有廣場不會套用室內配置', () => {
  const marks = [
    ['town', 29, 4, 'smith'], ['town', 36, 15, 'bakery'],
    ['ferry', 31, 5, 'shipyard'], ['ferry', 37, 19, 'warehouse'],
    ['keep', 37, 5, 'armory'], ['keep', 40, 19, 'chapel'],
  ] as const
  for (const [mapId, x, y, kind] of marks) {
    expect(roomAt(mapId, { x, y })?.kind).toBe(kind)
    expect(roomAt(mapId, { x: 11, y: 9 })).toBeUndefined()
  }
})

test('高地的岩塊用灰岩，不再擺峽谷的紅岩', () => {
  const map = world.maps.highlands!
  const paths = new Set(planLandmarks(map).map(tile => landmark('highlands', tile, tile.size, 'terrain/building-0')))
  expect(paths).toContain('terrain/cliff-1')
  expect(paths).not.toContain('props/canyon-rock')
})

test('高地獵營、墓廊和礦區不會誤用民宅圖', () => {
  for (const id of ['highlands', 'mine', 'shaft', 'core']) {
    const key = landmark(id, { x: 40, y: 21 }, 2, 'terrain/building-0')
    expect(key, id).not.toBe('terrain/building-0')
  }
})

test('岩台喬木只長在寬闊的草地山脊，接近區塊邊緣也在既有前景載入範圍內', () => {
  for (const id of ['field', 'highlands', 'canyon']) {
    const map = world.maps[id]
    const rocks = planLandmarks(map).filter(p => map.terrain[p.y][p.x] === 'cliff')
    let trees = 0
    for (const p of rocks) {
      const tree = summitTree(id, p, p.size)
      if (!tree) continue
      trees++
      expect(p.size).toBe(3)
      expect(tree.rise + tree.width).toBeLessThan(164)
      expect(summitTree(id, p, p.size)).toEqual(tree)
    }
    if (id === 'canyon') expect(trees).toBe(0)
    else expect(trees).toBeGreaterThan(0)
    expect(trees).toBeLessThan(rocks.length)
  }
})

test('地城與店舖以連續牆面界定不可走的格子，門和露天營地留空', () => {
  expect(hasMasonry('town', { x: 26, y: 3 }, 'building')).toBe(true)
  expect(hasMasonry('town', { x: 26, y: 4 }, 'road')).toBe(false)
  expect(hasMasonry('highlands', { x: 40, y: 21 }, 'building')).toBe(false)
  expect(hasMasonry('crypt', { x: 0, y: 0 }, 'building')).toBe(true)
  expect(hasMasonry('foundry', { x: 0, y: 0 }, 'building')).toBe(true)
  expect(hasMasonry('crypt', { x: 81, y: 81 }, 'stone')).toBe(false)
})

test('渡口只有臨水的道路繪製棧橋，兩座南北橋和東岸碼頭都能看出可走範圍', () => {
  const { ferry } = world.maps
  for (const [x, y] of [[11, 14], [25, 14], [39, 5]]) {
    expect(isPier(ferry, { x, y })).toBe(true)
  }
  expect(isPier(ferry, { x: 10, y: 14 })).toBe(false)
  expect(isPier(ferry, { x: 11, y: 7 })).toBe(false)
})

test('每個地標都使用已預載的物件，各店專屬陳設不重複', () => {
  const loaded = new Set<string>()
  preloadMapDecor({ load: { image: (key: string) => loaded.add(key) } } as unknown as Phaser.Scene)
  const displays = new Set<string>()
  for (const [id, map] of Object.entries(world.maps)) {
    for (const tile of planLandmarks(map)) {
      const path = landmark(id, tile, tile.size, 'terrain/building-0')
      if (path.startsWith('props/')) expect(loaded.has(path), path).toBe(true)
      const room = roomAt(id, tile)
      if (room && tile.y === room.y && tile.x === room.x + 2) displays.add(path)
    }
  }
  expect(displays).toEqual(new Set(['anvil', 'bakery', 'net-rack', 'ferry-cargo', 'weapon-rack', 'altar'].map(name => 'props/' + name)))
})

test('廢爐鍛坊只在廢牆格放認路地標，下樓口大廳是大爐，實牆裡不擺陳設', () => {
  const map = world.maps.foundry
  const paths = planLandmarks(map).filter(p => map.terrain[p.y][p.x] === 'ruin').map(p => [p.size, landmark('foundry', p, p.size, 'terrain/ruin-0')])
  expect(paths.filter(([size]) => size === 3)).toEqual([[3, 'props/forge-dead']])
  expect([...new Set(paths.filter(([size]) => size === 1).map(([, path]) => path))].sort()).toEqual(['props/cinder-heap', 'props/cold-anvil'])
  expect(landmark('foundry', { x: 0, y: 0 }, 3, 'terrain/building-0')).toBe('terrain/building-0')
})

test('沉鐘墓廊每間廳室有認路物件：走道相連的不重樣，同一種至多三間，前廳與大鐘獨一無二', () => {
  const map = world.maps.crypt
  const marks = planLandmarks(map).filter(p => map.terrain[p.y][p.x] === 'ruin')
  const found = Object.fromEntries(Object.entries(areas).map(([name, cells]) => [name,
    [...new Set(marks.filter(p => cells.some(cell => cell.x === p.x && cell.y === p.y)).map(p => landmark('crypt', p, p.size, 'terrain/ruin-0')))]]))
  for (const [name, paths] of Object.entries(found)) {
    expect(paths, name).toHaveLength(1)
    expect(paths[0], name).toMatch(/^props\//)
  }
  for (const [from, to] of lanes) expect(found[from]![0], from + '－' + to).not.toBe(found[to]![0])
  const all = Object.values(found).map(paths => paths[0])
  for (const path of all) expect(all.filter(other => other === path).length, path).toBeLessThanOrEqual(3)
  for (const name of ['前廳', '下樓口大廳']) expect(all.filter(path => path === found[name]![0]), name).toHaveLength(1)
  expect(found.下樓口大廳).toEqual(['props/bell'])
  expect(landmark('crypt', { x: 30, y: 9 }, 3, 'terrain/building-0')).toBe('terrain/building-0')
})

test('封印地庫每間庫房放不同的大型物件認路，首領房是柱子，實牆裡不擺陳設', () => {
  const map = world.maps.vault
  const marks = planLandmarks(map).filter(p => map.terrain[p.y][p.x] === 'ruin')
  const found = (x0: number, y0: number, x1: number, y1: number) =>
    [...new Set(marks.filter(p => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1).map(p => landmark('vault', p, p.size, 'terrain/ruin-0')))]
  expect(found(55, 38, 67, 49)).toEqual(['props/sarcophagus'])
  expect(found(54, 8, 67, 19)).toEqual(['props/bell'])
  expect(found(32, 50, 44, 62)).toEqual(['props/ore'])
  expect(found(30, 27, 43, 39)).toEqual(['props/shrine'])
  expect(found(28, 4, 40, 15)).toEqual(['props/weapon-rack'])
  expect(found(5, 53, 17, 65)).toEqual(['props/statue'])
  expect(found(5, 36, 16, 45)).toEqual(['props/forge'])
  expect(found(5, 22, 12, 29)).toEqual(['props/watch-fire'])
  expect(found(2, 2, 15, 15)).toEqual(['props/pillar'])
  expect(landmark('vault', { x: 0, y: 0 }, 3, 'terrain/building-0')).toBe('terrain/building-0')
})

test('封印地庫的祭壇地紋與紫光鋪在首領房', () => {
  const at: unknown[] = []
  paintInteriors(new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => key === 'translate' ? (x: number, y: number) => at.push({ x, y }) : key in target ? target[key] : String(key).startsWith('create') ? () => ({ addColorStop: () => {} }) : () => {},
  }) as unknown as CanvasRenderingContext2D, world.maps.vault!, 'vault')
  expect(at).toEqual(expect.arrayContaining([project({ x: 8, y: 4 }), project({ x: 8, y: 2 })]))
  expect(at).not.toContainEqual(project({ x: 29, y: 27 }))
})

test('沉鐘墓廊的洞窟廳堂不鑲石磚地紋', () => {
  const at: { x: number; y: number }[] = []
  paintInteriors(new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => key === 'translate' ? (x: number, y: number) => at.push({ x, y }) : key in target ? target[key] : String(key).startsWith('create') ? () => ({ addColorStop: () => {} }) : () => {},
  }) as unknown as CanvasRenderingContext2D, world.maps.crypt!, 'crypt')
  expect(at).toEqual([])
})

test('廢爐鍛坊的室內色調與牆面染色沿用地城', () => {
  const styles = (paint: (ctx: CanvasRenderingContext2D) => void) => {
    const used: unknown[] = []
    paint(new Proxy({} as Record<string | symbol, unknown>, {
      get: (target, key) => key in target ? target[key] : String(key).startsWith('create') ? () => ({ addColorStop: () => {} }) : () => {},
      set: (target, key, value) => { if (key === 'fillStyle') used.push(value); target[key] = value; return true },
    }) as unknown as CanvasRenderingContext2D)
    return used
  }
  const tint = (id: string) => styles(ctx => paintInteriors(ctx, world.maps.foundry!, id))
  // 第一筆是整層的底色，後面的陳設照地圖自己的 id。
  expect(tint('foundry')[0]).toBe(tint('dungeon')[0])
  const wall = (id: string) => styles(context => masonry({ textures: {
    exists: () => false,
    createCanvas: () => ({ context, refresh: () => {} }),
    get: () => ({ getSourceImage: () => ({ width: 64, height: 32 }) }),
  } } as unknown as Phaser.Scene, id))
  expect(wall('foundry')).toEqual(wall('dungeon'))
})

test('高度放得進一張貼圖的地圖不橫切', () => {
  // 64×64 的地面高度超過單張寬度上限 2048，放大後仍在 4096 內。
  const { strips } = groundBounds({ width: 64, height: 64 } as GameMap)
  expect([...new Set(strips.map(strip => strip.offsetY))]).toEqual([0])
})

test('重要地標確實落在可見的實際建築格上', () => {
  for (const [id, expected] of Object.entries({
    town: ['well', 'inn', 'bakery', 'anvil'], ferry: ['boathouse', 'net-rack'], keep: ['tower', 'statue', 'weapon-rack'],
    highlands: ['tent', 'pine'], crypt: ['sarcophagus', 'bell', 'pillar'], vault: ['statue'],
  })) {
    const paths = planLandmarks(world.maps[id]).map(tile => landmark(id, tile, tile.size, 'terrain/ruin-0'))
    for (const prop of expected) expect(paths, id).toContain('props/' + prop)
  }
})

test('地圖四端在鏡頭範圍內留有角色、地名和底欄空間，高解析紋理重疊取樣且符合像素上限', () => {
  for (const map of Object.values(world.maps)) {
    const bounds = groundBounds(map)
    const { left, top, width, height } = bounds
    expect(project({ x: 0, y: map.height - 1 }).x - left).toBeGreaterThanOrEqual(180)
    expect(left + width - project({ x: map.width - 1, y: 0 }).x).toBeGreaterThanOrEqual(180)
    expect(-top).toBeGreaterThanOrEqual(125)
    expect(top + height - PANEL_HEIGHT - project({ x: map.width - 1, y: map.height - 1 }).y).toBeGreaterThanOrEqual(90)
    const rows = [...new Set(bounds.strips.map(strip => strip.offsetY))]
    // 整張放得進一張貼圖的地圖不橫切。
    if (height * 1.5 <= 4096) expect(rows).toEqual([0])
    let bottom = 0
    for (const offsetY of rows) {
      const row = bounds.strips.filter(strip => strip.offsetY === offsetY)
      expect(offsetY).toBe(bottom ? bottom - 2 : 0)
      let end = 0
      for (const strip of row) {
        expect(strip.offset).toBe(end ? end - 2 : 0)
        expect(strip.width).toBeLessThanOrEqual(2048)
        expect(strip.height).toBe(row[0]!.height)
        expect(strip.pixelWidth).toBe(strip.width * 1.5)
        expect(strip.pixelHeight).toBe(strip.height * 1.5)
        expect(Number.isInteger(strip.offset * 1.5) && Number.isInteger(strip.offsetY * 1.5)).toBe(true)
        expect(Math.max(strip.pixelWidth, strip.pixelHeight)).toBeLessThanOrEqual(4096)
        end = strip.offset + strip.width
      }
      expect(end).toBe(width)
      bottom = offsetY + row[0]!.height
    }
    expect(bottom).toBe(height)
    // 只算實際建立成紋理的畫布。切塊的地圖只留蓋得到菱形地面的部分，上限約 128MB。
    const pieces = groundPieces(map)
    const pixels = (pieces.length ? pieces : bounds.strips).reduce((sum, each) => sum + each.pixelWidth * each.pixelHeight, 0)
    expect(pixels).toBeLessThanOrEqual(pieces.length ? 32_000_000 : 16_000_000)
  }
})

test('樹冠擋住角色時淡出並讓點擊穿透，角色離開後恢復遮擋', () => {
  const front = { depth: 10, x: 0, y: 160, displayWidth: 120, displayHeight: 110, originY: .84 }
  expect(obscuresActor(front, project({ x: 4, y: 4 }))).toBe(true)
  expect(obscuresActor(front, project({ x: 3, y: 3 }))).toBe(true)
  expect(obscuresActor(front, project({ x: 6, y: 6 }))).toBe(false)
  expect(obscuresActor(front, project({ x: 1, y: 6 }))).toBe(false)
})

test('荒原的四格深坑共用岩壁，只沿外圈鋪碎石', () => {
  const { wastes } = world.maps
  const edges = pitEdges(wastes, { x: 30, y: 6 })
  expect(edges).toEqual(expect.arrayContaining([[-1, 0], [0, -1]]))
  expect(edges).toHaveLength(2)
  expect(pitEdges(wastes, { x: 31, y: 7 })).toEqual(expect.arrayContaining([[1, 0], [0, 1]]))
  expect(pitEdges(wastes, { x: 29, y: 6 })).toEqual([])
})

test('地形紋理鍵完整對應 30 張高解析地磚與七種連續材質', () => {
  const paths = artPaths.filter(key => key.startsWith('terrain/'))
  const files = Object.keys(import.meta.glob('/public/detail/terrain/*.png')).map(file => file.slice('/public'.length))
  expect(paths).toHaveLength(37)
  for (const name of ['strata', 'spring-water', 'riverbed', 'pier-oak', 'trail-paving', 'trail-gravel', 'trail-stones']) expect(paths).toContain('terrain/' + name)
  expect(paths.map(artUrl).sort()).toEqual(files.sort())
})

test('石牆用高密度畫布，從四倍石板中央取材，牆帽保持單格大小', () => {
  const draws: number[][] = []
  const noop = () => {}
  const context = {
    save: noop, restore: noop, scale: noop, translate: noop, transform: noop, fillRect: noop,
    beginPath: noop, moveTo: noop, lineTo: noop, fill: noop,
    drawImage: (_image: unknown, ...args: number[]) => draws.push(args),
  }
  const scene = { textures: {
    exists: () => false,
    createCanvas: (_key: string, width: number, height: number) => {
      expect(width).toBeGreaterThanOrEqual(128)
      expect(height).toBe(width)
      return { context, refresh: noop }
    },
    get: () => ({ getSourceImage: () => ({ width: 256, height: 128 }) }),
  } } as unknown as Phaser.Scene
  expect(masonry(scene, 'vault')).toBe('wall-vault')
  expect(draws[0]).toEqual([64, 32, 128, 64, 0, 0, 32, 32])
  expect(draws.at(-1)).toEqual([0, 0, 64, 32])
})

test('深坑遠側與近側沿用有透明輪廓的完整岩石', () => {
  const rock = { width: 256, height: 256 } as HTMLImageElement
  const stones: number[][] = []
  const opacity: number[] = []
  const noop = () => {}
  const ctx = {
    save: noop, restore: noop, translate: noop, scale: noop, beginPath: noop,
    lineTo: noop, moveTo: noop, stroke: noop, fillRect: noop, fill: noop, ellipse: noop,
    createRadialGradient: () => ({ addColorStop: noop }),
    drawImage: (image: HTMLImageElement, ...args: number[]) => {
      expect(image).toBe(rock)
      expect(args).toHaveLength(4)
      opacity.push(ctx.globalAlpha)
      stones.push(args)
    },
  } as unknown as CanvasRenderingContext2D
  paintPit(ctx, world.maps.wastes, { x: 30, y: 6 }, rock)
  expect(stones).toHaveLength(12)
  paintPit(ctx, world.maps.wastes, { x: 31, y: 7 }, rock)
  expect(stones).toHaveLength(24)
  expect(opacity.every(a => a > .4 && a < .9)).toBe(true)
  expect(new Set(stones.map(args => args[2])).size).toBeGreaterThan(8)
  expect(Math.max(...stones.slice(12).map(args => args[3]))).toBeLessThan(Math.min(...stones.slice(0,12).map(args => args[3])))
})

test('鏽蝕荒原的斷牆交由連續斷牆管線繪製，不再穿插突兀的橘紅砂岩或拱門', () => {
  const map = world.maps.wastes
  const ruins = planLandmarks(map).filter(p => map.terrain[p.y][p.x] === 'ruin')
  const paths = ruins.map(p => landmark('wastes', p, p.size, 'terrain/ruin-1'))
  expect(new Set(paths)).toEqual(new Set(['terrain/ruin-0']))
})

test('近野外和野外深處的旱地樹叢混生闊葉樹、老橡樹、松樹與暗色冷杉，岸柳留給水邊；具名據點落在地標資料指定的建物格', () => {
  const map = world.maps.field
  const groves = planLandmarks(map).filter(p => map.terrain[p.y][p.x] === 'building')
  const marks = new Map(fieldLandmarks.flatMap(l => l.props).map(p => [`${p.x},${p.y}`, 'props/' + p.prop]))
  const poiMap = new Map<string, string>()
  const treePaths: string[] = []
  for (const p of groves) {
    const path = landmark('field', p, p.size, 'terrain/building-0')
    const coord = `${p.x},${p.y}`
    if (marks.has(coord)) poiMap.set(coord, path)
    else treePaths.push(path)
  }
  expect(new Set(treePaths)).toEqual(new Set(['props/ash-tree', 'props/oak-tree', 'props/pine', 'props/dead-pine']))
  expect(new Set(marks.values())).toEqual(new Set(['props/tent', 'props/campsite', 'props/tower', 'props/watch-fire']))
  // 每個地標建物都要剛好落在地圖的一塊建物格上。
  expect(poiMap).toEqual(marks)
})

test('礦坑的零散障礙是採掘設備或礦石，沒有可通行的拱門或孤立的路燈', () => {
  const map = world.maps.mine
  const loose = planLandmarks(map).filter(p => map.terrain[p.y][p.x] === 'ruin')
  const props = loose.map(p => landmark('mine', p, p.size, 'terrain/ruin-1'))
  expect(new Set(props)).toEqual(new Set(['props/minecart', 'props/ore']))
})

test('四格深坑共用一個坑口，只在兩側各畫兩段向下的岩層', () => {
  const pits = [{ x: 30, y: 6 }, { x: 31, y: 6 }, { x: 30, y: 7 }, { x: 31, y: 7 }]
  const stone = { width: 1536, height: 768 } as HTMLImageElement
  const noop = () => {}
  let clips = 0, cells = 0
  const faces: number[][] = []
  const ctx = {
    save: noop, restore: noop, beginPath: noop, transform: noop, fill: noop, fillRect: noop,
    rect: () => cells++, clip: () => clips++, createLinearGradient: () => ({ addColorStop: noop }),
    drawImage: (image: HTMLImageElement, ...args: number[]) => {
      expect(image).toBe(stone)
      faces.push(args)
    },
  } as unknown as CanvasRenderingContext2D
  paintPitDepth(ctx, world.maps.wastes, pits, stone)
  expect(cells).toBe(4)
  expect(clips).toBe(1)
  expect(faces).toHaveLength(4)
  const first = faces.splice(0)
  paintPitDepth(ctx, world.maps.wastes, pits.slice(1), stone)
  expect(faces).toEqual(first.slice(2))
})

test('引燈港的四座街廓分辨補給、引燈、祭司與招募，碼頭兩端有航燈', () => {
  const blocks = planLandmarks(world.maps.port)
  const props = blocks.map(p => landmark('port', p, p.size, 'terrain/ruin-0'))
  expect(blocks.flatMap((p, i) => p.size === 3 ? [props[i]] : []))
    .toEqual(['props/boathouse', 'props/beacon', 'props/shrine', 'props/tent'])
  expect(blocks.flatMap((p, i) => p.x === 23 ? [props[i]] : [])).toEqual(['props/sea-lamp', 'props/sea-lamp'])
  expect(props).toContain('props/stall')
  expect(props).toContain('props/weapon-rack')
})

test('鹽寮殘跡依大小分出白鹽樁、網架與石牆', () => {
  const props = planLandmarks(world.maps.shoal).map(p => [p.size, landmark('shoal', p, p.size, 'terrain/ruin-0')])
  expect(new Set(props.map(String)), '三種大小都要出現').toEqual(new Set(['1,props/salt-post', '2,props/net-rack', '3,props/stone-wall']))
})

test('港圖在老引燈人背後，避免把可走的地格畫成牆', () => {
  const chart = planLandmarks(world.maps.port).find(p => landmark('port', p, p.size, 'terrain/ruin-0') === 'props/chart')
  expect(chart).toEqual({ x: 16, y: 6, size: 1 })
})

test('港口水門兩盞航燈和出海旗、匯合後的船塢旗都立在水上', () => {
  for (const id of ['port', 'shoal']) {
    const marks = seaMarks(id)
    for (const mark of marks) expect(world.maps[id].terrain[mark.y][mark.x]).toBe('water')
    expect(marks.some(mark => mark.key === 'pennant' && mark.y >= (id === 'port' ? 21 : 24))).toBe(true)
  }
  expect(seaMarks('port').filter(mark => mark.y <= 2 && mark.key === 'sea-lamp')).toHaveLength(2)
  expect(seaMarks('temple')).toEqual([])
})

test('港心四座街廓的小攤位和陳設各不相同', () => {
  const displays = planLandmarks(world.maps.port).filter(p => p.size === 2)
  const props = displays.map(p => landmark('port', p, p.size, 'terrain/ruin-0'))
  expect(new Set(props).size).toBe(8)
})

test('船塢北段架弩，兩艘破船隔開棧道，斷錨標出船長支路', () => {
  const blocks = planLandmarks(world.maps.dock)
  const positions = (key: string) => blocks.filter(p => landmark('dock', p, p.size, '') === key).map(p => [p.x, p.y])
  expect(positions('props/ballista')).toEqual([[11, 11]])
  expect(positions('props/hull')).toEqual([[20, 6], [15, 18]])
  expect(positions('props/anchor')).toEqual([[29, 18]])
  expect(positions('props/boathouse')).toEqual([[4, 27]])
  expect(positions('props/ferry-cargo')).toEqual([[24, 11]])
  expect(positions('props/net-rack')).toEqual([[31, 7], [16, 27]])
  expect(positions('props/sea-lamp')).toEqual([[39, 9], [36, 27]])
})

test('逆潮水道四座閘口分在東西平台，保留通路', () => {
  const blocks = planLandmarks(world.maps.sluice).filter(p => world.maps.sluice.terrain[p.y][p.x] === 'ruin')
  const gates = blocks.filter(p => landmark('sluice', p, p.size, 'terrain/ruin-0') === 'props/floodgate')
  expect(gates.map(p => [p.x, p.y])).toEqual([[18, 10], [59, 10], [18, 33], [59, 33]])
  expect(gates.every(p => p.size === 3)).toBe(true)
})

test('從引燈港共用同一片戶外圖走到船塢，只有水道與回燈塔的入口格預告危險區', () => {
  const outdoors = withOverland(world)
  const gates = physicalMap(outdoors, 'port').portals
  const warned = gates.filter(gate => portalWarning('port', gate.to, { world: outdoors, at: gate.at }))
  expect(warned.map(gate => gate.to).sort()).toEqual(['sluice', 'sluice', 'tower'])
})

test('船塢通往水道與回燈塔的切換點在換區前都預告死亡代價，回程和其他出口不誤報', () => {
  const gates = world.maps.dock.portals.filter(p => p.to === 'sluice' || p.to === 'tower')
  expect(gates).toHaveLength(3)
  for (const gate of gates) {
    const warning = portalWarning('dock', gate.to)
    expect(warning).toContain('危險區')
    expect(warning).toContain('死亡')
    expect(warning).toContain('經驗')
    expect(warning).toContain('休閒模式不掉裝')
  }
  expect(portalWarning('sluice', 'dock')).toBeUndefined()
  expect(portalWarning('tower', 'dock')).toBeUndefined()
  expect(portalWarning('dock', 'shoal')).toBeUndefined()
})

test('進閘前雙齒刻痕跨越兩欄，在水道入口復現，銅線沿東西支渠與深閘閥室走廊落在石地', () => {
  expect(channelInlays('dock').teeth).toContainEqual({ x: 38.5, y: 29 })
  const { teeth, lines } = channelInlays('sluice')
  expect(teeth).toContainEqual({ x: 39.5, y: 3 })
  for (const [id, set] of [['sluice', lines], ['cistern', channelInlays('cistern').lines]] as const) {
    expect(set.length).toBeGreaterThan(0)
    for (const [a, b] of set) {
      for (let x = a.x; x <= b.x; x++) {
        for (let y = a.y; y <= b.y; y++) expect(['road', 'stone'], `${id} (${x},${y})`).toContain(world.maps[id].terrain[y][x])
      }
    }
  }
})

test('望海臺三盞歪燈分列在玩家兩側，主角站在終點仍能看到回航帆船與三點回光', () => {
  const feet = project({ x: 19, y: 37 })
  const camera = cameraScroll(feet, groundBounds(world.maps['tower-top']), 2, 2)
  const lamps = seaMarks('tower-top').filter(mark => mark.key === 'sea-lamp')
  expect(lamps).toHaveLength(3)
  for (const lamp of lamps) {
    const at = project(lamp)
    expect(Math.abs(at.x - feet.x)).toBeGreaterThan(30)
    expect(Math.abs(lamp.tilt!)).toBeGreaterThan(0)
    expect(Math.abs(lamp.tilt!)).toBeLessThan(.2)
  }
  expect(replyLights).toHaveLength(3)
  for (const light of replyLights) {
    expect(light.x - camera.x).toBeGreaterThan(80)
    expect(light.x).toBeLessThan(feet.x - 150)
    expect(light.y - camera.y).toBeGreaterThan(210)
    expect(light.y - camera.y + 60).toBeLessThan(540 - PANEL_HEIGHT)
  }
})

test('光井兩側為斷牆與石柱，匯流處船刻朝望海臺、斷刃指向塔心', () => {
  const blocks = planLandmarks(world.maps['tower-top'])
  expect(new Set(blocks.map(p => landmark('tower-top', p, p.size, ''))))
    .toEqual(new Set(['props/stone-wall', 'props/pillar', 'props/watch-fire']))
  expect(towerSigns).toEqual([
    { x: 19, y: 28, key: 'blade', dy: -1 },
    { x: 19, y: 32.5, key: 'sail', dy: 1 },
  ])
})

test('兩座碼頭的渡船停在船夫旁的水面', () => {
  for (const id of ['ferry', 'port']) {
    const boatman = world.maps[id].npcs.find(npc => npc.role === 'ferryman')!
    const marks = seaMarks(id)
    for (const mark of marks) expect(world.maps[id].terrain[mark.y][mark.x]).toBe('water')
    const boat = marks.find(mark => mark.key === 'far-sail')!
    expect(Math.max(Math.abs(boat.x - boatman.at.x), Math.abs(boat.y - boatman.at.y))).toBeLessThanOrEqual(4)
  }
})

test('回燈塔的礁岩立在船塢棧橋盡頭外海', () => {
  const entry = world.maps.dock.portals.find(portal => portal.to === 'tower')!.at
  expect(seaMarks('dock')).toEqual([{ x: entry.x - 4, y: entry.y + 1, key: 'reef-tower', size: 168 }])
})
