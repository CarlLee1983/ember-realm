import { parseMap } from '../core/map'

/**
 * 第十二區回燈塔 7F 頂台（40×40，露天純首領高台與南側望海臺，外環可無驚動繞過塔心）。
 */
export const towerLookout = { x: 19, y: 37 } as const

export const towerTopMap = parseMap(
  [
    'OOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOO',
    'OOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOO',
    'OOOOOOOOOOOOOOOO,:####,,OOOOOOOOOOOOOOOO',
    'OOOOOOOOOOOOOOOO,,#,,#,,OOOOOOOOOOOOOOOO',
    'OOOOOOOOOOOOOOOO,,#,,#,,OOOOOOOOOOOOOOOO',
    'OOOOOOOOOOOOOOOO,,#;,#,,OOOOOOOOOOOOOOOO',
    'OOOO,,,,,,,,,,;,,,,,,,,,,,,,,,,,,,,,OOOO',
    'OOOO,===========,,,,,,,,===========,OOOO',
    'OOOO,=,OOOOOOOOOOOOOOOOOOOOOOOOOO,=,OOOO',
    'OOOO,=,OOOOOOOOOOOOOOOOOOOOOOOOOO,=,OOOO',
    'OOOO:=,OOOOOOOOOOOOOOOOOOOOOOOOOO,=,OOOO',
    'OOOO,=,OOOOOOOOOOOOOOOOOOOOOOOOOO;=,OOOO',
    'OOOO,=,OOOOOOOOOOOOOOOOOOOOOOOOOO,=,OOOO',
    'OOOO:=,OOOOOO,,,,:,,,,,,,,OOOOOOO,=,OOOO',
    'OOOO,=:OOOOOO,;,,,,,,,,,,,OOOOOOO;=,OOOO',
    'OOOO,=,OOOOOO,,,,,:;,,,,,,OOOOOOO,=,OOOO',
    'OOOO,=,OOOOOO,,,,,,,,,,:;,OOOOOOO,=:OOOO',
    'OOOO,=,OOOOOO,,,,,,,,,,,,,OOOOOOO,=,OOOO',
    'OOOO,=,OOOOOO,:,,,,,,,,,,,OOOOOOO,=,OOOO',
    'OOOO,=,OOOOOO,,:,,;,,:;,,,OOOOOOO,=,OOOO',
    'OOOO,=,OOOOOO,,,;,,,,,,,,,OOOOOOO,=,OOOO',
    'OOOO,=,OOOOOO,,,,,;,,,,,,;OOOOOOO,=,OOOO',
    'OOOO,=,OOOOOO,,,,:,,,,;,;,OOOOOOO,=,OOOO',
    'OOOO,=,OOOOOO,,,,,,,,,,,,,OOOOOOO,=,OOOO',
    'OOOO,=,OOOOOO,:,,,,;,,,,,,OOOOOOO,=,OOOO',
    'OOOO,=,OOOOOOOOOOO,=,OOOOOOOOOOOO,=,OOOO',
    'OOOO,=:OOOOOOOOOOO:=,OOOOOOOOOOOO,=,OOOO',
    'OOOO,=,OOOOOOOOOOO,=,OOOOOOOOOOOO;=,OOOO',
    'OOOO,=,OOOOOOOOOOO,=,OOOOOOOOOOOO,=:OOOO',
    'OOOO,=,OOOOOOOOOOO,=,OOOOOOOOOOOO,=,OOOO',
    'OOOO,==============================,OOOO',
    'OOOO,,,,,,,,:,,,,,,=,,,,,,,,,,,,,,,,OOOO',
    'OOOOOOOOOOOOOOOO,,:,,,,OOOOOOOOOOOOOOOOO',
    'OOOOOOOOOOOOOOOO%%,,,%%OOOOOOOOOOOOOOOOO',
    'OOOOOOOOOOOOOOOO%:,,,,%OOOOOOOOOOOOOOOOO',
    'OOOOOOOOOOOOOOOO;,,,,,,OOOOOOOOOOOOOOOOO',
    'OOOOOOOOOOOOOOOO,,,,,,,OOOOOOOOOOOOOOOOO',
    'OOOOOOOOOOOOOOOO,,:,;:,OOOOOOOOOOOOOOOOO',
    'OOOOOOOOOOOOOOOO,,,,,,,OOOOOOOOOOOOOOOOO',
    'OOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOO',
  ],
  { x: 19, y: 6 },
  [

  ],
  {
    name: '回燈頂台',
    entrance: { x: 19, y: 6 },
    bossSpawns: [{ id: 'tower-boss', kind: 'last-watchman', at: { x: 19, y: 18 } }],
    portals: [
      { at: { x: 19, y: 3 }, to: 'tower-6f', arrival: { x: 35, y: 9 }, stairsDirection: 'down' },
      { at: { x: 20, y: 3 }, to: 'tower-6f', arrival: { x: 35, y: 9 }, stairsDirection: 'down' },
      { at: { x: 19, y: 4 }, to: 'tower-6f', arrival: { x: 35, y: 9 }, stairsDirection: 'down' },
      { at: { x: 20, y: 4 }, to: 'tower-6f', arrival: { x: 35, y: 9 }, stairsDirection: 'down' },
      { at: { x: 19, y: 5 }, to: 'tower-6f', arrival: { x: 35, y: 9 }, stairsDirection: 'down' },
      { at: { x: 20, y: 5 }, to: 'tower-6f', arrival: { x: 35, y: 9 }, stairsDirection: 'down' },
    ],
  },
)
