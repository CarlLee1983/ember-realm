import { skills } from '../data/skills'
import { buffItemHint, buffStats, buffUse } from './buff-text'
import type { BuffSnapshot } from '../core/skills'
import type { FormSnapshot } from '../core/form-snapshot'
import type { StatusKind, StatusSnapshot } from '../core/status'
import { harmfulStatuses } from '../data/status'
import { statusHints, statusLabels } from './overlay/labels'

/** 狀態圖示列最多畫幾枚，超過的收成「+N」。 */
export const maxChips = 12

export type ChipIcon = { readonly kind: 'status' | 'form' | 'skill' | 'item'; readonly id: string }

/** form 最左、negative（控場與負面）其次、positive（增益）最後。 */
export type ChipGroup = 'form' | 'negative' | 'positive'

export interface StatusChip {
  /** 重建與否的依據：同一枚圖示的 key 不變（狀態種類或技能 id）。 */
  readonly key: string
  readonly group: ChipGroup
  readonly name: string
  readonly icon: ChipIcon
  readonly seconds: number
  readonly expiring: boolean
  /** 圖示旁的倒數：不到一分鐘寫秒數，一分鐘以上寫「分:秒」。 */
  readonly time: string
  /** 可堆疊狀態的層數（右上角小數字）；不是堆疊型為 null。 */
  readonly stacks: number | null
  /** 游標停留的說明。 */
  readonly hint: string
}

/** 這幾種狀態一律顯示層數（連擊與烙痕）；其他狀態有疊到兩層以上才顯示。 */
const stackedKinds: readonly StatusKind[] = ['combo', 'brand']

const harmful: readonly StatusKind[] = harmfulStatuses

/** 倒數文字：剩餘毫秒進位成秒（到期前一直至少 1 秒），一分鐘以上寫成「分:秒」。 */
export function countdown(remainingMs: number): Pick<StatusChip, 'seconds' | 'expiring' | 'time'> {
  const seconds = Math.max(1, Math.ceil(remainingMs / 1000))
  return { seconds, expiring: seconds <= 10, time: seconds < 60 ? String(seconds) : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` }
}

function chipOf(status: StatusSnapshot, form: FormSnapshot | null): StatusChip {
  const { kind, strength, stacks, remainingMs } = status
  const isForm = kind === 'form' && form !== null
  const name = isForm ? form.name : statusLabels[kind]
  const detail = kind === 'shield' ? `（吸收量 ${strength}）` : ''
  const stackText = stacks > 1 || stackedKinds.includes(kind) ? `（${stacks} 層）` : ''
  return {
    key: kind,
    group: isForm ? 'form' : harmful.includes(kind) ? 'negative' : 'positive',
    name,
    icon: isForm ? { kind: 'form', id: form.id } : { kind: 'status', id: kind },
    ...countdown(remainingMs),
    stacks: stacks > 1 || stackedKinds.includes(kind) ? stacks : null,
    hint: `${name}${detail}${stackText}：${statusHints[kind]}`,
  }
}

function skillHint(id: string): string {
  const skill = skills[id]
  const effect = skill?.effect
  if (effect?.kind === 'stealth' && effect.onBreak) return '破隱後' + buffStats(effect.onBreak)
  if (effect?.kind === 'buff' && (effect.bonuses?.moveSpeed || effect.bonuses?.attackSpeed)) {
    return effect.group ? buffUse(effect).replace(` · ${effect.durationMs / 1000} 秒`, '') : buffStats(effect)
  }
  if (effect?.kind === 'buff' && skill.beneficiary === 'ally') {
    return [
      effect.meleeDamagePercent && `近戰傷害 +${effect.meleeDamagePercent}%`,
      buffStats(effect),
      effect.regenPercent && `每秒回復最大 HP 的 ${effect.regenPercent}%`,
    ].filter(Boolean).join('、')
  }
  return skill?.description ?? '技能增益生效中'
}

function buffChip({ skillId, name, remainingMs }: BuffSnapshot): StatusChip {
  const isItem = skillId.startsWith('item:')
  const id = isItem ? skillId.slice(5) : skillId
  const hint = isItem ? buffItemHint(id) : skillHint(id)
  return { key: `buff:${skillId}`, group: 'positive', name, icon: { kind: isItem ? 'item' : 'skill', id }, ...countdown(remainingMs), stacks: null, hint: `${name}：${hint}` }
}

/**
 * 狀態圖示列的內容：依序形態（最左）、控場與負面、增益（護盾、隱身、連擊層數與技能增益）；超過 maxChips 的收成 hidden（「+N」）。
 * 狀態與剩餘時間全來自核心快照，畫面只負責排序與分組。
 */
export function statusChips(statuses: readonly StatusSnapshot[], buffs: readonly BuffSnapshot[], form: FormSnapshot | null): { readonly chips: readonly StatusChip[]; readonly hidden: number } {
  const order: readonly ChipGroup[] = ['form', 'negative', 'positive']
  const all = [...statuses.map(status => chipOf(status, form)), ...buffs.map(buffChip)]
  const sorted = order.flatMap(group => all.filter(chip => chip.group === group))
  return { chips: sorted.slice(0, maxChips), hidden: Math.max(0, sorted.length - maxChips) }
}

export function statusTooltip(chip: StatusChip) {
  const divider = chip.hint.indexOf('：', chip.name.length)
  const heading = chip.hint.slice(0, divider)
  const remaining = chip.seconds < 60 ? `剩 ${chip.seconds} 秒` : `剩 ${chip.time}`
  const body = chip.hint.slice(divider + 1)
  if (chip.icon.kind === 'item') {
    // buffItemHint 的第三段是原始時長，保留在 title 即可。
    const [restriction, effect, , rule] = body.split(' · ')
    if (effect && rule) return { heading, remaining, effect, note: restriction + ' · ' + rule }
  }
  if (chip.icon.kind === 'skill') {
    const [effect, ...notes] = body.replace(/^\d+ 秒內，?/, '').split(/。| · /)
    return { heading, remaining, effect, note: notes.join('。') }
  }
  return { heading, remaining, effect: body, note: '' }
}
