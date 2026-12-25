import type Phaser from 'phaser'
import { afterEach, expect, it, vi } from 'vitest'
import type { MonsterSnapshot } from '../core/monsters'
import { huntKinds } from '../data/hunts'
import { bodies, profiles } from '../data/impact-profiles'
import * as motion from './field-motion'
import { project } from './iso'
import * as frames from './full-frames'
import { MonsterViews } from './monster-views'
import { maxDebris } from './debris'

vi.mock('./actor-shadow', () => ({ createActorShadow: () => ({ update() {}, report() {}, fade() {} }) }))
vi.mock('./monster-remains', () => ({ createMonsterRemains: () => ({ setAlpha: vi.fn(), destroy: vi.fn() }) }))

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

function sprite(key: string) {
  return {
    x: 0, y: 0, alpha: 1, visible: true, depth: 0, destroyed: false, texture: { key },
    beginPath() { return this }, moveTo() { return this }, lineTo() { return this }, closePath() { return this },
    lineStyle() { return this }, strokePath() { return this }, fillStyle() { return this }, fillPath() { return this },
    setDisplaySize() { return this }, once() {}, clear() {}, clearTint() {}, setFlipX() { return this },
    setStrokeStyle() { return this }, setText() { return this }, setOrigin() { return this }, setScale() { return this },
    setRotation() { return this },
    destroy() { this.destroyed = true },
    setTexture(next: string) { this.texture = { key: next }; return this },
    setAlpha(next: number) { this.alpha = next; return this },
    setVisible(next: boolean) { this.visible = next; return this },
    setPosition(x: number, y: number) { this.x = x; this.y = y; return this },
    setDepth(next: number) { this.depth = next; return this },
  }
}

function stage() {
  const images: ReturnType<typeof sprite>[] = []
  const containers: ReturnType<typeof sprite>[] = []
  const shutdown: (() => void)[] = []
  const scene = {
    add: {
      image: (_x: number, _y: number, key: string): ReturnType<typeof sprite> => { const image = Object.assign(sprite(key), { scene }); images.push(image); return image },
      container: () => { const container = sprite(''); containers.push(container); return container }, ellipse: () => sprite(''), text: () => sprite(''), graphics: () => sprite(''),
    },
    events: { once: (_: string, run: () => void) => shutdown.push(run) },
    textures: { exists: () => true, get: () => ({ getSourceImage: () => ({ width: 1, height: 1 }) }) },
  }
  vi.stubGlobal('document', {
    createElement: () => ({ getContext: () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray([0, 0, 0, 255]) }) }) }),
  })
  const pieces = () => images.filter(image => image.texture.key.startsWith('debris-') && !image.destroyed)
  return { scene: scene as unknown as Phaser.Scene, images, containers, pieces, shown: () => pieces().filter(p => p.visible), shutdown }
}

const player = { x: 0, y: 1 }
const idleDamage = () => ({ total: 0, added: 0, dying: false })
const swordHit = {
  type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 5,
} as const
const attacker = { holdSwing() {} }

function monsterOf(kind: string, id = 1) {
  return { id, kind, boss: false, behaviour: 'passive', x: 1, y: 0, hp: 20, maxHp: 20, statuses: [] } as unknown as MonsterSnapshot
}

function fight(kind = 'rust-skeleton') {
  const world = stage()
  const views = new MonsterViews(world.scene)
  const monster = monsterOf(kind)
  const show = (now: number, alive: MonsterSnapshot[] = [monster], pending = idleDamage) => views.sync(alive, null, now, player, pending)
  show(0)
  return { ...world, views, monster, show }
}

it('玩家打中當下噴出碎屑，往出手方向的反側飛，隨後消失', () => {
  const { views, show, shown, monster } = fight()
  expect(shown()).toHaveLength(0)
  views.takeHit(swordHit, 100, player, attacker)
  expect(shown()).toHaveLength(4)
  const start = shown().map(p => p.x)
  show(180)
  // 玩家的腳點在怪物左側 64 像素，碎片往右飛離。
  expect(shown().every((p, i) => p.x > start[i])).toBe(true)
  expect(shown().every(p => p.y < project(monster).y)).toBe(true)
  show(600)
  expect(shown()).toHaveLength(0)
})

it.each([
  ['未命中', { hit: false, damage: 0 }],
  ['全額吸收', { damage: 0 }],
  ['同伴出手', { attacker: { kind: 'companion', id: 1 } }],
  ['怪物打中玩家', { attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' } }],
] as const)('%s不噴碎屑', (_, change) => {
  const { views, shown } = fight()
  views.takeHit({ ...swordHit, ...change }, 100, player, attacker)
  expect(shown()).toHaveLength(0)
})

it('正式怪物表的每一種怪都依受擊材質噴出碎屑，外觀與數量不同', () => {
  const looks = new Map<string, number>()
  for (const kind of Object.keys(huntKinds)) {
    const { views, shown } = fight(kind)
    views.takeHit(swordHit, 100, player, attacker)
    const body = profiles[kind].body
    expect(shown().length, kind).toBeGreaterThan(0)
    expect(shown().every(p => p.texture.key.startsWith('debris-' + body + '-')), kind).toBe(true)
    looks.set(body, shown().length)
  }
  // 表內出現的每一種怪物材質都有走到。
  expect([...looks.keys()].sort()).toEqual(bodies.filter(body => Object.keys(huntKinds).some(kind => profiles[kind].body === body)).sort())
  expect(new Set(looks.values()).size).toBeGreaterThan(1)
})

it('減少動態效果時不噴濺也不拋落', () => {
  vi.spyOn(motion, 'reducedFieldMotion').mockReturnValue(true)
  const { views, show, shown } = fight()
  views.takeHit(swordHit, 100, player, attacker)
  views.finish(1)
  show(100, [])
  show(200, [])
  expect(shown()).toHaveLength(0)
})

/** 致命一擊抵達：怪物已離開快照、待結算仍在，接著揭露擊殺。 */
function kill(world: ReturnType<typeof fight>, now = 100, lethal = true) {
  world.show(now, [], () => ({ total: 5, added: 5, dying: true }))
  if (lethal) world.views.takeHit(swordHit, now, player, attacker, true)
  world.views.finish(1)
  world.show(now, [])
}

it('致命一擊出手者與怪物停 80 毫秒', () => {
  // 步態與受擊各給一張可辨認的原圖，記下怪物畫布最後畫的是哪一張。
  const idle = { width: 1280, height: 1152, sourceSheet: 'frames-hd/monsters/scorch-kid' } as HTMLImageElement & { sourceSheet: string }
  const hurt = { width: 640, height: 288, sourceSheet: 'reactions/monsters/scorch-kid' } as HTMLImageElement & { sourceSheet: string }
  vi.spyOn(frames, 'fullFrameImage').mockReturnValue(idle)
  vi.spyOn(frames, 'reactionImage').mockReturnValue(hurt)
  let drawn: unknown
  const surface = { key: 'pose', canvas: { width: 320, height: 288 }, getContext: () => ({ clearRect() {}, drawImage(source: unknown) { drawn = source } }) }
  const { scene } = stage()
  Object.assign(scene.textures, { createCanvas: () => surface })
  const views = new MonsterViews(scene)
  const monster = monsterOf('scorch-kid')
  const show = (now: number) => views.sync([monster], null, now, player, idleDamage, [], new Map([[1, 500]]))
  views.sync([monster], null, 0, player, idleDamage)
  const holdSwing = vi.fn()
  views.takeHit(swordHit, 100, player, { holdSwing }, true)
  show(179)
  expect(drawn).toBe(idle)
  show(180)
  expect(drawn).toBe(hurt)
  views.takeHit(swordHit, 300, player, { holdSwing })
  expect(holdSwing.mock.calls).toEqual([[100, 80], [300, 60]])
})

it('致命一擊停住 80 毫秒後骨架散開，落地停住再消失', () => {
  const world = fight()
  const { show, shown, containers, monster } = world
  kill(world)
  expect(shown()).toHaveLength(4)
  show(179, [])
  expect(shown()).toHaveLength(4)
  expect(containers[0].alpha).toBe(1)
  show(180, [])
  expect(shown()).toHaveLength(18)
  show(400, [])
  // 本體在散開後收掉，只剩骨片。
  expect(containers[0].destroyed).toBe(true)
  show(850, [])
  const rest = shown().map(p => [p.x, p.y])
  const foot = project(monster)
  expect(shown()).toHaveLength(14)
  expect(shown().every(p => Math.abs(p.x - foot.x) < 80 && Math.abs(p.y - foot.y) < 40 && p.depth < -.75 && p.depth > -.85)).toBe(true)
  show(900, [])
  expect(shown().map(p => [p.x, p.y])).toEqual(rest)
  show(1200, [])
  expect(shown()).toHaveLength(0)
})

it('同伴、反擊或持續傷害打倒時不頓住，身體直接散開', () => {
  const world = fight()
  kill(world, 100, false)
  expect(world.shown()).toHaveLength(14)
})

it('離開視野的活怪不播放散架', () => {
  const { show, shown } = fight()
  show(100, [])
  show(300, [])
  expect(shown()).toHaveLength(0)
})

it('碎片與倒下的怪不佔點選，原地下一隻怪照常點得到', () => {
  const world = fight()
  const next = monsterOf('rust-skeleton', 2)
  world.show(50, [world.monster, next])
  world.show(100, [next], () => ({ total: 5, added: 5, dying: true }))
  world.views.finish(1)
  world.show(100, [next])
  const at = project(next)
  expect(world.views.monsterAt({ x: at.x, y: at.y - 2 }, () => false)).toBe(2)
  world.show(116, [])
  expect(world.views.monsterAt({ x: at.x, y: at.y - 2 }, () => false)).toBeNull()
})

it('正在倒下的小怪旁邊是地面，不會被補足的點選範圍吸住', () => {
  const world = fight()
  const at = project(world.monster)
  world.show(50, [world.monster])
  const beside = { x: at.x, y: at.y - 2 }
  expect(world.views.monsterNear(beside, () => false)).toBe(1)
  world.show(100, [], () => ({ total: 5, added: 5, dying: true }))
  expect(world.views.monsterNear(beside, () => false)).toBeNull()
})

it('碎片有上限，滿了回收最舊的，消失後重複使用', () => {
  const { views, show, shown, pieces } = fight()
  for (let i = 0; i < 40; i++) views.takeHit(swordHit, 100 + i, player, attacker)
  expect(shown()).toHaveLength(maxDebris)
  expect(pieces()).toHaveLength(maxDebris)
  show(1000)
  expect(shown()).toHaveLength(0)
  views.takeHit(swordHit, 1100, player, attacker)
  expect(shown()).toHaveLength(4)
  expect(pieces()).toHaveLength(maxDebris)
})

it('換圖或死亡重置立即清掉碎片，尚未散開的也不再補播', () => {
  const world = fight()
  kill(world)
  world.views.reset()
  world.show(200, [])
  expect(world.shown()).toHaveLength(0)
})

it('場景關閉時銷毀碎片圖像', () => {
  const { views, pieces, shutdown } = fight()
  views.takeHit(swordHit, 100, player, attacker)
  expect(pieces()).toHaveLength(4)
  shutdown.forEach(run => run())
  expect(pieces()).toHaveLength(0)
})
