import { experienceCurveRules } from '../data/character'

function buildCurve({ start, early, turnLevel, late, highLevel, nominalCap }: typeof experienceCurveRules): readonly number[] {
  const needs: number[] = []
  let need = start
  for (let level = 1; level < nominalCap; level++) {
    if (level > 1) need *= level <= turnLevel ? early : late
    needs.push(Math.round(need) * (level >= highLevel.fromLevel ? highLevel.multiplier : 1))
  }
  return needs
}

/** 經驗曲線：第 n 項是從 n 級升到 n + 1 級所需的經驗；長度決定等級上限（項數 + 1）。 */
export const experienceCurve = buildCurve(experienceCurveRules)

/** 累計經驗：到這個等級所需的總和加上這一級已有的經驗。 */
export function totalExperience(level: number, exp: number): number {
  return experienceCurve.slice(0, level - 1).reduce((sum, cost) => sum + cost, 0) + exp
}

/** 累計經驗對應的等級與該級內的經驗；超過等級上限的部分不溢出（上限的經驗恆為 0）。 */
export function levelAt(total: number): { readonly level: number; readonly exp: number } {
  let level = 1
  let exp = total
  for (let cost = expToNextLevel(level); cost !== null && exp >= cost; cost = expToNextLevel(level)) {
    exp -= cost
    level += 1
  }
  return { level, exp: expToNextLevel(level) === null ? 0 : exp }
}

/** 等級上限；由經驗曲線的長度決定。 */
export const levelCap = experienceCurve.length + 1

/** 從該等級升到下一級所需的經驗；已在上限時為 null。畫面可用它畫經驗條。 */
export function expToNextLevel(level: number): number | null {
  return experienceCurve[level - 1] ?? null
}
