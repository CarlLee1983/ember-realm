import { describe, expect, it } from 'vitest'
import type { LootTable } from '../data/loot'
import { bossKind, collect, collectUntil, createGameWithCharacter, monsterKind, scriptedRandom, type TestGameOptions } from './test-support'
import { lairWorld } from './test-worlds'

/**
 * 首領（見 GLOSSARY「首領」「首領生成點」）：怪物種類資料的 boss 欄位加地圖的首領生成點，
 * 戰鬥、經驗、金幣、掉寶走和一般怪同一條結算，擊殺後的重生是遊戲時鐘上的時間點；用小型測試資料驗證（世界見 test-worlds 的 lairWorld）。
 * 重生計時跨換圖與存檔見 boss-timer.test.ts，追擊範圍、免疫與看穿隱身見 boss-traits.test.ts。
 */

const RESPAWN_MS = 480_000
/** 史詩條目機率 = 0.012 × 1.5 = 0.018；金幣保證。 */
const bossLoot: LootTable = { boss: true, entries: [{ itemId: 'crown', ratio: 1.5 }], gold: { min: 100, max: 100, chance: 1 } }
/** 一擊就倒的首領：經驗 50、掉寶見 bossLoot。 */
const lair = () => bossKind({ respawnMs: RESPAWN_MS }, { name: '巢母', maxHp: 1, exp: 50, loot: bossLoot })
const killed = (events: readonly { readonly type: string }[]) => events.some(event => event.type === 'killed')
const typesOf = (events: readonly { readonly type: string }[], type: string) => events.filter(event => event.type === type)

function fightBoss(rolls: readonly number[], extra: TestGameOptions = {}) {
  const game = createGameWithCharacter(lairWorld(), { monsterKinds: { boss: lair() }, random: scriptedRandom(0.5, 0.5, ...rolls), ...extra })
  game.dispatch({ type: 'attack', monsterId: 1 })
  const events = collectUntil(game, killed)
  return { game, events }
}

describe('首領', () => {
  it('首領生成點的首領進場就在場：帶首領旗標、編號接在一般生成點之後，快照的首領清單列為可出現', () => {
    const game = createGameWithCharacter(lairWorld(), { monsterKinds: { boss: lair() } })
    expect(game.snapshot().monsters).toEqual([{ id: 1, kind: 'boss', name: '巢母', behaviour: 'passive', boss: true, tame: false, hp: 1, maxHp: 1, x: 6, y: 0, mode: 'idle', statuses: [], casting: null }])
    expect(game.snapshot().bosses).toEqual([{ id: 'lair-1', kind: 'boss', name: '巢母', mapId: 'lair', state: 'available', remainingMs: 0 }])
  })

  it('一般生成點在前、首領接在後面依序編號', () => {
    const world = lairWorld({ lair: [{ kind: 'rat', at: { x: 3, y: 0 } }] })
    const game = createGameWithCharacter(world, { monsterKinds: { boss: lair(), rat: monsterKind({ name: '鼠' }) } })
    expect(game.snapshot().monsters.map(monster => [monster.id, monster.kind, monster.boss])).toEqual([[1, 'rat', false], [2, 'boss', true]])
  })

  it('擊殺後在重生間隔內不在場，間隔一到在同一個生成點以滿 HP 回來並發出 monster-respawned', () => {
    const { game } = fightBoss([0.9, 0.5, 0.5])
    expect(game.snapshot().monsters).toEqual([])
    game.drainEvents()

    game.advance(RESPAWN_MS - 10)
    expect(game.snapshot().monsters).toEqual([])
    expect(typesOf(game.drainEvents(), 'monster-respawned')).toEqual([])

    game.advance(10)
    expect(game.snapshot().monsters.map(monster => ({ id: monster.id, hp: monster.hp, x: monster.x, y: monster.y }))).toEqual([{ id: 1, hp: 1, x: 6, y: 0 }])
    expect(typesOf(game.drainEvents(), 'monster-respawned')).toEqual([{ type: 'monster-respawned', monsterId: 1 }])
  })

  it('重生間隔不隨倍率縮放：經驗、金幣、掉寶倍率拉到最大，仍然要等滿間隔', () => {
    const { game } = fightBoss([0.9, 0.5, 0.5], { rates: { exp: 50, gold: 50, drop: 50 } })
    game.drainEvents()

    game.advance(RESPAWN_MS - 10)
    expect(game.snapshot().monsters).toEqual([])

    game.advance(10)
    expect(game.snapshot().monsters.map(monster => monster.id)).toEqual([1])
  })

  it('擊殺依序發出 killed、boss-killed（怪物 id、種類、生成點 id、間隔）與 save-due；快照的首領清單進入計時中並倒數', () => {
    const { game, events } = fightBoss([0.9, 0.5, 0.5])
    expect(events.filter(event => ['killed', 'boss-killed', 'save-due'].includes(event.type))).toEqual([
      { type: 'killed', monsterId: 1 },
      { type: 'boss-killed', monsterId: 1, kind: 'boss', spawnId: 'lair-1', respawnMs: RESPAWN_MS },
      { type: 'save-due' },
    ])
    expect(game.snapshot().bosses).toEqual([{ id: 'lair-1', kind: 'boss', name: '巢母', mapId: 'lair', state: 'respawning', remainingMs: RESPAWN_MS }])
    game.advance(10_000)
    expect(game.snapshot().bosses[0]).toMatchObject({ state: 'respawning', remainingMs: RESPAWN_MS - 10_000 })
  })

  it('經驗、金幣與掉寶走和一般怪同一條結算：經驗 50、保證金幣 100、亂數落在史詩機率內掉出史詩', () => {
    const { game, events } = fightBoss([0.017, 0.5, 0.5])

    expect(events.filter(event => !['attack', 'boss-killed', 'save-due'].includes(event.type)).map(event => event.type)).toEqual(['killed', 'exp-gained', 'loot-dropped', 'loot-dropped'])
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
