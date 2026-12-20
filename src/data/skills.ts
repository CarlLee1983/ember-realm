import type { AttributeKey, DerivedStatKey } from './character'
import type { OnHitStatus, HarmfulStatus, StatusKind } from './status'

/** 重擊：對目前目標立刻出一次手，傷害乘上倍數、命中另外加成。 */
export interface StrikeEffect {
  readonly kind: 'strike'
  readonly damageMultiplier: number
  readonly hitBonus: number
  /** 命中而且怪物沒死時依機率附帶的狀態（爐震的暈眩）；成功率走狀態成功率公式，免疫的怪物不取亂數。 */
  readonly onHit?: OnHitStatus
  /** 連射的支數：每支各自判命中與傷害（亂數一支一組），怪物先死剩下的不射；耗箭預設等於支數。沒給就是一次出手。 */
  readonly shots?: number
  /** 連續打幾下：同一次施放對同一批目標連打 hits 輪，每一下各自判命中與傷害（亂數一下一組）；沒給就是一下。和 shots 相乘，但只有 shots 耗彈藥。 */
  readonly hits?: number
  /** 命中而且怪物沒死時依序掛在它身上的標記（烙痕、減防）；沒有亂數、也不吃抗性，只有怪物資料的免疫清單擋得掉。 */
  readonly marks?: readonly MarkGain[]
  /** 引爆：出手前先把每個目標身上的這個狀態全部消耗掉，傷害倍數再加每層 perStackMultiplier（落空也照樣消耗）；引爆這一下不吃烙痕的增傷。 */
  readonly detonate?: { readonly status: HarmfulStatus; readonly perStackMultiplier: number }
}

/** 標記：status 掛 stacks 層（沒給是 1），單層強度 strength（烙痕是增傷的百分點、減防是減少防禦的百分比），到 maxStacks 為止（沒給就不疊）。 */
export interface MarkGain {
  readonly status: HarmfulStatus
  readonly stacks?: number
  readonly durationMs: number
  readonly maxStacks?: number
  readonly strength?: number
}

/**
 * 魔法傷害（見 GLOSSARY「魔法傷害」）：（power + 魔法傷害數值）乘變異，再套目標魔法抗性；必中、不吃防禦、不判迴避、不暴擊。
 * power 是這個技能（階）的基礎威力；怪物施放時沒有魔法傷害數值，只看 power。
 */
export interface MagicDamageEffect {
  readonly kind: 'magic-damage'
  readonly power: number
}

/** 治療：回復量 = amount + 智力階梯的魔法傷害加成 + 裝備的治癒加成（healBonus），不吃魔法抗性、不吃裝備的魔法傷害。 */
export interface HealEffect {
  readonly kind: 'heal'
  readonly amount: number
}

/** 回復自己的 MP 固定量（補到上限為止）。 */
export interface MpRestoreEffect {
  readonly kind: 'mp-restore'
  readonly amount: number
}

/**
 * 隱身（見 GLOSSARY「隱身」）：持續 durationMs；出手攻擊或受到傷害就解除，移動、用藥與耗 HP 不解除。
 * onBreak：被這兩件事解除（到期不算）時立刻觸發的增益。
 */
export interface StealthEffect {
  readonly kind: 'stealth'
  readonly durationMs: number
  readonly onBreak?: BuffEffect
}

/**
 * 位移：朝已鎖定的目標衝最多 distance 格，路上遇到不能走或被占的格子就停在前一格；不穿牆、不解除隱身。
 * needsRoom：目標不在身邊（切比雪夫距離大於 1）而第一步就被擋住、一格都動不了時拒絕（dash-blocked），不扣 MP；目標已相鄰照常施放。
 */
export interface DashEffect {
  readonly kind: 'dash'
  readonly distance: number
  readonly needsRoom?: true
}

/** 被動效果的條件：全部成立才生效；沒給的條件不限。 */
export interface PassiveCondition {
  /** 目前 HP 佔上限的比例低於這個值。 */
  readonly hpBelow?: number
  /** 手上武器的類型（WeaponTypes 的鍵）要在這份清單裡；徒手不符合。 */
  readonly weaponTypes?: readonly string[]
}

/**
 * 被動技能：不耗 MP、沒有冷卻、學會就永久生效、不進快捷欄。條件成立時各項效果才算數：
 * bonuses 併入衍生數值；reactionChanceBonus 提高生效中的反應效果（例如反擊姿態）的觸發機率；
 * damagePercent 提高玩家物理出手的傷害百分比；onHit 與 doubleDamageChance 在物理出手命中時依機率生效。
 */
export interface PassiveEffect {
  readonly kind: 'passive'
  readonly when?: PassiveCondition
  readonly bonuses?: Partial<Record<DerivedStatKey, number>>
  readonly reactionChanceBonus?: number
  readonly damagePercent?: number
  readonly onHit?: OnHitStatus
  /** 命中時造成雙倍傷害的機率，0 到 1。 */
  readonly doubleDamageChance?: number
  /** 連擊窗口多幾毫秒（連舞）。 */
  readonly comboWindowMs?: number
  /** 連擊層數上限多幾層（連舞）。 */
  readonly comboMaxStacks?: number
  /** 同伴名額多幾格（統御）；不看條件，學會就算（見 companionSlotsOf）。 */
  readonly companionSlots?: number
}

/**
 * 反應效果：受擊時的機率反應。目前只有「被近戰攻擊命中前」，結果固定是迴避加反擊（見 GLOSSARY「反擊」）；
 * 反擊傷害走一般近戰傷害乘 counterMultiplier，不耗 MP。
 */
export interface ReactionEffect {
  readonly trigger: 'before-melee-hit'
  /** 觸發機率，0 到 1。 */
  readonly chance: number
  /** 條件：目前 HP 佔上限的比例低於這個值才觸發。 */
  readonly hpBelow?: number
  /** 條件：手上武器的類型（WeaponTypes 的鍵）要在這份清單裡；沒給就不限，徒手也算。 */
  readonly weaponTypes?: readonly string[]
  readonly counterMultiplier: number
}

/** 增益：持續一段時間，數值併入衍生數值。 */
export interface BuffEffect {
  /** 同類藥水和法術只保留最後一次施加的效果與時間。 */
  readonly group?: string
  readonly kind: 'buff'
  readonly durationMs: number
  /** 近戰傷害提升的百分比，以含裝備的近戰傷害計算。 */
  readonly meleeDamagePercent?: number
  /**
   * 直接加在衍生數值上的固定值；攻擊速度（attackSpeed）與移動速度（moveSpeed）以 100 為基準，減速狀態用同一組鍵降低，
   * 百分比減傷（damageReduction）各來源相加後有上限。
   */
  readonly bonuses?: Partial<Record<DerivedStatKey, number>>
  /** 臨時屬性點：加在屬性上再查斷點表，不受屬性硬上限約束、不存檔、不影響配點與重置。 */
  readonly attributes?: Partial<Record<AttributeKey, number>>
  /** 持續回復：增益期間每過一整秒回復最大 HP 的這個百分比（無條件捨去、至少 1），戰鬥中也照回，玩家與同伴都吃；同伴的最大 HP 含同伴強化。 */
  readonly regenPercent?: number
  /** 生效期間的反應效果（例如反擊姿態）。 */
  readonly reaction?: ReactionEffect
}

/** 對目標施加狀態：成功率 = 基礎成功率 − 目標魔法抗性的階梯減免 − 目標對這個狀態的抗性，夾在上下限之間。 */
export interface StatusEffect {
  readonly kind: 'status'
  readonly status: HarmfulStatus
  /** enemy：對選定的目標與範圍內的怪物；self：施放者自己。 */
  readonly target: 'enemy' | 'self'
  readonly durationMs: number
  /** 減速是拉長移動與攻擊間隔的百分比、持續傷害是每次結算的傷害；其他狀態不用。 */
  readonly strength?: number
  /** 基礎成功率（百分點，0 到 100）。 */
  readonly successPercent: number
  /** 可堆疊：同種再施加時層數加一（到這個數為止）並刷新持續時間；強度 = 層數乘單層強度。沒給就維持「重複施放只刷新、取較強者」。 */
  readonly maxStacks?: number
}

/** 護盾：施放者自己得到一層限時吸收量（固定值加最大 HP 的比例）；不疊加，重施取較大者。 */
export interface ShieldEffect {
  readonly kind: 'shield'
  readonly durationMs: number
  readonly amount: number
  /** 再加上最大 HP 的百分比。 */
  readonly maxHpPercent?: number
}

/**
 * 召喚（見 GLOSSARY「同伴」「名額」）：生成 count 隻同伴（種類 id 見 src/data/companions.ts），時限 durationMs（不隨倍率縮放）；
 * 強度（同伴種類的成長係數乘上它）由 power 指定來源，目前只有施放者等級。名額不足整筆拒絕且不扣 MP；
 * 同一技能的同伴還活著時重施，只刷新它們的時限（仍耗 MP）。
 */
export interface SummonEffect {
  readonly kind: 'summon'
  readonly companionKind: string
  readonly count: number
  readonly durationMs: number
  readonly power: 'caster-level'
}

/**
 * 號令（見 GLOSSARY「同伴」）：需要已鎖定的目標；全部同伴立即改為攻擊它，buff 給了就同時加在每隻同伴身上。沒有同伴時被拒（no-companions），不扣 MP。
 */
export interface RallyEffect {
  readonly kind: 'rally'
  readonly buff?: BuffEffect
}

/** 喚歸：全部同伴立刻出現在玩家旁（與換地圖時同一套找空格規則）。沒有同伴時被拒（no-companions），不扣 MP。 */
export interface RecallEffect {
  readonly kind: 'recall'
}

/**
 * 進入形態（見 GLOSSARY「形態」）：持續 durationMs（不隨倍率縮放）；不受道具形態的「封鎖」約束，已有形態時直接取代（職業覺醒用）。
 */
export interface EnterFormEffect {
  readonly kind: 'enter-form'
  readonly formId: string
  readonly durationMs: number
}

/**
 * 目標形狀（見 GLOSSARY「目標形狀」）；長度、寬度、半徑都以格計，距離用切比雪夫距離。
 * 單體與直線、以目標為中心的圓要先選定目標；以自身為中心的圓不需要。
 * maxTargets 是單次最多影響幾隻，超過時留下離中心近的（等距再依怪物 id 由小到大）。
 */
export type TargetShape =
  | { readonly kind: 'single' }
  /** 從施放者朝目標方向延伸 length 格、寬 width 格（含目標之後）。 */
  | { readonly kind: 'line'; readonly length: number; readonly width: number; readonly maxTargets: number }
  | { readonly kind: 'target-circle'; readonly radius: number; readonly maxTargets: number }
  | { readonly kind: 'self-circle'; readonly radius: number; readonly maxTargets: number }

/** 耗 HP：固定值加最大 HP 的百分比（無條件捨去）；出手成功時直接扣，不被護盾吸收、不觸發睡眠與隱身的受傷解除。 */
export interface HpCost {
  readonly amount?: number
  readonly maxHpPercent?: number
}

/**
 * 條件加成：施放者身上有這個狀態時，這一擊的傷害乘 multiplier 再加 perStack 乘層數（先讀加成，再由出手解除該狀態）。
 * formId 只給形態狀態用：要正在這個形態（覺醒）才算。
 */
export interface StatusBonus {
  readonly status: StatusKind
  readonly multiplier: number
  readonly perStack?: number
  readonly formId?: string
}

export interface SkillDef {
  readonly name: string
  readonly description: string
  readonly mpCost: number
  readonly cooldownMs: number
  /** 技能階（見 GLOSSARY「技能階」）：只有有階梯的法術給；資料用來排序與顯示，威力與回復量由各效果自己的數字決定。 */
  readonly tier?: number
  /** 耗 HP 的技能；HP 不夠「消耗 + 1」時被拒（not-enough-hp）。 */
  readonly hpCost?: HpCost
  /** 耗掉的 HP 乘這個係數，加在每個目標的傷害上（耗血重擊）。 */
  readonly hpDamageRatio?: number
  /** 施法動作時間（毫秒）：施放後這段時間內不能再出手（普攻與其他技能），不會被打斷；與普通攻擊共用下次出手時間。 */
  readonly castMs?: number
  readonly statusBonus?: StatusBonus
  /** 成功施放後連擊層數加幾層（見 comboRules）。 */
  readonly comboGain?: number
  /** 要先有這麼多層連擊才放得出來（combo-insufficient），不消耗層數。 */
  readonly requiresCombo?: number
  /** 射程（格）；沒給就用手上武器的射程（徒手與近戰為 1）。 */
  readonly range?: number
  /** 目標形狀；沒給就是單體。 */
  readonly shape?: TargetShape
  /** 手上武器的類型必須在這份清單裡（WeaponTypes 的鍵）；沒給就不限。 */
  readonly requiresWeapon?: readonly string[]
  /** 出手要扣的彈藥支數；手上武器吃彈藥時才扣，沒給就是 1。 */
  readonly ammoCost?: number
  /** 法術：沉默會擋住它；沒給就是技藝，沉默擋不住。 */
  readonly spell?: boolean
  /**
   * 受益者（見 GLOSSARY「友方範圍」）：ally 表示治療、增益、護盾的對象是玩家與同伴，不是只有自己；沒給維持原樣。
   * 沒指定對象時：沒有 shape 就是血量比例最低的同伴（同比例取編號小者、沒有同伴就是自己），有 shape 就是以施放者（或預設對象）為中心的友方範圍
   * （形狀沿用 shape，單次人數上限是 shape.maxTargets，玩家最先算）；指定同伴編號時只對那一隻，指定自己時只對自己。
   */
  readonly beneficiary?: 'ally'
  readonly effect: StrikeEffect | MagicDamageEffect | HealEffect | MpRestoreEffect | StealthEffect | DashEffect | PassiveEffect | BuffEffect | StatusEffect | ShieldEffect | SummonEffect | RallyEffect | RecallEffect | EnterFormEffect
}

export type Skills = Readonly<Record<string, SkillDef>>

export const runningHint = '任一加速組生效即跑步，兩組共用跑步基速'

/**
 * 各職業的技能；鍵是快捷欄與存檔引用的 id。哪個職業幾級學得會、怎麼取得，見職業資料的技能清單與技能書（src/data/items.ts）。
 * 數值是初始建議，由平衡測試與試玩調整。
 */
export const skills: Skills = {
  'flame-strike': {
    name: '烈焰重擊',
    description: '對目前目標揮出一記重擊，傷害 1.8 倍，命中提高',
    mpCost: 8,
    cooldownMs: 6000,
    effect: { kind: 'strike', damageMultiplier: 1.8, hitBonus: 15 },
  },
  'battle-fervor': {
    name: '戰意燃燒',
    description: '20 秒內近戰傷害提高 30%',
    mpCost: 10,
    cooldownMs: 30_000,
    effect: { kind: 'buff', durationMs: 20_000, meleeDamagePercent: 30 },
  },
  'ash-ward': {
    name: '灰燼護體',
    description: '20 秒內防禦增加 6 點',
    mpCost: 10,
    cooldownMs: 30_000,
    effect: { kind: 'buff', durationMs: 20_000, bonuses: { defense: 6 } },
  },
  'draw-flame': {
    name: '引火',
    description: '以自己為中心引來周圍 3 格內最多 8 隻怪物的注意，6 秒內牠們只盯著你；技藝，沉默擋不住',
    mpCost: 15,
    cooldownMs: 12_000,
    shape: { kind: 'self-circle', radius: 3, maxTargets: 8 },
    effect: { kind: 'status', status: 'taunt', target: 'enemy', durationMs: 6000, successPercent: 90 },
  },
  'hearth-quake': {
    name: '爐震',
    description: '以自己為中心震擊周圍 2 格內最多 6 隻怪物，傷害 1.2 倍，八成機率使它們暈眩 1.5 秒',
    mpCost: 20,
    cooldownMs: 20_000,
    shape: { kind: 'self-circle', radius: 2, maxTargets: 6 },
    effect: { kind: 'strike', damageMultiplier: 1.2, hitBonus: 20, onHit: { status: 'stun', chance: 0.8, durationMs: 1500 } },
  },
  'hearth-wall': {
    name: '爐壁',
    description: '15 秒內替自己加一層護盾，吸收 40 點加最大 HP 的 20%',
    mpCost: 25,
    cooldownMs: 45_000,
    effect: { kind: 'shield', durationMs: 15_000, amount: 40, maxHpPercent: 20 },
  },
  'undying-ember': {
    name: '殘燼不熄',
    description: '被動：HP 低於四成時，傷害減免 15%；回燼反擊姿態期間，反擊的觸發機率再提高 25%',
    mpCost: 0,
    cooldownMs: 0,
    effect: { kind: 'passive', when: { hpBelow: 0.4 }, bonuses: { damageReduction: 15 }, reactionChanceBonus: 0.25 },
  },
  'riposte-stance': {
    name: '回燼反擊',
    description: '30 秒內，被近戰命中前有三成機率迴避並以 1.5 倍傷害反擊；要拿雙手刃才放得出來，中途換掉武器反擊就失效',
    mpCost: 30,
    cooldownMs: 60_000,
    requiresWeapon: ['two-handed-blade'],
    effect: { kind: 'buff', durationMs: 30_000, reaction: { trigger: 'before-melee-hit', chance: 0.3, weaponTypes: ['two-handed-blade'], counterMultiplier: 1.5 } },
  },
  'precise-shot': {
    name: '精準射擊',
    description: '對目標射出一箭，傷害 1.4 倍，命中大幅提高；要持弓，耗 1 支箭',
    mpCost: 5,
    cooldownMs: 3000,
    requiresWeapon: ['bow'],
    ammoCost: 1,
    effect: { kind: 'strike', damageMultiplier: 1.4, hitBonus: 30 },
  },
  'cinder-arrow': {
    name: '滯燼箭',
    description: '射出纏著灰燼的箭，使目標減速 40%，持續 5 秒；要持弓，耗 1 支箭',
    mpCost: 6,
    cooldownMs: 8000,
    requiresWeapon: ['bow'],
    ammoCost: 1,
    effect: { kind: 'status', status: 'slow', target: 'enemy', durationMs: 5000, strength: 40, successPercent: 75 },
  },
  'ember-sight': {
    name: '燼目',
    description: '60 秒內遠程命中 +10',
    mpCost: 10,
    cooldownMs: 30_000,
    effect: { kind: 'buff', durationMs: 60_000, bonuses: { rangedHit: 10 } },
  },
  'ash-stride': {
    name: '燼步',
    description: '30 秒內移動速度 +25、攻擊速度 +15',
    mpCost: 12,
    cooldownMs: 45_000,
    effect: { kind: 'buff', durationMs: 30_000, bonuses: { moveSpeed: 25, attackSpeed: 15 } },
  },
  multishot: {
    name: '多重射擊',
    description: '對目標連射三支箭，每支各自判命中、傷害 0.8 倍；要持弓，耗 3 支箭',
    mpCost: 12,
    cooldownMs: 6000,
    requiresWeapon: ['bow'],
    effect: { kind: 'strike', damageMultiplier: 0.8, hitBonus: 10, shots: 3 },
  },
  'pierce-shot': {
    name: '穿透射擊',
    description: '射出貫穿一條直線的箭，最多打中 5 隻怪物，傷害 1.3 倍；要持弓，耗 2 支箭',
    mpCost: 14,
    cooldownMs: 8000,
    range: 8,
    shape: { kind: 'line', length: 8, width: 1, maxTargets: 5 },
    requiresWeapon: ['bow'],
    ammoCost: 2,
    effect: { kind: 'strike', damageMultiplier: 1.3, hitBonus: 10 },
  },
  'blood-for-mana': {
    name: '以血換魔',
    description: '耗最大 HP 的 20%，回復 40 點 MP；HP 不夠時放不出來，不會把自己換死',
    mpCost: 0,
    cooldownMs: 10_000,
    hpCost: { maxHpPercent: 20 },
    effect: { kind: 'mp-restore', amount: 40 },
  },
  'arrow-rain': {
    name: '箭雨',
    description: '朝目標周圍 3 格落下箭雨，最多打中 8 隻怪物，傷害 1.6 倍；要持弓，耗 6 支箭',
    mpCost: 30,
    cooldownMs: 30_000,
    range: 8,
    shape: { kind: 'target-circle', radius: 3, maxTargets: 8 },
    requiresWeapon: ['bow'],
    ammoCost: 6,
    effect: { kind: 'strike', damageMultiplier: 1.6, hitBonus: 20 },
  },
  firebolt: {
    name: '火矢',
    description: '向目標射出一支火矢，造成魔法傷害',
    mpCost: 4,
    cooldownMs: 0,
    tier: 1,
    spell: true,
    range: 7,
    castMs: 600,
    effect: { kind: 'magic-damage', power: 14 },
  },
  mend: {
    name: '癒光',
    description: '治療自己或同伴，回復 30 點 HP 加上智力帶來的魔法傷害加成',
    mpCost: 8,
    cooldownMs: 2000,
    tier: 1,
    spell: true,
    beneficiary: 'ally',
    castMs: 1000,
    effect: { kind: 'heal', amount: 30 },
  },
  fireball: {
    name: '火球',
    description: '在目標周圍 1 格炸出一團火，最多打中 5 隻怪物，造成魔法傷害',
    mpCost: 10,
    cooldownMs: 0,
    tier: 2,
    spell: true,
    range: 7,
    castMs: 900,
    shape: { kind: 'target-circle', radius: 1, maxTargets: 5 },
    effect: { kind: 'magic-damage', power: 28 },
  },
  lull: {
    name: '睡眠',
    description: '使目標沉睡 8 秒（受到傷害就會醒來）',
    mpCost: 12,
    cooldownMs: 10_000,
    tier: 2,
    spell: true,
    range: 7,
    castMs: 600,
    effect: { kind: 'status', status: 'sleep', target: 'enemy', durationMs: 8000, successPercent: 75 },
  },
  frostbind: {
    name: '冰封',
    description: '把目標凍住 5 秒，凍住期間無法行動',
    mpCost: 18,
    cooldownMs: 12_000,
    tier: 3,
    spell: true,
    range: 7,
    castMs: 800,
    effect: { kind: 'status', status: 'freeze', target: 'enemy', durationMs: 5000, successPercent: 70 },
  },
  'ward-of-ash': {
    name: '魔抗屏障',
    description: '對自己施放時，60 秒內魔法抗性 +6。可指定同伴，但同伴受魔法傷害時不計魔抗。',
    mpCost: 20,
    cooldownMs: 30_000,
    tier: 3,
    spell: true,
    beneficiary: 'ally',
    castMs: 600,
    effect: { kind: 'buff', durationMs: 60_000, bonuses: { magicResist: 6 } },
  },
  hush: {
    name: '沉默',
    description: '使目標沉默 10 秒，沉默的怪物不能施法，只能近戰',
    mpCost: 22,
    cooldownMs: 15_000,
    tier: 4,
    spell: true,
    range: 7,
    castMs: 800,
    effect: { kind: 'status', status: 'silence', target: 'enemy', durationMs: 10_000, successPercent: 70 },
  },
  'smoke-shroud': {
    name: '隱身術',
    description: '30 秒內隱身，怪物要貼身才看得到你；出手攻擊或受到傷害就會解除',
    mpCost: 25,
    cooldownMs: 20_000,
    tier: 4,
    spell: true,
    castMs: 800,
    effect: { kind: 'stealth', durationMs: 30_000 },
  },
  firestorm: {
    name: '烈焰風暴',
    description: '在目標周圍 2 格捲起烈焰風暴，最多打中 8 隻怪物，造成大量魔法傷害',
    mpCost: 40,
    cooldownMs: 8000,
    tier: 5,
    spell: true,
    range: 7,
    castMs: 1500,
    shape: { kind: 'target-circle', radius: 2, maxTargets: 8 },
    effect: { kind: 'magic-damage', power: 55 },
  },
  'ember-fall': {
    name: '焚燼天降',
    description: '餘燼自天而降，吞沒你周圍 4 格內最多 12 隻怪物，造成極大的魔法傷害',
    mpCost: 80,
    cooldownMs: 30_000,
    tier: 6,
    spell: true,
    castMs: 2000,
    shape: { kind: 'self-circle', radius: 4, maxTargets: 12 },
    effect: { kind: 'magic-damage', power: 110 },
  },
  'smoke-veil': {
    name: '煙遁',
    description: '20 秒內隱身；隱身解除後 5 秒內攻擊速度 +30',
    mpCost: 12,
    cooldownMs: 25_000,
    effect: { kind: 'stealth', durationMs: 20_000, onBreak: { kind: 'buff', durationMs: 5000, bonuses: { attackSpeed: 30 } } },
  },
  ambush: {
    name: '突襲',
    description: '對目標發動突襲，傷害 1.2 倍；隱身中突襲再乘 2 倍，打完才解除隱身',
    mpCost: 10,
    cooldownMs: 8000,
    statusBonus: { status: 'stealth', multiplier: 2 },
    effect: { kind: 'strike', damageMultiplier: 1.2, hitBonus: 30 },
  },
  envenom: {
    name: '附毒',
    description: '被動：武器命中時有三成機率使目標中毒 6 秒，每秒 4 點傷害',
    mpCost: 0,
    cooldownMs: 0,
    effect: { kind: 'passive', onHit: { status: 'dot', chance: 0.3, durationMs: 6000, strength: 4 } },
  },
  'shadow-step': {
    name: '迅影',
    description: '朝已鎖定的目標衝出最多 4 格，路上遇到牆或被占住的格子就停下；不會解除隱身',
    mpCost: 6,
    cooldownMs: 8000,
    range: 8,
    effect: { kind: 'dash', distance: 4 },
  },
  'ember-surge': {
    name: '燼血激發',
    description: '30 秒內力量 +3、敏捷 +3、迴避 +3、移動速度 +20',
    mpCost: 25,
    cooldownMs: 60_000,
    effect: { kind: 'buff', durationMs: 30_000, attributes: { str: 3, dex: 3 }, bonuses: { dodge: 3, moveSpeed: 20 } },
  },
  'twin-fang': {
    name: '雙持',
    description: '被動：只在手持雙短刃時，命中有 12% 機率造成雙倍傷害',
    mpCost: 0,
    cooldownMs: 0,
    effect: { kind: 'passive', when: { weaponTypes: ['dual-daggers'] }, doubleDamageChance: 0.12 },
  },
  desperation: {
    name: '亡命',
    description: '被動：HP 低於 35% 時，物理傷害提高 30%',
    mpCost: 0,
    cooldownMs: 0,
    effect: { kind: 'passive', when: { hpBelow: 0.35 }, damagePercent: 30 },
  },
  'blood-strike': {
    name: '耗血重擊',
    description: '耗最大 HP 的 15%，對目標重擊，傷害 1.5 倍並再加上耗掉 HP 的兩倍；HP 不夠時放不出來',
    mpCost: 5,
    cooldownMs: 10_000,
    hpCost: { maxHpPercent: 15 },
    hpDamageRatio: 2,
    effect: { kind: 'strike', damageMultiplier: 1.5, hitBonus: 30 },
  },
  'swift-cut': {
    name: '迅刃',
    description: '對目標快速斬一刀，傷害 1.1 倍，命中時加 1 層烙痕、連擊 +1 層；身上每層連擊讓這一斬再 +3% 傷害',
    mpCost: 4,
    cooldownMs: 2000,
    statusBonus: { status: 'combo', multiplier: 1, perStack: 0.03 },
    comboGain: 1,
    effect: { kind: 'strike', damageMultiplier: 1.1, hitBonus: 10, marks: [{ status: 'brand', strength: 5, durationMs: 8000, maxStacks: 5 }] },
  },
  'whirl-slash': {
    name: '迴旋斬',
    description: '以自己為中心旋斬周圍 1 格內最多 4 隻怪物，傷害 0.8 倍，命中的各加 1 層烙痕，整次連擊 +1 層；每層連擊再 +3% 傷害',
    mpCost: 8,
    cooldownMs: 5000,
    shape: { kind: 'self-circle', radius: 1, maxTargets: 4 },
    statusBonus: { status: 'combo', multiplier: 1, perStack: 0.03 },
    comboGain: 1,
    effect: { kind: 'strike', damageMultiplier: 0.8, hitBonus: 10, marks: [{ status: 'brand', strength: 5, durationMs: 8000, maxStacks: 5 }] },
  },
  'triple-edge': {
    name: '三連刃',
    description: '對目標連斬三下，每下傷害 0.7 倍，各自判命中；每一下命中加 1 層烙痕，整次連擊 +3 層；每層連擊再 +3% 傷害',
    mpCost: 10,
    cooldownMs: 8000,
    statusBonus: { status: 'combo', multiplier: 1, perStack: 0.03 },
    comboGain: 3,
    effect: { kind: 'strike', damageMultiplier: 0.7, hitBonus: 10, hits: 3, marks: [{ status: 'brand', strength: 5, durationMs: 8000, maxStacks: 5 }] },
  },
  'phantom-step': {
    name: '步影',
    description: '朝已鎖定的目標衝最多 6 格、停在牠身邊，不造成傷害，連擊 +1 層；路上被擋得一步都動不了就放不出來，不扣 MP',
    mpCost: 6,
    cooldownMs: 8000,
    range: 6,
    comboGain: 1,
    effect: { kind: 'dash', distance: 6, needsRoom: true },
  },
  opening: {
    name: '破綻',
    description: '對目標點出破綻，傷害 0.5 倍，加 2 層烙痕並讓牠防禦降低 20%、持續 6 秒，連擊 +1 層；每層連擊再 +6% 傷害',
    mpCost: 12,
    cooldownMs: 15_000,
    statusBonus: { status: 'combo', multiplier: 1, perStack: 0.06 },
    comboGain: 1,
    effect: { kind: 'strike', damageMultiplier: 0.5, hitBonus: 20, marks: [{ status: 'brand', strength: 5, stacks: 2, durationMs: 8000, maxStacks: 5 }, { status: 'defense-down', strength: 20, durationMs: 6000 }] },
  },
  'dance-flow': {
    name: '連舞',
    description: '被動：連擊的窗口多 2 秒、層數上限多 1 層',
    mpCost: 0,
    cooldownMs: 0,
    effect: { kind: 'passive', comboWindowMs: 2000, comboMaxStacks: 1 },
  },
  'blade-frenzy': {
    name: '刃舞狂熱',
    description: '20 秒內攻擊速度 +20、迴避 +10',
    mpCost: 20,
    cooldownMs: 60_000,
    effect: { kind: 'buff', durationMs: 20_000, bonuses: { attackSpeed: 20, dodge: 10 } },
  },
  'ember-dance-awakening': {
    name: '舞燼覺醒',
    description: '進入舞燼形態 40 秒：攻擊 +15%、攻擊速度 +25、移動速度 +15、迴避 +10，職業技能照常可用；已有形態時直接取代',
    mpCost: 30,
    cooldownMs: 240_000,
    effect: { kind: 'enter-form', formId: 'ember-dance', durationMs: 40_000 },
  },
  finale: {
    name: '終幕舞',
    description: '引爆目標身上全部烙痕：傷害 1.5 倍，每層烙痕再 +0.4 倍；要手持迴旋刃、身上至少 3 層連擊，不加也不耗連擊；舞燼形態中傷害再乘 1.3',
    mpCost: 25,
    cooldownMs: 20_000,
    requiresWeapon: ['whirl-blade'],
    requiresCombo: 3,
    statusBonus: { status: 'form', formId: 'ember-dance', multiplier: 1.3 },
    effect: { kind: 'strike', damageMultiplier: 1.5, hitBonus: 20, detonate: { status: 'brand', perStackMultiplier: 0.4 } },
  },
  'lamp-ward': {
    name: '燈火庇護',
    description: '以自己為中心，30 秒內替 3 格內最多 5 位友方（你與同伴）防禦 +4、傷害減免 +8%',
    mpCost: 14,
    cooldownMs: 20_000,
    spell: true,
    beneficiary: 'ally',
    shape: { kind: 'self-circle', radius: 3, maxTargets: 5 },
    effect: { kind: 'buff', durationMs: 30_000, bonuses: { defense: 4, damageReduction: 8 } },
  },
  'lamp-mend': {
    name: '燈火回春',
    description: '治療自己或同伴，回復 28 點 HP 加上智力與燈杖的治癒加成；沒指定時治療血量比例最低的同伴',
    mpCost: 8,
    cooldownMs: 1500,
    spell: true,
    beneficiary: 'ally',
    effect: { kind: 'heal', amount: 28 },
  },
  'lamp-valor': {
    name: '燈戰意',
    description: '以自己為中心，30 秒內替 3 格內最多 5 位友方攻擊 +10%、命中 +8',
    mpCost: 12,
    cooldownMs: 20_000,
    spell: true,
    beneficiary: 'ally',
    shape: { kind: 'self-circle', radius: 3, maxTargets: 5 },
    effect: { kind: 'buff', durationMs: 30_000, meleeDamagePercent: 10, bonuses: { meleeHit: 8, rangedHit: 8 } },
  },
  'rally-command': {
    name: '號令',
    description: '全部同伴立刻改打你鎖定的目標，10 秒內攻擊 +15%；沒有同伴或沒有目標時放不出來，不扣 MP',
    mpCost: 10,
    cooldownMs: 15_000,
    effect: { kind: 'rally', buff: { kind: 'buff', durationMs: 10_000, meleeDamagePercent: 15 } },
  },
  'recall-companions': {
    name: '喚歸',
    description: '全部同伴立刻出現在你身旁；沒有同伴時放不出來，不扣 MP',
    mpCost: 8,
    cooldownMs: 20_000,
    effect: { kind: 'recall' },
  },
  'lamp-wisp': {
    name: '燈靈',
    description: '點起一盞燈靈，一隻射程 4 的弱小遠程同伴，3 分鐘；強度只看你的等級，吃同伴強化，重施只刷新時限',
    mpCost: 20,
    cooldownMs: 10_000,
    spell: true,
    effect: { kind: 'summon', companionKind: 'lamp-wisp', count: 1, durationMs: 180_000, power: 'caster-level' },
  },
  'mass-mend': {
    name: '群癒',
    description: '以自己為中心，替 3 格內最多 5 位友方各回復 22 點 HP 加上智力與燈杖的治癒加成',
    mpCost: 26,
    cooldownMs: 10_000,
    spell: true,
    beneficiary: 'ally',
    shape: { kind: 'self-circle', radius: 3, maxTargets: 5 },
    effect: { kind: 'heal', amount: 22 },
  },
  'ember-aegis': {
    name: '護燼',
    description: '20 秒內替友方加一層護盾，吸收 30 點加最大 HP 的 10%；帶同伴編號只護那一隻，沒帶時護 3 格內最多 5 位友方',
    mpCost: 22,
    cooldownMs: 20_000,
    spell: true,
    beneficiary: 'ally',
    shape: { kind: 'self-circle', radius: 3, maxTargets: 5 },
    effect: { kind: 'shield', durationMs: 20_000, amount: 30, maxHpPercent: 10 },
  },
  dominion: {
    name: '統御',
    description: '被動：所有同伴的最大 HP 與傷害 +20%，同伴名額多 1 格',
    mpCost: 0,
    cooldownMs: 0,
    effect: { kind: 'passive', bonuses: { companionPowerPct: 20 }, companionSlots: 1 },
  },
  'all-lamps': {
    name: '眾燈齊明',
    description: '40 秒內替 5 格內最多 8 位友方攻擊 +20%、傷害減免 +15%，每秒回復 2% 最大 HP',
    mpCost: 60,
    cooldownMs: 180_000,
    spell: true,
    beneficiary: 'ally',
    shape: { kind: 'self-circle', radius: 5, maxTargets: 8 },
    effect: { kind: 'buff', durationMs: 40_000, meleeDamagePercent: 20, bonuses: { damageReduction: 15 }, regenPercent: 2 },
  },
  'call-cinder-wisp': {
    name: '喚燼焰靈',
    description: '喚出一隻燼焰靈，貼身近戰的弱小同伴，3 分鐘；強度只看你的等級，重施只刷新時限',
    mpCost: 22,
    cooldownMs: 3000,
    tier: 2,
    spell: true,
    effect: { kind: 'summon', companionKind: 'cinder-wisp', count: 1, durationMs: 180_000, power: 'caster-level' },
  },
  'call-ash-thralls': {
    name: '喚灰燼僕從',
    description: '一次喚出三隻灰燼僕從，各佔 1 格（名額不夠整筆放不出來），2 分鐘；強度只看你的等級',
    mpCost: 45,
    cooldownMs: 30_000,
    tier: 4,
    spell: true,
    effect: { kind: 'summon', companionKind: 'ash-thrall', count: 3, durationMs: 120_000, power: 'caster-level' },
  },
  'call-forge-wraith': {
    name: '喚爐心幽魂',
    description: '喚出一隻爐心幽魂，佔 2 格的強力近戰同伴，4 分鐘；強度只看你的等級，冷卻很長',
    mpCost: 90,
    cooldownMs: 120_000,
    tier: 5,
    spell: true,
    effect: { kind: 'summon', companionKind: 'forge-wraith', count: 1, durationMs: 240_000, power: 'caster-level' },
  },
  'swift-wind': {
    name: '疾行術',
    description: '180 秒內攻擊與移動速度各 +25。與綠色藥水、強效綠色藥水只保留最後一次效果，時間重算。' + runningHint,
    mpCost: 12,
    cooldownMs: 10_000,
    spell: true,
    effect: { kind: 'buff', group: 'haste', durationMs: 180_000, bonuses: { attackSpeed: 25, moveSpeed: 25 } },
  },
  'giant-strength': {
    name: '巨力術',
    description: '300 秒內力量 +3。與巨力藥劑只保留最後一次效果，時間重算',
    mpCost: 8,
    cooldownMs: 10_000,
    spell: true,
    effect: { kind: 'buff', group: 'might', durationMs: 300_000, attributes: { str: 3 } },
  },
  'cats-grace': {
    name: '靈巧術',
    description: '300 秒內敏捷 +3。與靈巧藥劑只保留最後一次效果，時間重算',
    mpCost: 8,
    cooldownMs: 10_000,
    spell: true,
    effect: { kind: 'buff', group: 'agility', durationMs: 300_000, attributes: { dex: 3 } },
  },
  'stone-skin': {
    name: '岩膚術',
    description: '240 秒內防禦 +5。與鐵皮藥劑只保留最後一次效果，時間重算',
    mpCost: 10,
    cooldownMs: 10_000,
    spell: true,
    effect: { kind: 'buff', group: 'skin', durationMs: 240_000, bonuses: { defense: 5 } },
  },
  'blade-blessing': {
    name: '祝刃術',
    description: '240 秒內近戰與遠程傷害各 +4。重施會重新計時，效果不累加',
    mpCost: 12,
    cooldownMs: 10_000,
    spell: true,
    effect: { kind: 'buff', group: 'blade', durationMs: 240_000, bonuses: { meleeDamage: 4, rangedDamage: 4 } },
  },
  'clear-mind': {
    name: '凝神術',
    description: '180 秒內魔力回復 +3。與藍色藥水只保留最後一次效果，時間重算',
    mpCost: 10,
    cooldownMs: 10_000,
    spell: true,
    effect: { kind: 'buff', group: 'focus', durationMs: 180_000, bonuses: { mpRegen: 3 } },
  },
  'life-bloom': {
    name: '回春術',
    description: '30 秒內每秒回復最大 HP 的 1%。重施會重新計時，效果不累加',
    mpCost: 16,
    cooldownMs: 20_000,
    spell: true,
    effect: { kind: 'buff', group: 'bloom', durationMs: 30_000, regenPercent: 1 },
  },
  'arcane-fire': {
    name: '熾魂術',
    description: '180 秒內魔法傷害 +5。與智慧藥水只保留最後一次效果，時間重算',
    mpCost: 14,
    cooldownMs: 10_000,
    spell: true,
    effect: { kind: 'buff', group: 'wisdom', durationMs: 180_000, bonuses: { magicDamage: 5 } },
  },
}
