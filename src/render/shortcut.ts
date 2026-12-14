/**
 * 全域快捷鍵：按下就把 event.code 交給 handler。連按重複、輸入法組字、組合鍵、
 * 以及在輸入欄位裡打字時的按鍵都不算快捷鍵。
 */
export function onShortcut(handler: (code: string) => void) {
  window.addEventListener('keydown', event => {
    if (event.repeat || event.isComposing) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) return
    handler(event.code)
  })
}
