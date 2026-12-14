import { characterRules } from '../data/character'
import { regenRules } from '../data/combat'
import { deathRules } from '../data/death'
import type { MonsterKinds } from '../data/monsters'
import type { StarterKit } from '../data/starter-kit'
import {
  allocatePoints,
  characterSnapshot,
  checkAllocation,
  checkCreation,
  deriveStats,
  grantExperience,
  levelCap,
  newCharacter,
  pointsForReaching,
  regenerate,
  type AllocationRejection,
  type Attributes,
  type CharacterSnapshot,
  type CharacterState,
  type CreationRejection,
  type DerivedStats,
} from './character'
import { rollAttack } from './combat'
import { consumeItem, restore, type ConsumeRejection } from './consumables'
import { applyDeath } from './death'
import { canCarry, loadBand, type LoadBand } from './encumbrance'
import { freezeDeep, type Actor, type GameEvent } from './events'
import {
  emptyHotbar,
  hotbarEntryAt,
  hotbarSnapshot,
  restoreHotbar,
  setHotbarSlot,
  type Hotbar,
  type HotbarEntry,
  type HotbarRejection,
  type HotbarSlotSnapshot,
} from './hotbar'
import {
  addLoot,
  dropItem,
  emptyInventory,
  equipItem,
  equipmentBonuses,
  inventorySnapshot,
  lootWeight,
  restoreInventory,
  totalWeight,
  unequipItem,
  type InventoryRejection,
  type InventorySnapshot,
  type InventoryState,
} from './inventory'
import type { EquipmentSlot, Items } from './items'
import { checkLootTable, groundItemSnapshot, placeOnGround, restoreGroundItems, rollLoot, savedGroundItems, type GroundItem, type GroundItemSnapshot } from './loot'
import { inSafeZone, portalAt, tileOf, type Point, type Tile } from './map'
import { monsterTurn } from './monster-ai'
import { attacked, calm, damaged, freeTileNear, monsterSnapshot, provoke, spawnMonster, spawnMonsters, type MonsterSnapshot, type MonsterState } from './monsters'
import { canStrike, chase, planRoute, walk, withinReach, type Mover } from './movement'
import { checkNpcStock, npcSnapshot, type NpcSnapshot } from './npcs'
import { Pathfinder } from './pathfinding'
import type { Random } from './random'
import { changeRates, defaultRates, scaledExp, type Rates, type RatesRejection } from './rates'
import { saveVersion, type SaveData } from './save'
import { buffedBonuses, buffSnapshots, checkSkillUse, skillSnapshots, type ActiveBuff, type BuffSnapshot, type SkillRejection, type Skills, type SkillSnapshot } from './skills'
import { checkStarterKit, giveStarterKit } from './starter-kit'
import { restoreStorage, storageSnapshot, type Storage, type StorageEntrySnapshot } from './storage'
import { runTownCommand, type TownCommand, type TownRejection } from './town-services'
import { checkWorld, mapOf, openingPlace, type MapId, type World } from './world'

/** 模擬的固定步長，外部給多少時間都切成這個大小推進。 */
export const STEP_MS = 10
/** 角色步行速度，單位為格／秒。 */
export const WALK_SPEED = 5

/** 一個步長內以 speed（格／秒）能走的距離。 */
const distancePerStep = (speed: number) => (speed * STEP_MS) / 1000

export type Command =
  | { readonly type: 'move'; readonly to: Tile }
  | { readonly type: 'attack'; readonly monsterId: number }
  | { readonly type: 'create-character'; readonly name: string; readonly points: Attributes }
  | { readonly type: 'allocate-points'; readonly points: Partial<Attributes> }
  /** 走到地上的道具旁撿起來（與它同格或相鄰）。 */
  | { readonly type: 'pick-up'; readonly groundItemId: number }
  | { readonly type: 'equip'; readonly itemId: string }
  | { readonly type: 'unequip'; readonly slot: EquipmentSlot }
  /** 把背包裡的道具丟在腳下；quantity 預設 1。 */
  | { readonly type: 'drop'; readonly itemId: string; readonly quantity?: number }
  /** 走到 NPC 旁邊，到了就發出 npc-interacted。 */
  | { readonly type: 'interact'; readonly npcId: string }
  /** 買賣與倉庫存取（quantity 預設 1）：要站在對應 NPC 旁邊。 */
  | TownCommand
  /** 設定快捷欄第 slot 格（0 起算，對應數字鍵 slot + 1）；entry 為 null 就清空。 */
  | { readonly type: 'set-hotbar'; readonly slot: number; readonly entry: HotbarEntry | null }
  /** 使用快捷欄第 slot 格的技能或消耗品。 */
  | { readonly type: 'use-hotbar'; readonly slot: number }
  /** 使用背包裡的一個消耗品（背包視窗的「使用」）；與快捷欄走同一套規則。 */
  | { readonly type: 'use-item'; readonly itemId: string }
  /** 用掉背包裡的一張回城卷軸，立刻回到城鎮。 */
  | { readonly type: 'return-to-town' }
  /** 開關休閒模式（見 GLOSSARY）：死亡只扣經驗，不降級、不掉裝備。存檔層級的設定。 */
  | { readonly type: 'set-casual-mode'; readonly enabled: boolean }
  /** 調整倍率（見 GLOSSARY）：只改給了的項目，立即生效；範圍見 rateRules，超出就整筆拒絕。存檔層級的設定。 */
  | ({ readonly type: 'set-rates' } & Partial<Rates>)
  /** 靜音（音效與背景音樂）；存檔層級的設定。建角畫面就有音樂，所以建角前也能下。 */
  | { readonly type: 'set-muted'; readonly muted: boolean }

export type RejectReason =
  | 'no-character'
  | 'character-exists'
  | 'monster-not-found'
  | 'ground-item-not-found'
  | 'npc-not-found'
  | TownRejection
  | HotbarRejection
  | SkillRejection
  | ConsumeRejection
  | CreationRejection
  | AllocationRejection
  | InventoryRejection
  | RatesRejection

export type CommandResult = { readonly ok: true } | { readonly ok: false; readonly reason: RejectReason }

export interface Snapshot {
  readonly timeMs: number
  /** 玩家目前所在的地圖（World.maps 的鍵）；怪物、NPC、地上道具都只列這張地圖的。 */
  readonly mapId: MapId
  /** 建角前為 null。 */
  readonly character: CharacterSnapshot | null
  readonly player: Point & {
    /** 移動中的最終目的格；沒有在走時為 null。 */
    readonly destination: Tile | null
    /** 正在追打的怪物 id；沒有攻擊目標時為 null。 */
    readonly target: number | null
    /** 正在走去撿的地上道具 id；沒有撿取目標時為 null。 */
    readonly pickupTarget: number | null
    /** 正在走去互動的 NPC id；沒有互動目標時為 null。 */
    readonly interactTarget: string | null
  }
  readonly monsters: readonly MonsterSnapshot[]
  readonly groundItems: readonly GroundItemSnapshot[]
  readonly inventory: InventorySnapshot
  readonly npcs: readonly NpcSnapshot[]
  /** 倉庫內容；不計入負重。 */
  readonly storage: readonly StorageEntrySnapshot[]
  /** 劍士的全部主動技能與各自的冷卻。 */
  readonly skills: readonly SkillSnapshot[]
  /** 生效中的增益與剩餘時間。 */
  readonly buffs: readonly BuffSnapshot[]
  /** 快捷欄各格（固定格數，空格為 null），道具格帶背包裡的數量。 */
  readonly hotbar: readonly HotbarSlotSnapshot[]
  readonly casualMode: boolean
  readonly muted: boolean
  readonly rates: Rates
}

export interface Game {
  /** 所有地圖的資料；目前這張是 world.maps[snapshot().mapId]。 */
  readonly world: World
  dispatch(command: Command): CommandResult
  advance(ms: number): void
  snapshot(): Snapshot
  /** 取走自上次呼叫後發生的事件（凍結陣列）並清空。 */
  drainEvents(): readonly GameEvent[]
  /** 目前可存的狀態；savedAt 由呼叫端給（核心不讀時鐘）。建角前沒有東西可存，回傳 null。 */
  save(savedAt: Date): SaveData | null
}

export interface GameOptions {
  readonly world: World
  /** 核心唯一的亂數來源；遊戲用時間種子，測試用固定種子。 */
  readonly random: Random
  /** 每張地圖的生成點引用的怪物種類資料。 */
  readonly monsterKinds: MonsterKinds
  /** 道具資料；掉寶表與存檔引用的道具 id 都以它為準。 */
  readonly items: Items
  /** 劍士的技能資料；快捷欄與存檔引用的技能 id 都以它為準。 */
  readonly skills: Skills
  /** 新角色的起始配備與快捷欄；沒給就是空手、快捷欄全空。 */
  readonly starterKit?: StarterKit
  /** 已通過 parseSave 驗證的存檔；沒有就是新遊戲。怪物不在存檔裡，一律依地圖重新生成。 */
  readonly save?: SaveData
}

/** 被擊殺的怪物排隊等重生；id 就是它的生成點序號 + 1。 */
interface PendingRespawn {
  readonly id: number
  readonly at: number
}

export function createGame({ world, random, monsterKinds, items, skills, starterKit, save }: GameOptions): Game {
  checkWorld(world, monsterKinds)
  for (const [kind, { loot }] of Object.entries(monsterKinds)) if (loot) checkLootTable(loot, items, kind)
  for (const map of Object.values(world.maps)) checkNpcStock(map, items)
  if (starterKit) checkStarterKit(starterKit, items, skills)
  /** 每張地圖各一組尋路；怪物的路徑不穿過安全區（城鎮）。 */
  const finders = new Map(Object.entries(world.maps).map(([id, other]) => [id, { player: new Pathfinder(other), monster: new Pathfinder(other, { avoidSafeZone: true }) }]))
  const playerActor: Actor = { kind: 'player' }
  const opening = openingPlace(world, save?.player)
  let mapId = opening.mapId
  let map = mapOf(world, mapId)
  function findersOf(id: MapId) {
    const found = finders.get(id)
    if (!found) throw new Error(`世界沒有這張地圖：${id}`)
    return found
  }
  let { player: pathfinder, monster: monsterPathfinder } = findersOf(mapId)
  let timeMs = 0
  let pending = 0
  let player: Mover = { position: opening.at, route: [], chaseGoal: null }
  let character: CharacterState | null = save ? { ...save.character, attributes: { ...save.character.attributes } } : null
  let target: number | null = null
  let pickupTarget: number | null = null
  let interactTarget: string | null = null
  let inventory = save ? restoreInventory(save.inventory, items) : emptyInventory
  let storage: Storage = save ? restoreStorage(save.storage, items) : []
  let hotbar: Hotbar = save ? restoreHotbar(save.hotbar, skills, items) : emptyHotbar
  /** 技能冷卻結束的模擬時間；沒有記錄就是可以用。 */
  let cooldowns: Readonly<Record<string, number>> = {}
  let buffs: readonly ActiveBuff[] = []
  let casualMode = save?.casualMode ?? false
  let muted = save?.muted ?? false
  let rates: Rates = save?.rates ?? defaultRates
  let ground: readonly GroundItem[] = save ? restoreGroundItems(save.groundItems, items, world, timeMs) : []
  let nextGroundId = ground.length + 1
  let nextAttackAt = 0
  let nextRegenAt = 0
  let events: GameEvent[] = []
  let monsters = spawnMonsters(map, monsterKinds)
  let respawns: readonly PendingRespawn[] = []
  /** 上一次對外報告的負重狀態；讀檔當下的狀態是起點，不發事件。 */
  let load = currentLoad()

  function emit(event: GameEvent) {
    events.push(freezeDeep(event))
  }

  function replaceMonster(updated: MonsterState) {
    monsters = monsters.map(monster => (monster.id === updated.id ? updated : monster))
  }

  /** 出手（無論命中）都算戰鬥，自然回復從此刻起重新等待。 */
  function enterCombat() {
    nextRegenAt = timeMs + regenRules.delayMs
  }

  /** 裝備與生效中增益提供的衍生數值加成。 */
  function bonusesFor(state: CharacterState, held: InventoryState): Partial<DerivedStats> {
    return buffedBonuses(equipmentBonuses(held, items), buffs, state.attributes, state.level)
  }

  function playerStats(state: CharacterState) {
    return deriveStats(state.attributes, state.level, bonusesFor(state, inventory))
  }

  function currentLoad(): LoadBand {
    return character ? loadBand(totalWeight(inventory, items), playerStats(character).carryCapacity) : 'normal'
  }

  /** 重量或上限變動後呼叫：負重狀態換檔就發一次事件。 */
  function reportLoad() {
    const now = currentLoad()
    if (now === load) return
    load = now
    emit({ type: 'encumbrance-changed', load: now })
  }

  function placeLoot(loot: GroundItem['loot'], at: Tile, lifetimeMs?: number): GroundItem {
    const item = placeOnGround(nextGroundId, mapId, loot, at, timeMs, lifetimeMs)
    nextGroundId += 1
    ground = [...ground, item]
    return item
  }

  function dropLoot(monster: MonsterState) {
    if (!monster.kindData.loot) return
    const at = tileOf(monster.position)
    for (const loot of rollLoot(monster.kindData.loot, items, random, rates)) {
      const item = placeLoot(loot, at)
      emit({ type: 'loot-dropped', groundItemId: item.id, loot, x: at.x, y: at.y })
    }
  }

  function pickUp(item: GroundItem, state: CharacterState) {
    pickupTarget = null
    if (!canCarry(totalWeight(inventory, items), lootWeight(items, item.loot), playerStats(state).carryCapacity)) {
      emit({ type: 'pickup-refused', groundItemId: item.id, loot: item.loot, reason: 'overweight' })
      return
    }
    ground = ground.filter(other => other.id !== item.id)
    inventory = addLoot(inventory, items, item.loot)
    emit({ type: 'picked-up', groundItemId: item.id, loot: item.loot })
  }

  function expireGround() {
    const gone = ground.filter(item => timeMs >= item.expiresAt)
    if (gone.length === 0) return
    ground = ground.filter(item => timeMs < item.expiresAt)
    for (const item of gone) emit({ type: 'item-expired', groundItemId: item.id, loot: item.loot })
    if (!ground.some(item => item.id === pickupTarget)) pickupTarget = null
  }

  function gainExperience(state: CharacterState, amount: number): CharacterState {
    const gain = grantExperience(state, amount)
    if (gain.credited > 0) emit({ type: 'exp-gained', amount: gain.credited })
    for (const newLevel of gain.levelsReached) emit({ type: 'level-up', newLevel, pointsGained: pointsForReaching(newLevel, state.highestLevel) })
    if (gain.levelsReached.includes(levelCap)) emit({ type: 'level-cap-reached' })
    if (gain.levelsReached.length > 0) emit({ type: 'save-due' })
    return gain.state
  }

  function kill(monster: MonsterState, state: CharacterState): CharacterState {
    monsters = monsters.filter(other => other.id !== monster.id)
    respawns = [...respawns, { id: monster.id, at: timeMs + monster.kindData.respawnMs }]
    target = null
    emit({ type: 'killed', monsterId: monster.id })
    const gained = gainExperience(state, scaledExp(monster.kindData.exp, rates))
    dropLoot(monster)
    return gained
  }

  /** 玩家對怪物出一次手（普攻或技能）：算命中與傷害，傷害再乘 damageMultiplier；怪物被激怒，打倒時結算。 */
  function hitMonster(state: CharacterState, monster: MonsterState, stats: DerivedStats, damageMultiplier = 1): CharacterState {
    enterCombat()
    const roll = rollAttack(random, stats, monster.kindData)
    const damage = Math.round(roll.damage * damageMultiplier)
    emit({ type: 'attack', attacker: playerActor, target: { kind: 'monster', id: monster.id }, hit: roll.hit, damage })
    const hurt = damaged(provoke(monster, timeMs), damage)
    if (hurt.hp <= 0) return kill(hurt, state)
    replaceMonster(hurt)
    return state
  }

  function playerAttack(state: CharacterState, monster: MonsterState): CharacterState {
    nextAttackAt = timeMs + characterRules.attackIntervalMs
    return hitMonster(state, monster, playerStats(state))
  }

  /** 把玩家放到某一格並解除所有鎖定（追擊、撿取、互動、移動路徑）。 */
  function placePlayer(at: Tile) {
    player = { position: at, route: [], chaseGoal: null }
    target = null
    pickupTarget = null
    interactTarget = null
  }

  /** 換到另一張地圖：怪物只存在於目前的地圖，進場時依生成點重新生成，之前排隊的重生一併作廢；地上的道具各留在自己的地圖。 */
  function enterMap(id: MapId, arrival: Tile) {
    mapId = id
    map = mapOf(world, id)
    ;({ player: pathfinder, monster: monsterPathfinder } = findersOf(id))
    placePlayer(arrival)
    monsters = spawnMonsters(map, monsterKinds)
    respawns = []
    emit({ type: 'map-changed', mapId: id, name: map.name })
  }

  /** 把玩家送回城鎮出生點；回城與死亡重生共用。已在城鎮那張地圖時只是回到出生點，怪物解除鎖定。 */
  function moveToTown() {
    if (mapId !== world.town) {
      enterMap(world.town, mapOf(world, world.town).spawn)
      return
    }
    placePlayer(map.spawn)
    monsters = monsters.map(calm)
  }

  /**
   * 死亡：先結算懲罰（扣經驗、可能降級、可能掉一件裝備在死亡地點），再回城鎮重生點，HP/MP 依新等級與剩下的裝備補滿；
   * 損失與掉落要撐過重新載入，所以最後發 save-due。
   */
  function die(state: CharacterState): CharacterState {
    const at = tileOf(player.position)
    const death = applyDeath(state, inventory, items, casualMode, random)
    inventory = death.inventory
    if (death.dropped) placeLoot(death.dropped, at, deathRules.gearLifetimeMs)
    const { dropped } = death
    emit({
      type: 'player-died',
      expLost: death.expLost,
      levelBefore: state.level,
      levelAfter: death.state.level,
      droppedItem: dropped?.itemId ?? null,
      droppedName: dropped?.name ?? null,
      droppedRarity: dropped?.rarity ?? null,
      mapId,
      tile: at,
    })
    moveToTown()
    emit({ type: 'save-due' })
    const stats = playerStats(death.state)
    return { ...death.state, hp: stats.hpMax, mp: stats.mpMax }
  }

  function returnToTown() {
    moveToTown()
    emit({ type: 'returned-to-town' })
    emit({ type: 'save-due' })
  }

  /** 用掉一個消耗品並套用效果；用藥不算戰鬥。 */
  function useItem(state: CharacterState, itemId: string): CommandResult {
    const used = consumeItem(inventory, items, itemId)
    if (!used.ok) return used
    inventory = used.inventory
    const { item, use } = used
    const restored = use.kind === 'restore' ? restore(state, use, playerStats(state)) : { state, hp: 0, mp: 0 }
    character = restored.state
    emit({ type: 'item-used', itemId, name: item.name, rarity: item.rarity, hp: restored.hp, mp: restored.mp })
    if (use.kind === 'return-to-town') returnToTown()
    return { ok: true }
  }

  /** 施放技能：先檢查冷卻、MP、（重擊）目標，通過才扣 MP、開始冷卻並生效。 */
  function useSkill(state: CharacterState, skillId: string): CommandResult {
    const skill = skills[skillId]
    if (!skill) return { ok: false, reason: 'unknown-skill' }
    const refused = checkSkillUse(skill, state.mp, cooldowns[skillId] ?? 0, timeMs)
    if (refused) return { ok: false, reason: refused }
    const { effect } = skill
    const monster = effect.kind === 'strike' ? monsters.find(other => other.id === target) : undefined
    if (effect.kind === 'strike' && !(monster && withinReach(map, player.position, monster.position))) return { ok: false, reason: 'no-target-in-range' }
    const paid = { ...state, mp: state.mp - skill.mpCost }
    cooldowns = { ...cooldowns, [skillId]: timeMs + skill.cooldownMs }
    emit({ type: 'skill-used', skillId, name: skill.name })
    if (effect.kind === 'strike' && monster) {
      const stats = playerStats(paid)
      character = hitMonster(paid, monster, { ...stats, hit: stats.hit + effect.hitBonus }, effect.damageMultiplier)
    } else if (effect.kind === 'buff') {
      buffs = [...buffs.filter(buff => buff.skillId !== skillId), { skillId, name: skill.name, effect, endsAt: timeMs + effect.durationMs }]
      character = paid
      emit({ type: 'buff-started', skillId, name: skill.name, durationMs: effect.durationMs })
    }
    return { ok: true }
  }

  function expireBuffs() {
    const ended = buffs.filter(buff => timeMs >= buff.endsAt)
    if (ended.length === 0) return
    buffs = buffs.filter(buff => timeMs < buff.endsAt)
    for (const { skillId, name } of ended) emit({ type: 'buff-ended', skillId, name })
  }

  function monsterAttack(state: CharacterState, monster: MonsterState): CharacterState {
    replaceMonster(attacked(monster, timeMs))
    enterCombat()
    const { hit, damage } = rollAttack(random, monster.kindData, playerStats(state))
    emit({ type: 'attack', attacker: { kind: 'monster', id: monster.id }, target: playerActor, hit, damage })
    const hurt = { ...state, hp: Math.max(0, state.hp - damage) }
    return hurt.hp === 0 ? die(hurt) : hurt
  }

  function playerAct(state: CharacterState): CharacterState {
    const monster = monsters.find(other => other.id === target)
    const distance = distancePerStep(WALK_SPEED)
    const wanted = ground.find(item => item.id === pickupTarget)
    if (!monster && wanted) {
      if (canStrike(map, player, wanted.tile)) pickUp(wanted, state)
      else player = chase(pathfinder, player, wanted.tile, distance)
      return state
    }
    const npc = map.npcs.find(other => other.id === interactTarget)
    if (!monster && npc) {
      if (canStrike(map, player, npc.at)) {
        interactTarget = null
        emit({ type: 'npc-interacted', npcId: npc.id, role: npc.role })
      } else {
        player = chase(pathfinder, player, npc.at, distance)
      }
      return state
    }
    if (!monster) {
      player = walk(player, distance)
      return state
    }
    if (canStrike(map, player, monster.position)) return timeMs >= nextAttackAt ? playerAttack(state, monster) : state
    player = chase(pathfinder, player, tileOf(monster.position), distance)
    return state
  }

  function monsterAct(state: CharacterState, monster: MonsterState): CharacterState {
    const turn = monsterTurn(monster, { map, pathfinder: monsterPathfinder, player: player.position, timeMs, stepDistance: distancePerStep })
    if (turn.attack) return monsterAttack(state, turn.monster)
    replaceMonster(turn.monster)
    return state
  }

  /** 重生時間到的怪物回到生成點；生成點被佔住就找附近最近的空格，半徑內都沒有就下一步再試。 */
  function respawnDue() {
    for (const entry of respawns.filter(({ at }) => timeMs >= at)) {
      const spawn = map.monsterSpawns[entry.id - 1]
      const occupied = [...monsters.map(monster => tileOf(monster.position)), tileOf(player.position)]
      const at = spawn && freeTileNear(map, spawn.at, occupied)
      if (!at) continue
      monsters = [...monsters, spawnMonster(map, monsterKinds, entry.id - 1, at)].sort((a, b) => a.id - b.id)
      respawns = respawns.filter(other => other !== entry)
      emit({ type: 'monster-respawned', monsterId: entry.id })
    }
  }

  /** 玩家走上場景切換點就換到目標地圖。 */
  function takePortal() {
    const portal = portalAt(map, player.position)
    if (portal) enterMap(portal.to, portal.arrival)
  }

  function regen(state: CharacterState): CharacterState {
    if (timeMs < nextRegenAt || load !== 'normal') return state
    nextRegenAt = timeMs + regenRules.intervalMs
    return regenerate(state, inSafeZone(map, player.position) ? regenRules.safeZoneMultiplier : 1)
  }

  function step() {
    timeMs += STEP_MS
    expireBuffs()
    expireGround()
    if (!character) return
    let state = playerAct(character)
    respawnDue()
    const here = mapId
    for (const { id } of monsters) {
      if (mapId !== here) break
      const monster = monsters.find(other => other.id === id)
      if (monster) state = monsterAct(state, monster)
    }
    character = regen(state)
    takePortal()
    reportLoad()
  }

  function savedInventory(): SaveData['inventory'] {
    const { gold, pack, equipment } = inventory
    return { gold, pack: pack.map(({ itemId, quantity }) => ({ itemId, quantity })), equipment: { ...equipment } }
  }

  function destination(): Tile | null {
    const last = player.route.at(-1)
    return last ? Object.freeze({ x: last.x, y: last.y }) : null
  }

  function execute(command: Command): CommandResult {
    switch (command.type) {
      case 'move':
        if (!character) return { ok: false, reason: 'no-character' }
        target = null
        pickupTarget = null
        interactTarget = null
        player = { ...player, route: planRoute(pathfinder, player.position, command.to), chaseGoal: null }
        return { ok: true }
      case 'attack': {
        if (!character) return { ok: false, reason: 'no-character' }
        if (!monsters.some(monster => monster.id === command.monsterId)) return { ok: false, reason: 'monster-not-found' }
        target = command.monsterId
        pickupTarget = null
        interactTarget = null
        player = { ...player, route: [], chaseGoal: null }
        return { ok: true }
      }
      case 'pick-up': {
        if (!character) return { ok: false, reason: 'no-character' }
        if (!ground.some(item => item.id === command.groundItemId && item.mapId === mapId)) return { ok: false, reason: 'ground-item-not-found' }
        target = null
        pickupTarget = command.groundItemId
        interactTarget = null
        player = { ...player, route: [], chaseGoal: null }
        return { ok: true }
      }
      case 'equip':
      case 'unequip': {
        if (!character) return { ok: false, reason: 'no-character' }
        const change = command.type === 'equip' ? equipItem(inventory, items, command.itemId) : unequipItem(inventory, items, command.slot)
        if (!change.ok) return change
        inventory = change.inventory
        change.events.forEach(emit)
        return { ok: true }
      }
      case 'drop': {
        if (!character) return { ok: false, reason: 'no-character' }
        const dropped = dropItem(inventory, items, command.itemId, command.quantity ?? 1)
        if (!dropped.ok) return dropped
        inventory = dropped.inventory
        const item = placeLoot(dropped.loot, tileOf(player.position))
        emit({ type: 'dropped', groundItemId: item.id, loot: dropped.loot })
        return { ok: true }
      }
      case 'interact': {
        if (!character) return { ok: false, reason: 'no-character' }
        if (!map.npcs.some(npc => npc.id === command.npcId)) return { ok: false, reason: 'npc-not-found' }
        target = null
        pickupTarget = null
        interactTarget = command.npcId
        player = { ...player, route: [], chaseGoal: null }
        return { ok: true }
      }
      case 'buy':
      case 'sell':
      case 'deposit':
      case 'withdraw': {
        if (!character) return { ok: false, reason: 'no-character' }
        const change = runTownCommand(command, { inventory, storage }, { map, items, position: player.position, capacity: playerStats(character).carryCapacity })
        if (!change.ok) return change
        ;({ inventory, storage } = change.state)
        change.events.forEach(emit)
        return { ok: true }
      }
      case 'set-hotbar': {
        if (!character) return { ok: false, reason: 'no-character' }
        const change = setHotbarSlot(hotbar, command.slot, command.entry, skills, items)
        if (!change.ok) return change
        hotbar = change.hotbar
        return { ok: true }
      }
      case 'use-hotbar': {
        if (!character) return { ok: false, reason: 'no-character' }
        const slot = hotbarEntryAt(hotbar, command.slot)
        if (!slot.ok) return slot
        return slot.entry.kind === 'skill' ? useSkill(character, slot.entry.skillId) : useItem(character, slot.entry.itemId)
      }
      case 'use-item':
        if (!character) return { ok: false, reason: 'no-character' }
        return useItem(character, command.itemId)
      case 'return-to-town': {
        if (!character) return { ok: false, reason: 'no-character' }
        const scroll = inventory.pack.find(({ itemId }) => items[itemId]?.use?.kind === 'return-to-town')
        return scroll ? useItem(character, scroll.itemId) : { ok: false, reason: 'item-not-found' }
      }
      case 'set-casual-mode':
        if (!character) return { ok: false, reason: 'no-character' }
        if (command.enabled !== casualMode) {
          casualMode = command.enabled
          emit({ type: 'save-due' })
        }
        return { ok: true }
      case 'set-muted':
        if (command.muted !== muted) {
          muted = command.muted
          emit({ type: 'save-due' })
        }
        return { ok: true }
      case 'set-rates': {
        if (!character) return { ok: false, reason: 'no-character' }
        const change = changeRates(rates, command)
        if (!change.ok) return change
        rates = change.rates
        if (change.changed) emit({ type: 'save-due' })
        return { ok: true }
      }
      case 'create-character': {
        if (character) return { ok: false, reason: 'character-exists' }
        const reason = checkCreation(command.name, command.points)
        if (reason) return { ok: false, reason }
        character = newCharacter(command.name, command.points)
        if (starterKit) {
          inventory = giveStarterKit(inventory, items, starterKit)
          hotbar = restoreHotbar(starterKit.hotbar, skills, items)
        }
        return { ok: true }
      }
      case 'allocate-points': {
        if (!character) return { ok: false, reason: 'no-character' }
        const reason = checkAllocation(command.points, character.unspentPoints)
        if (reason) return { ok: false, reason }
        character = allocatePoints(character, command.points)
        return { ok: true }
      }
    }
  }

  return {
    world,
    dispatch(command) {
      const result = execute(command)
      reportLoad()
      return result
    },
    advance(ms) {
      pending += ms
      while (pending >= STEP_MS) {
        pending -= STEP_MS
        step()
      }
    },
    snapshot() {
      return Object.freeze({
        timeMs,
        mapId,
        character: character && characterSnapshot(character, bonusesFor(character, inventory)),
        player: Object.freeze({ x: player.position.x, y: player.position.y, destination: destination(), target, pickupTarget, interactTarget }),
        monsters: Object.freeze(monsters.map(monsterSnapshot)),
        groundItems: Object.freeze(ground.filter(item => item.mapId === mapId).map(groundItemSnapshot)),
        inventory: inventorySnapshot(inventory, items, character, held => (character ? bonusesFor(character, held) : equipmentBonuses(held, items))),
        npcs: Object.freeze(map.npcs.map(npc => npcSnapshot(map, items, npc, player.position))),
        storage: storageSnapshot(storage, items),
        skills: skillSnapshots(skills, cooldowns, timeMs),
        buffs: buffSnapshots(buffs, timeMs),
        hotbar: hotbarSnapshot(hotbar, skills, cooldowns, timeMs, inventory.pack, items),
        casualMode,
        muted,
        rates: Object.freeze({ ...rates }),
      })
    },
    drainEvents() {
      const drained = Object.freeze(events)
      events = []
      return drained
    },
    save(savedAt) {
      if (!character) return null
      const { x, y } = tileOf(player.position)
      return { version: saveVersion, savedAt: savedAt.toISOString(), character: { ...character, attributes: { ...character.attributes } }, player: { mapId, x, y }, inventory: savedInventory(), storage: storage.map(({ itemId, quantity }) => ({ itemId, quantity })), hotbar: hotbar.map(entry => entry && { ...entry }), casualMode, muted, rates: { ...rates }, groundItems: savedGroundItems(ground, timeMs) }
    },
  }
}
