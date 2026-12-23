import { expect, test, type Page } from '@playwright/test'
import { clickNpc, loadSave, noGear, wardenSave } from './support'

async function closeLook(page: Page, name: string) {
  const close = page.getByRole('dialog', { name, exact: true }).getByRole('button', { name: '關閉', exact: true })
  await expect(close).toBeInViewport({ ratio: 1 })
  return close.evaluate(node => {
    const { width, height, color, backgroundColor, borderTopColor, zIndex } = getComputedStyle(node)
    return { width, height, color, backgroundColor, borderTopColor, zIndex, text: node.textContent }
  })
}

/** 小畫面開著的視窗會擋住 NPC，先全部關掉。 */
async function closeAll(page: Page) {
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

for (const [width, height] of [[1440, 810], [960, 540]] as const) {
  test(`${width}×${height} 各視窗的關閉鈕大小與樣式相同，疊在角飾之上`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 0, pack: [] } }))
    const looks: Record<string, object> = {}
    for (const [key, name] of [['Tab', '背包'], ['KeyE', '裝備'], ['KeyC', '角色資訊'], ['KeyK', '技能'], ['KeyJ', '任務紀錄'], ['KeyO', '選項']]) {
      await page.keyboard.press(key)
      looks[name] = await closeLook(page, name)
    }
    await closeAll(page)
    await clickNpc(page, 'storekeeper')
    looks['倉庫'] = await closeLook(page, '倉庫')
    await closeAll(page)
    await clickNpc(page, 'merchant')
    looks['商店'] = await closeLook(page, '商店')
    for (const look of Object.values(looks)) expect(look).toEqual({ width: '32px', height: '32px', color: 'rgb(255, 245, 218)',
      backgroundColor: 'rgb(116, 46, 38)', borderTopColor: 'rgb(173, 106, 75)', zIndex: '4', text: '' })
  })
}
