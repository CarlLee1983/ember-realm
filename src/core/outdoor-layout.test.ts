import { expect, it } from 'vitest'
import type { Tile } from './map'
import { withOverland } from './overland'
import { bossKind, createGameWithCharacter } from './test-support'
import { compassWorld } from './test-worlds'
import type { World } from './world'

const enter = (world: World) => createGameWithCharacter(world, { monsterKinds: { boss: bossKind() } })

it.each([
  ['north', { x: 9, y: 1 }],
  ['south', { x: 8, y: 9 }],
  ['west', { x: 2, y: 5 }],
  ['east', { x: 14, y: 5 }],
] as const)('往 %s 走出據點不換場景，那一格屬於相接那張圖的練功區，走得回來', (side, to) => {
  const game = enter(withOverland(compassWorld()))
  expect(game.snapshot()).toMatchObject({ spaceId: 'overland', mapId: 'home', player: { x: 8, y: 5 }, zone: null })
  expect(game.dispatch({ type: 'move', to })).toEqual({ ok: true })
  game.advance(5000)
  expect(game.snapshot()).toMatchObject({ spaceId: 'overland', mapId: side, player: { ...to, destination: null }, zone: { id: side } })
  expect(game.dispatch({ type: 'move', to: { x: 8, y: 5 } })).toEqual({ ok: true })
  game.advance(5000)
  expect(game.snapshot()).toMatchObject({ mapId: 'home', player: { x: 8, y: 5 }, zone: null })
})

it('沒有戶外位置的世界不把任何圖當戶外，走上切換點照樣換場景', () => {
  const { outdoors: _, ...indoor } = compassWorld()
  const game = enter(withOverland(indoor))
  expect(game.snapshot().spaceId).toBeUndefined()
  game.dispatch({ type: 'move', to: { x: 5, y: 1 } })
  game.advance(2000)
  expect(game.snapshot()).toMatchObject({ mapId: 'east', player: { x: 1, y: 1 } })
  expect(game.drainEvents()).toContainEqual(expect.objectContaining({ type: 'map-changed', mapId: 'east' }))
})

/** 改掉一張圖的場景切換點後的十字世界。 */
function withPortals(id: string, change: (portal: { at: Tile; to: string; arrival: Tile }) => { at: Tile; to: string; arrival: Tile }[]): World {
  const world = compassWorld()
  const map = world.maps[id]!
  return { ...world, maps: { ...world.maps, [id]: { ...map, portals: map.portals.flatMap(change) } } }
}

const toEast = (change: (portal: { at: Tile; to: string; arrival: Tile }) => { at: Tile; to: string; arrival: Tile }[]) =>
  withPortals('home', portal => (portal.to === 'east' ? change(portal) : [portal]))

it.each([
  ['回程那一半沒寫', () => withPortals('east', () => []), 'home', 'east'],
  ['去程那一半沒寫', () => toEast(() => []), 'east', 'home'],
  ['對面那一格的切換點通往別張圖', () => withPortals('east', portal => [{ ...portal, to: 'west' }]), 'home', 'east'],
  ['對面切換點只有橫向對得上', () => withPortals('east', portal => [{ ...portal, at: { x: 0, y: 2 } }]), 'home', 'east'],
  ['對面切換點只有縱向對得上', () => withPortals('north', portal => [{ ...portal, at: { x: 2, y: 3 } }]), 'home', 'north'],
  ['中間隔著空格，兩邊落腳點卻寫得互相對稱', () => {
    const near = toEast(portal => [{ ...portal, arrival: { x: 3, y: 1 } }])
    const far = withPortals('east', portal => [{ ...portal, arrival: { x: 2, y: 1 } }])
    return { ...near, maps: { ...near.maps, east: far.maps.east! }, outdoors: { ...near.outdoors, east: { x: 14, y: 4 } } }
  }, 'home', 'east'],
  ['兩張圖的位置沒有相鄰', () => ({ ...compassWorld(), outdoors: { ...compassWorld().outdoors, east: { x: 13, y: 4 } } }), 'home', 'east'],
  ['兩個切換點斜對角', () => ({ ...compassWorld(), outdoors: { ...compassWorld().outdoors, east: { x: 12, y: 5 } } }), 'home', 'east'],
  ['去程落腳點不在對面切換點的下一格', () => toEast(portal => [{ ...portal, arrival: { x: 2, y: 1 } }]), 'home', 'east'],
  ['回程落腳點不在對面切換點的下一格', () => withPortals('east', portal => [{ ...portal, arrival: { x: 3, y: 1 } }]), 'east', 'home'],
])('戶外的切換點要成對相接：%s 就擋下，錯誤帶兩張圖的名稱', (_, broken, from, to) => {
  expect(() => enter(broken())).toThrow(from + ' 通往 ' + to + ' 的場景切換點沒有成對相接')
})

it('戶外位置指到不存在的地圖時擋下', () => {
  const world = compassWorld()
  expect(() => enter({ ...world, outdoors: { ...world.outdoors, nowhere: { x: 0, y: 0 } } })).toThrow('nowhere')
})
