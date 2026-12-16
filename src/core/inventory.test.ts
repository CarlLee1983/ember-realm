import { describe, expect, it } from 'vitest'
import { parseMap } from './map'
import { STEP_MS, type Game } from './game'
import { collectUntil, createGameWithInventory, createTestGame, monsterKind, scriptedRandom, wearing } from './test-support'

const row = '..........'
const baseStats = { meleeDamage: 15, meleeHit: 21, rangedDamage: 10, rangedHit: 11, dodge: 10, defense: 6, hpMax: 110, hpRegen: 6, magicDamage: 0, mpMax: 34, mpRegen: 4, magicResist: 0, attackSpeed: 100, moveSpeed: 100, damageReduction: 0, companionPowerPct: 0, healBonus: 0, carryCapacity: 90 }
const entry = (itemId: string, quantity = 1) => ({ itemId, quantity })
const packOf = (game: Game) => game.snapshot().inventory.pack.map(({ item, quantity }) => ({ id: item.id, quantity }))
const wornOf = (game: Game) => ({ weapon: game.snapshot().inventory.equipment.weapon?.[0]?.id ?? null, body: game.snapshot().inventory.equipment.body?.[0]?.id ?? null })

function withInventory(pack: ReturnType<typeof entry>[], worn: Record<string, string> = {}, gold = 0) {
  return createGameWithInventory(parseMap([row], { x: 0, y: 0 }), { gold, pack, ...wearing(worn) })
}

describe('穿上與卸下', () => {
  it('穿上武器：從背包移到武器欄，攻擊數值依加成提高並發出 equipped', () => {
    const game = withInventory([entry('sword'), entry('shell')])
    expect(game.snapshot().character?.derived).toEqual(baseStats)

    expect(game.dispatch({ type: 'equip', itemId: 'sword', slot: 'weapon' })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'equipped', slot: 'weapon', index: 0, quantity: 1, itemId: 'sword', name: '短劍', rarity: 'common', enhancement: 0 }, { type: 'save-due' }])
    expect(wornOf(game)).toEqual({ weapon: 'sword', body: null })
    expect(packOf(game)).toEqual([{ id: 'shell', quantity: 1 }])
    expect(game.snapshot().character?.derived).toEqual({ ...baseStats, meleeDamage: 19 })
  })

  it('防具與多項加成：背心防禦 +3；王冠防禦 +10 迴避 +5', () => {
    const game = withInventory([entry('vest'), entry('crown')])

    game.dispatch({ type: 'equip', itemId: 'vest', slot: 'body' })
    expect(game.snapshot().character?.derived).toMatchObject({ defense: 9, dodge: 10 })

    game.dispatch({ type: 'equip', itemId: 'crown', slot: 'body' })
    expect(game.snapshot().character?.derived).toMatchObject({ defense: 16, dodge: 15 })
    expect(packOf(game)).toEqual([{ id: 'vest', quantity: 1 }])
  })

  it('換上另一把武器：新加成取代舊的，舊武器回到背包', () => {
    const game = withInventory([entry('blade')], { weapon: 'sword' })
    expect(game.snapshot().character?.derived).toMatchObject({ meleeDamage: 19, meleeHit: 21 })

    game.dispatch({ type: 'equip', itemId: 'blade', slot: 'weapon' })

    expect(game.snapshot().character?.derived).toMatchObject({ meleeDamage: 24, meleeHit: 23 })
    expect(wornOf(game)).toEqual({ weapon: 'blade', body: null })
    expect(packOf(game)).toEqual([{ id: 'sword', quantity: 1 }])
  })

  it('卸下：數值回到沒有裝備時，裝備回到背包並發出 unequipped', () => {
    const game = withInventory([], { weapon: 'blade', body: 'vest' })
    expect(game.snapshot().character?.derived).toMatchObject({ meleeDamage: 24, meleeHit: 23, defense: 9 })

    expect(game.dispatch({ type: 'unequip', slot: 'weapon' })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'unequipped', slot: 'weapon', index: 0, quantity: 1, itemId: 'blade', name: '長劍', rarity: 'rare', enhancement: 0 }, { type: 'save-due' }])
    expect(game.snapshot().character?.derived).toMatchObject({ meleeDamage: 15, meleeHit: 21, defense: 9 })
    expect(packOf(game)).toEqual([{ id: 'blade', quantity: 1 }])
    expect(wornOf(game)).toEqual({ weapon: null, body: 'vest' })
  })

  it('指令被拒：不是裝備、背包裡沒有、欄位是空的、還沒建角', () => {
    const game = withInventory([entry('shell'), entry('sword')])
    const noCharacter = createTestGame(parseMap([row], { x: 0, y: 0 }))

    expect(game.dispatch({ type: 'equip', itemId: 'shell', slot: 'weapon' })).toEqual({ ok: false, reason: 'not-equippable' })
    expect(game.dispatch({ type: 'equip', itemId: 'vest', slot: 'body' })).toEqual({ ok: false, reason: 'item-not-found' })
    expect(game.dispatch({ type: 'equip', itemId: 'nope', slot: 'body' })).toEqual({ ok: false, reason: 'item-not-found' })
    expect(game.dispatch({ type: 'unequip', slot: 'body' })).toEqual({ ok: false, reason: 'nothing-equipped' })
    expect(noCharacter.dispatch({ type: 'equip', itemId: 'sword', slot: 'weapon' })).toEqual({ ok: false, reason: 'no-character' })
    expect(noCharacter.dispatch({ type: 'unequip', slot: 'weapon' })).toEqual({ ok: false, reason: 'no-character' })
    expect(packOf(game)).toEqual([{ id: 'shell', quantity: 1 }, { id: 'sword', quantity: 1 }])
    expect(game.drainEvents()).toEqual([])
  })

  it('裝備加成進了戰鬥：穿短劍打出的傷害多 4，穿背心受到的傷害少 3', () => {
    const fight = (pack: ReturnType<typeof entry>[], equipped: Record<string, string>) => {
      const map = parseMap([row], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
      const game = createGameWithInventory(
        map,
        { gold: 0, pack, ...wearing(equipped) },
        { monsterKinds: { dummy: monsterKind({ maxHp: 1000, attack: 20, attackIntervalMs: 500 }) }, random: scriptedRandom(0.5, 0.5) },
      )
      game.dispatch({ type: 'attack', monsterId: 1 })
      const attacks = collectUntil(game, events => events.some(event => event.type === 'attack' && event.attacker.kind === 'monster'))
      const damages = attacks.flatMap(event => (event.type === 'attack' ? [{ from: event.attacker.kind, damage: event.damage }] : []))
      return { dealt: damages.find(attack => attack.from === 'player')?.damage, taken: damages.find(attack => attack.from === 'monster')?.damage }
    }

    expect(fight([], {})).toEqual({ dealt: 13, taken: 14 })
    expect(fight([], { weapon: 'sword', body: 'vest' })).toEqual({ dealt: 17, taken: 11 })
  })

  it('背包裡每件裝備快照附穿上後的衍生數值（取代同欄位原有裝備）；不能穿的是 null', () => {
    const game = withInventory([entry('blade'), entry('shell')], { weapon: 'sword' })

    const [blade, shell] = game.snapshot().inventory.pack

    expect(blade?.statsIfEquipped).toEqual({ ...baseStats, meleeDamage: 24, meleeHit: 23 })
    expect(shell?.statsIfEquipped).toBeNull()
  })
})

describe('丟棄', () => {
  it('丟一件：從背包移到腳下的格子，發出 dropped，可以再撿回來', () => {
    const game = withInventory([entry('potion', 3), entry('sword')])
    game.dispatch({ type: 'move', to: { x: 4, y: 0 } })
    game.advance(2000)

    expect(game.dispatch({ type: 'drop', itemId: 'sword' })).toEqual({ ok: true })

    const sword = { kind: 'item', itemId: 'sword', name: '短劍', rarity: 'common', enhancement: 0, quantity: 1 }
    expect(game.drainEvents()).toEqual([{ type: 'dropped', groundItemId: 1, loot: sword }])
    expect(packOf(game)).toEqual([{ id: 'potion', quantity: 3 }])
    expect(game.snapshot().groundItems.map(({ id, x, y, loot }) => ({ id, x, y, loot }))).toEqual([{ id: 1, x: 4, y: 0, loot: sword }])

    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    collectUntil(game, events => events.some(event => event.type === 'picked-up'))
    expect(packOf(game)).toEqual([{ id: 'potion', quantity: 3 }, { id: 'sword', quantity: 1 }])
  })

  it('疊放的道具可以只丟一部分，再撿起來合回同一格', () => {
    const game = withInventory([entry('potion', 3)])

    game.dispatch({ type: 'drop', itemId: 'potion', quantity: 2 })

    expect(packOf(game)).toEqual([{ id: 'potion', quantity: 1 }])
    expect(game.snapshot().groundItems.map(item => item.loot)).toEqual([{ kind: 'item', itemId: 'potion', name: '藥水', rarity: 'common', enhancement: 0, quantity: 2 }])
    game.dispatch({ type: 'pick-up', groundItemId: 1 })
    collectUntil(game, events => events.some(event => event.type === 'picked-up'))
    expect(packOf(game)).toEqual([{ id: 'potion', quantity: 3 }])
  })

  it('指令被拒：數量不是正整數或超過持有、背包裡沒有、穿在身上的不能直接丟、還沒建角', () => {
    const game = withInventory([entry('potion', 3)], { weapon: 'sword' })
    const noCharacter = createTestGame(parseMap([row], { x: 0, y: 0 }))

    expect(game.dispatch({ type: 'drop', itemId: 'potion', quantity: 0 })).toEqual({ ok: false, reason: 'invalid-quantity' })
    expect(game.dispatch({ type: 'drop', itemId: 'potion', quantity: 1.5 })).toEqual({ ok: false, reason: 'invalid-quantity' })
    expect(game.dispatch({ type: 'drop', itemId: 'potion', quantity: 4 })).toEqual({ ok: false, reason: 'invalid-quantity' })
    expect(game.dispatch({ type: 'drop', itemId: 'shell' })).toEqual({ ok: false, reason: 'item-not-found' })
    expect(game.dispatch({ type: 'drop', itemId: 'sword' })).toEqual({ ok: false, reason: 'item-not-found' })
    expect(noCharacter.dispatch({ type: 'drop', itemId: 'potion' })).toEqual({ ok: false, reason: 'no-character' })
    expect(packOf(game)).toEqual([{ id: 'potion', quantity: 3 }])
    expect(game.snapshot().groundItems).toEqual([])
  })
})

describe('背包內容與重量', () => {
  it('消耗品與雜物疊在同一格，裝備每件各佔一格', () => {
    const game = withInventory([entry('potion', 2), entry('sword'), entry('sword'), entry('potion', 1)])

    expect(packOf(game)).toEqual([{ id: 'potion', quantity: 3 }, { id: 'sword', quantity: 1 }, { id: 'sword', quantity: 1 }])
  })

  it('總重量是背包加身上裝備；穿脫裝備不改變總重量', () => {
    const game = withInventory([entry('potion', 3), entry('sword')], { body: 'vest' })
    expect(game.snapshot().inventory.weight).toBe(15)

    game.dispatch({ type: 'equip', itemId: 'sword', slot: 'weapon' })
    expect(game.snapshot().inventory.weight).toBe(15)

    game.dispatch({ type: 'unequip', slot: 'body' })
    expect(game.snapshot().inventory.weight).toBe(15)
  })

  it('快照的道具資料帶名稱、種類、稀有度、重量、價格與加成', () => {
    const game = withInventory([], { weapon: 'blade' }, 42)

    expect(game.snapshot().inventory).toMatchObject({
      gold: 42,
      pack: [],
      equipment: { weapon: [{ id: 'blade', name: '長劍', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', rarity: 'rare', weight: 6, price: 90, bonuses: { weaponAttack: 9, weaponHit: 2 } }], body: [null], ring: [null, null] },
      ammo: null,
      weaponType: 'one-handed-blade',
      weight: 6,
      capacity: 90,
      load: 'normal',
    })
  })

  it('快照整個凍結，改快照裡的道具資料不影響核心', () => {
    const game = withInventory([entry('sword')], { body: 'vest' })
    game.dispatch({ type: 'drop', itemId: 'sword' })
    game.advance(STEP_MS)
    const snapshot = game.snapshot()
    const unfrozen: string[] = []
    const visit = (value: unknown, path: string) => {
      if (typeof value !== 'object' || value === null) return
      if (!Object.isFrozen(value)) unfrozen.push(path)
      for (const [key, child] of Object.entries(value)) visit(child, `${path}.${key}`)
    }
    visit(snapshot, 'snapshot')

    expect(unfrozen).toEqual([])
    expect(() => {
      ;(snapshot.inventory.equipment.body?.[0]?.bonuses as { defense: number }).defense = 99
    }).toThrow(TypeError)
    expect(() => {
      ;(snapshot.groundItems[0]?.loot as { quantity: number }).quantity = 9
    }).toThrow(TypeError)
    expect(game.snapshot().character?.derived.defense).toBe(9)
    expect(game.snapshot().groundItems[0]?.loot).toMatchObject({ quantity: 1 })
  })
})
