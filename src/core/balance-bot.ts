import { classes } from '../data/classes'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { skills } from '../data/skills'
import { starterKit } from '../data/starter-kit'
import { world } from '../data/world'
import { levelCap, type AttributeKey } from './character'
import { createGame, type Game, type Snapshot } from './game'
import type { ItemInfo } from './items'
import { mulberry32 } from './random'
import type { Rates } from './rates'

/**
 * 平衡模擬用的「典型玩家」：只透過核心入口（dispatch、advance、snapshot、drainEvents）玩，
 * 依等級選練功區、點最近的怪、血低喝藥、脫戰後休息、背包重了回城賣貨補給、換上更好的裝備。
 * 時間成本（走路、休息、往返城鎮）都由核心照實算，不另外估。
 */

/** 每隔多久做一次決策（遊戲毫秒）；戰鬥與走路由核心自己推進。 */
const DECISION_MS = 250

/**
 * 依等級與裝備挑練功區：等級到了 fromLevel、身上武器與防具的分數也到了 weapon／armor，才改打這些怪（鍵是怪物種類 id）；
 * 裝備不夠的玩家會留在前一區刷到裝備為止，這是典型玩家「先換裝再深入」的習慣。
 */
const zonePlan: readonly { readonly fromLevel: number; readonly weapon: number; readonly armor: number; readonly kinds: readonly string[] }[] = [
  { fromLevel: 1, weapon: 0, armor: 0, kinds: ['ash-beetle', 'ember-moth'] },
  { fromLevel: 5, weapon: 4, armor: 2, kinds: ['ash-wolf'] },
  { fromLevel: 8, weapon: 7, armor: 6, kinds: ['cinder-boar'] },
  { fromLevel: 11, weapon: 7, armor: 9, kinds: ['magma-imp'] },
  { fromLevel: 13, weapon: 12, armor: 12, kinds: ['slag-golem'] },
]

/** 守爐衛的建角配點與之後升級點數的輪替。 */
const creationPoints = { str: 5, dex: 2, con: 4, int: 0, spi: 1 } as const
const pointRotation: readonly AttributeKey[] = ['str', 'con', 'str', 'dex']

const HP_POTION_TARGET = 8
const LOW_HP = 0.4
const REST_BELOW = 0.65
const RESTED_AT = 0.95
const BAG_TRIP_AT = 0.4
const PICKUP_RADIUS = 10

export interface BotRun {
  /** 到達各等級的遊戲毫秒；索引是等級，1 級為 0。 */
  readonly reachedMs: readonly number[]
  readonly kills: number
  readonly deaths: number
  readonly townTrips: number
  readonly potionsUsed: number
  readonly killsByKind: Readonly<Record<string, number>>
}

export interface BotOptions {
  readonly rates: Rates
  readonly seed: number
  /** 超過這個遊戲時間還沒到等級上限就放棄。 */
  readonly limitMs: number
}

type Tile = { readonly x: number; readonly y: number }
const distance = (a: Tile, b: Tile) => Math.hypot(a.x - b.x, a.y - b.y)

/** 裝備好壞的粗略分數：典型玩家看攻擊與防禦，命中與迴避算一點。 */
const gearScore = (item: ItemInfo | null) => (item ? (item.bonuses.meleeDamage ?? 0) + (item.bonuses.defense ?? 0) + ((item.bonuses.meleeHit ?? 0) + (item.bonuses.dodge ?? 0)) / 4 : 0)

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
  const game: Game = createGame({ world, random: mulberry32(seed), monsterKinds, items, skills, classes, starterKit })
  game.dispatch({ type: 'create-character', name: '艾倫', points: creationPoints })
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
  const kindOf = new Map<string, string>()
  const refused = new Set<number>()
  let bagFull = false

  const send = (command: Parameters<Game['dispatch']>[0]) => game.dispatch(command).ok

  function planFor(snap: Snapshot, level: number) {
    const { weapon, armor } = snap.inventory.equipment
    const ready = zonePlan.filter(plan => plan.fromLevel <= level && gearScore(weapon) >= plan.weapon && gearScore(armor) >= plan.armor)
    return ready.at(-1) ?? zonePlan[0]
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
      if ((item.kind === 'weapon' || item.kind === 'armor') && gearScore(item) > gearScore(snap.inventory.equipment[item.kind])) send({ type: 'equip', itemId: item.id })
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
    if (monster.maxHp >= 60) send({ type: 'use-hotbar', slot: 0 })
    if (monster.maxHp >= 100 && !snap.buffs.some(buff => buff.skillId === 'battle-fervor')) send({ type: 'use-hotbar', slot: 1 })
    if (monster.maxHp >= 100 && hpRatio < 0.7 && !snap.buffs.some(buff => buff.skillId === 'ash-ward')) send({ type: 'use-hotbar', slot: 2 })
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
    for (const slot of ['weapon', 'armor'] as const) {
      const worn = gearScore(game.snapshot().inventory.equipment[slot])
      const upgrade = stock
        .filter(entry => entry.item.kind === slot && gearScore(entry.item) > worn && entry.price <= goldNow())
        .sort((a, b) => gearScore(b.item) - gearScore(a.item))[0]
      if (upgrade && send({ type: 'buy', itemId: upgrade.item.id })) send({ type: 'equip', itemId: upgrade.item.id })
    }
    topUpPotions(HP_POTION_TARGET)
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
      if (snap.player.destination === null) send({ type: 'move', to: nextPortal(snap.mapId, mapOfKind(planFor(snap, c.level)?.kinds[0] ?? '')) })
      return
    }
    equipBetter(snap)
    if (snap.player.pickupTarget !== null) return
    const stocked = potionCount(snap) >= HP_POTION_TARGET
    const wanted = (item: (typeof snap.groundItems)[number]) => !(stocked && item.loot.kind === 'item' && items[item.loot.itemId]?.kind === 'consumable')
    const loot = nearest(snap.groundItems.filter(item => !refused.has(item.id) && wanted(item) && distance(item, here) <= PICKUP_RADIUS))
    if (loot) {
      send({ type: 'pick-up', groundItemId: loot.id })
      return
    }
    if (resting && hpRatio >= RESTED_AT) resting = false
    if (!resting && hpRatio < REST_BELOW) resting = true
    const packWeight = snap.inventory.pack.reduce((sum, entry) => sum + entry.item.weight * entry.quantity, 0)
    const needTown = snap.inventory.load !== 'normal' || bagFull || packWeight / snap.inventory.capacity >= BAG_TRIP_AT || (potionCount(snap) === 0 && snap.inventory.gold >= 90)
    if (needTown) {
      if (snap.player.destination === null) send({ type: 'move', to: nextPortal(snap.mapId, world.town) })
      return
    }
    if (resting) return
    const plan = planFor(snap, c.level)
    const targetMap = mapOfKind(plan?.kinds[0] ?? '')
    if (snap.mapId !== targetMap) {
      if (snap.player.destination === null) send({ type: 'move', to: nextPortal(snap.mapId, targetMap) })
      return
    }
    const prey = nearest(snap.monsters.filter(monster => monster.mode === 'idle' && plan?.kinds.includes(monster.kind)))
    if (prey) send({ type: 'attack', monsterId: prey.id })
  }

  while (now < limitMs && (reachedMs.length - 1 < levelCap)) {
    act()
    game.advance(DECISION_MS)
    now += DECISION_MS
    for (const event of game.drainEvents()) {
      if (event.type === 'level-up') reachedMs[event.newLevel] = now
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
  return { reachedMs, kills, deaths, townTrips, potionsUsed, killsByKind }
}
