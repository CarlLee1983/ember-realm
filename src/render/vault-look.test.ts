import { expect, test } from 'vitest'
import { isWalkable, type Tile } from '../core/map'
import { world } from '../data/world'
import { houndTrial } from '../dev-trials'
import { planLandmarks, landmark, decorImages } from './map-decor'
import { depthOf, project } from './iso'
import { drawVaultFixture, isVaultProp, paintVaultRoad, vaultRoad } from './vault-look'

const map = world.maps.vault!
const ruins = planLandmarks(map).filter(tile => map.terrain[tile.y]![tile.x] === 'ruin')

function draw(tile: Tile & { size: number }) {
  const path = landmark('vault', tile, tile.size, 'terrain/ruin-0')
  if (!isVaultProp(path)) throw new Error('沒有庫房物件：' + path)
  const state = { key: '', x: 0, y: 0, originX: .5, originY: .5, width: 0, height: 0, depth: 0 }
  const made: string[] = []
  const shapes: { move?: unknown; points: [number, number][] } = { points: [] }
  const colors: string[] = []
  const gradient = { addColorStop: (_: number, color: string) => colors.push(color) }
  const layer = () => new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => key === 'translate' ? (x: number, y: number) => { shapes.move ??= { x, y } }
      : key === 'moveTo' || key === 'lineTo' ? (x: number, y: number) => shapes.points.push([x, y])
        : key in target ? target[key] : String(key).startsWith('create') ? () => gradient : () => {},
  }) as unknown as CanvasRenderingContext2D
  const scene = {
    textures: {
      exists: (key: string) => made.includes(key),
      get: () => ({ getSourceImage: () => ({ width: 384, height: 384 }) }),
      createCanvas: (key: string) => { made.push(key); return { getContext: layer, refresh: () => {} } },
    },
    add: {
      image: (x: number, y: number, key: string) => {
        Object.assign(state, { x, y, key })
        const image = {
          setOrigin: (originX: number, originY: number) => (Object.assign(state, { originX, originY }), image),
          setDisplaySize: (width: number, height: number) => (Object.assign(state, { width, height }), image),
          setDepth: (depth: number) => (state.depth = depth, image),
          texture: { key },
        }
        return image
      },
    },
  }
  let registered: { tiles: readonly Tile[]; lightKey?: string } | undefined
  drawVaultFixture(scene as never, [layer()], tile, tile.size, path, (_, tiles, lightKey) => { registered = { tiles, lightKey } })
  return { ...state, ...registered!, path, shapes, made, colors }
}

const center = (tile: Tile & { size: number }) => ({ x: tile.x + (tile.size - 1) / 2, y: tile.y + (tile.size - 1) / 2 })

test.each(ruins)('($x, $y) 的物件腳落在佔格的 2:1 菱形中心、不壓扁，擋點擊的就是那幾格', tile => {
  const image = draw(tile)
  const at = project(center(tile))
  expect([image.x, image.y]).toEqual([at.x, at.y])
  expect(image.width).toBe(image.height)
  // 原畫的底座中心都在圖的下半部，左右置中；棺槨斜放，中心偏左。
  expect(image.originY).toBeGreaterThan(.7)
  expect(image.originX).toBeGreaterThan(.35)
  expect(image.originX).toBeLessThanOrEqual(.5)
  expect(image.depth).toBe(depthOf(center(tile)))
  expect(image.tiles).toHaveLength(tile.size * tile.size)
})

test.each(ruins)('($x, $y) 的物件腳下畫接觸陰影與佔格菱形', tile => {
  const { shapes } = draw(tile)
  const at = project(center(tile))
  expect(shapes.move).toEqual(at)
  const half = tile.size * 32
  for (const corner of [[at.x, at.y - half / 2], [at.x + half, at.y], [at.x, at.y + half / 2], [at.x - half, at.y]]) {
    expect(shapes.points).toContainEqual(corner)
  }
})

test('物件換成封印地庫自己的染色圖，原圖不動，光源仍認原圖', () => {
  const originals = new Set(decorImages().map(([key]) => key))
  for (const tile of ruins) {
    const image = draw(tile)
    expect(image.key).toBe('vault-' + image.path)
    expect(originals.has(image.key)).toBe(false)
    expect(image.made).toEqual([image.key])
    expect(image.lightKey).toBe(image.path)
  }
})

test('前室內側兩角的火盆都高過擋在前面的牆，火焰看得到', () => {
  const braziers = ruins.filter(tile => landmark('vault', tile, tile.size, 'terrain/ruin-0') === 'props/watch-fire')
  expect(braziers.map(({ x, y }) => [x, y])).toEqual([[5, 22], [12, 22]])
  // 右角正前方（畫面下方）是高 56 的牆格 (13, 23)，牆頂尖端在它格心上方 16 + 56 像素。
  const wall = { x: 13, y: 23 }
  expect(isWalkable(map, wall)).toBe(false)
  const image = draw(braziers[1]!)
  expect(project(wall).x).toBe(image.x)
  // 原圖 384 高，火焰尖端在第 12 列。
  const flame = image.y - (image.originY - 12 / 384) * image.height
  expect(flame).toBeLessThan(project(wall).y - 72 - 16)
})

test('火盆、鍛爐與晶礦腳下鋪自己的光，其他物件不發光', () => {
  const glow = (path: string) => ruins.filter(tile => landmark('vault', tile, tile.size, 'terrain/ruin-0') === path)
    .map(tile => draw(tile).colors.filter(color => color === '#ff872289' || color === '#cc76f469'))
  expect(glow('props/watch-fire')).toEqual(Array(2).fill(['#ff872289']))
  expect(glow('props/forge')).toEqual([['#ff872289']])
  expect(glow('props/ore')).toEqual(Array(4).fill(['#cc76f469']))
  expect(glow('props/statue')).toEqual(Array(4).fill([]))
})

test('沒有道路或首領生成點的圖不鋪石道', () => {
  expect(vaultRoad(houndTrial().maps.vault!)).toEqual([])
  expect(vaultRoad({ ...map, bossSpawns: [] })).toEqual([])
})

test('石道兩格寬，從前室一路鋪到巨像腳邊', () => {
  const road = vaultRoad(map)
  const golem = map.bossSpawns[0]!.at
  expect([...new Set(road.map(tile => tile.x))].sort((a, b) => a - b)).toEqual([golem.x, golem.x + 1])
  const rows = [...new Set(road.map(tile => tile.y))].sort((a, b) => a - b)
  expect(rows).toEqual(Array.from({ length: 27 - golem.y }, (_, i) => golem.y + 1 + i))
  expect(road).toHaveLength(rows.length * 2)
  expect(road.every(tile => isWalkable(map, tile))).toBe(true)
  // 最南端落在前室裡。
  expect(rows.at(-1)).toBe(27)
})

test('石道的石板逐格畫在地面上', () => {
  const filled: unknown[] = []
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => key === 'translate' ? (x: number, y: number) => filled.push({ x, y }) : key in target ? target[key] : () => {},
  }) as unknown as CanvasRenderingContext2D
  paintVaultRoad(ctx, map)
  expect(filled).toEqual(vaultRoad(map).map(project))
})

test('熔核監工層首領石道、石柱與前室火盆共用擺放與 core 調色', () => {
  const core = world.maps.core!
  const road = vaultRoad(core)
  const boss = core.bossSpawns[0]!.at
  expect([...new Set(road.map(tile => tile.x))].sort((a, b) => a - b)).toEqual([boss.x - 1, boss.x])
  expect(road.every(tile => isWalkable(core, tile))).toBe(true)
  const coreRuins = planLandmarks(core).filter(tile => core.terrain[tile.y]![tile.x] === 'ruin')
  expect(coreRuins.map(tile => landmark('core', tile, tile.size, 'terrain/ruin-0')).sort())
    .toEqual([...Array(8).fill('props/pillar'), ...Array(2).fill('props/watch-fire')].sort())
  const made: string[] = []
  const scene = {
    textures: {
      exists: (key: string) => made.includes(key),
      get: () => ({ getSourceImage: () => ({ width: 384, height: 384 }) }),
      createCanvas: (key: string) => { made.push(key); return { getContext: () => new Proxy({}, { get: () => () => {} }), refresh: () => {} } },
    },
    add: {
      image: (_x: number, _y: number, key: string) => {
        const image = { key, setOrigin: () => image, setDisplaySize: () => image, setDepth: () => image, texture: { key } }
        return image
      },
    },
  }
  const layer = () => new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => key in target ? target[key] : String(key).startsWith('create') ? () => ({ addColorStop: () => {} }) : () => {},
  }) as unknown as CanvasRenderingContext2D
  drawVaultFixture(scene as never, [layer()], coreRuins[0]!, coreRuins[0]!.size, 'props/pillar', () => {}, 'core')
  expect(made).toEqual(['core-props/pillar'])
})

test('殘燼聖壇首領石道、石柱與前室火盆共用擺放與 altar 調色', () => {
  const altar = world.maps.altar!
  const road = vaultRoad(altar)
  const boss = altar.bossSpawns[0]!.at
  expect([...new Set(road.map(tile => tile.x))].sort((a, b) => a - b)).toEqual([boss.x - 1, boss.x])
  expect(road.every(tile => isWalkable(altar, tile))).toBe(true)
  const altarRuins = planLandmarks(altar).filter(tile => altar.terrain[tile.y]![tile.x] === 'ruin')
  expect(altarRuins.map(tile => landmark('altar', tile, tile.size, 'terrain/ruin-0')).sort())
    .toEqual([...Array(8).fill('props/pillar'), ...Array(2).fill('props/watch-fire')].sort())
  const made: string[] = []
  const scene = {
    textures: {
      exists: (key: string) => made.includes(key),
      get: () => ({ getSourceImage: () => ({ width: 384, height: 384 }) }),
      createCanvas: (key: string) => { made.push(key); return { getContext: () => new Proxy({}, { get: () => () => {} }), refresh: () => {} } },
    },
    add: {
      image: (_x: number, _y: number, key: string) => {
        const image = { key, setOrigin: () => image, setDisplaySize: () => image, setDepth: () => image, texture: { key } }
        return image
      },
    },
  }
  const layer = () => new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => key in target ? target[key] : String(key).startsWith('create') ? () => ({ addColorStop: () => {} }) : () => {},
  }) as unknown as CanvasRenderingContext2D
  drawVaultFixture(scene as never, [layer()], altarRuins[0]!, altarRuins[0]!.size, 'props/pillar', () => {}, 'altar')
  expect(made).toEqual(['altar-props/pillar'])
})

test('深閘閥室首領石道、石柱與前室火盆共用擺放與 cistern 調色', () => {
  const cistern = world.maps.cistern!
  const road = vaultRoad(cistern)
  const boss = cistern.bossSpawns[0]!.at
  expect([...new Set(road.map(tile => tile.x))].sort((a, b) => a - b)).toEqual([boss.x - 1, boss.x])
  expect(road.every(tile => isWalkable(cistern, tile))).toBe(true)
  const cisternRuins = planLandmarks(cistern).filter(tile => cistern.terrain[tile.y]![tile.x] === 'ruin' && tile.y <= 29 && tile.x >= 48)
  expect(cisternRuins.map(tile => landmark('cistern', tile, tile.size, 'terrain/ruin-0')).sort())
    .toEqual([...Array(8).fill('props/pillar'), ...Array(2).fill('props/watch-fire')].sort())
  const made: string[] = []
  const scene = {
    textures: {
      exists: (key: string) => made.includes(key),
      get: () => ({ getSourceImage: () => ({ width: 384, height: 384 }) }),
      createCanvas: (key: string) => { made.push(key); return { getContext: () => new Proxy({}, { get: () => () => {} }), refresh: () => {} } },
    },
    add: {
      image: (_x: number, _y: number, key: string) => {
        const image = { key, setOrigin: () => image, setDisplaySize: () => image, setDepth: () => image, texture: { key } }
        return image
      },
    },
  }
  const layer = () => new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => key in target ? target[key] : String(key).startsWith('create') ? () => ({ addColorStop: () => {} }) : () => {},
  }) as unknown as CanvasRenderingContext2D
  drawVaultFixture(scene as never, [layer()], cisternRuins[0]!, cisternRuins[0]!.size, 'props/pillar', () => {}, 'cistern')
  expect(made).toEqual(['cistern-props/pillar'])
})
