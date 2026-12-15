import { describe, expect, it } from 'vitest'
import { deathRules } from '../data/death'
import type { MonsterKind, OrdinaryMonsterKind } from '../data/monsters'
import { reputationRules } from '../data/reputation'
import type { GameEvent } from './events'
import type { Game } from './game'
import { parseMap, type NpcDef } from './map'
import { parseSave } from './save'
import { collect, collectUntil, createGameWithInventory, monsterKind, noGear, saveGear, scriptedRandom, testClasses, wearing, type TestGameOptions, bossKind } from './test-support'
import { gradedWorld } from './test-worlds'

const reputationEvents = (events: readonly GameEvent[]) => events.filter(event => event.type === 'reputation-changed')

/** 一擊就倒的靶：擊殺時加減 reputation 點聲望。 */
const target = (reputation: number, extra: Partial<OrdinaryMonsterKind> = {}) => monsterKind({ maxHp: 1, attackIntervalMs: 60_000, reputation, ...extra })
const near = parseMap(['............'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }, { kind: 'second', at: { x: 2, y: 0 } }])

function arena(options: TestGameOptions & { kinds?: Record<string, MonsterKind> } = {}): Game {
  const { kinds = { dummy: target(3), second: target(5) }, ...rest } = options
  return createGameWithInventory(near, { gold: 0, pack: [], ...noGear }, { monsterKinds: kinds, random: scriptedRandom(0.5), ...rest })
}

function kill(game: Game, monsterId: number): readonly GameEvent[] {
  game.dispatch({ type: 'attack', monsterId })
  return collectUntil(game, events => events.some(event => event.type === 'killed'))
}

const repOf = (game: Game) => game.snapshot().character?.reputation

describe('聲望：擊殺加減', () => {
  it('新角色是 0、平凡；擊殺依怪物資料加減，事件帶變化量、新數值、新級與是否跨級', () => {
    const game = arena()
    expect(game.snapshot().character).toMatchObject({ reputation: 0, reputationTier: 'neutral' })

    const events = kill(game, 1)

    expect(reputationEvents(events)).toEqual([{ type: 'reputation-changed', delta: 3, value: 3, tier: 'neutral', tierChanged: false }])
    expect(repOf(game)).toBe(3)
  })

  it('跨過上門檻（500）發事件帶 tierChanged；進入受敬重', () => {
    const game = arena({ character: { reputation: 499 } })

    const events = kill(game, 1)

    expect(reputationEvents(events)).toEqual([{ type: 'reputation-changed', delta: 3, value: 502, tier: 'respected', tierChanged: true }])
    expect(game.snapshot().character?.reputationTier).toBe('respected')
  })

  it('0 是平凡、-1 是惡名', () => {
    const game = arena({ kinds: { dummy: target(-1), second: target(1) }, character: { reputation: 1 } })

    expect(reputationEvents(kill(game, 1))).toEqual([{ type: 'reputation-changed', delta: -1, value: 0, tier: 'neutral', tierChanged: false }])
    expect(reputationEvents(kill(game, 2))).toEqual([{ type: 'reputation-changed', delta: 1, value: 1, tier: 'neutral', tierChanged: false }])
  })

  it('夾在上下限：到頂不再增加，數值不變時不發事件', () => {
    const rules = { ...reputationRules, limit: 10 }
    const game = arena({ reputationRules: rules, character: { reputation: 9 } })

    expect(reputationEvents(kill(game, 1))).toEqual([{ type: 'reputation-changed', delta: 1, value: 10, tier: 'neutral', tierChanged: false }])
    expect(reputationEvents(kill(game, 2))).toEqual([])
    expect(repOf(game)).toBe(10)
  })

  it('經驗、金幣、掉寶倍率都不影響聲望', () => {
    const game = arena({ rates: { exp: 50, gold: 50, drop: 50 } })

    kill(game, 1)

    expect(repOf(game)).toBe(3)
  })

  it('休閒模式照常加減聲望（休閒只管死亡懲罰）', () => {
    const game = arena()
    game.dispatch({ type: 'set-casual-mode', enabled: true })

    expect(reputationEvents(kill(game, 1))).toHaveLength(1)
    expect(repOf(game)).toBe(3)
  })

  it('持續傷害造成的擊殺同樣加減聲望', () => {
    const game = arena({ kinds: { dummy: target(3, { maxHp: 3 }), second: target(5) }, learned: ['venom'] })
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'venom' } })
    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
    game.dispatch({ type: 'move', to: { x: 0, y: 0 } })

    const events = collectUntil(game, found => found.some(event => event.type === 'killed'), 10_000)

    expect(reputationEvents(events)).toMatchObject([{ delta: 3, value: 3 }])
  })
})

describe('溫馴生物', () => {
  const gazelle = (): MonsterKind => monsterKind({ maxHp: 1, tame: true, reputation: -300, exp: 2, attackIntervalMs: 1000, attack: 50, loot: { entries: [], gold: { min: 3, max: 3, chance: 1 } } })

  it('擊殺大幅扣聲望，仍給少量經驗與金幣；受敬重連殺兩隻先掉到平凡再進惡名', () => {
    const game = arena({ kinds: { dummy: gazelle(), second: gazelle() }, character: { reputation: 550 } })

    const first = kill(game, 1)
    expect(reputationEvents(first)).toEqual([{ type: 'reputation-changed', delta: -300, value: 250, tier: 'neutral', tierChanged: true }])
    expect(first).toContainEqual({ type: 'exp-gained', amount: 2 })
    expect(first).toContainEqual(expect.objectContaining({ type: 'loot-dropped', loot: { kind: 'gold', amount: 3 } }))

    expect(reputationEvents(kill(game, 2))).toEqual([{ type: 'reputation-changed', delta: -300, value: -50, tier: 'infamous', tierChanged: true }])
  })

  it('不受倍率影響，被殺後依重生規則回來', () => {
    const game = arena({ kinds: { dummy: gazelle(), second: gazelle() }, rates: { exp: 50, gold: 50, drop: 50 } })

    kill(game, 1)

    expect(repOf(game)).toBe(-300)
    expect(collectUntil(game, found => found.some(event => event.type === 'monster-respawned'), 11_000)).toContainEqual({ type: 'monster-respawned', monsterId: 1 })
  })

  it('不主動攻擊：站在旁邊也不動手；快照標出它是溫馴生物', () => {
    const calm = monsterKind({ tame: true, reputation: -300, attack: 1000, sightRange: 5, attackIntervalMs: 500 })
    const game = arena({ kinds: { dummy: calm, second: calm } })

    const events = collect(game, 10_000)

    expect(events.some(event => event.type === 'attack')).toBe(false)
    expect(game.snapshot().monsters.map(monster => monster.tame)).toEqual([true, true])
  })

  describe('範圍技能', () => {
    const tame = monsterKind({ maxHp: 500, tame: true, reputation: -300, attackIntervalMs: 60_000 })
    const hostile = monsterKind({ maxHp: 500, attackIntervalMs: 60_000 })
    const world = parseMap(['............'], { x: 0, y: 0 }, [{ kind: 'hostile', at: { x: 3, y: 0 } }, { kind: 'tame', at: { x: 4, y: 0 } }, { kind: 'hostile', at: { x: 5, y: 0 } }])
    const blastAt = (monsterId: number) => {
      const game = createGameWithInventory(world, { gold: 0, pack: [], ...noGear }, { monsterKinds: { hostile, tame }, random: scriptedRandom(0.5), learned: ['blast'], character: { mp: 40 } })
      game.dispatch({ type: 'attack', monsterId })
      game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'blast' } })
      game.dispatch({ type: 'use-hotbar', slot: 0 })
      game.dispatch({ type: 'move', to: { x: 0, y: 0 } })
      return game.drainEvents().flatMap(event => (event.type === 'attack' && event.target.kind === 'monster' ? [event.target.id] : []))
    }

    it('以敵對怪物為中心：旁邊的溫馴生物不被波及，範圍內另一隻敵對怪物照常', () => {
      expect(blastAt(1)).toEqual([1, 3])
    })

    it('明確選中溫馴生物當目標：它照常受影響，範圍內其他沒被選中的敵對怪物照常，另一隻溫馴生物則否', () => {
      expect(blastAt(2).sort()).toEqual([1, 2, 3])
    })
  })
})

describe('聲望影響死亡掉裝機率', () => {
  const wolf = monsterKind({ behaviour: 'aggressive', sightRange: 5, attack: 1000, attackIntervalMs: 1000 })
  const arenaMap = parseMap(['..........'], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 5, y: 0 } }])
  const geared = { gold: 0, pack: [], ...wearing({ weapon: 'blade' }) }

  /** 掉裝的亂數是 chance：基準 5%，受敬重 2.5%、惡名 10%。 */
  const deathWith = (reputation: number, chance: number, options: TestGameOptions = {}) => {
    const game = createGameWithInventory(arenaMap, geared, { monsterKinds: { wolf }, random: scriptedRandom(0.5, 0.5, chance, 0), character: { level: 11, exp: 5000, reputation }, ...options })
    const events = collectUntil(game, found => found.some(event => event.type === 'player-died'))
    return events.find(event => event.type === 'player-died')
  }

  it('受敬重減半、平凡基準、惡名加倍：亂數落在邊界兩側', () => {
    expect(deathWith(600, 0.024)).toMatchObject({ dropped: { itemId: 'blade' } })
    expect(deathWith(600, 0.026)).toMatchObject({ dropped: null })
    expect(deathWith(0, 0.049)).toMatchObject({ dropped: { itemId: 'blade' } })
    expect(deathWith(0, 0.051)).toMatchObject({ dropped: null })
    expect(deathWith(-1, 0.099)).toMatchObject({ dropped: { itemId: 'blade' } })
    expect(deathWith(-1, 0.101)).toMatchObject({ dropped: null })
  })

  it('聲望不影響經驗損失', () => {
    expect([600, 0, -1].map(reputation => (deathWith(reputation, 0.9) as { expLost: number }).expLost)).toEqual([1397, 1397, 1397])
  })

  it('分級倍率與聲望倍率相乘後夾在 1：基準 0.3 × 危險區 2 × 惡名 2 仍是必掉', () => {
    const danger = gradedWorld(parseMap(['..........'], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 5, y: 0 } }]), 'danger')
    const game = createGameWithInventory(danger, geared, { monsterKinds: { wolf, boss: bossKind() }, random: scriptedRandom(0.5, 0.5, 0.999, 0), character: { level: 11, exp: 5000, reputation: -1 }, deathRules: { ...deathRules, gearDropChance: 0.3 } })
    const events = collectUntil(game, found => found.some(event => event.type === 'player-died'))
    expect(events.find(event => event.type === 'player-died')).toMatchObject({ dropped: { itemId: 'blade' } })
  })
})

describe('商人價格與守衛', () => {
  const merchant: NpcDef = { id: 'merchant', role: 'merchant', name: '商人', at: { x: 1, y: 0 }, stock: [{ itemId: 'sword', price: 10 }, { itemId: 'potion', price: 3 }] }
  const guard: NpcDef = { id: 'guard', role: 'guard', name: '守衛', at: { x: 3, y: 0 }, line: '平安', infamousLine: '我盯著你' }
  const storekeeper: NpcDef = { id: 'keeper', role: 'storekeeper', name: '管理員', at: { x: 5, y: 0 } }
  const town = parseMap(['..........', '..........'], { x: 0, y: 0 }, [], { npcs: [merchant, guard, storekeeper] })
  const shopper = (reputation: number) => createGameWithInventory(town, { gold: 1000, pack: [{ itemId: 'blade', quantity: 1 }], ...noGear }, { character: { reputation } })
  const price = (game: Game, id: string) => game.snapshot().npcs[0]?.stock.find(entry => entry.item.id === id)?.price
  const gold = (game: Game) => game.snapshot().inventory.gold

  it('購買價：受敬重 ×0.9、惡名 ×1.2，向上取整、至少 1；平凡不變', () => {
    expect([600, 0, -1].map(reputation => price(shopper(reputation), 'sword'))).toEqual([9, 10, 12])
    expect([600, 0, -1].map(reputation => price(shopper(reputation), 'potion'))).toEqual([3, 3, 4])
  })

  it('成交價與快照價目一致；惡名仍然可以買賣', () => {
    const game = shopper(-1)
    expect(game.dispatch({ type: 'buy', itemId: 'sword' })).toEqual({ ok: true })
    expect(gold(game)).toBe(988)
  })

  it('賣出價：基準價乘賣出比例後，受敬重 ×1.1、惡名 ×0.8，向下取整；強化階不影響', () => {
    const sold = (reputation: number) => {
      const game = shopper(reputation)
      game.dispatch({ type: 'sell', itemId: 'blade' })
      return gold(game) - 1000
    }
    expect([600, 0, -1].map(sold)).toEqual([49, 45, 36])
    expect(shopper(600).snapshot().npcs[0]?.sellFactor).toBe(1.1)
  })

  it('倉庫管理員不受聲望影響：惡名仍能存取', () => {
    const game = shopper(-1)
    game.dispatch({ type: 'move', to: { x: 4, y: 1 } })
    collectUntil(game, () => game.snapshot().player.x >= 4)
    expect(game.dispatch({ type: 'deposit', itemId: 'blade' })).toEqual({ ok: true })
  })

  it('守衛：惡名換一句話，平凡與受敬重相同；任何聲望下都不攻擊', () => {
    const line = (reputation: number) => shopper(reputation).snapshot().npcs.find(npc => npc.id === 'guard')?.line
    expect([line(600), line(0), line(-1)]).toEqual(['平安', '平安', '我盯著你'])
    const game = shopper(-5000)
    expect(collect(game, 10_000).some(event => event.type === 'attack')).toBe(false)
  })
})

describe('祭司贖罪', () => {
  const priest: NpcDef = { id: 'priest', role: 'priest', name: '祭司', at: { x: 1, y: 0 } }
  const temple = parseMap(['..........', '..........'], { x: 0, y: 0 }, [], { npcs: [priest] })
  const start = (reputation: number, gold: number, character: TestGameOptions['character'] = {}) => createGameWithInventory(temple, { gold, pack: [], ...noGear }, { character: { level: 3, reputation, ...character } })
  const offer = (game: Game) => game.snapshot().npcs[0]?.atone

  it('每步補 100 聲望，價格依最高等級查階梯表（3 級是 170）；發聲望事件與 save-due；不限次數', () => {
    const game = start(-250, 2000)
    expect(offer(game)).toEqual({ price: 170, step: 100, available: true })

    expect(game.dispatch({ type: 'atone' })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'reputation-changed', delta: 100, value: -150, tier: 'infamous', tierChanged: false }, { type: 'atoned', gold: 170, delta: 100, value: -150, tier: 'infamous' }, { type: 'save-due' }])
    expect(game.snapshot().inventory.gold).toBe(1830)
    game.dispatch({ type: 'atone' })
    game.dispatch({ type: 'atone' })
    expect(repOf(game)).toBe(50)
  })

  it('價格隨最高等級上升，不受聲望調整', () => {
    expect(offer(start(-250, 0, { level: 7, highestLevel: 7 }))?.price).toBe(430)
    expect(offer(start(300, 0, { level: 7, highestLevel: 7 }))?.price).toBe(430)
    expect(offer(start(300, 0, { level: 12, highestLevel: 12 }))?.price).toBe(1650)
  })

  it('最多補到平凡上緣：加完會超過只補到 500；已在上緣被拒且不扣金幣', () => {
    const game = start(450, 5000)
    game.dispatch({ type: 'atone' })
    expect(repOf(game)).toBe(500)
    expect(game.snapshot().character?.reputationTier).toBe('neutral')
    game.drainEvents()

    expect(offer(game)?.available).toBe(false)
    expect(game.dispatch({ type: 'atone' })).toEqual({ ok: false, reason: 'reputation-maxed' })
    expect(game.snapshot().inventory.gold).toBe(5000 - 170)
    expect(game.drainEvents()).toEqual([])
    expect(start(700, 5000).dispatch({ type: 'atone' })).toEqual({ ok: false, reason: 'reputation-maxed' })
  })

  it('金幣不足被拒、聲望不變；不在祭司旁邊被拒', () => {
    const poor = start(-250, 169)
    expect(poor.dispatch({ type: 'atone' })).toEqual({ ok: false, reason: 'insufficient-gold' })
    expect(repOf(poor)).toBe(-250)

    const far = start(-250, 5000)
    far.dispatch({ type: 'move', to: { x: 5, y: 1 } })
    collectUntil(far, () => far.snapshot().player.x >= 5)
    expect(far.dispatch({ type: 'atone' })).toEqual({ ok: false, reason: 'out-of-reach' })
  })
})

describe('聲望：存檔', () => {
  const savedAt = new Date('2026-12-14T00:00:00.000Z')

  it('存出再讀入：聲望原樣保留', () => {
    const game = arena({ character: { reputation: 321 } })
    const parsed = parseSave(JSON.parse(JSON.stringify(game.save(savedAt))), testClasses, saveGear)
    expect(parsed.ok && parsed.save.character.reputation).toBe(321)
  })

  it('聲望超出範圍或不是整數：整筆被拒', () => {
    const base = JSON.parse(JSON.stringify(arena().save(savedAt)))
    const withRep = (reputation: unknown) => parseSave({ ...base, character: { ...base.character, reputation } }, testClasses, saveGear).ok
    expect([withRep(32_767), withRep(-32_767), withRep(32_768), withRep(-32_768), withRep(1.5)]).toEqual([true, true, false, false, false])
  })
})
