import type { DeathGrade } from '../data/death'
import type { TrainingZone } from '../data/zones'
import { inRect, inSafeZone, parseMap, type GameMap, type MonsterSpawn, type Rect, type Settlement, type Tile } from './map'
import { chebyshev } from './sight'
import type { World } from './world'
import { distancesFrom, entranceTiles } from './world-paths'

const home: Settlement = { id: 'home', name: '據點', teleportFee: 150 }

/** 固定的空曠測試場，量單挑與被圍的節奏時不受正式地圖影響。 */
export const openHall = parseMap(Array<string>(16).fill('.'.repeat(24)), { x: 11, y: 1 })

/** 把測試地圖標成據點（id 為 home）；測試地圖常在據點上放怪物或只圈一部分安全區，所以不經 parseMap 的據點檢查（正式地圖一律經 parseMap）。 */
export function asSettlement(map: GameMap, settlement: Settlement = home): GameMap {
  return { ...map, settlement }
}

/** 一個練功區（整張地圖屬於它）；沒有一般怪，首領種類叫 boss（測試要在怪物資料裡放一筆有 boss 欄位的，見 test-support 的 bossKind，地圖要有它的首領生成點）。 */
export function testZone(mapId: string, settlement: string, overrides: Partial<TrainingZone> = {}): TrainingZone {
  return { id: mapId, name: mapId, levels: { from: 1, to: 99 }, settlement, maps: [{ mapId }], shallow: [], deep: [], tame: [], boss: 'boss', deathGrade: 'normal', ...overrides }
}

/**
 * 補齊測試世界的練功區：每區的淺處怪物清單併入它範圍內一般生成點的種類（不用逐區手寫），沒有首領生成點的區在第一張地圖的範圍內
 * 補一個（種類是區的首領種類、id 為「區 id-boss」），位置取離入口最遠、與其他生成點至少相隔 3 格的可通行格。
 * 測試世界的地圖多半很小，找不到合適的格子就丟例外，由測試改地圖。
 */
export function completeZones(world: World): World {
  let maps: World['maps'] = world.maps
  const zones = world.zones.map(zone => {
    const [entry] = zone.maps
    const map = entry && maps[entry.mapId]
    if (!entry || !map) return zone
    const within = (rect: Rect | undefined, at: Tile) => rect === undefined || inRect(rect, at)
    const regular = zone.maps.flatMap(other => (maps[other.mapId]?.monsterSpawns ?? []).filter(spawn => within(other.rect, spawn.at)).map(spawn => spawn.kind))
    const shallow = [...new Set([...zone.shallow, ...regular.filter(kind => !zone.deep.includes(kind) && !zone.tame.includes(kind))])]
    if (map.bossSpawns.some(spawn => spawn.kind === zone.boss && within(entry.rect, spawn.at))) return { ...zone, shallow }
    const distances = distancesFrom(map, entranceTiles({ ...world, maps }, entry.mapId))
    const placed = [...map.monsterSpawns, ...map.bossSpawns]
    const candidates = [...distances].flatMap(([tileKey, distance]) => {
      const [x = 0, y = 0] = tileKey.split(',').map(Number)
      const at = { x, y }
      return within(entry.rect, at) && !inSafeZone(map, at) && placed.every(spawn => chebyshev(spawn.at, at) >= 3) ? [{ at, distance }] : []
    })
    const farthest = candidates.sort((a, b) => b.distance - a.distance || a.at.y - b.at.y || a.at.x - b.at.x)[0]
    if (!farthest) throw new Error(`測試世界的區 ${zone.id} 放不下首領生成點`)
    const taken = new Set(Object.values(maps).flatMap(other => other.bossSpawns.map(spawn => spawn.id)))
    const id = [`${zone.id}-boss`, ...Array.from({ length: 9 }, (_, index) => `${zone.id}-boss-${index + 2}`)].find(candidate => !taken.has(candidate))
    if (!id) throw new Error(`測試世界的區 ${zone.id} 的首領生成點 id 用完了`)
    maps = { ...maps, [entry.mapId]: { ...map, bossSpawns: [...map.bossSpawns, { id, kind: zone.boss, at: farthest.at }] } }
    return { ...zone, shallow }
  })
  return { ...world, maps, zones }
}

/**
 * 玩家從 main 開始、死亡分級為 grade 的世界：main 是練功區地圖，綁定一個只有兩格的小據點 home（回城與重生去那裡）。
 * 測試要驗分級倍率時用它；一般單圖測試用 singleMapWorld。
 */
export function gradedWorld(map: GameMap, grade: DeathGrade): World {
  const town = parseMap(['..'], { x: 0, y: 0 }, [], {
    name: '據點',
    settlement: home,
    safeZone: [{ x: 0, y: 0, width: 2, height: 1 }],
    portals: [{ at: { x: 1, y: 0 }, to: 'main', arrival: map.spawn }],
  })
  return completeZones({ maps: { home: town, main: { ...map, entrance: map.spawn } }, start: 'main', zones: [testZone('main', 'home', { deathGrade: grade })] })
}

/** 巢穴世界的首領生成點：id、種類（要有 boss 欄位的怪物種類 boss）與格子。 */
export const lairSpawn = { id: 'lair-1', kind: 'boss', at: { x: 6, y: 0 } } as const

/**
 * 首領的小型世界：據點 home（x 0–2）—巢穴 lair（x 0–13，起點，出生在 (1, 0)，首領生成點 lairSpawn 在 (6, 0)）—院子 yard（x 0–5）串成一條路；
 * 巢穴 (0, 0) 回據點 (1, 0)、(13, 0) 到院子 (1, 0)，院子 (0, 0) 回巢穴 (12, 0)，據點 (2, 0) 到巢穴 (1, 0)。
 * 巢穴與院子是同一個練功區 lair-zone（綁定 home）；extra 給兩張地圖的一般生成點（種類由 completeZones 併進區的淺處清單，間隔至少 3 格）。
 * 怪物種類要有 boss（首領）與 extra 用到的種類。
 */
export function lairWorld(extra: { readonly lair?: readonly MonsterSpawn[]; readonly yard?: readonly MonsterSpawn[] } = {}): World {
  const home = parseMap(['...'], { x: 0, y: 0 }, [], { name: '據點', settlement: { id: 'home', name: '據點', teleportFee: 150 }, safeZone: [{ x: 0, y: 0, width: 3, height: 1 }], portals: [{ at: { x: 2, y: 0 }, to: 'lair', arrival: { x: 1, y: 0 } }] })
  const lair = parseMap(['..............'], { x: 1, y: 0 }, extra.lair ?? [], {
    name: '巢穴',
    entrance: { x: 1, y: 0 },
    bossSpawns: [lairSpawn],
    portals: [
      { at: { x: 0, y: 0 }, to: 'home', arrival: { x: 1, y: 0 } },
      { at: { x: 13, y: 0 }, to: 'yard', arrival: { x: 1, y: 0 } },
    ],
  })
  const yard = parseMap(['......'], { x: 1, y: 0 }, extra.yard ?? [], { name: '院子', entrance: { x: 1, y: 0 }, portals: [{ at: { x: 0, y: 0 }, to: 'lair', arrival: { x: 12, y: 0 } }] })
  return completeZones({ maps: { home, lair, yard }, start: 'lair', zones: [testZone('lair', 'home', { id: 'lair-zone', maps: [{ mapId: 'lair' }, { mapId: 'yard' }] })] })
}

/**
 * 十字形的連續戶外小世界：據點 home（大陸座標 (6, 4)）四面各接一張 6×4 的野外 north、south、west、east，每一邊一對場景切換點；
 * 每張圖各有一格位置不同的泥沼（可走），單區圖幅裁錯位置時看得出來。怪物種類要有 boss。
 */
export function compassWorld(): World {
  const rows = (mud: number) => Array.from({ length: 4 }, (_, y) => (y === 2 ? '.'.repeat(mud) + '-' + '.'.repeat(5 - mud) : '......'))
  const sides = [
    { id: 'north', origin: { x: 6, y: 0 }, gate: { x: 3, y: 0 }, landing: { x: 3, y: 1 }, back: { x: 3, y: 3 }, beyond: { x: 3, y: 2 } },
    { id: 'south', origin: { x: 6, y: 8 }, gate: { x: 3, y: 3 }, landing: { x: 3, y: 2 }, back: { x: 3, y: 0 }, beyond: { x: 3, y: 1 } },
    { id: 'west', origin: { x: 0, y: 4 }, gate: { x: 0, y: 1 }, landing: { x: 1, y: 1 }, back: { x: 5, y: 1 }, beyond: { x: 4, y: 1 } },
    { id: 'east', origin: { x: 12, y: 4 }, gate: { x: 5, y: 1 }, landing: { x: 4, y: 1 }, back: { x: 0, y: 1 }, beyond: { x: 1, y: 1 } },
  ]
  const hub = parseMap(rows(0), { x: 2, y: 1 }, [], {
    name: '據點',
    settlement: home,
    safeZone: [{ x: 0, y: 0, width: 6, height: 4 }],
    portals: sides.map(({ id, gate, beyond }) => ({ at: gate, to: id, arrival: beyond })),
  })
  const fields = sides.map(({ id, back, landing, beyond }, index) =>
    [id, parseMap(rows(index + 1), back, [], { name: id, entrance: beyond, portals: [{ at: back, to: 'home', arrival: landing }] })] as const)
  return completeZones({
    maps: { home: hub, ...Object.fromEntries(fields) },
    outdoors: { home: { x: 6, y: 4 }, ...Object.fromEntries(sides.map(({ id, origin }) => [id, origin])) },
    start: 'home',
    zones: sides.map(({ id }) => testZone(id, 'home')),
  })
}

/**
 * 兩個據點的小型世界：甲鎮 alpha（x 0–9）—甲野 fieldA（x 0–11）—乙鎮 beta（x 0–9）—乙野 fieldB（x 0–11）串成一條路，
 * 每張地圖兩列（切換點與倉庫管理員在第 0 列，路可以繞過去）；兩個據點都有倉庫管理員（(5, 0)）與傳送師（(7, 1)），兩張野外各有一隻木樁（(6, 1)）；甲野屬於區 zone-a、綁定 alpha，乙野是危險區 zone-b、綁定 beta。
 * 場景切換點：甲鎮 (9, 0) 到甲野 (1, 0)；甲野 (0, 0) 回甲鎮 (8, 0)、(11, 0) 到乙鎮 (1, 0)；乙鎮 (0, 0) 回甲野 (10, 0)、(9, 0) 到乙野 (1, 0)；乙野 (0, 0) 回乙鎮 (8, 0)。
 * 怪物種類要有 dummy 與 boss（boss 要有 boss 欄位，見 test-support 的 bossKind）；兩個區的首領生成點由 completeZones 補。
 */
export function twoTownWorld(): World {
  const town = (settlement: Settlement, portals: ReturnType<typeof parseMap>['portals']) =>
    parseMap(['..........', '..........'], { x: 2, y: 0 }, [], {
      name: settlement.name,
      settlement,
      safeZone: [{ x: 0, y: 0, width: 10, height: 2 }],
      npcs: [
        { id: 'keeper', role: 'storekeeper', name: '管理員', at: { x: 5, y: 0 } },
        { id: 'teleporter', role: 'teleporter', name: '傳送師', at: { x: 7, y: 1 } },
      ],
      portals,
    })
  const field = (name: string, portals: ReturnType<typeof parseMap>['portals']) => parseMap(['............', '............'], { x: 1, y: 0 }, [{ kind: 'dummy', at: { x: 6, y: 1 } }], { name, entrance: { x: 1, y: 0 }, portals })
  return completeZones({
    maps: {
      alpha: town({ id: 'alpha', name: '甲鎮', teleportFee: 150 }, [{ at: { x: 9, y: 0 }, to: 'fieldA', arrival: { x: 1, y: 0 } }]),
      fieldA: field('甲野', [
        { at: { x: 0, y: 0 }, to: 'alpha', arrival: { x: 8, y: 0 } },
        { at: { x: 11, y: 0 }, to: 'beta', arrival: { x: 1, y: 0 } },
      ]),
      beta: town({ id: 'beta', name: '乙鎮', teleportFee: 600 }, [
        { at: { x: 0, y: 0 }, to: 'fieldA', arrival: { x: 10, y: 0 } },
        { at: { x: 9, y: 0 }, to: 'fieldB', arrival: { x: 1, y: 0 } },
      ]),
      fieldB: field('乙野', [{ at: { x: 0, y: 0 }, to: 'beta', arrival: { x: 8, y: 0 } }]),
    },
    start: 'alpha',
    zones: [
      testZone('fieldA', 'alpha', { id: 'zone-a', name: '甲野區', levels: { from: 1, to: 5 } }),
      testZone('fieldB', 'beta', { id: 'zone-b', name: '乙野區', levels: { from: 5, to: 10 }, deathGrade: 'danger' }),
    ],
  })
}
