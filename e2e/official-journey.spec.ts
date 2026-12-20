import { expect, test } from '@playwright/test'

test('選職業可以看到立繪、起手技能與職業圖鑑入口', async ({ page }) => {
  await page.goto('/official.html#classes')
  const section = page.locator('#classes')
  await expect(section.getByRole('button')).toHaveCount(6)
  const mage = section.getByRole('button', { name: '焰語者' })
  await mage.press('Enter')
  await expect(mage).toHaveAttribute('aria-pressed', 'true')
  await expect(section.getByRole('heading', { name: '焰語者' })).toBeVisible()
  await expect(section.getByRole('img', { name: '焰語者' })).toBeVisible()
  await expect(section.getByRole('link', { name: '火矢' })).toHaveAttribute('href', '#book/skills/firebolt')
  await expect(section.getByRole('link', { name: '職業詳情' })).toHaveAttribute('href', '#book/classes/flamespeaker')
})

test('玩法指南能從閃避火道查到地獄犬', async ({ page }) => {
  await page.goto('/official.html#play')
  const guide = page.locator('#play')
  await guide.getByText('躲開地獄犬的火道', { exact: true }).click()
  await expect(guide.getByText(/1\.2 秒/)).toBeVisible()
  await expect(guide.getByRole('link', { name: '地獄犬' })).toHaveAttribute('href', '#book/monsters/hellhound')
})

test('窄螢幕可選八區，查閱等級與首領', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/official.html#regions')
  const section = page.locator('#regions')
  await expect(section.getByRole('button')).toHaveCount(8)
  await section.getByRole('button', { name: '熄燈聖殿' }).click()
  await expect(section.getByText(/41–50/)).toBeVisible()
  await expect(section.getByRole('link', { name: /熄燈大祭司/ })).toHaveAttribute('href', '#book/monsters/dimlight-highpriest')
  await expect(section.getByRole('link', { name: '地區詳情' })).toHaveAttribute('href', '#book/zones/dim-temple')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('加速教學可查綠色藥水的跑步與疊加規則', async ({ page }) => {
  await page.goto('/official.html#play')
  const guide = page.locator('#play')
  await expect(guide.getByText('喝下綠水，跑得更快')).toBeVisible()
  await guide.getByText('喝下綠水，跑得更快').click()
  await expect(guide.getByText(/10 格.*2\.4 秒.*1\.6 秒/)).toBeVisible()
  await expect(guide.getByRole('link', { name: '疾行術' })).toHaveAttribute('href', '#book/skills/swift-wind')
  await guide.getByRole('link', { name: '綠色藥水' }).click()
  await expect(page.locator('#archive article h2')).toHaveText('綠色藥水')
  await expect(page.locator('#archive article')).toContainText('任一加速組生效即跑步')
})

test('強化教學區分高階加成與武器攻擊，可直接查看逐階數值', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/official.html#play')
  const guide = page.locator('#play')
  await expect(guide.getByText('武器要強化到幾階？')).toBeVisible()
  await guide.getByText('武器要強化到幾階？').click()
  await expect(guide.getByText(/\+6.*毀損.*\+7 到 \+10.*10、16、25、40/)).toBeVisible()
  await expect(guide.getByText(/餘燼長劍.*10.*\+10.*50/)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await guide.getByRole('link', { name: '餘燼長劍' }).click()
  await expect(page.getByRole('list', { name: '強化後的武器攻擊' }).getByRole('listitem').last()).toHaveText('+10 50')
})
