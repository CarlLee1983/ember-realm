/** 測試用：解開烘焙腳本寫出的 PNG（每一列都是 Up 濾波的 RGBA）。 */
export async function bakedPixels(dataUrl: string) {
  const bytes = Uint8Array.from(atob(dataUrl.split(',')[1]!), each => each.charCodeAt(0))
  const view = new DataView(bytes.buffer)
  const width = view.getUint32(16), height = view.getUint32(20)
  const chunks: Uint8Array<ArrayBuffer>[] = []
  for (let at = 8; at < bytes.length; at += 12 + view.getUint32(at)) {
    if (String.fromCharCode(...bytes.slice(at + 4, at + 8)) === 'IDAT') chunks.push(bytes.slice(at + 8, at + 8 + view.getUint32(at)))
  }
  const raw = new Uint8Array(await new Response(new Blob(chunks).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let i = 0; i < width * 4; i++) data[y * width * 4 + i] = raw[y * (width * 4 + 1) + 1 + i]! + (y ? data[(y - 1) * width * 4 + i]! : 0)
  }
  return { width, data }
}

/** 只看不透明度：回傳圖檔座標 (u, v) 的 alpha。 */
export async function bakedAlpha(dataUrl: string) {
  const { width, data } = await bakedPixels(dataUrl)
  return (u: number, v: number) => data[(v * width + u) * 4 + 3]!
}
