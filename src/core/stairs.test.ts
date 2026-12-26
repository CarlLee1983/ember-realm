import { describe, expect, it } from 'vitest'
import { createGame, type Game } from './game'
import { parseMap, type Portal } from './map'
import { mulberry32 } from './random'
import { parseSave, serializeSave, type SaveData } from './save'
import { bossKind, collect, createGameWithCharacter, gearData, saveGear, testClasses, testItems, testSkills } from './test-support'
import { completeZones, testZone } from './test-worlds'
import { STEP_MS } from './timing'
import type { World } from './world'

const kinds = { boss: bossKind() }
const savedAt = new Date('2026-12-14T00:00:00.000Z')
const open = '....................'
const stairsAt = (x: number, y: number): Portal => ({ at: { x, y }, to: 'lower', arrival: { x: 1, y: 0 }, stairsDown: true })

interface Layout {
  readonly start?: 'upper' | 'lower'
  readonly middle?: string
  readonly stairs?: readonly Portal[]
}

/** 上層 upper（20×3，從 (0, 1) 出發，下樓口預設在 (15, 1)）與下層 lower（上樓口 (0, 0) 落在上層下樓口旁的 (14, 1)）。 */
function stairsWorld({ start = 'upper', middle = open, stairs = [stairsAt(15, 1)] }: Layout = {}): World {
  const home = parseMap(['...'], { x: 0, y: 0 }, [], {
    name: '據點',
    settlement: { id: 'home', name: '據點', teleportFee: 0 },
    safeZone: [{ x: 0, y: 0, width: 3, height: 1 }],
    portals: [{ at: { x: 2, y: 0 }, to: 'upper', arrival: { x: 1, y: 0 } }],
  })
  const upper = parseMap([open, middle, open], { x: 0, y: 1 }, [], { name: '上層', entrance: { x: 0, y: 1 }, portals: [{ at: { x: 0, y: 0 }, to: 'home', arrival: { x: 1, y: 0 } }, ...stairs] })
  const lower = parseMap(['......'], { x: 3, y: 0 }, [], { name: '下層', entrance: { x: 1, y: 0 }, portals: [{ at: { x: 0, y: 0 }, to: 'upper', arrival: { x: 14, y: 1 } }] })
  return completeZones({ maps: { home, upper, lower }, start, zones: [testZone('upper', 'home', { maps: [{ mapId: 'upper' }, { mapId: 'lower' }] })] })
}

const newGame = (layout?: Layout) => createGameWithCharacter(stairsWorld(layout), { monsterKinds: kinds })

function walk(game: Game, x: number, y: number) {
  game.dispatch({ type: 'move', to: { x, y } })
  return collect(game, 10_000)
}

const found = (events: ReturnType<typeof walk>) => events.filter(event => event.type === 'stairs-found')

function saveOf(game: Game): SaveData {
  const save = game.save(savedAt)
  if (!save) throw new Error('已建角的遊戲應該能存檔')
  return save
}

function load(save: SaveData, world: World = stairsWorld()): Game {
  const parsed = parseSave(JSON.parse(serializeSave(save)), testClasses, saveGear)
  if (!parsed.ok) throw new Error('存檔應該能讀回')
  return createGame({ world, random: mulberry32(1), monsterKinds: kinds, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: parsed.save })
}

describe('找到下樓口', () => {
  it('9 格不算，走到 8 格看得見就找到：發一次事件與存檔事件，快照列出那一層', () => {
    const game = newGame()

    expect(found(walk(game, 6, 1))).toEqual([])
    expect(game.snapshot().foundStairs).toEqual([])

    const events = walk(game, 7, 1)

    expect(events.filter(event => event.type === 'stairs-found' || event.type === 'save-due')).toEqual([
      { type: 'stairs-found', mapId: 'upper', to: 'lower', name: '下層' },
      { type: 'save-due' },
    ])
    expect(game.snapshot().foundStairs).toEqual(['upper'])
    expect(Object.isFrozen(game.snapshot().foundStairs)).toBe(true)
  })

  it('牆擋住視線不算，繞到看得見的格子才算', () => {
    const game = newGame({ middle: '..........#.........' })

    expect(found(walk(game, 9, 1))).toEqual([])
    expect(found(walk(game, 9, 0))).toHaveLength(1)
  })

  it('下樓口有好幾格時，任一格符合就算', () => {
    const game = newGame({ stairs: [stairsAt(16, 0), stairsAt(15, 1)] })

    expect(found(walk(game, 7, 1))).toHaveLength(1)
  })

  it('從下層走上來落在下樓口旁，同一步就找到', () => {
    const game = newGame({ start: 'lower' })
    expect(game.snapshot().foundStairs).toEqual([])

    game.dispatch({ type: 'move', to: { x: 0, y: 0 } })
    let events = collect(game, STEP_MS)
    while (!events.some(event => event.type === 'map-changed')) events = collect(game, STEP_MS)

    expect(found(events)).toEqual([{ type: 'stairs-found', mapId: 'upper', to: 'lower', name: '下層' }])
  })

  it('同一層只發一次，離開再回來也不再發', () => {
    const game = newGame()
    walk(game, 7, 1)
    walk(game, 1, 1)

    const again = walk(game, 10, 1)

    expect(again.filter(event => event.type === 'stairs-found' || event.type === 'save-due')).toEqual([])
    expect(game.snapshot().foundStairs).toEqual(['upper'])
  })

  it('沒標成下樓口的切換點站在旁邊也沒有事件', () => {
    const game = newGame({ stairs: [{ at: { x: 15, y: 1 }, to: 'lower', arrival: { x: 1, y: 0 } }] })

    expect(found(walk(game, 14, 1))).toEqual([])
    expect(game.snapshot().foundStairs).toEqual([])
  })

  it('標示 stairsDirection: up 的探索樓口：8 格內發現時帶 direction: up，並能存出再讀回', () => {
    const upStairs: Portal = { at: { x: 15, y: 1 }, to: 'lower', arrival: { x: 1, y: 0 }, stairsDown: true, stairsDirection: 'up' }
    const world = stairsWorld({ stairs: [upStairs] })
    const game = createGameWithCharacter(world, { monsterKinds: kinds })

    const events = walk(game, 7, 1)

    expect(events.filter(event => event.type === 'stairs-found' || event.type === 'save-due')).toEqual([
      { type: 'stairs-found', mapId: 'upper', to: 'lower', name: '下層', direction: 'up' },
      { type: 'save-due' },
    ])
    const save = saveOf(game)
    expect(save.foundStairs).toEqual(['upper'])
    const loaded = load(save, world)
    expect(loaded.snapshot().foundStairs).toEqual(['upper'])
    expect(found(collect(loaded, STEP_MS))).toEqual([])
  })

  it('判定不取用亂數', () => {
    let calls = 0
    const game = createGameWithCharacter(stairsWorld(), { monsterKinds: kinds, random: () => { calls++; return 0.5 } })
    const before = calls

    expect(found(walk(game, 7, 1))).toHaveLength(1)
    expect(calls).toBe(before)
  })
})

describe('下樓口紀錄的存檔', () => {
  it('存出再讀入一致，不重複發事件', () => {
    const game = newGame()
    walk(game, 7, 1)
    const save = saveOf(game)

    const loaded = load(save)

    expect(save.foundStairs).toEqual(['upper'])
    expect(loaded.snapshot().foundStairs).toEqual(['upper'])
    expect(found(collect(loaded, STEP_MS))).toEqual([])
    expect(saveOf(loaded).foundStairs).toEqual(['upper'])
  })

  it('沒有這個欄位的存檔視為都沒找到；站在下樓口旁讀入，第一步就找到', () => {
    const { foundStairs: _foundStairs, ...old } = saveOf(newGame())

    const loaded = load({ ...old, player: { mapId: 'upper', x: 14, y: 1 } })

    expect(loaded.snapshot().foundStairs).toEqual([])
    expect(found(collect(loaded, STEP_MS))).toHaveLength(1)
  })

  it('資料表沒有下樓口的 id 載入時丟掉，重複的只留一個', () => {
    const loaded = load({ ...saveOf(newGame()), foundStairs: ['gone', 'lower', 'upper', 'upper'] })

    expect(loaded.snapshot().foundStairs).toEqual(['upper'])
  })
})
