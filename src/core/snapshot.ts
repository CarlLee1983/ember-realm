import type { HearthMark } from './hearth-ring'
import { sameSpace, spaceOf, toLocal } from './overland'
import { bossSnapshots, savedRespawnTimers, type BossSnapshot } from './bosses'
import { characterSnapshot, type CharacterSnapshot } from './character'
import { companionSlotsOf, type CompanionSlots } from './companion-slots'
import { companionSnapshots, type CompanionSnapshot } from './companion-snapshot'
import { freezeDeep } from './events'
import { activeForm, playerWeapon } from './form-gear'
import { formSnapshot, type FormSnapshot } from './form-snapshot'
import { hotbarSnapshot, type HotbarSlotSnapshot } from './hotbar'
import { inventorySnapshot, type InventorySnapshot } from './inventory'
import { classSkillSnapshots, learnInfo, type ClassSkillSnapshot } from './learning'
import { groundItemSnapshot, savedGroundItems, type GroundItemSnapshot } from './loot'
import type { DeathGrade } from '../data/death'
import { tileOf, type Point, type Tile } from './map'
import { monsterSnapshot, type MonsterSnapshot } from './monsters'
import { hireOffersOf } from './hiring'
import { npcSnapshot, type NpcSnapshot } from './npcs'
import { questSnapshots, savedQuests, type QuestSnapshot } from './quest-state'
import type { Rates } from './rates'
import { reputationTier } from './reputation'
import { continentLayoutVersion, dungeonLayoutVersion, experienceCurveVersion, mineLayoutVersion, saveVersion, sluiceLayoutVersion, templeLayoutVersion, towerLayoutVersion, type SaveData } from './save'
import { savedCompanions, savedForm } from './save-companions'
import { attributesOf, bonusesFor, classOf, statsWith, type Session } from './session'
import { captureResumeEffects } from './resume-effects'
import { buffSnapshots, skillSnapshots, type BuffSnapshot, type SkillSnapshot } from './skills'
import { statusSnapshots, strengthOf, type StatusSnapshot } from './status'
import { storageRules } from '../data/storage'
import { boatRules } from '../data/boat'
import { slotsUsed, storageSnapshot, type StorageEntrySnapshot } from './storage'
import { mapOf, type MapId } from './world'
import { boundSettlement, deathGradeAt, settlementsOf, zoneAt } from './zones'

export interface Snapshot {
  readonly timeMs: number
  /** 玩家目前所在的區域（World.maps 的鍵）。 */
  readonly mapId: MapId
  readonly hearthMark?: HearthMark
  /** 啟用連續戶外時，怪物、NPC、地上道具共享的物理空間。 */
  readonly spaceId?: string
  /** 玩家目前位置的死亡分級（畫面標示用，不自己判斷安全區矩形）。 */
  readonly deathGrade: DeathGrade
  /** 世界裡的據點（第一個在最前）：visited 是到訪過（傳送清單只列到訪的）、fee 是傳送到那裡的傳送費、here 是玩家站的地圖就是這個據點。 */
  readonly settlements: readonly SettlementSnapshot[]
  /** 找到過下樓口的地圖 id；小地圖與世界地圖據此決定下樓口標不標（見 revealedConnections）。 */
  readonly foundStairs: readonly string[]
  /** 玩家所在的練功區與它的等級段；據點地圖為 null。 */
  readonly zone: ZoneSnapshot | null
  /** 玩家目前位置綁定的據點 id（回城卷軸與死亡重生的去處；據點地圖是自己）。 */
  readonly boundSettlement: string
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
  /** 同伴（編號由小到大，含待生成的）；召喚物與傭兵同一份清單。 */
  readonly companions: readonly CompanionSnapshot[]
  /** 同伴名額：已用格數與總額（等級、職業與統御加成、硬上限），畫面預覽與按鈕狀態用。 */
  readonly companionSlots: CompanionSlots
  /** 世界裡每個首領生成點的狀態（可出現或計時中，計時中帶剩餘毫秒）；畫面只顯示目前地圖的。 */
  readonly bosses: readonly BossSnapshot[]
  /** 玩家職業的每個等級任務（依任務表的順序）：狀態、目標與進度、任務 NPC 與獎勵；NPC 對話與任務紀錄視窗依它出現按鈕，畫面不自己判定規則。建角前為空。 */
  readonly quests: readonly QuestSnapshot[]
  readonly groundItems: readonly GroundItemSnapshot[]
  readonly inventory: InventorySnapshot
  readonly trackedRecipeId?: string
  readonly npcs: readonly NpcSnapshot[]
  /** 倉庫內容；不計入負重。 */
  readonly storage: readonly StorageEntrySnapshot[]
  /** 倉庫已用格數、格數上限與每次領取的手續費。 */
  readonly storageInfo: { readonly used: number; readonly limit: number; readonly withdrawFee: number }
  /** 已學會的技能（依學會的順序）與各自的冷卻；建角前為空。 */
  readonly skills: readonly SkillSnapshot[]
  /** 角色職業的全部技能：最低學習等級、已學／可學／等級不足的狀態與書的來源（技能視窗分已學與未學兩區用）；建角前為空。 */
  readonly classSkills: readonly ClassSkillSnapshot[]
  /** 生效中的增益與剩餘時間。 */
  readonly buffs: readonly BuffSnapshot[]
  /** 玩家身上的狀態（含護盾）：種類、強度與剩餘時間。 */
  readonly statuses: readonly StatusSnapshot[]
  readonly castRemainingMs?: number
  /** 目前的形態（外觀、修正、技能集規則與剩餘時間）；沒有形態為 null。形態的剩餘時間會存檔。 */
  readonly form: FormSnapshot | null
  /** 護盾目前還能吸收多少傷害；沒有護盾為 0（畫面疊在血條上）。 */
  readonly shield: number
  /** 快捷欄各格（固定格數，空格為 null），道具格帶背包裡的數量。 */
  readonly hotbar: readonly HotbarSlotSnapshot[]
  readonly casualMode: boolean
  readonly muted: boolean
  readonly rates: Rates
}

export interface SettlementSnapshot {
  readonly id: string
  readonly name: string
  readonly visited: boolean
  readonly fee: number
  readonly here: boolean
}

export interface ZoneSnapshot {
  readonly id: string
  readonly name: string
  readonly levels: { readonly from: number; readonly to: number }
}

function settlementSnapshots(s: Session): readonly SettlementSnapshot[] {
  return Object.freeze(settlementsOf(s.world).map(({ id, name, teleportFee }) => Object.freeze({ id, name, visited: s.visited.includes(id), fee: teleportFee, here: s.map.settlement?.id === id })))
}

function zoneSnapshot(s: Session): ZoneSnapshot | null {
  const zone = s.map.settlement ? undefined : zoneAt(s.world, s.mapId, s.player.position)
  return zone ? Object.freeze({ id: zone.id, name: zone.name, levels: Object.freeze({ from: zone.levels.from, to: zone.levels.to }) }) : null
}

function destination(s: Session): Tile | null {
  const last = s.player.route.at(-1)
  return last ? Object.freeze({ x: last.x, y: last.y }) : null
}

export function buildSnapshot(s: Session): Snapshot {
  const { character } = s
  return Object.freeze({
    timeMs: s.timeMs,
    mapId: s.mapId,
    ...(s.hearthMark && { hearthMark: Object.freeze({ ...s.hearthMark }) }),
    ...(s.world.overland && { spaceId: spaceOf(s.world, s.mapId) }),
    deathGrade: deathGradeAt(s.world, s.mapId, s.player.position),
    settlements: settlementSnapshots(s),
    foundStairs: Object.freeze([...s.foundStairs]),
    zone: zoneSnapshot(s),
    boundSettlement: boundSettlement(s.world, s.mapId, s.player.position).id,
    character: character && characterSnapshot(character, classOf(s, character), bonusesFor(s, character, s.inventory), attributesOf(s, character), reputationTier(s.reputationRules, character.reputation)),
    player: Object.freeze({ x: s.player.position.x, y: s.player.position.y, destination: destination(s), target: s.target, pickupTarget: s.pickupTarget, interactTarget: s.interactTarget }),
    monsters: Object.freeze(s.monsters.map(monster => monsterSnapshot(monster, s.timeMs))),
    companions: companionSnapshots(s),
    companionSlots: Object.freeze(companionSlotsOf(s)),
    bosses: bossSnapshots(s),
    quests: questSnapshots(s),
    groundItems: Object.freeze(s.ground.filter(item => sameSpace(s.world, item.mapId, s.mapId)).map(groundItemSnapshot)),
    ...(s.trackedRecipeId ? { trackedRecipeId: s.trackedRecipeId } : {}),
    inventory: inventorySnapshot(
      s.inventory,
      s.gear,
      character && (held => statsWith(s, character, held)),
      character && (itemId => learnInfo(s.items, s.skills, classOf(s, character), character.level, s.learned, itemId)),
      character ? classOf(s, character).expeditionCarry : undefined,
    ),
    npcs: Object.freeze(s.map.npcs.map(npc => npcSnapshot(s.map, s.items, npc, s.player.position, { highestLevel: character?.highestLevel ?? 0, reputation: character?.reputation ?? 0 }, s.reputationRules, npc.role === 'recruiter' ? hireOffersOf(s, npc.offers) : [], npc.role === 'ferryman' ? { name: mapOf(s.world, npc.to).name, fare: boatRules.fare } : null))),
    storage: storageSnapshot(s.storage, s.gear),
    storageInfo: Object.freeze({ used: slotsUsed(s.storage), limit: storageRules.slotLimit, withdrawFee: storageRules.withdrawFee }),
    skills: skillSnapshots(s.skills, s.learned, s.cooldowns, s.timeMs),
    classSkills: Object.freeze(character ? classSkillSnapshots(classOf(s, character), s.skills, character.level, s.learned, s.skillSources, { weaponTypeId: playerWeapon(s).typeId, form: activeForm(s) }).map(entry => freezeDeep(entry)) : []),
    buffs: buffSnapshots(s.buffs, s.timeMs),
    statuses: statusSnapshots(s.playerStatus, s.timeMs),
    ...(s.castEndsAt > s.timeMs ? { castRemainingMs: s.castEndsAt - s.timeMs } : {}),
    form: formSnapshot(s),
    shield: strengthOf(s.playerStatus, 'shield'),
    hotbar: hotbarSnapshot(s.hotbar, s.skills, s.cooldowns, s.timeMs, s.inventory.pack, s.items, activeForm(s)),
    casualMode: s.casualMode,
    muted: s.muted,
    rates: Object.freeze({ ...s.rates }),
  })
}

function savedInventory({ inventory }: Session): SaveData['inventory'] {
  const { gold, pack, equipment, ammo } = inventory
  return {
    gold,
    pack: pack.map(({ itemId, enhancement, quantity, remainingMs }) => ({ itemId, enhancement, quantity, ...(remainingMs === undefined ? {} : { remainingMs }) })),
    equipment: Object.fromEntries(Object.entries(equipment).map(([slotId, cells]) => [slotId, cells.map(cell => cell && { itemId: cell.itemId, enhancement: cell.enhancement })])),
    ammo: ammo && { ...ammo },
  }
}

/** 目前可存的狀態；建角前沒有東西可存，回傳 null。 */
export function buildSave(s: Session, savedAt: Date): SaveData | null {
  if (!s.character) return null
  const { character } = s
  const { x, y } = toLocal(s.world, s.mapId, tileOf(s.player.position))
  return {
    version: saveVersion,
    experienceCurveVersion,
    dungeonLayoutVersion,
    mineLayoutVersion,
    templeLayoutVersion,
    sluiceLayoutVersion,
    towerLayoutVersion,
    // 提示還在事件流裡（場景還沒載入完）就寫檔，例如關閉分頁：旗標要留著。
    ...(s.events.some(event => event.type === 'dungeon-layout-moved') ? { layoutMoveNotice: true as const } : {}),
    continentLayoutVersion,
    ...(s.events.some(event => event.type === 'continent-layout-moved') ? { continentMoveNotice: true as const } : {}),
    savedAt: savedAt.toISOString(),
    character: { ...character, attributes: { ...character.attributes }, recoveryRecords: character.recoveryRecords.map(record => ({ ...record })) },
    player: { mapId: s.mapId, x, y },
    inventory: savedInventory(s),
    storage: s.storage.map(({ itemId, enhancement, quantity }) => ({ itemId, enhancement, quantity })),
    hotbar: s.hotbar.map(entry => entry && { ...entry }),
    companions: savedCompanions(s),
    form: savedForm(s),
    resumeEffects: captureResumeEffects(s),
    learnedSkills: [...s.learned],
    casualMode: s.casualMode,
    muted: s.muted,
    rates: { ...s.rates },
    groundItems: savedGroundItems(s.world, s.ground, s.timeMs),
    visitedSettlements: [...s.visited],
    ...(s.foundStairs.length ? { foundStairs: [...s.foundStairs] } : {}),
    bossRespawns: { ...savedRespawnTimers(s) },
    quests: savedQuests(s.questLog),
  }
}
