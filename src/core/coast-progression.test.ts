import { expect, it } from 'vitest'
import { adventureClasses } from '../adventure'
import { items } from '../data/items'
import { skills } from '../data/skills'
import { createGame, type Game } from './game'
import { parseMap } from './map'
import { parseSaveText } from './save'
import { cast } from './test-companions'
import { collectUntil, createGameWithInventory, gameOptionsOf, monsterKind, noGear, saveGear, scriptedRandom } from './test-support'

const arena = parseMap(['............', '............', '............'], { x: 0, y: 1 }, [
  { kind: 'first', at: { x: 1, y: 1 } },
  { kind: 'last', at: { x: 2, y: 1 } },
  { kind: 'wolf', at: { x: 11, y: 1 } },
], { npcs: [{ id: 'priest', role: 'priest', name: '祭司', at: { x: 0, y: 0 } }] })
const options = {
  classes: adventureClasses, items, skills, random: scriptedRandom(0.5),
  monsterKinds: {
    first: monsterKind({ maxHp: 1, exp: 1_796_344_452 }),
    last: monsterKind({ maxHp: 1, exp: 148_638_540 }),
    wolf: monsterKind({ behaviour: 'aggressive', sightRange: 4, attack: 10_000, hit: 500 }),
  },
}
const inventory = { ...noGear, pack: [], gold: 1_000_000 }

function kill(game: Game, monsterId: number) {
  expect(game.dispatch({ type: 'attack', monsterId })).toEqual({ ok: true })
  return collectUntil(game, events => events.some(event => event.type === 'killed'))
}

it('50 級升到 70 級共得 20 點，重載後死亡與復原改變名額，重升不再給點', () => {
  const game = createGameWithInventory(arena, inventory, { ...options, character: { level: 50 } })
  kill(game, 1)
  expect(game.snapshot().character).toMatchObject({ level: 69, exp: 0, unspentPoints: 19 })
  expect(game.snapshot().companionSlots.total).toBe(4)
  expect(kill(game, 2)).toContainEqual({ type: 'level-up', newLevel: 70, pointsGained: 1 })
  expect(game.snapshot().companionSlots.total).toBe(5)

  const parsed = parseSaveText(JSON.stringify(game.save(new Date(0))), adventureClasses, { ...saveGear, items })
  if (!parsed.ok) throw new Error(parsed.detail ?? parsed.reason)
  expect(parsed.save).toMatchObject({ version: 8, experienceCurveVersion: 2 })
  const loaded = createGame({ ...gameOptionsOf(arena, options), save: parsed.save })
  expect(loaded.snapshot()).toMatchObject({ companionSlots: { total: 5 }, character: { level: 70, exp: 0, highestLevel: 70, unspentPoints: 20 } })
  loaded.dispatch({ type: 'move', to: { x: 8, y: 1 } })
  collectUntil(loaded, events => events.some(event => event.type === 'player-died'))
  expect(loaded.snapshot()).toMatchObject({ companionSlots: { total: 4 }, character: { level: 69, highestLevel: 70, unspentPoints: 20 } })
  expect(loaded.dispatch({ type: 'restore-experience', recordId: 1 })).toEqual({ ok: true })
  expect(loaded.drainEvents()).toContainEqual({ type: 'level-up', newLevel: 70, pointsGained: 0 })
  expect(loaded.snapshot()).toMatchObject({ companionSlots: { total: 5 }, character: { level: 70, exp: 0, highestLevel: 70, unspentPoints: 20 } })
})

it('焰語者從 69 升到 70 級後可用第八格召喚，超額整筆拒絕', () => {
  // 正式召喚各只能施放一組，另給一組灰燼僕從填到八格邊界。
  const game = createGameWithInventory(arena, inventory, {
    ...options, classId: 'flamespeaker', points: { str: 0, dex: 0, con: 0, int: 8, spi: 8 },
    skills: { ...skills, reserve: skills['call-ash-thralls'] },
    learned: ['call-ash-thralls', 'reserve', 'call-forge-wraith', 'call-cinder-wisp'],
    character: { level: 69, mp: 300 },
  })
  expect(cast(game, 'call-ash-thralls')).toEqual({ ok: true })
  expect(cast(game, 'reserve', 1)).toEqual({ ok: true })
  expect(game.snapshot().companionSlots).toEqual({ used: 6, total: 7 })
  expect(cast(game, 'call-forge-wraith', 2)).toEqual({ ok: false, reason: 'companion-slots-full' })
  kill(game, 2)
  expect(cast(game, 'call-forge-wraith', 2)).toEqual({ ok: true })
  expect(game.snapshot().companionSlots).toEqual({ used: 8, total: 8 })
  expect(cast(game, 'call-cinder-wisp', 3)).toEqual({ ok: false, reason: 'companion-slots-full' })
  expect(game.snapshot().companions).toHaveLength(7)
})

it('70 級統御加成與職業名額相加後仍受八格限制', () => {
  const slots = (classId: string, int: number) => createGameWithInventory(arena, inventory, {
    ...options, classId, points: { str: 0, dex: 0, con: 0, int, spi: 8 },
    character: { level: 70 }, learned: ['dominion'],
  }).snapshot().companionSlots.total

  expect(slots('lampbearer', 7)).toBe(7)
  // 測試額外讓焰語者學統御，使名額加總超過硬上限。
  expect(slots('flamespeaker', 8)).toBe(8)
})
