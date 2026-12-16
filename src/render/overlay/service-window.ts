import type { Command, Game, Snapshot } from '../../core/game'
import type { NpcSnapshot } from '../../core/npcs'
import { createLiveWindow } from './live-window'
import { rejectMessages } from './labels'

/** 商店、倉庫、對話框：由 npc-interacted 事件帶著 NPC id 打開。 */
export interface ServiceWindow {
  open(npcId: string): void
  close(): void
}

export interface ServiceView {
  /** 視窗內容的指紋；除了 NPC 與背包之外，這一層還要把指令的拒絕訊息算進去。 */
  key(snapshot: Snapshot, npc: NpcSnapshot, message: string): string
  build(snapshot: Snapshot, npc: NpcSnapshot, message: string, run: (command: Command) => void, close: () => void): HTMLElement
}

/**
 * 服務視窗的共同骨架：記住正在服務的 NPC，NPC 不在旁邊（走遠了）就自動關閉；
 * 指令被拒時把原因顯示在視窗裡。
 */
export function createServiceWindow(root: HTMLElement, game: Game, view: ServiceView): ServiceWindow {
  let npcId = ''
  let message = ''

  const current = () => {
    const snapshot = game.snapshot()
    const npc = snapshot.npcs.find(other => other.id === npcId)
    return npc?.inReach ? { snapshot, npc } : null
  }

  function run(command: Command) {
    const result = game.dispatch(command)
    message = result.ok ? '' : rejectMessages[result.reason]
  }

  const live = createLiveWindow(
    root,
    {
      key: () => {
        const now = current()
        return now && view.key(now.snapshot, now.npc, message)
      },
      build: close => {
        const now = current()
        if (!now) throw new Error('NPC 不在旁邊時不該重建視窗')
        return view.build(now.snapshot, now.npc, message, run, close)
      },
    },
    'left',
  )

  return {
    open(id) {
      npcId = id
      message = ''
      live.open()
    },
    close: live.close,
  }
}
