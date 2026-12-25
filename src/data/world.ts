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

/**
 * 沿一條路串起來的主線地圖：城鎮、野外、地城、第二據點餘燼渡、鏽蝕荒原、熄火礦坑、第三據點灰冠堡、灰沼、焦風峽谷、熄燈聖殿、引燈港、鹽風灘、折桅船塢、逆潮水道、回燈塔；
 * 野外連向風鳴高地，地城可經廢爐鍛坊與沉鐘墓廊深入封印地庫，熄火礦坑可經深井礦軌深入熔核監工層。六張支線沿用各自練功區與回城點。
 * 新遊戲從第一個據點（城鎮）開始，回城與死亡重生去所在練功區綁定的據點（見 src/data/zones.ts）。
 */
export const world: World = {
  maps: { town: townMap, field: fieldMap, dungeon: dungeonMap, foundry: foundryMap, ferry: ferryMap, wastes: wastesMap, mine: mineMap, shaft: shaftMap, core: coreMap, keep: keepMap, marsh: marshMap, canyon: canyonMap, temple: templeMap, port: portMap, shoal: shoalMap, dock: dockMap, sluice: sluiceMap, tower: towerMap, highlands: highlandsMap, crypt: cryptMap, vault: vaultMap },
  outdoors: {
    town: { x: 2, y: 0 }, field: { x: 2, y: 20 }, highlands: { x: 38, y: 32 },
    ferry: { x: 2, y: 80 }, wastes: { x: 2, y: 104 }, keep: { x: 0, y: 160 },
    marsh: { x: 2, y: 186 }, canyon: { x: 2, y: 238 },
  },
  start: 'town',
  zones: trainingZones,
}
