export interface PointerPress {
  x: number
  y: number
  time: number
}

/** 重繪可能讓瀏覽器把同一位置的第二擊重新算成第一擊。鍵盤的 detail 為零。 */
export function pointerPress(event: MouseEvent): PointerPress | undefined {
  if (!event.detail) return
  return { x: event.clientX, y: event.clientY, time: event.timeStamp }
}

export function repeatedPress(last: PointerPress | undefined, event: MouseEvent): boolean {
  if (!event.detail) return false
  if (event.detail > 1) return true
  if (!last || event.timeStamp - last.time >= 300) return false
  return Math.abs(event.clientX - last.x) < 5 && Math.abs(event.clientY - last.y) < 5
}
