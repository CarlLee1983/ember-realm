/**
 * 待校準的平衡格子（ticket 30 的基礎建設先於校準）：鍵是「職業 id:練功區 id:指標」，指標為 level（練過等級段）、gear（湊齊目標裝備）、lower（下界組）、assist（上界組），
 * 另有「職業 id:chain」（整程）與「職業 id:hire:雇用條目 id」（契約價格比例）。
 * 列在這裡的格子照實跑真正的窗口斷言，只是目前預期是紅的（balance-suite.ts 用 it.fails）；校準好之後把它從這裡刪掉，清單歸零就刪這個檔。
 * 不放寬窗口（balance-targets.ts），也不 skip。
 */
export const pendingCalibration: readonly string[] = [
  'ashhunter:deep-field:level',
  'ashhunter:deep-field:gear',
  'ashhunter:rust-waste:level',
  'ashhunter:grey-marsh:gear',
  'ashhunter:scorch-canyon:level',
  'ashhunter:scorch-canyon:gear',
  'ashhunter:dim-temple:level',
  'ashhunter:dim-temple:gear',
  'flamespeaker:dungeon:level',
  'flamespeaker:dim-temple:level',
  'flamespeaker:dim-temple:gear',
  'smokewalker:dungeon:level',
  'smokewalker:dungeon:gear',
  'smokewalker:dead-mine:level',
  'smokewalker:dead-mine:gear',
  'smokewalker:grey-marsh:level',
  'smokewalker:scorch-canyon:gear',
  'bladedancer:rust-waste:level',
  'bladedancer:dead-mine:level',
  'bladedancer:dead-mine:gear',
  'ashhunter:chain',
  'flamespeaker:chain',
  'smokewalker:chain',
  'bladedancer:chain',
  'lampbearer:chain',
]
