import type Phaser from 'phaser'
import type { MonsterSnapshot } from '../core/monsters'
import { profiles } from '../data/impact-profiles'
import type { ActorBounds } from './actor-bounds'
import { project } from './iso'

// 由暗到亮四階。輪廓與接觸陰影留在地面，不套用活怪的光圈或名稱。
const bones = [
  '             21   12',
  '      12   13412132',
  '  1    12434334321   32',
  '  321  1312321321  13',
  '   23443213211312232',
  '  134443212313211  12',
  '  2321131132121  132',
  ' 12321321 11    12',
  '  22321    13221    3',
  '   11     21  13',
]
const shell = [
  '   21    12       21',
  '    32    21  12332',
  '  1  12 134321 21   2',
  '  132113443211131132',
  '    21333211323221',
  ' 121 122211343221  12',
  '    3211112321112321',
  '   21  32 11  21   2',
  '  1   21        32',
  '      1          1',
]
const wings = [
  '  11              1231',
  '  13221        123332',
  '  1233321    1343321',
  '   12344321134322121',
  '    12232132211232',
  '  13221123432111',
  '    11 132221  1321',
  '  21   121  221   11',
  '      32      1  23',
]
const rubble = [
  '          11',
  '   21   134321   1',
  '       1433321  1321',
  '  1321 132221 143221',
  ' 143321122111 13221  2',
  ' 132221  134321111',
  '  1111  1433221  1321',
  '3   1321122211    11',
  '     11       21',
]
const pool = [
  '    3       1221',
  '         12333321  21',
  '   122123443333321',
  '  13443333322332221',
  ' 123332222233322221',
  '  122221123222211  32',
  '    11    1111',
  '  21    32      221',
]

function remainsArt(kind: string) {
  switch (profiles[kind]?.body) {
    case 'shell': return { rows: shell, colors: ['#24181a', '#643728', '#ac6040', '#dbab69'] }
    case 'wing': return { rows: wings, colors: ['#211a21', '#553d45', '#916455', '#cfaf88'] }
    case 'metal': return { rows: shell, colors: ['#191920', '#4e4849', '#908784', '#c5c4b4'] }
    case 'stone': return { rows: rubble, colors: ['#221d20', '#554945', '#887b6e', '#b9a996'] }
    case 'wood': return { rows: rubble, colors: ['#241911', '#543424', '#986239', '#ce9c5a'] }
    case 'glass': return { rows: rubble, colors: ['#1c2024', '#365257', '#649598', '#b2dad4'] }
    case 'flame': return { rows: rubble, colors: ['#211716', '#50312a', '#b04a24', '#faab48'] }
    case 'spirit': return { rows: pool, colors: ['#292335', '#4d536d', '#7391a0', '#b7d4ce'] }
    case 'slime': return { rows: pool, colors: ['#1b231c', '#3a5031', '#73804a', '#b6c27d'] }
    default: return { rows: bones, colors: ['#2b1d19', '#725339', '#b7996b', '#e2cf9f'] }
  }
}

export function createMonsterRemains(scene: Phaser.Scene, monster: MonsterSnapshot, bounds: ActorBounds) {
  const key = 'remains-' + (profiles[monster.kind]?.body ?? 'bone')
  if (!scene.textures.exists(key)) {
    const { rows, colors } = remainsArt(monster.kind)
    const texture = scene.textures.createCanvas(key, 96, 48)!
    const ctx = texture.getContext()
    ctx.scale(4, 4)
    ctx.translate(12, 7)
    ctx.scale(1, .45)
    const shade = ctx.createRadialGradient(0, 0, 1, 0, 0, 11)
    shade.addColorStop(0, '#170e0bdb')
    shade.addColorStop(1, '#170e0b00')
    ctx.fillStyle = shade
    ctx.fillRect(-12, -14, 24, 24)
    ctx.setTransform(4, 0, 0, 4, 4, 4)
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === ' ') continue
        ctx.fillStyle = colors[Number(row[x]) - 1]
        ctx.fillRect(x, y, 1, 1)
      }
    })
    texture.refresh()
  }
  const at = project(monster)
  const width = Math.min(64, Math.max(26, bounds.halfWidth * 1.5, bounds.height * .8))
  return scene.add.image(at.x, at.y, key).setDepth(-.85).setScale(width / 96)
    .setFlipX(monster.id % 2 === 0)
}
