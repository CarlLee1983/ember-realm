import { ammoRules } from '../data/combat'
import type { OnHitStatus } from '../data/status'
import type { WeaponTypes } from '../data/weapons'
import type { MarkGain, SkillDef, Skills, StrikeEffect, TargetShape } from '../data/skills'
import type { CharacterState } from './character'
import { affectedMonsters } from './area'
import type { WeaponProfile } from './equipment'
import { playerWeapon } from './form-gear'
import { hitMonster, playerOffense } from './fight'
import { consume } from './marks'
import { itemInfo, itemRef } from './items'
import { inSafeZone, type Point } from './map'
import { inRange, reachTile } from './movement'
import { breakStealth } from './status-effects'
import { emit, playerStats, type Session } from './session'
import { lineOfSight } from './sight'
import { scaledInterval } from './speed'
import type { FireRejection } from './skills'
import type { MonsterState } from './monsters'

/** 一次出手的規格：普通攻擊與重擊類技能共用同一套出手檢查與結算。 */
export interface FirePlan {
  readonly weapon: WeaponProfile
  /** 射程（格）。 */
  readonly range: number
  readonly shape: TargetShape
  readonly requiresWeapon: readonly string[] | undefined
  /** 出手要扣的彈藥支數；0 是不吃彈藥。 */
  readonly ammoCost: number
  /** 輪數：連射的支數乘連打的下數（每一輪各自判命中與傷害）；一般出手是 1。 */
  readonly shots: number
}

/** 重擊類技能的效果：命中加成、傷害倍數與耗血傷害（每個目標加上的固定傷害）；普通攻擊都是中性值。 */
export interface StrikeBoost {
  readonly skillId?: string
  readonly hitBonus: number
  readonly damageMultiplier: number
  readonly flatDamage?: number
  /** 技能自己帶的命中附帶狀態；沒給就用彈藥的。 */
  readonly onHit?: OnHitStatus
  /** 命中後掛上的標記（烙痕、減防）。 */
  readonly marks?: readonly MarkGain[]
  /** 引爆：每個目標出手前先消耗掉全部該狀態，傷害倍數加每層的 perStackMultiplier（已乘過條件加成）。 */
  readonly detonate?: NonNullable<StrikeEffect['detonate']>
}

const single: TargetShape = { kind: 'single' }

/** 彈藥只看手上武器吃不吃：吃彈藥的武器出手扣 declared 支（重擊類沒給就是 1，狀態技能沒給就是 0），不會退化成空手射擊。 */
function ammoCostOf(weapon: WeaponProfile, declared: number | undefined, fallback: number): number {
  return weapon.ammo === undefined ? 0 : (declared ?? fallback)
}

export function basicAttackPlan(s: Session): FirePlan {
  const weapon = playerWeapon(s)
  return { weapon, range: weapon.range, shape: single, requiresWeapon: undefined, ammoCost: ammoCostOf(weapon, undefined, 1), shots: 1 }
}

export function skillPlan(s: Session, skill: SkillDef): FirePlan {
  const weapon = playerWeapon(s)
  const arrows = skill.effect.kind === 'strike' ? (skill.effect.shots ?? 1) : 1
  const shots = skill.effect.kind === 'strike' ? arrows * (skill.effect.hits ?? 1) : 1
  return { weapon, range: skill.range ?? weapon.range, shape: skill.shape ?? single, requiresWeapon: skill.requiresWeapon, ammoCost: ammoCostOf(weapon, skill.ammoCost, skill.effect.kind === 'strike' ? arrows : 0), shots }
}

/** 技能要求的武器類型，手上的武器不符（徒手不符）；沒有要求就符合。 */
export function lacksRequiredWeapon(requiresWeapon: readonly string[] | undefined, typeId: string | null): boolean {
  return requiresWeapon !== undefined && !(typeId !== null && requiresWeapon.includes(typeId))
}

/** 彈藥欄裡沒有這把武器吃的彈藥，或數量不夠這次扣。 */
export function lacksAmmo(s: Session, plan: FirePlan): boolean {
  if (plan.ammoCost === 0) return false
  const stack = s.inventory.ammo
  return !stack || stack.quantity < plan.ammoCost || itemInfo(s.items, stack.itemId)?.ammo?.category !== plan.weapon.ammo
}

// 連續戶外的城鎮與獵場共用地圖，角色仍在安全區時怪物會立刻脫戰回血。
export function canAttackFrom(s: Session, at: Point): boolean {
  return !s.world.overland || !inSafeZone(s.map, at)
}

export function attackReachTile(s: Session, target: Point, range: number) {
  const inReach = reachTile(s.map, target, range)
  return (at: Point) => canAttackFrom(s, at) && inReach(at)
}

/**
 * 出手檢查（普通攻擊與技能共用）：依序是武器類型、彈藥、目標與射程、視線；通過回傳 null。
 * 以自身為中心的範圍不需要目標，也沒有視線問題。冷卻與 MP 由呼叫端先檢查。
 */
export function checkFire(s: Session, plan: FirePlan, target: MonsterState | undefined): FireRejection | null {
  if (lacksRequiredWeapon(plan.requiresWeapon, plan.weapon.typeId)) return 'weapon-mismatch'
  if (lacksAmmo(s, plan)) return 'no-ammo'
  if (!canAttackFrom(s, s.player.position)) return 'no-target-in-range'
  if (plan.shape.kind === 'self-circle') return null
  if (!target || !inRange(s.map, s.player.position, target.position, plan.range)) return 'no-target-in-range'
  return lineOfSight(s.map, s.player.position, target.position) ? null : 'no-line-of-sight'
}

/** 開局檢查技能資料的出手欄位：要求的武器類型都存在，射程、彈藥支數與範圍的數字都是正的整數（直線的寬度與範圍半徑為正）。 */
export function checkFireData(skills: Skills, weaponTypes: WeaponTypes): void {
  const positiveInteger = (value: number) => Number.isInteger(value) && value >= 1
  for (const [id, skill] of Object.entries(skills)) {
    for (const type of skill.requiresWeapon ?? []) if (!weaponTypes[type]) throw new Error(`技能要求了未知的武器類型：${id} → ${type}`)
    if (skill.range !== undefined && !positiveInteger(skill.range)) throw new Error(`技能的射程要是正整數：${id}`)
    if (skill.ammoCost !== undefined && !positiveInteger(skill.ammoCost)) throw new Error(`技能的彈藥消耗要是正整數：${id}`)
    if (skill.effect.kind === 'strike' && skill.effect.shots !== undefined && !positiveInteger(skill.effect.shots)) throw new Error(`技能的連射支數要是正整數：${id}`)
    if (skill.effect.kind === 'strike' && skill.effect.hits !== undefined && !positiveInteger(skill.effect.hits)) throw new Error(`技能的連打下數要是正整數：${id}`)
    const { shape } = skill
    if (shape && shape.kind !== 'single' && !positiveInteger(shape.maxTargets)) throw new Error(`技能的單次最大目標數要是正整數：${id}`)
    if (shape?.kind === 'line' && !(positiveInteger(shape.length) && shape.width > 0)) throw new Error(`直線技能的長度要是正整數、寬度要大於 0：${id}`)
    if ((shape?.kind === 'target-circle' || shape?.kind === 'self-circle') && !positiveInteger(shape.radius)) throw new Error(`圓形技能的半徑要是正整數：${id}`)
  }
}

/** 出手成功後扣彈藥（命中與否都扣），發出剩餘數量；剛降到門檻以下那一次另發彈藥不足事件。 */
export function spendAmmo(s: Session, plan: FirePlan) {
  const stack = s.inventory.ammo
  const info = stack && itemInfo(s.items, stack.itemId)
  if (plan.ammoCost === 0 || !stack || !info) return
  const remaining = stack.quantity - plan.ammoCost
  s.inventory = { ...s.inventory, ammo: remaining > 0 ? { itemId: stack.itemId, quantity: remaining } : null }
  emit(s, { type: 'ammo-spent', ...itemRef(info), remaining })
  if (stack.quantity >= ammoRules.lowThreshold && remaining < ammoRules.lowThreshold) emit(s, { type: 'ammo-low', ...itemRef(info), remaining })
}

/** 箭的追加傷害；這次出手不吃彈藥就是 0。 */
function ammoDamage(s: Session, plan: FirePlan): number {
  const stack = s.inventory.ammo
  return plan.ammoCost > 0 && stack ? (itemInfo(s.items, stack.itemId)?.ammo?.damage ?? 0) : 0
}

/** 這次出手影響到的怪物，依範圍規則的順序（距離由近到遠、再依 id）。 */
export function targetsOf(s: Session, plan: FirePlan, target: MonsterState | undefined): readonly MonsterState[] {
  const monsters = s.monsters.map(({ id, position, kindData }) => ({ id, x: position.x, y: position.y, tame: kindData.tame === true }))
  return affectedMonsters(s.map, monsters, s.player.position, plan.shape, target?.id ?? null).flatMap(id => s.monsters.find(other => other.id === id) ?? [])
}

/** 彈藥附帶的狀態；這次出手不吃彈藥就沒有。 */
function ammoOnHit(s: Session, plan: FirePlan): OnHitStatus | undefined {
  const stack = s.inventory.ammo
  return plan.ammoCost > 0 && stack ? itemInfo(s.items, stack.itemId)?.ammo?.onHit : undefined
}

/**
 * 結算一次已通過檢查的出手：受影響的怪物依範圍規則取出，各自判命中與傷害（亂數依距離由近到遠的順序取）；
 * 連射則一支一輪，每輪重取受影響的怪物（打倒了就不再射）。全部結算完才扣彈藥。傷害與命中依手上武器的傷害類別選近戰或遠程那一組；遠程武器的 attack 事件帶 ranged。
 */
export function resolveFire(s: Session, state: CharacterState, plan: FirePlan, target: MonsterState | undefined, boost: StrikeBoost): CharacterState {
  const offense = playerOffense(s, state)
  const attacker = { ...offense, attack: offense.attack + ammoDamage(s, plan), hit: offense.hit + boost.hitBonus }
  const shot = { skillId: boost.skillId, ranged: plan.weapon.damageClass === 'ranged', onHit: boost.onHit ?? ammoOnHit(s, plan), flatDamage: boost.flatDamage, marks: boost.marks }
  let current = state
  for (let arrow = 0; arrow < plan.shots; arrow += 1) {
    for (const { id } of targetsOf(s, plan, target)) {
      const found = s.monsters.find(other => other.id === id)
      if (!found) continue
      const { stacks, monster } = boost.detonate ? consume(s, found, boost.detonate.status) : { stacks: 0, monster: found }
      current = hitMonster(s, current, monster, attacker, boost.damageMultiplier + stacks * (boost.detonate?.perStackMultiplier ?? 0), shot)
    }
  }
  spendAmmo(s, plan)
  return current
}

/** 普通攻擊：呼叫端已確認站定、在射程內而且看得到；彈藥不夠就中斷自動追擊。 */
export function playerAttack(s: Session, state: CharacterState, monster: MonsterState): CharacterState {
  const plan = basicAttackPlan(s)
  const refused = checkFire(s, plan, monster)
  if (refused) {
    s.target = null
    emit(s, { type: 'attack-stopped', reason: refused })
    return state
  }
  s.nextAttackAt = s.timeMs + scaledInterval(plan.weapon.intervalMs, playerStats(s, state).attackSpeed - 100)
  const result = resolveFire(s, state, plan, monster, { hitBonus: 0, damageMultiplier: 1 })
  breakStealth(s)
  return result
}
