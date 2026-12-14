/** 事件裡指稱戰鬥雙方的方式。 */
export type Actor = { readonly kind: 'player' } | { readonly kind: 'monster'; readonly id: number }

/** 自上次讀取後發生的事；miss 時 damage 為 0。 */
export type GameEvent =
  | { readonly type: 'attack'; readonly attacker: Actor; readonly target: Actor; readonly hit: boolean; readonly damage: number }
  | { readonly type: 'killed'; readonly monsterId: number }
  | { readonly type: 'exp-gained'; readonly amount: number }
  | { readonly type: 'level-up'; readonly newLevel: number }
  | { readonly type: 'level-cap-reached' }
  | { readonly type: 'player-died' }
  /** 該存檔了（目前是升級；之後回城、交易也會發）；外層收到就寫入存檔。 */
  | { readonly type: 'save-due' }

/** 事件發出時就整個凍結，外部拿到後改不到核心。 */
export function freezeDeep<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const child of Object.values(value)) freezeDeep(child)
    Object.freeze(value)
  }
  return value
}
