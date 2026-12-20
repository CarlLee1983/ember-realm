import { contactMs } from './frame-clock'

// 慢武器延長高舉蓄力。最後揮落與短暫定格仍和破風聲、命中聲同速。
export function knellFrame(offset:number, contactAt = contactMs) {
  const elapsed = offset+contactAt
  if (offset >= 130) return 15
  if (offset >= 65) return 14
  if (offset >= 0) return 13
  if (offset >= -45) return 12
  if (elapsed >= contactAt*.4) return 11
  return elapsed >= contactAt*.18 ? 10 : 9
}
