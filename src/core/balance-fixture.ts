import { balanceStrategies, type BotStrategy } from '../data/balance-strategies'
import { balanceTargets } from '../data/balance-targets'
import { growthRules } from '../data/character'
import { formRules } from '../data/forms'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { quests } from '../data/quests'
import { teleportRules } from '../data/teleport'
import { world } from '../data/world'
import { trainingZones } from '../data/zones'
import { gearScore, questTargetsZone, restores, usableBy } from './balance-bot-support'
import { targetsOf, wearRankOf } from './balance-bot-gear'
import { balanceGear, createBalanceGame } from './balance-game'
import { earnedLevelPoints } from './character'
import { equipmentBonuses } from './equipment'
import { itemInfo } from './items'
import { skillSources } from './learning'
import { mulberry32 } from './random'
import { parseSave, type SaveData } from './save'
import { deriveStats } from './stats'
import { settlementsOf } from './zones'
import { classes } from '../data/classes'

/**
 * 進場夾具（zone entry fixture，見 GLOSSARY；與 balance-bot*.ts 同屬非遊戲規則，不計覆蓋率）：
 * 依資料為「職業 × 練功區」組出一份目前存檔結構的存檔，讓機器人從該區的起點開始、不必從 1 級連打：
 * 等級是區的等級段下限、屬性依策略的配點模板（建角配點加升級點數輪替）、身上裝備是前一區該職業的目標裝備（稀有，不含首領的史詩）與已領的專屬裝備、
 * 技能是最低學習等級不超過該等級的（只由任務給的招牌書要任務已完成才算）、補給補到策略的清單、基本金幣、到訪過這一區所屬據點以前的據點、
 * 目標不在這一區的等級任務視為已完成（目標在這一區的由機器人自己做）。位置維持新遊戲的第一個據點，機器人要自己傳送到區所屬的據點。
 * 組出來的存檔經 parseSave 驗證才回傳：夾具跟著存檔結構一起更新，不需要另寫遷移。
 */
export interface FixtureOptions {
  /** 覆蓋職業策略（下界組用）；預設是 balanceStrategies 的基準策略。 */
  readonly strategy?: BotStrategy
  /** 上界組：背包多帶同階的變身卷軸。 */
  readonly assist?: boolean
}

/** 夾具的存檔時間（固定，結果才可重現）。 */
const SAVED_AT = '2026-01-01T00:00:00.000Z'
/** 上界組帶的變身卷軸張數（每張 10 分鐘，涵蓋一區窗口加餘裕）。 */
const ASSIST_SCROLLS = 12
/** 夾具假設玩家走到這一區已經花的時間：每個前面的區各約窗口的中點，限時傳送道具的剩餘時間據此扣。 */
const windowMidMs = (balanceTargets.window.minMs + balanceTargets.window.maxMs) / 2

const startOf = (classId: string, strategy: BotStrategy): SaveData => {
  const game = createBalanceGame(mulberry32(0))
  game.dispatch({ type: 'create-character', classId, name: '艾倫', points: strategy.creation })
  const save = game.save(new Date(SAVED_AT))
  if (!save) throw new Error('建角後沒有可存的狀態：' + classId)
  return save
}

const countOf = (pack: SaveData['inventory']['pack'], matches: (itemId: string) => boolean) => pack.filter(entry => matches(entry.itemId)).reduce((sum, entry) => sum + entry.quantity, 0)

/** 這一區的變身卷軸階：等級段下限達到最低角色等級的最高階。 */
const scrollTierAt = (level: number) => formRules.tierMinLevels.filter(minLevel => minLevel <= level).length

const scrollOfTier = (tier: number) => {
  const found = Object.entries(items).find(([, def]) => def.use?.kind === 'transform' && def.use.tier === tier)
  if (!found) throw new Error('沒有這一階的變身卷軸：' + tier)
  return found[0]
}

export function zoneFixture(classId: string, zoneId: string, { strategy = balanceStrategies[classId], assist = false }: FixtureOptions = {}): SaveData {
  const classDef = classes[classId]
  const zoneIndex = trainingZones.findIndex(zone => zone.id === zoneId)
  const zone = trainingZones[zoneIndex]
  if (!classDef || !strategy || !zone) throw new Error('沒有這個職業或練功區：' + classId + ' ' + zoneId)
  const level = zone.levels.from
  const base = startOf(classId, strategy)

  const done = quests.filter(quest => quest.classId === classId && quest.level <= level && !questTargetsZone(quest, zone))
  const sources = skillSources(items, world, monsterKinds, quests)
  const rewardIds = done.flatMap(quest => quest.rewards.map(reward => reward.itemId))
  const rewardSkills = rewardIds.flatMap(itemId => {
    const use = items[itemId]?.use
    return use?.kind === 'learn-skill' ? [use.skillId] : []
  })
  const questOnly = (skillId: string) => (sources[skillId] ?? []).length > 0 && (sources[skillId] ?? []).every(source => source === 'quest')
  const learned = classDef.skills.filter(entry => entry.minLevel <= level && (!questOnly(entry.skillId) || rewardSkills.includes(entry.skillId))).map(entry => entry.skillId)
  const learnedSkills = [...new Set([...base.learnedSkills, ...learned])]
  const hotbar = [...base.hotbar]
  for (const { skillId } of strategy.skillRules) {
    if (!learnedSkills.includes(skillId) || hotbar.some(entry => entry?.kind === 'skill' && entry.skillId === skillId)) continue
    const empty = hotbar.findIndex(entry => entry === null)
    if (empty >= 0) hotbar[empty] = { kind: 'skill', skillId }
  }

  const rank = (itemId: string) => [wearRankOf(itemId), gearScore(items[itemId])] as const
  const stronger = (a: string, b: string) => {
    const [rankA, scoreA] = rank(a)
    const [rankB, scoreB] = rank(b)
    return rankA !== rankB ? rankA > rankB : scoreA > scoreB
  }
  const previous = zoneIndex > 0 ? (trainingZones[zoneIndex - 1] ?? null) : null
  const candidates = [...(previous ? targetsOf(previous).filter(itemId => items[itemId]?.rarity === 'rare') : []), ...rewardIds]
  const equipment = Object.fromEntries(
    Object.entries(base.inventory.equipment).map(([slotId, cells]) => {
      const worn = cells[0]?.itemId ?? null
      const chosen = candidates.reduce<string | null>((best, itemId) => {
        const info = itemInfo(items, itemId)
        const fits = info !== null && info.slot === slotId && usableBy(classDef, strategy, info) && (info.minLevel ?? 0) <= level && (info.classRestriction === undefined || info.classRestriction.includes(classId))
        return fits && (best === null || stronger(itemId, best)) ? itemId : best
      }, worn)
      return [slotId, chosen === worn || chosen === null ? cells : cells.map((cell, index) => (index === 0 ? { itemId: chosen, enhancement: 0 } : cell))]
    }),
  )

  const attributes = { ...base.character.attributes }
  const rotation = strategy.pointRotation
  for (let index = 0; index < earnedLevelPoints(level); index += 1) {
    const key = rotation[index % rotation.length] ?? 'str'
    attributes[key] = Math.min(growthRules.attributeHardCap, attributes[key] + 1)
  }

  const charmMs = Math.max(0, teleportRules.charmDurationMs - zoneIndex * windowMidMs)
  const timed = (itemId: string) => items[itemId]?.timed !== undefined
  const topUp = (kind: 'hp' | 'mp') => Math.max(0, strategy.potions[kind] - countOf(base.inventory.pack, id => restores(id, kind) > 0))
  const stocked = [
    ...base.inventory.pack.flatMap(entry => (timed(entry.itemId) ? (charmMs > 0 ? [{ ...entry, remainingMs: charmMs }] : []) : [entry])),
    { itemId: 'hp-potion', enhancement: 0, quantity: topUp('hp') },
    { itemId: 'mp-potion', enhancement: 0, quantity: topUp('mp') },
    ...rewardIds.filter(itemId => items[itemId]?.slot === undefined && !(items[itemId]?.use?.kind === 'learn-skill' && rewardSkills.every(skillId => learnedSkills.includes(skillId)))).map(itemId => ({ itemId, enhancement: 0, quantity: 1 })),
    ...(assist ? [{ itemId: scrollOfTier(scrollTierAt(level)), enhancement: 0, quantity: ASSIST_SCROLLS }] : []),
  ].filter(entry => entry.quantity > 0 && entry.itemId !== '')
  const ammo = strategy.ammo ? { itemId: strategy.ammo.itemId, quantity: strategy.ammo.target } : base.inventory.ammo
  const home = settlementsOf(world).find(settlement => settlement.id === zone.settlement)
  // 限時傳送道具到期了就要付傳送師的費用回區所屬的據點（第一個據點的區不用傳送）；這筆錢另外備好，不吃掉補給的錢。
  const fee = zoneIndex > 0 && charmMs === 0 ? (home?.teleportFee ?? 0) : 0
  const inventory = { ...base.inventory, gold: balanceTargets.fixtureGold + fee, pack: stocked, equipment, ammo }

  const { hpMax, mpMax } = deriveStats(attributes, level, classDef, equipmentBonuses(inventory, balanceGear))
  const visited = settlementsOf(world)
  const visitedSettlements = visited.slice(0, visited.findIndex(settlement => settlement.id === zone.settlement) + 1).map(settlement => settlement.id)
  const save: SaveData = {
    ...base,
    character: { ...base.character, level, highestLevel: level, exp: 0, attributes, hp: hpMax, mp: mpMax, unspentPoints: 0 },
    inventory,
    hotbar,
    learnedSkills,
    visitedSettlements,
    quests: Object.fromEntries(done.map(quest => [quest.id, { state: 'done' as const }])),
  }
  const parsed = parseSave(save, classes, balanceGear)
  if (!parsed.ok) throw new Error('夾具存檔沒通過 parseSave：' + classId + ' ' + zoneId + ' ' + parsed.reason + ' ' + (parsed.detail ?? ''))
  return parsed.save
}
