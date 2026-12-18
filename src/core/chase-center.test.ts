import { expect, it } from 'vitest'
import { parseMap } from './map'
import { createGameWithCharacter, monsterKind } from './test-support'

const goal = { x: 1, y: 0 }
const map = parseMap(['...'], { x: 0, y: 0 }, [{ kind: 'dummy', at: goal }])
const dummy = monsterKind({ maxHp: 1, loot: { entries: [{ itemId: 'shell', ratio: 4 }] } })

it.each(['attack', 'pick-up'] as const)('剛走進目標格改下 %s，繼續走到格心並完成動作', action => {
  const game = createGameWithCharacter(map, { monsterKinds: { dummy }, random: () => 0.5, hitReactions: true })
  if (action === 'pick-up') {
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.advance(100)
    expect(game.snapshot().player.x).toBe(0)
    expect(game.snapshot().groundItems).toHaveLength(1)
  }
  game.dispatch({ type: 'move', to: goal })
  game.advance(120)
  expect(game.snapshot().player.x).toBeCloseTo(0.6)
  const result = action === 'attack'
    ? game.dispatch({ type: 'attack', monsterId: 1 })
    : game.dispatch({ type: 'pick-up', groundItemId: 1 })
  expect(result).toEqual({ ok: true })
  game.advance(300)
  const { player, monsters, inventory } = game.snapshot()
  expect(player).toMatchObject({ ...goal, target: null, pickupTarget: null })
  expect(monsters).toHaveLength(0)
  if (action === 'pick-up') expect(inventory.pack).toMatchObject([{ item: { id: 'shell' }, quantity: 1 }])
})

it('還在相鄰格時改下攻擊，回到原格格心，不踏入怪物那一格', () => {
  const game = createGameWithCharacter(map, { monsterKinds: { dummy }, random: () => 0.5 })
  game.dispatch({ type: 'move', to: goal })
  game.advance(80)
  expect(game.snapshot().player.x).toBeCloseTo(0.4)
  game.dispatch({ type: 'attack', monsterId: 1 })
  game.advance(300)
  expect(game.snapshot().player.x).toBe(0)
  expect(game.snapshot().monsters).toHaveLength(0)
})
