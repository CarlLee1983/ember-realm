import { afterEach, expect, test, vi } from 'vitest'
import { caveArt } from '../data/cave-art'
import { caveChunk, caveFloors, shadeStep, type CaveId } from '../data/caves'
import { world } from '../data/world'
import { CaveGround, CaveRocks, chunksNear, groundTiles, keepMargin, loadMargin, paintCaveGround, tilesNear } from './cave'
import { groundBounds, regionalTint } from './map-decor'
import { floorTheme } from './floors'
import { project, VIEW } from './iso'

const caves = Object.keys(caveFloors) as CaveId[]

test('只挑鏡頭附近、清單裡有的圖塊', () => {
  const [first] = Object.keys(caveArt.dungeon.chunks)
  const [cx, cy] = first!.split('_').map(Number) as [number, number]
  const scroll = { x: cx * caveChunk, y: cy * caveChunk }
  const near = chunksNear('dungeon', scroll, 0)
  expect(near).toContain(first)
  for (const key of near) {
    const [x, y] = key.split('_').map(Number) as [number, number]
    expect(x * caveChunk).toBeLessThan(scroll.x + VIEW.width)
    expect((x + 1) * caveChunk).toBeGreaterThan(scroll.x)
    expect(y * caveChunk).toBeLessThan(scroll.y + VIEW.height)
    expect((y + 1) * caveChunk).toBeGreaterThan(scroll.y)
    expect(caveArt.dungeon.chunks).toHaveProperty(key)
  }
  expect(chunksNear('dungeon', { x: 1e6, y: 1e6 }, keepMargin)).toEqual([])
})

test.each(caves)('%s 的暗岩蓋在樓層色調之上，和岩壁切片墊的底色一致', id => {
  const map = world.maps[id]!
  const drawn: unknown[] = []
  const context = (): CanvasRenderingContext2D => new Proxy({ canvas: { width: 8, height: 8 } } as Record<string | symbol, unknown>, {
    get: (target, key) => key in target ? target[key]
      : key === 'drawImage' ? (image: unknown) => drawn.push(image)
        : key === 'createPattern' ? () => ({ setTransform: () => {} })
          : String(key).startsWith('create') ? () => ({ addColorStop: () => {} }) : () => {},
    set: (target, key, value) => (key === 'fillStyle' && typeof value === 'string' && drawn.push(value), target[key] = value, true),
  }) as unknown as CanvasRenderingContext2D
  const mask = { width: 0, height: 0, getContext: context }
  vi.stubGlobal('document', { createElement: () => mask })
  vi.stubGlobal('DOMMatrix', class { scale() { return this } })
  const scene = { textures: { get: (key: string) => ({ getSourceImage: () => key }) } }

  paintCaveGround(scene as never, context(), map, id, { left: 0, top: 0, right: 8, bottom: 8 })

  const tint = regionalTint[floorTheme(id)]!
  expect(drawn.indexOf(tint)).toBeGreaterThan(-1)
  // 貼圖的來源在假場景裡是字串，物件只有裁好的暗岩畫布。
  expect(drawn.indexOf(tint)).toBeLessThan(drawn.findIndex(each => typeof each === 'object'))
})

test.each(caves)('%s 的地面分塊蓋滿整個地圖範圍', id => {
  const map = world.maps[id]!
  const { left, top, width, height } = groundBounds(map)
  const tiles = groundTiles(map)
  for (let y = top + 1; y < top + height; y += 97) for (let x = left + 1; x < left + width; x += 97) {
    expect(tiles.some(t => x >= t.left && x < t.right && y >= t.top && y < t.bottom), x + ',' + y).toBe(true)
  }
})

test('地面只畫鏡頭附近的分塊，走遠了釋放，沿邊界來回不重畫', () => {
  const tiles = groundTiles(world.maps.dungeon!)
  const shown = new Set<number>()
  let painted = 0
  const ground = new CaveGround(tiles, tile => {
    const index = tiles.indexOf(tile)
    shown.add(index)
    painted++
    return { pixels: 100, release: () => shown.delete(index) }
  })
  const near = { x: 0, y: 1200 }
  ground.update(near)
  const first = [...shown]
  expect(first.sort()).toEqual(tilesNear(tiles, near, loadMargin).sort())
  expect(ground.pixels).toBe(first.length * 100)
  // 走出載入範圍但還在保留範圍內：不釋放、走回來也不重畫。
  ground.update({ x: near.x + loadMargin, y: near.y })
  ground.update(near)
  expect(painted).toBe(new Set([...first, ...tilesNear(tiles, { x: near.x + loadMargin, y: near.y }, loadMargin)]).size)
  ground.update({ x: 1e6, y: 1e6 })
  expect(shown.size).toBe(0)
  expect(ground.pixels).toBe(0)
})

test.each(caves)('%s 任何鏡頭位置的岩壁加地面解碼都在 170 MB 內', id => {
  const map = world.maps[id]!
  const tiles = groundTiles(map)
  let worst = 0
  for (let y = 0; y < map.height; y += 2) for (let x = 0; x < map.width; x += 2) {
    const at = project({ x, y })
    const scroll = { x: at.x - VIEW.width / 2, y: at.y - VIEW.height / 2 }
    const rock = chunksNear(id, scroll, keepMargin)
      .reduce((sum, key) => sum + caveArt[id].chunks[key]!.width * caveArt[id].chunks[key]!.height, 0)
    const ground = tilesNear(tiles, scroll, keepMargin)
      .reduce((sum, i) => sum + (tiles[i]!.right - tiles[i]!.left) * (tiles[i]!.bottom - tiles[i]!.top) * 1.5 ** 2, 0)
    worst = Math.max(worst, rock + ground)
  }
  // 另有整層共用的陰影圖、土路圖與兩張貼圖。
  const shared = caveArt[id].shade[2] * caveArt[id].shade[3] / shadeStep ** 2 + map.width * map.height * 8 ** 2 + 1024 ** 2 + 512 ** 2
  expect((worst + shared) * 4).toBeLessThan(170 * 1000 * 1000)
})

afterEach(() => vi.unstubAllGlobals())

/** 鏡頭停在 1F 下樓口一帶，附近一定有會遮住角色的岩壁。 */
const overStairs = { x: project({ x: 80, y: 51 }).x - VIEW.width / 2, y: project({ x: 80, y: 51 }).y - VIEW.height / 2 }

/** 假的場景與影像解碼：記下目前還在場上的紋理。 */
function rocks() {
  vi.stubGlobal('Image', class { src = ''; width = 8; height = 8; decode = () => Promise.resolve() })
  const textures = new Set<string>()
  const scene = {
    textures: {
      addImage: (key: string) => (textures.add(key), { key, add: () => {} }),
      remove: (key: string) => textures.delete(key),
    },
    add: {
      image: (x: number, y: number) => {
        const image = { x, y, depth: 0, width: 4000, height: 4000, texture: { key: '' }, frame: { name: '' },
          setOrigin: () => image, setScale: () => image, setDepth: (depth: number) => (image.depth = depth, image), destroy: () => {} }
        return image
      },
    },
  }
  return { textures, caves: new CaveRocks(scene as never, 'dungeon') }
}

test('岩壁只載入鏡頭附近的圖塊，出了保留範圍才釋放紋理', async () => {
  const { caves: rock, textures } = rocks()
  const scroll = overStairs
  rock.update(scroll)
  await vi.waitFor(() => expect(rock.pending).toBe(0))
  expect(textures.size).toBe(chunksNear('dungeon', scroll, loadMargin).length)
  expect(rock.occluders.length).toBeGreaterThan(0)
  expect(rock.occluders.length).toBeLessThan(rock.images.length)

  // 往旁邊挪到最左一欄離開載入範圍、仍在保留範圍內：紋理留著。
  const before = [...textures]
  rock.update({ x: scroll.x + loadMargin, y: scroll.y })
  await vi.waitFor(() => expect(rock.pending).toBe(0))
  expect(before.filter(key => !textures.has(key))).toEqual([])

  rock.update({ x: 1e6, y: 1e6 })
  expect(textures.size).toBe(0)
  expect(rock.pixels).toBe(0)
})
