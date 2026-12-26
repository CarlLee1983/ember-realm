import { expect, it } from 'vitest'
import { adventureClasses } from '../adventure'
import { huntKinds, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { settlementRoles } from '../data/settlement-roles'
import { skills } from '../data/skills'
import { towerLookout } from '../data/tower-top-map'
import { world as baseWorld } from '../data/world'
import { zoneFixture } from './balance-fixture'
import { balanceGear, createBalanceGame } from './balance-game'
import { createGame } from './game'
import { withOverland } from './overland'
import { mulberry32 } from './random'
import type { SaveData } from './save'
import { chebyshev } from './sight'
import { beside, spawnOf } from './test-places'
import { noGear } from './test-support'

const world = withOverland(huntWorld)

function adventure(save: SaveData) {
  return createGame({
    ...balanceGear, equipmentSlots: balanceGear.slots, world, monsterKinds: huntKinds,
    skills, classes: adventureClasses, quests, settlementRoles, random: mulberry32(1), save,
    idlePatrol: true, autoCollectLoot: true, hitReactions: true,
  })
}

const dockToSluice = baseWorld.maps.dock.portals
  .filter(portal => portal.to === 'sluice')
  .map(enter => {
    const back = baseWorld.maps.sluice.portals.find(portal => portal.to === 'dock' && portal.arrival.x === enter.at.x)!
    return [enter, back] as const
  })

it.each(dockToSluice)('船塢 %j 進水道，落腳不驚動敵人，重載可返回原路', (enter, back) => {
  const old = zoneFixture('warden', 'dock')
  for (const start of [adventure, (save: SaveData) => createBalanceGame(mulberry32(1), save)]) {
    const game = start({ ...old, player: { mapId: 'dock', ...back.arrival } })
    expect(game.dispatch({ type: 'move', to: enter.at }).ok).toBe(true)
    game.advance(1500)
    expect(game.snapshot()).toMatchObject({ mapId: 'sluice', player: enter.arrival, deathGrade: 'danger', boundSettlement: 'port' })
    expect(game.snapshot().monsters.filter(m => m.mode === 'aggro')).toEqual([])
    const again = start(game.save(new Date())!)
    expect(again.snapshot()).toMatchObject({ mapId: 'sluice', player: enter.arrival, deathGrade: 'danger' })
    expect(again.dispatch({ type: 'move', to: back.at }).ok).toBe(true)
    again.advance(500)
    expect(again.snapshot()).toMatchObject({ mapId: 'dock', player: back.arrival, deathGrade: 'normal' })
  }
})

const towerBoss = baseWorld.maps['tower-top'].bossSpawns[0]!.at
const routes = [
  ['dock', '直橋', [[11, 8], [11, 19], [6, 19], [6, 29], [11, 38]]],
  ['dock', '外舷', [[11, 8], [21, 8], [21, 19], [6, 19], [6, 29], [11, 38]]],
  ['sluice', '主堤道', [[40, 15], [40, 39], [40, 62], [40, 78]]],
  ['sluice', '西渠', [[40, 15], [27, 15], [25, 28], [25, 42], [25, 51], [27, 62], [40, 62], [40, 78]]],
  ['sluice', '東渠', [[40, 15], [53, 15], [66, 28], [53, 39], [40, 39], [40, 78]]],
  ['tower-top', '西外環', [[5, 7], [5, 30], [19, 30], [towerLookout.x, towerLookout.y]]],
  ['tower-top', '東外環', [[34, 7], [34, 30], [19, 30], [towerLookout.x, towerLookout.y]]],
] as const

for (const classId of ['warden', 'ashhunter']) {
  it.each(routes)(classId + ' 能帶港口傭兵穿越 %s 的%s，回城到港心', (mapId, _, path) => {
    const base = zoneFixture(classId, mapId === 'tower-top' ? 'tower' : mapId)
    const kind = classId === 'warden' ? 'merc-port-arbalist' : 'merc-port-pike'
    const start = baseWorld.maps[mapId].entrance ?? { x: 11, y: 1 }
    const game = adventure({
      ...base, player: { mapId, ...start },
      inventory: { ...base.inventory, pack: [{ itemId: 'return-scroll', enhancement: 0, quantity: 1 }] },
      companions: [{ kind, power: 4, hp: 3345, remainingMs: 120000 }],
    })
    for (const [x, y] of path) {
      expect(game.dispatch({ type: 'move', to: { x, y } }).ok).toBe(true)
      for (let t = 0; t < 15000 && game.snapshot().player.destination; t += 200) {
        game.advance(200)
        if (mapId === 'tower-top') expect(chebyshev(game.snapshot().player, towerBoss)).toBeGreaterThan(10)
      }
      expect(game.snapshot()).toMatchObject({ mapId, player: { x, y }, companions: [{ kind, pending: false }] })
    }
    if (mapId === 'tower-top') {
      const restored = adventure(game.save(new Date())!)
      expect(restored.snapshot()).toMatchObject({ mapId, player: towerLookout, deathGrade: 'danger' })
      expect(game.snapshot().monsters.find(m => m.boss)).toMatchObject({ kind: 'last-watchman', mode: 'idle' })
    }
    expect(game.dispatch({ type: 'use-item', itemId: 'return-scroll' })).toEqual({ ok: true })
    expect(game.snapshot()).toMatchObject({ mapId: 'port', player: { x: 11, y: 11 }, deathGrade: 'safe' })
  })
}

const sluiceDeath = beside(baseWorld.maps.sluice, spawnOf('sluice', 'whistle-conch'))
const towerDeath = beside(baseWorld.maps.tower, spawnOf('tower', 'beacon-hound'))

it.each([
  ['dock', 15, 8, 'normal'],
  ['sluice', sluiceDeath.x, sluiceDeath.y, 'danger'],
  ['tower', towerDeath.x, towerDeath.y, 'danger'],
] as const)('%s 死亡依區域分級，重生在港心', (mapId, x, y, grade) => {
  const base = zoneFixture('warden', mapId)
  const game = adventure({
    ...base, player: { mapId, x, y }, character: { ...base.character, hp: 1 },
    inventory: { ...base.inventory, ...noGear },
  })
  game.advance(12000)
  expect(game.drainEvents()).toContainEqual(expect.objectContaining({ type: 'player-died', mapId, grade }))
  expect(game.snapshot()).toMatchObject({ mapId: 'port', player: { x: 11, y: 11 }, deathGrade: 'safe' })
})
