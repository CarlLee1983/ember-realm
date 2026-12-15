import { describe, expect, it } from 'vitest'
import type { HarmfulStatus } from '../data/status'
import type { Game } from './game'
import { bossKind, collectUntil, createGameWithCharacter, scriptedRandom, spellSkillIds, statusSkillIds, type TestGameOptions } from './test-support'
import { lairWorld } from './test-worlds'

/**
 * 首領專屬的戰鬥行為（見 GLOSSARY「首領」）：追擊範圍與回滿血、免疫無法行動類的狀態（吃減速、持續傷害與沉默）、看穿隱身；
 * 數值都來自怪物種類資料的 boss 欄位（世界見 test-worlds 的 lairWorld，首領在 (6, 0)、玩家出生在 (1, 0)）。
 */

/** 血厚、不還手的首領。 */
const dummyBoss = (traits: Parameters<typeof bossKind>[0] = {}, overrides: Parameters<typeof bossKind>[1] = {}) => bossKind(traits, { maxHp: 200, attackIntervalMs: 600_000, ...overrides })

function arena(boss = dummyBoss(), options: TestGameOptions = {}): Game {
  return createGameWithCharacter(lairWorld(), { monsterKinds: { boss }, random: scriptedRandom(0.5), learned: [...statusSkillIds, ...spellSkillIds], ...options })
}

/** 選定首領、用技能，再取消選定（不然 advance 時會連帶普攻）。 */
function cast(game: Game, skillId: string) {
  game.dispatch({ type: 'attack', monsterId: 1 })
  game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId } })
  const result = game.dispatch({ type: 'use-hotbar', slot: 0 })
  game.dispatch({ type: 'move', to: { x: 1, y: 0 } })
  return result
}

const statusKinds = (game: Game) => game.snapshot().monsters[0]?.statuses.map(status => status.kind)

describe('首領：免疫與抗性', () => {
  it('預設免疫暈眩、束縛、冰凍、睡眠：施放不掛上、不發狀態事件，也不取亂數（技能照樣出手）', () => {
    for (const skillId of ['stun', 'bind', 'freeze', 'sleep']) {
      const game = arena()
      expect(cast(game, skillId), skillId).toEqual({ ok: true })
      expect(statusKinds(game), skillId).toEqual([])
      expect(game.drainEvents().map(event => event.type), skillId).toEqual(['skill-used'])
    }
  })

  it('減速、持續傷害與沉默照吃：預設的免疫清單沒有它們', () => {
    const slowed = arena()
    cast(slowed, 'chill')
    expect(statusKinds(slowed)).toEqual(['slow'])

    const poisoned = arena()
    cast(poisoned, 'venom')
    expect(statusKinds(poisoned)).toEqual(['dot'])

    const silenced = arena()
    cast(silenced, 'hush')
    expect(statusKinds(silenced)).toEqual(['silence'])
  })

  it('免疫清單由首領欄位的資料決定：只列暈眩的首領會被催眠', () => {
    const immune = (statusImmune: readonly HarmfulStatus[]) => dummyBoss({ statusImmune })
    const asleep = arena(immune(['stun']))
    cast(asleep, 'sleep')
    expect(statusKinds(asleep)).toEqual(['sleep'])

    const stunned = arena(immune(['stun']))
    cast(stunned, 'stun')
    expect(statusKinds(stunned)).toEqual([])
  })
})

describe('首領：追擊範圍', () => {
  it('玩家逃出追擊範圍（資料裡的 leashRange）它就放棄、走回生成點並回滿血', () => {
    const game = arena(dummyBoss({ leashRange: 3 }, { moveSpeed: 6 }))
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, () => (game.snapshot().monsters[0]?.hp ?? 200) < 200)
    expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'aggro' })
    game.dispatch({ type: 'move', to: { x: 1, y: 0 } })

    const modes = new Set<string>()
    collectUntil(game, () => {
      const [boss] = game.snapshot().monsters
      if (boss) modes.add(boss.mode)
      return boss?.mode === 'idle' && modes.has('returning')
    })

    expect([...modes]).toEqual(['aggro', 'returning', 'idle'])
    expect(game.snapshot().monsters[0]).toMatchObject({ hp: 200, x: 6, y: 0, mode: 'idle' })
  })

  it('範圍內不放棄：追擊範圍夠大的首領一路追到玩家身邊', () => {
    const game = arena(dummyBoss({ leashRange: 50 }, { moveSpeed: 6 }))
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, () => (game.snapshot().monsters[0]?.hp ?? 200) < 200)
    game.dispatch({ type: 'move', to: { x: 1, y: 0 } })
    game.advance(6000)

    expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'aggro', x: 2 })
  })
})

describe('首領：看穿隱身', () => {
  const watcher = (seesThroughStealth: boolean) => dummyBoss({ seesThroughStealth }, { behaviour: 'aggressive', sightRange: 5 })

  it('玩家隱身後，看穿隱身的首領照樣鎖定距離 5 的玩家；沒有這個旗標的只認貼身', () => {
    const sees = arena(watcher(true))
    cast(sees, 'vanish')
    sees.advance(200)
    expect(sees.snapshot().monsters[0]?.mode).toBe('aggro')

    const blind = arena(watcher(false))
    cast(blind, 'vanish')
    blind.advance(200)
    expect(blind.snapshot().monsters[0]?.mode).toBe('idle')
  })
})
