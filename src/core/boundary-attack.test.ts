import { expect, it } from 'vitest'
import { adventureClasses } from '../adventure'
import { huntKinds, huntWorld } from '../data/hunts'
import { items } from '../data/items'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { createGame, STEP_MS } from './game'
import { toWorld, withOverland } from './overland'
import { gearData } from './test-support'

const world = withOverland(huntWorld)

function targetBeetle() {
  const game = createGame({
    ...gearData, world, monsterKinds: huntKinds, items, quests, skills, classes: adventureClasses,
    hitReactions: true, autoCollectLoot: true, random: () => 0.5,
  })
  const points = { str: 0, dex: 6, con: 6, int: 0, spi: 0 }
  expect(game.dispatch({ type: 'create-character', name: '阿羽', classId: 'ashhunter', points })).toEqual({ ok: true })
  const edge = toWorld(world, 'town', { x: 7, y: 19 })
  game.dispatch({ type: 'move', to: edge })
  game.advance(5000)
  expect(game.snapshot()).toMatchObject({ mapId: 'town', player: edge })
  const at = toWorld(world, 'field', { x: 37, y: 2 })
  const beetle = game.snapshot().monsters.find(m => m.x === at.x && m.y === at.y && m.kind === 'ash-beetle')!
  expect(game.dispatch({ type: 'attack', monsterId: beetle.id })).toEqual({ ok: true })
  return { game, beetle }
}

it('獵燼者在爐火鎮邊界點射程內的甲蟲，走出安全區才射箭，兩箭擊倒', () => {
  const { game, beetle } = targetBeetle()
  game.advance(STEP_MS)
  expect(game.snapshot().inventory.ammo?.quantity).toBe(500)
  game.advance(5000)
  const result = game.snapshot()
  expect(result.mapId).toBe('field')
  expect(result.inventory.ammo?.quantity).toBe(498)
  expect(result.monsters.some(m => m.id === beetle.id)).toBe(false)
})

it('城內按精準射擊先追擊，離開安全區才扣箭和魔力並施放一次', () => {
  const { game } = targetBeetle()
  const mp = game.snapshot().character!.mp
  expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
  expect(game.snapshot()).toMatchObject({ character: { mp }, inventory: { ammo: { quantity: 500 } } })
  game.advance(1000)
  expect(game.snapshot().mapId).toBe('field')
  expect(game.snapshot().character!.mp).toBeLessThan(mp)
  expect(game.drainEvents().filter(e => e.type === 'skill-used' && e.skillId === 'precise-shot')).toHaveLength(1)
})
