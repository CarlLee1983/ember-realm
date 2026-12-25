import { expect, test, type Page } from '@playwright/test'
import { enterSelectedCharacter, defeatNearestMonster, enterField, openGame, snapshotOf, startNearLevelUp, useBaseRates, loadSave, wardenSave, emptyHotbar } from './support'

const storageKey = 'ember-realm:adventure'

/** 不看實際聲音，只看畫面層報告的：各音效播過幾次、音樂是否正在播。 */
const audioOf = (page: Page) => page.evaluate(() => window.__ember!.audio())
const waitUntilLoaded = (page: Page) => expect.poll(async () => (await audioOf(page)).loaded).toBe(true)
const hitsOf = async (page: Page) => (await audioOf(page)).cues.hit ?? 0

test('治療不用命中怪物也會出聲，靜音施法時技能仍然生效', async ({ page }) => {
  const character = { ...wardenSave().character, classId: 'flamespeaker', attributes: { str: 5, dex: 9, con: 8, int: 17, spi: 17 }, hp: 5, mp: 40, satiety: 0 }
  const hotbar = [{ kind: 'skill', skillId: 'mend' }, ...emptyHotbar.slice(1)]
  for (const muted of [false, true]) {
    await loadSave(page, wardenSave({ character, learnedSkills: ['firebolt', 'mend'], hotbar, muted }))
    await waitUntilLoaded(page)
    await page.keyboard.press('Digit1')
    await expect.poll(async () => (await snapshotOf(page)).character?.hp).toBeGreaterThan(5)
    expect((await audioOf(page)).cues['cast-heal'] ?? 0).toBe(muted ? 0 : 1)
  }
})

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

test('擊倒甲蟲後升到 2 級，升級光效和新音效各出現一次', async ({ page }) => {
  await openGame(page)
  await startNearLevelUp(page)
  await waitUntilLoaded(page)
  expect((await audioOf(page)).cues['level-up'] ?? 0).toBe(0)
  await defeatNearestMonster(page)
  await expect.poll(async () => (await audioOf(page)).cues['level-up']).toBe(1)
  expect((await snapshotOf(page)).character?.level).toBe(2)
  const effects = await page.evaluate(() => window.__ember!.art().battleFx.recent)
  expect(effects.filter(key => key.endsWith('level-up'))).toHaveLength(1)
  const floats = await page.evaluate(() => window.__ember!.hud().floats)
  expect(floats.filter(label => label === '升級！')).toHaveLength(1)
  expect((await audioOf(page)).cues.coin).toBeGreaterThan(0)
  expect(await page.evaluate(() => window.__ember!.messages())).toContainEqual(expect.stringMatching(/^金幣 ×\d+ 自動收進背包$/))
  expect(floats).not.toContainEqual(expect.stringMatching(/^\+\d+$/))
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
    // 焦點在核取方塊上時快捷鍵不作用，不移開焦點視窗關不掉，會蓋住要點的怪。
    await mute.blur()
    await page.keyboard.press('KeyO')
    await expect(options).toBeHidden()
    await defeatNearestMonster(page)
    expect(await hitsOf(page)).toBe(before)

    await page.reload()
    await enterSelectedCharacter(page)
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
