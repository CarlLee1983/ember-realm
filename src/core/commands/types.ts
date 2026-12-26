import type { Gender } from '../../data/appearance'
import type { BoatCommand } from '../boat'
import type { AllocationRejection, Attributes, CreationRejection, ResetRejection } from '../character'
import type { CompanionOrder, CompanionRejection } from '../companions'
import type { ConsumeRejection, UseRejection } from '../consumables'
import type { EnhanceTarget } from '../enhance'
import type { FormRejection } from '../forms'
import type { EnhanceRejection } from '../enhancement'
import type { HireCommand, HireRejection } from '../hiring'
import type { HotbarEntry, HotbarRejection } from '../hotbar'
import type { PackRef } from '../inventory'
import type { LearnRejection } from '../learning'
import type { EquipRejection } from '../equipment'
import type { Tile } from '../map'
import type { PriestRejection } from '../priest'
import type { QuestCommand, QuestRejection } from '../quests'
import type { RatesRejection, Rates } from '../rates'
import type { SkillRejection } from '../skills'
import type { TeleportCommand, TeleportRejection } from '../teleport'
import type { TownCommand, TownRejection } from '../town-services'

export type Command =
  | { readonly type: 'hearth-ring'; readonly action: 'home' | 'return' }
  /** guided 是世界地圖的引路：照 planGuide 算的路走這一站（避開越級區、不走沒找到的下樓口），不帶時走幾何最短路。 */
  | { readonly type: 'move'; readonly to: Tile; readonly guided?: true }
  | { readonly type: 'attack'; readonly monsterId: number }
  /** 建角：職業 id 對職業資料表（不存在回報 unknown-class），配點的點數與上限讀該職業的資料；建角後沒有換職業的指令。 */
  | { readonly type: 'create-character'; readonly name: string; readonly classId: string; readonly gender?: Gender; readonly points: Attributes }
  | { readonly type: 'allocate-points'; readonly points: Partial<Attributes> }
  /** 用掉背包裡的一個重置道具並一次生效：creation 是建角池的分配（要分完、受建角上限），extra 是升級池加精華池的分配（可不分完）；屬性 = 職業基礎值 + 兩者。 */
  | { readonly type: 'reset-attributes'; readonly creation: Attributes; readonly extra: Attributes }
  /** 走到地上的道具旁撿起來（與它同格或相鄰）。 */
  | { readonly type: 'pick-up'; readonly groundItemId: number }
  /** 穿上背包裡的裝備：slot 是欄位 id（要和道具的欄位相符），index 是同欄位的第幾格（戒指 0 或 1，省略時優先填空格，滿格時替換第 0 格）；enhancement 指定是哪一階的那件（預設 0，找不到就 item-not-found）；彈藥欄整疊穿上。 */
  | { readonly type: 'equip'; readonly itemId: string; readonly slot: string; readonly index?: number; readonly enhancement?: number }
  /** 卸下一格裝備；彈藥欄整疊卸下。 */
  | { readonly type: 'unequip'; readonly slot: string; readonly index?: number }
  /** 把背包裡的道具丟在腳下；quantity 預設 1，enhancement 指定是哪一階的那件（預設 0）。 */
  | { readonly type: 'drop'; readonly itemId: string; readonly quantity?: number; readonly enhancement?: number }
  /** 手動整理背包：把 item 指到的那一筆移到 to 原本的位置（to 為 null 移到最後）；指不到回 item-not-found，順序不變。 */
  | { readonly type: 'move-item'; readonly item: PackRef; readonly to: PackRef | null }
  /** 用背包裡的一張強化卷軸強化目標（背包裡的某個實例或身上某個欄位）；判定與亂數順序見 enhanceItem。 */
  | { readonly type: 'enhance'; readonly scrollId: string; readonly target: EnhanceTarget }
  /** 走到 NPC 旁邊，到了就發出 npc-interacted。 */
  | { readonly type: 'interact'; readonly npcId: string; readonly guided?: true }
  /** 追蹤一件成品所需的材料，不必站在工坊旁；null 取消。 */
  | { readonly type: 'track-recipe'; readonly recipeId: string | null }
  /** 製作、買賣與倉庫存取（quantity 預設 1；賣出、存入、領取的 enhancement 指定是哪一階的那件，預設 0）：要站在對應 NPC 旁邊。 */
  | TownCommand
  /** 站在祭司旁邊，付金幣把一筆復原紀錄的損失經驗加回來；紀錄編號取自快照，任意一筆都可以（不必按順序）。 */
  | { readonly type: 'restore-experience'; readonly recordId: number }
  /** 站在祭司旁邊，付金幣贖罪：補一個步長的聲望，最多補到平凡上緣；價格與步長見快照祭司的 atone。 */
  | { readonly type: 'atone' }
  /** 傳送到到訪過的據點：來源是傳送師（要站在旁邊、付傳送費）或限時傳送道具（背包裡要有、免費、不必靠近傳送師）；規則與拒絕原因見 teleport。 */
  | TeleportCommand
  /** 站在船夫旁付船票搭到對岸；規則與拒絕原因見 takeBoat。 */
  | BoatCommand
  /** 等級任務：站在任務 NPC 旁接取或回報（回報領獎勵），放棄不必靠近；規則與拒絕原因見 runQuestCommand。 */
  | QuestCommand
  /** 下同伴指令：對單一同伴（編號）或全部（'all'）切換模式（跟隨、待命、攻擊指定的怪）或解散；規則與拒絕原因見 runCompanionCommand。 */
  | { readonly type: 'companion-command'; readonly companionId: number | 'all'; readonly order: CompanionOrder }
  /** 站在招募官旁，付金幣雇用它名單上的一名傭兵（同種已雇用就是續約）；規則與拒絕原因見 hire。 */
  | HireCommand
  /** 設定快捷欄第 slot 格（0 起算，對應數字鍵 slot + 1）；entry 為 null 就清空。 */
  | { readonly type: 'set-hotbar'; readonly slot: number; readonly entry: HotbarEntry | null }
  /** 使用快捷欄第 slot 格的技能或消耗品；ally 只給友方技能（治療、增益、護盾）用：同伴編號、'self'（只對自己），沒給走預設對象（見 resolveAllies）。 */
  | { readonly type: 'use-hotbar'; readonly slot: number; readonly ally?: number | 'self'; readonly monsterId?: number }
  /** 使用背包裡的一個消耗品（背包視窗的「使用」）；與快捷欄走同一套規則。變身卷軸要帶 formId（要進入的形態；沒帶回 needs-form、選不到回 form-unavailable，卷軸都不消耗）。 */
  | { readonly type: 'use-item'; readonly itemId: string; readonly formId?: string }
  /** 手動解除目前的形態（不退還卷軸）；身上沒有形態回 no-form。 */
  | { readonly type: 'end-form' }
  /** 用掉背包裡的一張回城卷軸，立刻回到城鎮。 */
  | { readonly type: 'return-to-settlement' }
  /** 開關休閒模式（見 GLOSSARY）：死亡只扣經驗，不降級、不掉裝備。存檔層級的設定。 */
  | { readonly type: 'set-casual-mode'; readonly enabled: boolean }
  /** 調整倍率（見 GLOSSARY）：只改給了的項目，立即生效；範圍見 rateRules，超出就整筆拒絕。存檔層級的設定。 */
  | ({ readonly type: 'set-rates' } & Partial<Rates>)
  /** 靜音（音效與背景音樂）；存檔層級的設定。建角畫面就有音樂，所以建角前也能下。 */
  | { readonly type: 'set-muted'; readonly muted: boolean }

export type RejectReason =
  | 'ring-required'
  | 'ring-no-mark'
  | 'ring-blocked'
  | 'no-character'
  | 'character-exists'
  | 'ground-item-not-found'
  | 'npc-not-found'
  | 'no-route'
  | TownRejection
  | PriestRejection
  | TeleportRejection
  | QuestRejection
  | HotbarRejection
  | SkillRejection
  | ConsumeRejection
  | UseRejection
  | LearnRejection
  | CreationRejection
  | AllocationRejection
  | ResetRejection
  | EquipRejection
  | EnhanceRejection
  | RatesRejection
  | CompanionRejection
  | HireRejection
  | FormRejection

export type CommandResult = { readonly ok: true } | { readonly ok: false; readonly reason: RejectReason }

/** 某個領域處理的那幾種指令。 */
export type CommandOf<T extends Command['type']> = Extract<Command, { readonly type: T }>
