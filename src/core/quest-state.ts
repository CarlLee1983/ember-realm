import type { QuestDef, Quests } from '../data/quests'
import { freezeDeep } from './events'
import { itemInfo, type ItemInfo } from './items'
import { findNpcs } from './npcs'
import { progressOf, type QuestLog } from './quests'
import type { SaveData } from './save'
import type { Session } from './session'

/** 任務的狀態：locked 等級還不夠、available 可以接取、active 進行中、ready 目標達成可回報、done 已完成。 */
export type QuestStatus = 'locked' | 'available' | 'active' | 'ready' | 'done'

export interface QuestSnapshot {
  readonly id: string
  readonly name: string
  /** 任務對話顯示的說明文字。 */
  readonly text: string
  /** 節點等級：達到才能接取。 */
  readonly level: number
  readonly status: QuestStatus
  /** 目標與目前進度（完成後等於需要的量）。 */
  readonly objective: { readonly kind: 'collect' | 'kill'; readonly name: string }
  readonly progress: number
  readonly required: number
  /** 領取與回報的任務 NPC，與它所在的地圖、據點。 */
  readonly npcId: string
  readonly mapId: string
  readonly settlementId: string
  readonly rewards: readonly { readonly item: ItemInfo; readonly quantity: number }[]
}

function statusOf(s: Session, quest: QuestDef, level: number): QuestStatus {
  const state = s.questLog[quest.id]
  if (state?.state === 'done') return 'done'
  if (state?.state === 'active') return progressOf(s, quest) >= quest.objective.quantity ? 'ready' : 'active'
  return level < quest.level ? 'locked' : 'available'
}

/** 玩家職業的每個任務一筆（依任務表的順序）；建角前為空。畫面依 status 決定顯示接取、回報或放棄，不自己判定規則。 */
export function questSnapshots(s: Session): readonly QuestSnapshot[] {
  const { character } = s
  if (!character) return Object.freeze([])
  const mine = s.quests.filter(quest => quest.classId === character.classId)
  return Object.freeze(
    mine.flatMap(quest => {
      const giver = findNpcs(s.world, quest.npc).find(({ npc }) => npc.role === 'quest-giver')
      const settlement = giver?.map.settlement
      const { objective } = quest
      const status = statusOf(s, quest, character.level)
      return giver && settlement
        ? [
            freezeDeep({
              id: quest.id,
              name: quest.name,
              text: quest.text,
              level: quest.level,
              status,
              objective: { kind: objective.kind, name: objective.kind === 'collect' ? (s.items[objective.itemId]?.name ?? objective.itemId) : (s.monsterKinds[objective.monster]?.name ?? objective.monster) },
              progress: status === 'done' ? objective.quantity : progressOf(s, quest),
              required: objective.quantity,
              npcId: quest.npc,
              mapId: giver.mapId,
              settlementId: settlement.id,
              rewards: quest.rewards.flatMap(({ itemId, quantity = 1 }) => {
                const item = itemInfo(s.items, itemId)
                return item ? [{ item, quantity }] : []
              }),
            }),
          ]
        : []
    }),
  )
}

/** 存檔的任務狀態（進行中帶擊殺計數）。 */
export function savedQuests(log: QuestLog): SaveData['quests'] {
  return Object.fromEntries(Object.entries(log).map(([id, state]) => [id, { ...state }]))
}

/** 載入存檔的任務：資料表沒有的任務丟掉，擊殺計數夾到需要的量（收集型的進度看背包，計數歸零）；不重驗職業與等級。 */
export function restoreQuests(saved: SaveData['quests'], quests: Quests): QuestLog {
  return Object.fromEntries(
    quests.flatMap(({ id, objective }) => {
      const state = Object.hasOwn(saved, id) ? saved[id] : undefined
      if (!state) return []
      return [[id, state.state === 'done' ? { state: 'done' as const } : { state: 'active' as const, kills: objective.kind === 'kill' ? Math.min(state.kills, objective.quantity) : 0 }]]
    }),
  )
}
