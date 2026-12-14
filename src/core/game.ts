import { characterRules } from '../data/character'
import { regenRules } from '../data/combat'
import type { MonsterKinds } from '../data/monsters'
import {
  allocatePoints,
  characterSnapshot,
  checkAllocation,
  checkCreation,
  deriveStats,
  grantExperience,
  levelCap,
  newCharacter,
  regenerate,
  type AllocationRejection,
  type Attributes,
  type CharacterSnapshot,
  type CharacterState,
  type CreationRejection,
} from './character'
import { rollAttack } from './combat'
import { canCarry, loadBand, type LoadBand } from './encumbrance'
import { freezeDeep, type Actor, type GameEvent } from './events'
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
} from './inventory'
import type { EquipmentSlot, Items } from './items'
import { checkLootTable, groundItemSnapshot, placeOnGround, rollLoot, type GroundItem, type GroundItemSnapshot } from './loot'
import { inSafeZone, terrainAt, tileOf, walkable, type GameMap, type Point, type Tile } from './map'
import { attacked, calm, damaged, monsterSnapshot, provoke, spawnMonsters, type MonsterSnapshot, type MonsterState } from './monsters'
import { canStrike, chase, planRoute, walk, type Mover } from './movement'
import { checkNpcStock, npcSnapshot, type NpcSnapshot } from './npcs'
import { Pathfinder } from './pathfinding'
import type { Random } from './random'
import { saveVersion, type SaveData } from './save'
import { restoreStorage, storageSnapshot, type Storage, type StorageEntrySnapshot } from './storage'
import { runTownCommand, type TownCommand, type TownRejection } from './town-services'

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

export type RejectReason =
  | 'no-character'
  | 'character-exists'
  | 'monster-not-found'
  | 'ground-item-not-found'
  | 'npc-not-found'
  | TownRejection
  | CreationRejection
  | AllocationRejection
  | InventoryRejection

export type CommandResult = { readonly ok: true } | { readonly ok: false; readonly reason: RejectReason }

export interface Snapshot {
  readonly timeMs: number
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
}

export interface Game {
  readonly map: GameMap
  dispatch(command: Command): CommandResult
  advance(ms: number): void
  snapshot(): Snapshot
  /** 取走自上次呼叫後發生的事件（凍結陣列）並清空。 */
  drainEvents(): readonly GameEvent[]
  /** 目前可存的狀態；savedAt 由呼叫端給（核心不讀時鐘）。建角前沒有東西可存，回傳 null。 */
  save(savedAt: Date): SaveData | null
}

export interface GameOptions {
  readonly map: GameMap
  /** 核心唯一的亂數來源；遊戲用時間種子，測試用固定種子。 */
  readonly random: Random
  /** 生成點引用的怪物種類資料。 */
  readonly monsterKinds: MonsterKinds
  /** 道具資料；掉寶表與存檔引用的道具 id 都以它為準。 */
  readonly items: Items
  /** 已通過 parseSave 驗證的存檔；沒有就是新遊戲。怪物不在存檔裡，一律依地圖重新生成。 */
  readonly save?: SaveData
}

/** 存檔裡的位置若在這張地圖上走不到（地圖改版、被竄改），回到出生點。 */
function restoredPosition(map: GameMap, saved: Tile): Tile {
  const terrain = terrainAt(map, saved)
  return terrain && walkable[terrain] ? { x: saved.x, y: saved.y } : map.spawn
}

export function createGame({ map, random, monsterKinds, items, save }: GameOptions): Game {
  for (const [kind, { loot }] of Object.entries(monsterKinds)) if (loot) checkLootTable(loot, items, kind)
  checkNpcStock(map, items)
  const pathfinder = new Pathfinder(map)
  /** 怪物的路徑不穿過安全區（城鎮）。 */
  const monsterPathfinder = new Pathfinder(map, { avoidSafeZone: true })
  const playerActor: Actor = { kind: 'player' }
  let timeMs = 0
  let pending = 0
  let player: Mover = { position: save ? restoredPosition(map, save.player) : map.spawn, route: [], chaseGoal: null }
  let character: CharacterState | null = save ? { ...save.character, attributes: { ...save.character.attributes } } : null
  let target: number | null = null
  let pickupTarget: number | null = null
  let interactTarget: string | null = null
  let inventory = save ? restoreInventory(save.inventory, items) : emptyInventory
  let storage: Storage = save ? restoreStorage(save.storage, items) : []
  let ground: readonly GroundItem[] = []
  let nextGroundId = 1
  let nextAttackAt = 0
  let nextRegenAt = 0
  let events: GameEvent[] = []
  let monsters = spawnMonsters(map, monsterKinds)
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

  function playerStats(state: CharacterState) {
    return deriveStats(state.attributes, state.level, equipmentBonuses(inventory, items))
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

  function placeLoot(loot: GroundItem['loot'], at: Tile): GroundItem {
    const item = placeOnGround(nextGroundId, loot, at, timeMs)
    nextGroundId += 1
    ground = [...ground, item]
    return item
  }

  function dropLoot(monster: MonsterState) {
    if (!monster.kindData.loot) return
    const at = tileOf(monster.position)
    for (const loot of rollLoot(monster.kindData.loot, items, random)) {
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
    for (const newLevel of gain.levelsReached) emit({ type: 'level-up', newLevel })
    if (gain.levelsReached.includes(levelCap)) emit({ type: 'level-cap-reached' })
    if (gain.levelsReached.length > 0) emit({ type: 'save-due' })
    return gain.state
  }

  function kill(monster: MonsterState, state: CharacterState): CharacterState {
    monsters = monsters.filter(other => other.id !== monster.id)
    target = null
    emit({ type: 'killed', monsterId: monster.id })
    const gained = gainExperience(state, monster.kindData.exp)
    dropLoot(monster)
    return gained
  }

  function playerAttack(state: CharacterState, monster: MonsterState): CharacterState {
    nextAttackAt = timeMs + characterRules.attackIntervalMs
    enterCombat()
    const { hit, damage } = rollAttack(random, playerStats(state), monster.kindData)
    emit({ type: 'attack', attacker: playerActor, target: { kind: 'monster', id: monster.id }, hit, damage })
    const hurt = damaged(provoke(monster, timeMs), damage)
    if (hurt.hp <= 0) return kill(hurt, state)
    replaceMonster(hurt)
    return state
  }

  /** 暫行規則（ticket 10 才有死亡懲罰）：城鎮重生點滿血復活，怪物解除鎖定，無任何損失。 */
  function respawn(state: CharacterState): CharacterState {
    emit({ type: 'player-died' })
    player = { position: map.spawn, route: [], chaseGoal: null }
    target = null
    pickupTarget = null
    interactTarget = null
    monsters = monsters.map(calm)
    return { ...state, hp: playerStats(state).hpMax }
  }

  function monsterAttack(state: CharacterState, monster: MonsterState): CharacterState {
    replaceMonster(attacked(monster, timeMs))
    enterCombat()
    const { hit, damage } = rollAttack(random, monster.kindData, playerStats(state))
    emit({ type: 'attack', attacker: { kind: 'monster', id: monster.id }, target: playerActor, hit, damage })
    const hurt = { ...state, hp: Math.max(0, state.hp - damage) }
    return hurt.hp === 0 ? respawn(hurt) : hurt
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
    if (monster.mode === 'idle') return state
    if (inSafeZone(map, player.position)) {
      replaceMonster(calm(monster))
      return state
    }
    if (canStrike(map, monster, player.position)) return timeMs >= monster.nextAttackAt ? monsterAttack(state, monster) : state
    replaceMonster({ ...monster, ...chase(monsterPathfinder, monster, tileOf(player.position), distancePerStep(monster.kindData.moveSpeed)) })
    return state
  }

  function regen(state: CharacterState): CharacterState {
    if (timeMs < nextRegenAt || load !== 'normal') return state
    nextRegenAt = timeMs + regenRules.intervalMs
    return regenerate(state, inSafeZone(map, player.position) ? regenRules.safeZoneMultiplier : 1)
  }

  function step() {
    timeMs += STEP_MS
    expireGround()
    if (!character) return
    let state = playerAct(character)
    for (const { id } of monsters) {
      const monster = monsters.find(other => other.id === id)
      if (monster) state = monsterAct(state, monster)
    }
    character = regen(state)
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
        if (!ground.some(item => item.id === command.groundItemId)) return { ok: false, reason: 'ground-item-not-found' }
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
      case 'create-character': {
        if (character) return { ok: false, reason: 'character-exists' }
        const reason = checkCreation(command.name, command.points)
        if (reason) return { ok: false, reason }
        character = newCharacter(command.name, command.points)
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
    map,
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
        character: character && characterSnapshot(character, equipmentBonuses(inventory, items)),
        player: Object.freeze({ x: player.position.x, y: player.position.y, destination: destination(), target, pickupTarget, interactTarget }),
        monsters: Object.freeze(monsters.map(monsterSnapshot)),
        groundItems: Object.freeze(ground.map(groundItemSnapshot)),
        inventory: inventorySnapshot(inventory, items, character),
        npcs: Object.freeze(map.npcs.map(npc => npcSnapshot(map, items, npc, player.position))),
        storage: storageSnapshot(storage, items),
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
      return { version: saveVersion, savedAt: savedAt.toISOString(), character: { ...character, attributes: { ...character.attributes } }, player: { x, y }, inventory: savedInventory(), storage: storage.map(({ itemId, quantity }) => ({ itemId, quantity })) }
    },
  }
}
