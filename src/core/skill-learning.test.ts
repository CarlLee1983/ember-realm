import { describe, expect, it } from 'vitest'
import type { Items } from '../data/items'
import type { GameEvent } from './events'
import type { Game } from './game'
import { parseMap, type NpcDef } from './map'
import { collectUntil, createGameWithCharacter, createGameWithInventory, createTestGame, monsterKind, noGear, scriptedRandom, testClasses, testItems, type TestGameOptions } from './test-support'

const map = parseMap(['..........'], { x: 0, y: 0 })
const guardBook = { itemId: 'guardBook', quantity: 1 }
const rallyBook = { itemId: 'rallyBook', quantity: 1 }

/** 背包有護身書與激勵書的角色；守爐衛護身 3 級、起手技能是重擊與激勵，遊俠護身 8 級、沒有激勵。 */
function reader(options: TestGameOptions = {}) {
  return createGameWithInventory(map, { gold: 0, pack: [guardBook, rallyBook], ...noGear }, options)
}

const learnedIds = (game: Game) => game.snapshot().skills.map(skill => skill.id)
const packIds = (game: Game) => game.snapshot().inventory.pack.map(({ item }) => item.id)

describe('起手技能', () => {
  it('建角時直接學會職業的起手技能，其他技能還沒學：最低學習等級、狀態一目了然', () => {
    const game = createGameWithCharacter(map)

    expect(learnedIds(game)).toEqual(['smash', 'rally'])
    expect(game.snapshot().classSkills).toEqual([
      { id: 'smash', name: '重擊', description: '重擊目標', mpCost: 8, cooldownMs: 5000, minLevel: 1, starter: true, passive: false, status: 'already-learned', sources: [], requiresWeapon: [], weaponMismatch: false, formBlocked: false },
      { id: 'rally', name: '激勵', description: '近戰傷害提高', mpCost: 10, cooldownMs: 8000, minLevel: 1, starter: true, passive: false, status: 'already-learned', sources: [], requiresWeapon: [], weaponMismatch: false, formBlocked: false },
      { id: 'guard', name: '護身', description: '防禦增加', mpCost: 6, cooldownMs: 8000, minLevel: 3, starter: false, passive: false, status: 'level-too-low', sources: [], requiresWeapon: [], weaponMismatch: false, formBlocked: false },
    ])
  })

  it('被動技能在職業技能清單裡帶 passive 旗標，主動技能不帶：技能視窗據此分區', () => {
    const warden = testClasses.warden
    const classes = { warden: { ...warden, skills: [...(warden?.skills ?? []), { skillId: 'grit', minLevel: 5 }] } }
    const game = createGameWithCharacter(map, { classes })

    expect(game.snapshot().classSkills.map(skill => [skill.id, skill.passive, skill.status])).toEqual([
      ['smash', false, 'already-learned'],
      ['rally', false, 'already-learned'],
      ['guard', false, 'level-too-low'],
      ['grit', true, 'level-too-low'],
    ])
  })

  it('建角前沒有已學技能，也沒有職業技能清單', () => {
    const game = createTestGame(map)

    expect(game.snapshot()).toMatchObject({ skills: [], classSkills: [] })
  })
})

describe('技能書的來源', () => {
  const merchant: NpcDef = { id: 'shop', role: 'merchant', name: '商人', at: { x: 3, y: 0 }, stock: [{ itemId: 'guardBook', price: 60 }] }
  const loot = { entries: [{ itemId: 'guardBook' }, { itemId: 'rallyBook' }] }

  it('商人賣、怪物掉各自標出來；起手技能與沒有書的技能來源為空', () => {
    const shopOnly = parseMap(['..........'], { x: 0, y: 0 }, [], { npcs: [merchant] })
    const both = parseMap(['..........'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 6, y: 0 } }], { npcs: [merchant] })

    const sources = (game: Game) => game.snapshot().classSkills.map(skill => skill.sources)

    expect(sources(createGameWithCharacter(shopOnly))).toEqual([[], [], ['shop']])
    expect(sources(createGameWithCharacter(both, { monsterKinds: { dummy: monsterKind({ loot }) } }))).toEqual([[], ['drop'], ['shop', 'drop']])
  })
})

describe('快捷欄要求已學', () => {
  it('沒學會的技能放不上快捷欄：被拒、快捷欄不變；資料表沒有的技能是另一個原因', () => {
    const game = createGameWithCharacter(map)

    expect(game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'guard' } })).toEqual({ ok: false, reason: 'not-learned' })
    expect(game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'nope' } })).toEqual({ ok: false, reason: 'unknown-skill' })
    expect(game.snapshot().hotbar.every(slot => slot === null)).toBe(true)
  })

  it('學會之後放得上去也用得出來', () => {
    const game = reader({ character: { level: 3 } })
    game.dispatch({ type: 'use-item', itemId: 'guardBook' })

    expect(game.dispatch({ type: 'set-hotbar', slot: 2, entry: { kind: 'skill', skillId: 'guard' } })).toEqual({ ok: true })
    expect(game.dispatch({ type: 'use-hotbar', slot: 2 })).toEqual({ ok: true })
    expect(game.snapshot().buffs.map(buff => buff.skillId)).toEqual(['guard'])
  })
})

describe('技能書', () => {
  it('等級夠、職業有、沒學過：消耗書、加入已學技能，依序發出道具、學會技能、存檔事件', () => {
    const game = reader({ character: { level: 3 } })

    expect(game.dispatch({ type: 'use-item', itemId: 'guardBook' })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([
      { type: 'item-used', itemId: 'guardBook', name: '護身書', rarity: 'uncommon', enhancement: 0, hp: 0, mp: 0, satiety: 0 },
      { type: 'skill-learned', skillId: 'guard', name: '護身' },
      { type: 'save-due' },
    ])
    expect(packIds(game)).toEqual(['rallyBook'])
    expect(learnedIds(game)).toEqual(['smash', 'rally', 'guard'])
    expect(game.snapshot().classSkills.map(skill => skill.status)).toEqual(['already-learned', 'already-learned', 'already-learned'])
  })

  it('最低學習等級剛好夠就學得會，差一級就被拒、書不消耗、沒有事件', () => {
    const short = reader({ character: { level: 2, highestLevel: 2 } })

    expect(short.dispatch({ type: 'use-item', itemId: 'guardBook' })).toEqual({ ok: false, reason: 'level-too-low' })

    expect(packIds(short)).toEqual(['guardBook', 'rallyBook'])
    expect(learnedIds(short)).toEqual(['smash', 'rally'])
    expect(short.drainEvents()).toEqual([])
    expect(reader({ character: { level: 3 } }).dispatch({ type: 'use-item', itemId: 'guardBook' })).toEqual({ ok: true })
  })

  it('職業的技能清單沒有這個技能就被拒（職業不可用），書不消耗', () => {
    const game = reader({ character: { classId: 'rogue' } })

    expect(game.dispatch({ type: 'use-item', itemId: 'rallyBook' })).toEqual({ ok: false, reason: 'class-not-allowed' })

    expect(packIds(game)).toEqual(['guardBook', 'rallyBook'])
    expect(game.drainEvents()).toEqual([])
  })

  it('已經學過就被拒，書不消耗', () => {
    const game = reader()

    expect(game.dispatch({ type: 'use-item', itemId: 'rallyBook' })).toEqual({ ok: false, reason: 'already-learned' })

    expect(packIds(game)).toEqual(['guardBook', 'rallyBook'])
    expect(learnedIds(game)).toEqual(['smash', 'rally'])
  })

  it('判定順序：職業不可用先於等級不足，等級不足先於已學過', () => {
    const rogue = reader({ character: { classId: 'rogue' } })
    const learnedEarly = reader({ learned: ['guard'] })

    expect(rogue.dispatch({ type: 'use-item', itemId: 'rallyBook' })).toEqual({ ok: false, reason: 'class-not-allowed' })
    expect(learnedEarly.dispatch({ type: 'use-item', itemId: 'guardBook' })).toEqual({ ok: false, reason: 'level-too-low' })
  })

  it('同一個技能在不同職業的最低學習等級不同：護身守爐衛 3 級、遊俠 8 級', () => {
    const ranger = (level: number) => reader({ character: { classId: 'rogue', level, highestLevel: level } })

    expect(reader({ character: { level: 3 } }).dispatch({ type: 'use-item', itemId: 'guardBook' })).toEqual({ ok: true })
    expect(ranger(3).dispatch({ type: 'use-item', itemId: 'guardBook' })).toEqual({ ok: false, reason: 'level-too-low' })
    expect(ranger(7).dispatch({ type: 'use-item', itemId: 'guardBook' })).toEqual({ ok: false, reason: 'level-too-low' })
    expect(ranger(8).dispatch({ type: 'use-item', itemId: 'guardBook' })).toEqual({ ok: true })
  })

  it('放在快捷欄的技能書與背包的「使用」走同一條路', () => {
    const game = reader({ character: { level: 3 } })
    game.dispatch({ type: 'set-hotbar', slot: 5, entry: { kind: 'item', itemId: 'guardBook' } })

    expect(game.dispatch({ type: 'use-hotbar', slot: 5 })).toEqual({ ok: true })

    expect(learnedIds(game)).toEqual(['smash', 'rally', 'guard'])
    expect(game.dispatch({ type: 'use-hotbar', slot: 5 })).toEqual({ ok: false, reason: 'item-not-found' })
  })
})

describe('背包裡技能書的學習狀態', () => {
  it('依職業與等級顯示可學、等級不足、已學過、職業不可用，書不是技能書的道具沒有', () => {
    const warden1 = createGameWithInventory(map, { gold: 0, pack: [guardBook, rallyBook, { itemId: 'shell', quantity: 1 }], ...noGear })
    const warden3 = reader({ character: { level: 3 } })
    const rogue = reader({ character: { classId: 'rogue' } })
    const learnOf = (game: Game) => game.snapshot().inventory.pack.map(entry => entry.learn)

    expect(learnOf(warden1)).toEqual([
      { skillId: 'guard', name: '護身', status: 'level-too-low', minLevel: 3 },
      { skillId: 'rally', name: '激勵', status: 'already-learned', minLevel: 1 },
      null,
    ])
    expect(learnOf(warden3)[0]).toEqual({ skillId: 'guard', name: '護身', status: 'learnable', minLevel: 3 })
    expect(learnOf(rogue)).toEqual([
      { skillId: 'guard', name: '護身', status: 'level-too-low', minLevel: 8 },
      { skillId: 'rally', name: '激勵', status: 'class-not-allowed', minLevel: null },
    ])
  })
})

describe('降級與重置不影響已學技能', () => {
  const wolf = monsterKind({ behaviour: 'aggressive', sightRange: 5, attack: 1000, attackIntervalMs: 1000 })
  const arena = parseMap(['..........'], { x: 0, y: 0 }, [{ kind: 'wolf', at: { x: 5, y: 0 } }])
  const died = (events: readonly GameEvent[]) => events.some(event => event.type === 'player-died')

  it('死亡降級後技能仍在、仍可放上快捷欄', () => {
    const game = createGameWithInventory(arena, { gold: 0, pack: [], ...noGear }, { monsterKinds: { wolf }, random: scriptedRandom(0.5, 0.5, 0.5, 0.5), character: { level: 11, highestLevel: 11, exp: 5 }, learned: ['guard'] })

    collectUntil(game, died)

    expect(game.snapshot().character).toMatchObject({ level: 10 })
    expect(learnedIds(game)).toEqual(['smash', 'rally', 'guard'])
    expect(game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'guard' } })).toEqual({ ok: true })
  })

  it('重置屬性後技能仍在', () => {
    const items: Items = { ...testItems, reset: { name: '屬性重置道具', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 100, use: { kind: 'reset-attributes' } } }
    const game = createGameWithInventory(map, { gold: 0, pack: [{ itemId: 'reset', quantity: 1 }], ...noGear }, { items, learned: ['guard'] })

    const result = game.dispatch({ type: 'reset-attributes', creation: { str: 6, dex: 2, con: 4, int: 0, spi: 0 }, extra: { str: 0, dex: 0, con: 0, int: 0, spi: 0 } })

    expect(result).toEqual({ ok: true })
    expect(learnedIds(game)).toEqual(['smash', 'rally', 'guard'])
  })
})

describe('資料一致性', () => {
  it('技能書指向資料表沒有的技能，建立遊戲就丟錯', () => {
    const items: Items = { ...testItems, ghostBook: { name: '幽靈書', kind: 'consumable', rarity: 'common', weight: 1, price: 1, use: { kind: 'learn-skill', skillId: 'ghost' } } }

    expect(() => createTestGame(map, { items })).toThrow('ghost')
  })

  it('職業的技能清單引用資料表沒有的技能，建立遊戲就丟錯', () => {
    const classes = { ...testClasses, warden: { ...testClasses.warden, skills: [...testClasses.warden.skills, { skillId: 'ghost', minLevel: 9 }] } }

    expect(() => createTestGame(map, { classes })).toThrow('ghost')
  })
})
