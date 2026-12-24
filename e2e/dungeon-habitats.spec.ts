import { expect, test, type Locator } from '@playwright/test'
import { landing, spawnOf } from '../src/core/test-places'
import { loadSave, wardenSave } from './support'

const floors = [
  {
    player: { mapId: 'dungeon', ...landing('field', 'dungeon') }, query: '地城', destination: spawnOf('dungeon', 'rust-skeleton'),
    residents: [
      ['鏽劍骷髏', 31, 'forms/bone-swordsman'],
      ['斷盾骷髏', 12, 'forms/bone-guard'],
      ['殘弓骷髏', 11, 'forms/bone-archer'],
    ],
  },
  {
    player: { mapId: 'foundry', ...landing('dungeon', 'foundry') }, query: '廢爐鍛坊', destination: spawnOf('foundry', 'brown-mane-brute'),
    residents: [['褐鬃蠻妖', 25, 'monsters/brown-mane-brute']],
  },
  {
    player: { mapId: 'crypt', ...landing('foundry', 'crypt') }, query: '沉鐘墓廊', destination: spawnOf('crypt', 'kiln-ogre'),
    residents: [['爐腹食人魔', 16, 'monsters/kiln-ogre']],
  },
] as const

async function portrait(img: Locator, path: string) {
  await img.scrollIntoViewIfNeeded()
  await img.evaluate(node => (node as HTMLImageElement).decode())
  await expect(img).toHaveAttribute('src', '/' + path + '.png')
}

for (const { player, query, destination, residents } of floors) {
  test(query + '的圖鑑可看動作，世界地圖能帶路到同一獵場', async ({ page }) => {
    await loadSave(page, wardenSave({ player }))
    await page.keyboard.press('b')
    const book = page.getByRole('dialog', { name: '餘燼之地圖鑑' })
    await book.getByRole('searchbox').fill(query)
    for (const [name, count, art] of residents) {
      const row = book.getByRole('button', { name: new RegExp('^' + name) })
      await row.click()
      await portrait(row.locator('img'), 'illustrations/' + art)
      await portrait(book.getByRole('img', { name, exact: true }), 'illustrations/' + art)
      await expect(book).toContainText(count + ' 隻')
      await book.getByRole('button', { name: '看動作' }).click()
      const preview = book.getByRole('region', { name: name + '動作預覽' })
      await expect(preview.getByRole('img', { name })).toBeVisible()
      await expect(preview.getByText(/缺圖改用原版/)).toBeHidden()
      await page.keyboard.press('Escape')
    }
    await page.keyboard.press('Escape')
    await page.keyboard.press('g')
    const atlas = page.getByRole('dialog', { name: '世界地圖' })
    await atlas.getByRole('button', { name: '獵場', exact: true }).click()
    const habitat = (name: string) => atlas.getByRole('button', { name: '前往' + name + '棲地' })
    for (const [name, count, art] of residents) {
      await portrait(habitat(name).locator('img'), 'illustrations/' + art)
      await expect(habitat(name)).toContainText('× ' + count)
    }
    await habitat(residents[0][0]).click()
    await expect.poll(() => page.evaluate(() => window.__ember!.snapshot().player.destination)).toEqual(destination)
  })
}

test('官網按地城獵場查普通怪，列表和詳細圖可用', async ({ page }) => {
  await page.goto('/official.html#book/monsters')
  const list = page.getByRole('navigation', { name: '查詢結果' })
  const article = page.locator('#archive article')
  for (const { query, residents } of floors) {
    await page.getByRole('searchbox', { name: '搜尋圖鑑', exact: true }).fill(query)
    for (const [name, count, art] of residents) {
      const link = list.getByRole('link', { name, exact: true })
      await portrait(link.locator('img'), 'illustrations/' + art)
      await link.click()
      // 首筆預覽與詳情同名同圖，只有換頁後的詳情才有返回連結。
      const back = article.getByRole('link', { name: '返回列表' })
      await expect(back).toBeVisible()
      await expect(article.locator('h2')).toHaveText(name)
      await expect(article).toContainText(count + ' 隻')
      await portrait(article.locator('header img'), 'motion/' + art)
      await back.click()
      await expect(back).toBeHidden()
    }
  }
})
