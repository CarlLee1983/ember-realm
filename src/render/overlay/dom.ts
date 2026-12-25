type Child = Node | string

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Readonly<Record<string, string>> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
  element.append(...children)
  return element
}

/** 所有視窗共用的關閉鈕。 */
export function closeButton(close: () => void): HTMLButtonElement {
  const element = button('', '關閉', close)
  element.className = 'window-close'
  return element
}

export function button(text: string, label: string, onClick: (event: MouseEvent) => void): HTMLButtonElement {
  const element = el('button', { type: 'button', 'aria-label': label }, text)
  element.addEventListener('click', onClick)
  return element
}
