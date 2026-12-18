export const layouts = {
  function: '功能鍵',
  order: '數字列・依 F 鍵順序',
  slots: '數字列・快捷格優先',
}
export type Layout = keyof typeof layouts

const row = ['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0','Minus','Equal']
const aliases = row.slice(0,8)
const functions = row.map((_, i) => 'F'+(i+1))
// 按 F1–F12 的動作順序列出實體鍵，顯示與派送共用。
const codes = {
  function: functions,
  order: row,
  slots: [...row.slice(8), ...aliases],
}
export function classicAction(mode: Layout, {code, shiftKey, ctrlKey}: Pick<KeyboardEvent,'code'> & KeyboardEventInit) {
  if (shiftKey && (mode === 'function' || code !== 'Equal')) return
  if (mode === 'function' && aliases.includes(code)) return functions[4 + aliases.indexOf(code)]
  if (ctrlKey) return
  const index = codes[mode].indexOf(code)
  return index < 0 ? undefined : functions[index]
}

const storageKey = 'ember-realm:bindings:v1'
let selected: Layout | undefined
export function readLayout(): Layout {
  try {
    const value = localStorage.getItem(storageKey)
    if (value === 'order' || value === 'slots') return value
  } catch { /* 瀏覽器限制儲存時使用預設配置。 */ }
  return 'function'
}
export function currentLayout() {
  return selected ??= readLayout()
}
export function saveLayout(mode: Layout) {
  selected = mode
  try {
    localStorage.setItem(storageKey, mode)
    return true
  } catch {
    return false
  }
}

function labels(mode: Layout) {
  return codes[mode].map(code => code === 'Minus' ? '-' : code === 'Equal' ? '+' : code.replace('Digit',''))
}
const legends = { function: labels('function'), order: labels('order'), slots: labels('slots') }
export function keyLabels() {
  return legends[currentLayout()]
}
