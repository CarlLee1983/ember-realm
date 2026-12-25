import { expect, it } from 'vitest'
import { toWorld, withOverland } from '../../core/overland'
import { world } from '../../data/world'
import { ringAction, ringArrival, ringPlace } from './hearth-ring-view'

const realm = withOverland(world)
const ring = { id: 'hearth-ring' }
const other = { id: 'ash-ring' }
const mark = { mapId: 'field', x: 7, y: 12 }

it('只讀穿戴中的兩個戒指槽，城內有記點才能返獵，戶外可覆寫記點', () => {
  expect(ringAction(realm, 'field', [other, null])).toBe('hidden')
  expect(ringAction(realm, 'town', [null, ring])).toBe('idle')
  expect(ringAction(realm, 'town', [other, ring], mark)).toBe('return')
  expect(ringAction(realm, 'town', [other, null], mark)).toBe('hidden')
  expect(ringAction(realm, 'dungeon', [ring, other], mark)).toBe('home')
})

it('提示使用實際落腳的區內座標，原點被佔用時說明差異', () => {
  expect(ringArrival(realm, 'town', toWorld(realm, 'town', { x: 10, y: 7 }), mark)).toBe('已抵達爐火鎮 (10, 7)・已記下近野外 (7, 12)')
  expect(ringArrival(realm, 'field', toWorld(realm, 'field', { x: 7, y: 12 }), mark)).toBe('已返回近野外 (7, 12)・記點已用完')
  expect(ringArrival(realm, 'field', toWorld(realm, 'field', { x: 8, y: 12 }), mark)).toBe('原點被佔用，已返回近野外 (8, 12)・記點已用完')
})

it('同一張野外地圖的記點顯示和選角、畫面右上角相同的練功區', () => {
  expect(ringPlace(realm, { ...mark, y: 35 })).toBe('近野外 (7, 35)')
  expect(ringPlace(realm, { ...mark, y: 36 })).toBe('野外深處 (7, 36)')
})
