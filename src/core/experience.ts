import { experienceCurveRules } from '../data/character'

function buildCurve({ start, early, turnLevel, late, nominalCap }: typeof experienceCurveRules): readonly number[] {
  const needs: number[] = []
  let need = start
  for (let level = 1; level < nominalCap; level++) {
    if (level > 1) need *= level <= turnLevel ? early : late
    needs.push(Math.round(need))
  }
  return needs
}

/** 經驗曲線：第 n 項是從 n 級升到 n + 1 級所需的經驗；長度決定等級上限（項數 + 1）。 */
export const experienceCurve = buildCurve(experienceCurveRules)

/** 等級上限；由經驗曲線的長度決定。 */
export const levelCap = experienceCurve.length + 1

/** 從該等級升到下一級所需的經驗；已在上限時為 null。畫面可用它畫經驗條。 */
export function expToNextLevel(level: number): number | null {
  return experienceCurve[level - 1] ?? null
}
