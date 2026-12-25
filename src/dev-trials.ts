import { parseMap, type MonsterSpawn } from './core/map'
import type { World } from './core/world'
import { world } from './data/world'

const entrance = { x: 2, y: 2 }

/** 封印地庫換成一間空石室，只放指定的怪；首領生成點是練功區的必要資料，放在最遠的角落。 */
function vaultTrial(spawns: readonly MonsterSpawn[]): World {
  const { crypt, vault } = world.maps
  if (!crypt || !vault) throw new Error('正式世界沒有沉鐘墓廊或封印地庫')
  const wall = '#'.repeat(24)
  const floor = '#' + ','.repeat(22) + '#'
  const room = parseMap([wall, ...Array<string>(13).fill(floor), wall], entrance, spawns, {
    name: vault.name,
    entrance,
    bossSpawns: vault.bossSpawns.map(spawn => ({ ...spawn, at: { x: 21, y: 12 } })),
    portals: vault.portals.slice(0, 1).map(portal => ({ ...portal, at: { x: 1, y: 4 } })),
  })
  return {
    ...world,
    maps: {
      ...world.maps,
      crypt: { ...crypt, portals: crypt.portals.map(portal => (portal.to === 'vault' ? { ...portal, arrival: entrance } : portal)) },
      vault: room,
    },
  }
}

/** 地獄犬在 (6, 4)，南邊四格 (6, 5) 到 (6, 8) 是淨空的火道。 */
export const houndTrial = () => vaultTrial([{ kind: 'hellhound', at: { x: 6, y: 4 } }])

/** 站在 (9, 7) 會被兩隻熔岩小鬼與一隻熔渣蝙蝠從三面追上。 */
export const swarmTrial = () => vaultTrial([
  { kind: 'magma-imp', at: { x: 14, y: 9 } },
  { kind: 'magma-imp', at: { x: 5, y: 12 } },
  { kind: 'slag-bat', at: { x: 13, y: 12 } },
])

/** 站在 (7, 7) 時，熔渣石像與砧背獸都看得到玩家。 */
export const pairTrial = () => vaultTrial([
  { kind: 'slag-golem', at: { x: 9, y: 8 } },
  { kind: 'anvil-back', at: { x: 5, y: 5 } },
])
