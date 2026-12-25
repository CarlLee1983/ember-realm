/**
 * 機器人的時間用在哪（與 balance-bot*.ts 同屬非遊戲規則，不計覆蓋率）。只記錄、不影響決策。
 * walkToHunt 是從據點出發到抵達獵場地圖之間、沒在打怪也沒在撿東西或休息的走路：玩家用歸途戒指可以整段免掉。
 * 死亡後的那一趟沒有記點可回，另記 walkAfterDeath。
 */
export type TimeUse = 'fight' | 'seek' | 'walkToHunt' | 'walkAfterDeath' | 'walkToTown' | 'town' | 'rest' | 'loot' | 'wait'

export const emptyTimeUse = (): Record<TimeUse, number> => ({ fight: 0, seek: 0, walkToHunt: 0, walkAfterDeath: 0, walkToTown: 0, town: 0, rest: 0, loot: 0, wait: 0 })

/** 一個決策步算哪一種：engaged 是鎖定著怪，wait 是獵場上沒有打得動的怪、站著等重生。 */
export function timeUseOf(step: {
  readonly engaged: boolean
  readonly moved: boolean
  readonly looting: boolean
  readonly resting: boolean
  readonly walkingToHunt: boolean
  readonly walkingToTown: boolean
  readonly afterDeath: boolean
  readonly inTown: boolean
}): TimeUse {
  if (step.engaged) return step.moved ? 'seek' : 'fight'
  if (step.looting) return 'loot'
  // 休息旗標在走回鎮上、出鎮的路上都還掛著，只有在野外站著不動才是真的在休息。
  if (step.resting && !step.moved && !step.inTown) return 'rest'
  // 走到一半掉頭：這趟走向獵場作廢，walkingToTown 要排在 walkingToHunt 前面。
  if (step.walkingToTown) return 'walkToTown'
  if (step.walkingToHunt) return step.afterDeath ? 'walkAfterDeath' : 'walkToHunt'
  if (step.inTown) return 'town'
  return step.moved ? 'seek' : 'wait'
}
