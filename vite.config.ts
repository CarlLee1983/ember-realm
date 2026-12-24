import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

// 只打包網頁開場要載入的 PNG。每張圖保留完整位元組，依清單順序串接。
function webImagePacks(): Plugin {
  const assets = new Map<string, Buffer>()
  return {
    name: 'ember-web-image-packs',
    config(_, { command, mode }) {
      if (command !== 'build' || mode !== 'web') return { define: { __EMBER_PACKS__: '[]' } }

      const directories = [
        'detail/casts', 'detail/effects', 'detail/items', 'detail/skills',
        'detail/terrain', 'detail/maps', 'detail/props',
        'illustrations/classes', 'illustrations/forms', 'illustrations/companions',
        'illustrations/npcs', 'illustrations/poses', 'illustrations/monsters',
      ]
      const packs: { url: string; entries: [string, number][] }[] = []
      let images: Buffer[] = []
      let entries: [string, number][] = []
      let size = 0
      function flush() {
        if (!size) return
        const source = Buffer.concat(images)
        const hash = createHash('sha256').update(source).digest('hex').slice(0, 16)
        const fileName = `assets/art-${hash}.bin`
        assets.set(fileName, source)
        packs.push({ url: '/' + fileName, entries })
        images = []
        entries = []
        size = 0
      }
      for (const dir of directories) {
        for (const file of readdirSync('public/' + dir).sort()) {
          if (!file.endsWith('.png')) continue
          const url = `/${dir}/${file}`
          const image = readFileSync('public' + url)
          if (size + image.length > 3 * 1024 * 1024) flush()
          images.push(image)
          entries.push([url, image.length])
          size += image.length
        }
      }
      flush()
      return { define: { __EMBER_PACKS__: JSON.stringify(packs) } }
    },
    generateBundle() {
      for (const [fileName, source] of assets) this.emitFile({ type: 'asset', fileName, source })
    },
  }
}

export default defineConfig(({ command, mode }) => ({
  plugins: [webImagePacks()],
  // 離線封裝只含遊戲。網頁版保留原本的 /，官網另有獨立入口。
  build: command === 'build' && mode === 'web'
    ? { rolldownOptions: { input: ['index.html', 'official.html'] } }
    : undefined,
  server: { host: '127.0.0.1' },
  test: {
    // 單獨跑都在兩秒內；同機有其他專案在跑長時間測試時，預設的 5 秒會誤判失敗。
    testTimeout: 20_000,
    include: ['src/**/*.test.ts'],
    exclude: ['**/node_modules/**', 'src/**/*.slow.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/core/**/*.ts'],
      // 測試輔助與平衡模擬腳本不是遊戲規則：前者只服務測試，後者（機器人、進場夾具、測試生成函式與它們的輔助；職業策略表與平衡目標在 src/data/）只被平衡測試用來量時間。
      exclude: ['src/core/**/*.test.ts', 'src/core/test-support.ts', 'src/core/balance-*.ts'],
      reporter: ['text-summary', 'text'],
    },
  },
}))
