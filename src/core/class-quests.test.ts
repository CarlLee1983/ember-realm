import { describe, expect, it } from 'vitest'
import { balanceStrategies } from '../data/balance-strategies'
import { classes } from '../data/classes'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { quests as formalQuests, type QuestDef } from '../data/quests'
import { skills } from '../data/skills'
import type { GameEvent } from './events'
import { world } from '../data/world'
import { createGame, type Game } from './game'
import { parseSave } from './save'
import { bossKind, collectUntil, createGameWithInventory, gameOptionsOf, monsterKind, noGear, saveGear, wearing, type PackFixture, type TestGameOptions } from './test-support'
import { questWorld } from './test-quests'

/**
 * 執燈者的三個等級任務與焰語者 27 級任務多給的高階召喚書（見 GLOSSARY「等級任務」），用正式的任務、道具、職業與技能資料：
 * 專屬裝備是強化階 0 的稀有裝備、招牌書到學習等級才學得會、滿載時回報被拒且任務保留。
 * 任務 NPC 與擊殺目標換成測試世界的長老與木樁（擊殺數縮成 1），其餘照正式資料。
 */

const questOf = (id: string): QuestDef => {
  const quest = formalQuests.find(candidate => candidate.id === id)
  if (!quest) throw new Error(`沒有任務 ${id}`)
  return { ...quest, npc: 'elder', objective: quest.objective.kind === 'kill' ? { ...quest.objective, monster: 'dummy', quantity: 1 } : quest.objective }
}

function start(classId: string, level: number, questId: string, pack: readonly PackFixture[] = [], options: TestGameOptions = {}): Game {
  const quest = questOf(questId)
  const dummy = monsterKind({ maxHp: 1, attackIntervalMs: 600_000, ...(quest.objective.kind === 'collect' ? { loot: { entries: [{ itemId: quest.objective.itemId, ratio: 4 }] } } : {}) })
  const points = classId === 'lampbearer' ? { str: 2, dex: 2, con: 3, int: 5, spi: 3 } : { str: 0, dex: 2, con: 0, int: 8, spi: 6 }
  return createGameWithInventory(questWorld(), { gold: 0, pack, ...noGear }, { items, skills, classes, classId, points, monsterKinds: { dummy, wisp: dummy, boss: bossKind() }, quests: [quest], character: { level }, ...options })
}

/** 到野外打倒第一隻木樁，回到據點長老旁。 */
function slayDummy(game: Game) {
  game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
  collectUntil(game, () => game.snapshot().mapId === 'fieldA')
  game.dispatch({ type: 'attack', monsterId: 1 })
  collectUntil(game, events => events.some(event => event.type === 'killed'))
  game.dispatch({ type: 'move', to: { x: 0, y: 0 } })
  collectUntil(game, () => game.snapshot().mapId === 'alpha')
  game.dispatch({ type: 'move', to: { x: 4, y: 1 } })
  game.advance(4000)
  game.drainEvents()
}

const packOf = (game: Game) => game.snapshot().inventory.pack.map(({ item, quantity }) => [item.id, item.enhancement, quantity])
const completed = (events: readonly GameEvent[]) => events.flatMap(event => (event.type === 'quest-completed' ? [event.questId] : []))

describe('執燈者的等級任務', () => {
  it('15 級：收集八片鏽爪碎片，回報領到引燈杖（稀有、限定執燈者、強化階 0）', () => {
    const game = start('lampbearer', 15, 'lampbearer-rust-wick', [{ itemId: 'rust-claw-shard', quantity: 8 }])

    expect(game.dispatch({ type: 'accept-quest', questId: 'lampbearer-rust-wick' })).toEqual({ ok: true })
    expect(game.dispatch({ type: 'report-quest', questId: 'lampbearer-rust-wick' })).toEqual({ ok: true })

    expect(packOf(game)).toEqual([['lampbearer-lampstaff', 0, 1]])
    expect(game.snapshot().inventory.pack[0]?.item).toMatchObject({ rarity: 'rare', classRestriction: ['lampbearer'], minLevel: 15 })
    expect(completed(game.drainEvents())).toEqual(['lampbearer-rust-wick'])
  })

  it('27 級：擊殺目標怪物，回報領到長明袍', () => {
    const game = start('lampbearer', 27, 'lampbearer-marsh-lantern')

    game.dispatch({ type: 'accept-quest', questId: 'lampbearer-marsh-lantern' })
    slayDummy(game)

    expect(game.dispatch({ type: 'report-quest', questId: 'lampbearer-marsh-lantern' })).toEqual({ ok: true })
    expect(packOf(game)).toEqual([['lampbearer-lanternrobe', 0, 1]])
  })

  it('41 級：收集十枚熄燈殘芯，回報領到長明墜與眾燈齊明的書，書 41 級學得會', () => {
    const game = start('lampbearer', 41, 'lampbearer-temple-wick', [{ itemId: 'dead-wick', quantity: 10 }])

    game.dispatch({ type: 'accept-quest', questId: 'lampbearer-temple-wick' })
    expect(game.dispatch({ type: 'report-quest', questId: 'lampbearer-temple-wick' })).toEqual({ ok: true })

    expect(packOf(game)).toEqual([['lampbearer-wick-pendant', 0, 1], ['book-all-lamps', 0, 1]])
    expect(game.dispatch({ type: 'use-item', itemId: 'book-all-lamps' })).toEqual({ ok: true })
    expect(game.snapshot().skills.map(skill => skill.id)).toContain('all-lamps')
  })

  it('眾燈齊明的書 40 級讀不了、書不消耗', () => {
    const game = start('lampbearer', 40, 'lampbearer-temple-wick', [{ itemId: 'book-all-lamps', quantity: 1 }])

    expect(game.dispatch({ type: 'use-item', itemId: 'book-all-lamps' })).toEqual({ ok: false, reason: 'level-too-low' })
    expect(packOf(game)).toEqual([['book-all-lamps', 0, 1]])
  })

  it('等級不足的節點不能接取；別的職業看不到執燈者的任務', () => {
    const low = start('lampbearer', 14, 'lampbearer-rust-wick')
    expect(low.dispatch({ type: 'accept-quest', questId: 'lampbearer-rust-wick' })).toEqual({ ok: false, reason: 'level-too-low' })

    const other = start('flamespeaker', 15, 'lampbearer-rust-wick')
    expect(other.snapshot().quests).toEqual([])
    expect(other.dispatch({ type: 'accept-quest', questId: 'lampbearer-rust-wick' })).toEqual({ ok: false, reason: 'class-mismatch' })
  })

  it('負重滿載時回報被拒，任務與任務道具保留', () => {
    const game = start('lampbearer', 15, 'lampbearer-rust-wick', [{ itemId: 'rust-claw-shard', quantity: 8 }, { itemId: 'ash-shell', quantity: 400 }])
    game.dispatch({ type: 'accept-quest', questId: 'lampbearer-rust-wick' })

    expect(game.snapshot().inventory.load).toBe('full')
    expect(game.dispatch({ type: 'report-quest', questId: 'lampbearer-rust-wick' })).toEqual({ ok: false, reason: 'load-full' })
    expect(game.snapshot().quests[0]).toMatchObject({ id: 'lampbearer-rust-wick', status: 'ready' })
    expect(game.snapshot().inventory.pack.find(({ item }) => item.id === 'rust-claw-shard')?.quantity).toBe(8)
  })
})

describe('焰語者 27 級任務多給的高階召喚書', () => {
  it('回報領到燼絲長袍與喚爐心幽魂的書；書 37 級讀不了、38 級學得會', () => {
    const game = start('flamespeaker', 27, 'flamespeaker-marsh-purge')
    game.dispatch({ type: 'accept-quest', questId: 'flamespeaker-marsh-purge' })
    slayDummy(game)

    expect(game.dispatch({ type: 'report-quest', questId: 'flamespeaker-marsh-purge' })).toEqual({ ok: true })
    expect(packOf(game)).toEqual([['flamespeaker-embersilk', 0, 1], ['book-call-forge-wraith', 0, 1]])
    expect(game.dispatch({ type: 'use-item', itemId: 'book-call-forge-wraith' })).toEqual({ ok: false, reason: 'level-too-low' })

    const ready = start('flamespeaker', 38, 'flamespeaker-marsh-purge', [{ itemId: 'book-call-forge-wraith', quantity: 1 }])
    expect(ready.dispatch({ type: 'use-item', itemId: 'book-call-forge-wraith' })).toEqual({ ok: true })
    expect(ready.snapshot().skills.map(skill => skill.id)).toContain('call-forge-wraith')
  })
})

describe('引燈港的等級任務', () => {
  function reportAtPort(classId: string, level: number, itemId: string, quantity: number, reward: string) {
    const quest = formalQuests.find(q => q.classId === classId && q.level === level)
    expect(quest).toMatchObject({ npc: 'port-lamplighter', objective: { kind: 'collect', itemId, quantity } })
    const questId = quest!.id
    const options = { items, skills, classes, monsterKinds, quests: formalQuests, classId, points: balanceStrategies[classId]!.creation, character: { level } }
    const base = createGameWithInventory(world, { gold: 0, pack: [{ itemId, quantity }], ...wearing({ ring: ['hearth-ring', null] }) }, options)
    const save = base.save(new Date('2026-12-20T00:00:00Z'))!
    const before = createGame({ ...gameOptionsOf(world, options), save: { ...save, player: { mapId: 'port', x: 13, y: 9 } } })
    expect(before.dispatch({ type: 'accept-quest', questId })).toEqual({ ok: true })
    const parsed = parseSave(before.save(new Date('2026-12-20T00:00:00Z')), classes, { ...saveGear, items })
    if (!parsed.ok) throw new Error(JSON.stringify(parsed))
    const game = createGame({ ...gameOptionsOf(world, options), save: parsed.save })
    expect(game.snapshot().mapId).toBe('port')
    expect(game.dispatch({ type: 'report-quest', questId })).toEqual({ ok: true })
    expect(packOf(game)).toEqual([[reward, 0, 1]])
    expect(game.snapshot().inventory.pack[0]?.item).toMatchObject({ rarity: 'rare', classRestriction: [classId], minLevel: level })
    return game
  }

  it.each([
    ['warden', 'warden-salt-gauntlets'],
    ['ashhunter', 'ashhunter-salt-bow'],
    ['flamespeaker', 'flamespeaker-salt-staff'],
    ['smokewalker', 'smokewalker-salt-daggers'],
    ['bladedancer', 'bladedancer-salt-whirlblade'],
    ['lampbearer', 'lampbearer-salt-lampstaff'],
  ] as const)('%s 不必先完成舊任務，50 級交六片鹽玻璃換專屬裝備', (classId, reward) => {
    reportAtPort(classId, 50, 'salt-glass', 6, reward)
  })

  it.each(['warden', 'ashhunter', 'flamespeaker', 'smokewalker', 'bladedancer', 'lampbearer'])(
    '%s 65 級交八片舊燈鏡，重載後仍能領戒指並與歸途戒指同戴', classId => {
      const itemId = classId + '-beacon-ring'
      const game = reportAtPort(classId, 65, 'old-lens', 8, itemId)
      expect(game.dispatch({ type: 'equip', itemId, slot: 'ring', index: 1 })).toEqual({ ok: true })
      expect(game.snapshot().inventory.equipment.ring).toMatchObject([{ id: 'hearth-ring' }, { id: itemId }])
    })
})
