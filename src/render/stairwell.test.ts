import { expect, test } from 'vitest'
import { isWalkable, parseMap } from '../core/map'
import { trainingZones } from '../data/zones'
import { caveStairwellArt, stairwellArt, stairwellArtScale } from '../data/stairwell-art'
import { world } from '../data/world'
import { caveZone } from './cave-zone'
import { dungeonWalls, glazeTint } from './dungeon-terrain'
import { depthOf, project } from './iso'
import { decorImages, paintInteriors } from './map-decor'
import { drawStairwell, pieceDepth, portalLeadsDown, stairwells } from './stairwell'
import { bakedPixels } from './baked-png'

const floors = trainingZones.filter(zone => zone.id === 'dungeon' || zone.id === 'dead-mine' || zone.id === 'dim-temple' || zone.id === 'sluice' || zone.id === 'tower').flatMap(zone => zone.maps.map(each => each.mapId))
const sites = (mapId: string) => stairwells(world.maps[mapId]!, mapId)

test('地城四層、礦坑三層、聖殿三層、逆潮水道兩層與回燈塔七層的上下樓口各嵌一座石階；背後沒有牆的南口不算樓口', () => {
  expect(floors.map(mapId => [mapId, sites(mapId).map(({ kind, to }) => kind + '>' + to).sort()])).toEqual([
    ['dungeon', ['down>foundry', 'up>field']],
    ['foundry', ['down>crypt', 'up>dungeon']],
    ['crypt', ['down>vault', 'up>foundry']],
    ['vault', ['up>crypt']],
    ['mine', ['down>shaft', 'up>wastes']],
    ['shaft', ['down>core', 'up>mine']],
    ['core', ['up>shaft']],
    ['temple', ['down>sanctum', 'up>canyon']],
    ['sanctum', ['down>altar', 'up>temple']],
    ['altar', ['up>sanctum']],
    ['sluice', ['down>cistern']],
    ['cistern', ['up>sluice']],
    ['tower', ['up>tower-2f']],
    ['tower-2f', ['down>tower', 'up>tower-3f']],
    ['tower-3f', ['down>tower-2f', 'up>tower-4f']],
    ['tower-4f', ['down>tower-3f', 'up>tower-5f']],
    ['tower-5f', ['down>tower-4f', 'up>tower-6f']],
    ['tower-6f', ['down>tower-5f', 'up>tower-top']],
    ['tower-top', ['down>tower-6f']],
  ])
})

test('其他地圖的切換點不換成嵌牆石階', () => {
  const others = Object.keys(world.maps).filter(id => !floors.includes(id))
  expect(others).toContain('shoal')
  expect(others.flatMap(sites)).toEqual([])
})

const everySite = floors.flatMap(mapId => sites(mapId).map(site => ({ mapId, ...site })))

test.each(everySite)('$mapId 往 $to：下樓口 2×3、上樓口兩格寬，每一格都換到同一層', ({ mapId, kind, rows, at, to }) => {
  const map = world.maps[mapId]!
  // 1F 通野外的另有南口（地圖最下排），背後沒有牆，不算樓口；礦坑 1F 南口同理通荒原山脊東側。
  const cells = map.portals.filter(portal => portal.to === to && !((to === 'field' || to === 'wastes') && portal.at.y === map.height - 1)).map(({ at }) => `${at.x},${at.y}`)

  expect(rows).toBe(kind === 'down' ? 3 : 1)

  expect(cells.sort()).toEqual(Array.from({ length: rows }, (_, dy) => [`${at.x},${at.y + dy}`, `${at.x + 1},${at.y + dy}`]).flat().sort())
})

test.each(everySite)('$mapId 往 $to 嵌在一段直牆裡：門洞兩格與兩側各一格都是實牆', ({ mapId, at }) => {
  const behind = [-1, 0, 1, 2].map(dx => isWalkable(world.maps[mapId]!, { x: at.x + dx, y: at.y - 1 }))

  expect(behind).toEqual([false, false, false, false])
})

test('背後不是兩格實牆、或下樓口排數不是三的切換點不嵌牆', () => {
  const portal = { to: 'next', arrival: { x: 0, y: 0 } }
  const room = (rows: string[], cells: [number, number][], stairsDown?: boolean) => ({
    ...parseMap(rows, { x: 0, y: 3 }, [], { name: '' }),
    portals: cells.map(([x, y]) => ({ ...portal, at: { x, y }, stairsDown })),
  })
  const walled = ['####', ',,,,', ',,,,', ',,,,']
  expect(stairwells(room(walled, [[1, 1], [2, 1]]), 'dungeon')).toHaveLength(1)
  expect(stairwells(room(['#,##', ...walled.slice(1)], [[1, 1], [2, 1]]), 'dungeon')).toEqual([])
  // 同樣的格局放在非樓梯地城不嵌牆；上下相疊的兩格不是兩格寬。
  expect(stairwells(room(walled, [[1, 1], [2, 1]]), 'shoal')).toEqual([])
  expect(stairwells(room(walled, [[1, 1], [1, 2]]), 'dungeon')).toEqual([])
  expect(stairwells(room(walled, [[1, 1]]), 'dungeon')).toEqual([])
  expect(stairwells(room(walled, [[1, 1], [2, 1], [1, 2], [2, 2]], true), 'dungeon')).toEqual([])
})

test('stairsDirection 優先決定樓梯繪製方向與排數，與 stairsDown 探索旗標脫鉤', () => {
  const portal = { to: 'next', arrival: { x: 0, y: 0 } }
  const room = (rows: string[], cells: [number, number][], flags: { stairsDown?: boolean; stairsDirection?: 'up' | 'down' }) => ({
    ...parseMap(rows, { x: 0, y: 3 }, [], { name: '' }),
    portals: cells.map(([x, y]) => ({ ...portal, at: { x, y }, ...flags })),
  })
  const walled = ['####', ',,,,', ',,,,', ',,,,']
  expect(stairwells(room(walled, [[1, 1], [2, 1]], { stairsDown: true, stairsDirection: 'up' }), 'dungeon')).toEqual([
    { kind: 'up', rows: 1, at: { x: 1, y: 1 }, to: 'next' },
  ])
  expect(stairwells(room(walled, [[1, 1], [2, 1], [1, 2], [2, 2], [1, 3], [2, 3]], { stairsDirection: 'down' }), 'dungeon')).toEqual([
    { kind: 'down', rows: 3, at: { x: 1, y: 1 }, to: 'next' },
  ])
  expect(stairwells(room(walled, [[1, 1], [2, 1]], { stairsDirection: 'down' }), 'dungeon')).toEqual([])
})

test('portalLeadsDown 優先讀 stairsDirection，缺省回退 leadsDown', () => {
  expect(portalLeadsDown('tower', { at: { x: 1, y: 1 }, to: 'tower-2f', arrival: { x: 1, y: 1 }, stairsDown: true, stairsDirection: 'up' })).toBe(false)
  expect(portalLeadsDown('tower-2f', { at: { x: 1, y: 1 }, to: 'tower', arrival: { x: 1, y: 1 }, stairsDirection: 'down' })).toBe(true)
  expect(portalLeadsDown('mine', { at: { x: 1, y: 1 }, to: 'shaft', arrival: { x: 1, y: 1 } })).toBe(true)
  expect(portalLeadsDown('vault', { at: { x: 1, y: 1 }, to: 'crypt', arrival: { x: 1, y: 1 } })).toBe(false)
})

test.each(everySite.filter(({ mapId, at }) => !caveZone(world.maps[mapId]!, mapId)(at.x, at.y)))('$mapId 往 $to 背後的兩格牆讓給石階：不掛火把、鐵窗、壁柱與陳設', ({ mapId, at }) => {
  const behind = dungeonWalls(world.maps[mapId]!, mapId).filter(wall => wall.y === at.y - 1 && (wall.x === at.x || wall.x === at.x + 1))

  expect(behind.map(wall => [wall.gate, wall.torch, wall.alcove, wall.pilaster, wall.prop])).toEqual(Array(2).fill([true, undefined, undefined, undefined, undefined]))
})

test('門洞的深度跟同一格的牆相同：門前一格的角色蓋過它，門後的角色被它蓋住', () => {
  const at = { x: 10, y: 10 }
  const gates = [...stairwellArt.up.pieces, ...stairwellArt.down.pieces].filter(piece => piece.layer === 'cell' && piece.dy === -1)
  expect(gates).toHaveLength(4)
  for (const piece of gates) {
    const wall = { x: at.x + piece.dx, y: at.y - 1 }
    expect(pieceDepth(at, piece)).toBeGreaterThan(depthOf({ x: wall.x, y: wall.y - 1 }))
    expect(pieceDepth(at, piece)).toBeLessThan(depthOf({ x: wall.x, y: wall.y + 1 }))
  }
})

test('上樓口高出地面的石階壓在自己那一格的角色下面，下樓口往下的石階壓在所有角色下面', () => {
  const at = { x: 10, y: 10 }
  const steps = stairwellArt.up.pieces.filter(piece => piece.layer === 'cell' && piece.dy === 0)
  expect(steps).toHaveLength(2)
  for (const piece of steps) {
    const cell = { x: at.x + piece.dx, y: at.y }
    expect(pieceDepth(at, piece)).toBeLessThan(depthOf(cell))
    expect(pieceDepth(at, piece)).toBeGreaterThan(depthOf({ x: cell.x - 1, y: cell.y }))
  }
  expect(stairwellArt.down.pieces.filter(piece => piece.layer === 'cell' && piece.dy >= 0)).toEqual([])
  for (const piece of stairwellArt.down.pieces.filter(piece => piece.layer === 'floor')) expect(pieceDepth(at, piece)).toBeLessThan(0)
})

/** 假場景記下每一片切片的擺法。 */
function drawn(kind: 'up' | 'down', tint: number, cave = false) {
  const pieces: { x: number; key: string; originX: number; tint: number; wall: unknown }[] = []
  const scene = {
    textures: { get: () => ({ has: () => false, add: () => {} }) },
    add: {
      image: (x: number, _y: number, key: string) => {
        const state = { x, key, originX: .5, tint: 0xffffff }
        const image = {
          state,
          setOrigin: (originX: number) => (state.originX = originX, image),
          setTint: (value: number) => (state.tint = value, image),
          setScale: () => image, setDepth: () => image,
        }
        return image
      },
    },
  }
  drawStairwell(scene as never, { kind, rows: kind === 'down' ? 3 : 1, at: { x: 10, y: 10 }, to: 'next' }, { tint, cave },
    (image, wall) => pieces.push({ ...(image as unknown as { state: { x: number; key: string; originX: number; tint: number } }).state, wall }))
  return pieces
}

// 石階與矮牆貼著地面，角色站在旁邊不該讓它們淡出。
test.each(['up', 'down'] as const)('%s 樓口只有門洞的兩片指到背後的牆格，跟著那面牆淡出並擋住點擊', kind => {
  const walls = drawn(kind, 0xffffff).flatMap(piece => piece.wall ?? []) as { x: number; y: number }[]

  expect(walls.sort((a, b) => a.x - b.x)).toEqual([{ x: 10, y: 9 }, { x: 11, y: 9 }])
})

test.each(['up', 'down'] as const)('%s 樓口的切片以水平中心定位，淡出判定才不會偏半格', kind => {
  const origin = project({ x: 10, y: 10 })

  expect(drawn(kind, 0xffffff).map(piece => [piece.originX, piece.x]))
    .toEqual(stairwellArt[kind].pieces.map(piece => [.5, origin.x + piece.x + piece.w / stairwellArtScale / 2]))
})

// 右半的切片畫在右側牆格（樓口左上格起算 32 像素處開始）上面，不往左多蓋一點，縮放後交界處會透出那面牆。
test('右半的切片向左越過牆格交界，蓋住左半的邊緣', () => {
  const right = Object.values(stairwellArt).flatMap(({ pieces }) => pieces.filter(piece => piece.layer === 'cell' && piece.dx === 1))

  expect(right).toHaveLength(3)
  for (const piece of right) expect(piece.x).toBeLessThan(piece.dy < 0 ? 32 : 0)
})

// 兩片只靠相接時，縮放取樣讓雙方邊緣都半透明，門洞左緣會透出地磚成一條直縫。
// 合成後的像素看不出來，所以單獨檢查貼地層：左半片的洞壁從 x = -.24（畫面 8.5 像素）起。
test('地面以下，貼地層沒有半透明欄，且墊到門洞左半片底下兩像素', async () => {
  const files = import.meta.glob('/public/detail/props/stairwell-down.png', { query: '?inline', import: 'default', eager: true }) as Record<string, string>
  const { width, data } = await bakedPixels(Object.values(files)[0]!)
  const floor = stairwellArt.down.pieces.find(piece => piece.layer === 'floor')!
  const alpha = (sx: number, sy: number) =>
    data[((floor.v + Math.floor((sy - floor.y) * stairwellArtScale)) * width + floor.u + Math.floor((sx - floor.x) * stairwellArtScale)) * 4 + 3]

  for (const sy of [-4.25, 1.75, 7.75]) {
    expect([6.25, 6.75, 7.25, 7.75, 8.25, 8.75, 9.25].map(sx => alpha(sx, sy))).toEqual(Array(7).fill(255))
  }
})

test('石階照樓層的牆面色調染色，四層不另存圖', () => {
  const tints = ['dungeon', 'crypt', 'vault'].map(glazeTint)
  expect(new Set(tints).size).toBe(3)
  expect(glazeTint('foundry')).toBe(glazeTint('dungeon'))
  const [crypt, vault] = [tints[1]!, tints[2]!].map(tint => [tint >> 16, tint >> 8 & 255, tint & 255])
  expect(crypt![0]).toBeLessThan(crypt![2]!)
  expect(vault![1]).toBeLessThan(vault![2]!)
  expect(drawn('down', tints[1]!).map(piece => piece.tint)).toEqual(Array(stairwellArt.down.pieces.length).fill(tints[1]))
})

// 門洞所在的牆面高 56：左上角在樓口左上格格心上方 16 + 56 像素。
test('門樓與內牆同高，不凸出牆頂', () => {
  for (const { pieces } of Object.values(stairwellArt)) {
    for (const piece of pieces) expect(piece.y).toBeGreaterThanOrEqual(-72)
  }
})

test.each(['up', 'down'] as const)('岩壁上的 %s 樓口畫另一套切片', kind => {
  expect(drawn(kind, 0xffffff, true).map(piece => piece.key)).toEqual(Array(caveStairwellArt[kind].pieces.length).fill(`props/stairwell-${kind}-cave`))
  expect(drawn(kind, 0xffffff).map(piece => piece.key)).toEqual(Array(stairwellArt[kind].pieces.length).fill(`props/stairwell-${kind}`))
})

// 石塊的側面與頂面會伸到拱門右邊成一截灰磚牆；岩壁上的拱門外側要直接接岩石。拱圈與門柱最右到畫面 64。
test.each(['up', 'down'] as const)('岩壁上的 %s 樓口在拱門右側不畫石牆', kind => {
  for (const piece of caveStairwellArt[kind].pieces.filter(piece => piece.layer === 'cell')) expect(piece.x + piece.w / stairwellArtScale).toBeLessThanOrEqual(65)
})

test.each([['石磚', 'stairwell-down', stairwellArt], ['岩壁', 'stairwell-down-cave', caveStairwellArt]] as const)('%s下樓的門洞裡從拱頂到地面線以下每一點都是不透明的黑', async (_, file, art) => {
  const files = import.meta.glob('/public/detail/props/*.png', { query: '?inline', import: 'default' }) as Record<string, () => Promise<string>>
  const { width, data } = await bakedPixels(await files[`/public/detail/props/${file}.png`]!())
  const pieces = [...art.down.pieces].sort((a, b) => Number(a.layer !== 'floor') - Number(b.layer !== 'floor'))
  const bad: string[] = []
  let seen = 0
  // 逐一走過圖檔解析度的畫面點。門洞在牆面上的點 (x, -.5, z) 落在畫面的 ((x + .5) * 32, (x - .5) * 16 - z)。
  for (let sx = .25; sx < 52; sx += 1 / stairwellArtScale) {
    const x = sx / 32 - .5
    for (let sy = -40.25; sy < 24; sy += 1 / stairwellArtScale) {
      const z = (x - .5) * 16 - sy
      // 地面以下的洞寬到石階口邊緣（x = -.24）；地面以上避開左側拱圈。x > 1 會被右門柱擋住。
      // 拱頂是起拱線 24、矢高 20、以 x = .5 為中心半寬 .72 的半橢圓；留 3 像素給拱圈石的邊緣。
      const top = 24 + 20 * Math.sqrt(Math.max(0, 1 - ((x - .5) / .72) ** 2)) - 3
      if (x < (z > 0 ? -.18 : -.235) || x > 1 || z < -12 || z > top) continue
      // 右下角被門外的右矮牆（x = 1.24、頂高 6）擋住，那裡看到的不是洞內。
      if (z + 32 * (1.24 - x) <= 7) continue
      // 兩片合成後的顏色與透明度：貼地層先畫，其他蓋上去。
      let color = 0, alpha = 0
      for (const piece of pieces) {
        const i = Math.floor((sx - piece.x) * stairwellArtScale), j = Math.floor((sy - piece.y) * stairwellArtScale)
        if (i < 0 || j < 0 || i >= piece.w || j >= piece.h) continue
        const at = ((piece.v + j) * width + piece.u + i) * 4
        const over = data[at + 3]! / 255
        color = (data[at]! + data[at + 1]! + data[at + 2]!) * over + color * (1 - over)
        alpha = over + alpha * (1 - over)
      }
      seen++
      if (alpha < 1 || color >= 10) bad.push([x.toFixed(3), z.toFixed(1), Math.round(color), alpha.toFixed(2)].join(' '))
    }
  }
  expect(seen).toBeGreaterThan(5000)
  expect(bad).toEqual([])
})

test('嵌牆樓口的切換點不再鋪青色光暈，其他出口照舊', () => {
  const lit: unknown[] = []
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => key === 'translate' ? (x: number, y: number) => lit.push({ x, y }) : key in target ? target[key] : String(key).startsWith('create') ? () => ({ addColorStop: () => {} }) : () => {},
  }) as unknown as CanvasRenderingContext2D
  const map = world.maps.dungeon!

  paintInteriors(ctx, map, 'dungeon')

  expect(lit).not.toContainEqual(project(map.portals.find(portal => portal.to === 'foundry')!.at))
  expect(lit).toContainEqual(project(map.portals.find(portal => portal.to === 'field' && portal.at.y === map.height - 1)!.at))
})

test('石階圖跟著地圖裝飾一起載入，切片都在圖內，兩套解碼後不到 4 MB', async () => {
  const files = import.meta.glob('/public/{detail,illustrations}/props/stairwell-*.png', { query: '?inline', import: 'default', eager: true }) as Record<string, string>
  let decoded = 0
  const sets = [...Object.entries(stairwellArt), ...Object.entries(caveStairwellArt).map(([kind, art]) => [kind + '-cave', art] as const)]
  for (const [kind, { width, height, pieces }] of sets) {
    const key = 'props/stairwell-' + kind
    expect(decorImages().map(([each]) => each)).toContain(key)
    const png = atob(files[`/public/detail/${key}.png`]!.split(',')[1]!)
    const read = (offset: number) => [0, 1, 2, 3].reduce((value, i) => value * 256 + png.charCodeAt(offset + i), 0)
    expect([read(16), read(20)]).toEqual([width, height])
    expect(files[`/public/illustrations/${key}.png`]).toBe(files[`/public/detail/${key}.png`])
    for (const piece of pieces) {
      expect(piece.u + piece.w).toBeLessThanOrEqual(width)
      expect(piece.v + piece.h).toBeLessThanOrEqual(height)
    }
    decoded += width * height * 4
  }
  expect(stairwellArtScale).toBe(2)
  // 石磚與岩壁各一套。
  expect(decoded).toBeLessThan(4 * 1024 * 1024)
})
