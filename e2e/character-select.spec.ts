import { expect, test, type Download, type Page } from '@playwright/test'
import {
  clickNpc, createCharacter, enterSelectedCharacter, enterTown, loadSave, noGear, reachPoints, selectPackItem, snapshotOf, wardenSave,
} from './support'

const single = 'ember-realm:adventure'
const roster = 'ember-realm:roster'
const select = (page: Page) => page.getByRole('dialog', { name: '選擇角色' })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const saved = (page: Page, key: string) => page.evaluate(k => localStorage.getItem(k), key)

async function expectSelector(page: Page) {
  await expect(select(page)).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('canvas')).toHaveCount(0)
  expect(await page.evaluate(() => !!window.__ember)).toBe(false)
}

test('首次直接建角，重開後先選角色，未進入世界前不啟動遊戲', async ({ page }) => {
  await enterTown(page)
  await page.reload()
  await expectSelector(page)
  await expect(button(page, '選擇 艾倫')).toBeVisible()
  await enterSelectedCharacter(page)
  expect((await snapshotOf(page)).character?.name).toBe('艾倫')
})

test('舊 v8 允許返回選角，重複名稱與取消建角均保留原始進度', async ({ page }, info) => {
  await page.setViewportSize({ width: 960, height: 432 })
  const original = JSON.stringify(wardenSave({ player: { mapId: 'field', x: 14, y: 4 } }))
  await page.goto('/detail/ui/guard.png')
  await page.evaluate(({ single, original }) => localStorage.setItem(single, original), { single, original })
  await page.goto('/')
  await expectSelector(page)
  await button(page, '建立角色').click()
  await page.waitForFunction(() => !!window.__ember)
  await expect(button(page, '返回選角')).toBeInViewport({ ratio: 1 })
  await expect(button(page, '進入世界')).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: '推薦配點' })).toBeInViewport({ ratio: 1 })
  const traits = page.locator('.forge-entry .traits')
  expect(await traits.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: info.outputPath('creation.png') })
  await reachPoints(page, 'warden', ' 阿水 ')
  await button(page, '推薦配點').click()
  await expect(page.getByRole('status')).toContainText('角色名稱已使用')
  await expect(button(page, '進入世界')).toBeDisabled()
  await button(page, '返回選角').click()
  await expectSelector(page)
  await expect(select(page)).toContainText('近野外 (14, 4)')
  expect(await saved(page, single)).toBe(original)
  expect(await saved(page, roster)).toBeNull()
})

async function returnToSelector(page: Page) {
  await page.keyboard.press('KeyO')
  await button(page, '儲存並返回選角').click()
  await expectSelector(page)
}

const sword = { item: { id: 'rusty-sword', enhancement: 3 }, quantity: 1 }

async function createSecondCharacter(page: Page) {
  await loadSave(page, wardenSave({ inventory: {
    ...noGear, gold: 137, pack: [{ itemId: 'rusty-sword', enhancement: 3, quantity: 1 }],
  } }))
  await clickNpc(page, 'storekeeper')
  await button(page, '+3 生鏽短劍').dblclick()
  expect(await snapshotOf(page)).toMatchObject({ inventory: { gold: 137, pack: [] }, storage: [sword] })
  const vault = page.getByRole('dialog', { name: '倉庫' })
  await expect(vault.getByTestId('storage-slots')).toHaveText('1 / 80')
  await expect(vault).toContainText('共用 1 / 80 格')
  await returnToSelector(page)
  await button(page, '建立角色').click()
  await page.waitForFunction(() => !!window.__ember)
  await createCharacter(page, '小安', 'ashhunter')
  expect(await snapshotOf(page)).toMatchObject({
    character: { name: '小安', classId: 'ashhunter' }, inventory: { gold: 0 }, storage: [sword],
  })
}

async function download(page: Page, label: string) {
  const file = page.waitForEvent('download')
  await button(page, label).click()
  return file
}

async function downloadedRoster(file: Download) {
  let text = ''
  const stream = await file.createReadStream()
  for await (const chunk of stream.setEncoding('utf8')) text += chunk
  return JSON.parse(text)
}

async function importBackup(page: Page, path: string, accept: boolean) {
  const confirmation = page.waitForEvent('dialog')
  const upload = page.getByLabel('匯入存檔').setInputFiles(path)
  const dialog = await confirmation
  expect(dialog.type()).toBe('confirm')
  expect(dialog.message()).toContain('所有角色與共用倉庫')
  if (accept) await dialog.accept()
  else await dialog.dismiss()
  await upload
}

test('跨角色只轉移一把強化短劍，領取人付費，整份備份可還原領取前的共用倉庫', async ({ page }, info) => {
  test.setTimeout(120_000)
  await createSecondCharacter(page)
  await clickNpc(page, 'merchant')
  await button(page, '賣出').click()
  await selectPackItem(page, '綠色藥水')
  await page.getByRole('spinbutton', { name: '綠色藥水 數量' }).fill('2')
  await button(page, '賣出綠色藥水').click()
  await expect(page.getByRole('dialog', { name: '商店' }).getByRole('status')).toContainText('獲得 60 金幣')
  expect((await snapshotOf(page)).inventory.gold).toBe(60)
  await page.keyboard.press('KeyO')
  await expect(button(page, '儲存並返回選角')).toBeVisible()
  await page.screenshot({ path: info.outputPath('options.png') })
  const backup = info.outputPath('before-withdraw.json')
  await (await download(page, '匯出存檔')).saveAs(backup)
  await page.keyboard.press('KeyO')
  await clickNpc(page, 'storekeeper')
  await button(page, '+3 生鏽短劍').click()
  await expect(page.getByTestId('storage-fee')).toContainText('50 金幣')
  await page.screenshot({ path: info.outputPath('withdraw.png') })
  await button(page, '取出+3 生鏽短劍').click()
  await page.reload()
  await expectSelector(page)
  await expect(button(page, '選擇 小安')).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: info.outputPath('selector.png') })
  await enterSelectedCharacter(page)
  const recipient = await snapshotOf(page)
  expect(recipient).toMatchObject({ character: { name: '小安' }, inventory: { gold: 10 }, storage: [] })
  expect(recipient.inventory.pack.filter(({ item }) => item.id === 'rusty-sword')).toMatchObject([sword])
  await returnToSelector(page)
  await button(page, '選擇 阿水').click()
  await page.screenshot({ path: info.outputPath('warden.png') })
  await enterSelectedCharacter(page)
  expect(await snapshotOf(page)).toMatchObject({
    character: { name: '阿水', classId: 'warden' }, inventory: { gold: 137, pack: [] }, storage: [],
  })

  await page.keyboard.press('KeyO')
  await importBackup(page, backup, false)
  await expect(page.getByRole('status')).toContainText('已取消匯入')
  expect((await snapshotOf(page)).storage).toEqual([])
  const beforeImport = page.waitForEvent('download')
  await importBackup(page, backup, true)
  await expectSelector(page)
  expect(await downloadedRoster(await beforeImport)).toMatchObject({
    storage: [],
    characters: [
      { save: { character: { name: '阿水' }, inventory: { gold: 137 } } },
      { save: { character: { name: '小安' }, inventory: { gold: 10 } } },
    ],
  })
  await expect(button(page, '選擇 阿水')).toBeVisible()
  await enterSelectedCharacter(page)
  const restored = await snapshotOf(page)
  expect(restored).toMatchObject({ character: { name: '小安' }, inventory: { gold: 60 }, storage: [sword] })
  expect(restored.inventory.pack.some(({ item }) => item.id === 'rusty-sword')).toBe(false)
})

test('整組角色共用分頁鎖，儲存失敗保留原檔與未存進度，不能直接跳回選角', async ({ page, context }) => {
  await createSecondCharacter(page)
  const other = await context.newPage()
  await other.goto('/')
  await expect(other.getByRole('alert')).toContainText('另一個分頁')
  await expect(select(other)).toHaveCount(0)
  await other.close()

  await page.keyboard.press('KeyO')
  const original = await saved(page, roster)
  expect(original).not.toBeNull()
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }
  })
  await button(page, '儲存並返回選角').click()
  await expect(page.getByRole('alert')).toContainText('儲存空間不足')
  await expect(select(page)).toHaveCount(0)
  expect(await saved(page, roster)).toBe(original)
  const rescue = await downloadedRoster(await download(page, '匯出未存進度'))
  expect(rescue.storage).toMatchObject([{ itemId: 'rusty-sword', enhancement: 3, quantity: 1 }])
  expect(rescue.characters).toHaveLength(2)
})
