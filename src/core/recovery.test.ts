import { describe, expect, it } from 'vitest'
import { deathRules, type DeathRules } from '../data/death'
import { createGame, type Game } from './game'
import type { GameEvent } from './events'
import { parseMap } from './map'
import { mulberry32 } from './random'
import { parseSave } from './save'
import { collect, collectUntil, createGameWithInventory, gearData, monsterKind, noGear, saveGear, scriptedRandom, singleMapWorld, testClasses, testItems, testSkills, type TestGameOptions } from './test-support'

/** 一擊必殺的主動怪，守在遠端；玩家走到 (5, 1) 就被打死，之後在左側的安全區重生。 */
const wolf = monsterKind({ behaviour: 'aggressive', sightRange: 5, attack: 1000, attackIntervalMs: 1000 })
const priest = { id: 'priest', role: 'priest', name: '祭司', at: { x: 1, y: 0 } } as const
const rows = ['..........', '..........', '..........']
const arena = parseMap(rows, { x: 0, y: 1 }, [{ kind: 'wolf', at: { x: 9, y: 1 } }], { safeZone: [{ x: 0, y: 0, width: 2, height: 3 }], npcs: [priest] })

/** 單價 0.5：11 級損失 1,397 點經驗，價格 699 金幣；期限 10 分鐘，最多 3 筆。 */
const rules: DeathRules = { ...deathRules, recovery: { maxRecords: 3, durationMs: 600_000, pricePerExp: [{ fromLevel: 1, price: 0.5 }] } }

const died = (events: readonly GameEvent[]) => events.some(event => event.type === 'player-died')
const deathOf = (events: readonly GameEvent[]) => events.find(event => event.type === 'player-died')

function start(gold: number, options: TestGameOptions = {}): Game {
  return createGameWithInventory(arena, { gold, pack: [], ...noGear }, { monsterKinds: { wolf }, random: scriptedRandom(0.5), character: { level: 11, exp: 13_000 }, deathRules: rules, ...options })
}

function dieOnce(game: Game): readonly GameEvent[] {
  game.dispatch({ type: 'move', to: { x: 5, y: 1 } })
  return collectUntil(game, died)
}

const recordsOf = (game: Game) => game.snapshot().character?.recoveryRecords

describe('復原紀錄：產生', () => {
  it('實際損失經驗就留一筆紀錄：損失量、死亡時等級、當下算好的價格與期限', () => {
    const game = start(0)

    const events = dieOnce(game)

    expect(deathOf(events)).toMatchObject({ expLost: 1397, recordId: 1 })
    expect(recordsOf(game)).toEqual([{ id: 1, expLost: 1397, level: 11, price: 699, remainingMs: 600_000 }])
  })

  it('沒有損失經驗（豁免等級）就不留紀錄', () => {
    const game = start(0, { character: { level: 10, exp: 100 } })

    expect(deathOf(dieOnce(game))).toMatchObject({ expLost: 0, recordId: null })
    expect(recordsOf(game)).toEqual([])
  })

  it('休閒模式的損失同樣留紀錄、同樣計價', () => {
    const game = start(0)
    game.dispatch({ type: 'set-casual-mode', enabled: true })

    dieOnce(game)

    expect(recordsOf(game)).toMatchObject([{ id: 1, expLost: 1397, price: 699 }])
  })

  it('最多 3 筆：第 4 筆進來時最舊的被丟掉，編號不重複使用', () => {
    const game = start(0)

    for (let times = 0; times < 4; times++) dieOnce(game)

    expect(recordsOf(game)?.map(record => record.id)).toEqual([2, 3, 4])
  })

  it('期限以遊戲時間遞減，到期移除並發出過期事件；期限前一刻還在', () => {
    const game = start(0)
    dieOnce(game)
    game.drainEvents()

    game.advance(300_000)
    expect(recordsOf(game)).toMatchObject([{ id: 1, remainingMs: 300_000 }])

    game.advance(299_900)
    expect(recordsOf(game)?.length).toBe(1)
    const events = collect(game, 1_000)

    expect(events).toContainEqual({ type: 'recovery-expired', recordId: 1 })
    expect(recordsOf(game)).toEqual([])
  })
})

describe('祭司復原經驗', () => {
  it('成立：扣金幣、加回經驗、刪掉那筆紀錄，發出復原事件與 save-due', () => {
    const game = start(1000)
    dieOnce(game)
    game.drainEvents()

    expect(game.dispatch({ type: 'restore-experience', recordId: 1 })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'experience-restored', recordId: 1, exp: 1397, gold: 699, levelBefore: 11, levelAfter: 11 }, { type: 'save-due' }])
    expect(game.snapshot().character).toMatchObject({ level: 11, exp: 13_000, recoveryRecords: [] })
    expect(game.snapshot().inventory.gold).toBe(301)
  })

  it('任意挑一筆、不必按順序：挑中間那筆，其餘保留', () => {
    const game = start(1000)
    for (let times = 0; times < 3; times++) dieOnce(game)

    expect(game.dispatch({ type: 'restore-experience', recordId: 2 })).toEqual({ ok: true })

    expect(recordsOf(game)?.map(record => record.id)).toEqual([1, 3])
    expect(game.snapshot().character?.exp).toBe(13_000 - 3 * 1397 + 1397)
  })

  it('金幣不足被拒：不扣金幣、不改狀態、不發事件', () => {
    const game = start(698)
    dieOnce(game)
    game.drainEvents()

    expect(game.dispatch({ type: 'restore-experience', recordId: 1 })).toEqual({ ok: false, reason: 'insufficient-gold' })

    expect(game.drainEvents()).toEqual([])
    expect(game.snapshot().inventory.gold).toBe(698)
    expect(recordsOf(game)?.length).toBe(1)
  })

  it('不在祭司旁邊被拒；紀錄不存在或已用掉也被拒且不扣金幣', () => {
    const game = start(2000)
    dieOnce(game)
    game.dispatch({ type: 'move', to: { x: 4, y: 1 } })
    collectUntil(game, () => game.snapshot().player.x >= 4)
    expect(game.dispatch({ type: 'restore-experience', recordId: 1 })).toEqual({ ok: false, reason: 'out-of-reach' })

    game.dispatch({ type: 'move', to: { x: 0, y: 1 } })
    collectUntil(game, () => game.snapshot().player.x <= 0)
    expect(game.dispatch({ type: 'restore-experience', recordId: 99 })).toEqual({ ok: false, reason: 'record-not-found' })
    expect(game.dispatch({ type: 'restore-experience', recordId: 1 })).toEqual({ ok: true })
    expect(game.dispatch({ type: 'restore-experience', recordId: 1 })).toEqual({ ok: false, reason: 'record-not-found' })
    expect(game.snapshot().inventory.gold).toBe(1301)
  })

  it('過期的紀錄被拒且不扣金幣', () => {
    const game = start(1000)
    dieOnce(game)
    game.advance(600_100)

    expect(game.dispatch({ type: 'restore-experience', recordId: 1 })).toEqual({ ok: false, reason: 'record-not-found' })
    expect(game.snapshot().inventory.gold).toBe(1000)
  })

  it('復原可以升回原本的等級：補滿 HP/MP、發出升級事件，到過的等級以內不給屬性點', () => {
    const game = start(1000, { character: { level: 11, highestLevel: 11, exp: 5, hp: 50, unspentPoints: 2 } })
    dieOnce(game)
    expect(game.snapshot().character).toMatchObject({ level: 10, exp: 9784 })
    game.drainEvents()

    game.dispatch({ type: 'restore-experience', recordId: 1 })

    expect(game.drainEvents().filter(event => event.type === 'level-up')).toEqual([{ type: 'level-up', newLevel: 11, pointsGained: 0 }])
    expect(game.snapshot().character).toMatchObject({ level: 11, exp: 5, unspentPoints: 2, hp: 210 })
  })

  it('復原的經驗不乘倍率：經驗倍率 10 時仍只加回 1,397', () => {
    const game = start(1000, { rates: { exp: 10 } })
    dieOnce(game)

    game.dispatch({ type: 'restore-experience', recordId: 1 })

    expect(game.snapshot().character?.exp).toBe(13_000)
  })

  it('復原到等級上限不溢出：99 級經驗恆為 0', () => {
    const game = start(1_000_000_000, { character: { level: 99, highestLevel: 99, exp: 0, hp: 110 }, deathRules: { ...rules, recovery: { ...rules.recovery, pricePerExp: [{ fromLevel: 1, price: 0.000001 }] } } })
    dieOnce(game)
    expect(game.snapshot().character).toMatchObject({ level: 98 })

    game.dispatch({ type: 'restore-experience', recordId: 1 })

    expect(game.snapshot().character).toMatchObject({ level: 99, exp: 0 })
  })
})

describe('復原紀錄：存檔', () => {
  const savedAt = new Date('2026-12-14T00:00:00.000Z')
  const reload = (game: Game, loadRules: DeathRules = rules) => {
    const parsed = parseSave(JSON.parse(JSON.stringify(game.save(savedAt))), testClasses, saveGear)
    if (!parsed.ok) throw new Error('存檔應該能讀回')
    return createGame({ world: singleMapWorld(arena), random: mulberry32(1), monsterKinds: { wolf }, items: testItems, skills: testSkills, classes: testClasses, ...gearData, deathRules: loadRules, save: parsed.save })
  }

  it.each([
    { level: 98, exp: 137_658_687, losses: [[99, 15_295_409]], converted: [61_181_636], restored: { level: 99, exp: 0 } },
    // 死前 50 級又 100 點，降級後距 50 級差 1,470,432 點。
    { level: 49, exp: 12_534_644, losses: [[50, 1_470_532]], converted: [1_470_832], restored: { level: 50, exp: 400 } },
    { level: 49, exp: 11_134_137, losses: [[50, 1_470_532], [49, 1_400_507]], converted: [1_470_832, 1_400_507], restored: { level: 50, exp: 400 } },
    { level: 50, exp: 10, losses: [[50, 1_470_532]], converted: [5_882_128], restored: { level: 50, exp: 5_882_168 } },
  ])('舊存檔 $level 級 $exp 點經驗：保留復原價格、期限與跨級進度', ({ level, exp, losses, converted, restored }) => {
    const save = start(1000).save(savedAt)
    if (!save) throw new Error('存檔失敗')
    delete save.experienceCurveVersion
    const recoveryRecords = losses.map(([atLevel, expLost], i) => ({ id: i + 1, level: atLevel, expLost, price: 50, remainingMs: 123_000 }))
    const character = { ...save.character, level, exp, highestLevel: restored.level, unspentPoints: 2, recoveryRecords, nextRecordId: losses.length + 1 }
    const parsed = parseSave({ ...save, character }, testClasses, saveGear)
    if (!parsed.ok) throw new Error('舊存檔應該能讀回')
    const game = reload(createGame({ world: singleMapWorld(arena), random: mulberry32(1), monsterKinds: { wolf }, items: testItems, skills: testSkills, classes: testClasses, ...gearData, deathRules: rules, save: parsed.save }))
    expect(recordsOf(game)).toEqual(recoveryRecords.map((record, i) => ({ ...record, expLost: converted[i] })))
    for (const record of recoveryRecords) expect(game.dispatch({ type: 'restore-experience', recordId: record.id })).toEqual({ ok: true })
    expect(game.snapshot().character).toMatchObject({ ...restored, highestLevel: restored.level, unspentPoints: 2, recoveryRecords: [] })
    expect(game.snapshot().inventory.gold).toBe(1000 - 50 * losses.length)
  })

  it('拒絕超過該版整級需求或會造成溢位的經驗損失', () => {
    const save = start(1000).save(savedAt)
    if (!save) throw new Error('存檔失敗')
    const record = { id: 1, level: 99, expLost: Number.MAX_SAFE_INTEGER, price: 1, remainingMs: 100 }
    const character = { ...save.character, level: 98, highestLevel: 99, recoveryRecords: [record], nextRecordId: 2 }
    const oversized = { ...character, recoveryRecords: [{ ...record, expLost: 152_954_097 }] }
    expect(parseSave({ ...save, experienceCurveVersion: undefined, character: oversized }, testClasses, saveGear)).toMatchObject({ ok: false, reason: 'invalid-structure' })
    for (const experienceCurveVersion of [undefined, 2]) {
      expect(parseSave({ ...save, experienceCurveVersion, character }, testClasses, saveGear)).toMatchObject({ ok: false, reason: 'invalid-structure' })
    }
  })

  it('存出再讀入：三筆紀錄、編號計數與剩餘時間原樣保留，期限沒有被重置', () => {
    const game = start(0)
    const deathTimes: number[] = []
    for (let id = 1; id <= 3; id++) {
      expect(deathOf(dieOnce(game))).toMatchObject({ recordId: id })
      deathTimes.push(game.snapshot().timeMs)
      expect(recordsOf(game)?.at(-1)).toMatchObject({ id, remainingMs: 600_000 })
    }
    expect(deathTimes.slice(1).map((time, index) => time - deathTimes[index])).toEqual([1350, 1300])
    expect(recordsOf(game)?.map(record => record.remainingMs)).toEqual([597_350, 598_700, 600_000])
    game.advance(100_000)
    expect(recordsOf(game)?.map(record => record.remainingMs)).toEqual([497_350, 498_700, 500_000])

    const loaded = reload(game)

    expect(recordsOf(loaded)).toEqual(recordsOf(game))
    expect(recordsOf(loaded)?.map(record => record.remainingMs)).toEqual([497_350, 498_700, 500_000])
    dieOnce(loaded)
    expect(recordsOf(loaded)?.map(record => record.id)).toEqual([2, 3, 4])
  })

  it('剩餘時間超過目前期限時夾回期限', () => {
    const game = start(0)
    dieOnce(game)

    const loaded = reload(game, { ...rules, recovery: { ...rules.recovery, durationMs: 200_000 } })

    expect(recordsOf(loaded)).toMatchObject([{ id: 1, remainingMs: 200_000 }])
  })

  it('壞檔整筆被拒：紀錄超過 3 筆、損失量為 0、編號重複或不小於下一個編號、價格為負或非整數、剩餘時間非正', () => {
    const game = start(0)
    dieOnce(game)
    const base = JSON.parse(JSON.stringify(game.save(savedAt)))
    const record = base.character.recoveryRecords[0]
    const withRecords = (records: unknown[], nextRecordId = 10) => ({ ...base, character: { ...base.character, recoveryRecords: records, nextRecordId } })
    const rejected = (value: unknown) => parseSave(value, testClasses, saveGear).ok === false

    expect(rejected(withRecords([record, { ...record, id: 2 }, { ...record, id: 3 }, { ...record, id: 4 }]))).toBe(true)
    expect(rejected(withRecords([{ ...record, expLost: 0 }]))).toBe(true)
    expect(rejected(withRecords([record, record]))).toBe(true)
    expect(rejected(withRecords([{ ...record, id: 10 }]))).toBe(true)
    expect(rejected(withRecords([{ ...record, price: -1 }]))).toBe(true)
    expect(rejected(withRecords([{ ...record, price: 1.5 }]))).toBe(true)
    expect(rejected(withRecords([{ ...record, remainingMs: 0 }]))).toBe(true)
    expect(rejected(withRecords([{ ...record, level: 100 }]))).toBe(true)
    expect(rejected(withRecords([record]))).toBe(false)
  })

  it('版本 4 的存檔被拒為 unsupported-version', () => {
    const game = start(0)
    const old = { ...JSON.parse(JSON.stringify(game.save(savedAt))), version: 4 }

    expect(parseSave(old, testClasses, saveGear)).toEqual({ ok: false, reason: 'unsupported-version' })
  })
})
