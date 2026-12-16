import { describe, expect, it } from 'vitest'
import { skills } from '../data/skills'
import { parseMap } from './map'
import { castOn, createAllyGame, firstCompanionHit } from './test-allies'
import { cast } from './test-companions'
import { collect, collectUntil, monsterKind, scriptedRandom } from './test-support'

const row = (length: number) => '.'.repeat(length)
const companionsOf = (game: ReturnType<typeof createAllyGame>) => game.snapshot().companions
const mpOf = (game: ReturnType<typeof createAllyGame>) => game.snapshot().character?.mp

describe('同伴強化（衍生數值 companionPowerPct）', () => {
  it('提高最大 HP：生成時以強化後的上限開場；強化到期後上限與目前 HP 一起夾回', () => {
    const game = createAllyGame(parseMap([row(8)], { x: 0, y: 0 }), { random: scriptedRandom(0.5) })
    castOn(game, 'empower')

    cast(game, 'conjure', 1)
    expect(companionsOf(game)[0]).toMatchObject({ hp: 60, maxHp: 60 })

    game.advance(3100)
    expect(companionsOf(game)[0]).toMatchObject({ hp: 40, maxHp: 40 })
  })

  it('強化中途提高：最大 HP 變高但不補血；降低時夾回', () => {
    const game = createAllyGame(parseMap([row(8)], { x: 0, y: 0 }), { random: scriptedRandom(0.5) })
    cast(game, 'conjure', 1)
    expect(companionsOf(game)[0]).toMatchObject({ hp: 40, maxHp: 40 })

    castOn(game, 'empower')
    game.advance(100)
    expect(companionsOf(game)[0]).toMatchObject({ hp: 40, maxHp: 60 })

    game.advance(3100)
    expect(companionsOf(game)[0]).toMatchObject({ hp: 40, maxHp: 40 })
  })

  it('提高同伴傷害：護衛攻擊 13，強化 +50% 後是 20（算進去，不寫進同伴實例）', () => {
    expect(firstCompanionHit(() => undefined)).toBe(13)
    expect(firstCompanionHit(game => castOn(game, 'empower', 'self', 6))).toBe(20)
  })

  it('強化與攻擊增益相加：+50% 加 +50% 是 +100%', () => {
    const hit = firstCompanionHit(game => {
      castOn(game, 'empower', 'self', 6)
      castOn(game, 'fervor', 1, 7)
    })

    expect(hit).toBe(26)
  })
})

describe('號令與喚歸', () => {
  const arena = () => {
    const dummy = monsterKind({ maxHp: 9000, attackIntervalMs: 600_000 })
    return createAllyGame(parseMap([row(16)], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 6, y: 0 } }]), { monsterKinds: { dummy }, random: scriptedRandom(0.5) })
  }

  it('沒有同伴被拒，不扣 MP、不進冷卻', () => {
    const game = arena()
    game.dispatch({ type: 'attack', monsterId: 1 })
    const before = mpOf(game)

    expect(castOn(game, 'warcry')).toEqual({ ok: false, reason: 'no-companions' })
    expect(castOn(game, 'regroup', undefined, 1)).toEqual({ ok: false, reason: 'no-companions' })

    expect(mpOf(game)).toBe(before)
  })

  it('號令沒有鎖定目標被拒，不扣 MP', () => {
    const game = arena()
    cast(game, 'conjure')
    const before = mpOf(game)

    expect(castOn(game, 'warcry')).toEqual({ ok: false, reason: 'no-target-in-range' })

    expect(mpOf(game)).toBe(before)
  })

  it('號令：全部同伴改為攻擊鎖定的目標並得到增益', () => {
    const game = arena()
    cast(game, 'legion')
    game.dispatch({ type: 'companion-command', companionId: 'all', order: { kind: 'hold' } })
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(castOn(game, 'warcry')).toEqual({ ok: true })

    expect(companionsOf(game).map(companion => [companion.mode, companion.target, companion.buffs])).toEqual([
      ['attack', 1, [{ skillId: 'warcry', name: '號令', remainingMs: 10_000 }]],
      ['attack', 1, [{ skillId: 'warcry', name: '號令', remainingMs: 10_000 }]],
      ['attack', 1, [{ skillId: 'warcry', name: '號令', remainingMs: 10_000 }]],
    ])
  })

  it('喚歸：遠處與待命的同伴立刻回到玩家旁邊', () => {
    const game = createAllyGame(parseMap([row(30)], { x: 0, y: 0 }), { random: scriptedRandom(0.5) })
    cast(game, 'conjure')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'hold' } })
    game.dispatch({ type: 'move', to: { x: 20, y: 0 } })
    collectUntil(game, () => game.snapshot().player.x === 20, 30_000)
    expect(companionsOf(game)[0]?.x).toBeLessThan(5)

    expect(castOn(game, 'regroup')).toEqual({ ok: true })

    expect(companionsOf(game)[0]?.x).toBe(19)
  })
})

describe('焰語者的友方法術（正式資料）', () => {
  const formal = { mend: skills.mend, 'ward-of-ash': skills['ward-of-ash'] }

  it('魔抗屏障可指定同伴：同伴得到增益，玩家沒有', () => {
    const game = createAllyGame(parseMap([row(8)], { x: 0, y: 0 }), { random: scriptedRandom(0.5), skills: formal, learned: ['mend', 'ward-of-ash'] })
    cast(game, 'legion')

    expect(castOn(game, 'ward-of-ash', 2)).toEqual({ ok: true })

    expect(companionsOf(game).map(companion => companion.buffs.map(buff => buff.skillId))).toEqual([[], ['ward-of-ash'], []])
    expect(game.snapshot().buffs).toEqual([])
  })

  it('癒光預設對象是同伴；指定不存在的同伴被拒，不扣 MP', () => {
    const game = createAllyGame(parseMap([row(8)], { x: 0, y: 0 }), { random: scriptedRandom(0.5), skills: formal, learned: ['mend'] })
    cast(game, 'conjure')
    const before = mpOf(game)

    expect(castOn(game, 'mend', 7)).toEqual({ ok: false, reason: 'companion-not-found' })
    expect(mpOf(game)).toBe(before)

    expect(castOn(game, 'mend')).toEqual({ ok: true })
    expect(mpOf(game)).toBe((before ?? 0) - 8)
  })
})

describe('可堆疊狀態', () => {
  const dummy = monsterKind({ maxHp: 9000, attackIntervalMs: 600_000 })
  const arena = () => createAllyGame(parseMap([row(8)], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 4, y: 0 } }]), { monsterKinds: { dummy }, random: scriptedRandom(0.5) })
  const statusesOf = (game: ReturnType<typeof arena>) => game.snapshot().monsters[0]?.statuses

  it('每次施放加一層到上限；強度是單層乘層數，時間每次刷新', () => {
    const game = arena()
    game.dispatch({ type: 'attack', monsterId: 1 })

    castOn(game, 'stackSlow')
    expect(statusesOf(game)).toEqual([{ kind: 'slow', strength: 10, stacks: 1, remainingMs: 4000 }])

    game.advance(1000)
    castOn(game, 'stackSlow')
    castOn(game, 'stackSlow')
    expect(statusesOf(game)).toEqual([{ kind: 'slow', strength: 30, stacks: 3, remainingMs: 4000 }])

    castOn(game, 'stackSlow')
    expect(statusesOf(game)).toEqual([{ kind: 'slow', strength: 30, stacks: 3, remainingMs: 4000 }])
  })
})

describe('速度通道', () => {
  const dummy = monsterKind({ maxHp: 90_000, attackIntervalMs: 600_000, defense: 0 })
  const attacksIn = (ms: number, prepare: (game: ReturnType<typeof createAllyGame>) => void) => {
    const game = createAllyGame(parseMap([row(6)], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }]), { monsterKinds: { dummy }, random: scriptedRandom(0.5) })
    prepare(game)
    game.dispatch({ type: 'attack', monsterId: 1 })
    return collect(game, ms).filter(event => event.type === 'attack' && event.attacker.kind === 'player').length
  }

  it('怪物減速 60 夾在 50%：出手間隔是兩倍，不是 2.5 倍', () => {
    const biter = monsterKind({ behaviour: 'aggressive', sightRange: 6, maxHp: 90_000, attack: 1, attackIntervalMs: 1000 })
    const biteCount = (slowed: boolean) => {
      const game = createAllyGame(parseMap([row(6)], { x: 0, y: 0 }, [{ kind: 'biter', at: { x: 1, y: 0 } }]), { monsterKinds: { biter }, random: scriptedRandom(0.5) })
      game.dispatch({ type: 'attack', monsterId: 1 })
      if (slowed) castOn(game, 'bog')
      return collect(game, 10_000).filter(event => event.type === 'attack' && event.attacker.kind === 'monster').length
    }

    const [normal, slowed] = [biteCount(false), biteCount(true)]
    expect(normal).toBe(9)
    expect(slowed).toBe(5)
  })

  it('出手速度加成加總後夾在 +100%：+150 與 +100 的次數相同，都比沒加成快', () => {
    const plain = attacksIn(10_000, () => undefined)
    const capped = attacksIn(10_000, game => castOn(game, 'haste100'))
    const over = attacksIn(10_000, game => castOn(game, 'haste150'))

    expect(capped).toBe(over)
    expect(capped).toBeGreaterThan(plain)
    expect(capped).toBe(plain * 2)
  })
})
