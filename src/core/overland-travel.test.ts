import { expect, it } from 'vitest'
import { classes } from '../data/classes'
import { huntKinds, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { zoneFixture } from './balance-fixture'
import { balanceGear } from './balance-game'
import { createGame } from './game'
import { isWalkable, portalAt } from './map'
import { toWorld, withOverland } from './overland'
import { mulberry32 } from './random'
import { parseSave, type SaveData } from './save'
import { chebyshev } from './sight'
import { gateTo } from './test-places'
import { noGear } from './test-support'

const world = withOverland(huntWorld)
const base = zoneFixture('warden', 'scorch-canyon')

it('舊鎮岸改成水面後，原格的戰利品仍落在最近的本區陸地', () => {
  const loot = { kind: 'item', itemId: 'rusty-sword', quantity: 1, enhancement: 3 } as const
  const shore = { mapId: 'town', x: 17, y: 19, remainingMs: 7234, loot }
  const game = arrive('town', 11, 9, {
    ...base,
    groundItems: [shore, { ...shore, x: 999 }, { ...shore, mapId: 'unknown' }],
  })
  const expected = { ...shore, y: 18 }
  const restored = game.save(new Date())!
  expect(restored.groundItems).toEqual([expected])
  expect(arrive('town', 11, 9, restored).save(new Date())!.groundItems).toEqual([expected])
})

function arrive(mapId: string, x: number, y: number, save: SaveData = base) {
  return createGame({ ...balanceGear, equipmentSlots: balanceGear.slots, world, monsterKinds: huntKinds, skills, classes, quests, random: mulberry32(1), save: { ...save, player: { mapId, x, y } } })
}

it('從當地座標讀回野外深處的延伸道路，等級與回城沿用深野外', () => {
  const game = arrive('field', 9, 58)
  expect(game.snapshot()).toMatchObject({
    mapId: 'field', player: { x: 11, y: 78 }, zone: { id: 'deep-field', levels: { from: 5, to: 10 } },
    deathGrade: 'normal', boundSettlement: 'ember-hearth',
  })
})

it.each([
  ['ferry', 8, 10, 10, 89], // 任務 NPC
  ['field', 11, 55, 13, 74], // 地城門
  ['town', 11, 21, 13, 19], // 當地超界，換算後落在野外
] as const)('續玩 %s 的非法位置只在同區找最近合法格', (mapId, x, y, toX, toY) => {
  const game = arrive(mapId, x, y)
  game.advance(100)
  expect(game.snapshot()).toMatchObject({ mapId, player: { x: toX, y: toY } })
  expect(game.drainEvents().some(e => e.type === 'map-changed')).toBe(false)
})

it('續玩時站在地城回野外的門上，移到緊鄰的可走格，不換圖', () => {
  const { at } = gateTo('dungeon', 'field')
  const game = arrive('dungeon', at.x, at.y)
  game.advance(100)
  const { mapId, player } = game.snapshot()
  expect(mapId).toBe('dungeon')
  expect(chebyshev(player, at)).toBe(1)
  expect(portalAt(huntWorld.maps.dungeon, player)).toBeUndefined()
  expect(isWalkable(huntWorld.maps.dungeon, player)).toBe(true)
  expect(game.drainEvents().some(e => e.type === 'map-changed')).toBe(false)
})

it.each([
  ['town', 11, 18, 'field', 13, 21],
  ['field', 34, 34, 'highlands', 39, 54],
  ['field', 9, 55, 'ferry', 11, 81],
  ['ferry', 11, 22, 'wastes', 13, 105],
  ['wastes', 14, 51, 'keep', 16, 161],
  ['keep', 13, 24, 'marsh', 13, 187],
  ['marsh', 11, 50, 'canyon', 13, 239],
] as const)('%s (%i,%i) 一次點擊步行至 %s 再走回，不換場景或重設路徑', (from, x, y, next, toX, toY) => {
  const game = arrive(from, x, y, { ...base, visitedSettlements: ['ember-hearth'] })
  const { x: startX, y: startY } = game.snapshot().player
  for (const [mapId, to] of [[next, { x: toX, y: toY }], [from, { x: startX, y: startY }]] as const) {
    expect(game.dispatch({ type: 'move', to })).toEqual({ ok: true })
    let before = game.snapshot()
    let crossed = false
    for (let t = 0; t < 3000; t += 40) {
      game.advance(40)
      const after = game.snapshot()
      expect(Math.hypot(after.player.x - before.player.x, after.player.y - before.player.y)).toBeLessThan(0.4)
      if (after.mapId !== before.mapId) {
        expect(after.mapId).toBe(mapId)
        expect(after.player.destination).toEqual(to)
        crossed = true
      }
      if (!after.player.destination) break
      before = after
    }
    expect(crossed).toBe(true)
    expect(game.snapshot()).toMatchObject({ mapId, player: { ...to, destination: null } })
  }
  const events = game.drainEvents()
  expect(events.some(e => e.type === 'map-changed')).toBe(false)
  if (next === 'keep' || next === 'ferry') {
    expect(events.filter(e => e.type === 'settlement-discovered').map(e => e.settlementId)).toEqual([next === 'keep' ? 'ashen-keep' : 'ember-ferry'])
  }
})

it.each([
  ['field', 'dungeon'], ['ferry', 'dungeon'], ['dungeon', 'foundry'], ['foundry', 'crypt'], ['crypt', 'vault'],
  ['wastes', 'mine'], ['keep', 'mine'], ['mine', 'shaft'], ['shaft', 'core'], ['canyon', 'temple'], ['temple', 'sanctum'], ['sanctum', 'altar'], ['port', 'shoal'], ['shoal', 'dock'], ['dock', 'sluice'], ['sluice', 'cistern'], ['sluice', 'tower'], ['tower', 'tower-2f'], ['tower-2f', 'tower-3f'], ['tower-3f', 'tower-4f'], ['tower-4f', 'tower-5f'], ['tower-5f', 'tower-6f'], ['tower-6f', 'tower-top'],
])('%s 與 %s 的副本門雙向只換場一次，落在正確空間', (from, to) => {
  const enter = huntWorld.maps[from].portals.find(p => p.to === to)!
  const back = huntWorld.maps[to].portals.find(p => p.to === from)!
  const game = arrive(from, back.arrival.x, back.arrival.y)
  for (const [id, gate] of [[from, enter], [to, back]] as const) {
    expect(game.dispatch({ type: 'move', to: toWorld(world, id, gate.at) }).ok).toBe(true)
    game.advance(500)
    expect(game.drainEvents().filter(e => e.type === 'map-changed').map(e => e.mapId)).toEqual([gate.to])
    expect(game.snapshot()).toMatchObject({ mapId: gate.to, player: { ...toWorld(world, gate.to, gate.arrival), destination: null } })
  }
})

it('荒原延伸路回城至渡口、使用傳送師回爐火鎮，保留戶外場景', () => {
  const game = arrive('wastes', 14, 54, { ...base, inventory: { ...base.inventory, pack: [{ itemId: 'return-scroll', enhancement: 0, quantity: 1 }] } })
  expect(game.snapshot()).toMatchObject({ player: { x: 16, y: 158 }, zone: { id: 'rust-waste' }, boundSettlement: 'ember-ferry' })
  expect(game.dispatch({ type: 'use-item', itemId: 'return-scroll' })).toEqual({ ok: true })
  expect(game.snapshot()).toMatchObject({ mapId: 'ferry', player: { x: 13, y: 83 }, deathGrade: 'safe', zone: null })
  expect(game.dispatch({ type: 'interact', npcId: 'ferry-teleporter' }).ok).toBe(true)
  game.advance(6000)
  expect(game.dispatch({ type: 'teleport', source: 'teleporter', settlementId: 'ember-hearth' })).toEqual({ ok: true })
  expect(game.snapshot()).toMatchObject({ mapId: 'town', player: { x: 13, y: 9 }, deathGrade: 'safe', zone: null })
  expect(game.drainEvents().filter(e => e.type === 'map-changed')).toEqual([])
})

it('走進餘燼渡後，能找老船工接受等級任務', () => {
  const game = arrive('field', 9, 59, { ...base, quests: {} })
  expect(game.dispatch({ type: 'interact', npcId: 'ferry-boatman' }).ok).toBe(true)
  game.advance(4500)
  expect(game.drainEvents()).toContainEqual({ type: 'npc-interacted', npcId: 'ferry-boatman', role: 'quest-giver' })
  expect(game.dispatch({ type: 'accept-quest', questId: 'warden-rust-seal' })).toEqual({ ok: true })
})

it('灰沼施放迅影後當刻進入峽谷，保留選取的崖居索手', () => {
  const game = arrive('marsh', 19, 51, zoneFixture('smokewalker', 'scorch-canyon'))
  const prey = game.snapshot().monsters.find(m => m.kind === 'cliff-slinger')!
  expect(game.dispatch({ type: 'attack', monsterId: prey.id }).ok).toBe(true)
  expect(game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'shadow-step' } }).ok).toBe(true)
  expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
  expect(game.snapshot()).toMatchObject({ mapId: 'canyon', zone: { id: 'scorch-canyon' }, player: { x: 21, y: 241, target: prey.id } })
  expect(game.drainEvents().filter(e => e.type === 'zone-entered').map(e => e.zoneId)).toEqual(['scorch-canyon'])
})

it('灰沼發動近戰追擊至峽谷，目標身份、傷勢與仇恨跨界保留，能隔界還擊', () => {
  const game = arrive('marsh', 19, 51)
  const prey = game.snapshot().monsters.find(m => m.kind === 'cliff-slinger')!
  expect(game.dispatch({ type: 'attack', monsterId: prey.id }).ok).toBe(true)
  game.advance(1000)
  const hurt = game.snapshot().monsters.find(m => m.id === prey.id)!
  expect(game.snapshot()).toMatchObject({ mapId: 'canyon', player: { target: prey.id } })
  expect(hurt.hp).toBeLessThan(prey.hp)
  expect(hurt.mode).toBe('aggro')
  game.dispatch({ type: 'move', to: { x: 21, y: 237 } })
  game.advance(1000)
  expect(game.snapshot()).toMatchObject({ mapId: 'marsh', zone: { id: 'grey-marsh' } })
  expect(game.snapshot().monsters.find(m => m.id === prey.id)).toMatchObject({ hp: hurt.hp, mode: 'aggro' })
  const hp = game.snapshot().character!.hp
  game.drainEvents()
  game.advance(3000)
  expect(game.drainEvents()).toContainEqual(expect.objectContaining({ type: 'attack', attacker: { kind: 'monster', id: prey.id }, ranged: true, hit: true }))
  expect(game.snapshot().character!.hp).toBeLessThan(hp)
})

it('在峽谷遭擊殺時死亡分級正確，於灰冠堡安全區重生', () => {
  const game = arrive('canyon', 13, 9, zoneFixture('warden', 'near-field'))
  game.advance(9000)
  expect(game.drainEvents()).toContainEqual(expect.objectContaining({ type: 'player-died', mapId: 'canyon', grade: 'normal', tile: { x: 15, y: 247 } }))
  expect(game.snapshot()).toMatchObject({ mapId: 'keep', player: { x: 13, y: 165 }, zone: null, deathGrade: 'safe', boundSettlement: 'ashen-keep' })
})

it('打倒野外甲蟲再進爐火鎮，原編號仍按計時重生到野外原位', () => {
  const game = arrive('field', 10, 4)
  const beetle = game.snapshot().monsters.find(m => m.x === 12 && m.y === 25)!
  expect(beetle.kind).toBe('ash-beetle')
  expect(game.dispatch({ type: 'attack', monsterId: beetle.id }).ok).toBe(true)
  game.advance(1000)
  expect(game.drainEvents()).toContainEqual({ type: 'killed', monsterId: beetle.id })
  game.dispatch({ type: 'move', to: { x: 13, y: 18 } })
  const delay = huntKinds['ash-beetle'].respawnMs!
  game.advance(delay - 1000)
  expect(game.snapshot().mapId).toBe('town')
  expect(game.snapshot().monsters.some(m => m.id === beetle.id)).toBe(false)
  game.advance(1000)
  expect(game.drainEvents()).toContainEqual({ type: 'monster-respawned', monsterId: beetle.id })
  expect(game.snapshot().monsters.filter(m => m.id === beetle.id)).toEqual([beetle])
})

it('引灰沼沼燈水母至灰冠堡，進入安全區當步怪物就放棄追擊', () => {
  const game = arrive('marsh', 5, 1)
  const lantern = game.snapshot().monsters.find(m => m.kind === 'bog-lantern')!
  game.dispatch({ type: 'attack', monsterId: lantern.id })
  game.advance(100)
  expect(game.snapshot().monsters.find(m => m.id === lantern.id)?.mode).toBe('aggro')
  game.dispatch({ type: 'move', to: { x: 13, y: 185 } })
  for (let i = 0; i < 50 && game.snapshot().mapId === 'marsh'; i++) game.advance(40)
  const safe = game.snapshot()
  expect(safe).toMatchObject({ mapId: 'keep', zone: null, deathGrade: 'safe' })
  expect(safe.monsters.find(m => m.id === lantern.id)?.mode).not.toBe('aggro')
  game.drainEvents()
  game.advance(5000)
  expect(game.drainEvents().filter(e => e.type === 'attack' || e.type === 'monster-spell')).toEqual([])
  expect(game.snapshot().character!.hp).toBeGreaterThanOrEqual(safe.character!.hp)
})

it('過界保留傭兵待命位置與契約，同時照常結算遠方首領重生', () => {
  const game = arrive('town', 11, 18, {
    ...base, companions: [{ kind: 'merc-hearth-blade', power: 1, hp: 105, remainingMs: 10000 }],
    bossRespawns: { 'near-field-boss': 1500 },
  })
  const ally = game.snapshot().companions[0]
  expect(game.dispatch({ type: 'companion-command', companionId: ally.id, order: { kind: 'hold' } }).ok).toBe(true)
  game.dispatch({ type: 'move', to: { x: 13, y: 21 } })
  game.advance(1000)
  expect(game.snapshot().mapId).toBe('field')
  expect(game.snapshot().companions).toMatchObject([{ id: ally.id, x: ally.x, y: ally.y, mode: 'hold', remainingMs: 9000 }])
  expect(game.snapshot().monsters.some(m => m.kind === 'ash-broodmother')).toBe(false)
  game.advance(500)
  expect(game.snapshot().monsters.filter(m => m.kind === 'ash-broodmother')).toMatchObject([{ x: 24, y: 46 }])
})

it('爐火鎮一次點擊前往灰冠堡，經餘燼渡並原路跨城返回，全程避開副本門', () => {
  const game = arrive('town', 11, 9, { ...base, visitedSettlements: ['ember-hearth'] })
  for (const [mapId, y] of [['keep', 165], ['town', 9]] as const) {
    const to = { x: 13, y }
    expect(game.dispatch({ type: 'move', to })).toEqual({ ok: true })
    expect(game.snapshot().player.destination).toEqual(to)
    game.advance(42000)
    expect(game.snapshot()).toMatchObject({ mapId, deathGrade: 'safe', player: { ...to, destination: null } })
  }
  const log = game.drainEvents()
  expect(log.filter(e => e.type === 'map-changed' || e.type === 'player-died')).toEqual([])
  expect(log.filter(e => e.type === 'settlement-discovered').map(e => e.settlementId)).toEqual(['ember-ferry', 'ashen-keep'])
})

it.each([0, 1])('聖殿南門第 %i 欄入港只發現一次，存檔重載可沿原路回到聖殿', offset => {
  const tx = 47 + offset
  const px = 11 + offset
  const game = arrive('temple', tx, 94, { ...base, visitedSettlements: ['ember-hearth'], templeLayoutVersion: 1 })
  expect(game.snapshot().settlements).toContainEqual({ id: 'port', name: '引燈港', fee: 3000, here: false, visited: false })
  expect(game.dispatch({ type: 'move', to: { x: tx, y: 95 } }).ok).toBe(true)
  game.advance(500)
  expect(game.snapshot()).toMatchObject({ mapId: 'port', player: { x: px, y: 1 }, deathGrade: 'safe', monsters: [] })
  expect(game.drainEvents().filter(e => e.type === 'settlement-discovered').map(e => e.settlementId)).toEqual(['port'])
  const save = game.save(new Date())!
  expect(save.player).toEqual({ mapId: 'port', x: px, y: 1 })
  const again = arrive(save.player.mapId, save.player.x, save.player.y, save)
  expect(again.snapshot().settlements).toContainEqual({ id: 'port', name: '引燈港', fee: 3000, here: true, visited: true })
  expect(again.dispatch({ type: 'move', to: { x: px, y: 0 } }).ok).toBe(true)
  again.advance(500)
  expect(again.snapshot()).toMatchObject({ mapId: 'temple', player: { x: tx, y: 94 }, deathGrade: 'danger' })
  expect(again.dispatch({ type: 'move', to: { x: tx, y: 95 } }).ok).toBe(true)
  again.advance(500)
  expect(again.snapshot().mapId).toBe('port')
  expect(again.drainEvents().filter(e => e.type === 'settlement-discovered')).toEqual([])
})

it('南門舊存檔保留 41 級任務、裝備和兩類重生倒數，經 parseSave 搬到 1F 入口就能撿回掉落物', () => {
  const old = zoneFixture('warden', 'dim-temple')
  delete old.templeLayoutVersion
  const quests = { ...old.quests, 'warden-temple-wick': { state: 'active', kills: 0 } } as const
  const bossRespawns = { 'temple-boss': 32100, 'hunt-cinder-titan': 8765 }
  const loot = { kind: 'item', itemId: 'rusty-sword', quantity: 1, enhancement: 3 } as const
  const entry = { x: 47, y: 1 }
  const parsed = parseSave({
    ...old, version: 8, player: { mapId: 'temple', x: 11, y: 51 }, quests, bossRespawns,
    groundItems: [{ mapId: 'temple', x: 11, y: 51, remainingMs: 7234, loot }],
  }, classes, balanceGear)
  if (!parsed.ok) throw new Error(parsed.detail ?? parsed.reason)
  const game = arrive('temple', entry.x, entry.y, parsed.save)
  const restored = game.save(new Date())!
  expect(restored).toMatchObject({ version: 8, quests, bossRespawns, inventory: { equipment: old.inventory.equipment } })
  expect(game.dispatch({ type: 'pick-up', groundItemId: game.snapshot().groundItems[0].id })).toEqual({ ok: true })
  game.advance(300)
  expect(game.snapshot()).toMatchObject({ mapId: 'temple', player: entry, groundItems: [] })
  expect(game.save(new Date())!.inventory.pack).toContainEqual({ itemId: 'rusty-sword', quantity: 1, enhancement: 3 })
})

it.each(Object.keys(classes))('%s 從聖殿南門入港，出港後回城與死亡重生皆落在港心', classId => {
  const old = zoneFixture(classId, 'shoal')
  const game = arrive('temple', 48, 94, {
    ...old, templeLayoutVersion: 1, visitedSettlements: ['ember-hearth', 'ember-ferry', 'ashen-keep'],
    inventory: { ...old.inventory, pack: [{ itemId: 'return-scroll', enhancement: 0, quantity: 1 }] },
  })
  expect(game.dispatch({ type: 'move', to: { x: 48, y: 95 } }).ok).toBe(true)
  game.advance(500)
  expect(game.snapshot()).toMatchObject({ mapId: 'port', player: { x: 12, y: 1 }, deathGrade: 'safe' })
  expect(game.dispatch({ type: 'move', to: { x: 12, y: 23 } }).ok).toBe(true)
  game.advance(8000)
  expect(game.snapshot()).toMatchObject({ mapId: 'shoal', player: { x: 12, y: 1 }, deathGrade: 'normal', boundSettlement: 'port' })
  const saved = game.save(new Date())!
  const center = { mapId: 'port', player: { x: 11, y: 11 }, deathGrade: 'safe', zone: null }
  expect(game.dispatch({ type: 'use-item', itemId: 'return-scroll' })).toEqual({ ok: true })
  expect(game.snapshot()).toMatchObject(center)
  const wounded = arrive('shoal', 16, 9, { ...saved, inventory: { ...saved.inventory, ...noGear }, character: { ...saved.character, hp: 1 } })
  wounded.advance(12000)
  expect(wounded.drainEvents()).toContainEqual(expect.objectContaining({ type: 'player-died', mapId: 'shoal', grade: 'normal' }))
  expect(wounded.snapshot()).toMatchObject(center)
})
