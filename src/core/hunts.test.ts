import { classes } from '../data/classes'
import { enhancementData } from '../data/enhancement'
import { equipmentSlots } from '../data/equipment'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { weaponTypes } from '../data/weapons'
import { zoneFixture } from './balance-fixture'
import { createGame } from './game'
import { mulberry32 } from './random'
import { collectUntil } from './test-support'
import { items } from '../data/items'
import { rollLoot } from './loot'
import { it, expect } from 'vitest'
import { huntForm, huntId, huntKinds, hunts, huntWorld } from '../data/hunts'
import { world } from '../data/world'
import { monsterKinds } from '../data/monsters'
import { forms } from '../data/forms'
import { Pathfinder } from './pathfinding'
import { inSafeZone, isWalkable } from './map'
import { beside } from './test-places'

it('保留原有 133 種怪物並加入海岸 22 種與地城 5 種，44 種卷軸形態各有一名可達的化身獵物', () => {
  const coast = new Set([
    'salt-snail', 'surf-gull', 'wick-crab', 'lantern-ray', 'shell-king', 'shore-plover',
    'hook-raider', 'pier-arbalist', 'pitch-burner', 'drowned-sailor', 'severed-captain', 'dock-otter',
    'moss-lizard', 'whistle-conch', 'tide-caller', 'gear-guard', 'valve-colossus',
    'beacon-hound', 'mirror-moth', 'backlit-guard', 'flameless-keeper', 'last-watchman',
  ])
  const residents = new Set(['rust-skeleton', 'shield-skeleton', 'bow-skeleton', 'kiln-ogre', 'brown-mane-brute'])
  expect(Object.keys(monsterKinds).filter(id => !coast.has(id) && !residents.has(id))).toHaveLength(133)
  expect(Object.keys(monsterKinds)).toHaveLength(160)
  expect(hunts).toHaveLength(44)
  expect(Object.keys(huntKinds)).toHaveLength(204)
  for (const [id, original] of Object.entries(monsterKinds)) expect(huntKinds[id]).toBe(original)
  expect(hunts.map(h => h.formId).sort()).toEqual(Object.keys(forms).filter(id => forms[id].tier).sort())
  expect(huntForm('hunt-ember-dance')).toBeUndefined()
  expect(huntForm('ash-wolf')).toBeUndefined()
  expect(Object.keys(huntWorld.maps)).toHaveLength(31)
  expect(new Set(hunts.map(h => h.mapId))).toEqual(new Set(['field', 'highlands', 'dungeon', 'foundry', 'crypt', 'wastes', 'mine', 'shaft', 'core', 'marsh', 'canyon', 'vault', 'temple', 'sanctum', 'altar']))
  for (const [id, map] of Object.entries(world.maps)) {
    const additions = hunts.filter(h => h.mapId === id)
    const spawns = huntWorld.maps[id].monsterSpawns
    expect(spawns).toEqual([...map.monsterSpawns, ...additions.map(({ kind, at }) => ({ kind, at, timerId: kind }))])
    if (map.settlement) {
      expect(additions).toHaveLength(0)
      continue
    }
    const finder = new Pathfinder(map)
    const starts = [map.spawn, ...Object.values(world.maps).flatMap(m => m.portals.filter(p => p.to === id).map(p => p.arrival))]
    const exits = [...map.portals, ...map.bossSpawns]
    const paths = starts.flatMap(start => exits.flatMap(end => finder.findNearest(start, end.at)))
    for (const { formId, kind, at, name } of additions) {
      expect(kind).toBe(huntId(formId))
      expect(huntForm(kind)).toBe(formId)
      expect(name + '形').toBe(forms[formId].name)
      expect(isWalkable(map, at)).toBe(true)
      expect(inSafeZone(map, at)).toBe(false)
      expect(map.terrain[at.y][at.x]).not.toBe('road')
      expect([...starts, ...paths, ...[...map.npcs, ...exits].map(s => s.at)], kind).not.toContainEqual(at)
      expect(spawns.filter(s => s.at.x === at.x && s.at.y === at.y)).toHaveLength(1)
      expect(starts.every(start => finder.reaches(start, at)), kind).toBe(true)
    }
  }
})

it('化身獵物被動反擊，遠程形態會射擊，1 倍下必掉一張對應卷軸', () => {
  for (const hunt of hunts) {
    const creature = huntKinds[hunt.kind]
    const form = forms[hunt.formId]
    expect(creature).toMatchObject({ name: hunt.name, behaviour: 'passive', sightRange: 0 })
    expect(creature.boss).toBeUndefined()
    expect(creature.maxHp).toBeGreaterThan(0)
    expect(creature.attack).toBeGreaterThan(0)
    expect(creature.attackIntervalMs).toBeGreaterThan(0)
    expect((creature.range ?? 1) > 1).toBe(!form.weaponClasses.includes('melee'))
    expect(rollLoot(creature.loot!, items, () => 0.99999999)).toEqual([
      expect.objectContaining({ kind: 'item', itemId: 'transform-scroll-' + form.tier, quantity: 1 }),
    ])
  }
  const knight = huntKinds['hunt-knell-knight']
  expect(knight.maxHp).toBeGreaterThan(1200)
  expect(knight.attackIntervalMs).toBeLessThan(huntKinds['hunt-aurora-archer'].attackIntervalMs)
  expect(knight.attackIntervalMs).toBeLessThan(1500)
})

it.each([
  'knell-knight', 'aurora-archer', 'bone-swordsman', 'road-bandit', 'gray-werewolf',
  'bone-archer', 'exile-blade', 'bone-guard', 'frost-werewolf', 'ember-marksman',
])('挑戰 %s，打倒後撿起卷軸變成對方', formId => {
  const hunt = hunts.find(h => h.formId === formId)!
  const archer = formId === 'aurora-archer'
  // 攔路弓匪用初期裝備挑戰，讓它有機會在倒下前射箭。
  const save = zoneFixture(archer ? 'ashhunter' : 'warden', formId === 'road-bandit' ? 'near-field' : 'dim-temple')
  save.player = { mapId: hunt.mapId, ...(archer ? { x: hunt.at.x - 3, y: hunt.at.y } : beside(huntWorld.maps[hunt.mapId], hunt.at)) }
  const game = createGame({
    world: huntWorld, monsterKinds: huntKinds, random: mulberry32(17), save,
    items, classes, skills, weaponTypes, equipmentSlots, enhancement: enhancementData, quests,
  })
  expect(game.dispatch({ type: 'set-rates', exp: 1, gold: 1, drop: 1 })).toEqual({ ok: true })
  const enemy = game.snapshot().monsters.find(monster => monster.kind === hunt.kind)!
  const held = () => game.snapshot().inventory.pack.find(slot => slot.item.id === hunt.scrollId)?.quantity ?? 0
  expect(held()).toBe(0)
  expect(enemy.mode).toBe('idle')
  expect(game.dispatch({ type: 'attack', monsterId: enemy.id })).toEqual({ ok: true })
  const events = collectUntil(game, log => log.some(e => e.type === 'killed' && e.monsterId === enemy.id), 60000)
  const responses = events.filter(e => e.type === 'attack' && e.attacker.kind === 'monster' && e.attacker.id === enemy.id)
  expect(responses.length).toBeGreaterThan(0)
  if (!forms[formId].weaponClasses.includes('melee')) expect(responses[0]).toMatchObject({ ranged: true })
  expect(events).toContainEqual({ type: 'killed', monsterId: enemy.id })
  const drop = game.snapshot().groundItems.find(g => g.loot.kind === 'item' && g.loot.itemId === hunt.scrollId)!
  expect(drop.loot).toMatchObject({ quantity: 1 })
  expect(game.dispatch({ type: 'pick-up', groundItemId: drop.id })).toEqual({ ok: true })
  collectUntil(game, log => log.some(e => e.type === 'picked-up'), 2000)
  expect(held()).toBe(1)
  expect(game.dispatch({ type: 'use-item', itemId: hunt.scrollId, formId })).toEqual({ ok: true })
  expect(game.snapshot().form).toMatchObject({ id: formId, name: enemy.name + '形', remainingMs: 600000 })
  expect(held()).toBe(0)
})

it('燼巨沿用原重生計時，從峽谷走到聖殿南端不會撞上化身獵物', () => {
  expect(huntWorld.maps.altar.monsterSpawns.find(s => s.kind === 'hunt-cinder-titan')?.timerId).toBe('hunt-cinder-titan')
  const temple = huntWorld.maps.temple
  const spawns = temple.monsterSpawns.filter(spawn => spawn.timerId)
  const finder = new Pathfinder(temple, { avoidPortals: true })
  const starts = huntWorld.maps.canyon.portals.filter(p => p.to === 'temple')
  expect(starts).toHaveLength(2)
  const y = temple.height - 2 // 最底列是封住水門的牆
  const ends = temple.terrain[y]!.flatMap((kind, x) => kind === 'road' ? [{ x, y }] : [])
  expect(ends).toHaveLength(2)
  for (const { arrival } of starts) for (const at of ends) {
    const path = finder.findNearest(arrival, at)
    expect(path.at(-1)).toEqual(at)
    for (const spawn of spawns) expect(path, spawn.kind).not.toContainEqual(spawn.at)
  }
})

it.each([
  [1.3, ['ash-moth', 'reed-eye', 'bell-toad', 'road-bandit']],
  [5520, ['lotus-bear', 'tide-serpent', 'smoke-orchid', 'coral-stalker', 'bone-guard']],
  [46100, ['basalt-ox', 'rust-talon', 'storm-gibbon', 'exile-blade', 'ember-gazelle']],
] as const)('一般怪調整後，化身獵物保留原有基礎經驗 %s', (exp, formIds) => {
  for (const id of formIds) expect(huntKinds[huntId(id)].exp, id).toBe(exp)
})
