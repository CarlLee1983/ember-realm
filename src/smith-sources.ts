import { entryChance } from './core/loot'
import { huntKinds, huntWorld } from './data/hunts'
import { items } from './data/items'
import { isSmith } from './data/smith'

export const workshops = Object.entries(huntWorld.maps).flatMap(([mapId,map]) =>
  map.npcs.filter(npc => isSmith(npc.id)).map(npc => ({
    mapId, mapName:map.settlement?.name ?? map.name, npcId:npc.id, name:npc.name, ...npc.at,
  })))

interface Source {
  kind:string
  name:string
  mapId:string
  mapName:string
  x:number
  y:number
  chance:number
}

const sources = new Map<string, Source[]>()
for (const [mapId,map] of Object.entries(huntWorld.maps)) {
  const seen = new Set<string>()
  const spawns = [...map.monsterSpawns,...map.bossSpawns]
  const distance = ({at}:typeof spawns[number]) => Math.hypot(at.x-map.spawn.x,at.y-map.spawn.y)
  for (const {kind,at} of spawns.sort((a,b) => distance(a)-distance(b))) {
    if (seen.has(kind)) continue
    seen.add(kind)
    const monster = huntKinds[kind]
    for (const entry of monster.loot?.entries ?? []) {
      const list = sources.get(entry.itemId) ?? []
      list.push({kind,name:monster.name,mapId,mapName:map.name,x:at.x,y:at.y,chance:entryChance(items,entry)})
      sources.set(entry.itemId,list)
    }
  }
}

export function materialSources(itemId:string):readonly Source[] {
  return sources.get(itemId) ?? []
}
