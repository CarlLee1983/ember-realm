import type { World } from '../core/world'
import { dungeonMap } from './dungeon-map'
import { ferryMap } from './ferry-map'
import { fieldMap } from './field-map'
import { mineMap } from './mine-map'
import { townMap } from './town-map'
import { trainingZones } from './zones'
import { wastesMap } from './wastes-map'

/**
 * 沿一條路串起來的六張地圖：城鎮、野外、地城、第二據點餘燼渡、鏽蝕荒原、熄火礦坑（據點與練功地圖交替）；
 * 新遊戲從第一個據點（城鎮）開始，回城與死亡重生去所在練功區綁定的據點（見 src/data/zones.ts）。
 */
export const world: World = {
  maps: { town: townMap, field: fieldMap, dungeon: dungeonMap, ferry: ferryMap, wastes: wastesMap, mine: mineMap },
  start: 'town',
  zones: trainingZones,
}
