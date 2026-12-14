export interface MonsterKind {
  readonly name: string
  readonly maxHp: number
  readonly attack: number
  readonly defense: number
  readonly hit: number
  readonly dodge: number
  readonly attackIntervalMs: number
  readonly exp: number
  /** 追擊時的移動速度，單位為格／秒。 */
  readonly moveSpeed: number
}

export type MonsterKinds = Readonly<Record<string, MonsterKind>>

/** 怪物種類（目前都是被動怪，主動怪在 ticket 09 加入）；鍵是生成點（地圖資料）引用的 id。數值平衡在 ticket 13 調整。 */
export const monsterKinds: MonsterKinds = {
  'ash-beetle': {
    name: '灰燼甲蟲',
    maxHp: 30,
    attack: 8,
    defense: 2,
    hit: 15,
    dodge: 5,
    attackIntervalMs: 2000,
    exp: 12,
    moveSpeed: 3,
  },
}
