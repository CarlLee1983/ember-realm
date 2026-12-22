import * as motion from './field-motion'
import type Phaser from 'phaser'
import { expect, it, vi } from 'vitest'
import type { Snapshot } from '../core/game'
import type { GameEvent } from '../core/events'
import { totalExperience } from '../core/experience'
import { skills } from '../data/skills'
import { BattleFx } from './battle-fx'
import { contactMs, maxFrameMs, releaseMs } from './frame-clock'
import { flightMs } from './projectile'

it('穿透箭依怪物身高命中且不產生火花，尺寸不改變放弦與接觸時間', () => {
  const add = vi.fn()
  const scene = {
    events: { once() {} }, textures: { exists: () => true }, tweens: { add },
    add: { image: (_x: number, _y: number, key: string) => ({
      key, width: 1, setDepth() { return this }, setScale() { return this }, setRotation() { return this },
      setAlpha() { return this }, setPosition() { return this },
    }) },
  } as unknown as Phaser.Scene
  // 底圖外框含上緣 2 像素。熔鐵巨像和錫翅金龜的 HD 步態中，腳點上方 48 和 9 均是實色。
  const fx = new BattleFx(scene, skills, undefined, undefined, id => id === 1 ? 98 : 20)
  const field = {
    mapId: 'field', player: { x: 0, y: 0 }, companions: [],
    monsters: [{ id: 1, x: 1, y: 1 }, { id: 2, x: 3, y: 3 }],
  } as unknown as Snapshot
  const cast = { type: 'skill-used', skillId: 'pierce-shot', name: '穿透射擊' } as const
  const shot = (id: number): GameEvent => ({
    type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id },
    skillId: cast.skillId, ranged: true, hit: true, damage: 10,
  })
  fx.begin([cast, shot(1), shot(2)], field, 0)
  expect(add).not.toHaveBeenCalled()
  fx.begin([], field, 145)
  expect(add).toHaveBeenCalledWith(expect.objectContaining({ targets: expect.objectContaining({ key: 'flight-arrow' }), y: 87 }))
  const contacts = () => add.mock.calls.filter(([tween]) => tween.targets.key === 'illustrations/casts/pierce-shot').map(([tween]) => tween.y)
  fx.begin([], field, 222)
  expect(contacts()).toEqual([])
  fx.begin([], field, 223)
  expect(contacts()).toEqual([-19])
  fx.begin([], field, 335)
  expect(contacts()).toEqual([-19, 84])
  expect(fx.report().recent).not.toContain('illustrations/effects/hit')
})

it('連招遇到長幀仍至少留一幀給第一劍落下', () => {
  const scene = { events: { once() {} }, textures: { exists: () => false } } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const world = { mapId: 'wastes', player: {x:3,y:1}, monsters: [{id:1,x:2,y:2}], companions: [] } as unknown as Snapshot
  const attack: GameEvent = {
    type: 'attack', attacker: {kind:'player'}, target: {kind:'monster', id:1}, hit:true, damage:20,
  }
  fx.begin([attack], world, 0, 320)
  expect(fx.stroke(attack)?.contactAt).toBe(320)
  expect(fx.stroke(attack)?.wait).toBe(0)
  const skill = { ...attack, skillId: 'flame-strike' }
  fx.begin([{ type: 'skill-used', skillId: skill.skillId, name: '烈焰重擊' }, skill], world, 96, 173)
  expect(fx.stroke(skill)?.contactAt).toBe(173)
  const next = 96 + fx.stroke(skill)!.wait
  // 最遲可從落劍前一瞬推進整個場景幀上限。
  for (let gap = 1; gap <= maxFrameMs; gap++) {
    const firstContactFrame = Math.ceil(320 / gap) * gap
    expect(next).toBeGreaterThan(firstContactFrame)
  }
  expect(next).toBeGreaterThanOrEqual(320 + maxFrameMs)
})

it('一次獎勵連升保留逐級紀錄，只播放一次聲光，下一批可再次播放', () => {
  const scene = { events: { once() {} } } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const snapshot = { mapId: 'field' } as Snapshot
  const levels = (newLevel: number): GameEvent => ({ type: 'level-up', newLevel, pointsGained: 1 })
  const log: number[] = [], heard: number[] = []
  function report(e: GameEvent, repeated: boolean) {
    if (e.type !== 'level-up') return
    log.push(e.newLevel)
    if (!repeated) heard.push(e.newLevel)
  }
  fx.begin([], snapshot, 0)
  fx.after(300, () => {}, { player: true, hit: { id: 7, damage: 80 } })
  fx.present([{ type: 'killed', monsterId: 7 }, levels(2), levels(3), levels(4)], () => 20, report)
  fx.begin([], snapshot, 299)
  expect(log).toEqual([])
  fx.begin([], snapshot, 300)
  fx.present([levels(5)], () => undefined, report)
  expect(log).toEqual([2, 3, 4, 5])
  expect(heard).toEqual([2, 5])
})

it('同一幀兩箭各有升級獎勵，依各自落點慶祝，只有同一筆獎勵中的連升才合併', () => {
  const scene = { events: { once() {} } } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const snapshot = { mapId: 'field' } as Snapshot
  const heard: number[] = []
  fx.begin([], snapshot, 0)
  fx.after(300, () => {}, { player: true, hit: { id: 7, damage: 80 } })
  fx.after(180, () => {}, { player: true, hit: { id: 8, damage: 70 } })
  fx.present([
    { type: 'killed', monsterId: 7 }, { type: 'exp-gained', amount: 5000 },
    { type: 'level-up', newLevel: 2, pointsGained: 1 }, { type: 'level-up', newLevel: 3, pointsGained: 1 },
    { type: 'killed', monsterId: 8 }, { type: 'exp-gained', amount: 5000 },
    { type: 'level-up', newLevel: 4, pointsGained: 1 },
  ], () => 20, (e, repeated) => {
    if (e.type === 'level-up' && !repeated) heard.push(e.newLevel)
  })
  fx.begin([], snapshot, 180)
  expect(heard).toEqual([4])
  fx.begin([], snapshot, 300)
  expect(heard).toEqual([4, 2])
})

it('致命一擊的升級提示與角色等級同步，期間不凍結血魔與操作狀態', () => {
  const scene = { events: { once() {} } } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const before = { mapId: 'field', character: {level: 9, exp: 420, hp: 99, mp: 72} } as unknown as Snapshot
  const after = { ...before, character: { ...before.character!, level: 10, exp: 13, hp: 87, mp: 55 } }
  const result: GameEvent = { type: 'level-up', newLevel: 10, pointsGained: 0 }
  fx.begin([], before, 0)
  fx.hudSnapshot(before)
  let announced = false
  const amount = totalExperience(10, 13) - totalExperience(9, 420)
  fx.after(contactMs, () => {}, { player: true, result: { type: 'exp-gained', amount } })
  fx.after(contactMs, () => { announced = true }, { player: true, result })
  fx.begin([], after, contactMs - 1)
  expect(announced).toBe(false)
  expect(fx.hudSnapshot(after).character).toMatchObject({level: 9, exp: 420, hp: 87, mp: 55})
  expect(after.character.level).toBe(10)
  fx.begin([], after, contactMs)
  expect(announced).toBe(true)
  expect(fx.hudSnapshot(after)).toBe(after)
})

it('前後兩箭各擊倒一隻時，經驗條隨每次命中分別更新', () => {
  const scene = { events: { once() {} } } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const view = (exp: number) => ({ mapId: 'field', character: { level: 10, exp } }) as unknown as Snapshot
  const reward = (amount: number) => fx.after(335, () => {}, { player: true, result: { type: 'exp-gained', amount } })
  fx.begin([], view(0), 0)
  fx.hudSnapshot(view(0))
  reward(130)
  fx.begin([], view(130), 260)
  reward(70)
  expect(fx.hudSnapshot(view(200)).character?.exp).toBe(0)
  fx.begin([], view(200), 335)
  expect(fx.hudSnapshot(view(200)).character?.exp).toBe(130)
  fx.begin([], view(200), 595)
  expect(fx.hudSnapshot(view(200)).character?.exp).toBe(200)
})

it('先前非致命箭在空中時，以這次致命近戰的結算控制怪物消失', () => {
  const scene = { events: { once() {} } } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const world = { mapId: 'field' } as Snapshot
  fx.begin([], world, 0)
  fx.after(335, () => {}, { player: true, hit: { id: 1, damage: 5 } })
  fx.begin([], world, 100)
  fx.after(160, () => {}, { player: false, hit: { id: 1, damage: 30 } })
  const hit = fx.pendingDamage(1)
  expect(hit).toMatchObject({ added: 30, total: 35, delay: 160 })
  fx.after(hit.delay, () => {}, { player: hit.player, result: { type: 'killed', monsterId: 1 } })
  fx.begin([], world, 259)
  expect(fx.pendingDamage(1).dying).toBe(true)
  fx.begin([], world, 260)
  expect(fx.pendingDamage(1)).toMatchObject({ dying: false, total: 5 })
})

it('一招多目標共用起手，緊接的弓箭和魔法沿用放弦時鐘', () => {
  const scene = { events: { once() {} }, textures: { exists: () => false } } as unknown as Phaser.Scene
  const contacts: GameEvent[] = []
  const fx = new BattleFx(scene, skills, undefined, event => contacts.push(event))
  const world = { mapId: 'wastes', companions: [], player: { x: 3, y: 1 }, monsters: [{ id: 1, x: 2, y: 2 }, { id: 2, x: 1, y: 2 }] } as unknown as Snapshot
  const first: GameEvent = {
    type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 20, skillId: 'hearth-quake',
  }
  const second: GameEvent = { ...first, target: { kind: 'monster', id: 2 } }
  const arrow: GameEvent = { ...first, ranged: true, skillId: undefined }
  const spell: GameEvent = { ...first, magic: true, skillId: undefined }
  fx.begin([{ type: 'skill-used', skillId: 'hearth-quake', name: '爐震' }, first, second, arrow, spell], world, 10, 320)
  expect(fx.stroke(first)).toEqual({ wait: 0, contactAt: 320 })
  expect(fx.stroke(second)).toEqual(fx.stroke(first))
  expect(fx.stroke(arrow)).toEqual({ wait: 420, contactAt: 145 })
  expect(fx.stroke(spell)).toEqual({ wait: 665, contactAt: 145 })
  fx.begin([], world, 329)
  expect(contacts).toEqual([])
  fx.begin([], world, 330)
  expect(contacts).toEqual([first, second])
  fx.begin([], world, 575)
  fx.begin([], world, 765)
  expect(contacts).toEqual([first, second, arrow])
  fx.begin([], world, 820)
  fx.begin([], world, 1010)
  expect(contacts).toEqual([first, second, arrow, spell])
})

it('同一幀玩家先出手、同伴補上致命箭，變身不提早放出同伴擊殺的經驗與掉落', () => {
  const scene = { events: { once() {} }, textures: { exists: () => false } } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const loot = { kind: 'gold', amount: 25 } as const
  const world = {
    mapId: 'field', player: { x: 2, y: 4 }, character: { level: 10, exp: 70 }, groundItems: [{ id: 8, loot }],
  } as unknown as Snapshot
  const results: GameEvent[] = [
    { type: 'killed', monsterId: 4 }, { type: 'exp-gained', amount: 70 },
    { type: 'loot-dropped', groundItemId: 8, x: 4, y: 4, loot },
  ]
  const shown: string[] = []
  fx.begin([], world, 0)
  fx.after(420, () => {}, { player: true, hit: { id: 4, damage: 5 } })
  fx.after(335, () => {}, { player: false, hit: { id: 4, damage: 30 } })
  const hit = fx.pendingDamage(4)
  expect(hit).toMatchObject({ added: 35, delay: 335, player: false })
  for (const result of results) fx.after(hit.delay, () => shown.push(result.type), { player: hit.player, result })
  fx.begin([{ type: 'form-changed', formId: 'knell-knight', name: '喪鐘騎士' }], world, 200)
  fx.begin([], world, 334)
  expect(fx.pendingDamage(4)).toMatchObject({ dying: true, total: 30 })
  expect(fx.visibleItems(world.groundItems)).toEqual([])
  expect(fx.hudSnapshot(world).character?.exp).toBe(0)
  expect(shown).toEqual([])
  fx.begin([], world, 335)
  expect(fx.pendingDamage(4).dying).toBe(false)
  expect(fx.visibleItems(world.groundItems)).toEqual(world.groundItems)
  expect(fx.hudSnapshot(world).character?.exp).toBe(70)
  expect(shown).toEqual(['killed', 'exp-gained', 'loot-dropped'])
})

it('變身只清玩家擊殺，換圖再清同伴擊殺', () => {
  const scene = { events: { once() {} }, textures: { exists: () => false } } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const world = { mapId: 'field', player: { x: 2, y: 4 } } as Snapshot
  fx.begin([], world, 0)
  const shown: number[] = []
  for (const id of [1, 2]) {
    fx.after(335, () => {}, { player: id === 1, hit: { id, damage: 40 } })
    const hit = fx.pendingDamage(id)
    fx.after(hit.delay, () => shown.push(id), { player: hit.player, result: { type: 'killed', monsterId: id } })
  }
  fx.begin([{ type: 'form-changed', formId: null, name: null }], world, 100)
  expect(fx.pendingDamage(1).dying).toBe(false)
  expect(fx.pendingDamage(2).dying).toBe(true)
  const town = { ...world, mapId: 'town' }
  fx.begin([{ type: 'map-changed', mapId: 'town', name: '城鎮' }], town, 210)
  expect(fx.pendingDamage(2).dying).toBe(false)
  fx.begin([], town, 400)
  expect(shown).toEqual([])
})

it('同種卷軸只扣尚未命中的數量，命中後各自解除', () => {
  const scene = { events: { once() {} }, textures: { exists: () => false } } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const world = { mapId: 'field', player: { x: 2, y: 4 } } as Snapshot
  const scroll = { kind: 'item', itemId: 'transform-scroll-1', name: '一階變身卷軸', rarity: 'uncommon', enhancement: 0 } as const
  const shown: number[] = []
  fx.begin([], world, 0)
  for (const quantity of [1, 2]) {
    const result: GameEvent = { type: 'loot-bagged', x: 4, y: 4, loot: { ...scroll, quantity } }
    fx.after(200 * quantity, () => shown.push(quantity), { player: true, result })
  }
  fx.begin([], world, 199)
  expect(fx.pendingBagged(scroll.itemId)).toBe(3)
  expect(fx.pendingBagged('transform-scroll-2')).toBe(0)
  expect(shown).toEqual([])
  fx.begin([], world, 200)
  expect(fx.pendingBagged(scroll.itemId)).toBe(2)
  expect(shown).toEqual([1])
  fx.begin([], world, 400)
  expect(fx.pendingBagged(scroll.itemId)).toBe(0)
  expect(shown).toEqual([1, 2])
})

it('跨區仍以消失前的位置瞄準，接觸照常結算；進入副本才清除在途效果', () => {
  const image = { setDepth(){return this}, setScale(){return this}, setRotation(){return this}, setAlpha(){return this}, destroy(){} }
  const scene = { events:{once(){}}, textures:{exists:()=>true}, add:{image:()=>image}, tweens:{killTweensOf(){}} } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const field = { mapId:'field', spaceId:'overland', player:{x:37.4,y:45,target:5}, companions:[], monsters:[{id:5,x:39,y:45}] } as unknown as Snapshot
  const ridge = { ...field, mapId:'highlands', player:{...field.player,x:37.6,target:null}, monsters:[] }
  const cast: GameEvent = { type:'skill-used', skillId:'cinder-arrow', name:'滯燼箭' }
  fx.begin([], field, 0)
  const hits: number[] = []
  fx.after(80, () => hits.push(1), {player:true})
  fx.after(160, () => hits.push(2), {player:true})
  expect(fx.begin([cast], ridge, 50)).toBe(false)
  expect(fx.stroke(cast)?.aim?.()).toEqual({x:-192,y:1344})
  fx.begin([], ridge, 80)
  expect(hits).toEqual([1])
  const dungeon = { ...ridge, mapId:'dungeon', spaceId:'dungeon' }
  expect(fx.begin([{type:'map-changed',mapId:'dungeon',name:'地城'}], dungeon, 100)).toBe(true)
  fx.begin([], dungeon, 160)
  expect(hits).toEqual([1])
  expect(fx.report().active).toEqual([])
})

it('戶外遠方擊倒首領不建立動畫，鏡頭上的首領仍能正常顯示', () => {
  const image = { setDepth(){return this}, setScale(){return this}, setRotation(){return this}, setAlpha(){return this} }
  const scene = { events:{once(){}}, textures:{exists:()=>true}, add:{image:()=>image}, tweens:{add(){}} } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const field = { mapId:'field', spaceId:'overland', player:{x:20,y:21} } as Snapshot
  fx.begin([], field, 0, 160, {x:-512,y:434})
  fx.bossFall({x:20,y:121})
  expect(fx.report().recent).toEqual([])
  fx.bossFall({x:20,y:23})
  expect(fx.report().recent).toEqual(['illustrations/effects/boss-fall'])
})

it('鏡頭外的接觸照常通知，反擊立即生效，戶外跨區不中斷，換空間則取消', () => {
  const scene = { events: { once() {} } } as unknown as Phaser.Scene
  const field = { mapId: 'field', spaceId: 'overland', monsters: [] } as unknown as Snapshot
  const ridge = { ...field, mapId: 'highlands' }
  const melee: GameEvent = { type: 'attack', attacker: { kind: 'monster', id: 3 }, target: { kind: 'player' }, hit: true, damage: 4 }
  const arrow: GameEvent = { ...melee, ranged: true }
  const counter: GameEvent = { type: 'counter-struck', monsterId: 3, damage: 2 }
  const hits: GameEvent[] = []
  const fx = new BattleFx(scene, skills, undefined, event => hits.push(event))
  fx.begin([melee, arrow, counter], field, 10)
  expect(hits).toEqual([counter])
  fx.begin([], ridge, 169)
  expect(hits).toEqual([counter])
  fx.begin([], ridge, 170)
  expect(hits).toEqual([counter, melee])
  fx.begin([], { ...field, spaceId: 'dungeon' }, 345)
  expect(hits).toEqual([counter, melee])
})

it('穿透箭受擊依放弦當幀的遠近順序逐隻通知，未命中不通知', () => {
  const image = { width: 1, setDepth(){return this}, setScale(){return this}, setRotation(){return this}, setAlpha(){return this}, setPosition(){return this} }
  const scene = { events:{once(){}}, textures:{exists:()=>true}, add:{image:()=>image}, tweens:{add(){}} } as unknown as Phaser.Scene
  const hits: GameEvent[] = []
  const fx = new BattleFx(scene, skills, undefined, event => hits.push(event))
  const field = {
    mapId: 'field', player: { x: 0, y: 0 }, companions: [],
    monsters: [{ id: 1, x: 1, y: 1 }, { id: 2, x: 3, y: 3 }, { id: 3, x: 2, y: 2 }],
  } as unknown as Snapshot
  const cast = { type: 'skill-used', skillId: 'pierce-shot', name: '穿透射擊' } as const
  const shot = (id: number, hit: boolean): GameEvent => ({
    type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id },
    skillId: cast.skillId, ranged: true, hit, damage: hit ? 10 : 0,
  })
  const near = shot(1, true), far = shot(2, true)
  fx.begin([cast, far, shot(3, false), near], field, 0)
  fx.begin([], field, 145)
  fx.begin([], field, 222)
  expect(hits).toEqual([])
  fx.begin([], field, 223)
  expect(hits).toEqual([near])
  fx.begin([], field, 335)
  expect(hits).toEqual([near, far])
})

it('三連刃逐刀換向並依落刀時間扣血，下一次普攻要等末刀', () => {
  const fx = new BattleFx({ events: { once() {} }, textures: { exists: () => false } } as unknown as Phaser.Scene, skills)
  const world = { mapId: 'field', player: { x: 1, y: 0 }, monsters: [{ id: 1, x: 2, y: 0 }], companions: [] } as unknown as Snapshot
  const attack = { type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 7 } as const
  const hits = [0, 1, 2].map(() => ({ ...attack, skillId: 'triple-edge' }))
  fx.begin([{ type: 'skill-used', skillId: 'triple-edge', name: '三連刃' }, ...hits, attack], world, 0, 160)
  expect(hits.map(hit => fx.stroke(hit)?.blade)).toEqual(['cut', 'reverse', 'pierce'])
  expect(hits.map(hit => fx.impactDelay(hit))).toEqual([160, { ms: 265 }, { ms: 370 }])
  expect(fx.stroke(attack)!.wait).toBeGreaterThanOrEqual(370)
  for (const hit of hits) fx.after(fx.impactDelay(hit), () => {}, { player: true, hit: { id: 1, damage: 7 } })
  for (const [t, total] of [[159, 21], [160, 14], [265, 7], [370, 0]]) {
    fx.begin([], world, t)
    expect(fx.pendingDamage(1).total).toBe(total)
  }
})

it('步影到位後，殘影橫跨起訖點並朝向角色，沒有另一枚飛行物', () => {
  const scene = { events: { once() {} } } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const play = vi.spyOn(fx, 'play').mockImplementation(() => {})
  const world = { mapId: 'field', player: { x: 5, y: 0 }, monsters: [], companions: [] } as unknown as Snapshot
  fx.begin([
    { type: 'skill-used', skillId: 'phantom-step', name: '步影' },
    { type: 'dashed', from: { x: 1, y: 0 }, to: { x: 5, y: 0 } },
  ], world, 0)
  const [key, center, width, , options] = play.mock.calls[0]
  expect(key).toBe('dance/step')
  expect(center).toEqual({ x: 96, y: 27 })
  expect(width).toBeCloseTo(Math.hypot(128, 64))
  expect(options?.angle).toBeCloseTo(Math.atan2(64, 128))
  expect(options?.to).toBeUndefined()
})

it('三連刃第一刀落下後覺醒，後續致命刀仍會顯示擊殺與經驗', () => {
  const scene = { events: { once() {} }, textures: { exists: () => false } } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const world = { mapId: 'field', player: { x: 1, y: 0 }, monsters: [], companions: [] } as unknown as Snapshot
  const hits = [1, 2].map(() => ({
    type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 },
    skillId: 'triple-edge', hit: true, damage: 7,
  } as const))
  fx.begin([{ type: 'skill-used', skillId: 'triple-edge', name: '三連刃' }, ...hits], world, 0, 160)
  for (const hit of hits) fx.after(fx.impactDelay(hit), () => {}, { player: true, hit: { id: 1, damage: 7 } })
  const shown: string[] = []
  fx.present([{ type: 'killed', monsterId: 1 }, { type: 'exp-gained', amount: 10 }], () => 12, e => shown.push(e.type))
  fx.begin([], world, 160)
  fx.begin([{ type: 'form-changed', formId: 'ember-dance', name: '舞燼形' }], world, 240)
  expect(shown).toEqual([])
  fx.begin([], world, 265)
  expect(shown).toEqual(['killed', 'exp-gained'])
})

it('裂風翼龍朝原預警中心吐息，玩家已離開仍看得到氣流且不炸出火花', () => {
  const fx = new BattleFx({ events: { once() {} } } as unknown as Phaser.Scene, skills)
  const play = vi.spyOn(fx, 'play').mockImplementation(() => {})
  const field = { mapId: 'canyon', player: { x: 7, y: 5 }, companions: [],
    monsters: [{ id: 7, kind: 'rift-drake', x: 4, y: 4 }] } as unknown as Snapshot
  fx.begin([{ type: 'monster-spell', monsterId: 7, name: '裂風吐息', center: { x: 1, y: 4 }, targets: [] }], field, 0)
  expect(play).toHaveBeenCalledWith('rift-breath', { x: -51, y: 87.5 }, expect.any(Number), expect.any(Number),
    expect.objectContaining({ to: { x: -96, y: 72 } }))
  expect(play).toHaveBeenCalledTimes(1)
})

it('地獄犬朝已鎖定的火道噴火，落空仍逐格留下餘燼，空火道不越牆', () => {
  const fx = new BattleFx({ events: { once() {} } } as unknown as Phaser.Scene, skills)
  const play = vi.spyOn(fx, 'play').mockImplementation(() => {})
  const center = { x: 4, y: 4 }
  const field = { mapId: 'dungeon', player: { x: 6, y: 5 }, companions: [],
    monsters: [{ id: 7, kind: 'hellhound', ...center }] } as unknown as Snapshot
  const breath = { type: 'monster-spell', monsterId: 7, name: '獄火吐息', center, targets: [],
    tiles: [{ x: 5, y: 4 }, { x: 6, y: 4 }] } as const
  fx.begin([breath], field, 0)
  expect(play.mock.calls.map(([key]) => key)).toEqual(['hellfire', 'illustrations/effects/enemy-fire', 'illustrations/effects/enemy-fire'])
  expect(play.mock.calls[0][1].x).toBeGreaterThan(0)
  expect(play.mock.calls[1][1].x).toBe(32)
  expect(play.mock.calls[2][1].x).toBe(64)
  expect(play.mock.calls[2][4]?.delay).toBeGreaterThan(play.mock.calls[1][4]?.delay as number)
  play.mockClear()
  fx.begin([{ ...breath, tiles: [] }], field, 1000)
  expect(play).not.toHaveBeenCalled()
})

it.each([false, true])('獄火首格與末格的受擊和音效跟落點同幀，減少動態 %s', reduced => {
  const motionSetting = vi.spyOn(motion, 'reducedFieldMotion').mockReturnValue(reduced)
  try {
    let clock = 0
    const contacts: [string, number][] = []
    const fx = new BattleFx({ events: { once() {} } } as unknown as Phaser.Scene, skills, undefined,
      event => { if (event.type === 'attack') contacts.push([event.target.kind, clock]) })
    const play = vi.spyOn(fx, 'play').mockImplementation(() => {})
    const center = { x: 4, y: 4 }
    const field = { mapId: 'dungeon', player: { x: 5, y: 4 }, companions: [{ id: 1, x: 8, y: 4 }],
      monsters: [{ id: 7, kind: 'hellhound', ...center }] } as unknown as Snapshot
    const tiles = [5, 6, 7, 8].map(x => ({ x, y: 4 }))
    const hit = { type: 'attack', attacker: { kind: 'monster', id: 7 }, hit: true, damage: 30, magic: true } as const
    const first = { ...hit, target: { kind: 'player' }, lineHit: { step: 1, length: 4 } } as const
    const last = { ...hit, target: { kind: 'companion', id: 1 }, lineHit: { step: 4, length: 4 } } as const
    fx.begin([{ type: 'monster-spell', monsterId: 7, name: '獄火吐息', center, targets: [first, last], tiles }, first, last], field, 0)
    const sparks = play.mock.calls.filter(([key]) => key === 'illustrations/effects/enemy-fire')
    const delays = [fx.impactDelay(first), fx.impactDelay(last)]
    for (clock = 10; clock <= 350; clock += 10) fx.begin([], field, clock)
    expect(contacts).toEqual([['player', reduced ? 340 : 200], ['companion', 340]])
    expect(delays).toEqual([sparks[0][4]?.delay, sparks[3][4]?.delay])
  } finally {
    motionSetting.mockRestore()
  }
})

it('敵人熔火彈和驚雷會朝原本預警格釋放各自的飛行與落點效果', () => {
  const fx = new BattleFx({ events: { once() {} } } as unknown as Phaser.Scene, skills)
  const play = vi.spyOn(fx, 'play').mockImplementation(() => {})
  for (const [kind, name, flight] of [['magma-imp', '熔火彈', 'fireball'], ['storm-manta', '驚雷', 'thunder']]) {
    const field = { mapId: 'test', player: { x: 6, y: 5 }, companions: [],
      monsters: [{ id: 7, kind, x: 4, y: 4 }] } as unknown as Snapshot
    fx.begin([{ type: 'monster-spell', monsterId: 7, name, center: { x: 6, y: 4 }, targets: [] }], field, 0)
    expect(play.mock.calls[0][4]).toMatchObject({ spell: flight, to: { x: 64 } })
    expect(play.mock.calls[1][1].x).toBe(64)
    expect(play.mock.calls[1][4]?.delay).toBe(335)
    play.mockClear()
  }
})

it('減少動態保留獄火落點，沒有噴流或逐格閃爍', () => {
  vi.spyOn(motion, 'reducedFieldMotion').mockReturnValue(true)
  try {
    const fx = new BattleFx({ events: { once() {} } } as unknown as Phaser.Scene, skills)
    const play = vi.spyOn(fx, 'play').mockImplementation(() => {})
    const center = { x: 1, y: 2 }
    const field = { mapId: 'dungeon', player: { x: 2, y: 2 }, companions: [],
      monsters: [{ id: 1, kind: 'hellhound', ...center }] } as unknown as Snapshot
    fx.begin([{ type: 'monster-spell', monsterId: 1, name: '獄火吐息', center, targets: [],
      tiles: [{ x: 2, y: 2 }, { x: 3, y: 2 }] }], field, 0)
    expect(play.mock.calls.map(([key]) => key)).toEqual(['illustrations/effects/enemy-fire', 'illustrations/effects/enemy-fire'])
    expect(play.mock.calls.map(call => call[4]?.delay)).toEqual([335, 335])
  } finally {
    vi.restoreAllMocks()
  }
})

it('噴流在追擊時跟著地獄犬嘴尖，末端留在最後一格，收嘴後立刻消失', () => {
  const jets: Array<{x: number; y: number; width: number; scale: number; rotation: number; alpha: number}> = []
  const scene = {
    events: { once() {} }, textures: { exists: () => true }, tweens: { add() {} },
    add: { image: (x: number, y: number, key: string) => {
      const img = {
        x, y, width: 192, scale: 1, rotation: 0, alpha: 1,
        setDepth() { return this }, setOrigin() { return this }, setTexture() { return this }, destroy() {},
        setRotation(angle: number) { this.rotation = angle; return this },
        setAlpha(alpha: number) { this.alpha = alpha; return this },
        setPosition(x: number, y: number) { this.x = x; this.y = y; return this },
        setScale(scale: number) { this.scale = scale; return this },
      }
      if (key.startsWith('spell-hellfire')) jets.push(img)
      return img
    } },
  } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const field = (x: number) => ({ mapId: 'dungeon', player: { x: 7, y: 5 }, companions: [],
    monsters: [{ id: 7, kind: 'hellhound', x, y: 4 }] }) as unknown as Snapshot
  fx.begin([{ type: 'monster-spell', monsterId: 7, name: '獄火吐息', center: { x: 4, y: 4 }, targets: [],
    tiles: [5, 6, 7, 8].map(x => ({ x, y: 4 })) }], field(4), 0)
  expect(jets).toHaveLength(1)
  expect(jets[0].alpha).toBe(0)
  fx.begin([], field(4.25), 150)
  const first = jets[0].x
  fx.begin([], field(4.75), 300)
  const jet = jets[0]
  expect(jet.x - first).toBeCloseTo(16)
  expect(jet.x + Math.cos(jet.rotation) * jet.width * jet.scale * .89).toBeCloseTo(128)
  expect(jet.y + Math.sin(jet.rotation) * jet.width * jet.scale * .89).toBeCloseTo(183)
  fx.begin([], field(5), 360)
  expect(fx.report().active).not.toContain('hellfire')
})

it('揮刀聲比接觸早 115ms，揮空也響，同刀多目標合併，不同攻擊者與連擊分開', () => {
  const scene = { events: { once() {} }, textures: { exists: () => false } } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const world = { mapId: 'field', player: { x: 0, y: 0 }, monsters: [], companions: [] } as unknown as Snapshot
  const heard: number[] = []
  const miss = { type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: false, damage: 0 } as const
  const schedule = (event: Extract<GameEvent, { type: 'attack' }>, id: number) =>
    fx.meleeSwing(event, fx.impactDelay(event), () => heard.push(id))
  const cuts = [1, 2, 3].map(() => ({
    type: 'attack', skillId: 'triple-edge', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 1,
  } as const))
  fx.begin([{ type: 'skill-used', skillId: 'triple-edge', name: '三連刃' }, ...cuts], world, 0, 320)
  schedule(miss, 1)
  schedule({ ...miss, target: { kind: 'companion', id: 4 } }, 4)
  schedule({ ...miss, attacker: { kind: 'monster', id: 2 } }, 2)
  cuts.forEach((cut, index) => schedule(cut, 10 + index))
  fx.begin([], world, 44)
  expect(heard).toEqual([])
  fx.begin([], world, 45)
  expect(heard).toEqual([1, 2])
  fx.begin([], world, 204)
  expect(heard).toEqual([1, 2])
  fx.begin([], world, 205)
  expect(heard).toEqual([1, 2, 10])
  fx.begin([], world, 310)
  expect(heard).toEqual([1, 2, 10, 11])
  fx.begin([], world, 415)
  expect(heard).toEqual([1, 2, 10, 11, 12])
})

it('投射物與直線吐息不揮刀，換圖清空前一張圖的揮刀排程', () => {
  const scene = { events: { once() {} } } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const field = { mapId: 'field' } as Snapshot
  const attack = { type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: true, damage: 2 } as const
  const play = vi.fn()
  fx.begin([], field, 0)
  fx.meleeSwing({ ...attack, ranged: true }, 210, play)
  fx.meleeSwing({ ...attack, magic: true }, 220, play)
  fx.meleeSwing({ ...attack, lineHit: { step: 1, length: 3 } }, 230, play)
  fx.begin([], field, 300)
  expect(play).not.toHaveBeenCalled()
  fx.meleeSwing(attack, 160, play)
  fx.begin([], { mapId: 'town' } as Snapshot, 400)
  expect(play).not.toHaveBeenCalled()
  fx.meleeSwing(attack, 160, play)
  fx.begin([], field, 500)
  expect(play).not.toHaveBeenCalled()
  fx.meleeSwing(attack, 160, play)
  fx.begin([], field, 550)
  expect(play).toHaveBeenCalledTimes(1)
})

it('致命反擊只取消被擊倒者待播的揮刀聲，保留其他攻擊者與原落點', () => {
  const scene = { events: { once() {} }, textures: { exists: () => false } } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const field = { mapId: 'field', monsters: [], player: { x: 2, y: 3 } } as unknown as Snapshot
  const attack = (id: number) => ({
    type: 'attack', attacker: { kind: 'monster', id }, target: { kind: 'player' }, hit: false, damage: 0,
  } as const)
  const events: GameEvent[] = [
    attack(2), attack(1), { type: 'counter-struck', monsterId: 1, damage: 10 }, { type: 'killed', monsterId: 1 },
  ]
  const swings: number[] = [], contacts: number[] = []
  fx.begin(events, field, 0)
  fx.present(events, () => 10, event => {
    if (event.type !== 'attack' || event.attacker.kind !== 'monster') return
    const id = event.attacker.id
    const impact = fx.impactDelay(event)
    fx.meleeSwing(event, impact, () => swings.push(id))
    fx.after(impact, () => contacts.push(id), { player: false })
  })
  fx.begin([], field, 45)
  expect(swings).toEqual([2])
  fx.begin([], field, 160)
  expect(contacts).toEqual([2, 1])
})

it('長幀跨過破風起點只播放剩餘片段，已到落點則只保留接觸', () => {
  const scene = { events: { once() {} } } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const field = { mapId: 'field' } as Snapshot
  const swing = vi.fn(), contact = vi.fn()
  const attack = { type: 'attack', attacker: { kind: 'monster', id: 1 }, target: { kind: 'player' }, hit: false, damage: 0 } as const
  const queue = () => {
    const impact = fx.impactDelay(attack)
    fx.meleeSwing(attack, impact, swing)
    fx.after(impact, contact, { player: false })
  }
  fx.begin([], field, 0)
  queue()
  fx.begin([], field, 40)
  expect(swing).not.toHaveBeenCalled()
  fx.begin([], field, 140)
  expect(swing).toHaveBeenCalledWith(95)
  expect(contact).not.toHaveBeenCalled()
  fx.begin([], field, 160)
  expect(contact).toHaveBeenCalledTimes(1)
  queue()
  fx.begin([], field, 320)
  expect(swing).toHaveBeenCalledTimes(1)
  expect(contact).toHaveBeenCalledTimes(2)
  queue()
  fx.begin([], field, 365)
  expect(swing).toHaveBeenLastCalledWith(0)
})

it.each(['近戰', '弓箭'])('破風聲到期當幀中毒身亡就取消，等候玩家致命%s的另一隻仍揮刀', kind => {
  const scene = { events: { once() {} } } as unknown as Phaser.Scene
  const fx = new BattleFx(scene, skills)
  const field = { mapId: 'field', monsters: [], player: { x: 2, y: 3 } } as unknown as Snapshot
  const heard: number[] = [], died: number[] = []
  fx.begin([], field, 0)
  for (const id of [1, 2]) {
    fx.meleeSwing({ type: 'attack', attacker: { kind: 'monster', id }, target: { kind: 'player' }, hit: false, damage: 0 },
      160, () => heard.push(id))
  }
  const events: GameEvent[] = [
    { type: 'killed', monsterId: 1 },
    { type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 2 }, hit: true, damage: 10, ranged: kind === '弓箭' ? true : undefined },
    { type: 'killed', monsterId: 2 },
  ]
  fx.begin(events, field, 60)
  fx.present(events, () => 10, event => {
    if (event.type === 'killed') died.push(event.monsterId)
    if (event.type === 'attack') fx.after(fx.impactDelay(event), () => {}, { player: true, hit: { id: 2, damage: 10 } })
  })
  expect(died).toEqual([1])
  expect(heard).toEqual([2])
  const arrival = 60 + (kind === '弓箭' ? releaseMs + flightMs : contactMs)
  if (kind === '弓箭') fx.begin([], field, 60 + releaseMs)
  fx.begin([], field, arrival - 1)
  expect(died).toEqual([1])
  fx.begin([], field, arrival)
  expect(died).toEqual([1, 2])
  expect(heard).toEqual([2])
})

it('命中抵達時標出哪一下是致命一擊', () => {
  const scene = { events: { once() {} }, textures: { exists: () => false } } as unknown as Phaser.Scene
  const hits: [number, boolean][] = []
  const fx = new BattleFx(scene, skills, undefined, (event, lethal) => {
    if (event.type === 'attack' && event.target.kind === 'monster') hits.push([event.target.id, lethal])
  })
  const world = { mapId: 'field', player: { x: 0, y: 0 }, monsters: [{ id: 1, x: 1, y: 1 }, { id: 2, x: 1, y: 0 }], companions: [] } as unknown as Snapshot
  const attack = (id: number): Extract<GameEvent, { type: 'attack' }> => ({
    type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id }, hit: true, damage: 20,
  })
  const frame = (events: readonly Extract<GameEvent, { type: 'attack' | 'killed' }>[], now: number) => {
    fx.begin(events, world, now)
    fx.present(events, () => 20, event => {
      if (event.type === 'attack') fx.after(fx.impactDelay(event), () => {}, { player: true, hit: { id: 1, damage: event.damage } })
    })
  }
  frame([attack(2)], 0)
  frame([], 400)
  frame([attack(1), { type: 'killed', monsterId: 1 }], 500)
  frame([], 900)
  expect(hits).toEqual([[2, false], [1, true]])
})
