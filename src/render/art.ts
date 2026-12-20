import { classArtId } from '../data/appearance'
import type Phaser from 'phaser'
import type { Snapshot } from '../core/game'
import type { Loot } from '../core/loot'
import { goldArt, itemArt, monsterArt, npcArt, skeletonForms, skillArt, terrainArt, terrainMaterials } from '../data/art'
import { classes } from '../data/classes'
import { companionKinds } from '../data/companions'
import { forms } from '../data/forms'
import { huntForm } from '../data/hunts'
import { world } from '../data/world'
import { enemyArt, enemyElements, hellfireArt } from './enemy-spell'
import { hitArt } from './melee-fx'

const npcIds = new Set(Object.values(world.maps).flatMap(map => map.npcs.map(npc => npc.id)))
export const npcTexture = (id: string, role: keyof typeof npcArt) => npcIds.has(id) ? `illustrations/npcs/${id}` : npcArt[role]
export const monsterTexture = (kind: string) => {
  const form = huntForm(kind) ?? skeletonForms.get(kind)
  return form ? formArt(form) : `illustrations/monsters/${kind}`
}
export const companionArt = (kind: string) => `illustrations/companions/${kind}`
const classArt = (id: string) => `illustrations/classes/${id}`
const actionArt = (id: string) => `illustrations/poses/${id}-action`
const formArt = (id: string) => `illustrations/forms/${id}`
const emberBlade = (attacking: boolean, female: boolean) =>
  'illustrations/poses/' + (attacking ? 'battle' : 'hero') + '-ember' + (female ? '-female' : '')

export function basePlayerTexture({ character, inventory }: Pick<Snapshot, 'character' | 'inventory'>, attacking: boolean) {
  const id = character?.classId ?? 'warden'
  if (id === 'warden' && inventory.equipment.weapon?.[0]?.id === 'cinder-blade') return emberBlade(attacking, character?.gender === 'female')
  const art = classArtId(id, character?.gender)
  return attacking ? actionArt(art) : classArt(art)
}

export function playerTexture(snapshot: Snapshot, attacking: boolean) {
  return snapshot.form ? formArt(snapshot.form.id) : basePlayerTexture(snapshot, attacking)
}

/** 所有要載入的美術路徑（同時是紋理鍵），由資料表攤平、去重。 */
export const artPaths: readonly string[] = [
  ...new Set([
    ...Object.values(terrainArt).flat(),
    ...terrainMaterials,
    ...Object.keys(classes).flatMap(id => [classArtId(id, 'male'), classArtId(id, 'female')])
      .flatMap(art => [classArt(art), actionArt(art)]),
    ...Object.values(npcArt),
    ...Array.from(npcIds, id => `illustrations/npcs/${id}`),
    ...Object.keys(companionKinds).map(companionArt),
    ...[false, true].flatMap(female => [emberBlade(false, female), emberBlade(true, female)]),
    ...Object.keys(forms).map(formArt),
    ...Object.keys(monsterArt).map(monsterTexture),
    ...Object.values(itemArt),
    goldArt,
    hitArt, hellfireArt, ...enemyElements.map(enemyArt),
    'illustrations/effects/arrow', 'illustrations/effects/bolt', 'illustrations/effects/recall',
    ...['transform','revert','teleport','level-up','revive','absorb','counter','monster-cast','monster-burst',
      'summon','dismiss','heal','mana','enhance','shatter','boss-fall','slash-steel','slash-knell'].map(id => 'illustrations/effects/' + id),
    ...Object.keys(skillArt).map(id => 'illustrations/casts/' + id),
    ...Object.values(skillArt),
  ]),
]

/** 美術檔的網址；DOM 視窗的圖示也用它。 */
export const artUrl = (path: string) => `${import.meta.env.BASE_URL}${path.startsWith('terrain/') ? 'detail/' : path.startsWith('illustrations/') ? '' : 'art/'}${path}.png`

/** 場景和動作預載共用紋理鍵；只替換圖片來源，保留 DOM 的原圖網址。 */
export function textureUrl(key: string) {
  if (/^(items|skills|illustrations\/(effects|casts))\//.test(key)) {
    return import.meta.env.BASE_URL + 'detail/' + key.replace(/^illustrations\//, '') + '.png'
  }
  return artUrl(key)
}

/** 只在高解析版本失敗時回退一次；原圖也失敗時提示玩家重新載入。 */
export function fallbackTextureUrl(url: string) {
  const base = import.meta.env.BASE_URL
  const detail = base + 'detail/'
  if (!url.startsWith(detail)) return
  const path = url.slice(detail.length)
  return base + (/^(terrain|items|skills)\//.test(path) ? 'art/' : 'illustrations/') + path
}

/** 場景的 preload 呼叫：把所有美術排進載入佇列；場景的 create 要等它們全載完才會執行。 */
export function loadArt(scene: Phaser.Scene, image: (key: string, url: string) => void = scene.load.image.bind(scene.load)) {
  for (const path of artPaths) image(path, textureUrl(path))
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
