import { expect, test } from 'vitest'
import { world } from '../data/world'
import { deepStart } from './map-decor'
import { staticGround } from './landscape-layout'
import { paintEntranceApron, paintFieldDetails, paintWastesDetails, paintWastesPitAccents } from './overland-details'

function mockCtx() {
  const calls: { kind: string; args: number[] }[] = []
  const noop = () => {}
  const ctx = {
    save: noop, restore: noop, translate: noop, scale: noop, beginPath: noop,
    moveTo: noop, lineTo: noop, stroke: noop, fillRect: noop,
    createRadialGradient: () => {
      calls.push({ kind: 'grad', args: [] })
      return { addColorStop: noop }
    },
    drawImage: (_img: unknown, ...args: number[]) => calls.push({ kind: 'img', args }),
  } as unknown as CanvasRenderingContext2D
  return { ctx, calls }
}

const atlas = { width: 1536, height: 768 } as HTMLImageElement

test('paintFieldDetails 依地形依附聚落與近／深區分流，並減少開闊草地孤立物件', () => {
  const { ctx, calls } = mockCtx()
  const tiles = staticGround(world.maps.field, 'field')
  paintFieldDetails(ctx, world.maps.field, tiles, deepStart, atlas)

  const usedCells = new Set(calls.filter(c => c.kind === 'img').map(c => {
    const [sx, sy] = c.args
    return Math.round(sy / 384) * 3 + Math.round(sx / 512)
  }))
  expect(usedCells.has(0)).toBe(true)
  expect(usedCells.has(1)).toBe(true)
  expect(usedCells.has(4)).toBe(true)
  expect(usedCells.has(5)).toBe(true)
  expect(calls.filter(c => c.kind === 'grad').length).toBeGreaterThan(20)
})

test('paintWastesDetails 強化碎石帶、道路石轍、依附殘骸與鏽冠蜥王巢穴', () => {
  const { ctx, calls } = mockCtx()
  const tiles = staticGround(world.maps.wastes, 'wastes')
  paintWastesDetails(ctx, world.maps.wastes, tiles, atlas)

  expect(calls.filter(c => c.kind === 'img').length).toBeGreaterThan(10)
  expect(calls.filter(c => c.kind === 'grad').length).toBeGreaterThan(30)
})

test('首領巢穴的焦痕跟著首領生成點，不寫死座標', () => {
  const map = world.maps.wastes
  const [boss] = map.bossSpawns
  const { ctx } = mockCtx()
  let cracks = 0
  ctx.stroke = () => { cracks++ }
  paintWastesDetails(ctx, map, staticGround(map, 'wastes').filter(c => c.tile.x === boss!.at.x && c.tile.y === boss!.at.y), atlas)
  // 王座周圍八道裂痕。
  expect(cracks).toBe(8)
})

test('paintWastesPitAccents 只在 wastes 深坑格補上暖塵霧漸層與融合碎石', () => {
  const { ctx, calls } = mockCtx()
  paintWastesPitAccents(ctx, world.maps.wastes, staticGround(world.maps.wastes, 'wastes'), atlas)
  expect(calls.filter(c => c.kind === 'grad').length).toBeGreaterThan(0)

  const { ctx: fCtx, calls: fCalls } = mockCtx()
  paintWastesPitAccents(fCtx, world.maps.field, staticGround(world.maps.field, 'field'), atlas)
  expect(fCalls).toHaveLength(0)
})

test('paintEntranceApron 只替野外地城拱門與荒原礦坑坑口烘焙地基融合裙腳，跳過據點城門', () => {
  const { ctx, calls } = mockCtx()
  paintEntranceApron(ctx, world.maps.field, world.maps.field.portals)
  // 地城南北兩口各三層。
  expect(calls.filter(c => c.kind === 'grad').length).toBe(6)

  const { ctx: wCtx, calls: wCalls } = mockCtx()
  paintEntranceApron(wCtx, world.maps.wastes, world.maps.wastes.portals)
  // 礦坑南北兩口各三層。
  expect(wCalls.filter(c => c.kind === 'grad').length).toBe(6)

  // 安全區（據點城門）不畫野外土坡
  const { ctx: tCtx, calls: tCalls } = mockCtx()
  paintEntranceApron(tCtx, world.maps.town, world.maps.town.portals)
  expect(tCalls.filter(c => c.kind === 'grad')).toHaveLength(0)
})
