import type { World } from '../core/world'
import { cryptMap } from './crypt-map'
import { highlandsMap } from './highlands-map'
import { vaultMap } from './vault-map'
import { dungeonMap } from './dungeon-map'
import { foundryMap } from './foundry-map'
import { ferryMap } from './ferry-map'
import { canyonMap } from './canyon-map'
import { fieldMap } from './field-map'
import { keepMap } from './keep-map'
import { marshMap } from './marsh-map'
import { mineMap } from './mine-map'
import { shaftMap } from './shaft-map'
import { coreMap } from './core-map'
import { portMap } from './port-map'
import { shoalMap } from './shoal-map'
import { dockMap } from './dock-map'
import { sluiceMap } from './sluice-map'
import { cisternMap } from './cistern-map'
import { towerMap } from './tower-map'
import { tower2fMap } from './tower-2f-map'
import { tower3fMap } from './tower-3f-map'
import { tower4fMap } from './tower-4f-map'
import { tower5fMap } from './tower-5f-map'
import { tower6fMap } from './tower-6f-map'
import { towerTopMap } from './tower-top-map'
import { templeMap } from './temple-map'
import { sanctumMap } from './sanctum-map'
import { altarMap } from './altar-map'
import { townMap } from './town-map'
import { trainingZones } from './zones'
import { wastesMap } from './wastes-map'
import { wastesWestMap } from './wastes-west-map'

/**
 * 一塊連續大陸（`outdoors`：四座據點與八張野外圖），餘燼渡是樞紐：三條官道分往爐火鎮、灰冠堡與引燈港，爐火鎮到灰冠堡另有經風鳴高地與灰沼的東側小徑，餘燼渡與引燈港之間有航線。
 * 地城四層、熄火礦坑三層、熄燈聖殿、逆潮水道與回燈塔是掛在大陸上的獨立場景，都不是據點之間唯一的通道。
 * 新遊戲從第一個據點（城鎮）開始，回城與死亡重生去所在練功區綁定的據點（見 src/data/zones.ts）。
 */
export const world: World = {
  maps: { town: townMap, field: fieldMap, dungeon: dungeonMap, foundry: foundryMap, ferry: ferryMap, wastes: wastesMap, 'wastes-west': wastesWestMap, mine: mineMap, shaft: shaftMap, core: coreMap, keep: keepMap, marsh: marshMap, canyon: canyonMap, temple: templeMap, sanctum: sanctumMap, altar: altarMap, port: portMap, shoal: shoalMap, dock: dockMap, sluice: sluiceMap, cistern: cisternMap, tower: towerMap, 'tower-2f': tower2fMap, 'tower-3f': tower3fMap, 'tower-4f': tower4fMap, 'tower-5f': tower5fMap, 'tower-6f': tower6fMap, 'tower-top': towerTopMap, highlands: highlandsMap, crypt: cryptMap, vault: vaultMap },
  outdoors: {
    // 大陸座標。
    town: { x: 90, y: 4 }, field: { x: 60, y: 24 }, highlands: { x: 132, y: 0 },
    ferry: { x: 84, y: 106 }, wastes: { x: 84, y: 130 }, keep: { x: 182, y: 120 },
    marsh: { x: 150, y: 66 }, canyon: { x: 182, y: 146 },
    'wastes-west': { x: 42, y: 114 }, shoal: { x: 0, y: 122 }, port: { x: 2, y: 160 }, dock: { x: 2, y: 184 },
  },
  start: 'town',
  zones: trainingZones,
}
