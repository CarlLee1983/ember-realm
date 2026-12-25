import { patrolExclusions } from './monster-patrol'
import { HitReactions } from './hit-reactions'
import type { HearthMark } from './hearth-ring'
import { defaultGender } from '../data/appearance'
import { characterRules } from '../data/character'
import { deathRules as defaultDeathRules, type DeathRules } from '../data/death'
import { reputationRules as defaultReputationRules, type ReputationRules } from '../data/reputation'
import { regenRules } from '../data/combat'
import type { ClassDef, Classes } from '../data/classes'
import { companionKinds as defaultCompanionKinds, companionRules as defaultCompanionRules, companionSlotRules as defaultCompanionSlotRules, type CompanionKinds, type CompanionRules, type CompanionSlotRules } from '../data/companions'
import type { MonsterKinds } from '../data/monsters'
import type { Quests } from '../data/quests'
import type { EnhancementData } from '../data/enhancement'
import type { EquipmentSlots } from '../data/equipment'
import type { WeaponTypes } from '../data/weapons'
import { clampVitals, deriveStats, type Attributes, type CharacterState, type DerivedStats } from './character'
import { blocksActing, loadBand, type LoadBand } from './encumbrance'
import { freezeDeep, type GameEvent } from './events'
import { emptyHotbar, restoreHotbar, type Hotbar } from './hotbar'
import { checkEnhancementData } from './enhancement'
import { checkGearData, equipmentBonuses, weaponProfile, type GearRules } from './equipment'
import { checkFireData } from './firing'
import { comboSpeedBonus } from './combo'
import { checkCompanionData, checkHireData } from './companion-check'
import { forms as defaultForms, formRules as defaultFormRules, type FormRules, type Forms } from '../data/forms'
import { checkFormData } from './form-check'
import { activeForm, wornGear, withFormModifiers } from './form-gear'
import { hireEntries as defaultHireEntries, hireRules as defaultHireRules, type HireEntries, type HireRules } from '../data/mercenaries'
import type { CompanionState } from './companions'
import { checkStatusData } from './status-data'
import { emptyInventory, restoreInventory, totalWeight, type InventoryState } from './inventory'
import type { Items } from './items'
import { checkLootTable, restoreGroundItems, type GroundItem } from './loot'
import type { GameMap, NpcRole } from './map'
import { monstersOnEntry, restoreRespawnTimers } from './bosses'
import type { MonsterState } from './monsters'
import type { Mover } from './movement'
import { checkLearningData, restoreLearned, skillSources, type SkillSource } from './learning'
import { checkNpcStock } from './npcs'
import { checkQuests } from './quest-check'
import { restoreFoundStairs } from './stairs'
import { restoreQuests } from './quest-state'
import { restoreCompanions, restoreForm } from './save-companions'
import type { QuestLog } from './quests'
import { restoreRecords } from './recovery'
import { giveStarterKit } from './starter-kit'
import { physicalMap, spaceOf } from './overland'
import { Pathfinder } from './pathfinding'
import type { Random } from './random'
import { defaultRates, type Rates } from './rates'
import type { SaveData } from './save'
import { restoreHireEffects, restoreResumeEffects } from './resume-effects'
import { buffedAttributes, buffedBonuses, type ActiveBuff, type Skills } from './skills'
import { learnedPassives, passiveBonuses } from './passives'
import { checkMonsterData, checkSkillData, monsterSpellSkills } from './skill-data'
import { noStatus, slowPercent, type StatusState } from './status'
import { restoreStorage, type Storage } from './storage'
import { mapOf, type MapId, type World } from './world'
import { checkWorld } from './world-check'
import { firstSettlement, openingPlace, settlementsOf, zoneAt } from './zones'

export interface GameOptions {
  readonly idlePatrol?: boolean
  readonly hitReactions?: boolean
  readonly autoCollectLoot?: boolean
  readonly world: World
  /** 核心唯一的亂數來源；遊戲用時間種子，測試用固定種子。 */
  readonly random: Random
  /** 每張地圖的生成點引用的怪物種類資料。 */
  readonly monsterKinds: MonsterKinds
  /** 道具資料；掉寶表與存檔引用的道具 id 都以它為準。 */
  readonly items: Items
  /** 技能資料；快捷欄與存檔引用的技能 id 都以它為準。 */
  readonly skills: Skills
  /** 職業資料；角色狀態與存檔引用的職業 id 都以它為準，必須含建角用的職業。 */
  readonly classes: Classes
  /** 武器類型資料；道具與職業引用的武器類型都以它為準。 */
  readonly weaponTypes: WeaponTypes
  /** 裝備欄位資料（十格加彈藥欄）；道具的欄位與存檔的裝備都以它為準。 */
  readonly equipmentSlots: EquipmentSlots
  /** 強化資料：階數上限、安全線、成功率與每階加成；道具實例的有效加成與存檔的強化階夾值都以它為準。 */
  readonly enhancement: EnhancementData
  /** 死亡規則表（分級倍率、豁免等級、基準比例與機率）；測試注入小表驗邊界，預設正式資料。 */
  readonly deathRules?: DeathRules
  /** 聲望規則表（上下限、門檻、各級倍率、贖罪）；預設正式資料。 */
  readonly reputationRules?: ReputationRules
  /** 等級任務表（見 src/data/quests.ts）；任務引用的職業、NPC、怪物與道具都以其他資料表為準，開局檢查。預設沒有任務。 */
  readonly quests?: Quests
  /** 據點必備的 NPC 角色（見 src/data/settlement-roles.ts）；每張據點地圖都要有，開局檢查。預設不要求（測試用的小世界）。 */
  readonly settlementRoles?: readonly NpcRole[]
  /** 同伴種類資料；召喚技能引用的種類 id 以它為準。預設正式資料，測試注入小表。 */
  readonly companionKinds?: CompanionKinds
  /** 同伴的行為與回復規則；預設正式資料。 */
  readonly companionRules?: CompanionRules
  /** 名額表與硬上限；預設正式資料。 */
  readonly companionSlotRules?: CompanionSlotRules
  /** 傭兵的雇用條目與規則；招募官的名單、雇用指令都以它為準。預設正式資料，測試注入小表。 */
  readonly hireEntries?: HireEntries
  readonly hireRules?: HireRules
  /** 形態資料與階對應的最低等級；變身卷軸與進入形態的技能引用的形態 id 都以它為準。預設正式資料，測試注入小表。 */
  readonly forms?: Forms
  readonly formRules?: FormRules
  /** 已通過 parseSave 驗證的存檔；沒有就是新遊戲。怪物不在存檔裡，一律依地圖重新生成。 */
  readonly save?: SaveData
  /** 從現有角色名單建角時帶入已驗證的共用倉庫。讀檔時以存檔內的倉庫為準。 */
  readonly sharedStorage?: SaveData['storage']
}

/** 被擊殺的怪物排隊等重生；id 就是它的生成點序號 + 1。 */
interface PendingRespawn {
  readonly id: number
  readonly at: number
}

interface MapFinders {
  readonly player: Pathfinder
  readonly monster: Pathfinder
  /** 同伴用：與玩家共用同步尋路器，允許穿過安全區。 */
  readonly companion: Pathfinder
}

/**
 * 一局遊戲的全部可變狀態；只有核心自己的模組持有並改寫它，外部只看得到 createGame 給的快照。
 * 各模組（fight、travel、abilities、tick、commands）都是對這個物件操作的函式，各管一塊規則。
 */
export interface Session {
  readonly patrolExclusions: ReturnType<typeof patrolExclusions> | null
  hitReactions: HitReactions | null
  readonly autoCollectLoot: boolean
  readonly world: World
  readonly random: Random
  readonly monsterKinds: MonsterKinds
  readonly items: Items
  readonly skills: Skills
  readonly classes: Classes
  readonly gear: GearRules
  readonly deathRules: DeathRules
  readonly reputationRules: ReputationRules
  readonly companionKinds: CompanionKinds
  readonly companionRules: CompanionRules
  readonly companionSlotRules: CompanionSlotRules
  readonly hireEntries: HireEntries
  readonly hireRules: HireRules
  readonly forms: Forms
  readonly formRules: FormRules
  /** 等級任務表。 */
  readonly quests: Quests
  /** 每個技能的書從哪裡拿得到（開局依世界與怪物資料算好）。 */
  readonly skillSources: Readonly<Record<string, readonly SkillSource[]>>
  /** 每個物理空間各一組尋路；怪物的路徑不穿過安全區（城鎮）。 */
  readonly finders: ReadonlyMap<MapId, MapFinders>
  mapId: MapId
  hearthMark?: HearthMark
  map: GameMap
  /** 玩家目前所在的練功區 id（據點地圖與不在任何區為 null）；跨區時用它判斷要不要發「區進入」。 */
  zoneId: string | null
  /** 到訪過的據點 id，依到訪的順序；新遊戲第一個據點就算到訪，存檔存它。 */
  visited: readonly string[]
  /** 找到過下樓口的地圖 id，依找到的順序；存檔存它。 */
  foundStairs: readonly string[]
  /** 等級任務的狀態（進行中帶擊殺計數、已完成）；沒有紀錄的任務是還沒接過或已放棄，存檔存它。 */
  questLog: QuestLog
  pathfinder: Pathfinder
  monsterPathfinder: Pathfinder
  companionPathfinder: Pathfinder
  timeMs: number
  player: Mover
  character: CharacterState | null
  target: number | null
  /** 玩家目前追擊路徑所用的射程。換招、換武器後即使目標沒換格也要重新尋路。 */
  pursuitRange: number | null
  /** 等到射程內或受擊硬直結束後再驗證施放（見 castSkill）；換行動目標就清掉，不存檔。 */
  pendingSkill: { readonly skillId: string; readonly waitFor: 'range' | 'recovery'; readonly monsterId?: number } | null
  pickupTarget: number | null
  interactTarget: string | null
  inventory: InventoryState
  trackedRecipeId?: string
  storage: Storage
  hotbar: Hotbar
  /** 已學會的技能 id，依學會的順序；降級與重置屬性都不影響。 */
  learned: readonly string[]
  /** 技能冷卻結束的模擬時間；沒有記錄就是可以用。 */
  cooldowns: Readonly<Record<string, number>>
  buffs: readonly ActiveBuff[]
  /** 玩家身上的狀態與護盾；死亡時清掉。續玩保留形態、護盾、隱身與連擊。 */
  playerStatus: StatusState
  casualMode: boolean
  muted: boolean
  rates: Rates
  ground: readonly GroundItem[]
  nextGroundId: number
  /** 普通攻擊與施法共用的下次出手時間（模擬毫秒）。 */
  nextAttackAt: number
  /** 施法動作結束的時間；之前不能再施放技能（castMs）。 */
  castEndsAt: number
  /** 身上的隱身是哪個技能施放的（解除時觸發它的 onBreak）；沒有隱身時沒有意義。 */
  stealthSource: string | null
  nextRegenAt: number
  events: GameEvent[]
  monsters: readonly MonsterState[]
  /** 同伴清單（依編號由小到大）；只有雇用來源的傭兵存檔（見 save-companions.ts），召喚物不存。 */
  companions: readonly CompanionState[]
  nextCompanionId: number
  respawns: readonly PendingRespawn[]
  /** 首領和指定獵物用穩定的生成點 id 跨區保留重生時間。存檔存剩餘毫秒。 */
  respawnAt: Readonly<Record<string, number>>
  /** 上一次對外報告的負重狀態；讀檔當下的狀態是起點，不發事件。 */
  load: LoadBand
}

/** 開局驗證資料表的一致性，再依存檔（或新遊戲）造出初始狀態。 */
export function createSession({ idlePatrol = false, hitReactions = false, autoCollectLoot = false, world, random, monsterKinds, items, skills, classes, weaponTypes, equipmentSlots, enhancement, deathRules = defaultDeathRules, reputationRules = defaultReputationRules, quests = [], settlementRoles = [], companionKinds = defaultCompanionKinds, companionRules = defaultCompanionRules, companionSlotRules = defaultCompanionSlotRules, hireEntries = defaultHireEntries, hireRules = defaultHireRules, forms = defaultForms, formRules = defaultFormRules, save, sharedStorage }: GameOptions): Session {
  checkWorld(world, monsterKinds, deathRules, settlementRoles)
  const gear = { items, slots: equipmentSlots, weaponTypes, enhancement }
  checkGearData(gear, classes)
  checkEnhancementData(gear, weaponTypes)
  if (save && !classes[save.character.classId]) throw new Error(`職業資料沒有存檔的職業：${save.character.classId}`)
  for (const [kind, { loot }] of Object.entries(monsterKinds)) if (loot) checkLootTable(loot, items, kind)
  for (const map of Object.values(world.maps)) checkNpcStock(map, items)
  checkQuests(quests, { world, monsterKinds, items, classes })
  checkLearningData(classes, skills, items)
  for (const [classId, classDef] of Object.entries(classes)) giveStarterKit(emptyInventory(equipmentSlots), gear, { classId, classDef, level: characterRules.startingLevel })
  const castable = { ...skills, ...monsterSpellSkills(monsterKinds) }
  checkFireData(castable, weaponTypes)
  checkStatusData(castable, items, weaponTypes)
  checkSkillData(castable, weaponTypes)
  checkMonsterData(monsterKinds)
  checkCompanionData({ kinds: companionKinds, rules: companionRules, slotRules: companionSlotRules, skills: castable })
  checkHireData({ kinds: companionKinds, entries: hireEntries, rules: hireRules, world })
  checkFormData({ forms, rules: formRules, skills: castable, items })
  const finders = new Map<string, MapFinders>()
  for (const id of Object.keys(world.maps)) {
    const space = spaceOf(world, id)
    if (finders.has(space)) continue
    const terrain = physicalMap(world, id)
    const player = new Pathfinder(terrain, { avoidPortals: Boolean(world.overland) })
    finders.set(space, { player, monster: new Pathfinder(terrain, { avoidSafeZone: true }), companion: player })
  }
  const opening = openingPlace(world, save?.player)
  const map = physicalMap(world, opening.mapId)
  const found = finders.get(spaceOf(world, opening.mapId))
  if (!found) throw new Error(`世界沒有這張地圖：${opening.mapId}`)
  const ground = save ? restoreGroundItems(save.groundItems, gear, world, 0) : []
  const learned = save ? restoreLearned(save.learnedSkills, skills, classes[save.character.classId]) : []
  const session: Session = {
    patrolExclusions: idlePatrol ? patrolExclusions(world) : null,
    hitReactions: hitReactions ? new HitReactions() : null,
    autoCollectLoot,
    world,
    random,
    monsterKinds,
    items,
    skills,
    classes,
    gear,
    deathRules,
    reputationRules,
    companionKinds,
    companionRules,
    companionSlotRules,
    hireEntries,
    hireRules,
    forms,
    formRules,
    quests,
    skillSources: skillSources(items, world, monsterKinds, quests),
    finders,
    mapId: opening.mapId,
    map,
    zoneId: map.settlement ? null : (zoneAt(world, opening.mapId, opening.at)?.id ?? null),
    visited: restoreVisited(world, opening.mapId, save?.visitedSettlements),
    foundStairs: restoreFoundStairs(world, save?.foundStairs),
    questLog: save ? restoreQuests(save.quests, quests) : {},
    pathfinder: found.player,
    monsterPathfinder: found.monster,
    companionPathfinder: found.companion,
    timeMs: 0,
    player: { position: opening.at, route: [], chaseGoal: null },
    character: save ? { ...save.character, gender: save.character.gender ?? defaultGender(save.character.classId), attributes: { ...save.character.attributes }, recoveryRecords: restoreRecords(save.character.recoveryRecords, deathRules.recovery) } : null,
    target: null,
    pursuitRange: null,
    pendingSkill: null,
    pickupTarget: null,
    interactTarget: null,
    inventory: save ? restoreInventory(save.inventory, gear) : emptyInventory(equipmentSlots),
    storage: restoreStorage(save?.storage ?? sharedStorage ?? [], gear),
    hotbar: save ? restoreHotbar(save.hotbar, skills, items, learned) : emptyHotbar,
    learned,
    cooldowns: {},
    buffs: [],
    playerStatus: noStatus,
    casualMode: save?.casualMode ?? false,
    muted: save?.muted ?? false,
    rates: save?.rates ?? defaultRates,
    ground,
    nextGroundId: ground.length + 1,
    nextAttackAt: 0,
    castEndsAt: 0,
    stealthSource: null,
    nextRegenAt: 0,
    events: [
      ...(save?.layoutMoveNotice ? [{ type: 'dungeon-layout-moved' } as const] : []),
      ...(save?.continentMoveNotice ? [{ type: 'continent-layout-moved' } as const] : []),
    ],
    monsters: [],
    companions: [],
    nextCompanionId: 1,
    respawns: [],
    respawnAt: save ? restoreRespawnTimers(save.bossRespawns, world, monsterKinds) : {},
    load: 'normal',
  }
  session.monsters = monstersOnEntry(session, opening.at)
  if (save) {
    const { resumeEffects } = save
    restoreForm(session, save.form)
    if (resumeEffects !== undefined) restoreResumeEffects(session, resumeEffects)
    restoreCompanions(session, save.companions)
    if (resumeEffects !== undefined) restoreHireEffects(session, resumeEffects)
  }
  if (session.character) session.character = clampVitals(session.character, playerStats(session, session.character))
  session.load = currentLoad(session)
  return session
}

/** 到訪清單：新遊戲只有第一個據點；存檔的清單丟掉資料表沒有的據點，玩家站的地圖是據點而清單沒有它就補進去（不發事件）。 */
function restoreVisited(world: World, mapId: MapId, saved: readonly string[] | undefined): readonly string[] {
  if (!saved) return [firstSettlement(world).id]
  const known = new Set(settlementsOf(world).map(settlement => settlement.id))
  const kept = saved.filter((id, index) => known.has(id) && saved.indexOf(id) === index)
  const here = mapOf(world, mapId).settlement?.id
  return here !== undefined && !kept.includes(here) ? [...kept, here] : kept
}

export function findersOf(s: Session, id: MapId): MapFinders {
  const found = s.finders.get(spaceOf(s.world, id))
  if (!found) throw new Error(`世界沒有這張地圖：${id}`)
  return found
}

export function emit(s: Session, event: GameEvent, absorbed = 0) {
  if (s.hitReactions && (event.type === 'attack' || event.type === 'counter-struck')) s.hitReactions.register(event, absorbed)
  s.events.push(freezeDeep(event))
}

/** 出手（無論命中）都算戰鬥，自然回復從此刻起重新等待。 */
export function enterCombat(s: Session) {
  s.nextRegenAt = s.timeMs + regenRules.delayMs
}

export function replaceMonster(s: Session, updated: MonsterState) {
  const index = s.monsters.findIndex(monster => monster.id === updated.id)
  if (index < 0 || s.monsters[index] === updated) return
  s.monsters = [...s.monsters.slice(0, index), updated, ...s.monsters.slice(index + 1)]
}

/** 職業 id 對到的職業資料；呼叫端已確認 id 在資料表裡（建角檢查、存檔解析），不在就是程式錯誤。 */
export function classById(s: Session, classId: string): ClassDef {
  const classDef = s.classes[classId]
  if (!classDef) throw new Error(`職業資料沒有：${classId}`)
  return classDef
}

/** 角色的職業資料；createSession 已確認存檔的職業在資料表裡。 */
export function classOf(s: Session, state: CharacterState): ClassDef {
  return classById(s, state.classId)
}

/** 角色目前的屬性：基礎屬性加上增益給的臨時屬性（只用來算衍生數值，不存檔、不影響配點）。 */
export function attributesOf(s: Session, state: CharacterState): Attributes {
  return buffedAttributes(state.attributes, s.buffs)
}

/**
 * 裝備、生效中增益與條件成立的被動提供的衍生數值加成；減速狀態從含裝備與增益的攻擊速度與移動速度扣掉它的百分比（與攻速加成同一組鍵）。
 * 形態的修正併在最後：攻擊百分比與增益的百分比同池相加，其餘是固定值與速度通道上的百分點（與減速相加），所以百分比不會互相相乘；
 * 形態的武器類別限制讓不可用的武器不計加成（見 wornGear）。被動的條件（HP 比例、武器類型）看 held 這組裝備與目前 HP。
 */
export function bonusesFor(s: Session, state: CharacterState, held: InventoryState): Partial<DerivedStats> {
  const form = activeForm(s)
  const unformed = unformedBonuses(s, state, wornGear(s, held), form?.def.modifiers.attackPercent ?? 0)
  const combo = comboSpeedBonus(s.playerStatus)
  const bonuses = combo === 0 ? unformed : { ...unformed, attackSpeed: (unformed.attackSpeed ?? 0) + combo }
  return form ? withFormModifiers(bonuses, form.def.modifiers) : bonuses
}

/** 形態以外的加成（見 bonusesFor）；formAttackPercent 與增益的百分比同一池相加，held 已經過形態的武器類別限制。 */
function unformedBonuses(s: Session, state: CharacterState, held: InventoryState, formAttackPercent: number): Partial<DerivedStats> {
  const classDef = classOf(s, state)
  const attributes = attributesOf(s, state)
  const bonuses = buffedBonuses(equipmentBonuses(held, s.gear), s.buffs, attributes, state.level, classDef, formAttackPercent)
  const passives = learnedPassives(s.skills, s.learned)
  const slow = slowPercent(s.playerStatus)
  if (slow === 0 && passives.length === 0) return bonuses
  const stats = deriveStats(attributes, state.level, classDef, bonuses)
  const passive = passiveBonuses(bonuses, passives, { hp: state.hp, hpMax: stats.hpMax, weaponType: weaponProfile(held, s.gear).typeId })
  if (slow === 0) return passive
  const slowed = (key: 'attackSpeed' | 'moveSpeed') => (passive[key] ?? 0) - Math.floor((stats[key] * slow) / 100)
  return { ...passive, attackSpeed: slowed('attackSpeed'), moveSpeed: slowed('moveSpeed') }
}

/** 這個角色穿著 held 的裝備時的衍生數值。 */
export function statsWith(s: Session, state: CharacterState, held: InventoryState): DerivedStats {
  return deriveStats(attributesOf(s, state), state.level, classOf(s, state), bonusesFor(s, state, held))
}

interface StatsMemo {
  readonly attributes: Attributes
  readonly classId: string
  readonly level: number
  readonly hp: number
  readonly equipment: InventoryState['equipment']
  readonly buffs: Session['buffs']
  readonly status: Session['playerStatus']
  readonly learned: Session['learned']
  readonly stats: DerivedStats
}

const statsMemos = new WeakMap<Session, StatsMemo>()

/**
 * 玩家目前的衍生數值。核心每一步會呼叫幾十次，而輸入（角色、背包、增益、狀態、已學技能）都是整份替換、不原地改，
 * 所以以角色的屬性參照、職業、等級、HP（被動的條件會看 HP）加上身上裝備（背包的限時道具每步都會換新物件，不影響數值）、增益、狀態、已學技能的參照為鍵，快取最近一次的結果；任何一項換了就重算，不需要另外的失效點。
 */
export function playerStats(s: Session, state: CharacterState): DerivedStats {
  const memo = statsMemos.get(s)
  if (memo && memo.attributes === state.attributes && memo.classId === state.classId && memo.level === state.level && memo.hp === state.hp && memo.equipment === s.inventory.equipment && memo.buffs === s.buffs && memo.status === s.playerStatus && memo.learned === s.learned) return memo.stats
  const stats = statsWith(s, state, s.inventory)
  statsMemos.set(s, { attributes: state.attributes, classId: state.classId, level: state.level, hp: state.hp, equipment: s.inventory.equipment, buffs: s.buffs, status: s.playerStatus, learned: s.learned, stats })
  return stats
}

// 指定法術的追擊路徑只供這一次施法使用，和普攻鎖定分開。
export function clearPendingSkill(s: Session) {
  if (s.pendingSkill?.monsterId !== undefined && s.pendingSkill.waitFor === 'range') {
    s.player = { ...s.player, route: [], chaseGoal: null }
  }
  s.pendingSkill = null
}

function currentLoad(s: Session): LoadBand {
  return s.character ? loadBand(totalWeight(s.inventory, s.items), playerStats(s, s.character).carryCapacity, classOf(s, s.character).expeditionCarry) : 'normal'
}

/** 重量或上限變動後呼叫：負重狀態換檔就發一次事件。 */
export function reportLoad(s: Session) {
  const now = currentLoad(s)
  if (now === s.load) return
  const from = s.load
  s.load = now
  if (blocksActing(now) && !blocksActing(from)) {
    s.target = null
    clearPendingSkill(s)
  }
  emit(s, { type: 'encumbrance-changed', from, load: now })
}
