import { describe, expect, it } from 'vitest'
import { affectedMonsters, areaTiles, membersOf } from './area'
import type { GameEvent } from './events'
import { parseMap } from './map'
import { collectUntil, createGameWithInventory, monsterKind, noGear, scriptedRandom, type TestGameOptions } from './test-support'

const dummy = monsterKind({ maxHp: 500, attackIntervalMs: 60_000 })
const spawns = (...xs: readonly (readonly [number, number])[]) => xs.map(([x, y]) => ({ kind: 'dummy', at: { x, y } }))

/** 空手的玩家；快捷欄第 1、2、3 格是貫穿（直線）、爆裂（以目標為中心的圓）、震地（以自身為中心的圓）。 */
function caster(map: ReturnType<typeof parseMap>, options: TestGameOptions = {}) {
  const game = createGameWithInventory(map, { gold: 0, pack: [], ...noGear }, { monsterKinds: { dummy }, random: scriptedRandom(0.5, 0.5), learned: ['pierce', 'blast', 'quake'], ...options })
  game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'pierce' } })
  game.dispatch({ type: 'set-hotbar', slot: 1, entry: { kind: 'skill', skillId: 'blast' } })
  game.dispatch({ type: 'set-hotbar', slot: 2, entry: { kind: 'skill', skillId: 'quake' } })
  return game
}

/** 事件裡依序被打到的怪物 id。 */
const victims = (events: readonly GameEvent[]) => events.flatMap(event => (event.type === 'attack' && event.target.kind === 'monster' ? [event.target.id] : []))

const twoRows = ['..........', '..........']

describe('直線', () => {
  it('從施放者朝目標方向，長度內、寬度內的怪物都受影響，依距離由近到遠；旁邊一格與超出長度的不受影響', () => {
    const game = caster(parseMap(twoRows, { x: 0, y: 0 }, spawns([5, 0], [1, 0], [3, 0], [3, 1], [7, 0])))
    game.dispatch({ type: 'attack', monsterId: 3 })

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })

    const events = game.drainEvents()
    expect(events[0]).toEqual({ type: 'skill-used', skillId: 'pierce', name: '貫穿' })
    expect(victims(events)).toEqual([2, 3, 1])
    expect(game.snapshot().monsters.map(monster => monster.hp)).toEqual([487, 487, 487, 500, 500])
  })

  it('超過單次最大目標數時留下離施放者最近的幾個，遠的不受影響', () => {
    const game = caster(parseMap(twoRows, { x: 0, y: 0 }, spawns([4, 0], [3, 0], [2, 0], [1, 0])))
    game.dispatch({ type: 'attack', monsterId: 2 })

    game.dispatch({ type: 'use-hotbar', slot: 0 })

    expect(victims(game.drainEvents())).toEqual([4, 3, 2])
    expect(game.snapshot().monsters.find(monster => monster.id === 1)?.hp).toBe(500)
  })

  it('每個目標各自判命中與傷害，亂數依受影響的順序取', () => {
    const game = caster(parseMap(twoRows, { x: 0, y: 0 }, spawns([1, 0], [2, 0])), { random: scriptedRandom(0.5, 0.5, 0.99, 0.5) })
    game.dispatch({ type: 'attack', monsterId: 2 })

    game.dispatch({ type: 'use-hotbar', slot: 0 })

    expect(game.drainEvents().filter(event => event.type === 'attack')).toEqual([
      { type: 'attack', skillId: 'pierce', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 13 },
      { type: 'attack', skillId: 'pierce', attacker: { kind: 'player' }, target: { kind: 'monster', id: 2 }, hit: false, damage: 0 },
    ])
  })
})

describe('以目標為中心的圓', () => {
  const threeRows = ['..........', '..........', '..........']

  it('目標本身最先、其餘等距的依怪物 id 由小到大，超過上限的被截掉', () => {
    const game = caster(parseMap(threeRows, { x: 0, y: 1 }, spawns([3, 1], [5, 1], [4, 1], [4, 2])))
    game.dispatch({ type: 'attack', monsterId: 3 })

    expect(game.dispatch({ type: 'use-hotbar', slot: 1 })).toEqual({ ok: true })

    expect(victims(game.drainEvents())).toEqual([3, 1, 2])
    expect(game.snapshot().monsters.find(monster => monster.id === 4)?.hp).toBe(500)
  })

  it('中心要通過視線檢查：目標被牆擋住就被拒，什麼都不扣', () => {
    const game = caster(parseMap(['..#.......'], { x: 0, y: 0 }, spawns([5, 0])))
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(game.dispatch({ type: 'use-hotbar', slot: 1 })).toEqual({ ok: false, reason: 'no-line-of-sight' })

    expect(game.drainEvents()).toEqual([])
    expect(game.snapshot().character).toMatchObject({ mp: 34 })
  })

  it('爆炸本身不被牆擋：中心看得到，牆後的怪物照樣受影響', () => {
    const game = caster(parseMap(['......#...'], { x: 0, y: 0 }, spawns([5, 0], [7, 0])))
    game.dispatch({ type: 'attack', monsterId: 1 })

    game.dispatch({ type: 'use-hotbar', slot: 1 })

    expect(victims(game.drainEvents())).toEqual([1, 2])
  })

  it('目標超出射程：先走到射程（6）內再爆裂，中心的怪物受影響', () => {
    const game = caster(parseMap(['..........'], { x: 0, y: 0 }, spawns([8, 0])))
    game.dispatch({ type: 'attack', monsterId: 1 })

    expect(game.dispatch({ type: 'use-hotbar', slot: 1 })).toEqual({ ok: true })
    expect(game.drainEvents()).toEqual([])
    const events = collectUntil(game, collected => collected.some(event => event.type === 'attack'))

    expect(victims(events)).toEqual([1])
    expect(game.snapshot().player).toMatchObject({ x: 2, y: 0 })
  })

  it('沒有選目標被拒', () => {
    const game = caster(parseMap(['..........'], { x: 0, y: 0 }, spawns([2, 0])))

    expect(game.dispatch({ type: 'use-hotbar', slot: 1 })).toEqual({ ok: false, reason: 'no-target-in-range' })
  })
})

describe('以自身為中心的圓', () => {
  it('不需要目標：按下就出手，受影響的是範圍內最近的幾個（上限 2），被動怪轉為追擊', () => {
    const game = caster(parseMap(twoRows, { x: 0, y: 0 }, spawns([5, 0], [2, 1], [1, 0])))

    expect(game.dispatch({ type: 'use-hotbar', slot: 2 })).toEqual({ ok: true })

    expect(victims(game.drainEvents())).toEqual([3, 2])
    expect(game.snapshot().monsters.map(monster => monster.mode)).toEqual(['idle', 'aggro', 'aggro'])
  })

  it('範圍內沒有怪物也能放，照扣 MP', () => {
    const game = caster(parseMap(['..........'], { x: 0, y: 0 }, spawns([8, 0])))

    expect(game.dispatch({ type: 'use-hotbar', slot: 2 })).toEqual({ ok: true })

    expect(game.drainEvents()).toEqual([{ type: 'skill-used', skillId: 'quake', name: '震地' }])
    expect(game.snapshot().character).toMatchObject({ mp: 28 })
  })
})

describe('範圍打死怪物', () => {
  const kinds = { weak: monsterKind({ maxHp: 10 }), tank: dummy }

  it('打死的不是選定目標：目標仍保留，照常結算經驗', () => {
    const map = parseMap(twoRows, { x: 0, y: 0 }, [{ kind: 'weak', at: { x: 1, y: 0 } }, { kind: 'tank', at: { x: 3, y: 0 } }])
    const game = caster(map, { monsterKinds: kinds })
    game.dispatch({ type: 'attack', monsterId: 2 })

    game.dispatch({ type: 'use-hotbar', slot: 0 })

    expect(game.drainEvents().map(event => event.type)).toEqual(['skill-used', 'attack', 'killed', 'exp-gained', 'attack'])
    expect(game.snapshot().player.target).toBe(2)
  })

  it('打死選定目標時清掉目標', () => {
    const map = parseMap(twoRows, { x: 0, y: 0 }, [{ kind: 'weak', at: { x: 1, y: 0 } }, { kind: 'tank', at: { x: 3, y: 0 } }])
    const game = caster(map, { monsterKinds: kinds })
    game.dispatch({ type: 'attack', monsterId: 1 })

    game.dispatch({ type: 'use-hotbar', slot: 0 })

    expect(game.snapshot().player.target).toBeNull()
  })
})

describe('受影響怪物的純函式（畫面預覽範圍用）', () => {
  const map = parseMap(Array.from({ length: 6 }, () => '........'), { x: 7, y: 5 }, [], { safeZone: [{ x: 0, y: 0, width: 3, height: 6 }] })
  const monsters = [
    { id: 1, x: 1, y: 2 },
    { id: 2, x: 4, y: 2 },
    { id: 3, x: 3, y: 3 },
    { id: 4, x: 3, y: 2 },
  ]

  it('不在安全區的怪物才算：以自身為中心、半徑 3 時，安全區內的 1 號不受影響', () => {
    expect(affectedMonsters(map, monsters, { x: 3, y: 2 }, { kind: 'self-circle', radius: 3, maxTargets: 9 }, null)).toEqual([4, 2, 3])
  })

  it('單體只回傳目標，沒有目標回傳空清單', () => {
    expect(affectedMonsters(map, monsters, { x: 6, y: 2 }, { kind: 'single' }, 2)).toEqual([2])
    expect(affectedMonsters(map, monsters, { x: 6, y: 2 }, { kind: 'single' }, null)).toEqual([])
  })

  it('以目標為中心的圓沒有目標時回傳空清單', () => {
    expect(affectedMonsters(map, monsters, { x: 6, y: 2 }, { kind: 'target-circle', radius: 2, maxTargets: 9 }, null)).toEqual([])
  })
})

describe('依位置選出對象的純函式（怪物前搖結算、之後的同伴共用）', () => {
  const map = parseMap(Array.from({ length: 6 }, () => '........'), { x: 7, y: 5 }, [], { safeZone: [{ x: 0, y: 0, width: 3, height: 6 }] })
  const crowd = [
    { id: 0, x: 3, y: 3 },
    { id: 7, x: 4, y: 2 },
    { id: 3, x: 3, y: 1 },
    { id: 9, x: 7, y: 2 },
    { id: 5, x: 1, y: 2 },
  ]

  it('超過單次上限時留下離中心近的，等距再依 id 由小到大；安全區內的不算', () => {
    expect(membersOf(map, crowd, { x: 3, y: 2 }, { x: 3, y: 2 }, { kind: 'self-circle', radius: 3, maxTargets: 2 })).toEqual([0, 3])
    expect(membersOf(map, crowd, { x: 3, y: 2 }, { x: 3, y: 2 }, { kind: 'self-circle', radius: 3, maxTargets: 9 })).toEqual([0, 3, 7])
  })

  it('以目標為中心的圓用 aim 當中心，不是施放者；單體只有 aim 那一格', () => {
    expect(membersOf(map, crowd, { x: 7, y: 5 }, { x: 4, y: 2 }, { kind: 'target-circle', radius: 1, maxTargets: 9 })).toEqual([7, 0, 3])
    expect(membersOf(map, crowd, { x: 7, y: 5 }, { x: 4, y: 2 }, { kind: 'single' })).toEqual([7])
  })

  it('直線從施放者朝 aim 延伸', () => {
    expect(membersOf(map, crowd, { x: 7, y: 2 }, { x: 5, y: 2 }, { kind: 'line', length: 4, width: 1, maxTargets: 9 })).toEqual([7])
  })

  it('預警格子只列地圖內、不含安全區的格子，由上到下、由左到右', () => {
    expect(areaTiles(map, { kind: 'self-circle', radius: 1, maxTargets: 3 }, { x: 3, y: 0 }, { x: 3, y: 0 })).toEqual([
      { x: 3, y: 0 }, { x: 4, y: 0 },
      { x: 3, y: 1 }, { x: 4, y: 1 },
    ])
  })
})
