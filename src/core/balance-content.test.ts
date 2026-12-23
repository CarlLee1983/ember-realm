import { describe, expect, it } from 'vitest'
import { balanceLowerBounds, balanceStrategies, type BotStrategy } from '../data/balance-strategies'
import { balanceTargets } from '../data/balance-targets'
import { classes } from '../data/classes'
import { equipmentSlots } from '../data/equipment'
import { hireEntries } from '../data/mercenaries'
import { items } from '../data/items'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { teleportRules } from '../data/teleport'
import { world } from '../data/world'
import { trainingZones } from '../data/zones'
import { questTargetsZone } from './balance-bot-support'
import { wearRankOf } from './balance-bot-gear'
import { zoneFixture } from './balance-fixture'
import { balanceGear, createBalanceGame } from './balance-game'
import { mulberry32 } from './random'
import { parseSave, parseSaveText, serializeSave } from './save'
import { settlementsOf } from './zones'

/**
 * 平衡回歸的資料與夾具檢查（ticket 30）：不跑模擬，只看資料一致——每個職業有策略、策略引用的技能與道具存在、
 * 每個「職業 × 練功區」都組得出夾具存檔並通過 parseSave、存出再讀入、平衡目標自洽、每個職業都有三個測試檔。
 */
const classIds = Object.keys(classes)
const requiredSlots = equipmentSlots.filter(slot => slot.required).map(slot => slot.id)
const strategyEntries: readonly (readonly [string, string, BotStrategy])[] = [
  ...Object.entries(balanceStrategies).map(([id, strategy]) => [id, '基準', strategy] as const),
  ...Object.entries(balanceLowerBounds).map(([id, strategy]) => [id, '下界', strategy] as const),
]

describe('balance-bot 的職業策略', () => {
  it('策略表有每個職業，下界策略只針對有的職業', () => {
    expect(Object.keys(balanceStrategies).sort()).toEqual([...classIds].sort())
    for (const id of Object.keys(balanceLowerBounds)) expect(classIds, id).toContain(id)
  })

  it('每個策略引用的技能（職業清單裡）、箭矢道具與要雇的傭兵定位都存在', () => {
    for (const [id, kind, strategy] of strategyEntries) {
      for (const rule of strategy.skillRules) {
        expect(skills[rule.skillId], id + kind + ' ' + rule.skillId).toBeDefined()
        expect(classes[id]?.skills.map(entry => entry.skillId), id + kind + ' ' + rule.skillId).toContain(rule.skillId)
      }
      if (strategy.ammo) expect(items[strategy.ammo.itemId]?.kind, id + kind).toBe('ammo')
      if (strategy.hire) expect(Object.values(hireEntries).some(entry => entry.stance === strategy.hire?.stance), id + kind).toBe(true)
    }
  })

  it('上界組用職業允許的武器，焰語者封技後改用單手刃普攻', () => {
    for (const [id, strategy] of Object.entries(balanceStrategies)) {
      const weapons = strategy.assist?.weaponTypes ?? strategy.weaponTypes
      expect(weapons.length, id).toBeGreaterThan(0)
      for (const weapon of weapons) expect(classes[id]?.weaponTypes, id).toContain(weapon)
    }
    expect(balanceStrategies.flamespeaker?.weaponTypes).toEqual(['staff'])
    expect(balanceStrategies.flamespeaker?.assist).toEqual({ weaponTypes: ['one-handed-blade'], damage: { stat: 'meleeDamage' }, prefer: 'attackPercent' })
  })

  it('執燈者基準雇一名近戰傭兵並用號令，下界不雇、靠燈靈；刃舞者的終幕舞要連擊夠了才放', () => {
    expect(balanceStrategies.lampbearer?.hire).toEqual({ stance: 'melee' })
    expect(balanceStrategies.lampbearer?.skillRules).toContainEqual({ skillId: 'rally-command', needsCompanion: true })
    expect(balanceLowerBounds.lampbearer?.hire).toBeUndefined()
    expect(balanceLowerBounds.lampbearer?.skillRules.map(rule => rule.skillId)).toContain('lamp-wisp')
    expect(balanceStrategies.bladedancer?.skillRules).toContainEqual({ skillId: 'finale', comboAtLeast: 3 })
  })

  it('基準策略不用引火、召喚、變身、覺醒與狂熱', () => {
    const banned = ['draw-flame', 'call-cinder-wisp', 'call-ash-thralls', 'call-forge-wraith', 'lamp-wisp', 'ember-dance-awakening', 'blade-frenzy']
    for (const [id, strategy] of Object.entries(balanceStrategies)) for (const rule of strategy.skillRules) expect(banned, id + ' ' + rule.skillId).not.toContain(rule.skillId)
  })
})

describe('進場夾具：每個職業 × 練功區', () => {
  for (const classId of classIds) {
    for (const [index, zone] of trainingZones.entries()) {
      it(classId + ' × ' + zone.name + '：存檔通過 parseSave、存出再讀入、等級與裝備符合夾具的定義', () => {
        const fixture = zoneFixture(classId, zone.id)
        expect(parseSave(fixture, classes, balanceGear).ok).toBe(true)
        const game = createBalanceGame(mulberry32(1), fixture)
        const saved = game.save(new Date('2026-01-02T00:00:00.000Z'))
        expect(saved).not.toBeNull()
        const reread = parseSaveText(serializeSave(saved ?? fixture), classes, balanceGear)
        expect(reread.ok && reread.save.character.level).toBe(zone.levels.from)
        expect(fixture.character.classId).toBe(classId)
        // 30 級起每級一點。不能因某項屬性達上限，點數就從夾具消失。
        const def = classes[classId]
        const created = Object.values(def.attributes).reduce((sum, value) => sum + value, def.creation.points)
        const allocated = Object.values(fixture.character.attributes).reduce((sum, value) => sum + value, 0) - created
        expect(allocated).toBe(Math.max(0, zone.levels.from - 29))
        expect(fixture.character.unspentPoints).toBe(0)
        const snap = game.snapshot()
        expect(snap.character?.level).toBe(zone.levels.from)
        // 每個必要欄位穿著前一區（或更深）的目標裝備、或勝過它的專屬裝備；第一區維持起始配備。
        if (index > 0) {
          for (const slot of requiredSlots) {
            const worn = fixture.inventory.equipment[slot]?.[0]?.itemId
            if (worn !== undefined) expect(wearRankOf(worn), slot).toBeGreaterThanOrEqual((index - 1) * 2 + 1)
          }
        }
        // 到訪過這一區所屬據點以前的據點，位置維持第一個據點；目標不在這一區、等級夠的任務已完成。
        const home = settlementsOf(world).findIndex(settlement => settlement.id === zone.settlement)
        expect(fixture.visitedSettlements).toEqual(settlementsOf(world).slice(0, home + 1).map(settlement => settlement.id))
        const expectedDone = quests.filter(quest => quest.classId === classId && quest.level <= zone.levels.from && !questTargetsZone(quest, zone)).map(quest => quest.id)
        expect(Object.keys(fixture.quests).sort()).toEqual(expectedDone.sort())
        expect(snap.mapId).toBe(world.start)
        // 限時傳送道具照「前面各區各花一個窗口中點」扣掉剩餘時間，到期就不帶。
        const charm = fixture.inventory.pack.find(entry => items[entry.itemId]?.timed !== undefined)
        const midpoint = (balanceTargets.window.minMs + balanceTargets.window.maxMs) / 2
        const remaining = Math.max(0, teleportRules.charmDurationMs - index * midpoint)
        expect(charm?.remainingMs ?? 0).toBe(remaining)
      })
    }
  }

  it('智力到 35 後跳到下一個可配屬性，輪替全滿時保留剩餘點數', () => {
    const strategy = balanceStrategies.flamespeaker
    const entry = (pointRotation: BotStrategy['pointRotation']) => zoneFixture('flamespeaker', 'shoal', { strategy: { ...strategy, pointRotation } }).character
    // 50 級共 21 點，焰語者建角智力 19，最多再加 16 點。
    expect(entry(['int'])).toMatchObject({ attributes: { int: 35 }, unspentPoints: 5 })
    expect(entry(['int', 'int', 'int', 'int', 'int', 'spi'])).toMatchObject({ attributes: { int: 35, spi: 20 }, unspentPoints: 0 })
  })

  it('上界組的夾具多帶同階變身卷軸', () => {
    const scroll = (zoneId: string) => zoneFixture('warden', zoneId, { assist: true }).inventory.pack.find(entry => items[entry.itemId]?.use?.kind === 'transform')
    expect(scroll('near-field')?.itemId).toBe('transform-scroll-1')
    expect(scroll('rust-waste')?.itemId).toBe('transform-scroll-2')
    expect(scroll('grey-marsh')?.itemId).toBe('transform-scroll-3')
    expect(scroll('dim-temple')?.itemId).toBe('transform-scroll-4')
    expect(zoneFixture('warden', 'near-field').inventory.pack.some(entry => items[entry.itemId]?.use?.kind === 'transform')).toBe(false)
  })

  it('限時傳送道具到期的格子備好傳送師的費用', () => {
    const fixture = zoneFixture('warden', 'grey-marsh')
    const fee = settlementsOf(world).find(settlement => settlement.id === 'ashen-keep')?.teleportFee ?? 0
    expect(fee).toBeGreaterThan(0)
    expect(fixture.inventory.gold).toBe(balanceTargets.fixtureGold + fee)
    expect(zoneFixture('warden', 'rust-waste').inventory.gold).toBe(balanceTargets.fixtureGold)
  })
})

describe('平衡目標與測試檔', () => {
  it('窗口、單一種子上限與職業間差距自洽：窗口比不超過職業間最大比（所以每個職業都在窗口內就保證了職業間差距）', () => {
    const { window, seedCapFactor, classRatioMax, seeds, assistReduction, hirePriceShare } = balanceTargets
    expect(window.minMs).toBeGreaterThan(0)
    expect(window.maxMs / window.minMs).toBeLessThanOrEqual(classRatioMax)
    expect(seedCapFactor).toBeGreaterThanOrEqual(1.5)
    expect(seedCapFactor).toBeLessThanOrEqual(2)
    expect(seeds).toEqual({ cell: 3, full: 10, assist: 3 })
    expect(assistReduction).toEqual({ min: 0.1, max: 0.6, floorExempt: ['flamespeaker'] })
    expect(hirePriceShare).toEqual({ min: 0.1, max: 0.2 })
  })

  it('每個職業各有格子（pnpm run test:balance）、完整組與整程三個測試檔', () => {
    const names = (modules: Record<string, unknown>, pattern: RegExp) => Object.keys(modules).map(path => pattern.exec(path)?.[1])
    const cells = names(import.meta.glob('./balance-cells-*.slow.test.ts'), /balance-cells-(.+)\.slow\.test\.ts$/)
    const full = names(import.meta.glob('./balance-full-*.slow.test.ts'), /balance-full-(.+)\.slow\.test\.ts$/)
    const chain = names(import.meta.glob('./balance-chain-*.slow.test.ts'), /balance-chain-(.+)\.slow\.test\.ts$/)
    for (const files of [cells, full]) expect([...files].sort()).toEqual([...classIds].sort())
    for (const id of classIds) expect(chain, id).toContain(id)
  })
})
