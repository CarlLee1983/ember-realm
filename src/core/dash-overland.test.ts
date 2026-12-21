import { expect, it } from 'vitest'
import { classes } from '../data/classes'
import { huntKinds, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { zoneFixture } from './balance-fixture'
import { balanceGear } from './balance-game'
import { executeCommand } from './commands'
import { toWorld, withOverland } from './overland'
import { mulberry32 } from './random'
import { createSession, replaceMonster } from './session'
import { step } from './tick'
import { STEP_MS } from './timing'

function dashAtPortal(overland: boolean, mapId: 'wastes' | 'crypt') {
  const world = overland ? withOverland(huntWorld) : huntWorld
  const session = createSession({
    ...balanceGear, equipmentSlots: balanceGear.slots, world, monsterKinds: huntKinds, skills, classes, quests, random: mulberry32(1),
    save: { ...zoneFixture('smokewalker', 'scorch-canyon'), player: mapId === 'crypt' ? { mapId, x: 3, y: 3 } : { mapId, x: 15, y: 51 } },
  })
  const golem = session.monsters.find(m => m.kind === (mapId === 'crypt' ? 'anvil-back' : 'ruin-golem'))!
  replaceMonster(session, { ...golem, position: mapId === 'crypt' ? { x: 1, y: 3 } : toWorld(world, 'wastes', { x: 11, y: 51 }) })
  expect(executeCommand(session, { type: 'attack', monsterId: golem.id })).toEqual({ ok: true })
  expect(executeCommand(session, { type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'shadow-step' } })).toEqual({ ok: true })
  expect(executeCommand(session, { type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
  return { session, golem }
}

it('戶外迅影在礦坑門前停下，保留目標，明確走入才換圖', () => {
  const { session, golem } = dashAtPortal(true, 'wastes')
  expect(session.player.position).toEqual({ x: 15, y: 155 })
  step(session)
  expect(session.mapId).toBe('wastes')
  expect(session.target).toBe(golem.id)
  expect(executeCommand(session, { type: 'move', to: { x: 14, y: 155 } })).toEqual({ ok: true })
  for (let i = 0; i < 12; i++) step(session)
  expect(session.mapId).toBe('mine')
})

it('連續戶外模式下墓廊內迅影避開出口，保留目標，明確走入才回到地城', () => {
  const { session, golem } = dashAtPortal(true, 'crypt')
  expect(session.player.position).toEqual({ x: 3, y: 3 })
  for (let ms = 0; ms < 1000; ms += STEP_MS) step(session)
  expect(session.mapId).toBe('crypt')
  expect(session.target).toBe(golem.id)
  expect(executeCommand(session, { type: 'move', to: { x: 2, y: 3 } })).toEqual({ ok: true })
  for (let i = 0; i < 12; i++) step(session)
  expect(session.mapId).toBe('dungeon')
})

it('未啟用連續戶外時仍保留原本的迅影落點與切換', () => {
  const { session } = dashAtPortal(false, 'wastes')
  expect(session.player.position).toEqual({ x: 12, y: 51 })
  step(session)
  expect(session.mapId).toBe('mine')
})
