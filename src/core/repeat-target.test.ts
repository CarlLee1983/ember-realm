import { expect, it } from 'vitest'
import { adventureClasses } from '../adventure'
import { items } from '../data/items'
import { skills } from '../data/skills'
import { parseMap } from './map'
import { createGame } from './game'
import { createGameWithCharacter, gameOptionsOf, monsterKind } from './test-support'

const spawn = { x: 8, y: 0 }
const at = { x: 10, y: 0 }
const options = { classes: adventureClasses, items, skills, monsterKinds: { dummy: monsterKind({ maxHp: 200 }) } }

it.each([
  { command: { type: 'attack', monsterId: 1 }, action: 'attack' },
  { command: { type: 'interact', npcId: 'guide' }, action: 'npc-interacted' },
  { command: { type: 'pick-up', groundItemId: 1 }, action: 'picked-up' },
] as const)('步行時每隔 110 毫秒連點同一個目標，站定才完成 $action', ({ command, action }) => {
  const map = parseMap(['............'], spawn, command.type === 'attack' ? [{ at, kind: 'dummy' }] : [], {
    npcs: command.type === 'interact' ? [{ id: 'guide', role: 'priest', name: '祭司', at }] : [],
  })
  const initial = createGameWithCharacter(map, options)
  const save = initial.save(new Date('2026-12-15T00:00:00Z'))!
  const game = command.type === 'pick-up' ? createGame({
    ...gameOptionsOf(map, options),
    save: { ...save, groundItems: [{ ...at, mapId: 'main', remainingMs: 30000, loot: { kind: 'gold', amount: 5 } }] },
  }) : initial
  for (const elapsed of [110, 110, 20]) {
    expect(game.dispatch(command)).toEqual({ ok: true })
    game.advance(elapsed)
  }
  expect(game.snapshot().player.x).toBe(9)
  expect(game.drainEvents().map(event => event.type)).not.toContain(action)
  game.advance(10)
  expect(game.drainEvents().map(event => event.type)).toContain(action)
})

it('步行中改點另一個目標，立即放棄原本的追擊', () => {
  const map = parseMap(['............'], spawn, [{ at, kind: 'dummy' }], {
    npcs: [{ id: 'guide', role: 'priest', name: '祭司', at: { x: 6, y: 0 } }],
  })
  const game = createGameWithCharacter(map, options)
  game.dispatch({ type: 'attack', monsterId: 1 })
  game.advance(60)
  game.dispatch({ type: 'interact', npcId: 'guide' })
  game.advance(310)
  expect(game.snapshot().player).toMatchObject({ x: 7, target: null })
  const events = game.drainEvents().map(event => event.type)
  expect(events).toContain('npc-interacted')
  expect(events).not.toContain('attack')
})

it('未採用定時步行的角色仍按原規則從所在格中心重新尋路', () => {
  const game = createGameWithCharacter(parseMap(['............'], spawn))
  const move = () => game.dispatch({ type: 'move', to: at })
  move()
  game.advance(60)
  move()
  game.advance(60)
  expect(game.snapshot().player.x).toBeCloseTo(spawn.x)
})
