import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => window.__ember?.snapshot().timeMs !== undefined)
})

async function canvasBox(page: import('@playwright/test').Page) {
  const box = await page.locator('#game canvas').boundingBox()
  return box!
}

test('畫面內部解析度 960×540', async ({ page }) => {
  const canvas = page.locator('#game canvas')
  expect(await canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height])).toEqual([960, 540])
})

test('視窗縮放後重新取最大整數倍，視窗更小時整張縮小而不裁掉面板', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect.poll(async () => (await canvasBox(page)).width).toBe(960)
  const oneX = await canvasBox(page)
  expect(oneX.height).toBe(540)
  expect(oneX.y + oneX.height).toBeLessThanOrEqual(720)

  await page.setViewportSize({ width: 1920, height: 1080 })
  await expect.poll(async () => (await canvasBox(page)).width).toBe(1920)
  expect((await canvasBox(page)).height).toBe(1080)

  await page.setViewportSize({ width: 800, height: 450 })
  await expect.poll(async () => (await canvasBox(page)).width).toBe(800)
  const shrunk = await canvasBox(page)
  expect(shrunk.height).toBe(450)
  expect(shrunk.y + shrunk.height).toBeLessThanOrEqual(450)
})

test('左鍵點地面，角色走到那一格', async ({ page }) => {
  const start = await page.evaluate(() => window.__ember!.snapshot().player)
  const target = { x: start.x + 3, y: start.y }
  const point = await page.evaluate(tile => window.__ember!.clientPointOf(tile), target)

  await page.mouse.click(point.x, point.y)

  await expect
    .poll(() => page.evaluate(() => window.__ember!.snapshot().player.x))
    .toBeGreaterThan(start.x)
  await expect
    .poll(() => page.evaluate(() => window.__ember!.snapshot().player), { timeout: 10_000 })
    .toMatchObject({ x: target.x, y: target.y, destination: null })
})

test('點在底部面板上不會移動角色', async ({ page }) => {
  const start = await page.evaluate(() => window.__ember!.snapshot().player)
  const box = await canvasBox(page)
  const clickedAt = await page.evaluate(() => window.__ember!.snapshot().timeMs)

  await page.mouse.click(box.x + box.width / 2, box.y + box.height - 20)

  // 角色一秒能走 5 格；模擬時間過了 300 ms 位置仍不變，就代表點擊被面板擋下。
  await expect
    .poll(() => page.evaluate(() => window.__ember!.snapshot().timeMs))
    .toBeGreaterThan(clickedAt + 300)
  expect(await page.evaluate(() => window.__ember!.snapshot().player)).toEqual(start)
})
