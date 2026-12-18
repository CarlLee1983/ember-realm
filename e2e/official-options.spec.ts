import { expect, test } from '@playwright/test'
import { emptyHotbar, enterTown, loadSave, openGame, snapshotOf, wardenSave } from './support'

test.use({ viewport: { width: 960, height: 540 }, reducedMotion: 'reduce' })

test('選擇性別和職業後建角，選項可切換動作與快捷鍵，快捷欄同步更新', async ({ page }) => {
  await openGame(page)
  const create = page.getByRole('dialog', { name: '建立角色' })
  await create.getByRole('radio', { name: '女' }).check()
  await create.getByTestId('class-ashhunter').click()
  await create.getByLabel('角色名稱').fill('初火')
  await create.getByRole('button', { name: '推薦配點' }).click()
  await create.getByRole('button', { name: '進入世界' }).click()
  expect((await snapshotOf(page)).character).toMatchObject({ classId: 'ashhunter', gender: 'female' })
  await page.keyboard.press('KeyO')
  const options = page.getByRole('dialog', { name: '選項' })
  const motion = options.getByLabel('完整角色動作')
  await expect(motion).not.toBeChecked()
  await motion.check()
  await options.getByLabel('快捷鍵配置').selectOption('slots')
  await page.keyboard.press('Escape')
  await expect(options).toBeHidden()
  const second = page.getByRole('button', { name: '快捷欄第2頁' })
  await expect(second).toContainText('0')
  await page.keyboard.press('Digit0')
  await expect(second).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('KeyO')
  await expect(motion).toBeChecked()
  await expect(options.getByLabel('快捷鍵配置')).toHaveValue('slots')
})

for (const [key, name] of [['KeyG', '地圖'], ['KeyB', '圖鑑']] as const) {
  test('開啟' + name + '時，快捷鍵不會切換快捷欄或打開背包', async ({ page }) => {
    await enterTown(page)
    const first = page.getByRole('button', { name: '快捷欄第1頁' })
    await expect(first).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press(key)
    const guide = page.getByRole('dialog')
    await expect(guide).toBeVisible()
    await page.keyboard.press('F2')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Escape')
    await expect(guide).toBeHidden()
    await expect(page.getByRole('dialog', { name: '背包' })).toBeHidden()
    await expect(first).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('F2')
    await expect(first).toHaveAttribute('aria-pressed', 'false')
  })
}

test('傳奇形態選單與詳情列出披風名，確認後保留原形態', async ({ page }) => {
  const itemId = 'transform-scroll-4'
  const save = wardenSave()
  await loadSave(page, wardenSave({
    character: { ...save.character, level: 41, highestLevel: 41 },
    inventory: { ...save.inventory, pack: [{ itemId, quantity: 1 }] },
    hotbar: emptyHotbar.map((_, slot) => slot === 0 ? { kind: 'item', itemId } : null),
  }))
  await page.keyboard.press('F5')
  const menu = page.getByRole('dialog', { name: '選擇形態' })
  await menu.getByRole('button', { name: '傳奇' }).click()
  for (const [name, style] of [['極光弓衛形', '霜隼'], ['喪鐘騎士形', '裂燼']]) {
    const card = menu.getByRole('button', { name: '選擇' + name })
    await expect(card).toContainText(style)
    await card.click()
    await expect(menu.locator('.shape-detail')).toContainText(name + '・' + style)
  }
  const confirm = menu.getByRole('button', { name: '變身為喪鐘騎士形' })
  await expect(confirm).toBeInViewport({ ratio: 1 })
  await confirm.click()
  expect((await snapshotOf(page)).form).toMatchObject({ id: 'knell-knight', name: '喪鐘騎士形' })
})
