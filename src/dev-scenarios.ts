import { parseMap } from './core/map'
import type { World } from './core/world'
import { items, type Items } from './data/items'
import { quests as realQuests, type Quests } from './data/quests'
import { world as realWorld } from './data/world'

/** E2E 用的世界情境：世界資料、道具表與任務表（怪物、職業、技能沿用正式資料）。 */
export interface Scenario {
  readonly world: World
  readonly items: Items
  readonly quests: Quests
}

/**
 * 傳送與發現據點的 E2E 要一個離爐火鎮只有一道城門的據點，正式世界的第二據點餘燼渡要穿過野外與地城才到，所以情境在正式世界上加兩樣東西：
 * 爐火鎮東邊大路盡頭的城門通往小據點灰渡（有傳送師與倉庫管理員，排在據點順序第二、傳送費 600，餘燼渡退到第三），爐火鎮多一位任務 NPC 長老（站在商人旁）；
 * 守爐衛有兩個任務：1 級擊殺兩隻灰燼甲蟲、3 級收集兩個飛蛾鱗粉（情境把飛蛾鱗粉標成任務道具）。
 * 傳送費表只有三筆（爐火鎮、第二、第三據點），情境多了灰渡就放不下第四個據點，所以情境拿掉第三據點灰冠堡與它服務的三區（熄火礦坑南端的切換點跟著拿掉）與那些區的任務。
 */
function towns(): Scenario {
  const { town, mine } = realWorld.maps
  const dust = items['moth-dust']
  if (!town || !mine || !dust) throw new Error('正式世界沒有城鎮或熄火礦坑地圖或飛蛾鱗粉')
  const keepSettlement = realWorld.maps.keep?.settlement?.id
  const keepMaps = new Set(realWorld.zones.filter(zone => zone.settlement === keepSettlement).flatMap(zone => zone.maps.map(entry => entry.mapId)).concat(['keep']))
  const ford = parseMap(['..........', '..........', '..........', '..........'], { x: 2, y: 1 }, [], {
    name: '渡口',
    settlement: { id: 'cinder-ford', name: '灰渡' },
    safeZone: [{ x: 0, y: 0, width: 10, height: 4 }],
    npcs: [
      { id: 'ford-teleporter', role: 'teleporter', name: '渡口傳送師', at: { x: 5, y: 1 } },
      { id: 'ford-storekeeper', role: 'storekeeper', name: '渡口倉庫管理員', at: { x: 5, y: 3 } },
    ],
    portals: [
      { at: { x: 0, y: 1 }, to: 'town', arrival: { x: 22, y: 9 } },
      { at: { x: 0, y: 2 }, to: 'town', arrival: { x: 22, y: 10 } },
    ],
  })
  return {
    world: {
      ...realWorld,
      zones: realWorld.zones.filter(zone => zone.settlement !== keepSettlement),
      maps: {
        town: {
          ...town,
          npcs: [...town.npcs, { id: 'elder', role: 'quest-giver', name: '長老', at: { x: 7, y: 8 } }],
          portals: [
            ...town.portals,
            { at: { x: 23, y: 9 }, to: 'ford', arrival: { x: 1, y: 1 } },
            { at: { x: 23, y: 10 }, to: 'ford', arrival: { x: 1, y: 2 } },
          ],
        },
        ford,
        ...Object.fromEntries(Object.entries(realWorld.maps).filter(([id]) => id !== 'town' && !keepMaps.has(id))),
        mine: { ...mine, portals: mine.portals.filter(portal => !keepMaps.has(portal.to)) },
      },
    },
    items: { ...items, 'moth-dust': { ...dust, quest: true } },
    quests: [
      ...realQuests.filter(quest => quest.npc !== 'keep-marshal'),
      { id: 'beetle-sweep', classId: 'warden', level: 1, npc: 'elder', name: '清掃甲蟲', text: '野外的灰燼甲蟲太多了，去清掉兩隻。', objective: { kind: 'kill', monster: 'ash-beetle', quantity: 2 }, rewards: [{ itemId: 'hp-potion', quantity: 2 }] },
      { id: 'dust-gathering', classId: 'warden', level: 3, npc: 'elder', name: '收集鱗粉', text: '帶回兩個飛蛾鱗粉給我。', objective: { kind: 'collect', itemId: 'moth-dust', quantity: 2 }, rewards: [{ itemId: 'mp-potion', quantity: 3 }] },
    ],
  }
}

const scenarios: Readonly<Record<string, () => Scenario>> = { towns }

/** 網址 ?scenario=<名稱> 選的情境；沒有指定回傳 null（用正式資料），不認得的名稱丟例外。只在開發／測試模式使用（見 main.ts）。 */
export function devScenario(name: string | null): Scenario | null {
  if (name === null) return null
  const build = scenarios[name]
  if (!build) throw new Error(`沒有這個 E2E 情境：${name}`)
  return build()
}
