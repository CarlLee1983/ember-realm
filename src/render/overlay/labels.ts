import { characterRules, growthRules, type AttributeKey, type DerivedStatKey } from '../../core/character'
import type { RejectReason } from '../../core/game'
import type { DeathGrade } from '../../data/death'
import type { ReputationTier } from '../../data/reputation'
import type { ArmorMaterial, EnhanceClass } from '../../data/equipment'
import type { BonusKey } from '../../data/items'
import { rateRules } from '../../data/rates'
import type { HireRejection } from '../../core/hiring'
import type { LearnStatus, SkillSource } from '../../core/learning'
import type { HireStance } from '../../data/mercenaries'
import type { SaveRejection } from '../../core/save'
import type { StatusKind } from '../../core/status'
import type { TrainingZone } from '../../data/zones'

export const attributeLabels: Readonly<Record<AttributeKey, string>> = {
  str: '力量',
  dex: '敏捷',
  con: '體質',
  int: '智力',
  spi: '精神',
}

export const statLabels: Readonly<Record<DerivedStatKey, string>> = {
  meleeDamage: '近戰傷害',
  meleeHit: '近戰命中',
  rangedDamage: '遠程傷害',
  rangedHit: '遠程命中',
  dodge: '迴避',
  defense: '防禦',
  hpMax: 'HP 上限',
  hpRegen: 'HP 回復',
  magicDamage: '魔法傷害',
  mpMax: 'MP 上限',
  mpRegen: 'MP 回復',
  magicResist: '魔法抗性',
  attackSpeed: '攻擊速度',
  moveSpeed: '移動速度',
  damageReduction: '傷害減免',
  companionPowerPct: '同伴強化',
  healBonus: '治癒加成',
  carryCapacity: '負重上限',
}

/** 裝備加成鍵的名稱：衍生數值同名，另有只給武器用的武器攻擊與武器命中。 */
export const bonusLabels: Readonly<Record<BonusKey, string>> = { ...statLabels, weaponAttack: '武器攻擊', weaponHit: '武器命中' }

/** 強化類別的名稱；背包的卷軸資訊與選目標提示共用。 */
export const enhanceClassLabels: Readonly<Record<EnhanceClass, string>> = { weapon: '武器', armor: '防具' }

/** 聲望級的名稱；訊息欄、角色視窗共用。 */
export const reputationLabels: Readonly<Record<ReputationTier, string>> = { respected: '受敬重', neutral: '平凡', infamous: '惡名' }

/** 死亡分級的名稱；HUD 與訊息欄共用。 */
export const deathGradeLabels: Readonly<Record<DeathGrade, string>> = { safe: '安全區', normal: '一般區', danger: '危險區' }

/** 世界地圖引路必須穿過越級練功區時，出發前給玩家看的話。 */
export function crossedWarning(zones: readonly Pick<TrainingZone, 'name' | 'levels'>[]): string {
  const places = zones.map(({ name, levels }) => `${name}（Lv.${levels.from}–${levels.to}）`).join('、')
  return `這條路會經過等級比你高的地區：${places}。確定要走，請按「仍要出發」。`
}

export const rejectMessages: Readonly<Record<RejectReason, string>> = {
  'ring-required': '請先戴上歸途戒指',
  'no-route': '找不到走得過去的路',
  'ring-no-mark': '尚未記下獵場位置',
  'ring-blocked': '目前無法傳送，請換個位置或稍後再試',
  'no-character': '還沒有建立角色',
  'character-exists': '已經建立過角色',
  'invalid-gender': '請選擇角色性別',
  'price-changed': '價格已變動，請重新確認金額',
  'gold-cap': '金幣已達上限，無法完成交易',
  'not-sellable': '這件道具不能出售',
  'item-wrong-class': '本職不符，無法使用這件道具',
  'unknown-class': '沒有這個職業',
  'invalid-name': `名稱需為 1 到 ${characterRules.nameMaxLength} 個字元，不可含控制字元或不可見的格式字元`,
  'invalid-points': '屬性點的分配數值無效',
  'points-sum-mismatch': '建角點數要全部分配完才能確認',
  'attribute-over-cap': '單項屬性超過建角上限',
  'over-attribute-cap': `單項屬性最高 ${growthRules.attributeHardCap}`,
  'insufficient-points': '可用點數不足',
  'monster-not-found': '找不到這隻怪物',
  'ground-item-not-found': '那件東西已經不在地上了',
  'item-not-found': '背包裡沒有這件道具',
  'not-equippable': '這件道具不能穿戴',
  'nothing-equipped': '這個欄位沒有裝備',
  'slot-mismatch': '這件裝備不能放在這個欄位',
  'class-not-allowed': '你的職業不能使用這件裝備或學這個技能',
  'offhand-occupied': '握法衝突：雙手武器要副手空著，副手有東西時不能拿雙手武器（先自己卸下）',
  'invalid-quantity': '數量不正確',
  'npc-not-found': '找不到這位 NPC',
  'out-of-reach': '離得太遠了，先走到對方旁邊',
  'material-reserved': '這些材料已保留，取消配方追蹤後才能出售',
  'unknown-recipe': '找不到這張配方',
  'missing-materials': '背包裡的製作材料不足',
  'not-for-sale': '商人不賣這件東西',
  'insufficient-gold': '金幣不足',
  overweight: '負重已滿，裝不下',
  'satiety-full': '飽食度已滿，不需要進食',
  'storage-full': '倉庫已滿：先清出空間',
  'item-equipped': '穿在身上的裝備要先卸下',
  'reputation-maxed': '你的聲望已經在平凡的上緣，不需要贖罪',
  'record-not-found': '找不到這筆復原紀錄：可能已經過期了',
  'invalid-slot': '沒有這個快捷欄格子',
  'empty-slot': '這一格是空的',
  'unknown-skill': '沒有這個技能',
  'not-learned': '還沒學會這個技能：先用技能書學會它',
  'already-learned': '這個技能已經學過了',
  'not-usable': '這件道具不能使用',
  'level-too-low': '等級不足，還不能使用這件道具',
  'essence-cap-reached': `餘燼精華已經用到上限（${growthRules.essenceLimit} 顆）`,
  'needs-allocation': '請在重置畫面分配屬性並按確認，重置才會生效',
  'needs-target': '強化卷軸要選一件裝備才能使用：請點背包或身上的裝備',
  'no-scroll': '背包裡沒有這種強化卷軸',
  'no-target': '找不到要強化的裝備',
  'not-enhanceable': '這件道具不能強化',
  'scroll-mismatch': '卷軸的類別不符：武器卷軸只能強化武器，防具卷軸只能強化防具',
  'max-enhancement': '這件裝備已經強化到上限',
  'on-cooldown': '技能冷卻中',
  'not-enough-mp': 'MP 不足',
  'not-enough-hp': '血量不夠：這個技能要耗 HP，剩下的 HP 要比消耗量多 1 點才放得出來',
  casting: '施法動作還沒結束，現在不能再出手',
  overloaded: '你背得太重了，不能攻擊也不能施法：先丟棄或賣掉一些東西',
  'passive-skill': '被動技能學會就一直生效，不能放上快捷欄或主動使用',
  'invalid-rate': `倍率需介於 ${rateRules.min} 到 ${rateRules.max}`,
  'no-target-in-range': '射程內沒有目標：先點選要攻擊的怪物並靠近它',
  'no-line-of-sight': '視線被擋住了：換個位置再試',
  'weapon-mismatch': '手上的武器不能使用這個技能',
  'no-ammo': '沒有彈藥：先把箭矢裝到彈藥欄（可回城補給）',
  'out-of-range': '走不到能出手的位置：目標太遠或被地形隔開',
  controlled: '你被控制住了，現在什麼都做不了',
  silenced: '你被沉默了，不能施放法術（技藝還能用）',
  'companion-slots-full': '同伴名額不足：先解散一些同伴再召喚或雇用',
  'other-mercenary': '你已經雇用了另一名傭兵：先解散他才能雇用別人',
  'companion-not-found': '找不到這隻同伴',
  'no-companions': '你身邊沒有同伴',
  'target-not-attackable': '那隻怪物不存在，或已進入安全區，不能下令攻擊',
  'settlement-not-found': '沒有這個據點',
  'settlement-unvisited': '還沒到過那個據點：先走到那裡，傳送師才送得過去',
  'already-here': '你已經在那個據點了',
  'item-bound': '綁定的道具與任務道具不能賣、不能存、不能丟',
  'quest-not-found': '沒有這個任務',
  'class-mismatch': '這不是你的職業的任務',
  'quest-done': '這個任務已經完成過了',
  'quest-active': '已經有進行中的等級任務：先完成或放棄它',
  'quest-not-active': '這個任務不在進行中',
  'objective-unmet': '任務目標還沒達成',
  'load-full': '負重已滿，領不了獎勵：先丟棄或賣掉一些東西，任務會保留',
  'needs-form': '變身卷軸要先選一個形態才能使用',
  'form-unavailable': '選不到這個形態：它的階數高過卷軸，或你的等級還不夠；卷軸沒有消耗',
  'form-blocked': '你在形態之中，職業技能被封鎖：先解除形態（藥水與卷軸照常可用）',
  'no-form': '你身上沒有形態可以解除',
  'combo-insufficient': '連擊層數不夠：先用連擊技累積層數再放這個技能',
  'dash-blocked': '位移被擋住了：路上沒有落腳處，換個位置再試',
}

/** 狀態效果的名稱；訊息欄與狀態圖示列共用。 */
export const statusLabels: Readonly<Record<StatusKind, string>> = {
  stun: '暈眩',
  bind: '束縛',
  freeze: '冰凍',
  slow: '減速',
  silence: '沉默',
  sleep: '睡眠',
  dot: '持續傷害',
  taunt: '嘲諷',
  shield: '護盾',
  stealth: '隱身',
  form: '形態',
  combo: '連擊',
  brand: '烙痕',
  'defense-down': '減防',
}

/** 狀態圖示列的暫代圖：每種狀態一個字（不引進第二個美術來源）；形態與技能增益用自己的美術。 */
export const statusGlyphs: Readonly<Record<StatusKind, string>> = {
  stun: '暈',
  bind: '縛',
  freeze: '凍',
  slow: '緩',
  silence: '默',
  sleep: '眠',
  dot: '灼',
  taunt: '嘲',
  shield: '盾',
  stealth: '隱',
  form: '變',
  combo: '連',
  brand: '痕',
  'defense-down': '破',
}

/** 狀態圖示游標停留時的說明；和 GLOSSARY 的定義一致。 */
export const statusHints: Readonly<Record<StatusKind, string>> = {
  stun: '無法行動',
  bind: '無法行動',
  freeze: '無法行動',
  slow: '移動與出手變慢',
  silence: '不能施放法術（技藝照常）',
  sleep: '無法行動',
  dot: '每秒受到傷害',
  taunt: '被迫攻擊嘲諷者',
  shield: '吸收傷害，吸收完就消失',
  stealth: '看不穿隱身的怪物要貼近才看得到你',
  form: '變身中：點一下可以解除',
  combo: '連擊技累積的層數，每層提高攻擊速度與連擊技傷害，窗口內沒再出手就歸零',
  brand: '每層讓目標受到的傷害增加',
  'defense-down': '防禦降低',
}

/** 招募官視窗每列不能雇用時寫的原因（列上只有短句，指令被拒的完整說明在 rejectMessages）。 */
export const hireBlockedLabels: Readonly<Record<HireRejection, string>> = {
  'level-too-low': '等級不足',
  'other-mercenary': '已有其他傭兵：先解散',
  'companion-slots-full': '名額不足',
  'insufficient-gold': '金幣不足',
}

export const hireStanceLabels: Readonly<Record<HireStance, string>> = { melee: '近戰', ranged: '遠程' }

/** 技能視窗與背包裡技能書旁的學習狀態。 */
export const learnStatusLabels: Readonly<Record<LearnStatus, string>> = {
  learnable: '可學',
  'level-too-low': '等級不足',
  'already-learned': '已學過',
  'class-not-allowed': '職業不可用',
}

export const armorMaterialLabels: Readonly<Record<ArmorMaterial, string>> = {
  light: '輕',
  medium: '中',
  heavy: '重',
}

export const skillSourceLabels: Readonly<Record<SkillSource, string>> = {
  shop: '商人販售',
  drop: '怪物掉落',
  quest: '任務獎勵',
}

const saveRejectMessages: Readonly<Record<SaveRejection, string>> = {
  'not-json': '這不是有效的 JSON 檔案',
  'unsupported-version': '存檔版本不符：這是舊版存檔，無法匯入',
  'invalid-structure': '存檔內容不正確',
}

/** 存檔被拒的原因；結構不符時附上出問題的欄位。 */
export function describeSaveRejection(reason: SaveRejection, detail?: string): string {
  return detail ? `${saveRejectMessages[reason]}（${detail}）` : saveRejectMessages[reason]
}
