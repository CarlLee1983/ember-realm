import { classes } from '../data/classes'
import { enhancementData } from '../data/enhancement'
import { equipmentSlots } from '../data/equipment'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { weaponTypes } from '../data/weapons'
import { world } from '../data/world'
import type { GearRules } from './equipment'
import { createGame, type Game } from './game'
import type { Random } from './random'
import type { SaveData } from './save'

/** 平衡模擬用的遊戲（與 balance-bot*.ts、balance-fixture.ts 同屬非遊戲規則，不計覆蓋率）：正式資料加等級任務表；給存檔就從存檔開始。 */
export const balanceGear: GearRules = { items, slots: equipmentSlots, weaponTypes, enhancement: enhancementData }

export function createBalanceGame(random: Random, save?: SaveData, scene = world): Game {
  return createGame({ world: scene, random, monsterKinds, items, skills, classes, weaponTypes, equipmentSlots, enhancement: enhancementData, quests, ...(save ? { save } : {}) })
}
