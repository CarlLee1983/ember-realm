import { expect, it } from 'vitest'
import { createGame, type Game } from './game'
import { parseMap } from './map'
import { cast, createCompanionGame } from './test-companions'
import { bossKind, collectUntil, createGameWithCharacter, gameOptionsOf, monsterKind, scriptedRandom } from './test-support'

const wolf = monsterKind({ behaviour: 'aggressive', sightRange: 20, attackIntervalMs: 1000, maxHp: 13 })
const at = (x: number) => ({ x, y: 0 })

function attackers(game: Game) {
  return new Set(game.drainEvents().flatMap(e => e.type === 'attack' && e.attacker.kind === 'monster' ? [e.attacker.id] : []))
}

it('單格通道內快怪在慢怪後排隊，前排倒下才補位出手', () => {
  const map = parseMap(['............'], at(2), [5, 6, 7, 8].map(x => ({ kind: x === 5 ? 'slow' : 'wolf', at: at(x) })))
  const game = createGameWithCharacter(map, { monsterKinds: { wolf, slow: { ...wolf, moveSpeed: 2 } }, random: scriptedRandom(0.5) })
  for (let i = 0; i < 400; i++) {
    game.advance(10)
    const xs = game.snapshot().monsters.map(m => m.x)
    expect(Math.min(xs[1] - xs[0], xs[2] - xs[1], xs[3] - xs[2])).toBeGreaterThanOrEqual(1)
  }
  expect(game.snapshot().monsters.map(m => m.x)).toEqual([3, 4, 5, 6])
  expect(attackers(game)).toEqual(new Set([1]))
  game.dispatch({ type: 'attack', monsterId: 1 })
  game.advance(2000)
  expect(game.snapshot().monsters.map(m => m.x)).toEqual([3, 4, 5])
  expect(attackers(game)).toEqual(new Set([2]))
})

it.each([
  { range: 1, pack: [[8, 5], [9, 5], [10, 5], [11, 5]] },
  { range: 3, pack: [[8, 5], [9, 5], [10, 5], [11, 5]] },
  { range: 1, pack: [[10, 4], [10, 5], [10, 6], [10, 7], [11, 4], [11, 6]] },
])('空地上射程 $range 的怪物分開接近，各自站定後持續出手（$pack）', ({ range, pack }) => {
  const map = parseMap(Array(11).fill('...............'), { x: 5, y: 5 }, pack.map(([x, y]) => ({ kind: 'wolf', at: { x, y } })))
  const game = createGameWithCharacter(map, { monsterKinds: { wolf: { ...wolf, range } }, random: scriptedRandom(0.5) })
  let previous = game.snapshot().monsters
  for (let i = 0; i < 350; i++) {
    game.advance(10)
    const current = game.snapshot().monsters
    const positions = current.map(m => [Math.round(m.x), Math.round(m.y)].join(','))
    expect(new Set([...positions, '5,5']).size).toBe(pack.length + 1)
    const steps = current.map((m, j) => Math.hypot(m.x - previous[j].x, m.y - previous[j].y))
    expect(Math.max(...steps)).toBeLessThanOrEqual(0.030001)
    previous = current
  }
  game.drainEvents()
  game.advance(1500)
  expect(attackers(game)).toEqual(new Set(pack.map((_, i) => i + 1)))
  expect(game.snapshot().monsters).toEqual(previous)
})

it.each([1, 4])('玩家可以走進射程 %i 的怪物腳下，怪物讓到安全區外相鄰格繼續攻擊', range => {
  const map = parseMap(['........'], at(2), [{ kind: 'wolf', at: at(3) }], { safeZone: [{ ...at(0), width: 3, height: 1 }] })
  const game = createGameWithCharacter(map, { monsterKinds: { wolf: { ...wolf, range } }, random: scriptedRandom(0.5) })
  game.advance(200)
  game.dispatch({ type: 'move', to: at(3) })
  game.advance(1500)
  expect(game.snapshot().player).toMatchObject(at(3))
  expect(game.snapshot().monsters[0]).toMatchObject(at(4))
  expect(attackers(game)).toEqual(new Set([1]))
})

it('八隻怪沿對角線包圍，走到可出手的位置就停下，不繼續等原先的攻擊格', () => {
  const spawns = [15, 16, 17, 18, 19, 20, 21, 22].map(x => ({ kind: 'wolf', at: { x, y: x } }))
  const map = parseMap(Array(25).fill('.'.repeat(25)), { x: 12, y: 12 }, spawns)
  const game = createGameWithCharacter(map, { monsterKinds: { wolf: { ...wolf, moveSpeed: 4, attackIntervalMs: 1100 } }, random: scriptedRandom(0.99) })
  game.advance(8000)
  expect(attackers(game)).toEqual(new Set([1, 2, 3, 4, 5, 6, 7, 8]))
})

it('重生避開正在走的一步的兩端，原生成點尚未踏入也不能搶位', () => {
  const map = parseMap(['........'], at(2), [{ kind: 'dummy', at: at(3) }, { kind: 'wolf', at: at(4) }])
  const dummy = monsterKind({ maxHp: 13, respawnMs: 100 })
  const game = createGameWithCharacter(map, { monsterKinds: { dummy, wolf }, random: scriptedRandom(0.5) })
  game.dispatch({ type: 'attack', monsterId: 1 })
  game.advance(150)
  expect(game.snapshot().monsters[1].x).toBeGreaterThan(3.5)
  expect(game.snapshot().monsters[1].x).toBeLessThan(4)
  expect(game.snapshot().monsters[0]).toMatchObject({ id: 1, x: 1 })
  game.advance(500)
  expect(game.snapshot().monsters.map(m => m.x)).toEqual([1, 3])
})

it('前排脫戰時若回家路線被後排占用，等到實際回家才回滿血', () => {
  const map = parseMap(['..........'], at(3), [5, 6].map(x => ({ kind: x === 5 ? 'wolf' : 'slow', at: at(x) })), {
    safeZone: [{ ...at(0), width: 2, height: 1 }],
  })
  const game = createGameWithCharacter(map, {
    monsterKinds: { wolf: { ...wolf, maxHp: 40 }, slow: { ...wolf, moveSpeed: 1 } }, random: scriptedRandom(0.5),
  })
  game.advance(2000)
  game.dispatch({ type: 'attack', monsterId: 1 })
  game.advance(10)
  game.dispatch({ type: 'move', to: at(1) })
  game.advance(900)
  expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'returning', hp: 27 })
  for (let i = 0; i < 200; i++) {
    game.advance(10)
    const [front, back] = game.snapshot().monsters
    expect(back.x - front.x).toBeGreaterThanOrEqual(1)
    if (front.x < 5) expect(front.hp).toBe(27)
  }
  expect(game.snapshot().monsters).toMatchObject([{ mode: 'idle', hp: 40, x: 5 }, { mode: 'idle', x: 6 }])
})

it('玩家直線跑遠時，追兵不會每逢玩家換格就折回原格心', () => {
  const map = parseMap(['..................'], at(6), [{ kind: 'wolf', at: at(12) }])
  const game = createGameWithCharacter(map, { monsterKinds: { wolf }, random: scriptedRandom(0.5) })
  game.dispatch({ type: 'move', to: at(0) })
  let x = 12
  for (let i = 0; i < 120; i++) {
    game.advance(10)
    const next = game.snapshot().monsters[0].x
    expect(next).toBeLessThanOrEqual(x)
    x = next
  }
  expect(x).toBeCloseTo(8.43)
})

it.each([1, 6])('同伴與迎面而來的怪物分開站定，仍持續攻擊指定目標（%i 隻）', count => {
  const spawns = Array.from({ length: count }, (_, i) => ({ kind: 'wolf', at: { x: 4, y: 7 + i } }))
  const map = parseMap(Array(14).fill('.........'), { x: 4, y: 4 }, spawns)
  const game = createCompanionGame(map, { monsterKinds: { wolf: { ...wolf, maxHp: 5000, moveSpeed: 4 } }, random: scriptedRandom(0.99) })
  cast(game, 'conjure')
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  game.advance(4000)
  game.drainEvents()
  game.advance(2200)
  const { companions: [ally], monsters } = game.snapshot()
  expect(monsters.some(m => m.x === Math.round(ally.x) && m.y === Math.round(ally.y))).toBe(false)
  const strikes = game.drainEvents().filter(e => e.type === 'attack' && e.attacker.kind === 'companion')
  expect(strikes.length).toBeGreaterThanOrEqual(2)
  expect(strikes[0]).toMatchObject({ target: { kind: 'monster', id: 1 } })
})

it.each([4, 5])('玩家一直站在回巢路線 x=%i，怪物仍能回家、讓位並反擊', x => {
  const map = parseMap(['......'], at(1), [{ kind: 'wolf', at: at(5) }], { safeZone: [{ ...at(0), width: 1, height: 1 }] })
  const game = createGameWithCharacter(map, { monsterKinds: { wolf: { ...wolf, maxHp: 40, moveSpeed: 1 } }, random: scriptedRandom(0.5) })
  game.advance(3500)
  game.dispatch({ type: 'move', to: at(0) })
  game.advance(300)
  expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'returning' })
  game.dispatch({ type: 'move', to: at(x) })
  game.advance(4000)
  game.drainEvents()
  game.dispatch({ type: 'attack', monsterId: 1 })
  game.advance(1300)
  expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'aggro', x: x === 4 ? 5 : 4 })
  expect(attackers(game)).toEqual(new Set([1]))
})

it.each(['wolf', 'boss'])('進場與重生都不把 %s 挪到安全區另一側、走不回家的空格', kind => {
  const spawn = { kind, at: at(0) }
  const map = parseMap(['...'], at(0), kind === 'wolf' ? [spawn] : [], {
    safeZone: [{ ...at(1), width: 1, height: 1 }],
    bossSpawns: kind === 'boss' ? [{ ...spawn, id: 'den' }] : [],
  })
  const game = createGameWithCharacter(map, { monsterKinds: { wolf, boss: bossKind() } })
  expect(game.snapshot().monsters).toEqual([])
  game.advance(1000)
  expect(game.snapshot().monsters).toEqual([])
  game.dispatch({ type: 'move', to: at(1) })
  game.advance(500)
  expect(game.snapshot().monsters).toMatchObject([{ id: 1, kind, x: 0, mode: 'idle' }])
  expect(game.drainEvents()).toContainEqual({ type: 'monster-respawned', monsterId: 1 })
})

it.each([4, 5])('待命同伴守在回程 x=%i，怪物到家才回滿血、最後與同伴分開', x => {
  const map = parseMap(['......'], at(1), [{ kind: 'wolf', at: at(5) }], { safeZone: [{ ...at(0), width: 1, height: 1 }] })
  const game = createCompanionGame(map, { monsterKinds: { wolf: { ...wolf, maxHp: 40, moveSpeed: 1 } }, random: scriptedRandom(0.5) })
  game.advance(3500)
  game.dispatch({ type: 'attack', monsterId: 1 })
  game.advance(10)
  game.dispatch({ type: 'move', to: at(0) })
  game.advance(300)
  game.dispatch({ type: 'move', to: at(x - 1) })
  game.advance(x === 4 ? 650 : 850)
  cast(game, 'conjure')
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'hold' } })
  expect(game.snapshot().companions[0]).toMatchObject({ mode: 'hold', x })
  game.dispatch({ type: 'move', to: at(0) })
  game.advance(1450)
  expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'returning', hp: 27 })
  game.advance(2000)
  expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'idle', x: x === 4 ? 5 : 4, hp: 40 })
})

it.each([1, 3])('玩家迎面走進射程 %i，怪物在原格收步、按時出手', range => {
  const enemy = at(range === 1 ? 3 : 5)
  const map = parseMap(['........'], at(1), [{ kind: 'wolf', at: enemy }])
  const game = createGameWithCharacter(map, { monsterKinds: { wolf: { ...wolf, range, attackIntervalMs: 250 } }, random: scriptedRandom(0.5) })
  game.dispatch({ type: 'move', to: at(2) })
  game.advance(250)
  expect(attackers(game)).toEqual(new Set())
  game.advance(10)
  expect(attackers(game)).toEqual(new Set([1]))
  expect(game.snapshot().monsters[0]).toMatchObject(enemy)
})

it('脫戰時互占生成點的怪物側身讓路，各自走回原位', () => {
  const homes = [[7, 6], [7, 7], [7, 8], [8, 8], [10, 7], [10, 5]]
  const map = parseMap(Array(15).fill('.'.repeat(19)), { x: 9, y: 7 }, homes.map(([x, y]) => ({ kind: 'wolf', at: { x, y } })), {
    safeZone: [{ x: 0, y: 0, width: 2, height: 15 }],
  })
  const game = createGameWithCharacter(map, { monsterKinds: { wolf: { ...wolf, attack: 1, attackIntervalMs: 1300, moveSpeed: 4 } }, random: scriptedRandom(0.99) })
  game.advance(2800)
  game.dispatch({ type: 'move', to: { x: 1, y: 7 } })
  for (let i = 0; i < 120; i++) {
    game.advance(100)
    const positions = game.snapshot().monsters.map(m => [Math.round(m.x), Math.round(m.y)].join(','))
    expect(new Set(positions).size).toBe(6)
  }
  expect(game.snapshot().monsters).toMatchObject(homes.map(([x, y]) => ({ mode: 'idle', x, y })))
})

it('返家後讓位避開其他怪物的家格，仍在後方的慢怪可以正常回家', () => {
  const map = parseMap(['.......'], at(1), [{ kind: 'slow', at: at(4) }, { kind: 'wolf', at: at(5) }], {
    safeZone: [{ ...at(0), width: 1, height: 1 }],
  })
  const game = createCompanionGame(map, {
    monsterKinds: { slow: { ...wolf, moveSpeed: 0.25 }, wolf: { ...wolf, moveSpeed: 1 } }, random: scriptedRandom(0.99),
  })
  game.advance(8500)
  game.dispatch({ type: 'move', to: at(0) })
  game.advance(300)
  game.dispatch({ type: 'move', to: at(4) })
  game.advance(850)
  cast(game, 'conjure')
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'hold' } })
  expect(game.snapshot().companions[0]).toMatchObject({ mode: 'hold', x: 5 })
  game.dispatch({ type: 'move', to: at(0) })
  game.advance(12000)
  expect(game.snapshot().monsters).toMatchObject([{ mode: 'idle', x: 4 }, { mode: 'idle', x: 6 }])
})

function blockedHome(passive = false) {
  const map = parseMap(['......'], at(1), [{ kind: 'wolf', at: at(5) }], {
    safeZone: [{ ...at(0), width: 1, height: 1 }],
  })
  const behaviour = passive ? 'passive' : 'aggressive'
  const game = createCompanionGame(map, { monsterKinds: { wolf: { ...wolf, behaviour, moveSpeed: 0.5 } }, random: scriptedRandom(0.99) })
  if (passive) {
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.advance(700)
    game.dispatch({ type: 'move', to: at(1) })
  }
  game.advance(6500)
  game.dispatch({ type: 'move', to: at(0) })
  game.advance(300)
  game.dispatch({ type: 'move', to: at(4) })
  game.advance(850)
  cast(game, 'conjure')
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'hold' } })
  game.dispatch({ type: 'move', to: at(3) })
  game.advance(250)
  cast(game, 'bowman', 1)
  game.dispatch({ type: 'companion-command', companionId: 2, order: { kind: 'hold' } })
  expect(game.snapshot().companions).toMatchObject([{ mode: 'hold', x: 5 }, { mode: 'hold', x: 4 }])
  game.dispatch({ type: 'move', to: at(0) })
  game.advance(8000)
  expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'idle', x: 5 })
  game.dispatch({ type: 'companion-command', companionId: 2, order: { kind: 'dismiss' } })
  return game
}

it('回家時相鄰格也有待命同伴，該格騰空後再讓位，不需啟用巡邏', () => {
  const game = blockedHome()
  game.advance(2500)
  expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'idle', x: 4 })
})

it('讓位不會搶走同伴走到一半改待命時仍要走完的落腳點', () => {
  const game = blockedHome()
  expect(cast(game, 'mercenary')).toEqual({ ok: true })
  game.dispatch({ type: 'companion-command', companionId: 3, order: { kind: 'attack', monsterId: 1 } })
  game.advance(10)
  game.dispatch({ type: 'companion-command', companionId: 3, order: { kind: 'hold' } })
  game.advance(200)
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'dismiss' } })
  game.advance(2500)
  expect(game.snapshot().companions).toMatchObject([{ id: 3, mode: 'hold', x: 4 }])
  expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'idle', x: 5 })
})

it('玩家在被動怪讓位途中走進落腳點，怪物從實際停下的格子再讓開', () => {
  const game = blockedHome(true)
  game.advance(400)
  expect(game.snapshot().monsters[0].x).toBeLessThan(5)
  game.dispatch({ type: 'move', to: at(4) })
  game.advance(4200)
  expect(game.snapshot().player).toMatchObject(at(4))
  expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'idle', x: 3 })
})

it.each([4.41, 4.365, 4.34, 4.29, 4.1, 4.01])('怪物讓位走到 x=%f 時玩家也選了同一格，兩者停穩後仍能分開', threshold => {
  const game = blockedHome(true)
  for (let i = 0; i < 300 && game.snapshot().monsters[0].x > threshold; i++) game.advance(10)
  expect(game.snapshot().monsters[0].x).toBeLessThanOrEqual(threshold)
  game.dispatch({ type: 'move', to: at(4) })
  game.advance(4200)
  expect(game.snapshot().player).toMatchObject(at(4))
  expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'idle', x: 3 })
})

it.each([
  { side: '#####..##', late: false },
  { side: '#####.###', late: false },
  { side: '#####..##', late: true },
  { side: '#####.###', late: true },
])('回巢後讓位不會永久堵住另一隻怪物的單格通道（側道 $side，慢怪較晚脫戰 $late）', ({ side, late }) => {
  const home = { x: 5, y: 1 }
  const exit = { x: 5, y: 2 }
  const map = parseMap(['.........', side, '#####.###'], at(7), [{ kind: 'guard', at: home }, { kind: 'slow', at: at(8) }], {
    safeZone: [{ ...(late ? exit : at(0)), width: 1, height: 1 }],
  })
  const game = createGameWithCharacter(map, {
    monsterKinds: {
      guard: monsterKind({ moveSpeed: 0.94, maxHp: 40, leashRange: late ? 0.7 : 50 }),
      slow: { ...wolf, moveSpeed: 0.5, sightRange: 2 },
    },
    random: scriptedRandom(0.5),
  })
  // 先把慢怪引過岔路，再把被動怪拉離生成點。
  game.dispatch({ type: 'move', to: at(1) })
  game.advance(12500)
  game.dispatch({ type: 'move', to: at(5) })
  game.advance(850)
  game.dispatch({ type: 'attack', monsterId: 1 })
  game.advance(10)
  game.dispatch({ type: 'move', to: at(late ? 1 : 0) })
  game.advance(late ? 1300 : 1100)
  game.dispatch({ type: 'move', to: late ? home : exit })
  if (late) {
    game.advance(2700)
    expect(game.snapshot().monsters).toMatchObject([{ mode: 'idle', x: 5, y: 0 }, { mode: 'aggro' }])
    game.dispatch({ type: 'move', to: exit })
  }
  // 有側道先走側道；沒有時等玩家通過。若已停在路中間，等慢怪確實受阻才退回家格。
  const settled = late || side === '#####.###' ? home : { x: 6, y: 1 }
  for (let i = 0; i < 180; i++) {
    game.advance(100)
    const [guard, slow] = game.snapshot().monsters
    expect([Math.round(guard.x), Math.round(guard.y)]).not.toEqual([Math.round(slow.x), Math.round(slow.y)])
    if (i >= 60) expect(guard).toMatchObject({ mode: 'idle', hp: 40, ...settled })
  }
  expect(game.snapshot().player).toMatchObject(exit)
  expect(game.snapshot().monsters[1]).toMatchObject({ mode: 'idle', x: 8, y: 0 })
})

it('狹道上沒有側移空間，擋路的巡邏怪仍能往前走到岔口，讓後方怪物回家', () => {
  const home = { x: 5, y: 1 }
  const map = parseMap(['.........', '#####.###'], at(6), [{ kind: 'guard', at: home }, { kind: 'wolf', at: at(8) }], {
    safeZone: [{ ...at(0), width: 1, height: 1 }],
  })
  const options = {
    monsterKinds: { guard: monsterKind({ moveSpeed: 5 }), wolf: { ...wolf, moveSpeed: 5, sightRange: 3 } },
    random: scriptedRandom(0.5),
  }
  const save = createGameWithCharacter(map, options).save(new Date())!
  const game = createGame({ ...gameOptionsOf(map, options), save, idlePatrol: true })
  game.dispatch({ type: 'move', to: at(1) })
  collectUntil(game, () => game.snapshot().monsters[0].x === 4, 12000)
  expect(game.snapshot().monsters).toMatchObject([{ mode: 'idle', x: 4, y: 0 }, { mode: 'aggro', x: 2 }])
  game.dispatch({ type: 'move', to: at(0) })
  game.advance(500)
  expect(game.snapshot().monsters[1]).toMatchObject({ mode: 'returning', x: 3 })
  collectUntil(game, () => game.snapshot().monsters[1].mode === 'idle', 15000)
  expect(game.snapshot().monsters[1]).toMatchObject({ mode: 'idle', x: 8, y: 0 })
})

function blockedCompanion(side: string, occupied: number[] = []) {
  const spawns = [at(2), at(4), ...occupied.map(x => ({ x, y: 1 }))]
  const map = parseMap(['.....', side], at(0), spawns.map(tile => ({ kind: 'dummy', at: tile })))
  const game = createCompanionGame(map, {
    monsterKinds: { dummy: monsterKind({ maxHp: 500, attackIntervalMs: 60000 }) }, random: scriptedRandom(0.5),
  })
  cast(game, 'conjure')
  game.dispatch({ type: 'move', to: at(1) })
  game.advance(220)
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 2 } })
  game.advance(20)
  const ally = game.snapshot().companions[0]
  expect(Math.hypot(ally.x - 1, ally.y)).toBeCloseTo(0.1)
  return game
}

it.each(['指定攻擊', '跟隨鎖定', '自動助戰'])('同伴途中改打玩家面前的怪物（%s），直路沒有空位就走到側面持續出手', order => {
  const game = blockedCompanion('#..##')
  if (order === '指定攻擊') {
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  } else {
    game.dispatch({ type: 'attack', monsterId: 1 })
    if (order === '自動助戰') {
      game.advance(10)
      game.dispatch({ type: 'move', to: at(1) })
    }
    game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'follow' } })
  }
  let before = game.snapshot().companions[0]
  for (let i = 0; i < 40; i++) {
    game.advance(10)
    const next = game.snapshot().companions[0]
    expect(Math.hypot(next.x - before.x, next.y - before.y)).toBeLessThanOrEqual(0.050001)
    before = next
  }
  game.advance(2000)
  expect(game.snapshot().player).toMatchObject(at(1))
  expect(game.snapshot().companions[0]).toMatchObject({ mode: order === '指定攻擊' ? 'attack' : 'follow', target: 1, y: 1 })
  const strikes = game.drainEvents().filter(event => event.type === 'attack' && event.attacker.kind === 'companion')
  expect(strikes.length).toBeGreaterThanOrEqual(2)
  expect(strikes[0]).toMatchObject({ target: { kind: 'monster', id: 1 }, hit: true })
})

it('讓位時不搶怪物已占的攻擊格', () => {
  const game = blockedCompanion('#..##', [1])
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  game.advance(500)
  expect(game.snapshot().companions[0]).toMatchObject({ target: 1, x: 2, y: 1 })
  expect(game.snapshot().monsters[0].hp).toBeLessThan(500)
})

it.each([
  { side: '#####', occupied: [] },
  { side: '#.###', occupied: [] },
  { side: '##.##', occupied: [] },
  { side: '#..##', occupied: [1, 2] },
])('側面無路、隔牆或已滿時同伴等待，直路空出才出手（$side）', ({ side, occupied }) => {
  const game = blockedCompanion(side, occupied)
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  game.advance(1500)
  expect(game.snapshot().companions[0]).toMatchObject({ target: 1, y: 0 })
  expect(game.snapshot().monsters[0].hp).toBe(500)
  game.dispatch({ type: 'move', to: at(0) })
  game.advance(500)
  expect(game.snapshot().companions[0]).toMatchObject({ target: 1, ...at(1) })
  expect(game.snapshot().monsters[0].hp).toBeLessThan(500)
})

it.each(['.......', '#######'])('前排怪物擋住直線出手格，有側路才繞行（%s）', side => {
  const map = parseMap(['.......', side], at(0), [5, 4].map(x => ({ kind: 'dummy', at: at(x) })))
  const game = createCompanionGame(map, {
    monsterKinds: { dummy: monsterKind({ maxHp: 500, attackIntervalMs: 60000 }) }, random: scriptedRandom(0.5),
  })
  cast(game, 'conjure')
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  for (let i = 0; i < 120; i++) {
    game.advance(10)
    const ally = game.snapshot().companions[0]
    expect([Math.round(ally.x), Math.round(ally.y)]).not.toEqual([4, 0])
  }
  const { monsters, companions } = game.snapshot()
  expect(monsters[1].hp).toBe(500)
  if (side === '.......') {
    expect(companions[0]).toMatchObject({ target: 1, y: 1 })
    expect(monsters[0].hp).toBeLessThan(500)
  } else {
    expect(companions[0]).toMatchObject({ target: 1, ...at(1) })
    expect(monsters[0].hp).toBe(500)
  }
})

it.each(['#..##', '#####'])('玩家停在同伴腳下時，有空位才讓開，不打斷原有出手間隔（%s）', side => {
  const map = parseMap(['.....', side], at(0), [{ kind: 'dummy', at: at(2) }])
  const game = createCompanionGame(map, {
    monsterKinds: { dummy: monsterKind({ maxHp: 500, attackIntervalMs: 60000 }) }, random: scriptedRandom(0.5),
  })
  cast(game, 'conjure')
  game.dispatch({ type: 'move', to: at(1) })
  game.advance(220)
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  game.advance(10)
  const afterHit = game.snapshot().monsters[0].hp
  expect(afterHit).toBeLessThan(500)
  game.advance(990)
  expect(game.snapshot().companions[0]).toMatchObject({ target: 1, y: side === '#####' ? 0 : 1 })
  expect(game.snapshot().monsters[0].hp).toBe(afterHit)
  game.advance(10)
  expect(game.snapshot().monsters[0].hp).toBeLessThan(afterHit)
})

it('冷卻快結束時玩家才走上來，先按時出手再側移', () => {
  const map = parseMap(['.....', '#..##'], at(0), [{ kind: 'dummy', at: at(2) }])
  const game = createCompanionGame(map, {
    monsterKinds: { dummy: monsterKind({ maxHp: 500, attackIntervalMs: 60000 }) }, random: scriptedRandom(0.5),
  })
  cast(game, 'conjure')
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  game.advance(550)
  const afterHit = game.snapshot().monsters[0].hp
  game.dispatch({ type: 'move', to: at(1) })
  game.advance(450)
  expect(game.snapshot().monsters[0].hp).toBe(afterHit)
  game.advance(10)
  expect(game.snapshot().monsters[0].hp).toBeLessThan(afterHit)
  game.advance(500)
  expect(game.snapshot().companions[0]).toMatchObject({ target: 1, y: 1 })
})

it('同伴剛開始繞過前排就收到待命指令，只走完已踏出的一步', () => {
  const map = parseMap(['.......', '.......'], at(0), [5, 4].map(x => ({ kind: 'dummy', at: at(x) })))
  const game = createCompanionGame(map, { monsterKinds: { dummy: monsterKind({ maxHp: 500 }) }, random: scriptedRandom(0.5) })
  cast(game, 'conjure')
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  game.advance(220)
  expect(game.snapshot().companions[0].x).toBe(1)
  collectUntil(game, () => game.snapshot().companions[0].x > 1, 1000)
  expect(game.snapshot().companions[0].x).toBeGreaterThan(1)
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'hold' } })
  game.advance(2000)
  const { companions, monsters } = game.snapshot()
  expect(companions[0]).toMatchObject({ mode: 'hold', target: null, x: 2 })
  expect(monsters[0].hp).toBe(500)
})

it('與玩家同格但還打不到怪時，可行經數格繞開前排', () => {
  const map = parseMap(['.....', '.....'], at(0), [4, 3].map(x => ({ kind: 'dummy', at: at(x) })))
  const game = createCompanionGame(map, { monsterKinds: { dummy: monsterKind({ maxHp: 500 }) }, random: scriptedRandom(0.5) })
  cast(game, 'conjure')
  game.dispatch({ type: 'move', to: at(1) })
  game.advance(220)
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  game.advance(1500)
  expect(game.snapshot().companions[0]).toMatchObject({ target: 1, x: 3, y: 1 })
  expect(game.snapshot().monsters[0].hp).toBeLessThan(500)
})

it('遠程同伴繞過占位時用完整射程，能從側邊射擊就不必貼近怪物', () => {
  const map = parseMap(['.........', '.........'], at(0), [8, 4, 5, 6, 7].map(x => ({ kind: 'dummy', at: at(x) })))
  const game = createCompanionGame(map, { monsterKinds: { dummy: monsterKind({ maxHp: 500 }) }, random: scriptedRandom(0.5) })
  cast(game, 'bowman')
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  const hits = collectUntil(game, events => events.some(e => e.type === 'attack' && e.attacker.kind === 'companion'), 2500)
  expect(hits).toContainEqual(expect.objectContaining({ type: 'attack', ranged: true, target: { kind: 'monster', id: 1 } }))
  expect(game.snapshot().companions[0]).toMatchObject({ target: 1, x: 4, y: 1 })
})

it.each(['跟隨', '擊殺後', '待命'])('沒有目標時玩家站到同伴格上，跟隨同伴可讓到旁邊，待命保持不動（%s）', order => {
  const enemies = order === '擊殺後' ? [{ kind: 'dummy', at: at(2) }] : []
  const game = createCompanionGame(parseMap(['....'], at(0), enemies), {
    monsterKinds: { dummy: monsterKind({ maxHp: 1 }) }, random: scriptedRandom(0.5),
  })
  cast(game, 'conjure')
  if (order === '待命') game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'hold' } })
  game.dispatch({ type: 'move', to: at(1) })
  game.advance(220)
  if (order === '擊殺後') game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  game.advance(1200)
  const { monsters, player, companions } = game.snapshot()
  expect(monsters).toHaveLength(0)
  expect(player).toMatchObject(at(1))
  expect(companions[0]).toMatchObject(order === '待命' ? { mode: 'hold', x: 1 } : { mode: 'follow', x: 0 })
})

it('同伴跟隨途中怪物在落點重生，停步後同伴讓出原格，仍在跟隨範圍內', () => {
  const game = createCompanionGame(parseMap(['......'], at(0), [{ kind: 'dummy', at: at(3) }]), {
    monsterKinds: { dummy: monsterKind({ maxHp: 1, respawnMs: 1050 }) }, random: scriptedRandom(0.5),
  })
  cast(game, 'conjure')
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  game.advance(300)
  expect(game.snapshot().monsters).toHaveLength(0)
  game.dispatch({ type: 'move', to: at(5) })
  game.advance(1150)
  expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'idle', x: 3 })
  expect(game.snapshot().companions[0]).toMatchObject({ mode: 'follow', x: 3 })
  game.advance(1000)
  expect(game.snapshot().companions[0]).toMatchObject({ mode: 'follow', x: 4 })
})

it('跟隨同伴和玩家共格且唯一鄰格已有待命同伴，出口空出才讓位', () => {
  const game = createCompanionGame(parseMap(['..'], at(0), []))
  cast(game, 'conjure')
  game.dispatch({ type: 'move', to: at(1) })
  game.advance(220)
  cast(game, 'mercenary', 1)
  game.dispatch({ type: 'companion-command', companionId: 2, order: { kind: 'hold' } })
  game.advance(1000)
  expect(game.snapshot().companions).toMatchObject([{ mode: 'follow', x: 1 }, { mode: 'hold', x: 0 }])
  game.dispatch({ type: 'companion-command', companionId: 2, order: { kind: 'dismiss' } })
  game.advance(1000)
  expect(game.snapshot().companions[0]).toMatchObject({ mode: 'follow', x: 0 })
})

it('主動怪仍在等前排離開時，同伴能繞過前排打破雙方互等', () => {
  const map = parseMap(['.......', '##.....'], at(0), [{ kind: 'wolf', at: at(5) }, { kind: 'dummy', at: at(4) }])
  const game = createCompanionGame(map, {
    monsterKinds: { wolf: { ...wolf, maxHp: 500, attackIntervalMs: 60000 }, dummy: monsterKind() }, random: scriptedRandom(0.5),
  })
  cast(game, 'conjure')
  game.advance(4000)
  expect(game.snapshot().monsters[0].hp).toBeLessThan(500)
})

it('共格的同伴可經兩步讓到空出手格，仍在下次攻擊時間前站定', () => {
  const spawns = [{ x: 2, y: 1 }, at(2), { x: 1, y: 1 }].map(tile => ({ kind: 'dummy', at: tile }))
  const game = createCompanionGame(parseMap(['....', '....', '....'], at(0), spawns), {
    monsterKinds: { dummy: monsterKind({ maxHp: 500, attackIntervalMs: 60000 }) }, random: scriptedRandom(0.5),
  })
  cast(game, 'conjure')
  game.dispatch({ type: 'move', to: at(1) })
  game.advance(220)
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  game.advance(10)
  const afterHit = game.snapshot().monsters[0].hp
  expect(afterHit).toBeLessThan(500)
  game.advance(990)
  expect(game.snapshot().companions[0]).toMatchObject({ x: 1, y: 2 })
  expect(game.snapshot().monsters[0].hp).toBe(afterHit)
  game.advance(10)
  expect(game.snapshot().monsters[0].hp).toBeLessThan(afterHit)
})

it.each(['.......', '#######'])('同伴直路中段有靜止怪物時優先繞過，有空出手格時可繼續攻擊（%s）', side => {
  const map = parseMap(['.......', side], at(0), [5, 3].map(x => ({ kind: 'dummy', at: at(x) })))
  const game = createCompanionGame(map, {
    monsterKinds: { dummy: monsterKind({ maxHp: 500, attackIntervalMs: 60000 }) }, random: scriptedRandom(0.5),
  })
  cast(game, 'conjure')
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  for (let i = 0; i < 200; i++) {
    game.advance(10)
    const ally = game.snapshot().companions[0]
    if (side === '.......') expect([Math.round(ally.x), Math.round(ally.y)]).not.toEqual([3, 0])
  }
  expect(game.snapshot().monsters[0].hp).toBeLessThan(500)
  expect(game.snapshot().monsters[1].hp).toBe(500)
})

it('同伴等候通道時，改打另一隻怪會立即朝新目標移動', () => {
  const map = parseMap(['.......'], at(0), [5, 4, 3].map(x => ({ kind: 'dummy', at: at(x) })))
  const game = createCompanionGame(map, { monsterKinds: { dummy: monsterKind({ maxHp: 500 }) } })
  cast(game, 'conjure')
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  game.advance(100)
  expect(game.snapshot().companions[0]).toMatchObject({ x: 1, target: 1 })
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 3 } })
  game.advance(10)
  expect(game.snapshot().companions[0]).toMatchObject({ x: 1.05, target: 3 })
})

it('玩家提前讓出攻擊格，同伴不等下輪重試就能站定出手', () => {
  const game = blockedCompanion('#####')
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  game.advance(10)
  game.dispatch({ type: 'move', to: at(0) })
  game.advance(140)
  expect(game.snapshot().monsters[0].hp).toBeLessThan(500)
})

it('同伴接到攻擊指令時，會繞開留有追擊路徑但停在格心等待的怪物', () => {
  const map = parseMap(['......', '#.....'], at(0), [{ kind: 'wolf', at: at(2) }, { kind: 'dummy', at: at(4) }])
  const game = createCompanionGame(map, {
    monsterKinds: { wolf, dummy: monsterKind({ maxHp: 500 }) }, random: scriptedRandom(0.5),
  })
  cast(game, 'conjure')
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'hold' } })
  game.advance(20)
  expect(game.snapshot().monsters[0]).toMatchObject({ mode: 'aggro', ...at(2) })
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 2 } })
  for (let i = 0; i < 80; i++) {
    game.advance(10)
    const { companions: [ally], monsters: [front] } = game.snapshot()
    expect([Math.round(ally.x), Math.round(ally.y)]).not.toEqual([Math.round(front.x), Math.round(front.y)])
  }
  expect(game.snapshot().monsters[1].hp).toBeLessThan(500)
})
