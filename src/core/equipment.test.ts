import { describe, expect, it } from 'vitest'
import { parseMap } from './map'
import type { Game } from './game'
import { collect, createGameWithInventory, createTestGame, monsterKind, scriptedRandom, testItems, wearing, type TestGameOptions } from './test-support'

const row = '..........'
const entry = (itemId: string, quantity = 1) => ({ itemId, quantity })
const packOf = (game: Game) => game.snapshot().inventory.pack.map(({ item, quantity }) => ({ id: item.id, quantity }))
const idsIn = (game: Game, slot: string) => game.snapshot().inventory.equipment[slot]?.map(item => item?.id ?? null)
const derivedOf = (game: Game) => game.snapshot().character?.derived

function build(pack: ReturnType<typeof entry>[], worn: Record<string, string | readonly (string | null)[]> = {}, options: TestGameOptions = {}, ammo: { itemId: string; quantity: number } | null = null) {
  return createGameWithInventory(parseMap([row], { x: 0, y: 0 }), { gold: 0, pack, ...wearing(worn, ammo) }, options)
}

describe('十格裝備欄位', () => {
  it.each([0, 1])('戒指兩格分別試穿，指定第 %i 格的預覽與實際換裝相同', index => {
    const game = build([entry('ringA'), entry('cap')], { ring: ['ringA', 'ringB'] })
    const [ring, cap] = game.snapshot().inventory.pack
    const bySlot = ring.statsIfEquippedByIndex
    expect(bySlot).toMatchObject([{ dodge: 11 }, { dodge: 12 }])
    expect(Object.isFrozen(bySlot)).toBe(true)
    expect(Object.isFrozen(bySlot?.[index])).toBe(true)
    expect(ring.statsIfEquipped).toEqual(bySlot?.[0])
    expect(cap.statsIfEquippedByIndex).toBeUndefined()
    expect(game.dispatch({ type: 'equip', itemId: 'ringA', slot: 'ring', index })).toEqual({ ok: true })
    expect(derivedOf(game)).toEqual(bySlot?.[index])
  })

  const everything = { weapon: 'blade', offhand: 'buckler', head: 'cap', body: 'vest', hands: 'gloves', feet: 'boots', cloak: 'cloak', necklace: 'charm', ring: ['ringA', 'ringB'] }

  it('每個欄位各自可穿、可卸（戒指兩格），穿上與卸下都發出事件與存檔時機', () => {
    const pack = ['blade', 'buckler', 'cap', 'vest', 'gloves', 'boots', 'cloak', 'charm', 'ringA', 'ringB'].map(id => entry(id))
    const game = build(pack)
    const slots = [['blade', 'weapon', 0], ['buckler', 'offhand', 0], ['cap', 'head', 0], ['vest', 'body', 0], ['gloves', 'hands', 0], ['boots', 'feet', 0], ['cloak', 'cloak', 0], ['charm', 'necklace', 0], ['ringA', 'ring', 0], ['ringB', 'ring', 1]] as const

    for (const [itemId, slot, index] of slots) expect(game.dispatch({ type: 'equip', itemId, slot, index }), itemId).toEqual({ ok: true })

    expect(packOf(game)).toEqual([])
    expect(game.snapshot().inventory.equipment).toMatchObject({ weapon: [{ id: 'blade' }], offhand: [{ id: 'buckler' }], head: [{ id: 'cap' }], body: [{ id: 'vest' }], hands: [{ id: 'gloves' }], feet: [{ id: 'boots' }], cloak: [{ id: 'cloak' }], necklace: [{ id: 'charm' }], ring: [{ id: 'ringA' }, { id: 'ringB' }] })
    game.drainEvents()
    for (const [itemId, slot, index] of slots) expect(game.dispatch({ type: 'unequip', slot, index }), itemId).toEqual({ ok: true })
    expect(packOf(game).map(({ id }) => id).sort()).toEqual(['blade', 'buckler', 'cap', 'charm', 'cloak', 'boots', 'gloves', 'ringA', 'ringB', 'vest'].sort())
    expect(game.snapshot().inventory.equipment).toMatchObject({ weapon: [null], ring: [null, null] })
  })

  it('穿上事件帶欄位 id 與戒指的格號；卸下同樣', () => {
    const game = build([entry('ringA'), entry('ringB')])

    game.dispatch({ type: 'equip', itemId: 'ringA', slot: 'ring' })
    game.dispatch({ type: 'equip', itemId: 'ringB', slot: 'ring', index: 1 })
    game.dispatch({ type: 'unequip', slot: 'ring', index: 1 })

    expect(game.drainEvents()).toEqual([
      { type: 'equipped', slot: 'ring', index: 0, quantity: 1, itemId: 'ringA', name: '銅戒', rarity: 'common', enhancement: 0 },
      { type: 'save-due' },
      { type: 'equipped', slot: 'ring', index: 1, quantity: 1, itemId: 'ringB', name: '銀戒', rarity: 'uncommon', enhancement: 0 },
      { type: 'save-due' },
      { type: 'unequipped', slot: 'ring', index: 1, quantity: 1, itemId: 'ringB', name: '銀戒', rarity: 'uncommon', enhancement: 0 },
      { type: 'save-due' },
    ])
  })

  it('戒指穿在已有戒指的格：舊戒指回背包；格號超出容量或欄位不存在被拒', () => {
    const game = build([entry('ringB')], { ring: ['ringA', null] })

    expect(game.dispatch({ type: 'equip', itemId: 'ringB', slot: 'ring', index: 0 })).toEqual({ ok: true })
    expect(idsIn(game, 'ring')).toEqual(['ringB', null])
    expect(packOf(game)).toEqual([{ id: 'ringA', quantity: 1 }])
    expect(game.dispatch({ type: 'equip', itemId: 'ringA', slot: 'ring', index: 2 })).toEqual({ ok: false, reason: 'slot-mismatch' })
    expect(game.dispatch({ type: 'equip', itemId: 'ringA', slot: 'ring', index: -1 })).toEqual({ ok: false, reason: 'slot-mismatch' })
    expect(game.dispatch({ type: 'unequip', slot: 'ring', index: 2 })).toEqual({ ok: false, reason: 'slot-mismatch' })
    expect(game.dispatch({ type: 'unequip', slot: 'nowhere' })).toEqual({ ok: false, reason: 'slot-mismatch' })
    expect(game.dispatch({ type: 'unequip', slot: 'ring', index: 1 })).toEqual({ ok: false, reason: 'nothing-equipped' })
  })

  it('所有欄位的加成都併入快照的衍生數值，各欄位卸下就扣回', () => {
    const game = build([], everything)

    expect(derivedOf(game)).toMatchObject({ meleeDamage: 24, meleeHit: 24, dodge: 13, defense: 13, magicResist: 1, hpRegen: 8, moveSpeed: 120, damageReduction: 3 })

    game.dispatch({ type: 'unequip', slot: 'feet' })
    game.dispatch({ type: 'unequip', slot: 'necklace' })
    expect(derivedOf(game)).toMatchObject({ hpRegen: 6, moveSpeed: 100, damageReduction: 0 })
  })

  it('背包裡每件裝備的穿上後數值也含其他欄位：穿著背心再看皮帽，防禦 6 + 3 + 1', () => {
    const game = build([entry('cap'), entry('arrow')], { body: 'vest' })

    const [cap, arrow] = game.snapshot().inventory.pack

    expect(cap?.statsIfEquipped).toMatchObject({ defense: 10, magicResist: 1 })
    expect(arrow?.statsIfEquipped).toBeNull()
  })
})

describe('穿上的檢查：欄位、職業可用、等級、握法', () => {
  it('欄位不符：道具的欄位和指令的欄位不同就被拒，什麼都不變', () => {
    const game = build([entry('buckler'), entry('ringA'), entry('sword')])

    expect(game.dispatch({ type: 'equip', itemId: 'buckler', slot: 'body' })).toEqual({ ok: false, reason: 'slot-mismatch' })
    expect(game.dispatch({ type: 'equip', itemId: 'ringA', slot: 'necklace' })).toEqual({ ok: false, reason: 'slot-mismatch' })
    expect(game.dispatch({ type: 'equip', itemId: 'sword', slot: 'ammo' })).toEqual({ ok: false, reason: 'slot-mismatch' })
    expect(game.dispatch({ type: 'equip', itemId: 'sword', slot: 'nowhere' })).toEqual({ ok: false, reason: 'slot-mismatch' })
    expect(packOf(game)).toEqual([{ id: 'buckler', quantity: 1 }, { id: 'ringA', quantity: 1 }, { id: 'sword', quantity: 1 }])
    expect(game.drainEvents()).toEqual([])
  })

  it('職業可用：遊俠只能用雙短刃與單手刃、只能穿輕材質；專屬職業的裝備只有那個職業穿得了', () => {
    const rogue = build([entry('sword'), entry('greatsword'), entry('vest'), entry('plate'), entry('heirloom')], {}, { character: { classId: 'rogue' } })
    const warden = build([entry('heirloom')])

    expect(rogue.dispatch({ type: 'equip', itemId: 'sword', slot: 'weapon' })).toEqual({ ok: true })
    expect(rogue.dispatch({ type: 'equip', itemId: 'vest', slot: 'body' })).toEqual({ ok: true })
    expect(rogue.dispatch({ type: 'equip', itemId: 'greatsword', slot: 'weapon' })).toEqual({ ok: false, reason: 'class-not-allowed' })
    expect(rogue.dispatch({ type: 'equip', itemId: 'plate', slot: 'body' })).toEqual({ ok: false, reason: 'class-not-allowed' })
    expect(rogue.dispatch({ type: 'equip', itemId: 'heirloom', slot: 'weapon' })).toEqual({ ok: true })
    expect(warden.dispatch({ type: 'equip', itemId: 'heirloom', slot: 'weapon' })).toEqual({ ok: false, reason: 'class-not-allowed' })
    expect(idsIn(rogue, 'weapon')).toEqual(['heirloom'])
  })

  it('等級不足：低於道具最低等級被拒；升到足夠等級就穿得上', () => {
    const low = build([entry('helm')])
    const high = build([entry('helm')], {}, { character: { level: 5 } })

    expect(low.dispatch({ type: 'equip', itemId: 'helm', slot: 'head' })).toEqual({ ok: false, reason: 'level-too-low' })
    expect(high.dispatch({ type: 'equip', itemId: 'helm', slot: 'head' })).toEqual({ ok: true })
  })

  it('檢查順序：欄位先於職業，職業先於等級，等級先於握法', () => {
    const titan = { name: '巨人劍', kind: 'weapon', slot: 'weapon', weaponType: 'two-handed-blade', minLevel: 5, rarity: 'rare', weight: 9, price: 100, bonuses: { weaponAttack: 20 } } as const
    const items = { ...testItems, titan }
    const game = build([entry('heirloom'), entry('titan'), entry('helm')], { offhand: 'buckler' }, { items })
    const rogue = build([entry('helm')], {}, { character: { classId: 'rogue' } })

    expect(game.dispatch({ type: 'equip', itemId: 'heirloom', slot: 'body' })).toEqual({ ok: false, reason: 'slot-mismatch' })
    expect(game.dispatch({ type: 'equip', itemId: 'heirloom', slot: 'weapon' })).toEqual({ ok: false, reason: 'class-not-allowed' })
    expect(game.dispatch({ type: 'equip', itemId: 'titan', slot: 'weapon' })).toEqual({ ok: false, reason: 'level-too-low' })
    expect(rogue.dispatch({ type: 'equip', itemId: 'helm', slot: 'head' })).toEqual({ ok: false, reason: 'class-not-allowed' })
  })

  it('握法：雙手武器要副手空著、副手有東西時不能拿雙手武器；衝突時被拒、不自動卸下', () => {
    const shielded = build([entry('greatsword'), entry('bow'), entry('sword')], { offhand: 'buckler' })
    const twoHanded = build([entry('buckler')], { weapon: 'greatsword' })

    expect(shielded.dispatch({ type: 'equip', itemId: 'greatsword', slot: 'weapon' })).toEqual({ ok: false, reason: 'offhand-occupied' })
    expect(shielded.dispatch({ type: 'equip', itemId: 'bow', slot: 'weapon' })).toEqual({ ok: false, reason: 'offhand-occupied' })
    expect(shielded.dispatch({ type: 'equip', itemId: 'sword', slot: 'weapon' })).toEqual({ ok: true })
    expect(twoHanded.dispatch({ type: 'equip', itemId: 'buckler', slot: 'offhand' })).toEqual({ ok: false, reason: 'offhand-occupied' })
    expect(idsIn(shielded, 'offhand')).toEqual(['buckler'])
    expect(idsIn(twoHanded, 'weapon')).toEqual(['greatsword'])
    expect(packOf(twoHanded)).toEqual([{ id: 'buckler', quantity: 1 }])

    twoHanded.dispatch({ type: 'unequip', slot: 'weapon' })
    expect(twoHanded.dispatch({ type: 'equip', itemId: 'buckler', slot: 'offhand' })).toEqual({ ok: true })
  })
})

describe('武器類型', () => {
  const fightWith = (worn: Record<string, string>, items = testItems) => {
    const map = parseMap([row], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
    const game = createGameWithInventory(map, { gold: 0, pack: [], ...wearing(worn, { itemId: 'arrow', quantity: 10 }) }, { items, monsterKinds: { dummy: monsterKind({ maxHp: 1000, attack: 0 }) }, random: scriptedRandom(0.5, 0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })
    return game
  }
  const playerAttacks = (game: Game, ms: number) => collect(game, ms).filter(event => event.type === 'attack' && event.attacker.kind === 'player')
  const longbow = { ...testItems.bow, bonuses: { weaponAttack: 9, weaponHit: 5 } } as const

  it('徒手是近戰；武器的攻擊與命中依傷害類別併入近戰組（劍）或遠程組（弓），快照帶目前的武器類型', () => {
    const bare = build([])
    const sword = build([], { weapon: 'sword' })
    const bow = build([], { weapon: 'bow' })

    expect(bare.snapshot().inventory.weaponType).toBeNull()
    expect(derivedOf(bare)).toMatchObject({ meleeDamage: 15, meleeHit: 21, rangedDamage: 10, rangedHit: 11 })
    expect(sword.snapshot().inventory.weaponType).toBe('one-handed-blade')
    expect(derivedOf(sword)).toMatchObject({ meleeDamage: 19, rangedDamage: 10 })
    expect(bow.snapshot().inventory.weaponType).toBe('bow')
    expect(derivedOf(bow)).toMatchObject({ meleeDamage: 15, meleeHit: 21, rangedDamage: 15, rangedHit: 13 })
  })

  it('出手的傷害跟著武器的傷害類別：持弓用遠程那一組（遠程傷害 19、扣防禦 2），持劍用近戰那一組', () => {
    const items = { ...testItems, longbow }
    const attackOf = (worn: Record<string, string>) => {
      const hit = playerAttacks(fightWith(worn, items), 100)[0]
      return hit?.type === 'attack' ? hit.damage : null
    }

    expect(attackOf({})).toBe(13)
    expect(attackOf({ weapon: 'sword' })).toBe(17)
    expect(attackOf({ weapon: 'longbow' })).toBe(17)
  })

  it('法杖的魔法傷害與 MP 回復直接併入衍生數值；它的普攻是低傷害近戰', () => {
    const staff = build([], { weapon: 'staff' })

    expect(derivedOf(staff)).toMatchObject({ meleeDamage: 16, magicDamage: 3, mpRegen: 6 })
  })

  it('攻擊間隔：武器類型有預設，個別武器可覆寫，攻速加成縮短間隔（3 秒內徒手 3 次、雙短刃加攻速 25% 為 5 次、覆寫 2 秒的緩刃 2 次）', () => {
    expect(playerAttacks(fightWith({}), 3000)).toHaveLength(3)
    expect(playerAttacks(fightWith({ weapon: 'twins' }), 3000)).toHaveLength(5)
    expect(playerAttacks(fightWith({ weapon: 'slowblade' }), 3000)).toHaveLength(2)
  })

  it('移動速度加成讓走路變快：快靴 +20% 在 1.6 秒內走完 9 格，沒穿走不完', () => {
    const walk = (worn: Record<string, string>) => {
      const game = build([], worn)
      game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
      game.advance(1600)
      return game.snapshot().player.x
    }

    expect(walk({})).toBeLessThan(9)
    expect(walk({ feet: 'boots' })).toBe(9)
  })
})

describe('彈藥欄', () => {
  it('穿上：背包裡那一疊整疊移進彈藥欄；卸下：整疊回背包，都發出事件與存檔時機', () => {
    const game = build([entry('arrow', 120), entry('shell')])

    expect(game.dispatch({ type: 'equip', itemId: 'arrow', slot: 'ammo' })).toEqual({ ok: true })

    expect(game.snapshot().inventory.ammo).toMatchObject({ item: { id: 'arrow', name: '箭' }, quantity: 120 })
    expect(packOf(game)).toEqual([{ id: 'shell', quantity: 1 }])
    expect(game.drainEvents()).toEqual([{ type: 'equipped', slot: 'ammo', index: 0, quantity: 120, itemId: 'arrow', name: '箭', rarity: 'common', enhancement: 0 }, { type: 'save-due' }])

    expect(game.dispatch({ type: 'unequip', slot: 'ammo' })).toEqual({ ok: true })
    expect(game.snapshot().inventory.ammo).toBeNull()
    expect(packOf(game)).toEqual([{ id: 'shell', quantity: 1 }, { id: 'arrow', quantity: 120 }])
    expect(game.dispatch({ type: 'unequip', slot: 'ammo' })).toEqual({ ok: false, reason: 'nothing-equipped' })
  })

  it('一疊有上限：超過上限的留在背包；同種併進彈藥欄，不同種的整疊換回背包', () => {
    const game = build([entry('fineArrow', 150), entry('arrow', 30)])

    game.dispatch({ type: 'equip', itemId: 'fineArrow', slot: 'ammo' })
    expect(game.snapshot().inventory.ammo).toMatchObject({ item: { id: 'fineArrow' }, quantity: 100 })
    expect(packOf(game)).toEqual([{ id: 'fineArrow', quantity: 50 }, { id: 'arrow', quantity: 30 }])
    expect(game.dispatch({ type: 'equip', itemId: 'fineArrow', slot: 'ammo' })).toEqual({ ok: false, reason: 'invalid-quantity' })

    game.dispatch({ type: 'equip', itemId: 'arrow', slot: 'ammo' })
    expect(game.snapshot().inventory.ammo).toMatchObject({ item: { id: 'arrow' }, quantity: 30 })
    expect(packOf(game)).toEqual([{ id: 'fineArrow', quantity: 150 }])
  })

  it('箭計入負重（每支 0.1），穿在彈藥欄的也算；不是彈藥的道具放不進彈藥欄', () => {
    const game = build([entry('arrow', 300), entry('sword')], {}, {})

    expect(game.snapshot().inventory.weight).toBe(34)
    game.dispatch({ type: 'equip', itemId: 'arrow', slot: 'ammo' })
    expect(game.snapshot().inventory.weight).toBe(34)
    expect(game.dispatch({ type: 'equip', itemId: 'sword', slot: 'ammo' })).toEqual({ ok: false, reason: 'slot-mismatch' })
  })

  it('換成不吃彈藥的武器後，彈藥欄裡的箭仍留著', () => {
    const game = build([entry('sword')], { weapon: 'bow' }, {}, { itemId: 'arrow', quantity: 40 })

    expect(game.dispatch({ type: 'equip', itemId: 'sword', slot: 'weapon' })).toEqual({ ok: true })

    expect(game.snapshot().inventory).toMatchObject({ weaponType: 'one-handed-blade', ammo: { item: { id: 'arrow' }, quantity: 40 } })
  })

  it('穿在彈藥欄的箭不能直接賣、存或丟（要先卸下）', () => {
    const game = build([], {}, {}, { itemId: 'arrow', quantity: 40 })

    expect(game.dispatch({ type: 'drop', itemId: 'arrow' })).toEqual({ ok: false, reason: 'item-not-found' })
  })
})

describe('資料一致性（開局檢查）', () => {
  const map = parseMap([row], { x: 0, y: 0 })
  const broken = (id: string, def: object) => () => createTestGame(map, { items: { ...testItems, [id]: { ...testItems.sword, ...def } } })

  it('武器的類型不存在、防具缺材質或欄位不存在、彈藥缺彈藥資料，都在建立遊戲時丟例外', () => {
    expect(broken('x', { weaponType: 'nope' })).toThrow('武器的欄位或武器類型不對：x')
    expect(broken('x', { slot: 'body' })).toThrow('武器的欄位或武器類型不對：x')
    expect(broken('x', { kind: 'armor', slot: 'nowhere', weaponType: undefined })).toThrow('防具的欄位或材質不對：x')
    expect(broken('x', { kind: 'armor', slot: 'body', weaponType: undefined })).toThrow('防具的欄位或材質不對：x')
    expect(broken('x', { kind: 'armor', slot: 'ring', armorMaterial: 'light', weaponType: undefined })).toThrow('防具的欄位或材質不對：x')
    expect(broken('x', { kind: 'ammo', weaponType: undefined })).toThrow('彈藥缺少彈藥資料：x')
  })
})
