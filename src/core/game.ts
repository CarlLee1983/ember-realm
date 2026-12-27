import type { ImpactEvent } from './hit-reactions'
import { executeCommand, type Command, type CommandResult } from './commands'
import { previewEquipment, type EquipmentPreview } from './gear-preview'
import { isTravel, type GameEvent } from './events'
import { createSession, reportLoad, type GameOptions } from './session'
import { buildSave, buildSnapshot, type Snapshot } from './snapshot'
import type { SaveData } from './save'
import type { EnhancementRules } from './enhancement'
import { step } from './tick'
import { STEP_MS } from './timing'
import type { Classes } from '../data/classes'
import type { EquipmentSlots } from '../data/equipment'
import type { Forms, FormRules } from '../data/forms'
import type { Skills } from '../data/skills'
import type { WeaponTypes } from '../data/weapons'
import type { World } from './world'

export { STEP_MS, WALK_SPEED } from './timing'
export type { Command, CommandResult, RejectReason } from './commands'
export type { EquipmentPreview } from './gear-preview'
export type { GameOptions } from './session'
export type { Snapshot } from './snapshot'

export interface Game {
  /** 所有地圖的資料；目前這張是 world.maps[snapshot().mapId]。 */
  readonly world: World
  /** 職業資料；畫面用它做建角與配點預覽。 */
  readonly classes: Classes
  /** 武器類型與裝備欄位資料；畫面用它排裝備欄與判斷握法。 */
  readonly weaponTypes: WeaponTypes
  /** 技能資料；建角畫面用它顯示職業的起手技能名稱。 */
  readonly skills: Skills
  readonly equipmentSlots: EquipmentSlots
  /** 形態資料與階對應的最低等級；畫面把它交給純函式 `selectableForms` 列變身卷軸的選單，不自己判斷階與等級。 */
  readonly forms: Forms
  readonly formRules: FormRules
  /** 強化規則要查的資料（道具、欄位、強化資料）；畫面把它交給純函式 `previewEnhance`，成功率與安全線不自己算。 */
  readonly enhancementRules: EnhancementRules
  dispatch(command: Command): CommandResult
  /** 原事件接觸目標時呼叫一次。回傳這次硬直的毫秒數，0 代表未觸發。 */
  receiveImpact?(event: ImpactEvent): number
  advance(ms: number): void
  snapshot(): Snapshot
  /** 未買入的 +0 商品，依目前角色與預設裝備格試算。 */
  previewEquipment(itemId: string): EquipmentPreview | null
  /** 地圖已傳送但繪圖端還沒收到事件時，不要把舊畫面點擊套在新地圖上。 */
  hasPendingTravel(): boolean
  /** 取走自上次呼叫後發生的事件（凍結陣列）並清空。 */
  drainEvents(): readonly GameEvent[]
  /** 目前可存的狀態；savedAt 由呼叫端給（核心不讀時鐘）。建角前沒有東西可存，回傳 null。 */
  save(savedAt: Date): SaveData | null
}

export function createGame(options: GameOptions): Game {
  const session = createSession(options)
  let pending = 0
  let cached: Snapshot | undefined
  let writing = 0

  // 同一步內共用凍結快照。亂數回呼可能在結算中讀取，這時不讀寫快取。
  function change<T>(action: () => T): T {
    cached = undefined
    writing++
    try {
      return action()
    } finally {
      writing--
    }
  }

  return {
    world: options.world,
    classes: options.classes,
    weaponTypes: options.weaponTypes,
    skills: options.skills,
    equipmentSlots: options.equipmentSlots,
    forms: session.forms,
    formRules: session.formRules,
    enhancementRules: { items: options.items, slots: options.equipmentSlots, enhancement: options.enhancement },
    dispatch: command => change(() => {
      const result = executeCommand(session, command)
      reportLoad(session)
      return result
    }),
    receiveImpact: event => change(() => session.hitReactions?.receive(session, event) ?? 0),
    advance(ms) {
      pending += ms
      if (pending < STEP_MS) return
      change(() => {
        while (pending >= STEP_MS) {
          pending -= STEP_MS
          step(session)
        }
      })
    },
    snapshot: () => writing ? buildSnapshot(session) : (cached ??= buildSnapshot(session)),
    previewEquipment: itemId => previewEquipment(session, itemId),
    hasPendingTravel: () => session.events.some(isTravel),
    drainEvents() {
      const drained = Object.freeze(session.events)
      session.events = []
      return drained
    },
    save: savedAt => buildSave(session, savedAt),
  }
}
