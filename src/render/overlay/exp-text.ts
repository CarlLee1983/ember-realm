import { expToNextLevel } from '../../core/character'

/** 經驗條與角色視窗共用的寫法。百分比無條件捨去，還沒升級不會寫成 100%。 */
export function expText({ level, exp }: { level: number; exp: number }) {
  const limit = expToNextLevel(level)
  if (limit === null) return { value: '', ratio: '已滿級', percent: 100 }
  const percent = exp * 100 / limit
  return {
    value: exp.toLocaleString('zh-TW') + ' / ' + limit.toLocaleString('zh-TW'),
    ratio: (Math.floor(percent * 10) / 10).toFixed(1) + '%',
    percent,
  }
}
