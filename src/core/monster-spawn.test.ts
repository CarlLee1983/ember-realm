import { expect, it } from 'vitest'
import { parseMap } from './map'
import { bossKind, createGameWithCharacter, monsterKind } from './test-support'

it.each(['dummy', 'boss'])('進場時 %s 的生成點被玩家占住且附近只有安全區，玩家離開才補回同一隻', kind => {
  const at = { x: 0, y: 0 }
  const map = parseMap(['..'], at, kind === 'dummy' ? [{ kind, at }] : [], {
    safeZone: [{ x: 1, y: 0, width: 1, height: 1 }],
    bossSpawns: kind === 'boss' ? [{ id: 'den', kind, at }] : [],
  })
  const game = createGameWithCharacter(map, { monsterKinds: { dummy: monsterKind(), boss: bossKind() } })
  game.advance(100)
  expect(game.snapshot().monsters).toEqual([])
  expect(game.dispatch({ type: 'move', to: { x: 1, y: 0 } }).ok).toBe(true)
  game.advance(500)
  expect(game.snapshot().monsters).toMatchObject([{ id: 1, kind, ...at }])
  expect(game.drainEvents().filter(e => e.type === 'monster-respawned')).toEqual([{ type: 'monster-respawned', monsterId: 1 }])
})
