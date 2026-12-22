import { skeletonForms } from '../data/art'

// 依立繪的體態與武器分組。獵物使用形態 id，同伴依自己的圖而非借用數值的怪物。
const groups = {
  wing: [
    'rift-drake', 'fallen-gargoyle', 'surf-gull', 'mirror-moth',
    'reed-finch', 'ink-owl', 'kiln-wasp', 'flute-kite', 'storm-manta', 'psalm-moth', 'altar-griffin',
    'ember-moth', 'ember-crow', 'slag-bat', 'soot-bat', 'glare-bat', 'canyon-vulture',
    'ember-dance', 'ash-moth', 'silk-glider', 'cinder-crow', 'gale-vulture',
  ],
  crawl: [
    'moss-lizard', 'whistle-conch',
    'marsh-hydra', 'rock-centipede', 'salt-snail', 'wick-crab', 'shell-king',
    'wax-snail', 'dusk-gecko', 'web-spinner', 'fork-adder', 'tile-slime', 'bellows-tick', 'grate-lurker',
    'tin-scarab', 'jar-hermit', 'glass-scorpion', 'coal-centipede', 'brine-newt', 'pit-weaver',
    'lotus-leech', 'raft-crab', 'peat-python', 'water-strider', 'shell-croc', 'sail-lizard', 'pearl-serpent',
    'ash-beetle', 'scorch-mantis', 'cinder-spitter', 'rust-claw', 'mine-worm', 'rot-vine',
    'ember-claw', 'glass-mantis', 'gilt-carapace', 'tide-serpent', 'rust-talon', 'thorn-marten',
  ],
  hop: [
    'dewcap', 'burr-mouse', 'leaf-skipper', 'turnip-sprite', 'pollen-puff', 'cactus-hen', 'mudskipper',
    'spore-stilt', 'magma-imp', 'rust-jerboa', 'marsh-frog', 'bog-elder-toad', 'canyon-hare', 'bell-toad',
  ],
  run: [
    'dock-otter', 'beacon-hound',
    'moss-badger', 'thorn-buck', 'shell-pangolin', 'moon-lynx', 'quill-ape', 'chain-rat', 'lock-jaw',
    'wire-hound', 'hellhound', 'oxide-ram', 'quartz-mole', 'razor-ibis', 'gorge-lancer', 'marble-hound', 'ash-fawn',
    'scorch-gazelle', 'ash-wolf', 'cinder-boar', 'ash-packlord', 'bog-bone-beast', 'marsh-egret', 'shore-plover', 'scorch-goat',
    'scorch-kid', 'scorch-fang', 'shade-civet', 'moss-tapir', 'storm-gibbon', 'ember-gazelle',
  ],
  stomp: [
    'drowned-sailor', 'gear-guard', 'valve-colossus', 'backlit-guard', 'last-watchman',
    'bone-guard', 'frost-werewolf',
    'shaggy-fern', 'root-sentry', 'anvil-back', 'chain-warden', 'wheel-reaver', 'blind-driller',
    'pyrite-knight', 'shale-roller', 'basalt-ogre', 'kiln-ogre', 'brown-mane-brute', 'bell-titan', 'slag-golem', 'ash-broodmother',
    'forge-colossus', 'ruin-golem', 'rust-crown-lord', 'vein-colossus', 'snuffed-overseer', 'lamp-golem',
    'cinder-giant', 'clay-shell', 'basalt-ox', 'cinder-titan', 'iron-stupa', 'banyan-heart', 'harbor-bulwark',
    'ash-thrall', 'merc-keep-halberd',
  ],
  float: [
    'ghost-orchid', 'tallow-shade', 'sand-ray', 'lantern-ray', 'dust-djinn', 'canary-ghost', 'ore-bloom', 'rail-haunt',
    'shaft-mourner', 'lodestone-maw', 'bog-lantern', 'willow-wraith', 'wind-sylph', 'mirror-wisp',
    'choir-skull', 'shroud-dancer', 'eclipse-scribe', 'gale-warlock', 'gale-lord', 'wax-mask',
    'smoke-orchid', 'mirror-moon', 'cinder-wisp', 'forge-wraith', 'lamp-wisp',
  ],
  walk: [
    'hook-raider', 'pitch-burner', 'severed-captain', 'tide-caller', 'flameless-keeper',
    'bone-swordsman', 'exile-blade', 'gray-werewolf',
    'salt-mummy', 'slag-seer', 'mirage-witch', 'eel-knave', 'wax-acolyte', 'relic-thief', 'ember-miner',
    'wind-eroded-soldier', 'ash-priest', 'dimlight-knight', 'dimlight-highpriest',
    'lotus-bear', 'wind-duelist', 'knell-knight', 'saffron-tiger', 'merc-hearth-blade', 'merc-ferry-spear', 'merc-port-pike',
  ],
  draw: [
    'pier-arbalist',
    'road-bandit', 'bone-archer', 'ember-marksman',
    'nut-slinger', 'veil-hunter', 'riveter', 'scrap-scout', 'sedge-archer', 'cliff-slinger',
    'reed-eye', 'kite-rider', 'ivory-quill', 'coral-stalker', 'aurora-archer', 'moon-horn', 'sun-plume',
    'merc-hearth-bow', 'merc-ferry-crossbow', 'merc-keep-marksman', 'merc-port-arbalist',
  ],
}

export type Gait = keyof typeof groups
const gaits = new Map<string, Gait>()
for (const gait of Object.keys(groups) as Gait[]) {
  for (const kind of groups[gait]) gaits.set(kind, gait)
}
export function gaitOf(kind: string): Gait | undefined {
  return gaits.get(skeletonForms.get(kind) ?? kind)
}
