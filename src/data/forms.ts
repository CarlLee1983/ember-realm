import type { DamageClass } from './weapons'

/**
 * 形態的技能集規則（見 GLOSSARY「形態」）：block 封鎖職業技能（變身卷軸的形態用），keep 保留（職業覺醒形態用），
 * replace 替換：快捷欄第 n 格改放 skillIds 的第 n 個技能，存檔的快捷欄不動，解除就還原。
 */
export type FormSkillRule =
  | { readonly kind: 'block' }
  | { readonly kind: 'keep' }
  | { readonly kind: 'replace'; readonly skillIds: readonly string[] }

/**
 * 形態給的修正：attackPercent 與增益的近戰傷害百分比同一池相加（以含裝備的傷害算，近戰與遠程都適用）；
 * defense、hpMax、hit（近戰與遠程命中）、dodge 是固定值；attackSpeed、moveSpeed 是速度通道上的百分點（見 speedRules）。
 */
export interface FormModifiers {
  readonly attackPercent?: number
  readonly defense?: number
  readonly hpMax?: number
  readonly hit?: number
  readonly dodge?: number
  readonly attackSpeed?: number
  readonly moveSpeed?: number
}

/** 形態（見 GLOSSARY「形態」）；邏輯以英文 id 為鍵，名稱只放這裡。 */
export interface FormDef {
  readonly name: string
  readonly family?: string
  readonly humanoid?: '人類' | '骷髏' | '狼人'
  /** 四階卷軸的傳奇分頁，沿用同階等級限制。 */
  readonly legendary?: boolean
  /** 變身階：道具來源的形態有（變身卷軸只列階不高於它的形態）；職業覺醒形態沒有，不出現在卷軸的選單。 */
  readonly tier?: number
  /** 原尺寸相容鍵。依形態 id 讀取獨立外觀，變身獵物也用同一張圖。 */
  readonly art: string
  readonly modifiers: FormModifiers
  /** 可用的武器類別：手上武器的傷害類別不在清單裡，武器加成不算、出手視為徒手（防具照算）。 */
  readonly weaponClasses: readonly DamageClass[]
  readonly skillRule: FormSkillRule
}

export type Forms = Readonly<Record<string, FormDef>>

/** 形態的規則表。 */
export interface FormRules {
  /** 各變身階要的最低角色等級，第 n 個是階 n（效率只看形態資料，不隨角色等級縮放；等級只決定選不選得到）。 */
  readonly tierMinLevels: readonly number[]
}

export const formRules: FormRules = {
  tierMinLevels: [1, 15, 27, 41],
}

/** 外觀名稱只用於展示與搜尋。存檔、卷軸、獵物及加成共用既有的形態識別。 */
export const formStyles: Readonly<Partial<Record<string, string>>> = {
  'knell-knight': '裂燼',
  'aurora-archer': '霜隼',
}

const ranged = ['ranged'] as const
const combat = ['melee'] as const
const both = ['melee', 'ranged'] as const

/**
 * 變身卷軸的形態：階 1 到 4，每階十個，四階另有四個傳奇形態；偏機動的可用武器類別含遠程，讓遠程職業每階都有形態可選。道具形態一律封鎖職業技能。
 * 封技期間靠普攻。燼爪形犧牲防禦換取爆發與追擊速度，第二階起增加防禦與命中，適合貼身迎戰主動怪。
 * 各階修正依平衡回歸校準，寫在形態本身，不隨使用者的等級或職業變動。高階卷軸也能選低階形態，調數值要連低階一起量。
 * 物理傷害先扣怪物防禦，防禦高的區會放大攻擊加成：燼爪形的攻擊降到 +47% 時，焰語者在鏽蝕荒原練不完等級段。
 * 職業覺醒形態（舞燼形）沒有變身階、保留職業技能，只由職業技能進入，不出現在卷軸的選單。
 */
export const forms: Forms = {
  'ember-claw': { name: '燼爪形', tier: 1, art: 'ash-wolf', modifiers: { attackPercent: 50, attackSpeed: 2, hit: 8, moveSpeed: 16, defense: -8 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'ash-moth': { name: '灰蛾形', tier: 1, art: 'ember-moth', modifiers: { defense: 4, hpMax: 40, moveSpeed: 40, dodge: 5, attackPercent: 18, attackSpeed: 15, hit: 5 }, weaponClasses: both, skillRule: { kind: 'block' } },
  'clay-shell': { name: '陶甲形', family: '重甲', tier: 1, art: 'ash-beetle', modifiers: { defense: 12, moveSpeed: -15, attackPercent: 20, attackSpeed: 10 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'reed-eye': { name: '蘆瞳形', family: '狙擊', tier: 1, art: 'ember-crow', modifiers: { hit: 14, attackPercent: 46, moveSpeed: -10, attackSpeed: 4 }, weaponClasses: ranged, skillRule: { kind: 'block' } },
  'thorn-marten': { name: '刺貂形', family: '連擊', tier: 1, art: 'rust-jerboa', modifiers: { attackSpeed: 38, hit: 4, attackPercent: 24, dodge: -4 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'bell-toad': { name: '鐘蟾形', family: '厚血', tier: 1, art: 'cinder-spitter', modifiers: { hpMax: 75, attackPercent: 16, defense: 5, attackSpeed: -5 }, weaponClasses: both, skillRule: { kind: 'block' } },
  'silk-glider': { name: '綾鼯形', family: '游射', tier: 1, art: 'slag-bat', modifiers: { moveSpeed: 42, attackSpeed: 22, attackPercent: 26, defense: -4 }, weaponClasses: ranged, skillRule: { kind: 'block' } },
  'wax-mask': { name: '蠟面形', family: '閃避', tier: 1, art: 'magma-imp', modifiers: { dodge: 10, attackSpeed: 16, attackPercent: 23, hit: -4 }, weaponClasses: both, skillRule: { kind: 'block' } },
  'bone-swordsman': { name: '骷髏劍士形', family: '守備', humanoid: '骷髏', tier: 1, art: 'ember-miner', modifiers: { defense: 8, hit: 10, attackPercent: 32, attackSpeed: 12, dodge: -3 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'road-bandit': { name: '攔路弓匪形', family: '速射', humanoid: '人類', tier: 1, art: 'ember-crow', modifiers: { attackSpeed: 29, hit: 6, attackPercent: 19, moveSpeed: 45, defense: -6 }, weaponClasses: ranged, skillRule: { kind: 'block' } },
  'scorch-fang': { name: '焦牙形', tier: 2, art: 'cinder-boar', modifiers: { attackPercent: 35, attackSpeed: 18, hit: 10, defense: 12 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'cinder-crow': { name: '燼鴉形', tier: 2, art: 'ember-crow', modifiers: { defense: 6, hpMax: 60, moveSpeed: 25, dodge: 7, attackPercent: 15, attackSpeed: 10 }, weaponClasses: both, skillRule: { kind: 'block' } },
  'gilt-carapace': { name: '鎏螯形', family: '重甲', tier: 2, art: 'rust-claw', modifiers: { defense: 21, moveSpeed: -12, attackPercent: 24, hit: 6, attackSpeed: 10 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'ivory-quill': { name: '象翎形', family: '狙擊', tier: 2, art: 'ember-miner', modifiers: { hit: 19, attackPercent: 53, moveSpeed: -12, attackSpeed: 8 }, weaponClasses: ranged, skillRule: { kind: 'block' } },
  'glass-mantis': { name: '璃螳形', family: '連擊', tier: 2, art: 'scorch-mantis', modifiers: { attackSpeed: 38, hit: 6, attackPercent: 28, defense: -4 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'moss-tapir': { name: '苔貘形', family: '厚血', tier: 2, art: 'cinder-boar', modifiers: { hpMax: 108, attackPercent: 22, defense: 8, attackSpeed: -5 }, weaponClasses: both, skillRule: { kind: 'block' } },
  'kite-rider': { name: '鳶羽形', family: '游射', tier: 2, art: 'canyon-vulture', modifiers: { moveSpeed: 34, attackSpeed: 17, attackPercent: 18, dodge: 3, defense: -5 }, weaponClasses: ranged, skillRule: { kind: 'block' } },
  'shade-civet': { name: '暮狸形', family: '閃避', tier: 2, art: 'ash-wolf', modifiers: { dodge: 13, moveSpeed: 28, attackSpeed: 13, attackPercent: 12, hit: -3 }, weaponClasses: both, skillRule: { kind: 'block' } },
  'gray-werewolf': { name: '灰鬃狼人形', family: '追擊', humanoid: '狼人', tier: 2, art: 'ash-wolf', modifiers: { moveSpeed: 26, attackPercent: 32, attackSpeed: 23, dodge: 4, defense: -6 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'bone-archer': { name: '骷髏弓手形', family: '速射', humanoid: '骷髏', tier: 2, art: 'ember-miner', modifiers: { attackSpeed: 30, hit: 13, attackPercent: 33, moveSpeed: -8 }, weaponClasses: ranged, skillRule: { kind: 'block' } },
  'rust-talon': { name: '鏽爪形', tier: 3, art: 'rust-claw', modifiers: { attackPercent: 50, attackSpeed: 30, hit: 12, defense: 18 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'ember-gazelle': { name: '焦羚形', tier: 3, art: 'scorch-gazelle', modifiers: { defense: 8, hpMax: 80, moveSpeed: 30, dodge: 9, attackPercent: 15, attackSpeed: 10 }, weaponClasses: both, skillRule: { kind: 'block' } },
  'basalt-ox': { name: '玄犢形', family: '重甲', tier: 3, art: 'ruin-golem', modifiers: { defense: 25, moveSpeed: -10, attackPercent: 28, hit: 7, attackSpeed: 14 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'coral-stalker': { name: '珊瑚獵形', family: '狙擊', tier: 3, art: 'cinder-spitter', modifiers: { hit: 23, attackPercent: 60, moveSpeed: -15, attackSpeed: 10 }, weaponClasses: ranged, skillRule: { kind: 'block' } },
  'storm-gibbon': { name: '雷猿形', family: '連擊', tier: 3, art: 'ash-packlord', modifiers: { attackSpeed: 49, hit: 9, attackPercent: 34, defense: -5 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'lotus-bear': { name: '蓮羆形', family: '厚血', tier: 3, art: 'cinder-giant', modifiers: { hpMax: 142, attackPercent: 31, defense: 11, moveSpeed: -6 }, weaponClasses: both, skillRule: { kind: 'block' } },
  'tide-serpent': { name: '潮弦形', family: '游射', tier: 3, art: 'glare-bat', modifiers: { moveSpeed: 38, attackSpeed: 20, attackPercent: 18, hit: 3, defense: -6 }, weaponClasses: ranged, skillRule: { kind: 'block' } },
  'smoke-orchid': { name: '霧蘭形', family: '閃避', tier: 3, art: 'ember-moth', modifiers: { dodge: 17, moveSpeed: 32, attackSpeed: 16, attackPercent: 15, hit: -3 }, weaponClasses: both, skillRule: { kind: 'block' } },
  'exile-blade': { name: '流亡刀客形', family: '連擊', humanoid: '人類', tier: 3, art: 'wind-eroded-soldier', modifiers: { attackSpeed: 37, attackPercent: 39, hit: 13, dodge: 8, defense: -4 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'bone-guard': { name: '骷髏盾衛形', family: '守備', humanoid: '骷髏', tier: 3, art: 'wind-eroded-soldier', modifiers: { defense: 22, hpMax: 116, attackPercent: 24, moveSpeed: -12, attackSpeed: 6 }, weaponClasses: both, skillRule: { kind: 'block' } },
  'cinder-titan': { name: '燼巨形', tier: 4, art: 'cinder-giant', modifiers: { attackPercent: 70, attackSpeed: 40, hit: 14, defense: 25 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'gale-vulture': { name: '風鷲形', tier: 4, art: 'canyon-vulture', modifiers: { defense: 10, hpMax: 100, moveSpeed: 35, dodge: 11, attackPercent: 16, attackSpeed: 20 }, weaponClasses: both, skillRule: { kind: 'block' } },
  'iron-stupa': { name: '鐵塔形', family: '重甲', tier: 4, art: 'forge-colossus', modifiers: { defense: 33, moveSpeed: -16, attackPercent: 41, hpMax: 56, attackSpeed: 15 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'moon-horn': { name: '月角形', family: '狙擊', tier: 4, art: 'scorch-gazelle', modifiers: { hit: 28, attackPercent: 76, moveSpeed: -15, attackSpeed: 15 }, weaponClasses: ranged, skillRule: { kind: 'block' } },
  'saffron-tiger': { name: '赤紋形', family: '連擊', tier: 4, art: 'ash-wolf', modifiers: { attackSpeed: 58, hit: 10, attackPercent: 50, defense: -6 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'banyan-heart': { name: '榕心形', family: '厚血', tier: 4, art: 'vein-colossus', modifiers: { hpMax: 190, attackPercent: 39, defense: 16, moveSpeed: -9, attackSpeed: 9 }, weaponClasses: both, skillRule: { kind: 'block' } },
  'sun-plume': { name: '日翎形', family: '游射', tier: 4, art: 'canyon-vulture', modifiers: { moveSpeed: 44, attackSpeed: 36, attackPercent: 33, hit: 6, defense: -6 }, weaponClasses: ranged, skillRule: { kind: 'block' } },
  'mirror-moon': { name: '鏡魄形', family: '閃避', tier: 4, art: 'glare-bat', modifiers: { dodge: 21, attackSpeed: 24, attackPercent: 36, hit: -3 }, weaponClasses: both, skillRule: { kind: 'block' } },
  'frost-werewolf': { name: '霜牙狼王形', family: '追擊', humanoid: '狼人', tier: 4, art: 'ash-packlord', modifiers: { moveSpeed: 42, attackPercent: 57, attackSpeed: 45, hpMax: 66, defense: -8 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'ember-marksman': { name: '赤羽神射形', family: '狙擊', humanoid: '人類', tier: 4, art: 'canyon-vulture', modifiers: { hit: 24, attackPercent: 60, attackSpeed: 31, dodge: 5, moveSpeed: -6 }, weaponClasses: ranged, skillRule: { kind: 'block' } },
  'harbor-bulwark': { name: '港灣盾將形', family: '守備', tier: 4, legendary: true, art: 'forge-colossus', modifiers: { defense: 37, hpMax: 110, attackPercent: 43, attackSpeed: 24, moveSpeed: -20 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'aurora-archer': { name: '極光弓衛形', family: '速射', tier: 4, legendary: true, art: 'canyon-vulture', modifiers: { attackSpeed: 68, attackPercent: 42, hit: 19, defense: -9 }, weaponClasses: ranged, skillRule: { kind: 'block' } },
  'wind-duelist': { name: '逆風劍客形', family: '追擊', tier: 4, legendary: true, art: 'rust-claw', modifiers: { moveSpeed: 55, hit: 26, attackPercent: 14, attackSpeed: 22, dodge: 7 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'knell-knight': { name: '喪鐘騎士形', family: '疾攻', tier: 4, legendary: true, art: 'rust-crown-lord', modifiers: { attackSpeed: 85, attackPercent: 38, hit: 17, moveSpeed: -8 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'ember-dance': { name: '舞燼形', art: 'glare-bat', modifiers: { attackPercent: 15, attackSpeed: 25, moveSpeed: 15, dodge: 10 }, weaponClasses: combat, skillRule: { kind: 'keep' } },
}
