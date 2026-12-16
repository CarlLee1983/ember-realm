import { describe, expect, it } from 'vitest'
import type { QuestDef } from '../data/quests'
import { monsterKind, createTestGame, type TestGameOptions } from './test-support'
import { questKinds, questTestItems, questWorld, testQuests } from './test-quests'

/** 開局檢查任務表：引用的職業、NPC、怪物、任務道具與獎勵都要自洽，不合就在 createGame 丟例外（世界資料載入時就擋下）。 */

const open = (quests: readonly QuestDef[], options: TestGameOptions = {}) => createTestGame(questWorld(), { monsterKinds: questKinds, items: questTestItems, quests, ...options })
const slay: QuestDef = testQuests[0] as QuestDef
const gather: QuestDef = testQuests[1] as QuestDef
const withObjective = (quest: QuestDef, objective: QuestDef['objective']): QuestDef => ({ ...quest, objective })

describe('任務表的開局檢查', () => {
  it('小型任務表通過', () => {
    expect(() => open(testQuests)).not.toThrow()
  })

  it('任務 id 重複、職業不存在、同職業同節點有兩個任務：各自丟例外', () => {
    expect(() => open([slay, slay])).toThrow('任務 q-slay 的 id 重複')
    expect(() => open([{ ...slay, classId: 'ghost' }])).toThrow('任務 q-slay 的職業不存在：ghost')
    expect(() => open([slay, { ...gather, level: slay.level }])).toThrow('任務 q-gather 與同職業的另一個任務節點等級相同')
  })

  it('任務 NPC：不存在、不是任務 NPC、不在據點上，各自丟例外', () => {
    expect(() => open([{ ...slay, npc: 'ghost' }])).toThrow('任務 q-slay 的 NPC 要恰在一張地圖上：ghost')
    expect(() => open([{ ...slay, npc: 'keeper' }])).toThrow('任務 q-slay 的 NPC 不是任務 NPC：keeper')
  })

  it('擊殺目標：怪物種類不存在、不屬於據點所服務的區（首領不算一般怪），各自丟例外', () => {
    expect(() => open([withObjective(slay, { kind: 'kill', monster: 'ghost', quantity: 1 })])).toThrow('任務 q-slay 的目標怪物不存在：ghost')
    expect(() => open([withObjective(slay, { kind: 'kill', monster: 'boss', quantity: 1 })])).toThrow('任務 q-slay 的目標怪物不在這個據點所服務的區：boss')
  })

  it('收集目標：不是任務道具、沒有怪物會掉、有來源在服務區之外，各自丟例外', () => {
    expect(() => open([withObjective(gather, { kind: 'collect', itemId: 'shell', quantity: 1 })])).toThrow('任務 q-gather 的收集目標不是任務道具：shell')
    expect(() => open([gather], { monsterKinds: { ...questKinds, dummy: { ...questKinds.dummy, loot: undefined } } })).toThrow('任務 q-gather 的任務道具沒有怪物會掉：relic')
    expect(() => open([gather], { monsterKinds: { ...questKinds, ghost: monsterKind({ loot: { entries: [{ itemId: 'relic' }] } }) } })).toThrow('任務 q-gather 的任務道具掉在這個據點所服務的區之外：ghost → relic')
  })

  it('目標與獎勵的數量要是正整數，獎勵道具要存在', () => {
    expect(() => open([withObjective(slay, { kind: 'kill', monster: 'dummy', quantity: 0 })])).toThrow('任務 q-slay 的目標數量要是正整數')
    expect(() => open([{ ...slay, rewards: [{ itemId: 'ghost' }] }])).toThrow('任務 q-slay 的獎勵道具不存在：ghost')
    expect(() => open([{ ...slay, rewards: [{ itemId: 'wardenBlade', quantity: 0 }] }])).toThrow('任務 q-slay 的獎勵數量要是正整數：wardenBlade')
  })
})
