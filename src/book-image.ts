import { detailedImage } from './render/icon-detail'

async function decode(src: string) {
  // Firefox 在同一個 Image 上切換失敗的來源，可能連已載入的備援圖也拒絕解碼。
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

export async function bookImage(original: string, panel: HTMLElement) {
  const high = detailedImage(original) ?? original.replace(/^\/frames\//, '/frames-hd/')
  try {
    return { image: await decode(high), fallback: false }
  } catch (error) {
    if (!panel.isConnected || high === original) throw error
    return { image: await decode(original), fallback: true }
  }
}
