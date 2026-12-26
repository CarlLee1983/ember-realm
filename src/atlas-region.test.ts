import { Pathfinder } from './core/pathfinding'
import { chebyshev } from './core/sight'
import { expect, test } from 'vitest'
import { huntId, huntWorld } from './data/hunts'
import { spawnOf } from './core/test-places'
import { compassWorld } from './core/test-worlds'
import { toWorld, withOverland } from './core/overland'
import { atlasRegion, atlasTarget } from './atlas-region'

const world = withOverland(huntWorld)

test('地形圖使用當地格，包含接道、荒原官道與戶外天然屏障', () => {
  const field = atlasRegion(world,'field')
  expect(field.height).toBe(82)
  expect(field.terrain[81][33]).toBe('road')
  expect(field.terrain[81][32]).toBe('cliff')
  expect(atlasRegion(world,'wastes').terrain[1][97]).toBe('road')
  expect(atlasRegion(world,'highlands').terrain[9][0]).toBe('cliff')
  expect(atlasRegion(world,'town').terrain[19][17]).toBe('water')
  expect(atlasRegion(world,'vault')).toEqual(huntWorld.maps.vault)
  expect(atlasRegion(huntWorld,'field').height).toBe(82)
})

test.each(['home', 'north', 'south', 'west', 'east'])('四面相接時，%s 的單區圖幅就是它自己那一塊', id => {
  const source = compassWorld()
  expect(atlasRegion(withOverland(source), id).terrain).toEqual(source.maps[id]!.terrain)
})

test('點遠方獵物與出口時轉為共享座標，邊框、岩壁、不同空間不能直接引路', () => {
  const field = atlasRegion(world,'field')
  expect(atlasTarget(world,'town','field',field,spawnOf('field',huntId('ash-moth')))).toEqual(toWorld(world,'field',spawnOf('field',huntId('ash-moth'))))
  expect(atlasTarget(world,'town','field',field,{x:33,y:81})).toEqual(toWorld(world,'field',{x:33,y:81}))
  expect(atlasTarget(world,'town','field',field,{x:33,y:82})).toBeNull()
  expect(atlasTarget(world,'town','field',field,{x:32,y:81})).toBeNull()
  expect(atlasTarget(world,'town','vault',world.maps.vault,spawnOf('vault',huntId('knell-knight')))).toBeNull()
})

test('回燈塔頂台的船形地標可引路到望海臺，路線不必經過守夜人', () => {
  const area = atlasRegion(world, 'tower-top')
  const lookout = area.landmarks?.find(mark => mark.label === '船形刻痕 · 望海臺')
  expect(lookout?.at).toEqual({ x: 19, y: 37 })
  const target = atlasTarget(world, 'tower-top', 'tower-top', area, lookout!.at)!
  const route = new Pathfinder(area).findNearest(area.spawn, target)
  expect(route.at(-1)).toEqual(target)
  // 守夜人不主動攻擊。自動引路沿牆走，不進入塔心的三格熄光範圍。
  expect(Math.min(...route.map(cell => chebyshev(cell, area.bossSpawns[0].at)))).toBeGreaterThan(3)
})

test('野外的三個具名地標皆可通行，並可從北門一路走到', () => {
  const area = atlasRegion(world, 'field')
  expect(area.landmarks?.map(mark => mark.label)).toEqual(['林間獵營', '深野舊哨塔', '東岸映月池'])
  const finder = new Pathfinder(area)
  for (const mark of area.landmarks!) {
    const route = finder.findNearest(huntWorld.maps.field.spawn, mark.at)
    expect(route.at(-1), mark.label).toEqual(mark.at)
  }
})
