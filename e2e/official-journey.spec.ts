import { expect, test, type Page } from '@playwright/test'
import { trainingZones } from '../src/data/zones'
import { huntWorld } from '../src/data/hunts'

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

test('窄螢幕可選各區，查閱等級與首領', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/official.html#regions')
  const section = page.locator('#regions')
  // 大陸圖的標籤也寫等級段，內文只在下方那一區找。
  const copy = section.locator('.journey-copy')
  await expect(section.getByRole('button')).toHaveCount(trainingZones.length)
  await section.getByRole('button', { name: '熄燈聖殿' }).click()
  await expect(copy.getByText(/41–50/)).toBeVisible()
  await expect(section.getByRole('link', { name: /熄燈大祭司/ })).toHaveAttribute('href', '#book/monsters/dimlight-highpriest')
  await expect(section.getByRole('link', { name: '地區詳情' })).toHaveAttribute('href', '#book/zones/dim-temple')
  await section.getByRole('button', { name: '鹽風灘' }).click()
  await expect(copy.getByText(/50–55/)).toBeVisible()
  await expect(section.getByText(/餘燼渡.*官道.*引燈港.*船夫/)).toBeVisible()
  await expect(section.getByRole('link', { name: /寄殼王/ })).toHaveAttribute('href', '#book/monsters/shell-king')
  await section.getByRole('button', { name: '逆潮水道' }).click()
  await expect(copy.getByText(/60–65.*危險區/)).toBeVisible()
  await section.getByRole('button', { name: '回燈塔' }).click()
  await expect(copy.getByText(/65–70.*危險區/)).toBeVisible()
  await expect(section.getByText(/船形.*望海臺.*斷刃/)).toBeVisible()
  await expect(section.getByRole('link', { name: /最後的守夜人/ })).toHaveAttribute('href', '#book/monsters/last-watchman')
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

test('玩法指南帶玩家從餘燼渡到港口，查詢鹽玻璃與任務', async ({ page }) => {
  await page.goto('/official.html#play')
  const guide = page.locator('#play')
  await guide.getByText('從餘燼渡前往引燈港').click()
  await expect(guide.getByText(/官道.*碼頭.*300 金幣搭船/)).toBeVisible()
  await expect(guide.getByRole('link', { name: '渡口船夫' })).toHaveAttribute('href', '#book/npcs/ferry-ferryman')
  await expect(guide.getByRole('link', { name: '老引燈人' })).toHaveAttribute('href', '#book/npcs/port-lamplighter')
  await expect(guide.getByRole('link', { name: '舊燈鏡' })).toHaveAttribute('href', '#book/items/old-lens')
  await expect(guide.getByText(/3000 金幣/)).toBeVisible()
  await guide.getByRole('link', { name: '鹽玻璃' }).click()
  const detail = page.locator('#archive article')
  await expect(detail).toContainText('引燈港 · 老引燈人（50 級，需 6 件）')
  await expect(detail).toContainText('背鹽螺')
  await expect(detail).toContainText('不熄的燈座')
})

const overview = (page: Page) => page.locator('#regions').getByRole('img', { name: '大陸地圖' })
const label = (page: Page, name: string) => page.locator('#regions .continent-label[data-place="' + name + '"]').first()
const heading = (page: Page) => page.locator('#regions .journey-copy h3')

/** 點大陸圖上某一格（大陸座標）。 */
async function clickCell(page: Page, x: number, y: number) {
  const ground = page.locator('#regions .continent-map')
  await ground.scrollIntoViewIfNeeded()
  const at = await ground.evaluate((node, cell) => {
    const point = new DOMPoint(cell.x, cell.y).matrixTransform((node as SVGGElement).getScreenCTM()!)
    return { x: point.x, y: point.y }
  }, { x, y })
  await page.mouse.click(at.x, at.y)
}

test('大陸總覽圖在地區探索最前面，圖例沒有自己', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/official.html#regions')
  await expect(overview(page)).toBeVisible()
  const legend = page.locator('#regions .continent-legend')
  await expect(legend).toContainText('官道')
  await expect(legend).toContainText('航線')
  await expect(legend).not.toContainText('自己')
  await expect(page.locator('#regions .continent-self')).toHaveCount(0)
  await expect(page.locator('#regions h2 + *')).toHaveClass('journey-continent')
})

test('點大陸圖的標籤或地面切到那一區，共用野外分得開', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/official.html#regions')
  for (const [place, zone] of [
    ['野外深處', '野外深處'], ['近野外', '近野外'], ['風鳴高地', '野外深處'],
    ['鏽蝕荒原西岸', '鏽蝕荒原'], ['熄燈聖殿', '熄燈聖殿'], ['回燈塔', '回燈塔'],
  ]) {
    await label(page, place).click()
    await expect(heading(page), place).toHaveText(zone)
    await expect(page.locator('#regions .journey-choices button[aria-pressed=true]'), place).toHaveText(zone)
  }
  const field = huntWorld.outdoors!.field!
  await clickCell(page, field.x + 2, field.y + 66)
  await expect(heading(page)).toHaveText('野外深處')
  await clickCell(page, field.x + 2, field.y + 6)
  await expect(heading(page)).toHaveText('近野外')
})

test('點大陸圖的據點列出那裡的居民', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/official.html#regions')
  await label(page, '餘燼渡').click()
  await expect(page).toHaveURL(/#book\/npcs\?zone=/)
  await expect(page.locator('#archive .results')).toContainText('渡口船夫')
  await expect(page.locator('#archive .results')).not.toContainText('引燈港船夫')
})

test('寬度改變時重畫大陸圖，窄螢幕不橫向捲動', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/official.html#regions')
  const box = () => overview(page).getAttribute('viewBox')
  const wide = await box()
  const levels = page.locator('#regions .continent-label').filter({ hasText: 'Lv.' })
  const dungeon = page.locator('#regions .continent-label[data-place="地城"]')
  await expect(levels).not.toHaveCount(0)
  await expect(dungeon).toHaveCount(2)
  await page.setViewportSize({ width: 320, height: 720 })
  await expect.poll(box).not.toBe(wide)
  await expect(label(page, '爐火鎮')).toBeVisible()
  await expect(levels).toHaveCount(0)
  await expect(dungeon).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})
