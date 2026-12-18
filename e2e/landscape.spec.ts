import { expect, test } from '@playwright/test'
import { loadSave, walkTo, wardenSave, worldPoint } from './support'

test('沿野外池畔道路往返風鳴高地，共用戶外圖層並回收離開視野的區塊', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const start = { mapId: 'field', x: 31, y: 34 }
  const save = wardenSave()
  await loadSave(page, { ...save, player: start, character: { ...save.character, level: 41, highestLevel: 41 } })

  const settled = async () => {
    await page.waitForFunction(() => window.__ember!.land().pending === 0)
    return page.evaluate(() => window.__ember!.land())
  }
  const initial = await settled()
  let previous = initial
  for (const target of [{ mapId: 'highlands', x: 2, y: 22 }, start]) {
    await walkTo(page, await worldPoint(page, target.mapId, target))
    const land = await settled()
    expect(land).toMatchObject({ mapId: target.mapId, spaceId: 'overland', layers: initial.layers })
    expect(land.chunks).toBeGreaterThanOrEqual(16)
    expect(land.chunks).toBeLessThanOrEqual(25)
    expect(land.created - land.released).toBe(land.chunks)
    expect(land.released).toBeGreaterThan(previous.released)
    previous = land
  }
  expect(errors).toEqual([])
})
