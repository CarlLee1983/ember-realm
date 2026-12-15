import type { DeathGrade } from './death'

/**
 * 練功區（見 GLOSSARY「練功區」「目標裝備」「首領」）：等級段、區內一般怪物與首領。
 * 目標裝備不另存清單：由掉寶表推導（只在該區怪物與首領的掉寶表出現、稀有度為稀有或史詩的裝備，推導函式見 src/core/target-gear.ts）。
 * 預設倍率下每區練過等級段、湊齊目標裝備各約 1 到 1.5 小時（src/core/balance.test.ts）。
 */
export interface TrainingZone {
  readonly id: string
  readonly name: string
  /** 等級段：從 from 級進入，升到 to 級算練完；下一區的 from 等於這一區的 to。 */
  readonly levels: { readonly from: number; readonly to: number }
  /** 區內一般怪物種類（鍵見 src/data/monsters.ts），不含首領。 */
  readonly monsters: readonly string[]
  /** 首領種類：生成在該區所屬地圖最深處的固定格子，掉這一區的史詩目標裝備。 */
  readonly boss: string
  /** 死亡分級的唯一來源：區內（含首領所在地）死亡依它計算；世界資料組裝時寫進所屬地圖（見 src/data/world.ts）。 */
  readonly deathGrade: DeathGrade
}

export const trainingZones: readonly [TrainingZone, ...TrainingZone[]] = [
  { id: 'near-field', name: '近野外', levels: { from: 1, to: 12 }, monsters: ['ash-beetle', 'ember-moth'], boss: 'ash-broodmother', deathGrade: 'normal' },
  { id: 'deep-field', name: '野外深處', levels: { from: 12, to: 22 }, monsters: ['ash-wolf', 'cinder-spitter', 'cinder-boar'], boss: 'ash-packlord', deathGrade: 'normal' },
  { id: 'dungeon', name: '地城', levels: { from: 22, to: 28 }, monsters: ['magma-imp', 'slag-golem'], boss: 'forge-colossus', deathGrade: 'danger' },
]

export const [firstZone] = trainingZones
