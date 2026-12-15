import type { World } from '../core/world'
import { dungeonMap } from './dungeon-map'
import { fieldMap } from './field-map'
import { townMap } from './town-map'
import { trainingZones } from './zones'

/** 城鎮、野外、地城三張地圖；新遊戲從第一個據點（城鎮）開始，回城與死亡重生去所在練功區綁定的據點（見 src/data/zones.ts）。 */
export const world: World = {
  maps: { town: townMap, field: fieldMap, dungeon: dungeonMap },
  start: 'town',
  zones: trainingZones,
}
