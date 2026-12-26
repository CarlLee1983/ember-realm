import { describe, expect, it } from 'vitest'
import { cueFor } from './audio/cues'
import { describeDeathLoss, describeEvent } from './messages'

const nameOf = (id: number) => (id === 4 ? '熔鐵巨像' : '怪物')

describe('世界階段新事件的訊息欄文字', () => {
  it('死亡只有飽食度損失時顯示實扣值，沒有損失才顯示豁免', () => {
    const death = {
      type: 'player-died', expLost: 0, levelBefore: 2, levelAfter: 2, dropped: null,
      grade: 'normal', recordId: null, mapId: 'field', tile: { x: 0, y: 0 },
    } as const
    expect(describeDeathLoss({ ...death, satietyLost: 25 }).map(line => line.text)).toEqual(['飽食度減少 25 點'])
    expect(describeDeathLoss({ ...death, satietyLost: 0 }).map(line => line.text)).toEqual(['這次死亡沒有任何損失'])
  })

  it('首領被擊殺：說明幾分鐘後再現', () => {
    expect(describeEvent({ type: 'boss-killed', monsterId: 4, kind: 'forge-colossus', spawnId: 'dungeon-boss', respawnMs: 600_000 }, nameOf)?.text).toBe('熔鐵巨像被擊倒了，10 分鐘後再現')
  })

  it('找到下樓口：說明通往哪一層（direction 為 up 時顯示上樓口）', () => {
    expect(describeEvent({ type: 'stairs-found', mapId: 'dungeon', to: 'crypt', name: '沉鐘墓廊' }, nameOf)?.text).toBe('已找到通往沉鐘墓廊的下樓口')
    expect(describeEvent({ type: 'stairs-found', mapId: 'dungeon', to: 'crypt', name: '沉鐘墓廊', direction: 'down' }, nameOf)?.text).toBe('已找到通往沉鐘墓廊的下樓口')
    expect(describeEvent({ type: 'stairs-found', mapId: 'tower', to: 'tower-2f', name: '折射鏡廊', direction: 'up' }, nameOf)?.text).toBe('已找到通往折射鏡廊的上樓口')
    expect(describeEvent({ type: 'dungeon-layout-moved' }, nameOf)?.text).toBe('地城格局已改變，你回到了本層入口')
  })

  it('舊進度搬到大陸：說明回到了本區入口', () => {
    expect(describeEvent({ type: 'continent-layout-moved' }, nameOf)?.text).toBe('大陸地形已改變，你回到了本區入口')
  })

  it('任務進度：沒達成時只報數量，達成時提示回報', () => {
    expect(describeEvent({ type: 'quest-progress', questId: 'q', name: '清掃甲蟲', current: 1, required: 2, done: false }, nameOf)?.text).toBe('任務「清掃甲蟲」進度 1／2')
    expect(describeEvent({ type: 'quest-progress', questId: 'q', name: '清掃甲蟲', current: 2, required: 2, done: true }, nameOf)?.text).toBe('任務「清掃甲蟲」目標達成（2／2），回去回報吧')
  })

  it('傳送：傳送師收費，限時傳送道具免費', () => {
    expect(describeEvent({ type: 'teleported', at: { x: 2, y: 0 }, fromMapId: 'field', settlementId: 'cinder-ford', name: '餘燼渡', gold: 600, source: 'teleporter' }, nameOf)?.text).toBe('你被傳送到餘燼渡，花費 600 金幣')
    expect(describeEvent({ type: 'boarded-boat', at: { x: 2, y: 0 }, fromMapId: 'ferry', mapId: 'port', name: '引燈港', gold: 300 }, nameOf)?.text).toBe('你搭船到了引燈港，花費 300 金幣')
    expect(describeEvent({ type: 'teleported', at: { x: 2, y: 0 }, fromMapId: 'field', settlementId: 'cinder-ford', name: '餘燼渡', gold: 0, source: 'charm' }, nameOf)?.text).toBe('你被傳送到餘燼渡')
  })

  it('怪物範圍施法：開始前搖時提醒離開範圍，結算時報施放', () => {
    const center = { x: 1, y: 1 }
    expect(describeEvent({ type: 'monster-spell-started', monsterId: 4, name: '熔鐵崩震', castMs: 2000, shape: { kind: 'self-circle', radius: 3, maxTargets: 4 }, center, tiles: [center] }, nameOf)?.text).toBe('熔鐵巨像開始施放熔鐵崩震，快離開範圍')
    expect(describeEvent({ type: 'monster-spell', monsterId: 4, name: '熔鐵崩震', center, targets: [] }, nameOf)?.text).toBe('熔鐵巨像施放了熔鐵崩震')
  })

  it('同伴事件：出現、倒下、解散（指令或玩家死亡）與時限到；同伴與怪物互打用「同伴」稱呼', () => {
    expect(describeEvent({ type: 'companion-spawned', companionId: 1, kind: 'guard', name: '燼焰靈', x: 1, y: 0 }, nameOf)?.text).toBe('燼焰靈出現在你身旁')
    expect(describeEvent({ type: 'hired', entryId: 'hearth-blade', kind: 'merc-hearth-blade', name: '爐邊刀手', gold: 700, renewed: false }, nameOf)?.text).toBe('你花 700 金幣雇用了爐邊刀手')
    expect(describeEvent({ type: 'hired', entryId: 'hearth-blade', kind: 'merc-hearth-blade', name: '爐邊刀手', gold: 700, renewed: true }, nameOf)?.text).toBe('你花 700 金幣替爐邊刀手續約')
    expect(describeEvent({ type: 'companion-died', companionId: 1, kind: 'guard', name: '燼焰靈' }, nameOf)?.text).toBe('燼焰靈倒下了')
    expect(describeEvent({ type: 'companion-dismissed', companionId: 1, kind: 'guard', name: '燼焰靈', reason: 'command' }, nameOf)?.text).toBe('你解散了燼焰靈')
    expect(describeEvent({ type: 'companion-dismissed', companionId: 1, kind: 'guard', name: '燼焰靈', reason: 'owner-died' }, nameOf)?.text).toBe('你倒下了，燼焰靈消散了')
    expect(describeEvent({ type: 'companion-expired', companionId: 1, kind: 'guard', name: '燼焰靈' }, nameOf)?.text).toBe('燼焰靈的時限到了，消失了')
    expect(describeEvent({ type: 'attack', attacker: { kind: 'companion', id: 1 }, target: { kind: 'monster', id: 4 }, hit: true, damage: 7 }, nameOf)?.text).toBe('同伴攻擊熔鐵巨像，造成 7 點傷害')
    expect(describeEvent({ type: 'attack', attacker: { kind: 'monster', id: 4 }, target: { kind: 'companion', id: 1 }, hit: false, damage: 0 }, nameOf)?.text).toBe('熔鐵巨像的攻擊沒有命中同伴')
  })

  it('形態：變身與解除各一句，形態的狀態施加與結束事件不重複報', () => {
    expect(describeEvent({ type: 'form-changed', formId: 'ember-claw', name: '燼爪形' }, nameOf)?.text).toBe('你變身成燼爪形')
    expect(describeEvent({ type: 'form-changed', formId: null, name: null }, nameOf)?.text).toBe('你的形態解除了')
    expect(describeEvent({ type: 'status-applied', target: { kind: 'player' }, status: 'form', durationMs: 600_000 }, nameOf)).toBeNull()
    expect(describeEvent({ type: 'status-ended', target: { kind: 'player' }, status: 'form' }, nameOf)).toBeNull()
  })

  it('開啟傳送清單與存檔事件不進訊息欄', () => {
    expect(describeEvent({ type: 'teleport-list-opened' }, nameOf)).toBeNull()
  })
})

it('自動入袋提示稀有度與金幣音效，溢出只提示實際留地原因及拾取方法', () => {
  const rare = { type: 'loot-bagged', x: 1, y: 0, loot: { kind: 'item', itemId: 'blade', name: '長劍', rarity: 'rare', enhancement: 0, quantity: 1 } } as const
  const gold = { ...rare, loot: { kind: 'gold', amount: 5 } } as const
  expect(describeEvent(rare, nameOf)?.text).toContain('【稀有掉寶】長劍 自動收進背包')
  expect(cueFor(rare)).toBe('rare-drop')
  expect(describeEvent(gold, nameOf)?.text).toContain('金幣 ×5 自動收進背包')
  expect(cueFor(gold)).toBe('coin')
  expect(describeEvent({ ...rare, type: 'loot-dropped', groundItemId: 1, reason: 'overweight' }, nameOf)?.text).toMatch(/負重不足.*長劍.*留在地上.*點擊/)
  const overflow = { ...gold, type: 'loot-dropped', groundItemId: 2, reason: 'gold-cap' } as const
  expect(describeEvent(overflow, nameOf)?.text).toMatch(/上限.*金幣 ×5.*留在地上.*點擊/)
  expect(cueFor(overflow)).toBeNull()
})
