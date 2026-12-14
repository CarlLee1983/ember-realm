import { expect, type Page } from '@playwright/test'

export async function openGame(page: Page) {
  await page.goto('/')
  await page.waitForFunction(() => window.__ember?.snapshot().timeMs !== undefined)
}

export async function addPoints(page: Page, attribute: '力量' | '敏捷' | '體質' | '智力', count: number) {
  const plus = page.getByRole('button', { name: `增加${attribute}` })
  for (let i = 0; i < count; i++) await plus.click()
}

/** 建出力 14、敏 10、體 12、智 8 的角色並確認。 */
export async function createCharacter(page: Page, name = '艾倫') {
  await page.getByLabel('名稱').fill(name)
  await addPoints(page, '力量', 6)
  await addPoints(page, '敏捷', 2)
  await addPoints(page, '體質', 4)
  await page.getByRole('button', { name: '確認' }).click()
  await expect(page.getByRole('dialog', { name: '建立角色' })).toBeHidden()
}

export async function enterTown(page: Page) {
  await openGame(page)
  await createCharacter(page)
}

/** 做完 act 之後，等模擬時間再走 300 ms，角色的位置仍沒變，代表點擊沒有穿透成移動。 */
export async function expectPlayerStaysStill(page: Page, act: () => Promise<void>) {
  const before = await page.evaluate(() => window.__ember!.snapshot())
  await act()
  await expect
    .poll(() => page.evaluate(() => window.__ember!.snapshot().timeMs))
    .toBeGreaterThan(before.timeMs + 300)
  expect(await page.evaluate(() => window.__ember!.snapshot().player)).toEqual(before.player)
}
