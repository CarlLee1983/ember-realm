import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Game } from '../../core/game'
import { itemInfo, type ItemInfo } from '../../core/items'
import { classes } from '../../data/classes'
import { enhancementData } from '../../data/enhancement'
import { equipmentSlots } from '../../data/equipment'
import { items } from '../../data/items'
import { weaponTypes } from '../../data/weapons'
import { purchase, purchaseQuote, shelfOf, type Merchant } from './shop-shelf'
import { stockPreview } from './stock-preview'

afterEach(() => vi.unstubAllGlobals())

const listing = (id: string, price: number) => ({ item: itemInfo(items, id)!, price })

function setup(gold = 60) {
  const dispatch = vi.fn((_: object): { ok: true } | { ok: false; reason: string } => ({ ok: true }))
  const derived = { ...classes.warden.base, meleeDamage: 21, meleeHit: 10 }
  const weapon: (ItemInfo | null)[] = [null]
  const character = { classId: 'warden', level: 1, hp: 40, derived }
  const previewEquipment = vi.fn((id: string) => ({
    slot: 'weapon', index: 0, current: weapon[0],
    reason: id === 'twin-daggers' ? 'class-not-allowed' : null,
    stats: id === 'twin-daggers' ? null : { ...derived, meleeDamage: 18, meleeHit: 11 },
  }))
  const game = { dispatch, previewEquipment, classes, equipmentSlots, weaponTypes,
    enhancementRules: { items, slots: equipmentSlots, enhancement: enhancementData } } as unknown as Game
  const merchant = (change: { gold?: number; price?: number; sold?: boolean } = {}) => ({
    character, classSkills: [],
    inventory: { gold: change.gold ?? gold, weight: 8, capacity: 60, pack: [], equipment: { weapon } },
    npc: { stock: change.sold ? [] : [listing('hp-potion', change.price ?? 30)] },
  }) as unknown as Merchant
  return { game, dispatch, merchant, weapon, character, previewEquipment }
}

it.each([
  ['hp-potion', '補給'], ['hearth-cake', '補給'], ['return-scroll', '卷軸'], ['weapon-enhance-scroll', '卷軸'],
  ['transform-scroll-1', '卷軸'], ['book-battle-fervor', '技能書'], ['iron-sword', '武器'], ['ash-arrow', '武器'], ['iron-helm', '防具'],
])('%s 放在「%s」', (id, shelf) => {
  expect(shelfOf(setup().game, itemInfo(items, id)!)).toBe(shelf)
})

describe('報價', () => {
  const inventory = { gold: 100, weight: 8, capacity: 12 }

  it('列出合計與買後負重，超過金幣或負重時說明原因', () => {
    expect(purchaseQuote(inventory, listing('hp-potion', 30), 2)).toEqual({ valid: true, max: 3, cost: 60, load: 10, reason: '' })
    expect(purchaseQuote(inventory, listing('hp-potion', 30), 4).reason).toBe('金幣不足，還差 20')
    expect(purchaseQuote(inventory, listing('hp-potion', 1), 5).reason).toBe('超出負重上限')
  })

  it.each([NaN, 0, -1, 1.5])('數量 %s 不能買', quantity => {
    expect(purchaseQuote(inventory, listing('hp-potion', 30), quantity)).toMatchObject({ valid: false, cost: 0, load: 8, reason: '請輸入正整數' })
  })
})

describe('成交', () => {
  it('內容沒變就照數量購買', () => {
    const { game, dispatch, merchant } = setup()
    expect(purchase(game, merchant(), merchant(), listing('hp-potion', 30), 2)).toEqual({ ok: true, text: '已購買 HP 藥水 ×2' })
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'buy', itemId: 'hp-potion', quantity: 2 })
  })

  it.each([['金幣', { gold: 61 }], ['單價', { price: 31 }], ['下架', { sold: true }]])('%s變動時不照舊報價成交', (_, change) => {
    const { game, dispatch, merchant } = setup()
    expect(purchase(game, merchant(), merchant(change), listing('hp-potion', 30), 1)).toEqual({ ok: false, text: '交易內容已變動，請重新確認' })
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('金幣不足不送出；核心拒絕時回報原因', () => {
    const { game, dispatch, merchant } = setup()
    expect(purchase(game, merchant(), merchant(), listing('hp-potion', 30), 3)).toEqual({ ok: false, text: '金幣不足，還差 30' })
    expect(dispatch).not.toHaveBeenCalled()
    dispatch.mockReturnValueOnce({ ok: false, reason: 'overweight' })
    const refused = purchase(game, merchant(), merchant(), listing('hp-potion', 30), 1)
    expect(refused.ok).toBe(false)
    expect(refused.text).toContain('負重')
  })
})

describe('商品說明', () => {
  class Node {
    children: (Node | string)[] = []
    scrollTop = 0
    setAttribute() {}
    append(...nodes: (Node | string)[]) { this.children.push(...nodes) }
    replaceChildren(...nodes: (Node | string)[]) { this.children = nodes }
    get textContent(): string { return this.children.map(node => typeof node === 'string' ? node : node.textContent).join('｜') }
  }
  function describeItem(id: string, before?: (state: ReturnType<typeof setup>) => void) {
    vi.stubGlobal('document', { createElement: () => new Node() })
    const state = setup()
    before?.(state)
    const { pane, refresh } = stockPreview(state.game, state.merchant(), itemInfo(items, id)!)
    return { ...state, pane, refresh }
  }

  it('武器與身上強化過的裝備比較，只在能力或血量變動時重算', () => {
    const { pane, refresh, merchant, character, previewEquipment } = describeItem('iron-sword', ({ weapon }) => {
      weapon[0] = { ...itemInfo(items, 'rusty-sword')!, enhancement: 6 }
    })
    for (const text of ['武器攻擊 +5', '+6 生鏽短劍', '近戰傷害 21 → 18 (-3)', '近戰命中 10 → 11 (+1)', '下一階 +1']) expect(pane.textContent).toContain(text)
    refresh!(merchant())
    expect(previewEquipment).toHaveBeenCalledTimes(1)
    character.hp++
    previewEquipment.mockReturnValueOnce({ slot: 'weapon', index: 0, current: null, reason: null, stats: { ...character.derived, meleeDamage: 16 } })
    refresh!(merchant())
    expect(pane.textContent).toContain('近戰傷害 21 → 16 (-5)')
  })

  it('穿不了的武器只列限制與本身的加成', () => {
    const { pane } = describeItem('twin-daggers')
    expect(pane.textContent).toContain('本職不適用')
    expect(pane.textContent).toContain('雙短刃（雙手）')
    expect(pane.textContent).not.toContain('近戰傷害')
  })

  it('箭矢顯示命中追加傷害與每疊上限', () => {
    const { pane, previewEquipment } = describeItem('ash-arrow')
    expect(pane.textContent).toContain('命中追加傷害 +0')
    expect(pane.textContent).toContain('每疊上限 500 支')
    expect(previewEquipment).not.toHaveBeenCalled()
  })
})
