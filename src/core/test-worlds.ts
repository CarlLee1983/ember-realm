import type { DeathGrade } from '../data/death'
import type { TrainingZone } from '../data/zones'
import { parseMap, type GameMap, type Settlement } from './map'
import type { World } from './world'

const home: Settlement = { id: 'home', name: '據點' }

/** 把測試地圖標成據點（id 為 home）；測試地圖常在據點上放怪物或只圈一部分安全區，所以不經 parseMap 的據點檢查（正式地圖一律經 parseMap）。 */
export function asSettlement(map: GameMap, settlement: Settlement = home): GameMap {
  return { ...map, settlement }
}

/** 一個只有一格寬的練功區（整張地圖屬於它）；沒有怪物，首領種類叫 boss（測試要在怪物資料裡放一筆）。 */
export function testZone(mapId: string, settlement: string, overrides: Partial<TrainingZone> = {}): TrainingZone {
  return { id: mapId, name: mapId, levels: { from: 1, to: 99 }, settlement, maps: [{ mapId }], shallow: [], deep: [], tame: [], boss: 'boss', deathGrade: 'normal', ...overrides }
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
  return { maps: { home: town, main: map }, start: 'main', zones: [testZone('main', 'home', { deathGrade: grade })] }
}

/**
 * 兩個據點的小型世界：甲鎮 alpha（x 0–9）—甲野 fieldA（x 0–11）—乙鎮 beta（x 0–9）—乙野 fieldB（x 0–11）串成一條路，
 * 每張地圖兩列（切換點與倉庫管理員在第 0 列，路可以繞過去）；兩個據點都有倉庫管理員（(5, 0)），兩張野外各有一隻木樁（(6, 1)）；甲野屬於區 zone-a、綁定 alpha，乙野是危險區 zone-b、綁定 beta。
 * 場景切換點：甲鎮 (9, 0) 到甲野 (1, 0)；甲野 (0, 0) 回甲鎮 (8, 0)、(11, 0) 到乙鎮 (1, 0)；乙鎮 (0, 0) 回甲野 (10, 0)、(9, 0) 到乙野 (1, 0)；乙野 (0, 0) 回乙鎮 (8, 0)。
 * 怪物種類要有 dummy 與 boss。
 */
export function twoTownWorld(): World {
  const town = (settlement: Settlement, portals: ReturnType<typeof parseMap>['portals']) =>
    parseMap(['..........', '..........'], { x: 2, y: 0 }, [], {
      name: settlement.name,
      settlement,
      safeZone: [{ x: 0, y: 0, width: 10, height: 2 }],
      npcs: [{ id: 'keeper', role: 'storekeeper', name: '管理員', at: { x: 5, y: 0 } }],
      portals,
    })
  const field = (name: string, portals: ReturnType<typeof parseMap>['portals']) => parseMap(['............', '............'], { x: 1, y: 0 }, [{ kind: 'dummy', at: { x: 6, y: 1 } }], { name, portals })
  return {
    maps: {
      alpha: town({ id: 'alpha', name: '甲鎮' }, [{ at: { x: 9, y: 0 }, to: 'fieldA', arrival: { x: 1, y: 0 } }]),
      fieldA: field('甲野', [
        { at: { x: 0, y: 0 }, to: 'alpha', arrival: { x: 8, y: 0 } },
        { at: { x: 11, y: 0 }, to: 'beta', arrival: { x: 1, y: 0 } },
      ]),
      beta: town({ id: 'beta', name: '乙鎮' }, [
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
  }
}
