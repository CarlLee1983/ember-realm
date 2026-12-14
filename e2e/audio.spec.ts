import { expect, test, type Page } from '@playwright/test'
import { defeatNearestMonster, enterField, openGame, snapshotOf, useBaseRates } from './support'

const storageKey = 'ember-realm:save'

/** 不看實際聲音，只看畫面層報告的：各音效播過幾次、音樂是否正在播。 */
const audioOf = (page: Page) => page.evaluate(() => window.__ember!.audio())
const waitUntilLoaded = (page: Page) => expect.poll(async () => (await audioOf(page)).loaded).toBe(true)
const hitsOf = async (page: Page) => (await audioOf(page)).cues.hit ?? 0

async function openOptions(page: Page) {
  await page.keyboard.press('KeyO')
  return page.getByRole('dialog', { name: '選項' })
}

test('瀏覽器自動播放限制：第一次操作之前不播音樂、主控台沒有 AudioContext 的錯誤或警告；第一次點擊後開始播放', async ({ page }) => {
  const complaints: string[] = []
  page.on('console', message => {
    if (['error', 'warning'].includes(message.type()) && /audio/i.test(message.text())) complaints.push(message.text())
  })
  page.on('pageerror', error => complaints.push(error.message))

  await openGame(page)
  // 素材載完之後仍沒有操作過：音樂不能出聲。
  await expect.poll(() => page.evaluate(() => window.__ember?.audio().loaded)).toBe(true)
  expect((await audioOf(page)).musicPlaying).toBe(false)
  expect(complaints).toEqual([])

  await page.mouse.click(5, 5)

  await expect.poll(async () => (await audioOf(page)).musicPlaying).toBe(true)
  expect(complaints).toEqual([])
})

test.describe('音效與靜音', () => {
  test.beforeEach(async ({ page }) => {
    await enterField(page)
    await useBaseRates(page)
    await waitUntilLoaded(page)
  })

  test('打中怪物播打擊音效；在選項勾靜音後不再播，快照與存檔都帶著 muted，重新載入後仍是靜音、選項仍勾著', async ({ page }) => {
    await defeatNearestMonster(page)
    const before = await hitsOf(page)
    expect(before).toBeGreaterThan(0)

    const options = await openOptions(page)
    const mute = options.getByLabel('靜音')
    await expect(mute).not.toBeChecked()
    await mute.check()

    await expect.poll(async () => (await snapshotOf(page)).muted).toBe(true)
    await expect
      .poll(async () => JSON.parse(await page.evaluate(key => localStorage.getItem(key) ?? 'null', storageKey)))
      .toMatchObject({ muted: true })
    await page.keyboard.press('KeyO')
    await defeatNearestMonster(page)
    expect(await hitsOf(page)).toBe(before)

    await page.reload()
    await openGame(page)
    expect((await snapshotOf(page)).muted).toBe(true)
    await expect((await openOptions(page)).getByLabel('靜音')).toBeChecked()
  })

  test('按 M 切換靜音；取消靜音後音效恢復', async ({ page }) => {
    expect((await snapshotOf(page)).muted).toBe(false)

    await page.keyboard.press('KeyM')
    await expect.poll(async () => (await snapshotOf(page)).muted).toBe(true)
    await defeatNearestMonster(page)
    expect(await hitsOf(page)).toBe(0)

    await page.keyboard.press('KeyM')
    await expect.poll(async () => (await snapshotOf(page)).muted).toBe(false)
    await defeatNearestMonster(page)
    expect(await hitsOf(page)).toBeGreaterThan(0)
  })
})
