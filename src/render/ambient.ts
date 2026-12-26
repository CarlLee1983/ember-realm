import type Phaser from 'phaser'
import { beaconLamps, replyLights } from './tower'
import { softLight } from './soft-light'
import type { GameMap, Point, Terrain } from '../core/map'
import { floorTheme, underground } from './floors'
import { PANEL_HEIGHT, project, VIEW } from './iso'
import { panelDepth } from './theme'
import { waterAccent } from './waterfront'

export function ambientFrame(timeMs: number, reducedMotion: boolean) {
  return reducedMotion ? null : Math.floor(timeMs / 50)
}

export function signalGlow(seconds: number | null, index: number) {
  if (seconds === null) return 0
  const delay = (index >= 3 ? 3 : 0) + (index % 3) * .52
  return (.5 + .5 * Math.cos((seconds - delay) * Math.PI / 3)) ** 10
}

type View = Pick<Phaser.Cameras.Scene2D.Camera, 'scrollX' | 'scrollY'>

export function visibleAccent({ x, y }: Point, view: View, feet: readonly Point[]) {
  return x > view.scrollX - 30 && x < view.scrollX + VIEW.width + 30
    && y > view.scrollY - 30 && y < view.scrollY + VIEW.height - PANEL_HEIGHT + 30
    && !feet.some(actor => Math.abs(actor.x - x) < 36 && actor.y >= y - 20 && actor.y <= y + 80)
}

type Kind = 'fire' | 'lamp' | 'portal' | 'water' | 'leaf' | 'ember'
type Accent = Point & { kind: Kind; seed: number; signal?: number; source?: Phaser.GameObjects.Image; halo?: Phaser.GameObjects.Image }

// 原畫裡的發光點，相對於圖像左上。城門和祭壇的燭火在兩側。
const lights: Record<string, [Kind, number, number][]> = {
  'props/forge': [['fire', .47, .61]],
  'props/watch-fire': [['fire', .50, .26]],
  'props/wall-sconce': [['fire', .42, .25]],
  'props/stairs-down': [['lamp', .22, .28], ['lamp', .40, .26]],
  'props/dungeon-entrance': [['fire', .44, .65], ['fire', .79, .56]],
  'props/mine-entrance': [['lamp', .62, .52]],
  'props/campsite': [['fire', .42, .56]],
  'props/anvil': [['fire', .55, .22]],
  'props/sea-lamp': [['lamp', .5, .45]],
  'props/lamp': [['lamp', .39, .29], ['lamp', .61, .43]],
  'props/altar': [['lamp', .20, .47], ['lamp', .80, .47]],
  'props/portal': [['portal', .49, .56]],
  'props/gate': [['lamp', .18, .65], ['lamp', .82, .65], ['portal', .5, .72]],
}

function vignetteTexture(scene: Phaser.Scene) {
  const key = 'dungeon-vignette'
  if (scene.textures.exists(key)) return key
  const w = 480, h = 270
  const texture = scene.textures.createCanvas(key, w, h)!
  const ctx = texture.getContext()
  const shade = ctx.createRadialGradient(w / 2, h / 2, w * .24, w / 2, h / 2, w * .62)
  shade.addColorStop(0, 'rgba(6,6,14,0)')
  shade.addColorStop(.68, 'rgba(6,6,14,0.12)')
  shade.addColorStop(1, 'rgba(4,5,12,0.38)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, w, h)
  texture.refresh()
  return key
}

function spark(fx: Phaser.GameObjects.Graphics, x: number, y: number, color: number, strength: number) {
  fx.fillStyle(color, strength * .16).fillEllipse(x, y, 2.6, 3.6, 12)
  fx.fillStyle(color, strength * .8).fillEllipse(x, y, 1.2, 2.2, 10)
}

/** 共用地圖更新時鐘和一張 Graphics，不建立每粒物件、事件監聽或計時器。 */
export class Ambient {
  private readonly accents: Accent[] = []
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  private readonly fx: Phaser.GameObjects.Graphics
  private readonly vignette?: Phaser.GameObjects.Image
  private last: number | null = null

  constructor(private readonly scene: Phaser.Scene, private readonly map: GameMap, private readonly id: string, streamed = false) {
    this.fx = scene.add.graphics().setDepth(map.width + map.height + 1)
    if (underground.has(id) && typeof scene.textures?.createCanvas === 'function') {
      const height = VIEW.height - PANEL_HEIGHT
      this.vignette = scene.add.image(VIEW.width / 2, height / 2, vignetteTexture(scene))
        .setDisplaySize(VIEW.width, height).setScrollFactor(0).setDepth(panelDepth - 2)
    }
    if (streamed) return
    for (const [y, row] of map.terrain.entries()) {
      for (const [x, terrain] of row.entries()) this.terrain({ x, y }, terrain, id, !!map.settlement)
    }
  }

  terrain(tile: Point, terrain: Terrain, id: string, city: boolean, local = tile) {
    const n = Math.abs(Math.imul(tile.x + 41, 73856093) ^ Math.imul(tile.y + 13, 19349663)) >>> 6
    if (terrain === 'water') {
      const spot = waterAccent(this.map, id, tile, local)
      if (spot) this.add('water', spot)
    } else if (terrain === 'grass' && n % (city ? 29 : 15) === 0) this.add('leaf', project(tile))
    else if (n % 21 === 0 && (underground.has(id) || ['wastes', 'canyon'].includes(floorTheme(id))))
      this.add('ember', project(tile))
  }

  private add(kind: Kind, at: Point, source?: Phaser.GameObjects.Image) {
    const seed = Math.abs(Math.sin(at.x * 37 + at.y * 113) * 1387) % 1
    const halo = source && softLight(this.scene, kind === 'portal' ? 'portal' : 'fire', Math.round(at.x), Math.round(at.y))
      .setDepth(this.fx.depth - .1).setVisible(false)
    const signal = this.id === 'tower-top' && source?.texture.key === 'props/sea-lamp'
      ? beaconLamps.findIndex(mark => project(mark).x === source.x)
      : undefined
    this.accents.push({ ...at, kind, seed, source, halo, signal })
  }

  /** key 是原畫的紋理鍵；染色過的副本要靠它找到燈火位置。 */
  register(image: Phaser.GameObjects.Image, key: string = image.texture.key) {
    for (const [kind, x, y] of lights[key] ?? []) {
      const fx = image.flipX ? 1 - x : x
      this.add(kind, {
        x: image.x + (fx - image.originX) * image.displayWidth,
        y: image.y + (y - image.originY) * image.displayHeight,
      }, image)
    }
  }

  update(timeMs: number, feet: readonly Point[]) {
    const frame = ambientFrame(timeMs, this.reduced.matches)
    if (frame === this.last) return
    this.last = frame
    const fx = this.fx.clear()
    if (frame === null) {
      for (const accent of this.accents) accent.halo?.setVisible(false)
      return
    }
    const t = frame / 20
    const camera = this.scene.cameras.main
    if (this.id === 'tower-top') {
      for (const [i, point] of replyLights.entries()) {
        if (!visibleAccent(point, camera, feet)) continue
        const pulse = signalGlow(t, i + 3)
        if (pulse < .01) continue
        fx.fillStyle(0xffad43, pulse * .28).fillEllipse(point.x, point.y, 16, 16)
        fx.fillStyle(0xfff4bd, pulse).fillEllipse(point.x, point.y, 5, 5)
        for (let j = 0; j < 6; j++) {
          const x = point.x + 2 * Math.sin(t * 3 + i + j), y = point.y + 20 + 4 * j
          fx.lineStyle(1, 0xffd785, pulse * (.75 - j * .1)).lineBetween(x - 4, y, x + 4, y)
        }
      }
    }
    for (const a of this.accents) {
      a.halo?.setVisible(false)
      if (a.source && a.source.alpha < 1) continue
      const { kind, seed } = a
      const wind = kind === 'leaf'
      const rise = kind === 'ember'
      const period = kind === 'water' ? 2.7 + seed * 2.5 : wind ? 4.4 : 3.2
      const p = (seed + t / period) % 1
      const phase = p * Math.PI * 2
      const x = Math.round(a.x + (wind ? 76 * (p - .5) + 8 * Math.sin(phase) : rise ? 9 * Math.sin(phase) : 0))
      const y = Math.round(a.y + (wind ? 32 * (p - .5) + 6 * Math.sin(phase * 2) : rise ? -58 * p : 0))
      if (!visibleAccent({ x, y }, camera, feet)) continue
      const fade = Math.sin(Math.PI * p)
      if (wind) {
        const w = 2 + 4 * Math.abs(Math.cos(phase * 2))
        const tilt = Math.sin(phase * 2) * 1.4
        fx.fillStyle(0x33250b, fade * .2).fillEllipse(x + 3, y + 6, w, 1.2, 12)
        fx.fillStyle(seed > .5 ? 0xffce69 : 0xc7bb58, fade * .76).beginPath()
          .moveTo(x, y - tilt).lineTo(x + w * .4, y - 1)
          .lineTo(x + w, y + tilt).lineTo(x + w * .55, y + 1.2)
          .lineTo(x, y - tilt).fillPath()
        fx.lineStyle(.45, 0x885528, fade * .7).lineBetween(x - .7, y - tilt, x + w * .6, y)
      } else if (rise) {
        const color = this.id === 'crypt' ? 0x72eece : this.id === 'vault' ? 0xe1b2ff : this.id === 'shaft' ? 0x76d6ff : this.id === 'core' ? 0xff7a3c : this.id === 'temple' ? 0xe8d29c : this.id === 'sanctum' ? 0x8cb8ff : this.id === 'altar' ? 0xe8503c : this.id === 'cistern' ? 0x68d4de : this.id === 'tower-2f' ? 0x8ce0f0 : this.id === 'tower-3f' ? 0x8ee2c8 : this.id === 'tower-4f' ? 0xf2be68 : this.id === 'tower-5f' ? 0xd8a868 : this.id === 'tower-6f' ? 0xb8d8ff : 0xffb45c
        fx.fillStyle(color, .09 * fade).fillEllipse(x, y, 6, 7, 16)
        spark(fx, x, y, color, fade * .9)
      } else if (kind === 'water') {
        // 一陣風掠過相鄰的兩三條波峰。亮邊隨波變短，最遠不超過 7 × 3 的半徑。
        const gleam = fade ** 4, drift = 2.6 * Math.sin(phase)
        const width = 1 + gleam * (2 + seed)
        fx.lineStyle(.77, 0xacddd7, gleam * .54).lineBetween(x + drift - width, y + .38, x + drift + width, y - .25)
        fx.lineStyle(.64, 0xe4e8c0, gleam * .51).lineBetween(x - drift, y + 2.2, x - drift + width, y + 1.86)
        if (seed > .45) fx.lineStyle(.58, 0xf5e6af, gleam * .32).lineBetween(x - 5, y - 1.6, x - 2, y - 1.9)
      } else if (kind === 'portal') {
        const glow = .5 + .5 * Math.sin(phase)
        a.halo?.setVisible(true).setDisplaySize(42 + glow * 15, 60 + glow * 12).setAlpha(.06 + .19 * glow)
        for (let i = 0; i < 5; i++) {
          const k = (p + i / 5) % 1
          spark(fx, x + Math.sin(i * 8 + k * 3) * 12, y + 20 - k * 44, 0xe0ffff, Math.sin(k * Math.PI))
        }
      } else {
        const glow = a.signal !== undefined && a.signal >= 0 ? .28 + .92 * signalGlow(t, a.signal)
          : .56 + .22 * Math.sin(phase * 2) + .13 * Math.sin(phase * 5) + .09 * Math.cos(phase * 8)
        const size = (kind === 'lamp' ? 13 : 26) + glow * 12
        a.halo?.setVisible(true).setDisplaySize(size * 2, size * 2).setAlpha(1 - (1 - .13 * glow) ** 4)
        fx.fillStyle(0xffeca5, glow * .5).fillEllipse(x, y, 2.5, 2 + 4 * glow)
        if (kind === 'fire') {
          for (let i = 0; i < 4; i++) {
            const k = (p * 2 + i / 4) % 1
            spark(fx, x + Math.sin(i * 9 + k * 4) * 8, y - 38 * k, 0xffc05c, 1 - k)
          }
        }
      }
    }
  }

  destroy() {
    this.vignette?.destroy()
    for (const accent of this.accents) accent.halo?.destroy()
    this.fx.destroy()
  }
}
