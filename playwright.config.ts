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
    command: `npm run dev -- --port ${port} --strictPort`,
    url: baseURL,
  },
})
