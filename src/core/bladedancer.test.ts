import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { forms } from '../data/forms'
import { items } from '../data/items'
import { skills } from '../data/skills'
import { parseMap } from './map'
import { cast } from './test-companions'
import { createGameWithInventory, monsterKind, scriptedRandom, wearing, type TestGameOptions } from './test-support'

/**
 * 刃舞者（見 GLOSSARY「連擊層數」「烙痕」「覺醒」）用正式的職業、技能、道具與形態資料玩一遍：
 * 起手技能、連擊與烙痕累積、終幕舞引爆、舞燼覺醒，以及招牌書要到 28 級才學得會。
 */

const dummy = monsterKind({ maxHp: 90_000, attackIntervalMs: 600_000, defense: 2 })
const row = '.'.repeat(10)
const formal = { items, skills, classes, forms }
const points = { str: 5, dex: 4, con: 5, int: 0, spi: 0 }
const learnedByDefault = ['triple-edge', 'phantom-step', 'opening', 'blade-frenzy', 'ember-dance-awakening', 'finale']

/** 正式資料的刃舞者（16 力、14 敏、14 體），手持灰燼迴旋刃，站在 (0,0)，鎖定 (1,0) 的木樁；level 預設 41 讓所有技能都學得會。 */
function dancer(options: TestGameOptions = {}, extra: readonly string[] = []) {
  const map = parseMap([row, row], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }, { kind: 'dummy', at: { x: 0, y: 1 } }])
  const game = createGameWithInventory(map, { gold: 0, pack: [], ...wearing({ weapon: 'ash-whirlblade' }) }, { ...formal, classId: 'bladedancer', points, monsterKinds: { dummy }, random: scriptedRandom(0.5), character: { level: 41, hp: 400, mp: 400 }, learned: [...learnedByDefault, ...extra], ...options })
  game.dispatch({ type: 'attack', monsterId: 1 })
  game.drainEvents()
  return game
}

const statusOf = (game: ReturnType<typeof dancer>, kind: string) => game.snapshot().statuses.find(status => status.kind === kind)
const brandOf = (game: ReturnType<typeof dancer>) => game.snapshot().monsters[0]?.statuses.find(status => status.kind === 'brand')

describe('刃舞者（正式資料）', () => {
  it('起手技能迅刃加一層連擊與一層烙痕；連擊讓攻擊速度每層 +3', () => {
    const game = dancer()

    expect(cast(game, 'swift-cut')).toEqual({ ok: true })
    game.advance(2000)
    expect(cast(game, 'swift-cut', 1)).toEqual({ ok: true })

    expect(statusOf(game, 'combo')).toMatchObject({ stacks: 2, remainingMs: 4000 })
    expect(brandOf(game)).toMatchObject({ stacks: 2, strength: 10, remainingMs: 8000 })
    expect(game.snapshot().character?.derived.attackSpeed).toBe(106)
  })

  it('迴旋斬：整次施放一層連擊，圈內每隻怪各一層烙痕', () => {
    const game = dancer()

    cast(game, 'whirl-slash')

    expect(statusOf(game, 'combo')).toMatchObject({ stacks: 1 })
    expect(game.snapshot().monsters.map(monster => monster.statuses.find(status => status.kind === 'brand')?.stacks)).toEqual([1, 1])
  })

  it('三連刃一次加三層連擊與三層烙痕；連舞讓窗口多 2 秒、上限多 1 層', () => {
    const game = dancer({}, ['dance-flow'])

    cast(game, 'triple-edge')
    for (let round = 0; round < 3; round += 1) {
      game.advance(2000)
      cast(game, 'swift-cut', 1)
    }

    expect(statusOf(game, 'combo')).toMatchObject({ stacks: 6, remainingMs: 6000 })
    expect(brandOf(game)).toMatchObject({ stacks: 5 })
  })

  it('終幕舞：連擊不到 3 層被拒；夠了就引爆全部烙痕，連擊層數不變', () => {
    const game = dancer()
    cast(game, 'swift-cut')
    game.advance(2000)
    cast(game, 'swift-cut', 1)

    expect(cast(game, 'finale', 2)).toEqual({ ok: false, reason: 'combo-insufficient' })

    cast(game, 'triple-edge', 3)
    game.drainEvents()
    expect(cast(game, 'finale', 2)).toEqual({ ok: true })
    expect(brandOf(game)).toBeUndefined()
    expect(statusOf(game, 'combo')).toMatchObject({ stacks: 5 })
  })

  it('舞燼覺醒：進入 40 秒的舞燼形態，攻速 +25、移動速度 +15，職業技能照常可用；冷卻 4 分鐘', () => {
    const game = dancer()
    const before = game.snapshot().character?.derived

    expect(cast(game, 'ember-dance-awakening')).toEqual({ ok: true })

    expect(game.snapshot().form).toMatchObject({ id: 'ember-dance', name: '舞燼形', remainingMs: 40_000, skillRule: 'keep' })
    expect(game.snapshot().character?.derived).toMatchObject({ attackSpeed: 125, moveSpeed: 115, dodge: (before?.dodge ?? 0) + 10 })
    expect(cast(game, 'swift-cut', 1)).toEqual({ ok: true })
    expect(cast(game, 'ember-dance-awakening', 2)).toEqual({ ok: false, reason: 'on-cooldown' })
    game.advance(40_000)
    expect(game.snapshot().form).toBeNull()
  })

  it('舞燼覺醒的書 27 級讀不了、28 級學得會；終幕舞要 41 級', () => {
    const pack = [{ itemId: 'book-ember-dance-awakening', quantity: 1 }, { itemId: 'book-finale', quantity: 1 }]
    const at = (level: number) => createGameWithInventory(parseMap([row], { x: 0, y: 0 }), { gold: 0, pack, ...wearing({}) }, { ...formal, classId: 'bladedancer', points, character: { level } })
    const read = (game: ReturnType<typeof at>, itemId: string) => game.dispatch({ type: 'use-item', itemId })

    const low = at(27)
    expect(read(low, 'book-ember-dance-awakening')).toEqual({ ok: false, reason: 'level-too-low' })
    const mid = at(28)
    expect(read(mid, 'book-ember-dance-awakening')).toEqual({ ok: true })
    expect(read(mid, 'book-finale')).toEqual({ ok: false, reason: 'level-too-low' })
    expect(mid.snapshot().skills.map(skill => skill.id)).toContain('ember-dance-awakening')
    expect(read(at(41), 'book-finale')).toEqual({ ok: true })
  })
})
