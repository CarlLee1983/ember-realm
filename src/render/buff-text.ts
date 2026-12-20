import { classes } from '../data/classes'
import { items } from '../data/items'
import { enablesRunning } from '../core/speed'
import { runningHint, type BuffEffect } from '../data/skills'
import { attributeLabels, statLabels } from './overlay/labels'

const groups: Record<string,string> = {
  haste:'加速', 'class-haste':'職業加速', focus:'專注', wisdom:'智慧', skin:'鐵皮', sight:'鷹眼', might:'巨力', agility:'靈巧',
}

export function buffStats(effect: BuffEffect): string {
  const labels = { ...statLabels, ...attributeLabels, attackSpeed:'攻速', moveSpeed:'移速' }
  return Object.entries({ ...effect.bonuses, ...effect.attributes }).map(([key,n]) =>
    labels[key as keyof typeof labels] + (n > 0 ? ' +' : ' ') + n +
    (['attackSpeed','moveSpeed','damageReduction','companionPowerPct'].includes(key) ? '%' : '')
  ).join('、')
}

export function buffUse(effect: BuffEffect): string {
  const group = effect.group && groups[effect.group]
  const rule = group ? group + '組，後用取代前者' : '重複使用刷新時間'
  return [buffStats(effect), effect.durationMs/1000 + ' 秒', enablesRunning(effect.group) ? rule + '。' + runningHint : rule].join(' · ')
}

export function buffItemHint(id: string): string {
  const item = items[id]
  if (item?.use?.kind !== 'buff') return ''
  const target = item.classRestriction ? '限' + item.classRestriction.map(key => classes[key].name).join('、') : '全職業'
  return target + ' · ' + buffUse(item.use)
}
