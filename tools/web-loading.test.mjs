import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium, expect } from '@playwright/test'
import { preview } from 'vite'

test('網頁版入場素材分包與單圖備援', async t => {
  const server = await preview({
    build: { outDir: 'dist-web' },
    preview: { host: '127.0.0.1', port: 46209, strictPort: true },
  })
  t.after(() => server.close())
  const browser = await chromium.launch()
  t.after(() => browser.close())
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
