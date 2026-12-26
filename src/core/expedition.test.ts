import { expect, it } from 'vitest'
import { world } from '../data/world'
import { zoneFixture } from './balance-fixture'
import { createBalanceGame } from './balance-game'
import { isWalkable } from './map'
import { mulberry32 } from './random'
import { collectUntil } from './test-support'
import { distancesFrom, key } from './world-paths'
import { boundSettlement, deathGradeAt, zoneAt } from './zones'

function arrive(mapId: string, at = world.maps[mapId].spawn) {
  const save = zoneFixture('warden', 'rust-waste')
  return createBalanceGame(mulberry32(1), { ...save, player: { mapId, ...at } })
}

it.each([
  ['town', 'hearth-smith', 'merchant'], ['town', 'hearth-baker', 'merchant'],
  ['ferry', 'ferry-chandler', 'merchant'], ['ferry', 'ferry-porter', 'storekeeper'],
  ['keep', 'keep-armorer', 'merchant'], ['keep', 'keep-chaplain', 'priest'],
])('%s 從出生點步行進入室內，與 %s 互動', (mapId, npcId, role) => {
  const game = arrive(mapId)
  const npc = game.snapshot().npcs.find(n => n.id === npcId)!
  expect(npc.inReach).toBe(false)
  expect(world.maps[mapId].terrain[npc.y][npc.x]).toBe('stone')
  expect(game.dispatch({ type: 'interact', npcId }).ok).toBe(true)
  const events = collectUntil(game, log => log.some(e => e.type === 'npc-interacted'))
  expect(events).toContainEqual({ type: 'npc-interacted', npcId, role })
  expect(game.snapshot().mapId).toBe(mapId)
})

it.each([
  ['town', 'highlands', 'deep-field', 'normal', 'nut-slinger', 'ember-hearth'],
  ['dungeon', 'foundry', 'dungeon', 'danger', 'magma-imp', 'ember-hearth'],
  ['foundry', 'crypt', 'dungeon', 'danger', 'salt-mummy', 'ember-hearth'],
  ['crypt', 'vault', 'dungeon', 'danger', 'slag-golem', 'ember-hearth'],
  ['mine', 'shaft', 'dead-mine', 'danger', 'rail-haunt', 'ember-ferry'],
  ['shaft', 'core', 'dead-mine', 'danger', 'vein-colossus', 'ember-ferry'],
  ['temple', 'sanctum', 'dim-temple', 'danger', 'choir-skull', 'ashen-keep'],
  ['sanctum', 'altar', 'dim-temple', 'danger', 'dimlight-knight', 'ashen-keep'],
  ['sluice', 'cistern', 'sluice', 'danger', 'tide-caller', 'port'],
  ['tower', 'tower-2f', 'tower', 'danger', 'mirror-moth', 'port'],
  ['tower-2f', 'tower-3f', 'tower', 'danger', 'beacon-hound', 'port'],
  ['tower-3f', 'tower-4f', 'tower', 'danger', 'backlit-guard', 'port'],
  ['tower-4f', 'tower-5f', 'tower', 'danger', 'backlit-guard', 'port'],
  ['tower-5f', 'tower-6f', 'tower', 'danger', 'flameless-keeper', 'port'],
])('%s 與 %s 能雙向行走，抵達後可以選怪交戰', (from, id, zoneId, grade, prey, settlement) => {
  const map = world.maps[id]
  const enter = world.maps[from].portals.find(p => p.to === id)!
  const leave = map.portals.find(p => p.to === from)!
  const game = arrive(from, leave.arrival)
  for (const portal of [enter, leave, enter]) {
    expect(game.dispatch({ type: 'move', to: portal.at }).ok).toBe(true)
    const events = collectUntil(game, log => log.some(e => e.type === 'map-changed'), 3000)
    expect(events.some(e => e.type === 'map-changed')).toBe(true)
    expect(game.snapshot()).toMatchObject({ mapId: portal.to, player: portal.arrival })
  }
  expect(deathGradeAt(world, id, enter.arrival)).toBe(grade)
  expect(boundSettlement(world, id, enter.arrival).id).toBe(settlement)
  const target = game.snapshot().monsters.find(m => m.kind === prey)!
  expect(game.dispatch({ type: 'attack', monsterId: target.id }).ok).toBe(true)
  // 走去的途中怪物可能先出手，等到玩家自己出手為止。
  const events = collectUntil(game, log => log.some(e => e.type === 'attack' && e.attacker.kind === 'player'))
  expect(events).toContainEqual(expect.objectContaining({ type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: target.id } }))
  const zone = zoneAt(world, id, enter.arrival)!
  expect(zone.id).toBe(zoneId)
  const steps = distancesFrom(map, [enter.arrival])
  const depth = (kinds: readonly string[]) => map.monsterSpawns.filter(s => kinds.includes(s.kind)).map(s => steps.get(key(s.at))!)
  if (id === 'vault' || id === 'core' || id === 'altar' || id === 'cistern') {
    expect(depth(zone.shallow)).toEqual([])
    expect(depth(zone.deep).length).toBeGreaterThanOrEqual(12)
    const boss = map.bossSpawns[0]!
    expect(steps.get(key(boss.at))!).toBeGreaterThan(Math.max(...depth(zone.deep)))
  } else if (id === 'tower-5f' || id === 'tower-6f') {
    expect(depth(zone.shallow)).toEqual([])
    expect(depth(zone.deep).length).toBeGreaterThanOrEqual(12)
  } else if (id === 'foundry' || id === 'tower-2f' || id === 'tower-3f') {
    expect(depth(zone.shallow).length).toBeGreaterThanOrEqual(6)
    expect(depth(zone.deep)).toEqual([])
  } else {
    expect(depth(zone.shallow).length).toBeGreaterThanOrEqual(6)
    expect(depth(zone.deep).length).toBeGreaterThanOrEqual(8)
    expect(Math.min(...depth(zone.deep))).toBeGreaterThan(Math.max(...depth(zone.shallow)))
  }
})

it('各條支線不跨區跳關，新增地形無孤島、樓梯與落腳格均不受 NPC 阻擋', () => {
  expect(world.maps.highlands.portals.map(p => p.to)).toEqual(['town', 'town', 'field', 'marsh'])
  expect(world.maps.crypt.portals.map(p => p.to)).toEqual([...Array(2).fill('foundry'), ...Array(6).fill('vault')])
  expect(world.maps.vault.portals.map(p => p.to)).toEqual(['crypt', 'crypt'])
  expect(world.maps.shaft.portals.map(p => p.to)).toEqual([...Array(2).fill('mine'), ...Array(6).fill('core')])
  expect(world.maps.core.portals.map(p => p.to)).toEqual(['shaft', 'shaft'])
  expect(world.maps.sanctum.portals.map(p => p.to)).toEqual([...Array(2).fill('temple'), ...Array(6).fill('altar')])
  expect(world.maps.altar.portals.map(p => p.to)).toEqual(['sanctum', 'sanctum'])
  expect(world.maps.cistern.portals.map(p => p.to)).toEqual(['sluice', 'sluice'])
  expect(world.maps['tower-top'].portals.map(p => p.to)).toEqual(Array(6).fill('tower-6f'))
  for (const id of ['town', 'ferry', 'keep', 'field', 'dungeon', 'foundry', 'highlands', 'crypt', 'vault', 'mine', 'shaft', 'core', 'temple', 'sanctum', 'altar', 'sluice', 'cistern', 'tower', 'tower-2f', 'tower-3f', 'tower-4f', 'tower-5f', 'tower-6f', 'tower-top']) {
    const map = world.maps[id]
    const occupied = new Set(map.npcs.map(n => key(n.at)))
    const terrain = map.terrain.map((row, y) => row.map((t, x) => occupied.has(key({ x, y })) ? 'building' as const : t))
    const open = { ...map, terrain }
    const seen = distancesFrom(open, [map.spawn])
    const islands = terrain.flatMap((row, y) => row.flatMap((_, x) => isWalkable(open, { x, y }) && !seen.has(key({ x, y })) ? [{ x, y }] : []))
    expect(islands, id).toEqual([])
    for (const portal of map.portals) {
      expect(seen.has(key(portal.at))).toBe(true)
      expect(world.maps[portal.to].npcs.some(n => key(n.at) === key(portal.arrival))).toBe(false)
    }
  }
})

it('從灰沼踏進峽谷後，近戰追擊崖居索手不會誤踩回程出口', () => {
  const save = zoneFixture('smokewalker', 'scorch-canyon')
  const game = createBalanceGame(mulberry32(1), { ...save, player: { mapId: 'canyon', x: 13, y: 1 } })
  const slinger = game.snapshot().monsters.find(m => m.kind === 'cliff-slinger')!
  expect(game.dispatch({ type: 'attack', monsterId: slinger.id }).ok).toBe(true)
  const events = collectUntil(game, log => log.some(e => e.type === 'map-changed' || e.type === 'attack'))
  expect(events.some(e => e.type === 'map-changed')).toBe(false)
  expect(events).toContainEqual(expect.objectContaining({ type: 'attack', target: { kind: 'monster', id: slinger.id } }))
})

it('主線關口同一排不設生成點，避免近戰追擊沿邊界誤入切換格', () => {
  for (const [id, map] of Object.entries(world.maps)) {
    const exits = map.portals.filter(p => p.at.y === 0 || p.at.y === map.height - 1)
    expect(map.monsterSpawns.filter(s => exits.some(p => s.at.y === p.at.y)), id).toEqual([])
  }
})

it('峽谷中段近戰迎擊焦岩山羊，路旁的帆背蜥不會一起纏住玩家', () => {
  const save = zoneFixture('warden', 'scorch-canyon')
  const game = createBalanceGame(mulberry32(1), { ...save, player: { mapId: 'canyon', x: 13, y: 22 } })
  const goat = game.snapshot().monsters.find(m => m.kind === 'scorch-goat' && Math.hypot(m.x - game.snapshot().player.x, m.y - game.snapshot().player.y) < 8)!
  expect(game.dispatch({ type: 'attack', monsterId: goat.id }).ok).toBe(true)
  const events = collectUntil(game, log => log.some(e => e.type === 'attack' && e.attacker.kind === 'player'))
  expect(events).toContainEqual(expect.objectContaining({ type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: goat.id } }))
  expect(game.snapshot().monsters.find(m => m.kind === 'sail-lizard')?.mode).toBe('idle')
})
