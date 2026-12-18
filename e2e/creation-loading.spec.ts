import { expect, test, type Page, type Route } from '@playwright/test'
import { wardenSave } from './support'

const single = 'ember-realm:adventure'
const legacy = single + '.legacy'

async function holdMap(page: Page, saves: Record<string, string> = {}) {
  await page.goto('/detail/ui/guard.png')
  await page.evaluate(data => Object.assign(localStorage, data), saves)
  let intercepted!: (route: Route) => void
  const map = new Promise<Route>(resolve => { intercepted = resolve })
  await page.route('**/detail/maps/town.png', route => intercepted(route))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  return { map }
}

for (const adding of [false, true]) {
  test(`${adding ? '選角新增' : '首次建角'}可在地圖載入期間編輯，就緒後才開放提交`, async ({ page }) => {
    const saves: Record<string, string> = adding ? { [single]: JSON.stringify(wardenSave({})) } : {}
    const { map } = await holdMap(page, saves)
    if (adding) await page.getByRole('button', { name: '建立角色' }).click()
    const route = await map
    const create = page.getByRole('dialog', { name: '建立角色' })
    await expect(create).toBeVisible()
    const enter = create.getByRole('button', { name: '進入世界', exact: true })
    const name = create.getByLabel('角色名稱')
    await create.getByTestId('class-ashhunter').click()
    await create.getByRole('radio', { name: '男' }).check()
    await create.getByRole('button', { name: '推薦配點' }).click()
    await name.fill('新獵人')
    await name.press('Enter')
    await expect(enter).toBeDisabled()
    await expect(create.locator('footer [role=status]')).toHaveText('已完成配點，正在載入地圖')
    await expect(create.getByRole('button', { name: '匯入存檔' })).toBeDisabled()
    expect(await page.evaluate(() => !!window.__ember)).toBe(false)
    expect(await page.evaluate(() => ({ ...localStorage }))).toEqual(saves)
    await route.continue()
    await expect(enter).toBeEnabled({ timeout: 15000 })
    await expect(create.locator('footer [role=status]')).toHaveText('獵燼者已準備就緒')
    await expect(name).toBeFocused()
    await expect(name).toHaveValue('新獵人')
    await expect(create.getByTestId('class-ashhunter')).toHaveAttribute('aria-pressed', 'true')
    await expect(create.getByRole('radio', { name: '男' })).toBeChecked()
    await expect(create.getByLabel('匯入存檔')).toBeEnabled()
    await enter.click()
    await expect(create).toBeHidden()
    expect(await page.evaluate(() => window.__ember!.snapshot().character?.name)).toBe('新獵人')
  })
}

test('勾選取代舊檔後素材載入失敗，顯示重試且兩份舊檔仍完整', async ({ page }) => {
  const saves = { [single]: '{"version":2}', [legacy]: '{"version":1}' }
  await page.route('**/illustrations/maps/town.png', route => route.abort())
  const { map } = await holdMap(page, saves)
  const route = await map
  await page.getByLabel('取代已保留的舊版存檔').check()
  await page.getByLabel('角色名稱').fill('新旅人')
  await page.getByRole('button', { name: '推薦配點' }).click()
  await page.locator('.forge-entry form').evaluate(form => (form as HTMLFormElement).requestSubmit())
  await expect(page.getByRole('button', { name: '進入世界' })).toBeDisabled()
  await route.abort()
  await expect(page.getByRole('button', { name: '重新載入' })).toBeVisible({ timeout: 15000 })
  await expect(page.getByRole('dialog', { name: '建立角色' })).toBeHidden()
  expect(await page.evaluate(() => !!window.__ember)).toBe(false)
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual(saves)
})

test('繼續既有角色仍顯示整頁進度，載入完成前不開放操作', async ({ page }) => {
  const saves = { [single]: JSON.stringify(wardenSave()) }
  const { map } = await holdMap(page, saves)
  await page.getByRole('button', { name: '進入世界' }).click()
  const route = await map
  await expect(page.getByRole('progressbar', { name: '載入進度' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: '建立角色' })).toBeHidden()
  expect(await page.evaluate(() => !!window.__ember)).toBe(false)
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual(saves)
  await route.continue()
  await page.waitForFunction(() => !!window.__ember)
  await expect(page.getByRole('progressbar', { name: '載入進度' })).toBeHidden()
})
