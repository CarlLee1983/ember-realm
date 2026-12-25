import { expect, it } from 'vitest'
import { adventureClasses } from '../adventure'
import { huntKinds, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { settlementRoles } from '../data/settlement-roles'
import { skills } from '../data/skills'
import { zoneFixture } from './balance-fixture'
import { balanceGear, createBalanceGame } from './balance-game'
import { createGame } from './game'
import { toWorld, withOverland } from './overland'
import { mulberry32 } from './random'
import type { SaveData } from './save'
import { chebyshev } from './sight'
import { noGear } from './test-support'

const world = withOverland(huntWorld)

function adventure(save: SaveData) {
  return createGame({
    ...balanceGear, equipmentSlots: balanceGear.slots, world, monsterKinds: huntKinds,
    skills, classes: adventureClasses, quests, settlementRoles, random: mulberry32(1), save,
    idlePatrol: true, autoCollectLoot: true, hitReactions: true,
  })
}

it.each([[11, 23], [12, 24]])('船塢第 %i 欄進水道第 %i 欄，落腳不驚動敵人，重載可返回原路', (dockX, sluiceX) => {
  const old = zoneFixture('warden', 'dock')
  for (const start of [adventure, (save: SaveData) => createBalanceGame(mulberry32(1), save)]) {
    const game = start({ ...old, player: { mapId: 'dock', x: dockX, y: 38 } })
    expect(game.dispatch({ type: 'move', to: { x: dockX, y: 39 } }).ok).toBe(true)
    game.advance(1500)
    expect(game.snapshot()).toMatchObject({ mapId: 'sluice', player: { x: sluiceX, y: 1 }, deathGrade: 'danger', boundSettlement: 'port' })
    expect(game.snapshot().monsters.filter(m => m.mode === 'aggro')).toEqual([])
    const again = start(game.save(new Date())!)
    expect(again.snapshot()).toMatchObject({ mapId: 'sluice', player: { x: sluiceX, y: 1 }, deathGrade: 'danger' })
    expect(again.dispatch({ type: 'move', to: { x: sluiceX, y: 0 } }).ok).toBe(true)
    again.advance(500)
    expect(again.snapshot()).toMatchObject({ mapId: 'dock', player: { x: dockX, y: 38 }, deathGrade: 'normal' })
  }
})

const routes = [
  ['dock', '直橋', [[11, 8], [11, 19], [6, 19], [6, 29], [11, 38]]],
  ['dock', '外舷', [[11, 8], [21, 8], [21, 19], [6, 19], [6, 29], [11, 38]]],
  ['sluice', '西渠', [[24, 8], [13, 8], [13, 17], [19, 17], [19, 27], [24, 38]]],
  ['sluice', '東渠', [[24, 8], [30, 8], [30, 17], [19, 17], [19, 27], [24, 38]]],
  ['sluice', '東側外環', [[24, 8], [30, 8], [30, 17], [30, 27], [24, 27], [24, 38]]],
  ['tower', '內環', [[11, 6], [3, 6], [3, 30], [15, 30], [15, 37]]],
  ['tower', '外環', [[11, 6], [27, 6], [27, 30], [15, 30], [15, 37]]],
] as const

for (const classId of ['warden', 'ashhunter']) {
  it.each(routes)(classId + ' 能帶港口傭兵穿越 %s 的%s，回城到港心', (mapId, _, path) => {
    const base = zoneFixture(classId, mapId)
    const kind = classId === 'warden' ? 'merc-port-arbalist' : 'merc-port-pike'
    const game = adventure({
      ...base, player: { mapId, x: mapId === 'sluice' ? 24 : 11, y: 1 },
      inventory: { ...base.inventory, pack: [{ itemId: 'return-scroll', enhancement: 0, quantity: 1 }] },
      companions: [{ kind, power: 4, hp: 3345, remainingMs: 120000 }],
    })
    for (const [x, y] of path) {
      expect(game.dispatch({ type: 'move', to: { x, y } }).ok).toBe(true)
      for (let t = 0; t < 10000 && game.snapshot().player.destination; t += 200) {
        game.advance(200)
        if (mapId === 'tower') expect(chebyshev(game.snapshot().player, { x: 15, y: 18 })).toBeGreaterThan(10)
      }
      expect(game.snapshot()).toMatchObject({ mapId, player: { x, y }, companions: [{ kind, pending: false }] })
    }
    if (mapId === 'tower') {
      const restored = adventure(game.save(new Date())!)
      expect(restored.snapshot()).toMatchObject({ mapId, player: { x: 15, y: 37 }, deathGrade: 'danger' })
      expect(game.snapshot().monsters.find(m => m.boss)).toMatchObject({ kind: 'last-watchman', mode: 'idle' })
    }
    expect(game.dispatch({ type: 'use-item', itemId: 'return-scroll' })).toEqual({ ok: true })
    expect(game.snapshot()).toMatchObject({ mapId: 'port', player: toWorld(world, 'port', { x: 11, y: 11 }), deathGrade: 'safe' })
  })
}

it.each([
  ['dock', 15, 8, 'normal'],
  ['sluice', 30, 12, 'danger'],
  ['tower', 7, 6, 'danger'],
] as const)('%s 死亡依區域分級，重生在港心', (mapId, x, y, grade) => {
  const base = zoneFixture('warden', mapId)
  const game = adventure({
    ...base, player: { mapId, x, y }, character: { ...base.character, hp: 1 },
    inventory: { ...base.inventory, ...noGear },
  })
  game.advance(12000)
  expect(game.drainEvents()).toContainEqual(expect.objectContaining({ type: 'player-died', mapId, grade }))
  expect(game.snapshot()).toMatchObject({ mapId: 'port', player: toWorld(world, 'port', { x: 11, y: 11 }), deathGrade: 'safe' })
})
