import type Phaser from 'phaser'
import { afterEach, expect, it, vi } from 'vitest'
import type { CompanionSnapshot } from '../core/companion-snapshot'
import type { MonsterSnapshot } from '../core/monsters'
import { huntKinds } from '../data/hunts'
import { CompanionViews } from './companion-views'
import type { GroundItemSnapshot } from '../core/loot'
import { GroundItemViews } from './ground-item-views'
import type { NpcSnapshot } from '../core/npcs'
import { NpcViews } from './npc-views'
import { MonsterViews } from './monster-views'
import { monsterSizes } from './monster-size'
import * as frames from './full-frames'
import * as knell from './knell-light'
import * as motion from './field-motion'
import { project } from './iso'
import { bladeContact } from './melee-fx'
import { BattleFx } from './battle-fx'
import type { GameEvent } from '../core/events'
import { skills } from '../data/skills'

// 無 DOM 的姿勢測試不建立地面畫布。投影和對位由 ground-shadow.spec.ts 驗證。
vi.mock('./actor-shadow', () => ({ createActorShadow: () => ({ update() {}, report() {}, fade() {} }) }))

const remains = vi.hoisted(() => vi.fn(() => ({ setAlpha: vi.fn(), destroy: vi.fn() })))
vi.mock('./monster-remains', () => ({ createMonsterRemains: remains }))

afterEach(() => { remains.mockClear(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

function stage(side = 1, halfWidth = 0, top = 0) {
  const image = {
    beginPath() { return this }, moveTo() { return this }, lineTo() { return this }, closePath() { return this },
    lineStyle() { return this }, strokePath() { return this }, fillStyle() { return this }, fillPath() { return this },
    setDisplaySize() { return this },
    texture: { key: '' },
    once() {}, destroy() {}, setAlpha() { return this }, clear() {}, clearTint() {}, setFlipX() {},
    setTexture() { return this }, setStrokeStyle() { return this }, setText() { return this },
    setOrigin() { return this }, setScale() { return this }, setVisible() { return this },
    setPosition() { return this }, setDepth() { return this }, setRotation() { return this },
  }
  const create = () => image
  // 原圖的透明留白不參與選取，取最上、最左的實色像素代表輪廓。
  const data = new Uint8ClampedArray(side * side * 4)
  data[(top * side + Math.floor(side / 2) - halfWidth) * 4 + 3] = 255
  vi.stubGlobal('document', {
    createElement: () => ({ getContext: () => ({ drawImage() {}, getImageData: () => ({ data }) }) }),
  })
  return {
    add: {
      // 碎片另給一份，才不會蓋掉精靈的透明度。
      image: (_x?: number, _y?: number, key?: string) => key?.startsWith('debris-') ? { ...image, setAlpha() { return this } } : image,
      container: create, ellipse: vi.fn(create), text: create, graphics: () => ({ ...image }) },
    events: { once() {} },
    textures: { exists: () => true, get: () => ({ getSourceImage: () => ({ width: side, height: side }) }) },
  } as unknown as Phaser.Scene
}

function monsterView(kind: string, side: number, halfWidth: number, top: number) {
  const scene = stage(side, halfWidth, top)
  const views = new MonsterViews(scene)
  const monster = { id: 1, kind, boss: side === 192, behaviour: huntKinds[kind].behaviour, x: 0, y: 0, statuses: [] } as unknown as MonsterSnapshot
  views.sync([monster], null, 0, monster, () => ({ total: 0, added: 0, dying: false }))
  return { views, ringWidth: vi.mocked(scene.add.ellipse).mock.calls[0]?.[2] }
}

it('野狼、野豬比甲蟲高大，祭司接近守爐衛，巨人仍低於首領', () => {
  // 底圖 alpha ≥ 32 的實測輪廓。守爐衛起手單手劍待機高約 52 世界像素。
  const height = (kind: string, halfWidth: number, top: number) => monsterView(kind, 96, halfWidth, top).views.heightOf(1)
  const wolf = height('ash-wolf', 33, 34)
  expect(wolf).toBeGreaterThanOrEqual(1.7 * height('ash-beetle', 24, 52))
  expect(height('cinder-boar', 34, 30)).toBeGreaterThan(wolf)
  expect(height('ash-priest', 32, 21)).toBeGreaterThanOrEqual(48)
  const giant = height('cinder-giant', 35, 8)
  expect(giant).toBeGreaterThanOrEqual(65)
  expect(giant).toBeLessThan(monsterView('forge-colossus', 192, 75, 28).views.heightOf(1))
})

it('每種怪物與化身獵物都有體型，幼獸小於成獸，小獵物小於重獸', () => {
  expect([...monsterSizes.keys()].sort()).toEqual(Object.keys(huntKinds).sort())
  const height = (kind: string, top: number) => monsterView(kind, 96, 24, top).views.heightOf(1)
  expect(height('scorch-kid', 43)).toBeLessThan(height('scorch-goat', 26) * .8)
  expect(height('ash-fawn', 38)).toBeLessThan(height('thorn-buck', 22) * .8)
  expect(height('hunt-ash-moth', 36)).toBeLessThan(height('hunt-lotus-bear', 18) * .6)
  expect(height('hunt-glass-mantis', 28)).toBeLessThan(height('ash-wolf', 34))
})

it('小怪旁邊補足 48×44 的點選範圍，本來就夠大的巨像不外擴', () => {
  const { views: beetle } = monsterView('tin-scarab', 96, 26, 53)
  const { views: boss } = monsterView('forge-colossus', 192, 75, 28)
  const near = (views: MonsterViews, x: number, y: number) => views.monsterNear({ x, y }, () => false)
  expect(near(beetle, 24, -10)).toBe(1)
  expect(near(beetle, -24, 12)).toBe(1)
  expect(near(beetle, 25, -10)).toBeNull()
  expect(near(beetle, 0, 16)).toBeNull()
  expect(near(boss, 48, -60)).toBeNull()
  expect(near(boss, 0, 6)).toBeNull()
  expect(beetle.monsterNear({ x: 20, y: -10 }, () => true)).toBeNull()
})

it('寬而矮的怪整個寬度都補足高度，巨蛛足間的留白仍是地面', () => {
  const { views: ram } = monsterView('cinder-boar', 96, 40, 70)
  // 半寬 36、高 24，上下各補 8。
  expect(ram.monsterNear({ x: 34, y: 10 }, () => false)).toBe(1)
  const { views: spider } = monsterView('web-spinner', 96, 40, 40)
  expect(spider.monsterNear({ x: 20, y: -20 }, () => false)).toBeNull()
})

it('兩隻小怪的外擴範圍重疊時，選離點擊處最近的一隻', () => {
  const views = new MonsterViews(stage(96, 26, 53))
  // 腳點分別在 (0, 0) 與 (40, 20)；深度較前的是 2 號。
  const monsters = [{ id: 1, kind: 'tin-scarab', x: 0, y: 0, statuses: [] }, { id: 2, kind: 'tin-scarab', x: 1.25, y: 0, statuses: [] }] as unknown as MonsterSnapshot[]
  views.sync(monsters, null, 0, monsters[0], () => ({ total: 0, added: 0, dying: false }))
  expect(views.monsterNear({ x: 17, y: 2 }, () => false)).toBe(1)
  expect(views.monsterNear({ x: 24, y: 8 }, () => false)).toBe(2)
})

it('最小甲蟲仍可點選 26×24，巨像的透明留白不攔截地面點擊', () => {
  const { views: beetle } = monsterView('tin-scarab', 96, 26, 53)
  const { views: boss } = monsterView('forge-colossus', 192, 75, 28)
  expect(beetle.monsterAt({ x: 13, y: -20 }, () => false)).toBe(1)
  expect(beetle.monsterAt({ x: -13, y: 4 }, () => false)).toBe(1)
  expect(beetle.monsterAt({ x: 16, y: -10 }, () => false)).toBeNull()
  expect(boss.monsterAt({ x: 42, y: -60 }, () => false)).toBe(1)
  expect(boss.monsterAt({ x: 48, y: -60 }, () => false)).toBeNull()
  expect(boss.monsterAt({ x: 0, y: -101 }, () => false)).toBeNull()
})

it('主動怪腳下的紅圈依可見體寬縮放', () => {
  const wolf = monsterView('ash-wolf', 96, 33, 34)
  const golem = monsterView('slag-golem', 96, 38, 20)
  expect(golem.ringWidth).toBeGreaterThan(wolf.ringWidth!)
  expect(golem.ringWidth).toBeLessThanOrEqual(64)
})

it('幼羚同幀從待機切到受擊時，近戰接觸點取受擊格輪廓', () => {
  const scene = stage(96, 26, 43)
  const image = scene.add.image(0, 0, '')
  const idle = { width: 1280, height: 1152, sourceSheet: 'frames-hd/monsters/scorch-kid' }
  const hurt = { width: 640, height: 288, sourceSheet: 'reactions/monsters/scorch-kid' }
  vi.spyOn(frames, 'fullFrameImage').mockReturnValue(idle as HTMLImageElement & { sourceSheet: string })
  vi.spyOn(frames, 'reactionImage').mockReturnValue(hurt as HTMLImageElement & { sourceSheet: string })
  let current: unknown
  const ctx = {
    clearRect() {}, drawImage(source: unknown) { current = source },
    getImageData(x: number, y: number, w: number, h: number) {
      // HD 圖集側面最近的像素。待機的 (117,198) 在受擊首格已完全透明。
      const [u, v, alpha] = current === hurt ? [120, 201, 38] : [117, 198, 37]
      const data = new Uint8ClampedArray(w * h * 4)
      data[((v - y) * w + u - x) * 4 + 3] = alpha
      return { data }
    },
  }
  const surface = { key: 'pose', canvas: { width: 320, height: 288 }, getContext: () => ctx,
    getSourceImage: () => ({ getContext: () => ctx }) }
  Object.assign(scene.textures, { createCanvas: () => surface })
  Object.assign(image, {
    scene, width: 320, height: 288, displayOriginX: 160, displayOriginY: 252, scaleX: .27, scaleY: .27,
    setTexture() { return Object.assign(image, { texture: surface }) },
  })
  const views = new MonsterViews(scene)
  const kid = { id: 1, kind: 'scorch-kid', x: 0, y: 0, statuses: [] } as unknown as MonsterSnapshot
  const damage = () => ({ total: 0, added: 0, dying: false })
  views.sync([kid], null, 0, kid, damage)
  expect(current).toBe(idle)
  const points: number[] = []
  views.onMeleeContact(1, () => {
    const at = bladeContact({ x: -64, y: 0 }, kid, views.halfWidthOf(1), false,
      p => views.contactCorrection(1, { x: p.x, y: p.y - 14 }))
    points.push(at.x)
  })
  views.sync([kid], null, 160, kid, damage, [], new Map([[1, 90]]))
  expect(current).toBe(hurt)
  expect(points[0]).toBeCloseTo(-10.665)
  views.sync([kid], null, 176, kid, damage)
  expect(points).toHaveLength(1)
})

it('落劍時移動的怪物用新腳點，已擊殺的用最後位置和身高，換圖不沿用待畫的刀弧', () => {
  const views = new MonsterViews(stage(96, 26, 43))
  const kid = { id: 1, kind: 'scorch-kid', x: 1, y: 0, statuses: [] } as unknown as MonsterSnapshot
  const other = { ...kid, id: 2, x: 3 }
  const damage = () => ({ total: 0, added: 0, dying: false })
  views.sync([kid, other], null, 0, kid, damage)
  const paint = vi.fn()
  for (const id of [1, 2]) views.onMeleeContact(id, () => paint(id, views.positionOf(id)?.x, views.heightOf(id)))
  views.sync([{ ...kid, x: 2 }], null, 160, kid, damage)
  expect(paint).toHaveBeenCalledWith(1, 2, 33)
  expect(paint).toHaveBeenCalledWith(2, 3, 30)
  expect(views.positionOf(2)).toBeNull()
  views.onMeleeContact(1, paint)
  views.reset()
  views.sync([kid], null, 176, kid, damage)
  expect(paint).toHaveBeenCalledTimes(2)
})

it('覆鐘力士遮住大祭司時，點透明處穿透到後方，翻面後依當前姿勢選取', () => {
  const scene = stage(96, 39, 13)
  const image = scene.add.image(0, 0, '')
  // HD 原畫實測。先看大祭司第 8 格、力士第 7 格，再切到大祭司出手第 13 格、力士待機。
  let attacking = false
  const bossAlpha = vi.fn((x: number, y: number) => {
    if (attacking) return x === 163 && y === 440 ? 251 : 0
    return x === 313 && y === 404 ? 253 : x === 260 && y === 404 ? 2 : 0
  })
  const titanAlpha = vi.fn((x: number, y: number) => {
    if (attacking) return x === 122 && y === 164 ? 9 : 0
    return x === 235 && y === 137 ? 11 : x === 125 && y === 137 ? 253 : 0
  })
  let mirrored = false
  scene.add.image = ((_: number, __: number, key: string) => {
    const boss = key.endsWith('dimlight-highpriest')
    const read = boss ? bossAlpha : titanAlpha
    const source = { width: boss ? 640 : 320, height: boss ? 576 : 288,
      getContext: () => ({ getImageData: (x: number, y: number) => ({ data: [0, 0, 0, read(x, y)] }) }) }
    return {
      ...image, width: source.width, height: source.height, texture: { key, getSourceImage: () => source },
      get flipX() { return !boss && mirrored },
      displayOriginX: boss ? 320 : 160, displayOriginY: boss ? 504 : 252,
      scaleX: boss ? .3 : .4, scaleY: boss ? .3 : .4,
    }
  }) as unknown as typeof scene.add.image
  const views = new MonsterViews(scene)
  const monsters = [
    { id: 1, kind: 'dimlight-highpriest', x: 0, y: 0, statuses: [] },
    { id: 2, kind: 'bell-titan', x: 0, y: 1, statuses: [] },
  ] as unknown as MonsterSnapshot[]
  views.sync(monsters, null, 0, monsters[0], () => ({ total: 0, added: 0, dying: false }))
  expect(views.monsterAt({ x: 12, y: -10 }, () => false)).toBe(1)
  expect(bossAlpha).not.toHaveBeenCalled()
  expect(views.monsterAt({ x: -2, y: -30 }, () => false)).toBe(1)
  expect(titanAlpha).toHaveBeenCalledWith(235, 137)
  expect(bossAlpha).toHaveBeenCalledWith(313, 404)
  mirrored = true
  expect(views.monsterAt({ x: -18, y: -30 }, () => false)).toBe(2)
  expect(titanAlpha).toHaveBeenCalledWith(125, 137)
  mirrored = false
  attacking = true
  // 伸出底圖的攻擊格可以點，整張動作畫布的透明處仍是地面。
  expect(views.monsterAt({ x: -47, y: -19 }, () => false)).toBe(1)
  expect(views.monsterAt({ x: -80, y: -19 }, () => false)).toBeNull()
  views.sync([monsters[0]], null, 160, monsters[0], () => ({ total: 0, added: 0, dying: false }))
  expect(views.monsterAt({ x: -47, y: -19 }, () => false)).toBe(1)
  attacking = false
  expect(views.monsterAt({ x: -47, y: -19 }, () => false)).toBeNull()
})

it('已被移除的同伴仍提供致命一擊的位置，換圖則清除舊座標', () => {
  const views = new CompanionViews(stage())
  const ally = { id: 2, kind: 'lamp-wisp', x: 7, y: 8 } as CompanionSnapshot
  views.sync([ally], 0)
  expect(views.positionOf(2, [])).toMatchObject({ x: 7, y: 8 })
  expect(views.positionOf(2, [{ ...ally, x: 9 }])).toMatchObject({ x: 9, y: 8 })
  views.reset()
  expect(views.positionOf(2, [])).toBeNull()
})

it('定身術命中或範圍法術落空，沒有傷害事件仍有出手姿勢', () => {
  const views = new MonsterViews(stage())
  const caster = { id: 1, kind: 'web-spinner', x: 5, y: 5, statuses: [] } as unknown as MonsterSnapshot
  const player = { x: 4, y: 4 }
  const damage = () => ({ total: 0, added: 0, dying: false })
  views.sync([caster], null, 0, player, damage)
  for (const [now, targets] of [[100, [{ target: { kind: 'player' }, damage: 0 }]], [600, []]] as const) {
    const spell = { type: 'monster-spell', monsterId: 1, name: '定身', center: player, targets } as const
    views.sync([caster], null, now, player, damage, [spell])
    expect(views.poses(now)[1]).toBe('attack')
    views.sync([caster], null, now + 360, player, damage)
    expect(views.poses(now + 360)[1]).toBe('idle')
  }
})

it('鏡頭身旁的 NPC 按身分進出畫面，跨區後仍依世界腳點及遮擋判定點擊', () => {
  const merchant = {id:'merchant', role:'merchant', x:20, y:18, inReach:false} as NpcSnapshot
  const guard = {id:'guard', role:'guard', x:21, y:20, inReach:true} as NpcSnapshot
  const views = new NpcViews(stage(), [merchant])
  views.greet([merchant, guard], {x:0,y:640}, 100)
  expect(views.npcAt({x:32,y:656}, () => false)).toBe('guard')
  expect(views.npcAt({x:32,y:656}, () => true)).toBeNull()
  views.greet([guard], {x:0,y:640}, 120)
  expect(views.npcAt({x:64,y:608}, () => false)).toBeNull()
  expect(Object.keys(views.textures())).toEqual(['guard'])
  views.destroy()
  expect(views.npcAt({x:32,y:656}, () => false)).toBeNull()
})

it('掉落物跨區仍按同格錯開後的位置點擊；移出預取範圍時釋放，回到原地再顯示', () => {
  const views = new GroundItemViews(stage())
  const item = { id:1, x:20, y:20, loot:{kind:'gold',amount:2} } as GroundItemSnapshot
  const items = [item, {...item,id:2}, {...item,id:3,y:100}]
  const town = { x:-480,y:390 }
  views.sync(items, town)
  expect(views.pointOf(3)).toBeNull()
  expect(views.itemAt({x:-9,y:640}, () => false)).toBe(1)
  expect(views.itemAt({x:9,y:640}, () => false)).toBe(2)
  expect(views.itemAt({x:9,y:640}, () => true)).toBeNull()
  views.sync(items, { x:-3040,y:1700 })
  expect(views.pointOf(1)).toBeNull()
  expect(views.pointOf(3)).toEqual({ x:-2560,y:1920 })
  views.sync(items, town)
  expect(views.pointOf(2)).toEqual({x:9,y:640})
})

it('首領的地紋取代紅圈、隨腳點移動，換圖時回收', () => {
  const scene = stage(192, 75, 28)
  const views = new MonsterViews(scene)
  const ink = scene.add.graphics()
  const position = vi.spyOn(ink, 'setPosition')
  const draw = vi.spyOn(ink, 'strokePath')
  const destroy = vi.spyOn(ink, 'destroy')
  vi.spyOn(scene.add, 'graphics').mockReturnValue(ink)
  const boss = { id: 1, kind: 'forge-colossus', boss: true, behaviour: 'aggressive', x: 0, y: 0, statuses: [] } as unknown as MonsterSnapshot
  const damage = () => ({ total: 0, added: 0, dying: false })
  views.sync([boss], null, 0, boss, damage)
  expect(draw).toHaveBeenCalled()
  expect(scene.add.ellipse).not.toHaveBeenCalled()
  draw.mockClear()
  views.sync([{ ...boss, x: 1 }], null, 0, boss, damage)
  expect(position).toHaveBeenCalledWith(32, 16)
  expect(draw).not.toHaveBeenCalled()
  views.sync([boss], null, 600, boss, damage)
  expect(draw).toHaveBeenCalled()
  vi.spyOn(motion, 'reducedFieldMotion').mockReturnValue(true)
  views.sync([boss], null, 700, boss, damage)
  draw.mockClear()
  views.sync([boss], null, 1200, boss, damage)
  expect(draw).not.toHaveBeenCalled()
  views.reset()
  expect(destroy).toHaveBeenCalled()
})

it('野外獵蛛張足寬過一格，礦蛛再大一圈，狼和螳螂能壓過幼獸', () => {
  const spider = monsterView('web-spinner', 96, 26, 47).views
  const mine = monsterView('pit-weaver', 96, 26, 44).views
  expect(spider.halfWidthOf(1)).toBeGreaterThan(32)
  expect(mine.halfWidthOf(1)).toBeGreaterThan(spider.halfWidthOf(1))
  expect(monsterView('ash-wolf', 96, 33, 34).views.heightOf(1)).toBeGreaterThanOrEqual(44)
  expect(monsterView('scorch-mantis', 96, 32, 38).views.heightOf(1)).toBeGreaterThan(42)
})

it('掠食獸近戰先蓄力再前撲，收勢回原地，不改地格也不影響遠攻或減少動態模式', () => {
  const scene = stage(96, 33, 34)
  const body = Object.create(scene.add.container(0, 0)) as Phaser.GameObjects.Container
  vi.spyOn(scene.add, 'container').mockReturnValue(body)
  const position = vi.spyOn(body, 'setPosition')
  const views = new MonsterViews(scene)
  const wolf = { id: 1, kind: 'ash-wolf', x: 0, y: 0, statuses: [] } as unknown as MonsterSnapshot
  const draw = (time: number) => {
    views.sync([wolf], null, time, wolf, () => ({ total: 0, added: 0, dying: false }))
    return position.mock.calls.at(-1)![0]!
  }
  const right = { x: 32, y: 16 }
  draw(0)
  views.attackToward(1, right, 0, 'melee')
  expect(draw(60)).toBeLessThan(0)
  expect(draw(160)).toBeGreaterThan(6)
  expect(views.positionOf(1)).toMatchObject({ x: 0, y: 0 })
  expect(draw(360)).toBe(0)
  views.attackToward(1, right, 400, 'arrow')
  expect(draw(560)).toBe(0)
  vi.spyOn(motion, 'reducedFieldMotion').mockReturnValue(true)
  views.attackToward(1, right, 800, 'melee')
  expect(draw(960)).toBe(0)
})

it.each(['web-spinner', 'pit-weaver', 'rift-drake', 'rock-centipede', 'marsh-hydra', 'fallen-gargoyle'])(
  '%s 的透明處讓出鄰格，實色的足尖或翼尖仍可選取', kind => {
    const scale = monsterSizes.get(kind)!
    const scene = stage(96, 26, 47)
    const image = scene.add.image(0, 0, '')
    let alpha = 0
    Object.assign(image, {
      width: 96, height: 96, displayOriginX: 48, displayOriginY: 94, scaleX: scale, scaleY: scale,
      texture: { key: 'illustrations/monsters/' + kind, getSourceImage: () => ({
        getContext: () => ({ getImageData: () => ({ data: [0, 0, 0, alpha] }) }),
      }) },
    })
    const views = new MonsterViews(scene)
    const monster = { id: 1, kind, x: 0, y: 0, statuses: [] } as unknown as MonsterSnapshot
    views.sync([monster], null, 0, monster, () => ({ total: 0, added: 0, dying: false }))
    const at = { x: -32, y: -16 }
    expect(views.monsterAt(at, () => false)).toBeNull()
    alpha = 255
    expect(views.monsterAt(at, () => false)).toBe(1)
  },
)

it.each([260, 500])('野生喪鐘騎士先出手，等待玩家致命一擊時仍在原地落刃、退火，%i 毫秒命中後清理', arrival => {
  const scene = stage(96, 26, 43)
  const image = scene.add.image(0, 0, '')
  const destroy = vi.spyOn(image, 'destroy')
  const position = vi.spyOn(image, 'setPosition')
  const light = vi.spyOn(knell, 'drawKnellLight').mockImplementation(() => {})
  vi.spyOn(frames, 'fullFrameImage').mockReturnValue({ width: 1280, height: 1152 } as HTMLImageElement)
  vi.spyOn(frames, 'reactionImage').mockReturnValue(
    Object.assign({ width: 640, height: 288 } as HTMLImageElement, { sourceSheet: 'reactions/forms/knell-knight' }))
  const surface = { key: 'pose', canvas: { width: 320, height: 288 },
    getContext: () => ({ clearRect() {}, drawImage() {} }) }
  Object.assign(scene.textures, { createCanvas: () => surface })
  Object.assign(image, {
    scene, addAt() {}, add() {}, getIndex() { return 0 }, setBlendMode() { return this },
    setTexture() { return Object.assign(image, { texture: surface }) },
  })
  const views = new MonsterViews(scene)
  const knight = { id: 1, kind: 'hunt-knell-knight', x: 1, y: 0, hp: 5, statuses: [] } as unknown as MonsterSnapshot
  const player = { x: 0, y: 0 }
  const draw = (now: number, dying = false) => views.sync(now < 80 ? [knight] : [], null, now, player,
    () => ({ total: dying ? 8 : 0, added: dying ? 8 : 0, dying }))
  draw(0)
  views.attackToward(1, player, 0, 'melee')
  draw(40)
  const foot = project(knight)
  expect(views.monsterAt(foot, () => false)).toBe(1)
  for (const [now, index] of [[80, 11], [120, 12], [160, 13], [200, 13], [240, 14]]) {
    position.mockClear()
    draw(now, true)
    expect(views.frames(now)[1]?.index).toBe(index)
    expect(position).toHaveBeenCalledWith(foot.x, foot.y)
    expect(views.monsterAt(foot, () => false)).toBeNull()
    expect(remains).not.toHaveBeenCalled()
  }
  if (arrival > 360) {
    draw(410, true)
    expect(views.frames(410)[1]?.index).toBe(8)
    position.mockClear()
    draw(450, true)
    expect(position).not.toHaveBeenCalled()
  }
  views.finish(1)
  draw(arrival)
  expect(light).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ index: 16, swingMs: null }))
  expect(views.size).toBe(0)
  expect(remains).toHaveBeenCalledOnce()
  draw(arrival + 210)
  expect(destroy).toHaveBeenCalled()
  views.reset()
  expect(remains.mock.results[0].value.destroy).toHaveBeenCalledOnce()
})

it('最後一擊落下才收勢，立即讓出點選，離開視野的活怪不播放倒下', () => {
  const scene = stage()
  const sprite = scene.add.container()
  const fade = vi.spyOn(sprite, 'setAlpha')
  const destroy = vi.spyOn(sprite, 'destroy')
  const views = new MonsterViews(scene)
  const mob = { id: 1, kind: 'web-spinner', x: 0, y: 0, statuses: [] } as unknown as MonsterSnapshot
  const draw = (now: number, present = false) =>
    views.sync(present ? [mob] : [], null, now, mob, () => ({ total: 0, added: 0, dying: false }))
  draw(0, true)
  views.finish(1)
  draw(10)
  expect(views.size).toBe(0)
  expect(views.monsterAt(mob, () => false)).toBeNull()
  draw(150)
  expect(fade.mock.calls.at(-1)?.[0]).toBeGreaterThan(0)
  expect(fade.mock.calls.at(-1)?.[0]).toBeLessThan(1)
  draw(300)
  expect(destroy).toHaveBeenCalled()
  fade.mockClear()
  const { destroy: clear } = remains.mock.results[0].value
  draw(310, true)
  expect(clear).toHaveBeenCalledOnce()
  draw(320)
  draw(430)
  expect(remains).toHaveBeenCalledOnce()
  expect(fade).not.toHaveBeenCalled()
})

it('致命一擊命中後才顯現殘骸，四秒後淡出，不攔截點選', () => {
  const { views } = monsterView('ash-wolf', 96, 33, 34)
  const at = { x: 0, y: 0 }
  const draw = (now: number, dying = false) =>
    views.sync([], null, now, at, () => ({ total: 1, added: 1, dying }))
  draw(50, true)
  expect(remains).not.toHaveBeenCalled()
  views.finish(1)
  draw(100)
  expect(remains).toHaveBeenCalledOnce()
  const { setAlpha, destroy } = remains.mock.results[0].value
  expect(setAlpha).toHaveBeenLastCalledWith(0)
  draw(190)
  expect(setAlpha).toHaveBeenLastCalledWith(.5)
  draw(4100)
  expect(setAlpha).toHaveBeenLastCalledWith(1)
  expect(views.monsterAt(at, () => false)).toBeNull()
  draw(4600)
  expect(setAlpha).toHaveBeenLastCalledWith(.5)
  expect(destroy).not.toHaveBeenCalled()
  draw(5100)
  expect(destroy).toHaveBeenCalledOnce()
})

it('首領倒下時收掉地紋，換圖立即清除殘骸', () => {
  const scene = stage(192, 75, 28)
  const views = new MonsterViews(scene)
  const ink = scene.add.graphics()
  const destroy = vi.spyOn(ink, 'destroy')
  vi.spyOn(scene.add, 'graphics').mockReturnValue(ink)
  const boss = { id: 1, kind: 'forge-colossus', boss: true, x: 0, y: 0, statuses: [] } as unknown as MonsterSnapshot
  const damage = () => ({ total: 0, added: 0, dying: false })
  views.sync([boss], null, 0, boss, damage)
  views.finish(1)
  views.sync([], null, 10, boss, damage)
  expect(destroy).toHaveBeenCalledOnce()
  expect(remains).toHaveBeenCalledOnce()
  views.reset()
  expect(remains.mock.results[0].value.destroy).toHaveBeenCalledOnce()
})

type Attack = Extract<GameEvent, { type: 'attack' }>
const swordHit: Attack = { type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 10 }
const idle = () => ({ total: 0, added: 0, dying: false })

// 怪物在玩家右下方的同一橫列，螢幕上的出手方向朝右。
function struck(kind = 'ash-wolf', boss = false) {
  const scene = stage(96, 33, 34)
  const image = scene.add.image(0, 0, '')
  image.x = image.y = 0
  const views = new MonsterViews(scene)
  const player = { x: 0, y: 1 }
  const monster = { id: 1, kind, boss, behaviour: 'passive', x: 1, y: 0, hp: 20, maxHp: 20, statuses: [] } as unknown as MonsterSnapshot
  const attacker = { holdSwing: vi.fn() }
  const show = (now: number, alive = [monster], pending = idle) => views.sync(alive, null, now, player, pending)
  show(0)
  return { views, image, monster, player, attacker, show, scene }
}

it('近戰命中使怪物沿出手方向後仰再歸位，出手者一起頓挫，腳點與點選範圍不變', () => {
  const { views, image, monster, player, attacker, show } = struck()
  const at = project(monster)
  const clicked = () => views.monsterAt({ x: at.x, y: at.y - 2 }, () => false)
  views.takeHit(swordHit, 100, player, attacker)
  show(140)
  expect([image.x, image.y]).toEqual([6, 0])
  expect(attacker.holdSwing).toHaveBeenCalledWith(100, 60)
  expect(views.positionOf(1)).toMatchObject({ x: 1, y: 0 })
  expect(clicked()).toBe(1)
  show(260)
  expect(image.x).toBe(0)
})

it('首領後仰幅度較小', () => {
  const { views, image, player, attacker, show } = struck('forge-colossus', true)
  views.takeHit(swordHit, 100, player, attacker)
  show(140)
  expect(image.x).toBe(3)
})

it.each([['箭', { ranged: true }], ['法術', { magic: true }]] as const)('%s命中只停被命中者', (_, flags) => {
  const { views, image, player, attacker, show } = struck()
  views.takeHit({ ...swordHit, ...flags }, 100, player, attacker)
  show(140)
  expect(image.x).toBe(6)
  expect(attacker.holdSwing).not.toHaveBeenCalled()
})

it.each([
  ['未命中', { hit: false, damage: 0 }],
  ['怪物打中玩家（含全額被護盾吸收）', { attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' } }],
  ['怪物打中同伴', { attacker: { kind: 'monster', id: 2 }, target: { kind: 'companion', id: 1 } }],
  ['同伴打中怪物', { attacker: { kind: 'companion', id: 1 } }],
] as const)('%s不觸發頓挫與後仰', (_, change) => {
  const { views, image, player, attacker, show } = struck()
  views.takeHit({ ...swordHit, ...change }, 100, player, attacker)
  show(140)
  expect(image.x).toBe(0)
  expect(attacker.holdSwing).not.toHaveBeenCalled()
})

it('反擊不是玩家出手，不觸發後仰', () => {
  const { views, image, player, attacker, show } = struck()
  views.takeHit({ type: 'counter-struck', monsterId: 1, damage: 5 }, 100, player, attacker)
  show(140)
  expect(image.x).toBe(0)
})

it('減少動態效果時不後仰也不頓挫出手者', () => {
  const reduced = vi.spyOn(motion, 'reducedFieldMotion').mockReturnValue(true)
  const { views, image, player, attacker, show } = struck()
  views.takeHit(swordHit, 100, player, attacker)
  show(140)
  expect(image.x).toBe(0)
  expect(attacker.holdSwing).not.toHaveBeenCalled()
  reduced.mockReturnValue(false)
})

it('箭抵達時才後仰', () => {
  const { views, image, monster, player, attacker, show, scene } = struck()
  Object.assign(scene, { events: { once() {} }, textures: { exists: (key: string) => key.startsWith('debris-'), get: scene.textures.get } })
  let now = 0
  const fx = new BattleFx(scene, skills, undefined, event => views.takeHit(event, now, player, attacker))
  const world = { mapId: 'field', player, monsters: [monster], companions: [] } as never
  const frame = (at: number) => { now = at; fx.begin(at ? [] : [{ ...swordHit, ranged: true }], world, at); show(at); return image.x }
  expect(frame(0)).toBe(0)
  // 放弦幀定下飛行 190 毫秒。
  frame(145)
  expect(frame(334)).toBe(0)
  frame(335)
  expect(frame(375)).toBe(6)
})

it('致命一擊的怪物仍後仰，收勢淡出後不殘留', () => {
  const { views, image, player, attacker, show } = struck()
  show(100, [], () => ({ total: 20, added: 20, dying: true }))
  views.takeHit(swordHit, 100, player, attacker)
  views.finish(1)
  show(100, [])
  show(140, [])
  expect(image.x).toBe(6)
  show(200, [])
  expect(image.x).toBe(3)
  show(320, [])
  expect(views.size).toBe(0)
})

it('換圖清除、怪物移除後不殘留偏移，打不在場的怪物也不出錯', () => {
  const { views, image, monster, player, attacker, show } = struck()
  views.takeHit(swordHit, 100, player, attacker)
  views.reset()
  views.takeHit(swordHit, 110, player, attacker)
  show(140)
  expect(image.x).toBe(0)
  expect(attacker.holdSwing).toHaveBeenCalledTimes(1)
  views.takeHit(swordHit, 150, player, attacker)
  show(190, [])
  show(200, [monster])
  expect(image.x).toBe(0)
})

it('等致命一擊抵達期間，前幾刀照常後仰再歸位', () => {
  const { views, image, player, attacker, show } = struck()
  const dying = () => ({ total: 15, added: 15, dying: true })
  show(100, [], dying)
  views.takeHit(swordHit, 100, player, attacker)
  show(140, [], dying)
  expect(image.x).toBe(6)
  show(260, [], dying)
  expect(image.x).toBe(0)
})

it('後仰途中進入等待，偏移不會停住', () => {
  const { views, image, player, attacker, show } = struck()
  views.takeHit(swordHit, 100, player, attacker)
  show(140)
  show(200, [], () => ({ total: 15, added: 15, dying: true }))
  expect(image.x).toBe(3)
})

it('褐鬃蠻妖的重砸前搖依序舉棒過頂，結算時從過頂接著下揮到觸地', () => {
  const scene = stage(96, 26, 43)
  const image = scene.add.image(0, 0, '')
  vi.spyOn(frames, 'fullFrameImage').mockReturnValue({ width: 1280, height: 1152 } as HTMLImageElement)
  const surface = { key: 'pose', canvas: { width: 320, height: 288 },
    getContext: () => ({ clearRect() {}, drawImage() {} }) }
  Object.assign(scene.textures, { createCanvas: () => surface })
  Object.assign(image, { scene, setTexture() { return Object.assign(image, { texture: surface }) } })
  const views = new MonsterViews(scene)
  const still = { id: 1, kind: 'brown-mane-brute', x: 1, y: 0, hp: 130, statuses: [], casting: null } as unknown as MonsterSnapshot
  const casting = (remainingMs: number): MonsterSnapshot => ({ ...still, casting: { name: '掄棒重砸', castMs: 1000, remainingMs, tiles: [{ x: 0, y: 0 }] } })
  const draw = (now: number, monster: MonsterSnapshot, spells: Extract<GameEvent, { type: 'monster-spell' }>[] = []) => {
    views.sync([monster], null, now, { x: 0, y: 0 }, () => ({ total: 0, added: 0, dying: false }), spells)
    return views.frames(now)[1]?.index
  }
  expect(draw(0, casting(900))).toBe(9)
  expect(draw(400, casting(500))).toBe(10)
  expect(draw(800, casting(100))).toBe(11)
  const smash: Extract<GameEvent, { type: 'monster-spell' }> = { type: 'monster-spell', monsterId: 1, name: '掄棒重砸', center: { x: 1, y: 0 }, targets: [] }
  expect(draw(1000, still, [smash])).toBe(12)
  expect(draw(1040, still)).toBe(13)
  expect(draw(1400, still)).toBe(8)
})
