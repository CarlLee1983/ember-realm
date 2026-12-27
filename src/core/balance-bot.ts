import { balanceLowerBounds, balanceStrategies } from '../data/balance-strategies'
import { items } from '../data/items'
import { portalAt, tileOf } from './map'
import { Pathfinder } from './pathfinding'
import { loadBand } from './encumbrance'
import { roundWeight } from './inventory'
import { reputationRules } from '../data/reputation'
import { priceFactors } from './reputation'
import { adjustedPrice, sellPrice } from './shop'
import { world as realWorld } from '../data/world'
import { isFloorZone, settlementsOf, zoneMonsters } from './zones'
import { firstZone, trainingZones, type TrainingZone } from '../data/zones'
import { createGearPolicy, targetsOf } from './balance-bot-gear'
import { isWantedLoot, ruleApplies } from './balance-bot-loot'
import { enhanceWeaponFromPack, learnPackBooks, shopTrip } from './balance-bot-shop'
import { createTownActions } from './balance-bot-town'
import { satietyRules } from '../data/satiety'
import { monsterKinds } from '../data/monsters'
import { weaponSlotId } from '../data/equipment'
import { KILL_WITHIN_MS, bossCommand, arrowCount, bestPotion, lowHpResponse, foodCount, foodSatiety, smallestFood, canKill, distance, mapOfKind, withoutBackDoors, potionCount, pointPlan, usableBy, type Tile } from './balance-bot-support'
import { createBalanceGame } from './balance-game'
import { sameSpace, toLocal, toWorld } from './overland'
import { findRoute } from './route'
import { zoneFixture } from './balance-fixture'
import { emptyTimeUse, timeUseOf, type TimeUse } from './balance-bot-time'
import { earnedLevelPoints } from './character'
import type { Game, Snapshot } from './game'
import { mulberry32 } from './random'
import type { BotOptions, BotRun, BotStall, Milestone } from './balance-bot-types'

export type { BossTimes, BotCell, BotOptions, BotRun, BotStall, ZoneTimes } from './balance-bot-types'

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
 * 給 cell 時是格子模式：從「職業 × 練功區」的進場夾具存檔（balance-fixture.ts）起跑、釘在那一區練（不依等級與裝備換區），只在補給時回據點。
 * 據點裡的任務、傭兵與傳送見 balance-bot-town.ts：接並回報目前這一區有目標的等級任務（時間照算）、策略要雇傭兵就到招募官雇、
 * 在別的據點時先用限時傳送道具（免費）、沒有再付費傳送回區所屬的據點（只傳到訪過的）。
 */

/** 每隔多久做一次決策（遊戲毫秒）；戰鬥與走路由核心自己推進。 */
const DECISION_MS = 250

const BAG_TRIP_AT = 0.4
const PICKUP_RADIUS = 10
/** 挑戰首領前備的藥水是平常補給的幾倍（長時間的硬仗要多帶藥）。 */
const BOSS_SUPPLY_FACTOR = 3
/** 低於這個飽食度比例又沒食物就回城。 */
const FOOD_RESTOCK_BELOW = 0.5
/** 打首領時，這個距離（格）內還在打自己的別的怪要先清掉。 */
const ADD_RADIUS = 5

export function runBalanceBot({ classId, rates, seed, limitMs, untilLevel, bosses: challengeBosses, zoneLimit, cell, maxDeaths, onEvent }: BotOptions): BotRun {
  const cellZone = cell && trainingZones.find(zone => zone.id === cell.zone)
  if (cell && (!cellZone || challengeBosses)) throw new Error('格子模式要有這個練功區、也不能同時挑戰首領：' + cell.zone)
  const scoped = cellZone ? [cellZone] : trainingZones.slice(0, zoneLimit ?? trainingZones.length)
  const base = cell?.lowerBound ? balanceLowerBounds[classId] : balanceStrategies[classId]
  const strategy = cell?.assist && base?.assist ? { ...base, ...base.assist } : base
  const start = cell && strategy ? (cell.save ?? zoneFixture(classId, cell.zone, { strategy, assist: cell.assist === true })) : undefined
  const world = cell?.world ?? realWorld
  const game: Game = createBalanceGame(mulberry32(seed), start, world)
  const classDef = game.classes[classId]
  if (!classDef || !strategy) throw new Error('職業資料或策略表沒有典型玩家的職業：' + classId)
  const gear = createGearPolicy(classDef, strategy)
  const attackSpell = strategy.damage.stat === 'magicDamage' && strategy.potions.mp > 0
    ? strategy.skillRules.map(rule => game.skills[rule.skillId]).find(skill => skill?.effect.kind === 'magic-damage')
    : undefined
  const manaTripCost = (reputation: number) => {
    const { buy } = priceFactors(reputationRules, reputation)
    return adjustedPrice(items['return-scroll']?.price ?? Infinity, buy) + adjustedPrice(items['mp-potion']?.price ?? Infinity, buy) * strategy.potions.mp
  }
  let dryFight: { map: string; id: number; start: number } | undefined
  const ammo = strategy.ammo
  const restockCost = ammo ? (items[ammo.itemId]?.price ?? 0) * ammo.lowAt : 0
  if (!start) game.dispatch({ type: 'create-character', classId, name: '艾倫', points: strategy.creation })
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
  let level = start?.character.level ?? 1
  let currentMap: string = world.start
  let resting = false
  let shopped = false
  /** 下面三個只供時間紀錄。huntWalkTarget：從據點出發、還沒走到獵場時是目的地圖，其餘為 null。 */
  let huntWalkTarget: string | null = null
  /** 這一步正走回據點。 */
  let walkingToTown = false
  /** 這一趟回據點的目的地圖：出發時決定，途中穿過別區（綁定別的據點）也不改。 */
  let homeTrip: string | null = null
  /** 死亡後還沒走到獵場：死亡不留記點，這段路沒得免。 */
  let afterDeath = false
  const points = pointPlan(classDef, strategy, start ? earnedLevelPoints(start.character.highestLevel) - start.character.unspentPoints : 0)
  const zoneEnteredMs: Record<string, number> = cellZone ? { [cellZone.id]: 0 } : {}
  const zoneLevel: Record<string, Milestone> = {}
  const zoneGear: Record<string, Milestone> = {}
  const zoneTimeUse: Record<string, Record<TimeUse, number>> = {}
  const zoneEnteredLevel: Record<string, number> = cellZone ? { [cellZone.id]: level } : {}
  const zoneLeftLevel: Record<string, number> = {}
  const zoneGearSlotMs: Record<string, Record<string, number>> = {}
  const zoneTrips: Record<string, number> = {}
  const hires: { entryId: string; gold: number; atMs: number }[] = []
  const teleports = { charm: 0, teleporter: 0, gold: 0 }
  const questsDone: { questId: string; atMs: number }[] = []
  let scrollsUsed = 0
  const kindOf = new Map<string, string>()
  const refused = new Set<number>()
  let bagFull = false
  let stalled: BotStall | null = null

  /** 指標二的進度：第幾區的首領（-1 為還在主流程）、到達首領地圖的時間、是否要先回城補給。 */
  let bossIndex = -1
  let bossArrivedMs: number | null = null
  let bossRestock = false
  const bossTimes: { zone: string; epicMs: number | null; kills: number; deaths: number }[] = trainingZones.map(zone => ({ zone: zone.id, epicMs: null, kills: 0, deaths: 0 }))
  const bossZone = () => (bossIndex >= 0 ? trainingZones[bossIndex] : undefined)

  const inSettlement = (mapId: string) => world.maps[mapId]?.settlement !== undefined
  /** 一局裡世界不變，同一格、同一目的地、同一等級的結果只算一次（平衡模擬反覆從落腳點與商人旁出發）。 */
  const heads = new Map<string, Tile>()
  const finders = new Map<string, Pathfinder>()
  /** 往目的地圖走時下一步要點的格子。 */
  function headFor(snap: Snapshot, mapId: string): Tile {
    const from = { mapId: snap.mapId, at: toLocal(world, snap.mapId, tileOf(snap.player)) }
    const query = { from, to: { mapId }, level: snap.character?.level ?? 1 }
    const key = [from.mapId, from.at.x, from.at.y, mapId, query.level].join()
    const known = heads.get(key)
    if (known) return known
    // 只有後門到得了的地方才用完整的世界再找。
    const route = findRoute(withoutBackDoors(world), query) ?? findRoute(world, query)
    const leg = route?.legs[0]
    if (!leg) throw new Error('走不到 ' + mapId)
    // 戶外接道在拼接地形上沒有切換點，走到切換點那格不會換圖，要走到對面的落腳點。
    let head = sameSpace(world, leg.mapId, leg.to) ? toWorld(world, leg.to, leg.arrival) : toWorld(world, leg.mapId, leg.at)
    // 獨立地圖上直接點出口，最短路可能先踩到別的切換點（地城北口回野外再往餘燼渡）。
    // 僅在會誤換圖時先走跨圖路線的第一格，獵場內的追擊與拾取照舊。
    const map = world.maps[from.mapId]
    if (!world.overland && map && route?.tiles[0]) {
      const finder = finders.get(from.mapId) ?? new Pathfinder(map)
      finders.set(from.mapId, finder)
      if (finder.findNearest(from.at, head).slice(0, -1).some(tile => portalAt(map, tile))) {
        // 拿掉後門的世界仍把該格當成地面，第一步踩到它時改用原圖避開切換點。
        const first = route.tiles[0].at
        head = portalAt(map, first) ? new Pathfinder(map, { avoidPortals: true }).findNearest(from.at, head)[0] ?? head : first
      }
    }
    heads.set(key, head)
    return head
  }
  /** 玩家目前位置綁定的據點所在的地圖：補給與休息要走回去的地方。 */
  const homeMapOf = (snap: Snapshot) => settlementsOf(world).find(settlement => settlement.id === snap.boundSettlement)?.mapId ?? world.start
  const send = (command: Parameters<Game['dispatch']>[0]) => game.dispatch(command).ok
  const shopContext = { game, send, strategy, gear, reserve: () => town.hireReserve(game.snapshot()) }
  const town = createTownActions({ game, send, hireStance: cell?.assist ? (strategy.hire?.stance ?? 'melee') : strategy.hire?.stance, assist: cell?.assist ? (strategy.assist?.prefer ?? 'output') : undefined, afterReport: () => learnPackBooks(shopContext) })

  /**
   * 現在要練的區：等級到了下緣，而且前一區的必要欄位都穿上了該區的目標裝備（沒穿齊的玩家留在前一區刷到穿齊為止，典型玩家「先換裝再深入」的習慣）；
   * 格子模式固定是釘住的那一區。
   */
  const peekZone = (snap: Snapshot, playerLevel: number): TrainingZone => cellZone ?? trainingZones.filter((zone, index) => zone.levels.from <= playerLevel && (index === 0 || gear.zoneDone(index - 1, snap))).at(-1) ?? firstZone

  /**
   * 選定練功區並記下這一區是什麼時候開始打的；進區時等級已超過這一區上界，等級段時間記為 0（窗口測試會抓到）。
   */
  function huntZone(snap: Snapshot, playerLevel: number): TrainingZone {
    const zone = peekZone(snap, playerLevel)
    activeZone = zone.id
    if (zoneEnteredMs[zone.id] === undefined) {
      zoneEnteredMs[zone.id] = now
      zoneEnteredLevel[zone.id] = playerLevel
      if (playerLevel >= zone.levels.to) zoneLevel[zone.id] = { ms: 0, huntWalkMs: 0 }
    }
    return zone
  }

  /** 多層地下城（maps 無區域矩形）依等級往深處推進；若該層沒有打得動的怪或完全不掉尚未湊齊的目標裝備，退回能打且能掉該裝備的最深層。 */
  function mapHasPrey(mapId: string, snap: Snapshot, wanted: (kind: string) => boolean = () => true): boolean {
    const derived = snap.character?.derived
    const map = world.maps[mapId]
    if (!map || !derived) return false
    return map.monsterSpawns.some(spawn => {
      const def = monsterKinds[spawn.kind]
      return def !== undefined && !def.tame && wanted(spawn.kind) && canKill({ kind: spawn.kind, hp: def.maxHp }, strategy.damage, derived)
    })
  }

  /** 剛換上的武器可能弱到這一區一種怪都打不動（不是獵物還沒重生）：先用背包裡的卷軸強化，仍打不動就記下停住的原因。 */
  function overcomeStall(zone: TrainingZone, snap: Snapshot) {
    const inZone = (kind: string) => zoneMonsters(zone).includes(kind)
    if (!mapHasPrey(snap.mapId, snap, inZone)) enhanceWeaponFromPack(shopContext)
    const after = game.snapshot()
    if (mapHasPrey(after.mapId, after, inZone)) {
      stalled = null
      return
    }
    const weapon = gear.wornIn(after, weaponSlotId)
    const { stat, bonus = 0 } = strategy.damage
    stalled = {
      mapId: after.mapId,
      weapon: weapon ? weapon.name + ' +' + weapon.enhancement : '空手',
      damage: (after.character?.derived[stat] ?? 0) + bonus,
      sinceMs: stalled?.sinceMs ?? now,
    }
  }

  function mapDropsAny(mapId: string, itemIds: ReadonlySet<string>): boolean {
    const map = world.maps[mapId]
    if (!map) return false
    return map.monsterSpawns.some(spawn => monsterKinds[spawn.kind]?.loot?.entries.some(entry => itemIds.has(entry.itemId)))
  }

  function huntMapFor(zone: TrainingZone, snap: Snapshot, playerLevel: number): string {
    // 自訂的小世界不一定放滿這一區的圖。
    const allMaps = zone.maps.filter(({ mapId }) => world.maps[mapId])
    if (allMaps.length <= 1 || allMaps[0]?.rect !== undefined) return allMaps[0]?.mapId ?? ''
    // 戶外的多張圖並排而不是樓層，只在有首領的那一張練。
    if (!isFloorZone(world, zone)) {
      const lair = allMaps.find(({ mapId }) => world.maps[mapId]!.bossSpawns.some(spawn => spawn.kind === zone.boss))
      return (lair ?? allMaps[0]!).mapId
    }
    const huntMaps = allMaps.filter(({ mapId }) => (world.maps[mapId]?.monsterSpawns.length ?? 0) > 0)
    const maps = huntMaps.length > 0 ? huntMaps : allMaps
    const span = Math.max(1, zone.levels.to - zone.levels.from)
    let index = Math.min(maps.length - 1, Math.floor(Math.max(0, playerLevel - zone.levels.from) / span * maps.length))
    while (index > 0 && !mapHasPrey(maps[index]?.mapId ?? '', snap)) index -= 1
    const zoneIndex = trainingZones.indexOf(zone)
    const uncovered = zoneIndex >= 0 ? gear.slots.filter(slot => !gear.slotCovered(zoneIndex, slot, snap)) : []
    if (uncovered.length > 0) {
      const needed = new Set(targetsOf(zone).filter(id => {
        const def = items[id]
        return def !== undefined && def.rarity === 'rare' && def.slot !== undefined && uncovered.includes(def.slot) && usableBy(classDef, strategy, def)
      }))
      if (needed.size > 0 && !mapDropsAny(maps[index]?.mapId ?? '', needed)) {
        for (let i = index - 1; i >= 0; i -= 1) {
          const candidate = maps[i]?.mapId ?? ''
          if (mapHasPrey(candidate, snap) && mapDropsAny(candidate, needed)) {
            index = i
            break
          }
        }
      }
    }
    return maps[index]?.mapId ?? maps[0]?.mapId ?? ''
  }

  /** 現在要去的地圖：主流程是練功區的地圖（多層地下城會隨等級深入），挑戰首領時是首領所在的地圖。 */
  const destinationMap = (snap: Snapshot, playerLevel: number) => {
    const boss = bossZone()
    return boss ? mapOfKind(world, boss.boss) : huntMapFor(huntZone(snap, playerLevel), snap, playerLevel)
  }

  /** 已回城就停止這一步。超重時鎖定不了敵人，仍要看腳下的施法預警。 */
  function tryEscape(snap: Snapshot, hpRatio: number): boolean {
    if (hpRatio >= strategy.drinkBelow.hp) return false
    const here = tileOf(snap.player)
    const exposed = snap.monsters.some(enemy => enemy.casting?.tiles.some(tile => tile.x === here.x && tile.y === here.y))
    const potion = bestPotion(snap, 'hp')
    const response = lowHpResponse(hpRatio, {
      boss: bossZone() !== undefined, targeted: snap.player.target !== null, exposed, hasPotion: potion !== null,
    })
    if (response === 'drink' && potion) send({ type: 'use-item', itemId: potion })
    return response === 'escape' &&
      snap.inventory.pack.some(entry => items[entry.item.id]?.use?.kind === 'return-to-settlement') &&
      send({ type: 'return-to-settlement' })
  }

  function fight(snap: Snapshot) {
    const c = snap.character
    if (!c) return
    const monster = snap.monsters.find(other => other.id === snap.player.target)
    // 偏重時乾魔才開始計時；同一場戰鬥即使喝藥減重，持續出手仍會阻止自然回魔。
    // 打了一輪仍有過半血，且自己普攻也無法收尾，才花回城卷軸補給。
    if (dryFight && (dryFight.map !== snap.mapId || dryFight.id !== monster?.id)) dryFight = undefined
    if (attackSpell && monster && !bossZone() && !inSettlement(snap.mapId) && (dryFight || snap.inventory.load === 'heavy') &&
        c.mp < attackSpell.mpCost && potionCount(snap, 'mp') === 0) {
      dryFight ??= { map: snap.mapId, id: monster.id, start: now }
      if (now - dryFight.start >= KILL_WITHIN_MS && monster.hp > monster.maxHp - monster.hp && !canKill(monster, { stat: 'meleeDamage' }, c.derived) &&
          snap.inventory.gold >= manaTripCost(c.reputation) && snap.inventory.pack.some(entry => items[entry.item.id]?.use?.kind === 'return-to-settlement')) {
        send({ type: 'return-to-settlement' })
        return
      }
    } else dryFight = undefined
    const hpRatio = c.hp / c.derived.hpMax
    if (tryEscape(snap, hpRatio)) return
    if (strategy.drinkBelow.mp !== undefined && c.mp / c.derived.mpMax < strategy.drinkBelow.mp) {
      const potion = bestPotion(snap, 'mp')
      if (potion) send({ type: 'use-item', itemId: potion })
    }
    if (!monster) return
    town.assistStep(snap)
    for (const rule of strategy.skillRules) {
      if (!ruleApplies(rule, snap, monster.maxHp, hpRatio)) continue
      const slot = snap.hotbar.findIndex(entry => entry?.kind === 'skill' && entry.skill.id === rule.skillId)
      if (slot >= 0) send({ type: 'use-hotbar', slot })
    }
  }

  /** 休息夠了：HP 回到門檻，有看 MP 的職業 MP 也要回到門檻。 */
  const rested = (hpRatio: number, mpRatio: number) => hpRatio >= strategy.rest.hpUntil && (strategy.rest.mpUntil === undefined || mpRatio >= strategy.rest.mpUntil)
  const needsRest = (hpRatio: number, mpRatio: number) => hpRatio < strategy.rest.hpBelow || (strategy.rest.mpBelow !== undefined && mpRatio < strategy.rest.mpBelow)

  const wantedLoot = (ground: Snapshot['groundItems'][number], snap: Snapshot, hpStocked: boolean, mpStocked: boolean) => {
    // 雇用前也撿賣價足以支付回城卷軸的稀有武器，交給商人賣掉換契約金。
    if (cell?.assist && ground.loot.kind === 'item' && !snap.companions.some(companion => companion.hireId !== null)) {
      const item = items[ground.loot.itemId]
      if (item?.kind === 'weapon' && item.rarity === 'rare' && sellPrice(item) >= (items['return-scroll']?.price ?? Infinity)) return true
    }
    return isWantedLoot(gear, ground, snap, hpStocked, mpStocked, town.questItem(snap))
  }

  /** 回據點途中下一步要點的格子。 */
  function homeward(snap: Snapshot): Tile {
    homeTrip ??= homeMapOf(snap)
    return headFor(snap, homeTrip)
  }

  function act(snap: Snapshot) {
    walkingToTown = false
    if (inSettlement(snap.mapId)) homeTrip = null
    const c = snap.character
    if (!c) return
    if (snap.player.target === null) dryFight = undefined
    for (const monster of snap.monsters) kindOf.set(snap.mapId + ':' + monster.id, monster.kind)
    if (c.unspentPoints > 0) {
      const key = points.next(c.attributes)
      if (key) {
        send({ type: 'allocate-points', points: { [key]: 1 } })
        return
      }
    }
    const food = smallestFood(snap)
    const ate = food !== null && c.satiety < satietyRules.lowBelow + foodSatiety(food) && send({ type: 'use-item', itemId: food })
    const here = { x: snap.player.x, y: snap.player.y }
    const canRestockArrows = ammo !== undefined && !inSettlement(snap.mapId) && snap.inventory.gold >= restockCost
    const arrows = canRestockArrows ? arrowCount(snap, strategy) : 0
    // 弓手沒箭就只剩徒手，站著挨打只會死：不管身邊有沒有怪，先回據點補箭（有回城卷軸就用）。
    if (canRestockArrows && arrows === 0) {
      walkingToTown = true
      if (snap.inventory.pack.some(entry => items[entry.item.id]?.use?.kind === 'return-to-settlement')) send({ type: 'return-to-settlement' })
      else if (snap.player.destination === null) send({ type: 'move', to: homeward(snap) })
      return
    }
    const nearest = <T extends Tile>(list: readonly T[]) => [...list].sort((a, b) => distance(a, here) - distance(b, here))[0]
    const boss = bossZone()
    // 打首領時身邊有別的怪在打自己，先清掉（典型玩家不會背著一群怪打首領）。
    const adds = boss === undefined ? undefined : nearest(snap.monsters.filter(monster => monster.mode === 'aggro' && !monster.tame && monster.kind !== boss.boss && distance(monster, here) <= ADD_RADIUS))
    if (adds !== undefined && snap.player.target !== adds.id) send({ type: 'attack', monsterId: adds.id })
    if (snap.player.target !== null) {
      fight(snap)
      return
    }
    const hpRatio = c.hp / c.derived.hpMax
    if (tryEscape(snap, hpRatio)) return
    const hostile = snap.monsters.filter(monster => monster.mode === 'aggro' && !monster.tame)
    const attacker = nearest(hostile)
    if (attacker) {
      send({ type: 'attack', monsterId: attacker.id })
      return
    }
    const mpRatio = c.mp / c.derived.mpMax
    let peeked: TrainingZone | undefined
    const peek = () => (peeked ??= peekZone(snap, c.level))
    if (inSettlement(snap.mapId)) {
      if (!boss && town.teleportStep(snap, peek().settlement)) return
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
      if (!boss && (town.questStep(snap, peek()) || town.hireStep(snap))) return
      if (!rested(hpRatio, mpRatio) && snap.inventory.load === 'normal') return
      if (snap.player.destination === null) {
        huntWalkTarget = destinationMap(game.snapshot(), c.level)
        send({ type: 'move', to: headFor(snap, huntWalkTarget) })
      }
      return
    }
    gear.equipBetter(send, game.snapshot, snap)
    if (snap.player.pickupTarget !== null) return
    const hpStocked = potionCount(snap, 'hp') >= strategy.potions.hp
    const mpStocked = potionCount(snap, 'mp') >= strategy.potions.mp
    // 進食會同時改變口糧份數與負重，同一步決定撿取時要看吃完後的背包。
    const lootSnap = ate && snap.groundItems.length > 0 ? game.snapshot() : snap
    const loot = nearest(lootSnap.groundItems.filter(item => !refused.has(item.id) && wantedLoot(item, lootSnap, hpStocked, mpStocked) && distance(item, here) <= PICKUP_RADIUS))
    if (loot) {
      send({ type: 'pick-up', groundItemId: loot.id })
      return
    }
    if (resting && rested(hpRatio, mpRatio)) resting = false
    if (!resting && needsRest(hpRatio, mpRatio)) resting = true
    const lowOnArrows = canRestockArrows && arrows < ammo.lowAt
    const noPotions = potionCount(snap, 'hp') === 0 && snap.inventory.gold >= 90
    const noFood = foodCount(snap) === 0 && c.satiety < c.satietyMax * FOOD_RESTOCK_BELOW && snap.inventory.gold >= 8
    // 下一個要穿的那件不算雜物；核心拒絕過（等級未到）的當雜物，回城賣掉。
    const junkWeight = snap.inventory.pack
      .filter(entry => entry.item.kind !== 'consumable' && entry.item.kind !== 'ammo' && entry.item.quest !== true)
      .reduce((sum, entry) => sum + entry.item.weight * (entry.quantity - (gear.isKeeper(snap, entry.item) ? 1 : 0)), 0)
    // 變身與傭兵契約都在計時。還能繼續打且賣光雜物仍會偏重，先留在練功地圖。
    // 一旦離開就不再延後賣貨，以免回程撿到藥水又折返。
    const deferSale = snap.inventory.load === 'heavy' && junkWeight > 0 &&
      snap.form?.skillRule === 'block' && snap.companions.some(companion => companion.hireId !== null) &&
      !resting && hpStocked && mpStocked && (!ammo || arrowCount(snap, strategy) >= ammo.target) &&
      peek().maps.some(entry => entry.mapId === snap.mapId) &&
      loadBand(roundWeight(snap.inventory.weight - junkWeight), snap.inventory.capacity) === 'heavy'
    // 挑戰首領時不為了背包重量回城，只在補給用完或剛換區時回城。
    const bagTrip = !boss && (
      (snap.inventory.load === 'heavy' && junkWeight > 0 && !deferSale) ||
      snap.inventory.load === 'overloaded' || snap.inventory.load === 'full' || bagFull ||
      junkWeight / snap.inventory.capacity >= BAG_TRIP_AT
    )
    const questReady = boss === undefined && town.questReady(snap, peek())
    if (bagTrip || noPotions || noFood || lowOnArrows || bossRestock || questReady) {
      walkingToTown = true
      if (snap.player.destination === null) send({ type: 'move', to: homeward(snap) })
      return
    }
    homeTrip = null
    // 負重超過一半（heavy）時自然回復停止，休息永遠等不到補血，所以只在負重正常時休息。
    if (resting && snap.inventory.load === 'normal') return
    const targetMap = destinationMap(snap, c.level)
    if (snap.mapId !== targetMap) {
      // 走到一半升級會換更深的目的地圖。
      if (huntWalkTarget !== null) huntWalkTarget = targetMap
      if (snap.player.destination === null) send({ type: 'move', to: headFor(snap, targetMap) })
      return
    }
    if (boss) {
      bossArrivedMs ??= now
      const lord = snap.monsters.find(monster => monster.kind === boss.boss)
      // 首領的重生計時跨地圖保留：被擊殺後不在快照裡，站著等它再現。
      if (lord && snap.player.destination === null) send(bossCommand(world, snap, lord))
      return
    }
    const zone = huntZone(snap, c.level)
    // 先變身再用下一步的實際傷害選怪，否則普攻太弱的角色連第一個目標都選不到。
    if (cell?.assist && town.assistStep(snap)) return
    const huntable = snap.monsters.filter(monster => monster.mode === 'idle' && !monster.tame && zoneMonsters(zone).includes(monster.kind) && canKill({ kind: monster.kind, hp: monster.maxHp }, strategy.damage, c.derived))
    const questKind = town.questPrey(snap)
    const preferred = huntable.filter(monster => monster.kind === questKind)
    const prey = nearest(preferred.length > 0 ? preferred : huntable)
    if (prey) {
      stalled = null
      send({ type: 'attack', monsterId: prey.id })
      return
    }
    overcomeStall(zone, snap)
    if (cell?.assist && snap.player.destination === null) {
      // 據點就在隔壁時，趁沒有獵物回城賣貨、補藥或補箭。離得遠就等例行補給。
      const nearby = world.maps[snap.mapId]?.portals.some(portal => portal.to === homeMapOf(snap))
      const restock = junkWeight > 0 || !hpStocked || !mpStocked || (ammo && arrowCount(snap, strategy) < ammo.target * 0.9)
      if (nearby && restock && snap.inventory.pack.some(entry => items[entry.item.id]?.use?.kind === 'return-to-settlement')) send({ type: 'return-to-settlement' })
    }
  }

  const measured = () => scoped.every(zone => zoneLevel[zone.id] !== undefined && zoneGear[zone.id] !== undefined)
  const finished = () => (untilLevel === undefined ? measured() && (!challengeBosses || bossIndex >= scoped.length) : level >= untilLevel)

  /** 穿裝備之後看每一區的必要欄位是不是都穿齊了，穿齊了就記下時間。 */
  function noteGear() {
    const snap = game.snapshot()
    trainingZones.forEach((zone, index) => {
      const entered = zoneEnteredMs[zone.id]
      if (entered === undefined) return
      const slotMs = (zoneGearSlotMs[zone.id] ??= {})
      for (const slot of gear.slots) if (slotMs[slot] === undefined && gear.slotCovered(index, slot, snap)) slotMs[slot] = now - entered
      if (gear.zoneDone(index, snap)) zoneGear[zone.id] ??= milestone(zone.id, entered)
    })
  }

  function milestone(zoneId: string, entered: number): Milestone {
    return { ms: now - entered, huntWalkMs: zoneTimeUse[zoneId]?.walkToHunt ?? 0 }
  }

  function noteLevel(zone: TrainingZone, newLevel: number) {
    const entered = zoneEnteredMs[zone.id]
    if (newLevel >= zone.levels.to && entered !== undefined) zoneLevel[zone.id] ??= milestone(zone.id, entered)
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

  if (start) noteGear()
  let current = game.snapshot()
  while (now < limitMs && !finished() && deaths < (maxDeaths ?? Infinity)) {
    if (bossIndex < 0 && challengeBosses && measured()) {
      bossIndex = 0
      bossRestock = true
      shopped = false
    }
    const before = current
    act(before)
    game.advance(DECISION_MS)
    current = game.snapshot()
    now += DECISION_MS
    if (current.mapId === huntWalkTarget) {
      huntWalkTarget = null
      afterDeath = false
    }
    const use = timeUseOf({
      engaged: (current.player.target ?? before.player.target) !== null,
      moved: current.mapId !== before.mapId || current.player.x !== before.player.x || current.player.y !== before.player.y,
      looting: (current.player.pickupTarget ?? before.player.pickupTarget) !== null,
      resting,
      walkingToHunt: huntWalkTarget !== null,
      walkingToTown,
      afterDeath,
      inTown: inSettlement(current.mapId),
    })
    ;(zoneTimeUse[activeZone] ??= emptyTimeUse())[use] += DECISION_MS
    const income = (zoneIncome[activeZone] ??= { gold: 0, ms: 0 })
    income.ms += DECISION_MS
    let geared = false
    for (const event of game.drainEvents()) {
      onEvent?.(event, game.snapshot())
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
        afterDeath = true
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
        huntWalkTarget = null
        townTrips += 1
        zoneTrips[activeZone] = (zoneTrips[activeZone] ?? 0) + 1
        settlementArrivalMs[event.mapId] ??= now
        town.arrived()
      } else if (event.type === 'teleported') {
        teleports[event.source] += 1
        teleports.gold += event.gold
      } else if (event.type === 'hired') hires.push({ entryId: event.entryId, gold: event.gold, atMs: now })
      else if (event.type === 'quest-completed') questsDone.push({ questId: event.questId, atMs: now })
      else if (event.type === 'form-changed' && event.formId !== null) scrollsUsed += 1
      if (event.type === 'map-changed') currentMap = event.mapId
    }
    if (geared) noteGear()
    zoneLeftLevel[activeZone] = level
  }
  const zones = trainingZones.map(zone => ({
    zone: zone.id,
    levelSegment: zoneLevel[zone.id] ?? null,
    targetGear: zoneGear[zone.id] ?? null,
    timeUseMs: zoneTimeUse[zone.id] ?? emptyTimeUse(),
    enteredLevel: zoneEnteredLevel[zone.id] ?? null,
    leftLevel: zoneLeftLevel[zone.id] ?? null,
    gearSlotMs: zoneGearSlotMs[zone.id] ?? {},
    deaths: deathsByZone[zone.id] ?? 0,
    townTrips: zoneTrips[zone.id] ?? 0,
  }))
  return { stalled, reachedMs, zones, bosses: challengeBosses ? bossTimes : [], kills, deaths, deathsByZone, restoredCount, recoverySpent, zoneIncome, reputationAtLevel, townTrips, settlementArrivalMs, potionsUsed, enhanced, destroyed, killsByKind, skillsUsed, hires, teleports, questsDone, scrollsUsed }
}
