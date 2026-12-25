import { expect, it } from 'vitest'
import { classes } from '../data/classes'
import { huntKinds, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { zoneFixture } from './balance-fixture'
import { balanceGear } from './balance-game'
import { executeCommand } from './commands'
import { parseMap } from './map'
import { toWorld, withOverland } from './overland'
import { mulberry32 } from './random'
import { createSession, replaceMonster, type Session } from './session'
import { asSettlement } from './test-worlds'
import { step } from './tick'
import { STEP_MS } from './timing'
import type { World } from './world'

function enter(world: World, player: { mapId: string; x: number; y: number }) {
  return createSession({
    ...balanceGear, equipmentSlots: balanceGear.slots, world, monsterKinds: huntKinds, skills, classes, random: mulberry32(1),
    ...(world.zones.length ? { quests } : {}),
    save: { ...zoneFixture('smokewalker', 'scorch-canyon'), player },
  })
}

/** 鎖定怪物後立刻施放迅影。 */
function dashTo(session: Session, monsterId: number) {
  expect(executeCommand(session, { type: 'attack', monsterId })).toEqual({ ok: true })
  expect(executeCommand(session, { type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'shadow-step' } })).toEqual({ ok: true })
  expect(executeCommand(session, { type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
}

function dashAtMine(overland: boolean) {
  const world = overland ? withOverland(huntWorld) : huntWorld
  // 礦坑北口的兩格切換點在 (42, 43)、(43, 43)，玩家從東側往門衝。
  const session = enter(world, { mapId: 'wastes', x: 46, y: 43 })
  const golem = session.monsters.find(m => m.kind === 'ruin-golem')!
  replaceMonster(session, { ...golem, position: toWorld(world, 'wastes', { x: 42, y: 43 }) })
  dashTo(session, golem.id)
  return { session, golem }
}

/** 固定小地圖：玩家在 (3, 1)，緊鄰的出口 (2, 1) 夾在玩家與 (1, 1) 的砧背獸中間。 */
function dashIndoors() {
  const hall = asSettlement(parseMap(['...'], { x: 0, y: 0 }), { id: 'hall', name: '大廳', teleportFee: 0 })
  const den = asSettlement(parseMap(Array<string>(3).fill('......'), { x: 3, y: 1 }, [{ kind: 'anvil-back', at: { x: 1, y: 1 } }], {
    portals: [{ at: { x: 2, y: 1 }, to: 'hall', arrival: { x: 1, y: 0 } }],
  }))
  const maps = { den, hall: { ...hall, portals: [{ at: { x: 2, y: 0 }, to: 'den', arrival: { x: 3, y: 1 } }] } }
  const session = enter({ maps, start: 'den', zones: [], overland: { regions: [], maps } }, { mapId: 'den', x: 3, y: 1 })
  const [prey] = session.monsters
  dashTo(session, prey!.id)
  return { session, prey: prey! }
}

it('戶外迅影在礦坑門前停下，保留目標，明確走入才換圖', () => {
  const { session, golem } = dashAtMine(true)
  expect(session.player.position).toEqual(toWorld(withOverland(huntWorld), 'wastes', { x: 44, y: 43 }))
  step(session)
  expect(session.mapId).toBe('wastes')
  expect(session.target).toBe(golem.id)
  expect(executeCommand(session, { type: 'move', to: toWorld(withOverland(huntWorld), 'wastes', { x: 43, y: 43 }) })).toEqual({ ok: true })
  for (let i = 0; i < 12; i++) step(session)
  expect(session.mapId).toBe('mine')
})

it('連續戶外模式下在室內貼著出口衝刺會避開出口，保留目標，明確走入才換圖', () => {
  const { session, prey } = dashIndoors()
  expect(session.player.position).toEqual({ x: 3, y: 1 })
  for (let ms = 0; ms < 1000; ms += STEP_MS) step(session)
  expect(session.mapId).toBe('den')
  expect(session.target).toBe(prey.id)
  expect(executeCommand(session, { type: 'move', to: { x: 2, y: 1 } })).toEqual({ ok: true })
  for (let i = 0; i < 12; i++) step(session)
  expect(session.mapId).toBe('hall')
})

it('未啟用連續戶外時仍保留原本的迅影落點與切換', () => {
  const { session } = dashAtMine(false)
  expect(session.player.position).toEqual({ x: 43, y: 43 })
  step(session)
  expect(session.mapId).toBe('mine')
})
