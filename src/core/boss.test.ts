import { describe, expect, it } from 'vitest'
import type { LootTable } from '../data/loot'
import { monsterRules } from '../data/monsters'
import { parseMap } from './map'
import { collect, collectUntil, createGameWithCharacter, monsterKind, scriptedRandom, type TestGameOptions } from './test-support'

/**
 * 首領（最小版本）：就是普通的怪物種類資料，加較長的重生間隔與標 boss 的掉寶表；
 * 戰鬥、經驗、掉寶、重生都和一般怪走同一條規則，這裡驗證那條規則套在首領資料上的結果（小型測試資料）。
 */

const boss = (loot: LootTable) => monsterKind({ name: '巢母', maxHp: 1, exp: 50, respawnMs: monsterRules.bossRespawnMs, loot })
/** 史詩條目機率 = 0.012 × 1.5 = 0.018；金幣保證。 */
const bossLoot: LootTable = { boss: true, entries: [{ itemId: 'crown', ratio: 1.5 }], gold: { min: 100, max: 100, chance: 1 } }
const arena = parseMap(['..........'], { x: 0, y: 0 }, [{ kind: 'boss', at: { x: 1, y: 0 } }])
const killed = (events: readonly { readonly type: string }[]) => events.some(event => event.type === 'killed')

function fightBoss(rolls: readonly number[], extra: TestGameOptions = {}) {
  const game = createGameWithCharacter(arena, { monsterKinds: { boss: boss(bossLoot) }, random: scriptedRandom(0.5, 0.5, ...rolls), ...extra })
  game.dispatch({ type: 'attack', monsterId: 1 })
  const events = collectUntil(game, killed)
  return { game, events }
}

describe('首領', () => {
  it('擊殺後在重生間隔內不在場，間隔一到在同一個生成點以滿 HP 回來並發出 monster-respawned', () => {
    const { game } = fightBoss([0.9, 0.5, 0.5])
    expect(game.snapshot().monsters).toEqual([])
    game.drainEvents()

    game.advance(monsterRules.bossRespawnMs - 10)
    expect(game.snapshot().monsters).toEqual([])
    expect(game.drainEvents().filter(event => event.type === 'monster-respawned')).toEqual([])

    game.advance(10)
    expect(game.snapshot().monsters).toEqual([{ id: 1, kind: 'boss', name: '巢母', behaviour: 'passive', tame: false, hp: 1, maxHp: 1, x: 1, y: 0, mode: 'idle', statuses: [] }])
    expect(game.drainEvents().filter(event => event.type === 'monster-respawned')).toEqual([{ type: 'monster-respawned', monsterId: 1 }])
  })

  it('重生間隔不隨倍率縮放：經驗、金幣、掉寶倍率拉到最大，仍然要等滿 8 分鐘', () => {
    const { game } = fightBoss([0.9, 0.5, 0.5], { rates: { exp: 50, gold: 50, drop: 50 } })
    game.drainEvents()

    game.advance(monsterRules.bossRespawnMs - 10)
    expect(game.snapshot().monsters).toEqual([])

    game.advance(10)
    expect(game.snapshot().monsters.map(monster => monster.id)).toEqual([1])
  })

  it('經驗、金幣與掉寶走和一般怪同一條結算：擊殺事件、經驗 50、保證金幣 100、亂數落在史詩機率內掉出史詩', () => {
    const { game, events } = fightBoss([0.017, 0.5, 0.5])

    expect(events.filter(event => event.type !== 'attack').map(event => event.type)).toEqual(['killed', 'exp-gained', 'loot-dropped', 'loot-dropped'])
    expect(events.find(event => event.type === 'exp-gained')).toMatchObject({ amount: 50 })
    expect(game.snapshot().groundItems.map(item => item.loot)).toEqual([
      { kind: 'item', itemId: 'crown', name: '王冠', rarity: 'epic', enhancement: 0, quantity: 1 },
      { kind: 'gold', amount: 100 },
    ])
  })

  it('史詩條目的亂數在機率之外時不掉史詩，金幣仍然保證', () => {
    const { game } = fightBoss([0.019, 0.5, 0.5])

    expect(game.snapshot().groundItems.map(item => item.loot)).toEqual([{ kind: 'gold', amount: 100 }])
    expect(collect(game, 1000).filter(event => event.type === 'loot-dropped')).toEqual([])
  })
})
