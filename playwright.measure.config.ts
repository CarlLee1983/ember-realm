import { defineConfig } from '@playwright/test'

const port = 46202

// 量幀率用真的 GPU 與固定畫面，和 e2e 分開跑。不鎖垂直同步，否則快過螢幕更新率之後就看不出差別。
// MEASURE_ROOT 指到另一份程式碼時，可用同一把尺量改動前的版本。
export default defineConfig({
  testDir: './tools/measure',
  workers: 1,
  timeout: 180_000,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    locale: 'zh-TW',
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: Number(process.env.DPR ?? 1),
    channel: 'chromium',
    launchOptions: { args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-frame-rate-limit', '--disable-gpu-vsync'] },
  },
  webServer: {
    command: `pnpm run dev --port ${port} --strictPort --bypass-lock`,
    cwd: process.env.MEASURE_ROOT,
    url: `http://127.0.0.1:${port}`,
  },
})
