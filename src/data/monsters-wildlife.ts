import { huntingSpecialties } from './hunting-specialties'
import { items } from './items'
import { rarityRules, type LootTable } from './loot'
import type { MonsterKinds, MonsterSpell, OrdinaryMonsterKind } from './monsters'

type Hex = 'slow' | 'sleep' | 'bind' | 'dot' | 'silence'
type Tactic = 'guard' | 'swift' | 'brawl' | 'shot' | 'reach' | 'sniper' | 'ambush' | 'volley' | 'pierce' | 'slam' | 'breath' | 'fire-breath' | 'cast' | Hex
const hexes = { slow: '減速', sleep: '睡眠', bind: '束縛', dot: '持續傷害', silence: '沉默' }

function tactics(base: OrdinaryMonsterKind, tactic: Tactic, skillName: string): Partial<OrdinaryMonsterKind> {
  const ranged = (range: number) => ({ range, attackIntervalMs: base.attackIntervalMs + 200 })
  const spell = (skill: MonsterSpell['skill']): MonsterSpell[] => [{ chance: 0.35, cooldownMs: 7200, skill }]
  const cast = { mpCost: 0, cooldownMs: 0, castMs: 1000, range: 4 }
  switch (tactic) {
    case 'guard': return { defense: base.defense + 1, statusImmune: ['sleep'], moveSpeed: 2 }
    case 'swift': return { moveSpeed: base.moveSpeed + 1, dodge: base.dodge + 3 }
    case 'brawl': return { hit: base.hit + 3, statusResist: { stun: 20 } }
    case 'shot': return ranged(3)
    case 'reach': return { range: 2, statusResist: { bind: 35 } }
    case 'sniper': return { ...ranged(5), hit: base.hit + 5 }
    case 'ambush': return { moveSpeed: base.moveSpeed + 1, seesThroughStealth: true, statusResist: { slow: 25 } }
    case 'volley': return {
      ...ranged(3),
      spells: spell({ ...cast, name: skillName, description: '重擊目標與周圍一格的敵人', shape: { kind: 'target-circle', radius: 1, maxTargets: 3 }, effect: { kind: 'strike', damageMultiplier: 1.1, hitBonus: 5 } }),
    }
    case 'pierce': return {
      spells: spell({
        ...cast, name: skillName, description: '沿直線撕開四格地面，向兩側閃避可躲開穿刺',
        shape: { kind: 'line', length: 4, width: 1, maxTargets: 3 },
        effect: { kind: 'strike', damageMultiplier: 1.2, hitBonus: 5 },
      }),
    }
    case 'slam': return {
      spells: spell({
        ...cast, name: skillName, description: '收翼砸向地面，重擊周圍兩格的敵人',
        range: 2, castMs: 1200, shape: { kind: 'self-circle', radius: 2, maxTargets: 3 },
        effect: { kind: 'strike', damageMultiplier: 1.2, hitBonus: 5 },
      }),
    }
    case 'fire-breath': return {
      spells: [{
        opening: true, chance: 1, cooldownMs: 7200,
        skill: {
          ...cast, name: skillName, description: '朝鎖定的方向噴出四格獄火，側移可避開吐息',
          castMs: 1200, spell: true, shape: { kind: 'line', length: 4, width: 1, maxTargets: 4 },
          effect: { kind: 'magic-damage', power: Math.round(base.attack * 1.2) },
        },
      }],
    }
    case 'breath': return {
      moveSpeed: base.moveSpeed + 1,
      spells: spell({
        ...cast, name: skillName, description: '朝目標所在格吐出灼風，波及周圍一格，離開風圈即可避開',
        castMs: 1200, spell: true, shape: { kind: 'target-circle', radius: 1, maxTargets: 3 },
        effect: { kind: 'magic-damage', power: Math.round(base.attack * 1.2) },
      }),
    }
    case 'cast': return {
      ...ranged(4),
      spells: spell({ ...cast, name: skillName, description: '瞄準腳下的格子造成魔法傷害', spell: true, effect: { kind: 'magic-damage', power: Math.round(base.attack * 1.2) } }),
    }
    default: return {
      spells: spell({
        ...cast, name: skillName, description: '使目標陷入' + hexes[tactic], spell: tactic !== 'dot' && tactic !== 'bind',
        effect: { kind: 'status', status: tactic, target: 'enemy', successPercent: 65,
          durationMs: tactic === 'dot' || tactic === 'slow' ? 3000 : 1500,
          strength: tactic === 'slow' ? 20 : tactic === 'dot' ? Math.ceil(base.attack / 6) : undefined },
      }),
    }
  }
}

// 獵場增密後，依原型調整一般怪的經驗與重生。近野外保留 1 倍經驗四捨五入後至少 1 點。
function huntingRewards(template: string, base: OrdinaryMonsterKind): Partial<OrdinaryMonsterKind> {
  switch (template) {
    case 'ash-beetle': case 'ember-moth': return { exp: 0.5, respawnMs: 100_000 }
    case 'scorch-mantis': return { exp: 0.7, respawnMs: 100_000 }
    case 'ash-wolf': case 'ember-crow': case 'cinder-spitter': case 'cinder-boar':
      return { exp: base.exp * 0.7, respawnMs: 80_000 }
    case 'magma-imp': case 'slag-bat': return { exp: base.exp * 0.7, respawnMs: 100_000 }
    case 'slag-golem': return { exp: 72, respawnMs: 100_000 }
    case 'mine-worm': case 'glare-bat': case 'vein-colossus': case 'ember-miner':
      return { exp: base.exp * 0.7 }
    case 'canyon-vulture': case 'scorch-goat': return { exp: base.exp * 0.6 }
    case 'wind-eroded-soldier': case 'gale-warlock': return { exp: base.exp * 0.75 }
    case 'lamp-golem': case 'ash-priest': case 'dimlight-knight': case 'cinder-giant':
      return { exp: base.exp * 0.84 }
    default: return {}
  }
}

// 地城 1F 大廳的骷髏成群主動追擊；單挑約 3 秒收掉，單隻收穫跟著調低。
export const crowdSkeletons: readonly string[] = ['rust-skeleton', 'shield-skeleton', 'bow-skeleton']
// 站定守位：巡邏會把靠入口的哨位帶進出生點視野。
const skeletonBase = { respawnMs: 35_000, idlePatrol: false, reputation: 3 } as const
// 掉寶比例減半，多數裝備剛好停在稀有度機率帶下緣。
const skeletonDropScale = 0.5

// 褐鬃蠻妖約 5.3 秒打倒，牠替下的南段淺處怪平均約 8.6 秒，經驗、金幣與掉寶照這個比例給。
const bruteDropScale = 0.62

const bruteSmash: MonsterSpell = {
  chance: 0.3,
  cooldownMs: 8000,
  skill: {
    name: '掄棒重砸', description: '高舉釘鐵木棒砸向身周，重擊周圍一格的敵人；走出地面裂痕的範圍就躲得掉，暈眩可以打斷',
    mpCost: 0, cooldownMs: 0, castMs: 1000, shape: { kind: 'self-circle', radius: 1, maxTargets: 3 },
    effect: { kind: 'strike', damageMultiplier: 1.8, hitBonus: 10 },
  },
}

// 掉寶比例同乘一個倍數，低到稀有度機率帶下緣就停住。
function scaledLoot({ entries, gold }: LootTable, scale: number, coins: { min: number; max: number }): LootTable {
  return {
    entries: entries.map(entry => {
      const { baseChance, band } = rarityRules[items[entry.itemId]!.rarity]
      return { ...entry, ratio: Math.max((entry.ratio ?? 1) * scale, band.min / baseChance) }
    }),
    gold: gold && { ...gold, ...coins },
  }
}

// 任務道具與變身卷軸仍由原本的指定種類掉落。
export function wildlife(kinds: MonsterKinds): MonsterKinds {
  function species(name: string, template: string, sightRange: number, tactic: Tactic, skillName = ''): OrdinaryMonsterKind {
    const base = kinds[template]
    if (!base || base.boss || base.tame || !base.loot) throw new Error(name + ' 需要同區的一般怪資料')
    const entries = base.loot.entries.filter(({ itemId }) => itemId !== 'rust-claw-shard' && itemId !== 'dead-wick' && !itemId.startsWith('transform-scroll-'))
    // 地城淺處的獸脂燭魂與鹽封屍掉燈杖，其餘掉雙刃。兩者共用同一個掉落欄位。
    if (template === 'magma-imp' || template === 'slag-bat') {
      const weapon = tactic === 'cast' || tactic === 'silence' ? 'slag-lampstaff' : 'slag-knives'
      entries.push({ itemId: weapon, ratio: 0.5 }, { itemId: 'slag-whirl', ratio: 0.7 })
    }
    return {
      ...base, name, behaviour: sightRange ? 'aggressive' : 'passive', sightRange,
      loot: { ...base.loot, entries },
      range: 1, spells: undefined, statusImmune: undefined, statusResist: undefined, seesThroughStealth: undefined,
      ...tactics(base, tactic, skillName),
      ...huntingRewards(template, base),
    }
  }

  function skeleton(name: string, template: string, tactic: Tactic, coins: { min: number; max: number }, stats: Partial<OrdinaryMonsterKind>): OrdinaryMonsterKind {
    const base = species(name, template, 4, tactic)
    return { ...base, ...skeletonBase, ...stats, loot: scaledLoot(base.loot!, skeletonDropScale, coins) }
  }

  function brute(): OrdinaryMonsterKind {
    const base = species('褐鬃蠻妖', 'magma-imp', 5, 'brawl')
    return {
      ...base, spells: [bruteSmash], maxHp: 130, attack: 44, defense: 2, dodge: 5, magicResist: 6,
      moveSpeed: 3, attackIntervalMs: 2200, leashRange: 12, exp: 16, reputation: 3, respawnMs: 80_000, statusResist: undefined,
      loot: scaledLoot(base.loot!, bruteDropScale, { min: 11, max: 21 }),
    }
  }

  const roster: Record<string, OrdinaryMonsterKind> = {
    // 近野外
    'dewcap': species('露珠菇', 'ash-beetle', 0, 'guard'),
    'burr-mouse': species('刺果鼠', 'ember-moth', 0, 'swift'),
    'leaf-skipper': species('剪葉蝗', 'ash-beetle', 0, 'swift'),
    'wax-snail': species('蜜殼蝸牛', 'ember-moth', 0, 'guard'),
    'turnip-sprite': species('蘿根精', 'ash-beetle', 0, 'brawl'),
    'reed-finch': species('蘆箭雀', 'ember-moth', 0, 'shot'),
    'dusk-gecko': species('晚霞壁虎', 'ash-beetle', 0, 'swift'),
    'pollen-puff': species('花粉絨球', 'ember-moth', 0, 'slow', '緩粉'),
    'moss-badger': species('苔背獾', 'scorch-mantis', 0, 'brawl'),
    'thorn-buck': species('荊角鹿', 'scorch-mantis', 0, 'swift'),
    'shell-pangolin': species('栗甲穿山獸', 'scorch-mantis', 0, 'guard'),
    // 野外深處
    'web-spinner': species('織網蛛', 'ash-wolf', 0, 'bind', '蛛網'),
    'nut-slinger': species('松實投手', 'ember-crow', 0, 'shot'),
    'ghost-orchid': species('幽蘭妖', 'cinder-spitter', 0, 'sleep', '蘭香'),
    'fork-adder': species('岔尾蝰', 'ash-wolf', 0, 'dot', '蛇毒'),
    'ink-owl': species('墨羽梟', 'ember-crow', 0, 'silence', '鴞鳴'),
    'shaggy-fern': species('蕨毛怪', 'cinder-spitter', 0, 'guard'),
    'moon-lynx': species('月斑猞猁', 'cinder-boar', 3, 'ambush'),
    'root-sentry': species('盤根衛', 'cinder-boar', 0, 'bind', '根牢'),
    'quill-ape': species('針鬃猿', 'cinder-boar', 0, 'volley', '針鬃猿散擊'),
    'veil-hunter': species('霧披獵手', 'cinder-boar', 0, 'sniper'),
    // 地城
    'rust-skeleton': skeleton('鏽劍骷髏', 'slag-bat', 'brawl', { min: 6, max: 10 }, {
      maxHp: 60, attack: 40, defense: 3, dodge: 5, magicResist: 10, moveSpeed: 4, exp: 5.4,
    }),
    'shield-skeleton': skeleton('斷盾骷髏', 'magma-imp', 'guard', { min: 8, max: 16 }, {
      maxHp: 72, attack: 41, defense: 5, dodge: 3, magicResist: 10, attackIntervalMs: 2000, exp: 6.8,
    }),
    'bow-skeleton': skeleton('殘弓骷髏', 'slag-bat', 'shot', { min: 6, max: 10 }, {
      maxHp: 60, attack: 37, defense: 3, dodge: 6, magicResist: 10, moveSpeed: 3, attackIntervalMs: 2200, exp: 5.4,
    }),
    'brown-mane-brute': brute(),
    'chain-rat': species('鏈尾鼠', 'magma-imp', 0, 'swift'),
    'tile-slime': { ...species('釉磚泥怪', 'slag-bat', 0, 'slow', '釉泥'), magicResist: 2 },
    'bellows-tick': species('風箱蜱', 'magma-imp', 0, 'dot', '吸血'),
    'tallow-shade': { ...species('獸脂燭魂', 'slag-bat', 0, 'cast', '冷燭'), maxHp: 210, attack: 42, defense: 11, magicResist: 8, exp: 50 },
    'lock-jaw': species('鎖齒獸', 'magma-imp', 0, 'guard'),
    'grate-lurker': { ...species('柵下潛伏者', 'slag-bat', 0, 'reach'), magicResist: 2 },
    'kiln-wasp': { ...species('窯蜂', 'magma-imp', 0, 'shot'), maxHp: 200, attack: 42, defense: 11, exp: 46 },
    'salt-mummy': { ...species('鹽封屍', 'slag-bat', 0, 'silence', '鹽封'), maxHp: 230, attack: 44, defense: 12, magicResist: 7, exp: 54 },
    'kiln-ogre': {
      ...species('爐腹食人魔', 'slag-golem', 0, 'brawl'),
      maxHp: 315, attack: 56, defense: 5, magicResist: 5,
      moveSpeed: 2, attackIntervalMs: 3600, exp: 68, respawnMs: 50_000,
    },
    'riveter': species('鉚釘射手', 'slag-golem', 3, 'sniper'),
    'anvil-back': species('砧背獸', 'slag-golem', 3, 'guard'),
    'chain-warden': species('鎖獄衛', 'slag-golem', 0, 'bind', '獄鏈'),
    hellhound: { ...species('地獄犬', 'slag-golem', 2, 'fire-breath', '獄火吐息'), exp: 80, idlePatrol: false },
    'slag-seer': species('渣晶先知', 'slag-golem', 0, 'cast', '碎晶'),
    // 鏽蝕荒原
    'tin-scarab': { ...species('錫翅金龜', 'rust-claw', 0, 'guard'), defense: 17, magicResist: 10 },
    'sand-ray': species('砂鰩', 'soot-bat', 0, 'swift'),
    'cactus-hen': species('仙掌雉', 'rust-claw', 0, 'volley', '仙掌雉散擊'),
    'jar-hermit': { ...species('陶罐寄居蟹', 'soot-bat', 0, 'guard'), magicResist: 10 },
    'dust-djinn': species('塵旋靈', 'rust-claw', 0, 'cast', '砂暴'),
    'wire-hound': species('線鬃犬', 'soot-bat', 3, 'ambush'),
    'glass-scorpion': { ...species('玻砂蠍', 'rust-claw', 0, 'dot', '尾針'), defense: 16, magicResist: 10 },
    'scrap-scout': species('拾荒斥候', 'ruin-golem', 0, 'sniper'),
    'wheel-reaver': species('輪鋸劫匪', 'ruin-golem', 3, 'reach'),
    'oxide-ram': species('銅綠撞羊', 'ruin-golem', 0, 'guard'),
    'mirage-witch': species('蜃影女巫', 'ruin-golem', 0, 'sleep', '蜃夢'),
    // 熄火礦坑
    'quartz-mole': species('晶爪鼴', 'mine-worm', 3, 'swift'),
    'coal-centipede': { ...species('煤節蜈蚣', 'glare-bat', 3, 'dot', '螯毒'), maxHp: 560, attack: 50, defense: 20, magicResist: 16, exp: 1400 },
    'canary-ghost': species('礦雀亡魂', 'mine-worm', 3, 'silence', '悲鳴'),
    'ore-bloom': { ...species('礦脈花', 'glare-bat', 3, 'shot'), maxHp: 560, attack: 50, defense: 20, magicResist: 16, exp: 1400 },
    'brine-newt': species('鹵水蠑螈', 'mine-worm', 0, 'slow', '鹵霧'),
    'rail-haunt': { ...species('軌道幽車', 'glare-bat', 0, 'bind', '鬼手'), maxHp: 580, attack: 52, defense: 21, magicResist: 16, exp: 1460 },
    'pit-weaver': species('坑道縫蛛', 'mine-worm', 0, 'bind', '縫絲'),
    'blind-driller': { ...species('盲眼鑽工', 'vein-colossus', 3, 'reach'), exp: 2000 },
    'pyrite-knight': { ...species('愚金衛士', 'ember-miner', 3, 'guard'), magicResist: 18, exp: 1760 },
    'shaft-mourner': { ...species('礦井哭女', 'vein-colossus', 0, 'cast', '井哭'), exp: 2000 },
    'rock-centipede': { ...species('噬岩巨蜈', 'vein-colossus', 4, 'pierce', '碎岩穿刺'), magicResist: 20, exp: 2150 },
    'lodestone-maw': { ...species('磁石巨口', 'ember-miner', 0, 'volley', '磁石巨口散擊'), magicResist: 20, exp: 1860 },
    // 灰沼
    'mudskipper': { ...species('泥跳魚', 'marsh-frog', 3, 'swift'), magicResist: 8 },
    'lotus-leech': species('蓮瓣蛭', 'rot-vine', 3, 'dot', '蛭毒'),
    'raft-crab': { ...species('浮萍蟹', 'marsh-frog', 3, 'guard'), magicResist: 8 },
    'sedge-archer': species('莎草弓手', 'rot-vine', 3, 'sniper'),
    'bog-lantern': species('沼燈水母', 'marsh-frog', 0, 'cast', '沼光'),
    'spore-stilt': species('孢囊長腳菌', 'rot-vine', 0, 'sleep', '眠孢'),
    'peat-python': species('泥炭蟒', 'marsh-frog', 0, 'bind', '蟒纏'),
    'water-strider': { ...species('鐮足水黽', 'bog-bone-beast', 3, 'ambush'), magicResist: 12 },
    'eel-knave': species('鰻首刀客', 'bog-bone-beast', 3, 'reach'),
    'willow-wraith': species('垂柳怨靈', 'bog-bone-beast', 0, 'slow', '垂枝'),
    'marsh-hydra': { ...species('九首澤蛇', 'bog-bone-beast', 4, 'dot', '九首毒涎'), range: 2 },
    'shell-croc': { ...species('甲棘鱷', 'bog-bone-beast', 0, 'guard'), magicResist: 12 },
    // 焦風峽谷
    'sail-lizard': species('帆背蜥', 'canyon-vulture', 0, 'swift'),
    'flute-kite': species('笛尾鳶', 'scorch-goat', 3, 'silence', '笛音'),
    'shale-roller': { ...species('頁岩滾獸', 'canyon-vulture', 3, 'guard'), magicResist: 20 },
    'wind-sylph': species('風鈴精', 'scorch-goat', 3, 'slow', '亂風'),
    'cliff-slinger': species('崖居索手', 'canyon-vulture', 0, 'sniper'),
    'rift-drake': species('裂風翼龍', 'wind-eroded-soldier', 4, 'breath', '裂風吐息'),
    'storm-manta': species('雷雲魟', 'wind-eroded-soldier', 3, 'cast', '驚雷'),
    'razor-ibis': species('刃喙䴉', 'gale-warlock', 3, 'ambush'),
    'basalt-ogre': species('玄岩巨漢', 'wind-eroded-soldier', 0, 'guard'),
    'gorge-lancer': species('峽口槍騎', 'gale-warlock', 3, 'reach'),
    // 熄燈聖殿
    'wax-acolyte': species('蠟面侍僧', 'lamp-golem', 0, 'slow', '凝蠟'),
    'psalm-moth': species('詠歌蛾', 'ash-priest', 0, 'sleep', '安魂'),
    'mirror-wisp': species('鏡中靈', 'lamp-golem', 0, 'cast', '鏡光'),
    'pearl-serpent': species('經珠蛇', 'ash-priest', 0, 'dot', '珠毒'),
    'choir-skull': species('合唱顱', 'lamp-golem', 0, 'silence', '合唱'),
    'marble-hound': { ...species('雪石獒', 'ash-priest', 3, 'ambush'), magicResist: 18 },
    'shroud-dancer': species('殮衣舞者', 'dimlight-knight', 3, 'swift'),
    'relic-thief': species('竊聖匿刃', 'cinder-giant', 3, 'ambush'),
    'bell-titan': species('覆鐘力士', 'dimlight-knight', 0, 'guard'),
    'eclipse-scribe': species('蝕月書吏', 'cinder-giant', 0, 'cast', '月蝕'),
    'fallen-gargoyle': species('墮翼石像鬼', 'dimlight-knight', 4, 'slam', '墜翼震地'),
    'altar-griffin': species('玉壇獅鷲', 'dimlight-knight', 0, 'volley', '玉壇獅鷲散擊'),
  }
  for (const [id, rewards] of Object.entries(huntingSpecialties)) {
    const monster = roster[id]
    if (!monster?.loot) throw new Error(id + ' 缺少特產掉落表')
    const entries = monster.loot.entries.map(entry =>
      rewards.includes(entry.itemId) ? { ...entry, ratio: entry.itemId.startsWith('book-') ? 1 : 1.5 } : entry)
    roster[id] = { ...monster, loot: { ...monster.loot, entries } }
  }
  return roster
}
