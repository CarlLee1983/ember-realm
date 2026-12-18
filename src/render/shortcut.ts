/**
 * 全域快捷鍵：按下就把 event.code 與原始事件（要看 Shift 或擋預設行為時用）交給 handler。連按重複、輸入法組字、組合鍵、
 * 以及在輸入欄位裡打字時的按鍵都不算快捷鍵。
 */
export function onShortcut(handler: (code: string, event: KeyboardEvent) => void) {
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || document.querySelector('#enter-world, dialog[open], .confirm-scrim, .scrim, .forge-entry')) return
    if (event.repeat || event.isComposing) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) return
    handler(event.code, event)
  })
}
