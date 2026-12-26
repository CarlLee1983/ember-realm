import { expect, it } from 'vitest'
import { classes } from '../data/classes'
import { huntId, huntKinds, hunts, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { zoneFixture } from './balance-fixture'
import { balanceGear } from './balance-game'
import { createGame } from './game'
import { validHearthMark } from './hearth-ring'
import { parseMap } from './map'
import { toLocal, toWorld, withOverland } from './overland'
import { mulberry32 } from './random'
import { gateTo, landing, nextTo, spawnOf } from './test-places'
import { collectUntil } from './test-support'
import { parseSaveText, serializeSave, type SaveData } from './save'

const world = withOverland(huntWorld)
const at = (mapId: string, x: number, y: number) => toWorld(world, mapId, { x, y })
const base = zoneFixture('warden', 'scorch-canyon')

const home = { type: 'hearth-ring', action: 'home' } as const
const back = { type: 'hearth-ring', action: 'return' } as const
const road = { mapId: 'field', x: 35, y: 80 }
function load(save: SaveData, scene = world) {
  return createGame({ ...balanceGear, equipmentSlots: balanceGear.slots, world: scene, monsterKinds: huntKinds, skills, classes, quests, random: mulberry32(1), save })
}
function arrive(player = road, index = 0, save: SaveData = base, scene = world) {
  const ring = [null, null].map((_, i) => i === index ? { itemId: 'hearth-ring', enhancement: 0 } : null)
  const inventory = { ...save.inventory, equipment: { ...save.inventory.equipment, ring } }
  return load({ ...save, player, inventory }, scene)
}

it.each([0, 1])('戒槽 %i 滿載回城及單次返獵，保留延伸路座標、戶外怪物與物品', index => {
  const game = arrive(road, index, { ...base, inventory: { ...base.inventory, pack: [{ itemId: 'return-scroll', enhancement: 0, quantity: 100000 }] } })
  const before = game.snapshot()
  expect(before.inventory.load).toBe('full')
  expect(game.dispatch(home)).toEqual({ ok: true })
  expect(game.snapshot()).toMatchObject({ mapId: 'town', hearthMark: road })
  expect(game.dispatch(home).ok).toBe(false)
  expect(game.dispatch(back)).toEqual({ ok: true })
  expect(game.snapshot()).toMatchObject({ mapId: 'field', player: at('field', 35, 80), monsters: before.monsters, inventory: before.inventory })
  expect(game.snapshot()).not.toHaveProperty('hearthMark')
  expect(game.dispatch(back).ok).toBe(false)
})

function clearBeetle(save = base) {
  const game = arrive({ mapId: 'field', x: 33, y: 11 }, 0, save)
  const beetle = game.snapshot().monsters.find(m => m.x === at('field', 33, 10).x && m.y === at('field', 33, 10).y)!
  expect(game.dispatch({ type: 'attack', monsterId: beetle.id }).ok).toBe(true)
  game.advance(1000)
  expect(game.drainEvents()).toContainEqual({ type: 'killed', monsterId: beetle.id })
  return { game, beetle }
}

function standOnBeetleSpawn() {
  const { game, beetle } = clearBeetle()
  expect(game.dispatch({ type: 'move', to: at('field', 33, 10) }).ok).toBe(true)
  game.advance(500)
  expect(game.snapshot().player).toMatchObject(at('field', 33, 10))
  return { game, beetle }
}

it('擊殺甲蟲後從生成點回城，返獵後重開保留玩家原位，甲蟲另找鄰格', () => {
  const { game, beetle } = standOnBeetleSpawn()
  expect(game.dispatch(home).ok).toBe(true)
  expect(game.dispatch(back).ok).toBe(true)
  const reopened = load(game.save(new Date())!).snapshot()
  expect(reopened.player).toMatchObject(at('field', 33, 10))
  expect(reopened.monsters.filter(m => m.id === beetle.id)).toEqual([{ ...beetle, y: at('field', 33, 9).y }])
})

const boss = { mapId: 'vault', ...spawnOf('vault', 'forge-colossus') }
const clayShell = hunts.find(hunt => hunt.formId === 'clay-shell')!

it('封印地庫獵物被擊倒後，回城、重開與立即返獵都不能提早取得下一張卷軸', () => {
  const kind = huntId('knell-knight')
  const mark = nextTo('vault', kind)
  const game = arrive(mark, 0, zoneFixture('warden', 'dim-temple'))
  const enemy = game.snapshot().monsters.find(m => m.kind === kind)!
  expect(game.dispatch({ type: 'attack', monsterId: enemy.id }).ok).toBe(true)
  const events = collectUntil(game, log => log.some(e => e.type === 'killed' && e.monsterId === enemy.id), 60_000)
  expect(events).toContainEqual({ type: 'killed', monsterId: enemy.id })
  expect(game.dispatch(home).ok).toBe(true)
  const fresh = game.save(new Date())!
  const parsed = parseSaveText(serializeSave(fresh), classes, balanceGear)
  if (!parsed.ok) throw new Error(parsed.detail ?? parsed.reason)
  const inside = load(parsed.save)
  inside.advance(10_000)
  expect(inside.dispatch(back).ok).toBe(true)
  expect(inside.snapshot().monsters.some(m => m.kind === kind)).toBe(false)
  const resumed = load(inside.save(new Date())!)
  resumed.advance(49_000)
  expect(resumed.snapshot().monsters.some(m => m.kind === kind)).toBe(false)
  resumed.advance(1000)
  expect(resumed.snapshot().monsters.filter(m => m.kind === kind)).toHaveLength(1)
  const outside = load(fresh)
  outside.advance(60_000)
  expect(outside.dispatch(back).ok).toBe(true)
  expect(outside.snapshot().monsters.filter(m => m.kind === kind)).toHaveLength(1)
})

it.each([boss, { mapId: 'field', x: 33, y: 10 }, { mapId: clayShell.mapId, ...clayShell.at }])('返獵避開 $mapId ($x,$y) 的怪物和地城進場生成點', mark => {
  const game = mark.mapId === 'field' ? standOnBeetleSpawn().game : arrive(mark)
  const { x, y } = game.snapshot().player
  expect(game.dispatch(home).ok).toBe(true)
  const town = game.snapshot().player
  expect(game.hasPendingTravel()).toBe(true)
  expect(game.drainEvents().filter(e => e.type === 'returned-to-settlement')).toEqual([
    { type: 'returned-to-settlement', source: 'hearth-ring', at: { x: town.x, y: town.y } },
  ])
  expect(game.hasPendingTravel()).toBe(false)
  if (mark.mapId === 'field') {
    game.advance(huntKinds['ash-beetle'].respawnMs!)
    expect(game.snapshot().monsters).toContainEqual(expect.objectContaining({ kind: 'ash-beetle', x, y }))
  }
  expect(game.dispatch(back).ok).toBe(true)
  const result = game.snapshot()
  const destination = toLocal(world, mark.mapId, result.player)
  expect(game.drainEvents().filter(e => e.type === 'returned-to-hunt')).toEqual([
    { type: 'returned-to-hunt', mapId: mark.mapId, name: world.maps[mark.mapId].name ?? mark.mapId,
      x: destination.x, y: destination.y, at: { x: result.player.x, y: result.player.y } },
  ])
  expect(result.mapId).toBe(mark.mapId)
  expect(Math.abs(result.player.x - x) + Math.abs(result.player.y - y)).toBe(1)
  expect(result.monsters.some(m => m.x === result.player.x && m.y === result.player.y)).toBe(false)
})

const companions = [{ kind: 'merc-hearth-blade', power: 1, hp: 105, remainingMs: 300_000 }]

it('跨空間返獵只看地城生成點，不挪動與戶外玩家、傭兵或甲蟲座標相同的怪物', () => {
  const { regions, maps } = world.overland!
  const homes = [at('town', 11, 9), at('town', 11, 8), at('field', 33, 10)]
  const dungeon = parseMap(Array<string>(60).fill('.'.repeat(140)), { x: 1, y: 1 }, homes.map(at => ({ kind: 'slag-golem', at })))
  const scene = { ...world, overland: { regions, maps: { ...maps, dungeon } } }
  const game = arrive({ mapId: 'dungeon', ...homes[0] }, 0, { ...base, companions }, scene)
  expect(game.dispatch(home).ok).toBe(true)
  expect(game.snapshot()).toMatchObject({ player: homes[0], companions: [homes[1]] })
  expect(game.snapshot().monsters).toContainEqual(expect.objectContaining({ ...homes[2], kind: 'ash-beetle' }))
  expect(game.dispatch(back).ok).toBe(true)
  const result = game.snapshot()
  expect(result.player).toMatchObject({ x: homes[0]!.x - 1, y: homes[0]!.y })
  expect(result.monsters.filter(m => !m.boss).slice(-3)).toMatchObject(homes)
})

it('返獵傭兵站在甲蟲生成點，甲蟲重生到鄰格', () => {
  const { game, beetle } = clearBeetle({ ...base, companions })
  expect(game.dispatch(home).ok).toBe(true)
  expect(game.dispatch(back).ok).toBe(true)
  expect(game.snapshot().companions).toMatchObject([at('field', 33, 10)])
  expect(game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'hold' } }).ok).toBe(true)
  game.advance(huntKinds['ash-beetle'].respawnMs!)
  expect(game.snapshot().companions).toMatchObject([at('field', 33, 10)])
  expect(game.snapshot().monsters.filter(m => m.id === beetle.id)).toEqual([{ ...beetle, y: at('field', 33, 9).y }])
})

it('回城重開後返獵，首領倒數到期避開生成點上的傭兵', () => {
  const game = arrive({ ...boss, y: boss.y + 1 }, 0, { ...base, companions, bossRespawns: { 'dungeon-boss': 500 } })
  expect(game.dispatch(home).ok).toBe(true)
  const reopened = load(game.save(new Date())!)
  expect(reopened.dispatch(back).ok).toBe(true)
  reopened.advance(490)
  expect(reopened.snapshot().monsters.some(m => m.boss)).toBe(false)
  const { x, y } = boss
  expect(reopened.snapshot().companions).toMatchObject([{ x, y }])
  reopened.advance(10)
  expect(reopened.snapshot().companions).toMatchObject([{ x, y }])
  expect(reopened.snapshot().monsters.filter(m => m.boss)).toMatchObject([{ x, y: y - 1 }])
})

it('首領未到重生時間可回原格，倒數照舊', () => {
  const game = arrive(boss, 0, { ...base, bossRespawns: { 'dungeon-boss': 5000 } })
  expect(game.dispatch(home).ok).toBe(true)
  game.advance(1000)
  expect(game.dispatch(back).ok).toBe(true)
  expect(game.snapshot().player).toMatchObject({ x: boss.x, y: boss.y })
  expect(game.save(new Date())!.bossRespawns['dungeon-boss']).toBe(4000)
})

it('首領重生，周圍隔牆時不穿牆、不換圖也不清除記點', () => {
  const { regions, maps } = world.overland!
  const vault = maps.vault
  const terrain = vault.terrain.map((row, y) => row.map((t, x) => Math.max(Math.abs(x - boss.x), Math.abs(y - boss.y)) === 1 ? 'cliff' as const : t))
  const scene = { ...world, overland: { regions, maps: { ...maps, vault: { ...vault, terrain } } } }
  const game = arrive(boss, 0, { ...base, bossRespawns: { 'dungeon-boss': 500 } }, scene)
  expect(game.dispatch(home).ok).toBe(true)
  game.advance(1000)
  game.drainEvents()
  const before = game.snapshot()
  expect(game.dispatch(back)).toEqual({ ok: false, reason: 'ring-blocked' })
  expect(game.snapshot()).toEqual(before)
  expect(game.drainEvents()).toEqual([])
})

it('地城原格被佔，略過緊鄰的傳送門，下一步仍留在地城', () => {
  const { regions, maps } = world.overland!
  const at = { x: 2, y: 1 }
  const dungeon = parseMap(Array<string>(3).fill('.....'), at, [{ kind: 'slag-golem', at }], {
    portals: [{ ...maps.dungeon.portals.find(portal => portal.to === 'field')!, at: { x: 2, y: 0 } }],
  })
  const scene = { ...world, overland: { regions, maps: { ...maps, dungeon } } }
  const game = arrive({ mapId: 'dungeon', ...at }, 0, base, scene)
  expect(game.dispatch(home).ok).toBe(true)
  expect(game.dispatch(back).ok).toBe(true)
  game.advance(100)
  expect(game.snapshot()).toMatchObject({ mapId: 'dungeon', player: { x: 1, y: 1 } })
})

it('解除追擊、保留卸戒前的記點，重新出城後只能記下新位置', () => {
  const game = arrive()
  expect(game.dispatch({ type: 'attack', monsterId: game.snapshot().monsters[0].id }).ok).toBe(true)
  expect(game.dispatch(home).ok).toBe(true)
  expect(game.snapshot().player).toMatchObject({ target: null, destination: null })
  expect(game.dispatch({ type: 'unequip', slot: 'ring' }).ok).toBe(true)
  expect(game.dispatch(back)).toEqual({ ok: false, reason: 'ring-required' })
  expect(game.snapshot().hearthMark).toEqual(road)
  expect(game.dispatch({ type: 'equip', slot: 'ring', itemId: 'hearth-ring' }).ok).toBe(true)
  expect(game.dispatch({ type: 'move', to: at('field', 41, 1) }).ok).toBe(true)
  game.advance(6000)
  expect(game.dispatch(back).ok).toBe(false)
  expect(game.dispatch(home).ok).toBe(true)
  expect(game.snapshot().hearthMark).toEqual({ mapId: 'field', x: 41, y: 1 })
})

it('卷軸回城不會留下記點', () => {
  const game = arrive(road, 0, { ...base, inventory: { ...base.inventory, pack: [{ itemId: 'return-scroll', enhancement: 0, quantity: 1 }] } })
  expect(game.dispatch({ type: 'return-to-settlement' }).ok).toBe(true)
  expect(game.dispatch(back)).toEqual({ ok: false, reason: 'ring-no-mark' })
})

it.each([11, 12])('舊聖殿第 %i 欄的記點與掉落搬到 1F 入口，重存後仍可返獵一次並撿回', x => {
  const keep = { mapId: 'keep', x: 13, y: 5 }
  const old = { mapId: 'temple', x, y: 51 }
  const inside = { mapId: 'temple', ...landing('canyon', 'temple') }
  const legacy = arrive(keep, 0, zoneFixture('warden', 'dim-temple')).save(new Date(0))!
  delete legacy.experienceCurveVersion
  delete legacy.templeLayoutVersion
  legacy.resumeEffects = { buffs: [], cooldowns: [], hearthMark: old }
  legacy.groundItems = [{ ...old, remainingMs: 50_000, loot: { kind: 'gold', amount: 27 } }]
  function reopen(save: SaveData) {
    const parsed = parseSaveText(serializeSave(save), classes, balanceGear)
    if (!parsed.ok) throw new Error(parsed.detail ?? parsed.reason)
    return load(parsed.save)
  }
  const first = reopen(legacy)
  expect(first.snapshot().hearthMark).toEqual(inside)
  const game = reopen(first.save(new Date(0))!)
  expect(game.dispatch(back)).toEqual({ ok: true })
  expect(game.snapshot()).toMatchObject({ mapId: 'temple', player: landing('canyon', 'temple'), groundItems: [landing('canyon', 'temple')] })
  expect(game.snapshot()).not.toHaveProperty('hearthMark')
  const { inventory, groundItems } = game.snapshot()
  expect(game.dispatch({ type: 'pick-up', groundItemId: groundItems[0].id })).toEqual({ ok: true })
  game.advance(400)
  expect(game.snapshot().inventory.gold).toBe(inventory.gold + 27)
  expect(arrive(keep, 0, game.save(new Date(0))!).dispatch(back)).toEqual({ ok: false, reason: 'ring-no-mark' })
  // 南門封掉後那一格只是普通地面。
  expect(validHearthMark(world, old)).toBe(true)
})

it('記點限自有三欄，不採用原型鏈座標或跨區座標', () => {
  const inherited = Object.assign(Object.create({ x: 35 }), { mapId: 'field', y: 80, extra: 9 })
  expect(validHearthMark(world, inherited)).toBe(false)
  expect(validHearthMark(world, { ...road, y: 82 })).toBe(false)
  expect(validHearthMark(world, { mapId: 'dungeon', ...gateTo('dungeon', 'field').at })).toBe(false)
})
