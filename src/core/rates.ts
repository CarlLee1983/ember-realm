import { rateRules } from '../data/rates'

/** 倍率（見 GLOSSARY）：乘在基礎經驗、金幣與掉寶機率上的存檔層級乘數。 */
export interface Rates {
  readonly exp: number
  readonly gold: number
  readonly drop: number
}

export type RatesRejection = 'invalid-rate'

const rateKeys = ['exp', 'gold', 'drop'] as const

export const defaultRates: Rates = rateRules.defaults

/** 倍率存檔與指令共用的合法判斷：有限數字且落在可調範圍內。 */
export const isValidRate = (value: number) => Number.isFinite(value) && value >= rateRules.min && value <= rateRules.max

/** 只改給了的項目；任何一項不合法就整筆拒絕，不套用其他項。 */
export function changeRates(current: Rates, change: Partial<Rates>): { readonly ok: true; readonly rates: Rates; readonly changed: boolean } | { readonly ok: false; readonly reason: RatesRejection } {
  const given = rateKeys.flatMap(key => (change[key] === undefined ? [] : [[key, change[key]] as const]))
  if (given.some(([, value]) => !isValidRate(value))) return { ok: false, reason: 'invalid-rate' }
  const rates = { ...current, ...Object.fromEntries(given) }
  return { ok: true, rates, changed: given.some(([key, value]) => current[key] !== value) }
}

/** 擊殺給的經驗：基礎經驗乘經驗倍率後四捨五入。 */
export const scaledExp = (base: number, rates: Rates) => Math.round(base * rates.exp)
