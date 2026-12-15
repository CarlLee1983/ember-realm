import type { ItemDef, Items } from '../data/items'
import type { MonsterKinds } from '../data/monsters'
import type { TrainingZone } from '../data/zones'
import { zoneMonsters } from './zones'

/** 比較「同一類」裝備的分組：武器看武器類型，防具看欄位加材質（見 spec「結構規則」）。 */
export const gearGroupOf = (item: ItemDef) => (item.kind === 'weapon' ? 'weapon:' + item.weaponType : 'armor:' + item.slot + ':' + item.armorMaterial)

/** 主要數值：武器看攻擊加成、法杖看魔法傷害加成，防具看防禦加成。 */
export const mainStatOf = (item: ItemDef) => (item.kind === 'weapon' ? (item.weaponType === 'staff' ? item.bonuses?.magicDamage : item.bonuses?.weaponAttack) : item.bonuses?.defense) ?? 0

/** 這個練功區的怪物（含首領）掉寶表裡的所有道具 id。 */
function dropsOf(zone: TrainingZone, kinds: MonsterKinds): readonly string[] {
  return [...zoneMonsters(zone), zone.boss].flatMap(kind => (kinds[kind]?.loot?.entries ?? []).map(entry => entry.itemId))
}

/**
 * 練功區的目標裝備（見 GLOSSARY「目標裝備」）：只在這一區的怪物（含首領）掉寶表裡出現、稀有度為稀有或史詩的武器與防具，
 * 依第一次出現的順序。稀有的由一般怪掉，史詩的只有首領掉（掉寶表檢查保證）。內容測試與 balance-bot 共用這個推導，資料不另存清單。
 */
export function targetGearOf(zone: TrainingZone, zones: readonly TrainingZone[], kinds: MonsterKinds, items: Items): readonly string[] {
  const elsewhere = new Set(zones.filter(other => other.id !== zone.id).flatMap(other => dropsOf(other, kinds)))
  const targets = dropsOf(zone, kinds).filter(id => {
    const item = items[id]
    return item !== undefined && (item.kind === 'weapon' || item.kind === 'armor') && (item.rarity === 'rare' || item.rarity === 'epic') && !elsewhere.has(id)
  })
  return [...new Set(targets)]
}
