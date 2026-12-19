import { expect, test, type Page } from '@playwright/test'

async function enterWorld(page: Page) {
  await page.goto('/')
  await expect(page).toHaveTitle('餘燼之地 · Ember Realm')
  await page.waitForFunction(() => !!window.__ember)
  await expect(page.locator('#enter-world')).toBeHidden()
  const create = page.getByRole('dialog', { name: '建立角色' })
  await expect(create).toBeVisible()
  await expect(page.getByRole('button', { name: /世界地圖|圖鑑/ })).toHaveCount(0)
  await create.getByLabel('角色名稱').fill('尋路人')
  await create.getByRole('button', { name: '推薦配點' }).click()
  await create.getByRole('button', { name: '進入世界' }).click()
  await expect(create).toBeHidden()
}

for (const [tab, keyword, name, path] of [
  ['道具', '風主羽氅', '風主羽氅', 'detail/items/galelord-mantle'],
  ['技能', '火球', '火球', 'detail/casts/fireball'],
  ['形態', '裂燼', '喪鐘騎士形', 'frames-hd/forms/knell-knight'],
] as const) {
  test(`圖鑑高解析圖損壞時，${name}仍能用原尺寸圖預覽並重播`, async ({ page }) => {
    await page.route(`**/${path}.png`, route => route.fulfill({ contentType: 'image/png', body: 'broken' }))
    await enterWorld(page)
    await page.getByRole('button', { name: '圖鑑', exact: true }).click()
    const book = page.getByRole('dialog', { name: '餘燼之地圖鑑' })
    await book.getByRole('button', { name: new RegExp('^' + tab + ' ') }).click()
    await book.getByRole('searchbox').fill(keyword)
    await expect(book.getByRole('heading', { name, exact: true })).toBeVisible()
    const motion = tab === '形態'
    await book.getByRole('button', { name: motion ? '看動作' : '看示範' }).click()
    const panel = book.getByRole('region', { name: name + (motion ? '動作預覽' : '動態示範') })
    const canvas = panel.getByRole('img')
    await expect(canvas).toBeVisible()
    await expect(panel.getByText(motion ? /缺圖改用原版/ : /使用原尺寸圖示範/)).toBeVisible()
    if (motion) await expect(panel.getByText(/^(出手|演示結束)$/)).toBeVisible()
    else await expect(canvas).toHaveAttribute('data-moment', '3')
    await panel.getByRole('button', { name: motion ? '重播動作' : '重播示範' }).click()
    if (motion) await expect(panel.getByText('待機', { exact: true })).toBeVisible()
    else await expect(canvas).toHaveAttribute('data-moment', '1')
    await page.keyboard.press('Escape')
    await expect(panel).toBeHidden()
    await expect(book.getByRole('searchbox')).toHaveValue(keyword)
  })
}

test('世界地圖能查詢遠方路線，選取本地地標後實際步行至祭司', async ({ page }) => {
  await enterWorld(page)
  const trigger = page.getByRole('button', { name: '世界地圖', exact: true })
  await expect(trigger).toBeVisible()
  await trigger.click()
  const atlas = page.getByRole('dialog', { name: '世界地圖' })
  await atlas.getByRole('button', { name: '查看地城' }).click()
  await expect(atlas).toContainText('爐火鎮 → 野外 → 地城')
  await page.keyboard.press('Escape')
  await expect(atlas).toBeHidden()
  await page.keyboard.press('g')
  await expect(atlas.getByRole('img', { name: '爐火鎮地形圖' })).toBeVisible()
  await atlas.getByRole('button', { name: '前往祭司', exact: true }).click()
  await expect(atlas).toBeHidden()
  await expect.poll(() => page.evaluate(() => window.__ember?.snapshot().player.interactTarget)).toBe('priest')
  await expect(page.getByRole('dialog', { name: '祭司' })).toBeVisible({ timeout: 10000 })
})

test('搜尋裂燼與霜隼，預覽動作時暫停冒險，Esc 逐層返回', async ({ page }) => {
  await enterWorld(page)
  await page.getByRole('button', { name: '圖鑑', exact: true }).click()
  const book = page.getByRole('dialog', { name: '餘燼之地圖鑑' })
  await expect(book).toBeVisible()
  const clock = () => page.evaluate(() => window.__ember!.snapshot().timeMs)
  const paused = await clock()
  await expect(book).not.toContainText('試玩')
  await book.getByRole('button', { name: /^形態 / }).click()
  const search = book.getByRole('searchbox')
  for (const [keyword, name] of [['裂燼', '喪鐘騎士形'], ['霜隼', '極光弓衛形']]) {
    await search.fill(keyword)
    await expect(book.getByRole('heading', { name })).toBeVisible()
    await book.getByRole('button', { name: '看動作' }).click()
    const preview = book.getByRole('region', { name: name + '動作預覽' })
    await expect(preview.getByRole('img', { name })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(preview).toBeHidden()
    await expect(search).toHaveValue(keyword)
  }
  expect(await clock()).toBe(paused)
  await page.keyboard.press('Escape')
  await expect(book).toBeHidden()
  await expect.poll(clock).toBeGreaterThan(paused)
  await page.keyboard.press('b')
  await expect(book).toBeVisible()
})

test('點擊地形圖的牆面不會移動，點路面才開始步行', async ({ page }) => {
  await enterWorld(page)
  await page.keyboard.press('g')
  const atlas = page.getByRole('dialog', { name: '世界地圖' })
  const grid = atlas.getByRole('img', { name: '爐火鎮地形圖' })
  async function pick(x: number, y: number) {
    const position = await grid.evaluate((element, point) => {
      const svg = element as SVGSVGElement
      const origin = svg.getBoundingClientRect()
      const tile = new DOMPoint(point.x, point.y).matrixTransform(svg.getScreenCTM()!)
      return { x: tile.x - origin.left, y: tile.y - origin.top }
    }, { x, y })
    await grid.click({ position })
  }
  const player = () => page.evaluate(() => window.__ember!.snapshot().player)
  const start = await player()
  await pick(3, 3)
  await expect(atlas).toContainText('無法通行')
  expect(await player()).toEqual(start)
  await pick(18, 9)
  await expect(atlas).toBeHidden()
  await expect.poll(async () => (await player()).destination).toEqual({ x: 20, y: 9 })
  await expect.poll(async () => (await player()).x).toBe(20)
})

test('生物圖鑑用防券、武卷可找到各自的獵物與基準掉率', async ({ page }) => {
  await enterWorld(page)
  await page.getByRole('button', { name: '圖鑑', exact: true }).click()
  const book = page.getByRole('dialog', { name: '餘燼之地圖鑑' })
  for (const [query, monster, item] of [['防券', '織網蛛', '防具'], ['武卷', '岔尾蝰', '武器']]) {
    await book.getByRole('searchbox').fill(query)
    await expect(book.getByRole('heading', { name: monster, exact: true })).toBeVisible()
    await expect(book.getByText(new RegExp(item + '強化卷軸 7.5%'))).toBeVisible()
    await expect(book.getByText(new RegExp('熾燃' + item + '卷軸 1.5%'))).toBeVisible()
  }
})
