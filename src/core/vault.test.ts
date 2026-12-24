import { describe, expect, it } from 'vitest'
import { huntKinds, huntWorld } from '../data/hunts'
import { world } from '../data/world'
import { inRect, isWalkable, terrainAt, type GameMap, type Rect, type Tile } from './map'
import { chebyshev } from './sight'
import { aggressive, crowding, gameAt, reach, sealed, steps, walled } from './test-layout'
import { landing, packsOf, spawnOf } from './test-places'
import { distancesFrom } from './world-paths'

// 地城 4F「封印地庫」的格局驗收。房間與走道沒有資料可查，用白模的矩形與中段座標。
const vault = world.maps.vault!
const rect = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height })
const rooms = {
  entry: rect(58, 59, 9, 9), tombs: rect(55, 38, 13, 12), bell: rect(54, 8, 14, 12), ore: rect(32, 50, 13, 13),
  shrine: rect(30, 27, 14, 13), racks: rect(28, 4, 13, 12), statues: rect(5, 53, 13, 13), forge: rect(5, 36, 12, 10),
}
const ante = rect(5, 22, 8, 8)
const hallway = rect(7, 16, 4, 6)
const bossRoom = rect(2, 2, 14, 14)
const quiet = [bossRoom, hallway, ante]

const cellsOf = ({ x, y, width, height }: Rect): Tile[] =>
  Array.from({ length: width * height }, (_, i) => ({ x: x + i % width, y: y + Math.floor(i / width) }))
const walkableIn = (map: GameMap, area: Rect) => cellsOf(area).filter(tile => isWalkable(map, tile))
const reaches = (map: GameMap, from: Tile, to: Tile) => distancesFrom(map, [from]).has(to.x + ',' + to.y)

const stairs = vault.portals.filter(portal => portal.to === 'crypt').map(portal => portal.at)
const arrival = landing('crypt', 'vault')
/** 首領房的門口：直廊接著石室的那一列。 */
const door = walkableIn(vault, rect(hallway.x, hallway.y, hallway.width, 1))
const boss = spawnOf('vault', 'forge-colossus')

describe('封印地庫的格局', () => {
  it('72×72，可走 2224 格，上樓口兩格寬、北側靠直牆', () => {
    expect([vault.width, vault.height]).toEqual([72, 72])
    expect(walkableIn(vault, rect(0, 0, 72, 72))).toHaveLength(2224)
    expect(stairs.map(at => [at.x - stairs[0]!.x, at.y - stairs[0]!.y])).toEqual([[0, 0], [1, 0]])
    for (const up of stairs) expect(terrainAt(vault, { x: up.x, y: up.y - 1 })).toBe('building')
    expect(Math.min(...stairs.map(at => chebyshev(at, arrival)))).toBeLessThanOrEqual(3)
    expect(isWalkable(vault, arrival) && !stairs.some(at => chebyshev(at, arrival) === 0)).toBe(true)
  })

  it('上樓口到首領房門口約 84 步', () => {
    for (const up of stairs) {
      const best = Math.min(...door.map(cell => steps(vault, up, cell)))
      expect(best).toBeGreaterThanOrEqual(80)
      expect(best).toBeLessThanOrEqual(90)
    }
  })

  it('8×8 前室、寬 4 長 6 的直廊、14×14 石室，兩側各 4 根柱子、中間淨空 10 格寬', () => {
    expect(walkableIn(vault, ante)).toHaveLength(64 - 2)
    expect(walkableIn(vault, hallway)).toHaveLength(24)
    for (let y = hallway.y; y < hallway.y + hallway.height; y++) {
      expect(isWalkable(vault, { x: hallway.x - 1, y }) || isWalkable(vault, { x: hallway.x + hallway.width, y })).toBe(false)
    }
    expect(walkableIn(vault, bossRoom)).toHaveLength(196 - 8)
    const pillars = cellsOf(bossRoom).filter(tile => terrainAt(vault, tile) === 'ruin')
    expect(pillars.map(at => at.x)).toEqual([3, 14, 3, 14, 3, 14, 3, 14])
    expect(walkableIn(vault, rect(4, 2, 10, 14))).toHaveLength(140)
  })

  it('前室到巨像腳邊鋪兩格寬的石道，前室內側兩角各一座火盆', () => {
    const lane = [hallway.x + 1, hallway.x + 2]
    for (let y = boss.y + 4; y < ante.y + ante.height - 2; y++) {
      expect(lane.map(x => terrainAt(vault, { x, y })), String(y)).toEqual(['road', 'road'])
    }
    expect([ante.x, ante.x + ante.width - 1].map(x => terrainAt(vault, { x, y: ante.y }))).toEqual(['ruin', 'ruin'])
  })

  it('巨像在石室中央偏內側，走路距離比同圖所有一般怪與獵物都遠', () => {
    expect(vault.bossSpawns).toEqual([{ id: 'dungeon-boss', kind: 'forge-colossus', at: boss }])
    expect([8, 9]).toContain(boss.x)
    expect(boss.y).toBeGreaterThanOrEqual(6)
    expect(boss.y).toBeLessThanOrEqual(8)
    const distance = distancesFrom(vault, [arrival])
    for (const spawn of huntWorld.maps.vault!.monsterSpawns) {
      expect(distance.get(spawn.at.x + ',' + spawn.at.y)!).toBeLessThan(distance.get(boss.x + ',' + boss.y)!)
    }
  })

  const lanes: readonly (readonly [Tile, Tile, Tile])[] = ([
    [[62, 60], [62, 49], [62, 54]], [[59, 64], [44, 56], [50, 60]], [[64, 39], [58, 19], [64, 34]], [[56, 44], [43, 34], [50, 39]],
    [[55, 16], [40, 9], [48, 13]], [[36, 28], [36, 15], [36, 21]], [[38, 39], [38, 51], [38, 45]], [[33, 60], [17, 55], [26, 57]],
    [[11, 54], [11, 45], [11, 49]], [[16, 41], [31, 33], [24, 37]], [[9, 37], [9, 29], [9, 33]], [[29, 12], [12, 26], [22, 19]],
  ] as const).map(points => points.map(([x, y]) => ({ x, y })) as unknown as readonly [Tile, Tile, Tile])

  // 每條走道截斷後所有庫房仍相通，表示沒有只靠一條走道進出的房間，除首領房外沒有盡頭。
  it.each(lanes.map(([from, to, middle], index) => ({ index, from, to, middle })))('截斷第 $index 條走道仍到得了首領房與每間庫房', ({ from, to, middle }) => {
    const cut = sealed(vault, middle)
    expect(steps(cut, from, to)).toBeGreaterThan(steps(vault, from, to) + 5)
    for (const up of stairs) {
      const reached = distancesFrom(cut, [up])
      for (const room of [...Object.values(rooms), ante, bossRoom]) {
        expect(walkableIn(cut, room).some(tile => reached.has(tile.x + ',' + tile.y)), JSON.stringify(room)).toBe(true)
      }
    }
  })

  it('首領房只有直廊一個入口', () => {
    const cut = walled(vault, tile => inRect(hallway, tile))
    expect(walkableIn(vault, bossRoom).some(tile => reaches(cut, arrival, tile))).toBe(false)
  })

  it('往首領房的最短路不經過大鐘庫房', () => {
    const without = walled(vault, tile => inRect(rooms.bell, tile))
    for (const up of stairs) for (const cell of door) expect(steps(without, up, cell)).toBe(steps(vault, up, cell))
  })

  it('站在石室任一處被崩震瞄準，前搖期間都走得出 7×7 的範圍', () => {
    const { radius } = huntKinds['forge-colossus']!.spells![0]!.skill.shape as { radius: number }
    const castMs = huntKinds['forge-colossus']!.spells![0]!.skill.castMs!
    const inside = walkableIn(vault, bossRoom)
    expect(radius * 2 + 1).toBe(7)
    // 只在石室裡走：從腳下到圓心外的最少步數。
    const room = walled(vault, tile => !inRect(bossRoom, tile))
    const walks = new Map(inside.map(tile => [tile, distancesFrom(room, [tile])] as const))
    for (const caster of inside) {
      for (const under of inside.filter(tile => chebyshev(tile, caster) <= radius)) {
        const out = inside.filter(tile => chebyshev(tile, caster) === radius + 1)
        const best = Math.min(...out.map(tile => walks.get(under)!.get(tile.x + ',' + tile.y)!))
        // 正式冒險每格 240 毫秒；`distancesFrom` 只走上下左右，不比斜走的遊戲尋路寬鬆。
        expect(best * 240, JSON.stringify([caster, under])).toBeLessThanOrEqual(castMs)
      }
    }
  })
})

const spawns = vault.monsterSpawns
const elites = ['anvil-back', 'chain-warden', 'hellhound', 'riveter', 'slag-golem', 'slag-seer']
const packs = packsOf(spawns)

describe('封印地庫的怪物配置', () => {
  it('只放六種精銳，單隻或成對，約 40 格一隻（不含首領房、直廊與前室）', () => {
    expect([...new Set(spawns.map(spawn => spawn.kind))].sort()).toEqual(elites)
    for (const pack of packs) expect(pack.length, JSON.stringify(pack)).toBeLessThanOrEqual(2)
    const area = walkableIn(vault, rect(0, 0, 72, 72)).filter(tile => !quiet.some(room => inRect(room, tile)))
    const perMonster = area.length / spawns.length
    expect(perMonster).toBeGreaterThanOrEqual(36)
    expect(perMonster).toBeLessThanOrEqual(44)
  })

  it('首領房、直廊與前室沒有一般怪，怪群與主動怪的視野加巡邏範圍碰不到這三處與上樓口落腳點', () => {
    const guarded = [...quiet.flatMap(room => walkableIn(vault, room)), arrival, ...stairs]
    for (const pack of packs) {
      for (const spawn of pack) {
        expect(quiet.some(room => inRect(room, spawn.at)), JSON.stringify(spawn)).toBe(false)
        if (pack.length === 1 && !aggressive(spawn)) continue
        for (const tile of guarded) expect(chebyshev(spawn.at, tile), JSON.stringify([spawn, tile])).toBeGreaterThan(reach(spawn))
      }
    }
  })

  it('成對的群碰不到另一群，主動的散怪也碰不到成對的群', () => {
    expect(packs.filter(pack => pack.length === 2).flatMap(pack => crowding(spawns, pack))).toEqual([])
  })

  it('喪鐘騎士獨佔大鐘庫房：封住兩個入口後，走不到的生成點只有牠', () => {
    const knight = spawnOf('vault', 'hunt-knell-knight')
    expect(inRect(rooms.bell, knight)).toBe(true)
    const around = rect(rooms.bell.x - 1, rooms.bell.y - 1, rooms.bell.width + 2, rooms.bell.height + 2)
    const shut = walled(vault, tile => inRect(around, tile) && !inRect(rooms.bell, tile))
    const reached = distancesFrom(shut, [arrival])
    const lost = huntWorld.maps.vault!.monsterSpawns.filter(spawn => !reached.has(spawn.at.x + ',' + spawn.at.y))
    expect(lost.map(spawn => spawn.kind)).toEqual(['hunt-knell-knight'])
    for (const spawn of spawns) {
      for (const tile of walkableIn(vault, rooms.bell)) expect(chebyshev(spawn.at, tile), JSON.stringify([spawn, tile])).toBeGreaterThan(reach(spawn))
    }
  })
})

describe('首領房一帶', () => {
  it.each([
    ['門口', { x: boss.x, y: hallway.y }],
    ['直廊', { x: boss.x, y: hallway.y + hallway.height / 2 }],
    ['前室', { x: boss.x, y: ante.y + ante.height / 2 }],
  ])('站在%s一分鐘，沒有一般怪追來', (_, at) => {
    const game = gameAt('vault', at)
    for (let second = 0; second < 60; second++) {
      game.advance(1000)
      for (const monster of game.snapshot().monsters.filter(monster => !monster.boss)) {
        expect(quiet.some(room => inRect(room, monster)), monster.kind).toBe(false)
      }
      expect(game.drainEvents().filter(event => event.type === 'attack' && event.attacker.kind === 'monster')).toEqual([])
    }
    expect(game.snapshot().player).toMatchObject(at)
  })

  const west = bossRoom.x, east = bossRoom.x + bossRoom.width - 1
  it.each([
    { x: west, y: boss.y - 2 }, { x: east, y: boss.y + 4 }, { x: west, y: boss.y + 8 },
  ])('被引到柱子後面的 $x, $y 時，巨像追得過來、不卡在柱子間', hide => {
    const game = gameAt('vault', { x: boss.x, y: boss.y + 2 })
    const colossus = game.snapshot().monsters.find(monster => monster.boss)!
    expect(game.dispatch({ type: 'attack', monsterId: colossus.id }).ok).toBe(true)
    game.advance(1500)
    expect(game.dispatch({ type: 'move', to: hide }).ok).toBe(true)
    game.advance(8000)
    const now = game.snapshot()
    expect(now.player).toMatchObject(hide)
    expect(chebyshev(now.monsters.find(monster => monster.boss)!, now.player)).toBeLessThanOrEqual(1.5)
  })
})
