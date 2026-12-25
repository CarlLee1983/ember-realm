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
import { towerMap } from './tower-map'
import { templeMap } from './temple-map'
import { townMap } from './town-map'
import { trainingZones } from './zones'
import { wastesMap } from './wastes-map'
import { wastesWestMap } from './wastes-west-map'

/**
 * 沿一條路串起來的主線地圖：城鎮、野外、地城、第二據點餘燼渡、鏽蝕荒原、第三據點灰冠堡、灰沼、焦風峽谷、熄燈聖殿、引燈港、鹽風灘、折桅船塢、逆潮水道、回燈塔；
 * 野外連向風鳴高地，地城可經廢爐鍛坊與沉鐘墓廊深入封印地庫，熄火礦坑兩端都開在鏽蝕荒原，可經深井礦軌深入熔核監工層。六張支線沿用各自練功區與回城點。
 * 新遊戲從第一個據點（城鎮）開始，回城與死亡重生去所在練功區綁定的據點（見 src/data/zones.ts）。
 */
export const world: World = {
  maps: { town: townMap, field: fieldMap, dungeon: dungeonMap, foundry: foundryMap, ferry: ferryMap, wastes: wastesMap, 'wastes-west': wastesWestMap, mine: mineMap, shaft: shaftMap, core: coreMap, keep: keepMap, marsh: marshMap, canyon: canyonMap, temple: templeMap, port: portMap, shoal: shoalMap, dock: dockMap, sluice: sluiceMap, tower: towerMap, highlands: highlandsMap, crypt: cryptMap, vault: vaultMap },
  outdoors: {
    // 大陸座標。爐火鎮、野外、餘燼渡、荒原與西岸、鹽風灘、引燈港、灰冠堡、灰沼與焦風峽谷是最終位置；風鳴高地還沒重畫，先接在暫時位置。
    town: { x: 90, y: 4 }, field: { x: 60, y: 24 }, highlands: { x: 132, y: 20 },
    ferry: { x: 84, y: 106 }, wastes: { x: 84, y: 130 }, keep: { x: 182, y: 120 },
    marsh: { x: 150, y: 66 }, canyon: { x: 182, y: 146 },
    'wastes-west': { x: 42, y: 114 }, shoal: { x: 0, y: 122 }, port: { x: 2, y: 160 },
  },
  start: 'town',
  zones: trainingZones,
}
