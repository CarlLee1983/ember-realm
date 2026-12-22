import { monsterScale } from '../data/art'

export const drakeScale = 1.5
export const houndScale = .85

// 以單手劍守爐衛（待機高約 52 世界像素）為參照，保留原畫的身形和各姿勢的伸展。
// 同一物種的底圖、整身動作與受擊共用一個基準比例；一般怪於 create 時再疊加 ±7% 個體微差異。
const sizes: readonly [scale: number, kinds: string[]][] = [
  // 小蟲、鼠雀與精怪：由 0.43 適度放大至 0.50，提升場上辨識度與點擊手感。
  [.50, [
    'ash-beetle', 'ember-moth', 'burr-mouse', 'reed-finch', 'shore-plover', 'leaf-skipper', 'bellows-tick',
    'tin-scarab', 'kiln-wasp', 'psalm-moth', 'pollen-puff', 'canary-ghost', 'lotus-leech', 'hunt-ash-moth',
  ]],
  [.54, [
    'dewcap', 'wax-snail', 'turnip-sprite', 'dusk-gecko', 'chain-rat', 'canyon-hare',
    'mudskipper', 'brine-newt', 'quartz-mole', 'marsh-frog', 'ember-crow',
    'slag-bat', 'soot-bat', 'glare-bat',
  ]],
  // 幼獸、小型爬蟲、展翅的鳥與輕巧的靈體。
  [.58, [
    'dock-otter', 'mirror-moth',
    'ash-fawn', 'scorch-kid', 'rust-jerboa', 'moss-badger', 'nut-slinger', 'cactus-hen',
    'water-strider', 'salt-snail', 'surf-gull', 'wick-crab',
    'jar-hermit', 'tile-slime', 'raft-crab', 'ore-bloom', 'ghost-orchid', 'wind-sylph', 'bog-lantern',
    'mirror-wisp', 'choir-skull', 'ink-owl', 'flute-kite', 'hunt-glass-mantis', 'hunt-thorn-marten', 'hunt-silk-glider',
    'hunt-cinder-crow', 'hunt-shade-civet',
  ]],
  // 獵犬、成羚與中型獸。
  [.64, [
    'moss-lizard', 'whistle-conch',
    'scorch-goat', 'scorch-gazelle',
    'shell-pangolin', 'sail-lizard', 'grate-lurker',
    'sand-ray', 'lantern-ray', 'spore-stilt', 'marsh-egret', 'magma-imp', 'shaggy-fern',
    'tallow-shade', 'hunt-bell-toad', 'hunt-wax-mask',
    'hunt-smoke-orchid', 'hunt-ember-gazelle', 'hunt-aurora-archer',
    'hunt-mirror-moon', 'hunt-moon-horn', 'hunt-sun-plume',
  ]],
  // 輕型人形、骷髏劍弓與相近體態。
  [.70, [
    'hook-raider', 'pier-arbalist', 'pitch-burner', 'tide-caller', 'flameless-keeper',
    'rust-skeleton', 'bow-skeleton', 'hunt-bone-swordsman', 'hunt-road-bandit', 'hunt-bone-archer', 'hunt-exile-blade', 'hunt-ember-marksman',
    'shale-roller',
    'rot-vine', 'rail-haunt', 'dust-djinn', 'ember-miner',
    'mirage-witch', 'eclipse-scribe', 'dimlight-knight', 'shroud-dancer', 'willow-wraith',
    'hunt-moss-tapir', 'hunt-storm-gibbon', 'hunt-tide-serpent',
    'hunt-kite-rider', 'hunt-ivory-quill', 'hunt-reed-eye', 'hunt-coral-stalker',
    'hunt-wind-duelist', 'hunt-knell-knight', 'hunt-gale-vulture', 'wind-eroded-soldier',
  ]],
  // 重裝人形、盾兵與祭司。
  [.75, [
    'drowned-sailor', 'gear-guard', 'backlit-guard',
    'hunt-gray-werewolf', 'hunt-bone-guard', 'shield-skeleton',
    'sedge-archer', 'veil-hunter', 'gale-warlock', 'ash-priest',
    'slag-seer', 'eel-knave', 'gorge-lancer', 'riveter', 'cliff-slinger',
    'wheel-reaver', 'blind-driller', 'pyrite-knight',
    'storm-manta', 'lodestone-maw', 'hunt-clay-shell',
    'hunt-harbor-bulwark',
  ]],
  // 矮身或前傾輪廓的人形補償檔。
  [.84, ['salt-mummy', 'chain-warden', 'shaft-mourner', 'relic-thief', 'scrap-scout', 'wax-acolyte']],
  // 頭頂略高於守爐衛的壯漢，站姿不含木棒約 64 世界像素。
  [.74, ['brown-mane-brute']],
  // 掠食獸依輪廓分級；野狼底標 0.78 確保即使 -7% 個體仍維持名牌退讓間距。
  [.78, ['ash-wolf', 'beacon-hound', 'wire-hound', 'lock-jaw', 'fork-adder', 'coal-centipede', 'canyon-vulture', 'cinder-spitter']],
  [.83, ['scorch-mantis', 'moon-lynx', 'rust-claw', 'peat-python', 'mine-worm', 'marble-hound', 'razor-ibis', 'pearl-serpent', 'hunt-ember-claw', 'hunt-rust-talon']],
  [houndScale, ['hellhound']],
  [.88, ['cinder-boar', 'thorn-buck', 'quill-ape', 'oxide-ram', 'bog-bone-beast', 'altar-griffin', 'hunt-saffron-tiger', 'hunt-scorch-fang', 'hunt-lotus-bear']],
  // 重獸與石像傀儡。
  [.86, [
    'hunt-frost-werewolf',
    'slag-golem', 'ruin-golem', 'lamp-golem', 'root-sentry', 'anvil-back',
    'hunt-basalt-ox', 'hunt-iron-stupa', 'hunt-banyan-heart',
  ]],
  // 食人魔與重型巨像，低於首領底標高度。
  [.90, ['basalt-ogre', 'kiln-ogre']],
  [.92, ['vein-colossus', 'cinder-giant', 'bell-titan', 'hunt-cinder-titan']],
  [.95, ['glass-scorpion', 'shell-croc', 'hunt-gilt-carapace']],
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

// 口部吐息偏移或精準輪廓裁切直接依賴基準比例的物種，不疊加個體縮放。
const fixedScaleKinds = new Set([
  'rift-drake', 'hellhound',
  'web-spinner', 'pit-weaver', 'rock-centipede', 'marsh-hydra', 'fallen-gargoyle',
])

function hashKindId(kind: string, id: number): number {
  let h = Math.imul(id + 37, 0x9e3779b1)
  for (let i = 0; i < kind.length; i++) {
    h = Math.imul(h ^ kind.charCodeAt(i), 16777619)
  }
  return (h ^ (h >>> 16)) >>> 0
}

/** 計算個別怪物實例的確定性縮放：一般怪 ±7% 細微個體差異，首領與精準吐息／輪廓怪保持基準。 */
export function instanceScale(kind: string, id: number, boss = false): number {
  const base = monsterSizes.get(kind) ?? 0.58
  if (boss || fixedScaleKinds.has(kind)) return base
  const ratio = 0.93 + (hashKindId(kind, id) % 15) / 100
  return Math.round(base * ratio * 1000) / 1000
}
