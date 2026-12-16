import { describe, expect, it } from 'vitest'
import type { Game } from './game'
import { parseMap } from './map'
import { castOn, createAllyGame, firstCompanionHit } from './test-allies'
import { cast } from './test-companions'
import { collect, collectUntil, monsterKind, scriptedRandom } from './test-support'

const row = (length: number) => '.'.repeat(length)
const mpOf = (game: Game) => game.snapshot().character?.mp
const companionsOf = (game: Game) => game.snapshot().companions

/** 單排空地，玩家在最左；三隻護衛依序站在 (1,0)、(2,0)、(3,0)。 */
const line = () => {
  const game = createAllyGame(parseMap([row(12)], { x: 0, y: 0 }), { random: scriptedRandom(0.5) })
  cast(game, 'legion')
  game.drainEvents()
  return game
}

describe('友方單體技能：受益者目標', () => {
  it('沒有同伴就作用在自己', () => {
    const game = createAllyGame(parseMap([row(6)], { x: 0, y: 0 }), { random: scriptedRandom(0.5) })

    expect(castOn(game, 'shieldOne')).toEqual({ ok: true })

    expect(game.snapshot().statuses).toEqual([{ kind: 'shield', strength: 12, stacks: 1, remainingMs: 5000 }])
  })

  it('預設是血量比例最低的同伴，比例相同取編號小的；不是自己', () => {
    const game = line()

    castOn(game, 'shieldOne')

    expect(companionsOf(game).map(companion => companion.shield)).toEqual([12, 0, 0])
    expect(game.snapshot().statuses).toEqual([])
  })

  it('預設挑最需要治療的那一隻：受傷的同伴被補滿，其他不動', () => {
    const striker = monsterKind({ behaviour: 'aggressive', sightRange: 8, attack: 16, hit: 200, maxHp: 9000, attackIntervalMs: 1000 })
    const game = createAllyGame(parseMap([row(8)], { x: 0, y: 0 }, [{ kind: 'striker', at: { x: 5, y: 0 } }]), { monsterKinds: { striker }, random: scriptedRandom(0.5) })
    cast(game, 'legion')
    game.dispatch({ type: 'companion-command', companionId: 'all', order: { kind: 'attack', monsterId: 1 } })
    collectUntil(game, found => found.some(event => event.type === 'attack' && event.attacker.kind === 'monster'))
    const hurt = companionsOf(game).filter(companion => companion.hp < companion.maxHp)
    expect(hurt).toHaveLength(1)

    castOn(game, 'salve')

    expect(companionsOf(game).map(companion => companion.hp === companion.maxHp)).toEqual([true, true, true])
  })

  it('指定同伴編號只作用在那一隻；指定 self 只作用在自己', () => {
    const game = line()

    castOn(game, 'shieldOne', 3)
    expect(companionsOf(game).map(companion => companion.shield)).toEqual([0, 0, 12])
    expect(game.snapshot().statuses).toEqual([])

    castOn(game, 'fervor', 'self')
    expect(game.snapshot().buffs).toEqual([{ skillId: 'fervor', name: '鼓舞', remainingMs: 5000 }])
    expect(companionsOf(game).map(companion => companion.buffs)).toEqual([[], [], []])
  })

  it('指定不存在的同伴被拒，不扣 MP、不進冷卻', () => {
    const game = line()
    const before = mpOf(game)

    expect(castOn(game, 'shieldOne', 9)).toEqual({ ok: false, reason: 'companion-not-found' })

    expect(mpOf(game)).toBe(before)
    expect(companionsOf(game).map(companion => companion.shield)).toEqual([0, 0, 0])
  })
})

describe('友方範圍', () => {
  it('以自己為中心：玩家先算，同伴依到中心的距離再依編號，超過上限就截斷；不碰敵人', () => {
    const idle = monsterKind({ maxHp: 500, attackIntervalMs: 600_000 })
    const game = createAllyGame(parseMap([row(12)], { x: 0, y: 0 }, [{ kind: 'idle', at: { x: 4, y: 0 } }]), { monsterKinds: { idle }, random: scriptedRandom(0.5) })
    cast(game, 'legion')
    game.drainEvents()

    castOn(game, 'bastion')

    expect(game.snapshot().buffs.map(buff => buff.skillId)).toEqual(['bastion'])
    expect(companionsOf(game).map(companion => companion.buffs.map(buff => buff.skillId))).toEqual([['bastion'], ['bastion'], []])
    expect(game.snapshot().monsters[0]?.statuses).toEqual([])
  })

  it('玩家站在中心時最多 N 個含玩家本人：上限 2 只剩玩家加最近的同伴', () => {
    const game = line()

    castOn(game, 'bastionPair')

    expect(game.snapshot().buffs.map(buff => buff.skillId)).toEqual(['bastionPair'])
    expect(companionsOf(game).map(companion => companion.buffs.length)).toEqual([1, 0, 0])
  })

  it('範圍外的同伴不受影響；沒有同伴時只有自己', () => {
    const game = createAllyGame(parseMap([row(20)], { x: 0, y: 0 }), { random: scriptedRandom(0.5) })
    cast(game, 'conjure')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'hold' } })
    game.dispatch({ type: 'move', to: { x: 10, y: 0 } })
    collectUntil(game, () => game.snapshot().player.x === 10, 20_000)

    castOn(game, 'shieldRing')

    expect(game.snapshot().statuses.map(status => status.kind)).toEqual(['shield'])
    expect(companionsOf(game)[0]?.shield).toBe(0)
  })
})

describe('同伴吃增益與護盾', () => {
  it('增益到期自動移除；重施同一個技能只留一份、時間刷新', () => {
    const game = line()
    castOn(game, 'fervor', 1)
    expect(companionsOf(game)[0]?.buffs).toEqual([{ skillId: 'fervor', name: '鼓舞', remainingMs: 5000 }])

    game.advance(2000)
    castOn(game, 'fervor', 1)
    expect(companionsOf(game)[0]?.buffs).toEqual([{ skillId: 'fervor', name: '鼓舞', remainingMs: 5000 }])

    game.advance(5100)
    expect(companionsOf(game)[0]?.buffs).toEqual([])
  })

  it('攻擊增益讓同伴的傷害變高：護衛攻擊 13，鼓舞 +50% 後多出一半', () => {
    const plain = firstCompanionHit(() => undefined)
    const buffed = firstCompanionHit(game => {
      castOn(game, 'fervor', undefined, 6)
    })

    expect(plain).toBe(13)
    expect(buffed).toBe(20)
  })

  it('護盾先吸收傷害，到期發 status-ended 並移除', () => {
    const game = line()
    castOn(game, 'shieldOne', 2)
    expect(companionsOf(game)[1]?.shield).toBe(12)
    game.drainEvents()

    const events = collect(game, 5100)

    expect(events).toContainEqual({ type: 'status-ended', target: { kind: 'companion', id: 2 }, status: 'shield' })
    expect(companionsOf(game)[1]?.shield).toBe(0)
  })

})
