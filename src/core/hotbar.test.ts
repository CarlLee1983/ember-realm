import { describe, expect, it } from 'vitest'
import { parseMap } from './map'
import { createGame } from './game'
import { mulberry32 } from './random'
import { createGameWithCharacter, createGameWithInventory, createTestGame, singleMapWorld, testItems, testSkills, testClasses, gearData, noGear } from './test-support'
import type { StarterKit } from '../data/starter-kit'

const map = parseMap(['..........'], { x: 0, y: 0 })
const bare = noGear
const empty = Array.from({ length: 16 }, () => null)

describe('快捷欄指令', () => {
  it('建角前所有相關指令都被拒', () => {
    const game = createTestGame(map)

    expect(game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'smash' } })).toEqual({ ok: false, reason: 'no-character' })
    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'no-character' })
    expect(game.dispatch({ type: 'use-item', itemId: 'tonic' })).toEqual({ ok: false, reason: 'no-character' })
    expect(game.dispatch({ type: 'return-to-settlement' })).toEqual({ ok: false, reason: 'no-character' })
  })

  it('沒有起始配備時，新角色有 16 個空格（兩頁）', () => {
    expect(createGameWithCharacter(map).snapshot().hotbar).toEqual(empty)
  })

  it('技能與消耗品都能放進任一格；道具格顯示背包裡的數量，沒有就是 0', () => {
    const game = createGameWithInventory(map, { gold: 0, pack: [{ itemId: 'tonic', quantity: 3 }], ...bare })

    expect(game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'smash' } })).toEqual({ ok: true })
    expect(game.dispatch({ type: 'set-hotbar', slot: 7, entry: { kind: 'item', itemId: 'tonic' } })).toEqual({ ok: true })
    expect(game.dispatch({ type: 'set-hotbar', slot: 3, entry: { kind: 'item', itemId: 'elixir' } })).toEqual({ ok: true })

    const { hotbar } = game.snapshot()
    expect(hotbar).toHaveLength(16)
    expect(hotbar[0]).toEqual({
      kind: 'skill',
      skill: { id: 'smash', name: '重擊', description: '重擊目標', mpCost: 8, cooldownMs: 5000, cooldownRemainingMs: 0 },
      effectiveSkillId: 'smash',
      formBlocked: false,
    })
    expect(hotbar[7]).toMatchObject({ kind: 'item', item: { id: 'tonic', name: '傷藥' }, quantity: 3 })
    expect(hotbar[3]).toMatchObject({ kind: 'item', item: { id: 'elixir' }, quantity: 0 })
    expect(hotbar.filter(slot => slot === null)).toHaveLength(13)
  })

  it('後放的覆蓋原本的，null 清空該格', () => {
    const game = createGameWithCharacter(map)
    game.dispatch({ type: 'set-hotbar', slot: 2, entry: { kind: 'skill', skillId: 'smash' } })
    game.dispatch({ type: 'set-hotbar', slot: 2, entry: { kind: 'skill', skillId: 'rally' } })
    expect(game.snapshot().hotbar[2]).toMatchObject({ kind: 'skill', skill: { id: 'rally' } })

    expect(game.dispatch({ type: 'set-hotbar', slot: 2, entry: null })).toEqual({ ok: true })
    expect(game.snapshot().hotbar).toEqual(empty)
  })

  it('格子編號不對、技能或道具不存在、道具不能使用都被拒，快捷欄不變', () => {
    const game = createGameWithCharacter(map)
    const skill = { kind: 'skill', skillId: 'smash' } as const

    expect(game.dispatch({ type: 'set-hotbar', slot: 16, entry: skill })).toEqual({ ok: false, reason: 'invalid-slot' })
    expect(game.dispatch({ type: 'set-hotbar', slot: -1, entry: skill })).toEqual({ ok: false, reason: 'invalid-slot' })
    expect(game.dispatch({ type: 'set-hotbar', slot: 1.5, entry: skill })).toEqual({ ok: false, reason: 'invalid-slot' })
    expect(game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'nope' } })).toEqual({ ok: false, reason: 'unknown-skill' })
    expect(game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'item', itemId: 'nope' } })).toEqual({ ok: false, reason: 'item-not-found' })
    expect(game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'item', itemId: 'sword' } })).toEqual({ ok: false, reason: 'not-usable' })
    expect(game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'item', itemId: 'potion' } })).toEqual({ ok: false, reason: 'not-usable' })

    expect(game.snapshot().hotbar).toEqual(empty)
  })

  it('使用空格或不存在的格子被拒', () => {
    const game = createGameWithCharacter(map)

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'empty-slot' })
    expect(game.dispatch({ type: 'use-hotbar', slot: 16 })).toEqual({ ok: false, reason: 'invalid-slot' })
    expect(game.dispatch({ type: 'use-hotbar', slot: -1 })).toEqual({ ok: false, reason: 'invalid-slot' })
  })
})

describe('起始配備', () => {
  const starterKit: StarterKit = {
    gold: 15,
    items: [{ itemId: 'tonic', quantity: 2 }, { itemId: 'scroll', quantity: 1 }],
    hotbar: [{ kind: 'skill', skillId: 'smash' }, { kind: 'item', itemId: 'tonic' }, null, null, null, null, null, null],
  }
  /** 職業的起始配備在職業資料裡；這裡讓測試守爐衛帶指定的配備。 */
  const classesWith = (kit: StarterKit) => ({ ...testClasses, warden: { ...testClasses.warden, starterKit: kit } })

  it('建角時才發：金幣、道具進背包，快捷欄用預設配置', () => {
    const game = createTestGame(map, { classes: classesWith(starterKit) })
    expect(game.snapshot().inventory).toMatchObject({ gold: 0, pack: [] })

    game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points: { str: 6, dex: 2, con: 4, int: 0, spi: 0 } })

    const { inventory, hotbar } = game.snapshot()
    expect(inventory).toMatchObject({ gold: 15, weight: 3, pack: [{ item: { id: 'tonic' }, quantity: 2 }, { item: { id: 'scroll' }, quantity: 1 }] })
    expect(hotbar[0]).toMatchObject({ kind: 'skill', skill: { id: 'smash' } })
    expect(hotbar[1]).toMatchObject({ kind: 'item', item: { id: 'tonic' }, quantity: 2 })
    expect(hotbar.slice(2)).toEqual(empty.slice(2))
  })

  it('起始配備引用資料表沒有的技能或道具，建立遊戲就丟錯', () => {
    const build = (kit: StarterKit) => () => createGame({ world: singleMapWorld(map), random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: classesWith(kit), ...gearData })

    expect(build({ ...starterKit, items: [{ itemId: 'nope', quantity: 1 }] })).toThrow('nope')
    expect(build({ ...starterKit, hotbar: [{ kind: 'skill', skillId: 'nope' }, null, null, null, null, null, null, null] })).toThrow('nope')
  })

  it('起始快捷欄放了起手技能以外的技能（建角時還沒學會），建立遊戲就丟錯', () => {
    const build = (kit: StarterKit) => () => createGame({ world: singleMapWorld(map), random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: classesWith(kit), ...gearData })

    expect(build({ ...starterKit, hotbar: [{ kind: 'skill', skillId: 'guard' }, null, null, null, null, null, null, null] })).toThrow('guard')
  })
})

describe('快照', () => {
  it('快捷欄、技能、增益每一層都凍結，改快照不影響核心', () => {
    const game = createGameWithInventory(map, { gold: 0, pack: [{ itemId: 'tonic', quantity: 1 }], ...bare })
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'rally' } })
    game.dispatch({ type: 'set-hotbar', slot: 1, entry: { kind: 'item', itemId: 'tonic' } })
    game.dispatch({ type: 'use-hotbar', slot: 0 })
    game.advance(500)

    const unfrozen: string[] = []
    const visit = (value: unknown, path: string) => {
      if (typeof value !== 'object' || value === null) return
      if (!Object.isFrozen(value)) unfrozen.push(path)
      for (const [key, child] of Object.entries(value)) visit(child, `${path}.${key}`)
    }
    visit(game.snapshot(), 'snapshot')
    expect(unfrozen).toEqual([])

    const { hotbar, skills, buffs } = game.snapshot()
    expect(() => {
      ;(hotbar[1] as { quantity: number }).quantity = 99
    }).toThrow(TypeError)
    expect(() => {
      ;(skills[0] as { mpCost: number }).mpCost = 0
    }).toThrow(TypeError)
    expect(() => {
      ;(buffs[0] as { remainingMs: number }).remainingMs = 1_000_000
    }).toThrow(TypeError)
    game.advance(10)
    expect(game.snapshot().hotbar[1]).toMatchObject({ quantity: 1 })
    expect(game.snapshot().skills[0]).toMatchObject({ mpCost: 8 })
    expect(game.snapshot().buffs[0]).toMatchObject({ remainingMs: 2490 })
  })
})
