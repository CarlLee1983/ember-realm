import { describe, expect, it } from 'vitest'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { skills } from '../data/skills'
import { starterKit } from '../data/starter-kit'
import { townMap } from '../data/town-map'
import { createGame } from './game'
import { inSafeZone } from './map'
import { mulberry32 } from './random'
import { collectUntil } from './test-support'

describe('城鎮地圖資料', () => {
  it('城外有 5 隻灰燼甲蟲，生成點都在城外的可通行格', () => {
    const game = createGame({ map: townMap, random: mulberry32(1), monsterKinds, items, skills })

    expect(game.snapshot().monsters.map(({ kind, name, hp, maxHp, mode }) => ({ kind, name, hp, maxHp, mode }))).toEqual(
      Array.from({ length: 5 }, () => ({ kind: 'ash-beetle', name: '灰燼甲蟲', hp: 30, maxHp: 30, mode: 'idle' })),
    )
    for (const monster of game.snapshot().monsters) {
      expect(monster.y).toBeGreaterThanOrEqual(20)
      expect(townMap.terrain[monster.y]?.[monster.x]).toBe('grass')
    }
  })

  it('整個城鎮（y 0–19）是安全區，城外不是；三位 NPC 各司其職，商人賣藥水與回城卷軸', () => {
    const game = createGame({ map: townMap, random: mulberry32(1), monsterKinds, items, skills })

    expect(inSafeZone(townMap, { x: 23, y: 19 })).toBe(true)
    expect(inSafeZone(townMap, { x: 0, y: 20 })).toBe(false)
    expect(game.snapshot().npcs.map(({ id, role, name }) => ({ id, role, name }))).toEqual([
      { id: 'merchant', role: 'merchant', name: '商人' },
      { id: 'storekeeper', role: 'storekeeper', name: '倉庫管理員' },
      { id: 'guard', role: 'guard', name: '守衛' },
    ])
    expect(game.snapshot().npcs[0]?.stock.map(({ item, price }) => ({ name: item.name, price }))).toEqual([
      { name: 'HP 藥水', price: 30 },
      { name: 'MP 藥水', price: 30 },
      { name: '回城卷軸', price: 60 },
    ])
    expect(game.snapshot().npcs[2]?.line).toContain('地城')
  })

  it('甲蟲必掉灰燼甲殼與 2 到 6 枚金幣，掉寶表引用的道具都存在', () => {
    const game = createGame({ map: townMap, random: mulberry32(1), monsterKinds, items, skills })
    game.dispatch({ type: 'create-character', name: '艾倫', points: { str: 6, dex: 2, con: 4, int: 0 } })
    game.dispatch({ type: 'attack', monsterId: 1 })

    const dropped = collectUntil(game, events => events.some(event => event.type === 'killed'), 60_000).flatMap(event => (event.type === 'loot-dropped' ? [event.loot] : []))

    expect(dropped).toContainEqual({ kind: 'item', itemId: 'ash-shell', name: '灰燼甲殼', rarity: 'common', quantity: 1 })
    const gold = dropped.find(loot => loot.kind === 'gold')
    expect(gold?.kind === 'gold' && gold.amount).toBeGreaterThanOrEqual(2)
    expect(gold?.kind === 'gold' && gold.amount).toBeLessThanOrEqual(6)
  })

  it('剛建角的劍士在城外打倒兩隻甲蟲就升到 2 級', () => {
    const game = createGame({ map: townMap, random: mulberry32(1), monsterKinds, items, skills })
    game.dispatch({ type: 'create-character', name: '艾倫', points: { str: 6, dex: 2, con: 4, int: 0 } })

    for (const monsterId of [1, 2]) {
      game.dispatch({ type: 'attack', monsterId })
      collectUntil(game, events => events.some(event => event.type === 'killed'), 60_000)
    }

    expect(game.snapshot().character).toMatchObject({ level: 2, unspentPoints: 1 })
  })

  it('起始配備與技能資料有效：新角色帶 HP 藥水 2、MP 藥水 1、回城卷軸 1，快捷欄 1 到 6 格依序是三個技能與三種消耗品', () => {
    const game = createGame({ map: townMap, random: mulberry32(1), monsterKinds, items, skills, starterKit })

    game.dispatch({ type: 'create-character', name: '艾倫', points: { str: 6, dex: 2, con: 4, int: 0 } })

    const { inventory, hotbar } = game.snapshot()
    expect(inventory.pack.map(({ item, quantity }) => [item.id, quantity])).toEqual([['hp-potion', 2], ['mp-potion', 1], ['return-scroll', 1]])
    expect(hotbar.map(slot => (slot?.kind === 'skill' ? slot.skill.id : slot?.kind === 'item' ? slot.item.id : null))).toEqual([
      'flame-strike',
      'battle-fervor',
      'ash-ward',
      'hp-potion',
      'mp-potion',
      'return-scroll',
      null,
      null,
    ])
  })
})
