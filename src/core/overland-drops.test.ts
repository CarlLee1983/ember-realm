import { expect, it } from 'vitest'
import { classes } from '../data/classes'
import { enhancementData } from '../data/enhancement'
import { equipmentSlots } from '../data/equipment'
import { huntKinds, huntWorld } from '../data/hunts'
import { items } from '../data/items'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { weaponTypes } from '../data/weapons'
import { zoneFixture } from './balance-fixture'
import { balanceGear } from './balance-game'
import { dropLoot } from './ground-items'
import { createGame } from './game'
import { toWorld, withOverland } from './overland'
import { mulberry32 } from './random'
import { parseSave, type SaveData } from './save'
import { createSession } from './session'
import { buildSave } from './snapshot'
import { die } from './travel'

const world = withOverland(huntWorld)
const at = (mapId: string, x: number, y: number) => toWorld(world, mapId, { x, y })
const options = { world, monsterKinds: huntKinds, items, classes, skills, weaponTypes, equipmentSlots, enhancement: enhancementData, quests }
function load(save: SaveData) {
  return createGame({ ...options, random: mulberry32(17), save })
}

it('戶外只顯示同空間的掉落，兩段新路都可存回原區，錯區位置不會投影到別區', () => {
  const save = zoneFixture('warden', 'rust-waste')
  save.player = { mapId: 'town', ...huntWorld.maps.town.spawn }
  const gold = { remainingMs: 1500, loot: { kind: 'gold' as const, amount: 7 } }
  save.groundItems = [
    { ...gold, mapId: 'field', x: 35, y: 81 },
    { ...gold, mapId: 'wastes', x: 96, y: 1 },
    { ...gold, mapId: 'dungeon', ...huntWorld.maps.dungeon.spawn },
    { ...gold, mapId: 'town', x: 9, y: 79 },
  ]
  const game = load(save)
  expect(game.snapshot().groundItems).toMatchObject([at('field', 35, 81), at('wastes', 96, 1)])
  expect(game.snapshot().spaceId).toBe('overland')
  expect(game.save(new Date(0))!.groundItems).toEqual(save.groundItems.slice(0, 3))
  expect(game.dispatch({ type: 'pick-up', groundItemId: 3 })).toEqual({ ok: false, reason: 'ground-item-not-found' })
  game.advance(1500)
  expect(game.snapshot().groundItems).toEqual([])
})

it.each([
  { mapId: 'field', x: 35, y: 81, next: 'ferry', into: { x: 11, y: 0 } },
  { mapId: 'wastes', x: 96, y: 1, next: 'keep', into: { x: 0, y: 11 } },
])('$mapId 路上手丟道具後讀檔，能從相鄰據點撿回', ({ mapId, x, y, next, into }) => {
  const save = zoneFixture('warden', 'rust-waste')
  save.player = { mapId, x, y }
  const game = load(save)
  expect(game.dispatch({ type: 'drop', itemId: 'hp-potion', quantity: 1 })).toEqual({ ok: true })
  const saved = game.save(new Date(0))!
  expect(parseSave(saved, classes, balanceGear).ok).toBe(true)
  expect(saved.player).toEqual(save.player)
  expect(saved.groundItems).toMatchObject([{ mapId, x, y }])
  const resumed = load(saved)
  const target = at(next, into.x, into.y)
  expect(resumed.dispatch({ type: 'move', to: target })).toEqual({ ok: true })
  resumed.advance(600)
  expect(resumed.save(new Date(0))!.player).toEqual({ mapId: next, ...into })
  expect(resumed.snapshot()).toMatchObject({ mapId: next, player: target, groundItems: [at(mapId, x, y)] })
  expect(resumed.dispatch({ type: 'pick-up', groundItemId: 1 })).toEqual({ ok: true })
  resumed.advance(600)
  expect(resumed.drainEvents()).toContainEqual(expect.objectContaining({ type: 'picked-up', groundItemId: 1 }))
  expect(resumed.snapshot().groundItems).toEqual([])
})

it('怪物掉落記在怪物所在區，死亡掉裝回城後仍留在死亡格', () => {
  const save = zoneFixture('warden', 'rust-waste')
  save.player = { mapId: 'wastes', x: 96, y: 1 }
  save.casualMode = false
  const session = createSession({ ...options, random: () => 0, save })
  const moth = session.monsters.find(m => m.kind === 'hunt-ash-moth')!
  dropLoot(session, moth, session.character!)
  session.character = die(session, session.character!)
  const saved = buildSave(session, new Date(0))!
  expect(saved.groundItems).toMatchObject([
    { mapId: 'field', x: 12, y: 6 },
    { mapId: 'wastes', x: 96, y: 1, remainingMs: session.deathRules.gearLifetimeMs },
  ])
  expect(load(saved).snapshot().groundItems).toMatchObject([at('field', 12, 6), at('wastes', 96, 1)])
})

it('未啟用戶外時維持原快照，副本只顯示原始在地座標', () => {
  const save = zoneFixture('warden', 'rust-waste')
  const at = huntWorld.maps.dungeon.spawn
  save.player = { mapId: 'dungeon', ...at }
  const old = createGame({ ...options, world: huntWorld, random: mulberry32(17), save })
  expect(old.snapshot()).not.toHaveProperty('spaceId')
  expect(load(save).snapshot()).toMatchObject({ mapId: 'dungeon', spaceId: 'dungeon', player: at })
})
