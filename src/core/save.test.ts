import { describe, expect, it } from 'vitest'
import { experienceCurve } from '../data/character'
import { createGame, type Game } from './game'
import { parseMap } from './map'
import { parseSave, parseSaveText, serializeSave, type SaveData } from './save'
import { collectUntil, createGameWithCharacter, createTestGame, monsterKind, scriptedRandom } from './test-support'
import { mulberry32 } from './random'

const [toLevel2] = experienceCurve
const savedAt = new Date('2026-12-14T03:04:05.000Z')
const row = '..........'
const killed = (events: readonly { type: string }[]) => events.some(event => event.type === 'killed')

function fightGame(exp: number): Game {
  const map = parseMap([row, row], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }, { kind: 'dummy', at: { x: 5, y: 1 } }])
  return createGameWithCharacter(map, { monsterKinds: { dummy: monsterKind({ exp, attack: 20, attackIntervalMs: 500 }) }, random: scriptedRandom(0.5, 0.5) })
}

function killFirst(game: Game) {
  game.dispatch({ type: 'attack', monsterId: 1 })
  return collectUntil(game, killed)
}

/** 通過驗證的存檔；測試改單一欄位時由這裡複製出來。 */
function validSave(): SaveData {
  const game = createGameWithCharacter(parseMap([row], { x: 3, y: 0 }))
  const save = game.save(savedAt)
  if (!save) throw new Error('已建角的遊戲應該能存檔')
  return save
}

describe('存出', () => {
  it('建角前沒有東西可存', () => {
    expect(createTestGame(parseMap([row], { x: 0, y: 0 })).save(savedAt)).toBeNull()
  })

  it('存檔帶版本號、存檔時間、角色全部狀態與玩家所在格', () => {
    const game = createGameWithCharacter(parseMap([row], { x: 3, y: 0 }))

    expect(game.save(savedAt)).toEqual({
      version: 1,
      savedAt: '2026-12-14T03:04:05.000Z',
      character: { name: '艾倫', level: 1, exp: 0, unspentPoints: 0, hp: 110, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8 } },
      player: { x: 3, y: 0 },
    })
  })

  it('走到一半存檔，位置記在最近的格子', () => {
    const game = createGameWithCharacter(parseMap([row], { x: 0, y: 0 }))
    game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
    game.advance(250)

    expect(game.save(savedAt)?.player).toEqual({ x: 1, y: 0 })
  })
})

describe('存檔時機', () => {
  it('升級時發出 save-due，沒升級的擊殺不發', () => {
    const levelsUp = fightGame(toLevel2 + 5)
    const noLevelUp = fightGame(toLevel2 - 1)

    expect(killFirst(levelsUp).filter(event => event.type === 'save-due')).toEqual([{ type: 'save-due' }])
    expect(killFirst(noLevelUp).filter(event => event.type === 'save-due')).toEqual([])
  })
})

describe('存出再讀入', () => {
  it('讀入後角色與位置的可觀察狀態和存出時相同；怪物依地圖重新生成', () => {
    const game = fightGame(toLevel2 + 5)
    killFirst(game)
    game.dispatch({ type: 'move', to: { x: 4, y: 0 } })
    game.advance(2000)
    const before = game.snapshot()
    expect(before.monsters).toHaveLength(1)

    const parsed = parseSaveText(serializeSave(game.save(savedAt) as SaveData))
    if (!parsed.ok) throw new Error('存檔應該能讀回')
    const map = parseMap([row, row], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }, { kind: 'dummy', at: { x: 5, y: 1 } }])
    const loaded = createGame({ map, random: mulberry32(1), monsterKinds: { dummy: monsterKind() }, save: parsed.save })

    expect(loaded.snapshot().character).toEqual(before.character)
    expect(loaded.snapshot().character).toMatchObject({ level: 2, exp: 5, unspentPoints: 1, hp: 120 })
    expect(loaded.snapshot().player).toEqual({ x: 4, y: 0, destination: null, target: null })
    expect(loaded.snapshot().monsters.map(({ x, y, hp }) => ({ x, y, hp }))).toEqual([{ x: 1, y: 0, hp: 40 }, { x: 5, y: 1, hp: 40 }])
    expect(loaded.save(savedAt)).toEqual(game.save(savedAt))
  })

  it('讀入的遊戲已有角色：不能再建角，可以繼續移動與分配屬性點', () => {
    const save = { ...validSave(), character: { ...validSave().character, level: 2, unspentPoints: 1 } }
    const loaded = createGame({ map: parseMap([row], { x: 0, y: 0 }), random: mulberry32(1), monsterKinds: {}, save })

    expect(loaded.dispatch({ type: 'create-character', name: '別人', points: save.character.attributes })).toEqual({ ok: false, reason: 'character-exists' })
    expect(loaded.dispatch({ type: 'allocate-points', points: { str: 1 } })).toEqual({ ok: true })
    expect(loaded.snapshot().character).toMatchObject({ unspentPoints: 0, attributes: { str: 15 } })
  })

  it('存檔裡的位置在這張地圖上走不到時，回到出生點', () => {
    const save = { ...validSave(), player: { x: 3, y: 0 } }
    const map = parseMap(['...#......'], { x: 0, y: 0 })
    const blocked = createGame({ map, random: mulberry32(1), monsterKinds: {}, save })
    const outside = createGame({ map, random: mulberry32(1), monsterKinds: {}, save: { ...save, player: { x: 30, y: 4 } } })

    expect(blocked.snapshot().player).toMatchObject({ x: 0, y: 0 })
    expect(outside.snapshot().player).toMatchObject({ x: 0, y: 0 })
  })

  it('讀入後改動原存檔物件，不影響遊戲', () => {
    const save = validSave()
    const loaded = createGame({ map: parseMap([row], { x: 0, y: 0 }), random: mulberry32(1), monsterKinds: {}, save })

    ;(save.character as { level: number }).level = 9
    ;(save.character.attributes as { str: number }).str = 99

    expect(loaded.snapshot().character).toMatchObject({ level: 1, attributes: { str: 14 } })
  })
})

describe('讀入驗證', () => {
  const rejects = (raw: unknown) => parseSave(raw)

  it('完整的存檔通過', () => {
    expect(rejects(validSave())).toEqual({ ok: true, save: validSave() })
  })

  it('不是 JSON：原因為 not-json', () => {
    expect(parseSaveText('{"version": 1,')).toEqual({ ok: false, reason: 'not-json' })
    expect(parseSaveText('')).toEqual({ ok: false, reason: 'not-json' })
  })

  it('版本不符：原因為 unsupported-version', () => {
    expect(rejects({ ...validSave(), version: 2 })).toEqual({ ok: false, reason: 'unsupported-version' })
    expect(rejects({ ...validSave(), version: 0 })).toEqual({ ok: false, reason: 'unsupported-version' })
  })

  it('結構不符：原因為 invalid-structure，並指出第一個出問題的欄位', () => {
    const save = validSave()
    const { character: _, ...withoutCharacter } = save
    expect(rejects(withoutCharacter)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'character' })
    expect(rejects(null)).toMatchObject({ ok: false, reason: 'invalid-structure' })
    expect(rejects([])).toMatchObject({ ok: false, reason: 'invalid-structure' })
    expect(rejects({ ...save, version: undefined })).toMatchObject({ ok: false, reason: 'invalid-structure', detail: 'version' })
    expect(rejects({ ...save, savedAt: '昨天' })).toMatchObject({ ok: false, reason: 'invalid-structure', detail: 'savedAt' })
    expect(rejects({ ...save, player: { x: 1.5, y: 0 } })).toMatchObject({ ok: false, reason: 'invalid-structure', detail: 'player.x' })
    expect(rejects({ ...save, character: { ...save.character, level: 16 } })).toMatchObject({ ok: false, detail: 'character.level' })
    expect(rejects({ ...save, character: { ...save.character, name: '' } })).toMatchObject({ ok: false, detail: 'character.name' })
    expect(rejects({ ...save, character: { ...save.character, attributes: { ...save.character.attributes, str: 'x' } } })).toMatchObject({
      ok: false,
      detail: 'character.attributes.str',
    })
  })

  it('數值彼此矛盾的存檔被拒：HP/MP 超過上限、經驗超過升級所需、已在上限卻有經驗', () => {
    const { character } = validSave()
    expect(rejects({ ...validSave(), character: { ...character, hp: 111 } })).toMatchObject({ ok: false, detail: 'character.hp' })
    expect(rejects({ ...validSave(), character: { ...character, mp: 35 } })).toMatchObject({ ok: false, detail: 'character.mp' })
    expect(rejects({ ...validSave(), character: { ...character, exp: toLevel2 } })).toMatchObject({ ok: false, detail: 'character.exp' })
    expect(rejects({ ...validSave(), character: { ...character, level: 15, hp: 1, exp: 1 } })).toMatchObject({ ok: false, detail: 'character.exp' })
  })
})
