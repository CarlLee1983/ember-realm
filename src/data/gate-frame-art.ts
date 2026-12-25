// 由 tools/bake-gate-frame.mjs 產生，不要手改。

/** 圖檔像素對世界像素的倍率。 */
export const gateFrameArtScale = 2

/** 門框依走道走向分兩組：每一片在圖集內的範圍（u、v、w、h）、相對走道第一格格心的位置（x、y），與它立在哪一個牆格（dx、dy）。 */
export const gateFrameArt = {
  /** 走道寬幾格。 */
  span: 4,
  pieces: {
    x: [
      { dx: 0, dy: -1, u: 135, v: 0, w: 133, h: 271, x: -1, y: -135 },
      { dx: 0, dy: 4, u: 270, v: 0, w: 133, h: 157, x: -158, y: -56.5 },
    ],
    y: [
      { dx: -1, dy: 0, u: 0, v: 0, w: 133, h: 271, x: -65.5, y: -135 },
      { dx: 4, dy: 0, u: 0, v: 273, w: 133, h: 157, x: 91.5, y: -56.5 },
    ],
  },
} as const
