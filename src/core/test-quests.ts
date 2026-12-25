import type { Items } from '../data/items'
import type { Quests } from '../data/quests'
import { parseMap } from './map'
import { bossKind, monsterKind, testItems } from './test-support'
import { completeZones, testZone } from './test-worlds'
import type { World } from './world'

/** 等級任務測試用的道具：testItems 加任務道具 relic 與兩個職業的專屬裝備（守爐衛的劍與 5 級胸甲、遊俠的短刃）。 */
export const questTestItems: Items = {
  ...testItems,
  relic: { name: '遺物', kind: 'misc', rarity: 'common', weight: 1, price: 1, quest: true },
  wardenBlade: { name: '守爐劍', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', classRestriction: ['warden'], rarity: 'rare', weight: 5, price: 100, minLevel: 1, bonuses: { weaponAttack: 12 } },
  wardenCuirass: { name: '守爐胸甲', kind: 'armor', slot: 'body', armorMaterial: 'light', classRestriction: ['warden'], rarity: 'rare', weight: 4, price: 100, minLevel: 5, bonuses: { defense: 5 } },
  rogueDirk: { name: '遊俠短刃', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', classRestriction: ['rogue'], rarity: 'rare', weight: 3, price: 100, minLevel: 1, bonuses: { weaponAttack: 12 } },
}

/** 一擊就倒的怪物；dummy 掉遺物（機率 min(1, 0.3 × 4) = 1，只在進行中的收集任務還沒收集夠時才抽）。 */
export const questKinds = {
  dummy: monsterKind({ name: '木樁', maxHp: 1, loot: { entries: [{ itemId: 'relic', ratio: 4 }] } }),
  wisp: monsterKind({ name: '遊魂', maxHp: 1 }),
  boss: bossKind(),
}

/**
 * 任務測試世界：據點 alpha（x 0–9，三列，第 2 列是繞過 NPC 的路）—野外 fieldA（x 0–17）。alpha 的任務 NPC elder 在 (3,1)、倉庫管理員 keeper 在 (5,1)、商人 shop 在 (4,0)，
 * 站在 (4,1) 三位都在旁邊；玩家出生在 (2,0)（也在 elder 旁）。alpha (9,0) 到 fieldA (1,0)，fieldA (0,0) 回 alpha (8,0)。
 * fieldA 的怪物（id 依序）：dummy (5,1)、dummy (8,1)、wisp (11,1)，首領 id 4；整張野外是區 zone-a，綁定 alpha。
 */
export function questWorld(): World {
  const alpha = parseMap(['..........', '..........', '..........'], { x: 2, y: 0 }, [], {
    name: '甲鎮',
    settlement: { id: 'alpha', name: '甲鎮', teleportFee: 150 },
    safeZone: [{ x: 0, y: 0, width: 10, height: 3 }],
    npcs: [
      { id: 'elder', role: 'quest-giver', name: '長老', at: { x: 3, y: 1 } },
      { id: 'keeper', role: 'storekeeper', name: '管理員', at: { x: 5, y: 1 } },
      { id: 'shop', role: 'merchant', name: '商人', at: { x: 4, y: 0 }, stock: [] },
    ],
    portals: [{ at: { x: 9, y: 0 }, to: 'fieldA', arrival: { x: 1, y: 0 } }],
  })
  const fieldA = parseMap(['..................', '..................'], { x: 1, y: 0 }, [{ kind: 'dummy', at: { x: 5, y: 1 } }, { kind: 'dummy', at: { x: 8, y: 1 } }, { kind: 'wisp', at: { x: 11, y: 1 } }], {
    name: '甲野',
    entrance: { x: 1, y: 0 },
    portals: [{ at: { x: 0, y: 0 }, to: 'alpha', arrival: { x: 8, y: 0 } }],
  })
  return completeZones({ maps: { alpha, fieldA }, start: 'alpha', zones: [testZone('fieldA', 'alpha', { id: 'zone-a', name: '甲野區' })] })
}

/** 一個職業的四個任務之一：warden 的 q-slay（1 級擊殺木樁 2 隻）、q-gather（3 級收集遺物 2 個）、q-late（5 級擊殺遊魂 1 隻），rogue 的 q-rogue（1 級）。 */
export const testQuests: Quests = [
  { id: 'q-slay', classId: 'warden', level: 1, npc: 'elder', name: '清掃獵場', text: '清掉甲野的兩隻木樁', objective: { kind: 'kill', monster: 'dummy', quantity: 2 }, rewards: [{ itemId: 'wardenBlade' }] },
  { id: 'q-gather', classId: 'warden', level: 3, npc: 'elder', name: '拾遺', text: '帶回兩個遺物', objective: { kind: 'collect', itemId: 'relic', quantity: 2 }, rewards: [{ itemId: 'guardBook' }] },
  { id: 'q-late', classId: 'warden', level: 5, npc: 'elder', name: '驅散遊魂', text: '驅散一隻遊魂', objective: { kind: 'kill', monster: 'wisp', quantity: 1 }, rewards: [{ itemId: 'rallyBook', quantity: 2 }] },
  { id: 'q-rogue', classId: 'rogue', level: 1, npc: 'elder', name: '遊俠的試煉', text: '清掉一隻木樁', objective: { kind: 'kill', monster: 'dummy', quantity: 1 }, rewards: [{ itemId: 'rogueDirk' }] },
]
