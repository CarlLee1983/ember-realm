import { defineConfig } from 'vite'

export default defineConfig({
  server: { host: '127.0.0.1' },
  test: {
    include: ['src/**/*.test.ts'],
    exclude: ['**/node_modules/**', 'src/**/*.slow.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/core/**/*.ts'],
      // 測試輔助與平衡模擬腳本不是遊戲規則：前者只服務測試，後者（機器人與它的輔助函式；職業策略表在 src/data/）只被平衡測試用來量時間。
      exclude: ['src/core/**/*.test.ts', 'src/core/test-support.ts', 'src/core/balance-bot*.ts'],
      reporter: ['text-summary', 'text'],
    },
  },
})
