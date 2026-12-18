import { expect, test, type Download, type Page } from '@playwright/test'
import { importFile, seedLargePrevious, enterSelectedCharacter, snapshotOf, wardenSave } from './support'

const roster = 'ember-realm:roster'
const adventure = 'ember-realm:adventure'
const previous = 'ember-realm:save'

async function readDownload(file: Download) {
  const stream = await file.createReadStream()
  let text = ''
  for await (const chunk of stream.setEncoding('utf8')) text += chunk
  return text
}

async function exportFile(page: Page, name: string) {
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name, exact: true }).click()
  return readDownload(await file)
}

test('損壞名冊復原須先確認，取消不改存檔，確認後自動下載原文再取代', async ({ page }) => {
  const raw = ' { "損壞": "保留空白與換行"\n'
  await page.goto('/detail/ui/guard.png')
  await page.evaluate(({ roster, raw }) => localStorage.setItem(roster, raw), { roster, raw })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('角色名冊損壞')
  expect(await exportFile(page, '匯出原檔')).toBe(raw)
  const before = await page.evaluate(() => ({ ...localStorage }))
  const prompts: string[] = []
  page.on('dialog', async dialog => {
    prompts.push(dialog.type())
    if (prompts.length === 1) await dialog.dismiss()
    else await dialog.accept()
  })
  await importFile(page, wardenSave())
  await expect(page.getByRole('status')).toContainText('已取消匯入')
  expect(prompts).toEqual(['confirm'])
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual(before)

  const backup = page.waitForEvent('download')
  await importFile(page, wardenSave())
  await enterSelectedCharacter(page)
  expect(prompts).toEqual(['confirm', 'confirm'])
  expect(await readDownload(await backup)).toBe(raw)
  expect((await snapshotOf(page)).character?.name).toBe('阿水')
})

function rosterBackup() {
  const { storage, ...save } = wardenSave()
  return {
    format: 'ember-realm-roster', version: 1, revision: 1, selected: 'a', storage,
    characters: [
      { id: 'a', save },
      { id: 'b', save: { ...save, character: { ...save.character, name: '小安' } } },
    ],
  }
}

for (const release of [false, true]) {
  test('v7 延後備份後匯入名冊，' + (release ? '騰出空間後可匯出舊版原文' : '容量仍不足時保留兩份原文，停止匯入'), async ({ page }) => {
    await seedLargePrevious(page, release ? 'temporary' : 'legacy')
    const original = await page.evaluate(key => localStorage.getItem(key), previous)
    await page.goto('/')
    await snapshotOf(page)
    await expect(page.getByRole('alert')).toContainText('舊版存檔')
    expect(await page.evaluate(key => localStorage.getItem(key + '.legacy'), adventure)).toBeNull()
    if (release) await page.evaluate(() => localStorage.removeItem('temporary'))
    await importFile(page, rosterBackup())
    if (release) {
      await expect(page.getByRole('button', { name: '選擇 小安' })).toBeVisible()
      await enterSelectedCharacter(page)
      await page.keyboard.press('KeyO')
      await expect(page.getByRole('button', { name: '匯出舊版存檔' })).toBeVisible()
      expect(await exportFile(page, '匯出舊版存檔')).toBe(original)
    } else {
      await expect(page.getByRole('alert').filter({ hasText: '儲存空間不足' })).toBeVisible()
      expect(await page.evaluate(key => localStorage.getItem(key), roster)).toBeNull()
      expect(await page.evaluate(key => localStorage.getItem(key), adventure)).toBe(original)
      expect(await exportFile(page, '匯出原檔')).toBe(original)
    }
    expect(await page.evaluate(key => localStorage.getItem(key), previous)).toBe(original)
  })
}
