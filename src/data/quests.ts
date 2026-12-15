/**
 * 等級任務（見 GLOSSARY「等級任務」）：每個職業在每個節點等級各一個、只能領一次的任務，領取與回報是同一位任務 NPC，
 * 獎勵是該職業的專屬裝備與招牌技能書（經驗與金幣不另給）。核心經 createGame 的 quests 選項讀它，不依任務、職業或據點 id 分支。
 * 正式內容隨各批練功區落地：15 級任務跟第二據點與第四區一起、27 與 41 級任務跟第三據點與第六到第八區一起加入。
 */

/** 任務獎勵的一項：道具 id 與數量（預設 1）；裝備給強化階 0 的實例。 */
export interface QuestReward {
  readonly itemId: string
  readonly quantity?: number
}

/**
 * 任務目標，一個任務一個：
 * - collect：收集任務道具（`ItemDef.quest`）。掉在哪裡、機率多少寫在怪物掉寶表的條目上（只有進行中且還沒收集夠才抽），進度由背包裡的數量推導。
 * - kill：進行任務期間擊殺指定種類的怪物，進度存計數。
 */
export type QuestObjective =
  | { readonly kind: 'collect'; readonly itemId: string; readonly quantity: number }
  | { readonly kind: 'kill'; readonly monster: string; readonly quantity: number }

export interface QuestDef {
  readonly id: string
  /** 只有這個職業看得到、接得了。 */
  readonly classId: string
  /** 節點等級（`questRules.nodeLevels` 之一）：角色等級達到才能接取。 */
  readonly level: number
  /** 領取與回報的任務 NPC id（同一位，在某個據點地圖上）。 */
  readonly npc: string
  readonly name: string
  /** 任務對話顯示的說明文字。 */
  readonly text: string
  readonly objective: QuestObjective
  readonly rewards: readonly QuestReward[]
}

export type Quests = readonly QuestDef[]

export const questRules = {
  /** 節點等級：對齊第二據點入口、第三據點入口與最後一區入口；每個職業在每個節點恰有一個任務。 */
  nodeLevels: [15, 27, 41],
  /** 任務的份量窗口：收集型是「需要數量除以預設掉寶倍率下的條目機率」的期望擊殺數，擊殺型就是需要的擊殺數。 */
  killsWindow: { min: 20, max: 80 },
} as const

export const quests: Quests = []
