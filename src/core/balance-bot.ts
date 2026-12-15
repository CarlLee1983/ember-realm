import { balanceStrategies, type SkillRule } from '../data/balance-strategies'
import { classes } from '../data/classes'
import { enhancementData } from '../data/enhancement'
import { ammoSlotId, equipmentSlots, weaponSlotId } from '../data/equipment'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { skills } from '../data/skills'
import { weaponTypes } from '../data/weapons'
import { world } from '../data/world'
import { firstZone, trainingZones, type TrainingZone } from '../data/zones'
import { canKill, distance, gearScore, mapOfKind, nextPortal, restoreOf, usableBy, type Tile } from './balance-bot-support'
import { createGame, type Game, type Snapshot } from './game'
import type { ItemInfo } from './items'
import { mulberry32 } from './random'
import type { Rates } from './rates'
import { targetGearOf } from './target-gear'

/**
 * 平衡模擬用的「典型玩家」：只透過核心入口（dispatch、advance、snapshot、drainEvents）玩，
 * 依等級選練功區、點最近的怪、血低喝藥、脫戰後休息、背包重了回城賣貨補給、換上更好的裝備。
 * 時間成本（走路、休息、往返城鎮）都由核心照實算，不另外估。
 * 流程只有一套，職業的差異（配點、出手優先序、補給、休息門檻）在 src/data/balance-strategies.ts 以職業 id 為鍵。
 * 每個練功區量兩項時間（見 src/data/zones.ts）：練過等級段、刷到目標裝備，起點都是第一次選這一區的怪來打。
 * 「刷到目標裝備」＝典型玩家管的每個欄位（武器、身體）都撿到一件它的職業與策略用得了的目標裝備（目標裝備由掉寶表推導，見 target-gear.ts）；
 * 完整的必要欄位與強化、首領指標由後續切片接手。
 */

/** 每隔多久做一次決策（遊戲毫秒）；戰鬥與走路由核心自己推進。 */
const DECISION_MS = 250

/** 血低到這個比例，沒藥時改用回城卷軸逃命。 */
const ESCAPE_HP = 0.25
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
  /** 各技能 id 出手成功的次數（職業策略的出手優先序有沒有真的派上用場）。 */
  readonly skillsUsed: Readonly<Record<string, number>>
}

export interface BotOptions {
  /** 典型玩家的職業 id；策略取自 balanceStrategies。 */
  readonly classId: string
  readonly rates: Rates
  readonly seed: number
  /** 超過這個遊戲時間還沒量完就放棄。 */
  readonly limitMs: number
  /** 給了就練到這個等級為止（職業「能跑」的檢查）；沒給就量完每一區的兩項時間。 */
  readonly untilLevel?: number
}

/** 各練功區的目標裝備（由掉寶表推導）；典型玩家只看武器與身體欄位用得了的那幾件。 */
const zoneTargets: Readonly<Record<string, readonly string[]>> = Object.fromEntries(trainingZones.map(zone => [zone.id, targetGearOf(zone, trainingZones, monsterKinds, items)]))

export function runBalanceBot({ classId, rates, seed, limitMs, untilLevel }: BotOptions): BotRun {
  const game: Game = createGame({ world, random: mulberry32(seed), monsterKinds, items, skills, classes, weaponTypes, equipmentSlots, enhancement: enhancementData })
  const classDef = game.classes[classId]
  const strategy = balanceStrategies[classId]
  if (!classDef || !strategy) throw new Error('職業資料或策略表沒有典型玩家的職業：' + classId)
  /** 這個欄位目前穿的裝備；沒穿為 null。 */
  const wornIn = (snap: Snapshot, slot: string) => snap.inventory.equipment[slot]?.[0] ?? null
  /** 典型玩家只管武器與身體防具兩個欄位；其餘欄位的裝備它不撿、不買，也不穿。 */
  const gearSlots = [weaponSlotId, 'body']
  const usable = (item: Pick<ItemInfo, 'weaponType' | 'armorMaterial'>) => usableBy(classDef, strategy, item)
  /** 值得考慮的裝備：在典型玩家管的欄位、職業與策略都用得了；回傳該穿的欄位 id，否則 null。 */
  const gearSlotOf = (item: ItemInfo) => (item.slot !== undefined && gearSlots.includes(item.slot) && usable(item) ? item.slot : null)
  game.dispatch({ type: 'create-character', classId, name: '艾倫', points: strategy.creation })
  game.dispatch({ type: 'set-rates', ...rates })
  game.drainEvents()

  const reachedMs: number[] = [0, 0]
  const killsByKind: Record<string, number> = {}
  const skillsUsed: Record<string, number> = {}
  let kills = 0
  let deaths = 0
  let townTrips = 0
  let potionsUsed = 0
  let now = 0
  let level = 1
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

  /** 這一區在這個欄位上、這個職業與策略用得了的目標裝備。 */
  const usableTargets = (zone: TrainingZone, slot: string) => (zoneTargets[zone.id] ?? []).filter(id => items[id]?.slot === slot && usable(items[id] ?? {}))
  /** 這一區的這個欄位已經撿到一件用得了的目標裝備；沒有用得了的目標（內容測試保證不會發生）視為完成。 */
  const slotCovered = (zone: TrainingZone, slot: string) => {
    const candidates = usableTargets(zone, slot)
    return candidates.length === 0 || candidates.some(id => gearFound.has(id))
  }
  const gearDone = (zone: TrainingZone) => gearSlots.every(slot => slotCovered(zone, slot))
  const zoneOfTarget = new Map(trainingZones.flatMap(zone => (zoneTargets[zone.id] ?? []).map(id => [id, zone] as const)))
  /** 這件目標裝備所屬區的欄位還沒補上，值得撿；補上了就不再撿（避免背包塞滿重裝）。 */
  const targetNeeded = (itemId: string) => {
    const zone = zoneOfTarget.get(itemId)
    const slot = items[itemId]?.slot
    return zone !== undefined && slot !== undefined && !slotCovered(zone, slot)
  }

  /**
   * 現在要練的區：等級到了下緣，而且前一區的目標裝備（典型玩家管的欄位、職業與策略用得了的）已到手（沒到手的玩家留在前一區刷到手為止，典型玩家「先換裝再深入」的習慣）。
   * 順便記下這一區是什麼時候開始打的。
   */
  function huntZone(playerLevel: number): TrainingZone {
    const gearReady = (zone: TrainingZone | undefined) => zone === undefined || gearDone(zone)
    const open = trainingZones.filter((zone, index) => zone.levels.from <= playerLevel && gearReady(trainingZones[index - 1]))
    const zone = open.at(-1) ?? firstZone
    zoneEnteredMs[zone.id] ??= now
    return zone
  }

  type PotionKind = 'hp' | 'mp'
  const restores = (itemId: string, kind: PotionKind) => restoreOf(itemId)?.[kind] ?? 0
  /** 背包裡回復量最大的藥水（沒有就是 null）。 */
  function bestPotion(snap: Snapshot, kind: PotionKind): string | null {
    const potions = snap.inventory.pack.filter(entry => restores(entry.item.id, kind) > 0)
    const best = [...potions].sort((a, b) => restores(b.item.id, kind) - restores(a.item.id, kind))[0]
    return best?.item.id ?? null
  }

  const potionCount = (snap: Snapshot, kind: PotionKind) => snap.inventory.pack.filter(entry => restores(entry.item.id, kind) > 0).reduce((sum, entry) => sum + entry.quantity, 0)
  const hasScroll = (snap: Snapshot) => snap.inventory.pack.some(entry => items[entry.item.id]?.use?.kind === 'return-to-town')
  /** 彈藥欄加背包裡的箭矢支數。 */
  const arrowCount = (snap: Snapshot) => {
    const itemId = strategy.ammo?.itemId
    const held = snap.inventory.ammo
    return (held && held.item.id === itemId ? held.quantity : 0) + snap.inventory.pack.filter(entry => entry.item.id === itemId).reduce((sum, entry) => sum + entry.quantity, 0)
  }

  function equipBetter(snap: Snapshot) {
    for (const { item } of snap.inventory.pack) {
      const slot = gearSlotOf(item)
      if (slot !== null && gearScore(item) > gearScore(wornIn(snap, slot))) send({ type: 'equip', itemId: item.id, slot, enhancement: item.enhancement })
    }
  }

  /** 出手優先序的這一項現在該不該試（條件都成立；能不能放由核心判定）。 */
  function ruleApplies(rule: SkillRule, snap: Snapshot, monsterMaxHp: number, hpRatio: number): boolean {
    return (
      (rule.targetMaxHpAtLeast === undefined || monsterMaxHp >= rule.targetMaxHpAtLeast) &&
      (rule.hpBelow === undefined || hpRatio < rule.hpBelow) &&
      (rule.unlessBuffed === undefined || !snap.buffs.some(buff => buff.skillId === rule.skillId)) &&
      (rule.unlessStatus === undefined || !snap.statuses.some(status => status.kind === rule.unlessStatus))
    )
  }

  function fight(snap: Snapshot) {
    const c = snap.character
    if (!c) return
    const monster = snap.monsters.find(other => other.id === snap.player.target)
    const hpRatio = c.hp / c.derived.hpMax
    if (hpRatio < strategy.drinkBelow.hp) {
      const potion = bestPotion(snap, 'hp')
      if (potion) send({ type: 'use-item', itemId: potion })
      else if (hpRatio < ESCAPE_HP && hasScroll(snap)) send({ type: 'return-to-town' })
    }
    if (strategy.drinkBelow.mp !== undefined && c.mp / c.derived.mpMax < strategy.drinkBelow.mp) {
      const potion = bestPotion(snap, 'mp')
      if (potion) send({ type: 'use-item', itemId: potion })
    }
    if (!monster) return
    for (const rule of strategy.skillRules) {
      if (!ruleApplies(rule, snap, monster.maxHp, hpRatio)) continue
      const slot = snap.hotbar.findIndex(entry => entry?.kind === 'skill' && entry.skill.id === rule.skillId)
      if (slot >= 0) send({ type: 'use-hotbar', slot })
    }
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
      if (item.kind === 'misc' || item.kind === 'weapon' || item.kind === 'armor') send({ type: 'sell', itemId: item.id, quantity, enhancement: item.enhancement })
    }
    const merchant = game.snapshot().npcs.find(npc => npc.role === 'merchant')
    const stock = merchant?.stock ?? []
    const goldNow = () => game.snapshot().inventory.gold
    const buy = (itemId: string, quantity: number) => send({ type: 'buy', itemId, quantity })
    const scroll = stock.find(entry => items[entry.item.id]?.use?.kind === 'return-to-town')
    if (scroll && !hasScroll(game.snapshot()) && goldNow() >= scroll.price) buy(scroll.item.id, 1)
    // 先備一半的藥水與箭矢，再看有沒有買得起的裝備，剩下的錢補滿藥水。
    const topUpPotions = (kind: PotionKind, target: number) => {
      const potionStock = stock.filter(entry => restores(entry.item.id, kind) > 0).sort((a, b) => b.price - a.price)
      for (const entry of potionStock) {
        const missing = target - potionCount(game.snapshot(), kind)
        const affordable = Math.min(missing, Math.floor(goldNow() / entry.price))
        if (affordable > 0) buy(entry.item.id, affordable)
        if (potionCount(game.snapshot(), kind) >= target) break
      }
    }
    const topUpAmmo = () => {
      const ammo = strategy.ammo
      const entry = ammo && stock.find(candidate => candidate.item.id === ammo.itemId)
      if (!ammo || !entry) return
      const quantity = Math.min(ammo.target - arrowCount(game.snapshot()), Math.floor(goldNow() / entry.price))
      if (quantity > 0 && buy(ammo.itemId, quantity)) send({ type: 'equip', itemId: ammo.itemId, slot: ammoSlotId })
    }
    topUpPotions('hp', strategy.potions.hp / 2)
    topUpPotions('mp', strategy.potions.mp / 2)
    topUpAmmo()
    for (const slot of gearSlots) {
      const worn = gearScore(wornIn(game.snapshot(), slot))
      const upgrade = stock
        .filter(entry => gearSlotOf(entry.item) === slot && gearScore(entry.item) > worn && entry.price <= goldNow())
        .sort((a, b) => gearScore(b.item) - gearScore(a.item))[0]
      if (upgrade && send({ type: 'buy', itemId: upgrade.item.id })) send({ type: 'equip', itemId: upgrade.item.id, slot })
    }
    topUpPotions('hp', strategy.potions.hp)
    topUpPotions('mp', strategy.potions.mp)
    learnAffordableBooks(stock, goldNow)
    const leftover = game.snapshot()
    for (const { item, quantity } of leftover.inventory.pack) if (item.kind === 'weapon' || item.kind === 'armor') send({ type: 'sell', itemId: item.id, quantity, enhancement: item.enhancement })
    bagFull = false
    refused.clear()
  }

  /** 休息夠了：HP 回到門檻，有看 MP 的職業 MP 也要回到門檻。 */
  const rested = (hpRatio: number, mpRatio: number) => hpRatio >= strategy.rest.hpUntil && (strategy.rest.mpUntil === undefined || mpRatio >= strategy.rest.mpUntil)
  const needsRest = (hpRatio: number, mpRatio: number) => hpRatio < strategy.rest.hpBelow || (strategy.rest.mpBelow !== undefined && mpRatio < strategy.rest.mpBelow)

  function act() {
    const snap = game.snapshot()
    const c = snap.character
    if (!c) return
    for (const monster of snap.monsters) kindOf.set(snap.mapId + ':' + monster.id, monster.kind)
    if (c.unspentPoints > 0) {
      send({ type: 'allocate-points', points: { [strategy.pointRotation[pointsSpent % strategy.pointRotation.length] ?? 'str']: 1 } })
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
    const mpRatio = c.mp / c.derived.mpMax
    if (snap.mapId === world.town) {
      if (!shopped) {
        const merchant = snap.npcs.find(npc => npc.role === 'merchant')
        if (merchant?.inReach) {
          shop(snap)
          shopped = true
        } else if (snap.player.interactTarget === null) send({ type: 'interact', npcId: 'merchant' })
        return
      }
      if (!rested(hpRatio, mpRatio) && snap.inventory.load === 'normal') return
      if (snap.player.destination === null) send({ type: 'move', to: nextPortal(snap.mapId, mapOfKind(huntZone(c.level).monsters[0] ?? '')) })
      return
    }
    equipBetter(snap)
    if (snap.player.pickupTarget !== null) return
    const hpStocked = potionCount(snap, 'hp') >= strategy.potions.hp
    const mpStocked = potionCount(snap, 'mp') >= strategy.potions.mp
    const wanted = (ground: (typeof snap.groundItems)[number]) => {
      if (ground.loot.kind === 'gold') return true
      const item = items[ground.loot.itemId]
      if (item?.kind === 'consumable') return (!hpStocked && restores(ground.loot.itemId, 'hp') > 0) || (!mpStocked && restores(ground.loot.itemId, 'mp') > 0)
      if (item?.kind === 'weapon' || item?.kind === 'armor') return usable(item) && (item.minLevel ?? 0) <= c.level && (gearScore(item) > gearScore(wornIn(snap, item.slot ?? '')) || targetNeeded(ground.loot.itemId))
      return false
    }
    const loot = nearest(snap.groundItems.filter(item => !refused.has(item.id) && wanted(item) && distance(item, here) <= PICKUP_RADIUS))
    if (loot) {
      send({ type: 'pick-up', groundItemId: loot.id })
      return
    }
    if (resting && rested(hpRatio, mpRatio)) resting = false
    if (!resting && needsRest(hpRatio, mpRatio)) resting = true
    const junkWeight = snap.inventory.pack.filter(entry => entry.item.kind !== 'consumable' && entry.item.kind !== 'ammo').reduce((sum, entry) => sum + entry.item.weight * entry.quantity, 0)
    const ammo = strategy.ammo
    const arrowPrice = ammo ? (items[ammo.itemId]?.price ?? 0) : 0
    const outOfArrows = ammo !== undefined && arrowCount(snap) < ammo.lowAt && snap.inventory.gold >= arrowPrice * ammo.lowAt
    const needTown = (snap.inventory.load !== 'normal' && junkWeight > 0) || bagFull || junkWeight / snap.inventory.capacity >= BAG_TRIP_AT || (potionCount(snap, 'hp') === 0 && snap.inventory.gold >= 90) || outOfArrows
    if (needTown) {
      if (snap.player.destination === null) send({ type: 'move', to: nextPortal(snap.mapId, world.town) })
      return
    }
    // 負重超過一半（heavy）時自然回復停止，休息永遠等不到補血，所以只在負重正常時休息。
    if (resting && snap.inventory.load === 'normal') return
    const zone = huntZone(c.level)
    const targetMap = mapOfKind(zone.monsters[0] ?? '')
    if (snap.mapId !== targetMap) {
      if (snap.player.destination === null) send({ type: 'move', to: nextPortal(snap.mapId, targetMap) })
      return
    }
    const prey = nearest(snap.monsters.filter(monster => monster.mode === 'idle' && zone.monsters.includes(monster.kind) && canKill(monster, strategy, c.derived)))
    if (prey) send({ type: 'attack', monsterId: prey.id })
  }

  const measured = () => trainingZones.every(zone => zoneLevelMs[zone.id] !== undefined && zoneGearMs[zone.id] !== undefined)
  const finished = () => (untilLevel === undefined ? measured() : level >= untilLevel)

  /** 記下撿到的目標裝備；這一區典型玩家管的欄位都湊齊了就記下時間。 */
  function noteTargetGear(itemId: string) {
    for (const zone of trainingZones) {
      if (!(zoneTargets[zone.id] ?? []).includes(itemId) || zoneEnteredMs[zone.id] === undefined) continue
      gearFound.add(itemId)
      if (gearDone(zone)) zoneGearMs[zone.id] ??= now - (zoneEnteredMs[zone.id] ?? now)
    }
  }

  function noteLevel(zone: TrainingZone, newLevel: number) {
    const entered = zoneEnteredMs[zone.id]
    if (newLevel >= zone.levels.to && entered !== undefined) zoneLevelMs[zone.id] ??= now - entered
  }

  while (now < limitMs && !finished()) {
    act()
    game.advance(DECISION_MS)
    now += DECISION_MS
    for (const event of game.drainEvents()) {
      if (event.type === 'level-up') {
        level = event.newLevel
        reachedMs[event.newLevel] = now
        for (const zone of trainingZones) noteLevel(zone, event.newLevel)
      } else if (event.type === 'picked-up' && event.loot.kind === 'item') noteTargetGear(event.loot.itemId)
      else if (event.type === 'killed') {
        kills += 1
        const kind = kindOf.get(currentMap + ':' + event.monsterId) ?? '?'
        killsByKind[kind] = (killsByKind[kind] ?? 0) + 1
      } else if (event.type === 'skill-used') skillsUsed[event.skillId] = (skillsUsed[event.skillId] ?? 0) + 1
      else if (event.type === 'player-died') deaths += 1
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
  return { reachedMs, zones, kills, deaths, townTrips, potionsUsed, killsByKind, skillsUsed }
}
