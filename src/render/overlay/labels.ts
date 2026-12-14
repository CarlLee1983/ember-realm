import { characterRules, type AttributeKey, type DerivedStatKey } from '../../core/character'
import type { RejectReason } from '../../core/game'

export const attributeLabels: Readonly<Record<AttributeKey, string>> = {
  str: '力量',
  dex: '敏捷',
  con: '體質',
  int: '智力',
}

export const statLabels: Readonly<Record<DerivedStatKey, string>> = {
  attack: '攻擊',
  defense: '防禦',
  hit: '命中',
  dodge: '迴避',
  hpMax: 'HP 上限',
  mpMax: 'MP 上限',
}

export const rejectMessages: Readonly<Record<RejectReason, string>> = {
  'no-character': '還沒有建立角色',
  'character-exists': '已經建立過角色',
  'invalid-name': `名稱需為 1 到 ${characterRules.nameMaxLength} 個字元，不可含控制字元或不可見的格式字元`,
  'invalid-points': '屬性點的分配數值無效',
  'points-sum-mismatch': `初始的 ${characterRules.initialPoints} 點要全部分配完才能確認`,
  'attribute-over-cap': `單項屬性最高 ${characterRules.attributeCap}`,
  'insufficient-points': '可用點數不足',
  'monster-not-found': '找不到這隻怪物',
}
