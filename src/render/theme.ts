import type { LoadBand } from '../core/encumbrance'
import type { DeathGrade } from '../data/death'
import type { ReputationTier } from '../data/reputation'
import type { Rarity } from '../core/items'
import type { StatusKind } from '../core/status'
import { PANEL_HEIGHT, VIEW } from './iso'

export const palette = {
  background: '#14110d',
  /** 場景切換點：外圈與內圈的光。 */
  portalGlow: 0x9a6bff,
  portalCore: 0xe6d9ff,
  hpFill: 0xb23a3a,
  mpFill: 0x3a6fb5,
  expFill: 0xc8a63a,
  barBackground: 0x0b0a08,
  panelBackground: 0x1b1713,
  panelBorder: 0x6d5a3a,
  panelBlockBackground: 0x2a241d,
  panelBlockBorder: 0x8a7448,
  panelLabel: '#d8c79a',
  hotbarSlot: 0x1b1713,
  hotbarSlotBorder: 0x6d5a3a,
  cooldownShade: 0x000000,
  /** 護盾疊在血條上的顏色。 */
  shieldFill: 0x7fd8e8,
  /** 選目標的範圍預覽：地面格與受影響怪物腳下的圈。 */
  previewTile: 0xf5d76e,
  previewMonster: 0xffb454,
  /** 怪物範圍施法前搖的預警格子。 */
  castWarning: 0xd23b3b,
  /** 飛行動畫：箭與法術。 */
  arrow: 0xe8dcc0,
  spell: 0xff9a4a,
} as const

/** 怪物身上有狀態時整隻染的顏色：控制類偏冷、持續傷害偏綠、減速偏紫、沉默偏黃；隱身只掛在玩家身上，不染。 */
export const monsterStatusTints: Readonly<Partial<Record<StatusKind, number>>> = {
  stun: 0x9ab8ff,
  bind: 0x9ab8ff,
  freeze: 0x9ae8ff,
  sleep: 0xb0b0ff,
  slow: 0xc8a0ff,
  silence: 0xffd29a,
  dot: 0x9aff9a,
  taunt: 0xff9a9a,
}

/** 狀態圖示列各狀態的底色：控制類偏橘、其他負面偏紅、護盾與隱身各一色。 */
export const statusColors: Readonly<Record<StatusKind, number>> = {
  stun: 0x8a5a1c,
  bind: 0x8a5a1c,
  freeze: 0x8a5a1c,
  sleep: 0x8a5a1c,
  slow: 0x7a3030,
  silence: 0x7a3030,
  dot: 0x7a3030,
  taunt: 0x7a3030,
  shield: 0x2a6a78,
  stealth: 0x4a4a5a,
  form: 0x3a5a8a,
  combo: 0x8a3a5a,
  brand: 0x7a3030,
  'defense-down': 0x7a3030,
}

/** 浮動文字與頭上名稱的顏色。 */
export const textColors = {
  damageDealt: '#ffffff',
  damageTaken: '#ff7a6b',
  miss: '#b8b09a',
  levelUp: '#f5d76e',
  /** 護盾吸收與護盾圖示。 */
  shield: '#7fd8e8',
  /** 強化成功的訊息（毀損用 damageTaken 的紅）。 */
  enhanceSuccess: '#8fd694',
  /** 反擊成功的浮動文字。 */
  counter: '#ffb454',
  /** 箭數降到門檻以下或沒箭時的警示色。 */
  ammoWarn: '#ff7a6b',
  body: '#e8dcc0',
  outline: '#0b0a08',
} as const

/** 死亡分級的標示色：安全綠、一般本文色、危險紅。 */
export const deathGradeColors: Readonly<Record<DeathGrade, string>> = {
  safe: '#7fd47a',
  normal: textColors.body,
  danger: textColors.damageTaken,
}

/** 聲望級的標示色：名字標籤與角色視窗的級名共用（受敬重藍、平凡本文色、惡名紅）。 */
export const reputationColors: Readonly<Record<ReputationTier, string>> = {
  respected: '#5aa7ff',
  neutral: textColors.body,
  infamous: textColors.damageTaken,
}

/** 主動怪的醒目標記（腳下的紅圈）與頭頂名稱的顏色，一眼分得出會追人的怪。 */
export const aggressiveMark = { ring: 0xd23b3b, name: '#ff9a8a' } as const

/** 道具名稱依稀有度上色（訊息欄、地上、背包視窗共用）。 */
export const rarityColors: Readonly<Record<Rarity, string>> = {
  common: '#d8d2c0',
  uncommon: '#7fd47a',
  rare: '#5aa7ff',
  epic: '#c77dff',
}

export const goldColor = '#f5d76e'

/** 底部面板負重文字的顏色：越重越醒目。 */
export const loadColors: Readonly<Record<LoadBand, string>> = {
  normal: textColors.body,
  heavy: textColors.levelUp,
  overloaded: textColors.damageTaken,
  full: textColors.damageTaken,
}

/** 稀有度色（CSS 字串）轉成 Phaser 要的數值色。 */
export const colorValue = (css: string) => Number.parseInt(css.slice(1), 16)

export const panelLayout = {
  top: VIEW.height - PANEL_HEIGHT,
  padding: 8,
  labelOffset: { x: 8, y: 12 },
  labelFont: { fontFamily: 'PingFang TC, Noto Sans TC, sans-serif', fontSize: '12px' },
  blocks: [
    { label: 'HP / MP', x: 8, width: 200 },
    { label: '經驗', x: 216, width: 140 },
    { label: '快捷欄', x: 364, width: 284 },
    { label: '訊息欄', x: 656, width: 296 },
  ],
} as const

const barHeight = 14

/** 底部面板的動態內容（條、數字、訊息）位置；區塊外框在 panelLayout。 */
export const hudLayout = {
  barHeight,
  hp: { x: 16, y: panelLayout.top + 30, width: 184 },
  mp: { x: 16, y: panelLayout.top + 52, width: 184 },
  exp: { x: 224, y: panelLayout.top + 34, width: 124 },
  level: { x: 300, y: panelLayout.top + 12 },
  gold: { x: 16, y: panelLayout.top + 70 },
  load: { x: 224, y: panelLayout.top + 70 },
  satiety: { x: 150, y: panelLayout.top + 70 },
  /** 目前所在位置的死亡分級（安全區、一般區、危險區），貼在「經驗」標題右邊。 */
  grade: { x: 256, y: panelLayout.top + 12 },
  expText: { x: 224, y: panelLayout.top + 54 },
  /** 狀態圖示列：貼在底部面板上緣、靠左，一枚一枚往右排。 */
  /** 護盾疊在 HP 條上緣的高度（像素）。 */
  shieldHeight: 5,
  statusRow: { x: 8, y: panelLayout.top - 20, height: 16, gap: 4, padding: 5 },
  /** 首領狀態一行字：貼在畫面上緣正中央（只讀目前地圖的首領）。 */
  bossLine: { x: VIEW.width / 2, y: 10 },
  /** 箭數的小數字：右對齊在快捷欄區塊的標題列。 */
  ammo: { x: 640, y: panelLayout.top + 12 },
  messages: { x: 664, y: panelLayout.top + 28, lineHeight: 13, lines: 5, wrapWidth: 280 },
  /** 快捷欄的格子：從 x 起往右排，每格 width × height；圖示 32×32 靠左上留 1 px 邊、數字鍵標在左上、數量在右下。 */
  hotbar: { x: 372, y: panelLayout.top + 28, slotWidth: 34, slotHeight: 50, iconOffset: { x: 1, y: 16 }, keyFontSize: '9px', countFontSize: '10px', dimColor: '#6f6652' },
  font: { ...panelLayout.labelFont, fontSize: '11px' },
} as const

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`

/** DOM 覆蓋層（建角畫面、角色資訊視窗）的 CSS 變數；面板顏色沿用 palette，其餘是覆蓋層專用。 */
export const domTheme = {
  '--ember-font': panelLayout.labelFont.fontFamily,
  '--ember-font-size': '14px',
  '--ember-bg': css(palette.panelBackground),
  '--ember-border': css(palette.panelBorder),
  '--ember-block-bg': css(palette.panelBlockBackground),
  '--ember-block-border': css(palette.panelBlockBorder),
  '--ember-label': palette.panelLabel,
  '--ember-text': '#e8dcc0',
  '--ember-muted': '#8f846a',
  '--ember-warning': '#e0836b',
  '--ember-scrim': 'rgba(11, 10, 8, 0.88)',
  '--ember-gain': '#7fd47a',
  '--ember-loss': '#e0836b',
  '--ember-gold': goldColor,
  '--ember-hp-fill': css(palette.hpFill),
  '--ember-shield': css(palette.shieldFill),
  ...Object.fromEntries(Object.entries(rarityColors).map(([rarity, color]) => [`--ember-rarity-${rarity}`, color])),
} as const

/** 面板與文字蓋在所有世界物件之上。 */
export const panelDepth = 100_000
