import { describe, expect, it } from 'vitest'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { townMap } from '../data/town-map'
import { createGame } from './game'
import { mulberry32 } from './random'
import { collectUntil } from './test-support'

describe('城鎮地圖資料', () => {
  it('城外有 5 隻灰燼甲蟲，生成點都在城外的可通行格', () => {
    const game = createGame({ map: townMap, random: mulberry32(1), monsterKinds, items })

    expect(game.snapshot().monsters.map(({ kind, name, hp, maxHp, mode }) => ({ kind, name, hp, maxHp, mode }))).toEqual(
      Array.from({ length: 5 }, () => ({ kind: 'ash-beetle', name: '灰燼甲蟲', hp: 30, maxHp: 30, mode: 'idle' })),
    )
    for (const monster of game.snapshot().monsters) {
      expect(monster.y).toBeGreaterThanOrEqual(20)
      expect(townMap.terrain[monster.y]?.[monster.x]).toBe('grass')
    }
  })

  it('甲蟲必掉灰燼甲殼與 2 到 6 枚金幣，掉寶表引用的道具都存在', () => {
    const game = createGame({ map: townMap, random: mulberry32(1), monsterKinds, items })
    game.dispatch({ type: 'create-character', name: '艾倫', points: { str: 6, dex: 2, con: 4, int: 0 } })
    game.dispatch({ type: 'attack', monsterId: 1 })

    const dropped = collectUntil(game, events => events.some(event => event.type === 'killed'), 60_000).flatMap(event => (event.type === 'loot-dropped' ? [event.loot] : []))

    expect(dropped).toContainEqual({ kind: 'item', itemId: 'ash-shell', name: '灰燼甲殼', rarity: 'common', quantity: 1 })
    const gold = dropped.find(loot => loot.kind === 'gold')
    expect(gold?.kind === 'gold' && gold.amount).toBeGreaterThanOrEqual(2)
    expect(gold?.kind === 'gold' && gold.amount).toBeLessThanOrEqual(6)
  })

  it('剛建角的劍士在城外打倒兩隻甲蟲就升到 2 級', () => {
    const game = createGame({ map: townMap, random: mulberry32(1), monsterKinds, items })
    game.dispatch({ type: 'create-character', name: '艾倫', points: { str: 6, dex: 2, con: 4, int: 0 } })

    for (const monsterId of [1, 2]) {
      game.dispatch({ type: 'attack', monsterId })
      collectUntil(game, events => events.some(event => event.type === 'killed'), 60_000)
    }

    expect(game.snapshot().character).toMatchObject({ level: 2, unspentPoints: 1 })
  })
})
