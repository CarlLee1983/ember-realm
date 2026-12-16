import { describe, expect, it } from 'vitest'
import type { SkillDef } from '../data/skills'
import type { GameEvent } from './events'
import { parseMap, type NpcDef } from './map'
import { cast, createCompanionGame, testCompanionKinds, testHireEntries } from './test-companions'
import { collect, collectUntil, createTestGame, monsterKind, noGear, scriptedRandom, singleMapWorld, type TestGameOptions } from './test-support'

const row = (length: number) => '.'.repeat(length)
const recruiter: NpcDef = { id: 'recruiter', role: 'recruiter', name: '招募官', at: { x: 0, y: 0 }, offers: ['blade', 'bow', 'veteran'] }
const hall = (spawns: Parameters<typeof parseMap>[2] = [], npc: NpcDef = recruiter) => parseMap([row(14), row(14), row(14)], { x: 0, y: 1 }, spawns, { npcs: [npc] })
const purse = (gold = 500) => ({ gold, pack: [], ...noGear })
const gameOf = (gold = 500, options: TestGameOptions = {}, place = hall()) => createCompanionGame(place, options, purse(gold))
const hire = (game: ReturnType<typeof gameOf>, entryId: string) => game.dispatch({ type: 'hire', entryId })
const gold = (game: ReturnType<typeof gameOf>) => game.snapshot().inventory.gold
const typesOf = (events: readonly GameEvent[]) => events.map(event => event.type)

describe('雇用成交', () => {
  it('站在招募官旁付金幣：同伴出現、扣價格、事件依序為交易、同伴生成、存檔', () => {
    const game = gameOf()

    expect(hire(game, 'blade')).toEqual({ ok: true })

    const events = game.drainEvents()
    expect(typesOf(events)).toEqual(['hired', 'companion-spawned', 'save-due'])
    expect(events[0]).toEqual({ type: 'hired', entryId: 'blade', kind: 'sellsword', name: '傭劍', gold: 100, renewed: false })
    expect(gold(game)).toBe(400)
    expect(game.snapshot().companions).toHaveLength(1)
    expect(game.snapshot().companions[0]).toMatchObject({ id: 1, kind: 'sellsword', name: '傭劍', hireId: 'blade', hp: 40, maxHp: 40, mode: 'follow', pending: false, remainingMs: 60_000, slots: 1 })
    expect(game.snapshot().companionSlots).toEqual({ used: 1, total: 2 })
  })

  it('建角前拒絕 no-character', () => {
    const game = createTestGame(singleMapWorld(hall()), { companionKinds: testCompanionKinds, hireEntries: testHireEntries })

    expect(hire(game, 'blade')).toEqual({ ok: false, reason: 'no-character' })
  })
})

describe('雇用被拒：資源都不扣', () => {
  const refused = (game: ReturnType<typeof gameOf>, entryId: string, reason: string, expectedGold: number, heldCompanions = 0) => {
    game.drainEvents()
    expect(hire(game, entryId)).toEqual({ ok: false, reason })
    expect(gold(game)).toBe(expectedGold)
    expect(game.snapshot().companions).toHaveLength(heldCompanions)
    expect(game.drainEvents()).toEqual([])
  }

  it('不在招募官旁：out-of-reach', () => {
    const far = { ...recruiter, at: { x: 9, y: 1 } }

    refused(gameOf(500, {}, hall([], far)), 'blade', 'out-of-reach', 500)
  })

  it('招募官的名單沒有這個條目（或條目不存在）：not-for-sale', () => {
    const limited = { ...recruiter, offers: ['blade'] }
    const game = createCompanionGame(hall([], limited), { character: { level: 5 } }, purse())

    refused(game, 'veteran', 'not-for-sale', 500)
    refused(game, 'nobody', 'not-for-sale', 500)
  })

  it('金幣不足：insufficient-gold', () => {
    refused(gameOf(99), 'blade', 'insufficient-gold', 99)
  })

  it('等級不足：level-too-low', () => {
    refused(gameOf(500), 'veteran', 'level-too-low', 500)
  })

  it('名額不足：companion-slots-full，不擠掉舊的', () => {
    const game = gameOf()
    cast(game, 'titan')

    refused(game, 'blade', 'companion-slots-full', 500, 1)
  })

  it('已有不同種傭兵：other-mercenary，要先解散', () => {
    const game = gameOf()
    hire(game, 'blade')

    refused(game, 'bow', 'other-mercenary', 400, 1)
    expect(game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'dismiss' } })).toEqual({ ok: true })
    expect(hire(game, 'bow')).toEqual({ ok: true })
    expect(gold(game)).toBe(250)
  })
})

describe('續約', () => {
  const shockwave: SkillDef = { name: '震波', description: '震波', mpCost: 0, cooldownMs: 0, shape: { kind: 'self-circle', radius: 3, maxTargets: 3 }, effect: { kind: 'magic-damage', power: 10 } }
  const wave = monsterKind({ behaviour: 'aggressive', sightRange: 6, maxHp: 500, attackIntervalMs: 1000, spells: [{ skill: shockwave, chance: 1, cooldownMs: 60_000 }] })

  it('同種再雇用：剩餘時間重設為整份、HP 不回補、照價收費、不新增同伴', () => {
    const game = gameOf(500, { monsterKinds: { wave }, random: scriptedRandom(0.5) }, hall([{ kind: 'wave', at: { x: 3, y: 1 } }]))
    hire(game, 'blade')
    collectUntil(game, found => found.some(event => event.type === 'monster-spell'))
    expect(game.snapshot().companions[0]).toMatchObject({ hp: 30 })
    expect(game.snapshot().companions[0]?.remainingMs).toBeLessThan(60_000)
    game.drainEvents()

    expect(hire(game, 'blade')).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'hired', entryId: 'blade', kind: 'sellsword', name: '傭劍', gold: 100, renewed: true }, { type: 'save-due' }])
    expect(game.snapshot().companions).toHaveLength(1)
    expect(game.snapshot().companions[0]).toMatchObject({ id: 1, hp: 30, remainingMs: 60_000 })
    expect(gold(game)).toBe(300)
  })

  it('名額已滿也能續約（不多佔名額）', () => {
    const game = gameOf()
    hire(game, 'blade')
    cast(game, 'conjure')
    expect(game.snapshot().companionSlots).toEqual({ used: 2, total: 2 })
    game.advance(10_000)

    expect(hire(game, 'blade')).toEqual({ ok: true })

    expect(game.snapshot().companions.find(companion => companion.hireId === 'blade')?.remainingMs).toBe(60_000)
    expect(game.snapshot().companionSlots).toEqual({ used: 2, total: 2 })
  })

  it('最低等級只在雇用與續約當下檢查：降級後已雇用的傭兵照樣留著，但這時不能再續約', () => {
    const game = createCompanionGame(hall([{ kind: 'wolf', at: { x: 12, y: 1 } }]), { monsterKinds: { wolf: monsterKind({ behaviour: 'aggressive', sightRange: 12, attack: 1000, attackIntervalMs: 1000 }) }, random: scriptedRandom(0.5), hireEntries: { ...testHireEntries, veteran: { ...testHireEntries.veteran!, minLevel: 12 } }, character: { level: 12, exp: 0 } }, purse(2000))
    hire(game, 'veteran')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'hold' } })

    collectUntil(game, found => found.some(event => event.type === 'player-died'))

    expect(game.snapshot().character?.level).toBe(11)
    expect(game.snapshot().companions.map(companion => companion.hireId)).toEqual(['veteran'])
    expect(hire(game, 'veteran')).toEqual({ ok: false, reason: 'level-too-low' })
  })
})

describe('契約的結束', () => {
  it('解散不退費：發 companion-dismissed 與 save-due，名額釋出', () => {
    const game = gameOf()
    hire(game, 'blade')
    game.drainEvents()

    expect(game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'dismiss' } })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'companion-dismissed', companionId: 1, kind: 'sellsword', name: '傭劍', reason: 'command' }, { type: 'save-due' }])
    expect(gold(game)).toBe(400)
    expect(game.snapshot().companionSlots.used).toBe(0)
  })

  it('召喚物的解散不發存檔事件（不存檔的同伴）', () => {
    const game = gameOf()
    cast(game, 'conjure')
    game.drainEvents()

    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'dismiss' } })

    expect(typesOf(game.drainEvents())).toEqual(['companion-dismissed'])
  })

  it('到期不退費：契約只在推進時間時遞減，到點移除並發 companion-expired 與 save-due', () => {
    const game = gameOf()
    hire(game, 'blade')
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'hold' } })
    game.snapshot()
    expect(game.snapshot().companions[0]?.remainingMs).toBe(60_000)

    game.advance(1000)
    expect(game.snapshot().companions[0]?.remainingMs).toBe(59_000)
    game.drainEvents()
    const events = collect(game, 59_000)

    expect(events).toContainEqual({ type: 'companion-expired', companionId: 1, kind: 'sellsword', name: '傭劍' })
    expect(typesOf(events)).toContain('save-due')
    expect(game.snapshot().companions).toEqual([])
    expect(gold(game)).toBe(400)
  })

  const smash: SkillDef = { name: '重擊', description: '重擊', mpCost: 0, cooldownMs: 0, shape: { kind: 'self-circle', radius: 3, maxTargets: 3 }, effect: { kind: 'magic-damage', power: 45 } }
  const brute = monsterKind({ behaviour: 'aggressive', sightRange: 6, maxHp: 500, attackIntervalMs: 1000, spells: [{ skill: smash, chance: 1, cooldownMs: 60_000 }] })

  it('傭兵死亡契約即結束：不退費、沒有復活，之後可以另雇', () => {
    const game = gameOf(500, { monsterKinds: { brute }, random: scriptedRandom(0.5) }, hall([{ kind: 'brute', at: { x: 3, y: 1 } }]))
    hire(game, 'blade')
    game.drainEvents()

    const events = collectUntil(game, found => found.some(event => event.type === 'companion-died'))

    expect(events).toContainEqual({ type: 'companion-died', companionId: 1, kind: 'sellsword', name: '傭劍' })
    expect(typesOf(events)).toContain('save-due')
    expect(game.snapshot().companions).toEqual([])
    expect(gold(game)).toBe(400)
    expect(hire(game, 'bow')).toEqual({ ok: true })
    expect(gold(game)).toBe(250)
  })

  const wolf = monsterKind({ behaviour: 'aggressive', sightRange: 12, attack: 1000, attackIntervalMs: 1000 })

  it('玩家死亡：傭兵留下（沒有解散事件），跟著玩家在重生點出現', () => {
    const game = createCompanionGame(hall([{ kind: 'wolf', at: { x: 12, y: 1 } }]), { monsterKinds: { wolf }, random: scriptedRandom(0.5), character: { level: 1, exp: 0 } }, purse())
    hire(game, 'blade')
    game.dispatch({ type: 'companion-command', companionId: 'all', order: { kind: 'hold' } })
    game.drainEvents()

    const events = collectUntil(game, found => found.some(event => event.type === 'player-died'))

    expect(typesOf(events)).not.toContain('companion-dismissed')
    expect(game.snapshot().companions.map(({ hireId, pending, hp }) => ({ hireId, pending, hp }))).toEqual([{ hireId: 'blade', pending: false, hp: 40 }])
    expect(game.snapshot().player).toMatchObject({ x: 0, y: 1 })
  })
})

describe('價格', () => {
  it('聲望調整和商人同一套：惡名貴兩成、受敬重便宜一成，快照與扣款一致', () => {
    const infamous = createCompanionGame(hall(), { character: { reputation: -50 } }, purse())
    const respected = createCompanionGame(hall(), { character: { reputation: 600 } }, purse())

    expect(infamous.snapshot().npcs[0]?.hires.map(offer => offer.price)).toEqual([120, 180, 480])
    expect(respected.snapshot().npcs[0]?.hires.map(offer => offer.price)).toEqual([90, 135, 360])
    hire(infamous, 'blade')
    hire(respected, 'blade')
    expect(gold(infamous)).toBe(380)
    expect(gold(respected)).toBe(410)
  })

  it('金幣倍率只放大收入：價格與契約時限不變', () => {
    const game = gameOf(500, { rates: { exp: 5, gold: 10, drop: 5 } })

    hire(game, 'blade')

    expect(gold(game)).toBe(400)
    expect(game.snapshot().companions[0]?.remainingMs).toBe(60_000)
    expect(game.snapshot().npcs[0]?.hires[0]).toMatchObject({ price: 100, durationMs: 60_000 })
  })

  it('休閒模式不改規則', () => {
    const game = gameOf()
    game.dispatch({ type: 'set-casual-mode', enabled: true })

    hire(game, 'blade')

    expect(gold(game)).toBe(400)
    expect(game.snapshot().companions[0]?.remainingMs).toBe(60_000)
  })
})

describe('招募官視窗的資料', () => {
  it('每個條目帶名稱、定位、射程、最低等級、價格、時限、佔格與不可雇的原因', () => {
    const game = gameOf(120)

    expect(game.snapshot().npcs[0]?.hires).toEqual([
      { id: 'blade', name: '傭劍', stance: 'melee', range: 1, minLevel: 1, price: 100, durationMs: 60_000, slots: 1, renewal: false, blocked: null },
      { id: 'bow', name: '傭弓', stance: 'ranged', range: 4, minLevel: 1, price: 150, durationMs: 90_000, slots: 1, renewal: false, blocked: 'insufficient-gold' },
      { id: 'veteran', name: '老兵', stance: 'melee', range: 1, minLevel: 5, price: 400, durationMs: 120_000, slots: 1, renewal: false, blocked: 'level-too-low' },
    ])
  })

  it('已雇用的條目標示續約；其他條目因為已有傭兵而不可雇（等級不足優先）', () => {
    const game = gameOf()
    hire(game, 'blade')

    expect(game.snapshot().npcs[0]?.hires.map(({ id, renewal, blocked }) => ({ id, renewal, blocked }))).toEqual([
      { id: 'blade', renewal: true, blocked: null },
      { id: 'bow', renewal: false, blocked: 'other-mercenary' },
      { id: 'veteran', renewal: false, blocked: 'level-too-low' },
    ])
  })

  it('不是招募官的 NPC 沒有雇用清單', () => {
    const merchant: NpcDef = { id: 'shop', role: 'merchant', name: '商人', at: { x: 0, y: 0 }, stock: [] }

    expect(gameOf(500, {}, hall([], merchant)).snapshot().npcs[0]?.hires).toEqual([])
  })
})

describe('資料檢查', () => {
  const entry = testHireEntries.blade!
  const build = (hireEntries: TestGameOptions['hireEntries'], place = hall([], { ...recruiter, offers: [] })) => () => createCompanionGame(place, { hireEntries })

  it('條目引用的同伴種類要存在', () => {
    expect(build({ blade: { ...entry, kind: 'ghost' } })).toThrow('雇用條目引用了未知的同伴種類：blade → ghost')
  })

  it('條目與同伴種類一對一', () => {
    expect(build({ blade: entry, twin: entry })).toThrow('兩個雇用條目引用了同一個同伴種類：sellsword')
  })

  it('玩家死亡時傭兵要保留', () => {
    expect(build({ blade: { ...entry, kind: 'guard' } })).toThrow('雇用條目的同伴種類玩家死亡時要保留：blade')
  })

  it('近戰條目的射程是 1，遠程條目的射程大於 1', () => {
    expect(build({ blade: { ...entry, stance: 'ranged' } })).toThrow('雇用條目的定位與同伴射程不符：blade')
    expect(build({ bow: { ...testHireEntries.bow!, stance: 'melee' } })).toThrow('雇用條目的定位與同伴射程不符：bow')
  })

  it('價格、時限、最低等級、階級要是正整數', () => {
    expect(build({ blade: { ...entry, price: 0 } })).toThrow('雇用條目的價格、時限、最低等級與階級要是正整數：blade')
  })

  it('招募官的名單引用的條目要存在', () => {
    expect(build(testHireEntries, hall([], { ...recruiter, offers: ['blade', 'ghost'] }))).toThrow('招募官 recruiter 的名單引用了不存在的雇用條目：ghost')
  })
})
