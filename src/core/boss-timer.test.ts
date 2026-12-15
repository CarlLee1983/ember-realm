import { describe, expect, it } from 'vitest'
import { createGame } from './game'
import { parseSave } from './save'
import { bossKind, collectUntil, createGameWithCharacter, gearData, monsterKind, saveGear, scriptedRandom, testClasses, testItems, testSkills } from './test-support'
import { mulberry32 } from './random'
import { lairWorld } from './test-worlds'

/**
 * 首領重生計時（見 GLOSSARY「首領」）：擊殺當下把遊戲時鐘上的時間點記在世界狀態，離開地圖不重置也不暫停、死亡不重置、存檔存剩餘毫秒、載入後活首領是滿血新首領。
 */

const RESPAWN_MS = 480_000
/** 一擊就倒的首領。 */
const lair = () => bossKind({ respawnMs: RESPAWN_MS }, { name: '巢母', maxHp: 1, exp: 50 })
const savedAt = new Date('2026-12-14T00:00:00.000Z')
/** 血厚、不還手的首領：用來驗證滿血。 */
const sturdy = () => bossKind({ respawnMs: RESPAWN_MS }, { name: '巢母', maxHp: 200, attackIntervalMs: 600_000 })
const killer = monsterKind({ name: '殺手', behaviour: 'aggressive', sightRange: 6, attack: 9999, hit: 999, attackIntervalMs: 500, maxHp: 9999, leashRange: 50 })

const walkTo = (game: ReturnType<typeof createGameWithCharacter>, x: number, until: (mapId: string) => boolean = () => false) => {
  game.dispatch({ type: 'move', to: { x, y: 0 } })
  collectUntil(game, () => until(game.snapshot().mapId) || (game.snapshot().mapId === 'lair' && Math.round(game.snapshot().player.x) === x))
}
const killBoss = (game: ReturnType<typeof createGameWithCharacter>) => {
  game.dispatch({ type: 'attack', monsterId: 1 })
  collectUntil(game, events => events.some(event => event.type === 'killed'))
  return game.snapshot().timeMs
}
const hero = (kinds = { boss: lair() }, world = lairWorld()) => createGameWithCharacter(world, { monsterKinds: kinds, random: scriptedRandom(0.5, 0.5, 0.9) })
const bossOf = (game: ReturnType<typeof createGameWithCharacter>) => game.snapshot().bosses[0]
const toYard = (game: ReturnType<typeof createGameWithCharacter>) => walkTo(game, 13, mapId => mapId === 'yard')
const toLair = (game: ReturnType<typeof createGameWithCharacter>) => {
  game.dispatch({ type: 'move', to: { x: 0, y: 0 } })
  collectUntil(game, () => game.snapshot().mapId === 'lair')
}

describe('首領重生計時：跨換圖', () => {
  it('擊殺後離開地圖再立刻回來，計時沒有重置：首領還不在場，剩餘時間照扣', () => {
    const game = hero()
    const killedAt = killBoss(game)
    toYard(game)
    toLair(game)

    expect(game.snapshot().mapId).toBe('lair')
    expect(game.snapshot().monsters).toEqual([])
    expect(bossOf(game)).toMatchObject({ state: 'respawning', remainingMs: RESPAWN_MS - (game.snapshot().timeMs - killedAt) })
  })

  it('活著的首領受了傷，離開再回來遇到的是一隻滿血的新首領', () => {
    const game = hero({ boss: sturdy() })
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, () => (game.snapshot().monsters[0]?.hp ?? 200) < 200)
    expect(game.snapshot().monsters[0]?.hp).toBeLessThan(200)

    toYard(game)
    toLair(game)

    expect(game.snapshot().monsters.map(monster => monster.hp)).toEqual([200])
    expect(bossOf(game)).toMatchObject({ state: 'available' })
  })

  it('倒數期間人在別的地圖時間照樣流逝：擊殺後在院子待滿間隔，回到巢穴時首領已在場且滿血，進場不發 monster-respawned', () => {
    const game = hero()
    killBoss(game)
    toYard(game)
    game.advance(RESPAWN_MS)
    game.drainEvents()
    toLair(game)

    expect(game.snapshot().monsters.map(monster => ({ id: monster.id, hp: monster.hp, x: monster.x }))).toEqual([{ id: 1, hp: 1, x: 6 }])
    expect(bossOf(game)).toMatchObject({ state: 'available', remainingMs: 0 })
    expect(game.drainEvents().filter(event => event.type === 'monster-respawned')).toEqual([])
  })

  it('玩家待在計時中的地圖，時間到首領在生成點出現並發出 monster-respawned；人在別的地圖時間到了，快照列為可出現', () => {
    const away = hero()
    killBoss(away)
    toYard(away)
    away.advance(RESPAWN_MS)
    expect(bossOf(away)).toMatchObject({ state: 'available', mapId: 'lair' })

    const here = hero()
    const killedAt = killBoss(here)
    here.drainEvents()
    here.advance(RESPAWN_MS - (here.snapshot().timeMs - killedAt))
    expect(here.snapshot().monsters.map(monster => monster.id)).toEqual([1])
    expect(here.drainEvents().filter(event => event.type === 'monster-respawned')).toEqual([{ type: 'monster-respawned', monsterId: 1 }])
  })

  it('死亡不重置計時：被殺死回據點重生後，倒數照原本的時間點走', () => {
    const world = lairWorld({ yard: [{ kind: 'killer', at: { x: 3, y: 0 } }] })
    const game = hero({ boss: lair(), killer } as never, world)
    const killedAt = killBoss(game)
    toYard(game)
    collectUntil(game, events => events.some(event => event.type === 'player-died'))

    expect(game.snapshot().mapId).toBe('home')
    expect(bossOf(game)).toMatchObject({ state: 'respawning', remainingMs: RESPAWN_MS - (game.snapshot().timeMs - killedAt) })
  })

  it('生成格被玩家占住時，首領在附近最近的空格出現', () => {
    const game = hero()
    const killedAt = killBoss(game)
    walkTo(game, 6)
    game.advance(RESPAWN_MS - (game.snapshot().timeMs - killedAt))

    expect(game.snapshot().monsters.map(monster => ({ x: monster.x, y: monster.y }))).toEqual([{ x: 5, y: 0 }])
  })
})

describe('首領重生計時：存檔', () => {
  const reload = (game: ReturnType<typeof createGameWithCharacter>) => {
    const save = game.save(savedAt)
    const parsed = parseSave(JSON.parse(JSON.stringify(save)), testClasses, saveGear)
    if (!parsed.ok) throw new Error('存檔應該合法')
    return { save: parsed.save, loaded: (kinds = { boss: lair() }) => createGame({ world: lairWorld(), random: mulberry32(1), monsterKinds: kinds, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: parsed.save }) }
  }

  it('計時中的首領存剩餘毫秒，載入後接在新遊戲的時鐘上繼續倒數，不能靠重載重打', () => {
    const game = hero()
    killBoss(game)
    game.advance(100_000)
    const { save, loaded } = reload(game)
    const remaining = bossOf(game)?.remainingMs ?? 0

    expect(save.bossRespawns).toEqual({ 'lair-1': remaining })
    const next = loaded()
    expect(next.snapshot().monsters).toEqual([])
    expect(bossOf(next)).toMatchObject({ state: 'respawning', remainingMs: remaining })
    next.advance(remaining - 10)
    expect(next.snapshot().monsters).toEqual([])
    next.advance(10)
    expect(next.snapshot().monsters.map(monster => monster.id)).toEqual([1])
  })

  it('沒有計時的首領不存；活著的首領受了傷再存檔，載入後是滿血的新首領', () => {
    const game = hero({ boss: sturdy() })
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, () => (game.snapshot().monsters[0]?.hp ?? 200) < 200)
    const { save, loaded } = reload(game)

    expect(save.bossRespawns).toEqual({})
    expect(loaded({ boss: sturdy() }).snapshot().monsters.map(monster => monster.hp)).toEqual([200])
  })

  it('載入時：資料表沒有的生成點丟掉、剩餘毫秒超過間隔夾回間隔、0 不算計時', () => {
    const game = hero()
    const { save } = reload(game)
    const load = (bossRespawns: Record<string, number>) => createGame({ world: lairWorld(), random: mulberry32(1), monsterKinds: { boss: lair() }, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: { ...save, bossRespawns } })

    expect(bossOf(load({ gone: 5000 }))).toMatchObject({ state: 'available' })
    expect(bossOf(load({ 'lair-1': RESPAWN_MS * 3 }))).toMatchObject({ state: 'respawning', remainingMs: RESPAWN_MS })
    expect(bossOf(load({ 'lair-1': 0 }))).toMatchObject({ state: 'available' })
  })

  it('剩餘毫秒是負數或小數、不是整數，整份存檔被拒', () => {
    const { save } = reload(hero())
    const parse = (bossRespawns: unknown) => parseSave(JSON.parse(JSON.stringify({ ...save, bossRespawns })), testClasses, saveGear)

    expect(parse({ 'lair-1': -1 })).toMatchObject({ ok: false, reason: 'invalid-structure' })
    expect(parse({ 'lair-1': 1.5 })).toMatchObject({ ok: false, reason: 'invalid-structure' })
    expect(parse({ 'lair-1': 5000 })).toMatchObject({ ok: true })
  })
})
