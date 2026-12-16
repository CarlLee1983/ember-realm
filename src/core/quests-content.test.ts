import { describe, expect, it } from 'vitest'
import { classes, type ClassDef } from '../data/classes'
import { items as formalItems, type ItemDef, type Items } from '../data/items'
import { monsterKinds as formalKinds, type MonsterKinds } from '../data/monsters'
import { questRules, quests as formalQuests, type Quests } from '../data/quests'
import { rateRules } from '../data/rates'
import { world as formalWorld } from '../data/world'
import { entryChance } from './loot'
import { bossKind, testClasses } from './test-support'
import { questKinds, questTestItems, questWorld, testQuests } from './test-quests'
import { gearGroupOf, mainStatOf, targetGearOf } from './target-gear'
import type { World } from './world'
import { settlementsOf } from './zones'

/**
 * 等級任務的內容規則（見 GLOSSARY「等級任務」）：每個職業在每個節點有任務、沒有孤兒任務道具與孤兒技能書、招牌書由恰一個任務給、
 * 專屬裝備的限制與數值區間、任務份量。規則寫成 questProblems，對正式資料與一份小型內容各跑一次，再各注入一個錯誤確認規則真的會擋。
 * 正式的任務與專屬裝備隨各批練功區落地（15 級任務跟第四區、27 與 41 級任務跟第六到第八區）：節點要求「世界裡已有一個等級段從該節點起的練功區」才生效，
 * 所以前五區（等級段 1、5、10、15、21 起）只有 15 級節點生效；第六區加進來 27 級節點跟著生效，第八區加進來 41 級節點生效，每個職業在每個生效節點各要有一個任務。
 */

interface QuestContent {
  readonly quests: Quests
  readonly nodeLevels: readonly number[]
  /** 任務份量窗口：收集型的期望擊殺數與擊殺型的需要數量都要落在這裡（含頭尾）。 */
  readonly killsWindow: { readonly min: number; readonly max: number }
  /** 算期望擊殺數用的掉寶倍率（預設倍率）。 */
  readonly dropRate: number
  readonly world: World
  readonly monsterKinds: MonsterKinds
  readonly items: Items
  readonly classes: Readonly<Record<string, ClassDef>>
}

/** 專屬裝備跟哪些裝備比數值：武器同武器類型，防具同欄位。 */
const comparedAs = (item: ItemDef) => (item.kind === 'weapon' ? gearGroupOf(item) : 'armor:' + item.slot)

function questProblems({ quests, nodeLevels, killsWindow, dropRate, world, monsterKinds, items, classes: classTable }: QuestContent): string[] {
  const problems: string[] = []
  const settlements = settlementsOf(world)
  const merchants = (upTo: number) => settlements.slice(0, upTo + 1).flatMap(settlement => (world.maps[settlement.mapId]?.npcs ?? []).flatMap(npc => (npc.role === 'merchant' ? npc.stock.map(entry => entry.itemId) : [])))
  const allShop = new Set(merchants(settlements.length))
  const allDrops = new Set(Object.values(monsterKinds).flatMap(kind => kind.loot?.entries.map(entry => entry.itemId) ?? []))
  const starting = new Set(Object.values(classTable).flatMap(classDef => [...classDef.starterKit.items.map(entry => entry.itemId), ...(classDef.starterKit.equipped ?? []), ...(classDef.starterKit.ammo ? [classDef.starterKit.ammo.itemId] : [])]))
  const bookSkill = (itemId: string) => {
    const use = items[itemId]?.use
    return use?.kind === 'learn-skill' ? use.skillId : undefined
  }

  for (const quest of quests) if (!nodeLevels.includes(quest.level)) problems.push(`${quest.id}：節點等級 ${quest.level} 不在節點清單`)
  const liveNodes = nodeLevels.filter(level => world.zones.some(zone => zone.levels.from === level))
  for (const classId of Object.keys(classTable)) {
    for (const level of liveNodes) if (quests.filter(quest => quest.classId === classId && quest.level === level).length !== 1) problems.push(`${classId}：節點 ${level} 要恰有一個任務`)
  }
  for (const [id, item] of Object.entries(items)) {
    if (item.quest && !quests.some(quest => quest.objective.kind === 'collect' && quest.objective.itemId === id)) problems.push(`${id}：孤兒任務道具`)
  }
  for (const [id, item] of Object.entries(items)) {
    if (item.use?.kind === 'learn-skill' && !allShop.has(id) && !allDrops.has(id) && !quests.some(quest => quest.rewards.some(reward => reward.itemId === id))) problems.push(`${id}：技能書沒有取得來源`)
  }
  const names = quests.map(quest => quest.name)
  for (const [index, name] of names.entries()) if (name.trim() === '' || names.indexOf(name) !== index) problems.push(`${quests[index]?.id}：任務名稱空白或重複`)

  for (const quest of quests) {
    const { objective } = quest
    const kills = objective.kind === 'kill' ? [objective.quantity] : Object.values(monsterKinds).flatMap(kind => (kind.loot?.entries ?? []).filter(entry => entry.itemId === objective.itemId).map(entry => objective.quantity / Math.min(1, entryChance(items, entry) * dropRate)))
    for (const expected of kills) if (expected < killsWindow.min || expected > killsWindow.max) problems.push(`${quest.id}：期望擊殺數 ${Math.round(expected)} 不在 ${killsWindow.min} 到 ${killsWindow.max}`)

    const giver = settlements.findIndex(settlement => world.maps[settlement.mapId]?.npcs.some(npc => npc.id === quest.npc))
    for (const { itemId } of quest.rewards) {
      const item = items[itemId]
      const skillId = bookSkill(itemId)
      if (skillId !== undefined) {
        const entry = classTable[quest.classId]?.skills.find(candidate => candidate.skillId === skillId)
        const givers = quests.filter(other => other.classId === quest.classId && other.rewards.some(reward => reward.itemId === itemId))
        const eligible = quests.filter(other => other.classId === quest.classId && other.level <= (entry?.minLevel ?? 0)).map(other => other.level)
        if (!entry) problems.push(`${quest.id}：書 ${itemId} 的技能不在該職業的技能表`)
        else if (givers.length !== 1) problems.push(`${itemId}：招牌書要恰由一個該職業的任務給`)
        else if (quest.level !== Math.max(...eligible)) problems.push(`${quest.id}：書 ${itemId} 要由節點不高於學習等級 ${entry.minLevel} 的最高節點任務給`)
        if (allShop.has(itemId) || allDrops.has(itemId)) problems.push(`${itemId}：任務獎勵的書不能在商店或掉寶表`)
        continue
      }
      if (!item || (item.kind !== 'weapon' && item.kind !== 'armor')) continue
      if (item.rarity !== 'rare') problems.push(`${itemId}：專屬裝備要是稀有`)
      if (item.classRestriction?.length !== 1 || item.classRestriction[0] !== quest.classId) problems.push(`${itemId}：專屬裝備要限定給 ${quest.classId}`)
      if (item.minLevel !== quest.level) problems.push(`${itemId}：專屬裝備的最低等級要等於節點等級 ${quest.level}`)
      if (allDrops.has(itemId) || allShop.has(itemId) || starting.has(itemId)) problems.push(`${itemId}：專屬裝備不能出現在掉寶表、商店或起始配備`)
      const shopBest = Math.max(0, ...merchants(giver).flatMap(id => { const shop = items[id]; return shop && comparedAs(shop) === comparedAs(item) ? [mainStatOf(shop)] : [] }))
      if (mainStatOf(item) <= shopBest) problems.push(`${itemId}：專屬裝備要強過這個節點之前商店賣的最強款（${shopBest}）`)
      const zone = world.zones.filter(candidate => candidate.settlement === settlements[giver]?.id && candidate.levels.from <= quest.level && quest.level <= candidate.levels.to).sort((a, b) => b.levels.from - a.levels.from)[0]
      const epicBest = zone ? Math.max(0, ...targetGearOf(zone, world.zones, monsterKinds, items).flatMap(id => { const target = items[id]; return target?.rarity === 'epic' && comparedAs(target) === comparedAs(item) ? [mainStatOf(target)] : [] })) : 0
      if (epicBest > 0 && mainStatOf(item) >= epicBest) problems.push(`${itemId}：專屬裝備要弱於這一區的史詩目標裝備（${epicBest}）`)
    }
  }
  return problems
}

const formal: QuestContent = { quests: formalQuests, nodeLevels: questRules.nodeLevels, killsWindow: questRules.killsWindow, dropRate: rateRules.defaults.drop, world: formalWorld, monsterKinds: formalKinds, items: formalItems, classes }

describe('等級任務的內容規則：正式資料', () => {
  it('正式資料符合所有規則（節點規則隨各批練功區落地才生效）', () => {
    expect(questProblems(formal)).toEqual([])
  })

  it('節點等級對齊第二據點入口、第三據點入口與最後一區入口：15、27、41', () => {
    expect(questRules.nodeLevels).toEqual([15, 27, 41])
  })

  it('節點只在有練功區從該等級起時生效：15 級（第四區）、27 級（第六區）與 41 級（第八區）三個節點都生效', () => {
    expect(formalWorld.zones.filter(zone => questRules.nodeLevels.some(level => level === zone.levels.from)).map(zone => zone.id)).toEqual(['rust-waste', 'grey-marsh', 'dim-temple'])
  })
})

/** 小型內容：任務測試世界（商人賣 blade 與 rallyBook、首領掉史詩 heirloom 與 crown），任務 q-late 的獎勵換成 5 級專屬胸甲，滿足全部規則。 */
const good = (): QuestContent => {
  const base = questWorld()
  const alpha = base.maps.alpha
  if (!alpha) throw new Error('任務測試世界要有 alpha')
  const maps = { ...base.maps, alpha: { ...alpha, npcs: alpha.npcs.map(npc => (npc.role === 'merchant' ? { ...npc, stock: [{ itemId: 'blade', price: 90 }, { itemId: 'rallyBook', price: 50 }] } : npc)) } }
  return {
    quests: testQuests.map(quest => (quest.id === 'q-late' ? { ...quest, rewards: [{ itemId: 'wardenCuirass' }] } : quest)),
    nodeLevels: [1, 3, 5],
    killsWindow: { min: 1, max: 80 },
    dropRate: 1,
    world: { ...base, maps },
    monsterKinds: { ...questKinds, boss: bossKind({}, { loot: { entries: [{ itemId: 'heirloom', ratio: 1 }, { itemId: 'crown', ratio: 1 }], boss: true } }) },
    items: questTestItems,
    classes: testClasses,
  }
}

describe('等級任務的內容規則：注入錯誤確認規則會擋', () => {
  it('小型內容沒有問題', () => {
    expect(questProblems(good())).toEqual([])
  })

  it('節點生效（有練功區從該節點起）時每個職業都要有任務：缺任務被擋，節點不生效時不要求', () => {
    const content = good()

    expect(questProblems({ ...content, quests: content.quests.filter(quest => quest.id !== 'q-rogue') })).toEqual(['rogue：節點 1 要恰有一個任務'])
    expect(questProblems({ ...content, world: { ...content.world, zones: content.world.zones.map(zone => ({ ...zone, levels: { from: 2, to: 99 } })) }, quests: content.quests.filter(quest => quest.id !== 'q-rogue') })).toEqual([])
  })

  it('拿掉收集任務之後，任務道具成了孤兒、它獎勵的技能書也沒有來源', () => {
    const content = good()

    expect(questProblems({ ...content, quests: content.quests.filter(quest => quest.id !== 'q-gather') })).toEqual(['relic：孤兒任務道具', 'guardBook：技能書沒有取得來源'])
  })

  it('節點等級不在節點清單的任務被擋', () => {
    const content = good()

    expect(questProblems({ ...content, nodeLevels: [1, 5] })).toEqual(['q-gather：節點等級 3 不在節點清單'])
  })

  it('沒有任務用的任務道具是孤兒，沒有來源的技能書是孤兒', () => {
    const content = good()
    const extra: Items = { ...content.items, orphanRelic: { name: '孤兒遺物', kind: 'misc', rarity: 'common', weight: 1, price: 1, quest: true }, orphanBook: { name: '孤兒書', kind: 'consumable', rarity: 'rare', weight: 1, price: 1, use: { kind: 'learn-skill', skillId: 'smash' } } }

    expect(questProblems({ ...content, items: extra })).toEqual(['orphanRelic：孤兒任務道具', 'orphanBook：技能書沒有取得來源'])
  })

  it('任務份量：掉率太低的收集任務與太多擊殺的擊殺任務都被擋', () => {
    const content = good()
    const rare = { ...content.monsterKinds, dummy: { ...questKinds.dummy, loot: { entries: [{ itemId: 'relic', ratio: 0.01 }] } } }
    const big = content.quests.map(quest => (quest.id === 'q-slay' ? { ...quest, objective: { kind: 'kill' as const, monster: 'dummy', quantity: 200 } } : quest))

    expect(questProblems({ ...content, monsterKinds: rare })).toEqual(['q-gather：期望擊殺數 667 不在 1 到 80'])
    expect(questProblems({ ...content, quests: big })).toEqual(['q-slay：期望擊殺數 200 不在 1 到 80'])
  })

  it('招牌書：由兩個任務給、節點不是不高於學習等級的最高節點、同時在商店，各自被擋', () => {
    const content = good()
    const twice = content.quests.map(quest => (quest.id === 'q-late' ? { ...quest, rewards: [{ itemId: 'guardBook' }] } : quest))
    const early = content.quests.map(quest => (quest.id === 'q-slay' ? { ...quest, rewards: [{ itemId: 'guardBook' }] } : quest.id === 'q-gather' ? { ...quest, rewards: [] } : quest))

    expect(questProblems({ ...content, quests: twice })).toEqual(['guardBook：招牌書要恰由一個該職業的任務給', 'guardBook：招牌書要恰由一個該職業的任務給'])
    expect(questProblems({ ...content, quests: early })).toContain('q-slay：書 guardBook 要由節點不高於學習等級 3 的最高節點任務給')
    expect(questProblems({ ...content, quests: content.quests.map(quest => (quest.id === 'q-gather' ? { ...quest, rewards: [{ itemId: 'rallyBook' }] } : quest)) })).toContain('rallyBook：任務獎勵的書不能在商店或掉寶表')
  })

  it('專屬裝備：稀有、限定該職業、最低等級等於節點、不在掉寶表商店與起始配備，數值夾在商店最強款與史詩目標裝備之間', () => {
    const content = good()
    const withBlade = (blade: Partial<ItemDef>): QuestContent => ({ ...content, items: { ...content.items, wardenBlade: { ...(content.items.wardenBlade as ItemDef), ...blade } } })

    expect(questProblems(withBlade({ rarity: 'epic' }))).toEqual(['wardenBlade：專屬裝備要是稀有'])
    expect(questProblems(withBlade({ classRestriction: undefined }))).toEqual(['wardenBlade：專屬裝備要限定給 warden'])
    expect(questProblems(withBlade({ minLevel: 2 }))).toEqual(['wardenBlade：專屬裝備的最低等級要等於節點等級 1'])
    expect(questProblems(withBlade({ bonuses: { weaponAttack: 9 } }))).toEqual(['wardenBlade：專屬裝備要強過這個節點之前商店賣的最強款（9）'])
    expect(questProblems(withBlade({ bonuses: { weaponAttack: 20 } }))).toEqual(['wardenBlade：專屬裝備要弱於這一區的史詩目標裝備（20）'])
    const dropped = { ...content.monsterKinds, wisp: { ...questKinds.wisp, loot: { entries: [{ itemId: 'wardenBlade' }] } } }
    expect(questProblems({ ...content, monsterKinds: dropped })).toEqual(['wardenBlade：專屬裝備不能出現在掉寶表、商店或起始配備'])
  })
})
