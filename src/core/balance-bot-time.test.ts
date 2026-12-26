import { describe, expect, it } from 'vitest'
import { rateRules } from '../data/rates'
import { runBalanceBot } from './balance-bot'
import { emptyTimeUse, timeUseOf } from './balance-bot-time'
import type { ZoneTimes } from './balance-bot-types'
import { zoneFixture } from './balance-fixture'
import { expectWindow, meanReport, sampleOf, seedCapMs, windowMean } from './balance-suite'
import { expToNextLevel } from './experience'
import { landing, nextTo } from './test-places'

const MINUTE = 60_000

describe('balance-bot：時間紀錄（工單 25）', () => {
  const dungeonRun = (limitMs: number, level: number, expShort?: number) => {
    const save = zoneFixture('warden', 'dungeon')
    const character = { ...save.character, level, highestLevel: level, exp: expShort === undefined ? 0 : (expToNextLevel(level) ?? 0) - expShort }
    const result = runBalanceBot({ classId: 'warden', rates: rateRules.defaults, seed: 1, limitMs, cell: { zone: 'dungeon', save: { ...save, character } } })
    const dungeon = result.zones.find(zone => zone.zone === 'dungeon')
    if (!dungeon) throw new Error('沒有地城的紀錄')
    return { result, dungeon }
  }

  it('地城：走回獵場只算出鎮到抵達那一段，各類時間加起來等於總時間', () => {
    const { result, dungeon } = dungeonRun(5 * MINUTE, 10)
    const use = dungeon.timeUseMs
    // 工單 13 的 Answer：爐火鎮到 1F 北口約 16 秒（66 步，每步 240 毫秒）。每趟回鎮最多再走一次。
    expect(use.walkToHunt).toBeGreaterThan(5_000)
    expect(use.walkToHunt).toBeLessThan((dungeon.townTrips + 1) * 16_000)
    for (const kind of ['fight', 'seek', 'town', 'walkToTown'] as const) expect(use[kind], kind).toBeGreaterThan(0)
    // 第一次挑獵物之前的幾步記在預設的練功區，所以加總要跨區。
    expect(result.zones.flatMap(zone => Object.values(zone.timeUseMs)).reduce((sum, ms) => sum + ms, 0)).toBe(5 * MINUTE)
  }, 60_000)

  it('走到獵場之後不再算走回獵場：清光獵物站著等重生算等重生', () => {
    const save = zoneFixture('warden', 'near-field')
    // 蝕鏽巨劍在近野外一路秒殺，清光附近的獵物後只能等；沒有金幣和回城卷軸，一分鐘內不會回鎮。
    const inventory = {
      ...save.inventory, gold: 0,
      equipment: { ...save.inventory.equipment, weapon: [{ itemId: 'corroded-claymore', enhancement: 0 }] },
      pack: [{ itemId: 'hp-potion', quantity: 10, enhancement: 0 }],
    }
    const result = runBalanceBot({ classId: 'warden', rates: rateRules.defaults, seed: 1, limitMs: MINUTE, cell: { zone: 'near-field', save: { ...save, inventory } } })
    const field = result.zones.find(zone => zone.zone === 'near-field')
    expect(field?.townTrips).toBe(0)
    expect(field?.timeUseMs.wait).toBeGreaterThan(0)
    // 出鎮到近野外只有幾步路。
    expect(field?.timeUseMs.walkToHunt).toBeLessThan(5_000)
  }, 60_000)

  it('量到指標時記下其中走回獵場的部分', () => {
    // 離 15 級只差 1 點：第一次擊殺就量完練等級段。
    const { dungeon } = dungeonRun(MINUTE, 14, 1)
    expect(dungeon.levelSegment?.huntWalkMs).toBeGreaterThan(5_000)
    expect(dungeon.levelSegment?.huntWalkMs).toBeLessThan(dungeon.levelSegment?.ms ?? 0)
    expect(dungeon.targetGear).toBeNull()
  }, 60_000)

  // 下面兩支同一個情境：11 級出鎮往 1F，路上第一次擊殺升到 12 級，目的地換成 2F；還沒走到就因背包偏重掉頭回鎮。
  it('走到一半升級改去更深一層：算到抵達新的那一層', () => {
    const { dungeon } = dungeonRun(40_000, 11, 1)
    // 工單 13 的 Answer：爐火鎮走到 2F 入口約 46 秒；只算到 1F 的話不會超過 16 秒。
    expect(dungeon.timeUseMs.walkToHunt).toBeGreaterThan(16_000)
  }, 60_000)

  it('沒走到獵場就掉頭回鎮：回程算走回鎮上，進鎮之後算據點', () => {
    const { dungeon } = dungeonRun(MINUTE + 30_000, 11, 1)
    expect(dungeon.townTrips).toBe(1)
    expect(dungeon.timeUseMs.walkToTown).toBeGreaterThan(0)
    expect(dungeon.timeUseMs.town).toBeGreaterThan(0)
  }, 60_000)

  // 1F 鏽骷髏旁、只剩 1 點血、沒藥也沒回城卷軸：開場就死，回爐火鎮出生點。
  const dyingRun = (limitMs: number) => {
    const save = zoneFixture('warden', 'dungeon')
    const pack = save.inventory.pack.filter(entry => entry.itemId !== 'hp-potion' && entry.itemId !== 'return-scroll')
    const dying = { ...save, character: { ...save.character, hp: 1 }, player: nextTo('dungeon', 'rust-skeleton'), inventory: { ...save.inventory, pack } }
    const result = runBalanceBot({ classId: 'warden', rates: rateRules.defaults, seed: 1, limitMs, cell: { zone: 'dungeon', save: dying } })
    expect(result.deaths).toBe(1)
    const use = result.zones.find(zone => zone.zone === 'dungeon')?.timeUseMs
    const walkAfterDeath = result.zones.reduce((sum, zone) => sum + zone.timeUseMs.walkAfterDeath, 0)
    return { walkAfterDeath, walkToHunt: use?.walkToHunt }
  }

  it('死亡後從鎮上走回原樓層不算走回獵場', () => {
    // 工單 13 的 Answer：死亡不留記點，從爐火鎮走回原樓層。
    const { walkAfterDeath, walkToHunt } = dyingRun(30_000)
    expect(walkAfterDeath).toBeGreaterThan(5_000)
    expect(walkToHunt).toBe(0)
  }, 60_000)

  it('死亡後走到獵場，下一趟從鎮上出發又算走回獵場', () => {
    expect(dyingRun(5 * MINUTE).walkToHunt).toBeGreaterThan(5_000)
  }, 60_000)

  it('獵燼者射完箭、身上沒有回城卷軸：算走回鎮上', () => {
    const save = zoneFixture('ashhunter', 'dungeon')
    const pack = save.inventory.pack.filter(entry => entry.itemId !== 'return-scroll' && entry.itemId !== 'ash-arrow')
    const result = runBalanceBot({
      classId: 'ashhunter', rates: rateRules.defaults, seed: 1, limitMs: 3_000,
      cell: { zone: 'dungeon', save: { ...save, player: { mapId: 'dungeon', ...landing('field', 'dungeon') }, inventory: { ...save.inventory, ammo: null, pack } } },
    })
    expect(result.zones.reduce((sum, zone) => sum + zone.timeUseMs.walkToTown, 0)).toBe(3_000)
  })

  it('一步只算一類：打怪與找怪、撿東西、休息、走回鎮上、走回獵場、據點依序判定', () => {
    const idle = { engaged: false, moved: false, looting: false, resting: false, walkingToHunt: false, walkingToTown: false, afterDeath: false, inTown: false }
    const everything = { engaged: true, moved: true, looting: true, resting: true, walkingToHunt: true, walkingToTown: true, afterDeath: true, inTown: true }
    expect(timeUseOf(everything)).toBe('seek')
    expect(timeUseOf({ ...everything, moved: false })).toBe('fight')
    expect(timeUseOf({ ...everything, engaged: false })).toBe('loot')
    const resting = { ...idle, resting: true }
    expect(timeUseOf({ ...resting, walkingToHunt: true })).toBe('rest')
    expect(timeUseOf({ ...idle, walkingToHunt: true, inTown: true, moved: true })).toBe('walkToHunt')
    expect(timeUseOf({ ...idle, walkingToHunt: true, afterDeath: true, moved: true })).toBe('walkAfterDeath')
    expect(timeUseOf({ ...idle, walkingToHunt: true, walkingToTown: true, moved: true })).toBe('walkToTown')
    // 休息旗標掛著但人在走路或在鎮上，不算休息。
    expect(timeUseOf({ ...resting, walkingToHunt: true, moved: true })).toBe('walkToHunt')
    expect(timeUseOf({ ...resting, inTown: true })).toBe('town')
    expect(timeUseOf({ ...resting, walkingToTown: true, moved: true })).toBe('walkToTown')
    // 死過但沒在走向獵場：不影響分類。
    expect(timeUseOf({ ...idle, afterDeath: true, inTown: true })).toBe('town')
    expect(timeUseOf({ ...idle, walkingToTown: true, moved: true })).toBe('walkToTown')
    expect(timeUseOf({ ...idle, moved: true })).toBe('seek')
    expect(timeUseOf(idle)).toBe('wait')
  })
})

describe('平衡窗口量的時間（工單 25）', () => {
  const zoneTimes = (zone: string): ZoneTimes => ({
    zone, levelSegment: { ms: 100 * MINUTE, huntWalkMs: 12 * MINUTE }, targetGear: null,
    timeUseMs: emptyTimeUse(), enteredLevel: 10, leftLevel: 15, gearSlotMs: {}, deaths: 0, townTrips: 0,
  })
  const sample = (minutes: number, walk = 12) => ({ time: minutes * MINUTE, huntWalkMs: walk * MINUTE, stalled: null })

  it('地城與熄火礦坑的樣本帶走回獵場的時間，其他練功區是 0；沒量到是無限大', () => {
    const run = (zone: string) => ({ zones: [zoneTimes(zone)], stalled: null })
    expect(sampleOf(run('dungeon'), 'dungeon', 'levelSegment')).toEqual(sample(100))
    expect(sampleOf(run('dead-mine'), 'dead-mine', 'targetGear')).toEqual({ time: Number.POSITIVE_INFINITY, huntWalkMs: 0, stalled: null })
    expect(sampleOf({ zones: [{ ...zoneTimes('dead-mine'), targetGear: { ms: 100 * MINUTE, huntWalkMs: 12 * MINUTE } }], stalled: null }, 'dead-mine', 'targetGear')).toEqual(sample(100))
    expect(sampleOf(run('rust-waste'), 'rust-waste', 'levelSegment')).toEqual(sample(100, 0))
    expect(sampleOf(run('dungeon'), 'dungeon', 'targetGear')).toEqual({ time: Number.POSITIVE_INFINITY, huntWalkMs: 0, stalled: null })
  })

  it('原始平均在 1.5 小時內就直接用，單一種子超過也一樣', () => {
    expect(windowMean([sample(80), sample(96)])).toEqual({ raw: 88 * MINUTE, adopted: 88 * MINUTE })
  })

  it('原始平均超過 1.5 小時才扣掉走回獵場再平均', () => {
    expect(windowMean([sample(90), sample(100)])).toEqual({ raw: 95 * MINUTE, adopted: 83 * MINUTE })
    expect(() => expectWindow([sample(90), sample(100)], '地城')).not.toThrow()
    expect(() => expectWindow([sample(110), sample(120)], '地城')).toThrow('地城：平均')
  })

  it('單一種子上限看原始時間', () => {
    const over = { time: seedCapMs + MINUTE, huntWalkMs: 12 * MINUTE, stalled: null }
    expect(() => expectWindow([over], '地城', { mean: false })).toThrow('地城：單一種子上限')
  })

  it('報表印原始與採用的數字，有扣才寫扣了多少', () => {
    expect(meanReport([sample(96)])).toBe('原始 1.60 h、採用 1.40 h（扣走回獵場 0.20 h）')
    expect(meanReport([sample(84)])).toBe('原始 1.40 h、採用 1.40 h')
  })
})
