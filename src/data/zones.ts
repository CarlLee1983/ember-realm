/**
 * 練功區（見 GLOSSARY「練功區」「目標裝備」）：等級段、區內怪物與目標裝備；平衡模擬按這張表逐區量測，
 * 預設倍率下每區練過等級段、湊齊目標裝備各約 1 到 1.5 小時（src/core/balance.test.ts）。
 */
export interface TrainingZone {
  readonly id: string
  readonly name: string
  /** 等級段：從 from 級進入，升到 to 級算練完；下一區的 from 等於這一區的 to。 */
  readonly levels: { readonly from: number; readonly to: number }
  /** 區內怪物種類（鍵見 src/data/monsters.ts）。 */
  readonly kinds: readonly string[]
  /** 目標裝備：該區獨有、稀有度最高的武器與防具各一件（最低等級在該區等級段內，到了那一級之後兩件都撿到才算刷到）。 */
  readonly targetGear: readonly string[]
}

export const trainingZones: readonly [TrainingZone, ...TrainingZone[]] = [
  { id: 'near-field', name: '近野外', levels: { from: 1, to: 12 }, kinds: ['ash-beetle', 'ember-moth'], targetGear: ['veil-fang', 'carapace-vest'] },
  { id: 'deep-field', name: '野外深處', levels: { from: 12, to: 22 }, kinds: ['ash-wolf', 'cinder-spitter', 'cinder-boar'], targetGear: ['wolf-fang', 'charred-hide'] },
  { id: 'dungeon', name: '地城', levels: { from: 22, to: 28 }, kinds: ['magma-imp', 'slag-golem'], targetGear: ['slag-maul', 'ember-plate'] },
]

export const [firstZone] = trainingZones
