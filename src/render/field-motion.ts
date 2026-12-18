const reducedMotion = typeof window === 'undefined' ? undefined : window.matchMedia?.('(prefers-reduced-motion: reduce)')

// 只在本次遊戲覆寫角色與居民的動作，環境與圖鑑仍依系統偏好。
let fullMotion = false

export function setFullFieldMotion(enabled: boolean) {
  fullMotion = enabled
}

export function reducedFieldMotion() {
  return !!reducedMotion?.matches && !fullMotion
}

export function showMotionOption() {
  return !!reducedMotion?.matches || fullMotion
}
