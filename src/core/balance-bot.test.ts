import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { rateRules } from '../data/rates'
import { world as formalWorld } from '../data/world'
const world = formalWorld
import { houndTrial } from '../dev-trials'
import { runBalanceBot } from './balance-bot'
import { lowHpResponse } from './balance-bot-support'
import { parseMap, tileOf } from './map'
import { zoneFixture } from './balance-fixture'
import { expectWindow } from './balance-suite'
import { landing } from './test-places'
import type { World } from './world'

/**
 * 機器人在據點裡的行為（ticket 30）：接並完成目前練功區有目標的等級任務、用傳送師與限時傳送道具回區所屬的據點、雇傭兵、上界組穿變身卷軸。
 * 都是格子模式（進場夾具、釘住練功區）的短跑，只驗「做得到」；窗口斷言在 balance-suite.ts。
 */
const MINUTE = 60_000
const run = (classId: string, zone: string, minutes: number, extra: { readonly assist?: true; readonly save?: ReturnType<typeof zoneFixture> } = {}) =>
  runBalanceBot({ classId, rates: rateRules.defaults, seed: 1, limitMs: minutes * MINUTE, maxDeaths: 30, cell: { zone, ...extra } })

describe('balance-bot：據點裡的任務、傳送、傭兵與變身', () => {
  it('換練熄火礦坑後回到餘燼渡，仍回報已收齊的荒原任務', () => {
    const base = zoneFixture('warden', 'dead-mine')
    const pack = [...base.inventory.pack, { itemId: 'rust-claw-shard', quantity: 8, enhancement: 0 }]
    const result = run('warden', 'dead-mine', 1, { save: {
      ...base,
      player: { mapId: 'ferry', ...landing('wastes', 'ferry') },
      quests: { 'warden-rust-seal': { state: 'active', kills: 0 } },
      inventory: { ...base.inventory, pack },
    } })
    expect(result.questsDone.map(entry => entry.questId)).toEqual(['warden-rust-seal'])
  })

  it('收集型任務：守爐衛在鏽蝕荒原接任務、收齊碎片回報；限時傳送道具還沒到期，免費傳送回渡口', () => {
    const result = run('warden', 'rust-waste', 60)
    expect(result.teleports).toEqual({ charm: 1, teleporter: 0, gold: 0 })
    expect(result.questsDone.map(entry => entry.questId)).toEqual(['warden-rust-seal'])
    expect(result.questsDone[0]?.atMs).toBeGreaterThan(0)
  }, 180_000)

  it('擊殺型任務：刃舞者在灰沼接任務、殺滿三十隻回報；限時傳送道具到期了，付傳送師的費用', () => {
    const result = run('bladedancer', 'grey-marsh', 45)
    expect(result.teleports).toEqual({ charm: 0, teleporter: 1, gold: 2000 })
    expect(result.questsDone.map(entry => entry.questId)).toEqual(['bladedancer-marsh-dance'])
    expect(result.killsByKind['bog-bone-beast']).toBeGreaterThanOrEqual(30)
  }, 180_000)

  for (const classId of Object.keys(classes)) {
    it(classId + '：50 級穿聖殿裝備，付費傳送到引燈港後能在鹽風灘開始狩獵', () => {
      const result = run(classId, 'shoal', 3)
      expect(result.teleports).toEqual({ charm: 0, teleporter: 1, gold: 3000 })
      expect(result.kills).toBeGreaterThan(0)
    }, 60_000)
  }

  it('第一個據點的區不必傳送', () => {
    expect(run('warden', 'near-field', 3).teleports).toEqual({ charm: 0, teleporter: 0, gold: 0 })
  }, 60_000)

  it('策略要雇傭兵：到渡口招募官雇階級適合的近戰傭兵，之後不重複雇', () => {
    const save = zoneFixture('lampbearer', 'dead-mine')
    const result = run('lampbearer', 'dead-mine', 10, { save: { ...save, inventory: { ...save.inventory, gold: 20000 } } })
    expect(result.hires).toEqual([{ entryId: 'ferry-spear', gold: expect.any(Number), atMs: expect.any(Number) }])
    expect(result.skillsUsed['rally-command']).toBeGreaterThan(0)
  }, 120_000)

  it('上界組：夾具多帶變身卷軸，機器人持續穿卷軸', () => {
    const result = run('warden', 'near-field', 15, { assist: true })
    expect(result.scrollsUsed).toBeGreaterThan(0)
  }, 120_000)

  it.each([
    ['warden', '普攻輸出最高的璃螳形', 'glass-mantis'],
    ['ashhunter', '弓用得了的骷髏弓手形', 'bone-archer'],
    ['flamespeaker', '攻擊加成最高的燼爪形，低階形態也列入', 'ember-claw'],
  ])('上界組：%s 在熄火礦坑選%s', (classId, _reason, formId) => {
    const worn = new Set<string>()
    runBalanceBot({
      classId, rates: rateRules.defaults, seed: 1, limitMs: 5 * MINUTE, cell: { zone: 'dead-mine', assist: true },
      onEvent(event) {
        if (event.type === 'form-changed' && event.formId !== null) worn.add(event.formId)
      },
    })
    expect([...worn]).toEqual([formId])
  }, 120_000)
})

describe('換上的武器打不動這一區的怪', () => {
  // 固定空石室：兩隻眩光蝠各自相隔遠於視野，從 (6, 6) 起跑時只有 (4, 6) 會主動找上門。
  function mineTrial(): World {
    const { mine, wastes, keep, shaft } = formalWorld.maps
    const entrance = { x: 2, y: 2 }
    const wall = '#'.repeat(24)
    const floor = '#' + ','.repeat(22) + '#'
    const room = parseMap([wall, ...Array<string>(13).fill(floor), wall], entrance, [
      { kind: 'glare-bat', at: { x: 4, y: 6 } },
      { kind: 'glare-bat', at: { x: 20, y: 12 } },
    ], {
      name: mine.name,
      entrance,
      portals: [{ at: { x: 1, y: 4 }, to: 'wastes', arrival: { x: 42, y: 42 } }],
    })
    const redirect = (map: typeof wastes) => ({ ...map, portals: map.portals.map(p => (p.to === 'mine' ? { ...p, arrival: entrance } : p)) })
    return {
      ...formalWorld,
      maps: {
        ...formalWorld.maps,
        mine: room,
        wastes: redirect(wastes),
        keep: redirect(keep),
        shaft: redirect(shaft),
      },
    }
  }

  // 鏽牙彎刀 +0 在熄火礦坑一隻都打不動，+4 起才打得動眩光蝠。從礦坑裡起跑，身上沒有錢，只能靠背包。
  function huntInMine({ enhancement = 0, scrolls = [], at = landing('wastes', 'mine'), seed = 1, world }: { enhancement?: number; scrolls?: { itemId: string; quantity: number }[]; at?: { x: number; y: number }; seed?: number; world?: World }) {
    const save = zoneFixture('warden', 'dead-mine')
    const sequence: string[] = []
    const result = runBalanceBot({
      classId: 'warden',
      rates: rateRules.defaults,
      seed,
      limitMs: 10 * MINUTE,
      onEvent(event, snap) {
        if (event.type === 'enhanced') sequence.push((snap.mapId === 'mine' ? '礦坑強化到 +' : '據點強化到 +') + event.after)
        else if (event.type === 'killed') sequence.push('打倒')
      },
      cell: {
        zone: 'dead-mine',
        ...(world ? { world } : {}),
        save: {
          ...save,
          player: { mapId: 'mine', ...at },
          inventory: {
            ...save.inventory,
            gold: 0,
            equipment: { ...save.inventory.equipment, weapon: [{ itemId: 'rustfang-saber', enhancement }] },
            pack: [{ itemId: 'hp-potion', quantity: 10, enhancement: 0 }, ...scrolls.map(scroll => ({ ...scroll, enhancement: 0 }))],
          },
        },
      },
    })
    return { result, sequence }
  }

  it('用背包裡的武器強化卷軸強化到安全線，再繼續狩獵', () => {
    const { result, sequence } = huntInMine({ scrolls: [{ itemId: 'weapon-enhance-scroll', quantity: 8 }] })
    expect(sequence.slice(0, 7)).toEqual(['礦坑強化到 +1', '礦坑強化到 +2', '礦坑強化到 +3', '礦坑強化到 +4', '礦坑強化到 +5', '礦坑強化到 +6', '打倒'])
    expect(result.stalled).toBeNull()
  }, 60_000)

  it('只是把打得動的怪清光、在等重生時，不動用背包裡的卷軸', () => {
    const save = zoneFixture('warden', 'near-field')
    // 只留城門附近的生成點，讓機器人能在背包裝滿前清空獵場。
    const field = world.maps.field!
    const near = field.monsterSpawns.filter(spawn => Math.abs(spawn.at.x - field.entrance!.x) + Math.abs(spawn.at.y - field.entrance!.y) <= 28)
    const scene = { ...world, maps: { ...world.maps, field: { ...field, monsterSpawns: near } } }
    // 蝕鏽巨劍在近野外一路秒殺，不到一分鐘就清光這些獵物；跑五分鐘涵蓋等待與第二輪擊殺。
    const result = runBalanceBot({
      classId: 'warden',
      rates: rateRules.defaults,
      seed: 1,
      limitMs: 5 * MINUTE,
      cell: {
        zone: 'near-field',
        world: scene,
        save: {
          ...save,
          player: { mapId: 'field', x: 41, y: 1 },
          inventory: {
            ...save.inventory,
            gold: 0,
            equipment: { ...save.inventory.equipment, weapon: [{ itemId: 'corroded-claymore', enhancement: 0 }] },
            pack: [
              { itemId: 'hp-potion', quantity: 10, enhancement: 0 },
              { itemId: 'weapon-enhance-scroll', quantity: 6, enhancement: 0 },
            ],
          },
        },
      },
    })
    expect(result.kills).toBeGreaterThan(20)
    expect(result.zones.find(z => z.zone === 'near-field')?.timeUseMs.wait).toBeGreaterThan(MINUTE)
    expect(result.enhanced).toBe(0)
    expect(result.stalled).toBeNull()
  }, 60_000)

  it('只有熾燃卷軸時不賭，回報停在哪張地圖、拿什麼武器與傷害', () => {
    const { result, sequence } = huntInMine({ scrolls: [{ itemId: 'blaze-weapon-scroll', quantity: 6 }] })
    expect(sequence).toEqual([])
    expect(result.stalled).toEqual({ mapId: 'mine', weapon: '鏽牙彎刀 +0', damage: 28, sinceMs: expect.any(Number) })
  }, 60_000)

  it('停住時打倒找上門的怪、撿到卷軸強化後恢復狩獵，就不再回報停住', () => {
    const trial = mineTrial()
    const { result, sequence } = huntInMine({ enhancement: 3, at: { x: 6, y: 6 }, seed: 1, world: trial })
    expect(sequence.slice(0, 3)).toEqual(['打倒', '礦坑強化到 +4', '打倒'])
    expect(result.stalled).toBeNull()
  }, 60_000)

  it('窗口斷言失敗時，訊息寫出停住的原因', () => {
    const stalled = { mapId: 'mine', weapon: '煤燼彎刀 +0', damage: 31, sinceMs: 30 * MINUTE }
    expect(() => expectWindow([{ time: Infinity, stalled }], '守爐衛 熄火礦坑')).toThrow('從第 0.50 小時停在 mine：拿著煤燼彎刀 +0、傷害 31，打不動這一區的怪')
  })
})

// 固定空石室：單一灰燼祭司，避免大地圖偏堂怪群多隻圍攻，專注驗證補箭與乾魔回城規則。
function priestTrial(): World {
  const { temple, canyon, port, sanctum } = formalWorld.maps
  const entrance = { x: 2, y: 2 }
  const wall = '#'.repeat(24)
  const floor = '#' + ','.repeat(22) + '#'
  const room = parseMap([wall, ...Array<string>(13).fill(floor), wall], entrance, [
    { kind: 'ash-priest', at: { x: 6, y: 6 } },
  ], {
    name: temple.name,
    entrance,
    portals: [
      { at: { x: 1, y: 4 }, to: 'canyon', arrival: { x: 18, y: 59 } },
      { at: { x: 22, y: 4 }, to: 'port', arrival: { x: 11, y: 1 } },
    ],
  })
  const redirect = (map: typeof canyon) => ({ ...map, portals: map.portals.map(p => (p.to === 'temple' ? { ...p, arrival: entrance } : p)) })
  return {
    ...formalWorld,
    maps: {
      ...formalWorld.maps,
      temple: room,
      canyon: redirect(canyon),
      port: redirect(port),
      sanctum: redirect(sanctum),
    },
  }
}

it('獵燼者被追擊時射完最後一支箭，能活著回城補箭再繼續狩獵', () => {
  const save = zoneFixture('ashhunter', 'dim-temple')
  // 從灰燼祭司身旁起跑，回城路上就會被盯上，一支箭打不倒牠。
  const sequence: string[] = []
  const result = runBalanceBot({
    classId: 'ashhunter',
    rates: rateRules.defaults,
    seed: 1,
    limitMs: 2 * MINUTE,
    cell: {
      zone: 'dim-temple',
      world: priestTrial(),
      save: {
        ...save,
        player: { mapId: 'temple', x: 5, y: 6 },
        inventory: { ...save.inventory, ammo: { itemId: 'ash-arrow', quantity: 1 } },
      },
    },
    onEvent(event, snap) {
      if (event.type === 'ammo-spent') {
        const pursued = snap.monsters.some(monster => monster.id === snap.player.target && monster.mode === 'aggro')
        sequence.push(event.remaining === 0 && pursued ? '追擊中射完最後一箭' : '射箭')
      } else if (event.type === 'returned-to-settlement') sequence.push('回城')
      else if (event.type === 'transaction' && event.action === 'buy' && event.itemId === 'ash-arrow') sequence.push('買箭')
    },
  })
  expect(sequence.slice(0, 4)).toEqual(['追擊中射完最後一箭', '回城', '買箭', '射箭'])
  expect(result.deaths).toBe(0)
  expect(result.kills).toBeGreaterThan(0)
}, 60_000)

describe('焰語者負重停回魔，耗盡 MP 仍打不倒灰燼祭司', () => {
  function fightPriest(gold: number, { mp = 0, shells = 30, reputation = 0 } = {}) {
    const save = zoneFixture('flamespeaker', 'dim-temple')
    const sequence: string[] = []
    const result = runBalanceBot({
      classId: 'flamespeaker',
      rates: rateRules.defaults,
      seed: 1,
      limitMs: 2 * MINUTE,
      cell: {
        zone: 'dim-temple',
        world: priestTrial(),
        save: {
          ...save,
          character: { ...save.character, mp, reputation },
          player: { mapId: 'temple', x: 5, y: 6 },
          inventory: {
            ...save.inventory,
            gold,
            pack: [
              { itemId: 'return-scroll', quantity: 1, enhancement: 0 },
              { itemId: 'greater-hp-potion', quantity: 10, enhancement: 0 },
              { itemId: 'ash-shell', quantity: shells, enhancement: 0 },
            ],
          },
        },
      },
      onEvent(event, snap) {
        if (!sequence.length) sequence.push(snap.inventory.load)
        if (event.type === 'item-used' && event.hp > 0 && snap.inventory.load === 'normal' && !sequence.includes('喝藥後負重正常')) sequence.push('喝藥後負重正常')
        if (event.type === 'returned-to-settlement') {
          expect(snap.timeMs).toBeGreaterThanOrEqual(40_000)
          sequence.push('回城')
        } else if (event.type === 'transaction' && event.action === 'buy' && event.itemId.endsWith('mp-potion') && !sequence.includes('買藥')) sequence.push('買藥')
        else if (event.type === 'skill-used' && event.skillId === 'firebolt') sequence.push('施法')
      },
    })
    expect(result.deaths).toBe(0)
    return sequence
  }

  it('至少嘗試普攻 40 秒才回城補藥再施法', () => {
    expect(fightPriest(5000).slice(0, 4)).toEqual(['heavy', '回城', '買藥', '施法'])
  })

  it('乾魔後喝 HP 藥已解除偏重，連續交戰仍無法回魔時回城補藥再施法', () => {
    // 開場 27 / 58，喝第一瓶藥後負重回到 26，雙方持續出手仍會阻斷自然回復。
    expect(fightPriest(5000, { shells: 4 }).slice(0, 5)).toEqual(['heavy', '喝藥後負重正常', '回城', '買藥', '施法'])
  })

  it.each([
    { reputation: 0, cost: 180 },
    { reputation: 501, cost: 162 },
    { reputation: -1, cost: 216 },
  ])('聲望 $reputation 時，回城卷軸與四瓶 MP 藥水剛好要 $cost 金幣', ({ reputation, cost }) => {
    expect(fightPriest(cost - 1, { reputation })).toEqual(['heavy'])
    expect(fightPriest(cost, { reputation }).slice(0, 3)).toEqual(['heavy', '回城', '買藥'])
  })

  it('目標剩下不到半血時繼續普攻', () => {
    // 48 MP 可放十二次火矢。缺魔 40 秒後祭司還有約 450 / 1300 HP，普攻每擊估計 3 點。
    const sequence = fightPriest(5000, { mp: 48 })
    expect(sequence).toContain('施法')
    expect(sequence).not.toContain('回城')
  })
})

it.each([
  { mapId: 'temple', hpPotions: 3, hurt: false, action: '出手' },
  { mapId: 'temple', hpPotions: 3, hurt: true, action: 'canyon' },
  { mapId: 'canyon', hpPotions: 3, hurt: false, action: 'keep' },
  { mapId: 'temple', hpPotions: 2, hurt: false, action: 'canyon' },
])('封技變身與傭兵契約中，賣光雜物仍偏重，在 $mapId 帶 $hpPotions 瓶補血藥、需要休息 $hurt', ({ mapId, hpPotions, hurt, action }) => {
  const save = zoneFixture('flamespeaker', 'dim-temple', { assist: true })
  const sequence: string[] = []
  runBalanceBot({
    classId: 'flamespeaker', rates: rateRules.defaults, seed: 1, limitMs: 10_000,
    cell: {
      zone: 'dim-temple', assist: true,
      save: {
        ...save,
        character: { ...save.character, hp: hurt ? 140 : save.character.hp },
        player: mapId === 'temple' ? { mapId, ...landing('canyon', 'temple') } : { mapId, x: 11, y: 1 },
        form: { formId: 'cinder-titan', remainingMs: MINUTE },
        companions: [{ kind: 'merc-keep-halberd', hp: 1245, power: 3, remainingMs: MINUTE }],
        inventory: {
          ...save.inventory,
          equipment: { ...save.inventory.equipment, weapon: [{ itemId: 'galeforged-scimitar', enhancement: 0 }] },
          pack: [
            ...save.inventory.pack.filter(entry => entry.itemId !== 'hp-potion'),
            { itemId: 'hp-potion', quantity: hpPotions, enhancement: 0 },
            { itemId: 'ash-shell', quantity: 2, enhancement: 0 },
          ],
        },
      },
    },
    onEvent(event, snap) {
      if (!sequence.length) sequence.push(snap.inventory.load)
      if (event.type === 'map-changed') sequence.push(event.mapId)
      if (event.type === 'attack' && event.attacker.kind === 'player') sequence.push('出手')
    },
  })
  expect(sequence.slice(0, 2)).toEqual(['heavy', action])
})

it('計時變身中食物已足，不撿會使負重偏重的額外食物', () => {
  const meatLoads: string[] = []
  const result = runBalanceBot({
    classId: 'flamespeaker', rates: rateRules.defaults, seed: 1, limitMs: MINUTE,
    cell: { zone: 'dungeon', assist: true },
    onEvent(event, snap) {
      if (event.type === 'picked-up' && event.loot.kind === 'item' && event.loot.itemId === 'game-meat') meatLoads.push(snap.inventory.load)
    },
  })
  expect(result.scrollsUsed).toBeGreaterThan(0)
  expect(result.kills).toBeGreaterThan(0)
  expect(meatLoads).not.toContain('heavy')
})

it('計時變身中口糧不足，撿到肉會偏重也照常補貨', () => {
  const save = zoneFixture('flamespeaker', 'dungeon', { assist: true })
  const meatLoads: string[] = []
  runBalanceBot({
    classId: 'flamespeaker', rates: rateRules.defaults, seed: 1, limitMs: MINUTE,
    cell: {
      zone: 'dungeon', assist: true,
      save: {
        ...save, player: { mapId: 'field', x: 41, y: 1 },
        inventory: {
          ...save.inventory,
          equipment: { ...save.inventory.equipment, weapon: [{ itemId: 'wolf-fang', enhancement: 0 }] },
          pack: [
            ...save.inventory.pack.filter(entry => entry.itemId !== 'hearth-cake'),
            { itemId: 'hearth-cake', quantity: 2, enhancement: 0 },
            { itemId: 'greater-hp-potion', quantity: 1, enhancement: 0 },
          ],
        },
      },
    },
    onEvent(event, snap) {
      if (event.type === 'picked-up' && event.loot.kind === 'item' && event.loot.itemId === 'game-meat') meatLoads.push(snap.inventory.load)
    },
  })
  expect(meatLoads).toEqual(['heavy'])
})

it('封技變身中剛吃掉第三份口糧，同一步就撿起腳下的野味補足三份', () => {
  const save = zoneFixture('flamespeaker', 'dungeon', { assist: true })
  const player = { mapId: 'field', x: 41, y: 1 }
  const sequence: string[] = []
  runBalanceBot({
    classId: 'flamespeaker', rates: rateRules.defaults, seed: 1, limitMs: 250,
    cell: {
      zone: 'dungeon', assist: true,
      save: {
        ...save, player,
        character: { ...save.character, satiety: 449 },
        form: { formId: 'ash-moth', remainingMs: MINUTE },
        groundItems: [{ ...player, remainingMs: 10_000, loot: { kind: 'item', itemId: 'game-meat', quantity: 1, enhancement: 0 } }],
        inventory: {
          ...save.inventory,
          equipment: { ...save.inventory.equipment, weapon: [{ itemId: 'wolf-fang', enhancement: 0 }] },
          pack: [
            ...save.inventory.pack.filter(entry => entry.itemId !== 'hearth-cake'),
            { itemId: 'hearth-cake', quantity: 3, enhancement: 0 },
            { itemId: 'greater-hp-potion', quantity: 1, enhancement: 0 },
          ],
        },
      },
    },
    onEvent(event, snap) {
      if (event.type === 'item-used') sequence.push(event.itemId)
      if (event.type === 'picked-up' && event.loot.kind === 'item') {
        expect(snap.form?.skillRule).toBe('block')
        expect(snap.inventory.load).toBe('heavy')
        sequence.push(event.loot.itemId)
      }
    },
  })
  expect(sequence).toEqual(['hearth-cake', 'game-meat'])
})

/** 固定石室裡的地獄犬位置，見 src/dev-trials.ts。 */
const hound = { x: 6, y: 4 }

it.each([
  { south: 0, hp: 55, stocked: false, expected: ['預警', '回城'] },
  { south: 1, hp: 55, stocked: false, expected: ['預警', '施放'] },
  { south: 0, hp: 180, stocked: false, expected: ['預警', '施放'] },
  { south: 0, hp: 55, stocked: true, expected: ['預警', '喝藥', '施放', '喝藥'] },
])('練功時低血先喝藥，沒藥又在吐息路徑內才提前回城（起點在地獄犬西側偏南 $south 格、HP=$hp、有藥=$stocked）', ({ south, hp, stocked, expected }) => {
  const save = zoneFixture('warden', 'dungeon')
  const sequence: string[] = []
  runBalanceBot({
    classId: 'warden', rates: rateRules.defaults, seed: 1, limitMs: 2000,
    cell: {
      zone: 'dungeon', world: houndTrial(),
      save: {
        ...save,
        player: { mapId: 'vault', x: hound.x - 1, y: hound.y + south },
        character: { ...save.character, hp },
        inventory: { ...save.inventory, pack: save.inventory.pack.filter(entry => stocked || entry.itemId !== 'hp-potion') },
      },
    },
    onEvent(event) {
      if (event.type === 'monster-spell-started') sequence.push('預警')
      if (event.type === 'returned-to-settlement') sequence.push('回城')
      if (event.type === 'monster-spell') sequence.push('施放')
      if (event.type === 'item-used' && event.hp > 0) sequence.push('喝藥')
      if (event.type === 'player-died') sequence.push('死亡')
    },
  })
  expect(sequence).toEqual(expected)
})

it('超重無法鎖定目標時，低血沒藥而腳下有預警，選敵前就用卷軸回城', () => {
  const save = zoneFixture('warden', 'dungeon')
  const sequence: string[] = []
  runBalanceBot({
    classId: 'warden', rates: rateRules.defaults, seed: 1, limitMs: 500,
    cell: {
      zone: 'dungeon', world: houndTrial(),
      save: {
        ...save,
        // 出口在正西，往回走時一直在火道上。
        player: { mapId: 'vault', x: hound.x - 1, y: hound.y },
        character: { ...save.character, hp: 55 },
        inventory: {
          ...save.inventory,
          pack: [
            { itemId: 'return-scroll', quantity: 1, enhancement: 0 },
            { itemId: 'ash-shell', quantity: 90, enhancement: 0 },
          ],
        },
      },
    },
    onEvent(event, snap) {
      if (event.type === 'monster-spell-started') {
        expect(snap.inventory.load).toBe('overloaded')
        expect(snap.player.target).toBeNull()
        expect(event.tiles).toContainEqual(tileOf(snap.player))
        sequence.push('預警')
      }
      if (event.type === 'returned-to-settlement') sequence.push('回城')
    },
  })
  expect(sequence).toEqual(['預警', '回城'])
})

it('首領戰沒補血藥，即使站在預警內也只在血量低於四分之一時回城', () => {
  const state = { boss: true, targeted: true, exposed: true, hasPotion: false }
  expect(lowHpResponse(0.3, state)).toBeNull()
  expect(lowHpResponse(0.25, state)).toBeNull()
  expect(lowHpResponse(0.24, state)).toBe('escape')
})

it('焰語者讀取已跳過智力上限的進度，下一點照輪替分給精神', () => {
  const save = zoneFixture('flamespeaker', 'dim-temple')
  // 65 級可配 36 點。先配 35 點（智力 16、體質 10、精神 9），剩下一點。
  const attributes = { str: 5, dex: 7, con: 20, int: 35, spi: 24 }
  let allocated
  runBalanceBot({
    classId: 'flamespeaker', rates: rateRules.defaults, seed: 1, limitMs: MINUTE,
    cell: { zone: 'dim-temple', save: { ...save, character: { ...save.character, level: 65, highestLevel: 65, attributes, unspentPoints: 1 } } },
    onEvent(_event, snap) {
      if (snap.character?.unspentPoints === 0) allocated ??= snap.character.attributes
    },
  })
  expect(allocated).toEqual({ str: 5, dex: 7, con: 20, int: 35, spi: 25 })
})
