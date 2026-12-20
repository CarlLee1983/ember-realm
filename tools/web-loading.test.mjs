import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium, expect } from '@playwright/test'
import { preview } from 'vite'

async function previewBrowser(t) {
  const server = await preview({
    build: { outDir: 'dist-web' },
    preview: { host: '127.0.0.1', port: 46209, strictPort: true },
  })
  t.after(() => server.close())
  const browser = await chromium.launch()
  t.after(() => browser.close())
  return browser
}

test('官網可直接開啟怪物資料，無需載入遊戲、取得存檔鎖或改寫存檔', async t => {
  const browser = await previewBrowser(t)
  const page = await browser.newPage({ locale: 'zh-TW' })
  const origin = 'http://127.0.0.1:46209'
  const requests = []
  const errors = []
  page.on('request', request => requests.push(request.url()))
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => localStorage.setItem('ember-realm:adventure', 'keep'))
  await page.goto(origin + '/official.html#book/monsters/hellhound')
  await expect(page.locator('#archive article h2')).toHaveText('地獄犬')
  await expect(page.locator('#archive article')).toContainText('獄火吐息')
  assert.equal(await page.evaluate(() => localStorage.getItem('ember-realm:adventure')), 'keep')
  assert.deepEqual(await page.evaluate(async () => (await navigator.locks.query()).held), [])
  assert.equal(await page.locator('canvas').count(), 0)
  assert.ok(requests.every(url => url.startsWith(origin + '/') || url.startsWith('data:')))
  assert.ok(!requests.some(url => url.endsWith('.bin') || url.endsWith('.ogg')))
  assert.deepEqual(errors, [])
})

test('網頁版入場素材分包與單圖備援', async t => {
  const browser = await previewBrowser(t)
  for (const mode of ['normal', 'invalid', 'stalled']) {
    const page = await browser.newPage({ locale: 'zh-TW', viewport: { width: 1440, height: 810 } })
    let requests = 0
    let pack = ''
    let individual = false
    page.on('request', request => {
      const url = request.url()
      if (url.startsWith('http')) requests++
      if (url.endsWith('.bin')) pack ||= url
      if (url.endsWith('/detail/maps/town.png')) individual = true
    })
    // 模擬 CDN 回傳錯誤的 HTML，需能從原本的 PNG 完成載入。
    if (mode === 'invalid') await page.route('**/*.bin', route => route.fulfill({ body: '<html></html>' }))
    if (mode === 'stalled') {
      await page.route('**/*.bin', route => {
        if (route.request().url() !== pack) return route.continue()
        // 第一個請求保持開啟，等待瀏覽器逾時。
      })
    }
    await page.goto('http://127.0.0.1:46209/', { waitUntil: 'domcontentloaded' })
    await page.getByLabel('角色名稱').fill('首版試玩')
    await page.getByTestId('class-flamespeaker').click()
    await page.getByRole('button', { name: '推薦配點' }).click()
    await expect(page.getByRole('button', { name: '進入世界' })).toBeEnabled({ timeout: 30000 })
    assert.ok(pack)
    if (mode !== 'stalled') assert.equal(individual, mode === 'invalid')
    if (mode === 'normal') assert.ok(requests < 150, `入場前發出 ${requests} 次請求`)
    await page.close()
  }
})
