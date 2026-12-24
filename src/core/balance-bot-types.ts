import type { TimeUse } from './balance-bot-time'
import type { GameEvent } from './events'
import type { Snapshot } from './game'
import type { Rates } from './rates'
import type { SaveData } from './save'
import type { World } from './world'

/** 量到一項指標當下的耗時（遊戲毫秒），以及其中從據點走回獵場的部分。 */
export interface Milestone {
  readonly ms: number
  readonly huntWalkMs: number
}

/** 一個練功區的紀錄（遊戲毫秒，起點是第一次打這一區的怪）；null 表示到時限還沒完成或沒進過這一區。 */
export interface ZoneTimes {
  readonly zone: string
  /** 升到這一區上界等級。 */
  readonly levelSegment: Milestone | null
  /** 必要欄位都穿上這一區的目標裝備。 */
  readonly targetGear: Milestone | null
  /** 在這一區的時間分配，跑多久記多久（不只到量完指標為止）。 */
  readonly timeUseMs: Readonly<Record<TimeUse, number>>
  /** 進這一區時的等級、結束（或到時限）時的等級。 */
  readonly enteredLevel: number | null
  readonly leftLevel: number | null
  /** 各必要欄位穿上這一區目標裝備的時間點（欄位 id 為鍵，起點同上）；沒穿上的欄位不列。 */
  readonly gearSlotMs: Readonly<Record<string, number>>
  /** 在這一區的死亡次數與回據點（進據點地圖，含傳送）次數。 */
  readonly deaths: number
  readonly townTrips: number
}

/** 指標二：一個練功區的首領挑戰（遊戲毫秒，起點是到達首領所在地圖）；epicMs 為 null 表示到時限還沒掉出史詩。 */
export interface BossTimes {
  readonly zone: string
  readonly epicMs: number | null
  readonly kills: number
  readonly deaths: number
}

/** 到時限時機器人還停著：這張地圖上練功區的怪沒有一種打得動，背包裡也沒有卷軸可以強化武器。 */
export interface BotStall {
  readonly mapId: string
  /** 手上武器的名稱與強化階。 */
  readonly weapon: string
  /** 策略用來估「打得動」的輸出，未扣怪物防禦。 */
  readonly damage: number
  /** 從什麼時候開始停住（遊戲毫秒）。 */
  readonly sinceMs: number
}

export interface BotRun {
  /** 沒有停住為 null。 */
  readonly stalled: BotStall | null
  /** 到達各等級的遊戲毫秒；索引是等級，1 級為 0。 */
  readonly reachedMs: readonly number[]
  readonly zones: readonly ZoneTimes[]
  /** 沒有給 bosses 時為空。 */
  readonly bosses: readonly BossTimes[]
  readonly kills: number
  /** 主流程（量兩項時間）裡的死亡次數；首領挑戰裡的死亡在 bosses。 */
  readonly deaths: number
  /** 主流程各練功區裡的死亡次數（區 id 為鍵）。 */
  readonly deathsByZone: Readonly<Record<string, number>>
  /** 回祭司復原經驗的次數與花掉的金幣。 */
  readonly restoredCount: number
  readonly recoverySpent: number
  /** 各練功區在區內打怪賺到的金幣（撿金幣加賣東西）與待在這一區的遊戲毫秒，用來算每分鐘收入。 */
  readonly zoneIncome: Readonly<Record<string, { readonly gold: number; readonly ms: number }>>
  /** 練到各等級當下的聲望；索引是等級。 */
  readonly reputationAtLevel: readonly number[]
  readonly townTrips: number
  /** 第一次走進各據點地圖的遊戲毫秒（地圖 id 為鍵；起點據點為 0）：限時傳送道具期限內要走到第二據點的回歸測試用。 */
  readonly settlementArrivalMs: Readonly<Record<string, number>>
  readonly potionsUsed: number
  /** 強化嘗試成功與毀損的次數（機器人只在安全線以內用普通卷軸強化，毀損不會發生）。 */
  readonly enhanced: number
  readonly destroyed: number
  readonly killsByKind: Readonly<Record<string, number>>
  /** 各技能 id 出手成功的次數（職業策略的出手優先序有沒有真的派上用場）。 */
  readonly skillsUsed: Readonly<Record<string, number>>
  /** 雇用傭兵的紀錄：條目 id、付的金幣、時間點。 */
  readonly hires: readonly { readonly entryId: string; readonly gold: number; readonly atMs: number }[]
  /** 傳送的次數與傳送師收的金幣（來源是限時傳送道具的不收費）。 */
  readonly teleports: { readonly charm: number; readonly teleporter: number; readonly gold: number }
  /** 回報完成的等級任務與時間點。 */
  readonly questsDone: readonly { readonly questId: string; readonly atMs: number }[]
  /** 用掉的變身卷軸張數（上界組）。 */
  readonly scrollsUsed: number
}

/** 格子模式（進場夾具、釘住練功區）的設定，見 src/core/balance-fixture.ts。 */
export interface BotCell {
  /** 釘住的練功區 id：機器人從這一區的夾具存檔起跑，固定在這一區練，只在補給時回據點。 */
  readonly zone: string
  /** 上界組：夾具多帶同階變身卷軸，機器人持續雇用傭兵並用卷軸。 */
  readonly assist?: true
  /** 下界策略（balanceLowerBounds）：不雇傭兵、只靠起手技能與燈靈。 */
  readonly lowerBound?: true
  /** 改用這份存檔起跑（測試要改夾具的金幣等狀態時用）；沒給就用該區的進場夾具。 */
  readonly save?: SaveData
  /** 改用這個世界（測試要固定地形時用）；沒給就用正式世界。 */
  readonly world?: World
}

export interface BotOptions {
  /** 依序觀察每個決策步的核心事件，快照為該步結束時的狀態。 */
  readonly onEvent?: (event: GameEvent, snap: Snapshot) => void
  /** 典型玩家的職業 id；策略取自 balanceStrategies。 */
  readonly classId: string
  readonly rates: Rates
  readonly seed: number
  /** 超過這個遊戲時間還沒量完就放棄。 */
  readonly limitMs: number
  /** 給了就練到這個等級為止（職業「能跑」的檢查）；沒給就量完每一區的兩項時間。 */
  readonly untilLevel?: number
  /** 量完兩項時間後，再逐區挑戰首領量指標二。 */
  readonly bosses?: true
  /** 只量練功區表的前幾區（兩項時間與首領都只算這幾區，後面的區不練）：首領史詩的指標跑八區太慢，前三區另成一支。 */
  readonly zoneLimit?: number
  /** 格子模式：從這一區的夾具存檔起跑、釘在這一區；不能和 bosses 同時用。 */
  readonly cell?: BotCell
  /** 主流程的死亡次數到這個數就放棄（打不過就不必模擬到時限）；沒給就不限。 */
  readonly maxDeaths?: number
}
