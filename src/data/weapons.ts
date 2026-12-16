import type { AmmoCategory } from './equipment'

/** 握法：雙手武器要求副手欄空著。 */
export type Grip = 'one-handed' | 'two-handed'

/** 傷害類別：近戰類的武器攻擊與命中併入近戰傷害與近戰命中，遠程類併入遠程那一組。 */
export type DamageClass = 'melee' | 'ranged'

export interface WeaponTypeDef {
  readonly name: string
  readonly grip: Grip
  readonly damageClass: DamageClass
  /** 預設射程（格）；近戰為 1。個別武器可以用道具資料的 range 覆寫。 */
  readonly range: number
  /** 預設攻擊間隔（毫秒），再依攻速調整。個別武器可以用道具資料的 intervalMs 覆寫。 */
  readonly intervalMs: number
  /** 需要的彈藥類別；沒有就不吃彈藥。 */
  readonly ammo?: AmmoCategory
}

export type WeaponTypes = Readonly<Record<string, WeaponTypeDef>>

/** 武器類型資料；鍵是道具資料與職業資料引用的類型 id。核心不寫「弓」「劍」之類的判斷，差異都來自這張表。 */
export const weaponTypes: WeaponTypes = {
  'one-handed-blade': { name: '單手刃', grip: 'one-handed', damageClass: 'melee', range: 1, intervalMs: 1000 },
  'two-handed-blade': { name: '雙手刃', grip: 'two-handed', damageClass: 'melee', range: 1, intervalMs: 1000 },
  blunt: { name: '鈍器', grip: 'one-handed', damageClass: 'melee', range: 1, intervalMs: 1000 },
  bow: { name: '弓', grip: 'two-handed', damageClass: 'ranged', range: 8, intervalMs: 1000, ammo: 'arrow' },
  staff: { name: '法杖', grip: 'one-handed', damageClass: 'melee', range: 1, intervalMs: 1000 },
  'dual-daggers': { name: '雙短刃', grip: 'two-handed', damageClass: 'melee', range: 1, intervalMs: 800 },
  'whirl-blade': { name: '迴旋刃', grip: 'one-handed', damageClass: 'melee', range: 1, intervalMs: 850 },
  'lamp-staff': { name: '燈杖', grip: 'one-handed', damageClass: 'melee', range: 1, intervalMs: 1000 },
}
