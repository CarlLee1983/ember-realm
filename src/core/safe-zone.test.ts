import { describe, expect, it } from 'vitest'
import { STEP_MS } from './game'
import { parseMap } from './map'
import { createGameWithInventory, monsterKind, scriptedRandom } from './test-support'

const bare = { gold: 0, pack: [], equipment: { weapon: null, armor: null } }
const row = '..........'
/** x 0–3 是安全區；怪物在 (6, 0)。 */
const zone = [{ x: 0, y: 0, width: 4, height: 1 }]
const dummy = monsterKind({ maxHp: 1000, attack: 5, attackIntervalMs: 500, moveSpeed: 3 })

function gameAt(spawn: { x: number; y: number }, monsterAt = { x: 7, y: 0 }) {
  const spawned = parseMap([row], spawn, [{ kind: 'dummy', at: monsterAt }], { safeZone: zone })
  return createGameWithInventory(spawned, bare, { monsterKinds: { dummy }, random: scriptedRandom(0.5) })
}

/** 快照裡的怪物所在格（座標四捨五入）；用來比對「走過哪些格」。 */
const tileKey = (monster: { readonly x: number; readonly y: number }) => `${Math.round(monster.x)},${Math.round(monster.y)}`

describe('安全區：怪物', () => {
  it('追擊中的怪物不會踩進安全區；玩家進了安全區它就放棄回到生成點，不再出手', () => {
    const game = gameAt({ x: 6, y: 0 })
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.advance(1000)
    expect(game.snapshot().monsters[0]).toMatchObject({ x: 7, y: 0, mode: 'aggro' })
    game.drainEvents()

    game.dispatch({ type: 'move', to: { x: 0, y: 0 } })
    let closest = Infinity
    const attacksOnPlayer: number[] = []
    for (let elapsed = 0; elapsed < 6000; elapsed += STEP_MS) {
      game.advance(STEP_MS)
      closest = Math.min(closest, game.snapshot().monsters[0]?.x ?? Infinity)
      for (const event of game.drainEvents()) if (event.type === 'attack' && event.attacker.kind === 'monster') attacksOnPlayer.push(elapsed)
    }

    expect(closest).toBeCloseTo(5.8, 5)
    expect(game.snapshot().player).toMatchObject({ x: 0, y: 0 })
    // 唯一一次出手發生在玩家剛起步、還在安全區外的第一個步長。
    expect(attacksOnPlayer).toEqual([0])
    expect(game.snapshot().monsters[0]).toMatchObject({ x: 7, y: 0, mode: 'idle' })
  })

  it('最短路徑穿過安全區時，怪物繞路而不是走進去；玩家繞到安全區另一側，它照樣追得到', () => {
    const wide = Array.from({ length: 5 }, () => row)
    const block = parseMap(wide, { x: 7, y: 1 }, [{ kind: 'dummy', at: { x: 8, y: 1 } }], { safeZone: [{ x: 3, y: 0, width: 3, height: 4 }] })
    const game = createGameWithInventory(block, bare, { monsterKinds: { dummy }, random: scriptedRandom(0.5) })
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.advance(1000)
    const visited = new Set<string>()
    const watch = () => visited.add(tileKey(game.snapshot().monsters[0] ?? { x: -1, y: -1 }))

    // 玩家沿著安全區外圍繞：往下、往西、再往上，每一步怪物都不能踩進安全區（x 3–5、y 0–3）。
    for (const to of [{ x: 7, y: 4 }, { x: 0, y: 4 }, { x: 0, y: 1 }]) {
      game.dispatch({ type: 'move', to })
      while (game.snapshot().player.destination) {
        game.advance(STEP_MS)
        watch()
      }
    }
    for (let elapsed = 0; elapsed < 6000; elapsed += STEP_MS) {
      game.advance(STEP_MS)
      watch()
    }

    const zoneTiles = ['3,0', '4,0', '5,0', '3,1', '4,1', '5,1', '3,2', '4,2', '5,2', '3,3', '4,3', '5,3']
    expect(zoneTiles.filter(tile => visited.has(tile))).toEqual([])
    expect([...visited].sort()).toEqual(['0,2', '1,3', '2,4', '3,4', '4,4', '5,4', '6,3', '6,4', '7,2', '8,1'])
    expect(game.snapshot().monsters[0]).toMatchObject({ x: 0, y: 2, mode: 'aggro' })
  })

  it('站在安全區邊緣、怪物就在隔壁格：怪物被打了也不會還手', () => {
    const game = gameAt({ x: 3, y: 0 }, { x: 4, y: 0 })
    game.advance(10)
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.advance(5000)

    const events = game.drainEvents()
    expect(events.some(event => event.type === 'attack' && event.attacker.kind === 'player')).toBe(true)
    expect(events.some(event => event.type === 'attack' && event.attacker.kind === 'monster')).toBe(false)
    expect(game.snapshot().character?.hp).toBe(110)
  })

  it('安全區外照樣被追擊、挨打（對照組）', () => {
    const game = gameAt({ x: 6, y: 0 })
    game.dispatch({ type: 'attack', monsterId: 1 })
    game.advance(5000)

    expect(game.drainEvents().some(event => event.type === 'attack' && event.attacker.kind === 'monster')).toBe(true)
  })
})

describe('安全區：自然回復', () => {
  const hurt = { character: { hp: 50 } }
  const inside = () => createGameWithInventory(parseMap([row], { x: 1, y: 0 }, [], { safeZone: zone }), bare, hurt)
  const outside = () => createGameWithInventory(parseMap([row], { x: 6, y: 0 }, [], { safeZone: zone }), bare, hurt)

  it('在安全區每次回復的量是 3 倍：體質 12 每秒 18 點，不超過上限', () => {
    const game = inside()
    game.advance(1000)
    expect(game.snapshot().character?.hp).toBe(68)
    game.advance(1000)
    expect(game.snapshot().character?.hp).toBe(86)
    game.advance(10_000)
    expect(game.snapshot().character?.hp).toBe(110)
  })

  it('安全區外維持每秒 6 點', () => {
    const game = outside()
    game.advance(1000)
    expect(game.snapshot().character?.hp).toBe(56)
  })
})

describe('地圖資料檢查', () => {
  it('怪物不能生成在安全區裡、NPC 不能站在不可通行的格子、NPC id 不能重複', () => {
    expect(() => parseMap([row], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 2, y: 0 } }], { safeZone: zone })).toThrow('生成在安全區內')
    const guard = { id: 'g', role: 'guard', name: '守衛', at: { x: 1, y: 0 }, line: '嗨' } as const
    expect(() => parseMap(['.#'], { x: 0, y: 0 }, [], { npcs: [{ ...guard, at: { x: 1, y: 0 } }] })).toThrow('不可通行')
    expect(() => parseMap([row], { x: 0, y: 0 }, [], { npcs: [guard, { ...guard, at: { x: 2, y: 0 } }] })).toThrow('id 重複')
  })
})
