/** 烘焙結果的指紋：清單記下它，地圖、配置、貼圖或烘焙程式改了沒重烘焙就對不上。只給烘焙腳本與測試用。 */
import ground from '../../art-source/dungeon-cave/ground.png?inline'
import rock from '../../art-source/dungeon-cave/rock.png?inline'
import bake from '../../tools/bake-caves.mjs?raw'
import png from '../../tools/png.mjs?raw'
import type { GameMap } from '../core/map'
import { caveFloors, type CaveId } from '../data/caves'
import caves from '../data/caves.ts?raw'
import rockCode from './cave-rock.ts?raw'
import shape from './cave-shape.ts?raw'
import zone from './cave-zone.ts?raw'
import { isMixedFloor } from './cave-zone'
import doors from './portal-door.ts?raw'
import { stairwells } from './stairwell'

/** 會改變烘焙輸出的程式與貼圖。 */
export const caveSources: Readonly<Record<string, string>> = {
  'bake-caves.mjs': bake, 'png.mjs': png, 'caves.ts': caves, 'cave-shape.ts': shape, 'cave-rock.ts': rockCode, 'cave-zone.ts': zone,
  'portal-door.ts': doors, 'rock.png': rock, 'ground.png': ground,
}

export function caveSignature(map: GameMap, mapId: CaveId, sources = caveSources) {
  const input = JSON.stringify([
    map.terrain.map(row => row.map(kind => kind === 'building' ? '#' : kind === 'road' ? '=' : '.').join('')),
    stairwells(map, mapId).map(site => site.at), map.portals.map(portal => portal.at), caveFloors[mapId], sources,
    // 混用樓層的分區由出生點推出（見 `cave-zone.ts`）。
    ...isMixedFloor(mapId) ? [map.spawn] : [],
  ])
  let value = 0x811c9dc5
  for (let i = 0; i < input.length; i++) value = Math.imul(value ^ input.charCodeAt(i), 0x01000193)
  return (value >>> 0).toString(16).padStart(8, '0')
}
