import type { BotStrategy } from '../data/balance-strategies'
import type { ClassDef } from '../data/classes'
import { equipmentSlots, weaponSlotId } from '../data/equipment'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { quests } from '../data/quests'
import { trainingZones, type TrainingZone } from '../data/zones'
import { usableBy, gearScore } from './balance-bot-support'
import type { Command, Snapshot } from './game'
import type { ItemInfo } from './items'
import { targetGearOf } from './target-gear'

/** 強化時依序照顧的欄位：武器、身體、頭、手、腳；其餘必要欄位排在後面。 */
const enhanceOrder = [weaponSlotId, 'body', 'head', 'hands', 'feet']

/** 各練功區的目標裝備（由掉寶表推導）。 */
const zoneTargets: Readonly<Record<string, readonly string[]>> = Object.fromEntries(trainingZones.map(zone => [zone.id, targetGearOf(zone, trainingZones, monsterKinds, items)]))

/** 目標裝備屬於練功區表的第幾區（0 起算）；非目標裝備不在表內。 */
const zoneIndexOf = new Map(trainingZones.flatMap((zone, index) => (zoneTargets[zone.id] ?? []).map(id => [id, index] as const)))

export const targetsOf = (zone: TrainingZone) => zoneTargets[zone.id] ?? []

/** 專屬裝備（等級任務的獎勵裝備）所屬的區：節點等級所在的那一區（等級段起點不高於節點的最後一區）。 */
const exclusiveIndex = new Map(
  quests.flatMap(quest => quest.rewards.flatMap(({ itemId }) => (items[itemId]?.slot !== undefined ? [[itemId, Math.max(0, trainingZones.filter(zone => zone.levels.from <= quest.level).length - 1)] as const] : []))),
)

/**
 * 穿戴順位：目標裝備排第 n 區的 2n + 1、專屬裝備排它節點那一區的 2n（同區目標裝備一出現就換掉專屬裝備，專屬裝備勝過前一區的目標裝備）、其餘 -1。
 * 專屬裝備的順位比同區目標裝備低一階，所以它只算湊齊前一區的目標裝備（slotCovered 用同一個順位，免得穿著專屬裝備的欄位被當成沒湊齊、機器人退回前一區刷）。
 */
export const wearRankOf = (itemId: string) => {
  const target = zoneIndexOf.get(itemId)
  return target !== undefined ? target * 2 + 1 : (exclusiveIndex.get(itemId) ?? -0.5) * 2
}

/**
 * 典型玩家的裝備判斷（見 GLOSSARY「目標裝備」「必要欄位」）：只管必要欄位（欄位資料的 required 旗標）、只看職業與策略穿得了的裝備。
 * 「比較好」先看穿戴順位（wearRankOf：越深越好，非目標裝備最低），同一順位再比含強化的分數：
 * 強化過的舊裝備不會讓典型玩家拒穿新區的目標裝備（等級到了就一定穿）。穿得了不了由核心判定：穿戴指令被拒就當雜物，升級後再撿再試，不看 minLevel。
 */
export function createGearPolicy(classDef: ClassDef, strategy: BotStrategy) {
  const slots = equipmentSlots
    .filter(slot => slot.required)
    .map(slot => slot.id)
    .sort((a, b) => (enhanceOrder.indexOf(a) + 1 || enhanceOrder.length + 1) - (enhanceOrder.indexOf(b) + 1 || enhanceOrder.length + 1))
  const usable = (item: Pick<ItemInfo, 'weaponType' | 'armorMaterial'>) => usableBy(classDef, strategy, item)
    const wornIn = (snap: Snapshot, slot: string) => snap.inventory.equipment[slot]?.[0] ?? null

  const better = (item: ItemInfo, worn: ItemInfo | null) => {
    const rank = wearRankOf(item.id)
    const wornRank = worn === null ? -1 : wearRankOf(worn.id)
    return rank !== wornRank ? rank > wornRank : gearScore(item) > gearScore(worn)
  }
  /** 值得考慮的裝備：必要欄位、職業與策略穿得了；回傳該穿的欄位 id，否則 null。 */
  const slotOf = (item: ItemInfo) => (item.slot !== undefined && slots.includes(item.slot) && usable(item) ? item.slot : null)
  /** 核心拒絕穿上（等級不足）的實例，記下當時的等級；同一個等級下不再重試、也不再撿同一件，升級後再試一次。 */
  const blocked = new Map<string, number>()
  const blockedKey = (item: ItemInfo) => item.id + '+' + item.enhancement
  const isBlocked = (item: ItemInfo, snap: Snapshot) => blocked.get(blockedKey(item)) === snap.character?.level
  /** 比身上這欄的好、目前沒被核心拒絕過（撿、穿都看它）。 */
  const wanted = (item: ItemInfo, snap: Snapshot) => {
    const slot = slotOf(item)
    return slot !== null && better(item, wornIn(snap, slot)) && !isBlocked(item, snap)
  }
  /** 背包裡這個欄位比身上好、核心還沒拒絕過的裝備裡最好的一件（下一個要穿的）。 */
  const bestCarried = (snap: Snapshot, slot: string) =>
    snap.inventory.pack.reduce<ItemInfo | null>((best, { item }) => (slotOf(item) === slot && wanted(item, snap) && (best === null || better(item, best)) ? item : best), null)
  /** 背包裡留著的裝備：每個欄位只留下一個要穿的那件，核心拒絕過（等級未到）的當雜物賣掉，之後升級再撿到時再試。 */
  const isKeeper = (snap: Snapshot, item: ItemInfo) => {
    const slot = slotOf(item)
    const keeper = slot === null ? null : bestCarried(snap, slot)
    return keeper !== null && keeper.id === item.id && keeper.enhancement === item.enhancement
  }
  /** 值得撿：比身上好、核心沒拒絕過，也比背包裡下一個要穿的那件好。 */
  const worthPicking = (item: ItemInfo, snap: Snapshot) => {
    const slot = slotOf(item)
    const next = slot === null ? null : bestCarried(snap, slot)
    return wanted(item, snap) && (next === null || better(item, next))
  }
  /** 第 zoneIndex 區在這個欄位上已經穿著該區（或更深一區）的目標裝備，或順位不低於它的裝備（節點在下一區的專屬裝備勝過這一區的目標裝備，所以算數）；這個職業在這欄沒有目標可穿則視為完成（內容測試保證不會發生）。 */
  const slotCovered = (zoneIndex: number, slot: string, snap: Snapshot) => {
    const zone = trainingZones[zoneIndex]
    const candidates = (zone === undefined ? [] : targetsOf(zone)).filter(id => items[id]?.slot === slot && usable(items[id] ?? {}))
    const worn = wornIn(snap, slot)
    return candidates.length === 0 || (worn !== null && wearRankOf(worn.id) >= zoneIndex * 2 + 1)
  }
  const zoneDone = (zoneIndex: number, snap: Snapshot) => slots.every(slot => slotCovered(zoneIndex, slot, snap))

  /** 把背包裡比身上好的裝備穿上，一件一件重讀快照直到沒有可穿的；穿得了不了由核心判定。 */
  function equipBetter(send: (command: Command) => boolean, read: () => Snapshot, first: Snapshot) {
    let snap = first
    for (let changed = true; changed; ) {
      changed = false
      const level = snap.character?.level ?? 0
      const candidates = snap.inventory.pack
        .filter(({ item }) => wanted(item, snap))
        .sort((a, b) => wearRankOf(b.item.id) - wearRankOf(a.item.id) || gearScore(b.item) - gearScore(a.item))
      for (const { item } of candidates) {
        const slot = slotOf(item)
        if (slot === null) continue
        if (send({ type: 'equip', itemId: item.id, slot, enhancement: item.enhancement })) {
          snap = read()
          changed = true
          break
        }
        blocked.set(blockedKey(item), level)
      }
    }
  }

  return { slots, wornIn, better, slotOf, isKeeper, worthPicking, slotCovered, zoneDone, equipBetter }
}

export type GearPolicy = ReturnType<typeof createGearPolicy>
