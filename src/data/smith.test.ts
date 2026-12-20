import { expect, it } from 'vitest'
import { goldPerKill } from '../core/economy'
import { enhanceClassOf } from '../core/enhancement'
import { usableBy } from '../core/equipment'
import { itemInfo } from '../core/items'
import { entryChance } from '../core/loot'
import { sellPrice } from '../core/shop'
import { distancesFrom, entranceTiles, hopsFrom, key } from '../core/world-paths'
import { zoneMonsters } from '../core/zones'
import { classes } from './classes'
import { equipmentSlots } from './equipment'
import { huntWorld, huntKinds } from './hunts'
import { items } from './items'
import { quests } from './quests'
import { reputationRules } from './reputation'
import { isMaterial, isSmith, recipeOf, recipes, reservedFor } from './smith'
import { weaponTypes } from './weapons'
import { trainingZones } from './zones'

it('四處工坊可委託蛾翼短刃，追蹤只留一份材料', () => {
  expect(['hearth-smith', 'ferry-chandler', 'keep-armorer', 'port-merchant'].every(isSmith)).toBe(true)
  expect(isSmith('hearth')).toBe(false)
  expect(recipes[0]?.id).toBe('veil-fang')
  expect(recipeOf('veil-fang')).toEqual({
    id: 'veil-fang', itemId: 'veil-fang', fee: 20,
    materials: [{ itemId: 'ash-shell', quantity: 3 }, { itemId: 'moth-dust', quantity: 2 }],
  })
  expect(isMaterial('ash-shell')).toBe(true)
  expect(isMaterial('veil-fang')).toBe(false)
  expect(reservedFor('veil-fang', 'moth-dust')).toBe(2)
  expect(recipeOf('carapace-vest')).toMatchObject({ fee: 20, materials: [{ itemId: 'ash-shell', quantity: 4 }] })
  expect(reservedFor('carapace-vest', 'ash-shell')).toBe(4)
  expect(reservedFor(null, 'ash-shell')).toBe(0)
  expect(reservedFor(undefined, 'ash-shell')).toBe(0)
  for (const key of ['__proto__', 'constructor', 'toString']) {
    expect(recipeOf(key)).toBeUndefined()
    expect(reservedFor(key, 'ash-shell')).toBe(0)
    expect(isMaterial(key)).toBe(false)
    expect(isSmith(key)).toBe(false)
  }
})

const merchants = Object.values(huntWorld.maps).flatMap(map => map.npcs.filter(npc => npc.role === 'merchant'))
const stock = merchants.flatMap(npc => npc.stock.map(entry => entry.itemId))
const drops = Object.values(huntKinds).flatMap(kind => kind.loot?.entries.map(entry => entry.itemId) ?? [])

it('九件燼紋裝只在工坊取得，沿用職業的武器類型與防具材質', () => {
  const exclusive = recipes.filter(recipe => recipe.id.startsWith('brand-')).map(recipe => recipe.id)
  expect(exclusive).toEqual(['brand-sword', 'brand-bow', 'brand-staff', 'brand-knives', 'brand-whirl', 'brand-lampstaff', 'brand-robe', 'brand-mail', 'brand-plate'])
  const otherSources = new Set([
    ...stock, ...drops,
    ...Object.values(classes).flatMap(def => def.starterKit.items.map(entry => entry.itemId)),
    ...quests.flatMap(quest => quest.rewards.map(reward => reward.itemId)),
  ])
  const wearers = (id: string) => Object.entries(classes).filter(([classId, classDef]) => {
    const item = itemInfo(items, id)
    return item && usableBy(item, { classId, classDef, level: 12 })
  }).map(([classId]) => classId)
  const peers = ['wolf-fang', 'fang-bow', 'wolf-bone-staff', 'fang-knives', 'fang-whirl', 'fang-lampstaff', 'ash-weave-robe', 'charred-hide', 'tusk-plate']
  exclusive.forEach((id, index) => {
    expect(otherSources.has(id), id).toBe(false)
    expect(items[id]?.minLevel).toBe(12)
    expect(wearers(id), id).toEqual(wearers(peers[index]!))
  })
})

it('十二區都有各職慣用武器與三種護甲，武器類型齊全', () => {
  expect(new Set(recipes.flatMap(({ itemId }) => items[itemId]?.weaponType ?? []))).toEqual(new Set(Object.keys(weaponTypes)))
  for (const zone of trainingZones) {
    const gear = recipes.map(({ itemId }) => items[itemId]).filter(item =>
      item?.minLevel && item.minLevel > zone.levels.from && item.minLevel <= zone.levels.to)
    for (const type of ['one-handed-blade', 'bow', 'staff', 'dual-daggers', 'whirl-blade', 'lamp-staff']) {
      expect(gear.some(item => item?.weaponType === type), zone.name + type).toBe(true)
    }
    for (const material of ['light', 'medium', 'heavy']) {
      expect(gear.some(item => item?.armorMaterial === material), zone.name + material).toBe(true)
    }
  }
})

it('成品能強化，每配方只用當前或先前獵場一般怪可農的材料，六職均可負重', () => {
  expect(new Set(recipes.map(recipe => recipe.id)).size).toBe(recipes.length)
  expect(merchants.filter(npc => isSmith(npc.id))).toHaveLength(4)
  const capacity = Math.min(...Object.values(classes).map(def => def.base.carryCapacity))
  const routes = hopsFrom(huntWorld, huntWorld.start)
  const reachable = Object.entries(huntWorld.maps).flatMap(([mapId, map]) => {
    if (!routes.has(mapId)) return []
    const distances = distancesFrom(map, entranceTiles(huntWorld, mapId))
    return map.monsterSpawns.filter(spawn => distances.has(key(spawn.at)))
  })
  for (const { id, itemId, materials, fee } of recipes) {
    const gear = items[itemId]!
    expect(itemId).toBe(id)
    expect(gear.rarity, id).toBe('rare')
    expect(gear.bound || gear.quest || gear.classRestriction, id).toBeUndefined()
    expect(stock).not.toContain(id)
    if (!id.startsWith('brand-')) expect(drops).toContain(id)
    expect(enhanceClassOf({ items, slots: equipmentSlots }, id), id).toBe(gear.kind)
    expect(Number.isSafeInteger(fee) && fee > 0, id).toBe(true)
    expect(materials.length).toBeGreaterThan(0)
    expect(new Set(materials.map(part => part.itemId)).size).toBe(materials.length)
    const kinds = trainingZones.filter(zone => zone.levels.from < gear.minLevel!).flatMap(zoneMonsters)
    const spawns = reachable.filter(spawn => kinds.includes(spawn.kind))
    let weight = 0
    for (const part of materials) {
      const material = items[part.itemId]!
      expect(material.kind).toBe('misc')
      expect(material.bound || material.quest || material.timed).toBeUndefined()
      expect(stock).not.toContain(part.itemId)
      expect(Number.isSafeInteger(part.quantity) && part.quantity > 0).toBe(true)
      expect(spawns.some(spawn => huntKinds[spawn.kind]?.loot?.entries.some(entry =>
        entry.itemId === part.itemId && entryChance(items, entry) > 0)), id + ' ' + part.itemId).toBe(true)
      weight += part.quantity * material.weight
    }
    expect(Math.max(weight, gear.weight), id).toBeLessThan(capacity)
  }
})

it.each([
  ['shoal', 'brine-shell', 'ray-fin'], ['dock', 'tar-rope', 'hull-rivet'],
  ['sluice', 'sluice-scale', 'valve-tooth'], ['tower', 'mirror-wing', 'beacon-wick'],
])('%s 的九張配方在當區就能湊齊，任務物不作鍛材', (id, first, second) => {
  const zone = trainingZones.find(zone => zone.id === id)!
  const local = recipes.filter(recipe => recipe.id.startsWith(id + '-'))
  expect(local).toHaveLength(9)
  for (const recipe of local) {
    expect(recipe.materials.map(part => part.itemId)).toEqual([first, second])
  }
  for (const material of [first, second]) {
    const sources = zoneMonsters(zone).filter(kind => huntKinds[kind].loot?.entries.some(entry => entry.itemId === material))
    expect(sources).toHaveLength(2)
  }
  expect(isMaterial('salt-glass')).toBe(false)
  expect(isMaterial('old-lens')).toBe(false)
})

it('每張配方的工錢不超過該區十隻普通怪的預期金幣，除入門兩件外製作轉賣不優於直接售料', () => {
  for (const { id, materials, fee } of recipes) {
    const gear = items[id]!
    const zone = trainingZones.find(zone => zone.levels.to >= gear.minLevel!)!
    expect.soft(fee, id).toBeLessThanOrEqual(10 * goldPerKill(zone, huntKinds, 1))
    if (id === 'veil-fang' || id === 'carapace-vest') continue
    for (const { sellPrice: factor } of Object.values(reputationRules.tiers)) {
      const value = materials.reduce((sum, part) => sum + sellPrice(items[part.itemId]!, factor) * part.quantity, 0)
      expect.soft(sellPrice(gear, factor) - fee, id).toBeLessThanOrEqual(value)
    }
  }
})
