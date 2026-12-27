import type { ClassDef } from '../data/classes'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import type { BotStrategy } from '../data/balance-strategies'
import type { QuestDef } from '../data/quests'
import type { TrainingZone } from '../data/zones'
import { growthRules, mapAttributes, type Attributes, type DerivedStats } from './character'
import type { Command, Snapshot } from './game'
import type { ItemInfo } from './items'
import { portalAt, tileOf, type Portal } from './map'
import { Pathfinder } from './pathfinding'
import { chebyshev } from './sight'
import { zoneMonsters } from './zones'
import { mapOf, type MapId, type World } from './world'

/** 平衡模擬腳本的純函式輔助（與 balance-bot.ts 同屬非遊戲規則，不計覆蓋率）。 */

/** 進場夾具與整程共用輪替。重播已配的點數，讓跳過滿值屬性後的下一點也能接續。 */
export function pointPlan(classDef: ClassDef, strategy: BotStrategy, points: number) {
  const rotation = strategy.pointRotation
  let cursor = 0
  function next(current: Attributes) {
    for (let tried = 0; tried < rotation.length; tried += 1) {
      const key = rotation[cursor++ % rotation.length]
      if (current[key] < growthRules.attributeHardCap) return key
    }
    return undefined
  }
  const attributes = { ...mapAttributes(key => classDef.attributes[key] + strategy.creation[key]) }
  let unspentPoints = points
  while (unspentPoints > 0) {
    const key = next(attributes)
    if (!key) break
    attributes[key] += 1
    unspentPoints -= 1
  }
  return { attributes, unspentPoints, next }
}

export type Tile = { readonly x: number; readonly y: number }
export const distance = (a: Tile, b: Tile) => Math.hypot(a.x - b.x, a.y - b.y)

/** 裝備好壞的粗略分數：典型玩家看攻擊、魔法傷害與防禦，命中與迴避算一點。 */
export const gearScore = (item: { readonly bonuses?: ItemInfo['bonuses'] } | null) =>
  item ? (item.bonuses?.weaponAttack ?? 0) + (item.bonuses?.magicDamage ?? 0) + (item.bonuses?.defense ?? 0) + ((item.bonuses?.weaponHit ?? 0) + (item.bonuses?.dodge ?? 0)) / 4 : 0

/** 職業穿得了、策略也肯用這件裝備（武器類型與防具材質都在清單裡）；典型玩家不買穿不了的東西。 */
export const usableBy = (classDef: ClassDef, strategy: BotStrategy, item: Pick<ItemInfo, 'weaponType' | 'armorMaterial'>) =>
  (item.weaponType === undefined || (classDef.weaponTypes.includes(item.weaponType) && strategy.weaponTypes.includes(item.weaponType))) &&
  (item.armorMaterial === undefined || classDef.armorMaterials.includes(item.armorMaterial))

/** 典型玩家不去碰打不動的怪：策略指定的輸出（近戰、遠程或主力法術，物理要扣防禦）要在 KILL_WITHIN_MS 內打倒它。 */
export const KILL_WITHIN_MS = 40_000
export const canKill = (monster: { readonly kind: string; readonly hp: number }, damageRule: BotStrategy['damage'], derived: DerivedStats) => {
  const kind = monsterKinds[monster.kind]
  if (kind === undefined) return false
  const { stat, bonus = 0, ignoresDefense } = damageRule
  const damage = derived[stat] + bonus - (ignoresDefense ? 0 : kind.defense)
  return monster.hp / Math.max(1, damage) <= KILL_WITHIN_MS / 1000
}

/** 等級任務的目標在這一區：擊殺型看目標怪物是不是這區的一般怪，收集型看任務道具是不是這區一般怪的掉寶。 */
export const questTargetsZone = (quest: QuestDef, zone: Pick<TrainingZone, 'shallow' | 'deep'>) => {
  const { objective } = quest
  const kinds = zoneMonsters(zone)
  return objective.kind === 'kill' ? kinds.includes(objective.monster) : kinds.some(kind => monsterKinds[kind]?.loot?.entries.some(entry => entry.itemId === objective.itemId))
}

/** 切換點離獨立場景入口超過這麼多格就是後門；兩格寬的門與門旁的落腳點都在範圍內。 */
const FRONT_DOOR_RADIUS = 2

const frontOnlyWorlds = new WeakMap<World, World>()

/**
 * 拿掉地監後門的世界：平衡機器人不走貫通的地監（玩家的引路照走，所以不在 findRoute 裡）。
 * 後門是戶外或據點與獨立場景之間、離場景入口遠的切換點，進出都算；看切換點本身而不看從哪張圖來，同一座地監的兩口可能都接野外。
 */
export function withoutBackDoors(world: World): World {
  const cached = frontOnlyWorlds.get(world)
  if (cached) return cached
  const outside = (id: MapId) => Boolean(world.outdoors?.[id] || mapOf(world, id).settlement)
  const isBackDoor = (from: MapId, portal: Portal) => {
    if (outside(from) === outside(portal.to)) return false
    const [scene, door] = outside(from) ? [portal.to, portal.arrival] : [from, portal.at]
    const { entrance } = mapOf(world, scene)
    return entrance !== undefined && chebyshev(door, entrance) > FRONT_DOOR_RADIUS
  }
  const maps = Object.fromEntries(Object.entries(world.maps).map(([id, map]) => [id, { ...map, portals: map.portals.filter(portal => !isBackDoor(id, portal)) }]))
  const filtered = { ...world, maps }
  frontOnlyWorlds.set(world, filtered)
  return filtered
}

/** 該種類怪物所在的地圖。 */
export function mapOfKind(world: World, kind: string): string {
  const found = Object.entries(world.maps).find(([, map]) => [...map.monsterSpawns, ...map.bossSpawns].some(spawn => spawn.kind === kind))
  if (!found) throw new Error('沒有地圖生成 ' + kind)
  return found[0]
}

export const restoreOf = (itemId: string) => {
  const use = items[itemId]?.use
  return use?.kind === 'restore' ? use : null
}

/** 食物恢復的飽食度；不是食物為 0。 */
export const foodSatiety = (itemId: string): number => {
  const use = items[itemId]?.use
  return use?.kind === 'eat' ? use.satiety : 0
}

/** 背包裡的食物份數。 */
export const foodCount = (snap: Snapshot): number => snap.inventory.pack.filter(entry => foodSatiety(entry.item.id) > 0).reduce((sum, entry) => sum + entry.quantity, 0)

/** 背包裡恢復量最小的食物（不浪費大份的）；沒有就是 null。 */
export function smallestFood(snap: Snapshot): string | null {
  const foods = snap.inventory.pack.filter(entry => foodSatiety(entry.item.id) > 0)
  return [...foods].sort((a, b) => foodSatiety(a.item.id) - foodSatiety(b.item.id))[0]?.item.id ?? null
}

export type PotionKind = 'hp' | 'mp'
export const restores = (itemId: string, kind: PotionKind) => restoreOf(itemId)?.[kind] ?? 0

/** 背包裡回復量最大的藥水（沒有就是 null）。 */
export function bestPotion(snap: Snapshot, kind: PotionKind): string | null {
  const potions = snap.inventory.pack.filter(entry => restores(entry.item.id, kind) > 0)
  const best = [...potions].sort((a, b) => restores(b.item.id, kind) - restores(a.item.id, kind))[0]
  return best?.item.id ?? null
}

export const potionCount = (snap: Snapshot, kind: PotionKind) => snap.inventory.pack.filter(entry => restores(entry.item.id, kind) > 0).reduce((sum, entry) => sum + entry.quantity, 0)

/** 背包裡某道具的數量（不分強化階）。 */
export const packCount = (snap: Snapshot, itemId: string) => snap.inventory.pack.filter(entry => entry.item.id === itemId).reduce((sum, entry) => sum + entry.quantity, 0)

/** 彈藥欄加背包裡的箭矢支數。 */
export function arrowCount(snap: Snapshot, strategy: BotStrategy): number {
  const itemId = strategy.ammo?.itemId
  const held = snap.inventory.ammo
  return (held && held.item.id === itemId ? held.quantity : 0) + packCount(snap, itemId ?? '')
}

/** 已低於職業喝藥門檻。首領戰不因預警提早撤退，沒鎖定目標時也不預先喝藥。 */
export function lowHpResponse(hpRatio: number, state: { boss: boolean; targeted: boolean; exposed: boolean; hasPotion: boolean }) {
  const danger = !state.boss && state.exposed
  if (!state.targeted && !danger) return null
  if (state.hasPotion) return 'drink'
  return hpRatio < 0.25 || danger ? 'escape' : null
}

/** 直追首領會踩進其他場景時，先沿引路接近，避免從礦坑回來又踩進同一個入口。 */
export function bossCommand(world: World, snap: Snapshot, lord: Snapshot['monsters'][number]): Command {
  const map = mapOf(world, snap.mapId)
  const to = tileOf(lord)
  if (!world.overland && new Pathfinder(map).findNearest(tileOf(snap.player), to).slice(0, -1).some(tile => portalAt(map, tile))) {
    return { type: 'move', to, guided: true }
  }
  return { type: 'attack', monsterId: lord.id }
}
