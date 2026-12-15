import type { ClassDef } from '../data/classes'
import type { MonsterKinds } from '../data/monsters'
import type { QuestDef, Quests } from '../data/quests'
import type { Items } from './items'
import type { World } from './world'
import { zoneMonsters } from './zones'

/**
 * 開局檢查任務表（見 GLOSSARY「等級任務」）：任務 id 唯一、同職業同節點恰一個；職業存在；任務 NPC 恰在一張據點地圖上而且是任務 NPC；
 * 目標引用的任務道具存在且是任務道具、至少一種怪物會掉它、所有來源怪物（或擊殺目標）屬於該據點所服務的區；獎勵道具存在。
 * 任務道具的掉落機率寫在怪物掉寶表的條目上，所以來源由掉寶表推導。
 */
export function checkQuests(quests: Quests, { world, monsterKinds, items, classes }: { readonly world: World; readonly monsterKinds: MonsterKinds; readonly items: Items; readonly classes: Readonly<Record<string, ClassDef>> }): void {
  quests.forEach((quest, index) => {
    const label = `任務 ${quest.id}`
    if (quests.some((other, otherIndex) => otherIndex < index && other.id === quest.id)) throw new Error(`${label} 的 id 重複`)
    if (!Object.hasOwn(classes, quest.classId)) throw new Error(`${label} 的職業不存在：${quest.classId}`)
    if (quests.some((other, otherIndex) => otherIndex < index && other.classId === quest.classId && other.level === quest.level)) throw new Error(`${label} 與同職業的另一個任務節點等級相同，每個職業每個節點只能有一個任務`)
    const settlement = giverSettlement(world, quest)
    const served = new Set(world.zones.filter(zone => zone.settlement === settlement).flatMap(zoneMonsters))
    checkObjective(quest, label, served, monsterKinds, items)
    for (const { itemId, quantity = 1 } of quest.rewards) {
      if (!Object.hasOwn(items, itemId)) throw new Error(`${label} 的獎勵道具不存在：${itemId}`)
      if (!Number.isInteger(quantity) || quantity < 1) throw new Error(`${label} 的獎勵數量要是正整數：${itemId}`)
    }
  })
}

/** 任務 NPC 所在的據點 id；NPC 不在恰一張地圖上、角色不是任務 NPC、地圖不是據點都是資料錯誤。 */
function giverSettlement(world: World, quest: QuestDef): string {
  const maps = Object.values(world.maps).filter(map => map.npcs.some(npc => npc.id === quest.npc))
  const [map] = maps
  if (maps.length !== 1 || !map) throw new Error(`任務 ${quest.id} 的 NPC 要恰在一張地圖上：${quest.npc}`)
  if (!map.npcs.some(npc => npc.id === quest.npc && npc.role === 'quest-giver')) throw new Error(`任務 ${quest.id} 的 NPC 不是任務 NPC：${quest.npc}`)
  if (!map.settlement) throw new Error(`任務 ${quest.id} 的 NPC 不在據點上：${quest.npc}`)
  return map.settlement.id
}

function checkObjective(quest: QuestDef, label: string, served: ReadonlySet<string>, monsterKinds: MonsterKinds, items: Items): void {
  const { objective } = quest
  if (!Number.isInteger(objective.quantity) || objective.quantity < 1) throw new Error(`${label} 的目標數量要是正整數`)
  if (objective.kind === 'kill') {
    if (!Object.hasOwn(monsterKinds, objective.monster)) throw new Error(`${label} 的目標怪物不存在：${objective.monster}`)
    if (!served.has(objective.monster)) throw new Error(`${label} 的目標怪物不在這個據點所服務的區：${objective.monster}`)
    return
  }
  if (items[objective.itemId]?.quest !== true) throw new Error(`${label} 的收集目標不是任務道具：${objective.itemId}`)
  const sources = Object.entries(monsterKinds).filter(([, kind]) => kind.loot?.entries.some(entry => entry.itemId === objective.itemId))
  if (sources.length === 0) throw new Error(`${label} 的任務道具沒有怪物會掉：${objective.itemId}`)
  for (const [kind] of sources) if (!served.has(kind)) throw new Error(`${label} 的任務道具掉在這個據點所服務的區之外：${kind} → ${objective.itemId}`)
}
