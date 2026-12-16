import { describe, expect, it } from 'vitest'
import type { MonsterKind } from '../data/monsters'
import { skills } from '../data/skills'
import type { GameEvent } from './events'
import type { Game } from './game'
import { parseMap } from './map'
import { castOn, createAllyGame } from './test-allies'
import { cast } from './test-companions'
import { bossKind, collect, collectUntil, monsterKind, scriptedRandom } from './test-support'

const row = (length: number) => '.'.repeat(length)
const hitsOnTargets = (events: readonly GameEvent[]) => events.flatMap(event => (event.type === 'attack' && event.attacker.kind === 'monster' ? [event.target] : []))
const statusesOf = (game: Game) => game.snapshot().monsters[0]?.statuses

/** 單排地圖：遠程怪（射程 6、每秒出手）站在 (4,0) 不用走近，玩家 (0,0)、弓衛生成在 (1,0)，弓衛比玩家更近。 */
const sniper = monsterKind({ maxHp: 5000, attackIntervalMs: 1000, range: 6 })
const duel = (kind: MonsterKind = sniper) => createAllyGame(parseMap([row(14)], { x: 0, y: 0 }, [{ kind: 'sniper', at: { x: 4, y: 0 } }]), { monsterKinds: { sniper: kind }, random: scriptedRandom(0.5) })

function engage(game: Game) {
  cast(game, 'bowman')
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  collectUntil(game, found => hitsOnTargets(found).length > 0)
}

describe('嘲諷與指定怪物目標', () => {
  it('嘲諷期間怪物只打玩家，不被更近的同伴搶走；時間到回到一般選取（同伴打到它又轉向同伴）', () => {
    const game = duel()
    cast(game, 'bowman')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
    const before = collectUntil(game, found => hitsOnTargets(found).length >= 2)
    expect(hitsOnTargets(before).slice(-2)).toEqual([{ kind: 'companion', id: 1 }, { kind: 'companion', id: 1 }])

    expect(castOn(game, 'taunt')).toEqual({ ok: true })
    expect(statusesOf(game)).toEqual([{ kind: 'taunt', strength: 0, stacks: 1, remainingMs: 2000 }])

    const ended = { type: 'status-ended', target: { kind: 'monster', id: 1 }, status: 'taunt' }
    const until = collectUntil(game, found => found.some(event => event.type === 'status-ended'))
    const during = until.slice(0, until.findIndex(event => event.type === 'status-ended'))
    expect(until).toContainEqual(ended)
    expect(hitsOnTargets(during)).toEqual([{ kind: 'player' }])

    const after = [...until.slice(until.findIndex(event => event.type === 'status-ended')), ...collect(game, 4000)]
    expect(hitsOnTargets(after).length).toBeGreaterThanOrEqual(2)
    expect(hitsOnTargets(after).every(target => target.kind === 'companion')).toBe(true)
  })

  it('閒置的怪物被拉動：開始追擊（被動怪也一樣）並打玩家', () => {
    const game = duel()
    expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'idle' })

    castOn(game, 'taunt')

    expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'aggro' })
    expect(hitsOnTargets(collectUntil(game, found => hitsOnTargets(found).length > 0))).toEqual([{ kind: 'player' }])
  })

  it('返回中的怪物不受影響：不掛狀態、不改模式、不取亂數', () => {
    const wolf = monsterKind({ maxHp: 500, attackIntervalMs: 1000 })
    const map = parseMap([row(20), row(20), row(20)], { x: 0, y: 1 }, [{ kind: 'wolf', at: { x: 6, y: 1 } }], { safeZone: [{ x: 12, y: 0, width: 8, height: 3 }] })
    const game = createAllyGame(map, { monsterKinds: { wolf }, random: scriptedRandom(0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, found => found.some(event => event.type === 'attack' && event.attacker.kind === 'monster'))
    game.dispatch({ type: 'move', to: { x: 18, y: 1 } })
    collectUntil(game, () => game.snapshot().monsters[0]?.mode === 'returning', 12_000)
    expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'returning' })
    game.drainEvents()

    castOn(game, 'taunt')

    expect(statusesOf(game)).toEqual([])
    expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'returning' })
    expect(game.drainEvents().some(event => event.type === 'status-applied')).toBe(false)
  })

  it('成功率走既有的狀態成功率：怪物資料的抗嘲諷修正拉低機率，亂數 0.5 時 50% 的成功率擋下', () => {
    const resistant = duel(monsterKind({ maxHp: 5000, range: 6, statusResist: { taunt: 50 } }))
    const plain = duel()

    castOn(resistant, 'taunt')
    castOn(plain, 'taunt')

    expect(statusesOf(resistant)).toEqual([])
    expect(statusesOf(plain)?.map(status => status.kind)).toEqual(['taunt'])
  })

  it('首領也吃嘲諷；是否抗嘲諷寫在怪物資料（statusImmune 含 taunt 的首領完全免疫、不取亂數）', () => {
    const edible = duel(bossKind({}, { range: 6, maxHp: 5000 }))
    const immune = duel(bossKind({ statusImmune: ['stun', 'bind', 'freeze', 'sleep', 'taunt'] }, { range: 6, maxHp: 5000 }))

    castOn(edible, 'taunt')
    castOn(immune, 'taunt')

    expect(statusesOf(edible)?.map(status => status.kind)).toEqual(['taunt'])
    expect(statusesOf(immune)).toEqual([])
  })

  it('同伴自己的狀態不受影響：嘲諷只改怪物的目標，同伴照常行動', () => {
    const game = duel()
    engage(game)
    castOn(game, 'taunt')

    const events = collect(game, 1500)

    expect(events.some(event => event.type === 'attack' && event.attacker.kind === 'companion')).toBe(true)
    expect(game.snapshot().companions).toHaveLength(1)
  })
})

describe('引火（守爐衛，正式資料）', () => {
  const drawFlame = skills['draw-flame']
  if (!drawFlame) throw new Error('缺少引火')

  it('以自己為中心半徑 3、最多 8 隻、持續 6 秒；技藝，被沉默仍放得出來（法術放不出來）', () => {
    const wolf = monsterKind({ maxHp: 500 })
    const game = createAllyGame(parseMap([row(10), row(10), row(10)], { x: 0, y: 1 }, [{ kind: 'wolf', at: { x: 3, y: 1 } }, { kind: 'wolf', at: { x: 4, y: 1 } }]), {
      monsterKinds: { wolf },
      random: scriptedRandom(0.5),
      skills: { 'draw-flame': { ...drawFlame, mpCost: 5 } },
      learned: ['draw-flame', 'gag', 'bolt'],
    })
    expect(castOn(game, 'gag')).toEqual({ ok: true })
    expect(castOn(game, 'bolt', undefined, 1)).toEqual({ ok: false, reason: 'silenced' })

    expect(castOn(game, 'draw-flame', undefined, 2)).toEqual({ ok: true })

    expect(game.snapshot().monsters.map(monster => monster.statuses)).toEqual([[{ kind: 'taunt', strength: 0, stacks: 1, remainingMs: 6000 }], []])
    expect(game.snapshot().monsters.map(monster => monster.mode)).toEqual(['aggro', 'idle'])
  })
})
