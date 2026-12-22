import { balanceTargets } from '../data/balance-targets'
import { trainingZones } from '../data/zones'
import { defineBossMetric } from './balance-boss-metric'
import { templeZoneCount } from './balance-suite'

/** 整程結束後才開始打首領，兩種終點的等級、裝備與亂數進度不同。 */
for (const count of new Set([templeZoneCount, trainingZones.length])) defineBossMetric(count, balanceTargets.bossEpic.seeds.all, 3_600_000)
