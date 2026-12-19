import type Phaser from 'phaser'

type Pack = { url: string; entries: [string, number][] }
declare const __EMBER_PACKS__: Pack[]

/** 網頁版減少入場請求。分包失敗就沿用單圖載入，紋理鍵和場景就緒條件不變。 */
export function preloadImages(
  scene: Phaser.Scene,
  enqueue: (image: (key: string, url: string) => void) => void,
  onError: (file: Phaser.Loader.File) => void,
) {
  const { load } = scene
  if (typeof __EMBER_PACKS__ === 'undefined' || !__EMBER_PACKS__.length) {
    load.on('loaderror', onError)
    enqueue((key, url) => load.image(key, url))
    return
  }
  const packs = new Map(__EMBER_PACKS__.map(pack => [pack.url, pack]))
  const keys = new Map<string, string>()
  const originals = new Map<string, string>()

  function unpack(pack: Pack, data?: ArrayBuffer) {
    const valid = data && data.byteLength === pack.entries.reduce((sum, [, size]) => sum + size, 0)
    let offset = 0
    for (const [url, size] of pack.entries) {
      const key = keys.get(url)
      if (key && valid) {
        const blob = new Blob([new Uint8Array(data, offset, size)], { type: 'image/png' })
        const src = URL.createObjectURL(blob)
        originals.set(src, url)
        load.image(key, src)
      } else if (key) load.image(key, url)
      offset += size
    }
  }

  load.on('loaderror', (file: Phaser.Loader.File) => {
    const pack = packs.get(file.key)
    const original = typeof file.url === 'string' && originals.get(file.url)
    if (pack) unpack(pack)
    else if (original) load.image(file.key, original)
    else onError(file)
  })
  enqueue((key, url) => {
    if (keys.has(url)) load.image(key, url)
    else keys.set(url, key)
  })
  const remaining = new Map(keys)
  for (const pack of packs.values()) {
    if (!pack.entries.some(([url]) => keys.has(url))) continue
    for (const [url] of pack.entries) remaining.delete(url)
    // 分包逾時直接改抓原圖，避免整包反覆重試讓入場停在 95%。
    load.binary({ key: pack.url, url: pack.url, xhrSettings: { responseType: 'arraybuffer', timeout: 20000, maxRetries: 0 } })
  }
  for (const [url, key] of remaining) load.image(key, url)
  load.on('filecomplete', (key: string, type: string, data: ArrayBuffer) => {
    const pack = packs.get(key)
    if (type === 'binary' && pack) {
      unpack(pack, data)
      scene.cache.binary.remove(key)
    }
  })
  load.once('complete', () => {
    for (const src of originals.keys()) URL.revokeObjectURL(src)
    originals.clear()
  })
}
