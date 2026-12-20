import { adventureClasses } from '../adventure'
import { speedMultiplier } from '../core/speed'
import { WALK_SPEED } from '../core/timing'
import { settlementsOf } from '../core/zones'
import { huntKinds, huntWorld } from '../data/hunts'
import { trainingZones, type TrainingZone } from '../data/zones'
import { items } from '../data/items'
import { skills } from '../data/skills'
import { gearPower } from './book-power'
import './journey.css'

function showcase(section: HTMLElement, choices: string[], render: (index: number) => string) {
  const row = document.createElement('div')
  row.className = 'journey-choices'
  const display = document.createElement('div')
  display.className = 'journey-feature'
  display.setAttribute('aria-live', 'polite')
  const buttons = choices.map((content, index) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.innerHTML = content
    button.onclick = () => select(index)
    return button
  })
  function select(index: number) {
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)))
    display.innerHTML = render(index)
  }
  row.append(...buttons)
  section.append(row, display)
  select(0)
}

function classFeature(id: string) {
  const role = adventureClasses[id]
  const weapon = role.starterKit.equipped?.find(key => items[key].slot === 'weapon')
  const kit = role.skills.filter(s => s.starter).map(({ skillId }) =>
    `<a href="#book/skills/${skillId}"><img loading="lazy" src="/detail/skills/${skillId}.png" alt="">${skills[skillId].name}</a>`)
  if (weapon) kit.unshift(`<a href="#book/items/${weapon}"><img loading="lazy" src="/detail/items/${weapon}.png" alt="">${items[weapon].name}</a>`)
  return `
    <img class="journey-portrait" loading="lazy" src="/detail/portraits/${id}.png" alt="${role.name}" width="490" height="486">
    <div class="journey-copy">
      <span>${role.role}</span>
      <h3>${role.name}</h3>
      <p>${role.summary}</p>
      <div class="journey-kit" role="group" aria-label="起手武器與技能">${kit.join('')}</div>
      <a class="journey-more" href="#book/classes/${id}">職業詳情</a>
    </div>`
}

const advice: Record<string, string> = {
  'near-field': '從爐火鎮往南走，先找灰燼甲殼和飛蛾鱗粉。留好材料，回鎮就能請鍛刃師製作蛾翼短刃。',
  'deep-field': '先在入口附近練手，等能穩定擊退灰燼野狼再往深處走。上高地前，記得補足藥水。',
  dungeon: '進地城前先清背包，留出自然回復的餘裕。聽見地獄犬吸氣，立刻往火道側面閃。',
  'rust-waste': '想試試二階變身？到荒原（18, 35）找灰鬃狼人，狩獵成功就能拿到卷軸。',
  'dead-mine': '想換上骷髏弓手的外形，帶弓到礦坑（25, 3）狩獵牠。使用卷軸前，先看形態能用的武器。',
  'grey-marsh': '走到灰沼（22, 28）尋找骷髏盾衛。擊倒牠取得三階變身卷軸，達 27 級就能變身。',
  'scorch-canyon': '想為下個獵場添件輕披風，就挑戰焦風之主。牠有機會掉落六職都能在 41 級穿上的風主羽氅。',
  'dim-temple': '在聖殿尋找霜牙狼王與赤羽神射。拿到四階卷軸後，還可以選擇近戰的裂燼或遠程的霜隼。',
}

function regionFeature(zone: TrainingZone) {
  const town = settlementsOf(huntWorld).find(t => t.id === zone.settlement)!
  return `
    <img class="journey-landscape" loading="lazy" src="/illustrations/maps/${zone.maps.at(-1)!.mapId}.png" alt="">
    <div class="journey-copy">
      <span>${town.name}　·　Lv. ${zone.levels.from}–${zone.levels.to}</span>
      <h3>${zone.name}</h3>
      <p>${advice[zone.id]}</p>
      <a class="journey-more" href="#book/zones/${zone.id}">地區詳情</a>
    </div>
    <a class="journey-boss" href="#book/monsters/${zone.boss}">
      <img loading="lazy" src="/illustrations/monsters/${zone.boss}.png" alt="">
      <span>首領</span>${huntKinds[zone.boss].name}
    </a>`
}

const green = items['green-potion'].use
const walkSeconds = 10 * (adventureClasses.warden.walkStepMs ?? 1000 / WALK_SPEED) / 1000
const runSeconds = 10 / (WALK_SPEED * speedMultiplier(green?.kind === 'buff' ? green.bonuses?.moveSpeed ?? 0 : 0))
const { values: attack, safeLevel } = gearPower('cinder-blade')!
const maxLevel = attack.length - 1
const extraAttack = attack.slice(safeLevel + 1).map(value => value - attack[0]).join('、')

const lessons = [
  ['從爐火鎮出發', '取名、選職業、分配屬性後，從爐火鎮往南走到<a href="#book/zones/near-field">近野外</a>。滑鼠左鍵點地面移動，點居民交談，點怪物追擊。按 G 開世界地圖，按 B 查圖鑑，查閱時遊戲會暫停。'],
  ['換裝與設定快捷鍵', '按 I 開背包，按 E 並排比較裝備。雙擊背包裡的武器穿上，雙擊身上裝備卸下。把藥水拖到快捷欄，按 1–8 使用。按 K 看技能，按 O 可更改快捷鍵配置。'],
  ['喝下綠水，跑得更快', `沒有其他移速修正時，直走 10 格要 ${walkSeconds} 秒，喝下<a href="#book/items/green-potion">綠色藥水</a>只要 ${runSeconds} 秒。綠水和<a href="#book/skills/swift-wind">疾行術</a>只保留後用的效果。職業加速可與其中一種疊加，例如守爐衛的<a href="#book/items/courage-potion">勇氣藥水</a>。任一組生效就會跑步。`],
  ['保持體力，留意負重', '負重達 50% 就停止自然回復，達 83% 連攻擊和施放技能都辦不到。一般模式每次死亡扣 100 點飽食度，低於 15% 時 HP、MP 不再自然回復。吃一份<a href="#book/items/hearth-cake">爐邊麵餅</a>可補 300 點。'],
  ['回城補給與共用倉庫', '戴著<a href="#book/items/hearth-ring">歸途戒指</a>按 R 記下獵場位置並回城。找商人買藥水、賣雜物，或找倉庫管理員把戰利品存給其他角色。共用倉庫有 80 格，存入免費，每筆取出收 50 金幣。關閉視窗後再按 R 返回記點，限用一次。'],
  ['打造第一把蛾翼短刃', '在近野外收集 3 份灰燼甲殼、2 份飛蛾鱗粉。到爐火鎮找鍛刃師，選「製作」再選<a href="#book/items/veil-fang">蛾翼短刃</a>。備好 20 金幣，帶著材料按「製作一件」。材料還沒齊就先追蹤配方，商店會替你保留所需份量。'],
  ['武器要強化到幾階？', `一般武器強化到 +${safeLevel} 都安全，再往上失敗會毀損武器。+${safeLevel + 1} 到 +${maxLevel} 的累計加成依序為 ${extraAttack} 點。法杖加魔法傷害，其他武器加武器攻擊。<a href="#book/items/cinder-blade">餘燼長劍</a>的基礎攻擊為 ${attack[0]}，+${maxLevel} 時為 ${attack[maxLevel]}。圖鑑可查各階數值，每刀實際傷害還要看敵人的防禦。`],
  ['躲開地獄犬的火道', '地城（28, 21）附近的<a href="#book/monsters/hellhound">地獄犬</a>一吸氣，就會鎖定最遠四格的直線火道。趁 1.2 秒蓄力往側面走出紅色箭頭，沿著火道後退仍可能被火焰追上。'],
  ['變身前先看武器', '在近野外狩獵攔路弓匪，拿到<a href="#book/items/transform-scroll-1">一階變身卷軸</a>。從背包使用，先看人型能拿的武器，再按「變身」消耗卷軸。武器不合會視為徒手。達 41 級後，用四階卷軸還能選擇傳奇形態。'],
]

export function mountJourney(root: HTMLElement): void {
  root.innerHTML = `
    <section id="classes"><h2>六大職業</h2></section>
    <section id="play">
      <img loading="lazy" src="/illustrations/maps/town.png" alt="">
      <h2>玩法指南</h2>
      <div class="journey-lessons">
        ${lessons.map(([title, body], i) => `<details ${i === 0 ? 'open' : ''}>
          <summary><span>0${i + 1}</span><strong>${title}</strong></summary>
          <p>${body}</p>
        </details>`).join('')}
      </div>
    </section>
    <section id="regions"><h2>地區探索</h2></section>`
  const roles = Object.entries(adventureClasses)
  showcase(root.querySelector('#classes')!, roles.map(([id, role]) =>
    `<img loading="lazy" src="/detail/emblems/${id}.png" alt="">${role.name}`),
    i => classFeature(roles[i][0]))
  showcase(root.querySelector('#regions')!, trainingZones.map(zone => zone.name),
    i => regionFeature(trainingZones[i]))
}
