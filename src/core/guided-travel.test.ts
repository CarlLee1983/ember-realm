import { describe, expect, it } from 'vitest'
import { createGame, type Command, type Game } from './game'
import { parseMap, tileOf, type Rect, type Tile } from './map'
import { planGuide } from './guide'
import { withOverland } from './overland'
import { bossKind, createGameWithCharacter, createGameWithInventory, gameOptionsOf, monsterKind, scriptedRandom, testClasses } from './test-support'
import { detourWorld, testZone } from './test-worlds'
import type { World } from './world'

const world = withOverland(detourWorld())
const biter = monsterKind({ name: '咬人蟲', behaviour: 'aggressive', sightRange: 3, attack: 20, hit: 100 })
/** hill 區在 meadow 的大陸座標。 */
const onHill = ({ x, y }: Tile) => y === 0 && x >= 4 && x <= 7

function start(level = 1, { walkStepMs, foundStairs }: { readonly walkStepMs?: number; readonly foundStairs?: readonly string[] } = {}) {
  const classes = walkStepMs ? { ...testClasses, warden: { ...testClasses.warden!, walkStepMs } } : testClasses
  const options = { classes, monsterKinds: { boss: bossKind() }, character: { level } }
  const game = createGameWithInventory(world, { gold: 0, equipment: {}, pack: [], ammo: null }, options)
  if (!foundStairs) return game
  const save = game.save(new Date('2026-12-25T00:00:00.000Z'))!
  return createGame({ ...gameOptionsOf(world, options), save: { ...save, foundStairs: [...foundStairs] } })
}

/** 走到停下為止，依序記下踏過的格子（大陸座標加當時所在地圖）。 */
function walked(game: Game, command: Command) {
  expect(game.dispatch(command)).toEqual({ ok: true })
  const tiles: (Tile & { readonly mapId: string })[] = []
  for (let time = 0; time < 30_000; time += 20) {
    game.advance(20)
    const { mapId, player } = game.snapshot()
    const tile = { mapId, ...tileOf(player) }
    const last = tiles.at(-1)
    if (!last || last.mapId !== tile.mapId || last.x !== tile.x || last.y !== tile.y) tiles.push(tile)
    if (!player.destination && player.interactTarget === null) break
  }
  return tiles
}

/** ridge (2, 0) 的大陸座標。 */
const beyondSeam = { x: 14, y: 0 }

const steep = withOverland(detourWorld({ ridgeFrom: 15 }))

/** 世界地圖用的引路結果：level 級的角色站在起點，稜線是 15 級起的區。 */
const guideTo = (mapId: string, at: Tile, { level = 1, foundStairs = [] as readonly string[] } = {}) =>
  planGuide(steep, { mapId: 'meadow', at: { x: 0, y: 0 }, level, foundStairs }, { mapId, at })!

const ridgeZone = expect.objectContaining({ name: '稜線', levels: { from: 15, to: 30 } })

describe('世界地圖讀到的引路結果', () => {
  it('沒有別的路時照樣帶路，列出要經過的越級區', () => {
    expect(guideTo('island', { x: 2, y: 0 }).crossed).toEqual([ridgeZone])
  })

  it('目的地本身所在的越級區不算穿過', () => {
    expect(guideTo('ridge', { x: 2, y: 0 }).crossed).toEqual([])
  })

  it('接道的切換點是一般目的地', () => {
    expect(guideTo('ridge', { x: 0, y: 0 }).crossed).toEqual([])
  })

  it('換場景的門口不算目的地：越級照樣提示，走法和到門後目的地的前段相同', () => {
    const door = guideTo('ridge', { x: 7, y: 1 })
    expect(door.crossed).toEqual([ridgeZone])
    expect(door.tiles).toEqual(guideTo('island', { x: 2, y: 0 }).tiles)
  })

  it('接道跨過的格子逐格補齊，每步相鄰', () => {
    let previous: Tile = { x: 0, y: 0 }
    for (const tile of guideTo('ridge', { x: 2, y: 0 }).tiles) {
      expect(Math.max(Math.abs(tile.x - previous.x), Math.abs(tile.y - previous.y))).toBe(1)
      previous = tile
    }
    expect(previous).toEqual(beyondSeam)
  })

  it('要換場景時只給到切換點為止的這一站，並指出那個切換點', () => {
    const { tiles, door, maps } = guideTo('island', { x: 2, y: 0 })
    expect(door).toMatchObject({ mapId: 'ridge', to: 'cave', at: { x: 7, y: 1 } })
    expect(tiles.at(-1)).toEqual({ x: 19, y: 1 })
    expect(maps).toEqual(['meadow', 'ridge', 'cave', 'island'])
  })

  it('更遠處的下樓口還沒找到時，這一站照樣帶路', () => {
    // 到小島一定要經過洞窟裡的下樓口。
    expect(guideTo('island', { x: 2, y: 0 }).door).toMatchObject({ mapId: 'ridge', to: 'cave' })
  })

  it('遠處有認得的別條路時走認得的，不靠沒找到的下樓口抄近', () => {
    const room = (rows: string, portals: ReturnType<typeof parseMap>['portals']) => parseMap([rows], { x: 1, y: 0 }, [], { portals })
    const maps = {
      hall: room('............', [
        { at: { x: 0, y: 0 }, to: 'vault', arrival: { x: 1, y: 0 } },
        { at: { x: 11, y: 0 }, to: 'goal', arrival: { x: 1, y: 0 } },
      ]),
      vault: room('...', [{ at: { x: 2, y: 0 }, to: 'goal', arrival: { x: 1, y: 0 }, stairsDown: true }]),
      goal: room('...', []),
    }
    const guide = planGuide({ maps, start: 'hall', zones: [] }, { mapId: 'hall', at: { x: 1, y: 0 }, level: 1, foundStairs: [] }, { mapId: 'goal' })
    expect(guide?.maps).toEqual(['hall', 'goal'])
  })

  it('這一站只能走沒找到的下樓口時不給引路', () => {
    const inCave = { mapId: 'cave', at: { x: 2, y: 0 }, level: 1, foundStairs: [] }
    expect(planGuide(steep, inCave, { mapId: 'island' })).toBeNull()
  })

  it('指定樓口裡靠牆的那一格，穿過旁邊的格子走得到', () => {
    const cellar = parseMap(['....'], { x: 0, y: 0 }, [], {
      name: '地窖',
      portals: [
        { at: { x: 2, y: 0 }, to: 'cellar', arrival: { x: 0, y: 0 } },
        { at: { x: 3, y: 0 }, to: 'cellar', arrival: { x: 0, y: 0 } },
      ],
    })
    const alone = { maps: { cellar }, start: 'cellar', zones: [] }
    const guide = planGuide(alone, { mapId: 'cellar', at: { x: 0, y: 0 }, level: 1, foundStairs: [] }, { mapId: 'cellar', at: { x: 3, y: 0 } })
    expect(guide?.tiles).toEqual([{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }])
  })

  it('沒找到的下樓口本身被點到時仍走得過去', () => {
    expect(guideTo('meadow', { x: 0, y: 5 }).tiles.at(-1)).toEqual({ x: 0, y: 5 })
  })
})

describe('引路照選定的路線走', () => {
  it('低等角色有長短兩條路時，實際走過的每一格都不在越級區', () => {
    const tiles = walked(start(1), { type: 'move', to: beyondSeam, guided: true })
    expect(tiles.filter(onHill)).toEqual([])
    expect(tiles.at(-1)).toEqual({ mapId: 'ridge', ...beyondSeam })
  })

  it('同世界的一般移動仍走幾何最短路', () => {
    const tiles = walked(start(1), { type: 'move', to: beyondSeam })
    expect(tiles.filter(onHill)).toHaveLength(4)
    expect(tiles.at(-1)).toEqual({ mapId: 'ridge', ...beyondSeam })
  })

  it('高等角色引路走短路', () => {
    expect(walked(start(20), { type: 'move', to: beyondSeam, guided: true }).filter(onHill)).toHaveLength(4)
  })

  it('別無他路時照樣走得到', () => {
    const tiles = walked(start(1), { type: 'move', to: { x: 6, y: 0 }, guided: true })
    expect(tiles.at(-1)).toEqual({ mapId: 'meadow', x: 6, y: 0 })
  })

  it('要穿過獨立場景時只走到第一個換場景的切換點', () => {
    const game = start(1)
    walked(game, { type: 'move', to: { x: 26, y: 0 }, guided: true })
    expect(game.snapshot()).toMatchObject({ mapId: 'cave', player: { x: 1, y: 0, destination: null } })
  })

  it('沒找到的下樓口不走，改走別的路', () => {
    const game = start(1)
    walked(game, { type: 'move', to: { x: 26, y: 0 }, guided: true })
    // 從稜線的洞窟門進去落在 (1, 0)，從下樓口進去落在 (2, 0)。
    expect(game.snapshot().player).toMatchObject({ x: 1, y: 0 })
  })

  it('找到過的下樓口照常走', () => {
    const game = start(1, { foundStairs: ['meadow'] })
    walked(game, { type: 'move', to: { x: 26, y: 0 }, guided: true })
    expect(game.snapshot()).toMatchObject({ mapId: 'cave', player: { x: 2, y: 0 } })
  })

  it('點 NPC 引路：避開越級區走到旁邊並互動', () => {
    const game = start(1)
    const tiles = walked(game, { type: 'interact', npcId: 'keeper', guided: true })
    expect(tiles.filter(onHill)).toEqual([])
    expect(game.drainEvents()).toContainEqual({ type: 'npc-interacted', npcId: 'keeper', role: 'storekeeper' })
  })

  it('一般點 NPC 仍走幾何最短路', () => {
    expect(walked(start(1), { type: 'interact', npcId: 'keeper' }).filter(onHill)).toHaveLength(4)
  })

  it('挨打停頓後接著走原本選定的路', () => {
    // 生成點在繞路的正中間。
    const ambush = withOverland(detourWorld({ monsters: [{ kind: 'biter', at: { x: 6, y: 4 } }] }))
    // 走得慢，怪才追得上。
    const classes = { ...testClasses, warden: { ...testClasses.warden!, walkStepMs: 600 } }
    const options = { classes, monsterKinds: { boss: bossKind(), biter }, hitReactions: true, random: scriptedRandom(0) }
    const game = createGameWithCharacter(ambush, options)
    const tiles = walked(game, { type: 'move', to: beyondSeam, guided: true })
    expect(game.drainEvents().some(event => event.type === 'attack' && event.target.kind === 'player' && event.damage > 0)).toBe(true)
    expect(tiles.filter(onHill)).toEqual([])
    expect(tiles.at(-1)).toEqual({ mapId: 'ridge', ...beyondSeam })
  })

  it('走到兩格之間時改下引路，先回到所在格的格心', () => {
    const game = start(1)
    game.dispatch({ type: 'move', to: { x: 0, y: 3 } })
    game.advance(100)
    expect(game.snapshot().player.y).toBeGreaterThan(0)
    game.dispatch({ type: 'move', to: { x: 3, y: 0 }, guided: true })
    game.advance(50)
    expect(game.snapshot().player.x).toBe(0)
  })

  it('開始攻擊就取消引路', () => {
    const game = start(1)
    game.dispatch({ type: 'move', to: beyondSeam, guided: true })
    expect(game.dispatch({ type: 'attack', monsterId: game.snapshot().monsters[0]!.id })).toEqual({ ok: true })
    expect(game.snapshot().player.destination).toBeNull()
  })

  it('途中改點別處就取消引路', () => {
    const game = start(1)
    game.dispatch({ type: 'move', to: beyondSeam, guided: true })
    game.advance(100)
    const tiles = walked(game, { type: 'move', to: { x: 6, y: 0 } })
    expect(tiles.at(-1)).toEqual({ mapId: 'meadow', x: 6, y: 0 })
    expect(game.snapshot().player.destination).toBeNull()
  })

  it('定時步行的職業：剛點過同一終點的一般移動，引路仍改走避開越級區的路', () => {
    const game = start(1, { walkStepMs: 240 })
    game.dispatch({ type: 'move', to: beyondSeam })
    expect(walked(game, { type: 'move', to: beyondSeam, guided: true }).filter(onHill)).toEqual([])
  })

  it('定時步行的職業：剛點過同一位 NPC，引路仍改走避開越級區的路', () => {
    const game = start(1, { walkStepMs: 240 })
    game.dispatch({ type: 'interact', npcId: 'keeper' })
    expect(walked(game, { type: 'interact', npcId: 'keeper', guided: true }).filter(onHill)).toEqual([])
  })

  it('找不到路時拒絕，原本的行動不變', () => {
    const game = start(1)
    game.dispatch({ type: 'move', to: beyondSeam })
    expect(game.dispatch({ type: 'move', to: { x: 2, y: 2 }, guided: true })).toEqual({ ok: false, reason: 'no-route' })
    expect(game.snapshot().player.destination).toEqual(beyondSeam)
  })
})

/**
 * 一張圖兩條並行的路（最上排是短的、下方繞一圈是長的），右端接一段必經的走廊：
 * x 0、6、10 是一級區的路口，短路 x 1–5、長路 y 1–3、走廊 x 7–9 各自分區。
 */
function forkedWorld({ short, long, corridor = 1 }: { readonly short: number; readonly long: number; readonly corridor?: number }): World {
  const land = parseMap(['...........', '.#####.####', '.#####.####', '.......####'], { x: 0, y: 0 }, [])
  const zone = (id: string, from: number, ...rects: readonly Rect[]) =>
    testZone(id, 'ember-ferry', { levels: { from, to: 99 }, maps: rects.map(rect => ({ mapId: 'land', rect })) })
  const column = (x: number) => ({ x, y: 0, width: 1, height: 1 })
  return {
    maps: { land },
    start: 'land',
    zones: [
      zone('junctions', 1, column(0), column(6), column(10)),
      zone('short', short, { x: 1, y: 0, width: 5, height: 1 }),
      zone('long', long, { x: 0, y: 1, width: 7, height: 3 }),
      zone('corridor', corridor, { x: 7, y: 0, width: 3, height: 1 }),
    ],
  }
}

function across(world: World, level: number, [from, to]: readonly [Tile, Tile] = [{ x: 0, y: 0 }, { x: 10, y: 0 }]) {
  const guide = planGuide(world, { mapId: 'land', at: from, level, foundStairs: [] }, { mapId: 'land', at: to })!
  return { detoured: guide.tiles.some(tile => tile.y > 0), crossed: guide.crossed.map(zone => zone.id) }
}

describe('避不開越級區時的取捨', () => {
  const world = forkedWorld({ short: 20, long: 10 })

  it.each([
    { level: 1, detoured: true, crossed: ['long'], name: '兩條都越級：寧可走遠，也走等級段下限低的那條' },
    { level: 15, detoured: true, crossed: [], name: '遠路不越級就照樣完全避開' },
    { level: 20, detoured: false, crossed: [], name: '兩條都不越級走短的' },
  ])('$name', ({ level, detoured, crossed }) => {
    expect(across(world, level)).toEqual({ detoured, crossed })
  })

  it.each([
    { ends: [{ x: 0, y: 0 }, { x: 10, y: 0 }] as const, crossed: ['short', 'corridor'], name: '兩條路在必經的高等區之前分岔' },
    { ends: [{ x: 10, y: 0 }, { x: 0, y: 0 }] as const, crossed: ['corridor', 'short'], name: '兩條路在必經的高等區之後分岔' },
  ])('$name：最高下限已定，照越級格數走短路', ({ ends, crossed }) => {
    expect(across(forkedWorld({ short: 20, long: 10, corridor: 30 }), 1, ends)).toEqual({ detoured: false, crossed })
  })
})
