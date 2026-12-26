import { z } from 'zod'
import { savedId } from './save-id'
import { experienceCurveRules, growthRules } from '../data/character'
import { deathRules } from '../data/death'
import { satietyRules } from '../data/satiety'
import { shopRules } from '../data/shop'
import { storageRules } from '../data/storage'
import { reputationRules } from '../data/reputation'
import type { Classes } from '../data/classes'
import { hotbarSize } from '../data/hotbar'
import { hireRules } from '../data/mercenaries'
import { isValidName } from './character'
import { expToNextLevel, levelCap, totalExperience } from './experience'
import { equipmentBonuses, type GearRules } from './equipment'
import { isStackable } from './items'
import { savedSlotsUsed } from './storage'
import { isValidRate } from './rates'
import type { World } from './world'
import { savedCompanionSchema, savedFormSchema } from './save-companions'
import { deriveStats } from './stats'

/** 不相容的結構變動才遞增版本。v8 可缺性別與續玩效果，其他版本拒絕載入。 */
export const saveVersion = 8
export const experienceCurveVersion = 2
export const dungeonLayoutVersion = 2
export const continentLayoutVersion = 1
export const mineLayoutVersion = 1
export const templeLayoutVersion = 1
export const sluiceLayoutVersion = 1
export const towerLayoutVersion = 1

// 正式配備最輕 0.5，負重上限約 800。預留換裝、掉落與舊存檔餘裕，
// 防止少數合併紀錄在還原背包或拾取時展開成巨型陣列。倉庫另按實際格數檢查。
const maxExpandedItems = 4096

const attributeValue = z.int().min(1).max(growthRules.attributeHardCap)
const rateValue = z.number().refine(isValidRate)

/** 驗證 HP／MP 上限要算進身上裝備的加成（含強化階給的），堆疊型道具不得帶強化階，所以要帶道具、欄位、武器類型與強化資料；世界資料給舊進度搬移查地圖的指定入口。 */
export type SaveGear = GearRules & { readonly world: World }

const recordSchema = z.object({
  id: z.int().min(1),
  expLost: z.int().min(1),
  level: z.int().min(1).max(levelCap),
  price: z.int().min(0),
  remainingMs: z.int().min(1),
})

/** 職業 id 要在職業資料表裡才能算上限，所以角色區塊的檢查依傳入的職業資料建出；HP／MP 上限含裝備，要連同背包一起看，在整份存檔的檢查裡做。 */
const characterSchemaFor = (classes: Classes) =>
  z
    .object({
      gender: z.enum(['male', 'female']).optional(),
      name: z.string().refine(isValidName),
      classId: z.string().refine(id => Object.hasOwn(classes, id)),
      level: z.int().min(1).max(levelCap),
      highestLevel: z.int().min(1).max(levelCap),
      exp: z.int().min(0),
      unspentPoints: z.int().min(0),
      essenceUsed: z.int().min(0).max(growthRules.essenceLimit),
      hp: z.int().min(1),
      mp: z.int().min(0),
      attributes: z.object({ str: attributeValue, dex: attributeValue, con: attributeValue, int: attributeValue, spi: attributeValue }),
      /** 飽食度：0 到上限的整數。 */
      satiety: z.int().min(0).max(satietyRules.max),
      /** 聲望（PvE）：正負整數，夾在規則表的上下限之內。 */
      reputation: z.int().min(-reputationRules.limit).max(reputationRules.limit),
      /** 經驗復原紀錄（最舊的在前）；剩餘時間超過目前期限時載入夾回期限。 */
      recoveryRecords: z.array(recordSchema).max(deathRules.recovery.maxRecords),
      nextRecordId: z.int().min(1),
    })
    .check(ctx => {
      const { level, highestLevel, recoveryRecords, nextRecordId } = ctx.value
      const ids = recoveryRecords.map(record => record.id)
      if (new Set(ids).size !== ids.length || ids.some(id => id >= nextRecordId)) ctx.issues.push({ code: 'custom', message: '復原紀錄的編號重複或不小於下一個編號', input: ids, path: ['recoveryRecords'] })
      if (highestLevel < level) ctx.issues.push({ code: 'custom', message: 'highestLevel 低於目前等級', input: highestLevel, path: ['highestLevel'] })
    })

/** 一件道具實例：道具 id 加強化階（非負整數，缺省 0）。強化階超過資料上限、掛在不可強化的欄位或道具上，載入時夾回合法值；堆疊型道具帶強化階大於 0 則整份拒絕（見 saveSchemaFor）。 */
const instanceFields = { itemId: savedId, enhancement: z.int().min(0).default(0) }

/** 背包與倉庫共用的清單；裝備每件一筆。資料表裡沒有的道具 id 載入時丟掉，所以這裡只驗形狀。 */
const packSchema = z.array(z.object({ ...instanceFields, quantity: z.int().min(1) }))

// z.record 會先略過 __proto__，必須在它複製字典之前拒絕這個鍵。
const savedRecord = <T extends z.ZodType>(value: T) =>
  z.unknown().refine(raw => !raw || !Object.hasOwn(raw, '__proto__')).pipe(z.record(savedId, value))

/** 身上裝備：欄位 id 對各格的道具實例（戒指兩格）；欄位不存在或放了不屬於它的道具，載入時當作不存在。 */
const equipmentSchema = savedRecord(z.array(z.object(instanceFields).nullable()))

/** 背包的一筆：限時道具另帶剩餘毫秒（非負整數；超過期限夾回期限、0 載入時丟掉，見 restoreInventory）；限時道具缺它整份存檔被拒（見 saveSchemaFor）。 */
const inventoryPackSchema = z.array(z.object({ ...instanceFields, quantity: z.int().min(1), remainingMs: z.int().min(0).optional() }))

const inventorySchema = z.object({
  gold: z.int().min(0).max(shopRules.goldCap),
  pack: inventoryPackSchema,
  equipment: equipmentSchema,
  /** 彈藥欄：道具 id 加數量；沒放為 null。 */
  ammo: z.object({ itemId: savedId, quantity: z.int().min(1) }).nullable(),
})

/** 地上道具的內容：道具只存實例與數量，名稱與稀有度載入時依資料表重建。 */
const groundLootSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('item'), ...instanceFields, quantity: z.int().min(1) }),
  z.object({ kind: z.literal('gold'), amount: z.int().min(1) }),
])

/** 快捷欄一格：只驗形狀，資料表裡沒有的技能或道具 id 載入時清成空格。 */
const hotbarEntrySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('skill'), skillId: savedId }),
  z.object({ kind: z.literal('item'), itemId: savedId }),
])

// 增益只保存來源與剩餘遊戲時間，效果數值由載入時的道具、技能資料重建。
const remainingMs = z.int().min(1)
const timerFields = { skillId: z.string().min(1), remainingMs }
const timer = z.strictObject(timerFields)
const shield = z.strictObject({ ...timerFields, strength: z.int().min(1) })
const resumeEffectsSchema = z.strictObject({
  buffs: z.array(timer),
  cooldowns: z.array(timer),
  castRemainingMs: remainingMs.optional(),
  shield: shield.optional(),
  stealth: timer.optional(),
  combo: z.strictObject({ stacks: z.int().min(1), remainingMs }).optional(),
  trackedRecipeId: z.string().min(1).optional(),
  hearthMark: z.strictObject({ mapId: z.string().min(1), x: z.int().min(0), y: z.int().min(0) }).optional(),
  hires: z.array(z.strictObject({
    hireId: z.string().min(1), remainingMs, buffs: z.array(timer), shield: shield.optional(),
  })).max(hireRules.limit).optional(),
})

const saveObjectFor = (classes: Classes) =>
  z.object({
    version: z.literal(saveVersion),
    experienceCurveVersion: z.literal(experienceCurveVersion).optional(),
    /** 沒有這個欄位的存檔，地城座標還是舊格局的，讀入時搬到入口（見 parseSave）。 */
    dungeonLayoutVersion: z.literal(dungeonLayoutVersion).optional(),
    /** 沒有這個欄位的存檔，熄火礦坑三層座標還是舊格局的，讀入時搬到入口（見 parseSave）。 */
    mineLayoutVersion: z.literal(mineLayoutVersion).optional(),
    templeLayoutVersion: z.literal(templeLayoutVersion).optional(),
    sluiceLayoutVersion: z.literal(sluiceLayoutVersion).optional(),
    towerLayoutVersion: z.literal(towerLayoutVersion).optional(),
    /** 這個角色被搬過、還沒看到提示；提示事件被取走後寫出的存檔就不再帶它。名冊會把其他角色原樣寫回，所以要跟著角色存。 */
    layoutMoveNotice: z.literal(true).optional(),
    /** 沒有這個欄位的存檔，野外座標還是改成大陸之前的，讀入時搬到該區入口（見 parseSave）。 */
    continentLayoutVersion: z.literal(continentLayoutVersion).optional(),
    /** 與 layoutMoveNotice 同樣的存法，提示的是野外那次搬移。 */
    continentMoveNotice: z.literal(true).optional(),
    /** ISO 8601 時間字串，由呼叫端提供（核心不讀時鐘）。 */
    savedAt: z.iso.datetime(),
    character: characterSchemaFor(classes),
    resumeEffects: resumeEffectsSchema.optional(),
    /** 玩家所在的地圖與格子；怪物不存，載入時依地圖資料重新生成。地圖 id 或位置在資料裡對不上時，載入回到第一個據點的出生點。 */
    player: z.object({ mapId: savedId, x: z.int().min(0), y: z.int().min(0) }),
    /** 金幣、背包與身上裝備。 */
    inventory: inventorySchema,
    /** 各地圖地上的道具與它們還能停留多久（毫秒）；死亡掉落的裝備要能撐過重新載入。 */
    groundItems: z.array(z.object({ mapId: savedId, x: z.int().min(0), y: z.int().min(0), remainingMs: z.int().min(1), loot: groundLootSchema })),
    /** 到訪過的據點 id（見 GLOSSARY「到訪」）；只驗形狀，資料表沒有的據點載入時丟掉。 */
    visitedSettlements: z.array(savedId),
    /** 找到過下樓口的地圖 id；沒有這個欄位就是都沒找到。只驗形狀，沒有下樓口的 id 載入時丟掉。 */
    foundStairs: z.array(savedId).optional(),
    /** 沿用 v8 欄位，保存首領與化身獵物生成點的剩餘毫秒。載入時只採用已知生成點並按種類限制間隔。 */
    bossRespawns: savedRecord(z.int().min(0)),
    /** 等級任務的狀態（見 GLOSSARY「等級任務」）：任務 id 對進行中（帶擊殺計數，非負整數；收集型恆為 0，進度看背包）或已完成。資料表沒有的任務載入時丟掉，擊殺計數超過需要的量夾回需要的量；進行中的任務多於一個整筆拒絕。 */
    quests: savedRecord(z.discriminatedUnion('state', [z.object({ state: z.literal('active'), kills: z.int().min(0) }), z.object({ state: z.literal('done') })])),
    /** 倉庫內容（不計負重）。 */
    storage: packSchema,
    /** 快捷欄配置（固定格數，兩頁共 16 格，空格為 null；目前頁不存）。 */
    hotbar: z.array(hotbarEntrySchema.nullable()).length(hotbarSize),
    /** 雇用的傭兵（召喚物不存）；數量上限見 saveSchemaFor，資料表沒有的種類載入時丟掉，HP 與剩餘契約載入時夾值。 */
    companions: z.array(savedCompanionSchema),
    /** 形態（沒有形態是 null）；資料表沒有的形態載入時丟掉，剩餘時間載入時夾在可能的最長持續時間內。 */
    form: savedFormSchema,
    /** 已學會的技能 id；只驗形狀，資料表沒有的技能載入時丟掉，快捷欄引用沒學會的技能也一併清成空格。 */
    learnedSkills: z.array(savedId),
    /** 休閒模式（見 GLOSSARY）：死亡只扣經驗，不降級、不掉裝備。 */
    casualMode: z.boolean(),
    /** 靜音（音效與背景音樂）；只有畫面層用它，核心規則不讀。 */
    muted: z.boolean(),
    /** 倍率（見 GLOSSARY）：經驗、金幣、掉寶三項，範圍由 rateRules 決定。 */
    rates: z.object({ exp: rateValue, gold: rateValue, drop: rateValue }),
  })

/** 整份存檔的檢查：進行中的等級任務最多一個；傭兵不得超過 hireRules.limit；限時道具必須帶剩餘毫秒；堆疊型道具不得帶強化階；HP／MP 不得超過職業算出的上限加上身上裝備的加成（讀入時裝備對不上的，再夾到實際上限）；有形態時 HP 不設上限檢查（形態的最大 HP 加成要看形態資料，載入時再夾到實際上限）。 */
const saveSchemaFor = (classes: Classes, gear: SaveGear) =>
  saveObjectFor(classes).check(ctx => {
    const { character, inventory, storage, groundItems, quests, companions, form } = ctx.value
    const { level, exp } = character
    const { fromLevel, multiplier } = experienceCurveRules.highLevel
    const legacy = ctx.value.experienceCurveVersion === undefined
    const cost = (at: number) => (expToNextLevel(at) ?? 0) / (legacy && at >= fromLevel ? multiplier : 1)
    // 先按存檔自己的曲線驗證；滿級經驗恆為 0，死亡沿用最後一段需求。
    if (exp >= (cost(level) || 1)) ctx.issues.push({ code: 'custom', message: 'exp 超過升級所需', input: exp, path: ['character', 'exp'] })
    character.recoveryRecords.forEach((record, index) => {
      if (record.expLost > cost(Math.min(record.level, levelCap - 1))) {
        ctx.issues.push({ code: 'custom', message: '損失經驗超過整級需求', input: record.expLost, path: ['character', 'recoveryRecords', index, 'expLost'] })
      }
    })
    if (Object.values(quests).filter(state => state.state === 'active').length > 1) ctx.issues.push({ code: 'custom', message: '進行中的等級任務多於一個', input: quests, path: ['quests'] })
    if (companions.length > hireRules.limit) ctx.issues.push({ code: 'custom', message: '傭兵多於資料的同時上限', input: companions, path: ['companions'] })
    let expandedItems = 0
    // 卸裝不改變裝備總數；整批丟下也必須符合地上單筆上限。
    let equipmentCount = Object.values(inventory.equipment).reduce((sum, cells) => sum + cells.filter(Boolean).length, 0)
    let timedCount = 0
    // 彈藥卸下會與背包合併。倉庫獨立計算，防止領到同種物品後無法讀檔。
    const stacks = { pack: new Map<string, number>(), storage: new Map<string, number>() }
    const ammo = inventory.ammo
    const limit = ammo && gear.items[ammo.itemId]?.ammo?.stackLimit
    if (ammo && limit) stacks.pack.set(ammo.itemId, Math.min(limit, ammo.quantity))
    const checkEntry = (entry: { itemId: string; enhancement: number; quantity: number }, location: 'pack' | 'storage' | 'ground', index: number) => {
      const def = Object.hasOwn(gear.items, entry.itemId) ? gear.items[entry.itemId] : undefined
      if (!def) return
      const path = location === 'pack' ? ['inventory', 'pack', index] : location === 'storage' ? ['storage', index] : ['groundItems', index, 'loot']
      const individual = def.timed || !isStackable(def.kind)
      if (location !== 'ground' && !individual) {
        const quantity = (stacks[location].get(entry.itemId) ?? 0) + entry.quantity
        stacks[location].set(entry.itemId, quantity)
        if (!Number.isSafeInteger(quantity)) ctx.issues.push({ code: 'custom', message: '合併後數量超出安全整數', input: entry.quantity, path: [...path, 'quantity'] })
      }
      // 地上每筆保留原數量，拾取時只展開這一筆。背包合併列則會同時展開。
      if (location === 'ground' && individual && entry.quantity > maxExpandedItems) {
        ctx.issues.push({ code: 'custom', message: '地上單筆裝備與限時道具數量過多', input: entry.quantity, path: [...path, 'quantity'] })
      }
      if (location === 'pack' && individual) {
        if (def.timed) timedCount += entry.quantity
        else equipmentCount += entry.quantity
      }
      if (location === 'pack' && individual && entry.quantity > 1) {
        if (expandedItems <= maxExpandedItems && expandedItems + entry.quantity > maxExpandedItems) {
          ctx.issues.push({ code: 'custom', message: '裝備與限時道具展開數量過多', input: entry.quantity, path: [...path, 'quantity'] })
        }
        expandedItems += entry.quantity
      }
      if (isStackable(def.kind) && entry.enhancement > 0) ctx.issues.push({ code: 'custom', message: '堆疊型道具不能有強化階', input: entry.enhancement, path: [...path, 'enhancement'] })
    }
    inventory.pack.forEach((entry, index) => {
      checkEntry(entry, 'pack', index)
      if (entry.remainingMs === undefined && Object.hasOwn(gear.items, entry.itemId) && gear.items[entry.itemId]?.timed) ctx.issues.push({ code: 'custom', message: '限時道具缺少剩餘毫秒', input: entry.itemId, path: ['inventory', 'pack', index, 'remainingMs'] })
    })
    // 限時道具逐件計時、不能丟下。最輕 0.1，即使負重 1,000 也不會超過一萬件。
    if (equipmentCount > maxExpandedItems || timedCount > 10_000) {
      ctx.issues.push({ code: 'custom', message: '背包與穿戴實例過多', input: inventory.pack.length, path: ['inventory', 'pack'] })
    }
    storage.forEach((entry, index) => checkEntry(entry, 'storage', index))
    groundItems.forEach(({ loot }, index) => loot.kind === 'item' && checkEntry(loot, 'ground', index))
    if (savedSlotsUsed(storage, gear.items) > storageRules.slotLimit) ctx.issues.push({ code: 'custom', message: '倉庫格數超過上限', input: storage.length, path: ['storage'] })
    const classDef = Object.hasOwn(classes, character.classId) ? classes[character.classId] : undefined
    if (!classDef) return
    const { hpMax, mpMax } = deriveStats(character.attributes, character.level, classDef, equipmentBonuses(inventory, gear))
    if (character.hp > hpMax && form === null) ctx.issues.push({ code: 'custom', message: 'hp 超過上限', input: character.hp, path: ['character', 'hp'] })
    if (character.mp > mpMax) ctx.issues.push({ code: 'custom', message: 'mp 超過上限', input: character.mp, path: ['character', 'mp'] })
  })

export type SaveData = z.infer<ReturnType<typeof saveSchemaFor>>

export type SaveRejection = 'not-json' | 'unsupported-version' | 'invalid-structure'

export type SaveParseResult =
  | { readonly ok: true; readonly save: SaveData }
  /** detail：結構不符時第一個出問題的欄位路徑，例如 character.hp。 */
  | { readonly ok: false; readonly reason: SaveRejection; readonly detail?: string }

const versionProbe = z.object({ version: z.int() })

// 海岸開放前，聖殿最南兩格可停留、記點或留下物品；更早的舊紀錄仍照當時的做法移到內側一格，再由後續 templeLayoutVersion 搬到入口。
function migrateTempleExit(tile: SaveData['player']) {
  if (tile.mapId === 'temple' && tile.y === 51 && (tile.x === 11 || tile.x === 12)) tile.y = 50
}

// 改版換了格局的地下城圖。
const relaidDungeons: ReadonlySet<string> = new Set(['dungeon', 'crypt', 'vault'])
const relaidMine: ReadonlySet<string> = new Set(['mine', 'shaft', 'core'])
const relaidTemple: ReadonlySet<string> = new Set(['temple'])
const relaidSluice: ReadonlySet<string> = new Set(['sluice'])
const relaidTower: ReadonlySet<string> = new Set(['tower'])

// 改版重畫了野外輪廓的圖。
const relaidOutdoors: ReadonlySet<string> = new Set(['field', 'highlands', 'wastes', 'marsh', 'canyon', 'shoal', 'dock'])

/** maps 裡列出的圖，舊座標一律搬到指定入口（碰巧可走的格子也是隨機位置）；回傳有沒有搬。沒有入口是地圖資料錯誤，直接丟出。 */
function moveToEntrance(tile: SaveData['player'], world: World, maps: ReadonlySet<string>): boolean {
  if (!maps.has(tile.mapId)) return false
  const entrance = world.maps[tile.mapId]?.entrance
  if (!entrance) throw new Error(`世界資料沒有 ${tile.mapId} 的入口，舊進度無法搬到入口`)
  tile.x = entrance.x
  tile.y = entrance.y
  return true
}

/** 角色、記點與地上物品一起搬；只回傳角色有沒有搬，因為只有這種情況要提示。 */
function relocate(save: SaveData, world: World, maps: ReadonlySet<string>): boolean {
  const mark = save.resumeEffects?.hearthMark
  for (const tile of [...(mark ? [mark] : []), ...save.groundItems]) moveToEntrance(tile, world, maps)
  return moveToEntrance(save.player, world, maps)
}

/** 搬移指定地圖組的角色、記點與地上道具到各自入口；只有角色實際被移動時才設提示旗標。供各座獨立格局版本欄位共用。 */
export function relocateLayout(save: SaveData, world: World, maps: ReadonlySet<string>) {
  if (relocate(save, world, maps)) save.layoutMoveNotice = true
}

// 只改驗證後的副本。舊紀錄沒有死亡前的級內經驗，從目前進度往回推，
// 若已練回 50 級，尚未復原的 50 級損失全按新比例計。
function migrateExperience(character: SaveData['character']) {
  const { fromLevel, multiplier } = experienceCurveRules.highLevel
  let gap = Math.max(0, totalExperience(fromLevel, 0) - totalExperience(character.level, character.exp))
  if (character.level >= fromLevel) character.exp *= multiplier
  for (const record of [...character.recoveryRecords].reverse()) {
    const loss = record.expLost
    if (record.level === fromLevel) record.expLost += Math.max(0, loss - gap) * (multiplier - 1)
    if (record.level > fromLevel) record.expLost *= multiplier
    gap = Math.max(0, gap - loss)
  }
}

/** 驗證任意值是否為目前版本的存檔（職業 id 以 classes 為準，HP／MP 上限含 gear 的裝備加成）；存檔有問題時回報原因，不丟例外（gear.world 缺舊進度要用的入口才丟）。 */
export function parseSave(raw: unknown, classes: Classes, gear: SaveGear): SaveParseResult {
  const probe = versionProbe.safeParse(raw)
  if (probe.success && probe.data.version !== saveVersion) return { ok: false, reason: 'unsupported-version' }
  const result = saveSchemaFor(classes, gear).safeParse(raw)
  if (!result.success) return { ok: false, reason: 'invalid-structure', detail: result.error.issues[0]?.path.join('.') }
  const save = result.data
  if (save.experienceCurveVersion === undefined) {
    migrateTempleExit(save.player)
    if (save.resumeEffects?.hearthMark) migrateTempleExit(save.resumeEffects.hearthMark)
    for (const drop of save.groundItems) migrateTempleExit(drop)
    migrateExperience(save.character)
    save.experienceCurveVersion = experienceCurveVersion
  }
  if (save.dungeonLayoutVersion === undefined) {
    relocateLayout(save, gear.world, relaidDungeons)
    save.dungeonLayoutVersion = dungeonLayoutVersion
  }
  if (save.continentLayoutVersion === undefined) {
    if (relocate(save, gear.world, relaidOutdoors)) save.continentMoveNotice = true
    save.continentLayoutVersion = continentLayoutVersion
  }
  if (save.mineLayoutVersion === undefined) {
    relocateLayout(save, gear.world, relaidMine)
    save.mineLayoutVersion = mineLayoutVersion
  }
  if (save.templeLayoutVersion === undefined) {
    relocateLayout(save, gear.world, relaidTemple)
    save.templeLayoutVersion = templeLayoutVersion
  }
  if (save.sluiceLayoutVersion === undefined) {
    relocateLayout(save, gear.world, relaidSluice)
    save.sluiceLayoutVersion = sluiceLayoutVersion
  }
  if (save.towerLayoutVersion === undefined) {
    relocateLayout(save, gear.world, relaidTower)
    save.towerLayoutVersion = towerLayoutVersion
  }
  return { ok: true, save }
}

/** 從 JSON 文字讀入存檔（匯入檔案、localStorage 都走這裡）。 */
export function parseSaveText(text: string, classes: Classes, gear: SaveGear): SaveParseResult {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'not-json' }
  }
  return parseSave(raw, classes, gear)
}

export function serializeSave(save: SaveData): string {
  return JSON.stringify(save, null, 2)
}
