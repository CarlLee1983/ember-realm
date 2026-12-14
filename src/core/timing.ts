/** 模擬的固定步長，外部給多少時間都切成這個大小推進。 */
export const STEP_MS = 10
/** 角色步行速度，單位為格／秒。 */
export const WALK_SPEED = 5

/** 一個步長內以 speed（格／秒）能走的距離。 */
export const distancePerStep = (speed: number) => (speed * STEP_MS) / 1000
