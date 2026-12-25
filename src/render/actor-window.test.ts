import { expect, it } from 'vitest'
import { zoneFixture } from '../core/balance-fixture'
import { balanceGear } from '../core/balance-game'
import { createGame, type Snapshot } from '../core/game'
import { outdoorRegions, withOverland } from '../core/overland'
import { mulberry32 } from '../core/random'
import { classes } from '../data/classes'
import { huntKinds, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { actorsInView } from './actor-window'
import { frameRoster } from './frame-preload'
import { project } from './iso'

it('地城只畫鏡頭附近的怪，走近後立即補上', () => {
  const near = { id: 1, kind: 'bone-swordsman', x: 12, y: 6 }
  const far = { id: 2, kind: 'brown-mane-brute', x: 12, y: 36 }
  const at = (y: number) => ({ mapId: 'dungeon', player: { x: 12, y }, monsters: [near, far], npcs: [], companions: [] }) as unknown as Snapshot
  expect(actorsInView(at(5)).monsters).toEqual([near])
  expect(actorsInView(at(35)).monsters).toEqual([far])
})

it('八區入口保留共同模擬名單，只預載鏡頭附近的角色且不漏畫面邊緣', () => {
  const world = withOverland(huntWorld)
  const base = zoneFixture('warden', 'scorch-canyon')
  for (const { id } of outdoorRegions(world)) {
    const save = { ...base, player: { mapId: id, ...world.maps[id].spawn } }
    const game = createGame({ ...balanceGear, equipmentSlots: balanceGear.slots, world,
      monsterKinds: huntKinds, skills, classes, quests, random: mulberry32(1), save })
    const snapshot = game.snapshot()
    const actors = actorsInView(snapshot)
    const roster = frameRoster(snapshot)
    expect(snapshot.mapId).toBe(id)
    expect(snapshot.monsters).toHaveLength(168)
    expect(actors.monsters.length).toBeLessThan(snapshot.monsters.length)
    expect(roster.size).toBeLessThan(frameRoster({ ...snapshot, spaceId: undefined }).size)
    const shown = new Set([...actors.monsters, ...actors.npcs])
    const center = project(snapshot.player)
    for (const actor of [...snapshot.monsters, ...snapshot.npcs]) {
      const { x, y } = project(actor)
      if (Math.abs(x - center.x) > 480 || Math.abs(y - center.y) > 222) continue
      expect(shown.has(actor)).toBe(true)
    }
  }
})
