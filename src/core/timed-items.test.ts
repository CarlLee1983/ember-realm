import { describe, expect, it } from 'vitest'
import { createGame, type Game } from './game'
import { parseMap } from './map'
import { mulberry32 } from './random'
import { parseSave, serializeSave } from './save'
import { collect, createGameWithCharacter, createGameWithInventory, gearData, noGear, noStarterKit, saveGear, testClasses, testItems, testSkills } from './test-support'

const savedAt = new Date('2026-12-14T00:00:00.000Z')
const town = parseMap(['.......', '.......'], { x: 0, y: 1 }, [], {
  name: '據點',
  safeZone: [{ x: 0, y: 0, width: 7, height: 2 }],
  npcs: [
    { id: 'merchant', role: 'merchant', name: '商人', at: { x: 2, y: 0 }, stock: [] },
    { id: 'keeper', role: 'storekeeper', name: '倉庫管理員', at: { x: 4, y: 0 } },
  ],
})
const worn = (remainingMs: number | undefined) => ({ gold: 0, pack: [{ itemId: 'waystone', quantity: 1, ...(remainingMs === undefined ? {} : { remainingMs }) }], ...noGear })
const remainingOf = (game: Game) => game.snapshot().inventory.pack.map(entry => entry.remainingMs)

/** 從存檔文字讀回來開新局（和玩家重新開啟遊戲同一條路）。 */
function reload(game: Game): Game {
  const save = game.save(savedAt)
  if (!save) throw new Error('已建角的遊戲應該能存檔')
  const parsed = parseSave(JSON.parse(serializeSave(save)), testClasses, saveGear)
  if (!parsed.ok) throw new Error('存檔應該能讀回')
  return createGame({ world: { maps: { main: { ...town, settlement: { id: 'home', name: '據點', teleportFee: 150 } } }, start: 'main', zones: [] }, random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: parsed.save })
}

describe('限時道具的剩餘時間', () => {
  it('新角色的起始配備就有一個，剩餘整段期限（資料給的 60 秒）', () => {
    const kit = { ...noStarterKit, items: [{ itemId: 'waystone', quantity: 1 }] }
    const game = createGameWithCharacter(town, { classes: { ...testClasses, warden: { ...testClasses.warden!, starterKit: kit } } })

    expect(game.snapshot().inventory.pack).toMatchObject([{ item: { id: 'waystone', bound: true }, quantity: 1, remainingMs: 60_000 }])
  })

  it('只由遊戲時間扣：推進 25 秒剩 35 秒，沒推進時間的指令不動它', () => {
    const game = createGameWithInventory(town, worn(60_000))

    game.dispatch({ type: 'use-item', itemId: 'waystone' })
    expect(remainingOf(game)).toEqual([60_000])
    game.advance(25_000)

    expect(remainingOf(game)).toEqual([35_000])
  })

  it('歸零就刪除，發出道具到期與存檔事件（只發一次）；之後不能再用它傳送', () => {
    const game = createGameWithInventory(town, worn(2000))
    game.drainEvents()

    const events = collect(game, 5000)

    expect(game.snapshot().inventory.pack).toEqual([])
    expect(events.filter(event => event.type === 'timed-item-expired' || event.type === 'save-due')).toEqual([
      { type: 'timed-item-expired', itemId: 'waystone', enhancement: 0, name: '引路石', rarity: 'rare' },
      { type: 'save-due' },
    ])
    expect(game.dispatch({ type: 'use-item', itemId: 'waystone' })).toEqual({ ok: false, reason: 'item-not-found' })
  })

  it('差一個步長還沒到期：剩 10 毫秒的道具推進 9 毫秒仍在', () => {
    const game = createGameWithInventory(town, worn(20))

    game.advance(10)
    expect(remainingOf(game)).toEqual([10])
    game.advance(10)
    expect(remainingOf(game)).toEqual([])
  })
})

describe('剩餘時間存在存檔', () => {
  it('存出再讀入：剩餘毫秒原樣（離線不流逝），之後照樣倒數', () => {
    const game = createGameWithInventory(town, worn(40_000))
    game.advance(10_000)

    const loaded = reload(game)

    expect(game.save(savedAt)?.inventory.pack).toEqual([{ itemId: 'waystone', enhancement: 0, quantity: 1, remainingMs: 30_000 }])
    expect(remainingOf(loaded)).toEqual([30_000])
    loaded.advance(10_000)
    expect(remainingOf(loaded)).toEqual([20_000])
  })

  it('載入時：超過資料期限夾回期限、歸零（0）的丟掉', () => {
    expect(remainingOf(createGameWithInventory(town, worn(999_999)))).toEqual([60_000])
    expect(remainingOf(createGameWithInventory(town, worn(0)))).toEqual([])
  })

  it('限時道具的存檔條目缺剩餘毫秒：整份存檔被拒（不補整段期限），開新局也不接受', () => {
    const save = createGameWithInventory(town, worn(5000)).save(savedAt)

    expect(parseSave({ ...save, inventory: { ...save?.inventory, pack: [{ itemId: 'waystone', enhancement: 0, quantity: 1 }] } }, testClasses, saveGear)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'inventory.pack.0.remainingMs' })
    expect(() => createGameWithInventory(town, worn(undefined))).toThrow('限時道具缺少剩餘毫秒')
  })

  it('剩餘毫秒是負數或非整數：整份存檔被拒', () => {
    const save = createGameWithInventory(town, worn(5000)).save(savedAt)
    const withRemaining = (remainingMs: number) => parseSave({ ...save, inventory: { ...save?.inventory, pack: [{ itemId: 'waystone', enhancement: 0, quantity: 1, remainingMs }] } }, testClasses, saveGear)

    expect(withRemaining(-1)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'inventory.pack.0.remainingMs' })
    expect(withRemaining(1.5)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'inventory.pack.0.remainingMs' })
    expect(withRemaining(5000)).toMatchObject({ ok: true })
  })
})

describe('綁定的道具', () => {
  it('不能賣給商人、不能存倉庫、不能丟：被拒為 item-bound，背包與倉庫都不變', () => {
    const game = createGameWithInventory(town, worn(30_000))
    game.dispatch({ type: 'move', to: { x: 3, y: 1 } })
    game.advance(2000)
    const packBefore = game.snapshot().inventory.pack

    expect(game.dispatch({ type: 'sell', itemId: 'waystone' })).toEqual({ ok: false, reason: 'item-bound' })
    expect(game.dispatch({ type: 'deposit', itemId: 'waystone' })).toEqual({ ok: false, reason: 'item-bound' })
    expect(game.dispatch({ type: 'drop', itemId: 'waystone' })).toEqual({ ok: false, reason: 'item-bound' })

    expect(packBefore).toHaveLength(1)
    expect(game.snapshot().inventory.pack).toEqual(packBefore)
    expect(game.snapshot()).toMatchObject({ storage: [], groundItems: [], inventory: { gold: 0 } })
  })
})
