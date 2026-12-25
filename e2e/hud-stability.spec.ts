import { expect, test, type Page } from '@playwright/test'
import { expToNextLevel } from '../src/core/character'
import { clickNpc, loadSave, wardenSave, fieldEntrance } from './support'

const anchors = (page: Page) => page.locator('.pool, .premise, .field-guides button').evaluateAll(nodes =>
  nodes.map(node => node.getBoundingClientRect().toJSON()),
)

async function expectClearLayout(page: Page) {
  const panels = page.locator('.premise, .status-bar:visible, .companion-bar, .slot-left, .slot-right, .realm-panel')
  await expect.poll(() => panels.evaluateAll(nodes => {
    const boxes = nodes.map(node => ({ name: node.className, box: node.getBoundingClientRect() }))
    const conflicts: string[] = []
    for (const [index, { name, box }] of boxes.entries()) {
      if (box.top < 0 || box.left < 0 || box.bottom > innerHeight + 1 || box.right > innerWidth + 1) conflicts.push(name)
      for (const other of boxes.slice(index + 1)) {
        const b = other.box
        if (box.left < b.right && b.left < box.right && box.top < b.bottom && b.top < box.bottom) {
          conflicts.push(name + ' / ' + other.name)
        }
      }
    }
    return conflicts
  })).toEqual([])
}

test('左右視窗共用固定血魔條和地圖入口', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 })
  await loadSave(page, wardenSave())
  await expect(page.locator('.field-guides button')).toHaveCount(2)
  const start = await anchors(page)
  const hp = (await page.locator('.pool.red').boundingBox())!
  const mp = (await page.locator('.pool.blue').boundingBox())!
  expect(hp.y).toBeGreaterThanOrEqual(540 - 96)
  expect(hp.x).toBe(mp.x)
  expect(hp.y + hp.height).toBeLessThanOrEqual(mp.y)
  expect(mp.y + mp.height).toBeLessThanOrEqual(540)
  expect(hp.x + hp.width).toBeLessThan((await page.getByRole('log').boundingBox())!.x)
  for (const [key, name] of [['KeyO', '選項'], ['Tab', '背包'], ['KeyE', '裝備'], ['KeyC', '角色資訊'], ['KeyK', '技能']]) {
    await page.keyboard.press(key)
    await expect(page.getByRole('dialog', { name })).toBeVisible()
    await expectClearLayout(page)
    expect(await anchors(page)).toEqual(start)
  }
})

test('四名同伴從大畫面縮小，選項與交易仍能操作', async ({ page }) => {
  await loadSave(page, wardenSave({
    character: { ...wardenSave().character, classId: 'flamespeaker', level: 45, highestLevel: 45, mp: 100, attributes: { str: 5, dex: 9, con: 8, int: 17, spi: 17 } },
    learnedSkills: ['firebolt', 'mend', 'call-ash-thralls'],
    companions: [{ kind: 'merc-hearth-blade', power: 1, hp: 105, remainingMs: 30 * 60_000 }],
    hotbar: [{ kind: 'skill', skillId: 'call-ash-thralls' }, ...Array.from({ length: 15 }, () => null)],
  }))
  const beforeSummon = await anchors(page)
  await page.keyboard.press('Digit1')
  await expect(page.getByTestId('companion-row')).toHaveCount(4)
  expect(await anchors(page)).toEqual(beforeSummon)
  await page.setViewportSize({ width: 960, height: 540 })
  await page.keyboard.press('KeyO')
  const options = page.getByRole('dialog', { name: '選項' })
  await expect(options).toBeVisible()
  await expect.poll(async () => (await options.boundingBox())!.height).toBeGreaterThan(240)
  await expectClearLayout(page)
  await page.keyboard.press('KeyO')
  const beforeShop = await page.locator('.vitals').boundingBox()
  await clickNpc(page, 'merchant')
  const stock = page.getByRole('dialog', { name: '商店' }).getByRole('group', { name: '商品' })
  await expect(stock).toBeVisible()
  expect((await stock.boundingBox())!.height).toBeGreaterThan(60)
  await expectClearLayout(page)
  await page.getByRole('navigation').getByRole('button', { name: '背包' }).click()
  await expect(page.getByRole('dialog', { name: '背包' })).toBeVisible()
  await expectClearLayout(page)
  expect(await page.locator('.vitals').boundingBox()).toEqual(beforeShop)
})

for (const [width, height, lines] of [[1440, 810, 4], [960, 540, 3], [960, 432, 2]]) {
  test(`${width}×${height} 左欄數值全部露出，訊息欄看得到 ${lines} 行以上`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const save = wardenSave()
    await loadSave(page, { ...save, character: { ...save.character, satiety: 100 }, inventory: { ...save.inventory, gold: 1_234_567_890 } })
    await expect(page.locator('.purse-line .warn')).toContainText('飽食 10%')
    const identity = page.locator('.identity')
    await expect(identity).toContainText('Lv.1')
    const panel = (await page.locator('.realm-panel').boundingBox())!
    for (const part of await identity.locator(':scope > *:visible, .pool span, .crowns, .purse-line .warn').all()) {
      const box = (await part.boundingBox())!
      expect(box.y).toBeGreaterThanOrEqual(panel.y)
      expect(box.y + box.height).toBeLessThanOrEqual(height)
      expect(await part.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1)
    }
    const log = page.getByRole('log')
    const room = await log.evaluate(node => node.clientHeight / parseFloat(getComputedStyle(node).lineHeight))
    expect(room).toBeGreaterThanOrEqual(lines)
    // 高度是整數行，捲到底時最上面一行不會只露出半截。
    expect(Math.abs(room - Math.round(room))).toBeLessThan(0.06)
  })
}

for (const width of [1920, 1440, 1280, 960]) {
  test(`${width} 寬時高等級的經驗條仍完整顯示等級與百分比，未滿不寫成 100%`, async ({ page }) => {
    await page.setViewportSize({ width, height: width * 9 / 16 })
    const save = wardenSave()
    const limit = expToNextLevel(60)!
    await loadSave(page, { experienceCurveVersion: 2, ...save, character: { ...save.character, level: 60, highestLevel: 60, exp: limit - 1 } })
    const bar = page.locator('.exp-ribbon')
    const frame = (await bar.boundingBox())!
    for (const text of ['Lv.60', '99.9%', ...(width > 960 ? [(limit - 1).toLocaleString('zh-TW') + ' / ' + limit.toLocaleString('zh-TW')] : [])]) {
      const box = (await bar.getByText(text, { exact: true }).boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width)
      expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height)
    }
  })
}

for (const [width, height] of [[1440, 810], [1280, 720], [960, 540]] as const) {
  test(`${width}×${height} 獵燼者偏重時仍看得到箭矢、金幣與負重`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const save = wardenSave()
    await loadSave(page, { ...save, inventory: {
      ...save.inventory, gold: 50_000,
      pack: [{ itemId: 'ash-shell', quantity: 640 }],
      ammo: { itemId: 'ash-arrow', quantity: 300 },
    } })
    const line = (await page.locator('.purse-line').boundingBox())!
    await expect(page.getByTestId('hud-ammo')).toHaveText('箭矢 300')
    for (const part of [page.getByTestId('hud-ammo'), page.locator('.crowns'), page.getByTestId('hud-weight')]) {
      const box = (await part.boundingBox())!
      expect(box.y + box.height).toBeLessThanOrEqual(line.y + line.height)
      expect(box.x + box.width).toBeLessThanOrEqual(line.x + line.width + 1)
    }
  })
}

test('近野外地名不重複附加野外', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'field', ...fieldEntrance } }))
  await expect(page.locator('.premise > div').first()).toHaveText('近野外')
})

test('雙窗縮到筆電分割畫面再放大，同伴指令與背包物品仍能點選', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 })
  await loadSave(page, wardenSave({
    character: { ...wardenSave().character, level: 5, highestLevel: 5 },
    companions: [{ kind: 'merc-hearth-blade', power: 1, hp: 105, remainingMs: 30 * 60_000 }],
    inventory: { ...wardenSave().inventory, pack: [{ itemId: 'ash-shell', quantity: 3 }] },
  }))
  await page.keyboard.press('KeyO')
  await page.keyboard.press('Tab')
  const bag = page.getByRole('dialog', { name: '背包' })
  await expect(bag).toBeVisible()
  const original = await anchors(page)
  for (const height of [480, 432, 540]) {
    await page.setViewportSize({ width: 960, height })
    await expect.poll(async () => Math.round((await page.locator('canvas').boundingBox())!.height)).toBe(height)
    await expectClearLayout(page)
    const command = page.getByRole('button', { name: height === 432 ? '跟隨爐邊刀手' : '待命爐邊刀手' })
    await command.click()
    await expect(command).toHaveAttribute('aria-pressed', 'true')
    expect((await bag.locator('.fb-grid').boundingBox())!.height).toBeGreaterThanOrEqual(36)
    await bag.locator('button.fb-tile').click()
    await expect(bag.locator('button.fb-tile')).toHaveAttribute('aria-pressed', 'true')
    // 窄畫面的資訊卡會蓋到中間走道，收起後才點得到同伴指令。
    await page.keyboard.press('Escape')
    await expect(bag.getByRole('group', { name: '道具資訊' })).toHaveCount(0)
  }
  expect(await anchors(page)).toEqual(original)
})
