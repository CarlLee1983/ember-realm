/** 同伴攻擊指令的點選模式：要對哪個同伴（編號）或全部（'all'）下令；沒有進入點選模式為 null。 */
export type CompanionTarget = number | 'all'

let pending: CompanionTarget | null = null

/** 點選模式時游標改成準星（樣式在 overlay.css）。 */
const apply = (next: CompanionTarget | null) => {
  pending = next
  document.body.classList.toggle('picking-companion-target', next !== null)
}

/**
 * 同伴列的「攻擊」在玩家沒有鎖定目標時進入點選模式，場景的下一次點擊若點到怪物就下令（見 scene.ts），Esc 或同伴列取消。
 * 純畫面狀態，不存檔、不進核心。
 */
export const companionTargeting = {
  pending: (): CompanionTarget | null => pending,
  begin: (who: CompanionTarget) => apply(who),
  cancel: () => apply(null),
}
