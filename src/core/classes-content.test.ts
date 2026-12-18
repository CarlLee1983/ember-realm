import { describe, expect, it } from 'vitest'
import { balanceStrategies } from '../data/balance-strategies'
import { attributeKeys } from '../data/character'
import { classes } from '../data/classes'
import { items } from '../data/items'
import { rarityRules } from '../data/loot'
import { monsterKinds } from '../data/monsters'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { weaponTypes } from '../data/weapons'
import { world } from '../data/world'
import { trainingZones } from '../data/zones'
import { zoneMonsters } from './zones'
import { entryChance } from './loot'

/**
 * 六個職業的內容資料（ADR 0004 的原創命名規則、點數、技能表與來源、起始配備）：直接檢查正式資料。每區每職業的可用裝備由 zones-content.test.ts 的目標裝備覆蓋規則檢查。
 * 技能書、掉寶表與商店之間的一致性（每個非起手技能有書、書拿得到、沒有孤兒書）在 content.test.ts。
 */

const lineageClassNames = ['王族', '騎士', '妖精', '魔法師', '黑暗妖精', '龍騎士', '幻術士', '戰士', '劍士', '盜賊', '黃金槍騎', '閃光聖騎']
const themeCharacters = ['爐', '燼', '焰', '煙', '燈', '刃']
const classList = Object.entries(classes)

const shopIds = new Set(Object.values(world.maps).flatMap(map => map.npcs.flatMap(npc => (npc.role === 'merchant' ? npc.stock.map(entry => entry.itemId) : []))))
const lootOf = (kind: string) => monsterKinds[kind]?.loot?.entries ?? []
/** 這種怪物掉某道具的機率（1 倍掉寶倍率）；不掉算 1，讓「機率低」的斷言失敗。 */
const chanceOf = (kind: string, itemId: string) => {
  const entry = lootOf(kind).find(candidate => candidate.itemId === itemId)
  return entry ? entryChance(items, entry) : 1
}
const questBookIds = new Set(quests.flatMap(quest => quest.rewards.map(reward => reward.itemId)))
const bookOf = (skillId: string) => Object.entries(items).find(([, item]) => item.use?.kind === 'learn-skill' && item.use.skillId === skillId)?.[0]

describe('職業資料', () => {
  it('六個職業：守爐衛、獵燼者、焰語者、煙行者、刃舞者、執燈者', () => {
    expect(classList.map(([id, classDef]) => [id, classDef.name])).toEqual([
      ['warden', '守爐衛'],
      ['ashhunter', '獵燼者'],
      ['flamespeaker', '焰語者'],
      ['smokewalker', '煙行者'],
      ['bladedancer', '刃舞者'],
      ['lampbearer', '執燈者'],
    ])
  })

  it('名稱不得是（或含有）天堂的職業名，三個字且帶爐、燼、焰、煙、燈、刃其中一字', () => {
    for (const [id, { name }] of classList) {
      expect(lineageClassNames.filter(word => name.includes(word)), id).toEqual([])
      expect([...name], id).toHaveLength(3)
      expect(themeCharacters.some(character => name.includes(character)), id).toBe(true)
    }
  })

  it('玩法標籤、定位與簡介都有；玩法標籤與規格一致', () => {
    expect(Object.fromEntries(classList.map(([id, classDef]) => [id, classDef.tags]))).toEqual({
      warden: ['近戰', '減傷', '反擊'],
      ashhunter: ['遠程', '箭矢', '控場'],
      flamespeaker: ['法術', '範圍', '控場'],
      smokewalker: ['近戰', '隱身', '耗血'],
      bladedancer: ['近戰', '連擊', '引爆'],
      lampbearer: ['輔助', '同伴', '治癒'],
    })
    for (const [id, classDef] of classList) {
      expect(classDef.role.length, id).toBeGreaterThan(0)
      expect(classDef.summary.length, id).toBeGreaterThan(10)
    }
  })

  it('基礎屬性總和加建角點數在 50 到 58 之間，基礎屬性總和都是 40（點數補足差距）', () => {
    for (const [id, classDef] of classList) {
      const base = attributeKeys.reduce((sum, key) => sum + classDef.attributes[key], 0)
      expect(base, id).toBe(40)
      expect(base + classDef.creation.points, id).toBeGreaterThanOrEqual(50)
      expect(base + classDef.creation.points, id).toBeLessThanOrEqual(58)
    }
  })

  it('建角點數與建角上限：守爐衛 12、獵燼者 12、焰語者 16（最多）、煙行者 14、刃舞者 14、執燈者 15', () => {
    expect(Object.fromEntries(classList.map(([id, classDef]) => [id, classDef.creation.points]))).toEqual({ warden: 12, ashhunter: 12, flamespeaker: 16, smokewalker: 14, bladedancer: 14, lampbearer: 15 })
    expect(classes.ashhunter?.creation.capOverrides.dex).toBeGreaterThan(classes.ashhunter?.creation.cap ?? 0)
    expect(classes.flamespeaker?.creation.capOverrides).toMatchObject({ int: 20, spi: 20 })
  })

  it('HP／MP 的方向：守爐衛 HP 最高 MP 最低，焰語者 HP 最低 MP 最高，獵燼者居中，煙行者 HP 成長中上、MP 成長低', () => {
    const hp = (id: string) => ({ base: classes[id]?.base.hpMax ?? 0, growth: classes[id]?.hpGrowth.at(-1)?.[1] ?? 0 })
    const mp = (id: string) => ({ base: classes[id]?.base.mpMax ?? 0, growth: classes[id]?.mpGrowth.at(-1)?.[1] ?? 0 })
    const ids = ['warden', 'ashhunter', 'flamespeaker', 'smokewalker']

    expect(Math.max(...ids.map(id => hp(id).base))).toBe(hp('warden').base)
    expect(Math.max(...ids.map(id => hp(id).growth))).toBe(hp('warden').growth)
    expect(Math.min(...ids.map(id => hp(id).base))).toBe(hp('flamespeaker').base)
    expect(Math.min(...ids.map(id => hp(id).growth))).toBe(hp('flamespeaker').growth)
    expect(Math.min(...ids.map(id => mp(id).base))).toBe(mp('warden').base)
    expect(Math.max(...ids.map(id => mp(id).base))).toBe(mp('flamespeaker').base)
    expect(Math.max(...ids.map(id => mp(id).growth))).toBe(mp('flamespeaker').growth)
    expect(hp('ashhunter').base).toBeLessThan(hp('smokewalker').base)
    expect(hp('ashhunter').base).toBeGreaterThan(hp('flamespeaker').base)
    expect(hp('smokewalker').growth).toBeLessThan(hp('warden').growth)
    expect(hp('smokewalker').growth).toBeGreaterThan(hp('ashhunter').growth)
    expect(mp('smokewalker').growth).toBeLessThanOrEqual(mp('ashhunter').growth)
  })

  it('武器類型與防具材質：守爐衛三種近戰武器加輕中重，獵燼者弓與單手刃（輕中），焰語者法杖與單手刃（只穿輕），煙行者雙短刃與單手刃（輕中），刃舞者迴旋刃與單手刃（輕中），執燈者燈杖、單手刃與鈍器（輕中）', () => {
    expect(Object.fromEntries(classList.map(([id, classDef]) => [id, [classDef.weaponTypes, classDef.armorMaterials]]))).toEqual({
      warden: [['one-handed-blade', 'two-handed-blade', 'blunt'], ['light', 'medium', 'heavy']],
      ashhunter: [['bow', 'one-handed-blade'], ['light', 'medium']],
      flamespeaker: [['staff', 'one-handed-blade'], ['light']],
      smokewalker: [['dual-daggers', 'one-handed-blade'], ['light', 'medium']],
      bladedancer: [['whirl-blade', 'one-handed-blade'], ['light', 'medium']],
      lampbearer: [['lamp-staff', 'one-handed-blade', 'blunt'], ['light', 'medium']],
    })
    for (const [id, classDef] of classList) for (const type of classDef.weaponTypes) expect(weaponTypes[type], id + ' ' + type).toBeDefined()
  })
})

describe('職業的技能表', () => {
  it('技能數量：守爐衛 11、獵燼者 11、焰語者 18、煙行者 11、刃舞者 12、執燈者 15；每職業恰好兩個起手技能，引用的技能都存在', () => {
    expect(Object.fromEntries(classList.map(([id, classDef]) => [id, classDef.skills.length]))).toEqual({ warden: 11, ashhunter: 11, flamespeaker: 18, smokewalker: 11, bladedancer: 12, lampbearer: 15 })
    for (const [id, classDef] of classList) {
      expect(classDef.skills.filter(entry => entry.starter), id).toHaveLength(2)
      for (const { skillId } of classDef.skills) expect(skills[skillId], id + ' ' + skillId).toBeDefined()
    }
  })

  it('起手技能：守爐衛烈焰重擊與灰燼護體，獵燼者精準射擊與滯燼箭，焰語者火矢與癒光，煙行者煙遁與突襲，刃舞者迅刃與迴旋斬，執燈者燈火庇護與燈火回春', () => {
    const starters = (id: string) => (classes[id]?.skills ?? []).filter(entry => entry.starter).map(entry => skills[entry.skillId]?.name)

    expect(starters('warden')).toEqual(['烈焰重擊', '灰燼護體'])
    expect(starters('ashhunter')).toEqual(['精準射擊', '滯燼箭'])
    expect(starters('flamespeaker')).toEqual(['火矢', '癒光'])
    expect(starters('smokewalker')).toEqual(['煙遁', '突襲'])
    expect(starters('bladedancer')).toEqual(['迅刃', '迴旋斬'])
    expect(starters('lampbearer')).toEqual(['燈火庇護', '燈火回春'])
  })

  it('學習等級：起手 1 級、增益法術書 3 到 10 級、其他入門書（商店賣）5 到 12 級、中階書（掉落）16 到 35 級、招牌書（等級任務獎勵）28 到 46 級', () => {
    for (const [id, classDef] of classList) {
      for (const { skillId, minLevel, starter } of classDef.skills) {
        const bookId = bookOf(skillId)
        const effect = skills[skillId]?.effect
        if (starter) {
          expect(minLevel, id + ' ' + skillId).toBe(1)
        } else if (effect?.kind === 'buff' && effect.group) {
          expect(bookId && shopIds.has(bookId), id + ' ' + skillId).toBe(true)
          expect(minLevel, id + ' ' + skillId).toBeGreaterThanOrEqual(3)
          expect(minLevel, id + ' ' + skillId).toBeLessThanOrEqual(10)
        } else if (bookId && questBookIds.has(bookId)) {
          expect(minLevel, id + ' ' + skillId).toBeGreaterThanOrEqual(28)
          expect(minLevel, id + ' ' + skillId).toBeLessThanOrEqual(46)
        } else if (bookId && shopIds.has(bookId)) {
          expect(minLevel, id + ' ' + skillId).toBeGreaterThanOrEqual(5)
          expect(minLevel, id + ' ' + skillId).toBeLessThanOrEqual(12)
        } else {
          expect(minLevel, id + ' ' + skillId).toBeGreaterThanOrEqual(16)
          expect(minLevel, id + ' ' + skillId).toBeLessThanOrEqual(35)
        }
      }
    }
  })

  it('招牌技能書只由等級任務給：八本都是任務獎勵、稀有，商店不賣、怪物不掉', () => {
    const signature = ['book-riposte-stance', 'book-arrow-rain', 'book-ember-fall', 'book-call-forge-wraith', 'book-blood-strike', 'book-ember-dance-awakening', 'book-finale', 'book-all-lamps']
    for (const id of signature) {
      expect(items[id]?.rarity, id).toBe('rare')
      expect(questBookIds.has(id), id).toBe(true)
      expect(shopIds.has(id), id).toBe(false)
      expect(Object.keys(monsterKinds).filter(kind => lootOf(kind).some(entry => entry.itemId === id)), id).toEqual([])
    }
  })

  it('20 級以上的技能書只掉在等級段上緣不低於學習等級減 1 的練功區（學得會之前就拿得到），機率低；入門書商店賣、不掉落；任務獎勵的書不掉落', () => {
    for (const [id, classDef] of classList) {
      for (const { skillId, minLevel, starter } of classDef.skills) {
        const bookId = bookOf(skillId)
        if (starter || !bookId) continue
        const droppers = Object.keys(monsterKinds).filter(kind => lootOf(kind).some(entry => entry.itemId === bookId))
        if (shopIds.has(bookId)) {
          expect(droppers, id + ' ' + skillId).toEqual([])
        } else if (minLevel >= 20 && !questBookIds.has(bookId)) {
          const reachable = trainingZones.filter(zone => zone.levels.to + 1 >= minLevel).flatMap(zone => zoneMonsters(zone))
          expect(droppers.filter(kind => !reachable.includes(kind)), id + ' ' + skillId).toEqual([])
        }
        if (questBookIds.has(bookId)) expect(droppers, id + ' ' + skillId).toEqual([])
        for (const kind of droppers) expect(chanceOf(kind, bookId), id + ' ' + skillId).toBeLessThanOrEqual(rarityRules.rare.baseChance)
      }
    }
  })

  it('引火（嘲諷）只有守爐衛有：商店賣書、學習等級 12、自身圓、技藝（沉默擋不住）；召喚術留到後續切片', () => {
    const taunters = Object.entries(skills).filter(([, skill]) => skill.effect.kind === 'status' && skill.effect.status === 'taunt')

    expect(taunters.map(([id, skill]) => [id, skill.name, skill.spell === true])).toEqual([['draw-flame', '引火', false]])
    expect(classes.warden?.skills.find(entry => entry.skillId === 'draw-flame')).toEqual({ skillId: 'draw-flame', minLevel: 12 })
    expect(shopIds.has(bookOf('draw-flame') ?? '')).toBe(true)
    expect(Object.entries(classes).filter(([, classDef]) => classDef.skills.some(entry => entry.skillId === 'draw-flame')).map(([id]) => id)).toEqual(['warden'])
    expect(Object.entries(skills).filter(([, skill]) => skill.effect.kind === 'summon').map(([id]) => id)).toEqual(['lamp-wisp', 'call-cinder-wisp', 'call-ash-thralls', 'call-forge-wraith'])
  })
})

describe('職業的起始配備', () => {
  it('起始配備的裝備都是該職業穿得上的（類型與材質在清單內），起始彈藥只給吃彈藥的武器', () => {
    for (const [id, classDef] of classList) {
      const { equipped = [], ammo } = classDef.starterKit
      for (const itemId of equipped) {
        const item = items[itemId]
        expect(item?.kind === 'weapon' || item?.kind === 'armor', id + ' ' + itemId).toBe(true)
        if (item?.weaponType) expect(classDef.weaponTypes, id + ' ' + itemId).toContain(item.weaponType)
        if (item?.armorMaterial) expect(classDef.armorMaterials, id + ' ' + itemId).toContain(item.armorMaterial)
      }
      const usesAmmo = equipped.some(itemId => weaponTypes[items[itemId]?.weaponType ?? '']?.ammo !== undefined)
      expect(ammo !== undefined, id).toBe(usesAmmo)
    }
  })
})

describe('每個職業的 balance-bot 策略', () => {
  it('策略表的鍵與職業資料一一對應', () => {
    expect(Object.keys(balanceStrategies).sort()).toEqual(Object.keys(classes).sort())
  })

  it('建角配點湊滿該職業的建角點數，加上基礎屬性後不超過各屬性的建角上限', () => {
    for (const [id, classDef] of classList) {
      const strategy = balanceStrategies[id]
      expect(strategy, id).toBeDefined()
      const spent = attributeKeys.reduce((sum, key) => sum + (strategy?.creation[key] ?? 0), 0)
      expect(spent, id).toBe(classDef.creation.points)
      for (const key of attributeKeys) {
        const cap = classDef.creation.capOverrides[key] ?? classDef.creation.cap
        expect(classDef.attributes[key] + (strategy?.creation[key] ?? 0), id + ' ' + key).toBeLessThanOrEqual(cap)
      }
    }
  })

  it('出手優先序只引用該職業的技能，而且至少有一個起手技能；武器類型是該職業能用的', () => {
    for (const [id, classDef] of classList) {
      const strategy = balanceStrategies[id]
      const classSkillIds = classDef.skills.map(entry => entry.skillId)
      const starters = classDef.skills.filter(entry => entry.starter).map(entry => entry.skillId)
      const ruleIds = strategy?.skillRules.map(rule => rule.skillId) ?? []
      for (const skillId of ruleIds) expect(classSkillIds, id + ' ' + skillId).toContain(skillId)
      expect(ruleIds.some(skillId => starters.includes(skillId)), id).toBe(true)
      expect(strategy?.weaponTypes.length, id).toBeGreaterThan(0)
      for (const weaponType of strategy?.weaponTypes ?? []) expect(classDef.weaponTypes, id + ' ' + weaponType).toContain(weaponType)
    }
  })

  it('補給清單：箭矢是商人賣的彈藥；吃彈藥的武器職業才有箭矢補給，焰語者以 MP 為主休息並備 MP 藥水', () => {
    for (const [id] of classList) {
      const strategy = balanceStrategies[id]
      const ammo = strategy?.ammo
      const usesAmmo = (strategy?.weaponTypes ?? []).some(type => weaponTypes[type]?.ammo !== undefined)
      expect(ammo !== undefined, id).toBe(usesAmmo)
      if (ammo) {
        expect(items[ammo.itemId]?.kind, id).toBe('ammo')
        expect(shopIds.has(ammo.itemId), id).toBe(true)
        expect(ammo.lowAt, id).toBeLessThan(ammo.target)
      }
    }
    expect(balanceStrategies.flamespeaker?.rest.mpBelow).toEqual(expect.any(Number))
    expect(balanceStrategies.flamespeaker?.potions.mp).toBeGreaterThan(0)
    expect(balanceStrategies.warden?.rest.mpBelow).toBeUndefined()
  })
})
