import * as fieldMotion from './field-motion'
import type Phaser from 'phaser'
import { afterEach, expect, it, vi } from 'vitest'
import type { Snapshot } from '../core/game'
import { BattleFx } from './battle-fx'
import { SceneClock } from './frame-clock'
import { project } from './iso'
import * as frames from './full-frames'
import * as knell from './knell-light'
import { ActorSprite, FrameDisplay } from './actor-sprite'
import { artPaths, playerTexture } from './art'
import { CreatureMotion, playerIdentity } from './creature-motion'
import { bladeContact } from './melee-fx'

// 無 DOM 的姿勢測試不建立地面畫布。投影和對位由 ground-shadow.spec.ts 驗證。
vi.mock('./actor-shadow', () => ({ createActorShadow: () => ({ update() {}, report() {}, fade() {} }) }))

afterEach(() => { vi.restoreAllMocks() })

// 不載入 DOM 圖片，觀察 Phaser 收到的底圖位置、方向和角度。
function waitingActor(texture = 'illustrations/monsters/ash-beetle') {
  const drawImage = vi.fn(), fillRect = vi.fn()
  const transform = vi.fn(), lineTo = vi.fn()
  const path = { transform, lineTo, clip() {}, beginPath() {}, moveTo() {}, fill() {} }
  let surface = { key: 'pose', canvas: { width: 144, height: 144 }, getContext: () => ({ ...path, clearRect() {}, drawImage, save() {}, restore() {}, fillRect }) }
  const image = {
    setDisplaySize() { return this },
    scene: { textures: { createCanvas: (_: string, width: number, height: number) => { surface = { ...surface, canvas: {width, height} }; return surface }, remove() {} } },
    once() {}, flipX: false, rotation: 0, x: 0, y: 0,
    texture: { key: texture },
    setTexture(key: string) { this.texture = key === surface.key ? surface : { key }; return this },
    scaleY: 1, displayOriginY: 0,
    setOrigin(_: number, y: number) { this.displayOriginY = y * surface.canvas.height; return this },
    setScale(scale: number) { this.scaleY = scale; return this }, setAlpha() { return this },
    setFlipX(right: boolean) { this.flipX = right; return this },
    setRotation(angle: number) { this.rotation = angle; return this },
    setPosition(x: number, y: number) { this.x = x; this.y = y; return this },
  }
  const container = { setPosition() { return this }, setDepth() { return this } }
  const scene = { textures: { exists: () => true }, add: { image: () => image, container: () => container } } as unknown as Phaser.Scene
  const actor = new ActorSprite(scene, image.texture.key, [], .54, new CreatureMotion('ash-beetle', 1))
  return { actor, image, container, drawImage, fillRect, transform, lineTo }
}

function knightActor() {
  vi.spyOn(frames, 'fullFrameImage').mockReturnValue({ width: 1280, height: 1152 } as HTMLImageElement)
  vi.spyOn(frames, 'reactionImage').mockReturnValue(
    Object.assign({ width: 640, height: 288 } as HTMLImageElement, { sourceSheet: 'reactions/forms/knell-knight' }))
  const draw = vi.spyOn(knell, 'drawKnellLight').mockImplementation(() => {})
  const { actor, image, container } = waitingActor('illustrations/forms/knell-knight')
  const layers = [image]
  const setAlpha = vi.fn()
  Object.assign(container, {
    setAlpha, getIndex: () => layers.indexOf(image),
    addAt: (light: typeof image, i: number) => layers.splice(i, 0, light),
    add: (light: typeof image) => layers.push(light),
  })
  Object.assign(image.scene, { add: { image: () => ({ ...image, setBlendMode() { return this } }) } })
  return { actor, draw, layers, setAlpha }
}

function swinging(texture?: string) {
  vi.spyOn(frames, 'fullFrameImage').mockReturnValue({ width: 1280, height: 1152 } as HTMLImageElement & { sourceSheet: string })
  vi.spyOn(frames, 'reactionImage').mockReturnValue(undefined)
  const stage = waitingActor(texture)
  const at = { x: 0, y: 0 }
  const show = (now: number) => { stage.actor.update(now, at, 0); return stage.actor.frame(now)?.index }
  show(0)
  stage.actor.attackToward(0, { x: 20, y: 0 })
  return { ...stage, show, at }
}

it('頓挫從命中當幀的接觸格起停住約 60 毫秒，結束後直接接回當下時間', () => {
  const { actor, show } = swinging()
  actor.hold(160, 60)
  expect([show(160), show(200), show(219)]).toEqual([13, 13, 13])
  expect(show(240)).toBe(14)
})

it('致命一擊的頓挫停住約 80 毫秒', () => {
  const { actor, show } = swinging()
  actor.hold(160, 80)
  expect([show(160), show(239)]).toEqual([13, 13])
  expect(show(240)).toBe(14)
})

it('頓挫中又打到致命目標，出手者延長到從原起點算 80 毫秒', () => {
  const { actor, show } = swinging()
  actor.holdSwing(160, 60)
  show(160)
  actor.holdSwing(200, 80)
  expect([show(200), show(239)]).toEqual([13, 13])
  expect(show(240)).toBe(14)
})

it('頓挫結束後的致命段不再停第二次', () => {
  const { actor, show } = swinging()
  actor.holdSwing(160, 60)
  show(160)
  show(230)
  actor.holdSwing(230, 80)
  expect(show(239)).toBe(14)
})

it('後仰途中再被打中，從目前偏移接上，幅度不超過單次上限', () => {
  const { actor, image, show } = swinging()
  const push = (now: number) => actor.recoil(now, { x: 0, y: 0 }, { x: 10, y: 0 }, 6)
  push(0)
  show(80)
  expect(image.x).toBe(4)
  push(80)
  show(80)
  expect(image.x).toBe(4)
  show(100)
  expect(image.x).toBe(5)
  show(120)
  expect(image.x).toBe(6)
  show(240)
  expect(image.x).toBe(0)
})

it('頓挫期間到期的接觸格在解除後補畫，長幀也不跳過', () => {
  const { actor, show } = swinging()
  show(120)
  actor.hold(120, 60)
  const held = show(120)
  expect(show(170)).toBe(held)
  expect(show(270)).toBe(13)
})

it('同一次出手打中多個目標或多段，出手者只停第一次', () => {
  const { actor, show } = swinging()
  actor.holdSwing(160, 60)
  expect([show(160), show(219)]).toEqual([13, 13])
  show(230)
  actor.holdSwing(230, 60)
  expect(show(270)).toBe(14)
  // 下一招重新取得一次頓挫。
  actor.attackToward(500, { x: 20, y: 0 })
  show(500)
  actor.holdSwing(660, 60)
  expect([show(660), show(710)]).toEqual([13, 13])
})

it('後仰只偏移圖像，腳點不動，約 160 毫秒後歸位', () => {
  const { actor, image, container, show } = swinging()
  const moved = vi.spyOn(container, 'setPosition')
  actor.recoil(0, { x: 0, y: 0 }, { x: 10, y: 0 }, 6)
  show(0)
  expect([image.x, image.y]).toEqual([0, 0])
  show(40)
  expect([image.x, image.y]).toEqual([6, 0])
  show(100)
  expect(image.x).toBe(3)
  show(160)
  expect(image.x).toBe(0)
  expect(moved.mock.calls.map(String)).toEqual(Array(4).fill('0,0'))
})

it('減少動態效果關閉頓挫與後仰位移，遊戲內要求完整動作時恢復', () => {
  const reduced = vi.spyOn(fieldMotion, 'reducedFieldMotion').mockReturnValue(true)
  const { actor, image, show } = swinging()
  actor.holdSwing(160, 60)
  actor.hold(160, 60)
  actor.recoil(160, { x: 0, y: 0 }, { x: 10, y: 0 }, 6)
  show(160)
  show(200)
  expect(image.x).toBe(0)
  reduced.mockReturnValue(false)
  actor.hold(200, 60)
  actor.recoil(200, { x: 0, y: 0 }, { x: 10, y: 0 }, 6)
  const held = show(200)
  expect(show(240)).toBe(held)
  expect(image.x).toBe(6)
})

it('換圖、死亡與變身重置後不殘留頓挫或偏移', () => {
  const { actor, image, show } = swinging()
  show(100)
  actor.hold(100, 60)
  actor.recoil(60, { x: 0, y: 0 }, { x: 10, y: 0 }, 6)
  show(100)
  actor.resetMotion()
  show(120)
  expect([image.x, image.y]).toEqual([0, 0])
  actor.attackToward(120, { x: 20, y: 0 })
  expect(show(280)).toBe(13)
})

it('變身外觀的出手同樣停在接觸格，後仰時光層跟著圖像', () => {
  const { actor, layers } = knightActor()
  const at = { x: 0, y: 0 }
  const show = (now: number) => { actor.update(now, at, 0); return actor.frame(now)?.index }
  show(0)
  actor.attackToward(0, { x: 20, y: 0 })
  actor.holdSwing(160, 60)
  expect([show(160), show(219)]).toEqual([13, 13])
  expect(show(240)).not.toBe(13)
  actor.recoil(240, { x: 0, y: 0 }, { x: 10, y: 0 }, 6)
  show(280)
  expect(layers.map(layer => layer.x)).toEqual([6, 6, 6])
})

it.each([160, 320])('喪鐘騎士預備與高舉配合攻速，接觸前最後重斬固定時長，命中時間 %i', contactAt => {
  const { actor, draw } = knightActor()
  const at = { x: 0, y: 0 }
  actor.update(0, at, 0)
  actor.attackToward(0, { x: -20, y: 0 }, 'melee', at, contactAt)
  for (const [elapsed, index] of [[0,9], [contactAt*.25,10], [contactAt*.5,11], [contactAt-46,11],
    [contactAt-45,12], [contactAt-20,12], [contactAt,13], [contactAt+40,13], [contactAt+75,14], [contactAt+150,15]]) {
    actor.update(elapsed, at, 0)
    expect(actor.frame(elapsed)?.index).toBe(index)
    if (index === 12 || index === 13) {
      expect(draw).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ index, swingMs: elapsed-contactAt }))
    }
  }
})

it('喪鐘騎士越過命中點的長幀仍畫出接觸劍弧，死亡受擊格不沿用', () => {
  const { actor, draw } = knightActor()
  const at = { x: 0, y: 0 }
  actor.update(0, at, 0)
  actor.attackToward(0, { x: 20, y: -20 })
  actor.update(245, at, 0)
  expect(draw).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ index: 13, rear: true, swingMs: 0 }))
  actor.update(285, at, 0)
  expect(draw).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ index: 13, swingMs: 40 }))
  actor.finish(290, at, 0)
  expect(draw).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ index: 16, swingMs: null }))
})

it('缺受擊圖時保留最後姿勢，死亡不會重播該格的劍弧', () => {
  const { actor, draw } = knightActor()
  vi.mocked(frames.reactionImage).mockReturnValue(undefined)
  const at = { x: 0, y: 0 }
  actor.update(0, at, 0)
  actor.attackToward(0, { x: 20, y: 0 })
  actor.update(160, at, 0)
  actor.finish(165, at, 0)
  expect(draw).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ index: 13, swingMs: null }))
})

it('喪鐘騎士死亡時，前後光層隨受擊原畫下沉，共用容器淡出', () => {
  const { actor, layers, setAlpha } = knightActor()
  actor.finish(100, { x: 0, y: 0 }, 0)
  for (const [alpha, sink] of [[.5, 1.25], [0, 5]]) {
    actor.fade(alpha, sink)
    expect(setAlpha).toHaveBeenLastCalledWith(alpha)
    expect(layers.map(layer => layer.y)).toEqual([sink, sink, sink])
  }
})

it('鏈尾鼠移動第 4 格的軀幹中央有透明缺口，近戰接觸只取樣一次並移到最近的實色像素', () => {
  const { actor, image } = waitingActor()
  // HD 圖集原座標 (160, 210) 周圍的 alpha，中心只有 30，左鄰為 79。
  const samples = [[164, 77, 32], [79, 30, 14], [35, 5, 1]]
  const getImageData = vi.fn((x: number, y: number, width: number, height: number) => {
    const data = new Uint8ClampedArray(width * height * 4)
    samples.forEach((row, v) => row.forEach((alpha, u) => {
      data[((209 + v - y) * width + 159 + u - x) * 4 + 3] = alpha
    }))
    return { data }
  })
  Object.assign(image, { width: 320, height: 288, displayOriginX: 160, displayOriginY: 252, scaleX: .24, scaleY: .24 })
  Object.assign(image.texture, { getSourceImage: () => ({ getContext: () => ({ getImageData }) }) })
  for (const flip of [false, true]) for (const x of [-64, 0, 64]) {
    image.setFlipX(flip)
    getImageData.mockClear()
    const at = bladeContact({ x, y: 0 }, { x: 0, y: 0 }, 13, false,
      p => actor.contactCorrection({ x: p.x, y: p.y - 10 }))
    expect(at.x).toBeCloseTo(flip ? .12 : -.12)
    expect(at.y).toBeCloseTo(.04)
    expect(getImageData).toHaveBeenCalledTimes(1)
  }
})

it('圖集未到時底圖固定在腳點，攻擊中走位不蓋掉出手方向', () => {
  const { actor, image } = waitingActor()
  actor.update(0, { x: 0, y: 0 }, 0)
  actor.attackToward(10, { x: 24, y: 0 })
  actor.update(110, { x: -4, y: 0 }, 0)
  expect(actor.frame(110)).toBeNull()
  expect(image).toMatchObject({ x: 0, y: 0, rotation: 0, flipX: true })
  actor.update(370, { x: -6, y: 0 }, 0)
  expect(image.flipX).toBe(false)
  expect(actor.pose(370)).toBe('move')
})

it('玩家同招固定首個目標，先呈現命中或放弦再轉步行，換圖清除動作', () => {
  vi.spyOn(frames, 'fullFrameImage').mockReturnValue({ width: 576, height: 576 } as HTMLImageElement)
  for (const [kind, release] of [['melee', 160], ['arrow', 145], ['spell', 145]] as const) {
    const { actor, image } = waitingActor()
    actor.equipVisual('hero-warden', 'illustrations/classes/warden', {
      id: 'warden', weapon: kind === 'arrow' ? 'bow' : null, shield: false, ember: false,
    })
    actor.update(0, { x: 0, y: 0 }, 0)
    actor.attackToward(10, { x: 24, y: 0 }, kind)
    actor.attackToward(10, { x: -20, y: 0 }, kind)
    actor.update(9 + release, { x: -2, y: 0 }, 0)
    expect(actor.pose(9 + release)).toBe('attack')
    expect(image.flipX).toBe(true)
    actor.update(10 + release, { x: -4, y: 0 }, 0)
    expect(actor.pose(10 + release)).toBe('attack')
    expect(image.flipX).toBe(true)
    actor.update(11 + release, { x: -5, y: 0 }, 0)
    expect(actor.pose(11 + release)).toBe('move')
    expect(image.flipX).toBe(false)
    actor.attackToward(200, { x: 10, y: 0 }, kind)
    actor.resetMotion()
    actor.update(201, { x: 12, y: 0 }, 0)
    expect(image.flipX).toBe(false)
    expect(actor.pose(201)).toBe('idle')
  }
})

it('長幀越過接觸窗口仍先畫出手時的武器和朝向', () => {
  vi.spyOn(frames, 'fullFrameImage').mockReturnValue({ width: 576, height: 576 } as HTMLImageElement)
  const { actor } = waitingActor()
  const look = { id: 'warden', shield: true, ember: false, weapon: 'one-handed-blade' }
  actor.equipVisual('hero-warden', 'illustrations/classes/warden', look)
  actor.update(0, { x: 0, y: 0 }, 0)
  actor.attackToward(0, { x: 20, y: -20 })
  actor.equipVisual('hero-warden', 'illustrations/classes/warden', { ...look, weapon: null })
  actor.update(159, { x: -1, y: 0 }, 0)
  actor.update(259, { x: -2, y: 0 }, 0)
  expect(actor.frame(259)).toMatchObject({ index: 13, weapon: 'one-handed-blade', flipX: true, sheet: 'frames/classes/warden-rear' })
  actor.update(275, { x: -3, y: 0 }, 0)
  expect(actor.frame(275)).toMatchObject({ weapon: null, flipX: false, sheet: 'frames/classes/warden-fist-shield' })
})

it('慢劍用真實毫秒回報，圖集仍在標準時鐘取樣，收勢結束才待機', () => {
  vi.spyOn(frames, 'fullFrameImage').mockReturnValue({ width: 576, height: 576 } as HTMLImageElement)
  const { actor } = waitingActor()
  const origin = { x: 0, y: 0 }
  actor.equipVisual('hero-warden', 'illustrations/classes/warden', {
    id: 'warden', shield: true, ember: false, weapon: 'one-handed-blade',
  })
  actor.attackToward(50, { x: 20, y: 0 }, 'melee', origin, 320)
  for (const [elapsed, index, poseTime] of [[192, 11, 96], [320, 13, 160], [718, 15, 359]]) {
    actor.update(elapsed + 50, origin, 0)
    expect(actor.frame(elapsed + 50)).toMatchObject({ elapsed, index, poseTime, contactAt: 320 })
  }
  actor.update(770, origin, 0)
  expect(actor.pose(770)).toBe('idle')
  expect(actor.frame(770)).toMatchObject({ index: 8, elapsed: undefined, poseTime: undefined, contactAt: undefined })
})

it('排隊的精準射擊在卸弓後仍以預約時的弓放箭，收勢後才改徒手', () => {
  vi.spyOn(frames, 'fullFrameImage').mockReturnValue({ width: 576, height: 576 } as HTMLImageElement)
  const { actor } = waitingActor()
  const origin = { x: 0, y: 0 }
  const bow = { id: 'ashhunter', weapon: 'bow', shield: false, ember: false }
  actor.equipVisual('hero-ashhunter', 'illustrations/classes/ashhunter', bow)
  actor.attackToward(0, { x: 20, y: 0 }, 'arrow', origin)
  const reserved = actor.attackLook()
  actor.equipVisual('hero-ashhunter', 'illustrations/classes/ashhunter', { ...bow, weapon: null })
  actor.update(145, origin, 0)
  actor.attackToward(245, { x: 20, y: 0 }, 'arrow', origin, 145, reserved)
  actor.update(390, origin, 0)
  expect(actor.frame(390)).toMatchObject({ index: 13, sheet: 'frames/classes/ashhunter', weapon: 'bow' })
  actor.update(605, origin, 0)
  expect(actor.frame(605)).toMatchObject({ sheet: 'frames/classes/ashhunter-fist', weapon: null })
})

it('走位穿過敵人時朝目前目標落劍，接觸後不再跟著敵人轉身', () => {
  vi.spyOn(frames, 'fullFrameImage').mockReturnValue({ width: 576, height: 576 } as HTMLImageElement)
  const { actor } = waitingActor()
  actor.equipVisual('hero-warden', 'illustrations/classes/warden', {
    id: 'warden', weapon: 'one-handed-blade', shield: true, ember: false,
  })
  const target = { x: 12, y: 0 }
  actor.attackToward(0, () => target, 'melee', { x: 0, y: 0 }, 320)
  actor.update(192, { x: 8, y: 0 }, 0)
  expect(actor.frame(192)).toMatchObject({ flipX: true, index: 11 })
  actor.update(320, { x: 24, y: 0 }, 0)
  expect(actor.frame(320)).toMatchObject({ flipX: false, index: 13 })
  target.x = 42
  actor.update(380, { x: 24, y: 0 }, 0)
  expect(actor.frame(380)?.flipX).toBe(false)
})

it('步影突進五格仍完成原攻擊的第 13 格，無突進事件的大位移會重設姿勢', () => {
  vi.spyOn(frames, 'fullFrameImage').mockReturnValue({ width: 576, height: 576 } as HTMLImageElement)
  for (const dashed of [true, false]) {
    const { actor } = waitingActor()
    actor.equipVisual('hero-bladedancer', 'illustrations/classes/bladedancer', {
      id: 'bladedancer', weapon: 'one-handed-blade', shield: false, ember: false,
    })
    const start = { x: 0, y: 0 }, end = { x: 160, y: 80 }
    actor.update(0, start, 0)
    actor.attackToward(10, { x: 32, y: 16 })
    actor.update(90, end, 0, dashed)
    actor.update(170, end, 0)
    expect(actor.frame(170)).toMatchObject({ index: dashed ? 13 : 8, flipX: false })
    expect(actor.pose(170)).toBe(dashed ? 'attack' : 'idle')
  }
})

it.each([805.1, 285.1])('從 %d 毫秒起手，普攻和排隊的烈焰重擊都在扣血當幀呈現第 13 格', initial => {
  vi.spyOn(frames, 'fullFrameImage').mockReturnValue({ width: 576, height: 576 } as HTMLImageElement)
  const { actor } = waitingActor()
  const scene = { events: { once() {} } } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, {})
  const world = { mapId: 'field' } as Snapshot
  const from = { x: 0, y: 0 }, to = { x: 32, y: 16 }
  const contacts: number[] = []
  // 分別讓第一、第二擊跨過 1024 ms，原本相減會得到 319.9999999999999 ms。
  const clock = new SceneClock()
  let step = 0
  for (; step <= 47; step++) {
    // 第 20 幀普攻接觸，隔 100 ms 起第二劍，末幀只走 4 ms 恰好落在第二次接觸。
    const now = clock.advance(step === 0 ? initial : step === 47 ? 4 : 16)
    const shot = {
      type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 },
      hit: true, damage: 10, skillId: step === 6 ? 'flame-strike' : undefined,
    } as const
    fx.begin(step === 0 || step === 6 ? [shot] : [], world, now, 320)
    const stroke = fx.stroke(shot)
    if (stroke) {
      const start = now + stroke.wait
      fx.after(stroke.wait, () => actor.attackToward(start, to, 'melee', from, stroke.contactAt), { player: true })
      fx.after(stroke.wait + stroke.contactAt, () => contacts.push(step), { player: true, hit: { id: 1, damage: 10 } })
    }
    actor.update(now, from, 0)
    if (contacts.at(-1) === step) {
      const frame = actor.frame(now)!
      expect(frame.index).toBe(13)
      expect(frame.elapsed).toBe(320)
      expect(frame.poseTime).toBe(160)
    }
  }
  expect(contacts).toEqual([20, 47])
})

it.each([
  ['classes/warden', 1], ['classes/warden-ember-rear', 1], ['npcs/merchant', 1], ['monsters/rust-crown-lord', 2],
] as const)('%s 備援圖切回高解析度，原地保留大小、腳點和命中格', async (name, size) => {
  let online = false
  const reads: string[] = []
  class Sheet {
    src = ''
    get width() { return 640 * size * (this.src.includes('frames-hd/') ? 2 : 1) }
    get height() { return this.width * .9 }
    get naturalWidth() { return this.width }
    get naturalHeight() { return this.height }
    async decode() {
      reads.push(this.src)
      if (!online && this.src.includes('frames-hd/')) throw Error('offline')
    }
  }
  vi.stubGlobal('Image', Sheet)
  try {
    const key = 'frames/' + name, hd = 'frames-hd/' + name
    const display = new FrameDisplay(waitingActor().image as unknown as Phaser.GameObjects.Image, .64)
    const show = () => {
      display.show('illustrations/' + name, key, 13)
      return display.frame()!
    }
    await frames.warmFullFrames([key])
    expect(show()).toMatchObject({ sheet: key, sourceSheet: key, scale: .64, origin: 126 * size, index: 13,
      canvas: { width: 160 * size, height: 144 * size } })
    expect(frames.fullFrameFailures()).not.toContain(key)
    online = true
    await frames.warmFullFrames([key])
    expect(show().sourceSheet).toBe(key)
    const retry = Promise.all([frames.warmFullFrames([key], true), frames.warmFullFrames([key], true)])
    expect(show().sourceSheet).toBe(key)
    await retry
    expect(show()).toMatchObject({ sheet: key, sourceSheet: hd, scale: .32, origin: 252 * size, index: 13,
      canvas: { width: 320 * size, height: 288 * size } })
    expect(reads).toEqual([hd,hd,key,hd].map(path => '/' + path + '.png'))
  } finally { vi.unstubAllGlobals() }
})


it('圖集未到時仍按原身、變身、還原顯示正確底圖，燼劍出招與待機共用外觀', () => {
  const { actor, image } = waitingActor()
  const player = { character:{classId:'warden',gender:'female'}, inventory:{equipment:{}} } as unknown as Snapshot
  const rare = { ...player, inventory:{equipment:{weapon:[{id:'cinder-blade'}]}} } as unknown as Snapshot
  const transformed = { ...rare, form:{id:'knell-knight'} } as Snapshot
  const look = {id:'warden',weapon:'one-handed-blade',shield:true,ember:true}
  for (const [snapshot,kind,path] of [
    [player,'hero-warden','classes/warden-female'],
    [rare,'hero-warden','poses/hero-ember-female'],
    [transformed,playerIdentity('warden','knell-knight'),'forms/knell-knight'],
    [rare,'hero-warden','poses/hero-ember-female'],
  ] as const) {
    actor.equipVisual(kind,playerTexture(snapshot,false),look)
    actor.update(0,{x:0,y:0},0)
    expect(image.texture.key).toBe('illustrations/'+path)
    expect(artPaths).toContain(image.texture.key)
    expect(artPaths).toContain(playerTexture(snapshot,true))
  }
  expect(playerTexture(player,true)).toBe('illustrations/poses/warden-female-action')
  expect(playerTexture(rare,true)).toBe('illustrations/poses/battle-ember-female')
  expect(playerTexture(transformed,true)).toBe('illustrations/forms/knell-knight')
})

it('受擊者獨立定格六成再收勢，保持翻面與腳點，時間到回原圖集', () => {
  vi.spyOn(frames, 'fullFrameImage').mockReturnValue(Object.assign({width:1280,height:1152} as HTMLImageElement,{sourceSheet:'frames-hd/monsters/ash-beetle'}))
  const strip = Object.assign({width:640,height:288} as HTMLImageElement,{sourceSheet:'reactions/monsters/ash-beetle'})
  vi.spyOn(frames, 'reactionImage').mockReturnValue(strip)
  const { actor, drawImage } = waitingActor(), other = waitingActor().actor
  const at = {x:24,y:0}
  actor.update(0,{x:0,y:0},0)
  actor.update(10,at,0)
  expect(actor.frame(10)).toMatchObject({reactionMs:0,reactionFrame:null})
  actor.receiveImpact(20,110)
  for (const [now,reactionFrame] of [[20,0],[85,0],[86,1],[129,1],[130,null]] as const) {
    actor.update(now,at,0)
    other.update(now,at,0)
    expect(actor.frame(now)).toMatchObject({reactionMs:130-now,reactionFrame,flipX:true,scale:.27,origin:252})
    if (reactionFrame !== null) expect(drawImage).toHaveBeenLastCalledWith(strip,320*reactionFrame,0,320,288,0,0,320,288)
    else expect(actor.frame(now)?.sourceSheet).toBe('frames-hd/monsters/ash-beetle')
    expect(other.frame(now)).toMatchObject({reactionMs:0,reactionFrame:null})
  }
})

it('雙方同時命中時受擊不搶走第 13 格，改為描亮整體，之後接回受擊收勢', () => {
  vi.spyOn(frames,'fullFrameImage').mockReturnValue({width:640,height:576} as HTMLImageElement)
  const strip = Object.assign({width:640,height:288} as HTMLImageElement,{sourceSheet:'reactions/classes/warden-rear'})
  const reaction = vi.spyOn(frames,'reactionImage').mockReturnValue(strip)
  const { actor, fillRect } = waitingActor()
  const at = {x:0,y:0}
  actor.equipVisual('hero-warden','illustrations/classes/warden',{id:'warden',weapon:'one-handed-blade',shield:true,ember:false})
  actor.attackToward(0,{x:32,y:-32},'melee',at)
  actor.receiveImpact(110,110)
  for (const [now,index] of [[110,11],[160,13]]) {
    actor.update(now,at,0)
    expect(actor.frame(now)).toMatchObject({index,reactionFrame:null,reactionMs:220-now,flipX:true})
    expect(fillRect).toHaveBeenLastCalledWith(0,0,160,144)
  }
  actor.update(180,at,0)
  expect(reaction).toHaveBeenCalledWith('frames/classes/warden-rear')
  expect(actor.frame(180)).toMatchObject({reactionFrame:0,flipX:true})
  actor.update(200,at,0)
  expect(actor.frame(200)).toMatchObject({reactionFrame:1,flipX:true})
})

it('受擊圖未到時保留當下的步態並描亮，到期後繼續行走', () => {
  vi.spyOn(frames,'fullFrameImage').mockReturnValue({width:640,height:576} as HTMLImageElement)
  const { actor, fillRect } = waitingActor()
  actor.update(0,{x:0,y:0},0)
  actor.update(10,{x:32,y:0},0)
  const held = actor.frame(10)!.index
  expect(held).not.toBe(8)
  actor.receiveImpact(100,80)
  actor.update(160,{x:32,y:0},0)
  expect(actor.frame(160)).toMatchObject({index:held,reactionFrame:null,reactionMs:20})
  expect(fillRect).toHaveBeenCalledTimes(1)
  actor.update(180,{x:32,y:0},0)
  expect(actor.frame(180)).toMatchObject({index:8,reactionFrame:null,reactionMs:0})
  expect(fillRect).toHaveBeenCalledTimes(1)
})

it('首領跨格當幀仍收到新受擊，換圖後清除，減少動態時保留固定腳點', () => {
  vi.spyOn(fieldMotion,'reducedFieldMotion').mockReturnValue(true)
  vi.spyOn(frames,'fullFrameImage').mockReturnValue({width:1280,height:1152} as HTMLImageElement)
  const strip = Object.assign({width:1280,height:576} as HTMLImageElement,{sourceSheet:'reactions/monsters/rust-crown-lord'})
  vi.spyOn(frames,'reactionImage').mockReturnValue(strip)
  const { actor, fillRect, drawImage } = waitingActor()
  actor.equipVisual('rust-crown-lord','illustrations/monsters/rust-crown-lord',{id:'warden',weapon:null,shield:false,ember:false})
  actor.update(0,{x:0,y:0},0)
  actor.receiveImpact(10,80)
  actor.update(10,{x:160,y:80},0,true)
  expect(actor.frame(10)).toMatchObject({reactionMs:80,reactionFrame:0,origin:504,scale:.27})
  actor.update(58,{x:160,y:80},0)
  expect(drawImage).toHaveBeenLastCalledWith(strip,640,0,640,576,0,0,640,576)
  expect(fillRect).not.toHaveBeenCalled()
  actor.resetMotion()
  actor.update(59,{x:160,y:80},0)
  expect(actor.frame(59)).toMatchObject({reactionMs:0,reactionFrame:null})
})

function impactActor() {
  vi.spyOn(frames,'fullFrameImage').mockReturnValue({width:640,height:576} as HTMLImageElement)
  const strip = Object.assign({width:640,height:288} as HTMLImageElement,{sourceSheet:'reactions/monsters/ash-beetle'})
  vi.spyOn(frames,'reactionImage').mockReturnValue(strip)
  return waitingActor().actor
}

it.each([['melee',160],['melee',320],['arrow',145]] as const)('%s 起手當幀受擊仍可看完整兩格，%d 毫秒如期出手', (kind,contact) => {
  const actor = impactActor(), at = {x:0,y:0}
  actor.attackToward(0,{x:20,y:0},kind,at,contact)
  actor.receiveImpact(0,110)
  for (const [now,reactionFrame] of [[0,0],[66,1],[110,null],[contact,null]] as const) {
    actor.update(now,at,0)
    expect(actor.frame(now)).toMatchObject({reactionFrame,elapsed:now,flipX:true})
  }
  expect(actor.frame(contact)).toMatchObject({index:13,reactionMs:0})
})

it('長幀跨過首領硬直終點時只補一次收勢，重畫同一時刻不消耗動作', () => {
  const actor = impactActor()
  actor.receiveImpact(0,80)
  for (const [now,reactionFrame] of [[0,0],[90,1],[90,1],[180,null]] as const) {
    actor.update(now,{x:0,y:0},0)
    expect(actor.frame(now)).toMatchObject({reactionFrame,reactionMs:now ? 0 : 80})
  }
})

it('放箭同時受擊且連續長幀時保留放弦，隨後只補兩格，不延長核心硬直', () => {
  const actor = impactActor(), at = {x:0,y:0}
  actor.attackToward(0,{x:20,y:0},'arrow',at)
  actor.receiveImpact(145,80)
  for (const [now,reactionFrame] of [[145,null],[145,null],[235,0],[325,1],[345,null]] as const) {
    actor.update(now,at,0)
    expect(actor.frame(now)).toMatchObject({reactionFrame,reactionMs:now === 145 ? 80 : 0})
    if (now === 145) expect(actor.frame(now)?.index).toBe(13)
  }
})

it.each(['move','new attack','stale'])('已結束的受擊不在 %s 後補播', mode => {
  const actor = impactActor(), at = {x:0,y:0}
  actor.receiveImpact(0,80)
  actor.update(0,at,0)
  if (mode === 'new attack') actor.attackToward(90,{x:20,y:0})
  const now = mode === 'stale' ? 500 : 90
  actor.update(now,mode === 'move' ? {x:8,y:0} : at,0)
  expect(actor.frame(now)).toMatchObject({reactionFrame:null,reactionMs:0})
})

it('首領受擊遇長幀先保留出手，再從實際受擊首格補一次收勢', () => {
  const actor = impactActor(), at = {x:0,y:0}
  actor.attackToward(0,{x:20,y:0},'melee',at)
  actor.receiveImpact(110,80)
  for (const [now,reactionFrame] of [[110,null],[150,null],[240,null],[330,0],[420,1],[420,1],[421,null]] as const) {
    actor.update(now,at,0)
    expect(actor.frame(now)).toMatchObject({reactionFrame,reactionMs:Math.max(0,190-now)})
    if (now === 240) expect(actor.frame(now)?.index).toBe(13)
  }
})

it('長幀跨過放箭後即使暫停重繪，也保留第 13 格到下一個時間點', () => {
  const actor = impactActor(), at = {x:0,y:0}
  actor.attackToward(0,{x:20,y:0},'arrow',at)
  for (const [now,index] of [[144,12],[244,13],[244,13],[245,14]]) {
    actor.update(now,at,0)
    expect(actor.frame(now)).toMatchObject({index,elapsed:now})
  }
})

it('守爐衛單手劍跟隨圖集解析度和受擊格，其他武器沿用原畫', () => {
  const { image, transform, drawImage, lineTo } = waitingActor()
  const display = new FrameDisplay(image as unknown as Phaser.GameObjects.Image, .64)
  const source = vi.spyOn(frames, 'fullFrameImage')
  const sheet = 'frames/classes/warden'
  for (const scale of [1, 2]) {
    source.mockReturnValue({ width: 640 * scale, height: 576 * scale, sourceSheet: scale === 1 ? sheet : 'frames-hd/classes/warden' } as ReturnType<typeof frames.fullFrameImage>)
    display.show('', sheet, 8)
    const tip = lineTo.mock.calls.slice(-3, -1)
    expect((tip[0][1] + tip[1][1]) / 2).toBeGreaterThan((87 + 39 * 1.12) * scale)
    const stretch = transform.mock.lastCall!
    expect(stretch[0]).toBeCloseTo(1.12)
    expect(stretch[3]).toBeCloseTo(1.12)
    expect(stretch[4]).toBeCloseTo(-63 * scale * .12)
    expect(stretch[5]).toBeCloseTo(-87 * scale * .12)
    expect(drawImage.mock.lastCall?.slice(1)).toEqual([0, 0])
    display.show('', sheet, 13)
    expect(transform.mock.lastCall?.[4]).toBeCloseTo(-42 * scale * .12)
    expect(transform.mock.lastCall?.[5]).toBeCloseTo(-65 * scale * .12)
  }
  vi.spyOn(frames, 'reactionImage').mockReturnValue({ width: 640, height: 288, sourceSheet: 'reactions/classes/warden' } as ReturnType<typeof frames.reactionImage>)
  display.show('', sheet, 8, 1)
  expect(transform.mock.lastCall?.[4]).toBeCloseTo(-110 * .12)
  expect(transform.mock.lastCall?.[5]).toBeCloseTo(-198 * .12)
  transform.mockClear()
  for (const id of ['warden-ember', 'warden-fist', 'warden-blunt', 'warden-two-handed-blade', 'ashhunter-sword']) {
    display.show('', 'frames/classes/' + id, 8)
  }
  expect(transform).not.toHaveBeenCalled()
})

it('裂風翼龍垂直吐息時頭部對齊左側吐息起點，不沿用上一個向右的步伐', () => {
  const { actor, image } = waitingActor()
  actor.creature = new CreatureMotion('rift-drake', 1)
  actor.update(0, { x: 0, y: 0 }, 0)
  actor.update(10, { x: 5, y: 0 }, 0)
  expect(image.flipX).toBe(true)
  actor.attackToward(20, { x: 5, y: 50 }, 'spell')
  actor.update(20, { x: 5, y: 0 }, 0)
  expect(image.flipX).toBe(false)
})

it.each([
  ['mine-worm', 75], ['slag-golem', 30], ['forge-colossus', 45],
] as const)('%s 依受擊材質收勢，不改硬直時間', (kind, change) => {
  vi.spyOn(frames, 'fullFrameImage').mockReturnValue(Object.assign({width:1280,height:1152} as HTMLImageElement,{sourceSheet:'frames-hd/monsters/'+kind}))
  vi.spyOn(frames, 'reactionImage').mockReturnValue(Object.assign({width:640,height:288} as HTMLImageElement,{sourceSheet:'reactions/monsters/'+kind}))
  const { actor } = waitingActor()
  actor.creature = new CreatureMotion(kind, 1)
  actor.receiveImpact(0, 100)
  for (const now of [0, change - 1, change]) {
    actor.update(now, {x:0,y:0}, 0)
    expect(actor.frame(now)).toMatchObject({reactionFrame: now < change ? 0 : 1, reactionMs: 100 - now})
  }
})

it('地獄犬蓄力時朝預警格抬頭，取消就收回，吐息時嘴保持張開至火道延伸完', () => {
  vi.spyOn(frames, 'fullFrameImage').mockReturnValue(Object.assign({ width: 1280, height: 1152 } as HTMLImageElement, { sourceSheet: 'frames-hd/monsters/hellhound' }))
  const { actor, image } = waitingActor()
  actor.creature = new CreatureMotion('hellhound', 1)
  const at = { x: 0, y: 0 }, toward = { x: 96, y: 48 }
  actor.update(0, at, 0, false, at, { toward, progress: .15 })
  expect(actor.frame(0)?.index).toBe(9)
  expect(image.flipX).toBe(true)
  actor.update(730, at, 0, false, at, { toward, progress: .8 })
  expect(actor.frame(730)?.index).toBe(11)
  actor.update(750, at, 0)
  expect(actor.frame(750)?.index).toBe(8)
  actor.attackToward(1000, toward, 'spell')
  for (const [ms, index] of [[1000, 11], [1110, 12], [1145, 13], [1300, 13], [1360, 8]]) {
    actor.update(ms, at, 0)
    expect(actor.frame(ms)?.index, String(ms)).toBe(index)
  }
})

it('地獄犬垂直吐息後往左追擊，張口前和噴火中都保持火道起點在左側', () => {
  vi.spyOn(frames, 'fullFrameImage').mockReturnValue(Object.assign({ width: 1280, height: 1152 } as HTMLImageElement, { sourceSheet: 'frames-hd/monsters/hellhound' }))
  const { actor } = waitingActor()
  actor.creature = new CreatureMotion('hellhound', 1)
  const at = project({ x: 28, y: 21 }), toward = project({ x: 24, y: 17 })
  actor.update(0, at, 0, false, at, { toward, progress: .95 })
  actor.attackToward(60, toward, 'spell', at)
  // 玩家從 (27,20) 躲到 (26,21)，地獄犬向左追，原本垂直的火道末端落在牠右側。
  for (const [now, x, index] of [[160, 27.8, 12], [205, 27.7, 13], [390, 27.3, 13]]) {
    actor.update(now, project({ x, y: 21 }), 0)
    expect(actor.frame(now), String(now)).toMatchObject({ index, flipX: false })
  }
  actor.update(420, at, 0)
  expect(actor.frame(420)?.flipX).toBe(true)
})
