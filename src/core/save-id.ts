import { z } from 'zod'

// 舊版資料表裡已移除的 id 仍能載入，但不能把繼承屬性當成資料表條目。
export const savedId = z.string().refine(id => !Object.hasOwn(Object.prototype, id))
