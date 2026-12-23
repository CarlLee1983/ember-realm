import { expect, test, vi } from 'vitest'
import type Phaser from 'phaser'
import type { GameEvent } from '../core/events'
import type { Snapshot } from '../core/game'
import { testSkills } from '../core/test-support'
import { skills } from '../data/skills'
import { BattleFx } from './battle-fx'
import { meleeFx, showHit } from './melee-fx'
import { arrowFlightMs, bowString, flyProjectile, flightMs } from './projectile'
import * as motion from './field-motion'

test('the arrow leaves the raised hand on the target side without crossing a close target', () => {
  const chest = { x: 50, y: 50 }
  expect(bowString(chest, { x: -46, y: 50 })).toEqual({ x: 36, y: 37 })
  expect(bowString(chest, { x: 146, y: 50 })).toEqual({ x: 64, y: 37 })
  expect(bowString(chest, { x: 50, y: -14 })).toEqual({ x: 50, y: 37 })
  expect(bowString(chest, { x: 40, y: 50 }).x).toBeGreaterThan(40)
})

test('only the player bow shifts the launch point, preserving target, travel and hit time', () => {
  const from = { x: 0, y: 50 }, to = { x: 96, y: 50 }
  for (const [kind, player] of [['arrow', true], ['spell', true], ['arrow', false]] as const) {
    const calls: unknown[][] = []
    const fx = { play: (...args: unknown[]) => calls.push(args) } as unknown as BattleFx
    flyProjectile(fx, from, to, kind, true, 145, player)
    const origin = player && kind === 'arrow' ? { x: 14, y: 37 } : from
    expect(calls[0][1]).toEqual(origin)
    expect(calls[0][2]).toBe(kind === 'arrow' ? 68 : 36)
    expect(calls[0][3]).toBe(190)
    const angle = kind === 'spell' ? Math.atan2(39, 44) : player ? Math.atan2(13, 82) : 0
    expect(calls[0][4]).toMatchObject({ angle })
    expect(calls[0][4]).toMatchObject({ to, delay: 145, player })
    expect(calls[1][1]).toEqual(to)
    expect(calls[1][4]).toMatchObject({ delay: 145 + flightMs })
  }
})

function simulation(fallback?: (id: number) => { x: number; y: number } | undefined, receiveImpact?: (event: GameEvent) => void, definitions = skills) {
  const drawn: { key: string; x: number; y: number; alpha: number }[] = []
  const tween = vi.fn()
  const scene = {
    events: { once() {} }, textures: { exists: () => true }, tweens: { add: tween, killTweensOf() {} },
    add: {
      image(x: number, y: number, key: string) {
        const sprite = {
          destroy() { this.alpha = 0 },
          key, x, y, width: 64, alpha: 0, rotation: 0, displayWidth: 0, texture: { key },
          setPosition(x: number, y: number) { this.x = x; this.y = y; return this },
          setAlpha(value: number) { this.alpha = value; return this },
          setScale(scale: number) { this.displayWidth = this.width * scale; return this },
          setDepth() { return this },
          setTexture(key: string) { this.key = key; return this },
          setRotation(angle: number) { this.rotation = angle; return this },
        }
        drawn.push(sprite)
        return sprite
      },
    },
  } as unknown as Phaser.Scene
  return { fx: new BattleFx(scene, definitions, fallback, receiveImpact), drawn, tween }
}

test.each(['steel', 'knell'] as const)('近戰命中怪物只畫 %s 刀弧', style => {
  const { fx } = simulation()
  meleeFx(fx, { x: 0, y: 0 }, { x: 32, y: 0 }, style)
  expect(fx.report().visible).toEqual(['illustrations/effects/slash-' + style])
})

test.each(['player', 'companion'] as const)('怪物命中 %s 才顯示受擊火花，同伴反擊不顯示', kind => {
  const target = kind === 'player' ? { kind } as const : { kind, id: 2 } as const
  const attacker = { kind: 'monster', id: 1 } as const
  const attack = { type: 'attack', attacker, target, hit: true, damage: 10 } as const
  expect(showHit(attack)).toBe(true)
  expect(showHit({ ...attack, hit: false })).toBe(false)
  expect(showHit({ ...attack, attacker: target, target: attacker })).toBe(false)
})

test('滯燼箭從當前手部出發，朝向跟著移動的怪物', () => {
  const { fx, drawn } = simulation()
  const world = (x: number, y: number) => ({
    mapId: 'field', player: { x, y, target: 1 }, monsters: [{ id: 1, x: y, y: x }], companions: [],
  }) as unknown as Snapshot
  fx.begin([{ type: 'skill-used', skillId: 'cinder-arrow', name: '滯燼箭' }], world(1, 2), 0)
  expect(fx.report().visible).toEqual([])
  fx.begin([], world(3, 2), 145)
  expect(drawn[0]).toMatchObject({ x: 18, y: 46, alpha: 1 })
  expect(drawn[0]).toMatchObject({ key: 'flight-arrow-cinder', rotation: Math.atan2(13, -50), displayWidth: 68 })
  expect(fx.report().visible).toEqual(['illustrations/casts/cinder-arrow'])
})

test('拉弓途中移動與換邊時，箭由放弦當幀的手飛向目標，飛行後不跟著射手', () => {
  const { fx, drawn } = simulation()
  const world = { mapId: 'field' } as Snapshot
  let from = { x: 0, y: 80 }, to = { x: 96, y: 50 }
  fx.begin([], world, 0)
  flyProjectile(fx, () => from, () => to, 'arrow', true, 145, true)
  expect(fx.report().active).toContain('illustrations/effects/arrow')
  expect(fx.report().visible).toEqual([])
  from = { x: 54, y: 60 }
  to = { x: 15, y: 35 }
  fx.begin([], world, 145)
  expect(drawn[0]).toMatchObject({ x: 40, y: 47, alpha: 1 })
  expect(drawn[0]).toMatchObject({ key: 'flight-arrow', rotation: Math.atan2(-12, -25), displayWidth: 68 })
  expect(fx.report().visible).toEqual(['illustrations/effects/arrow'])
  from = { x: 30, y: 30 }
  fx.begin([], world, 335)
  expect(drawn[0]).toMatchObject({ x: 40, y: 47 })
  expect(drawn[1]).toMatchObject({ x: 15, y: 35, alpha: 1 })
})

test.each([true, false])('穿透射擊只放一箭，先接觸近敵，再抵達遠敵（近敵命中 %s）', hit => {
  const { fx, drawn } = simulation()
  const world = {
    mapId: 'field', player: { x: 0, y: 0, target: 1 }, companions: [],
    monsters: [{ id: 1, x: 1, y: 1 }, { id: 2, x: 3, y: 3 }],
  } as unknown as Snapshot
  const cast = { type: 'skill-used', skillId: 'pierce-shot', name: '穿透射擊' } as const
  const shot = (id: number, hit: boolean) => ({
    type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id },
    skillId: cast.skillId, ranged: true, hit, damage: hit ? 10 : 0,
  } as const)
  const near = shot(1, hit), far = shot(2, true)
  fx.begin([cast, far, near], world, 0)
  // 出弦高度 -13，近敵 32，遠敵 96。近敵在飛行全程的 45/109。
  const arrivals = [fx.stroke(near)!.pierceImpact!, fx.stroke(far)!.pierceImpact!]
  expect(fx.stroke(cast)?.aim?.()).toEqual({ x: 0, y: 96 })
  fx.begin([], world, 145)
  expect(arrivals.map(time => time.ms)).toEqual([170, 205])
  expect(fx.report().visible).toEqual(['illustrations/effects/arrow'])
  const marks = () => drawn.filter(s => s.alpha && s.key === 'illustrations/casts/pierce-shot').map(s => s.y)
  fx.begin([], world, 169)
  expect(marks()).toEqual([])
  fx.begin([], world, 170)
  expect(marks()).toEqual([12])
  expect(fx.report().visible.filter(k => k === 'illustrations/casts/pierce-shot')).toHaveLength(1)
  fx.begin([], world, 205)
  expect(marks()).toEqual([12, 76])
  expect(fx.report().visible.filter(k => k === 'illustrations/casts/pierce-shot')).toHaveLength(2)
})

test('穿透目標已從前後兩幀移除時，缺少座標的事件仍共用放弦，不再額外拉弓', () => {
  const contacts: GameEvent[] = []
  const { fx } = simulation(undefined, event => contacts.push(event))
  const world = {
    mapId: 'field', player: { x: 0, y: 0, target: 1 }, companions: [],
    monsters: [{ id: 2, x: 3, y: 3 }],
  } as unknown as Snapshot
  const cast = { type: 'skill-used', skillId: 'pierce-shot', name: '穿透射擊' } as const
  const first = {
    type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 },
    skillId: cast.skillId, ranged: true, hit: true, damage: 10,
  } as const
  const second = { ...first, target: { kind: 'monster', id: 2 } } as const
  fx.begin([cast, first, second], world, 0)
  expect(fx.stroke(first)).toMatchObject({ wait: 0, pierceImpact: { ms: 335 } })
  expect(fx.stroke(second)).toMatchObject({ wait: 0, pierceImpact: { ms: 335 } })
  expect(fx.report().active.filter(key => key === 'illustrations/effects/arrow')).toHaveLength(1)
  fx.begin([], world, 144)
  fx.begin([], world, 244)
  fx.begin([{ type: 'form-changed', formId: null, name: null }], world, 300)
  fx.begin([], world, 303)
  expect(contacts).toEqual([])
  fx.begin([], world, 304)
  expect(contacts).toEqual([first, second])
})

test.each([false, true])('穿透箭按放弦時的距離同步技能特效、接觸和死亡（近敵由出生點補位 %s）', missing => {
  const { fx, drawn } = simulation(id => id === 1 ? { x: 1, y: 1 } : undefined)
  const world = (far: number) => ({
    mapId: 'field', player: { x: 0, y: 0, target: 1 }, companions: [],
    monsters: [...(missing ? [] : [{ id: 1, x: 1, y: 1 }]), { id: 2, x: far, y: far }],
  }) as unknown as Snapshot
  const cast = { type: 'skill-used', skillId: 'pierce-shot', name: '穿透射擊' } as const
  const shot = (id: number) => ({
    type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id },
    skillId: cast.skillId, ranged: true, hit: true, damage: 10,
  } as const)
  const events = [
    cast, shot(1), { type: 'killed', monsterId: 1 }, { type: 'exp-gained', amount: 7 },
    { type: 'loot-bagged', x: 1, y: 1, loot: { kind: 'gold', amount: 5 } }, shot(2),
  ] as const
  fx.begin(events, world(3), 0)
  const aim = fx.stroke(cast)!.aim!
  const contacts: (number | string)[] = []
  fx.present(events, () => missing ? undefined : 10, event => {
    if (event.type === 'attack' && event.target.kind === 'monster') {
      const id = event.target.id
      fx.after(fx.stroke(event)!.pierceImpact!, () => contacts.push(id), { player: true, hit: { id, damage: 10 } })
    } else if (event.type !== 'skill-used') contacts.push(event.type)
  })
  fx.begin([], world(2), 145)
  expect(fx.report().visible).toEqual(['illustrations/effects/arrow'])
  // 離弦後遠敵再移動，箭道仍固定在放弦那幀。飛行 60 毫秒，145 + round(60 * 45/77) = 180。
  const marks = () => drawn.filter(s => s.alpha && s.key === 'illustrations/casts/pierce-shot').map(s => s.y)
  fx.begin([], world(4), 179)
  aim()
  expect(contacts).toEqual([])
  expect(marks()).toEqual([])
  expect(fx.pendingDamage(1)).toMatchObject({ total: 10, dying: true })
  fx.begin([], world(4), 180)
  expect(contacts).toEqual([1, 'killed', 'exp-gained', 'loot-bagged'])
  expect(marks()).toEqual([12])
  fx.begin([], world(4), 205)
  expect(contacts).toEqual([1, 'killed', 'exp-gained', 'loot-bagged', 2])
  expect(marks()).toEqual([12, 44])
  expect(fx.report().recent.filter(key => key === 'illustrations/effects/arrow')).toHaveLength(1)
})

test('單一穿透目標離弦後移動，技能特效仍在放弦位置', () => {
  const { fx, drawn } = simulation()
  const world = (distance: number) => ({
    mapId: 'field', player: { x: 0, y: 0, target: 1 }, companions: [],
    monsters: [{ id: 1, x: distance, y: distance }],
  }) as unknown as Snapshot
  const cast = { type: 'skill-used', skillId: 'pierce-shot', name: '穿透射擊' } as const
  const shot = {
    type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 },
    skillId: cast.skillId, ranged: true, hit: true, damage: 10,
  } as const
  fx.begin([cast, shot], world(3), 0)
  fx.begin([], world(2), 145)
  fx.begin([], world(4), 335)
  expect(drawn.find(s => s.key === 'illustrations/casts/pierce-shot')).toMatchObject({ y: 44, alpha: 0.82 })
  expect(fx.report().recent).not.toContain('illustrations/effects/hit')
  expect(fx.report().recent.filter(key => key === 'illustrations/effects/arrow')).toHaveLength(1)
})

test('沒有視圖時，其他怪物死亡與普通近戰不借用穿透箭的結算時間', () => {
  const { fx } = simulation(() => ({ x: 2, y: 2 }))
  const world = { mapId: 'field', player: { x: 0, y: 0 }, monsters: [], companions: [] } as unknown as Snapshot
  const cast = { type: 'skill-used', skillId: 'pierce-shot', name: '穿透射擊' } as const
  const melee = {
    type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 10,
  } as const
  const events = [
    cast, { ...melee, ranged: true, skillId: cast.skillId }, { type: 'killed', monsterId: 2 },
    melee, { type: 'killed', monsterId: 1 },
  ] as const
  fx.begin(events, world, 0)
  const shown: number[] = []
  fx.present(events, () => undefined, event => {
    if (event.type === 'attack') {
      fx.after(fx.stroke(event)?.pierceImpact ?? 405, () => {}, { player: true, hit: { id: 1, damage: 10 } })
    }
    if (event.type === 'killed') shown.push(event.monsterId)
  })
  expect(shown).toEqual([2, 1])
})

test.each(['arrow', 'spell'] as const)('%s 放出後變身保留在途命中與獎勵，長幀從實際放出時起算飛行', kind => {
  const check = (release: number, transform: boolean) => {
    const shown: string[] = []
    const { fx } = simulation(undefined, () => shown.push('impact'))
    const world = { mapId: 'field', monsters: [], player: { x: 1, y: 2 } } as unknown as Snapshot
    const events = [
      { type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 },
        hit: true, damage: 10, ...(kind === 'arrow' ? { ranged: true as const } : { magic: true as const }) },
      { type: 'killed', monsterId: 1 }, { type: 'exp-gained', amount: 7 },
      { type: 'loot-bagged', x: 1, y: 1, loot: { kind: 'gold', amount: 5 } },
    ] as const
    fx.begin(events, world, 0)
    fx.present(events, () => 10, event => {
      if (event.type !== 'attack') return shown.push(event.type)
      const impact = fx.impactDelay(event)
      flyProjectile(fx, world.player, { x: 80, y: 40 }, kind, showHit(event), fx.releaseDelay(event), true, impact)
      fx.after(impact, () => shown.push('audio'), { player: true, hit: { id: 1, damage: 10 } })
    })
    fx.begin([], world, 144)
    fx.begin([], world, release)
    if (transform) fx.begin([{ type: 'form-changed', formId: 'knell-knight', name: '喪鐘騎士' }], world, 300)
    else fx.begin([], world, 335)
    const projectile = 'illustrations/effects/' + (kind === 'arrow' ? 'arrow' : 'bolt')
    expect.soft(shown).toEqual([])
    expect.soft(fx.report().visible).toContain(projectile)
    expect.soft(fx.report().visible).not.toContain('illustrations/effects/hit')
    expect.soft(fx.pendingDamage(1)).toMatchObject({ total: 10, dying: true })
    fx.begin([], world, release + 189)
    expect.soft(shown).toEqual([])
    fx.begin([], world, release + 190)
    expect.soft(fx.report().visible).not.toContain('illustrations/effects/hit')
    expect.soft(shown).toEqual(['impact', 'audio', 'killed', 'exp-gained', 'loot-bagged'])
    expect.soft(fx.pendingDamage(1)).toMatchObject({ total: 0, dying: false })
  }
  check(145, true)
  check(244, false)
})

test('三連射逐箭計算實際放弦時間，變身只取消尚未放出的箭，換圖連在途箭都取消', () => {
  const world = { mapId: 'field', monsters: [{ id: 1, x: 10, y: 2 }], player: { x: 1, y: 2 }, companions: [] } as unknown as Snapshot
  const cast = { type: 'skill-used', skillId: 'multishot', name: '多重射擊' } as const
  const shot = (damage: number) => ({
    type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 },
    skillId: cast.skillId, ranged: true, hit: true, damage,
  } as const)
  const shots = [shot(1), shot(2), shot(3)]
  for (const travel of [false, true]) {
    const contacts: GameEvent[] = []
    const { fx } = simulation(undefined, event => contacts.push(event))
    fx.begin([cast, ...shots], world, 0)
    for (const event of shots) {
      flyProjectile(fx, world.player, world.monsters[0], 'arrow', showHit(event), fx.releaseDelay(event), true, fx.impactDelay(event))
    }
    fx.begin([], world, 100)
    fx.begin([], world, 175)
    fx.begin([], world, 210)
    fx.begin([{ type: 'form-changed', formId: 'knell-knight', name: '喪鐘騎士' }], world, 250)
    expect(fx.report().active.filter(key => key.endsWith('/arrow'))).toHaveLength(2)
    const current = travel ? { ...world, mapId: 'cave' } : world
    fx.begin([], current, 300)
    fx.begin([], current, 332)
    expect(contacts).toEqual([])
    fx.begin([], current, 333)
    expect(contacts).toEqual(travel ? [] : [shots[0]])
    fx.begin([], current, 400)
    fx.begin([], current, 500)
    expect(contacts).toEqual(travel ? [] : shots.slice(0, 2))
    expect(fx.report().recent).not.toContain('illustrations/effects/hit')
  }
})

test.each(['firebolt', 'fireball', 'firestorm', 'frostbind', 'lull', 'hush'])('%s 只向指定怪物飛一次，抵達時不加火花或技能圖', skillId => {
  const { fx, drawn } = simulation()
  const world = { mapId: 'field', player: { x: 0, y: 0, target: 1 }, companions: [],
    monsters: [{ id: 1, x: 1, y: 2 }, { id: 2, x: 3, y: 1 }] } as unknown as Snapshot
  const cast = { type: 'skill-used', skillId, name: skillId, monsterId: 2 } as const
  // 群攻的第一筆傷害不一定是準星指定的怪物。狀態被抵抗時則只有施法事件。
  const hits = (skillId === 'firebolt' ? [2] : ['fireball', 'firestorm'].includes(skillId) ? [1, 2] : [])
    .map(id => ({ type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id }, magic: true, hit: true, damage: 7 } as const))
  fx.begin([cast, ...hits], world, 0)
  expect(fx.report().recent).toEqual(['flight/' + skillId])
  expect(fx.report().visible).toEqual([])
  fx.begin([], world, 180)
  expect(fx.report().visible).toEqual(['flight/' + skillId])
  expect(drawn[0]).toMatchObject({ rotation: Math.PI / 4 })
  fx.begin([], world, 370)
  expect(drawn).toHaveLength(1)
  expect(fx.report().recent).toEqual(['flight/' + skillId])
})

test('冰封的染色和訊息與冰晶同時抵達，保留其他狀態', () => {
  const { fx } = simulation()
  const world = { mapId: 'field', player: { x: 0, y: 0 }, companions: [],
    monsters: [{ id: 2, x: 3, y: 1, statuses: [{ kind: 'brand' }, { kind: 'freeze' }] }] } as unknown as Snapshot
  const events: GameEvent[] = [
    { type: 'skill-used', skillId: 'frostbind', name: '冰封', monsterId: 2 },
    { type: 'status-applied', target: { kind: 'monster', id: 2 }, status: 'freeze', durationMs: 5000 },
  ]
  const shown: string[] = []
  fx.begin(events, world, 0)
  fx.present(events, () => 100, e => shown.push(e.type))
  fx.begin([], world, 185)
  fx.begin([], world, 374)
  expect(shown).toEqual(['skill-used'])
  expect(fx.visibleMonsters(world.monsters)[0].statuses).toEqual([{ kind: 'brand' }])
  fx.begin([], world, 375)
  expect(shown).toEqual(['skill-used', 'status-applied'])
  expect(fx.visibleMonsters(world.monsters)).toEqual(world.monsters)
})

test('以重擊結算的指定法術也要等彈體抵達才呈現受擊', () => {
  const hits: GameEvent[] = []
  const { fx } = simulation(undefined, e => hits.push(e), testSkills)
  const world = { mapId: 'field', player: { x: 0, y: 0 }, companions: [], monsters: [{ id: 1, x: 1, y: 0 }] } as unknown as Snapshot
  const hit: GameEvent = { type: 'attack', skillId: 'bolt', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, hit: true, damage: 7 }
  fx.begin([{ type: 'skill-used', skillId: 'bolt', name: '火矢', monsterId: 1 }, hit], world, 0)
  fx.begin([], world, 145)
  expect(hits).toEqual([])
  fx.begin([], world, 335)
  expect(hits).toEqual([hit])
})

test('玩家的箭等速飛行，貼身仍看得見，最遠有上限', () => {
  const at = { x: 0, y: 0 }
  expect(arrowFlightMs(at, { x: 30, y: 40 })).toBe(60)
  expect(arrowFlightMs(at, { x: 180, y: 240 })).toBe(150)
  expect(arrowFlightMs(at, { x: 512, y: 0 })).toBe(220)
})

const duel = (x: number) => ({
  mapId: 'field', player: { x: 0, y: 0 }, companions: [], monsters: [{ id: 1, x, y: 0 }],
}) as unknown as Snapshot
const plainShot = {
  type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: 1 }, ranged: true, hit: true, damage: 10,
} as const

test('普通射擊依放弦時的距離飛行，箭圖與命中同時抵達', () => {
  const hits: GameEvent[] = []
  const { fx, tween } = simulation(undefined, event => hits.push(event))
  fx.begin([plainShot], duel(8), 0, 320, undefined, 220)
  expect(fx.stroke(plainShot)).toEqual({ wait: 0, contactAt: 220 })
  expect(fx.releaseDelay(plainShot)).toBe(220)
  flyProjectile(fx, { x: 0, y: -21 }, { x: 160, y: 59 }, 'arrow', true, 220, true, fx.impactDelay(plainShot))
  // 拉弓途中目標從 8 格靠近到 5 格，以放弦時的 5 格計算。
  fx.begin([], duel(5), 220)
  expect(tween).toHaveBeenCalledWith(expect.objectContaining({ duration: 87 }))
  fx.begin([], duel(5), 306)
  expect(hits).toEqual([])
  fx.begin([], duel(5), 307)
  expect(hits).toEqual([plainShot])
})

test('箭命中時沿去向迸光，減少動態效果時不迸', () => {
  for (const reduced of [false, true]) {
    const setting = vi.spyOn(motion, 'reducedFieldMotion').mockReturnValue(reduced)
    const { fx, drawn } = simulation()
    fx.begin([], duel(5), 0)
    flyProjectile(fx, { x: 0, y: 50 }, { x: 96, y: 50 }, 'arrow', true, 145, true, 205)
    fx.begin([], duel(5), 145)
    expect(fx.report().visible).toEqual(['illustrations/effects/arrow'])
    fx.begin([], duel(5), 205)
    expect(fx.report().visible.includes('illustrations/effects/arrow-hit')).toBe(!reduced)
    if (!reduced) expect(drawn[1]).toMatchObject({ x: 96, y: 50, rotation: Math.atan2(13, 82) })
    setting.mockRestore()
  }
})

test('尾跡依實際飛行距離伸長，貼身射擊不蓋到射手', () => {
  // 同樣飛到四成：貼身只離手約 13 像素，遠射已離手 80 像素以上。
  for (const [x, key] of [[32, 'flight-arrow'], [214, 'flight-arrow-2']] as const) {
    const { fx, drawn, tween } = simulation()
    fx.begin([], duel(1), 0)
    flyProjectile(fx, { x: 0, y: 0 }, { x, y: 0 }, 'arrow', false, 145, true)
    fx.begin([], duel(1), 145)
    tween.mock.calls[0][0].onUpdate({ progress: .4 })
    expect(drawn[0].key).toBe(key)
  }
})
