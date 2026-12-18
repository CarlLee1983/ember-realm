const actors = new Set(['monsters', 'forms', 'npcs', 'classes', 'companions'])
const icons = new Set(['items', 'skills', 'statuses', 'slots', 'ui', 'buffs', 'casts', 'effects', 'props', 'portraits'])

export function detailedImage(src: string) {
  const match = /^(.*\/)(art|illustrations)\/(\w+)\/([\w-]+\.png)$/.exec(src)
  if (!match) return undefined
  const [, base, source, folder, file] = match
  if (source === 'art' && folder !== 'items' && folder !== 'skills') return undefined
  const pack = actors.has(folder) ? 'motion' : icons.has(folder) ? 'detail' : undefined
  if (!pack) return undefined
  return base + pack + '/' + folder + '/' + file
}

/** DOM 圖示保留原本的 src。高解析圖載入失敗時移除候選，讓瀏覽器重選原圖。 */
export function enhanceIcon(image: HTMLImageElement) {
  const detail = detailedImage(image.getAttribute('src') ?? '')
  if (!detail) return image
  image.addEventListener('error', () => image.removeAttribute('srcset'), { once: true })
  image.srcset = detail + ' 1x'
  return image
}
