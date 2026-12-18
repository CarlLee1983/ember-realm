import { expect, test } from 'vitest'
import { huntWorld } from './data/hunts'
import { withOverland } from './core/overland'
import { atlasRegion, atlasTarget } from './atlas-region'

const world = withOverland(huntWorld)

test('地形圖使用當地格，包含兩條南向道路與戶外天然屏障', () => {
  const field = atlasRegion(world,'field')
  expect(field.height).toBe(60)
  expect(field.terrain[59][9]).toBe('road')
  expect(field.terrain[59][8]).toBe('cliff')
  expect(atlasRegion(world,'wastes').terrain[55][14]).toBe('road')
  expect(atlasRegion(world,'highlands').terrain[9][0]).toBe('cliff')
  expect(atlasRegion(world,'town').terrain[19][17]).toBe('water')
  expect(atlasRegion(world,'vault')).toEqual(huntWorld.maps.vault)
  expect(atlasRegion(huntWorld,'field').height).toBe(56)
})

test('點遠方獵物與出口時轉為共享座標，邊框、岩壁、不同空間不能直接引路', () => {
  const field = atlasRegion(world,'field')
  expect(atlasTarget(world,'town','field',field,{x:2,y:5})).toEqual({x:4,y:25})
  expect(atlasTarget(world,'town','field',field,{x:9,y:59})).toEqual({x:11,y:79})
  expect(atlasTarget(world,'town','field',field,{x:9,y:60})).toBeNull()
  expect(atlasTarget(world,'town','field',field,{x:8,y:59})).toBeNull()
  expect(atlasTarget(world,'town','vault',world.maps.vault,{x:33,y:3})).toBeNull()
})
