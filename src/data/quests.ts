/**
 * 等級任務（見 GLOSSARY「等級任務」）：每個職業在每個節點等級各一個、只能領一次的任務，領取與回報是同一位任務 NPC，
 * 獎勵是該職業的專屬裝備與招牌技能書（經驗與金幣不另給）。核心經 createGame 的 quests 選項讀它，不依任務、職業或據點 id 分支。
 * 正式內容隨各批練功區落地：15 級任務跟第二據點與第四區一起（目標是第四區淺處的鏽爪碎片，專屬武器）、27 級任務跟第三據點與第六區一起（擊殺第六區深處的沼骨獸，專屬身體防具）、41 級任務跟第八區一起加入（收集第八區淺處的熄燈殘芯，專屬項鍊或披風）。
 */

/** 任務獎勵的一項：道具 id 與數量（預設 1）；裝備給強化階 0 的實例。 */
export interface QuestReward {
  readonly itemId: string
  readonly quantity?: number
}

/**
 * 任務目標，一個任務一個：
 * - collect：收集任務道具（`ItemDef.quest`）。掉在哪裡、機率多少寫在怪物掉寶表的條目上（只有進行中且還沒收集夠才抽），進度由背包裡的數量推導。
 * - kill：進行任務期間擊殺指定種類的怪物，進度存計數。
 */
export type QuestObjective =
  | { readonly kind: 'collect'; readonly itemId: string; readonly quantity: number }
  | { readonly kind: 'kill'; readonly monster: string; readonly quantity: number }

export interface QuestDef {
  readonly id: string
  /** 只有這個職業看得到、接得了。 */
  readonly classId: string
  /** 節點等級（`questRules.nodeLevels` 之一）：角色等級達到才能接取。 */
  readonly level: number
  /** 領取與回報的任務 NPC id（同一位，在某個據點地圖上）。 */
  readonly npc: string
  readonly name: string
  /** 任務對話顯示的說明文字。 */
  readonly text: string
  readonly objective: QuestObjective
  readonly rewards: readonly QuestReward[]
}

export type Quests = readonly QuestDef[]

export const questRules = {
  /** 節點等級：對齊指定練功區入口；每個職業在每個節點恰有一個任務。 */
  nodeLevels: [15, 27, 41, 50, 65],
  /** 任務的份量窗口：收集型是「需要數量除以預設掉寶倍率下的條目機率」的期望擊殺數，擊殺型就是需要的擊殺數。 */
  killsWindow: { min: 20, max: 80 },
} as const

export const quests: Quests = [
  {
    id: 'warden-rust-seal',
    classId: 'warden',
    level: 15,
    npc: 'ferry-boatman',
    name: '鏽鎖封印',
    text: '荒原上的鏽爪蜥爪片能熔成斷鋒的刃口。帶八片回來，我請渡口的鐵匠替守爐衛鍛一把大劍。',
    objective: { kind: 'collect', itemId: 'rust-claw-shard', quantity: 8 },
    rewards: [{ itemId: 'warden-cleaver' }],
  },
  {
    id: 'ashhunter-rust-fletching',
    classId: 'ashhunter',
    level: 15,
    npc: 'ferry-boatman',
    name: '灰羽的新弓',
    text: '獵燼者要一張撐得住荒原風沙的弓。帶八片鏽爪碎片來，弓身要用它補強。',
    objective: { kind: 'collect', itemId: 'rust-claw-shard', quantity: 8 },
    rewards: [{ itemId: 'ashhunter-longbow' }],
  },
  {
    id: 'flamespeaker-rust-focus',
    classId: 'flamespeaker',
    level: 15,
    npc: 'ferry-boatman',
    name: '引燼杖的杖心',
    text: '焰語者的杖心缺一味鏽爪碎片。帶八片來，我替你把杖心接上。',
    objective: { kind: 'collect', itemId: 'rust-claw-shard', quantity: 8 },
    rewards: [{ itemId: 'flamespeaker-rod' }],
  },
  {
    id: 'smokewalker-rust-edge',
    classId: 'smokewalker',
    level: 15,
    npc: 'ferry-boatman',
    name: '燼影的刃',
    text: '煙行者要的雙刃得用鏽爪碎片淬火。帶八片來，我讓鍛工替你開刃。',
    objective: { kind: 'collect', itemId: 'rust-claw-shard', quantity: 8 },
    rewards: [{ itemId: 'smokewalker-knives' }],
  },
  {
    id: 'bladedancer-rust-edge',
    classId: 'bladedancer',
    level: 15,
    npc: 'ferry-boatman',
    name: '燼舞的刃',
    text: '刃舞者的迴旋刃要用鏽爪碎片淬出旋刃的弧。帶八片來，我讓鍛工替你打一把會唱歌的刃。',
    objective: { kind: 'collect', itemId: 'rust-claw-shard', quantity: 8 },
    rewards: [{ itemId: 'bladedancer-whirlblade' }],
  },
  {
    id: 'lampbearer-rust-wick',
    classId: 'lampbearer',
    level: 15,
    npc: 'ferry-boatman',
    name: '荒原上的燈芯',
    text: '執燈者的燈杖要用鏽爪碎片磨成燈座，燈才點得穩。帶八片來，我請渡口的匠人替你做一支引燈杖。',
    objective: { kind: 'collect', itemId: 'rust-claw-shard', quantity: 8 },
    rewards: [{ itemId: 'lampbearer-lampstaff' }],
  },
  {
    id: 'warden-marsh-vigil',
    classId: 'warden',
    level: 27,
    npc: 'keep-marshal',
    name: '沼岸的長夜',
    text: '灰沼的沼骨獸夜裡會爬上堡牆。替堡裡清掉三十隻，我讓軍械庫為守爐衛配一副壁壘甲。',
    objective: { kind: 'kill', monster: 'bog-bone-beast', quantity: 30 },
    rewards: [{ itemId: 'warden-bastion-plate' }],
  },
  {
    id: 'ashhunter-marsh-hunt',
    classId: 'ashhunter',
    level: 27,
    npc: 'keep-marshal',
    name: '沼上獵影',
    text: '沼骨獸踩斷了不少巡哨的腿。獵燼者替我清掉三十隻，鎖甲和箭雨的書都歸你。',
    objective: { kind: 'kill', monster: 'bog-bone-beast', quantity: 30 },
    rewards: [{ itemId: 'ashhunter-gale-hauberk' }, { itemId: 'book-arrow-rain' }],
  },
  {
    id: 'flamespeaker-marsh-purge',
    classId: 'flamespeaker',
    level: 27,
    npc: 'keep-marshal',
    name: '焚沼的火種',
    text: '沼氣遇火就燒，只有你們能讓火聽話。清掉三十隻沼骨獸，堡裡的織工替焰語者縫一件燼絲長袍，召喚爐心幽魂的書也一併給你。',
    objective: { kind: 'kill', monster: 'bog-bone-beast', quantity: 30 },
    rewards: [{ itemId: 'flamespeaker-embersilk' }, { itemId: 'book-call-forge-wraith' }],
  },
  {
    id: 'smokewalker-marsh-shadow',
    classId: 'smokewalker',
    level: 27,
    npc: 'keep-marshal',
    name: '沼霧裡的暗刃',
    text: '沼骨獸怕不怕霧我不知道，但煙行者肯定比它們安靜。清掉三十隻，暮影皮甲和耗血重擊的書都給你。',
    objective: { kind: 'kill', monster: 'bog-bone-beast', quantity: 30 },
    rewards: [{ itemId: 'smokewalker-duskvest' }, { itemId: 'book-blood-strike' }],
  },
  {
    id: 'bladedancer-marsh-dance',
    classId: 'bladedancer',
    level: 27,
    npc: 'keep-marshal',
    name: '沼岸的舞步',
    text: '沼骨獸最怕腳步快的人。清掉三十隻，輕甲和舞燼覺醒的書都給你，讓堡裡看看刃舞者怎麼把燼燒成舞。',
    objective: { kind: 'kill', monster: 'bog-bone-beast', quantity: 30 },
    rewards: [{ itemId: 'bladedancer-featherguard' }, { itemId: 'book-ember-dance-awakening' }],
  },
  {
    id: 'lampbearer-marsh-lantern',
    classId: 'lampbearer',
    level: 27,
    npc: 'keep-marshal',
    name: '沼岸的長明燈',
    text: '沼骨獸怕光卻不怕人，堡外的巡哨整夜提心吊膽。替堡裡清掉三十隻，織工為執燈者縫一件長明袍，夜裡走在隊伍中間也看得清。',
    objective: { kind: 'kill', monster: 'bog-bone-beast', quantity: 30 },
    rewards: [{ itemId: 'lampbearer-lanternrobe' }],
  },
  {
    id: 'warden-temple-wick',
    classId: 'warden',
    level: 41,
    npc: 'keep-marshal',
    name: '熄燈殿的殘芯',
    text: '熄燈聖殿的守燈傀儡與灰燼祭司身上還留著沒燒盡的燈芯。替堡裡帶回十枚熄燈殘芯，誓燼項鍊和回燼反擊的書都歸守爐衛。',
    objective: { kind: 'collect', itemId: 'dead-wick', quantity: 10 },
    rewards: [{ itemId: 'warden-oath-pendant' }, { itemId: 'book-riposte-stance' }],
  },
  {
    id: 'ashhunter-temple-wick',
    classId: 'ashhunter',
    level: 41,
    npc: 'keep-marshal',
    name: '聖殿裡的暗燈',
    text: '聖殿的燈早就滅了，只剩殘芯還帶著餘溫。獵燼者替堡裡帶回十枚熄燈殘芯，拿走這件隨風披風。',
    objective: { kind: 'collect', itemId: 'dead-wick', quantity: 10 },
    rewards: [{ itemId: 'ashhunter-wind-cloak' }],
  },
  {
    id: 'flamespeaker-temple-wick',
    classId: 'flamespeaker',
    level: 41,
    npc: 'keep-marshal',
    name: '重燃的燈芯',
    text: '殘芯裡還沉著一點火種，只有焰語者喚得醒。帶回十枚熄燈殘芯，火花項鍊和焚燼天降的書歸你。',
    objective: { kind: 'collect', itemId: 'dead-wick', quantity: 10 },
    rewards: [{ itemId: 'flamespeaker-spark-pendant' }, { itemId: 'book-ember-fall' }],
  },
  {
    id: 'smokewalker-temple-wick',
    classId: 'smokewalker',
    level: 41,
    npc: 'keep-marshal',
    name: '無燈處的行腳',
    text: '聖殿裡暗得連影子都看不見，正合煙行者。帶回十枚熄燈殘芯，餘燼披風就是你的。',
    objective: { kind: 'collect', itemId: 'dead-wick', quantity: 10 },
    rewards: [{ itemId: 'smokewalker-cinder-cloak' }],
  },
  {
    id: 'bladedancer-temple-wick',
    classId: 'bladedancer',
    level: 41,
    npc: 'keep-marshal',
    name: '殘芯的終幕',
    text: '熄燈聖殿的殘芯還記得最後一支舞。帶回十枚熄燈殘芯，燼舞披風和終幕舞的書歸刃舞者。',
    objective: { kind: 'collect', itemId: 'dead-wick', quantity: 10 },
    rewards: [{ itemId: 'bladedancer-ember-cloak' }, { itemId: 'book-finale' }],
  },
  {
    id: 'lampbearer-temple-wick',
    classId: 'lampbearer',
    level: 41,
    npc: 'keep-marshal',
    name: '重新點亮的殿燈',
    text: '熄燈殿裡每一盞燈的芯都熄了，只有執燈者能把它們一盞盞點回來。帶回十枚熄燈殘芯，長明墜和眾燈齊明的書歸你。',
    objective: { kind: 'collect', itemId: 'dead-wick', quantity: 10 },
    rewards: [{ itemId: 'lampbearer-wick-pendant' }, { itemId: 'book-all-lamps' }],
  },
  {
    id: 'warden-salt-glass',
    classId: 'warden',
    level: 50,
    npc: 'port-lamplighter',
    name: '不熄的燈座',
    text: '風浪一來，守爐衛得徒手扶住滾燙的燈座。我把鹽玻璃嵌進護手，替你隔熱。去鹽風灘帶六片鹽玻璃回來吧。',
    objective: { kind: 'collect', itemId: 'salt-glass', quantity: 6 },
    rewards: [{ itemId: 'warden-salt-gauntlets' }],
  },
  {
    id: 'ashhunter-salt-glass',
    classId: 'ashhunter',
    level: 50,
    npc: 'port-lamplighter',
    name: '看清浪尖',
    text: '獵燼者隔水瞄準時，最怕波光晃眼。我能把鹽玻璃磨成弓上的瞄準片。去鹽風灘帶六片鹽玻璃回來吧。',
    objective: { kind: 'collect', itemId: 'salt-glass', quantity: 6 },
    rewards: [{ itemId: 'ashhunter-salt-bow' }],
  },
  {
    id: 'flamespeaker-salt-glass',
    classId: 'flamespeaker',
    level: 50,
    npc: 'port-lamplighter',
    name: '散光成焰',
    text: '焰語者的法杖在海霧裡散了光。拿鹽玻璃拼一面透鏡，就能把火光重新聚起來。去鹽風灘帶六片鹽玻璃回來吧。',
    objective: { kind: 'collect', itemId: 'salt-glass', quantity: 6 },
    rewards: [{ itemId: 'flamespeaker-salt-staff' }],
  },
  {
    id: 'smokewalker-salt-glass',
    classId: 'smokewalker',
    level: 50,
    npc: 'port-lamplighter',
    name: '藏起刃光',
    text: '月下一點反光就會暴露煙行者的行蹤。用鹽玻璃磨暗雙短刃，夜裡就安心了。去鹽風灘帶六片鹽玻璃回來吧。',
    objective: { kind: 'collect', itemId: 'salt-glass', quantity: 6 },
    rewards: [{ itemId: 'smokewalker-salt-daggers' }],
  },
  {
    id: 'bladedancer-salt-glass',
    classId: 'bladedancer',
    level: 50,
    npc: 'port-lamplighter',
    name: '回潮的弧線',
    text: '海風會吹偏刃舞者的迴旋刃。我把鹽玻璃分嵌在刃圈上，讓它順著原來的弧線回到你手上。去鹽風灘帶六片鹽玻璃回來吧。',
    objective: { kind: 'collect', itemId: 'salt-glass', quantity: 6 },
    rewards: [{ itemId: 'bladedancer-salt-whirlblade' }],
  },
  {
    id: 'lampbearer-salt-glass',
    classId: 'lampbearer',
    level: 50,
    npc: 'port-lamplighter',
    name: '為燈靈留一盞',
    text: '執燈者的燈靈怕潮。我能用鹽玻璃給燈杖鑲個燈罩，替牠們留住一點光。去鹽風灘帶六片鹽玻璃回來吧。',
    objective: { kind: 'collect', itemId: 'salt-glass', quantity: 6 },
    rewards: [{ itemId: 'lampbearer-salt-lampstaff' }],
  },
  {
    id: 'warden-old-lens',
    classId: 'warden',
    level: 65,
    npc: 'port-lamplighter',
    name: '守在風口',
    text: '三盞航燈裡，迎風那盞總是先滅。守爐衛，從回燈塔帶八片舊燈鏡來吧。我替燈做一道擋風盾，再替你鑄枚赤盾徽戒。去望海臺時，幫我看看海上還有沒有微光。',
    objective: { kind: 'collect', itemId: 'old-lens', quantity: 8 },
    rewards: [{ itemId: 'warden-beacon-ring' }],
  },
  {
    id: 'ashhunter-old-lens',
    classId: 'ashhunter',
    level: 65,
    npc: 'port-lamplighter',
    name: '獵人的眼力',
    text: '獵燼者，你分得清浪尖和船上的微光嗎？從回燈塔帶八片舊燈鏡來，我要校準三盞航燈。戴上翠羽葉戒，到望海臺替我認一認吧。',
    objective: { kind: 'collect', itemId: 'old-lens', quantity: 8 },
    rewards: [{ itemId: 'ashhunter-beacon-ring' }],
  },
  {
    id: 'flamespeaker-old-lens',
    classId: 'flamespeaker',
    level: 65,
    npc: 'port-lamplighter',
    name: '借一點星火',
    text: '三盞航燈有了火，卻照不穿海霧。焰語者，從回燈塔帶八片舊燈鏡來聚光吧。我會把餘火封進紫藍星戒。聽說從望海臺望出去，還能看見海上的微光。',
    objective: { kind: 'collect', itemId: 'old-lens', quantity: 8 },
    rewards: [{ itemId: 'flamespeaker-beacon-ring' }],
  },
  {
    id: 'smokewalker-old-lens',
    classId: 'smokewalker',
    level: 65,
    npc: 'port-lamplighter',
    name: '藏在暗處的船',
    text: '煙行者最懂黑暗。回燈塔裡有種舊燈鏡，能遮住三盞航燈的雜光。帶八片來換夜影黑鑽戒，再去望海臺瞧瞧，那些微光是不是藏在暗處的船？',
    objective: { kind: 'collect', itemId: 'old-lens', quantity: 8 },
    rewards: [{ itemId: 'smokewalker-beacon-ring' }],
  },
  {
    id: 'bladedancer-old-lens',
    classId: 'bladedancer',
    level: 65,
    npc: 'port-lamplighter',
    name: '燈影的舞步',
    text: '三盞航燈該一盞接一盞亮，像刃舞者的舞步。從回燈塔帶八片舊燈鏡給我調好節拍，雙刃紅寶戒歸你。到了望海臺，留意海上的微光有沒有跟上。',
    objective: { kind: 'collect', itemId: 'old-lens', quantity: 8 },
    rewards: [{ itemId: 'bladedancer-beacon-ring' }],
  },
  {
    id: 'lampbearer-old-lens',
    classId: 'lampbearer',
    level: 65,
    npc: 'port-lamplighter',
    name: '給遠船的信',
    text: '執燈者，請從回燈塔帶八片舊燈鏡回來。我想用三盞航燈告訴遠船，港口還有人等。戴上琥珀日輪戒去望海臺吧，海上的微光也許就是回信。',
    objective: { kind: 'collect', itemId: 'old-lens', quantity: 8 },
    rewards: [{ itemId: 'lampbearer-beacon-ring' }],
  },
]
