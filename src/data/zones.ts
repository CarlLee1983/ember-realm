import type { DeathGrade } from './death'
import type { Rect } from '../core/map'

/**
 * 練功區（見 GLOSSARY「練功區」「目標裝備」「首領」）：等級段、所屬據點、地圖、區內怪物與首領，是等級段、據點綁定、死亡分級的單一來源
 * （核心經 World.zones 讀它，見 src/core/zones.ts；內容測試與 balance-bot 直接讀這份表）。
 * 目標裝備不另存清單：由掉寶表推導（只在該區怪物與首領的掉寶表出現、稀有度為稀有或史詩的裝備，推導函式見 src/core/target-gear.ts）。
 * 預設倍率下每區練過等級段、湊齊目標裝備各約 1 到 1.5 小時（src/core/balance-suite.ts 的格子模式與整程模式）。
 */

/** 區佔用的地圖；兩個區共用一張地圖時各自帶互不重疊的區域矩形，不共用的地圖不寫矩形，整張屬於該區。 */
export interface ZoneMap {
  readonly mapId: string
  readonly rect?: Rect
}

export interface TrainingZone {
  readonly id: string
  readonly name: string
  /** 等級段：從 from 級進入，升到 to 級算練完；下一區的 from 等於這一區的 to。 */
  readonly levels: { readonly from: number; readonly to: number }
  /** 這一區綁定的據點（據點 id）：回城卷軸與死亡重生送去那個據點的出生點。 */
  readonly settlement: string
  readonly maps: readonly ZoneMap[]
  /** 淺處的一般怪物種類（鍵見 src/data/monsters.ts），生成在靠入口那一側，不含首領。 */
  readonly shallow: readonly string[]
  /** 深處的一般怪物種類，靠出口那一側、數量較少但更強更肥。 */
  readonly deep: readonly string[]
  /** 溫馴生物種類（死亡分級危險的區為空）；不屬淺處或深處，也不算一般怪。 */
  readonly tame: readonly string[]
  /** 首領種類：生成在該區所屬地圖最深處的固定格子，掉這一區的史詩目標裝備。 */
  readonly boss: string
  /** 死亡分級的唯一來源：玩家死在這一區的格子時依它計算（據點與安全區矩形內一律安全）。 */
  readonly deathGrade: DeathGrade
}

export const trainingZones: readonly [TrainingZone, ...TrainingZone[]] = [
  {
    id: 'near-field',
    name: '近野外',
    levels: { from: 1, to: 5 },
    settlement: 'ember-hearth',
    maps: [{ mapId: 'field', rect: { x: 0, y: 0, width: 72, height: 36 } }],
    shallow: ['ash-beetle', 'ember-moth', 'dewcap', 'burr-mouse', 'leaf-skipper', 'wax-snail', 'turnip-sprite', 'reed-finch', 'dusk-gecko', 'pollen-puff'],
    deep: ['scorch-mantis', 'moss-badger', 'thorn-buck', 'shell-pangolin'],
    tame: ['ash-fawn'],
    boss: 'ash-broodmother',
    deathGrade: 'normal',
  },
  {
    id: 'deep-field',
    name: '野外深處',
    levels: { from: 5, to: 10 },
    settlement: 'ember-hearth',
    maps: [{ mapId: 'field', rect: { x: 0, y: 36, width: 72, height: 46 } }, { mapId: 'highlands' }],
    shallow: ['ash-wolf', 'ember-crow', 'cinder-spitter', 'web-spinner', 'nut-slinger', 'ghost-orchid', 'fork-adder', 'ink-owl', 'shaggy-fern'],
    deep: ['cinder-boar', 'moon-lynx', 'root-sentry', 'quill-ape', 'veil-hunter'],
    tame: ['scorch-gazelle'],
    boss: 'ash-packlord',
    deathGrade: 'normal',
  },
  {
    id: 'dungeon',
    name: '地城',
    levels: { from: 10, to: 15 },
    settlement: 'ember-hearth',
    maps: [{ mapId: 'dungeon' }, { mapId: 'foundry' }, { mapId: 'crypt' }, { mapId: 'vault' }],
    shallow: ['magma-imp', 'slag-bat', 'chain-rat', 'tile-slime', 'bellows-tick', 'tallow-shade', 'lock-jaw', 'grate-lurker', 'kiln-wasp', 'salt-mummy', 'rust-skeleton', 'shield-skeleton', 'bow-skeleton', 'brown-mane-brute'],
    deep: ['slag-golem', 'riveter', 'anvil-back', 'chain-warden', 'slag-seer', 'hellhound', 'kiln-ogre'],
    tame: [],
    boss: 'forge-colossus',
    deathGrade: 'danger',
  },
  {
    id: 'rust-waste',
    name: '鏽蝕荒原',
    levels: { from: 15, to: 21 },
    settlement: 'ember-ferry',
    // 西岸排在前面：官網取最後一張當這一區的代表圖。
    maps: [{ mapId: 'wastes-west' }, { mapId: 'wastes' }],
    shallow: ['rust-claw', 'soot-bat', 'tin-scarab', 'sand-ray', 'cactus-hen', 'jar-hermit', 'dust-djinn', 'wire-hound', 'glass-scorpion'],
    deep: ['ruin-golem', 'scrap-scout', 'wheel-reaver', 'oxide-ram', 'mirage-witch'],
    tame: ['rust-jerboa'],
    boss: 'rust-crown-lord',
    deathGrade: 'normal',
  },
  {
    id: 'dead-mine',
    name: '熄火礦坑',
    levels: { from: 21, to: 27 },
    settlement: 'ember-ferry',
    maps: [{ mapId: 'mine' }, { mapId: 'shaft' }, { mapId: 'core' }],
    shallow: ['mine-worm', 'glare-bat', 'quartz-mole', 'coal-centipede', 'canary-ghost', 'ore-bloom', 'brine-newt', 'rail-haunt', 'pit-weaver'],
    deep: ['vein-colossus', 'ember-miner', 'blind-driller', 'pyrite-knight', 'shaft-mourner', 'lodestone-maw', 'rock-centipede'],
    tame: [],
    boss: 'snuffed-overseer',
    deathGrade: 'danger',
  },
  {
    id: 'grey-marsh',
    name: '灰沼',
    levels: { from: 27, to: 34 },
    settlement: 'ashen-keep',
    maps: [{ mapId: 'marsh' }],
    shallow: ['marsh-frog', 'rot-vine', 'mudskipper', 'lotus-leech', 'raft-crab', 'sedge-archer', 'bog-lantern', 'spore-stilt', 'peat-python'],
    deep: ['bog-bone-beast', 'water-strider', 'eel-knave', 'willow-wraith', 'shell-croc', 'marsh-hydra'],
    tame: ['marsh-egret'],
    boss: 'bog-elder-toad',
    deathGrade: 'normal',
  },
  {
    id: 'scorch-canyon',
    name: '焦風峽谷',
    levels: { from: 34, to: 41 },
    settlement: 'ashen-keep',
    maps: [{ mapId: 'canyon' }],
    shallow: ['canyon-vulture', 'scorch-goat', 'sail-lizard', 'flute-kite', 'shale-roller', 'wind-sylph', 'cliff-slinger'],
    deep: ['wind-eroded-soldier', 'gale-warlock', 'storm-manta', 'razor-ibis', 'basalt-ogre', 'gorge-lancer', 'rift-drake'],
    tame: ['canyon-hare', 'scorch-kid'],
    boss: 'gale-lord',
    deathGrade: 'normal',
  },
  {
    id: 'dim-temple',
    name: '熄燈聖殿',
    levels: { from: 41, to: 50 },
    settlement: 'ashen-keep',
    maps: [{ mapId: 'temple' }, { mapId: 'sanctum' }, { mapId: 'altar' }],
    shallow: ['lamp-golem', 'ash-priest', 'wax-acolyte', 'psalm-moth', 'mirror-wisp', 'pearl-serpent', 'choir-skull', 'marble-hound'],
    deep: ['dimlight-knight', 'cinder-giant', 'shroud-dancer', 'relic-thief', 'bell-titan', 'eclipse-scribe', 'altar-griffin', 'fallen-gargoyle'],
    tame: [],
    boss: 'dimlight-highpriest',
    deathGrade: 'danger',
  },
  {
    id: 'shoal',
    name: '鹽風灘',
    levels: { from: 50, to: 55 },
    settlement: 'port',
    maps: [{ mapId: 'shoal' }],
    shallow: ['salt-snail', 'surf-gull'],
    deep: ['wick-crab', 'lantern-ray'],
    tame: ['shore-plover'],
    boss: 'shell-king',
    deathGrade: 'normal',
  },
  {
    id: 'dock',
    name: '折桅船塢',
    levels: { from: 55, to: 60 },
    settlement: 'port',
    maps: [{ mapId: 'dock' }],
    shallow: ['hook-raider', 'pier-arbalist'],
    deep: ['pitch-burner', 'drowned-sailor'],
    tame: ['dock-otter'],
    boss: 'severed-captain',
    deathGrade: 'normal',
  },
  {
    id: 'sluice',
    name: '逆潮水道',
    levels: { from: 60, to: 65 },
    settlement: 'port',
    maps: [{ mapId: 'sluice' }, { mapId: 'cistern' }],
    shallow: ['moss-lizard', 'whistle-conch'],
    deep: ['tide-caller', 'gear-guard'],
    tame: [],
    boss: 'valve-colossus',
    deathGrade: 'danger',
  },
  {
    id: 'tower',
    name: '回燈塔',
    levels: { from: 65, to: 70 },
    settlement: 'port',
    maps: [{ mapId: 'tower' }, { mapId: 'tower-2f' }, { mapId: 'tower-3f' }, { mapId: 'tower-4f' }, { mapId: 'tower-5f' }, { mapId: 'tower-6f' }, { mapId: 'tower-top' }],
    shallow: ['beacon-hound', 'mirror-moth'],
    deep: ['backlit-guard', 'flameless-keeper'],
    tame: [],
    boss: 'last-watchman',
    deathGrade: 'danger',
  },
]

export const [firstZone] = trainingZones
