// 只調整原有掉落表中的指定條目，維持抽選次數、順序與其餘物品的機率。
const armor = ['armor-enhance-scroll', 'blaze-armor-scroll']
const weapon = ['weapon-enhance-scroll', 'blaze-weapon-scroll']
export const huntingSpecialties: Readonly<Record<string, readonly string[]>> = {
  'web-spinner': armor,
  'fork-adder': weapon,
  'veil-hunter': ['book-multishot'],
  'root-sentry': ['book-frostbind'],
  'brown-mane-brute': weapon,
  'salt-mummy': ['ember-essence'],
  'chain-warden': armor,
  'glass-scorpion': ['rustfang-saber'],
  'pit-weaver': armor,
  'rock-centipede': ['shard-knives'],
  'peat-python': weapon,
  'willow-wraith': ['book-smoke-shroud'],
  'eel-knave': ['book-blood-for-mana'],
  'marsh-hydra': ['book-firestorm'],
  'basalt-ogre': armor,
  'rift-drake': ['blaze-weapon-scroll'],
  'pearl-serpent': weapon,
  'fallen-gargoyle': ['blaze-armor-scroll'],
}
