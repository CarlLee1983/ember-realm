export type PatrolHabitId = 'flutter' | 'critter' | 'prowl' | 'sentry' | 'heavy' | 'boss'

export interface PatrolProfile {
  readonly habit: PatrolHabitId
  /** 單次漫步可連走的最多格數（實際每輪在 1..maxSteps 間依確定性節奏決定）。 */
  readonly maxSteps: 1 | 2 | 3
  /** 到達後的停頓區間 [pauseMinMs, pauseMinMs + pauseSpanMs)。 */
  readonly pauseMinMs: number
  readonly pauseSpanMs: number
  /** 巡邏速度倍率與上下限（首領固定速度 1.0）。 */
  readonly speedFactor: number
  readonly minSpeed: number
  readonly maxSpeed: number
  /** 是否允許斜向漫步（無牆角阻擋時）。 */
  readonly diagonal: boolean
  /** 大陸開放空間的額外漫步半徑加成（室內／地城／獨立副本與合成圖固定為 0）。 */
  readonly overlandBonusRadius: 0 | 1 | 2
}

export const patrolProfiles: Readonly<Record<PatrolHabitId, PatrolProfile>> = {
  // 振翅與漂浮靈體：短停頓、輕快靈活、斜向滑行。
  flutter: {
    habit: 'flutter',
    maxSteps: 2,
    pauseMinMs: 380,
    pauseSpanMs: 650,
    speedFactor: 0.60,
    minSpeed: 1.35,
    maxSpeed: 2.0,
    diagonal: true,
    overlandBonusRadius: 1,
  },
  // 小蟲、幼獸與小型兩棲爬蟲：細碎短停、輕快轉向。
  critter: {
    habit: 'critter',
    maxSteps: 2,
    pauseMinMs: 550,
    pauseSpanMs: 950,
    speedFactor: 0.52,
    minSpeed: 1.25,
    maxSpeed: 1.85,
    diagonal: true,
    overlandBonusRadius: 1,
  },
  // 掠食獸與奔走獸群：連走 2–3 格、活動範圍較廣。
  prowl: {
    habit: 'prowl',
    maxSteps: 3,
    pauseMinMs: 900,
    pauseSpanMs: 1300,
    speedFactor: 0.54,
    minSpeed: 1.3,
    maxSpeed: 2.0,
    diagonal: true,
    overlandBonusRadius: 2,
  },
  // 人形衛兵、骷髏、弓手與法師：步伐穩健、適度駐足警戒。
  sentry: {
    habit: 'sentry',
    maxSteps: 2,
    pauseMinMs: 1100,
    pauseSpanMs: 1500,
    speedFactor: 0.48,
    minSpeed: 1.2,
    maxSpeed: 1.7,
    diagonal: true,
    overlandBonusRadius: 1,
  },
  // 石像傀儡、食人魔、巨人與重甲巨獸：沉緩步伐、長時間停頓、正交行進。
  heavy: {
    habit: 'heavy',
    maxSteps: 2,
    pauseMinMs: 1600,
    pauseSpanMs: 1800,
    speedFactor: 0.40,
    minSpeed: 1.0,
    maxSpeed: 1.45,
    diagonal: false,
    overlandBonusRadius: 1,
  },
  // 首領：沉穩單格巡視、固定速度 1.0、維持原有 2 格半徑與停頓節奏。
  boss: {
    habit: 'boss',
    maxSteps: 1,
    pauseMinMs: 1500,
    pauseSpanMs: 1100,
    speedFactor: 0,
    minSpeed: 1.0,
    maxSpeed: 1.0,
    diagonal: true,
    overlandBonusRadius: 0,
  },
}

// 未知合成測試物種（passive / guard / tame）的相容基準，保留既有測試的精準時序與正交單格契約。
const fallbackProfile: PatrolProfile = {
  habit: 'sentry',
  maxSteps: 1,
  pauseMinMs: 600,
  pauseSpanMs: 1100,
  speedFactor: 0.48,
  minSpeed: 1.2,
  maxSpeed: 2.0,
  diagonal: false,
  overlandBonusRadius: 0,
}

const habitMembers: Readonly<Partial<Record<PatrolHabitId, readonly string[]>>> = {
  flutter: [
    'ember-moth', 'ember-crow', 'slag-bat', 'soot-bat', 'glare-bat', 'canyon-vulture',
    'reed-finch', 'ink-owl', 'kiln-wasp', 'flute-kite', 'storm-manta', 'psalm-moth',
    'surf-gull', 'mirror-moth', 'rift-drake', 'fallen-gargoyle', 'altar-griffin',
    'ash-moth', 'silk-glider', 'cinder-crow', 'gale-vulture',
    'ghost-orchid', 'tallow-shade', 'sand-ray', 'lantern-ray', 'dust-djinn',
    'canary-ghost', 'ore-bloom', 'rail-haunt', 'shaft-mourner', 'lodestone-maw',
    'bog-lantern', 'willow-wraith', 'wind-sylph', 'mirror-wisp', 'choir-skull',
    'shroud-dancer', 'eclipse-scribe', 'gale-warlock', 'smoke-orchid', 'mirror-moon',
    'wax-mask', 'pollen-puff',
  ],
  critter: [
    'ash-beetle', 'burr-mouse', 'leaf-skipper', 'turnip-sprite', 'dewcap', 'wax-snail',
    'dusk-gecko', 'chain-rat', 'canyon-hare', 'mudskipper', 'brine-newt', 'quartz-mole',
    'marsh-frog', 'cactus-hen', 'spore-stilt', 'rust-jerboa', 'bell-toad', 'tile-slime',
    'bellows-tick', 'tin-scarab', 'jar-hermit', 'salt-snail', 'wick-crab', 'raft-crab',
    'water-strider', 'lotus-leech', 'moss-lizard', 'whistle-conch', 'ash-fawn', 'scorch-kid',
    'moss-badger', 'shore-plover', 'dock-otter', 'glass-mantis', 'shade-civet',
    'thorn-marten', 'magma-imp', 'rot-vine', 'grate-lurker', 'shell-pangolin',
  ],
  prowl: [
    'ash-wolf', 'beacon-hound', 'wire-hound', 'hellhound', 'lock-jaw', 'moon-lynx',
    'cinder-boar', 'thorn-buck', 'quill-ape', 'oxide-ram', 'bog-bone-beast', 'scorch-goat',
    'scorch-gazelle', 'ember-gazelle', 'scorch-mantis', 'cinder-spitter', 'rust-claw',
    'glass-scorpion', 'coal-centipede', 'rock-centipede', 'mine-worm', 'fork-adder',
    'peat-python', 'pearl-serpent', 'marsh-hydra', 'web-spinner', 'pit-weaver',
    'shell-croc', 'sail-lizard', 'marble-hound', 'razor-ibis', 'marsh-egret',
    'saffron-tiger', 'scorch-fang', 'lotus-bear', 'ember-claw', 'rust-talon',
    'moss-tapir', 'storm-gibbon', 'tide-serpent', 'gray-werewolf', 'frost-werewolf',
    'gilt-carapace',
  ],
  sentry: [
    'rust-skeleton', 'shield-skeleton', 'bow-skeleton',
    'bone-swordsman', 'bone-guard', 'bone-archer', 'road-bandit', 'exile-blade',
    'ember-marksman', 'hook-raider', 'pier-arbalist', 'pitch-burner', 'tide-caller',
    'flameless-keeper', 'drowned-sailor', 'gear-guard', 'backlit-guard',
    'salt-mummy', 'slag-seer', 'mirage-witch', 'eel-knave', 'wax-acolyte', 'relic-thief',
    'ember-miner', 'wind-eroded-soldier', 'ash-priest', 'dimlight-knight', 'nut-slinger',
    'sedge-archer', 'veil-hunter', 'riveter', 'scrap-scout', 'cliff-slinger',
    'gorge-lancer', 'wheel-reaver', 'blind-driller', 'pyrite-knight', 'chain-warden',
    'reed-eye', 'kite-rider', 'ivory-quill', 'coral-stalker', 'aurora-archer',
    'moon-horn', 'sun-plume', 'wind-duelist', 'knell-knight',
  ],
  heavy: [
    'slag-golem', 'ruin-golem', 'lamp-golem', 'root-sentry', 'anvil-back',
    'basalt-ogre', 'kiln-ogre', 'brown-mane-brute', 'vein-colossus', 'cinder-giant', 'bell-titan',
    'shale-roller', 'shaggy-fern', 'clay-shell', 'basalt-ox', 'cinder-titan',
    'iron-stupa', 'banyan-heart', 'harbor-bulwark',
  ],
}

const kindHabit = new Map<string, PatrolHabitId>()
for (const habit of Object.keys(habitMembers) as PatrolHabitId[]) {
  for (const kind of habitMembers[habit] ?? []) kindHabit.set(kind, habit)
}

/** 依怪物種類、是否為首領回傳生態遊走習性設定。 */
export function patrolProfileOf(kind: string, boss: boolean): PatrolProfile {
  if (boss) return patrolProfiles.boss
  const normalized = kind.startsWith('hunt-') ? kind.slice(5) : kind
  const habit = kindHabit.get(kind) ?? kindHabit.get(normalized)
  return habit ? patrolProfiles[habit] : fallbackProfile
}
