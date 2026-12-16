import { balanceStrategies, type SkillRule } from '../data/balance-strategies'
import { classes } from '../data/classes'
import { enhancementData } from '../data/enhancement'
import { equipmentSlots } from '../data/equipment'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { weaponTypes } from '../data/weapons'
import { world } from '../data/world'
import { settlementsOf, zoneMonsters } from './zones'
import { firstZone, trainingZones, type TrainingZone } from '../data/zones'
import { createGearPolicy, targetsOf } from './balance-bot-gear'
import { shopTrip } from './balance-bot-shop'
import { satietyRules } from '../data/satiety'
import { arrowCount, bestPotion, foodCount, foodSatiety, smallestFood, canKill, distance, mapOfKind, nextPortal, packCount, potionCount, restores, type Tile } from './balance-bot-support'
import { createGame, type Game, type Snapshot } from './game'
import { itemInfo } from './items'
import { mulberry32 } from './random'
import type { Rates } from './rates'

/**
 * 平衡模擬用的「典型玩家」：只透過核心入口（dispatch、advance、snapshot、drainEvents）玩，
 * 依等級與必要欄位的目標裝備選練功區、點最近的怪、血低喝藥、脫戰後休息、背包重了回城賣貨補給、換上含強化分數最高的裝備、
 * 補給之外的金幣買普通強化卷軸在安全線以內強化身上裝備（見 balance-bot-shop.ts）。
 * 時間成本（走路、休息、往返城鎮）都由核心照實算，不另外估。
 * 流程只有一套，職業的差異（配點、出手優先序、補給、休息門檻）在 src/data/balance-strategies.ts 以職業 id 為鍵。
 * 每個練功區量兩項時間（見 src/data/zones.ts）：練過等級段、湊齊目標裝備，起點都是第一次選這一區的怪來打。
 * 「湊齊目標裝備」＝每個必要欄位（欄位資料的 required 旗標）都穿上了這一區（或更深一區）的稀有以上目標裝備（職業與策略穿得了的，穿不穿得上由核心的等級檢查決定）；
 * 前進到下一區的條件是等級到了下一區的等級段起點、且目前這一區湊齊了。
 * 給 bosses 時，主流程量完後再量指標二：到各區首領所在地圖反覆挑戰（站在原地等重生、不換地圖），量到該區第一件史詩掉落的時間。
 */

/** 每隔多久做一次決策（遊戲毫秒）；戰鬥與走路由核心自己推進。 */
const DECISION_MS = 250

/** 血低到這個比例，沒藥時改用回城卷軸逃命。 */
const ESCAPE_HP = 0.25
const BAG_TRIP_AT = 0.4
const PICKUP_RADIUS = 10
/** 撿到的普通強化卷軸最多帶這麼多張（強化只到安全線，多的只是占重量）。 */
const SCROLL_CARRY = 6
/** 挑戰首領前備的藥水是平常補給的幾倍（長時間的硬仗要多帶藥）。 */
const BOSS_SUPPLY_FACTOR = 3
/** 補給清單的食物份數、背包最多撿到幾份、低於這個飽食度比例又沒食物就回城。 */
const FOOD_CARRY = 6
const FOOD_RESTOCK_BELOW = 0.5
/** 打首領時，這個距離（格）內還在打自己的別的怪要先清掉。 */
const ADD_RADIUS = 5

/** 一個練功區的兩項量測（遊戲毫秒，起點是第一次打這一區的怪）；null 表示到時限還沒完成。 */
export interface ZoneTimes {
  readonly zone: string
  /** 升到這一區上界等級。 */
  readonly levelSegmentMs: number | null
  /** 必要欄位都穿上這一區的目標裝備。 */
  readonly targetGearMs: number | null
}

/** 指標二：一個練功區的首領挑戰（遊戲毫秒，起點是到達首領所在地圖）；epicMs 為 null 表示到時限還沒掉出史詩。 */
export interface BossTimes {
  readonly zone: string
  readonly epicMs: number | null
  readonly kills: number
  readonly deaths: number
}

export interface BotRun {
  /** 到達各等級的遊戲毫秒；索引是等級，1 級為 0。 */
  readonly reachedMs: readonly number[]
  readonly zones: readonly ZoneTimes[]
  /** 沒有給 bosses 時為空。 */
  readonly bosses: readonly BossTimes[]
  readonly kills: number
  /** 主流程（量兩項時間）裡的死亡次數；首領挑戰裡的死亡在 bosses。 */
  readonly deaths: number
  /** 主流程各練功區裡的死亡次數（區 id 為鍵）。 */
  readonly deathsByZone: Readonly<Record<string, number>>
  /** 回祭司復原經驗的次數與花掉的金幣。 */
  readonly restoredCount: number
  readonly recoverySpent: number
  /** 各練功區在區內打怪賺到的金幣（撿金幣加賣東西）與待在這一區的遊戲毫秒，用來算每分鐘收入。 */
  readonly zoneIncome: Readonly<Record<string, { readonly gold: number; readonly ms: number }>>
  /** 練到各等級當下的聲望；索引是等級。 */
  readonly reputationAtLevel: readonly number[]
  readonly townTrips: number
  /** 第一次走進各據點地圖的遊戲毫秒（地圖 id 為鍵；起點據點為 0）：限時傳送道具期限內要走到第二據點的回歸測試用。 */
  readonly settlementArrivalMs: Readonly<Record<string, number>>
  readonly potionsUsed: number
  /** 強化嘗試成功與毀損的次數（機器人只在安全線以內用普通卷軸強化，毀損不會發生）。 */
  readonly enhanced: number
  readonly destroyed: number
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
  /** 量完兩項時間後，再逐區挑戰首領量指標二。 */
  readonly bosses?: true
  /** 只量練功區表的前幾區（兩項時間與首領都只算這幾區，後面的區不練）：首領史詩的指標跑八區太慢，npm test 只放前三區。 */
  readonly zoneLimit?: number
}

export function runBalanceBot({ classId, rates, seed, limitMs, untilLevel, bosses: challengeBosses, zoneLimit }: BotOptions): BotRun {
  const scoped = trainingZones.slice(0, zoneLimit ?? trainingZones.length)
  const game: Game = createGame({ world, random: mulberry32(seed), monsterKinds, items, skills, classes, weaponTypes, equipmentSlots, enhancement: enhancementData, quests })
  const classDef = game.classes[classId]
  const strategy = balanceStrategies[classId]
  if (!classDef || !strategy) throw new Error('職業資料或策略表沒有典型玩家的職業：' + classId)
  const gear = createGearPolicy(classDef, strategy)
  game.dispatch({ type: 'create-character', classId, name: '艾倫', points: strategy.creation })
  game.dispatch({ type: 'set-rates', ...rates })
  game.drainEvents()

  const reachedMs: number[] = [0, 0]
  const killsByKind: Record<string, number> = {}
  const skillsUsed: Record<string, number> = {}
  let kills = 0
  let deaths = 0
  const deathsByZone: Record<string, number> = {}
  let restoredCount = 0
  let recoverySpent = 0
  const zoneIncome: Record<string, { gold: number; ms: number }> = {}
  const reputationAtLevel: number[] = [0, 0]
  let activeZone = firstZone.id
  const refusedRecords = new Set<number>()
  let townTrips = 0
  const settlementArrivalMs: Record<string, number> = { [world.start]: 0 }
  let potionsUsed = 0
  let enhanced = 0
  let destroyed = 0
  let now = 0
  let level = 1
  let currentMap: string = world.start
  let resting = false
  let shopped = false
  let pointsSpent = 0
  const zoneEnteredMs: Record<string, number> = {}
  const zoneLevelMs: Record<string, number> = {}
  const zoneGearMs: Record<string, number> = {}
  const kindOf = new Map<string, string>()
  const refused = new Set<number>()
  let bagFull = false

  /** 指標二的進度：第幾區的首領（-1 為還在主流程）、到達首領地圖的時間、是否要先回城補給。 */
  let bossIndex = -1
  let bossArrivedMs: number | null = null
  let bossRestock = false
  const bossTimes: { zone: string; epicMs: number | null; kills: number; deaths: number }[] = trainingZones.map(zone => ({ zone: zone.id, epicMs: null, kills: 0, deaths: 0 }))
  const bossZone = () => (bossIndex >= 0 ? trainingZones[bossIndex] : undefined)

  const inSettlement = (mapId: string) => world.maps[mapId]?.settlement !== undefined
  /** 玩家目前位置綁定的據點所在的地圖：補給與休息要走回去的地方。 */
  const homeMapOf = (snap: Snapshot) => settlementsOf(world).find(settlement => settlement.id === snap.boundSettlement)?.mapId ?? world.start
  const send = (command: Parameters<Game['dispatch']>[0]) => game.dispatch(command).ok
  const shopContext = { game, send, strategy, gear }

  /**
   * 現在要練的區：等級到了下緣，而且前一區的必要欄位都穿上了該區的目標裝備（沒穿齊的玩家留在前一區刷到穿齊為止，典型玩家「先換裝再深入」的習慣）。
   * 順便記下這一區是什麼時候開始打的；進區時等級已超過這一區上界，等級段時間記為 0（窗口測試會抓到）。
   */
  function huntZone(snap: Snapshot, playerLevel: number): TrainingZone {
    const open = trainingZones.filter((zone, index) => zone.levels.from <= playerLevel && (index === 0 || gear.zoneDone(index - 1, snap)))
    const zone = open.at(-1) ?? firstZone
    activeZone = zone.id
    if (zoneEnteredMs[zone.id] === undefined) {
      zoneEnteredMs[zone.id] = now
      if (playerLevel >= zone.levels.to) zoneLevelMs[zone.id] = 0
    }
    return zone
  }

  /** 現在要去的地圖：主流程是練功區的地圖，挑戰首領時是首領所在的地圖。 */
  const destinationMap = (snap: Snapshot, playerLevel: number) => {
    const boss = bossZone()
    return boss ? mapOfKind(boss.boss) : (huntZone(snap, playerLevel).maps[0]?.mapId ?? '')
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
      else if (hpRatio < ESCAPE_HP && snap.inventory.pack.some(entry => items[entry.item.id]?.use?.kind === 'return-to-settlement')) send({ type: 'return-to-settlement' })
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

  /** 休息夠了：HP 回到門檻，有看 MP 的職業 MP 也要回到門檻。 */
  const rested = (hpRatio: number, mpRatio: number) => hpRatio >= strategy.rest.hpUntil && (strategy.rest.mpUntil === undefined || mpRatio >= strategy.rest.mpUntil)
  const needsRest = (hpRatio: number, mpRatio: number) => hpRatio < strategy.rest.hpBelow || (strategy.rest.mpBelow !== undefined && mpRatio < strategy.rest.mpBelow)

  /** 撿東西的口袋：金幣、缺的藥水、普通強化卷軸、比身上好（或還穿不上）的必要欄位裝備。 */
  const wantedLoot = (ground: Snapshot['groundItems'][number], snap: Snapshot, hpStocked: boolean, mpStocked: boolean) => {
    if (ground.loot.kind === 'gold') return true
    const item = items[ground.loot.itemId]
    if (item?.kind === 'consumable') {
      const scroll = item.use?.kind === 'enhance' && item.use.blaze !== true && packCount(snap, ground.loot.itemId) < SCROLL_CARRY
      return scroll || (foodSatiety(ground.loot.itemId) > 0 && foodCount(snap) < FOOD_CARRY) || (!hpStocked && restores(ground.loot.itemId, 'hp') > 0) || (!mpStocked && restores(ground.loot.itemId, 'mp') > 0)
    }
    if (item?.kind !== 'weapon' && item?.kind !== 'armor') return false
    const info = itemInfo(items, ground.loot.itemId)
    return info !== null && gear.worthPicking(info, snap)
  }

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
    const food = smallestFood(snap)
    if (food !== null && c.satiety < satietyRules.lowBelow + foodSatiety(food)) send({ type: 'use-item', itemId: food })
    const here = { x: snap.player.x, y: snap.player.y }
    const nearest = <T extends Tile>(list: readonly T[]) => [...list].sort((a, b) => distance(a, here) - distance(b, here))[0]
    const boss = bossZone()
    // 打首領時身邊有別的怪在打自己，先清掉（典型玩家不會背著一群怪打首領）。
    const adds = boss === undefined ? undefined : nearest(snap.monsters.filter(monster => monster.mode === 'aggro' && !monster.tame && monster.kind !== boss.boss && distance(monster, here) <= ADD_RADIUS))
    if (adds !== undefined && snap.player.target !== adds.id) send({ type: 'attack', monsterId: adds.id })
    if (snap.player.target !== null) {
      fight(snap)
      return
    }
    const hostile = snap.monsters.filter(monster => monster.mode === 'aggro' && !monster.tame)
    const attacker = nearest(hostile)
    if (attacker) {
      send({ type: 'attack', monsterId: attacker.id })
      return
    }
    const hpRatio = c.hp / c.derived.hpMax
    const mpRatio = c.mp / c.derived.mpMax
    if (inSettlement(snap.mapId)) {
      if (!shopped) {
        const merchant = snap.npcs.find(npc => npc.role === 'merchant')
        if (merchant?.inReach) {
          shopTrip(shopContext, bossZone() ? BOSS_SUPPLY_FACTOR : 1)
          bagFull = false
          refused.clear()
          bossRestock = false
          shopped = true
        } else if (merchant && snap.player.interactTarget === null) send({ type: 'interact', npcId: merchant.id })
        return
      }
      const record = [...c.recoveryRecords].reverse().find(entry => !refusedRecords.has(entry.id) && entry.price <= snap.inventory.gold)
      const priest = snap.npcs.find(npc => npc.role === 'priest')
      if (record && priest) {
        if (priest.inReach) {
          if (!send({ type: 'restore-experience', recordId: record.id })) refusedRecords.add(record.id)
        } else if (snap.player.interactTarget === null) send({ type: 'interact', npcId: priest.id })
        return
      }
      if (!rested(hpRatio, mpRatio) && snap.inventory.load === 'normal') return
      if (snap.player.destination === null) send({ type: 'move', to: nextPortal(snap.mapId, destinationMap(game.snapshot(), c.level)) })
      return
    }
    gear.equipBetter(send, game.snapshot, snap)
    if (snap.player.pickupTarget !== null) return
    const hpStocked = potionCount(snap, 'hp') >= strategy.potions.hp
    const mpStocked = potionCount(snap, 'mp') >= strategy.potions.mp
    const loot = nearest(snap.groundItems.filter(item => !refused.has(item.id) && wantedLoot(item, snap, hpStocked, mpStocked) && distance(item, here) <= PICKUP_RADIUS))
    if (loot) {
      send({ type: 'pick-up', groundItemId: loot.id })
      return
    }
    if (resting && rested(hpRatio, mpRatio)) resting = false
    if (!resting && needsRest(hpRatio, mpRatio)) resting = true
    const ammo = strategy.ammo
    const arrowPrice = ammo ? (items[ammo.itemId]?.price ?? 0) : 0
    const outOfArrows = ammo !== undefined && arrowCount(snap, strategy) < ammo.lowAt && snap.inventory.gold >= arrowPrice * ammo.lowAt
    const noPotions = potionCount(snap, 'hp') === 0 && snap.inventory.gold >= 90
    const noFood = foodCount(snap) === 0 && c.satiety < c.satietyMax * FOOD_RESTOCK_BELOW && snap.inventory.gold >= 8
    // 下一個要穿的那件不算雜物；核心拒絕過（等級未到）的當雜物，回城賣掉。
    const junkWeight = snap.inventory.pack
      .filter(entry => entry.item.kind !== 'consumable' && entry.item.kind !== 'ammo')
      .reduce((sum, entry) => sum + entry.item.weight * (entry.quantity - (gear.isKeeper(snap, entry.item) ? 1 : 0)), 0)
    // 挑戰首領時不為了背包重量回城，只在補給用完或剛換區時回城。
    const bagTrip = bossZone() === undefined && ((snap.inventory.load !== 'normal' && junkWeight > 0) || snap.inventory.load === 'overloaded' || snap.inventory.load === 'full' || bagFull || junkWeight / snap.inventory.capacity >= BAG_TRIP_AT)
    if (bagTrip || noPotions || noFood || outOfArrows || bossRestock) {
      if (snap.player.destination === null) send({ type: 'move', to: nextPortal(snap.mapId, homeMapOf(snap)) })
      return
    }
    // 負重超過一半（heavy）時自然回復停止，休息永遠等不到補血，所以只在負重正常時休息。
    if (resting && snap.inventory.load === 'normal') return
    const targetMap = destinationMap(snap, c.level)
    if (snap.mapId !== targetMap) {
      if (snap.player.destination === null) send({ type: 'move', to: nextPortal(snap.mapId, targetMap) })
      return
    }
    if (boss) {
      bossArrivedMs ??= now
      const lord = snap.monsters.find(monster => monster.kind === boss.boss)
      // 首領的重生計時跨地圖保留：被擊殺後不在快照裡，站著等它再現。
      if (lord) send({ type: 'attack', monsterId: lord.id })
      return
    }
    const zone = huntZone(snap, c.level)
    const prey = nearest(snap.monsters.filter(monster => monster.mode === 'idle' && !monster.tame && zoneMonsters(zone).includes(monster.kind) && canKill(monster, strategy, c.derived)))
    if (prey) send({ type: 'attack', monsterId: prey.id })
  }

  const measured = () => scoped.every(zone => zoneLevelMs[zone.id] !== undefined && zoneGearMs[zone.id] !== undefined)
  const finished = () => (untilLevel === undefined ? measured() && (!challengeBosses || bossIndex >= scoped.length) : level >= untilLevel)

  /** 穿裝備之後看每一區的必要欄位是不是都穿齊了，穿齊了就記下時間。 */
  function noteGear() {
    const snap = game.snapshot()
    trainingZones.forEach((zone, index) => {
      const entered = zoneEnteredMs[zone.id]
      if (entered !== undefined && zoneGearMs[zone.id] === undefined && gear.zoneDone(index, snap)) zoneGearMs[zone.id] = now - entered
    })
  }

  function noteLevel(zone: TrainingZone, newLevel: number) {
    const entered = zoneEnteredMs[zone.id]
    if (newLevel >= zone.levels.to && entered !== undefined) zoneLevelMs[zone.id] ??= now - entered
  }

  /** 首領掉出這一區的史詩目標裝備：記下時間，換下一區（先回城補給）。 */
  function noteEpic(zone: TrainingZone, itemId: string) {
    const record = bossTimes[bossIndex]
    if (!record || items[itemId]?.rarity !== 'epic' || !targetsOf(zone).includes(itemId)) return
    record.epicMs ??= now - (bossArrivedMs ?? now)
    bossIndex += 1
    bossArrivedMs = null
    bossRestock = true
  }

  while (now < limitMs && !finished()) {
    if (bossIndex < 0 && challengeBosses && measured()) {
      bossIndex = 0
      bossRestock = true
      shopped = false
    }
    act()
    game.advance(DECISION_MS)
    now += DECISION_MS
    const income = (zoneIncome[activeZone] ??= { gold: 0, ms: 0 })
    income.ms += DECISION_MS
    let geared = false
    for (const event of game.drainEvents()) {
      const boss = bossZone()
      if (event.type === 'level-up') {
        level = event.newLevel
        reachedMs[event.newLevel] = now
        reputationAtLevel[event.newLevel] = game.snapshot().character?.reputation ?? 0
        for (const zone of trainingZones) noteLevel(zone, event.newLevel)
      } else if (event.type === 'equipped') geared = true
      else if (event.type === 'killed') {
        kills += 1
        const kind = kindOf.get(currentMap + ':' + event.monsterId) ?? '?'
        killsByKind[kind] = (killsByKind[kind] ?? 0) + 1
        const record = bossTimes[bossIndex]
        if (boss && record && kind === boss.boss) {
          record.kills += 1
        }
      } else if (event.type === 'loot-dropped' && boss && event.loot.kind === 'item') noteEpic(boss, event.loot.itemId)
      else if (event.type === 'skill-used') skillsUsed[event.skillId] = (skillsUsed[event.skillId] ?? 0) + 1
      else if (event.type === 'player-died') {
        const record = bossTimes[bossIndex]
        if (boss && record) record.deaths += 1
        else {
          deaths += 1
          deathsByZone[activeZone] = (deathsByZone[activeZone] ?? 0) + 1
        }
      } else if (event.type === 'experience-restored') {
        restoredCount += 1
        recoverySpent += event.gold
      } else if (event.type === 'picked-up' && event.loot.kind === 'gold') income.gold += event.loot.amount
      else if (event.type === 'transaction' && event.action === 'sell') income.gold += event.gold
      else if (event.type === 'item-used' && event.hp > 0) potionsUsed += 1
      else if (event.type === 'enhanced') {
        if (event.result === 'success') enhanced += 1
        else destroyed += 1
      }
      else if (event.type === 'pickup-refused') {
        refused.add(event.groundItemId)
        bagFull = true
      } else if (event.type === 'map-changed' && inSettlement(event.mapId)) {
        shopped = false
        townTrips += 1
        settlementArrivalMs[event.mapId] ??= now
      }
      if (event.type === 'map-changed') currentMap = event.mapId
    }
    if (geared) noteGear()
  }
  const zones = trainingZones.map(zone => ({ zone: zone.id, levelSegmentMs: zoneLevelMs[zone.id] ?? null, targetGearMs: zoneGearMs[zone.id] ?? null }))
  return { reachedMs, zones, bosses: challengeBosses ? bossTimes : [], kills, deaths, deathsByZone, restoredCount, recoverySpent, zoneIncome, reputationAtLevel, townTrips, settlementArrivalMs, potionsUsed, enhanced, destroyed, killsByKind, skillsUsed }
}
