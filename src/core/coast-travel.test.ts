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

it.each([[38, 23], [39, 24]])('船塢第 %i 欄進水道第 %i 欄，落腳不驚動敵人，重載可返回原路', (dockX, sluiceX) => {
  const old = zoneFixture('warden', 'dock')
  for (const [start, space] of [[adventure, world], [(save: SaveData) => createBalanceGame(mulberry32(1), save), huntWorld]] as const) {
    // 船塢在冒險裡是大陸的一塊，指令與快照用大陸座標；機器人的世界仍用當地座標。
    const gate = (y: number) => toWorld(space, 'dock', { x: dockX, y })
    const game = start({ ...old, player: { mapId: 'dock', x: dockX, y: 31 } })
    expect(game.dispatch({ type: 'move', to: gate(32) }).ok).toBe(true)
    game.advance(1500)
    expect(game.snapshot()).toMatchObject({ mapId: 'sluice', player: { x: sluiceX, y: 1 }, deathGrade: 'danger', boundSettlement: 'port' })
    expect(game.snapshot().monsters.filter(m => m.mode === 'aggro')).toEqual([])
    const again = start(game.save(new Date())!)
    expect(again.snapshot()).toMatchObject({ mapId: 'sluice', player: { x: sluiceX, y: 1 }, deathGrade: 'danger' })
    expect(again.dispatch({ type: 'move', to: { x: sluiceX, y: 0 } }).ok).toBe(true)
    again.advance(500)
    expect(again.snapshot()).toMatchObject({ mapId: 'dock', player: gate(31), deathGrade: 'normal' })
  }
})

const routes = [
  ['dock', '主道', [[11, 4], [18, 10], [26, 22], [35, 27], [38, 31]]],
  ['dock', '西環', [[11, 4], [7, 17], [11, 29], [16, 33], [28, 25], [38, 31]]],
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
    for (const [localX, localY] of path) {
      const { x, y } = toWorld(world, mapId, { x: localX, y: localY })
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
  ['dock', 14, 12, 'normal'],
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

it('引燈港北門的兩格是路面，官道接到鹽風灘不中斷', () => {
  const port = huntWorld.maps.port
  for (const { at } of port.portals.filter(portal => portal.to === 'shoal')) expect(port.terrain[at.y][at.x]).toBe('road')
})
