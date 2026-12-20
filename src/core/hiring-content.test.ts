import { describe, expect, it } from 'vitest'
import { companionKinds } from '../data/companions'
import { hireEntries, hireRules } from '../data/mercenaries'
import { settlementRoles } from '../data/settlement-roles'
import { trainingZones } from '../data/zones'
import { world } from '../data/world'
import { settlementsOf } from './zones'

/**
 * 傭兵的正式資料（見 GLOSSARY「傭兵」）：每個據點一位招募官，名單是該階的近戰與遠程各一；
 * 階級越深越強、越貴、契約越長。價格是暫定值，由 ticket 30 的平衡測試標定，這裡只守結構。
 */
const recruiters = settlementsOf(world).map(({ id }) => {
  const map = Object.values(world.maps).find(other => other.settlement?.id === id)
  return { settlement: id, npcs: (map?.npcs ?? []).flatMap(npc => (npc.role === 'recruiter' ? [npc] : [])) }
})
const offered = recruiters.map(({ npcs }) => npcs.flatMap(npc => npc.offers))
const tiersOf = (ids: readonly string[]) => ids.map(id => hireEntries[id]?.tier)

describe('招募官與雇用條目（正式資料）', () => {
  it('據點必備的角色含招募官，每個據點恰有一位', () => {
    expect(settlementRoles).toContain('recruiter')
    expect(recruiters.map(({ npcs }) => npcs.length)).toEqual([1, 1, 1, 1])
  })

  it('每位招募官賣同一階的近戰與遠程各一，越深的據點階級越高，所有條目都有人賣、沒有人重複賣', () => {
    expect(offered.map(ids => ids.map(id => hireEntries[id]?.stance))).toEqual([['melee', 'ranged'], ['melee', 'ranged'], ['melee', 'ranged'], ['melee', 'ranged']])
    expect(offered.map(tiersOf)).toEqual([[1, 1], [2, 2], [3, 3], [4, 4]])
    expect(offered.flat().sort()).toEqual(Object.keys(hireEntries).sort())
  })

  it('最低等級對齊據點入口（5、18、30、50），契約時限 30、40、50、60 分鐘，階級越高越貴', () => {
    expect(offered.map(ids => ids.map(id => hireEntries[id]?.minLevel))).toEqual([[5, 5], [18, 18], [30, 30], [50, 50]])
    expect(offered.map(ids => ids.map(id => (hireEntries[id]?.durationMs ?? 0) / 60_000))).toEqual([[30, 30], [40, 40], [50, 50], [60, 60]])
    const prices = offered.map(ids => ids.map(id => hireEntries[id]?.price ?? 0))
    expect(Math.max(...(prices[0] ?? []))).toBeLessThan(Math.min(...(prices[1] ?? [])))
    expect(Math.max(...(prices[1] ?? []))).toBeLessThan(Math.min(...(prices[2] ?? [])))
    expect(Math.max(...(prices[2] ?? []))).toBeLessThan(Math.min(...(prices[3] ?? [])))
  })

  it('近戰佔 1 格、遠程射程 5；傭兵玩家死亡時保留；同時最多一名', () => {
    for (const [id, entry] of Object.entries(hireEntries)) {
      const kind = companionKinds[entry.kind]
      expect(kind?.slots, id).toBe(1)
      expect(kind?.range ?? 1, id).toBe(entry.stance === 'ranged' ? 5 : 1)
      expect(kind?.onOwnerDeath, id).toBe('keep')
    }
    expect(hireRules.limit).toBe(1)
  })

  it('階級強度隨階升高：HP 與攻擊嚴格遞增，遠程攻擊低於近戰', () => {
    const stat = (id: string, key: 'maxHp' | 'attack') => companionKinds[hireEntries[id]?.kind ?? '']?.[key] ?? 0
    const [first, second, third, fourth] = offered
    for (const key of ['maxHp', 'attack'] as const) {
      expect(stat(first?.[0] ?? '', key)).toBeLessThan(stat(second?.[0] ?? '', key))
      expect(stat(second?.[0] ?? '', key)).toBeLessThan(stat(third?.[0] ?? '', key))
      expect(stat(third?.[0] ?? '', key)).toBeLessThan(stat(fourth?.[0] ?? '', key))
    }
    for (const ids of offered) expect(stat(ids[1] ?? '', 'attack')).toBeLessThan(stat(ids[0] ?? '', 'attack'))
  })

  it('傭兵的名稱不重複，每個條目最低等級落在它所在據點服務的練功區之後', () => {
    const names = Object.values(companionKinds).map(kind => kind.name)
    expect(new Set(names).size).toBe(names.length)
    const firstZoneBySettlement = recruiters.map(({ settlement }) => trainingZones.find(zone => zone.settlement === settlement)?.levels.from ?? 0)
    offered.forEach((ids, index) => {
      for (const id of ids) expect(hireEntries[id]?.minLevel ?? 0, id).toBeGreaterThanOrEqual(firstZoneBySettlement[index] ?? 0)
    })
  })
})
