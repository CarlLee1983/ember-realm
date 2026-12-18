import { defineConfig } from '@playwright/test'

const port = 46201
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL,
    locale: 'zh-TW',
    viewport: { width: 1920, height: 1080 },
  },
  webServer: {
    // 使用獨立來源與連接埠，開發中的分頁可繼續執行，測試也不會存取其進度。
    command: `pnpm run dev --port ${port} --strictPort --bypass-lock`,
    url: baseURL,
  },
})
