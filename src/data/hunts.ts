import { zoneAt } from '../core/zones'
import type { Tile } from '../core/map'
import type { World } from '../core/world'
import { forms } from './forms'
import { items } from './items'
import { rarityRules } from './loot'
import { monsterKinds, type MonsterKinds, type OrdinaryMonsterKind } from './monsters'
import { world } from './world'

// 變身卷軸的專屬獵場配置。末欄是同一強度的一般怪，僅借用數值，不繼承其主動性、技能或掉寶表。
const sites: readonly [formId: string, mapId: string, x: number, y: number, peer: string][] = [
  ['ash-moth', 'field', 12, 6, 'scorch-mantis'],
  ['reed-eye', 'field', 65, 6, 'scorch-mantis'],
  ['bell-toad', 'field', 5, 23, 'scorch-mantis'],
  ['road-bandit', 'field', 29, 5, 'scorch-mantis'],
  ['ember-claw', 'highlands', 7, 7, 'cinder-boar'],
  ['silk-glider', 'highlands', 80, 51, 'cinder-boar'],
  ['clay-shell', 'foundry', 82, 92, 'slag-golem'],
  ['thorn-marten', 'dungeon', 16, 37, 'slag-golem'],
  ['bone-swordsman', 'dungeon', 37, 76, 'slag-golem'],
  ['wax-mask', 'crypt', 68, 73, 'slag-golem'],

  ['scorch-fang', 'wastes', 5, 42, 'ruin-golem'],
  ['cinder-crow', 'wastes', 30, 43, 'ruin-golem'],
  ['moss-tapir', 'wastes', 72, 40, 'ruin-golem'],
  ['kite-rider', 'wastes', 92, 28, 'ruin-golem'],
  ['gray-werewolf', 'wastes', 91, 16, 'ruin-golem'],
  ['glass-mantis', 'mine', 18, 22, 'vein-colossus'],
  ['shade-civet', 'mine', 2, 15, 'vein-colossus'],
  ['gilt-carapace', 'shaft', 8, 10, 'vein-colossus'],
  ['bone-archer', 'mine', 24, 3, 'vein-colossus'],
  ['ivory-quill', 'core', 29, 4, 'vein-colossus'],

  ['lotus-bear', 'marsh', 66, 49, 'bog-bone-beast'],
  ['tide-serpent', 'marsh', 49, 4, 'bog-bone-beast'],
  ['smoke-orchid', 'marsh', 36, 44, 'bog-bone-beast'],
  ['coral-stalker', 'marsh', 27, 4, 'bog-bone-beast'],
  ['bone-guard', 'marsh', 9, 25, 'bog-bone-beast'],
  ['basalt-ox', 'canyon', 37, 9, 'wind-eroded-soldier'],
  ['rust-talon', 'canyon', 30, 21, 'wind-eroded-soldier'],
  ['storm-gibbon', 'canyon', 12, 41, 'wind-eroded-soldier'],
  ['exile-blade', 'canyon', 9, 5, 'wind-eroded-soldier'],
  ['ember-gazelle', 'canyon', 17, 24, 'wind-eroded-soldier'],

  ['gale-vulture', 'canyon', 30, 45, 'dimlight-knight'],
  ['aurora-archer', 'canyon', 43, 39, 'dimlight-knight'],
  ['wind-duelist', 'canyon', 9, 55, 'dimlight-knight'],
  ['knell-knight', 'vault', 64, 10, 'dimlight-knight'],
  ['cinder-titan', 'temple', 12, 43, 'dimlight-knight'],
  ['iron-stupa', 'temple', 10, 21, 'dimlight-knight'],
  ['moon-horn', 'temple', 2, 9, 'dimlight-knight'],
  ['saffron-tiger', 'temple', 7, 32, 'dimlight-knight'],
  ['banyan-heart', 'temple', 22, 20, 'dimlight-knight'],
  ['sun-plume', 'temple', 24, 34, 'dimlight-knight'],
  ['mirror-moon', 'temple', 24, 11, 'dimlight-knight'],
  ['frost-werewolf', 'temple', 2, 49, 'dimlight-knight'],
  ['ember-marksman', 'temple', 6, 20, 'dimlight-knight'],
  ['harbor-bulwark', 'temple', 2, 19, 'dimlight-knight'],
]

export const huntId = (formId: string) => 'hunt-' + formId

interface Hunt {
  formId: string
  kind: string
  name: string
  mapId: string
  at: Tile
  scrollId: string
}

export const hunts: readonly Hunt[] = sites.map(([formId, mapId, x, y]) => ({
  formId, mapId, at: { x, y }, kind: huntId(formId), name: forms[formId].name.replace(/形$/, ''),
  scrollId: 'transform-scroll-' + forms[formId].tier,
}))

const identities = new Map(hunts.map(h => [h.kind, h.formId]))
export const huntForm = (kind: string): string | undefined => identities.get(kind)

// 一般怪為了練等節奏調過經驗，卷軸獵物仍給原本的獎勵。
const quarryExp: Readonly<Partial<Record<string, number>>> = {
  'scorch-mantis': 1.3,
  'bog-bone-beast': 5520,
  'wind-eroded-soldier': 46100,
}

// 以區內強敵為基準。百分比沿用形態的速度傾向，固定加成按本區的數值尺度折算。
function quarry({ formId, name, scrollId }: Hunt, peer: string): OrdinaryMonsterKind {
  const base = monsterKinds[peer]
  const { modifiers: m, weaponClasses } = forms[formId]
  const ranged = !weaponClasses.includes('melee')
  return {
    name, behaviour: 'passive', sightRange: 0, leashRange: 10, respawnMs: 60_000,
    maxHp: Math.round(base.maxHp * ((ranged ? 0.72 : 0.9) + (m.hpMax ?? 0) / 500)),
    defense: Math.round(base.defense * (1 + (m.defense ?? 0) / 100)),
    dodge: Math.max(0, base.dodge + Math.round((m.dodge ?? 0) / 3)),
    magicResist: base.magicResist,
    attack: Math.round(base.attack * ((ranged ? 0.72 : 0.8) + (m.attackPercent ?? 0) / 400)),
    range: ranged ? 6 : 1,
    hit: base.hit + Math.round((m.hit ?? 0) / 4),
    attackIntervalMs: Math.round(base.attackIntervalMs / (1 + (m.attackSpeed ?? 0) / 100)),
    moveSpeed: base.moveSpeed * (1 + (m.moveSpeed ?? 0) / 100),
    exp: quarryExp[peer] ?? base.exp, reputation: base.reputation,
    // 只調整卷軸獵物這一筆，讓 1 倍掉寶時稀有度基準機率乘比例恰為 1。
    loot: { entries: [{ itemId: scrollId, ratio: 1 / rarityRules[items[scrollId].rarity].baseChance }] },
  }
}

export const huntKinds: MonsterKinds = {
  ...monsterKinds,
  ...Object.fromEntries(hunts.map((hunt, index) => [hunt.kind, quarry(hunt, sites[index][4])])),
}

// 依原地圖入口的最短步數配置，淺處群的最遠距離必須小於深處群的最近距離。
const shallow = new Set([
  'road-bandit', 'bone-archer', 'exile-blade', 'ember-marksman',
  'ash-moth', 'reed-eye', 'clay-shell', 'thorn-marten', 'bone-swordsman', 'scorch-fang', 'cinder-crow',
  'glass-mantis', 'shade-civet', 'gilt-carapace', 'lotus-bear', 'smoke-orchid',
  'basalt-ox', 'rust-talon', 'ember-gazelle', 'iron-stupa', 'moon-horn',
  'banyan-heart', 'mirror-moon', 'harbor-bulwark',
])

export const huntWorld: World = {
  ...world,
  zones: world.zones.map(zone => {
    const local = hunts.filter(h => zoneAt(world, h.mapId, h.at) === zone)
    return {
      ...zone,
      shallow: [...zone.shallow, ...local.filter(h => shallow.has(h.formId)).map(h => h.kind)],
      deep: [...zone.deep, ...local.filter(h => !shallow.has(h.formId)).map(h => h.kind)],
    }
  }),
  maps: Object.fromEntries(Object.entries(world.maps).map(([id, map]) => {
    const extra = hunts.filter(h => h.mapId === id).map(({ kind, at }) => ({ kind, at, timerId: kind }))
    return [id, extra.length ? { ...map, monsterSpawns: [...map.monsterSpawns, ...extra] } : map]
  })),
}
