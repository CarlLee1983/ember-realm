import { growthRules, type Attributes, type CharacterSnapshot } from '../../core/character'
import type { Game, Snapshot } from '../../core/game'
import type { InventorySnapshot } from '../../core/inventory'
import { createAllocator } from './allocator'
import { button, el } from './dom'
import { loadLabels, loadSummary } from '../item-labels'
import { rejectMessages, reputationLabels } from './labels'
import { claimSlot, slotClass } from './window-slots'
import { reputationColors, textColors } from '../theme'

export interface CharacterWindow {
  toggle(): void
}

interface Built {
  readonly element: HTMLElement
  /** 視窗內容依據的等級與可用點數；變了就要重建，預覽的衍生數值才會跟著等級改。 */
  readonly shape: string
  /** 預覽中、尚未確認的屬性分配。 */
  points(): Attributes
  /** 就地更新會隨戰鬥與撿取變動的數值（經驗、HP/MP、負重、同伴名額、形態），不動到預覽中的屬性分配。 */
  refresh(character: CharacterSnapshot, inventory: InventorySnapshot, snapshot: Snapshot): void
}

const shapeOf = ({ level, unspentPoints }: CharacterSnapshot) => `${level}:${unspentPoints}`

/** 角色資訊視窗：開著時每幀跟核心快照同步；有可用點數時可預覽並確認。 */
export function createCharacterWindow(root: HTMLElement, game: Game): CharacterWindow {
  let panel: Built | null = null
  let frame = 0

  function close() {
    cancelAnimationFrame(frame)
    panel?.element.remove()
    panel = null
  }

  function sync() {
    const snapshot = game.snapshot()
    const { character, inventory } = snapshot
    if (!panel || !character) return
    if (shapeOf(character) !== panel.shape) open(panel.points())
    else panel.refresh(character, inventory, snapshot)
    frame = requestAnimationFrame(sync)
  }

  /** preview：重建時沿用的預覽配點（升級或點數變動後仍合法才會保留）。 */
  function open(preview?: Attributes) {
    const snapshot = game.snapshot()
    const { character, inventory } = snapshot
    if (!character) return
    close()
    panel = build(character, inventory, snapshot, preview)
    claimSlot(root, 'right', close)
    root.append(panel.element)
    frame = requestAnimationFrame(sync)
  }

  function build(character: CharacterSnapshot, inventory: InventorySnapshot, snapshot: Snapshot, preview?: Attributes): Built {
    const { level, attributes, unspentPoints } = character
    const classDef = game.classes[character.classId]
    if (!classDef) throw new Error(`職業資料沒有：${character.classId}`)
    const editable = unspentPoints > 0
    const message = el('p', { class: 'message', role: 'status' })
    const confirm = el('button', { type: 'button', disabled: '' }, '確認分配')

    const allocator = createAllocator({
      base: attributes,
      level,
      classDef,
      budget: unspentPoints,
      capOf: () => growthRules.attributeHardCap,
      editable,
      remainingLabel: '未分配點數',
      initial: preview,
      onChange: () => {
        confirm.disabled = allocator.remaining() === unspentPoints
      },
    })

    confirm.addEventListener('click', () => {
      const chosen = allocator.points()
      const result = game.dispatch({
        type: 'allocate-points',
        points: Object.fromEntries(Object.entries(chosen).filter(([, value]) => value > 0)),
      })
      if (result.ok) open()
      else message.textContent = rejectMessages[result.reason]
    })

    type Row = { label: string; id: string; valueOf: (state: CharacterSnapshot, held: InventorySnapshot, world: Snapshot) => string; colorOf?: (state: CharacterSnapshot) => string; hiddenWhen?: (world: Snapshot) => boolean }
    const definitions: Row[] = [
      { label: '名稱', id: 'info-name', valueOf: (state: CharacterSnapshot) => state.name },
      { label: '職業', id: 'info-class', valueOf: (state: CharacterSnapshot) => state.className },
      { label: '等級', id: 'info-level', valueOf: (state: CharacterSnapshot) => String(state.level) },
      { label: '經驗', id: 'info-exp', valueOf: (state: CharacterSnapshot) => String(state.exp) },
      { label: 'HP', id: 'info-hp', valueOf: (state: CharacterSnapshot) => `${state.hp} / ${state.derived.hpMax}` },
      { label: 'MP', id: 'info-mp', valueOf: (state: CharacterSnapshot) => `${state.mp} / ${state.derived.mpMax}` },
      { label: '聲望', id: 'info-reputation', valueOf: (state: CharacterSnapshot) => `${state.reputation}（${reputationLabels[state.reputationTier]}）`, colorOf: (state: CharacterSnapshot) => reputationColors[state.reputationTier] },
      { label: '餘燼精華 已用／上限', id: 'info-essence', valueOf: (state: CharacterSnapshot) => `${state.essenceUsed} / ${state.essenceLimit}` },
      { label: '飽食度', id: 'info-satiety', valueOf: (state: CharacterSnapshot) => `${Math.floor((state.satiety / state.satietyMax) * 100)}%`, colorOf: (state: CharacterSnapshot) => (state.satietyLow ? textColors.levelUp : '') },
      { label: '負重', id: 'info-load', valueOf: (_: CharacterSnapshot, held: InventorySnapshot) => `${loadSummary(held.weight, held.capacity)} ${loadLabels[held.load]}` },
      { label: '同伴名額 已用／總額', id: 'info-companion-slots', valueOf: (_: CharacterSnapshot, __: InventorySnapshot, { companionSlots }: Snapshot) => `${companionSlots.used} / ${companionSlots.total}` },
      // 形態的剩餘時間以分鐘顯示（進位），數值才不會每秒變一次。
      { label: '形態', id: 'info-form', valueOf: (_: CharacterSnapshot, __: InventorySnapshot, { form }: Snapshot) => (form ? `${form.name}（剩 ${Math.ceil(form.remainingMs / 60_000)} 分鐘）` : ''), hiddenWhen: ({ form }: Snapshot) => form === null },
    ]
    const rows = definitions.map(row => ({ ...row, term: el('dt', {}, row.label), cell: el('dd', { 'data-testid': row.id }) }))
    const refresh = (state: CharacterSnapshot, held: InventorySnapshot, world: Snapshot) => {
      for (const { valueOf, colorOf, hiddenWhen, term, cell } of rows) {
        const hidden = hiddenWhen?.(world) ?? false
        term.hidden = hidden
        cell.hidden = hidden
        const value = valueOf(state, held, world)
        if (cell.textContent !== value) cell.textContent = value
        const color = colorOf?.(state) ?? ''
        if (cell.style.color !== color) cell.style.color = color
      }
    }
    refresh(character, inventory, snapshot)
    const info = el('dl', { class: 'info' }, ...rows.flatMap(({ term, cell }) => [term, cell]))

    const element = el(
      'section',
      { class: `window character-window ${slotClass('right')}`, role: 'dialog', 'aria-label': '角色資訊' },
      el('header', {}, el('h2', {}, '角色資訊'), button('×', '關閉', close)),
      info,
      allocator.element,
      ...(editable ? [message, el('div', { class: 'actions' }, confirm)] : []),
    )
    confirm.disabled = allocator.remaining() === unspentPoints
    return { element, shape: shapeOf(character), points: allocator.points, refresh }
  }

  return { toggle: () => (panel ? close() : open()) }
}
