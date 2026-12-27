import { balanceTargets } from '../data/balance-targets'
import { trainingZones } from '../data/zones'
import { defineBossMetric } from './balance-boss-metric'
import { templeZoneCount } from './balance-suite'

/** 整程結束後才開始打首領，兩種終點的等級、裝備與亂數進度不同。 */
// 每個終點的首項測試會依序模擬全部種子。沿用每四顆一小時的執行預算，遊戲內時限由 defineBossMetric 控制。
const seeds = balanceTargets.bossEpic.seeds.all
for (const count of new Set([templeZoneCount, trainingZones.length])) defineBossMetric(count, seeds, seeds * 15 * 60_000)
