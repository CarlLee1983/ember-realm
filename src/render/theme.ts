import type { Terrain } from '../core/map'
import { PANEL_HEIGHT, VIEW } from './iso'

export const palette = {
  background: '#14110d',
  ground: {
    grass: 0x4f7a3a,
    road: 0x9a8a68,
    water: 0x2f5f8f,
    building: 0x4f7a3a,
  } satisfies Record<Terrain, number>,
  gridLine: 0x000000,
  buildingLeftWall: 0x6b4f3a,
  buildingRightWall: 0x543d2c,
  buildingRoof: 0xa8453a,
  buildingOutline: 0x000000,
  playerShadow: 0x000000,
  playerBody: 0x3a6fb5,
  playerHead: 0xe8c9a0,
  panelBackground: 0x1b1713,
  panelBorder: 0x6d5a3a,
  panelBlockBackground: 0x2a241d,
  panelBlockBorder: 0x8a7448,
  panelLabel: '#d8c79a',
} as const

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
} as const

/** 面板與文字蓋在所有世界物件之上。 */
export const panelDepth = 100_000
