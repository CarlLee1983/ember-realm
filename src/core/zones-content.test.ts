import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { equipmentSlots, weaponSlotId, type SlotDef } from '../data/equipment'
import { items, type ItemDef } from '../data/items'
import { monsterKinds, monsterRules } from '../data/monsters'
import { weaponTypes } from '../data/weapons'
import { world } from '../data/world'
import { trainingZones, type TrainingZone } from '../data/zones'
import { inSafeZone } from './map'
import { targetGearOf } from './target-gear'
import { zoneMonsters } from './zones'

/**
 * 練功區的目標裝備與首領（見 GLOSSARY「目標裝備」「首領」）：直接檢查正式資料。
 * 目標裝備由掉寶表與稀有度推導（target-gear.ts），這裡驗證推導出來的結果滿足結構規則：
 * 每區、每個職業、每個必要欄位都有穿得了的稀有目標裝備，往深一區更強，第一區強過商店，最低等級落在區的等級段內；
 * 以及每區一隻首領、掉保證金幣與該區的史詩裝備。
 */

const lootOf = (kind: string) => monsterKinds[kind]?.loot?.entries.map(entry => entry.itemId) ?? []
const targetsOf = (zone: TrainingZone) => targetGearOf(zone, trainingZones, monsterKinds, items).flatMap(id => (items[id] ? [{ id, item: items[id] }] : []))
const rareTargetsOf = (zone: TrainingZone) => targetsOf(zone).filter(({ item }) => item.rarity === 'rare')
const epicTargetsOf = (zone: TrainingZone) => targetsOf(zone).filter(({ item }) => item.rarity === 'epic')
const regularDrops = (zone: TrainingZone) => new Set(zoneMonsters(zone).flatMap(lootOf))
const requiredSlots = equipmentSlots.filter(slot => slot.required)
const shopIds = Object.values(world.maps).flatMap(map => map.npcs.flatMap(npc => (npc.role === 'merchant' ? npc.stock.map(entry => entry.itemId) : [])))
const bodySlot = 'body'

/** 比較「同一類」裝備的分組：武器看武器類型，防具看欄位加材質（見 spec「結構規則」）。 */
const groupOf = (item: ItemDef) => (item.kind === 'weapon' ? 'weapon:' + item.weaponType : 'armor:' + item.slot + ':' + item.armorMaterial)
/** 主要數值：武器看攻擊加成、法杖看魔法傷害加成，防具看防禦加成。 */
const mainStat = (item: ItemDef) => (item.kind === 'weapon' ? (item.weaponType === 'staff' ? item.bonuses?.magicDamage : item.bonuses?.weaponAttack) : item.bonuses?.defense) ?? 0
const bestByGroup = (list: readonly { readonly item: ItemDef }[]) => {
  const best = new Map<string, number>()
  for (const { item } of list) best.set(groupOf(item), Math.max(best.get(groupOf(item)) ?? 0, mainStat(item)))
  return best
}
const canWear = (classId: string, slot: SlotDef, item: ItemDef) => {
  const classDef = classes[classId]
  if (!classDef) return false
  return slot.id === weaponSlotId ? classDef.weaponTypes.includes(item.weaponType ?? '') : item.armorMaterial === undefined || classDef.armorMaterials.includes(item.armorMaterial)
}

describe('目標裝備（由掉寶表推導）', () => {
  it('每個練功區都有目標裝備：都是只在這一區怪物（含首領）掉的稀有或史詩武器與防具，稀有的由一般怪掉、至少兩件', () => {
    for (const zone of trainingZones) {
      const others = trainingZones.filter(other => other.id !== zone.id).flatMap(other => [...zoneMonsters(other), other.boss].flatMap(lootOf))
      expect(targetsOf(zone).length, zone.name).toBeGreaterThan(0)
      for (const { id, item } of targetsOf(zone)) {
        expect(['weapon', 'armor'], zone.name + ' ' + id).toContain(item.kind)
        expect(['rare', 'epic'], zone.name + ' ' + id).toContain(item.rarity)
        expect(others, zone.name + ' ' + id).not.toContain(id)
      }
      expect(rareTargetsOf(zone).length, zone.name).toBeGreaterThanOrEqual(2)
      for (const { id } of rareTargetsOf(zone)) expect(regularDrops(zone).has(id), zone.name + ' ' + id + ' 由一般怪掉').toBe(true)
    }
  })

  it('每區的稀有目標武器涵蓋全部武器類型各至少一件', () => {
    for (const zone of trainingZones) {
      for (const type of Object.keys(weaponTypes)) {
        expect(rareTargetsOf(zone).filter(({ item }) => item.weaponType === type).length, zone.name + ' ' + type).toBeGreaterThanOrEqual(1)
      }
    }
  })

  it('每區每個要材質的必要欄位都有任何職業穿得了的輕材質稀有目標裝備；身體欄另有中與重材質各至少一件', () => {
    for (const classDef of Object.values(classes)) expect(classDef.armorMaterials).toContain('light')
    for (const zone of trainingZones) {
      for (const slot of requiredSlots.filter(other => other.material)) {
        expect(rareTargetsOf(zone).filter(({ item }) => item.slot === slot.id && item.armorMaterial === 'light').length, zone.name + ' ' + slot.id).toBeGreaterThanOrEqual(1)
      }
      for (const material of ['medium', 'heavy']) {
        expect(rareTargetsOf(zone).filter(({ item }) => item.slot === bodySlot && item.armorMaterial === material).length, zone.name + ' ' + material).toBeGreaterThanOrEqual(1)
      }
    }
  })

  it('每區、每個職業、每個必要欄位都至少有一件該職業穿得了的稀有目標裝備', () => {
    for (const zone of trainingZones) {
      for (const classId of Object.keys(classes)) {
        for (const slot of requiredSlots) {
          const wearable = rareTargetsOf(zone).filter(({ item }) => item.slot === slot.id && canWear(classId, slot, item))
          expect(wearable.length, zone.name + ' ' + classId + ' ' + slot.id).toBeGreaterThanOrEqual(1)
        }
      }
    }
  })

  it('每區至少一件史詩目標裝備（武器與防具各至少一件），只有這一區的首領掉', () => {
    for (const zone of trainingZones) {
      const epics = epicTargetsOf(zone)
      expect(epics.some(({ item }) => item.kind === 'weapon'), zone.name + ' 武器').toBe(true)
      expect(epics.some(({ item }) => item.kind === 'armor'), zone.name + ' 防具').toBe(true)
      for (const { id } of epics) {
        expect(lootOf(zone.boss), zone.name + ' ' + id).toContain(id)
        expect(regularDrops(zone).has(id), zone.name + ' ' + id + ' 一般怪不掉').toBe(false)
      }
    }
  })

  it('目標裝備一律有最低等級，落在這一區的等級段內', () => {
    for (const zone of trainingZones) {
      for (const { id, item } of targetsOf(zone)) {
        expect(item.minLevel, zone.name + ' ' + id).toBeGreaterThanOrEqual(zone.levels.from)
        expect(item.minLevel, zone.name + ' ' + id).toBeLessThanOrEqual(zone.levels.to)
      }
    }
  })

  it('往深一區，同一個武器類型、同一個（欄位加材質）組合的最強目標裝備主要數值嚴格更高', () => {
    let compared = 0
    trainingZones.slice(1).forEach((zone, index) => {
      const shallower = bestByGroup(targetsOf(trainingZones[index] ?? zone))
      for (const [group, best] of bestByGroup(targetsOf(zone))) {
        const before = shallower.get(group)
        if (before === undefined) continue
        compared += 1
        expect(best, zone.name + ' ' + group).toBeGreaterThan(before)
      }
    })
    expect(compared).toBeGreaterThanOrEqual(10)
  })

  it('第一區的稀有目標裝備強過商店賣的同類裝備', () => {
    const shop = shopIds.flatMap(id => (items[id] && (items[id].kind === 'weapon' || items[id].kind === 'armor') ? [{ item: items[id] }] : []))
    const shopBest = new Map<string, number>()
    for (const { item } of shop) shopBest.set(item.kind === 'weapon' ? groupOf(item) : 'armor:' + item.slot, Math.max(shopBest.get(item.kind === 'weapon' ? groupOf(item) : 'armor:' + item.slot) ?? 0, mainStat(item)))
    let compared = 0
    for (const [group, best] of bestByGroup(rareTargetsOf(trainingZones[0]))) {
      const shopped = shopBest.get(group.startsWith('weapon:') ? group : group.split(':').slice(0, 2).join(':'))
      if (shopped === undefined) continue
      compared += 1
      expect(best, group).toBeGreaterThan(shopped)
    }
    expect(compared).toBeGreaterThanOrEqual(7)
  })
})

describe('首領', () => {
  const spawnsOf = (kind: string) => Object.entries(world.maps).flatMap(([mapId, map]) => map.monsterSpawns.filter(spawn => spawn.kind === kind).map(spawn => ({ mapId, map, at: spawn.at })))

  it('每個練功區有一隻首領種類，只被一張地圖生成一隻，生成格不在安全區，守在該區怪物所在地圖的最深處', () => {
    for (const zone of trainingZones) {
      const boss = spawnsOf(zone.boss)
      expect(monsterKinds[zone.boss], zone.name).toBeDefined()
      expect(boss, zone.name).toHaveLength(1)
      const [spawn] = boss
      if (!spawn) continue
      expect(inSafeZone(spawn.map, spawn.at), zone.name).toBe(false)
      const regular = spawn.map.monsterSpawns.filter(other => zoneMonsters(zone).includes(other.kind))
      expect(regular.length, zone.name + ' 同一張地圖有這一區的一般怪').toBeGreaterThan(0)
      expect(spawn.at.y, zone.name).toBeGreaterThanOrEqual(Math.max(...regular.map(other => other.at.y)))
    }
  })

  it('首領重生間隔是資料裡的首領間隔（數分鐘級、至少 5 分鐘），比同區所有一般怪都長', () => {
    expect(monsterRules.bossRespawnMs).toBeGreaterThanOrEqual(5 * 60_000)
    for (const zone of trainingZones) {
      expect(monsterKinds[zone.boss]?.respawnMs, zone.name).toBe(monsterRules.bossRespawnMs)
      for (const kind of zoneMonsters(zone)) expect(monsterKinds[kind]?.respawnMs ?? Number.POSITIVE_INFINITY, kind).toBeLessThan(monsterRules.bossRespawnMs)
    }
  })

  it('首領比同區最強的一般怪明顯強：生命 6 到 10 倍、經驗至少 5 倍、攻擊更高', () => {
    for (const zone of trainingZones) {
      const boss = monsterKinds[zone.boss]
      const regular = zoneMonsters(zone).flatMap(kind => (monsterKinds[kind] ? [monsterKinds[kind]] : []))
      const strongest = (pick: (kind: NonNullable<typeof boss>) => number) => Math.max(...regular.map(pick))
      expect(boss?.maxHp, zone.name).toBeGreaterThanOrEqual(6 * strongest(kind => kind.maxHp))
      expect(boss?.maxHp, zone.name).toBeLessThanOrEqual(10 * strongest(kind => kind.maxHp))
      expect(boss?.exp, zone.name).toBeGreaterThanOrEqual(5 * strongest(kind => kind.exp))
      expect(boss?.attack, zone.name).toBeGreaterThan(strongest(kind => kind.attack))
    }
  })

  it('首領掉寶表標 boss：金幣保證（機率 1、下限遠高於一般怪的上限），含這一區的每一件史詩目標裝備', () => {
    for (const zone of trainingZones) {
      const loot = monsterKinds[zone.boss]?.loot
      const regularGoldMax = Math.max(...zoneMonsters(zone).map(kind => monsterKinds[kind]?.loot?.gold?.max ?? 0))
      expect(loot?.boss, zone.name).toBe(true)
      expect(loot?.gold?.chance, zone.name).toBe(1)
      expect(loot?.gold?.min ?? 0, zone.name).toBeGreaterThanOrEqual(5 * regularGoldMax)
      for (const { id } of epicTargetsOf(zone)) expect(lootOf(zone.boss), zone.name).toContain(id)
    }
  })
})
