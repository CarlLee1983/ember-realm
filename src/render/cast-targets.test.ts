import { expect, it } from 'vitest'
import { parseMap } from '../core/map'
import { createAllyGame, castOn } from '../core/test-allies'
import { cast } from '../core/test-companions'
import { monsterKind } from '../core/test-support'
import { skills } from '../data/skills'
import { castSites } from './cast-targets'

const arena = parseMap(['.......','.......','.......'], {x: 1, y: 1}, [{ kind: 'dummy', at: {x: 5, y: 1} }])
const start = () => createAllyGame(arena, { monsterKinds: { dummy: monsterKind() } })

it('對指定同伴的友方施放只顯示在受益者身上', () => {
  const game = start()
  cast(game, 'conjure')
  const before = game.snapshot()
  game.drainEvents()
  expect(castOn(game, 'shieldOne', before.companions[0].id).ok).toBe(true)
  const after = game.snapshot()
  expect(castSites('shieldOne', game.skills.shieldOne, game.drainEvents(), before, after)).toEqual([after.companions[0]])
})

it('目標死亡時火矢仍飛往最後一格，連擊只顯示一次施法圖', () => {
  const before = start().snapshot()
  const strike = { type: 'attack', attacker: {kind:'player'}, target: {kind:'monster', id:before.monsters[0].id}, hit:true, damage:42 } as const
  expect(castSites('firebolt', skills.firebolt, [strike, strike], before, {...before, monsters: []})).toEqual([before.monsters[0]])
})

it('以自己為中心的攻擊與未施放的被動技能分開處理', () => {
  const before = start().snapshot()
  expect(castSites('draw-flame', skills['draw-flame'], [], before, before)).toEqual([before.player])
  expect(castSites('dominion', skills.dominion, [], before, before)).toEqual([])
})

it('範圍增益只照亮實際受益的玩家與同伴，保留人數上限', () => {
  const game = start()
  expect(cast(game, 'legion').ok).toBe(true)
  const before = game.snapshot()
  game.drainEvents()
  expect(castOn(game, 'bastionPair').ok).toBe(true)
  const after = game.snapshot()
  expect(castSites('bastionPair', game.skills.bastionPair, game.drainEvents(), before, after)).toEqual([after.player, after.companions[0]])
})

it('中毒和同一批事件中的其他反應不多畫一次施法', () => {
  const game = start()
  const now = game.snapshot()
  const target = now.monsters[0]
  const strike = { type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: target.id }, hit: true, damage: 24 } as const
  const secondary = { ...target, x: 4, id: 2 }
  const reaction = { type: 'status-applied', target: { kind: 'monster', id: 2 }, status: 'dot', durationMs: 6000 } as const
  expect(castSites('firebolt', skills.firebolt, [strike, reaction], now, { ...now, monsters: [target, secondary] })).toEqual([target])
})
