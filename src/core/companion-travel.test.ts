import { describe, expect, it } from 'vitest'
import { cast, createCompanionGame } from './test-companions'
import { bossKind, collectUntil, monsterKind, noGear } from './test-support'
import { twoTownWorld } from './test-worlds'

const kinds = { dummy: monsterKind({ maxHp: 40 }), boss: bossKind() }
const purse = { gold: 0, pack: [{ itemId: 'scroll', quantity: 2 }], ...noGear }

function inField() {
  const game = createCompanionGame(twoTownWorld(), { monsterKinds: kinds, character: { level: 10 } }, purse)
  game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
  collectUntil(game, found => found.some(event => event.type === 'map-changed'))
  return game
}

describe('同伴跟著玩家換地圖', () => {
  it('走傳送點：同伴在新地圖出現在玩家旁，沒有被留在原地圖，時限照常倒數', () => {
    const game = createCompanionGame(twoTownWorld(), { monsterKinds: kinds, character: { level: 10 } }, purse)
    cast(game, 'conjure')
    game.advance(5000)

    game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
    collectUntil(game, found => found.some(event => event.type === 'map-changed'))

    const { mapId, player, companions } = game.snapshot()
    expect(mapId).toBe('fieldA')
    expect(companions).toHaveLength(1)
    expect(companions[0]).toMatchObject({ pending: false })
    expect(Math.max(Math.abs((companions[0]?.x ?? 99) - player.x), Math.abs((companions[0]?.y ?? 99) - player.y))).toBeLessThanOrEqual(3)
    expect(companions[0]?.remainingMs).toBeLessThan(55_000)
  })

  it('回城卷軸：同伴跟著回據點；回據點的兩種路徑（換地圖、同地圖）都帶著', () => {
    const game = inField()
    cast(game, 'conjure')

    expect(game.dispatch({ type: 'use-item', itemId: 'scroll' })).toEqual({ ok: true })

    expect(game.snapshot().mapId).toBe('alpha')
    expect(game.snapshot().companions).toHaveLength(1)
    expect(game.snapshot().companions[0]?.pending).toBe(false)

    game.dispatch({ type: 'use-item', itemId: 'scroll' })
    expect(game.snapshot().mapId).toBe('alpha')
    expect(game.snapshot().companions).toHaveLength(1)
  })

  it('傳送到別的據點：同伴一起到', () => {
    const game = inField()
    cast(game, 'conjure')
    game.dispatch({ type: 'move', to: { x: 11, y: 0 } })
    collectUntil(game, found => found.some(event => event.type === 'map-changed'))

    expect(game.snapshot().mapId).toBe('beta')
    expect(game.snapshot().companions).toHaveLength(1)
  })
})
