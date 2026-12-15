import { describe, expect, it } from 'vitest'
import { describeEvent } from './messages'

const nameOf = (id: number) => (id === 4 ? '熔鐵巨像' : '怪物')

describe('世界階段新事件的訊息欄文字', () => {
  it('首領被擊殺：說明幾分鐘後再現', () => {
    expect(describeEvent({ type: 'boss-killed', monsterId: 4, kind: 'forge-colossus', spawnId: 'dungeon-boss', respawnMs: 600_000 }, nameOf)?.text).toBe('熔鐵巨像被擊倒了，10 分鐘後再現')
  })

  it('任務進度：沒達成時只報數量，達成時提示回報', () => {
    expect(describeEvent({ type: 'quest-progress', questId: 'q', name: '清掃甲蟲', current: 1, required: 2, done: false }, nameOf)?.text).toBe('任務「清掃甲蟲」進度 1／2')
    expect(describeEvent({ type: 'quest-progress', questId: 'q', name: '清掃甲蟲', current: 2, required: 2, done: true }, nameOf)?.text).toBe('任務「清掃甲蟲」目標達成（2／2），回去回報吧')
  })

  it('傳送：傳送師收費，限時傳送道具免費', () => {
    expect(describeEvent({ type: 'teleported', fromMapId: 'field', settlementId: 'cinder-ford', name: '餘燼渡', gold: 600, source: 'teleporter' }, nameOf)?.text).toBe('你被傳送到餘燼渡，花費 600 金幣')
    expect(describeEvent({ type: 'teleported', fromMapId: 'field', settlementId: 'cinder-ford', name: '餘燼渡', gold: 0, source: 'charm' }, nameOf)?.text).toBe('你被傳送到餘燼渡')
  })

  it('怪物範圍施法：開始前搖時提醒離開範圍，結算時報施放', () => {
    const center = { x: 1, y: 1 }
    expect(describeEvent({ type: 'monster-spell-started', monsterId: 4, name: '熔鐵崩震', castMs: 2000, shape: { kind: 'self-circle', radius: 3, maxTargets: 4 }, center, tiles: [center] }, nameOf)?.text).toBe('熔鐵巨像開始施放熔鐵崩震，快離開範圍')
    expect(describeEvent({ type: 'monster-spell', monsterId: 4, name: '熔鐵崩震', center, targets: [] }, nameOf)?.text).toBe('熔鐵巨像施放了熔鐵崩震')
  })

  it('開啟傳送清單與存檔事件不進訊息欄', () => {
    expect(describeEvent({ type: 'teleport-list-opened' }, nameOf)).toBeNull()
  })
})
