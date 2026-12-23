import { expect, it, vi } from 'vitest'
import type { Game, Snapshot } from '../../core/game'
import { itemInfo } from '../../core/items'
import { items } from '../../data/items'
import { gather, sameKinds, stackToStore, transfer, transferQuote, type VaultState } from './vault-trade'

const entry = (id: string, quantity: number, enhancement = 0) => ({ item: { ...itemInfo(items, id)!, enhancement }, quantity })

function state({ gold = 100, weight = 10, capacity = 60, used = 2, pack = [], storage = [], tracked }: {
  gold?: number; weight?: number; capacity?: number; used?: number; tracked?: string
  pack?: ReturnType<typeof entry>[]; storage?: ReturnType<typeof entry>[]
} = {}): VaultState {
  return { inventory: { gold, weight, capacity, pack }, storage, trackedRecipeId: tracked,
    storageInfo: { used, limit: 80, withdrawFee: 50 } } as unknown as Snapshot
}

const shell = entry('ash-shell', 7)

it('存入免費並減輕負重，取出收手續費並加重', () => {
  const now = state({ pack: [shell], storage: [entry('ash-shell', 4)] })
  expect(transferQuote(now, 'deposit', shell.item, 3)).toMatchObject({ max: 7, fee: 0, load: 8.5, reason: '' })
  expect(transferQuote(now, 'withdraw', shell.item, 4)).toMatchObject({ max: 4, fee: 50, load: 12, reason: '' })
})

it('不能成交時說明原因與差額', () => {
  const sword = entry('rusty-sword', 1)
  expect(transferQuote(state({ gold: 20, storage: [shell] }), 'withdraw', shell.item, 1).reason).toBe('金幣不足，還差 30')
  expect(transferQuote(state({ weight: 59, storage: [shell] }), 'withdraw', shell.item, 7).reason).toBe('負重超出上限 2.5')
  expect(transferQuote(state({ used: 80, pack: [sword] }), 'deposit', sword.item, 1).reason).toBe('倉庫格數不足，還差 1 格')
  expect(transferQuote(state({ pack: [shell] }), 'deposit', shell.item, 8).reason).toBe('請輸入 1 到 7 的整數')
  expect(transferQuote(state({ pack: [shell] }), 'deposit', shell.item, NaN).reason).toBe('請輸入 1 到 7 的整數')
})

it('倉庫滿格時，已有的堆疊道具仍可存入', () => {
  const now = state({ used: 80, pack: [shell], storage: [entry('ash-shell', 1)] })
  expect(transferQuote(now, 'deposit', shell.item, 7).reason).toBe('')
})

it('綁定與任務道具不能存入，但舊存檔留在倉庫的可以取出', () => {
  const charm = entry('ember-waymark', 1)
  const shard = entry('rust-claw-shard', 1)
  expect(transferQuote(state({ pack: [charm] }), 'deposit', charm.item, 1).reason).toBe('綁定道具不能存入')
  expect(transferQuote(state({ pack: [shard] }), 'deposit', shard.item, 1).reason).toBe('任務道具不能存入')
  expect(transferQuote(state({ storage: [shard] }), 'withdraw', shard.item, 1).reason).toBe('')
})

it('整疊存入保留追蹤配方需要的數量', () => {
  expect(stackToStore(state({ pack: [shell] }), shell)).toBe(7)
  expect(stackToStore(state({ pack: [shell], tracked: 'carapace-vest' }), shell)).toBe(3)
  const kept = entry('ash-shell', 4)
  expect(stackToStore(state({ pack: [kept], tracked: 'carapace-vest' }), kept)).toBe(0)
})

it('存入同類只收倉庫已有的消耗品與雜物，保留配方數量', () => {
  const pack = [shell, entry('hp-potion', 2), entry('green-potion', 1), entry('rusty-sword', 1), entry('rust-claw-shard', 1)]
  const storage = [entry('ash-shell', 1), entry('hp-potion', 1), entry('rusty-sword', 1), entry('rust-claw-shard', 1)]
  expect(sameKinds(state({ pack, storage })).map(({ item, quantity }) => [item.id, quantity])).toEqual([['ash-shell', 7], ['hp-potion', 2]])
  expect(sameKinds(state({ pack, storage, tracked: 'carapace-vest' })).map(({ item, quantity }) => [item.id, quantity])).toEqual([['ash-shell', 3], ['hp-potion', 2]])
})

it('成交送出強化階與數量；不能成交時不送指令；核心拒絕時照實回報', () => {
  const dispatch = vi.fn((_: object): { ok: boolean; reason?: string } => ({ ok: true }))
  const game = { dispatch } as unknown as Game
  const sword = entry('rusty-sword', 2, 2)
  const now = state({ gold: 50, storage: [sword] })
  expect(transfer(game, now, 'withdraw', sword.item, 2)).toEqual({ ok: true, text: '已取出 +2 生鏽短劍 ×2，手續費 50 金幣' })
  expect(dispatch.mock.calls).toEqual([[{ type: 'withdraw', itemId: 'rusty-sword', enhancement: 2, quantity: 2 }]])
  expect(transfer(game, state({ gold: 0, storage: [sword] }), 'withdraw', sword.item, 1)).toEqual({ ok: false, text: '金幣不足，還差 50' })
  expect(dispatch).toHaveBeenCalledTimes(1)
  dispatch.mockReturnValue({ ok: false, reason: 'storage-full' })
  expect(transfer(game, state({ pack: [shell] }), 'deposit', shell.item, 1).ok).toBe(false)
})

it('存入同類逐項送出並回報種數', () => {
  const dispatch = vi.fn((_: object) => ({ ok: true }))
  const now = state({ pack: [shell, entry('hp-potion', 2)], storage: [entry('ash-shell', 1), entry('hp-potion', 1)] })
  expect(gather({ dispatch } as unknown as Game, now)).toEqual({ ok: true, text: '已存入同類 2 種' })
  expect(dispatch).toHaveBeenCalledTimes(2)
})
