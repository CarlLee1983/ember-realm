import { artPaths, artUrl } from './art'
import { project, PANEL_HEIGHT } from './iso'
import { expect, test } from 'vitest'
import type Phaser from 'phaser'
import { world } from '../data/world'
import { blockFloors } from '../data/art'
import { groundBounds, hasMasonry, landmark, masonry, obscuresActor, paintLandscape, paintPit, paintPitDepth, pitEdges, planLandmarks, preloadMapDecor, roomAt, summitTree } from './map-decor'
import { isPier } from './waterfront'

test('每張地圖和近野外都有獨立地景，換區前已排入載入佇列', () => {
  const urls: string[] = []
  preloadMapDecor({ load: { image: (_key: string, url: string) => urls.push(url) } } as unknown as Phaser.Scene)
  for (const id of [...Object.keys(world.maps), 'meadow']) {
    expect(urls).toContain(`/detail/maps/${id}.png`)
  }
  expect(urls.filter(url => url.startsWith('/detail/maps/'))).toHaveLength(14)
  expect(urls).toContain('/detail/props/bank-flora.png')
  expect(urls).toContain('/detail/props/ridge-growth.png')
  expect(urls).toContain('/detail/props/mooring.png')
  expect(urls.filter(url => url.startsWith('/detail/props/'))).toHaveLength(36)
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

test('高地獵營、墓廊和封印地庫不會誤用民宅圖', () => {
  for (const id of ['highlands', 'crypt', 'vault']) {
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
  expect(hasMasonry('crypt', { x: 20, y: 18 }, 'stone')).toBe(false)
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
    let end = 0, pixels = 0
    for (const strip of bounds.strips) {
      expect(strip.offset).toBe(end ? end - 2 : 0)
      expect(strip.width).toBeLessThanOrEqual(2048)
      expect(strip.pixelWidth).toBe(strip.width * 1.5)
      expect(strip.pixelHeight).toBe(height * 1.5)
      expect(Number.isInteger(strip.offset * 1.5)).toBe(true)
      expect(Math.max(strip.pixelWidth, strip.pixelHeight)).toBeLessThanOrEqual(4096)
      pixels += strip.pixelWidth * strip.pixelHeight
      end = strip.offset + strip.width
    }
    expect(end).toBe(width)
    expect(pixels).toBeLessThanOrEqual(16_000_000)
  }
})

test('樹冠擋住角色時淡出並讓點擊穿透，角色離開後恢復遮擋', () => {
  const front = { depth: 10, x: 0, y: 160, displayWidth: 120, displayHeight: 110, originY: .84 }
  expect(obscuresActor(front, project({ x: 4, y: 4 }))).toBe(true)
  expect(obscuresActor(front, project({ x: 3, y: 3 }))).toBe(true)
  expect(obscuresActor(front, project({ x: 6, y: 6 }))).toBe(false)
  expect(obscuresActor(front, project({ x: 1, y: 6 }))).toBe(false)
})

test('荒原首領旁的四格深坑共用岩壁，只沿外圈鋪碎石', () => {
  const { wastes } = world.maps
  const edges = pitEdges(wastes, { x: 8, y: 48 })
  expect(edges).toEqual(expect.arrayContaining([[-1, 0], [0, -1]]))
  expect(edges).toHaveLength(2)
  expect(pitEdges(wastes, { x: 9, y: 49 })).toEqual(expect.arrayContaining([[1, 0], [0, 1]]))
  expect(pitEdges(wastes, { x: 7, y: 48 })).toEqual([])
})

test('地形紋理鍵完整對應 30 張高解析地磚與四種連續材質', () => {
  const paths = artPaths.filter(key => key.startsWith('terrain/'))
  const files = Object.keys(import.meta.glob('/public/detail/terrain/*.png')).map(file => file.slice('/public'.length))
  expect(paths).toHaveLength(34)
  for (const name of ['strata', 'spring-water', 'riverbed', 'pier-oak']) expect(paths).toContain('terrain/' + name)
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
  paintPit(ctx, world.maps.wastes, { x: 8, y: 48 }, rock)
  expect(stones).toHaveLength(12)
  paintPit(ctx, world.maps.wastes, { x: 9, y: 49 }, rock)
  expect(stones).toHaveLength(24)
  expect(opacity.every(a => a > .4 && a < .9)).toBe(true)
  expect(new Set(stones.map(args => args[2])).size).toBeGreaterThan(8)
  expect(Math.max(...stones.slice(12).map(args => args[3]))).toBeLessThan(Math.min(...stones.slice(0,12).map(args => args[3])))
})

test('鏽蝕荒原的斷牆只留下牆段和崩落的岩石，沒有成排營火或可穿越的拱門', () => {
  const map = world.maps.wastes
  const ruins = planLandmarks(map).filter(p => map.terrain[p.y][p.x] === 'ruin')
  const paths = ruins.map(p => landmark('wastes', p, p.size, 'terrain/ruin-1'))
  expect(new Set(paths)).toEqual(new Set(['terrain/ruin-0', 'props/canyon-rock']))
  const rocks = ruins.filter((_, i) => paths[i] === 'props/canyon-rock')
  for (const rock of rocks) {
    expect(rocks.some(p => Math.abs(p.x - rock.x) + Math.abs(p.y - rock.y) === 1), JSON.stringify(rock)).toBe(false)
  }
})

test('近野外和野外深處的旱地樹叢混生闊葉樹與松樹，岸柳留給水邊', () => {
  const map = world.maps.field
  const groves = planLandmarks(map).filter(p => map.terrain[p.y][p.x] === 'building')
  const paths = groves.map(p => landmark('field', p, p.size, 'terrain/building-0'))
  expect(new Set(paths)).toEqual(new Set(['props/ash-tree', 'props/pine']))
})

test('礦坑的零散障礙是採掘設備或礦石，沒有可通行的拱門或孤立的路燈', () => {
  const map = world.maps.mine
  const loose = planLandmarks(map).filter(p => map.terrain[p.y][0] !== 'ruin')
  const props = loose.map(p => landmark('mine', p, p.size, 'terrain/ruin-1'))
  expect(new Set(props)).toEqual(new Set(['props/minecart', 'props/ore']))
})

test('四格深坑共用一個坑口，只在兩側各畫兩段向下的岩層', () => {
  const pits = [{ x: 8, y: 48 }, { x: 9, y: 48 }, { x: 8, y: 49 }, { x: 9, y: 49 }]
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
