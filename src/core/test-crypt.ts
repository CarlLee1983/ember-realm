import type { Rect, Tile } from './map'
import { cellsOf, rect } from './test-layout'

// 沉鐘墓廊沒有廳室與走道的地圖資料，格局驗收與認路物件的測試共用這份座標（格局見 `src/data/crypt-map.ts`）。

/** 前段小室。 */
export const rooms: Readonly<Record<string, Rect>> = {
  前廳: rect(3, 5, 11, 8), 北室: rect(28, 5, 8, 8), 東北室: rect(52, 6, 8, 8), 西室: rect(5, 25, 8, 8),
  中室: rect(26, 24, 8, 8), 東室: rect(44, 26, 8, 8), 西南室: rect(5, 45, 8, 8), 南室: rect(25, 44, 8, 8),
}

/** 後段大廳的中心與半徑。 */
export const halls: Readonly<Record<string, readonly [number, number, number]>> = {
  東北廳: [83, 23, 5], 北廳: [64, 38, 5], 東廳: [84, 47, 5.5], 中廳: [65, 59, 5.5], 西廳: [42, 68, 5],
  西南廳: [18, 85, 5], 南廳: [46, 85, 5.5], 下樓口大廳: [81, 81, 7],
}

/** 每條走道的兩端廳室與中段。 */
export const lanes: readonly (readonly [string, string, number, number])[] = [
  ['前廳', '北室', 21, 9], ['北室', '東北室', 45, 9], ['前廳', '西室', 8, 20], ['北室', '中室', 30, 18], ['東北室', '東室', 56, 21], ['中室', '東室', 39, 28],
  ['西室', '西南室', 8, 39], ['西南室', '南室', 18, 49], ['東室', '南室', 44, 43], ['東北室', '東北廳', 69, 9], ['西南室', '西南廳', 8, 63], ['東北廳', '北廳', 71, 28],
  ['北廳', '東廳', 73, 45], ['東北廳', '東廳', 89, 35], ['北廳', '中廳', 59, 49], ['東廳', '中廳', 78, 59], ['中廳', '西廳', 52, 60],
  ['西廳', '西南廳', 27, 73], ['西廳', '南廳', 49, 76], ['西南廳', '南廳', 32, 91], ['南廳', '下樓口大廳', 63, 81], ['東廳', '下樓口大廳', 91, 65],
]

/** 各廳室包含的格子，大廳取半徑內。 */
export const areas: Readonly<Record<string, readonly Tile[]>> = {
  ...Object.fromEntries(Object.entries(rooms).map(([name, area]) => [name, cellsOf(area)])),
  ...Object.fromEntries(Object.entries(halls).map(([name, [x, y, r]]) =>
    [name, cellsOf(rect(x - 7, y - 7, 15, 15)).filter(tile => Math.hypot(tile.x - x, tile.y - y) <= r)])),
}
