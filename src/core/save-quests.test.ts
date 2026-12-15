import { describe, expect, it } from 'vitest'
import { createGame, type Game } from './game'
import { mulberry32 } from './random'
import { parseSave, parseSaveText, serializeSave, type SaveData } from './save'
import { collectUntil, createGameWithInventory, gearData, noGear, saveGear, testClasses, testSkills } from './test-support'
import { questKinds, questTestItems, questWorld, testQuests } from './test-quests'

/** 等級任務的存檔欄位 quests：往返、載入時丟掉資料表沒有的任務與夾值、驗證拒絕的情形。 */

const savedAt = new Date('2026-12-14T00:00:00.000Z')

function startGame(relics = 1): Game {
  return createGameWithInventory(questWorld(), { gold: 0, pack: [{ itemId: 'relic', quantity: relics }], ...noGear }, { monsterKinds: questKinds, items: questTestItems, quests: testQuests, character: { level: 3 } })
}

const reload = (save: SaveData) => createGame({ world: questWorld(), random: mulberry32(1), monsterKinds: questKinds, items: questTestItems, skills: testSkills, classes: testClasses, quests: testQuests, ...gearData, save })

function baseSave(): SaveData {
  const save = startGame().save(savedAt)
  if (!save) throw new Error('已建角的遊戲應該能存檔')
  return save
}

const parse = (raw: unknown) => parseSave(raw, testClasses, { ...saveGear, items: questTestItems })

describe('等級任務存檔', () => {
  it('沒有任務時 quests 是空物件', () => {
    expect(baseSave().quests).toEqual({})
  })

  it('存出再讀入：進行中的擊殺計數與已完成的任務原樣回來', () => {
    const game = startGame(2)
    game.dispatch({ type: 'accept-quest', questId: 'q-gather' })
    game.dispatch({ type: 'report-quest', questId: 'q-gather' })
    game.dispatch({ type: 'accept-quest', questId: 'q-slay' })
    game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
    collectUntil(game, () => game.snapshot().mapId === 'fieldA')
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, events => events.some(event => event.type === 'killed'))

    const save = game.save(savedAt)
    const parsed = parse(JSON.parse(serializeSave(save as SaveData)))
    if (!parsed.ok) throw new Error('存出的存檔應該通過驗證')
    const loaded = reload(parsed.save)

    expect(save?.quests).toEqual({ 'q-gather': { state: 'done' }, 'q-slay': { state: 'active', kills: 1 } })
    expect(loaded.snapshot().quests.map(({ id, status, progress }) => [id, status, progress])).toEqual([['q-slay', 'active', 1], ['q-gather', 'done', 2], ['q-late', 'locked', 0]])
  })

  it('存出再讀入：進行中的收集任務，背包裡的任務道具數量就是進度', () => {
    const game = startGame()
    game.dispatch({ type: 'accept-quest', questId: 'q-gather' })

    const loaded = reload({ ...(game.save(savedAt) as SaveData) })

    expect(loaded.snapshot().quests[1]).toMatchObject({ status: 'active', progress: 1, required: 2 })
  })

  it('資料表沒有的任務載入時丟掉；擊殺計數超過需要的量夾回需要的量；收集型的計數歸零', () => {
    const saved = { ...baseSave(), quests: { 'q-slay': { state: 'active', kills: 99 }, ghost: { state: 'done' }, 'q-late': { state: 'done' } } } satisfies SaveData

    const loaded = reload(saved)

    expect(loaded.save(savedAt)?.quests).toEqual({ 'q-slay': { state: 'active', kills: 2 }, 'q-late': { state: 'done' } })
    expect(loaded.snapshot().quests.map(({ id, status }) => [id, status])).toEqual([['q-slay', 'ready'], ['q-gather', 'available'], ['q-late', 'done']])
    expect(reload({ ...baseSave(), quests: { 'q-gather': { state: 'active', kills: 7 } } }).save(savedAt)?.quests).toEqual({ 'q-gather': { state: 'active', kills: 0 } })
  })

  it('進行中的任務多於一個、擊殺計數為負或不是整數、狀態不認得、缺欄位：整份存檔被拒，並指出欄位', () => {
    const rejected = (quests: unknown) => {
      const result = parse({ ...baseSave(), quests })
      return result.ok ? null : { reason: result.reason, detail: result.detail }
    }

    expect(rejected({ a: { state: 'active', kills: 0 }, b: { state: 'active', kills: 1 } })).toEqual({ reason: 'invalid-structure', detail: 'quests' })
    expect(rejected({ a: { state: 'active', kills: -1 } })).toEqual({ reason: 'invalid-structure', detail: 'quests.a.kills' })
    expect(rejected({ a: { state: 'active', kills: 1.5 } })).toEqual({ reason: 'invalid-structure', detail: 'quests.a.kills' })
    expect(rejected({ a: { state: 'paused' } })).toMatchObject({ reason: 'invalid-structure' })
    expect(rejected({ a: { state: 'active' } })).toEqual({ reason: 'invalid-structure', detail: 'quests.a.kills' })
    const { quests: _omitted, ...withoutQuests } = baseSave()
    expect(parse(withoutQuests)).toMatchObject({ ok: false, reason: 'invalid-structure', detail: 'quests' })
    expect(parseSaveText(JSON.stringify({ ...baseSave(), quests: { a: { state: 'done' } } }), testClasses, { ...saveGear, items: questTestItems })).toMatchObject({ ok: true })
  })
})
