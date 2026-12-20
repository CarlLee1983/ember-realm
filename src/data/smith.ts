export interface Recipe {
  readonly id: string
  readonly itemId: string
  readonly fee: number
  readonly materials: readonly { readonly itemId: string; readonly quantity: number }[]
}

function recipe(itemId: string, fee: number, ...materials: [string, number][]): Recipe {
  return { id: itemId, itemId, fee, materials: materials.map(([itemId, quantity]) => ({ itemId, quantity })) }
}

function coastRecipes(zone: string, fee: number, base: string, trim: string): Recipe[] {
  return [
    recipe(zone + '-sword', fee, [base, 6], [trim, 4]),
    recipe(zone + '-bow', fee, [base, 5], [trim, 5]),
    recipe(zone + '-staff', fee, [base, 4], [trim, 6]),
    recipe(zone + '-daggers', fee, [base, 6], [trim, 4]),
    recipe(zone + '-whirl', fee, [base, 5], [trim, 5]),
    recipe(zone + '-lampstaff', fee, [base, 4], [trim, 6]),
    recipe(zone + '-robe', fee, [base, 4], [trim, 7]),
    recipe(zone + '-mail', fee, [base, 6], [trim, 5]),
    recipe(zone + '-plate', fee, [base, 8], [trim, 4]),
  ]
}

export const recipes: readonly Recipe[] = [
  // 近野外
  recipe('veil-fang', 20, ['ash-shell', 3], ['moth-dust', 2]),
  recipe('carapace-vest', 20, ['ash-shell', 4]),
  recipe('moth-bow', 30, ['ash-shell', 3], ['moth-dust', 3]),
  recipe('cinder-twig', 35, ['ash-shell', 2], ['moth-dust', 4]),
  recipe('moth-knives', 35, ['ash-shell', 4], ['moth-dust', 2]),
  recipe('moth-whirl', 35, ['ash-shell', 3], ['moth-dust', 3]),
  recipe('moth-lampstaff', 35, ['ash-shell', 2], ['moth-dust', 4]),
  recipe('beetle-mail', 35, ['ash-shell', 6], ['moth-dust', 2]),
  recipe('beetle-plate', 45, ['ash-shell', 9], ['moth-dust', 3]),
  recipe('shell-greatsword', 45, ['ash-shell', 12], ['moth-dust', 7]),
  recipe('carapace-mace', 45, ['ash-shell', 7], ['moth-dust', 2]),

  // 野外深處
  recipe('wolf-fang', 55, ['wolf-pelt', 5], ['boar-tusk', 2]),
  recipe('fang-bow', 45, ['wolf-pelt', 4], ['boar-tusk', 2]),
  recipe('wolf-bone-staff', 55, ['wolf-pelt', 5], ['moth-dust', 4]),
  recipe('fang-knives', 50, ['wolf-pelt', 4], ['boar-tusk', 3]),
  recipe('fang-whirl', 50, ['wolf-pelt', 4], ['boar-tusk', 2]),
  recipe('fang-lampstaff', 50, ['wolf-pelt', 5], ['moth-dust', 3]),
  recipe('ash-weave-robe', 45, ['wolf-pelt', 4], ['moth-dust', 5]),
  recipe('charred-hide', 70, ['wolf-pelt', 6], ['boar-tusk', 2]),
  recipe('tusk-plate', 100, ['boar-tusk', 8], ['wolf-pelt', 4]),

  // 地城入口的角材可先拿回工坊做燼紋裝。
  recipe('brand-sword', 85, ['imp-horn', 3], ['boar-tusk', 3]),
  recipe('brand-bow', 85, ['imp-horn', 3], ['wolf-pelt', 5]),
  recipe('brand-staff', 85, ['imp-horn', 3], ['moth-dust', 6]),
  recipe('brand-knives', 85, ['imp-horn', 3], ['boar-tusk', 4]),
  recipe('brand-whirl', 85, ['imp-horn', 3], ['ash-shell', 6]),
  recipe('brand-lampstaff', 85, ['imp-horn', 3], ['moth-dust', 5]),
  recipe('brand-robe', 80, ['imp-horn', 3], ['wolf-pelt', 4]),
  recipe('brand-mail', 100, ['imp-horn', 4], ['wolf-pelt', 5]),
  recipe('brand-plate', 110, ['imp-horn', 4], ['boar-tusk', 4]),

  // 地城深處
  recipe('cinder-blade', 110, ['golem-core', 3], ['imp-horn', 4]),
  recipe('slag-bow', 115, ['golem-core', 3], ['imp-horn', 3]),
  recipe('ember-scepter', 125, ['golem-core', 3], ['imp-horn', 5]),
  recipe('slag-knives', 120, ['golem-core', 4], ['imp-horn', 3]),
  recipe('slag-whirl', 120, ['golem-core', 3], ['imp-horn', 4]),
  recipe('slag-lampstaff', 120, ['golem-core', 3], ['imp-horn', 5]),
  recipe('ember-silk-robe', 110, ['golem-core', 3], ['imp-horn', 5]),
  recipe('slag-hauberk', 150, ['golem-core', 5], ['imp-horn', 4]),
  recipe('slag-mail', 145, ['golem-core', 5], ['imp-horn', 3]),

  // 鏽蝕荒原
  recipe('rustfang-saber', 200, ['rust-scale', 5], ['ruin-core', 3]),
  recipe('soot-longbow', 240, ['rust-scale', 6], ['ruin-core', 3]),
  recipe('rustwood-staff', 260, ['rust-scale', 5], ['ruin-core', 4]),
  recipe('batwing-knives', 250, ['rust-scale', 4], ['ruin-core', 4]),
  recipe('batwing-whirl', 250, ['rust-scale', 6], ['ruin-core', 3]),
  recipe('batwing-lampstaff', 250, ['rust-scale', 5], ['ruin-core', 4]),
  recipe('rust-silk-robe', 280, ['rust-scale', 7], ['ruin-core', 3]),
  recipe('rust-scale-mail', 310, ['rust-scale', 6], ['ruin-core', 4]),
  recipe('ruin-plate', 330, ['rust-scale', 5], ['ruin-core', 5]),

  // 熄火礦坑
  recipe('cinder-saber', 500, ['cinder-grit', 5], ['vein-crystal', 3]),
  recipe('lantern-longbow', 560, ['cinder-grit', 6], ['vein-crystal', 3]),
  recipe('quench-staff', 600, ['cinder-grit', 5], ['vein-crystal', 4]),
  recipe('shard-knives', 580, ['cinder-grit', 4], ['vein-crystal', 4]),
  recipe('shard-whirl', 580, ['cinder-grit', 6], ['vein-crystal', 3]),
  recipe('shard-lampstaff', 580, ['cinder-grit', 5], ['vein-crystal', 4]),
  recipe('slate-silk-robe', 640, ['cinder-grit', 7], ['vein-crystal', 3]),
  recipe('slate-hauberk', 700, ['cinder-grit', 6], ['vein-crystal', 4]),
  recipe('slate-plate', 740, ['cinder-grit', 5], ['vein-crystal', 5]),

  // 灰沼
  recipe('bogiron-falchion', 900, ['marsh-hide', 5], ['bog-marrow', 3]),
  recipe('reed-shortbow', 1050, ['marsh-hide', 6], ['rot-fiber', 3]),
  recipe('rotwood-staff', 1100, ['rot-fiber', 5], ['bog-marrow', 4]),
  recipe('marsh-rapiers', 1050, ['marsh-hide', 4], ['bog-marrow', 4]),
  recipe('marsh-whirl', 1050, ['rot-fiber', 6], ['bog-marrow', 3]),
  recipe('marsh-lampstaff', 1050, ['marsh-hide', 5], ['rot-fiber', 4]),
  recipe('bogsilk-robe', 1150, ['marsh-hide', 7], ['rot-fiber', 3]),
  recipe('bogscale-hauberk', 1250, ['marsh-hide', 6], ['bog-marrow', 4]),
  recipe('bogbone-plate', 1350, ['rot-fiber', 5], ['bog-marrow', 5]),

  // 焦風峽谷
  recipe('galeforged-scimitar', 1950, ['vulture-feather', 5], ['windstone-core', 3]),
  recipe('scorch-crossbow', 2200, ['vulture-feather', 6], ['scorch-horn', 3]),
  recipe('windsinger-staff', 2300, ['scorch-horn', 5], ['windstone-core', 4]),
  recipe('gale-rapiers', 2200, ['vulture-feather', 4], ['windstone-core', 4]),
  recipe('gale-whirl', 2200, ['scorch-horn', 6], ['windstone-core', 3]),
  recipe('gale-lampstaff', 2200, ['vulture-feather', 5], ['scorch-horn', 4]),
  recipe('dustsilk-robe', 2400, ['vulture-feather', 7], ['scorch-horn', 3]),
  recipe('cliffscale-hauberk', 2600, ['vulture-feather', 6], ['windstone-core', 4]),
  recipe('windstone-plate', 2700, ['scorch-horn', 5], ['windstone-core', 5]),

  // 熄燈聖殿
  recipe('dimlight-katana', 3800, ['lamp-wick-ash', 5], ['cinder-heart', 3]),
  recipe('vigil-crossbow', 4300, ['lamp-wick-ash', 6], ['sanctum-wax', 3]),
  recipe('ashen-litany-staff', 4500, ['sanctum-wax', 5], ['cinder-heart', 4]),
  recipe('wickblade-rapiers', 4300, ['lamp-wick-ash', 4], ['cinder-heart', 4]),
  recipe('wickblade-whirl', 4300, ['sanctum-wax', 6], ['cinder-heart', 3]),
  recipe('vigil-lampstaff', 4300, ['lamp-wick-ash', 5], ['sanctum-wax', 4]),
  recipe('chapel-silk-robe', 4700, ['lamp-wick-ash', 7], ['sanctum-wax', 3]),
  recipe('chapel-hauberk', 5000, ['lamp-wick-ash', 6], ['cinder-heart', 4]),
  recipe('emberknight-plate', 5400, ['sanctum-wax', 5], ['cinder-heart', 5]),

  ...coastRecipes('shoal', 7600, 'brine-shell', 'ray-fin'),
  ...coastRecipes('dock', 8600, 'tar-rope', 'hull-rivet'),
  ...coastRecipes('sluice', 9600, 'sluice-scale', 'valve-tooth'),
  ...coastRecipes('tower', 10600, 'mirror-wing', 'beacon-wick'),
]

const byId = new Map(recipes.map(recipe => [recipe.id, recipe]))
const materialIds = new Set(recipes.flatMap(recipe => recipe.materials.map(material => material.itemId)))

export function recipeOf(id: string): Recipe | undefined {
  return byId.get(id)
}

export function isSmith(npcId: string): boolean {
  return ['hearth-smith', 'ferry-chandler', 'keep-armorer', 'port-merchant'].includes(npcId)
}

export function isMaterial(itemId: string): boolean {
  return materialIds.has(itemId)
}

export function reservedFor(recipeId: string | null | undefined, itemId: string): number {
  return recipeOf(recipeId ?? '')?.materials.find(material => material.itemId === itemId)?.quantity ?? 0
}
