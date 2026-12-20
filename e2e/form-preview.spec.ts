import { expect, test, type Locator, type Page } from '@playwright/test'
import { emptyHotbar, loadSave, noGear, snapshotOf, wardenSave } from './support'

async function openPreview(page: Page) {
  const itemId = 'transform-scroll-4'
  await loadSave(page, wardenSave({
    character: { ...wardenSave().character, level: 41, highestLevel: 41 },
    inventory: { ...noGear, gold: 0, pack: [{ itemId, quantity: 1 }] },
    hotbar: emptyHotbar.map((_, i) => i === 0 ? { kind: 'item', itemId } : null),
  }))
  await page.keyboard.press('F5')
  const menu = page.getByRole('dialog', { name: '選擇形態' })
  await expect(menu.getByTestId('form-option')).toHaveCount(8)
  return menu
}

async function checkPoses(sheet: Locator) {
  const poses = await sheet.evaluate(image => {
    const animations = image.getAnimations()
    return [0, 5, 8, 13, 15, 16].map(index => {
      for (const animation of animations) {
        animation.pause()
        animation.currentTime = Number(animation.effect!.getComputedTiming().endTime) * (index + 0.5) / 16
      }
      const frame = image.parentElement!.getBoundingClientRect()
      const atlas = image.getBoundingClientRect()
      return [Math.round((frame.left - atlas.left) / frame.width), Math.round((frame.top - atlas.top) / frame.height)]
    })
  })
  expect(poses).toEqual([[0, 0], [1, 1], [0, 2], [1, 3], [3, 3], [0, 2]])
}

test('只有選中形態的詳情依序演示走路、出手，預覽不消耗卷軸', async ({ page }) => {
  const menu = await openPreview(page)
  const sheet = menu.locator('.shape-detail img[src*="/frames/forms/"]')
  await expect(sheet).toBeVisible()
  await expect(sheet).toHaveAttribute('src', /frost-werewolf.png$/)
  await expect(menu.locator('.shape-grid img[src*="/frames/"]')).toHaveCount(0)
  await menu.locator('[data-form-id="bone-archer"]').click()
  await expect(sheet).toHaveAttribute('src', /bone-archer.png$/)
  await checkPoses(sheet)
  const state = await snapshotOf(page)
  expect(state.form).toBeNull()
  expect(state.inventory.pack[0].quantity).toBe(1)
})

test('偏好減少動態效果時，詳情沿用靜態立繪', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const menu = await openPreview(page)
  const portrait = menu.locator('.shape-detail img')
  await expect(portrait).toBeVisible()
  await expect(portrait).toHaveAttribute('src', '/illustrations/forms/frost-werewolf.png')
  await menu.locator('[data-form-id="bone-archer"]').click()
  await expect(portrait).toHaveAttribute('src', '/illustrations/forms/bone-archer.png')
  expect(await portrait.evaluate(image => image.getAnimations().length)).toBe(0)
  await menu.getByRole('button', { name: '傳奇' }).click()
  await menu.locator('[data-form-id="knell-knight"]').click()
  await expect(portrait).toHaveAttribute('src', '/illustrations/forms/knell-knight.png')
  await expect(menu.locator('.shape-preview')).toHaveCount(0)
})

test('裂燼的胸甲在預覽中發光，快切傳奇形態不殘留光效', async ({ page }) => {
  const menu = await openPreview(page)
  await menu.getByRole('button', { name: '傳奇' }).click()
  const knight = menu.locator('[data-form-id="knell-knight"]')
  const glow = menu.locator('.shape-frame canvas')
  await knight.click()
  await expect(glow).toBeVisible()
  await expect(glow).toHaveCSS('pointer-events', 'none')
  await expect(glow).toHaveAttribute('aria-hidden', 'true')
  await checkPoses(glow)
  const brighter = await glow.evaluate(async (canvas: HTMLCanvasElement) => {
    const image = new Image()
    image.src = '/frames/forms/knell-knight.png'
    await image.decode()
    const raw = document.createElement('canvas')
    raw.width = image.width
    raw.height = image.height
    raw.getContext('2d')!.drawImage(image, 0, 0)
    // 第 8 格待機胸甲，以原圖比較亮度。
    const chest = (sheet: HTMLCanvasElement) => sheet.getContext('2d')!.getImageData(64, 288 + 65, 16, 16).data
    const before = chest(raw)
    return chest(canvas).filter((value, i) => i % 4 !== 3 && value > before[i] + 20).length
  })
  expect(brighter).toBeGreaterThan(20)
  await knight.evaluate((card: HTMLButtonElement) => {
    card.click()
    document.querySelector<HTMLButtonElement>('[data-form-id="wind-duelist"]')!.click()
  })
  await expect(menu.locator('.shape-frame img')).toHaveAttribute('src', /wind-duelist.png$/)
  await expect(glow).toHaveCount(0)
  await knight.click()
  await expect(glow).toBeVisible()
  expect((await snapshotOf(page)).inventory.pack[0].quantity).toBe(1)
})
