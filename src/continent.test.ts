import { expect, test } from 'vitest'
import { huntWorld } from './data/hunts'
import { compassWorld, detourWorld } from './core/test-worlds'
import { toWorld, withOverland } from './core/overland'
import { gatesTo } from './core/test-places'
import { continentMapAt, continentOf } from './continent'
import { continentSvg } from './continent-chart'

const continent = continentOf(withOverland(huntWorld), [])!
const summary = (list: readonly { name: string; levels?: { from: number; to: number } }[]) =>
  list.map(({ name, levels }) => levels ? name + ' ' + levels.from + '–' + levels.to : name)

test('大陸是整塊連續戶外的圖幅，四座據點用據點名稱', () => {
  expect([continent.width, continent.height]).toEqual([230, 224])
  expect(summary(continent.settlements)).toEqual(['爐火鎮', '餘燼渡', '灰冠堡', '引燈港'])
})

test('只屬一個區的圖用地圖名稱，分給兩個區的野外用區名', () => {
  expect(summary(continent.areas)).toEqual([
    '近野外 1–5', '野外深處 5–10', '風鳴高地 5–10', '鏽蝕荒原 15–21', '灰沼 27–34', '焦風峽谷 34–41',
    '鏽蝕荒原西岸 15–21', '鹽風灘 50–55', '折桅船塢 55–60',
  ])
  expect(continent.areas.map(area => area.mapId)).toEqual(['field', 'field', 'highlands', 'wastes', 'marsh', 'canyon', 'wastes-west', 'shoal', 'dock'])
})

test('共用野外的兩個區各佔自己那一塊', () => {
  expect(continent.areas.slice(0, 2).map(area => area.rect)).toEqual([{ x: 60, y: 24, width: 72, height: 36 }, { x: 60, y: 60, width: 72, height: 46 }])
})

test('五處通往獨立場景的入口帶名稱、等級段與每個門口的大陸座標', () => {
  // 地城與礦坑各有兩個門口，每個門口兩格寬，記的是第一格。
  const door = (from: string, to: string, cell = 0) => toWorld(withOverland(huntWorld), from, gatesTo(from, to)[cell]!.at)

  expect(continent.entrances).toEqual([
    { mapId: 'dungeon', name: '地城', levels: { from: 10, to: 15 }, doors: [door('field', 'dungeon'), door('field', 'dungeon', 2)] },
    { mapId: 'mine', name: '熄火礦坑', levels: { from: 21, to: 27 }, doors: [door('wastes', 'mine'), door('wastes', 'mine', 2)] },
    { mapId: 'temple', name: '熄燈聖殿', levels: { from: 41, to: 50 }, doors: [door('canyon', 'temple')] },
    { mapId: 'tower', name: '回燈塔', levels: { from: 65, to: 70 }, doors: [door('dock', 'tower')] },
    { mapId: 'sluice', name: '逆潮水道', levels: { from: 60, to: 65 }, doors: [door('dock', 'sluice')] },
  ])
})

test('兩端船夫的往返是同一條航線，從船夫連到對岸落腳點', () => {
  expect(continent.routes).toEqual([{ from: { x: 124, y: 110 }, to: { x: 26, y: 172 } }])
})

test('兩條航線依兩端配對，不依船夫出現的順序', () => {
  const source = compassWorld()
  // 船夫出現的順序是北、南、西、東，兩條航線交錯。
  const pairs = { north: 'west', south: 'east', west: 'north', east: 'south' }
  const maps = { ...source.maps }
  for (const [id, to] of Object.entries(pairs)) {
    const ferryman = { id: id + '-ferryman', role: 'ferryman' as const, name: '船夫', at: { x: 0, y: 0 }, to, arrival: { x: 1, y: 0 } }
    maps[id] = { ...maps[id]!, npcs: [ferryman] }
  }

  expect(continentOf(withOverland({ ...source, maps }), [])!.routes).toEqual([
    { from: { x: 6, y: 0 }, to: { x: 1, y: 4 } },
    { from: { x: 6, y: 8 }, to: { x: 13, y: 4 } },
  ])
})

test('對岸不在大陸上的航線不畫', () => {
  const { port: _, ...outdoors } = huntWorld.outdoors!

  expect(continentOf(withOverland({ ...huntWorld, outdoors }), [])!.routes).toEqual([])
})

test('點某一格對應到它所在的圖，重疊格歸據點，圖幅外的留白不屬於任何圖', () => {
  expect(continentMapAt(continent, { x: 90, y: 4 })).toBe('town')
  expect(continentMapAt(continent, { x: 96, y: 40 })).toBe('field')
  expect(continentMapAt(continent, { x: 96, y: 90 })).toBe('field')
  // 灰冠堡與灰沼的矩形重疊在這裡。
  expect(continentMapAt(continent, { x: 190, y: 125 })).toBe('keep')
  expect(continentMapAt(continent, { x: 0, y: 0 })).toBeUndefined()
  expect(continent.terrain[0]![0]).toBeNull()
})

test('四面相接的小世界照它自己的資料產生', () => {
  const compass = continentOf(withOverland(compassWorld()), [])!

  expect([compass.width, compass.height]).toEqual([18, 12])
  expect(compass.areas.map(area => area.name)).toEqual(['north', 'south', 'west', 'east'])
  expect(compass.settlements).toHaveLength(1)
  expect(compass.entrances).toEqual([])
  expect(compass.routes).toEqual([])
  expect(continentMapAt(compass, { x: 7, y: 1 })).toBe('north')
})

test('沒找到的下樓口不列入口，找到之後才出現', () => {
  const world = withOverland(detourWorld())

  // 稜線與小島的洞窟門一直認得；草地 (0,5) 的下樓口要先找到。
  const doors = (found: readonly string[]) => continentOf(world, found)!.entrances.find(entrance => entrance.mapId === 'cave')!.doors
  expect(doors([])).toEqual([{ x: 19, y: 1 }, { x: 24, y: 0 }])
  expect(doors(['meadow'])).toEqual([{ x: 0, y: 5 }, { x: 19, y: 1 }, { x: 24, y: 0 }])
})

test('沒有連續戶外的世界沒有大陸', () => {
  expect(continentOf(huntWorld, [])).toBeUndefined()
})

/** 大陸圖上每個標籤的名稱與寫出來的字。 */
const labelsIn = (svg: string) => Array.from(svg.matchAll(/<g class="continent-label"[^>]*data-place="([^"]+)">(.*?)<\/g>/g), ([, place, body]) =>
  [place, Array.from(body!.matchAll(/<text[^>]*>([^<]*)<\/text>/g), line => line[1]).join(' ')])

// 票 29：官網窄螢幕的大陸圖只寫名稱，同一場景的兩個門口只標一次。
test('窄圖的標籤不帶等級段，每座場景一個名稱、門口記號照舊', () => {
  const size = { width: 288, height: 384 }
  const narrow = continentSvg(continent, { ...size, compact: true })

  expect(labelsIn(narrow).map(([, text]) => text).sort()).toEqual([
    '爐火鎮', '餘燼渡', '灰冠堡', '引燈港',
    '近野外', '野外深處', '風鳴高地', '鏽蝕荒原', '灰沼', '焦風峽谷', '鏽蝕荒原西岸', '鹽風灘', '折桅船塢',
    '地城', '熄火礦坑', '熄燈聖殿', '回燈塔', '逆潮水道',
  ].sort())
  expect(narrow.match(/class="continent-door"/g)).toHaveLength(7)
  const full = labelsIn(continentSvg(continent, size))
  expect(full.filter(([place]) => place === '地城').map(([, text]) => text)).toEqual(['地城 Lv.10–15', '地城 Lv.10–15'])
})
