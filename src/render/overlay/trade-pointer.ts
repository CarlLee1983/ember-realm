export interface PointerPress {
  x: number
  y: number
  time: number
  purchase?: string
}

/** 重繪可能讓瀏覽器把同一位置的第二擊重新算成第一擊。鍵盤的 detail 為零。 */
export function pointerPress(event: MouseEvent, purchase?: string): PointerPress | undefined {
  if (!event.detail) return
  return { x: event.clientX, y: event.clientY, time: event.timeStamp, purchase }
}

export function repeatedPress(last: PointerPress | undefined, event: MouseEvent, purchase?: string): boolean {
  if (!event.detail) return false
  if (event.detail > 1) return true
  if (!last || event.timeStamp - last.time >= 300) return false
  return (purchase !== undefined && last.purchase === purchase) ||
    (Math.abs(event.clientX - last.x) < 5 && Math.abs(event.clientY - last.y) < 5)
}
