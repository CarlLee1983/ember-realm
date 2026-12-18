import { skills } from './data/skills'
import { controlStatuses, harmfulStatuses, statusRules, type StatusKind } from './data/status'
import { statusHints, statusLabels } from './render/overlay/labels'
import { access, type Entry } from './bestiary-data'

export function conditions():Entry[] {
  const entries:Entry[] = []
  for (const id of Object.keys(statusLabels) as StatusKind[]) {
    const subtitle = controlStatuses.includes(id) ? '控制' : harmfulStatuses.some(s => s === id) ? '負面狀態' : '角色狀態'
    const lines:Entry['lines'] = [['效果',statusHints[id]]]
    if (controlStatuses.includes(id)) lines.push(['保護','解除後 ' + statusRules.controlProtectionMs / 1000 + ' 秒內免受同類控制'])
    const related = Object.values(skills).filter(s => {
      const effect = s.effect
      return effect.kind === id || effect.kind === 'status' && effect.status === id ||
        'onHit' in effect && effect.onHit?.status === id ||
        effect.kind === 'strike' && effect.marks?.some(m => m.status === id) ||
        id === 'form' && effect.kind === 'enter-form' || id === 'combo' && s.comboGain
    })
    if (related.length) lines.push(['技能',related.map(s => s.name).join('、')])
    entries.push({id,folder:'statuses',name:statusLabels[id],group:'基本',subtitle,lines})
  }
  for (const [id,s] of Object.entries(skills)) {
    const effect = s.effect
    const buff = effect.kind === 'buff' ? effect : effect.kind === 'stealth' ? effect.onBreak : effect.kind === 'rally' ? effect.buff : undefined
    if (!buff) continue
    const subtitle = effect.kind === 'stealth' ? '解除隱身時' : effect.kind === 'rally' ? '同伴增益' : '技能增益'
    entries.push({id,folder:'buffs',name:s.name,group:'增益',subtitle,
      lines:[['效果',s.description],['增益',buff.durationMs / 1000 + ' 秒'],['習得',access(id)]]})
  }
  return entries
}

const visuals: [string,string,string,string][] = [
  ['arrow','箭矢','出手','遠程攻擊射出的箭矢'],
  ['bolt','法術彈','出手','魔法攻擊飛向目標的光彈'],
  ['hit','命中','出手','攻擊擊中目標時的火花'],
  ['slash-steel','近戰刀光','出手','近戰揮砍時的金色刀光'],
  ['slash-knell','喪鐘騎士刀光','出手','裂燼揮劍下劈時，熔火刀光沿著劍尖落下。'],
  ['absorb','護盾吸收','防禦','護盾替角色擋下傷害'],
  ['counter','反擊','防禦','觸發反擊時的回擊光芒'],
  ['monster-cast','怪物施法','怪物','怪物出招前的施法預警'],
  ['monster-burst','範圍爆裂','怪物','怪物範圍攻擊生效時的爆裂'],
  ['boss-fall','首領消散','怪物','擊敗首領時的消散效果'],
  ['summon','同伴登場','同伴','同伴現身時的足下法陣'],
  ['dismiss','同伴消散','同伴','同伴離開時的消散效果'],
  ['transform','變身','角色','變身時的金色火環'],
  ['revert','解除變身','角色','形態解除時散落的灰燼'],
  ['level-up','升級','角色','角色升級時的金色光芒'],
  ['revive','重生','角色','死亡後重生的白羽'],
  ['recall','回城','移動','使用回城卷軸返回據點'],
  ['teleport','傳送','移動','據點傳送時的紫色光柱'],
  ['heal','恢復 HP','道具','使用 HP 藥水恢復生命'],
  ['mana','恢復 MP','道具','使用 MP 藥水恢復魔力'],
  ['enhance','強化光輝','道具','強化裝備時的光輝'],
  ['shatter','裝備毀損','道具','強化導致裝備毀損時飛散的碎片'],
]
export function effects():Entry[] {
  return visuals.map(([id,name,group,description]) => ({id,name,group,subtitle:group + ' · 特效',lines:[['時機',description]]}))
}
