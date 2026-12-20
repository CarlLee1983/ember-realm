import { monsterScale } from '../data/art'

export const drakeScale = 1.5
export const houndScale = .85

// 以單手劍守爐衛（待機高約 52 世界像素）為參照，保留原畫的身形和各姿勢的伸展。
// 同一物種的底圖、整身動作與受擊共用一個比例。獵物用自己的圖，與玩家變身分開。
const sizes: readonly [scale: number, kinds: string[]][] = [
  // 小蟲、鼠雀與精怪。跳鼠原圖只有 32×38，保留原比例以免難以辨識。
  [.43, [
    'ash-beetle', 'ember-moth', 'burr-mouse', 'reed-finch', 'shore-plover', 'leaf-skipper', 'bellows-tick',
    'tin-scarab', 'kiln-wasp', 'psalm-moth', 'pollen-puff', 'canary-ghost', 'lotus-leech', 'hunt-ash-moth',
  ]],
  [.48, [
    'dewcap', 'wax-snail', 'turnip-sprite', 'dusk-gecko', 'chain-rat', 'canyon-hare',
    'mudskipper', 'brine-newt', 'quartz-mole', 'marsh-frog', 'ember-crow',
    'slag-bat', 'soot-bat', 'glare-bat',
  ]],
  // 幼獸、小型爬蟲、展翅的鳥與輕巧的靈體。
  [.54, [
    'dock-otter', 'mirror-moth',
    'ash-fawn', 'scorch-kid', 'rust-jerboa', 'moss-badger', 'nut-slinger', 'cactus-hen',
    'water-strider', 'salt-snail', 'surf-gull', 'wick-crab',
    'jar-hermit', 'tile-slime', 'raft-crab', 'ore-bloom', 'ghost-orchid', 'wind-sylph', 'bog-lantern',
    'mirror-wisp', 'choir-skull', 'ink-owl', 'flute-kite', 'hunt-glass-mantis', 'hunt-thorn-marten', 'hunt-silk-glider',
    'hunt-cinder-crow', 'hunt-shade-civet',
  ]],
  // 獵犬、狼、成羚與中型獸。
  [.60, [
    'moss-lizard', 'whistle-conch',
    'scorch-goat', 'scorch-gazelle',
    'shell-pangolin', 'sail-lizard', 'grate-lurker',
    'sand-ray', 'lantern-ray', 'spore-stilt', 'marsh-egret', 'magma-imp', 'shaggy-fern',
    'tallow-shade', 'hunt-bell-toad', 'hunt-wax-mask',
    'hunt-smoke-orchid', 'hunt-ember-gazelle', 'hunt-aurora-archer',
    'hunt-mirror-moon', 'hunt-moon-horn', 'hunt-sun-plume',
  ]],
  // 大型四足獸、高挑的人形與相近體態。
  [.67, [
    'hook-raider', 'pier-arbalist', 'pitch-burner', 'tide-caller', 'flameless-keeper',
    'rust-skeleton', 'bow-skeleton', 'hunt-bone-swordsman', 'hunt-road-bandit', 'hunt-bone-archer', 'hunt-exile-blade', 'hunt-ember-marksman',
    'shale-roller',
    'rot-vine', 'rail-haunt', 'dust-djinn', 'ember-miner',
    'mirage-witch', 'eclipse-scribe', 'dimlight-knight', 'shroud-dancer', 'willow-wraith',
    'hunt-moss-tapir', 'hunt-storm-gibbon', 'hunt-tide-serpent',
    'hunt-kite-rider', 'hunt-ivory-quill', 'hunt-reed-eye', 'hunt-coral-stalker',
    'hunt-wind-duelist', 'hunt-knell-knight', 'hunt-gale-vulture', 'wind-eroded-soldier',
  ]],
  [.72, [
    'drowned-sailor', 'gear-guard', 'backlit-guard',
    'hunt-gray-werewolf', 'hunt-bone-guard', 'shield-skeleton',
    'sedge-archer', 'veil-hunter', 'gale-warlock', 'ash-priest',
    'slag-seer', 'eel-knave', 'gorge-lancer', 'riveter', 'cliff-slinger',
    'wheel-reaver', 'blind-driller', 'pyrite-knight',
    'storm-manta', 'lodestone-maw', 'hunt-clay-shell',
    'hunt-harbor-bulwark',
  ]],
  // 重獸、石像與巨靈。
  [.80, [
    'hunt-frost-werewolf',
    'slag-golem', 'ruin-golem', 'lamp-golem', 'root-sentry', 'anvil-back', 'basalt-ogre', 'kiln-ogre',
    'vein-colossus', 'cinder-giant', 'bell-titan', 'hunt-basalt-ox',
    'hunt-cinder-titan', 'hunt-iron-stupa', 'hunt-banyan-heart',
  ]],
  // 這幾張人形原畫較小（待機高約 50 至 58 像素），保留矮身或前傾的輪廓。
  [.84, ['salt-mummy', 'chain-warden', 'shaft-mourner', 'relic-thief', 'scrap-scout', 'wax-acolyte']],
  // 掠食獸依輪廓分級。兩種蛛原畫低矮，展足要能跨過一格。
  [.73, ['ash-wolf', 'beacon-hound', 'wire-hound', 'lock-jaw', 'fork-adder', 'coal-centipede', 'canyon-vulture', 'cinder-spitter']],
  [.79, ['scorch-mantis', 'moon-lynx', 'rust-claw', 'peat-python', 'mine-worm', 'marble-hound', 'razor-ibis', 'pearl-serpent', 'hunt-ember-claw', 'hunt-rust-talon']],
  [houndScale, ['hellhound']],
  [.85, ['cinder-boar', 'thorn-buck', 'quill-ape', 'oxide-ram', 'bog-bone-beast', 'altar-griffin', 'hunt-saffron-tiger', 'hunt-scorch-fang', 'hunt-lotus-bear']],
  [.93, ['glass-scorpion', 'shell-croc', 'hunt-gilt-carapace']],
  [1.25, ['web-spinner', 'rock-centipede']],
  [1.3, ['marsh-hydra', 'fallen-gargoyle']],
  [drakeScale, ['rift-drake']],
  [1.37, ['pit-weaver']],
  // 首領的底圖與動作格已是兩倍尺寸，不再乘一次。
  [.60, Object.keys(monsterScale)],
]

export const monsterSizes: ReadonlyMap<string, number> = new Map(
  sizes.flatMap(([scale, kinds]) => kinds.map(kind => [kind, scale] as const)),
)
