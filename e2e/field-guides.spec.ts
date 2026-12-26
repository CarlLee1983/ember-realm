import { toWorld, withOverland } from '../src/core/overland'
import { landing } from '../src/core/test-places'
import { loadSave, wardenSave, fieldEntrance } from './support'
import { huntWorld } from '../src/data/hunts'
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
  await atlas.getByRole('button', { name: '查看引燈港' }).click()
  await expect(atlas).toContainText('老引燈人')
  await atlas.getByRole('button', { name: '查看鹽風灘' }).click()
  await expect(atlas).toContainText('餘燼渡 → 鏽蝕荒原 → 鏽蝕荒原西岸 → 鹽風灘')
  await expect(atlas).toContainText('寄殼王巢穴')
  await atlas.getByRole('button', { name: '獵場', exact: true }).click()
  await expect(atlas).toContainText('背鹽螺')
  await atlas.getByRole('button', { name: '查看回燈塔' }).click()
  await expect(atlas).toContainText('鹽風灘 → 引燈港 → 折桅船塢 → 回燈塔')
  await atlas.getByRole('button', { name: '回燈頂台', exact: true }).click()
  await expect(atlas.getByRole('button', { name: '預覽船形刻痕 · 望海臺' })).toBeVisible()
  await expect(atlas.getByRole('button', { name: /斷刃刻痕.*最後的守夜人/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(atlas).toBeHidden()
  await page.keyboard.press('g')
  await atlas.getByRole('button', { name: '回到目前位置' }).click()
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
  await atlas.getByRole('button', { name: '回到目前位置' }).click()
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
  // 地形圖用當地格，快照是大陸座標。
  const road = { x: 18, y: 9 }
  const target = toWorld(withOverland(huntWorld), 'town', road)
  await pick(road.x, road.y)
  await expect(atlas).toBeHidden()
  await expect.poll(async () => (await player()).destination).toEqual(target)
  await expect.poll(async () => (await player()).x).toBe(target.x)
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

test('世界地圖可辨認所在地、出口與分區獵場，返回定位不移動角色', async ({ page }) => {
  await enterWorld(page)
  await page.setViewportSize({ width: 960, height: 540 })
  await page.keyboard.press('g')
  const atlas = page.getByRole('dialog', { name: '世界地圖' })
  const snapshot = () => page.evaluate(() => window.__ember!.snapshot())
  const start = await snapshot()
  await atlas.getByRole('button', { name: '回到目前位置' }).click()
  const field = atlas.getByRole('button', { name: '查看野外', exact: true })
  await expect(field).toContainText('Lv.1–10')
  await expect(atlas.locator('.chart-player')).toBeVisible()
  const exit = atlas.getByRole('button', { name: '步行往 野外' })
  await expect(exit).toBeInViewport({ ratio: 1 })
  await exit.focus()
  await expect(atlas.locator('.chart-label')).toHaveText('步行往 野外')
  await field.click()
  await expect(atlas.locator('.chart-player')).toHaveCount(0)
  await expect(atlas).toContainText('近野外 Lv.1–5')
  await expect(atlas).toContainText('野外深處 Lv.5–10')
  await atlas.getByRole('button', { name: '獵場', exact: true }).click()
  const beetle = atlas.getByRole('button', { name: '前往灰燼甲蟲棲地' })
  await beetle.hover()
  await expect(atlas.locator('.habitat circle').first()).toBeVisible()
  await atlas.getByRole('button', { name: '回到目前位置' }).click()
  await expect(atlas.getByRole('img', { name: '爐火鎮地形圖' })).toBeVisible()
  await expect(exit).toBeInViewport({ ratio: 1 })
  expect((await snapshot()).player).toEqual(start.player)
  expect((await snapshot()).timeMs).toBe(start.timeMs)
  await page.keyboard.press('Escape')
  await expect(atlas).toBeHidden()
})

test('野外入口旁的玩家與相鄰出口各自可辨認', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 })
  await loadSave(page, wardenSave({ player: { mapId:'field', ...fieldEntrance } }))
  await page.keyboard.press('g')
  const atlas = page.getByRole('dialog', { name: '世界地圖' })
  await atlas.getByRole('button', { name: '回到目前位置' }).click()
  const marks = atlas.locator('.stamp.exit rect, .chart-player')
  // 野外的地城北口與南口各自標一個。
  await expect(marks).toHaveCount(6)
  const boxes = await marks.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()))
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) {
    expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top).toBe(true)
  }
})

test('地城圖可逐層預覽，分清回程、深入與實際步行', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'dungeon', ...landing('field', 'dungeon') }, foundStairs: ['dungeon', 'foundry'] }))
  await page.keyboard.press('g')
  const atlas = page.getByRole('dialog', { name: '世界地圖' })
  const levels = atlas.getByRole('group', { name: '地城區域' })
  await expect(levels).toBeVisible()
  await expect(atlas.getByRole('button', { name: '進入 廢爐鍛坊' })).toContainText('深入')
  await levels.getByRole('button', { name: '沉鐘墓廊' }).click()
  await expect(atlas.getByRole('button', { name: '預覽進入 廢爐鍛坊' })).toContainText('返回')
  await levels.getByRole('button', { name: '封印地庫' }).click()
  await expect(atlas.getByRole('img', { name: '封印地庫地形圖' })).toBeVisible()
  await expect(atlas.locator('output')).toContainText('地城 → 廢爐鍛坊 → 沉鐘墓廊 → 封印地庫')
  await expect(atlas.getByRole('button', { name: '走向廢爐鍛坊出口' })).toBeVisible()
  await atlas.getByRole('button', { name: '回到目前位置' }).click()
  await expect(atlas.getByRole('button', { name: '進入 廢爐鍛坊', exact: true })).toBeVisible()
})

test('站在封印地庫時，世界地圖可直接前往熔鐵巨像巢穴', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'vault', ...landing('crypt', 'vault') } }))
  await page.keyboard.press('g')
  const atlas = page.getByRole('dialog', { name: '世界地圖' })
  await expect(atlas.getByRole('button', { name: '前往熔鐵巨像巢穴' })).toBeVisible()
})
