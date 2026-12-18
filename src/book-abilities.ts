import { classes } from './data/classes'
import { skills } from './data/skills'
import { items } from './data/items'
import { weaponTypes } from './data/weapons'
import { armorMaterialLabels } from './render/overlay/labels'
import { access, type Entry } from './bestiary-data'

export function professions():Entry[] {
  return Object.entries(classes).map(([id,c]) => ({
    id, name:c.name, group:c.tags[0], subtitle:c.role,
    pair:{folder:'portraits',titles:['角色','肖像']},
    lines:[
      ['定位',c.summary],
      ['特色',c.tags.join('、')],
      ['武器',c.weaponTypes.map(k => weaponTypes[k].name).join('、')],
      ['防具',c.armorMaterials.map(k => armorMaterialLabels[k]).join('、')],
      ['技能',c.skills.map(s => skills[s.skillId].name + '（' + (s.starter ? '初始' : s.minLevel + ' 級') + '）').join('、')],
    ],
  }))
}

export function abilities():Entry[] {
  return Object.entries(skills).map(([id,s]) => {
    const group = s.effect.kind === 'passive' ? '被動' : s.spell ? '法術' : '技藝'
    const lines:Entry['lines'] = [['效果',s.description],['習得',access(id)]]
    if (s.effect.kind !== 'passive') {
      const cost = [s.mpCost + ' MP',s.hpCost?.maxHpPercent && '最大 HP ' + s.hpCost.maxHpPercent + '%',
        s.hpCost?.amount && s.hpCost.amount + ' HP',s.ammoCost && s.ammoCost + ' 支箭',
        '冷卻 ' + s.cooldownMs / 1000 + ' 秒']
      lines.push(['施放',cost.filter(Boolean).join(' · ')])
    }
    if (s.range) lines.push(['射程',s.range + ' 格'])
    if (s.requiresWeapon?.length) lines.push(['武器',s.requiresWeapon.map(k => weaponTypes[k].name).join('、')])
    const books = Object.values(items).filter(d => d.use?.kind === 'learn-skill' && d.use.skillId === id)
    if (books.length) lines.push(['技能書',books.map(b => b.name).join('、')])
    return {id,name:s.name,group,subtitle:group,lines,pair:{folder:'casts',titles:['圖示','特效']}}
  })
}
