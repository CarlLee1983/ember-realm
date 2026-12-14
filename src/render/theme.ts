import type { LoadBand } from '../core/encumbrance'
import type { Rarity } from '../core/items'
import type { NpcRole, Terrain } from '../core/map'
import { PANEL_HEIGHT, VIEW } from './iso'

export const palette = {
  background: '#14110d',
  ground: {
    grass: 0x4f7a3a,
    road: 0x9a8a68,
    water: 0x2f5f8f,
    building: 0x4f7a3a,
    stone: 0x5a5560,
  } satisfies Record<Terrain, number>,
  /** 場景切換點：外圈與內圈的光。 */
  portalGlow: 0x9a6bff,
  portalCore: 0xe6d9ff,
  gridLine: 0x000000,
  buildingLeftWall: 0x6b4f3a,
  buildingRightWall: 0x543d2c,
  buildingRoof: 0xa8453a,
  buildingOutline: 0x000000,
  playerShadow: 0x000000,
  playerBody: 0x3a6fb5,
  playerHead: 0xe8c9a0,
  monsterShadow: 0x000000,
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
} as const

/** 浮動文字與頭上名稱的顏色。 */
export const textColors = {
  damageDealt: '#ffffff',
  damageTaken: '#ff7a6b',
  miss: '#b8b09a',
  levelUp: '#f5d76e',
  body: '#e8dcc0',
  outline: '#0b0a08',
} as const

/** 怪物色塊佔位的外觀：身體與眼睛的顏色、身體尺寸（像素）；每種怪各自不同，沒列到的用 defaultMonsterLook。 */
export interface MonsterLook {
  readonly body: number
  readonly eye: number
  readonly width: number
  readonly height: number
}

export const defaultMonsterLook: MonsterLook = { body: 0x8a5a2a, eye: 0xf0e0b0, width: 24, height: 16 }

export const monsterLooks: Readonly<Record<string, MonsterLook>> = {
  'ash-beetle': defaultMonsterLook,
  'ember-moth': { body: 0xb08a5a, eye: 0x3a2a1a, width: 28, height: 10 },
  'ash-wolf': { body: 0x7d7f86, eye: 0xffd24a, width: 28, height: 18 },
  'cinder-boar': { body: 0x4a3a34, eye: 0xff8a4a, width: 30, height: 20 },
  'magma-imp': { body: 0xc8452a, eye: 0xfff2a8, width: 18, height: 24 },
  'slag-golem': { body: 0x5f5a66, eye: 0xff5a2a, width: 30, height: 28 },
}

/** 主動怪的醒目標記（頭上的角）與頭頂名稱的顏色，一眼分得出會追人的怪。 */
export const aggressiveMark = { horn: 0xd23b3b, name: '#ff9a8a' } as const

/** NPC 色塊佔位的身體顏色，依身分區分。 */
export const npcColors: Readonly<Record<NpcRole, number>> = {
  merchant: 0xc8a63a,
  storekeeper: 0x4f9a6a,
  guard: 0x9a4a4a,
}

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
  full: textColors.damageTaken,
}

/** 地上道具色塊用的數值色。 */
export const colorValue = (css: string) => Number.parseInt(css.slice(1), 16)

export const panelLayout = {
  top: VIEW.height - PANEL_HEIGHT,
  padding: 8,
  labelOffset: { x: 8, y: 12 },
  labelFont: { fontFamily: 'PingFang TC, Noto Sans TC, sans-serif', fontSize: '12px' },
  blocks: [
    { label: 'HP / MP', x: 8, width: 200 },
    { label: '經驗', x: 216, width: 140 },
    { label: '快捷欄', x: 364, width: 240 },
    { label: '訊息欄', x: 612, width: 340 },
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
  expText: { x: 224, y: panelLayout.top + 54 },
  messages: { x: 620, y: panelLayout.top + 28, lineHeight: 13, lines: 5, wrapWidth: 324 },
  /** 快捷欄的格子：從 x 起往右排，每格 width × height；數字鍵標在左上、數量在右下。 */
  hotbar: { x: 372, y: panelLayout.top + 30, slotWidth: 28, slotHeight: 48, keyFontSize: '9px', countFontSize: '10px', dimColor: '#6f6652' },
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
  ...Object.fromEntries(Object.entries(rarityColors).map(([rarity, color]) => [`--ember-rarity-${rarity}`, color])),
} as const

/** 面板與文字蓋在所有世界物件之上。 */
export const panelDepth = 100_000
