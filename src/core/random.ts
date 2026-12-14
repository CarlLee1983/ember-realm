/** 回傳 [0, 1) 的亂數來源；核心只透過它取亂數，由外部注入。 */
export type Random = () => number

/** mulberry32：32 位元種子的小型產生器，同一種子產生同一序列；不值得為十行程式多一個套件。 */
export function mulberry32(seed: number): Random {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}
