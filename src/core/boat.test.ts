import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { huntKinds, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { zoneFixture } from './balance-fixture'
import { balanceGear } from './balance-game'
import { createGame, type Game } from './game'
import { toWorld, withOverland } from './overland'
import { mulberry32 } from './random'
import type { SaveData } from './save'
import { chebyshev } from './sight'
import { beside } from './test-places'

const world = withOverland(huntWorld)
const base = zoneFixture('warden', 'scorch-canyon')
const savedAt = new Date('2026-12-25T00:00:00.000Z')

/** 某張圖上的船夫；位置從地圖資料查。 */
function ferryman(mapId: string) {
  const npc = world.maps[mapId]!.npcs.find(other => other.role === 'ferryman')
  if (npc?.role !== 'ferryman') throw new Error(`${mapId} 沒有船夫`)
  return npc
}

const nextToFerryman = (mapId: string) => ({ mapId, ...beside(world.maps[mapId]!, ferryman(mapId).at) })

interface Start {
  readonly mapId?: string
  readonly x?: number
  readonly y?: number
  readonly gold?: number
  readonly save?: Partial<SaveData>
}

function start({ gold = 1000, save = {}, ...place }: Start = {}): Game {
  const player = { ...nextToFerryman('ferry'), ...place }
  const game = createGame({
    ...balanceGear, equipmentSlots: balanceGear.slots, world, monsterKinds: huntKinds, skills, classes, quests, random: mulberry32(1),
    save: { ...base, visitedSettlements: ['ember-hearth', 'ember-ferry'], ...save, inventory: { ...base.inventory, gold }, player },
  })
  game.drainEvents()
  return game
}

const takeBoat = (game: Game) => game.dispatch({ type: 'take-boat' })

describe('航線', () => {
  it.each([
    ['ferry', 'port', '引燈港'],
    ['port', 'ferry', '餘燼渡'],
  ] as const)('從 %s 的船夫付 300 金幣到 %s 對岸船夫旁', (from, to, name) => {
    const game = start({ ...nextToFerryman(from), save: { visitedSettlements: ['ember-hearth', 'ember-ferry', 'port'] } })

    expect(takeBoat(game)).toEqual({ ok: true })

    const after = game.snapshot()
    const landing = toWorld(world, to, ferryman(from).arrival)
    // 畫面層靠它知道角色是瞬間換位置，不能把鏡頭與特效內插過去。
    expect(game.hasPendingTravel()).toBe(true)
    expect(after).toMatchObject({ mapId: to, player: landing, inventory: { gold: 700 } })
    expect(after.npcs.find(npc => npc.id === ferryman(to).id)).toMatchObject({ inReach: true })
    expect(chebyshev(ferryman(from).arrival, ferryman(to).at)).toBe(1)
    expect(game.drainEvents()).toEqual([
      { type: 'boarded-boat', at: landing, fromMapId: from, mapId: to, name, gold: 300 },
      { type: 'save-due' },
    ])
  })

  it('快照的船夫帶目的地與票價，其他 NPC 沒有', () => {
    const { npcs } = start().snapshot()

    expect(npcs.find(npc => npc.id === 'ferry-ferryman')).toMatchObject({ role: 'ferryman', name: '渡口船夫', passage: { name: '引燈港', fare: 300 } })
    expect(npcs.find(npc => npc.id === 'port-ferryman')).toMatchObject({ role: 'ferryman', name: '引燈港船夫', passage: { name: '餘燼渡', fare: 300 } })
    expect(npcs.find(npc => npc.id === 'ferry-boatman')).toMatchObject({ role: 'quest-giver', passage: null })
  })

  it('金幣剛好 300 搭得成，只剩 0', () => {
    const game = start({ gold: 300 })

    expect(takeBoat(game)).toEqual({ ok: true })

    expect(game.snapshot()).toMatchObject({ mapId: 'port', inventory: { gold: 0 } })
  })

  it.each([
    ['金幣 299', { gold: 299 }, 'insufficient-gold'],
    ['離船夫太遠', { x: 11, y: 3 }, 'out-of-reach'],
  ] as const)('%s：被拒，不扣錢、不改狀態', (_label, options, reason) => {
    const game = start(options)
    const before = game.save(savedAt)

    expect(takeBoat(game)).toEqual({ ok: false, reason })

    expect(game.save(savedAt)).toEqual(before)
    expect(game.drainEvents()).toEqual([])
  })

  it('還沒有角色：被拒', () => {
    const game = createGame({ ...balanceGear, equipmentSlots: balanceGear.slots, world, monsterKinds: huntKinds, skills, classes, quests, random: mulberry32(1) })

    expect(takeBoat(game)).toEqual({ ok: false, reason: 'no-character' })
  })

  it('1 級、沒到訪過引燈港也能搭，下船算到訪並存檔', () => {
    const game = start({ save: { character: { ...base.character, level: 1, highestLevel: 1, exp: 0, hp: 1, mp: 1 } } })

    expect(takeBoat(game)).toEqual({ ok: true })

    expect(game.snapshot().settlements.find(town => town.id === 'port')).toMatchObject({ visited: true, here: true })
    expect(game.drainEvents()).toEqual([
      { type: 'settlement-discovered', settlementId: 'port', name: '引燈港' },
      { type: 'save-due' },
      expect.objectContaining({ type: 'boarded-boat' }),
      { type: 'save-due' },
    ])
  })

  it('聲望與金幣倍率不影響票價', () => {
    const game = start({ save: { character: { ...base.character, reputation: -30000 }, rates: { exp: 1, gold: 10, drop: 1 } } })

    takeBoat(game)

    expect(game.snapshot().inventory.gold).toBe(700)
  })

  it('同伴一起過河，戶外怪物與首領重生計時保留', () => {
    const bossId = huntWorld.maps.field!.bossSpawns[0]!.id
    const game = start({ save: { companions: [{ kind: 'merc-hearth-blade', power: 1, hp: 105, remainingMs: 60_000 }], bossRespawns: { [bossId]: 120_000 } } })
    const before = game.snapshot()

    takeBoat(game)

    const after = game.snapshot()
    expect(after.companions).toMatchObject([{ id: before.companions[0]!.id, remainingMs: 60_000 }])
    expect(chebyshev(after.companions[0]!, after.player)).toBeLessThanOrEqual(2)
    expect(after.monsters).toEqual(before.monsters)
    expect(game.save(savedAt)!.bossRespawns).toEqual({ [bossId]: 120_000 })
  })

  it('搭船後的存檔讀回仍在對岸，金幣已扣、船票不在背包', () => {
    const game = start()
    const pack = game.snapshot().inventory.pack
    takeBoat(game)
    const saved = game.save(savedAt)!
    const landing = toWorld(world, 'port', ferryman('ferry').arrival)

    const restored = createGame({ ...balanceGear, equipmentSlots: balanceGear.slots, world, monsterKinds: huntKinds, skills, classes, quests, random: mulberry32(1), save: saved })

    expect(restored.snapshot()).toMatchObject({ mapId: 'port', player: landing, inventory: { gold: 700, pack } })
    expect(restored.save(savedAt)).toEqual(saved)
  })

  it('引路到對岸船夫是走過去的，不會自動搭船', () => {
    const game = start()

    expect(game.dispatch({ type: 'interact', npcId: 'port-ferryman', guided: true })).toEqual({ ok: true })
    const events = []
    for (let time = 0; time < 120_000 && game.snapshot().mapId !== 'port'; time += 200) {
      game.advance(200)
      events.push(...game.drainEvents())
    }

    expect(game.snapshot()).toMatchObject({ mapId: 'port', inventory: { gold: 1000 } })
    expect(events.filter(event => event.type === 'boarded-boat')).toEqual([])
  })
})
