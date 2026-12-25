import { describe, expect, test } from 'vitest'
import { isWalkable, type Tile } from '../core/map'
import { caveArt } from '../data/cave-art'
import { caveFloor, caveFloors, type CaveId } from '../data/caves'
import { world } from '../data/world'
import { caveField } from './cave-shape'
import { caveSignature, caveSources } from './cave-signature'
import { caveZone, gatePosts, isMixedFloor } from './cave-zone'
import { stairwells } from './stairwell'

const caves = Object.keys(caveFloors) as CaveId[]

/** 圖檔的網址，由 Vite 列出磁碟上實際有的檔案。 */
const shipped = Object.keys(import.meta.glob('/public/detail/caves/**/*.{webp,png}', { query: '?url' }))

describe.each(caves)('%s 的岩壁', id => {
  const map = world.maps[id]!
  const height = caveField(map, id).height
  const cells = Array.from({ length: map.width * map.height }, (_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) }))
  const inCave = caveZone(map, id)
  // 混用樓層的石磚區由石牆與嵌牆樓口負責，這裡只看洞窟那一區。
  const sites = stairwells(map, id).filter(({ at }) => inCave(at.x, at.y))
  const mouth = (x: number, y: number) => stairwells(map, id).some(({ at, rows, kind }) => {
    // 3F 下樓口靠鏡頭那側緊貼實牆，往下幾排的牆壓成緩坡讓石階露出來（見 `cave-stairs.test.ts`）。
    const slope = id === 'crypt' && kind === 'down'
    return y >= at.y - 2 && y <= at.y + (slope ? rows - 1 : 0) && x >= at.x - 1 && x <= at.x + 2 || slope && x === at.x + 2 && y === at.y + 3
  })

  test('可走格的格心沒有被岩壁蓋住', () => {
    const covered = cells.filter(c => isWalkable(map, c) && height(c.x, c.y) > 6)
    expect(covered).toEqual([])
  })

  test('上樓石階右前方的岩石壓低，不切掉石階', () => {
    for (const { at } of sites.filter(site => site.kind === 'up')) expect(height(at.x + 2, at.y)).toBeLessThanOrEqual(28)
  })

  // 南緣出口的拱門兩側刻意壓低，不然岩石橫切門柱。
  const arch = (x: number, y: number) => map.portals.some(({ at }) => at.y === map.height - 1 && y === at.y && Math.abs(x - at.x) <= 1)

  test('貼著走道的牆格都有看得到的岩壁', () => {
    const bare = cells.filter(({ x, y }) => map.terrain[y]![x] === 'building' && inCave(x, y) && !mouth(x, y) && !arch(x, y)
      && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => isWalkable(map, { x: x + dx!, y: y + dy! }))
      && height(x, y) < 24)
    expect(bare).toEqual([])
  })

  test('樓口正面是一道直牆，門洞前沒有岩石凸出', () => {
    for (const { at } of sites) {
      for (const dx of [-0.4, 0, 0.5, 1, 1.4]) {
        expect(height(at.x + dx, at.y - 0.6)).toBeGreaterThanOrEqual(60)
        expect(height(at.x + dx, at.y - 0.35)).toBe(0)
      }
    }
  })

  test('遠的那根門柱前面的岩石壓低露出柱腳；靠鏡頭那根旁邊是磚台，過了磚台岩石照原高', () => {
    for (const gate of caveFloor(id).gates ?? []) {
      const [far, near] = gatePosts(map, gate)
      const [ax, ay] = gate.along === 'x' ? [1, 0] : [0, 1]
      const toCave = inCave(gate.at.x + ax, gate.at.y + ay) ? 1 : -1
      const beyond = (post: Tile, step: number) => gate.along === 'x' ? height(post.x + step, post.y) : height(post.x, post.y + step)
      if (toCave > 0) expect(beyond(far!, toCave)).toBeLessThanOrEqual(24)
      expect(beyond(near!, toCave)).toBe(0)
      expect(beyond(near!, toCave * 3)).toBeGreaterThan(40)
    }
  })

  test('石磚區一塊岩石都不長', () => {
    const stray = cells.filter(c => !inCave(c.x, c.y) && height(c.x, c.y) > 0)
    expect(stray).toEqual([])
  })

  test('混用樓層的分區由出生點推出，出生點改了指紋要變；整層洞窟不看出生點', () => {
    const moved = { ...map, spawn: { x: map.spawn.x + 1, y: map.spawn.y } }
    expect(caveSignature(moved, id) !== caveSignature(map, id)).toBe(isMixedFloor(id))
  })

  test('地形、配置、貼圖或烘焙程式改了就要重新烘焙', () => {
    expect(caveArt[id].signature).toBe(caveSignature(map, id))
  })

  test.each(['bake-caves.mjs', 'cave-shape.ts', 'cave-rock.ts', 'cave-zone.ts', 'caves.ts', 'rock.png'])('指紋含 %s 的內容', name => {
    expect(caveSources[name]!.length).toBeGreaterThan(100)
    expect(caveSignature(map, id, { ...caveSources, [name]: caveSources[name] + ' ' })).not.toBe(caveArt[id].signature)
  })

  test('清單列的每個圖塊都在', () => {
    const files = [...Object.keys(caveArt[id].chunks).map(key => key + '.webp'), 'shade.png', 'ground.webp']
    expect(files.length).toBeGreaterThan(2)
    expect(files.filter(file => !shipped.includes(`/public/detail/caves/${id}/${file}`))).toEqual([])
  })
})
