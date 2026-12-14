import type { World } from '../core/world'
import { dungeonMap } from './dungeon-map'
import { fieldMap } from './field-map'
import { townMap } from './town-map'

/** 城鎮、野外、地城三張地圖；新遊戲從城鎮開始，回城與死亡重生也回城鎮。 */
export const world: World = {
  maps: { town: townMap, field: fieldMap, dungeon: dungeonMap },
  start: 'town',
  town: 'town',
}
