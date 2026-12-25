import type { Point } from '../core/map'
import { actorsInView } from './actor-window'
import type { Snapshot } from '../core/game'
import { basePlayerTexture, companionArt, monsterTexture, npcTexture } from './art'
import { fullFrameKey, warmFrameRoster } from './full-frames'

let preparing = 0
export const preparingFrames = () => preparing > 0

// 比精靈提早約三個橫向格距開始解碼，跨區不進入準備狀態。
const preloadMargin = 288

/** 戶外沿著視野預取。獨立場景一次備妥全圖，怪物移進鏡頭時不必等解碼。 */
function rosterOf(snapshot: Snapshot, scroll?: Point) {
  return snapshot.spaceId === 'overland' ? actorsInView(snapshot, scroll, preloadMargin) : snapshot
}

/** 開場只解碼要出場的種類，包含變身前後兩個身分。 */
export function frameRoster(snapshot: Snapshot) {
  return keysOf(rosterOf(snapshot))
}

function keysOf(snapshot: Snapshot) {
  const keys = new Set<string>()
  function include(texture:string, gear?:Parameters<typeof fullFrameKey>[1]) {
    for(const rear of [false,true]) {
      const key = fullFrameKey(texture,gear,undefined,rear)
      if (key) keys.add(key)
    }
  }
  const id = snapshot.character?.classId ?? 'warden'
  const {weaponType, equipment} = snapshot.inventory
  include(basePlayerTexture(snapshot,false),{
    id, weapon:weaponType, shield:!!equipment.offhand?.[0], ember:equipment.weapon?.[0]?.id === 'cinder-blade',
  })
  if(snapshot.form) include('illustrations/forms/'+snapshot.form.id)
  for(const m of snapshot.monsters) include(monsterTexture(m.kind))
  for(const c of snapshot.companions) include(companionArt(c.kind))
  for(const n of snapshot.npcs) include(npcTexture(n.id, n.role))
  return keys
}

// 比較預載範圍內的身分，僅當角色進出範圍或換裝時重新組鍵。
let active: Snapshot | undefined
function sameRoster(a:Snapshot, b:Snapshot) {
  const x = a.inventory, y = b.inventory
  return a.character?.classId === b.character?.classId && a.character?.gender === b.character?.gender &&
    a.form?.id === b.form?.id &&
    x.weaponType === y.weaponType && x.equipment.weapon?.[0]?.id === y.equipment.weapon?.[0]?.id &&
    !!x.equipment.offhand?.[0] === !!y.equipment.offhand?.[0] &&
    a.monsters.length === b.monsters.length && a.monsters.every((m,i) => m.kind === b.monsters[i].kind) &&
    a.companions.length === b.companions.length && a.companions.every((c,i) => c.kind === b.companions[i].kind) &&
    a.npcs.length === b.npcs.length && a.npcs.every((n,i) => n.id === b.npcs[i].id && n.role === b.npcs[i].role)
}

export function syncFrameRoster(current:Snapshot, scroll?:Point) {
  const snapshot = rosterOf(current, scroll)
  if (active && sameRoster(active,snapshot)) return
  active = snapshot
  return warmFrameRoster(keysOf(snapshot),false)
}

export async function prepareFrames(snapshot:Snapshot) {
  preparing++
  active = rosterOf(snapshot)
  try { await warmFrameRoster(keysOf(active),true) }
  finally { preparing-- }
}
