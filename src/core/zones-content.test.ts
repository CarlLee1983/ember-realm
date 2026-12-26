import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { equipmentSlots, weaponSlotId, type SlotDef } from '../data/equipment'
import { items, type ItemDef } from '../data/items'
import { monsterKinds } from '../data/monsters'
import type { TargetShape } from '../data/skills'
import { controlStatuses } from '../data/status'
import { settlementRoles } from '../data/settlement-roles'
import { weaponTypes } from '../data/weapons'
import { world } from '../data/world'
import { trainingZones, type TrainingZone } from '../data/zones'
import { inSafeZone, type Tile } from './map'
import { gearGroupOf, mainStatOf, targetGearOf } from './target-gear'
import { distancesFrom, entranceTiles, key } from './world-paths'
import { firstSettlement, settlementsOf, zoneAt, zoneMonsters } from './zones'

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
/** 第一個據點的商店：第一區的目標裝備要強過它（後面據點的商人賣的是更後面區段的入門裝備）。 */
const shopIds = (world.maps[firstSettlement(world).mapId]?.npcs ?? []).flatMap(npc => (npc.role === 'merchant' ? npc.stock.map(entry => entry.itemId) : []))
const bodySlot = 'body'

const bestByGroup = (list: readonly { readonly item: ItemDef }[]) => {
  const best = new Map<string, number>()
  for (const { item } of list) best.set(gearGroupOf(item), Math.max(best.get(gearGroupOf(item)) ?? 0, mainStatOf(item)))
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
    for (const { item } of shop) shopBest.set(item.kind === 'weapon' ? gearGroupOf(item) : 'armor:' + item.slot, Math.max(shopBest.get(item.kind === 'weapon' ? gearGroupOf(item) : 'armor:' + item.slot) ?? 0, mainStatOf(item)))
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
  const bossSpawns = Object.entries(world.maps).flatMap(([mapId, map]) => map.bossSpawns.map(spawn => ({ mapId, map, ...spawn })))
  const traitsOf = (zone: TrainingZone) => monsterKinds[zone.boss]?.boss

  it('每個練功區恰有一個首領生成點（id 世界唯一），種類有首領欄位，在該區的範圍內、不在安全區，離入口比該區所有一般生成點（含溫馴生物）都遠', () => {
    expect(new Set(bossSpawns.map(spawn => spawn.id)).size).toBe(bossSpawns.length)
    expect(bossSpawns.map(spawn => spawn.kind).sort()).toEqual(trainingZones.map(zone => zone.boss).sort())
    for (const zone of trainingZones) {
      const found = bossSpawns.filter(spawn => spawn.kind === zone.boss)
      expect(found, zone.name).toHaveLength(1)
      const [spawn] = found
      if (!spawn) continue
      expect(traitsOf(zone), zone.name).toBeDefined()
      expect(zoneAt(world, spawn.mapId, spawn.at)?.id, zone.name).toBe(zone.id)
      expect(inSafeZone(spawn.map, spawn.at), zone.name).toBe(false)
      const distances = distancesFrom(spawn.map, entranceTiles(world, spawn.mapId))
      const distanceOf = (at: Tile) => distances.get(key(at)) ?? -1
      const regular = spawn.map.monsterSpawns.filter(other => zoneAt(world, spawn.mapId, other.at)?.id === zone.id)
      if (regular.length === 0 && zone.maps.length > 1) {
        const elsewhere = zone.maps.some(({ mapId }) => mapId !== spawn.mapId && world.maps[mapId]!.monsterSpawns.some(other => zoneAt(world, mapId, other.at)?.id === zone.id))
        expect(elsewhere, zone.name + ' 多層純首領頂層須於其他樓層含一般怪').toBe(true)
      } else {
        expect(regular.length, zone.name + ' 同一張地圖有這一區的一般怪').toBeGreaterThan(0)
        for (const other of regular) expect(distanceOf(spawn.at), zone.name + ' ' + other.kind).toBeGreaterThan(distanceOf(other.at))
      }
    }
  })

  it('首領重生間隔是資料裡的首領欄位：第一區 8 分鐘、每區加 1 分鐘，比同區所有一般怪都長', () => {
    trainingZones.forEach((zone, index) => {
      expect(traitsOf(zone)?.respawnMs, zone.name).toBe((8 + index) * 60_000)
      for (const kind of zoneMonsters(zone)) expect(monsterKinds[kind]?.respawnMs ?? Number.POSITIVE_INFINITY, kind).toBeLessThan(traitsOf(zone)?.respawnMs ?? 0)
    })
  })

  it('首領的追擊範圍不小於同區最大一般怪追擊範圍的 1.5 倍', () => {
    for (const zone of trainingZones) {
      const widest = Math.max(...zoneMonsters(zone).map(kind => monsterKinds[kind]?.leashRange ?? 0))
      expect(traitsOf(zone)?.leashRange, zone.name).toBeGreaterThanOrEqual(1.5 * widest)
    }
  })

  it('首領免疫暈眩、束縛、冰凍、睡眠（正好是無法行動類），吃減速、持續傷害與沉默，看穿隱身', () => {
    for (const zone of trainingZones) {
      expect([...(traitsOf(zone)?.statusImmune ?? [])].sort(), zone.name).toEqual([...controlStatuses].sort())
      expect(traitsOf(zone)?.seesThroughStealth, zone.name).toBe(true)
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

  it('首領的範圍技能：第一、二區只近戰；第三區以後各有一個自身圓的大範圍魔法技能（前搖 1.5 到 2.5 秒），第三、五、八區另有一個較小的物理範圍技能', () => {
    trainingZones.forEach((zone, index) => {
      const number = index + 1
      const spells = monsterKinds[zone.boss]?.spells ?? []
      const big = spells.filter(({ skill }) => skill.shape?.kind === 'self-circle' && skill.castMs !== undefined)
      const physical = spells.filter(({ skill }) => skill.effect.kind === 'strike')
      expect(spells.length, zone.name).toBe(number < 3 ? 0 : 1 + ([3, 5, 8].includes(number) ? 1 : 0))
      if (number < 3) return
      expect(big, zone.name).toHaveLength(1)
      const [bigSkill] = big.map(({ skill }) => skill)
      expect(bigSkill?.castMs ?? 0, zone.name).toBeGreaterThanOrEqual(1500)
      expect(bigSkill?.castMs ?? 0, zone.name).toBeLessThanOrEqual(2500)
      expect(bigSkill?.spell, zone.name + ' 大範圍是法術（沉默打得斷）').toBe(true)
      expect(bigSkill?.effect.kind, zone.name).toBe('magic-damage')
      if (![3, 5, 8].includes(number)) return
      expect(physical, zone.name).toHaveLength(1)
      const small = physical[0]?.skill
      expect(small?.spell, zone.name + ' 物理技能不受沉默影響').toBeUndefined()
      const radiusOf = (shape: TargetShape | undefined) => (shape && shape.kind !== 'single' && shape.kind !== 'line' ? shape.radius : 0)
      expect(radiusOf(small?.shape), zone.name + ' 比大範圍小').toBeLessThan(radiusOf(bigSkill?.shape))
    })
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

describe('據點', () => {
  it('每個據點服務至少一個練功區、含清單裡的每個必備 NPC 角色（商人不賣目標裝備）；第二個據點的商人賣自己區段的新一階回復藥水', () => {
    for (const { id, mapId } of settlementsOf(world)) {
      const map = world.maps[mapId]
      expect(trainingZones.some(zone => zone.settlement === id), id).toBe(true)
      for (const role of settlementRoles) expect(map?.npcs.some(npc => npc.role === role), id + ' ' + role).toBe(true)
      const stocked = (map?.npcs ?? []).flatMap(npc => (npc.role === 'merchant' ? npc.stock.map(entry => entry.itemId) : []))
      const targets = trainingZones.filter(zone => zone.settlement === id).flatMap(zone => targetsOf(zone).map(({ id: itemId }) => itemId))
      expect(stocked.filter(itemId => targets.includes(itemId)), id).toEqual([])
    }
    const ferry = world.maps.ferry?.npcs.flatMap(npc => (npc.role === 'merchant' ? npc.stock.map(entry => entry.itemId) : [])) ?? []
    expect(ferry).toContain('superior-hp-potion')
    expect(ferry).toContain('superior-mp-potion')
  })
})
