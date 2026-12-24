import { describe, expect, it } from 'vitest'
import { attributeBreakpoints, attributeKeys, derivedStatKeys, encumbranceRules, growthRules } from '../data/character'
import { classes } from '../data/classes'
import { experienceCurve } from './experience'
import { recipes } from '../data/smith'
import { items, rarities } from '../data/items'
import { rarityRules } from '../data/loot'
import { deathGrades, deathRules } from '../data/death'
import { atonePrices, priceAt, resetPrices, type PriceTable } from '../data/prices'
import { reputationRules } from '../data/reputation'
import { satietyRules } from '../data/satiety'
import { storageRules } from '../data/storage'
import { monsterKinds } from '../data/monsters'
import { crowdSkeletons } from '../data/monsters-wildlife'
import { quests } from '../data/quests'
import { rateRules } from '../data/rates'
import { skills } from '../data/skills'
import { harmfulStatuses, magicResistReductionCap, magicResistReductions } from '../data/status'
import { world } from '../data/world'
import { trainingZones } from '../data/zones'
import { entryChance } from './loot'
import { inSafeZone } from './map'
import { deathGradeAt, firstSettlement, settlementsOf, zoneAt, zoneMonsters } from './zones'
import { expPerKill, goldPerKill } from './economy'
import { recoveryPrice } from './recovery'
import { sellPrice, stockPrice } from './shop'
import { targetGearOf } from './target-gear'

/**
 * 內容資料的一致性：直接檢查正式資料（不是測試用的小資料），平衡調整後最常出的錯是名字重複、引用不存在的道具、
 * 新道具沒人掉。數值本身好不好玩由 balance-suite.ts 的模擬負責。
 */

/** 練功區各自的一般怪物種類（來源是區表 src/data/zones.ts，首領另在 zones-content.test.ts 檢查）。 */
const zones: Readonly<Record<string, readonly string[]>> = Object.fromEntries(trainingZones.map(zone => [zone.name, zoneMonsters(zone)]))

const placeholderWords = /placeholder|佔位|待補|待定|TODO|TBD|XXX/i

const itemIds = Object.keys(items)
const spawnedKinds = new Set(Object.values(world.maps).flatMap(map => [...map.monsterSpawns, ...map.bossSpawns].map(spawn => spawn.kind)))
const shopEntries = Object.values(world.maps).flatMap(map => map.npcs.flatMap(npc => (npc.role === 'merchant' ? npc.stock : [])))
/** 價目價的每個可能值：固定價就是它自己，階梯表是每一段的價。 */
const listedPrices = (price: number | PriceTable): readonly number[] => (typeof price === 'number' ? [price] : price.map(entry => entry.price))
/** 等級任務的獎勵（專屬裝備與招牌技能書）：只有任務給，也算拿得到。 */
const questRewardIds = quests.flatMap(quest => quest.rewards.map(reward => reward.itemId))
const dropsOf = (kind: string) => (monsterKinds[kind]?.loot?.entries ?? []).map(entry => entry.itemId)

describe('內容資料', () => {
  it('沒有佔位名稱：道具、怪物、技能、NPC、地圖、任務的名稱與說明不含佔位字樣，名稱各自不重複', () => {
    const names = [
      ...Object.values(items).map(item => item.name),
      ...Object.values(monsterKinds).map(kind => kind.name),
      ...Object.values(skills).map(skill => skill.name),
      ...Object.values(world.maps).flatMap(map => [map.name, ...map.npcs.map(npc => npc.name)]),
      ...quests.map(quest => quest.name),
    ]
    const texts = [...names, ...Object.values(skills).map(skill => skill.description), ...quests.map(quest => quest.text)]

    expect(texts.filter(text => placeholderWords.test(text))).toEqual([])
    expect(names.filter((name, index) => names.indexOf(name) !== index)).toEqual([])
    expect(names.filter(name => name.trim() === '')).toEqual([])
  })

  it('每個掉寶表條目都指向存在的道具，算出的機率（稀有度基準 × 比例）落在該稀有度的機率帶內（任務道具不受機率帶約束，份量由 quests-content.test.ts 的期望擊殺數管）；每種怪物都有金幣', () => {
    for (const [kind, { loot }] of Object.entries(monsterKinds)) {
      for (const entry of loot?.entries ?? []) {
        const item = items[entry.itemId]
        expect(item, kind + ' 掉 ' + entry.itemId).toBeDefined()
        if (item?.quest) continue
        const { band } = rarityRules[item?.rarity ?? 'common']
        const chance = entryChance(items, entry)
        expect(chance, kind + ' 掉 ' + entry.itemId).toBeGreaterThanOrEqual(band.min)
        if (band.maxInclusive) expect(chance, kind + ' 掉 ' + entry.itemId).toBeLessThanOrEqual(band.max)
        else expect(chance, kind + ' 掉 ' + entry.itemId).toBeLessThan(band.max)
      }
      expect(loot?.gold, kind + ' 沒有金幣掉落').toBeDefined()
    }
  })

  it('稀有度機率規則：基準機率落在自己的帶內，普通到稀有的帶由高到低互不重疊；必掉的雜物（比例封頂）都是普通', () => {
    const [common, uncommon, rare] = [rarityRules.common, rarityRules.uncommon, rarityRules.rare]
    for (const rarity of rarities) {
      const { baseChance, band } = rarityRules[rarity]
      expect(baseChance, rarity).toBeGreaterThanOrEqual(band.min)
      expect(baseChance, rarity).toBeLessThanOrEqual(band.max)
    }
    expect(common.band.min).toBe(uncommon.band.max)
    expect(uncommon.band.min).toBe(rare.band.max)
    expect(common.band.max).toBe(1)
    for (const [kind, { loot }] of Object.entries(monsterKinds)) {
      for (const entry of loot?.entries ?? []) {
        if (entryChance(items, entry) === 1) expect(items[entry.itemId]?.rarity, kind + ' 必掉 ' + entry.itemId).toBe('common')
      }
    }
  })

  it('史詩道具只出現在首領的掉寶表，最大掉寶倍率（50）下史詩條目的機率仍低於 1；首領史詩帶的上緣乘最大倍率也低於 1', () => {
    for (const [kind, { loot }] of Object.entries(monsterKinds)) {
      for (const entry of loot?.entries ?? []) {
        if (items[entry.itemId]?.rarity !== 'epic') continue
        expect(loot?.boss, kind + ' 掉史詩 ' + entry.itemId).toBe(true)
        expect(entryChance(items, entry) * rateRules.max, kind + ' 掉 ' + entry.itemId).toBeLessThan(1)
      }
    }
    expect(rarityRules.epic.band.max * rateRules.max).toBeLessThan(1)
  })

  it('商店賣的每樣東西都存在，價目價（含查表的每一段）不低於道具基準價', () => {
    expect(shopEntries.length).toBeGreaterThan(0)
    for (const { itemId, price } of shopEntries) {
      const item = items[itemId]
      expect(item, itemId + ' 在商店價目裡').toBeDefined()
      for (const listed of listedPrices(price)) expect(listed, itemId).toBeGreaterThanOrEqual(item?.price ?? Number.POSITIVE_INFINITY)
    }
  })

  it('聲望倍率的上下極端組合下，每件商品的購買價都大於賣出價：來回買賣不獲利', () => {
    const buyLow = Math.min(...Object.values(reputationRules.tiers).map(tier => tier.buyPrice))
    const sellHigh = Math.max(...Object.values(reputationRules.tiers).map(tier => tier.sellPrice))
    for (const { itemId, price } of shopEntries) {
      const base = items[itemId]?.price ?? 0
      for (const level of [1, ...trainingZones.map(zone => zone.levels.from)]) {
        const entry = { itemId, price }
        expect(stockPrice(entry, level, buyLow), itemId + ' ' + level).toBeGreaterThan(sellPrice({ price: base }, sellHigh))
      }
    }
  })

  it('每個道具都有正的重量；食物有恢復量，而且商人賣或怪物掉', () => {
    for (const [id, item] of Object.entries(items)) expect(item.weight, id).toBeGreaterThan(0)
    const foods = Object.entries(items).filter(([, item]) => item.use?.kind === 'eat')
    expect(foods.map(([id]) => id).sort()).toEqual(['game-meat', 'hearth-cake', 'smoked-jerky'])
    for (const [id, item] of foods) {
      expect(item.use?.kind === 'eat' ? item.use.satiety : 0, id).toBeGreaterThan(0)
      expect(shopEntries.some(entry => entry.itemId === id) || Object.keys(monsterKinds).some(kind => dropsOf(kind).includes(id)), id).toBe(true)
    }
    const hpPotion = shopEntries.find(entry => entry.itemId === 'hp-potion')?.price
    for (const id of ['hearth-cake', 'smoked-jerky']) expect(shopEntries.find(entry => entry.itemId === id)?.price, id).toBeLessThanOrEqual(Number(hpPotion))
  })

  it('負重門檻遞增、倉庫與飽食度參數都來自資料', () => {
    expect(encumbranceRules.heavyAbove).toBeLessThan(encumbranceRules.overloadedAbove)
    expect(encumbranceRules.overloadedAbove).toBeLessThan(1)
    expect(storageRules).toEqual({ slotLimit: 80, withdrawFee: 50 })
    expect(satietyRules).toEqual({ max: 1000, lowBelow: 150, deathLoss: 100 })
  })

  it('各職業的起始配備與快捷欄引用的道具、技能都存在，快捷欄的技能都是該職業的起手技能', () => {
    for (const [id, { starterKit, skills: classSkills }] of Object.entries(classes)) {
      for (const { itemId } of starterKit.items) expect(items[itemId], id + ' ' + itemId).toBeDefined()
      for (const slot of starterKit.hotbar) {
        if (slot?.kind === 'item') expect(items[slot.itemId], id + ' ' + slot.itemId).toBeDefined()
        if (slot?.kind === 'skill') expect(classSkills.find(entry => entry.skillId === slot.skillId)?.starter, id + ' ' + slot.skillId).toBe(true)
      }
    }
  })

  it('每張地圖生成點的怪物種類都有資料，每種怪物都被某張地圖生成，且都歸在某個練功區（一般怪或首領）或是溫馴生物', () => {
    for (const kind of spawnedKinds) expect(monsterKinds[kind], kind).toBeDefined()
    expect([...Object.keys(monsterKinds)].filter(kind => !spawnedKinds.has(kind))).toEqual([])
    expect([...Object.values(zones).flat(), ...trainingZones.map(zone => zone.boss), ...trainingZones.flatMap(zone => zone.tame)].sort()).toEqual([...spawnedKinds].sort())
  })

  it('沒有孤兒道具：每個道具要嘛有怪物掉、要嘛商店賣、要嘛是起始配備、要嘛是等級任務的獎勵或工坊成品', () => {
    const obtainable = new Set([
      ...questRewardIds,
      ...recipes.map(recipe => recipe.itemId),
      ...Object.keys(monsterKinds).flatMap(dropsOf),
      ...shopEntries.map(entry => entry.itemId),
      ...Object.values(classes).flatMap(classDef => classDef.starterKit.items.map(entry => entry.itemId)),
    ])
    expect(itemIds.filter(id => !obtainable.has(id))).toEqual([])
  })

  it('餘燼精華：稀有、最低使用等級 30、只在地城怪物的掉寶表、商店不賣', () => {
    const shopIds = shopEntries.map(entry => entry.itemId)
    const droppedBy = Object.keys(monsterKinds).filter(kind => dropsOf(kind).includes('ember-essence'))

    expect(items['ember-essence']).toMatchObject({ rarity: 'rare', minLevel: 30, use: { kind: 'grant-points' } })
    expect(droppedBy.length).toBeGreaterThan(0)
    expect(droppedBy.filter(kind => !zones['地城']?.includes(kind))).toEqual([])
    expect(shopIds).not.toContain('ember-essence')
  })

  it('屬性重置道具：商人賣、價格隨最高等級加價、沒有怪物掉', () => {
    const listing = shopEntries.find(entry => entry.itemId === 'attribute-reset')

    expect(items['attribute-reset']?.use).toEqual({ kind: 'reset-attributes' })
    expect(typeof listing?.price).toBe('object')
    expect(items['attribute-reset']?.price).toBe(100)
    expect(Object.keys(monsterKinds).flatMap(dropsOf)).not.toContain('attribute-reset')
  })

  it('屬性重置道具的價格表涵蓋練功區表的每一段，每段落在該區每擊殺金幣期望（預設金幣倍率）的 40 到 160 倍', () => {
    expect(resetPrices.map(entry => entry.fromLevel)).toEqual(trainingZones.map(zone => zone.levels.from))
    for (const zone of trainingZones) {
      const ratio = priceAt(resetPrices, zone.levels.from) / goldPerKill(zone, monsterKinds, rateRules.defaults.gold)
      expect(ratio, zone.id).toBeGreaterThanOrEqual(40)
      expect(ratio, zone.id).toBeLessThanOrEqual(160)
    }
  })

  it('贖罪價格表涵蓋練功區表的每一段，每步落在該區每擊殺金幣期望的 2 到 8 倍', () => {
    expect(atonePrices.map(entry => entry.fromLevel)).toEqual(trainingZones.map(zone => zone.levels.from))
    for (const zone of trainingZones) {
      const ratio = priceAt(reputationRules.atone.prices, zone.levels.from) / goldPerKill(zone, monsterKinds, rateRules.defaults.gold)
      expect(ratio, zone.id).toBeGreaterThanOrEqual(2)
      expect(ratio, zone.id).toBeLessThanOrEqual(8)
    }
  })

  it('強化卷軸：四種各自標明類別與熾燃；普通卷軸商人賣（武器 500、防具 350），掉落只在練功區表第二區起的怪，熾燃只掉不賣', () => {
    const scrollIds = ['weapon-enhance-scroll', 'armor-enhance-scroll', 'blaze-weapon-scroll', 'blaze-armor-scroll']
    const [firstZone, ...laterZones] = trainingZones
    const bosses = laterZones.map(zone => zone.boss)
    const shopPrice = (itemId: string) => shopEntries.find(entry => entry.itemId === itemId)?.price

    expect(scrollIds.map(id => items[id]?.use)).toEqual([
      { kind: 'enhance', enhanceClass: 'weapon' },
      { kind: 'enhance', enhanceClass: 'armor' },
      { kind: 'enhance', enhanceClass: 'weapon', blaze: true },
      { kind: 'enhance', enhanceClass: 'armor', blaze: true },
    ])
    expect(scrollIds.map(id => items[id]?.rarity)).toEqual(['uncommon', 'uncommon', 'rare', 'rare'])
    expect(scrollIds.map(shopPrice)).toEqual([500, 350, undefined, undefined])
    expect([...zoneMonsters(firstZone), firstZone.boss].flatMap(dropsOf).filter(id => scrollIds.includes(id))).toEqual([])
    for (const zone of laterZones) {
      for (const kind of zoneMonsters(zone)) expect(dropsOf(kind).filter(id => scrollIds.includes(id)), zone.name + ' 的 ' + kind).toEqual(scrollIds)
    }
    for (const boss of bosses) expect(dropsOf(boss).filter(id => scrollIds.includes(id)), boss).toEqual(scrollIds)
  })

  it('怪物隨區域變強：往深一區，所有怪物的經驗、血量、金幣上限都高過前一區最強的那隻', () => {
    const measures = [
      (kind: string) => monsterKinds[kind]?.exp ?? 0,
      (kind: string) => monsterKinds[kind]?.maxHp ?? 0,
      (kind: string) => monsterKinds[kind]?.loot?.gold?.max ?? 0,
    ]
    // 地城 1F 的骷髏刻意做得脆、單隻收穫低，靠數量與重生補回（打怪體感規格「骷髏強度」「獎勵」）。
    const ladder = Object.values(zones).map(kinds => kinds.filter(kind => !crowdSkeletons.includes(kind)))
    for (const measure of measures) {
      ladder.slice(1).forEach((kinds, index) => {
        const previous = Math.max(...(ladder[index] ?? []).map(measure))
        expect(Math.min(...kinds.map(measure))).toBeGreaterThan(previous)
      })
    }
  })

  it('練功區表：等級段從 1 級起首尾相接，每區一般怪物與首領的種類都有資料，一般怪與首領不重複', () => {
    expect(trainingZones[0].levels.from).toBe(1)
    trainingZones.slice(1).forEach((zone, index) => expect(zone.levels.from, zone.name).toBe(trainingZones[index]?.levels.to))
    const kinds = trainingZones.flatMap(zone => [...zoneMonsters(zone), zone.boss])
    for (const zone of trainingZones) {
      expect(zone.levels.to, zone.name).toBeGreaterThan(zone.levels.from)
      for (const kind of [...zoneMonsters(zone), zone.boss]) expect(monsterKinds[kind], zone.name + ' ' + kind).toBeDefined()
    }
    expect(new Set(kinds).size).toBe(kinds.length)
  })

  it('每個練功區都有目標裝備（由該區怪物與首領的掉寶表推導）', () => {
    for (const zone of trainingZones) expect(targetGearOf(zone, trainingZones, monsterKinds, items).length, zone.name).toBeGreaterThanOrEqual(1)
  })

  it('商店價格合理（以預設金幣倍率重算）：每件商品不貴過野外深處 30 次擊殺的金幣期望，一瓶 HP 藥水不貴過近野外 10 次擊殺；屬性重置道具另有 40 到 160 倍的窗口', () => {
    const [near, deep] = trainingZones
    const deepGold = goldPerKill(deep ?? trainingZones[0], monsterKinds, rateRules.defaults.gold)
    const nearGold = goldPerKill(near, monsterKinds, rateRules.defaults.gold)
    for (const { itemId, price } of shopEntries) {
      if (itemId === 'attribute-reset') continue
      for (const listed of listedPrices(price)) expect(listed, itemId).toBeLessThanOrEqual(30 * deepGold)
    }
    expect(shopEntries.find(entry => entry.itemId === 'hp-potion')?.price).toBeLessThanOrEqual(10 * nearGold)
  })

  it('經驗曲線嚴格遞增：40 級以前每級約前一級的 1.25 倍、之後至少 1.04 倍（50 級起原需求乘四）；上限 99 級', () => {
    expect(experienceCurve.length + 1).toBe(99)
    experienceCurve.forEach((needed, index) => {
      const previous = experienceCurve[index - 1]
      if (previous === undefined) return
      expect(needed / previous, '第 ' + (index + 1) + ' 級').toBeGreaterThanOrEqual(index + 1 <= 40 ? 1.24 : 1.04)
    })
  })

  it('階梯斷點表：每張表的屬性值與累計加成都遞增，最後一項的屬性值就是屬性硬上限；衍生數值只掛在有定義的鍵上', () => {
    for (const attribute of attributeKeys) {
      for (const [stat, table] of Object.entries(attributeBreakpoints[attribute])) {
        expect(derivedStatKeys, attribute + '→' + stat).toContain(stat)
        expect(table.at(-1)?.[0], attribute + '→' + stat).toBe(growthRules.attributeHardCap)
        table.slice(1).forEach(([from, bonus], index) => {
          expect(from, attribute + '→' + stat).toBeGreaterThan(table[index]?.[0] ?? 0)
          expect(bonus, attribute + '→' + stat).toBeGreaterThanOrEqual(table[index]?.[1] ?? 0)
        })
      }
    }
  })

  it('職業資料：建角上限不超過屬性硬上限，基礎屬性在建角上限以內，HP／MP 成長表的最後一階在硬上限以內', () => {
    for (const [id, classDef] of Object.entries(classes)) {
      const { cap, capOverrides, points } = classDef.creation
      expect(points, id).toBeGreaterThan(0)
      for (const key of attributeKeys) {
        const limit = capOverrides[key] ?? cap
        expect(limit, id + '.' + key).toBeLessThanOrEqual(growthRules.attributeHardCap)
        expect(classDef.attributes[key], id + '.' + key).toBeLessThanOrEqual(limit)
      }
      for (const table of [classDef.hpGrowth, classDef.mpGrowth]) expect(table.at(-1)?.[0], id).toBeLessThanOrEqual(growthRules.attributeHardCap)
    }
  })
})

describe('技能與技能書', () => {
  const books = Object.entries(items).flatMap(([id, item]) => (item.use?.kind === 'learn-skill' ? [{ id, skillId: item.use.skillId }] : []))
  const obtainable = new Set([...Object.keys(monsterKinds).flatMap(dropsOf), ...shopEntries.map(entry => entry.itemId), ...questRewardIds])

  it('每個職業的技能清單引用存在的技能，恰好兩個起手技能（1 級），最低學習等級隨階數不遞減', () => {
    for (const [id, { skills: list }] of Object.entries(classes)) {
      for (const { skillId } of list) expect(skills[skillId], id + ' ' + skillId).toBeDefined()
      const starters = list.filter(entry => entry.starter)
      expect(starters.length, id).toBe(2)
      expect(starters.map(entry => entry.minLevel), id).toEqual([1, 1])
      expect(list.slice(0, 2).every(entry => entry.starter), id + ' 起手技能排在清單最前面').toBe(true)
      const levels = list.map(entry => entry.minLevel)
      expect(levels, id).toEqual([...levels].sort((a, b) => a - b))
      expect(new Set(list.map(entry => entry.skillId)).size, id + ' 技能不重複').toBe(list.length)
    }
  })

  it('每個技能書指向存在的技能，書與技能一對一，書的技能屬於某個職業且不是起手技能（沒有孤兒書）', () => {
    const learnable = Object.values(classes).flatMap(classDef => classDef.skills.filter(entry => !entry.starter).map(entry => entry.skillId))
    for (const { id, skillId } of books) {
      expect(skills[skillId], id).toBeDefined()
      expect(learnable, id + ' 的技能沒有職業要學').toContain(skillId)
    }
    expect(books.map(book => book.skillId).filter((skillId, index, all) => all.indexOf(skillId) !== index)).toEqual([])
  })

  it('每個非起手技能都有書、書拿得到（商店賣、怪物掉或等級任務給）；每個技能至少屬於一個職業', () => {
    const booked = new Set(books.filter(book => obtainable.has(book.id)).map(book => book.skillId))
    const listed = new Set(Object.values(classes).flatMap(classDef => classDef.skills.map(entry => entry.skillId)))
    const missing = Object.values(classes).flatMap(classDef => classDef.skills.filter(entry => !entry.starter && !booked.has(entry.skillId)).map(entry => entry.skillId))

    expect(missing).toEqual([])
    expect(Object.keys(skills).filter(skillId => !listed.has(skillId))).toEqual([])
    expect(Object.values(classes).flatMap(classDef => classDef.skills.filter(entry => entry.starter).map(entry => entry.skillId)).filter(skillId => books.some(book => book.skillId === skillId))).toEqual([])
  })
})

describe('狀態與魔法抗性', () => {
  it('魔法抗性階梯：抗性值與減免都遞增，最高一階不超過減免上限（不會讓魔法完全無效）', () => {
    magicResistReductions.slice(1).forEach(([from, reduction], index) => {
      expect(from).toBeGreaterThan(magicResistReductions[index]?.[0] ?? 0)
      expect(reduction).toBeGreaterThan(magicResistReductions[index]?.[1] ?? 0)
    })
    expect(magicResistReductions.at(-1)?.[1]).toBeLessThanOrEqual(magicResistReductionCap)
    expect(magicResistReductionCap).toBeLessThan(100)
  })

  it('怪物都有魔法抗性（非負整數）；狀態抗性與免疫只引用存在的狀態', () => {
    for (const [kind, data] of Object.entries(monsterKinds)) {
      expect(Number.isInteger(data.magicResist) && data.magicResist >= 0, kind).toBe(true)
      for (const status of [...Object.keys(data.statusResist ?? {}), ...(data.statusImmune ?? data.boss?.statusImmune ?? [])]) expect(harmfulStatuses as readonly string[], kind).toContain(status)
    }
  })
})

describe('死亡分級資料', () => {
  it('每個練功區有合法分級；區裡每個生成點（一般怪、溫馴生物、首領）依所在格查到的區就是這一區，所以死亡分級跟著區走', () => {
    for (const zone of trainingZones) {
      expect(deathGrades, zone.id).toContain(zone.deathGrade)
      const members = [...zoneMonsters(zone), ...zone.tame, zone.boss]
      const spawns = Object.entries(world.maps).flatMap(([mapId, map]) => [...map.monsterSpawns, ...map.bossSpawns].filter(spawn => members.includes(spawn.kind)).map(spawn => ({ mapId, spawn })))
      expect(new Set(spawns.map(({ spawn }) => spawn.kind)), zone.id).toEqual(new Set(members))
      for (const { mapId, spawn } of spawns) {
        expect(zoneAt(world, mapId, spawn.at)?.id, `${spawn.kind} 在 ${mapId} (${spawn.at.x}, ${spawn.at.y})`).toBe(zone.id)
        expect(deathGradeAt(world, mapId, spawn.at), `${spawn.kind} 在 ${mapId}`).toBe(zone.deathGrade)
      }
    }
  })

  it('據點整張都是安全區（分級恆為安全）；每個據點服務至少一個練功區', () => {
    const settlements = settlementsOf(world)
    expect(settlements.length).toBeGreaterThan(0)
    for (const { id, mapId } of settlements) {
      const map = world.maps[mapId]
      expect(map && deathGradeAt(world, mapId, map.spawn), id).toBe('safe')
      expect(trainingZones.some(zone => zone.settlement === id), id).toBe(true)
    }
  })

  it('規則表單調（安全 ≤ 一般 ≤ 危險）；豁免等級之上還有練功區（死亡懲罰有用武之地）', () => {
    const { safe, normal, danger } = deathRules.grades
    expect(safe.expLoss).toBeLessThanOrEqual(normal.expLoss)
    expect(normal.expLoss).toBeLessThanOrEqual(danger.expLoss)
    expect(safe.gearDrop).toBeLessThanOrEqual(normal.gearDrop)
    expect(normal.gearDrop).toBeLessThanOrEqual(danger.gearDrop)
    expect(trainingZones.some(zone => zone.levels.to > deathRules.exemptLevel)).toBe(true)
  })
  it('復原單價表的段起點對齊練功區表的每一段，單價隨區遞減（區內固定，區間的總價窗口由 balance-chain-extras.slow.test.ts 守）', () => {
    const table = deathRules.recovery.pricePerExp
    expect(table.map(entry => entry.fromLevel)).toEqual(trainingZones.map(zone => zone.levels.from))
    table.slice(1).forEach((entry, index) => expect(entry.price).toBeLessThan(table[index]?.price ?? 0))
    for (const zone of trainingZones) {
      const ratio = goldPerKill(zone, monsterKinds, rateRules.defaults.gold) / expPerKill(zone, monsterKinds, rateRules.defaults.exp)
      expect(priceAt(table, zone.levels.from) / ratio, zone.id).toBeGreaterThanOrEqual(0.25)
    }
  })

  it('祭司站在第一個據點的安全區內', () => {
    const town = world.maps[firstSettlement(world).mapId]
    const priest = town?.npcs.find(npc => npc.role === 'priest')
    expect(priest).toBeDefined()
    expect(town && priest && inSafeZone(town, priest.at)).toBe(true)
  })
})

describe('聲望資料', () => {
  const spawnedOn = (kind: string) => Object.entries(world.maps).filter(([, map]) => map.monsterSpawns.some(spawn => spawn.kind === kind)).map(([id]) => id)
  const hostile = (zone: (typeof trainingZones)[number]) => zoneMonsters(zone).map(kind => monsterKinds[kind]?.reputation ?? 0)

  it('每種怪物都帶整數的聲望變化量；一般敵對怪為正且越深的區越大，首領比同區一般怪大', () => {
    for (const [kind, data] of Object.entries(monsterKinds)) expect(Number.isInteger(data.reputation), kind).toBe(true)
    trainingZones.forEach((zone, index) => {
      for (const value of hostile(zone)) expect(value, zone.id).toBeGreaterThan(0)
      expect(monsterKinds[zone.boss]?.reputation ?? 0, zone.id).toBeGreaterThan(Math.max(...hostile(zone)))
      const next = trainingZones[index + 1]
      if (next) expect(Math.min(...hostile(next)), next.id).toBeGreaterThanOrEqual(Math.max(...hostile(zone)))
    })
  })

  it('溫馴生物：聲望大幅為負、被動、列在區表的溫馴清單；危險區沒有，其餘每區至少一種、每種都有生成點', () => {
    const tame = Object.entries(monsterKinds).filter(([, data]) => data.tame)
    for (const [kind, data] of tame) {
      expect(data.reputation, kind).toBeLessThanOrEqual(-100)
      expect(data.behaviour, kind).toBe('passive')
      expect(trainingZones.filter(zone => zone.tame.includes(kind)).length, kind).toBe(1)
    }
    expect(trainingZones.flatMap(zone => zone.tame).sort()).toEqual(tame.map(([kind]) => kind).sort())
    for (const zone of trainingZones) {
      if (zone.deathGrade === 'danger') expect(zone.tame, zone.id).toEqual([])
      else expect(zone.tame.length, zone.id).toBeGreaterThanOrEqual(1)
      for (const kind of zone.tame) expect(spawnedOn(kind).length, kind).toBeGreaterThan(0)
    }
  })

  it('規則表單調：受敬重 < 平凡 < 惡名的掉裝倍率；購買價受敬重 ≤ 平凡 ≤ 惡名；賣出價反過來；贖罪補不進受敬重', () => {
    const { respected, neutral, infamous } = reputationRules.tiers
    expect([respected.gearDrop, neutral.gearDrop, infamous.gearDrop]).toEqual([...[respected.gearDrop, neutral.gearDrop, infamous.gearDrop]].sort((a, b) => a - b))
    expect(respected.gearDrop).toBeLessThan(neutral.gearDrop)
    expect(neutral.gearDrop).toBeLessThan(infamous.gearDrop)
    expect(respected.buyPrice).toBeLessThanOrEqual(neutral.buyPrice)
    expect(neutral.buyPrice).toBeLessThanOrEqual(infamous.buyPrice)
    expect(respected.sellPrice).toBeGreaterThanOrEqual(neutral.sellPrice)
    expect(neutral.sellPrice).toBeGreaterThanOrEqual(infamous.sellPrice)
    expect(reputationRules.respectedAbove).toBeLessThan(reputationRules.limit)
  })
})
