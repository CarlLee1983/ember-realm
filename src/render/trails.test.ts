import { expect, test } from 'vitest'
import { parseMap } from '../core/map'
import { world } from '../data/world'
import { staticGround } from './landscape-layout'
import { planTrails, retint, trailLooks } from './trails'

const cells = (rows: string[], id: string) => {
  const map = parseMap(rows, { x: 0, y: 0 })
  return planTrails(map, staticGround(map, id))
}

test('道路是官道、碎石是小徑，相鄰的同類格（含斜向）連成一條，小徑接得上官道', () => {
  const trails = cells(['=;..', '.;..', '..;=', '....'], 'field')
  const of = (x: number, y: number) => trails.find(t => t.tile.x === x && t.tile.y === y)!
  expect(of(0, 0)).toMatchObject({ kind: 'road', links: [] })
  expect(of(1, 0).kind).toBe('path')
  expect(of(1, 0).links).toHaveLength(2)
  expect(of(1, 0).links).toEqual(expect.arrayContaining([{ x: 0, y: 0 }, { x: 1, y: 1 }]))
  expect(of(1, 1).links).toContainEqual({ x: 2, y: 2 })
  expect(of(2, 2).links).toContainEqual({ x: 3, y: 2 })
  expect(trails).toHaveLength(5)
})

test('據點的街道與不在外觀表上的地圖不鋪官道與小徑', () => {
  expect(cells(['=;'], 'temple')).toEqual([])
  const map = parseMap(['=;'], { x: 0, y: 0 })
  expect(planTrails(map, staticGround(map, 'field').map(c => ({ ...c, city: true })))).toEqual([])
})

test('每張戶外野外圖都有自己的鋪面色調', () => {
  const wild = Object.keys(world.outdoors!).filter(id => !world.maps[id]!.settlement)
  expect(Object.keys(trailLooks).sort()).toEqual(wild.sort())
})

test('材質染色後平均色落在指定色調，明暗起伏與透明度保留', () => {
  const data = new Uint8ClampedArray([60, 60, 60, 255, 180, 180, 180, 255, 0, 0, 0, 0])
  retint(data, [150, 120, 90], 1)
  const [dark, light] = [data.slice(0, 4), data.slice(4, 8)]
  expect([0, 1, 2].map(k => Math.round((dark[k]! + light[k]!) / 2))).toEqual([150, 120, 90])
  expect(light[0]).toBeGreaterThan(dark[0]!)
  expect([dark[3], light[3], data[11]]).toEqual([255, 255, 0])
})
