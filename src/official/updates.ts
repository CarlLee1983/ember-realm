import './updates.css'

// 依發行日由新到舊排列。歷史數值保留當時版本，圖鑑連到現行資料。
const releases = [
  {
    version: 'v0.3.0',
    date: '2026-12-20',
    title: '荒原狼影與鍛造之火',
    map: 'wastes',
    lead: '帶上強化過的長劍，去鏽蝕荒原的廢墟找灰鬃狼人。這次有八種新的人型變身等你試身手。',
    notes: [
      ['長劍出爐', '+10 <a href="#book/items/cinder-blade">餘燼長劍</a>的武器攻擊從 20 提高到 50，已強化的武器也會生效。武器從 +7 到 +10 的累計加成依序為 10、16、25、40 點。法杖增加魔法傷害，其他武器增加武器攻擊。'],
      ['化身荒原獵手', '打開變身卷軸，在「人型」預覽二階的<a href="#book/forms/gray-werewolf">灰鬃狼人形</a>，或看看四階的霜牙狼王和赤羽神射。先查好武器限制，確認變身才會消耗卷軸。'],
      ['聽聲避火', '<a href="#book/monsters/hellhound">地獄犬</a>吸氣時會鎖定最遠四格的火道。趁牠蓄力的 1.2 秒往側面閃出箭頭，或躲到牆後。喪鐘騎士揮空時只有破風聲，命中才有撞擊聲和斬痕。'],
      ['回城整備', '指向裝備就能比較數值。商店可逐列買賣，在「賣出」頁雙擊品名可賣一件。共用倉庫可整疊存取或指定數量，存入免費，取出每筆收取 50 金幣。快捷存入會留下追蹤配方所需的材料。'],
      ['出發前查圖鑑', '在新官網的<a href="#book/items">道具圖鑑</a>查掉落來源，再去獵場試試腳程。未加速時直走十格約需 2.4 秒，單喝綠色藥水約需 1.6 秒。連點同一個目的地也會繼續走原來的路。'],
      ['上路前吃飽', '平時不再消耗飽食度。一般模式死亡扣 100 點，休閒模式免扣。低於 150／1000 時，HP 和 MP 會停止自然回復。吃一份爐邊麵餅就能補回 300 點飽食度。'],
      ['接續冒險', '第 8 版存檔可以沿用，第 1 到 7 版需重新建角。網頁版和 Mac 版分開保存進度，換網址前請先到選項匯出存檔。請避免用 v0.2.0 回存新版進度，否則會失去新增人型變身的剩餘時間和新獵物的重生計時。'],
    ],
  },
  {
    version: 'v0.2.0',
    date: '2026-12-19',
    title: '地城燈影與獵場新蹤',
    map: 'dungeon',
    lead: '循著壁燈穿過石拱門，打開地圖找回熟悉的出口。從熄火礦坑到熄燈聖殿，四個獵場深處都有新獵物。',
    notes: [
      ['循光探路', '地城、沉鐘墓廊與封印地庫換上石牆和石板路，出口位置不變。右上角的小地圖會跟著你移動，金色箭頭指向前進方向，藍色菱形標出出口和目的地，紅色王冠代表首領。'],
      ['先查獵場', '按 G 打開世界地圖，選擇「獵場」，將游標移到生物名稱上就能查看棲地。地城各層也能切換預覽，找出深入或返回的路。'],
      ['四地新敵', '想找碎晶雙刃，可到熄火礦坑挑戰噬岩巨蜈。灰沼的<a href="#book/monsters/marsh-hydra">九首澤蛇</a>有機會掉落烈焰風暴技能書。焦風峽谷的裂風翼龍與熄燈聖殿的墮翼石像鬼，則分別有機會掉落熾燃武器卷軸與熾燃防具卷軸。'],
      ['卸裝前留意等級', '蘆葦短弓改為 34 級才能穿戴，疾風燈杖改為 41 級。若你剛好在原本的最低等級，卸下後需再升一級才能重新裝備。'],
    ],
  },
]

export const latest = releases[0]

export function renderUpdates(root: HTMLElement) {
  const match = location.hash === '#updates' ? latest : releases.find(r => location.hash === '#updates/' + r.version)
  const release = match ?? latest
  document.title = release.version + ' ' + release.title + ' · 餘燼之地'
  root.innerHTML = `
    <h1 tabindex="-1">版本更新</h1>
    <nav aria-label="歷次版本">
      ${releases.map((r, i) => `<a href="#updates/${r.version}" ${r === release ? 'aria-current="page"' : ''}>${r.version}${i === 0 ? ' <small>最新</small>' : ''}</a>`).join('')}
    </nav>
    ${match ? '' : `<p role="status">找不到指定版本，目前顯示最新版 ${latest.version}。</p>`}
    <article>
      <header class="${release.map}">
        <img src="/illustrations/maps/${release.map}.png" alt="">
        <time>${release.date}</time>
        <h2>${release.title}</h2>
        <p>${release.lead}</p>
      </header>
      ${release.notes.map(([heading, text]) => `<section><h3>${heading}</h3><p>${text}</p></section>`).join('')}
    </article>
  `
  root.querySelector('h1')!.focus({ preventScroll: true })
  window.scrollTo(0, 0)
}
