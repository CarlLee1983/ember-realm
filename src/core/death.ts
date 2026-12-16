import type { DeathGrade, DeathRules } from '../data/death'
import type { CharacterState } from './character'
import { expToNextLevel, levelAt, totalExperience } from './experience'
import { instanceInfo } from './enhancement'
import type { GearRules } from './equipment'
import type { InventoryState } from './inventory'
import type { ItemInfo } from './items'
import type { Random } from './random'

export interface DeathOutcome {
  /** 等級與經驗已扣；HP/MP 由呼叫端依重生後的數值補滿。 */
  readonly state: CharacterState
  /** 掉落的裝備已從身上脫下（沒掉就是原樣）。 */
  readonly inventory: InventoryState
  /** 實際扣掉的經驗：經驗不足扣、已在底線（1 級、或休閒模式的該級起點）時比應扣的少。 */
  readonly expLost: number
  /** 掉在地上的那件裝備實例（帶強化階）；沒掉為 null。 */
  readonly dropped: ItemInfo | null
}

/** 懲罰的基準：目前等級升下一級所需的經驗；已在上限就沿用最後一段。 */
function levelCost(level: number): number {
  return expToNextLevel(level) ?? expToNextLevel(level - 1) ?? 0
}

function dropGear(inventory: InventoryState, gear: GearRules, chanceLimit: number, random: Random): Pick<DeathOutcome, 'inventory' | 'dropped'> {
  // 兩個亂數固定都取，序列不隨有沒有穿裝備而變。
  const chance = random()
  const pick = random()
  // 抽選涵蓋所有欄位的每一格（戒指兩格各算一件）；彈藥欄不參與，免得一次死亡就掉整疊箭。
  const worn = Object.entries(inventory.equipment).flatMap(([slot, cells]) =>
    cells.flatMap((cell, index) => {
      const info = cell && instanceInfo(gear, cell)
      return info ? [{ slot, index, info }] : []
    }),
  )
  const chosen = chance < chanceLimit ? worn[Math.floor(pick * worn.length)] : undefined
  if (!chosen) return { inventory, dropped: null }
  const cells = (inventory.equipment[chosen.slot] ?? []).map((id, index) => (index === chosen.index ? null : id))
  return { inventory: { ...inventory, equipment: { ...inventory.equipment, [chosen.slot]: cells } }, dropped: chosen.info }
}

/** 一次死亡的計算條件：死亡地點的分級、規則表、是否休閒模式與亂數來源。 */
export interface DeathContext {
  readonly grade: DeathGrade
  readonly rules: DeathRules
  /** 聲望級對掉裝機率的倍率；不影響經驗損失。 */
  readonly reputationDropFactor: number
  readonly casual: boolean
  readonly random: Random
}

/**
 * 死亡懲罰（見 GLOSSARY）：扣目前等級所需經驗的 `基準比例 × 分級倍率`，不夠扣就降級（屬性與未分配點數不動）；
 * 另以 `min(1, 基準機率 × 分級倍率 × 聲望級倍率)` 的機率讓一件身上裝備掉落。低等級豁免時倍率視為 0，但亂數照取以維持序列。
 * 休閒模式只扣到該級起點為止，不降級、不掉裝備，也不取亂數。
 */
export function applyDeath(state: CharacterState, inventory: InventoryState, gear: GearRules, { grade, rules, reputationDropFactor, casual, random }: DeathContext): DeathOutcome {
  const exempt = state.level <= rules.exemptLevel
  const { expLoss, gearDrop } = exempt ? { expLoss: 0, gearDrop: 0 } : rules.grades[grade]
  const before = totalExperience(state.level, state.exp)
  const floor = casual ? totalExperience(state.level, 0) : 0
  const after = levelAt(Math.max(floor, before - Math.floor(levelCost(state.level) * rules.expLossFraction * expLoss)))
  const lost = { ...state, ...after }
  const expLost = before - totalExperience(after.level, after.exp)
  if (casual) return { state: lost, inventory, expLost, dropped: null }
  return { state: lost, expLost, ...dropGear(inventory, gear, Math.min(1, rules.gearDropChance * gearDrop * reputationDropFactor), random) }
}
