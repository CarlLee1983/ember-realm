import type { Items } from './items'

// 狼牙與熔渣之間的工坊裝。劍、燈杖及重甲保留狼牙階主數值，補少量續戰能力。
export const smithGear: Items = {
  'brand-sword': { name: '燼紋長劍', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', rarity: 'rare', weight: 5, price: 210, minLevel: 12, bonuses: { weaponAttack: 9, weaponHit: 4, hpMax: 6 } },
  'brand-bow': { name: '燼紋長弓', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'rare', weight: 4, price: 210, minLevel: 12, bonuses: { weaponAttack: 9, weaponHit: 5 } },
  'brand-staff': { name: '燼紋法杖', kind: 'weapon', slot: 'weapon', weaponType: 'staff', rarity: 'rare', weight: 4, price: 220, minLevel: 12, bonuses: { weaponAttack: 2, magicDamage: 8, mpRegen: 2 } },
  'brand-knives': { name: '燼紋雙刃', kind: 'weapon', slot: 'weapon', weaponType: 'dual-daggers', rarity: 'rare', weight: 3, price: 220, minLevel: 12, bonuses: { weaponAttack: 8, weaponHit: 5, attackSpeed: 15 } },
  'brand-whirl': { name: '燼紋迴旋刃', kind: 'weapon', slot: 'weapon', weaponType: 'whirl-blade', rarity: 'rare', weight: 4, price: 220, minLevel: 12, bonuses: { weaponAttack: 9, weaponHit: 5 } },
  'brand-lampstaff': { name: '燼紋燈杖', kind: 'weapon', slot: 'weapon', weaponType: 'lamp-staff', rarity: 'rare', weight: 4, price: 220, minLevel: 12, bonuses: { weaponAttack: 6, mpRegen: 2, healBonus: 4, mpMax: 6 } },
  'brand-robe': { name: '燼紋輕袍', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'rare', weight: 4, price: 190, minLevel: 12, bonuses: { defense: 8, magicResist: 2, mpRegen: 1 } },
  'brand-mail': { name: '燼紋鎖甲', kind: 'armor', slot: 'body', armorMaterial: 'medium', rarity: 'rare', weight: 9, price: 310, minLevel: 12, bonuses: { defense: 10, dodge: 1 } },
  'brand-plate': { name: '燼紋重甲', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'rare', weight: 15, price: 370, minLevel: 12, bonuses: { defense: 11, dodge: 1, hpMax: 6 } },
}
