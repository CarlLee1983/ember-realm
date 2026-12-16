import type Phaser from 'phaser'
import type { Loot } from '../core/loot'
import { goldArt, itemArt, monsterArt, npcArt, playerArt, skillArt, terrainArt } from '../data/art'

/** 所有要載入的美術路徑（同時是紋理鍵），由資料表攤平、去重。 */
export const artPaths: readonly string[] = [
  ...new Set([
    ...Object.values(terrainArt).flat(),
    playerArt,
    ...Object.values(npcArt),
    ...Object.values(monsterArt),
    ...Object.values(itemArt),
    goldArt,
    ...Object.values(skillArt),
  ]),
]

/** 美術檔的網址；DOM 視窗的圖示也用它。 */
export const artUrl = (path: string) => `${import.meta.env.BASE_URL}art/${path}.png`

/** 場景的 preload 呼叫：把所有美術排進載入佇列；場景的 create 要等它們全載完才會執行。 */
export function loadArt(scene: Phaser.Scene) {
  for (const path of artPaths) scene.load.image(path, artUrl(path))
}

/** 給 E2E 觀察：資料表列的美術有哪些沒進紋理管理員。 */
export function missingArt(scene: Phaser.Scene): readonly string[] {
  return artPaths.filter(path => !scene.textures.exists(path))
}

/** 道具 id 的圖示路徑；資料表沒列就丟例外（src/core/art.test.ts 擋著，不該在執行時發生）。 */
export function itemIcon(itemId: string): string {
  const path = itemArt[itemId]
  if (!path) throw new Error(`道具沒有美術：${itemId}`)
  return path
}

/** 怪物種類 id 的圖示路徑（同伴借用怪物的圖塊）；資料表沒列就丟例外。 */
export function monsterIcon(kindId: string): string {
  const path = monsterArt[kindId]
  if (!path) throw new Error(`怪物沒有美術：${kindId}`)
  return path
}

export function skillIcon(skillId: string): string {
  const path = skillArt[skillId]
  if (!path) throw new Error(`技能沒有美術：${skillId}`)
  return path
}

/** 掉落物的圖示路徑：金幣用金幣堆，道具依道具 id。 */
export const lootArt = (loot: Loot) => (loot.kind === 'gold' ? goldArt : itemIcon(loot.itemId))

/** 依格子座標穩定地挑一個變體：同一格每次重畫都一樣，相鄰格不同。 */
export function variantFor<T>(variants: readonly T[], tile: { readonly x: number; readonly y: number }): T {
  const index = (tile.x * 7 + tile.y * 13 + ((tile.x * tile.y) % 5)) % variants.length
  return variants[index]
}
