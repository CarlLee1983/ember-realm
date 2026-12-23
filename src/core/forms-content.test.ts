import { describe, expect, it } from 'vitest'
import { monsterArt } from '../data/art'
import { formRules, forms, type FormModifiers } from '../data/forms'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { world } from '../data/world'
import { trainingZones } from '../data/zones'
import { parseMap } from './map'
import { createGameWithInventory, testItems, wearing } from './test-support'
import { selectableForms } from './form-gear'

/**
 * 形態與變身卷軸的正式資料（見 GLOSSARY「形態」「變身卷軸」）：階 1 到 4 各十個一般形態，修正與來源分層守住；
 * 沒有孤兒卷軸（每個卷軸都拿得到）與每個形態都有美術。
 */
const scrolls = Object.entries(items).flatMap(([id, item]) => (item.use?.kind === 'transform' ? [{ id, item, use: item.use }] : []))
const shopIds = Object.values(world.maps).flatMap(map => map.npcs.flatMap(npc => (npc.role === 'merchant' ? npc.stock.map(entry => entry.itemId) : [])))
const droppersOf = (itemId: string) => Object.entries(monsterKinds).filter(([, kind]) => kind.loot?.entries.some(entry => entry.itemId === itemId)).map(([id]) => id)
const originals = [['ember-claw', 'ash-moth'], ['scorch-fang', 'cinder-crow'], ['rust-talon', 'ember-gazelle'], ['cinder-titan', 'gale-vulture']]
const originalPair = (tier: number) => originals[tier - 1].map(id => forms[id].modifiers)
/** 普攻輸出倍率：攻擊加成乘攻速加成。 */
const outputOf = ({ attackPercent = 0, attackSpeed = 0 }: FormModifiers) => (1 + attackPercent / 100) * (1 + attackSpeed / 100)
const byTier = (tier: number) => Object.entries(forms).filter(([, form]) => form.tier === tier && !form.legendary)

describe('形態資料（正式）', () => {
  it('陶甲形使用一階卷軸，防禦增加 12、移速降低 15，解除後復原', () => {
    const itemId = 'transform-scroll-1'
    const game = createGameWithInventory(parseMap(['...'], { x: 0, y: 0 }), {
      gold: 0, pack: [{ itemId, quantity: 1 }], ...wearing({ weapon: 'sword', body: 'vest' }),
    }, { items: { ...testItems, [itemId]: items[itemId] } })
    expect(game.dispatch({ type: 'use-item', itemId, formId: 'clay-shell' })).toEqual({ ok: true })
    expect(game.snapshot().inventory.pack).toHaveLength(0)
    expect(game.snapshot().character?.derived).toMatchObject({ defense: 21, moveSpeed: 85 })
    expect(game.dispatch({ type: 'end-form' })).toEqual({ ok: true })
    expect(game.snapshot().character?.derived).toMatchObject({ defense: 9, moveSpeed: 100 })
  })

  it('變身階 1 到 4 對應最低角色等級 1、15、27、41，保留既有攻擊與機動形態', () => {
    expect(formRules.tierMinLevels).toEqual([1, 15, 27, 41])
    expect([1, 2, 3, 4].map(originalPair)).toEqual([
      [
        { attackPercent: 50, attackSpeed: 2, hit: 8, moveSpeed: 16, defense: -8 },
        { defense: 4, hpMax: 40, moveSpeed: 40, dodge: 5, attackPercent: 18, attackSpeed: 15, hit: 5 },
      ],
      [
        { attackPercent: 35, attackSpeed: 18, hit: 10, defense: 12 },
        { defense: 6, hpMax: 60, moveSpeed: 25, dodge: 7, attackPercent: 15, attackSpeed: 10 },
      ],
      [
        { attackPercent: 50, attackSpeed: 30, hit: 12, defense: 18 },
        { defense: 8, hpMax: 80, moveSpeed: 30, dodge: 9, attackPercent: 15, attackSpeed: 10 },
      ],
      [
        { attackPercent: 70, attackSpeed: 40, hit: 14, defense: 25 },
        { defense: 10, hpMax: 100, moveSpeed: 35, dodge: 11, attackPercent: 16, attackSpeed: 20 },
      ],
    ])
  })

  it('同階偏攻擊的傷害與普攻輸出較高、偏機動的移速較高；升階時兩種形態的防禦都會提高', () => {
    let previous = [-Infinity, -Infinity]
    for (const tier of [1, 2, 3, 4]) {
      const pair = originalPair(tier)
      const [striker, runner] = pair
      expect(striker.attackPercent).toBeGreaterThan(runner.attackPercent ?? 0)
      expect(outputOf(striker)).toBeGreaterThan(outputOf(runner))
      expect(runner.moveSpeed).toBeGreaterThan(striker.moveSpeed ?? 0)
      const defenses = pair.map(modifiers => modifiers.defense ?? 0)
      defenses.forEach((value, index) => expect(value).toBeGreaterThan(previous[index]))
      previous = defenses
    }
  })

  it('近戰與遠程各自的最高普攻輸出倍率（攻擊加成乘攻速加成，未扣怪物防禦）都隨階提高', () => {
    for (const weaponClass of ['melee', 'ranged'] as const) {
      const best = [1, 2, 3, 4].map(tier => Math.max(...Object.values(forms).filter(form => form.tier === tier && form.weaponClasses.includes(weaponClass)).map(form => outputOf(form.modifiers))))
      for (const [index, output] of best.slice(1).entries()) expect(output, weaponClass + ' 階 ' + (index + 2)).toBeGreaterThan(best[index])
    }
  })

  it('每階十種不同修正，含近戰、遠程、兩者通用，沒有全面優於同階另一種的形態', () => {
    for (const tier of [1, 2, 3, 4]) {
      const choices = byTier(tier).map(([, form]) => form)
      expect(choices).toHaveLength(10)
      expect(new Set(choices.map(form => form.weaponClasses.join()))).toEqual(new Set(['melee', 'ranged', 'melee,ranged']))
      for (const form of choices) {
        for (const other of choices) {
          if (form === other) continue
          const better = Object.entries(form.modifiers).some(([key, value]) => value > (other.modifiers[key as keyof typeof other.modifiers] ?? 0))
          const avoidsPenalty = Object.entries(other.modifiers).some(([key, value]) => value < 0 && !(key in form.modifiers))
          expect(better || avoidsPenalty, form.name + ' / ' + other.name).toBe(true)
        }
      }
    }
  })

  it('每階至少一個形態的可用武器類別含遠程；道具形態一律封鎖職業技能；名稱不重複', () => {
    for (const tier of [1, 2, 3, 4]) expect(byTier(tier).some(([, form]) => form.weaponClasses.includes('ranged')), `階 ${tier}`).toBe(true)
    expect(Object.values(forms).filter(form => form.tier !== undefined && form.skillRule.kind !== 'block')).toEqual([])
    const names = Object.values(forms).map(form => form.name)
    expect(new Set(names).size).toBe(names.length)
  })

  it('職業覺醒形態舞燼形：沒有變身階、保留職業技能、只給近戰武器加成，數值是攻擊 +15%、攻速 +25、移動速度 +15、迴避 +10，不出現在卷軸選單', () => {
    expect(forms['ember-dance']).toEqual({ name: '舞燼形', art: 'glare-bat', modifiers: { attackPercent: 15, attackSpeed: 25, moveSpeed: 15, dodge: 10 }, weaponClasses: ['melee'], skillRule: { kind: 'keep' } })
    expect(selectableForms(forms, formRules, 4, 99).map(form => form.id)).not.toContain('ember-dance')
  })

  it('每個形態都有美術（借用現有的怪物圖塊）', () => {
    expect(Object.values(forms).filter(form => !(form.art in monsterArt)).map(form => form.name)).toEqual([])
  })

  it('每階新增兩個人型選項，依種族及武器類別區分', () => {
    const options = selectableForms(forms, formRules, 4, 41).filter(form => form.humanoid)
    expect(options.map(form => [form.tier, form.humanoid, form.id, ...form.weaponClasses])).toEqual([
      [1, '骷髏', 'bone-swordsman', 'melee'],
      [1, '人類', 'road-bandit', 'ranged'],
      [2, '狼人', 'gray-werewolf', 'melee'],
      [2, '骷髏', 'bone-archer', 'ranged'],
      [3, '人類', 'exile-blade', 'melee'],
      [3, '骷髏', 'bone-guard', 'melee', 'ranged'],
      [4, '狼人', 'frost-werewolf', 'melee'],
      [4, '人類', 'ember-marksman', 'ranged'],
    ])
  })

  it('卷軸選單：階不高於卷軸、等級達標的形態，依資料表的順序', () => {
    const ids = (tier: number, level: number) => selectableForms(forms, formRules, tier, level).map(form => form.id)

    const first = ['ember-claw', 'ash-moth', 'clay-shell', 'reed-eye', 'thorn-marten', 'bell-toad', 'silk-glider', 'wax-mask', 'bone-swordsman', 'road-bandit']
    expect(ids(4, 1)).toEqual(first)
    expect(ids(1, 99)).toEqual(first)
    expect(ids(2, 14)).toEqual(first)
    expect(ids(2, 15)).toHaveLength(20)
    expect(ids(4, 26)).toHaveLength(20)
    expect(ids(4, 27)).toHaveLength(30)
    expect(ids(4, 40)).toHaveLength(30)
    expect(ids(4, 41)).toHaveLength(44)
    expect(ids(4, 41)).toEqual(Object.entries(forms).filter(([, form]) => form.tier !== undefined).map(([id]) => id))
  })
})

describe('變身卷軸（正式）', () => {
  it('階 1 到 4 各一種卷軸，持續 10 分鐘遊戲時間，價格隨階上升', () => {
    expect(scrolls.map(({ use }) => use.tier)).toEqual([1, 2, 3, 4])
    expect(scrolls.map(({ use }) => use.durationMs)).toEqual([600_000, 600_000, 600_000, 600_000])
    const prices = scrolls.map(({ item }) => item.price)
    expect(prices).toEqual([...prices].sort((a, b) => a - b))
  })

  it('來源分層：階 1 商店賣、階 2 與 3 由對應練功區的一般怪掉（普通與優良）、階 4 只由首領掉（稀有）；沒有孤兒卷軸', () => {
    const zoneOf = (kind: string) => trainingZones.find(zone => [...zone.shallow, ...zone.deep].includes(kind))
    const bossOf = (kind: string) => trainingZones.find(zone => zone.boss === kind)
    const [one, two, three, four] = scrolls.map(({ id }) => id)

    expect(shopIds).toContain(one)
    expect(droppersOf(one ?? '')).toEqual([])
    for (const [id, tier] of [[two, 2], [three, 3]] as const) {
      const droppers = droppersOf(id ?? '')
      expect(droppers.length, id).toBeGreaterThan(0)
      for (const kind of droppers) {
        const zone = zoneOf(kind)
        expect(zone, kind).toBeDefined()
        expect(zone?.levels.to, kind).toBeGreaterThanOrEqual(formRules.tierMinLevels[tier - 1] ?? 0)
        expect(['common', 'uncommon']).toContain(items[id ?? '']?.rarity)
      }
      expect(shopIds).not.toContain(id)
    }
    const bosses = droppersOf(four ?? '')
    expect(bosses.length).toBeGreaterThan(0)
    expect(bosses.filter(kind => !bossOf(kind))).toEqual([])
    expect(items[four ?? '']?.rarity).toBe('rare')
    expect(shopIds).not.toContain(four)
    for (const id of scrolls.map(entry => entry.id)) expect(shopIds.includes(id) || droppersOf(id).length > 0, id).toBe(true)
  })
})
