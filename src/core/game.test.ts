import { describe, expect, it } from 'vitest'
import { STEP_MS } from './game'
import { parseMap, type GameMap } from './map'
import { createGameWithCharacter, monsterKind } from './test-support'

function walkUntilStill(map: GameMap, target: { x: number; y: number }, maxMs = 20_000) {
  const game = createGameWithCharacter(map)
  game.dispatch({ type: 'move', to: target })
  const visited: { x: number; y: number }[] = []
  for (let elapsed = 0; elapsed < maxMs && game.snapshot().player.destination; elapsed += STEP_MS) {
    game.advance(STEP_MS)
    const { x, y } = game.snapshot().player
    visited.push({ x: Math.round(x), y: Math.round(y) })
  }
  return { game, visited }
}

describe('移動到某格', () => {
  it('繞過障礙，沿可通行的格子抵達目的地', () => {
    const map = parseMap(['..#..', '..#..', '.....'], { x: 0, y: 0 })
    const { game, visited } = walkUntilStill(map, { x: 4, y: 0 })

    expect(game.snapshot().player).toMatchObject({ x: 4, y: 0, destination: null })
    expect(visited.length).toBeGreaterThan(0)
    expect(visited).not.toContainEqual({ x: 2, y: 0 })
    expect(visited).not.toContainEqual({ x: 2, y: 1 })
    expect(visited.some(tile => tile.y === 2)).toBe(true)
  })

  it('點到建築時，走到最近的可達格', () => {
    const map = parseMap(['....#', '....#'], { x: 0, y: 0 })
    const { game } = walkUntilStill(map, { x: 4, y: 0 })

    expect(game.snapshot().player).toMatchObject({ x: 3, y: 0, destination: null })
  })

  it('目的地被水隔開時，走到這一側離目的地最近的格子', () => {
    const map = parseMap(['..~..', '..~..', '..~..'], { x: 0, y: 0 })
    const { game } = walkUntilStill(map, { x: 4, y: 1 })

    expect(game.snapshot().player).toMatchObject({ x: 1, y: 1, destination: null })
  })

  it('推進時間時位置逐步前進，每秒走 5 格', () => {
    const game = createGameWithCharacter(parseMap(['..........'], { x: 0, y: 0 }))
    game.dispatch({ type: 'move', to: { x: 9, y: 0 } })

    game.advance(500)
    expect(game.snapshot().player.x).toBeCloseTo(2.5)
    game.advance(500)
    expect(game.snapshot().player.x).toBeCloseTo(5)
    expect(game.snapshot().player.destination).toEqual({ x: 9, y: 0 })
    game.advance(1000)
    expect(game.snapshot().player).toMatchObject({ x: 9, y: 0, destination: null })
  })

  it('走到一半重下指令會改道，不再前往舊目的地', () => {
    const game = createGameWithCharacter(parseMap(['..........', '..........', '..........'], { x: 0, y: 0 }))
    game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
    game.advance(600)
    expect(game.snapshot().player.x).toBeCloseTo(3)

    game.dispatch({ type: 'move', to: { x: 3, y: 2 } })
    expect(game.snapshot().player.destination).toEqual({ x: 3, y: 2 })
    game.advance(3000)
    expect(game.snapshot().player).toMatchObject({ x: 3, y: 2, destination: null })
  })

  it('快照是唯讀的，外部改不到核心狀態', () => {
    const game = createGameWithCharacter(parseMap(['.....'], { x: 0, y: 0 }))
    const snapshot = game.snapshot()

    expect(() => {
      ;(snapshot.player as { x: number }).x = 4
    }).toThrow(TypeError)
    expect(game.snapshot().player.x).toBe(0)
  })

  it('改快照裡的目的地不會讓角色改道', () => {
    const game = createGameWithCharacter(parseMap(['.....', '.....'], { x: 0, y: 0 }))
    game.dispatch({ type: 'move', to: { x: 4, y: 0 } })
    game.advance(100)
    const { destination } = game.snapshot().player

    expect(() => {
      ;(destination as { x: number }).x = 0
    }).toThrow(TypeError)
    game.advance(2000)

    expect(game.snapshot().player).toMatchObject({ x: 4, y: 0, destination: null })
  })

  it('走在兩格之間改下目前所在格，會回到那一格的中心', () => {
    const game = createGameWithCharacter(parseMap(['..........'], { x: 0, y: 0 }))
    game.dispatch({ type: 'move', to: { x: 9, y: 0 } })
    game.advance(250)
    expect(game.snapshot().player.x).toBeCloseTo(1.25)

    game.dispatch({ type: 'move', to: { x: 1, y: 0 } })
    game.advance(1000)

    expect(game.snapshot().player).toMatchObject({ x: 1, y: 0, destination: null })
  })

  it('斜向走到一半在建築角落旁改道，不會踩進建築', () => {
    const rows = ['......', '...#..', '......', '.#....', '......', '......']
    const blocked = [{ x: 3, y: 1 }, { x: 1, y: 3 }]
    for (const to of [{ x: 4, y: 0 }, { x: 0, y: 4 }, { x: 5, y: 0 }, { x: 0, y: 5 }]) {
      for (let reroutedAt = 50; reroutedAt <= 700; reroutedAt += 50) {
        const game = createGameWithCharacter(parseMap(rows, { x: 0, y: 0 }))
        game.dispatch({ type: 'move', to: { x: 5, y: 5 } })
        game.advance(reroutedAt)
        game.dispatch({ type: 'move', to })
        while (game.snapshot().player.destination) {
          game.advance(STEP_MS)
          const { x, y } = game.snapshot().player
          for (const tile of [{ x: Math.floor(x), y: Math.floor(y) }, { x: Math.floor(x), y: Math.ceil(y) }, { x: Math.ceil(x), y: Math.floor(y) }, { x: Math.ceil(x), y: Math.ceil(y) }]) {
            expect(blocked).not.toContainEqual(tile)
          }
        }
        expect(game.snapshot().player).toMatchObject(to)
      }
    }
  })
})

describe('同一局的唯讀快照', () => {
  const map = parseMap(['...'], { x: 0, y: 0 })

  it('同一步重讀、取走事件和不足一步的時間都沿用快照，指令和新步長立即反映', () => {
    const game = createGameWithCharacter(map)
    const initial = game.snapshot()
    expect(game.snapshot()).toBe(initial)

    game.dispatch({ type: 'set-rates', exp: 5 })
    const changed = game.snapshot()
    expect(changed.rates.exp).toBe(5)
    expect(initial.rates.exp).toBe(1)
    expect(game.drainEvents()).toEqual([{ type: 'save-due' }])
    expect(game.snapshot()).toBe(changed)
    expect(game.drainEvents()).toEqual([])

    game.advance(STEP_MS - 1)
    expect(game.snapshot()).toBe(changed)
    game.advance(1)
    expect(game.snapshot().timeMs).toBe(STEP_MS)
    expect(changed.timeMs).toBe(0)
  })

  it('兩局共用同一張圖，各自保有自己的快照', () => {
    const first = createGameWithCharacter(map)
    const second = createGameWithCharacter(map)
    const before = second.snapshot()
    expect(first.snapshot()).not.toBe(before)
    first.dispatch({ type: 'move', to: { x: 2, y: 0 } })
    first.advance(STEP_MS)
    expect(first.snapshot().player.x).toBeGreaterThan(0)
    expect(second.snapshot()).toBe(before)
    expect(second.snapshot().player.x).toBe(0)
  })

  it('亂數回呼中讀到的攻擊前快照不會蓋過該步結算結果', () => {
    const arena = parseMap(['...'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
    let during: number | undefined
    const game = createGameWithCharacter(arena, {
      monsterKinds: { dummy: monsterKind({ maxHp: 1 }) },
      random: () => {
        during ??= game.snapshot().monsters.length
        return 0.5
      },
    })
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.advance(STEP_MS)
    expect(during).toBe(1)
    expect(game.snapshot().monsters).toHaveLength(0)
  })
})
