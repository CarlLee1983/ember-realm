import { expect, test, type Page } from '@playwright/test'
import { clickTile, loadSave, snapshotOf, wardenSave } from './support'

async function sample(page: Page) {
  return page.evaluate(() => {
    const art = window.__ember!.art()
    type Frame = typeof art.playerFrame
    function mask(frame?: Frame) {
      if (!frame?.shadow) return null
      const { canvas, originX, originY, depth, scale, x, y } = frame.shadow
      const { width, height } = canvas
      const data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
      let toe = 0, trail = 0, edge = 0, weight = 0, offset = 0
      for (let v = 0; v < height; v++) for (let u = 0; u < width; u++) {
        const alpha = data[(v * width + u) * 4 + 3]
        if (v === originY && u === originX) toe = alpha
        if (v > originY + 10 && u > originX + 12 && alpha > 14) trail++
        if (!v || !u || v === height - 1 || u === width - 1) edge = Math.max(edge, alpha)
        weight += alpha
        offset += alpha * (u - originX)
      }
      return { toe, trail, edge, centroid: offset / weight, depth, scale, x, y,
        sheet: frame.sheet, flipX: frame.flipX, index: frame.index }
    }
    const monsters = Object.values(art.monsterFrames)
    return {
      hero: mask(art.playerFrame),
      beetle: mask(monsters.find(f => f?.sheet === 'frames/monsters/ash-beetle')),
      moth: mask(monsters.find(f => f?.sheet === 'frames/monsters/ember-moth')),
    }
  })
}

test('玩家、甲蟲和燼蛾都投影在地面，腳下濃度與離地高度不同', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'field', x: 34, y: 14 } }))
  const { hero, beetle, moth } = await sample(page)
  for (const shadow of [hero, beetle, moth]) {
    expect(shadow).not.toBeNull()
    expect(shadow!.depth).toBeGreaterThan(-1)
    expect(shadow!.depth).toBeLessThan(0)
    expect(shadow!.edge).toBeLessThan(3)
    expect(shadow!.trail).toBeGreaterThan(10)
  }
  expect(hero!.toe).toBeGreaterThan(120)
  expect(beetle!.toe).toBeGreaterThan(moth!.toe)
  expect(hero!.scale).toBeGreaterThan(beetle!.scale)
  const { player } = await snapshotOf(page)
  expect(hero!.x).toBeCloseTo((player.x - player.y) * 32)
  expect(hero!.y).toBeCloseTo((player.x + player.y) * 16)
})

test('轉身時影子留在同一光向，移動後跟隨腳點且換用當格輪廓', async ({ page }) => {
  await loadSave(page, wardenSave())
  const { hero: before } = await sample(page)
  expect(before).not.toBeNull()
  const { player } = await snapshotOf(page)
  await clickTile(page, { x: player.x + 3, y: player.y })
  await page.waitForFunction(() => window.__ember!.art().playerPose === 'move')
  const { hero: moving } = await sample(page)
  expect(moving!.x).toBeGreaterThan(before!.x)
  expect(moving!.flipX).not.toEqual(before!.flipX)
  expect(moving!.index).not.toEqual(before!.index)
  expect(moving!.trail).not.toEqual(before!.trail)
  expect(before!.centroid).toBeGreaterThan(0)
  expect(moving!.centroid).toBeGreaterThan(0)
})
