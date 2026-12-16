import type { NpcRole } from '../core/map'

/**
 * 據點必備的 NPC 角色（見 spec「據點必備的 NPC 角色清單是資料」）：每張據點地圖都要有；
 * 任務 NPC 不在這裡，只有放了任務的據點才需要（任務表引用的 NPC 檢查見 `checkQuests`）。
 */
export const settlementRoles: readonly NpcRole[] = ['merchant', 'storekeeper', 'teleporter', 'priest', 'recruiter']
