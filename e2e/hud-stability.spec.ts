import { expect, test, type Page } from '@playwright/test'
import { clickNpc, loadSave, wardenSave } from './support'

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
  expect(hp.y).toBe(mp.y)
  expect(hp.x + hp.width).toBeLessThan(mp.x)
  expect(hp.y + hp.height).toBeLessThan((await page.getByRole('log').boundingBox())!.y)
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
  const stock = page.getByRole('dialog', { name: '商店' }).locator('.trade-list')
  await expect(stock).toBeVisible()
  expect((await stock.boundingBox())!.height).toBeGreaterThan(60)
  await expectClearLayout(page)
  await page.getByRole('navigation').getByRole('button', { name: '背包' }).click()
  await expect(page.getByRole('dialog', { name: '背包' })).toBeVisible()
  await expectClearLayout(page)
  expect(await page.locator('.vitals').boundingBox()).toEqual(beforeShop)
})

test('近野外地名不重複附加野外', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'field', x: 11, y: 1 } }))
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
  }
  expect(await anchors(page)).toEqual(original)
})
