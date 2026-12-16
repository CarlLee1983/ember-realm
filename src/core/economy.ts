import type { MonsterKinds } from '../data/monsters'
import type { TrainingZone } from '../data/zones'
import { zoneMonsters } from './zones'

const mean = (values: readonly number[]): number => (values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length)

/** 某區每擊殺的金幣期望：一般怪物的金幣掉落（最小與最大的平均 × 機率）的算術平均，乘金幣倍率（價格一律按預設倍率平衡）。 */
export function goldPerKill(zone: Pick<TrainingZone, 'shallow' | 'deep'>, kinds: MonsterKinds, goldRate: number): number {
  return mean(zoneMonsters(zone).map(kind => { const gold = kinds[kind]?.loot?.gold; return gold ? ((gold.min + gold.max) / 2) * gold.chance : 0 })) * goldRate
}

/** 某區每擊殺的經驗期望：一般怪物經驗的算術平均乘經驗倍率。 */
export function expPerKill(zone: Pick<TrainingZone, 'shallow' | 'deep'>, kinds: MonsterKinds, expRate: number): number {
  return mean(zoneMonsters(zone).map(kind => kinds[kind]?.exp ?? 0)) * expRate
}
