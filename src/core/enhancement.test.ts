import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { enhancementData } from '../data/enhancement'
import { equipmentSlots } from '../data/equipment'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { skills } from '../data/skills'
import { effectiveBonuses } from './enhancement'
import { createGame, type Game } from './game'
import { enhancedName } from './items'
import { parseMap, type NpcDef } from './map'
import { mulberry32 } from './random'
import { collectUntil, createGameWithInventory, gearData, noGear, scriptedRandom, singleMapWorld, testClasses, testItems, testSkills, wearing, type InventoryFixture } from './test-support'

const baseStats = { meleeDamage: 15, meleeHit: 21, rangedDamage: 10, rangedHit: 11, dodge: 10, defense: 6, hpMax: 110, hpRegen: 6, magicDamage: 0, mpMax: 34, mpRegen: 4, magicResist: 0, attackSpeed: 100, moveSpeed: 100, damageReduction: 0, companionPowerPct: 0, healBonus: 0, carryCapacity: 90 }

const merchant: NpcDef = { id: 'shop', role: 'merchant', name: '商人', at: { x: 3, y: 0 }, stock: [{ itemId: 'potion', price: 5 }] }
const keeper: NpcDef = { id: 'vault', role: 'storekeeper', name: '倉庫管理員', at: { x: 9, y: 0 } }
const rows = ['............']
const entry = (itemId: string, enhancement = 0, quantity = 1) => ({ itemId, enhancement, quantity })

/** 站在商人（3, 0）旁邊的 (2, 0)，或倉庫管理員（9, 0）旁邊的 (8, 0)。 */
function townGame(inventory: Partial<InventoryFixture>, spawn = { x: 2, y: 0 }, storage: readonly ReturnType<typeof entry>[] = []) {
  const map = parseMap(rows, spawn, [], { npcs: [merchant, keeper] })
  return createGameWithInventory(map, { gold: 0, pack: [], ...noGear, ...inventory }, { storage })
}

const derivedOf = (game: Game) => game.snapshot().character?.derived
const packOf = (game: Game) => game.snapshot().inventory.pack.map(({ item }) => [item.id, item.enhancement])

describe('實例的有效加成', () => {
  it('餘燼長劍從 +0 到 +10 的攻擊，過 +6 後每階增幅提高', () => {
    const rules = { items, slots: equipmentSlots, enhancement: enhancementData }
    const attack = Array.from({ length: 11 }, (_, enhancement) => effectiveBonuses(rules, { itemId: 'cinder-blade', enhancement }).weaponAttack)
    expect(attack).toEqual([10, 11, 12, 13, 14, 15, 16, 20, 26, 35, 50])
  })

  it('所有武器 +10 只加 40 武器攻擊，法杖改加 40 魔法傷害；防具仍每階加 1 防禦', () => {
    const rules = { items, slots: equipmentSlots, enhancement: enhancementData }
    for (const [itemId, def] of Object.entries(items)) {
      if (def.kind !== 'weapon') continue
      const key = def.weaponType === 'staff' ? 'magicDamage' : 'weaponAttack'
      expect(effectiveBonuses(rules, { itemId, enhancement: 10 }), itemId).toEqual({ ...def.bonuses, [key]: (def.bonuses?.[key] ?? 0) + 40 })
    }
    expect(effectiveBonuses({ ...rules, items: testItems }, { itemId: 'vest', enhancement: 10 })).toEqual({ defense: 13 })
  })

  it('未設定累計表時沿用每階加成', () => {
    const weapon = { safeLevel: 6, perLevel: { key: 'weaponAttack', amount: 2 } } as const
    const enhancement = { ...enhancementData, classes: { ...enhancementData.classes, weapon } }
    const game = createGameWithInventory(parseMap(rows, { x: 0, y: 0 }), { gold: 0, pack: [entry('sword', 10)], ...noGear }, { enhancement })
    expect(game.snapshot().inventory.pack[0].item.bonuses).toEqual({ weaponAttack: 24 })
  })

  it('40 級守爐衛試穿與實裝 +10 餘燼長劍，對鏽爪蜥的攻擊事件與實扣 HP 相符', () => {
    const map = parseMap(rows, { x: 0, y: 0 }, [{ kind: 'rust-claw', at: { x: 1, y: 0 } }])
    const game = createGameWithInventory(map, { gold: 0, pack: [entry('cinder-blade', 10)], ...noGear }, {
      items, skills, classes, monsterKinds, character: { level: 40 }, random: scriptedRandom(0.5),
    })
    const preview = game.snapshot().inventory.pack[0].statsIfEquipped
    expect(preview).toMatchObject({ meleeDamage: 66 })
    expect(game.dispatch({ type: 'equip', itemId: 'cinder-blade', enhancement: 10, slot: 'weapon' })).toEqual({ ok: true })
    expect(derivedOf(game)).toEqual(preview)
    game.dispatch({ type: 'attack', monsterId: 1 })
    const attacks = collectUntil(game, events => events.some(event => event.type === 'attack' && event.attacker.kind === 'player'))
    expect(attacks).toContainEqual(expect.objectContaining({ type: 'attack', attacker: { kind: 'player' }, hit: true, damage: 46 }))
    expect(game.snapshot().monsters[0].hp).toBe(394)
  })

  it('武器強化加武器攻擊：短劍 +3 身上時近戰傷害 15 + 4 + 3', () => {
    const game = townGame({ ...wearing({ weapon: { itemId: 'sword', enhancement: 3 } }) })

    expect(derivedOf(game)).toEqual({ ...baseStats, meleeDamage: 22 })
    expect(game.snapshot().inventory.equipment.weapon).toMatchObject([{ id: 'sword', enhancement: 3, bonuses: { weaponAttack: 7 } }])
  })

  it('弓的武器攻擊併入遠程那一組：短弓 +4 遠程傷害 10 + 5 + 4', () => {
    const game = townGame({ ...wearing({ weapon: { itemId: 'bow', enhancement: 4 } }) })

    expect(derivedOf(game)).toMatchObject({ meleeDamage: 15, rangedDamage: 19, rangedHit: 13 })
  })

  it('法杖的資料覆寫每階給魔法傷害：法杖 +2 魔法傷害 3 + 2，武器攻擊維持 1', () => {
    const game = townGame({ ...wearing({ weapon: { itemId: 'staff', enhancement: 2 } }) })

    expect(derivedOf(game)).toMatchObject({ meleeDamage: 16, magicDamage: 5, mpRegen: 6 })
    expect(game.snapshot().inventory.equipment.weapon).toMatchObject([{ bonuses: { weaponAttack: 1, magicDamage: 5, mpRegen: 2 } }])
  })

  it('防具每階加防禦：背心 +2 防禦 6 + 3 + 2；副手盾同樣', () => {
    const game = townGame({ ...wearing({ body: { itemId: 'vest', enhancement: 2 }, offhand: { itemId: 'buckler', enhancement: 1 } }) })

    expect(derivedOf(game)).toMatchObject({ defense: 6 + 5 + 3 })
  })

  it('背包裡的實例快照帶強化階、有效加成與穿上後的數值；重量不看強化階', () => {
    const game = townGame({ pack: [entry('blade', 5)] })

    expect(game.snapshot().inventory.pack).toMatchObject([{ item: { id: 'blade', enhancement: 5, bonuses: { weaponAttack: 14, weaponHit: 2 }, weight: 6 }, quantity: 1, statsIfEquipped: { meleeDamage: 29, meleeHit: 23 } }])
    expect(game.snapshot().inventory.weight).toBe(6)
  })

  it('不可強化的欄位（項鍊、戒指）與堆疊型道具沒有加成，顯示名稱不帶 +N', () => {
    const game = townGame({ pack: [entry('potion', 0, 2)], ...wearing({ ring: [{ itemId: 'ringA', enhancement: 0 }, { itemId: 'ringB', enhancement: 0 }] }) })

    expect(game.snapshot().inventory.equipment.ring).toMatchObject([{ bonuses: { dodge: 1 } }, { bonuses: { defense: 1 } }])
    expect(enhancedName({ name: '短劍', enhancement: 0 })).toBe('短劍')
    expect(enhancedName({ name: '短劍', enhancement: 7 })).toBe('+7 短劍')
  })
})

describe('指令用（道具 id，強化階）指到某一件', () => {
  it('同名不同階的裝備在背包裡分開列出、不堆疊', () => {
    const game = townGame({ pack: [entry('sword'), entry('sword', 3), entry('sword'), entry('potion', 0, 2), entry('potion', 0, 3)] })

    expect(packOf(game)).toEqual([['sword', 0], ['sword', 3], ['sword', 0], ['potion', 0]])
    expect(game.snapshot().inventory.pack.map(({ quantity }) => quantity)).toEqual([1, 1, 1, 5])
  })

  it('穿上：指令帶強化階才穿到那一件，沒給視為 0；找不到對應的實例回 item-not-found，背包不動', () => {
    const game = townGame({ pack: [entry('sword', 3), entry('sword')] })

    expect(game.dispatch({ type: 'equip', itemId: 'sword', slot: 'weapon', enhancement: 5 })).toEqual({ ok: false, reason: 'item-not-found' })
    expect(game.dispatch({ type: 'equip', itemId: 'sword', slot: 'weapon', enhancement: 3 })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'equipped', slot: 'weapon', index: 0, quantity: 1, itemId: 'sword', enhancement: 3, name: '短劍', rarity: 'common' }, { type: 'save-due' }])
    expect(derivedOf(game)).toMatchObject({ meleeDamage: 22 })
    expect(packOf(game)).toEqual([['sword', 0]])
    expect(game.dispatch({ type: 'equip', itemId: 'sword', slot: 'weapon' })).toEqual({ ok: true })
    expect(derivedOf(game)).toMatchObject({ meleeDamage: 19 })
    expect(packOf(game)).toEqual([['sword', 3]])
  })

  it('換裝與卸下：原來那格的實例帶著強化階回到背包，卸下事件帶強化階', () => {
    const game = townGame({ pack: [entry('sword', 1)], ...wearing({ weapon: { itemId: 'sword', enhancement: 6 } }) })

    game.dispatch({ type: 'equip', itemId: 'sword', slot: 'weapon', enhancement: 1 })
    expect(packOf(game)).toEqual([['sword', 6]])
    game.drainEvents()

    expect(game.dispatch({ type: 'unequip', slot: 'weapon' })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'unequipped', slot: 'weapon', index: 0, quantity: 1, itemId: 'sword', enhancement: 1, name: '短劍', rarity: 'common' }, { type: 'save-due' }])
    expect(packOf(game)).toEqual([['sword', 6], ['sword', 1]])
    expect(derivedOf(game)).toEqual(baseStats)
  })

  it('丟棄與撿回保留強化階，指令指不到的階數回 item-not-found', () => {
    const game = townGame({ pack: [entry('sword', 2), entry('sword')] })

    expect(game.dispatch({ type: 'drop', itemId: 'sword', enhancement: 9 })).toEqual({ ok: false, reason: 'item-not-found' })
    expect(game.dispatch({ type: 'drop', itemId: 'sword', enhancement: 2 })).toEqual({ ok: true })

    const loot = { kind: 'item', itemId: 'sword', name: '短劍', rarity: 'common', enhancement: 2, quantity: 1 }
    expect(game.drainEvents()).toEqual([{ type: 'dropped', groundItemId: 1, loot }])
    expect(game.snapshot().groundItems.map(item => item.loot)).toEqual([loot])
    expect(packOf(game)).toEqual([['sword', 0]])
    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    expect(collectUntil(game, events => events.some(event => event.type === 'picked-up'))).toContainEqual({ type: 'picked-up', groundItemId: 1, loot })
    expect(packOf(game)).toEqual([['sword', 0], ['sword', 2]])
  })

  it('賣出：賣價只看基準價不看強化階；事件帶強化階，只賣掉指到的那一件', () => {
    const game = townGame({ pack: [entry('sword', 3), entry('sword')] })

    expect(game.dispatch({ type: 'sell', itemId: 'sword', enhancement: 3 })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'transaction', action: 'sell', itemId: 'sword', enhancement: 3, name: '短劍', rarity: 'common', quantity: 1, gold: 5 }, { type: 'save-due' }])
    expect(game.snapshot().inventory.gold).toBe(5)
    expect(packOf(game)).toEqual([['sword', 0]])
    expect(game.dispatch({ type: 'sell', itemId: 'sword', enhancement: 3 })).toEqual({ ok: false, reason: 'item-not-found' })
  })

  it('穿在身上的那一階不能賣；背包有別階時指到穿著的階數回 item-equipped', () => {
    const game = townGame({ pack: [entry('sword')], ...wearing({ weapon: { itemId: 'sword', enhancement: 4 } }) })

    expect(game.dispatch({ type: 'sell', itemId: 'sword', enhancement: 4 })).toEqual({ ok: false, reason: 'item-equipped' })
    expect(game.dispatch({ type: 'sell', itemId: 'sword', enhancement: 5 })).toEqual({ ok: false, reason: 'item-not-found' })
  })

  it('倉庫存入與領取保留強化階，倉庫快照帶它', () => {
    const game = townGame({ gold: 50, pack: [entry('sword', 3), entry('sword')] }, { x: 8, y: 0 })

    expect(game.dispatch({ type: 'deposit', itemId: 'sword', enhancement: 3 })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'transaction', action: 'deposit', itemId: 'sword', enhancement: 3, name: '短劍', rarity: 'common', quantity: 1, gold: 0 }, { type: 'save-due' }])
    expect(game.snapshot().storage).toMatchObject([{ item: { id: 'sword', enhancement: 3, bonuses: { weaponAttack: 7 } }, quantity: 1 }])
    expect(game.dispatch({ type: 'withdraw', itemId: 'sword' })).toEqual({ ok: false, reason: 'item-not-found' })
    expect(game.dispatch({ type: 'withdraw', itemId: 'sword', enhancement: 3 })).toEqual({ ok: true })
    expect(packOf(game)).toEqual([['sword', 0], ['sword', 3]])
    expect(game.snapshot().storage).toEqual([])
  })

  it('穿上強化裝備不改重量：負重只看道具資料', () => {
    const game = townGame({ pack: [entry('blade', 10)] })
    const before = game.snapshot().inventory.weight

    game.dispatch({ type: 'equip', itemId: 'blade', slot: 'weapon', enhancement: 10 })

    expect(game.snapshot().inventory.weight).toBe(before)
  })
})

describe('強化資料的檢查', () => {
  const create = (enhancement: typeof enhancementData, items = testItems) =>
    createGame({ world: singleMapWorld(parseMap(rows, { x: 0, y: 0 })), random: mulberry32(1), monsterKinds: {}, items, skills: testSkills, classes: testClasses, ...gearData, enhancement })

  it('正式的強化資料通過：上限 10，武器安全線 6、防具安全線 4，+5 到 +10 的成功率遞減', () => {
    expect(() => create(enhancementData)).not.toThrow()
    expect(enhancementData.maxLevel).toBe(10)
    expect([enhancementData.classes.weapon.safeLevel, enhancementData.classes.armor.safeLevel]).toEqual([6, 4])
    expect([5, 6, 7, 8, 9, 10].map(level => enhancementData.successRates[level])).toEqual([0.6, 0.5, 0.45, 0.35, 0.25, 0.15])
    expect(enhancementData.blazeWeights).toEqual([1, 1, 1])
  })

  it('累計表從零起算，直到上限都要有嚴格遞增的整數；下調上限可保留後段', () => {
    const { weapon, armor } = enhancementData.classes
    const createWith = (cumulativeLevels: number[]) => create({ ...enhancementData, maxLevel: 7, classes: { armor, weapon: { ...weapon, cumulativeLevels } } })
    const valid = [0, 1, 2, 3, 4, 5, 6, 10]
    expect(() => create({ ...enhancementData, maxLevel: 7 })).not.toThrow()
    const sparse = valid.slice()
    delete sparse[3]
    const short = valid.slice(0, 7)
    const invalidEnds = [5, 6, 7.5, Infinity, NaN].map(value => [...short, value])
    for (const invalid of [sparse, short, [-1, ...valid.slice(1)], ...invalidEnds]) {
      expect(() => createWith(invalid)).toThrow('累計')
    }
  })

  it('欄位資料標明強化類別與必要旗標', () => {
    expect(equipmentSlots.map(slot => [slot.id, slot.enhanceClass, slot.required])).toEqual([
      ['weapon', 'weapon', true],
      ['offhand', 'armor', false],
      ['head', 'armor', true],
      ['body', 'armor', true],
      ['hands', 'armor', true],
      ['feet', 'armor', true],
      ['cloak', 'armor', false],
      ['necklace', null, false],
      ['ring', null, false],
      ['ammo', null, false],
    ])
  })

  it('安全線超過上限、成功率缺漏或沒有遞減、熾燃權重不是正數、道具安全線超過上限，開局就丟例外', () => {
    const { weapon, armor } = enhancementData.classes
    expect(() => create({ ...enhancementData, classes: { weapon: { ...weapon, safeLevel: 11 }, armor } })).toThrow('安全線')
    expect(() => create({ ...enhancementData, successRates: { 5: 0.6, 6: 0.5, 7: 0.5, 8: 0.35, 9: 0.25, 10: 0.15 } })).toThrow('成功率')
    expect(() => create({ ...enhancementData, successRates: { 5: 0.6, 6: 0.5, 7: 0.45, 8: 0.35, 9: 0.25 } })).toThrow('成功率')
    expect(() => create({ ...enhancementData, blazeWeights: [1, 0, 1] })).toThrow('熾燃權重')
    expect(() => create(enhancementData, { ...testItems, sword: { ...testItems.sword!, safeLevel: 11 } })).toThrow('道具的安全線')
    expect(() => create(enhancementData, { ...testItems, sword: { ...testItems.sword!, safeLevel: 2 } })).toThrow('成功率')
    expect(() => create(enhancementData, { ...testItems, bad: { name: '壞卷軸', kind: 'consumable', rarity: 'common', weight: 1, price: 1, use: { kind: 'enhance', enhanceClass: 'ring' as never } } })).toThrow('強化卷軸的類別')
  })
})
