import { describe, expect, it } from 'vitest'
import type { GameEvent } from './events'
import { createGame, type Game } from './game'
import { parseMap } from './map'
import { collectUntil, gameOptionsOf, createGameWithInventory, createTestGame, monsterKind, noGear, scriptedRandom, singleMapWorld, wearing, type PackFixture, type TestGameOptions } from './test-support'
import { questKinds, questTestItems, questWorld, testQuests } from './test-quests'

/**
 * 等級任務（見 GLOSSARY「等級任務」）：接取、進度、回報、放棄與任務道具；全部經 createGame 的指令、快照與事件驗證。
 * 世界與任務表見 test-quests.ts：玩家（守爐衛，3 級）出生在甲鎮 (2, 0)，任務 NPC 長老在 (3, 1)。
 */

const purse = (pack: readonly PackFixture[] = []) => ({ gold: 0, pack, ...noGear })

function startGame(pack: readonly PackFixture[] = [], options: TestGameOptions = {}): Game {
  return createGameWithInventory(questWorld(), purse(pack), { monsterKinds: questKinds, items: questTestItems, quests: testQuests, character: { level: 3 }, ...options })
}

/** 走到 (x, y) 並停下（只在同一張地圖內走）。 */
function standAt(game: Game, x: number, y: number) {
  game.dispatch({ type: 'move', to: { x, y } })
  game.advance(4000)
}

function enterField(game: Game) {
  game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
  collectUntil(game, () => game.snapshot().mapId === 'fieldA')
  game.drainEvents()
}

function backToSettlement(game: Game) {
  game.dispatch({ type: 'move', to: { x: 0, y: 0 } })
  collectUntil(game, () => game.snapshot().mapId === 'alpha')
  standAt(game, 4, 1)
  game.drainEvents()
}

/** 打倒野外裡的一隻怪物（怪物 id 見 questWorld），回傳過程中的事件。 */
function slay(game: Game, monsterId: number): readonly GameEvent[] {
  game.dispatch({ type: 'attack', monsterId })
  return collectUntil(game, events => events.some(event => event.type === 'killed' && event.monsterId === monsterId))
}

/** 打倒怪物、撿起它掉的東西，回傳過程中的事件。 */
function slayAndPick(game: Game, monsterId: number): readonly GameEvent[] {
  const events = [...slay(game, monsterId)]
  const dropped = events.find(event => event.type === 'loot-dropped')
  if (!dropped) return events
  game.dispatch({ type: 'pick-up', groundItemId: dropped.groundItemId })
  return [...events, ...collectUntil(game, found => found.some(event => event.type === 'picked-up'))]
}

const questEvents = (events: readonly GameEvent[]) => events.filter(event => event.type.startsWith('quest-'))
const statusOf = (game: Game, questId: string) => game.snapshot().quests.find(quest => quest.id === questId)?.status

describe('等級任務：接取', () => {
  it('站在任務 NPC 旁接取：發接取與存檔事件，快照的任務變成進行中', () => {
    const game = startGame()

    expect(game.dispatch({ type: 'accept-quest', questId: 'q-slay' })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'quest-accepted', questId: 'q-slay', name: '清掃獵場' }, { type: 'save-due' }])
    expect(statusOf(game, 'q-slay')).toBe('active')
  })

  it('快照只列自己職業的任務，依任務表順序：等級夠的可接取、等級不足的標未達等級', () => {
    const game = startGame()

    expect(game.snapshot().quests.map(({ id, level, status, progress, required, npcId, settlementId, mapId }) => ({ id, level, status, progress, required, npcId, settlementId, mapId }))).toEqual([
      { id: 'q-slay', level: 1, status: 'available', progress: 0, required: 2, npcId: 'elder', settlementId: 'alpha', mapId: 'alpha' },
      { id: 'q-gather', level: 3, status: 'available', progress: 0, required: 2, npcId: 'elder', settlementId: 'alpha', mapId: 'alpha' },
      { id: 'q-late', level: 5, status: 'locked', progress: 0, required: 1, npcId: 'elder', settlementId: 'alpha', mapId: 'alpha' },
    ])
  })

  it('快照的任務清單每一層都是凍結的：改它不影響遊戲', () => {
    const game = startGame()
    const frozen = (value: unknown): boolean => typeof value !== 'object' || value === null || (Object.isFrozen(value) && Object.values(value).every(frozen))

    expect(frozen(game.snapshot().quests)).toBe(true)
    expect(game.snapshot().quests.length).toBeGreaterThan(0)
  })

  it('快照帶任務的目標名稱、說明與獎勵（裝備是職業專屬的稀有裝備）', () => {
    const [slay, gather] = startGame().snapshot().quests

    expect(slay).toMatchObject({ name: '清掃獵場', text: '清掉甲野的兩隻木樁', objective: { kind: 'kill', name: '木樁' } })
    expect(slay?.rewards.map(({ item, quantity }) => [item.id, item.rarity, item.classRestriction, quantity])).toEqual([['wardenBlade', 'rare', ['warden'], 1]])
    expect(gather).toMatchObject({ objective: { kind: 'collect', name: '遺物' } })
  })

  it('離任務 NPC 太遠：被拒為 out-of-reach，狀態與事件都沒有變', () => {
    const game = startGame()
    enterField(game)

    expect(game.dispatch({ type: 'accept-quest', questId: 'q-slay' })).toEqual({ ok: false, reason: 'out-of-reach' })

    expect(game.drainEvents()).toEqual([])
    expect(statusOf(game, 'q-slay')).toBe('available')
  })

  it('任務不存在、別的職業的任務、等級不足：各自被拒', () => {
    const game = startGame()

    expect(game.dispatch({ type: 'accept-quest', questId: 'nowhere' })).toEqual({ ok: false, reason: 'quest-not-found' })
    expect(game.dispatch({ type: 'accept-quest', questId: 'q-rogue' })).toEqual({ ok: false, reason: 'class-mismatch' })
    expect(game.dispatch({ type: 'accept-quest', questId: 'q-late' })).toEqual({ ok: false, reason: 'level-too-low' })

    expect(game.drainEvents()).toEqual([])
    expect(game.snapshot().quests.map(quest => quest.status)).toEqual(['available', 'available', 'locked'])
  })

  it('同時只能進行一個等級任務：已有進行中的，再接別的被拒（包含接同一個）', () => {
    const game = startGame()
    game.dispatch({ type: 'accept-quest', questId: 'q-slay' })
    game.drainEvents()

    expect(game.dispatch({ type: 'accept-quest', questId: 'q-gather' })).toEqual({ ok: false, reason: 'quest-active' })
    expect(game.dispatch({ type: 'accept-quest', questId: 'q-slay' })).toEqual({ ok: false, reason: 'quest-active' })

    expect(game.drainEvents()).toEqual([])
  })

  it('建角前下指令被拒為 no-character', () => {
    const game = createTestGame(questWorld(), { monsterKinds: questKinds, items: questTestItems, quests: testQuests })

    expect(game.dispatch({ type: 'accept-quest', questId: 'q-slay' })).toEqual({ ok: false, reason: 'no-character' })
    expect(game.snapshot().quests).toEqual([])
  })
})

describe('等級任務：擊殺型的進度', () => {
  it('只計接取之後的擊殺，每次發進度事件（目前、需要、是否達成），達成後不再累計', () => {
    const game = startGame()
    enterField(game)
    slay(game, 1)
    backToSettlement(game)
    game.dispatch({ type: 'accept-quest', questId: 'q-slay' })
    game.drainEvents()
    enterField(game)

    const first = slay(game, 1)
    const second = slay(game, 2)

    expect(questEvents(first)).toEqual([{ type: 'quest-progress', questId: 'q-slay', name: '清掃獵場', current: 1, required: 2, done: false }])
    expect(questEvents(second)).toEqual([{ type: 'quest-progress', questId: 'q-slay', name: '清掃獵場', current: 2, required: 2, done: true }])
    expect(first.findIndex(event => event.type === 'quest-progress') + 1).toBe(first.findIndex(event => event.type === 'save-due'))
    expect(statusOf(game, 'q-slay')).toBe('ready')
    const again = collectUntil(game, events => events.some(event => event.type === 'monster-respawned' && event.monsterId === 1))
    expect(again.some(event => event.type === 'monster-respawned')).toBe(true)
    expect(questEvents(slay(game, 1))).toEqual([])
    expect(game.snapshot().quests[0]).toMatchObject({ progress: 2, required: 2, status: 'ready' })
  })

  it('不是任務指定的種類不算', () => {
    const game = startGame()
    game.dispatch({ type: 'accept-quest', questId: 'q-slay' })
    enterField(game)

    expect(questEvents(slay(game, 3))).toEqual([])
    expect(game.snapshot().quests[0]).toMatchObject({ progress: 0, status: 'active' })
  })
})

describe('等級任務：收集型與任務道具的掉落', () => {
  it('進行中且還沒收集夠才掉：撿起來發進度，收集夠了之後不再掉', () => {
    const game = startGame()
    game.dispatch({ type: 'accept-quest', questId: 'q-gather' })
    enterField(game)

    const first = slayAndPick(game, 1)
    const second = slayAndPick(game, 2)

    expect(first.filter(event => event.type === 'loot-dropped')).toHaveLength(1)
    expect(questEvents(first)).toEqual([{ type: 'quest-progress', questId: 'q-gather', name: '拾遺', current: 1, required: 2, done: false }])
    expect(questEvents(second)).toEqual([{ type: 'quest-progress', questId: 'q-gather', name: '拾遺', current: 2, required: 2, done: true }])
    expect(statusOf(game, 'q-gather')).toBe('ready')
    collectUntil(game, events => events.some(event => event.type === 'monster-respawned' && event.monsterId === 1))
    expect(slay(game, 1).filter(event => event.type === 'loot-dropped')).toEqual([])
  })

  it('沒有進行中的收集任務時不掉：不在條件內的條目不取亂數（抽的次數和沒有掉寶表一樣，也沒有任務表時同理）', () => {
    const draws = (kinds: typeof questKinds) => {
      let count = 0
      const game = startGame([], { monsterKinds: kinds, quests: [], random: () => { count += 1; return 0.1 } })
      enterField(game)
      count = 0
      const events = slay(game, 1)
      return { count, drops: events.filter(event => event.type === 'loot-dropped') }
    }

    const withTable = draws(questKinds)
    const bare = draws({ ...questKinds, dummy: { ...questKinds.dummy, loot: undefined } })

    expect(withTable.drops).toEqual([])
    expect(withTable.count).toBe(bare.count)
  })

  it('任務道具只在進行中的收集任務才掉：還沒接取、或進行中的是擊殺任務，都不掉', () => {
    const idle = startGame()
    enterField(idle)
    expect(slay(idle, 1).filter(event => event.type === 'loot-dropped')).toEqual([])

    const slaying = startGame()
    slaying.dispatch({ type: 'accept-quest', questId: 'q-slay' })
    enterField(slaying)
    expect(slay(slaying, 1).filter(event => event.type === 'loot-dropped')).toEqual([])
  })

  it('任務道具的機率是 min(1, 基礎 × 掉寶倍率)：0.3 的條目 2 倍掉寶才抽得中 0.5，1 倍抽不中', () => {
    const dropsAt = (drop: number) => {
      const half = { ...questKinds, dummy: { ...questKinds.dummy, loot: { entries: [{ itemId: 'relic' }] } } }
      const game = startGame([], { monsterKinds: half, rates: { drop }, random: scriptedRandom(0.1, 0.5, 0.5) })
      game.dispatch({ type: 'accept-quest', questId: 'q-gather' })
      enterField(game)
      return slay(game, 1).filter(event => event.type === 'loot-dropped').length
    }

    expect(dropsAt(1)).toBe(0)
    expect(dropsAt(2)).toBe(1)
  })

  it('收集型的進度由背包裡的數量推導：接取時手上已有就算進去，多的不計', () => {
    const game = startGame([{ itemId: 'relic', quantity: 3 }])

    game.dispatch({ type: 'accept-quest', questId: 'q-gather' })

    expect(game.snapshot().quests[1]).toMatchObject({ progress: 2, required: 2, status: 'ready' })
  })

  it('任務道具不能賣、存、丟、用，也放不上快捷欄', () => {
    const game = startGame([{ itemId: 'relic', quantity: 1 }])
    standAt(game, 4, 1)

    expect(game.dispatch({ type: 'sell', itemId: 'relic' })).toEqual({ ok: false, reason: 'item-bound' })
    expect(game.dispatch({ type: 'deposit', itemId: 'relic' })).toEqual({ ok: false, reason: 'item-bound' })
    expect(game.dispatch({ type: 'drop', itemId: 'relic' })).toEqual({ ok: false, reason: 'item-bound' })
    expect(game.dispatch({ type: 'use-item', itemId: 'relic' })).toEqual({ ok: false, reason: 'not-usable' })
    expect(game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'item', itemId: 'relic' } })).toEqual({ ok: false, reason: 'not-usable' })
    expect(game.snapshot().inventory.pack.map(({ item, quantity }) => [item.id, item.bound, item.quest, item.weight, quantity])).toEqual([['relic', true, true, 1, 1]])
  })
})

describe('等級任務：回報', () => {
  it('目標達成後在 NPC 旁回報：領到獎勵（裝備是強化階 0 的實例）、消耗任務道具、標記完成，再接被拒', () => {
    const game = startGame([{ itemId: 'relic', quantity: 3 }])
    game.dispatch({ type: 'accept-quest', questId: 'q-gather' })
    game.drainEvents()

    expect(game.dispatch({ type: 'report-quest', questId: 'q-gather' })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([
      { type: 'quest-completed', questId: 'q-gather', name: '拾遺', rewards: [{ itemId: 'guardBook', enhancement: 0, name: '護身書', rarity: 'uncommon', quantity: 1 }] },
      { type: 'save-due' },
    ])
    expect(game.snapshot().inventory.pack.map(({ item, quantity }) => [item.id, quantity])).toEqual([['guardBook', 1]])
    expect(game.snapshot().quests[1]).toMatchObject({ status: 'done', progress: 2 })
    expect(game.dispatch({ type: 'accept-quest', questId: 'q-gather' })).toEqual({ ok: false, reason: 'quest-done' })
  })

  it('擊殺型任務回報：獎勵可以給數量，領完技能書放進背包', () => {
    const game = startGame([], { character: { level: 5 } })
    game.dispatch({ type: 'accept-quest', questId: 'q-late' })
    enterField(game)
    slay(game, 3)
    backToSettlement(game)

    expect(game.dispatch({ type: 'report-quest', questId: 'q-late' })).toEqual({ ok: true })

    expect(game.snapshot().inventory.pack.map(({ item, quantity }) => [item.id, item.enhancement, quantity])).toEqual([['rallyBook', 0, 2]])
  })

  it('裝備獎勵進背包：強化階 0、稀有、職業限定', () => {
    const game = startGame()
    game.dispatch({ type: 'accept-quest', questId: 'q-slay' })
    enterField(game)
    slay(game, 1)
    slay(game, 2)
    backToSettlement(game)

    expect(game.dispatch({ type: 'report-quest', questId: 'q-slay' })).toEqual({ ok: true })

    expect(game.snapshot().inventory.pack.map(({ item, quantity }) => [item.id, item.enhancement, item.rarity, item.classRestriction, quantity])).toEqual([['wardenBlade', 0, 'rare', ['warden'], 1]])
  })

  it('被拒：不在進行中、目標未達成、離 NPC 太遠、任務不存在；全都不改狀態', () => {
    const game = startGame([{ itemId: 'relic', quantity: 1 }])

    expect(game.dispatch({ type: 'report-quest', questId: 'q-gather' })).toEqual({ ok: false, reason: 'quest-not-active' })
    game.dispatch({ type: 'accept-quest', questId: 'q-gather' })
    game.drainEvents()
    expect(game.dispatch({ type: 'report-quest', questId: 'q-gather' })).toEqual({ ok: false, reason: 'objective-unmet' })
    expect(game.dispatch({ type: 'report-quest', questId: 'nowhere' })).toEqual({ ok: false, reason: 'quest-not-found' })
    enterField(game)
    expect(game.dispatch({ type: 'report-quest', questId: 'q-gather' })).toEqual({ ok: false, reason: 'out-of-reach' })

    expect(game.drainEvents()).toEqual([])
    expect(game.snapshot().inventory.pack.map(({ item, quantity }) => [item.id, quantity])).toEqual([['relic', 1]])
  })

  it('負重滿載時回報被拒，任務與任務道具都保留；清出空間後可以回報', () => {
    const game = startGame([{ itemId: 'relic', quantity: 2 }, { itemId: 'shell', quantity: 200 }])
    game.dispatch({ type: 'accept-quest', questId: 'q-gather' })
    game.drainEvents()

    expect(game.snapshot().inventory.load).toBe('full')
    expect(game.dispatch({ type: 'report-quest', questId: 'q-gather' })).toEqual({ ok: false, reason: 'load-full' })
    expect(game.drainEvents()).toEqual([])
    expect(statusOf(game, 'q-gather')).toBe('ready')
    expect(game.snapshot().inventory.pack.find(({ item }) => item.id === 'relic')?.quantity).toBe(2)

    game.dispatch({ type: 'drop', itemId: 'shell', quantity: 200 })
    expect(game.dispatch({ type: 'report-quest', questId: 'q-gather' })).toEqual({ ok: true })
  })

})

describe('等級任務：放棄', () => {
  it('不必靠近 NPC：清掉進度與任務道具、發放棄與存檔事件，之後可以重新接取（擊殺計數從 0 起算）', () => {
    const game = startGame([{ itemId: 'relic', quantity: 1 }])
    game.dispatch({ type: 'accept-quest', questId: 'q-slay' })
    enterField(game)
    slay(game, 1)
    game.drainEvents()

    expect(game.dispatch({ type: 'abandon-quest', questId: 'q-slay' })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'quest-abandoned', questId: 'q-slay', name: '清掃獵場' }, { type: 'save-due' }])
    backToSettlement(game)
    expect(statusOf(game, 'q-slay')).toBe('available')
    game.dispatch({ type: 'accept-quest', questId: 'q-slay' })
    expect(game.snapshot().quests[0]).toMatchObject({ status: 'active', progress: 0 })
  })

  it('放棄收集任務會清掉背包裡所有任務道具', () => {
    const game = startGame([{ itemId: 'relic', quantity: 1 }, { itemId: 'shell', quantity: 1 }])
    game.dispatch({ type: 'accept-quest', questId: 'q-gather' })

    game.dispatch({ type: 'abandon-quest', questId: 'q-gather' })

    expect(game.snapshot().inventory.pack.map(({ item }) => item.id)).toEqual(['shell'])
  })

  it('不在進行中或任務不存在：被拒', () => {
    const game = startGame()

    expect(game.dispatch({ type: 'abandon-quest', questId: 'q-slay' })).toEqual({ ok: false, reason: 'quest-not-active' })
    expect(game.dispatch({ type: 'abandon-quest', questId: 'nowhere' })).toEqual({ ok: false, reason: 'quest-not-found' })
    expect(game.drainEvents()).toEqual([])
  })
})

describe('等級任務：死亡', () => {
  it('死亡只掉裝備：任務道具與任務道具以外的背包內容都留著', () => {
    const wolf = monsterKind({ behaviour: 'aggressive', sightRange: 5, attack: 1000, attackIntervalMs: 1000 })
    const arena = singleMapWorld(parseMap(['..........'], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 5, y: 0 } }]))
    const game = createGameWithInventory(arena, { gold: 0, pack: [{ itemId: 'relic', quantity: 2 }], ...wearing({ weapon: 'blade' }) }, { monsterKinds: { wolf }, items: questTestItems, character: { level: 11 }, random: scriptedRandom(0.5, 0.5, 0, 0) })

    const events = collectUntil(game, found => found.some(event => event.type === 'player-died'))

    expect(events.find(event => event.type === 'player-died')).toMatchObject({ dropped: { itemId: 'blade' } })
    expect(game.snapshot().inventory.pack.map(({ item, quantity }) => [item.id, quantity])).toEqual([['relic', 2]])
  })
})

it('自動收進背包時每次只推進收集一次，足量後停止掉落', () => {
  const save = startGame().save(new Date())!
  const options = gameOptionsOf(questWorld(), { monsterKinds: questKinds, items: questTestItems, quests: testQuests })
  const game = createGame({ ...options, save, autoCollectLoot: true })
  game.dispatch({ type: 'accept-quest', questId: 'q-gather' })
  enterField(game)
  for (const id of [1, 2]) {
    const events = slay(game, id)
    expect(events.filter(e => e.type === 'loot-bagged')).toHaveLength(1)
    expect(questEvents(events)).toMatchObject([{ type: 'quest-progress', current: id }])
  }
  expect(statusOf(game, 'q-gather')).toBe('ready')
  collectUntil(game, events => events.some(e => e.type === 'monster-respawned' && e.monsterId === 1))
  expect(slay(game, 1).filter(e => e.type === 'loot-bagged')).toHaveLength(0)
  expect(game.snapshot().groundItems).toEqual([])
})
