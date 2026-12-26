import { expect, test, type Page } from '@playwright/test'
import { continentLayoutVersion, dungeonLayoutVersion, experienceCurveVersion, mineLayoutVersion, saveVersion, sluiceLayoutVersion, templeLayoutVersion, towerLayoutVersion } from '../src/core/save'
import { enterSelectedCharacter, worldPoint, addPoints, createCharacter, pointPlans, reachPoints, defeatNearestMonster, emptyHotbar, enterField, enterTown, openGame, snapshotOf, townGate, startNearLevelUp, useBaseRates, walkThroughPortal, noGear, starterSkills, fieldEntrance as entrance } from './support'

/** 野外入口的落腳點：離最近的怪還在畫面內。 */
const fieldEntrance = { mapId: 'field', ...entrance }
const storageKey = 'ember-realm:adventure'
const legacyKey = `${storageKey}.legacy`

/** 舊版（版本 1）存檔的原文；四項屬性、沒有職業。 */
const legacyText = JSON.stringify({
  version: 1,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '舊檔', level: 5, highestLevel: 5, exp: 3, unspentPoints: 4, hp: 150, mp: 40, attributes: { str: 14, dex: 10, con: 12, int: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'town', x: 11, y: 9 },
  inventory: { gold: 0, pack: [], ...noGear },
  storage: [],
  learnedSkills: starterSkills,
  hotbar: emptyHotbar,
  groundItems: [],
  visitedSettlements: ['ember-hearth'],
  bossRespawns: {},
  quests: {},
  casualMode: false,
  muted: false,
  rates: { exp: 1, gold: 1, drop: 1 },
})

/** 這份舊檔沒有經驗曲線標記。3 級角色匯入後只需補上標記。 */
const importedSave = {
  version: saveVersion,
  continentLayoutVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 3, highestLevel: 3, exp: 7, unspentPoints: 2, essenceUsed: 0, hp: 130, mp: 40, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: fieldEntrance,
  inventory: { gold: 12, pack: [{ itemId: 'ash-shell', enhancement: 0, quantity: 3 }], ...noGear },
  storage: [],
  learnedSkills: starterSkills,
  hotbar: emptyHotbar,
  companions: [],
  form: null,
  groundItems: [],
  visitedSettlements: ['ember-hearth'],
  bossRespawns: {},
  quests: {},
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
    await startNearLevelUp(page)
    const fieldMonsterCount = (await snapshotOf(page)).monsters.length
    await defeatNearestMonster(page)

    await expect.poll(() => storedSave(page)).toMatchObject({ version: saveVersion, character: { name: '艾倫', classId: 'warden', level: 2, highestLevel: 2, exp: 4, unspentPoints: 0, essenceUsed: 0 } })
    const saved = await storedSave(page)
    await page.reload()
    await enterSelectedCharacter(page)

    await expect(page.getByRole('dialog', { name: '建立角色' })).toBeHidden()
    const after = await snapshotOf(page)
    expect(after.character).toMatchObject({ name: '艾倫', classId: 'warden', level: 2, exp: 4, unspentPoints: 0, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 } })
    expect(saved.player.mapId).toBe('field')
    expect(after.mapId).toBe('field')
    expect(after.player).toMatchObject(await worldPoint(page, 'field', saved.player))
    expect(after.monsters).toHaveLength(fieldMonsterCount)
    // 重新載入前的離頁保存會更新時間，選項顯示的是最後一次寫入的存檔。
    const expectedTime = await page.evaluate(iso => new Date(iso).toLocaleString('zh-TW', { hour12: false }), (await storedSave(page)).savedAt)
    await expect((await openOptions(page)).getByTestId('last-saved')).toHaveText(expectedTime)
  })

  test('每 30 秒自動存檔：打倒一隻怪（沒升級）後等到寫入，重新載入後經驗保留', async ({ page }) => {
    test.setTimeout(120_000)
    await defeatNearestMonster(page)

    await expect.poll(() => storedSave(page), { timeout: 40_000 }).toMatchObject({ character: { level: 1, exp: 1 } })
    await page.reload()
    await enterSelectedCharacter(page)

    expect((await snapshotOf(page)).character).toMatchObject({ level: 1, exp: 1 })
  })
})

test.describe('建角畫面的存檔入口', () => {
  test.beforeEach(async ({ page }) => {
    await openGame(page)
  })

  test('啟動時存檔讀不出來：顯示已備份的說明、原文備份在備份欄位，建角畫面照常可用', async ({ page }) => {
    await page.evaluate(key => localStorage.setItem(key, '{壞掉的存檔'), storageKey)
    await page.reload()
    await snapshotOf(page)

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
    // 先離開遊戲讓關頁存檔完成，再於同源靜態頁清除，模擬空白瀏覽器。
    await page.goto('/detail/items/hp-potion.png')
    await page.evaluate(() => localStorage.clear())
    await openGame(page)
    await expect(page.getByRole('dialog', { name: '建立角色' })).toBeVisible()

    await chooseImportFile(page, '{壞掉的檔案')
    await expect(page.getByRole('status')).toHaveText('這不是有效的 JSON 檔案')
    expect(await storedText(page)).toBeNull()

    await chooseImportFile(page, exported)
    await enterSelectedCharacter(page)

    await expect.poll(async () => (await snapshotOf(page)).character?.name, { timeout: 15_000 }).toBe('小火')
    await expect(page.getByRole('dialog', { name: '建立角色' })).toBeHidden()
    expect(await snapshotOf(page)).toMatchObject({ mapId: 'field', player: await worldPoint(page, 'field', entrance) })
  })
})

/** 在 localStorage 放好給定的內容再重新載入，讓遊戲照啟動流程讀它。 */
async function startWithStored(page: Page, stored: Record<string, string>) {
  await page.goto('/')
  await page.evaluate(entries => {
    for (const [key, text] of Object.entries(entries)) localStorage.setItem(key, text)
  }, stored)
  await page.reload()
}

test.describe('舊版存檔', () => {
  test('啟動時讀到版本 1 的存檔：說明原文已保留，原文複製到保留位置，主存檔不動，建角畫面照常可用，選項視窗可匯出舊版存檔', async ({ page }) => {
    await startWithStored(page, { [storageKey]: legacyText })
    await snapshotOf(page)

    const dialog = page.getByRole('dialog', { name: '建立角色' })
    await expect(dialog.getByRole('alert')).toHaveText('這是舊版存檔，原文已保留，可從選項視窗匯出')
    expect(await page.evaluate(key => localStorage.getItem(key), legacyKey)).toBe(legacyText)
    expect(await page.evaluate(key => localStorage.getItem(key), `${storageKey}.corrupt`)).toBeNull()
    expect(await storedText(page)).toBe(legacyText)
    await expect(dialog.getByLabel('名稱')).toBeVisible()

    await createCharacter(page)
    expect(await page.evaluate(key => localStorage.getItem(key), legacyKey)).toBe(legacyText)
    const options = await openOptions(page)
    const exportedTexts = await captureExports(page)
    await options.getByRole('button', { name: '匯出舊版存檔' }).click()
    expect(await exportedTexts()).toEqual([legacyText])
  })

  test('保留位置已有另一份舊版存檔：不覆蓋，勾選確認後才能建角，建角時才用這份取代', async ({ page }) => {
    const earlier = JSON.stringify({ version: 1, 先前保留的: true })
    await startWithStored(page, { [storageKey]: legacyText, [legacyKey]: earlier })
    await snapshotOf(page)

    const dialog = page.getByRole('dialog', { name: '建立角色' })
    await expect(dialog.getByRole('alert')).toContainText('保留位置已經有另一份舊版存檔')
    expect(await page.evaluate(key => localStorage.getItem(key), legacyKey)).toBe(earlier)
    await reachPoints(page, 'warden', '新角')
    for (const [attribute, count] of pointPlans.warden ?? []) await addPoints(page, attribute, count)
    await expect(dialog.getByRole('button', { name: '進入世界' })).toBeDisabled()

    await dialog.getByLabel('取代已保留的舊版存檔').check()
    await expect(dialog.getByRole('button', { name: '進入世界' })).toBeEnabled()
    await dialog.getByRole('button', { name: '進入世界' }).click()

    await expect(dialog).toBeHidden()
    expect(await page.evaluate(key => localStorage.getItem(key), legacyKey)).toBe(legacyText)
  })
})

test('匯入的倍率在範圍內但不在下拉段數裡（30）：存檔照樣能讀，下拉臨時補上 30', async ({ page }) => {
  await startWithStored(page, { [storageKey]: JSON.stringify({ ...importedSave, rates: { exp: 30, gold: 10, drop: 3 } }) })

  await enterSelectedCharacter(page)
  const options = await openOptions(page)

  await expect(options.getByLabel('經驗倍率')).toHaveValue('30')
  await expect(options.getByLabel('經驗倍率').locator('option')).toHaveText(['1 倍', '2 倍', '3 倍', '5 倍', '10 倍', '20 倍', '30 倍', '50 倍'])
  await expect(options.getByLabel('金幣倍率').locator('option')).toHaveCount(7)
})

test.describe('選項視窗', () => {
  test.beforeEach(async ({ page }) => {
    await enterTown(page)
  })

  test('按 O 開關，顯示建角時的存檔時間', async ({ page }) => {
    const options = await openOptions(page)
    await expect(options).toBeVisible()
    const expectedTime = await page.evaluate(iso => new Date(iso).toLocaleString('zh-TW', { hour12: false }), (await storedSave(page)).savedAt)
    await expect(options.getByTestId('last-saved')).toHaveText(expectedTime)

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
    await enterSelectedCharacter(page)
    expect((await snapshotOf(page)).casualMode).toBe(true)
    await expect((await openOptions(page)).getByLabel('休閒模式')).toBeChecked()
  })

  test('匯入有效的存檔檔案：重新載入後以該存檔繼續，並寫進 localStorage；再匯出得到同一份內容', async ({ page }) => {
    await openOptions(page)

    page.once('dialog', dialog => dialog.accept())
    await chooseImportFile(page, importedSave)
    await enterSelectedCharacter(page)

    await expect.poll(async () => (await snapshotOf(page)).character?.name, { timeout: 15_000 }).toBe('阿水')
    await expect(page.getByRole('dialog', { name: '建立角色' })).toBeHidden()
    expect((await snapshotOf(page)).character).toMatchObject({ level: 3, exp: 7, unspentPoints: 2, hp: 130 })
    expect(await snapshotOf(page)).toMatchObject({ mapId: 'field', player: await worldPoint(page, 'field', entrance) })
    expect(await storedSave(page)).toEqual({ ...importedSave, experienceCurveVersion, dungeonLayoutVersion, continentLayoutVersion, mineLayoutVersion, templeLayoutVersion, sluiceLayoutVersion, towerLayoutVersion })

    const reopened = await openOptions(page)
    const exportedTexts = await captureExports(page)
    const downloading = page.waitForEvent('download')
    await reopened.getByRole('button', { name: '匯出存檔' }).click()
    expect((await downloading).suggestedFilename()).toMatch(/^ember-realm-\d{4}-\d{2}-\d{2}\.json$/)
    const [exported] = await exportedTexts()
    expect(JSON.parse(exported ?? 'null')).toMatchObject({ version: saveVersion, experienceCurveVersion, character: importedSave.character, player: fieldEntrance })
  })

  test('匯入損壞或不相容的檔案：顯示明確錯誤，遊戲與 localStorage 的存檔都不變', async ({ page }) => {
    await openOptions(page)
    page.once('dialog', dialog => dialog.accept())
    await chooseImportFile(page, importedSave)
    await enterSelectedCharacter(page)
    await expect.poll(async () => (await snapshotOf(page)).character?.name, { timeout: 15_000 }).toBe('阿水')
    const before = await storedText(page)
    const options = await openOptions(page)
    const message = options.getByRole('status')

    await chooseImportFile(page, '{壞掉的檔案')
    await expect(message).toHaveText('這不是有效的 JSON 檔案')

    await chooseImportFile(page, legacyText)
    await expect(message).toHaveText('存檔版本不符：這是舊版存檔，無法匯入')

    await chooseImportFile(page, { ...importedSave, character: { ...importedSave.character, hp: 9999 } })
    await expect(message).toHaveText('存檔內容不正確（character.hp）')

    expect(await storedText(page)).toBe(before)
    expect((await snapshotOf(page)).character).toMatchObject({ name: '阿水', level: 3 })
  })
})
