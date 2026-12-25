import { expect, test, type Page } from '@playwright/test'
import { clickNpc, loadSave, noGear, wardenSave } from './support'

const sizes = [[1440, 810], [960, 540]] as const

const headerOf = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true }).locator('header').evaluate(node => {
  const frame = node.closest('.window')!.getBoundingClientRect()
  const { left, right, top, height } = node.getBoundingClientRect()
  return { left: Math.round(left - frame.left), right: Math.round(frame.right - right), top: Math.round(top - frame.top), height: Math.round(height) }
})

for (const [width, height] of sizes) {
  test(`${width}×${height} 選項、任務紀錄、招募官與技能視窗的標題列同高同位`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await loadSave(page, wardenSave())
    await page.keyboard.press('KeyK')
    const model = await headerOf(page, '技能')
    await page.keyboard.press('KeyO')
    expect(await headerOf(page, '選項')).toEqual(model)
    await page.keyboard.press('KeyJ')
    expect(await headerOf(page, '任務紀錄')).toEqual(model)
    await page.keyboard.press('Escape')
    await clickNpc(page, 'recruiter')
    await expect(page.getByRole('dialog', { name: '招募官' })).toBeVisible()
    expect(await headerOf(page, '招募官')).toEqual(model)
  })

  test(`${width}×${height} 選項不必捲動就看得到每個控制項，存檔按鈕與靜音不相連`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await loadSave(page, wardenSave())
    await page.keyboard.press('KeyO')
    const options = page.getByRole('dialog', { name: '選項' })
    for (const name of ['儲存並返回選角', '匯出存檔', '全部倍率設為 1']) await expect(options.getByRole('button', { name })).toBeInViewport({ ratio: 1 })
    for (const name of ['快捷鍵配置', '經驗倍率', '金幣倍率', '掉寶倍率', '休閒模式', '靜音']) await expect(options.getByLabel(name, { exact: true })).toBeInViewport({ ratio: 1 })
    await expect(options.getByRole('heading', { level: 3 })).toHaveText(['存檔', '操作', '倍率', '遊玩'])
    const saves = options.getByRole('group', { name: '存檔' })
    await expect(saves.getByRole('button')).toHaveText(['儲存並返回選角', '匯出存檔', ''])
    await expect(saves.getByLabel('匯入存檔')).toBeAttached()
    await expect(options.getByRole('group', { name: '遊玩' }).getByLabel('靜音')).toBeVisible()
  })

  test(`${width}×${height} 招募官寫出還差多少金幣，兩份契約都看得完整`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const base = wardenSave()
    await loadSave(page, wardenSave({ character: { ...base.character, level: 10, highestLevel: 10 }, inventory: { ...noGear, gold: 120, pack: [] } }))
    await clickNpc(page, 'recruiter')
    const offers = page.getByRole('dialog', { name: '招募官' }).getByTestId('hire-offer')
    await expect(offers.nth(0).getByTestId('hire-blocked')).toHaveText('金幣不足，還差 4480')
    await expect(offers.nth(1).getByTestId('hire-blocked')).toHaveText('金幣不足，還差 5180')
    await expect(offers.nth(1)).toBeInViewport({ ratio: 1 })
  })
}

test('960×540 選項捲到底時，操作結果仍留在框內看得到', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 })
  await loadSave(page, wardenSave())
  await page.keyboard.press('KeyO')
  const options = page.getByRole('dialog', { name: '選項' })
  await options.getByRole('button', { name: '匯出存檔' }).click()
  const status = options.getByRole('status')
  await expect(status).toHaveText('已匯出存檔')
  for (const end of ['top', 'bottom']) {
    const reached = await options.locator('.desk-pane').evaluate((pane, at) => {
      pane.scrollTop = at === 'top' ? 0 : pane.scrollHeight
      return pane.scrollHeight > pane.clientHeight
    }, end)
    expect(reached).toBe(true)
    await expect(status).toBeInViewport({ ratio: 1 })
  }
})

test('960×540 的空裝備格寫出欄位名稱，文字留在格子裡；穿上裝備後只看圖示', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 })
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 0, pack: [], equipment: { ...noGear.equipment, weapon: [{ itemId: 'rusty-sword', enhancement: 0 }] } } }))
  await page.keyboard.press('KeyE')
  const cells = page.getByRole('dialog', { name: '裝備' }).locator('.fg-cell')
  await expect(cells).toHaveCount(11)
  const labels = await cells.evaluateAll(nodes => nodes.map(node => {
    const label = node.querySelector<HTMLElement>('.fg-label')!
    const [cell, text] = [node.getBoundingClientRect(), label.getBoundingClientRect()]
    return { filled: node.getAttribute('data-filled'), shown: text.height > 0, inside: text.left >= cell.left && text.right <= cell.right && text.bottom <= cell.bottom }
  }))
  expect(labels.filter(label => label.filled === 'true')).toEqual([{ filled: 'true', shown: false, inside: false }])
  for (const label of labels.filter(label => label.filled === 'false')) expect(label).toEqual({ filled: 'false', shown: true, inside: true })
})
