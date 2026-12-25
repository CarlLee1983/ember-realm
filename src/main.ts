import './style.css'
import './persistence/validation'
import { adventureClasses as classes } from './adventure'
import { mountFieldGuides } from './field-guides'
import { playSession } from './play-session'
import { beginAdventure, mountRosterRecovery } from './persistence/progress-owner'
import { mountCharacterSelect } from './render/character-select'
import { enterWorld } from './render/enter-world'
import { prepareFrames } from './render/frame-preload'
import { createGame, type GameOptions, type Snapshot } from './core/game'
import type { Tile } from './core/map'
import { toLocal, toWorld, withOverland } from './core/overland'
import { mulberry32 } from './core/random'
import { enhancementData } from './data/enhancement'
import { equipmentSlots } from './data/equipment'
import { items as realItems } from './data/items'
import { huntKinds as monsterKinds, huntWorld as realWorld } from './data/hunts'
import { quests as realQuests } from './data/quests'
import { settlementRoles } from './data/settlement-roles'
import { skills } from './data/skills'
import { recordAttackDistances } from './dev-hooks'
import { devScenario } from './dev-scenarios'
import type { AudioReport } from './render/audio/sound-player'
import { tapEvents, tapRejections } from './render/event-tap'
import { weaponTypes } from './data/weapons'
import { createAutosave, type Autosave } from './persistence/autosave'
import { createSaveStore, type SaveStore } from './persistence/save-store'
import type { UnreadableSave } from './render/overlay/create-screen'
import { mountOverlay } from './render/overlay/overlay'
import { launch } from './render/phaser'
import type { ArtReport, HudReport, WorldScene } from './render/scene'

declare global {
  interface Window {
    /** 只在開發／測試模式存在，給 E2E 觀察核心狀態。 */
    __ember?: {
      snapshot(): Snapshot
      /** 整合測試使用物理座標，地圖上的格號保留區域座標。 */
      worldPoint(mapId:string, local:Tile): Tile
      localPoint(mapId:string, point:Tile): Tile
      land(): ReturnType<WorldScene['landReport']>
      /** 目前洞窟樓層某個世界座標範圍的地面，照畫面的鋪法現畫。 */
      groundCanvas: WorldScene['groundCanvas']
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
const { world, items, quests } = scenario ?? { world: withOverland(realWorld), items: realItems, quests: realQuests }

beginAdventure((storage, activate, fail) => {
  const gear = { items, slots: equipmentSlots, weaponTypes, enhancement: enhancementData, world }
  const store = createSaveStore(storage, classes, gear)
  const stored = store.load()
  if (stored.status === 'corrupt-roster') return mountRosterRecovery(store, stored.text)
  if (stored.status === 'found') {
    // 選角期間只持有分頁鎖。選定後才建立核心、啟用自動存檔與啟動場景。
    mountCharacterSelect(store.roster(), index => {
      try {
        const save = store.choose(index)
        startGame(store, activate, { save, sharedStorage: index === null ? stored.save.storage : undefined })
      } catch (error) {
        fail(error)
      }
    })
    return
  }
  const unreadable = stored.status === 'rejected'
    ? { reason: stored.reason, detail: stored.detail, backup: store.backUpRaw(stored.reason) }
    : undefined
  startGame(store, activate, {}, unreadable)
})

function startGame(
  store: SaveStore, activate: (autosave: Autosave) => void,
  progress: Pick<GameOptions, 'save' | 'sharedStorage'>, unreadable?: UnreadableSave,
) {
  const core = createGame({
    world,
    random: injectableRandom(mulberry32(Date.now())),
    monsterKinds,
    items,
    skills,
    classes,
    autoCollectLoot: true,
    hitReactions: true,
    idlePatrol: !scenario,
    weaponTypes,
    equipmentSlots,
    enhancement: enhancementData,
    quests,
    settlementRoles: scenario ? [] : settlementRoles,
    ...progress,
  })
  const autosave = createAutosave(core, store)
  activate(autosave)
  const attackDistances: number[] = []
  const game = playSession(import.meta.env.DEV ? recordAttackDistances(autosave.game, attackDistances) : autosave.game)
  const overlay = mountOverlay(game, store, unreadable)
  const loading = enterWorld(overlay.creation)
  mountFieldGuides(game)

  // 只先解碼入場附近的完整動作。換區和走路時再沿著視野預取。
  const frames = prepareFrames(core.snapshot())
  const scene = launch(tapRejections(tapEvents(game, overlay.onEvent), overlay.onRejected), () => {
    void frames.then(() => {
      loading.ready()
      if (!import.meta.env.DEV) return
      window.__ember = {
        snapshot: () => game.snapshot(),
        worldPoint: (mapId, local) => toWorld(world, mapId, local),
        localPoint: (mapId, point) => toLocal(world, mapId, point),
        land: () => scene.landReport(),
        groundCanvas: view => scene.groundCanvas(view),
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
    }, () => loading.update(null))
  }, loading.update)
}
