import { classes, type ClassDef } from '../data/classes'
import { equipmentSlots, weaponSlotId } from '../data/equipment'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { skills } from '../data/skills'
import { weaponTypes } from '../data/weapons'
import { world } from '../data/world'
import { firstZone, trainingZones, type TrainingZone } from '../data/zones'
import type { AttributeKey } from './character'
import { createGame, type Game, type Snapshot } from './game'
import type { ItemInfo } from './items'
import { mulberry32 } from './random'
import type { Rates } from './rates'

/**
 * 平衡模擬用的「典型玩家」：只透過核心入口（dispatch、advance、snapshot、drainEvents）玩，
 * 依等級選練功區、點最近的怪、血低喝藥、脫戰後休息、背包重了回城賣貨補給、換上更好的裝備。
 * 時間成本（走路、休息、往返城鎮）都由核心照實算，不另外估。
 * 每個練功區量兩項時間（見 src/data/zones.ts）：練過等級段、刷到目標裝備，起點都是第一次選這一區的怪來打。
 */

/** 每隔多久做一次決策（遊戲毫秒）；戰鬥與走路由核心自己推進。 */
const DECISION_MS = 250

/** 典型玩家玩守爐衛（其他職業的策略在後續切片）：建角配點湊成力 13、敏 10、體 12、智 8、精 9，之後升級點數輪替分配。 */
const botClassId = 'warden'
const creationPoints = { str: 3, dex: 2, con: 2, int: 2, spi: 3 } as const
const pointRotation: readonly AttributeKey[] = ['str', 'con', 'str', 'dex']

const HP_POTION_TARGET = 4
const LOW_HP = 0.4
const REST_BELOW = 0.65
const RESTED_AT = 0.95
const BAG_TRIP_AT = 0.4
const PICKUP_RADIUS = 10

/** 一個練功區的兩項量測（遊戲毫秒，起點是第一次打這一區的怪）；null 表示到時限還沒完成。 */
export interface ZoneTimes {
  readonly zone: string
  /** 升到這一區上界等級。 */
  readonly levelSegmentMs: number | null
  /** 目標裝備都到手（撿起）。 */
  readonly targetGearMs: number | null
}

export interface BotRun {
  /** 到達各等級的遊戲毫秒；索引是等級，1 級為 0。 */
  readonly reachedMs: readonly number[]
  readonly zones: readonly ZoneTimes[]
  readonly kills: number
  readonly deaths: number
  readonly townTrips: number
  readonly potionsUsed: number
  readonly killsByKind: Readonly<Record<string, number>>
}

export interface BotOptions {
  readonly rates: Rates
  readonly seed: number
  /** 超過這個遊戲時間還沒量完每一區就放棄。 */
  readonly limitMs: number
}

type Tile = { readonly x: number; readonly y: number }
const distance = (a: Tile, b: Tile) => Math.hypot(a.x - b.x, a.y - b.y)

/** 裝備好壞的粗略分數：典型玩家看攻擊與防禦，命中與迴避算一點。 */
const gearScore = (item: { readonly bonuses?: ItemInfo['bonuses'] } | null) => (item ? (item.bonuses?.weaponAttack ?? 0) + (item.bonuses?.defense ?? 0) + ((item.bonuses?.weaponHit ?? 0) + (item.bonuses?.dodge ?? 0)) / 4 : 0)

/** 典型玩家只管武器與身體防具兩個欄位；其餘欄位的裝備它不撿、不買，也不穿。 */
const gearSlots = [weaponSlotId, 'body']

/** 職業能用這件裝備（武器類型與防具材質都在職業的清單裡）；典型玩家不買穿不了的東西。 */
const usableBy = (classDef: ClassDef, item: Pick<ItemInfo, 'weaponType' | 'armorMaterial'>) =>
  (item.weaponType === undefined || classDef.weaponTypes.includes(item.weaponType)) && (item.armorMaterial === undefined || classDef.armorMaterials.includes(item.armorMaterial))

const targetGear = new Set(trainingZones.flatMap(zone => zone.targetGear))

/** 典型玩家不去碰打不動的怪：一般傷害（近戰傷害扣防禦）要在 KILL_WITHIN_MS 內打倒它。 */
const KILL_WITHIN_MS = 40_000
const canKill = (monster: { readonly kind: string; readonly maxHp: number }, meleeDamage: number) => {
  const kind = monsterKinds[monster.kind]
  return kind !== undefined && monster.maxHp / Math.max(1, meleeDamage - kind.defense) <= KILL_WITHIN_MS / 1000
}

/** 該種類怪物所在的地圖。 */
function mapOfKind(kind: string): string {
  const found = Object.entries(world.maps).find(([, map]) => map.monsterSpawns.some(spawn => spawn.kind === kind))
  if (!found) throw new Error('沒有地圖生成 ' + kind)
  return found[0]
}

/** 從 from 往 to 走時下一個要踏的場景切換點（地圖相連成圖，廣度優先找最短）。 */
function nextPortal(from: string, to: string): Tile {
  const queue: { readonly mapId: string; readonly first: Tile | null }[] = [{ mapId: from, first: null }]
  const seen = new Set([from])
  for (const { mapId, first } of queue) {
    if (mapId === to && first) return first
    for (const portal of world.maps[mapId]?.portals ?? []) {
      if (seen.has(portal.to)) continue
      seen.add(portal.to)
      queue.push({ mapId: portal.to, first: first ?? portal.at })
    }
  }
  throw new Error('走不到 ' + to)
}

const restoreOf = (itemId: string) => {
  const use = items[itemId]?.use
  return use?.kind === 'restore' ? use : null
}

export function runBalanceBot({ rates, seed, limitMs }: BotOptions): BotRun {
  const game: Game = createGame({ world, random: mulberry32(seed), monsterKinds, items, skills, classes, weaponTypes, equipmentSlots })
  const classDef = game.classes[botClassId]
  if (!classDef) throw new Error('職業資料沒有典型玩家的職業')
  /** 這個欄位目前穿的裝備；沒穿為 null。 */
  const wornIn = (snap: Snapshot, slot: string) => snap.inventory.equipment[slot]?.[0] ?? null
  /** 值得考慮的裝備：在典型玩家管的欄位、職業穿得了；回傳該穿的欄位 id，否則 null。 */
  const gearSlotOf = (item: ItemInfo) => (item.slot !== undefined && gearSlots.includes(item.slot) && usableBy(classDef, item) ? item.slot : null)
  game.dispatch({ type: 'create-character', classId: botClassId, name: '艾倫', points: creationPoints })
  game.dispatch({ type: 'set-rates', ...rates })
  game.drainEvents()

  const reachedMs: number[] = [0, 0]
  const killsByKind: Record<string, number> = {}
  let kills = 0
  let deaths = 0
  let townTrips = 0
  let potionsUsed = 0
  let now = 0
  let currentMap: string = world.start
  let resting = false
  let shopped = false
  let pointsSpent = 0
  const zoneEnteredMs: Record<string, number> = {}
  const zoneLevelMs: Record<string, number> = {}
  const zoneGearMs: Record<string, number> = {}
  const gearFound = new Set<string>()
  const kindOf = new Map<string, string>()
  const refused = new Set<number>()
  let bagFull = false

  const send = (command: Parameters<Game['dispatch']>[0]) => game.dispatch(command).ok

  /**
   * 現在要練的區：等級到了下緣，而且前一區的目標裝備已到手（沒到手的玩家留在前一區刷到手為止，典型玩家「先換裝再深入」的習慣）。
   * 順便記下這一區是什麼時候開始打的。
   */
  function huntZone(level: number): TrainingZone {
    const open = trainingZones.filter((zone, index) => zone.levels.from <= level && (index === 0 || zoneGearMs[trainingZones[index - 1]?.id ?? ''] !== undefined))
    const zone = open.at(-1) ?? firstZone
    zoneEnteredMs[zone.id] ??= now
    return zone
  }

  /** 背包裡回復量最大的 HP 藥水（沒有就是 null）。 */
  function bestPotion(snap: Snapshot): string | null {
    const potions = snap.inventory.pack.filter(entry => (restoreOf(entry.item.id)?.hp ?? 0) > 0)
    const best = [...potions].sort((a, b) => (restoreOf(b.item.id)?.hp ?? 0) - (restoreOf(a.item.id)?.hp ?? 0))[0]
    return best?.item.id ?? null
  }

  const potionCount = (snap: Snapshot) => snap.inventory.pack.filter(entry => (restoreOf(entry.item.id)?.hp ?? 0) > 0).reduce((sum, entry) => sum + entry.quantity, 0)
  const hasScroll = (snap: Snapshot) => snap.inventory.pack.some(entry => items[entry.item.id]?.use?.kind === 'return-to-town')

  function equipBetter(snap: Snapshot) {
    for (const { item } of snap.inventory.pack) {
      const slot = gearSlotOf(item)
      if (slot !== null && gearScore(item) > gearScore(wornIn(snap, slot))) send({ type: 'equip', itemId: item.id, slot })
    }
  }

  function fight(snap: Snapshot) {
    const c = snap.character
    if (!c) return
    const monster = snap.monsters.find(other => other.id === snap.player.target)
    const hpRatio = c.hp / c.derived.hpMax
    if (hpRatio < LOW_HP) {
      const potion = bestPotion(snap)
      if (potion) send({ type: 'use-item', itemId: potion })
      else if (hpRatio < 0.25 && hasScroll(snap)) send({ type: 'return-to-town' })
    }
    if (!monster) return
    const cast = (skillId: string) => {
      const slot = snap.hotbar.findIndex(entry => entry?.kind === 'skill' && entry.skill.id === skillId)
      if (slot >= 0) send({ type: 'use-hotbar', slot })
    }
    if (monster.maxHp >= 60) cast('flame-strike')
    if (monster.maxHp >= 100 && !snap.buffs.some(buff => buff.skillId === 'battle-fervor')) cast('battle-fervor')
    if (monster.maxHp >= 100 && hpRatio < 0.7 && !snap.buffs.some(buff => buff.skillId === 'ash-ward')) cast('ash-ward')
  }

  /** 典型玩家把用不完的錢花在技能書上：等級夠、商人有賣的技能書買下來學會，放到快捷欄第一個空格。 */
  function learnAffordableBooks(stock: readonly { readonly item: ItemInfo; readonly price: number }[], goldNow: () => number) {
    for (const skill of game.snapshot().classSkills) {
      if (skill.status !== 'learnable') continue
      const entry = stock.find(candidate => {
        const use = items[candidate.item.id]?.use
        return use?.kind === 'learn-skill' && use.skillId === skill.id
      })
      if (!entry || goldNow() < entry.price) continue
      if (!send({ type: 'buy', itemId: entry.item.id }) || !send({ type: 'use-item', itemId: entry.item.id })) continue
      const empty = game.snapshot().hotbar.findIndex(slot => slot === null)
      if (empty >= 0) send({ type: 'set-hotbar', slot: empty, entry: { kind: 'skill', skillId: skill.id } })
    }
  }

  function shop(snap: Snapshot) {
    equipBetter(snap)
    const afterEquip = game.snapshot()
    for (const { item, quantity } of afterEquip.inventory.pack) {
      if (item.kind === 'misc' || item.kind === 'weapon' || item.kind === 'armor') send({ type: 'sell', itemId: item.id, quantity })
    }
    const merchant = game.snapshot().npcs.find(npc => npc.role === 'merchant')
    const stock = merchant?.stock ?? []
    const potionStock = stock.filter(entry => (restoreOf(entry.item.id)?.hp ?? 0) > 0).sort((a, b) => b.price - a.price)
    const goldNow = () => game.snapshot().inventory.gold
    const buy = (itemId: string, quantity: number) => send({ type: 'buy', itemId, quantity })
    const scroll = stock.find(entry => items[entry.item.id]?.use?.kind === 'return-to-town')
    if (scroll && !hasScroll(game.snapshot()) && goldNow() >= scroll.price) buy(scroll.item.id, 1)
    // 先備一半的藥水，再看有沒有買得起的裝備，剩下的錢補滿藥水。
    const topUpPotions = (target: number) => {
      for (const entry of potionStock) {
        const missing = target - potionCount(game.snapshot())
        const affordable = Math.min(missing, Math.floor(goldNow() / entry.price))
        if (affordable > 0) buy(entry.item.id, affordable)
        if (potionCount(game.snapshot()) >= target) break
      }
    }
    topUpPotions(HP_POTION_TARGET / 2)
    for (const slot of gearSlots) {
      const worn = gearScore(wornIn(game.snapshot(), slot))
      const upgrade = stock
        .filter(entry => gearSlotOf(entry.item) === slot && gearScore(entry.item) > worn && entry.price <= goldNow())
        .sort((a, b) => gearScore(b.item) - gearScore(a.item))[0]
      if (upgrade && send({ type: 'buy', itemId: upgrade.item.id })) send({ type: 'equip', itemId: upgrade.item.id, slot })
    }
    topUpPotions(HP_POTION_TARGET)
    learnAffordableBooks(stock, goldNow)
    const leftover = game.snapshot()
    for (const { item, quantity } of leftover.inventory.pack) if (item.kind === 'weapon' || item.kind === 'armor') send({ type: 'sell', itemId: item.id, quantity })
    bagFull = false
    refused.clear()
  }

  function act() {
    const snap = game.snapshot()
    const c = snap.character
    if (!c) return
    for (const monster of snap.monsters) kindOf.set(snap.mapId + ':' + monster.id, monster.kind)
    if (c.unspentPoints > 0) {
      send({ type: 'allocate-points', points: { [pointRotation[pointsSpent % pointRotation.length] ?? 'str']: 1 } })
      pointsSpent += 1
      return
    }
    if (snap.player.target !== null) {
      fight(snap)
      return
    }
    const hostile = snap.monsters.filter(monster => monster.mode === 'aggro')
    const here = { x: snap.player.x, y: snap.player.y }
    const nearest = <T extends Tile>(list: readonly T[]) => [...list].sort((a, b) => distance(a, here) - distance(b, here))[0]
    const attacker = nearest(hostile)
    if (attacker) {
      send({ type: 'attack', monsterId: attacker.id })
      return
    }
    const hpRatio = c.hp / c.derived.hpMax
    if (snap.mapId === world.town) {
      if (!shopped) {
        const merchant = snap.npcs.find(npc => npc.role === 'merchant')
        if (merchant?.inReach) {
          shop(snap)
          shopped = true
        } else if (snap.player.interactTarget === null) send({ type: 'interact', npcId: 'merchant' })
        return
      }
      if (hpRatio < RESTED_AT && snap.inventory.load === 'normal') return
      if (snap.player.destination === null) send({ type: 'move', to: nextPortal(snap.mapId, mapOfKind(huntZone(c.level).kinds[0] ?? '')) })
      return
    }
    equipBetter(snap)
    if (snap.player.pickupTarget !== null) return
    const stocked = potionCount(snap) >= HP_POTION_TARGET
    const wanted = (ground: (typeof snap.groundItems)[number]) => {
      if (ground.loot.kind === 'gold') return true
      const item = items[ground.loot.itemId]
      if (item?.kind === 'consumable') return !stocked && (restoreOf(ground.loot.itemId)?.hp ?? 0) > 0
      if (item?.kind === 'weapon' || item?.kind === 'armor') return usableBy(classDef, item) && (gearScore(item) > gearScore(wornIn(snap, item.slot ?? '')) || targetGear.has(ground.loot.itemId))
      return false
    }
    const loot = nearest(snap.groundItems.filter(item => !refused.has(item.id) && wanted(item) && distance(item, here) <= PICKUP_RADIUS))
    if (loot) {
      send({ type: 'pick-up', groundItemId: loot.id })
      return
    }
    if (resting && hpRatio >= RESTED_AT) resting = false
    if (!resting && hpRatio < REST_BELOW) resting = true
    const junkWeight = snap.inventory.pack.filter(entry => entry.item.kind !== 'consumable').reduce((sum, entry) => sum + entry.item.weight * entry.quantity, 0)
    const needTown = (snap.inventory.load !== 'normal' && junkWeight > 0) || bagFull || junkWeight / snap.inventory.capacity >= BAG_TRIP_AT || (potionCount(snap) === 0 && snap.inventory.gold >= 90)
    if (needTown) {
      if (snap.player.destination === null) send({ type: 'move', to: nextPortal(snap.mapId, world.town) })
      return
    }
    if (resting) return
    const zone = huntZone(c.level)
    const targetMap = mapOfKind(zone.kinds[0] ?? '')
    if (snap.mapId !== targetMap) {
      if (snap.player.destination === null) send({ type: 'move', to: nextPortal(snap.mapId, targetMap) })
      return
    }
    const prey = nearest(snap.monsters.filter(monster => monster.mode === 'idle' && zone.kinds.includes(monster.kind) && canKill(monster, c.derived.meleeDamage)))
    if (prey) send({ type: 'attack', monsterId: prey.id })
  }

  const measured = () => trainingZones.every(zone => zoneLevelMs[zone.id] !== undefined && zoneGearMs[zone.id] !== undefined)

  /** 記下撿到的目標裝備；這一區的目標裝備湊齊了就記下時間。 */
  function noteTargetGear(itemId: string) {
    for (const zone of trainingZones) {
      if (!zone.targetGear.includes(itemId) || zoneEnteredMs[zone.id] === undefined) continue
      gearFound.add(itemId)
      if (zone.targetGear.every(id => gearFound.has(id))) zoneGearMs[zone.id] ??= now - (zoneEnteredMs[zone.id] ?? now)
    }
  }

  function noteLevel(zone: TrainingZone, level: number) {
    const entered = zoneEnteredMs[zone.id]
    if (level >= zone.levels.to && entered !== undefined) zoneLevelMs[zone.id] ??= now - entered
  }

  while (now < limitMs && !measured()) {
    act()
    game.advance(DECISION_MS)
    now += DECISION_MS
    for (const event of game.drainEvents()) {
      if (event.type === 'level-up') {
        reachedMs[event.newLevel] = now
        for (const zone of trainingZones) noteLevel(zone, event.newLevel)
      } else if (event.type === 'picked-up' && event.loot.kind === 'item') noteTargetGear(event.loot.itemId)
      else if (event.type === 'killed') {
        kills += 1
        const kind = kindOf.get(currentMap + ':' + event.monsterId) ?? '?'
        killsByKind[kind] = (killsByKind[kind] ?? 0) + 1
      } else if (event.type === 'player-died') deaths += 1
      else if (event.type === 'item-used' && event.hp > 0) potionsUsed += 1
      else if (event.type === 'pickup-refused') {
        refused.add(event.groundItemId)
        bagFull = true
      } else if (event.type === 'map-changed' && event.mapId === world.town) {
        shopped = false
        townTrips += 1
      }
      if (event.type === 'map-changed') currentMap = event.mapId
    }
  }
  const zones = trainingZones.map(zone => ({ zone: zone.id, levelSegmentMs: zoneLevelMs[zone.id] ?? null, targetGearMs: zoneGearMs[zone.id] ?? null }))
  return { reachedMs, zones, kills, deaths, townTrips, potionsUsed, killsByKind }
}
