import './style.css'
import { createGame, type Snapshot } from './core/game'
import type { Tile } from './core/map'
import { mulberry32 } from './core/random'
import { classes } from './data/classes'
import { enhancementData } from './data/enhancement'
import { equipmentSlots } from './data/equipment'
import { items as realItems } from './data/items'
import { monsterKinds } from './data/monsters'
import { quests as realQuests } from './data/quests'
import { settlementRoles } from './data/settlement-roles'
import { skills } from './data/skills'
import { recordAttackDistances } from './dev-hooks'
import { devScenario } from './dev-scenarios'
import type { AudioReport } from './render/audio/sound-player'
import { tapEvents, tapRejections } from './render/event-tap'
import { weaponTypes } from './data/weapons'
import { world as realWorld } from './data/world'
import { autosaveIntervalMs, createAutosave } from './persistence/autosave'
import { createSaveStore } from './persistence/save-store'
import { mountOverlay } from './render/overlay/overlay'
import { launch } from './render/phaser'
import type { ArtReport, HudReport } from './render/scene'

declare global {
  interface Window {
    /** 只在開發／測試模式存在，給 E2E 觀察核心狀態。 */
    __ember?: {
      snapshot(): Snapshot
      clientPointOf(tile: Tile): { x: number; y: number }
      /** 地上掉落物的瀏覽器座標；不在地上時為 null。 */
      clientPointOfGroundItem(id: number): { x: number; y: number } | null
      /** 畫面目前畫的地圖 id；場景切換後應與快照的 mapId 一致。 */
      drawnMapId(): string
      /** 把核心的亂數固定成某個值（0 到 1 之間），傳 null 還原；E2E 用它讓掉寶等抽選有確定的結果。 */
      forceRandom(value: number | null): void
      /** 訊息欄目前顯示的訊息，由舊到新。 */
      messages(): readonly string[]
      /** 每個 attack 事件發生時，玩家與該怪物的距離（格）。 */
      attackDistances(): readonly number[]
      /** 各音效實際播過幾次（靜音時不算）與背景音樂是否正在播。 */
      audio(): AudioReport
      /** 美術有沒有都載入，以及玩家與怪物此刻的姿勢。 */
      art(): ArtReport
      /** 底部面板的狀態圖示列、箭數、護盾與畫過的飛行動畫、範圍預覽。 */
      hud(): HudReport
      /** 快捷欄第 n 格（從 0 起算）的瀏覽器座標。 */
      clientPointOfHotbarSlot(index: number): { x: number; y: number }
    }
  }
}

/** 開發／測試模式下可被 `window.__ember.forceRandom` 固定的亂數；正式建置永遠走原本的亂數。 */
let forcedRandom: number | null = null
const injectableRandom = (base: () => number) => (import.meta.env.DEV ? () => forcedRandom ?? base() : base)

/** 開發／測試模式下網址帶 ?scenario=<名稱> 時換成 E2E 情境的世界、道具與任務；正式建置永遠用正式資料。 */
const scenario = import.meta.env.DEV ? devScenario(new URLSearchParams(location.search).get('scenario')) : null
const { world, items, quests } = scenario ?? { world: realWorld, items: realItems, quests: realQuests }

const store = createSaveStore(localStorage, classes, { items, slots: equipmentSlots, weaponTypes, enhancement: enhancementData })
const stored = store.load()
const unreadable = stored.status === 'rejected' ? { reason: stored.reason, detail: stored.detail, backup: store.backUpRaw(stored.reason) } : undefined
const core = createGame({
  world,
  random: injectableRandom(mulberry32(Date.now())),
  monsterKinds,
  items,
  skills,
  classes,
  weaponTypes,
  equipmentSlots,
  enhancement: enhancementData,
  quests,
  settlementRoles: scenario ? [] : settlementRoles,
  save: stored.status === 'found' ? stored.save : undefined,
})
const autosave = createAutosave(core, store)
setInterval(autosave.persist, autosaveIntervalMs)
const attackDistances: number[] = []
const game = import.meta.env.DEV ? recordAttackDistances(autosave.game, attackDistances) : autosave.game
const overlay = mountOverlay(game, store, unreadable)
/** 觀察入口等美術載完、場景建好才出現，E2E 開場等它就不會碰到還沒建好的畫面。 */
const scene = launch(tapRejections(tapEvents(game, overlay.onEvent), overlay.onRejected), () => {
  if (!import.meta.env.DEV) return
  window.__ember = {
    snapshot: () => game.snapshot(),
    forceRandom: value => {
      forcedRandom = value
    },
    clientPointOf: tile => scene.clientPointOf(tile),
    clientPointOfGroundItem: id => scene.clientPointOfGroundItem(id),
    drawnMapId: () => scene.drawnMapId(),
    messages: () => scene.messages(),
    attackDistances: () => attackDistances,
    audio: () => scene.audioReport(),
    art: () => scene.artReport(),
    hud: () => scene.hudReport(),
    clientPointOfHotbarSlot: index => scene.clientPointOfHotbarSlot(index),
  }
})
