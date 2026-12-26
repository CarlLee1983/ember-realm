import type { DeathGrade } from '../data/death'
import type { TargetShape } from '../data/skills'
import type { ReputationTier } from '../data/reputation'
import type { ItemRef } from './items'
import type { LoadBand } from './encumbrance'
import type { Loot } from './loot'
import type { NpcRole, Tile } from './map'
import type { StatusKind } from './status'
import type { SkillRejection } from './skills'

/** 事件裡指稱戰鬥雙方的方式。 */
export type Actor = { readonly kind: 'player' } | { readonly kind: 'monster'; readonly id: number } | { readonly kind: 'companion'; readonly id: number }

export type TransactionAction = 'craft' | 'buy' | 'sell' | 'deposit' | 'withdraw'

/** 傳送的來源：站在傳送師旁付費，或用限時傳送道具（免費、不必靠近傳送師）。 */
export type TeleportSource = 'teleporter' | 'charm'

/** 屬性點的來源；升級給點另有 level-up 事件的 pointsGained。 */
export type PointsSource = 'essence'

/** 強化的對象在哪裡：背包裡的某個實例，或身上的某個欄位格（index 是戒指的第幾格，其他欄位為 0）。 */
export type EnhancePlace = { readonly kind: 'pack' } | { readonly kind: 'slot'; readonly slot: string; readonly index: number }

/** 自動追擊被中斷的原因：普攻的出手檢查，或走到射程後技能施放被拒（見 SkillRejection）；out-of-range 是要走到的出手位置走不到（隔著走不過去的地形）。 */
export type AttackStopReason = SkillRejection

/** 這四種成功事件的 at 都記錄抵達時的世界格。事後移動不會改變它。 */
export function isTravel(event: GameEvent): event is Extract<GameEvent, { type: 'returned-to-settlement' | 'returned-to-hunt' | 'teleported' | 'boarded-boat' }> {
  return event.type === 'returned-to-settlement' || event.type === 'returned-to-hunt' || event.type === 'teleported' || event.type === 'boarded-boat'
}

/**
 * 自上次讀取後發生的事；miss 時 damage 為 0。ranged 只在遠程出手（遠程武器或怪物的遠程普攻）時帶（true）、
 * magic 只在魔法傷害（玩家的攻擊法術、怪物的法術）時帶（true），畫面據此畫飛行動畫。玩家物理技能的每一擊都帶 skillId，普通攻擊不帶。
 * lineHit 是結算時所在的吐息格序（從 1 起）和實際火道長度，不能用之後移動的位置反推。
 */
export type GameEvent =
  | { readonly type: 'attack'; readonly attacker: Actor; readonly target: Actor; readonly hit: boolean; readonly damage: number; readonly ranged?: true; readonly magic?: true; readonly skillId?: string; readonly lineHit?: { readonly step: number; readonly length: number } }
  /** 玩家的自動追擊中斷了，目標已清掉；訊息欄據此提示原因。 */
  | { readonly type: 'attack-stopped'; readonly reason: AttackStopReason }
  /** 出手扣了彈藥（命中與否都扣）；remaining 是彈藥欄剩下的支數。 */
  | (ItemRef & { readonly type: 'ammo-spent'; readonly remaining: number })
  /** 這次出手讓彈藥降到低於門檻（ammoRules.lowThreshold）；只在剛跨過門檻的那一次發出。 */
  | (ItemRef & { readonly type: 'ammo-low'; readonly remaining: number })
  | { readonly type: 'killed'; readonly monsterId: number }
  | { readonly type: 'exp-gained'; readonly amount: number }
  /** pointsGained：這次升級實際得到的屬性點；降級後重新升回到過的等級為 0。 */
  | { readonly type: 'level-up'; readonly newLevel: number; readonly pointsGained: number }
  | { readonly type: 'level-cap-reached' }
  /**
   * 玩家死亡與損失內容；mapId、tile 是死亡的地點，之後玩家已在城鎮重生。
   * dropped 是掉落的那件裝備，沒掉為 null；它躺在 mapId 的 tile 上。
   */
  | {
      readonly type: 'player-died'
      readonly expLost: number
      readonly satietyLost: number
      readonly levelBefore: number
      readonly levelAfter: number
      readonly dropped: ItemRef | null
      /** 死亡地點的分級（安全區矩形內一律安全）。 */
      readonly grade: DeathGrade
      /** 這次死亡留下的復原紀錄編號；沒有損失經驗（安全區、豁免等）時為 null。 */
      readonly recordId: number | null
      readonly mapId: string
      readonly tile: Tile
    }
  /** 祭司把一筆紀錄的經驗加回來：exp 是復原的量、gold 是花費；levelBefore／levelAfter 是復原前後的等級（升級另有 level-up）。 */
  | { readonly type: 'experience-restored'; readonly recordId: number; readonly exp: number; readonly gold: number; readonly levelBefore: number; readonly levelAfter: number }
  /** 一筆復原紀錄過期消失了。 */
  | { readonly type: 'recovery-expired'; readonly recordId: number }
  /** 聲望變了（數值確實改變才發）：delta 是實際變化量，value 是新數值，tier 是新級，tierChanged 表示跨級。 */
  /** 贖罪成交：gold 是花費、delta 是實際補上的聲望（可能少於步長）、value／tier 是補完後的聲望與級。 */
  | { readonly type: 'atoned'; readonly gold: number; readonly delta: number; readonly value: number; readonly tier: ReputationTier }
  | { readonly type: 'reputation-changed'; readonly delta: number; readonly value: number; readonly tier: ReputationTier; readonly tierChanged: boolean }
  /** 怪物死亡後掉在地上的東西；x、y 是掉落的格子。 */
  | { readonly type: 'loot-bagged'; readonly loot: Loot; readonly x: number; readonly y: number }
  | { readonly type: 'loot-dropped'; readonly reason?: 'overweight' | 'gold-cap'; readonly groundItemId: number; readonly loot: Loot; readonly x: number; readonly y: number }
  | { readonly type: 'picked-up'; readonly groundItemId: number; readonly loot: Loot }
  /** 撿起後會超過負重上限；東西留在地上。 */
  | { readonly type: 'pickup-refused'; readonly groundItemId: number; readonly loot: Loot; readonly reason: 'overweight' | 'gold-cap' }
  /** 飽食度往下越過門檻（一次）；上升越過與載入時已在門檻下都不發。 */
  | { readonly type: 'satiety-low'; readonly satiety: number }
  /** 負重換了一檔；from 是原來的階，load 是換過去的新階。 */
  | { readonly type: 'encumbrance-changed'; readonly from: LoadBand; readonly load: LoadBand }
  /** 地上的東西停留時間到了，消失。 */
  | { readonly type: 'item-expired'; readonly groundItemId: number; readonly loot: Loot }
  /** 玩家自己丟到腳下的東西，groundItemId 是它在地上的編號。 */
  | { readonly type: 'dropped'; readonly groundItemId: number; readonly loot: Loot }
  /** 穿上或卸下：slot 是欄位 id，index 是戒指的第幾格（其他欄位為 0），quantity 是彈藥欄移動的支數（其他為 1）。 */
  | (ItemRef & { readonly type: 'equipped'; readonly slot: string; readonly index: number; readonly quantity: number })
  | (ItemRef & { readonly type: 'unequipped'; readonly slot: string; readonly index: number; readonly quantity: number })
  /**
   * 強化一次的結果：item 是被強化的實例（enhancement 為強化前的階）、after 是強化後的階（毀損為 null）、scroll 是用掉的卷軸、
   * blaze 是否熾燃卷軸、place 是實例原本在哪裡；之後一定接 save-due。
   */
  | { readonly type: 'enhanced'; readonly item: ItemRef; readonly after: number | null; readonly scroll: ItemRef; readonly blaze: boolean; readonly result: 'success' | 'destroyed'; readonly place: EnhancePlace }
  /** 走到 NPC 旁邊了；畫面依 role 打開商店、倉庫或對話框。 */
  | { readonly type: 'npc-interacted'; readonly npcId: string; readonly role: NpcRole }
  /** 製作、買賣與倉庫存取成交；gold 是工錢、成交金額或手續費。 */
  | (ItemRef & { readonly type: 'transaction'; readonly action: TransactionAction; readonly quantity: number; readonly gold: number })
  /** 使用了技能（扣了 MP、進入冷卻）；monsterId 只記錄指定施法的目標，命中與效果另有事件。 */
  | { readonly type: 'skill-used'; readonly skillId: string; readonly name: string; readonly monsterId?: number }
  /** 治療與回魔技能實際回復的量（補到上限為止）。 */
  | { readonly type: 'recovered'; readonly hp: number; readonly mp: number }
  /** 位移技能衝刺到了另一格；原地不動（第一步就被擋住）時不發。 */
  | { readonly type: 'dashed'; readonly from: Tile; readonly to: Tile }
  /**
   * 怪物開始前搖（只有帶 castMs 的技能才有）：shape 是技能的目標形狀、center 是範圍的中心格（以目標為中心的圓與單體是開始時鎖定的目標所在格，自身圓與直線是怪物所在格）、
   * tiles 是會被波及的格子（不含安全區），畫面據此標預警；castMs 之後結算（見 monster-spell），走出格子就躲得掉。
   */
  | { readonly type: 'monster-spell-started'; readonly monsterId: number; readonly name: string; readonly castMs: number; readonly shape: TargetShape; readonly center: Tile; readonly tiles: readonly Tile[] }
  /**
   * 怪物的法術或技能結算了（單一事件，範圍技能的多個目標都在 targets；傷害另有 attack、狀態另有 status-applied 事件）：name 是技能名稱、
   * center 是範圍的中心格、targets 是實際受影響的目標（物理沒打中、狀態沒中的不列）與各自的傷害（狀態技能為 0）；沒有人被波及時 targets 為空。直線吐息的 tiles 保留預警時鎖定的格子，落空也有。
   */
  | { readonly type: 'monster-spell'; readonly monsterId: number; readonly name: string; readonly center: Tile; readonly tiles?: readonly Tile[]; readonly targets: readonly { readonly target: Actor; readonly damage: number }[] }
  | { readonly type: 'buff-started'; readonly skillId: string; readonly name: string; readonly durationMs: number }
  | { readonly type: 'buff-ended'; readonly skillId: string; readonly name: string }
  /** 用技能書學會了一個技能（技能書同時以 item-used 回報消耗）。 */
  | { readonly type: 'skill-learned'; readonly skillId: string; readonly name: string }
  /** 用掉一個消耗品；hp、mp 是實際回復的量（補到上限為止），沒有回復效果的為 0。 */
  | (ItemRef & { readonly type: 'item-used'; readonly hp: number; readonly mp: number; readonly satiety: number })
  /** 用道具得到未分配的屬性點（餘燼精華）；points 是這次得到的點數。 */
  | { readonly type: 'points-gained'; readonly source: PointsSource; readonly points: number }
  /** 玩家被傳回所在練功區綁定的據點（回城卷軸）。 */
  | { readonly type: 'returned-to-settlement'; readonly at: Tile; readonly source?: 'hearth-ring' }
  | { readonly type: 'returned-to-hunt'; readonly at: Tile; readonly mapId: string; readonly name: string; readonly x: number; readonly y: number }
  /** 傳送成交（之後一定接 save-due）：fromMapId 是出發的地圖，settlementId 與 name 是目的據點，gold 是傳送費（道具來源為 0）。 */
  | { readonly type: 'teleported'; readonly at: Tile; readonly fromMapId: string; readonly settlementId: string; readonly name: string; readonly gold: number; readonly source: TeleportSource }
  /** 用了限時傳送道具：畫面據此開傳送清單視窗（道具不消耗、狀態不變）。 */
  | { readonly type: 'teleport-list-opened' }
  /** 搭船成交（之後一定接 save-due）：fromMapId 是出發的地圖，mapId 與 name 是對岸地圖，gold 是船票價格。 */
  | { readonly type: 'boarded-boat'; readonly at: Tile; readonly fromMapId: string; readonly mapId: string; readonly name: string; readonly gold: number }
  /** 背包裡的限時道具到期消失（之後一定接 save-due）。 */
  | (ItemRef & { readonly type: 'timed-item-expired' })
  /** 第一次走進一個據點（新遊戲的第一個據點不發）；之後一定接 save-due。 */
  | { readonly type: 'settlement-discovered'; readonly settlementId: string; readonly name: string }
  /** 第一次看到某張地圖的下樓口／上樓口（之後一定接 save-due）：mapId 是樓口所在的地圖，to 與 name 是它通往的地圖，direction 有值時標明上下方向。 */
  | { readonly type: 'stairs-found'; readonly mapId: string; readonly to: string; readonly name: string; readonly direction?: 'up' | 'down' }
  /** 改版換了地城格局、這個角色被搬到本層入口；建立遊戲時就在事件流裡，只會有一次（見存檔的 `layoutMoveNotice`）。 */
  | { readonly type: 'dungeon-layout-moved' }
  /** 改版重畫了野外、這個角色被搬到本區入口；發出方式與 `dungeon-layout-moved` 相同（見存檔的 `continentMoveNotice`）。 */
  | { readonly type: 'continent-layout-moved' }
  /** 進入一個練功區：換地圖進來，或在共用地圖上跨過區域邊界；from、to 是等級段。 */
  | { readonly type: 'zone-entered'; readonly zoneId: string; readonly name: string; readonly from: number; readonly to: number }
  /** 玩家走上場景切換點或被傳回城鎮，換到另一張地圖；name 是新地圖的名稱。 */
  | { readonly type: 'map-changed'; readonly mapId: string; readonly name: string }
  /** 接取了等級任務（之後一定接 save-due）。 */
  | { readonly type: 'quest-accepted'; readonly questId: string; readonly name: string }
  /** 等級任務的進度改變（之後一定接 save-due）：current 是目前數量（最多到 required）、done 表示目標達成可以回報。 */
  | { readonly type: 'quest-progress'; readonly questId: string; readonly name: string; readonly current: number; readonly required: number; readonly done: boolean }
  /** 回報完成了等級任務（之後一定接 save-due）：rewards 是領到的獎勵道具（裝備是強化階 0 的實例）與數量。 */
  | { readonly type: 'quest-completed'; readonly questId: string; readonly name: string; readonly rewards: readonly (ItemRef & { readonly quantity: number })[] }
  /** 放棄了進行中的等級任務，進度與任務道具已清掉（之後一定接 save-due）。 */
  | { readonly type: 'quest-abandoned'; readonly questId: string; readonly name: string }
  /** 首領被擊殺（接在 killed 之後，再接 save-due：重生計時要撐過重新載入）；kind 是種類 id，spawnId 是首領生成點 id，respawnMs 是多久後再現（不隨倍率縮放）。 */
  | { readonly type: 'boss-killed'; readonly monsterId: number; readonly kind: string; readonly spawnId: string; readonly respawnMs: number }
  /** 被擊殺的怪物重生了（首領計時到期在場時也是）；monsterId 與它被擊殺前相同。 */
  | { readonly type: 'monster-respawned'; readonly monsterId: number }
  /** 同伴出現在 (x, y)：召喚或雇用成功後找到空格時、換地圖後補位時（待生成的同伴現身）才發。 */
  | { readonly type: 'companion-spawned'; readonly companionId: number; readonly kind: string; readonly name: string; readonly x: number; readonly y: number }
  /** 雇用成交（接著是 companion-spawned 與 save-due；續約沒有生成）：gold 是實際付的價錢（含聲望調整），renewed 表示續約。 */
  | { readonly type: 'hired'; readonly entryId: string; readonly kind: string; readonly name: string; readonly gold: number; readonly renewed: boolean }
  /** 同伴 HP 歸零被移除（不掉寶、不給經驗）。 */
  | { readonly type: 'companion-died'; readonly companionId: number; readonly kind: string; readonly name: string }
  /** 同伴被解散：reason 是玩家下指令（command）或玩家死亡（owner-died，只有種類資料設定為死亡解散的）。 */
  | { readonly type: 'companion-dismissed'; readonly companionId: number; readonly kind: string; readonly name: string; readonly reason: 'command' | 'owner-died' }
  /** 同伴的時限到了被移除。 */
  | { readonly type: 'companion-expired'; readonly companionId: number; readonly kind: string; readonly name: string }
  /** 目標身上掛上了狀態（已有同種狀態時是刷新）；被控制保護擋下或抵抗成功時不發。durationMs 是這次的持續時間。 */
  | { readonly type: 'status-applied'; readonly target: Actor; readonly status: StatusKind; readonly durationMs: number }
  /** 目標身上的狀態結束了：時間到、護盾吸收完，或睡眠被傷害叫醒。 */
  | { readonly type: 'status-ended'; readonly target: Actor; readonly status: StatusKind }
  /** 形態變了（進入、取代、解除；之後一定接 save-due）：formId 是目前的形態 id、name 是它的名稱，解除時兩者都是 null。畫面據此換外觀。 */
  | { readonly type: 'form-changed'; readonly formId: string | null; readonly name: string | null }
  /** 玩家的護盾吸收了一次攻擊的一部分或全部傷害；remaining 是護盾還剩多少。 */
  | { readonly type: 'shield-absorbed'; readonly amount: number; readonly remaining: number }
  /** 玩家迴避了近戰攻擊並對那隻怪物還擊；damage 是反擊造成的傷害（怪物被打死時另有 killed）。 */
  | { readonly type: 'counter-struck'; readonly monsterId: number; readonly damage: number }
  /** 該存檔了（升級、交易、回城、傳送、道具到期、任務變化、死亡、使用餘燼精華、學會技能、重置屬性、強化、切換休閒模式、調整倍率、切換靜音、形態變更）；外層收到就寫入存檔。 */
  | { readonly type: 'save-due' }

/** 事件發出時就整個凍結，外部拿到後改不到核心。 */
export function freezeDeep<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const child of Object.values(value)) freezeDeep(child)
    Object.freeze(value)
  }
  return value
}
