import { z } from 'zod'
import { growthRules } from '../data/character'
import { deathRules } from '../data/death'
import { satietyRules } from '../data/satiety'
import { shopRules } from '../data/shop'
import { storageRules } from '../data/storage'
import { reputationRules } from '../data/reputation'
import type { Classes } from '../data/classes'
import { hotbarSize } from '../data/hotbar'
import { hireRules } from '../data/mercenaries'
import { isValidName } from './character'
import { expToNextLevel, levelCap } from './experience'
import { equipmentBonuses, type GearRules } from './equipment'
import { isStackable } from './items'
import { savedSlotsUsed } from './storage'
import { isValidRate } from './rates'
import { savedCompanionSchema, savedFormSchema } from './save-companions'
import { deriveStats } from './stats'

/** 存檔結構的版本；改動結構時遞增，舊版存檔不相容就會被拒（不遷移）。 */
export const saveVersion = 8

const attributeValue = z.int().min(1).max(growthRules.attributeHardCap)
const rateValue = z.number().refine(isValidRate)

/** 驗證 HP／MP 上限要算進身上裝備的加成（含強化階給的），堆疊型道具不得帶強化階，所以要帶道具、欄位、武器類型與強化資料。 */
export type SaveGear = GearRules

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
      const { level, highestLevel, exp, recoveryRecords, nextRecordId } = ctx.value
      const ids = recoveryRecords.map(record => record.id)
      if (new Set(ids).size !== ids.length || ids.some(id => id >= nextRecordId)) ctx.issues.push({ code: 'custom', message: '復原紀錄的編號重複或不小於下一個編號', input: ids, path: ['recoveryRecords'] })
      if (highestLevel < level) ctx.issues.push({ code: 'custom', message: 'highestLevel 低於目前等級', input: highestLevel, path: ['highestLevel'] })
      // 已在等級上限時經驗恆為 0。
      if (exp >= (expToNextLevel(level) ?? 1)) ctx.issues.push({ code: 'custom', message: 'exp 超過升級所需', input: exp, path: ['exp'] })
    })

/** 一件道具實例：道具 id 加強化階（非負整數，缺省 0）。強化階超過資料上限、掛在不可強化的欄位或道具上，載入時夾回合法值；堆疊型道具帶強化階大於 0 則整份拒絕（見 saveSchemaFor）。 */
const instanceFields = { itemId: z.string(), enhancement: z.int().min(0).default(0) }

/** 背包與倉庫共用的清單；裝備每件一筆。資料表裡沒有的道具 id 載入時丟掉，所以這裡只驗形狀。 */
const packSchema = z.array(z.object({ ...instanceFields, quantity: z.int().min(1) }))

/** 身上裝備：欄位 id 對各格的道具實例（戒指兩格）；欄位不存在或放了不屬於它的道具，載入時當作不存在。 */
const equipmentSchema = z.record(z.string(), z.array(z.object(instanceFields).nullable()))

/** 背包的一筆：限時道具另帶剩餘毫秒（非負整數；超過期限夾回期限、0 載入時丟掉，見 restoreInventory）；限時道具缺它整份存檔被拒（見 saveSchemaFor）。 */
const inventoryPackSchema = z.array(z.object({ ...instanceFields, quantity: z.int().min(1), remainingMs: z.int().min(0).optional() }))

const inventorySchema = z.object({
  gold: z.int().min(0).max(shopRules.goldCap),
  pack: inventoryPackSchema,
  equipment: equipmentSchema,
  /** 彈藥欄：道具 id 加數量；沒放為 null。 */
  ammo: z.object({ itemId: z.string(), quantity: z.int().min(1) }).nullable(),
})

/** 地上道具的內容：道具只存實例與數量，名稱與稀有度載入時依資料表重建。 */
const groundLootSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('item'), ...instanceFields, quantity: z.int().min(1) }),
  z.object({ kind: z.literal('gold'), amount: z.int().min(1) }),
])

/** 快捷欄一格：只驗形狀，資料表裡沒有的技能或道具 id 載入時清成空格。 */
const hotbarEntrySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('skill'), skillId: z.string() }),
  z.object({ kind: z.literal('item'), itemId: z.string() }),
])

const saveObjectFor = (classes: Classes) =>
  z.object({
    version: z.literal(saveVersion),
    /** ISO 8601 時間字串，由呼叫端提供（核心不讀時鐘）。 */
    savedAt: z.iso.datetime(),
    character: characterSchemaFor(classes),
    /** 玩家所在的地圖與格子；怪物不存，載入時依地圖資料重新生成。地圖 id 或位置在資料裡對不上時，載入回到第一個據點的出生點。 */
    player: z.object({ mapId: z.string(), x: z.int().min(0), y: z.int().min(0) }),
    /** 金幣、背包與身上裝備。 */
    inventory: inventorySchema,
    /** 各地圖地上的道具與它們還能停留多久（毫秒）；死亡掉落的裝備要能撐過重新載入。 */
    groundItems: z.array(z.object({ mapId: z.string(), x: z.int().min(0), y: z.int().min(0), remainingMs: z.int().min(1), loot: groundLootSchema })),
    /** 到訪過的據點 id（見 GLOSSARY「到訪」）；只驗形狀，資料表沒有的據點載入時丟掉。 */
    visitedSettlements: z.array(z.string()),
    /** 首領重生計時（見 GLOSSARY「首領生成點」）：首領生成點 id 對剩餘毫秒，只存計時中的；活著的首領血量不存，載入是滿血新首領。資料表沒有的生成點載入時丟掉，剩餘毫秒超過該種類的間隔夾回間隔。 */
    bossRespawns: z.record(z.string(), z.int().min(0)),
    /** 等級任務的狀態（見 GLOSSARY「等級任務」）：任務 id 對進行中（帶擊殺計數，非負整數；收集型恆為 0，進度看背包）或已完成。資料表沒有的任務載入時丟掉，擊殺計數超過需要的量夾回需要的量；進行中的任務多於一個整筆拒絕。 */
    quests: z.record(z.string(), z.discriminatedUnion('state', [z.object({ state: z.literal('active'), kills: z.int().min(0) }), z.object({ state: z.literal('done') })])),
    /** 倉庫內容（不計負重）。 */
    storage: packSchema,
    /** 快捷欄配置（固定格數，兩頁共 16 格，空格為 null；目前頁不存）。冷卻與增益不存：重新載入視同結束。 */
    hotbar: z.array(hotbarEntrySchema.nullable()).length(hotbarSize),
    /** 雇用的傭兵（召喚物不存）；數量上限見 saveSchemaFor，資料表沒有的種類載入時丟掉，HP 與剩餘契約載入時夾值。 */
    companions: z.array(savedCompanionSchema),
    /** 形態（沒有形態是 null）；資料表沒有的形態載入時丟掉，剩餘時間載入時夾在可能的最長持續時間內。 */
    form: savedFormSchema,
    /** 已學會的技能 id；只驗形狀，資料表沒有的技能載入時丟掉，快捷欄引用沒學會的技能也一併清成空格。 */
    learnedSkills: z.array(z.string()),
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
    if (Object.values(quests).filter(state => state.state === 'active').length > 1) ctx.issues.push({ code: 'custom', message: '進行中的等級任務多於一個', input: quests, path: ['quests'] })
    if (companions.length > hireRules.limit) ctx.issues.push({ code: 'custom', message: '傭兵多於資料的同時上限', input: companions, path: ['companions'] })
    const checkStackable = (entry: { itemId: string; enhancement: number }, path: (string | number)[]) => {
      const def = Object.hasOwn(gear.items, entry.itemId) ? gear.items[entry.itemId] : undefined
      if (def && isStackable(def.kind) && entry.enhancement > 0) ctx.issues.push({ code: 'custom', message: '堆疊型道具不能有強化階', input: entry.enhancement, path: [...path, 'enhancement'] })
    }
    inventory.pack.forEach((entry, index) => {
      checkStackable(entry, ['inventory', 'pack', index])
      if (entry.remainingMs === undefined && Object.hasOwn(gear.items, entry.itemId) && gear.items[entry.itemId]?.timed) ctx.issues.push({ code: 'custom', message: '限時道具缺少剩餘毫秒', input: entry.itemId, path: ['inventory', 'pack', index, 'remainingMs'] })
    })
    storage.forEach((entry, index) => checkStackable(entry, ['storage', index]))
    groundItems.forEach(({ loot }, index) => loot.kind === 'item' && checkStackable(loot, ['groundItems', index, 'loot']))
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

/** 驗證任意值是否為目前版本的存檔（職業 id 以 classes 為準，HP／MP 上限含 gear 的裝備加成）；失敗時回報原因，不丟例外。 */
export function parseSave(raw: unknown, classes: Classes, gear: SaveGear): SaveParseResult {
  const probe = versionProbe.safeParse(raw)
  if (probe.success && probe.data.version !== saveVersion) return { ok: false, reason: 'unsupported-version' }
  const result = saveSchemaFor(classes, gear).safeParse(raw)
  if (result.success) return { ok: true, save: result.data }
  return { ok: false, reason: 'invalid-structure', detail: result.error.issues[0]?.path.join('.') }
}

/** 從 JSON 文字讀入存檔（匯入檔案、localStorage 都走這裡）。 */
export function parseSaveText(text: string, classes: Classes, gear: SaveGear): SaveParseResult {
  try {
    return parseSave(JSON.parse(text), classes, gear)
  } catch {
    return { ok: false, reason: 'not-json' }
  }
}

export function serializeSave(save: SaveData): string {
  return JSON.stringify(save, null, 2)
}
