import { describe, expect, it } from 'vitest'
import { enhancementData } from '../data/enhancement'
import { equipmentSlots } from '../data/equipment'
import type { GameEvent } from './events'
import type { Game } from './game'
import { previewEnhance } from './enhancement'
import { parseMap, type MonsterSpawn } from './map'
import type { Random } from './random'
import { STEP_MS } from './timing'
import { createGameWithInventory, monsterKind, noGear, scriptedRandom, spellSkillIds, testItems, wearing, type InventoryFixture, type TestGameOptions } from './test-support'

const rows = ['............']
const entry = (itemId: string, enhancement = 0, quantity = 1) => ({ itemId, enhancement, quantity })
const scrolls = [entry('weaponScroll', 0, 2), entry('armorScroll', 0, 2), entry('blazeWeaponScroll', 0, 2), entry('blazeArmorScroll', 0, 2)]

/** 記下每次被取走的亂數值，用來斷言強化取了幾個亂數、依什麼順序取。 */
function recordedRandom(...values: readonly number[]): Random & { readonly drawn: number[] } {
  const next = scriptedRandom(...values)
  const drawn: number[] = []
  return Object.assign(() => {
    const value = next()
    drawn.push(value)
    return value
  }, { drawn })
}

function enhanceGame(inventory: Partial<InventoryFixture>, options: TestGameOptions = {}, spawns: readonly MonsterSpawn[] = []): Game {
  return createGameWithInventory(parseMap(rows, { x: 0, y: 0 }, spawns), { gold: 0, pack: [...scrolls], ...noGear, ...inventory }, options)
}

const packEntries = (game: Game) => game.snapshot().inventory.pack.map(({ item, quantity }) => [item.id, item.enhancement, quantity])
const left = (game: Game, itemId: string) => game.snapshot().inventory.pack.find(({ item }) => item.id === itemId)?.quantity ?? 0
const derivedOf = (game: Game) => game.snapshot().character?.derived

const onPack = (itemId: string, enhancement = 0) => ({ kind: 'pack', itemId, enhancement }) as const
const onSlot = (slot: string, index = 0) => ({ kind: 'slot', slot, index }) as const

const ref = (itemId: string, enhancement: number, name: string, rarity: string) => ({ itemId, enhancement, name, rarity })
const sword = (enhancement: number) => ref('sword', enhancement, '短劍', 'common')

describe('強化：安全線以內必成功', () => {
  it('武器安全線 6：身上的短劍 +5 → +6，亂數給最差的 0.999 也成功；取了一個亂數、消耗一張卷軸、發存檔事件', () => {
    const random = recordedRandom(0.999)
    const game = enhanceGame({ ...wearing({ weapon: { itemId: 'sword', enhancement: 5 } }) }, { random })

    expect(game.dispatch({ type: 'enhance', scrollId: 'weaponScroll', target: onSlot('weapon') })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([
      { type: 'enhanced', item: sword(5), after: 6, scroll: ref('weaponScroll', 0, '武器強化卷軸', 'uncommon'), blaze: false, result: 'success', place: { kind: 'slot', slot: 'weapon', index: 0 } },
      { type: 'save-due' },
    ])
    expect(random.drawn).toEqual([0.999])
    expect(left(game, 'weaponScroll')).toBe(1)
    expect(game.snapshot().inventory.equipment.weapon).toMatchObject([{ id: 'sword', enhancement: 6, bonuses: { weaponAttack: 10 } }])
    expect(derivedOf(game)).toMatchObject({ meleeDamage: 25 })
  })

  it('防具安全線 4：背包的背心 +3 → +4，防禦只在穿上後算進去；背包清單原位換階、不改順序', () => {
    const game = enhanceGame({ pack: [entry('sword'), entry('vest', 3), entry('sword'), ...scrolls] }, { random: scriptedRandom(0.999) })

    expect(game.dispatch({ type: 'enhance', scrollId: 'armorScroll', target: onPack('vest', 3) })).toEqual({ ok: true })

    expect(packEntries(game).slice(0, 3)).toEqual([['sword', 0, 1], ['vest', 4, 1], ['sword', 0, 1]])
    expect(game.drainEvents()[0]).toMatchObject({ type: 'enhanced', item: ref('vest', 3, '背心', 'uncommon'), after: 4, result: 'success', place: { kind: 'pack' } })
    expect(derivedOf(game)).toMatchObject({ defense: 6 })
    game.dispatch({ type: 'equip', itemId: 'vest', slot: 'body', enhancement: 4 })
    expect(derivedOf(game)).toMatchObject({ defense: 6 + 3 + 4 })
  })

  it('法杖每階加魔法傷害：身上法杖 +0 → +1，魔法傷害 3 → 4', () => {
    const game = enhanceGame({ ...wearing({ weapon: 'staff' }) }, { random: scriptedRandom(0.999) })

    game.dispatch({ type: 'enhance', scrollId: 'weaponScroll', target: onSlot('weapon') })

    expect(derivedOf(game)).toMatchObject({ meleeDamage: 16, magicDamage: 4 })
  })

  it('道具可覆寫安全線：安全線 8 的短劍 +7 → +8 在安全線內，亂數 0.999 也成功（類別的武器安全線是 6）', () => {
    const items = { ...testItems, sword: { ...testItems.sword!, safeLevel: 8 } }
    const game = enhanceGame({ pack: [entry('sword', 7), ...scrolls] }, { items, random: scriptedRandom(0.999) })

    expect(game.dispatch({ type: 'enhance', scrollId: 'weaponScroll', target: onPack('sword', 7) })).toEqual({ ok: true })

    expect(game.drainEvents()[0]).toMatchObject({ type: 'enhanced', after: 8, result: 'success' })
  })

  it('缺省強化階視為 0：背包的短劍（沒給強化階）強化到 +1', () => {
    const game = enhanceGame({ pack: [entry('sword', 2), entry('sword'), ...scrolls] }, { random: scriptedRandom(0.5) })

    game.dispatch({ type: 'enhance', scrollId: 'weaponScroll', target: { kind: 'pack', itemId: 'sword' } })

    expect(packEntries(game).slice(0, 2)).toEqual([['sword', 2, 1], ['sword', 1, 1]])
  })
})

describe('強化：過線', () => {
  it('短劍 +6 → +7 成功率 0.45：亂數 0.44 成功，只取一個亂數', () => {
    const random = recordedRandom(0.44)
    const game = enhanceGame({ pack: [entry('sword', 6), ...scrolls] }, { random })

    game.dispatch({ type: 'enhance', scrollId: 'weaponScroll', target: onPack('sword', 6) })

    expect(packEntries(game).slice(0, 1)).toEqual([['sword', 7, 1]])
    expect(random.drawn).toEqual([0.44])
    expect(left(game, 'weaponScroll')).toBe(1)
  })

  it('亂數剛好等於成功率就失敗：0.45 毀損，背包裡的實例消失、卷軸照扣、發毀損事件與存檔事件', () => {
    const game = enhanceGame({ pack: [entry('sword', 6), entry('sword'), ...scrolls] }, { random: scriptedRandom(0.45) })

    expect(game.dispatch({ type: 'enhance', scrollId: 'weaponScroll', target: onPack('sword', 6) })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([
      { type: 'enhanced', item: sword(6), after: null, scroll: ref('weaponScroll', 0, '武器強化卷軸', 'uncommon'), blaze: false, result: 'destroyed', place: { kind: 'pack' } },
      { type: 'save-due' },
    ])
    expect(packEntries(game).slice(0, 1)).toEqual([['sword', 0, 1]])
    expect(left(game, 'weaponScroll')).toBe(1)
  })

  it('毀損身上的裝備：欄位清空，衍生數值回到沒有它的值，HP 與 MP 夾到新上限', () => {
    const items = { ...testItems, vitalVest: { name: '活力背心', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'uncommon', weight: 5, price: 50, bonuses: { hpMax: 30, mpMax: 10 } } } as const
    const game = enhanceGame({ ...wearing({ body: { itemId: 'vitalVest', enhancement: 4 } }) }, { items, character: { hp: 140, mp: 44 }, random: scriptedRandom(0.9) })
    expect(derivedOf(game)).toMatchObject({ hpMax: 140, mpMax: 44 })

    game.dispatch({ type: 'enhance', scrollId: 'armorScroll', target: onSlot('body') })

    expect(game.snapshot().inventory.equipment.body).toEqual([null])
    expect(derivedOf(game)).toMatchObject({ hpMax: 110, mpMax: 34 })
    expect(game.snapshot().character).toMatchObject({ hp: 110, mp: 34 })
    expect(game.drainEvents()[0]).toMatchObject({ type: 'enhanced', result: 'destroyed', place: { kind: 'slot', slot: 'body', index: 0 } })
  })

  it('防具 +4 → +5 成功率 0.6：0.59 成功、0.6 毀損；每次嘗試後存檔內容就是結算後的結果', () => {
    const win = enhanceGame({ pack: [entry('vest', 4), ...scrolls] }, { random: scriptedRandom(0.59) })
    const lose = enhanceGame({ pack: [entry('vest', 4), ...scrolls] }, { random: scriptedRandom(0.6) })

    win.dispatch({ type: 'enhance', scrollId: 'armorScroll', target: onPack('vest', 4) })
    lose.dispatch({ type: 'enhance', scrollId: 'armorScroll', target: onPack('vest', 4) })

    const saved = (game: Game) => game.save(new Date('2026-12-15T00:00:00.000Z'))?.inventory.pack.filter(({ itemId }) => itemId === 'vest')
    expect(saved(win)).toEqual([{ itemId: 'vest', enhancement: 5, quantity: 1 }])
    expect(saved(lose)).toEqual([])
  })
})

describe('強化：熾燃卷軸', () => {
  it.each([
    [0.0, 5],
    [0.5, 6],
    [0.9, 7],
  ])('短劍 +4 成功後再取一個亂數決定加幾階：成功與否 0.1、加幾階 %s → +%s', (gainRoll, level) => {
    const random = recordedRandom(0.1, gainRoll)
    const game = enhanceGame({ pack: [entry('sword', 4), ...scrolls] }, { random })

    game.dispatch({ type: 'enhance', scrollId: 'blazeWeaponScroll', target: onPack('sword', 4) })

    expect(packEntries(game).slice(0, 1)).toEqual([['sword', level, 1]])
    expect(random.drawn).toEqual([0.1, gainRoll])
    expect(game.drainEvents()[0]).toMatchObject({ type: 'enhanced', after: level, blaze: true, scroll: { itemId: 'blazeWeaponScroll' }, result: 'success' })
    expect(left(game, 'blazeWeaponScroll')).toBe(1)
  })

  it('加幾階夾在上限：短劍 +9 → 成功（0.1 < 0.15）、加幾階 0.9 本來是 3，夾成 +10', () => {
    const game = enhanceGame({ pack: [entry('sword', 9), ...scrolls] }, { random: scriptedRandom(0.1, 0.9) })

    game.dispatch({ type: 'enhance', scrollId: 'blazeWeaponScroll', target: onPack('sword', 9) })

    expect(packEntries(game).slice(0, 1)).toEqual([['sword', 10, 1]])
  })

  it('一次跨過安全線合法：短劍 +5 加 3 階到 +8；風險只看這一次的目標階（+6 在安全線內，不另外抽）', () => {
    const random = recordedRandom(0.999, 0.9)
    const game = enhanceGame({ pack: [entry('sword', 5), ...scrolls] }, { random })

    game.dispatch({ type: 'enhance', scrollId: 'blazeWeaponScroll', target: onPack('sword', 5) })

    expect(packEntries(game).slice(0, 1)).toEqual([['sword', 8, 1]])
    expect(game.snapshot().inventory.pack[0].item.bonuses).toEqual({ weaponAttack: 20 })
    expect(random.drawn).toEqual([0.999, 0.9])
  })

  it('熾燃失敗一樣毀損，只取成功與否一個亂數；熾燃防具卷軸用在防具上', () => {
    const random = recordedRandom(0.7, 0.1)
    const game = enhanceGame({ ...wearing({ body: { itemId: 'vest', enhancement: 4 } }) }, { random })

    game.dispatch({ type: 'enhance', scrollId: 'blazeArmorScroll', target: onSlot('body') })

    expect(game.snapshot().inventory.equipment.body).toEqual([null])
    expect(random.drawn).toEqual([0.7])
    expect(game.drainEvents()[0]).toMatchObject({ type: 'enhanced', blaze: true, result: 'destroyed', scroll: { itemId: 'blazeArmorScroll' } })
  })
})

describe('強化：拒絕', () => {
  const enhanceableGear = { pack: [entry('sword', 10), entry('vest'), entry('potion', 0, 2), entry('arrow', 0, 20), ...scrolls], ...wearing({ weapon: 'sword', ring: ['ringA', null], necklace: 'charm' }, { itemId: 'arrow', quantity: 5 }) }

  function expectRefused(command: Parameters<Game['dispatch']>[0], reason: string, inventory: Partial<InventoryFixture> = enhanceableGear) {
    const random = recordedRandom(0.5)
    const game = enhanceGame(inventory, { random })
    const before = game.snapshot().inventory
    expect(game.dispatch(command)).toEqual({ ok: false, reason })
    expect(game.snapshot().inventory).toEqual(before)
    expect(game.drainEvents()).toEqual([])
    expect(random.drawn).toEqual([])
  }

  it('背包沒有這種卷軸（含不是卷軸的道具）：no-scroll', () => {
    expectRefused({ type: 'enhance', scrollId: 'weaponScroll', target: onSlot('weapon') }, 'no-scroll', { pack: [entry('armorScroll')], ...wearing({ weapon: 'sword' }) })
    expectRefused({ type: 'enhance', scrollId: 'potion', target: onSlot('weapon') }, 'no-scroll')
    expectRefused({ type: 'enhance', scrollId: 'nowhere', target: onSlot('weapon') }, 'no-scroll')
  })

  it('目標不存在：背包沒有那一階、欄位是空的、沒有這個欄位或格子：no-target', () => {
    expectRefused({ type: 'enhance', scrollId: 'weaponScroll', target: onPack('sword', 3) }, 'no-target')
    expectRefused({ type: 'enhance', scrollId: 'weaponScroll', target: onSlot('head') }, 'no-target')
    expectRefused({ type: 'enhance', scrollId: 'weaponScroll', target: onSlot('nowhere') }, 'no-target')
    expectRefused({ type: 'enhance', scrollId: 'weaponScroll', target: onSlot('weapon', 1) }, 'no-target')
  })

  it('不可強化：項鍊、戒指、彈藥欄與背包裡的箭、消耗品、卷軸本身：not-enhanceable', () => {
    for (const target of [onSlot('necklace'), onSlot('ring'), onSlot('ammo'), onPack('arrow'), onPack('potion'), onPack('armorScroll')]) {
      expectRefused({ type: 'enhance', scrollId: 'weaponScroll', target }, 'not-enhanceable')
    }
  })

  it('類別不符：武器卷軸不能用在防具、防具卷軸不能用在武器：scroll-mismatch', () => {
    expectRefused({ type: 'enhance', scrollId: 'weaponScroll', target: onPack('vest') }, 'scroll-mismatch')
    expectRefused({ type: 'enhance', scrollId: 'armorScroll', target: onSlot('weapon') }, 'scroll-mismatch')
    expectRefused({ type: 'enhance', scrollId: 'blazeArmorScroll', target: onPack('sword', 10) }, 'scroll-mismatch')
  })

  it('已到上限：短劍 +10 用武器卷軸、熾燃卷軸都被拒：max-enhancement', () => {
    expectRefused({ type: 'enhance', scrollId: 'weaponScroll', target: onPack('sword', 10) }, 'max-enhancement')
    expectRefused({ type: 'enhance', scrollId: 'blazeWeaponScroll', target: onPack('sword', 10) }, 'max-enhancement')
  })

  it('判定順序：沒卷軸先於沒目標，不可強化先於類別不符，類別不符先於已到上限', () => {
    expectRefused({ type: 'enhance', scrollId: 'weaponScroll', target: onSlot('head') }, 'no-scroll', { pack: [] })
    expectRefused({ type: 'enhance', scrollId: 'armorScroll', target: onSlot('ring') }, 'not-enhanceable')
    expectRefused({ type: 'enhance', scrollId: 'armorScroll', target: onPack('sword', 10) }, 'scroll-mismatch')
  })

  it('強化卷軸沒有直接使用的效果：use-item 與 use-hotbar 都回 needs-target，卷軸不消耗、沒有事件、不取亂數', () => {
    const random = recordedRandom(0.5)
    const hotbar = Array.from({ length: 8 }, (_, slot) => (slot === 0 ? { kind: 'item' as const, itemId: 'weaponScroll' } : null))
    const game = enhanceGame({ pack: [entry('sword'), ...scrolls] }, { random, hotbar })

    expect(game.dispatch({ type: 'use-item', itemId: 'blazeArmorScroll' })).toEqual({ ok: false, reason: 'needs-target' })
    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'needs-target' })

    expect(left(game, 'weaponScroll')).toBe(2)
    expect(left(game, 'blazeArmorScroll')).toBe(2)
    expect(game.drainEvents()).toEqual([])
    expect(random.drawn).toEqual([])
  })
})

describe('強化：各種狀態下照常可用', () => {
  const dummy = monsterKind({ maxHp: 1000, attackIntervalMs: 60_000 })
  const sentinel = monsterKind({ behaviour: 'aggressive', sightRange: 5, attackIntervalMs: 60_000, maxHp: 500, leashRange: 50 })

  it('負重已滿也能強化：超重只擋撿取', () => {
    const game = enhanceGame({ pack: [entry('sword', 1), entry('plate', 0, 10), ...scrolls] }, { random: scriptedRandom(0.5) })
    expect(game.snapshot().inventory.load).toBe('full')

    expect(game.dispatch({ type: 'enhance', scrollId: 'weaponScroll', target: onPack('sword', 1) })).toEqual({ ok: true })

    expect(packEntries(game).slice(0, 1)).toEqual([['sword', 2, 1]])
  })

  it('戰鬥中強化：攻擊目標沒有被清掉，成功率照樣依亂數判定（防具 +4 → +5，0.1 成功）', () => {
    const game = enhanceGame({ pack: [entry('vest', 4), ...scrolls] }, { monsterKinds: { dummy }, random: scriptedRandom(0.1) }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.advance(STEP_MS * 2)
    expect(game.snapshot().player.target).toBe(1)

    expect(game.dispatch({ type: 'enhance', scrollId: 'armorScroll', target: onPack('vest', 4) })).toEqual({ ok: true })

    expect(packEntries(game).slice(0, 1)).toEqual([['vest', 5, 1]])
    expect(game.snapshot().player.target).toBe(1)
  })

  it('隱身中強化：隱身狀態不解除（強化不算出手）', () => {
    const game = enhanceGame({ pack: [entry('sword', 1), ...scrolls] }, { monsterKinds: { sentinel }, random: scriptedRandom(0.5), learned: spellSkillIds }, [{ kind: 'sentinel', at: { x: 8, y: 0 } }])
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'vanish' } })
    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
    expect(game.snapshot().statuses.map(status => status.kind)).toEqual(['stealth'])

    expect(game.dispatch({ type: 'enhance', scrollId: 'weaponScroll', target: onPack('sword', 1) })).toEqual({ ok: true })

    expect(game.snapshot().statuses.map(status => status.kind)).toEqual(['stealth'])
    expect(game.drainEvents().map((event: GameEvent) => event.type)).not.toContain('status-ended')
  })

  it('休閒模式下強化照常：過線一樣會毀損', () => {
    const game = enhanceGame({ pack: [entry('sword', 6), ...scrolls] }, { random: scriptedRandom(0.99) })
    game.dispatch({ type: 'set-casual-mode', enabled: true })

    expect(game.dispatch({ type: 'enhance', scrollId: 'weaponScroll', target: onPack('sword', 6) })).toEqual({ ok: true })

    expect(packEntries(game).filter(([id]) => id === 'sword')).toEqual([])
  })
})

describe('強化預覽（畫面與 balance-bot 用的純函式）', () => {
  const rules = { items: testItems, slots: equipmentSlots, enhancement: enhancementData }
  const instance = (itemId: string, enhancement: number) => ({ itemId, enhancement })

  it('安全線內：標為安全、成功率 1；過線：給下一階的成功率；道具覆寫的安全線優先', () => {
    expect(previewEnhance(rules, instance('sword', 5), 'weaponScroll')).toEqual({ ok: true, level: 5, nextLevel: 6, safe: true, successRate: 1, gains: [{ gain: 1, chance: 1 }] })
    expect(previewEnhance(rules, instance('sword', 6), 'weaponScroll')).toEqual({ ok: true, level: 6, nextLevel: 7, safe: false, successRate: 0.45, gains: [{ gain: 1, chance: 1 }] })
    expect(previewEnhance(rules, instance('vest', 4), 'armorScroll')).toMatchObject({ nextLevel: 5, safe: false, successRate: 0.6 })
    const items = { ...testItems, sword: { ...testItems.sword!, safeLevel: 8 } }
    expect(previewEnhance({ ...rules, items }, instance('sword', 7), 'weaponScroll')).toMatchObject({ nextLevel: 8, safe: true, successRate: 1 })
  })

  it('熾燃卷軸列出可能的加幅與機率，夾上限後相同的加幅合併', () => {
    expect(previewEnhance(rules, instance('sword', 4), 'blazeWeaponScroll')).toMatchObject({ gains: [{ gain: 1, chance: 1 / 3 }, { gain: 2, chance: 1 / 3 }, { gain: 3, chance: 1 / 3 }] })
    expect(previewEnhance(rules, instance('sword', 9), 'blazeWeaponScroll')).toMatchObject({ nextLevel: 10, successRate: 0.15, gains: [{ gain: 1, chance: 1 }] })
    expect(previewEnhance(rules, instance('sword', 8), 'blazeWeaponScroll')).toMatchObject({ gains: [{ gain: 1, chance: 1 / 3 }, { gain: 2, chance: 2 / 3 }] })
  })

  it('拒絕原因：不是卷軸、不可強化、類別不符、已到上限', () => {
    expect(previewEnhance(rules, instance('sword', 1), 'potion')).toEqual({ ok: false, reason: 'no-scroll' })
    expect(previewEnhance(rules, instance('ringA', 0), 'weaponScroll')).toEqual({ ok: false, reason: 'not-enhanceable' })
    expect(previewEnhance(rules, instance('vest', 0), 'weaponScroll')).toEqual({ ok: false, reason: 'scroll-mismatch' })
    expect(previewEnhance(rules, instance('sword', 10), 'weaponScroll')).toEqual({ ok: false, reason: 'max-enhancement' })
  })
})

describe('快照：卷軸道具資訊', () => {
  it('強化卷軸帶強化類別與熾燃旗標，其他道具沒有', () => {
    const game = enhanceGame({ pack: [entry('weaponScroll'), entry('blazeArmorScroll'), entry('potion')] })

    expect(game.snapshot().inventory.pack.map(({ item }) => [item.id, item.enhanceClass, item.blaze])).toEqual([
      ['weaponScroll', 'weapon', false],
      ['blazeArmorScroll', 'armor', true],
      ['potion', undefined, undefined],
    ])
  })
})
