import { advice } from './region-advice'
import { adventureClasses } from '../adventure'
import { speedMultiplier } from '../core/speed'
import { boatRules } from '../data/boat'
import { WALK_SPEED } from '../core/timing'
import { settlementsOf } from '../core/zones'
import { huntKinds, huntWorld } from '../data/hunts'
import { trainingZones, type TrainingZone } from '../data/zones'
import { items } from '../data/items'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { deathGradeLabels } from '../render/overlay/labels'
import { gearPower } from './book-power'
import { bookHash } from './book-filter'
import { mountOverview } from './journey-continent'
import { mapIllustration } from './map-illustration'
import { zonesOn } from '../continent'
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
  return (index: number) => {
    select(index)
    buttons[index].scrollIntoView({ block: 'start' })
  }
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

function regionFeature(zone: TrainingZone) {
  const town = settlementsOf(huntWorld).find(t => t.id === zone.settlement)!
  return `
    <img class="journey-landscape" loading="lazy" src="${mapIllustration(zone.maps.at(-1)!.mapId)}" alt="">
    <div class="journey-copy">
      <span>${town.name}　·　Lv. ${zone.levels.from}–${zone.levels.to}　·　${deathGradeLabels[zone.deathGrade]}</span>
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

const port = settlementsOf(huntWorld).find(town => town.id === 'port')!
const coast = trainingZones.filter(zone => zone.settlement === port.id)
const coastRoute = coast.map(zone => `<a href="#book/zones/${zone.id}">${zone.name}</a>`).join(' → ')

const coastTasks = new Set<string>()
for (const { npc, level, objective } of quests) {
  if (npc !== 'port-lamplighter' || objective.kind !== 'collect') continue
  const id = objective.itemId
  const zone = coast.find(z => z.levels.from === level)!
  coastTasks.add(`${level} 級到${zone.name}收集 ${objective.quantity} 片<a href="#book/items/${id}">${items[id].name}</a>`)
}

const lessons = [
  ['從爐火鎮出發', '取名、選職業、分配屬性後，從爐火鎮往南走到<a href="#book/zones/near-field">近野外</a>。左鍵點地面移動，點居民交談。游標變成劍時，點怪物追擊。小劍會跟著鎖定的怪物，點地面就能停止追擊。按 G 開世界地圖，按 B 查圖鑑，查閱時遊戲會暫停。'],
  ['換裝與設定快捷鍵', '按 I 開背包，按 E 並排比較裝備。雙擊背包裡的武器穿上，雙擊身上裝備卸下。把藥水拖到快捷欄，按 1–8 使用。按 K 看技能，按 O 可更改快捷鍵配置。'],
  ['喝下綠水，跑得更快', `沒有其他移速修正時，直走 10 格要 ${walkSeconds} 秒，喝下<a href="#book/items/green-potion">綠色藥水</a>只要 ${runSeconds} 秒。綠水和<a href="#book/skills/swift-wind">疾行術</a>只保留後用的效果。職業加速可與其中一種疊加，例如守爐衛的<a href="#book/items/courage-potion">勇氣藥水</a>。任一組生效就會跑步。`],
  ['保持體力，留意負重', '負重達 50% 就停止自然回復，達 83% 連攻擊和施放技能都辦不到。一般模式每次死亡扣 100 點飽食度，低於 15% 時 HP、MP 不再自然回復。吃一份<a href="#book/items/hearth-cake">爐邊麵餅</a>可補 300 點。'],
  ['回城補給與共用倉庫', '戴著<a href="#book/items/hearth-ring">歸途戒指</a>按 R 記下獵場位置並回城。找商人買藥水、賣雜物，或找倉庫管理員把戰利品存給其他角色。共用倉庫有 80 格，存入免費，每筆取出收 50 金幣。關閉視窗後再按 R 返回記點，限用一次。'],
  ['打造第一把蛾翼短刃', '在近野外收集 3 份灰燼甲殼、2 份飛蛾鱗粉。到爐火鎮找鍛刃師，選「製作」再選<a href="#book/items/veil-fang">蛾翼短刃</a>。備好 20 金幣，帶著材料按「製作一件」。材料還沒齊就先追蹤配方，商店會替你保留所需份量。'],
  ['武器要強化到幾階？', `一般武器強化到 +${safeLevel} 都安全，再往上失敗會毀損武器。+${safeLevel + 1} 到 +${maxLevel} 的累計加成依序為 ${extraAttack} 點。法杖加魔法傷害，其他武器加武器攻擊。<a href="#book/items/cinder-blade">餘燼長劍</a>的基礎攻擊為 ${attack[0]}，+${maxLevel} 時為 ${attack[maxLevel]}。圖鑑可查各階數值，每刀實際傷害還要看敵人的防禦。`],
  ['躲開地獄犬的火道', '封印地庫的<a href="#book/monsters/hellhound">地獄犬</a>一吸氣，就會鎖定最遠四格的直線火道。趁牠噴火前的 1.2 秒往側面走出紅色箭頭，沿著火道後退仍可能被火焰追上。'],
  ['變身前先看武器', '在近野外狩獵攔路弓匪，拿到<a href="#book/items/transform-scroll-1">一階變身卷軸</a>。從背包使用，先看人型能拿的武器，再按「變身」消耗卷軸。武器不合會視為徒手。達 41 級後，用四階卷軸還能選擇傳奇形態。'],
  ['從餘燼渡前往引燈港', `出南門走官道，在荒原的岔口往西，穿過西岸和鹽風灘就到。不想走路，就到東側碼頭找<a href="#book/npcs/ferry-ferryman">渡口船夫</a>，花 ${boatRules.fare} 金幣搭船。到港先找<a href="#book/npcs/port-lamplighter">老引燈人</a>接職業任務。${[...coastTasks].join('，')}。接了任務再去打當地的一般怪物，收齊後回港換裝。到訪過引燈港後，可從其他據點花 ${port.teleportFee} 金幣傳送回港。<br>${coastRoute}`],
  ['循船形刻痕上望海臺', '從逆潮水道到回燈塔都是危險區。一般模式下，死亡時損失的經驗和掉裝備的機率都是一般區的兩倍。從折桅船塢西側棧橋或逆潮水道南口都能進回燈塔。1F–6F 每層都要自己找上樓口，走近看見後地圖才會標出來。登上 7F 回燈頂台後，按 G 選「船形刻痕 · 望海臺」，就能沿外環繞過首領。想挑戰最後的守夜人，再循斷刃刻痕走上中央高台。升到 70 級，基本同伴名額從 4 格增加到 5 格。'],
]

export function mountJourney(root: HTMLElement): void {
  root.innerHTML = `
    <section id="classes"><h2>六大職業</h2></section>
    <section id="play">
      <img loading="lazy" src="/illustrations/maps/town.png" alt="">
      <h2>玩法指南</h2>
      <div class="journey-lessons">
        ${lessons.map(([title, body], i) => `<details ${i === 0 ? 'open' : ''}>
          <summary><span>${String(i + 1).padStart(2, '0')}</span><strong>${title}</strong></summary>
          <p>${body}</p>
        </details>`).join('')}
      </div>
    </section>
    <section id="regions"><h2>地區探索</h2></section>`
  const roles = Object.entries(adventureClasses)
  showcase(root.querySelector('#classes')!, roles.map(([id, role]) =>
    `<img loading="lazy" src="/detail/emblems/${id}.png" alt="">${role.name}`),
    i => classFeature(roles[i][0]))
  const regions = root.querySelector<HTMLElement>('#regions')!
  mountOverview(regions, (mapId, place) => {
    const town = huntWorld.maps[mapId]!.settlement
    if (town) {
      location.hash = bookHash('npcs', { zone: town.name })
      return
    }
    const zones = zonesOn(huntWorld, mapId)
    const { id } = zones.find(zone => zone.name === place) ?? zones[0]!
    selectRegion(trainingZones.findIndex(zone => zone.id === id))
  })
  const selectRegion = showcase(regions, trainingZones.map(zone => zone.name),
    i => regionFeature(trainingZones[i]))
}
