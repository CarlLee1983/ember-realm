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
    maps: [{ mapId: 'field', rect: { x: 0, y: 0, width: 24, height: 28 } }],
    shallow: ['ash-beetle', 'ember-moth'],
    deep: ['scorch-mantis'],
    tame: ['ash-fawn'],
    boss: 'ash-broodmother',
    deathGrade: 'normal',
  },
  {
    id: 'deep-field',
    name: '野外深處',
    levels: { from: 5, to: 10 },
    settlement: 'ember-hearth',
    maps: [{ mapId: 'field', rect: { x: 0, y: 28, width: 24, height: 28 } }],
    shallow: ['ash-wolf', 'ember-crow', 'cinder-spitter'],
    deep: ['cinder-boar'],
    tame: ['scorch-gazelle'],
    boss: 'ash-packlord',
    deathGrade: 'normal',
  },
  {
    id: 'dungeon',
    name: '地城',
    levels: { from: 10, to: 15 },
    settlement: 'ember-hearth',
    maps: [{ mapId: 'dungeon' }],
    shallow: ['magma-imp', 'slag-bat'],
    deep: ['slag-golem'],
    tame: [],
    boss: 'forge-colossus',
    deathGrade: 'danger',
  },
  {
    id: 'rust-waste',
    name: '鏽蝕荒原',
    levels: { from: 15, to: 21 },
    settlement: 'ember-ferry',
    maps: [{ mapId: 'wastes' }],
    shallow: ['rust-claw', 'soot-bat'],
    deep: ['ruin-golem'],
    tame: ['rust-jerboa'],
    boss: 'rust-crown-lord',
    deathGrade: 'normal',
  },
  {
    id: 'dead-mine',
    name: '熄火礦坑',
    levels: { from: 21, to: 27 },
    settlement: 'ember-ferry',
    maps: [{ mapId: 'mine' }],
    shallow: ['mine-worm', 'glare-bat'],
    deep: ['vein-colossus', 'ember-miner'],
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
    shallow: ['marsh-frog', 'rot-vine'],
    deep: ['bog-bone-beast'],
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
    shallow: ['canyon-vulture', 'scorch-goat'],
    deep: ['wind-eroded-soldier', 'gale-warlock'],
    tame: ['canyon-hare', 'scorch-kid'],
    boss: 'gale-lord',
    deathGrade: 'normal',
  },
  {
    id: 'dim-temple',
    name: '熄燈聖殿',
    levels: { from: 41, to: 50 },
    settlement: 'ashen-keep',
    maps: [{ mapId: 'temple' }],
    shallow: ['lamp-golem', 'ash-priest'],
    deep: ['dimlight-knight', 'cinder-giant'],
    tame: [],
    boss: 'dimlight-highpriest',
    deathGrade: 'danger',
  },
]

export const [firstZone] = trainingZones
