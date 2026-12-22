export const bodies = ['flesh', 'fur', 'hide', 'bone', 'shell', 'metal', 'stone', 'wood', 'glass', 'spirit', 'slime', 'cloth', 'flame', 'wing'] as const
export const strikes = ['blade', 'blunt', 'claw', 'bite', 'arrow', 'spell', 'fist', 'knell'] as const
export const playerBodies = ['thud', 'padded', 'plate'] as const
export type Body = typeof bodies[number] | typeof playerBodies[number]
export type MonsterBody = typeof bodies[number]
export type Strike = typeof strikes[number]
export const cries = ['chitter', 'moan', 'bellow', 'screech', 'hiss', 'rasp', 'rattle'] as const
export type Cry = typeof cries[number]
export interface Profile { body: Body; strike: Strike; rate: number; attackRate?: number; cry?: Cry }

// 同材質依體型與重量配速，巨型低沉、幼獸輕快。獵物與其變身沿用相同音色。
const roster: Record<MonsterBody, readonly [string, Strike, number, Cry?][]> = {
  flesh: [
    ['kiln-ogre', 'blunt', .78, 'bellow'],
    ['lantern-ray', 'spell', .94],
    ['mine-worm', 'bite', .86], ['sand-ray', 'blunt', .98], ['spore-stilt', 'fist', 1.12],
    ['quill-ape', 'arrow', .91], ['peat-python', 'bite', .83, 'hiss'], ['hunt-storm-gibbon', 'fist', .95],
    ['ember-miner', 'blunt', 1.02], ['grate-lurker', 'arrow', 1.06],
  ],
  fur: [
    ['dock-otter', 'bite', 1.14], ['beacon-hound', 'bite', .88, 'rasp'],
    ['hunt-gray-werewolf', 'claw', .9, 'rasp'], ['hunt-frost-werewolf', 'claw', .74, 'bellow'],
    ['brown-mane-brute', 'blunt', .8, 'bellow'],
    ['hellhound', 'bite', .81, 'rasp'], ['ash-wolf', 'bite', 1], ['ash-packlord', 'bite', .79], ['rust-jerboa', 'bite', 1.22],
    ['canyon-hare', 'bite', 1.17], ['burr-mouse', 'bite', 1.24], ['moss-badger', 'claw', 1.03],
    ['moon-lynx', 'claw', .96], ['wire-hound', 'bite', .92], ['chain-rat', 'bite', 1.13],
    ['hunt-thorn-marten', 'claw', 1.15], ['hunt-ember-claw', 'claw', .99], ['hunt-shade-civet', 'claw', 1.08],
    ['hunt-lotus-bear', 'claw', .76], ['hunt-saffron-tiger', 'bite', .87],
  ],
  hide: [
    ['pier-arbalist', 'arrow', 1.03], ['moss-lizard', 'bite', 1.07, 'hiss'],
    ['marsh-hydra', 'bite', .77, 'hiss'],
    ['cinder-spitter', 'spell', 1.05], ['cinder-boar', 'blunt', .9], ['ash-fawn', 'blunt', 1.18],
    ['scorch-gazelle', 'blunt', 1.08], ['rust-claw', 'claw', .98], ['rust-crown-lord', 'claw', .76],
    ['scorch-goat', 'blunt', 1.01], ['scorch-kid', 'blunt', 1.15], ['dusk-gecko', 'bite', 1.22],
    ['thorn-buck', 'blunt', .94], ['fork-adder', 'bite', 1.12, 'hiss'], ['sail-lizard', 'bite', 1.04],
    ['eel-knave', 'blade', 1.09], ['hunt-scorch-fang', 'bite', .87], ['hunt-moss-tapir', 'blunt', .82],
    ['hunt-tide-serpent', 'arrow', .95], ['hunt-rust-talon', 'claw', .91], ['hunt-ember-gazelle', 'blunt', 1.11],
    ['hunt-moon-horn', 'arrow', 1.06], ['merc-hearth-blade', 'blade', .99], ['merc-ferry-crossbow', 'arrow', .97],
    ['merc-keep-marksman', 'arrow', .93], ['merc-port-arbalist', 'arrow', .92],
  ],
  bone: [
    ['hunt-bone-swordsman', 'blade', 1.02, 'rattle'], ['hunt-bone-archer', 'arrow', 1.12, 'rattle'],
    ['hunt-bone-guard', 'blunt', .88, 'rattle'],
    ['rust-skeleton', 'blade', 1.01, 'rattle'], ['bow-skeleton', 'arrow', 1.11, 'rattle'],
    ['shield-skeleton', 'blunt', .87, 'rattle'],
    ['bog-bone-beast', 'bite', .84], ['choir-skull', 'spell', 1.16], ['salt-mummy', 'fist', .95, 'moan'],
    ['hunt-ivory-quill', 'arrow', 1.09],
  ],
  shell: [
    ['whistle-conch', 'blunt', .87],
    ['salt-snail', 'blunt', 1.01], ['wick-crab', 'claw', .93, 'chitter'], ['shell-king', 'blunt', .74, 'rattle'],
    ['rock-centipede', 'bite', .80, 'rattle'],
    ['ash-beetle', 'bite', 1.14], ['scorch-mantis', 'blade', 1.05], ['ash-broodmother', 'bite', .78],
    ['leaf-skipper', 'claw', 1.21], ['wax-snail', 'blunt', 1.12], ['shell-pangolin', 'blunt', .92],
    ['web-spinner', 'bite', 1.11, 'chitter'], ['bellows-tick', 'bite', 1.18], ['jar-hermit', 'claw', 1.02],
    ['coal-centipede', 'bite', .98, 'rattle'], ['pit-weaver', 'bite', 1.07, 'chitter'], ['raft-crab', 'claw', .96],
    ['water-strider', 'blade', 1.16], ['shell-croc', 'bite', .82], ['hunt-clay-shell', 'blunt', .94],
    ['hunt-gilt-carapace', 'claw', .89], ['hunt-coral-stalker', 'arrow', 1.03],
  ],
  metal: [
    ['backlit-guard', 'blade', .92], ['last-watchman', 'blade', .76, 'rattle'],
    ['drowned-sailor', 'blunt', .83, 'moan'], ['gear-guard', 'blunt', .87], ['valve-colossus', 'fist', .73, 'bellow'],
    ['forge-colossus', 'blunt', .75], ['snuffed-overseer', 'blunt', .89], ['dimlight-knight', 'blade', .94],
    ['lock-jaw', 'bite', 1.04], ['riveter', 'arrow', 1.12], ['anvil-back', 'blunt', .82],
    ['chain-warden', 'blunt', .91], ['tin-scarab', 'bite', 1.19], ['wheel-reaver', 'blade', 1.08],
    ['oxide-ram', 'blunt', .88], ['blind-driller', 'arrow', 1.02], ['pyrite-knight', 'blade', .96],
    ['gorge-lancer', 'blade', .99], ['bell-titan', 'blunt', .79, 'bellow'], ['hunt-knell-knight', 'knell', .86],
    ['hunt-iron-stupa', 'blunt', .77], ['hunt-harbor-bulwark', 'blunt', .84], ['merc-ferry-spear', 'blade', 1.01],
    ['merc-keep-halberd', 'blade', .93], ['merc-port-pike', 'blade', .95],
  ],
  stone: [
    ['fallen-gargoyle', 'claw', .78, 'rasp'],
    ['slag-golem', 'blunt', .91], ['ruin-golem', 'blunt', .86], ['vein-colossus', 'blunt', .76],
    ['wind-eroded-soldier', 'blade', .99], ['lamp-golem', 'blunt', .89], ['lodestone-maw', 'bite', .8],
    ['shale-roller', 'blunt', 1.02], ['basalt-ogre', 'blunt', .82, 'bellow'], ['marble-hound', 'bite', 1.08],
    ['hunt-basalt-ox', 'blunt', .84],
  ],
  wood: [
    ['rot-vine', 'blunt', 1.04], ['turnip-sprite', 'fist', 1.21], ['nut-slinger', 'arrow', 1.14],
    ['shaggy-fern', 'claw', 1.08], ['root-sentry', 'blunt', .9], ['hunt-banyan-heart', 'blunt', .77],
  ],
  glass: [
    ['mirror-moth', 'spell', 1.19],
    ['glass-scorpion', 'claw', .97], ['slag-seer', 'spell', .92], ['quartz-mole', 'claw', 1.08],
    ['ore-bloom', 'spell', 1.16], ['mirror-wisp', 'spell', 1.2], ['pearl-serpent', 'bite', 1.02, 'hiss'],
    ['hunt-glass-mantis', 'blade', 1.12], ['hunt-mirror-moon', 'spell', .95],
  ],
  spirit: [
    ['gale-lord', 'spell', .77], ['ghost-orchid', 'spell', 1.09], ['tallow-shade', 'spell', 1.02, 'moan'],
    ['dust-djinn', 'spell', .96], ['canary-ghost', 'spell', 1.24], ['rail-haunt', 'blunt', .84],
    ['shaft-mourner', 'spell', 1.05], ['willow-wraith', 'spell', .92], ['wind-sylph', 'spell', 1.18],
    ['hunt-smoke-orchid', 'spell', 1.12], ['forge-wraith', 'spell', .88], ['lamp-wisp', 'spell', 1.21],
  ],
  slime: [
    ['marsh-frog', 'blunt', 1.15], ['bog-elder-toad', 'blunt', .76], ['dewcap', 'fist', 1.22],
    ['tile-slime', 'blunt', .96], ['brine-newt', 'bite', 1.06], ['mudskipper', 'blunt', 1.12],
    ['lotus-leech', 'bite', .99], ['bog-lantern', 'spell', 1.09], ['hunt-bell-toad', 'blunt', .89],
  ],
  cloth: [
    ['flameless-keeper', 'spell', .89],
    ['hook-raider', 'blade', 1.07], ['pitch-burner', 'blunt', .97], ['severed-captain', 'blade', .81], ['tide-caller', 'spell', .99],
    ['hunt-road-bandit', 'arrow', 1.09], ['hunt-exile-blade', 'blade', 1.11], ['hunt-ember-marksman', 'arrow', .96],
    ['gale-warlock', 'spell', .98], ['ash-priest', 'spell', 1.02], ['dimlight-highpriest', 'spell', .85],
    ['veil-hunter', 'arrow', .95], ['scrap-scout', 'arrow', 1.12], ['mirage-witch', 'spell', 1.06],
    ['sedge-archer', 'arrow', 1.03], ['cliff-slinger', 'arrow', .93], ['wax-acolyte', 'blunt', 1.16],
    ['shroud-dancer', 'blade', 1.14], ['relic-thief', 'blade', 1.19], ['eclipse-scribe', 'spell', .91],
    ['hunt-wax-mask', 'fist', 1.08], ['hunt-aurora-archer', 'arrow', 1.1], ['hunt-wind-duelist', 'blade', 1.17],
    ['merc-hearth-bow', 'arrow', 1.05],
  ],
  flame: [
    ['magma-imp', 'claw', 1.2], ['cinder-giant', 'fist', .81, 'bellow'], ['hunt-cinder-titan', 'fist', .75],
    ['hunt-ember-dance', 'blade', 1.07], ['cinder-wisp', 'spell', 1.17], ['ash-thrall', 'fist', .97, 'moan'],
  ],
  wing: [
    ['surf-gull', 'claw', 1.07, 'screech'], ['shore-plover', 'claw', 1.25],
    ['ember-moth', 'claw', 1.22], ['ember-crow', 'claw', 1.1], ['slag-bat', 'bite', 1.16],
    ['soot-bat', 'bite', 1.19], ['glare-bat', 'bite', 1.13], ['marsh-egret', 'claw', .99],
    ['canyon-vulture', 'claw', .89], ['reed-finch', 'arrow', 1.24], ['pollen-puff', 'fist', 1.21],
    ['ink-owl', 'claw', .97], ['kiln-wasp', 'arrow', 1.23], ['cactus-hen', 'arrow', 1.06],
    ['flute-kite', 'claw', 1.01], ['storm-manta', 'spell', .86], ['razor-ibis', 'blade', 1.04],
    ['rift-drake', 'bite', .78, 'screech'],
    ['psalm-moth', 'spell', 1.14], ['altar-griffin', 'claw', .79], ['hunt-ash-moth', 'claw', 1.18],
    ['hunt-reed-eye', 'arrow', 1.12], ['hunt-silk-glider', 'arrow', 1.15], ['hunt-cinder-crow', 'claw', 1.08],
    ['hunt-kite-rider', 'arrow', .96], ['hunt-gale-vulture', 'claw', .85], ['hunt-sun-plume', 'arrow', 1.03],
  ],
}

export const profiles: Readonly<Record<string, Profile & { body: MonsterBody }>> = Object.fromEntries(
  bodies.flatMap(body => roster[body].map(([id, strike, rate, cry]) => [id, { body, strike, rate, cry }])),
)
