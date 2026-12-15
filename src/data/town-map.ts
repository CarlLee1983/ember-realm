import { parseMap } from '../core/map'

/** 城鎮整張都是安全區，沒有怪物；南邊城門（兩格寬的大路盡頭）是通往野外的場景切換點。 */
export const townMap = parseMap(
  [
    '...........==...........',
    '...........==...........',
    '..#####.##.==..######...',
    '..#####.##.==..######...',
    '..#####....==..######...',
    '..#####....==..######...',
    '...........==...........',
    '...........==...........',
    '...........==...........',
    '========================',
    '========================',
    '...........==...........',
    '...........==........#..',
    '..####.....==..######...',
    '..####.~~~.==..######...',
    '..####.~~~.==..######...',
    '..####.~~~.==..######...',
    '...........==..######...',
    '...........==...........',
    '...........==...........',
  ],
  { x: 11, y: 9 },
  [],
  {
    name: '城鎮',
    safeZone: [{ x: 0, y: 0, width: 24, height: 20 }],
    portals: [
      { at: { x: 11, y: 19 }, to: 'field', arrival: { x: 11, y: 1 } },
      { at: { x: 12, y: 19 }, to: 'field', arrival: { x: 12, y: 1 } },
    ],
    npcs: [
      {
        id: 'merchant',
        role: 'merchant',
        name: '商人',
        at: { x: 9, y: 8 },
        stock: [
          { itemId: 'hp-potion', price: 30 },
          { itemId: 'greater-hp-potion', price: 90 },
          { itemId: 'mp-potion', price: 30 },
          { itemId: 'return-scroll', price: 60 },
          { itemId: 'attribute-reset', price: 240, levelSurcharge: 12 },
          { itemId: 'rusty-sword', price: 45 },
          { itemId: 'iron-sword', price: 220 },
          { itemId: 'leather-vest', price: 50 },
        ],
      },
      { id: 'storekeeper', role: 'storekeeper', name: '倉庫管理員', at: { x: 14, y: 8 } },
      { id: 'guard', role: 'guard', name: '守衛', at: { x: 13, y: 18 }, line: '地城在野外的最南端。出了南邊的城門（發光的格子）沿著大路一直往南走，小心，越深入的地方怪物越凶。' },
    ],
  },
)
