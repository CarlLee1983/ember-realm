import type Phaser from 'phaser'
import type { MonsterSnapshot } from '../core/monsters'
import type { Point } from '../core/map'
import { bodies, profiles } from '../data/impact-profiles'
import { reducedFieldMotion } from './field-motion'
import { depthOf, project } from './iso'

/** 同時存在的碎片上限；滿了回收最舊的一片。 */
export const maxDebris = 120

const hitLifeMs = 360
const collapseLifeMs = 900
const fadeMs = 260
// 落地後壓在殘骸之上、角色影子與角色之下，不蓋住下一個目標。
const restingDepth = -.8
const unit = 2

interface Style {
  readonly shapes: readonly (readonly string[])[]
  readonly colors: readonly string[]
  /** 一次命中與倒下各噴幾片。 */
  readonly hit: number
  readonly collapse: number
  /** 像素／毫秒平方；負值代表往上飄，永遠不落地。 */
  readonly gravity: number
  readonly spin: number
}

const chip = (shapes: Style['shapes'], colors: Style['colors'], hit: number, collapse: number, gravity = .0009, spin = .012): Style =>
  ({ shapes, colors, hit, collapse, gravity, spin })

const styles: Record<typeof bodies[number], Style> = {
  flesh: chip([['12', '21'], ['1']], ['#5a1c1c', '#a23b30'], 4, 9, .001, 0),
  fur: chip([['1  ', ' 12', '  2'], ['2 1', ' 1 ']], ['#6a4b32', '#b89a74'], 5, 11, .0004, .006),
  hide: chip([['122', ' 11'], ['21']], ['#43331f', '#8d6f45'], 4, 9),
  bone: chip([['3    3', '222222', '1    1'], ['33', '32', ' 2', '33'], ['232', '121']], ['#725339', '#b7996b', '#efe2bd'], 4, 14),
  shell: chip([[' 33', '322', '21 '], ['13', '22']], ['#4a241d', '#8f4f33', '#d79c66'], 5, 11),
  metal: chip([['33'], ['3', '2'], ['232']], ['#a03d16', '#ff9d2e', '#fff2b0'], 6, 12, .0006, 0),
  stone: chip([['233', '122', ' 1 '], ['32', '21']], ['#5c5048', '#a89886', '#ded0bb'], 5, 12, .0012, .008),
  wood: chip([['3333', '1221'], ['3', '2', '2', '1']], ['#3f2616', '#8a5630', '#d7a867'], 5, 11),
  glass: chip([['3 ', '32', '21'], ['3']], ['#4c7f88', '#8cc8cc', '#eafffb'], 6, 13),
  spirit: chip([[' 2 ', '232', ' 2 '], ['2']], ['#4f648c', '#83b4c2', '#dff6f2'], 4, 10, -.00012, 0),
  slime: chip([['12 ', '232', ' 1 '], ['2']], ['#3a5031', '#7c9446', '#cfe07e'], 5, 12, .0011, 0),
  cloth: chip([['221', '12 '], ['1 2', '222']], ['#4a3140', '#7d5866', '#b59a8c'], 4, 9, .00025, .004),
  flame: chip([['3', '2'], ['23', '12'], ['3']], ['#a02c10', '#f07222', '#ffd666'], 6, 13, -.00008, 0),
  wing: chip([['1  ', '232', '  1'], ['23', ' 2', ' 1']], ['#3c2b31', '#8b6656', '#e3cfae'], 5, 11, .00018, .005),
}

interface Piece {
  readonly image: Phaser.GameObjects.Image
  born: number
  life: number
  /** 落地腳點、離地高度與三軸速度。 */
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  gravity: number
  spin: number
  depth: number
  landAt: number
}

function textureFor(scene: Phaser.Scene, body: keyof typeof styles, index: number) {
  const key = 'debris-' + body + '-' + index
  if (scene.textures.exists(key)) return key
  const { shapes, colors } = styles[body]
  const rows = shapes[index]
  const texture = scene.textures.createCanvas(key, Math.max(...rows.map(row => row.length)) * unit, rows.length * unit)!
  const ctx = texture.getContext()
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === ' ') continue
      ctx.fillStyle = colors[Number(row[x]) - 1]
      ctx.fillRect(x * unit, y * unit, unit, unit)
    }
  })
  texture.refresh()
  return key
}

/** 命中碎屑與倒下散架。碎片只是圖像，不接收指標事件；圖像與紋理都重複使用。 */
export class Debris {
  private readonly live: Piece[] = []
  private readonly free: Piece[] = []
  private seed = 1
  private listening = false

  constructor(private readonly scene: Phaser.Scene) {}

  /** 由打中的一方 from 往怪物的反側噴出。 */
  hit(now: number, monster: MonsterSnapshot, height: number, from: Point) {
    const { body, style, foot } = this.styleOf(monster)
    const at = project(from)
    const heading = Math.atan2(foot.y - at.y, foot.x - at.x)
    for (let i = 0; i < style.hit; i++) {
      const angle = heading + this.spread(.9)
      const speed = .05 + this.random() * .06
      this.spawn(body, i, {
        born: now, life: hitLifeMs, x: foot.x, y: foot.y, z: height * (.4 + this.random() * .25),
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed / 2, vz: .04 + this.random() * .1,
        depth: depthOf(monster) + .3,
      })
    }
  }

  /** 身體散開落地。給 from 時整體偏向遠離出手者的一側。 */
  collapse(now: number, monster: MonsterSnapshot, height: number, from?: Point) {
    const { body, style, foot } = this.styleOf(monster)
    const at = from && project(from)
    const length = at ? Math.hypot(foot.x - at.x, foot.y - at.y) || 1 : 1
    const push = at ? { x: (foot.x - at.x) / length * .03, y: (foot.y - at.y) / length * .015 } : { x: 0, y: 0 }
    for (let i = 0; i < style.collapse; i++) {
      const angle = (i + this.random()) / style.collapse * Math.PI * 2
      const speed = .015 + this.random() * .05
      this.spawn(body, i, {
        born: now, life: collapseLifeMs, x: foot.x + this.spread(6), y: foot.y + this.spread(3),
        z: height * (.15 + this.random() * .65),
        vx: Math.cos(angle) * speed + push.x, vy: Math.sin(angle) * speed / 2 + push.y, vz: this.random() * .11,
        depth: depthOf(monster) + .3,
      })
    }
  }

  update(now: number) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const piece = this.live[i]
      if (now - piece.born < piece.life) this.place(piece, now)
      else {
        this.live.splice(i, 1)
        this.retire(piece)
      }
    }
  }

  clear() {
    for (const piece of this.live) this.retire(piece)
    this.live.length = 0
  }

  private styleOf(monster: MonsterSnapshot) {
    const body = (profiles[monster.kind]?.body ?? 'bone') as keyof typeof styles
    return { body, style: styles[body], foot: project(monster) }
  }

  private random() {
    this.seed = this.seed * 16807 % 2147483647
    return this.seed / 2147483647
  }

  private spread(range: number) {
    return (this.random() * 2 - 1) * range
  }

  private retire(piece: Piece) {
    piece.image.setVisible(false)
    this.free.push(piece)
  }

  private spawn(body: keyof typeof styles, index: number, start: Pick<Piece, 'born' | 'life' | 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz' | 'depth'>) {
    if (reducedFieldMotion()) return
    const style = styles[body]
    const key = textureFor(this.scene, body, index % style.shapes.length)
    const piece = this.free.pop() ?? (this.live.length >= maxDebris ? this.live.shift() : undefined) ?? this.create(key)
    const { gravity } = style
    Object.assign(piece, start, {
      gravity,
      spin: style.spin * this.spread(1),
      // z(t) = z + vz t - g t² / 2 的正根。
      landAt: gravity > 0 ? (start.vz + Math.sqrt(start.vz ** 2 + 2 * gravity * start.z)) / gravity : Infinity,
    })
    piece.image.setTexture(key).setVisible(true)
    this.live.push(piece)
    this.place(piece, start.born)
  }

  private create(key: string): Piece {
    if (!this.listening) {
      this.listening = true
      this.scene.events.once('shutdown', () => {
        for (const { image } of [...this.live, ...this.free]) image.destroy()
        this.live.length = this.free.length = 0
        this.listening = false
      })
    }
    return { image: this.scene.add.image(0, 0, key), born: 0, life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, gravity: 0, spin: 0, depth: 0, landAt: 0 }
  }

  private place(piece: Piece, now: number) {
    const age = now - piece.born
    const t = Math.min(age, piece.landAt)
    const height = Math.max(0, piece.z + piece.vz * t - piece.gravity * t * t / 2)
    piece.image
      .setPosition(piece.x + piece.vx * t, piece.y + piece.vy * t - height)
      .setRotation(piece.spin * t)
      .setAlpha(Math.min(1, (piece.life - age) / fadeMs))
      .setDepth(age < piece.landAt ? piece.depth : restingDepth)
  }
}
