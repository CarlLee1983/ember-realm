import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { ammoSlotId, armorMaterials, equipmentSlots, offhandSlotId, weaponSlotId } from '../data/equipment'
import { enhancementData } from '../data/enhancement'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { rateRules } from '../data/rates'
import { weaponTypes } from '../data/weapons'
import { world } from '../data/world'
import { trainingZones } from '../data/zones'
import { checkWear } from './equipment'
import { emptyInventory } from './inventory'
import { itemInfo } from './items'
import { entryChance } from './loot'
import { zoneMonsters } from './zones'

/**
 * 裝備資料的一致性（欄位、武器類型、防具材質、彈藥）：直接檢查正式資料。
 * 道具引用的欄位與類型存在也由 createGame 的開局檢查擋（town.test.ts 用正式資料建立遊戲），這裡補「每個類型有人用、每個欄位拿得到」。
 */

const shopIds = new Set(Object.values(world.maps).flatMap(map => map.npcs.flatMap(npc => (npc.role === 'merchant' ? npc.stock.map(entry => entry.itemId) : []))))
const dropIds = (kinds: readonly string[]) => new Set(kinds.flatMap(kind => (monsterKinds[kind]?.loot?.entries ?? []).map(entry => entry.itemId)))
const allDrops = dropIds(Object.keys(monsterKinds))
const obtainable = (itemId: string) => shopIds.has(itemId) || allDrops.has(itemId)
const zoneDrops = (zoneId: string) => dropIds(zoneMonsters(trainingZones.find(zone => zone.id === zoneId) ?? { shallow: [], deep: [] }))
const itemList = Object.entries(items)

describe('裝備資料', () => {
  it('焦風之主保留原有戰錘和板甲掉率，另有六職從 41 級起能穿的史詩披風', () => {
    for (const [id, chance] of [['galelord-hammer', 0.0558], ['galelord-plate', 0.0558], ['galelord-mantle', 0.036]] as const) {
      const sources = Object.entries(monsterKinds).flatMap(([kind, monster]) =>
        (monster.loot?.entries ?? []).filter(entry => entry.itemId === id).map(entry => ({ kind, entry })),
      )
      expect(sources.map(source => source.kind), id).toEqual(['gale-lord'])
      const { entry } = sources[0]!
      expect(entry.quantity ?? 1, id).toBe(1)
      expect(entryChance(items, entry) * rateRules.defaults.drop, id).toBeCloseTo(chance, 8)
    }
    const cloak = itemInfo(items, 'galelord-mantle')!
    expect(cloak).toMatchObject({ slot: 'cloak', rarity: 'epic', armorMaterial: 'light' })
    const rules = { items, slots: equipmentSlots, weaponTypes, enhancement: enhancementData }
    const bag = emptyInventory(equipmentSlots)
    for (const [classId, classDef] of Object.entries(classes)) {
      expect(checkWear(cloak, bag, rules, { classId, classDef, level: 40 }), classId).toBe('level-too-low')
      expect(checkWear(cloak, bag, rules, { classId, classDef, level: 41 }), classId).toBeNull()
    }
  })

  it('結構性欄位都在：武器、副手、彈藥各一格，其餘欄位容量至少 1，戒指兩格，欄位 id 不重複', () => {
    const ids = equipmentSlots.map(slot => slot.id)

    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toEqual(expect.arrayContaining([weaponSlotId, offhandSlotId, ammoSlotId]))
    expect(equipmentSlots.filter(slot => slot.id !== ammoSlotId)).toHaveLength(9)
    expect(equipmentSlots.every(slot => slot.capacity >= 1)).toBe(true)
    expect(equipmentSlots.find(slot => slot.id === 'ring')?.capacity).toBe(2)
  })

  it('每件裝備的欄位、武器類型與材質都存在：武器在武器欄且有武器類型，防具在其他欄位且材質與欄位的要求一致，彈藥帶彈藥資料', () => {
    for (const [id, item] of itemList) {
      if (item.kind === 'weapon') {
        expect(item.slot, id).toBe(weaponSlotId)
        expect(weaponTypes[item.weaponType ?? ''], id).toBeDefined()
      } else if (item.kind === 'armor') {
        const slot = equipmentSlots.find(other => other.id === item.slot)
        expect(slot, id).toBeDefined()
        expect([weaponSlotId, ammoSlotId], id).not.toContain(item.slot)
        expect(item.armorMaterial !== undefined, id).toBe(slot?.material)
        if (item.armorMaterial) expect(armorMaterials, id).toContain(item.armorMaterial)
      } else if (item.kind === 'ammo') {
        expect(item.ammo, id).toBeDefined()
      } else {
        expect([item.slot, item.weaponType, item.armorMaterial, item.ammo], id).toEqual([undefined, undefined, undefined, undefined])
      }
    }
  })

  it('沒有孤兒類型：每種武器類型都有可取得的武器，每種防具材質都有可取得的防具，職業清單只引用存在的類型與專屬職業', () => {
    for (const type of Object.keys(weaponTypes)) {
      expect(itemList.filter(([id, item]) => item.weaponType === type && obtainable(id)).length, type).toBeGreaterThanOrEqual(1)
    }
    for (const material of armorMaterials) {
      expect(itemList.filter(([id, item]) => item.armorMaterial === material && obtainable(id)).length, material).toBeGreaterThanOrEqual(1)
    }
    for (const [id, classDef] of Object.entries(classes)) {
      for (const type of classDef.weaponTypes) expect(weaponTypes[type], id + ' ' + type).toBeDefined()
      for (const material of classDef.armorMaterials) expect(armorMaterials, id).toContain(material)
    }
    for (const [id, item] of itemList) for (const classId of item.classRestriction ?? []) expect(classes[classId], id).toBeDefined()
  })

  it('每個新增欄位（副手、頭部、手部、腳部、披風、項鍊、戒指）至少有一件可取得的裝備', () => {
    for (const slot of equipmentSlots.filter(other => ![weaponSlotId, ammoSlotId, 'body'].includes(other.id))) {
      expect(itemList.filter(([id, item]) => item.slot === slot.id && obtainable(id)).length, slot.id).toBeGreaterThanOrEqual(1)
    }
  })

  it('武器類型：近戰類射程 1、遠程類射程大於 1 且要彈藥；弓、雙短刃與雙手刃是雙手，單手刃、鈍器與法杖是單手', () => {
    for (const [id, type] of Object.entries(weaponTypes)) {
      if (type.damageClass === 'melee') expect(type.range, id).toBe(1)
      else expect(type.range, id).toBeGreaterThan(1)
      expect(type.ammo !== undefined, id).toBe(type.damageClass === 'ranged')
      expect(type.intervalMs, id).toBeGreaterThan(0)
    }
    const twoHanded = Object.entries(weaponTypes).filter(([, type]) => type.grip === 'two-handed').map(([id]) => id)
    expect(twoHanded.sort()).toEqual(['bow', 'dual-daggers', 'two-handed-blade'])
  })

  it('裝備的加成鍵：武器攻擊與武器命中只有武器用，非武器用明確的衍生數值鍵', () => {
    for (const [id, item] of itemList) {
      if (item.kind === 'weapon') continue
      expect(item.bonuses?.weaponAttack, id).toBeUndefined()
      expect(item.bonuses?.weaponHit, id).toBeUndefined()
    }
  })

  it('箭矢三層：普通箭商店賣、強化箭只有野外深處怪物掉、特殊箭只有地城怪物掉並附帶減速機率', () => {
    const arrows = itemList.filter(([, item]) => item.kind === 'ammo')

    expect(arrows).toHaveLength(3)
    expect(shopIds.has('ash-arrow')).toBe(true)
    expect([...zoneDrops('deep-field')].filter(id => items[id]?.kind === 'ammo')).toEqual(['hardened-arrow'])
    expect([...zoneDrops('dungeon')].filter(id => items[id]?.kind === 'ammo')).toEqual(['clinging-arrow'])
    expect(zoneDrops('near-field').has('hardened-arrow')).toBe(false)
    expect(items['clinging-arrow']?.ammo?.onHit).toEqual({ status: 'slow', chance: 0.25, durationMs: 3000, strength: 30 })
    for (const [id, item] of arrows) expect(item.ammo?.category, id).toBe('arrow')
    expect(arrows.map(([, item]) => item.ammo?.damage ?? 0)).toEqual([...arrows.map(([, item]) => item.ammo?.damage ?? 0)].sort((a, b) => a - b))
  })
})
