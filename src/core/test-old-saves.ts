import { classes } from '../data/classes'
import { huntKinds, huntWorld } from '../data/hunts'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { zoneFixture } from './balance-fixture'
import { balanceGear } from './balance-game'
import { createGame } from './game'
import { withOverland } from './overland'
import { mulberry32 } from './random'
import type { SaveData } from './save'
import { mapOf } from './world'

// 舊進度搬移的測試用正式世界（含化身獵物，戶外連成一片），與 main.ts 相同。

export const huntScene = withOverland(huntWorld)
export const huntGear = { ...balanceGear, world: huntScene }
export const townSpawn = mapOf(huntWorld, 'town').spawn

/** 改版前寫出的存檔：沒有任何格局版本，角色預設站在爐火鎮。 */
export function oldSave(changes: Partial<SaveData> = {}): SaveData {
  const { dungeonLayoutVersion: _, continentLayoutVersion: __, mineLayoutVersion: _m, templeLayoutVersion: _t, sluiceLayoutVersion: _s, towerLayoutVersion: _w, ...base } = zoneFixture('warden', 'dungeon')
  return { ...base, player: { mapId: 'town', ...townSpawn }, ...changes }
}

export const loadSaved = (save: SaveData) =>
  createGame({ ...balanceGear, equipmentSlots: balanceGear.slots, world: huntScene, monsterKinds: huntKinds, skills, classes, quests, random: mulberry32(1), save })
