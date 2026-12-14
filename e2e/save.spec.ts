import { expect, test, type Page } from '@playwright/test'
import { createCharacter, defeatNearestMonster, emptyHotbar, enterField, enterTown, openGame, snapshotOf, townGate, useBaseRates, useExpRate, walkThroughPortal } from './support'

/** 野外入口的落腳點：離最近的怪還在畫面內。 */
const fieldEntrance = { mapId: 'field', x: 11, y: 1 }
const storageKey = 'ember-realm:save'

const importedSave = {
  version: 1,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', level: 3, highestLevel: 3, exp: 7, unspentPoints: 2, hp: 130, mp: 40, attributes: { str: 14, dex: 10, con: 12, int: 8 } },
  player: fieldEntrance,
  inventory: { gold: 12, pack: [{ itemId: 'ash-shell', quantity: 3 }], equipment: { weapon: null, armor: null } },
  storage: [],
  hotbar: emptyHotbar,
  groundItems: [],
  casualMode: false,
  muted: false,
  rates: { exp: 1, gold: 1, drop: 1 },
}

const storedText = (page: Page) => page.evaluate(key => localStorage.getItem(key), storageKey)

async function storedSave(page: Page) {
  const text = await storedText(page)
  return text === null ? null : JSON.parse(text)
}

/** 把內容當成選好的檔案交給匯入欄位（瀏覽器內建出 File，不經檔案系統）。 */
async function chooseImportFile(page: Page, content: unknown) {
  const text = typeof content === 'string' ? content : JSON.stringify(content)
  await page.getByLabel('匯入存檔').evaluate((input: HTMLInputElement, fileText: string) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File([fileText], 'save.json', { type: 'application/json' }))
    input.files = transfer.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }, text)
}

/** 匯出會把內容包成 Blob 交給下載連結；先攔下 Blob 的文字，匯出後讀回。 */
async function captureExports(page: Page) {
  await page.evaluate(() => {
    const w = window as Window & { exportedTexts?: Promise<string>[] }
    const create = URL.createObjectURL.bind(URL)
    w.exportedTexts = []
    URL.createObjectURL = blob => {
      if (blob instanceof Blob) w.exportedTexts?.push(blob.text())
      return create(blob)
    }
  })
  return () => page.evaluate(() => Promise.all((window as Window & { exportedTexts?: Promise<string>[] }).exportedTexts ?? []))
}

async function openOptions(page: Page) {
  await page.keyboard.press('KeyO')
  return page.getByRole('dialog', { name: '選項' })
}

test.describe('自動存檔與重新載入', () => {
  test.beforeEach(async ({ page }) => {
    await enterField(page)
    await useBaseRates(page)
  })

  test('升級時存檔：重新載入後等級、經驗、位置保留，不再出現建角畫面，最後存檔時間顯示在選項視窗', async ({ page }) => {
    await useExpRate(page, 20)
    const fieldMonsterCount = (await snapshotOf(page)).monsters.length
    await defeatNearestMonster(page)
    await defeatNearestMonster(page)
    await defeatNearestMonster(page)

    await expect.poll(() => storedSave(page)).toMatchObject({ version: 1, character: { name: '艾倫', level: 2, highestLevel: 2, exp: 110, unspentPoints: 1 } })
    const saved = await storedSave(page)
    await page.reload()
    await openGame(page)

    await expect(page.getByRole('dialog', { name: '建立角色' })).toBeHidden()
    const after = await snapshotOf(page)
    expect(after.character).toMatchObject({ name: '艾倫', level: 2, exp: 110, unspentPoints: 1, attributes: { str: 14, dex: 10, con: 12, int: 8 } })
    expect(saved.player.mapId).toBe('field')
    expect(after.mapId).toBe('field')
    expect(after.player).toMatchObject({ x: saved.player.x, y: saved.player.y })
    expect(after.monsters).toHaveLength(fieldMonsterCount)
    const expectedTime = await page.evaluate(iso => new Date(iso).toLocaleString('zh-TW', { hour12: false }), saved.savedAt)
    await expect((await openOptions(page)).getByTestId('last-saved')).toHaveText(expectedTime)
  })

  test('每 30 秒自動存檔：打倒一隻怪（沒升級）後等到寫入，重新載入後經驗保留', async ({ page }) => {
    test.setTimeout(120_000)
    await defeatNearestMonster(page)

    await expect.poll(() => storedSave(page), { timeout: 40_000 }).toMatchObject({ character: { level: 1, exp: 6 } })
    await page.reload()
    await openGame(page)

    expect((await snapshotOf(page)).character).toMatchObject({ level: 1, exp: 6 })
  })
})

test.describe('建角畫面的存檔入口', () => {
  test.beforeEach(async ({ page }) => {
    await openGame(page)
  })

  test('啟動時存檔讀不出來：顯示已備份的說明、原文備份在備份欄位，建角畫面照常可用', async ({ page }) => {
    await page.evaluate(key => localStorage.setItem(key, '{壞掉的存檔'), storageKey)
    await page.reload()
    await openGame(page)

    const dialog = page.getByRole('dialog', { name: '建立角色' })
    await expect(dialog.getByRole('alert')).toHaveText('舊存檔無法讀取（這不是有效的 JSON 檔案），已備份原檔，這次從新角色開始')
    expect(await page.evaluate(key => localStorage.getItem(key), `${storageKey}.corrupt`)).toBe('{壞掉的存檔')
    expect(await storedText(page)).toBe('{壞掉的存檔')
    await expect(dialog.getByLabel('名稱')).toBeVisible()
  })

  test('全新瀏覽器在建角畫面匯入先前匯出的存檔：遊戲以該角色繼續；壞檔顯示原因且不動存檔', async ({ page }) => {
    await createCharacter(page, '小火')
    await walkThroughPortal(page, townGate, 'field')
    await openOptions(page)
    const exportedTexts = await captureExports(page)
    await page.getByRole('button', { name: '匯出存檔' }).click()
    const [exported] = await exportedTexts()
    if (exported === undefined) throw new Error('沒有攔到匯出內容')
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await openGame(page)
    await expect(page.getByRole('dialog', { name: '建立角色' })).toBeVisible()

    await chooseImportFile(page, '{壞掉的檔案')
    await expect(page.getByRole('status')).toHaveText('這不是有效的 JSON 檔案')
    expect(await storedText(page)).toBeNull()

    await chooseImportFile(page, exported)

    await expect.poll(async () => (await snapshotOf(page)).character?.name, { timeout: 15_000 }).toBe('小火')
    await expect(page.getByRole('dialog', { name: '建立角色' })).toBeHidden()
    expect(await snapshotOf(page)).toMatchObject({ mapId: 'field', player: { x: 11, y: 1 } })
  })
})

test.describe('選項視窗', () => {
  test.beforeEach(async ({ page }) => {
    await enterTown(page)
  })

  test('按 O 開關，還沒存過檔時顯示尚未存檔', async ({ page }) => {
    const options = await openOptions(page)
    await expect(options).toBeVisible()
    await expect(options.getByTestId('last-saved')).toHaveText('尚未存檔')

    await page.keyboard.press('KeyO')

    await expect(options).toBeHidden()
  })

  test('勾選休閒模式：快照與存檔都帶著旗標，重新載入後仍勾著', async ({ page }) => {
    const options = await openOptions(page)
    const casual = options.getByLabel('休閒模式')
    await expect(casual).not.toBeChecked()

    await casual.check()

    await expect.poll(async () => (await snapshotOf(page)).casualMode).toBe(true)
    await expect.poll(() => storedSave(page)).toMatchObject({ casualMode: true })
    await page.reload()
    await openGame(page)
    expect((await snapshotOf(page)).casualMode).toBe(true)
    await expect((await openOptions(page)).getByLabel('休閒模式')).toBeChecked()
  })

  test('匯入有效的存檔檔案：重新載入後以該存檔繼續，並寫進 localStorage；再匯出得到同一份內容', async ({ page }) => {
    await openOptions(page)

    await chooseImportFile(page, importedSave)

    await expect.poll(async () => (await snapshotOf(page)).character?.name, { timeout: 15_000 }).toBe('阿水')
    await expect(page.getByRole('dialog', { name: '建立角色' })).toBeHidden()
    expect((await snapshotOf(page)).character).toMatchObject({ level: 3, exp: 7, unspentPoints: 2, hp: 130 })
    expect(await snapshotOf(page)).toMatchObject({ mapId: 'field', player: { x: 11, y: 1 } })
    expect(await storedSave(page)).toEqual(importedSave)

    const reopened = await openOptions(page)
    const exportedTexts = await captureExports(page)
    const downloading = page.waitForEvent('download')
    await reopened.getByRole('button', { name: '匯出存檔' }).click()
    expect((await downloading).suggestedFilename()).toMatch(/^ember-realm-\d{4}-\d{2}-\d{2}\.json$/)
    const [exported] = await exportedTexts()
    expect(JSON.parse(exported ?? 'null')).toMatchObject({ version: 1, character: importedSave.character, player: fieldEntrance })
  })

  test('匯入損壞或不相容的檔案：顯示明確錯誤，遊戲與 localStorage 的存檔都不變', async ({ page }) => {
    await openOptions(page)
    await chooseImportFile(page, importedSave)
    await expect.poll(async () => (await snapshotOf(page)).character?.name, { timeout: 15_000 }).toBe('阿水')
    const before = await storedText(page)
    const options = await openOptions(page)
    const message = options.getByRole('status')

    await chooseImportFile(page, '{壞掉的檔案')
    await expect(message).toHaveText('這不是有效的 JSON 檔案')

    await chooseImportFile(page, { ...importedSave, version: 2 })
    await expect(message).toHaveText('存檔版本不相容，無法匯入')

    await chooseImportFile(page, { ...importedSave, character: { ...importedSave.character, hp: 9999 } })
    await expect(message).toHaveText('存檔內容不正確（character.hp）')

    expect(await storedText(page)).toBe(before)
    expect((await snapshotOf(page)).character).toMatchObject({ name: '阿水', level: 3 })
  })
})
