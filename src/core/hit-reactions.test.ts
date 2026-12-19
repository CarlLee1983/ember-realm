import { expect, it } from 'vitest'
import type { MonsterKind } from '../data/monsters'
import type { GameEvent } from './events'
import type { Game } from './game'
import { parseMap } from './map'
import { cast, createCompanionGame } from './test-companions'
import { bossKind, createGameWithInventory, monsterKind, noGear, wearing } from './test-support'

const attack = (event: GameEvent) => event.type === 'attack'

function arena(kind: MonsterKind = monsterKind({ behaviour: 'aggressive', maxHp: 500, range: 5, attackIntervalMs: 100 }), x = 3) {
  const spawn = { kind: 'wolf', at: { x, y: 1 } }
  const map = parseMap(['.............', '.............', '.............'], { x: 2, y: 1 }, kind.boss ? [] : [spawn], { bossSpawns: kind.boss ? [{ ...spawn, id: 'boss' }] : [] })
  const options = { monsterKinds: { wolf: kind }, random: () => 0.5, learned: ['quake', 'rush', 'firebolt', 'aegis', 'riposte'] }
  const inventory = { ...noGear, gold: 0, pack: [{ itemId: 'tonic', quantity: 1 }, { itemId: 'scroll', quantity: 1 }] }
  return createGameWithInventory(map, inventory, { ...options, hitReactions: true })
}

function hitPlayer(game: Game) {
  game.advance(110)
  const hit = game.drainEvents().find(attack)!
  expect(hit).toMatchObject({ hit: true, target: { kind: 'player' } })
  return hit
}

it('接觸才停步，受擊期間下的新移動指令會自動接著走；其他單位照常出手', () => {
  const game = arena()
  const hit = hitPlayer(game)
  expect(game.receiveImpact?.({ ...hit })).toBe(0)
  expect(game.receiveImpact?.(hit)).toBe(110)
  game.dispatch({ type: 'move', to: { x: 0, y: 1 } })
  game.advance(110)
  expect(game.snapshot().player.x).toBe(2)
  const second = game.drainEvents().find(attack)!
  expect(second).toMatchObject({ target: { kind: 'player' } })
  expect(game.receiveImpact?.(second)).toBe(0)
  game.advance(10)
  expect(game.snapshot().player.x).toBeLessThan(2)
  game.advance(220)
  expect(game.receiveImpact?.(hit)).toBe(0)
  expect(game.receiveImpact?.(second)).toBe(0)
  expect(game.receiveImpact?.(game.drainEvents().find(attack)!)).toBe(110)
})

it('重新鎖定後取消待放技能，恢復時自動普攻', () => {
  const game = arena()
  game.receiveImpact?.(hitPlayer(game))
  expect(cast(game, 'quake')).toEqual({ ok: true })
  game.dispatch({ type: 'attack', monsterId: 1 })
  game.advance(110)
  expect(game.drainEvents().filter(attack).some(event => event.attacker.kind === 'player')).toBe(false)
  game.advance(10)
  const events = game.drainEvents()
  expect(events.filter(attack).map(event => event.attacker.kind)).toEqual(['player'])
  expect(events.some(event => event.type === 'skill-used')).toBe(false)
})

it('受擊時保留最後一個攻擊技，無目標自身圓也只施放並扣費一次', () => {
  const game = arena()
  game.receiveImpact?.(hitPlayer(game))
  const mp = game.snapshot().character!.mp
  expect(cast(game, 'quake')).toEqual({ ok: true })
  expect(cast(game, 'quake')).toEqual({ ok: true })
  game.advance(110)
  expect(game.snapshot().character!.mp).toBe(mp)
  game.advance(20)
  expect(game.snapshot().character!.mp).toBe(mp - 6)
  expect(game.drainEvents().filter(event => event.type === 'skill-used')).toHaveLength(1)
})

it('怪物在法術接觸後才停步，解除後繼續追擊', () => {
  const game = arena(monsterKind({ maxHp: 100 }), 6)
  game.dispatch({ type: 'attack', monsterId: 1 })
  expect(cast(game, 'firebolt')).toEqual({ ok: true })
  const hit = game.drainEvents().find(attack)!
  game.dispatch({ type: 'move', to: { x: 2, y: 1 } })
  game.advance(50)
  const x = game.snapshot().monsters[0].x
  expect(x).toBeLessThan(6)
  expect(game.receiveImpact?.(hit)).toBe(110)
  game.advance(110)
  expect(game.snapshot().monsters[0].x).toBe(x)
  game.advance(10)
  expect(game.snapshot().monsters[0].x).toBeLessThan(x)
})

it('護盾全額吸收不硬直', () => {
  const game = arena()
  expect(cast(game, 'aegis')).toEqual({ ok: true })
  const hp = game.snapshot().character!.hp
  const hit = hitPlayer(game)
  expect(game.snapshot().character!.hp).toBe(hp)
  expect(game.receiveImpact?.(hit)).toBe(0)
})

it('反擊只讓首領硬直 80 毫秒，不延長出手間隔', () => {
  const game = arena(bossKind({}, { behaviour: 'aggressive', attackIntervalMs: 50, maxHp: 500 }))
  expect(cast(game, 'riposte')).toEqual({ ok: true })
  game.advance(60)
  const events = game.drainEvents()
  expect(game.receiveImpact?.(events.find(attack)!)).toBe(0)
  expect(game.receiveImpact?.(events.find(event => event.type === 'counter-struck')!)).toBe(80)
  game.advance(80)
  expect(game.drainEvents().some(attack)).toBe(false)
  game.advance(10)
  expect(game.drainEvents().some(attack)).toBe(true)
})

it('衝刺取代待放的技能，硬直結束時才位移與扣費', () => {
  const game = arena(undefined, 6)
  game.receiveImpact?.(hitPlayer(game))
  const mp = game.snapshot().character!.mp
  game.dispatch({ type: 'attack', monsterId: 1 })
  expect(cast(game, 'firebolt')).toEqual({ ok: true })
  expect(cast(game, 'rush')).toEqual({ ok: true })
  game.advance(110)
  expect(game.snapshot().player.x).toBe(2)
  expect(game.snapshot().character!.mp).toBe(mp)
  game.advance(10)
  expect(game.snapshot().player.x).toBe(5)
  expect(game.snapshot().character!.mp).toBe(mp - 1)
})

it('移動取消待放技能，喝藥和回城立即生效，舊接觸作廢', () => {
  const game = arena()
  game.receiveImpact?.(hitPlayer(game))
  expect(cast(game, 'quake')).toEqual({ ok: true })
  expect(game.dispatch({ type: 'move', to: { x: 0, y: 1 } })).toEqual({ ok: true })
  expect(game.dispatch({ type: 'use-item', itemId: 'tonic' })).toEqual({ ok: true })
  game.advance(120)
  const events = game.drainEvents()
  expect(events.some(event => event.type === 'skill-used')).toBe(false)
  expect(game.snapshot().player.x).toBeLessThan(2)
  expect(game.dispatch({ type: 'return-to-settlement' })).toEqual({ ok: true })
  game.advance(340)
  const late = events.find(attack)!
  expect(late.hit).toBe(true)
  expect(game.receiveImpact?.(late)).toBe(0)
})

it('擊殺與原編號重生後，延遲的舊擊中不能讓新怪硬直', () => {
  const game = arena(monsterKind({ maxHp: 30, respawnMs: 50 }), 6)
  game.dispatch({ type: 'attack', monsterId: 1 })
  cast(game, 'firebolt')
  cast(game, 'firebolt')
  game.advance(50)
  const events = game.drainEvents()
  expect(events.filter(event => event.type === 'killed')).toHaveLength(1)
  expect(game.snapshot().monsters[0]).toMatchObject({ id: 1, hp: 30 })
  expect(events.filter(attack).map(event => game.receiveImpact?.(event))).toEqual([0, 0])
})

it('已開始的範圍法術準時結算；同伴硬直不延後召喚到期', () => {
  const map = parseMap(['........', '........', '........'], { x: 0, y: 1 }, [{ kind: 'wolf', at: { x: 3, y: 1 } }])
  const skill = { name: '震波', description: '震波', mpCost: 0, cooldownMs: 0, castMs: 50, shape: { kind: 'self-circle', radius: 4, maxTargets: 3 }, effect: { kind: 'magic-damage', power: 10 } } as const
  const wolf = monsterKind({ behaviour: 'aggressive', range: 5, attackIntervalMs: 2890, maxHp: 500, spells: [{ skill, chance: 1, cooldownMs: 60_000 }] })
  const game = createCompanionGame(map, { monsterKinds: { wolf }, hitReactions: true, random: () => 0.5, learned: ['firebolt'] })
  cast(game, 'brief')
  game.advance(2900)
  expect(game.drainEvents().some(event => event.type === 'monster-spell-started')).toBe(true)
  game.dispatch({ type: 'attack', monsterId: 1 })
  cast(game, 'firebolt')
  expect(game.receiveImpact?.(game.drainEvents().find(attack)!)).toBe(110)
  game.advance(50)
  const hits = game.drainEvents().filter(attack)
  expect(hits.map(event => event.target.kind)).toEqual(['companion', 'player'])
  expect(hits.map(event => game.receiveImpact?.(event))).toEqual([110, 110])
  game.advance(50)
  expect(game.snapshot().companions).toHaveLength(0)
})

it('受擊硬直期間指定怪物放火矢，恢復後只施法一次，不建立普攻鎖定', () => {
  const game = arena()
  expect(game.receiveImpact?.(hitPlayer(game))).toBe(110)
  game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'firebolt' } })
  expect(game.dispatch({ type: 'use-hotbar', slot: 0, monsterId: 1 })).toEqual({ ok: true })
  expect(game.drainEvents()).toEqual([])
  game.advance(300)
  expect(game.drainEvents().filter(attack).filter(event => event.attacker.kind === 'player')).toMatchObject([
    { target: { kind: 'monster', id: 1 }, magic: true },
  ])
  expect(game.snapshot().player.target).toBeNull()
})

it('往火矢射程走的途中受擊改放震地，隨後仍會接近原目標普攻', () => {
  const game = arena(monsterKind({ behaviour: 'aggressive', range: 10, sightRange: 10, attackIntervalMs: 100, maxHp: 500 }), 11)
  game.dispatch({ type: 'attack', monsterId: 1 })
  expect(cast(game, 'firebolt')).toEqual({ ok: true })
  expect(game.receiveImpact?.(hitPlayer(game))).toBe(110)
  expect(game.snapshot().player.destination).toEqual({ x: 5, y: 1 })
  expect(cast(game, 'quake')).toEqual({ ok: true })
  game.advance(2200)
  const events = game.drainEvents()
  expect(events.filter(event => event.type === 'skill-used').map(event => event.skillId)).toEqual(['quake'])
  expect(game.snapshot().player).toMatchObject({ x: 10, target: 1 })
  expect(events.filter(attack).some(event => event.attacker.kind === 'player')).toBe(true)
})

it('攻擊、撿取或互動目標不存在時，保留硬直中的待放技能', () => {
  const game = arena()
  expect(game.receiveImpact?.(hitPlayer(game))).toBe(110)
  expect(cast(game, 'quake')).toEqual({ ok: true })
  expect(game.dispatch({ type: 'attack', monsterId: 999 })).toEqual({ ok: false, reason: 'monster-not-found' })
  expect(game.dispatch({ type: 'pick-up', groundItemId: 999 })).toEqual({ ok: false, reason: 'ground-item-not-found' })
  expect(game.dispatch({ type: 'interact', npcId: 'missing' })).toEqual({ ok: false, reason: 'npc-not-found' })
  game.advance(120)
  expect(game.drainEvents().filter(event => event.type === 'skill-used').map(event => event.skillId)).toEqual(['quake'])
})

it('硬直中卸下弓，恢復後改走到近戰距離，不會停在舊弓射程', () => {
  const map = parseMap(['.............'], { x: 2, y: 0 }, [{ kind: 'wolf', at: { x: 11, y: 0 } }])
  const wolf = monsterKind({ behaviour: 'aggressive', range: 10, sightRange: 10, attackIntervalMs: 100, maxHp: 500 })
  const inventory = { gold: 0, pack: [], ...wearing({ weapon: 'bow' }, { itemId: 'arrow', quantity: 10 }) }
  const game = createGameWithInventory(map, inventory, { monsterKinds: { wolf }, random: () => 0.5, hitReactions: true })
  game.dispatch({ type: 'attack', monsterId: 1 })
  expect(game.receiveImpact?.(hitPlayer(game))).toBe(110)
  expect(game.dispatch({ type: 'unequip', slot: 'weapon' })).toEqual({ ok: true })
  game.advance(2200)
  expect(game.snapshot().player).toMatchObject({ x: 10, target: 1 })
})

it('未開啟硬直時，切換到射程不同的火矢立即撤掉舊的近戰路徑，連按同一招保留新路徑', () => {
  const map = parseMap(['.............'], { x: 2, y: 0 }, [{ kind: 'wolf', at: { x: 11, y: 0 } }])
  const wolf = monsterKind({ maxHp: 500, attackIntervalMs: 60000 })
  const inventory = { gold: 0, pack: [], ...noGear }
  const game = createGameWithInventory(map, inventory, { monsterKinds: { wolf }, random: () => 0.5, learned: ['firebolt'] })
  game.dispatch({ type: 'attack', monsterId: 1 })
  game.advance(50)
  expect(game.snapshot().player.destination).toEqual({ x: 10, y: 0 })
  expect(cast(game, 'firebolt')).toEqual({ ok: true })
  expect(game.snapshot().player.destination).toBeNull()
  game.advance(50)
  expect(game.snapshot().player.destination).toEqual({ x: 5, y: 0 })
  expect(cast(game, 'firebolt')).toEqual({ ok: true })
  expect(game.snapshot().player.destination).toEqual({ x: 5, y: 0 })
})
