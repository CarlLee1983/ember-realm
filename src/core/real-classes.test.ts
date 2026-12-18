import { adventureClasses, withExpeditionGear } from '../adventure'
import { parseMap } from './map'
import { collectUntil, monsterKind, singleMapWorld } from './test-support'
import { describe, expect, it } from 'vitest'
import { classArtId, defaultGender, type Gender } from '../data/appearance'
import { classes } from '../data/classes'
import { enhancementData } from '../data/enhancement'
import { equipmentSlots } from '../data/equipment'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { skills } from '../data/skills'
import { weaponTypes } from '../data/weapons'
import { world } from '../data/world'
import { createGame } from './game'
import { mulberry32 } from './random'
import { parseSave } from './save'

/** 用正式的世界與職業資料建角：每個職業的起始配備、起手技能、快捷欄與衍生數值，加上存檔來回。 */
const newGame = (save?: Parameters<typeof createGame>[0]['save']) => createGame({ world, random: mulberry32(1), monsterKinds, items, skills, classes, weaponTypes, equipmentSlots, enhancement: enhancementData, save })
const create = (classId: string, points: Partial<Record<'str' | 'dex' | 'con' | 'int' | 'spi', number>>, gender?: Gender) => {
  const game = newGame()
  const result = game.dispatch({ type: 'create-character', classId, gender, name: '艾倫', points: { str: 0, dex: 0, con: 0, int: 0, spi: 0, ...points } })
  return { game, result }
}

const classPoints = [['warden', { str: 6, con: 6 }], ['ashhunter', { dex: 6, con: 6 }], ['flamespeaker', { int: 8, spi: 8 }], ['smokewalker', { str: 7, dex: 7 }], ['bladedancer', { str: 7, dex: 7 }], ['lampbearer', { int: 7, spi: 8 }]] as const

describe('用正式資料建角', () => {
  it('守爐衛：徒手、起手技能烈焰重擊與灰燼護體、快捷欄與藥水、衍生數值', () => {
    const { game, result } = create('warden', { str: 4, dex: 2, con: 2, int: 2, spi: 2 })

    expect(result.ok).toBe(true)
    const snapshot = game.snapshot()
    expect(snapshot.character).toMatchObject({ classId: 'warden', className: '守爐衛', attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, hp: 110, mp: 34 })
    expect(snapshot.skills.map(skill => skill.id)).toEqual(['flame-strike', 'ash-ward'])
    expect(snapshot.inventory.equipment.weapon).toEqual([null])
    expect(snapshot.inventory.ammo).toBeNull()
    expect(snapshot.inventory.pack.map(({ item, quantity }) => [item.id, quantity])).toEqual([['hp-potion', 2], ['hearth-cake', 3], ['mp-potion', 1], ['return-scroll', 1], ['ember-waymark', 1]])
  })

  it('獵燼者：穿著灰燼短弓、彈藥欄一百支灰燼箭（不占背包）、起手技能精準射擊與滯燼箭', () => {
    const { game } = create('ashhunter', { str: 2, dex: 4, con: 2, int: 2, spi: 2 })

    const snapshot = game.snapshot()
    expect(snapshot.character).toMatchObject({ classId: 'ashhunter', className: '獵燼者', attributes: { str: 9, dex: 16, con: 10, int: 8, spi: 9 }, hp: 95, mp: 44 })
    expect(snapshot.skills.map(skill => skill.id)).toEqual(['precise-shot', 'cinder-arrow'])
    expect(snapshot.inventory.equipment.weapon.map(item => item?.id)).toEqual(['ash-bow'])
    expect(snapshot.inventory.weaponType).toBe('bow')
    expect(snapshot.inventory.ammo).toMatchObject({ item: { id: 'ash-arrow' }, quantity: 100 })
    expect(snapshot.inventory.pack.map(({ item }) => item.id)).toEqual(['hp-potion', 'hearth-cake', 'mp-potion', 'return-scroll', 'ember-waymark'])
    expect(snapshot.character?.derived).toMatchObject({ rangedDamage: 26, rangedHit: 25 })
  })

  it('焰語者：穿著餘燼法杖、點數 16、智力與精神可加到 20，起手技能火矢與癒光，MP 最多', () => {
    const { game } = create('flamespeaker', { dex: 2, con: 2, int: 6, spi: 6 })

    const snapshot = game.snapshot()
    expect(snapshot.character).toMatchObject({ classId: 'flamespeaker', className: '焰語者', attributes: { str: 5, dex: 9, con: 8, int: 17, spi: 17 }, hp: 70, mp: 70 })
    expect(snapshot.skills.map(skill => skill.id)).toEqual(['firebolt', 'mend'])
    expect(snapshot.inventory.equipment.weapon.map(item => item?.id)).toEqual(['ember-staff'])
    expect(snapshot.character?.derived).toMatchObject({ magicDamage: 8, mpRegen: 7, magicResist: 4 })
    expect(create('flamespeaker', { int: 10, spi: 6 }).result).toEqual({ ok: false, reason: 'attribute-over-cap' })
  })

  it('煙行者：穿著煙燼雙刃、起手技能煙遁與突襲，衍生數值', () => {
    const { game } = create('smokewalker', { str: 4, dex: 4, con: 2, int: 2, spi: 2 })

    const snapshot = game.snapshot()
    expect(snapshot.character).toMatchObject({ classId: 'smokewalker', className: '煙行者', attributes: { str: 15, dex: 14, con: 10, int: 7, spi: 8 }, hp: 100, mp: 36 })
    expect(snapshot.skills.map(skill => skill.id)).toEqual(['smoke-veil', 'ambush'])
    expect(snapshot.inventory.equipment.weapon.map(item => item?.id)).toEqual(['twin-daggers'])
    expect(snapshot.inventory.weaponType).toBe('dual-daggers')
  })

  it('刃舞者：穿著灰燼迴旋刃（單手、迴旋刃類型）與皮背心、起手技能迅刃與迴旋斬、快捷欄第一二格是起手技能', () => {
    const { game } = create('bladedancer', { str: 5, dex: 4, con: 5 })

    const snapshot = game.snapshot()
    expect(snapshot.character).toMatchObject({ classId: 'bladedancer', className: '刃舞者', attributes: { str: 16, dex: 14, con: 14, int: 5, spi: 5 } })
    expect(snapshot.skills.map(skill => skill.id)).toEqual(['swift-cut', 'whirl-slash'])
    expect(snapshot.inventory.equipment.weapon.map(item => item?.id)).toEqual(['ash-whirlblade'])
    expect(snapshot.inventory.equipment.body.map(item => item?.id)).toEqual(['leather-vest'])
    expect(snapshot.inventory.weaponType).toBe('whirl-blade')
    expect(snapshot.hotbar.slice(0, 2).map(slot => (slot?.kind === 'skill' ? slot.skill.id : null))).toEqual(['swift-cut', 'whirl-slash'])
  })

  it('執燈者：穿著灰燼燈杖（單手、燈杖類型）與皮背心、起手技能燈火庇護與燈火回春、治癒加成 2、名額 2 格（基本 1 加職業 1）', () => {
    const { game } = create('lampbearer', { str: 3, dex: 2, con: 3, int: 4, spi: 3 })

    const snapshot = game.snapshot()
    expect(snapshot.character).toMatchObject({ classId: 'lampbearer', className: '執燈者', attributes: { str: 10, dex: 8, con: 11, int: 13, spi: 13 }, hp: 84, mp: 58 })
    expect(snapshot.skills.map(skill => skill.id)).toEqual(['lamp-ward', 'lamp-mend'])
    expect(snapshot.inventory.equipment.weapon.map(item => item?.id)).toEqual(['ash-lampstaff'])
    expect(snapshot.inventory.equipment.body.map(item => item?.id)).toEqual(['leather-vest'])
    expect(snapshot.inventory.weaponType).toBe('lamp-staff')
    expect(snapshot.character?.derived).toMatchObject({ healBonus: 2, companionPowerPct: 0 })
    expect(snapshot.companionSlots).toEqual({ used: 0, total: 2 })
    expect(snapshot.hotbar.slice(0, 2).map(slot => (slot?.kind === 'skill' ? slot.skill.id : null))).toEqual(['lamp-ward', 'lamp-mend'])
  })

  it('六個職業的存檔都能存回再讀：職業 id、已學技能、穿著與彈藥一樣', () => {
    for (const [classId, points] of classPoints) {
      const { game } = create(classId, points)
      const save = game.save(new Date('2026-12-14T00:00:00.000Z'))
      expect(save, classId).not.toBeNull()
      const parsed = parseSave(JSON.parse(JSON.stringify(save)), classes, { items, slots: equipmentSlots, weaponTypes, enhancement: enhancementData })
      if (!parsed.ok) throw new Error(`${classId} 的存檔讀不回來`)

      const reloaded = newGame(parsed.save).snapshot()

      expect(reloaded.character?.classId, classId).toBe(classId)
      expect(reloaded.skills.map(skill => skill.id), classId).toEqual(game.snapshot().skills.map(skill => skill.id))
      expect(reloaded.inventory.equipment, classId).toEqual(game.snapshot().inventory.equipment)
      expect(reloaded.inventory.ammo, classId).toEqual(game.snapshot().inventory.ammo)
    }
  })

  it('六個職業的新角色都有一個限時傳送道具，整段 6 遊戲小時；玩了 10 秒存出再讀入，剩餘時間跟著少 10 秒', () => {
    for (const [classId, points] of classPoints) {
      const { game } = create(classId, points)
      const waymark = (target: typeof game) => target.snapshot().inventory.pack.find(({ item }) => item.id === 'ember-waymark')
      expect(waymark(game), classId).toMatchObject({ quantity: 1, remainingMs: 21_600_000 })
      game.advance(10_000)
      const parsed = parseSave(JSON.parse(JSON.stringify(game.save(new Date('2026-12-14T00:00:00.000Z')))), classes, { items, slots: equipmentSlots, weaponTypes, enhancement: enhancementData })
      if (!parsed.ok) throw new Error(`${classId} 的存檔讀不回來`)

      expect(waymark(newGame(parsed.save)), classId).toMatchObject({ quantity: 1, remainingMs: 21_590_000 })
    }
  })
})

it('保留六職業原圖，另一性別使用獨立圖組', () => {
  for (const [id, original, alternate] of [
    ['warden', 'male', 'female'], ['ashhunter', 'female', 'male'],
    ['flamespeaker', 'male', 'female'], ['smokewalker', 'male', 'female'],
    ['bladedancer', 'female', 'male'], ['lampbearer', 'female', 'male'],
  ] as const) {
    expect(defaultGender(id)).toBe(original)
    expect(classArtId(id)).toBe(id)
    expect(classArtId(id, original)).toBe(id)
    expect(classArtId(id, alternate)).toBe(id + '-' + alternate)
  }
})

it('男女角色共用職業數值、裝備、技能與配點上限', () => {
  for (const [classId, points] of classPoints) {
    const male = create(classId, points, 'male').game.snapshot()
    const female = create(classId, points, 'female').game.snapshot()
    expect(male.character).toMatchObject({ classId, gender: 'male' })
    expect(female.character).toEqual({ ...male.character, gender: 'female' })
    expect(female.inventory).toEqual(male.inventory)
    expect(female.skills).toEqual(male.skills)
    expect(create(classId, points).game.snapshot().character?.gender).toBe(defaultGender(classId))
  }
  for (const gender of ['male', 'female'] as const) {
    expect(create('warden', { str: 12 }, gender).result).toEqual({ ok: false, reason: 'attribute-over-cap' })
  }
})

it('拒絕無效性別，不會建立角色', () => {
  const { game, result } = create('warden', { str: 6, con: 6 }, 'invalid' as Gender)
  expect(result).toEqual({ ok: false, reason: 'invalid-gender' })
  expect(game.snapshot().character).toBeNull()
})

it('v8 存檔保留性別，缺欄位時依職業原圖決定外觀', () => {
  for (const [classId, points] of classPoints) {
    const alternate = defaultGender(classId) === 'male' ? 'female' : 'male'
    const { game } = create(classId, points, alternate)
    const save = game.save(new Date('2026-12-14T00:00:00.000Z'))
    expect(save?.version).toBe(8)
    expect(save?.character.gender).toBe(alternate)
    const parsed = parseSave(save, classes, { items, slots: equipmentSlots, weaponTypes, enhancement: enhancementData })
    if (!parsed.ok) throw new Error(classId)
    expect(newGame(parsed.save).snapshot().character).toEqual(game.snapshot().character)
    delete parsed.save.character.gender
    expect(newGame(parsed.save).snapshot().character?.gender).toBe(defaultGender(classId))
  }
})

describe('正式冒險的起始裝備與補給', () => {
  const options = { world, monsterKinds, items, skills, classes: adventureClasses, weaponTypes, equipmentSlots, enhancement: enhancementData }
  const points = { str: 4, dex: 2, con: 2, int: 2, spi: 2 }

  it.each(classPoints)('%s 正式新角補給只給一次，舊檔續玩維持原量', (classId, allocation) => {
    const game = createGame({ ...options, classes: withExpeditionGear(adventureClasses), random: mulberry32(1) })
    const points = { str: 0, dex: 0, con: 0, int: 0, spi: 0, ...allocation }
    expect(game.dispatch({ type: 'create-character', classId, name: '艾倫', points })).toEqual({ ok: true })
    const { ammo, pack } = game.snapshot().inventory
    if (classId === 'ashhunter') {
      expect(ammo).toMatchObject({ item: { id: 'ash-arrow' }, quantity: 500 })
      expect(pack.some(row => row.item.id === 'ash-arrow')).toBe(false)
    }
    const mana = classId === 'flamespeaker' ? 40 : classId === 'lampbearer' ? 2 : 1
    expect(pack.filter(row => row.item.id === 'mp-potion')).toMatchObject([{ quantity: mana }])

    const now = new Date('2026-12-14T00:00:00Z')
    const save = create(classId, points).game.save(now)!
    const resumed = createGame({ ...options, random: mulberry32(1), save })
    expect(resumed.save(now)?.inventory).toEqual(save.inventory)
  })

  it.each(['male', 'female'] as const)('%s 新角穿戴一把生鏽短劍，背包沒有第二把', gender => {
    const game = createGame({ ...options, random: mulberry32(1) })
    expect(game.dispatch({ type: 'create-character', classId: 'warden', gender, name: '艾倫', points })).toEqual({ ok: true })
    const { inventory } = game.snapshot()
    expect(inventory.equipment.weapon).toMatchObject([{ id: 'rusty-sword', enhancement: 0 }])
    expect(inventory.weaponType).toBe('one-handed-blade')
    expect(inventory.pack.some(row => row.item.id === 'rusty-sword')).toBe(false)
  })

  it('重複套用補給保留原武器、戒指，不改寫來源或另發短劍', () => {
    const equipped = ['iron-sword', 'copper-ring']
    const warden = { ...classes.warden, starterKit: { ...classes.warden.starterKit, equipped } }
    const kits = withExpeditionGear(withExpeditionGear({ ...classes, warden }))
    const game = createGame({ ...options, classes: kits, random: mulberry32(1) })
    expect(game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points })).toEqual({ ok: true })
    const { inventory } = game.snapshot()
    expect(inventory.equipment.weapon).toMatchObject([{ id: 'iron-sword' }])
    expect(inventory.equipment.ring).toMatchObject([{ id: 'copper-ring' }, { id: 'hearth-ring' }])
    expect(inventory.pack.some(row => row.item.id === 'rusty-sword')).toBe(false)
    expect(equipped).toEqual(['iron-sword', 'copper-ring'])
  })

  it('徒手守爐衛的舊存檔以正式冒險續玩再存檔，裝備和背包不變', () => {
    const { game } = create('warden', points)
    const now = new Date('2026-12-14T00:00:00Z')
    const save = game.save(now)!
    expect(save.inventory.equipment.weapon).toEqual([null])
    const parsed = parseSave(JSON.parse(JSON.stringify(save)), adventureClasses, { items, slots: equipmentSlots, weaponTypes, enhancement: enhancementData })
    if (!parsed.ok) throw new Error('舊存檔讀不回來')
    const resumed = createGame({ ...options, random: mulberry32(1), save: parsed.save })
    expect(resumed.save(now)?.inventory).toEqual(save.inventory)
  })
})

it('六職業依力量與體質決定負重，起始補給及變身卷軸、甲殼、金幣可共存', () => {
  const map = parseMap(['.....'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 1, y: 0 } }])
  const dummy = monsterKind({ maxHp: 1, loot: {
    entries: [{ itemId: 'transform-scroll-1' }, { itemId: 'ash-shell' }],
    gold: { min: 5, max: 5, chance: 1 },
  } })
  for (const [classId, points] of classPoints) {
    const capacity = { warden: 632, ashhunter: 590, flamespeaker: 498, smokewalker: 596, bladedancer: 594, lampbearer: 534 }[classId]
    const game = createGame({ world: singleMapWorld(map), random: () => 0, monsterKinds: { dummy }, items, skills, classes: adventureClasses, weaponTypes, equipmentSlots, enhancement: enhancementData, autoCollectLoot: true })
    game.dispatch({ type: 'create-character', classId, name: '艾倫', points: { str: 0, dex: 0, con: 0, int: 0, spi: 0, ...points } })
    expect(game.snapshot().inventory).toMatchObject({ capacity, load: 'normal' })
    expect(game.snapshot().character?.derived.carryCapacity).toBe(capacity)
    game.dispatch({ type: 'attack', monsterId: 1 })
    const events = collectUntil(game, batch => batch.some(e => e.type === 'killed'))
    expect(events.filter(e => e.type === 'loot-bagged')).toHaveLength(3)
    expect(game.snapshot().groundItems).toEqual([])
    expect(game.snapshot().inventory.pack.map(e => e.item.id)).toEqual(expect.arrayContaining(['green-potion', 'transform-scroll-1', 'ash-shell']))
  }
})
