import type Phaser from 'phaser'
import { hellfireArt } from './enemy-spell'

const palettes = {
  'rift-breath': ['#087478', '#65eed8', '#ffebb1'],
  thunder: ['#3d2caa', '#a088ff', '#ecfaff'],
  venom: ['#3c740b', '#abeb23', '#ffffb5'],
  firebolt: ['#ed3610', '#ff9a15', '#fff896'],
  fireball: ['#c41d06', '#ff650a', '#ffdf44'],
  firestorm: ['#ba083e', '#ff3728', '#ffb63c'],
  frostbind: ['#274ec7', '#39d3ff', '#c5fdff'],
  lull: ['#732bce', '#cf7cff', '#fff0bd'],
  hush: ['#086589', '#0ae0cd', '#9bfff1'],
  arcane: ['#4931c6', '#928aff', '#e1fbff'],
}
type Spell = keyof typeof palettes
const turn = Math.PI * 2

/** 以 88px 畫面座標描繪，原點固定在彈頭。 */
function draw(ctx: CanvasRenderingContext2D, spell: Spell, frame: number) {
  const [edge, mid, light] = palettes[spell]
  const angle = frame * turn / 6
  const wave = Math.sin(angle)
  const ice = spell === 'frostbind'
  const storm = spell === 'firestorm'
  const moon = spell === 'lull'
  const sound = spell === 'hush'
  const fire = storm || spell === 'fireball' || spell === 'firebolt'

  function shape(color: string, x: number, y: number, ...points: number[]) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
    ctx.fill()
  }

  function glow(x: number, radius: number) {
    const gradient = ctx.createRadialGradient(x, 0, 0, x, 0, radius)
    gradient.addColorStop(0, light)
    gradient.addColorStop(.35, mid + 'dd')
    gradient.addColorStop(1, edge + '00')
    ctx.fillStyle = gradient
    ctx.fillRect(x - radius, -radius, radius * 2, radius * 2)
  }

  function arc(color: string, radius: number, start: number, span: number, width: number) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.arc(0, 0, radius, start, start + span)
    ctx.stroke()
  }

  function star(x: number, y: number, r: number) {
    const s = r * .25
    shape(light, x - r, y, x - s, y - s, x, y - r * 1.4, x + s, y - s,
      x + r, y, x + s, y + s, x, y + r * 1.4, x - s, y + s)
  }

  // 尖端沿半徑前進，紅蓮的花瓣往旋轉反方向彎。
  function burst(count: number, radius: number, length: number, width: number, spin: number) {
    ctx.save()
    ctx.rotate(spin)
    for (let i = 0; i < count; i++) {
      const x = radius * (i % 2 ? .76 : 1)
      const bend = storm ? width * 1.6 : 0
      const base = Math.max(0, x - length)
      shape(mid, x, 0, base + length * .35, width - bend, base, -bend, base + length * .4, -width - bend)
      shape(light, x, 0, base, -bend, base + length * .4, -width * .75 - bend)
      ctx.rotate(turn / count)
    }
    ctx.restore()
  }

  if (spell === 'rift-breath') {
    // 雙股風刃沿飛行方向捲合，留空中央，讓玩家看清預警格。
    for (const side of [-1, 1]) {
      const h = side * (12 + frame * 1.6)
      ctx.beginPath()
      ctx.moveTo(-41, 0)
      ctx.bezierCurveTo(-23, -h * .3, 3, h * 1.8, 24, 0)
      ctx.bezierCurveTo(7, h * 1.25, -19, -h * .5, -41, 0)
      ctx.fillStyle = mid
      ctx.fill()
      ctx.strokeStyle = edge
      ctx.lineWidth = .8
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(-26, side * wave * 2)
      ctx.quadraticCurveTo(9, h * 1.7, 28, -side * 4)
      ctx.strokeStyle = light
      ctx.lineWidth = 1.6
      ctx.stroke()
    }
    return
  }
  const size = storm ? 12 : spell === 'fireball' ? 10 : 7
  glow(-8, size * 2.5)
  glow(0, size * 2)
  for (let i = 0; i < 13; i++) {
    const distance = 10 + (i * 11 + frame * 5) % 30
    const y = Math.round(Math.sin(i * 4 + angle) * (size + i % 4))
    if (moon || ice) star(-distance, y, 1 + i % 3)
    else {
      ctx.fillStyle = i % 2 ? light : mid
      ctx.fillRect(-distance, y, i % 3 + 1, 1.5)
    }
  }
  if (spell === 'thunder') {
    for (const side of [-1, 1]) {
      const bend = side * (6 + 4 * wave)
      shape(mid, -40, -bend, -20, 2, -23, bend, -6, -4, -7, -10, 9, 0, -11, 9, -10, 3, -28, bend + 2)
      shape(light, -38, -bend, -16, 4, -12, -5, 9, 0, -10, 0, -15, 7)
    }
    star(3, 0, 9)
  } else if (spell === 'venom') {
    for (let i = 0; i < 7; i++) {
      const x = i ? -(i * 5 + frame * 2) % 34 : 0
      const y = i ? Math.sin(i * 4 + angle) * 9 : 0
      const radius = i ? 2 + i % 3 : 8
      ctx.fillStyle = mid
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, turn)
      ctx.fill()
      star(x - 1, y - 1, radius / 2)
    }
  } else if (fire) {
    for (const sign of [-1, 1]) {
      const h = size * sign
      const tip = -34 + 5 * wave * sign
      shape(edge, 5, 0, -1, h, -14, h * .75, -24, h * 1.1, -20, h * .55, tip, h * .8, -15, 0)
      shape(mid, 4, 0, -4, h * .8, -17, h * .45, -13, h * .2, tip, h * .5, -23, 0)
    }
    shape(light, 6, 0, -5, -4, -15, -2, -11, -1, -38 + 3 * wave, wave, -12, 2, -16, 4, -4, 3)
    if (spell === 'firebolt') {
      shape(mid, 12, 0, -6, -7, -3, 0, -6, 7)
      shape(light, 11, 0, -5, -5, -1, 0, -5, 5)
      shape('#ffffff', 9, 0, -3, -2, -23, 0, -3, 2)
      return
    }
    if (storm) burst(9, 16, 14, 5, angle)
    for (let i = 0; i < 3; i++) {
      arc(i === 0 ? edge : mid, size - i, angle + i * 2, 2.2, 3)
      arc(light, size - 3, angle + i * 2, 1.6, 2)
    }
    glow(0, size * .88)
    star(0, 0, 5 + wave)
  } else if (ice) {
    shape(mid, -38, 0, -3, -3, 9, 0, -3, 3)
    burst(6, 11 + wave, 10, 2.5, 0)
    shape(light, 13, 0, -2, -6, -12, 0, -2, 6)
    shape(mid, 13, 0, -2, 6, -12, 0)
    shape('#ffffff', 13, 0, -2, -5, -5, -1)
  } else if (sound) {
    for (let i = 0; i < 4; i++) {
      ctx.save()
      ctx.translate(-i * 9, 0)
      const r = 9 + 2 * Math.sin(angle - i)
      arc(mid, r, -1.3, 2.6, 3)
      arc(light, r + 1, -1.3, 2.6, 1.3)
      ctx.restore()
    }
    star(0, 0, 5)
  } else if (moon) {
    ctx.rotate(wave * .25)
    shape(light, -5, -10, 2, -9, 8, -5, 10, 1, 7, 7, 1, 10, -6, 9,
      0, 7, 4, 3, 4, -3, 1, -7)
    star(-4, wave * 2, 4)
  } else {
    burst(8, 10, 10, 3, angle)
    star(0, 0, 6)
  }
}

export function flightSpellTexture(scene: Phaser.Scene, id: string, frame: number): string {
  if (id === 'hellfire') {
    const key = 'spell-hellfire-' + frame
    if (!scene.textures.exists(key)) {
      const source = scene.textures.get(hellfireArt).getSourceImage() as HTMLImageElement
      const w = source.width / 2, h = source.height / 3
      const texture = scene.textures.createCanvas(key, w, h)!
      texture.getContext().drawImage(source, frame % 2 * w, Math.floor(frame / 2) * h, w, h, 0, 0, w, h)
      texture.refresh()
    }
    return key
  }
  const spell = Object.hasOwn(palettes, id) ? id as Spell : 'arcane'
  const key = `spell-${spell}-${frame}`
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, 176, 176)!
    const ctx = texture.getContext()
    ctx.save()
    ctx.translate(88, 88)
    ctx.scale(2, 2)
    draw(ctx, spell, frame)
    ctx.restore()
    texture.refresh()
  }
  return key
}
