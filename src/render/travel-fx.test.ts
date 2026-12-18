import { expect, it } from 'vitest'
import { TravelTimeline } from './travel-fx'
import { project } from './iso'
import type Phaser from 'phaser'
import type { Snapshot } from '../core/game'
import { BattleFx } from './battle-fx'

const start = { x: 3, y: 4 }
const end = { x: 11, y: 2 }
const home = { type: 'returned-to-settlement', at: end } as const

it('場景時間暫停時保留起手，170ms 後在落點散去，不跟著角色移動', () => {
  const fx = new TravelTimeline()
  fx.begin(home, 300, false)
  expect(fx.sample(300)).toMatchObject({ stage: 'depart', travel: 'recall' })
  expect(fx.sample(385)?.progress).toBe(0.5)
  expect(fx.sample(469)?.stage).toBe('depart')
  expect(fx.sample(470)).toMatchObject({ stage: 'arrive', at: project(end) })
  expect(fx.sample(949)?.stage).toBe('arrive')
  expect(fx.sample(950)).toBeUndefined()
})

it('連傳取最後一次成功，立即揭幕仍留下完整的落地光效', () => {
  const fx = new TravelTimeline()
  fx.begin(home, 100, false)
  fx.begin({ type:'returned-to-hunt', mapId:'mine', name:'礦坑', ...end, at:start }, 130, false)
  expect(fx.sample(299)).toMatchObject({ stage:'depart', travel:'hearth' })
  fx.reveal(299)
  expect(fx.sample(299)).toMatchObject({ stage:'arrive', at:project(start), progress:0 })
  fx.reveal(400)
  expect(fx.sample(779)).toBeUndefined()
})

it('減少動態時只在落地顯示短暫靜光', () => {
  const fx = new TravelTimeline()
  fx.begin({ ...home, source:'hearth-ring' }, 50, true)
  expect(fx.sample(50)).toMatchObject({ stage:'arrive', travel:'hearth' })
  expect(fx.sample(249)).toEqual(fx.sample(50))
  expect(fx.sample(250)).toBeUndefined()
})

it('同一空間返獵清掉舊命中，戰鬥層只記錄一筆光環', () => {
  const scene = { events:{ once() {} } } as unknown as Phaser.Scene
  const battle = new BattleFx(scene, {})
  const world = { spaceId:'overland', player:end } as unknown as Snapshot
  battle.begin([], world, 0)
  let hit = false
  battle.after(5, () => { hit = true }, { player:false })
  const event = { type:'returned-to-hunt', mapId:'field', name:'野外', ...end, at:end } as const
  expect(battle.begin([home, event], world, 10)).toBe(true)
  expect(hit).toBe(false)
  expect(battle.report().recent).toEqual(['illustrations/effects/recall'])
})
