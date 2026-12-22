import { balanceTargets } from '../data/balance-targets'
import { defineBossMetric } from './balance-boss-metric'

/** 指標二的前三區（整程窗口在 balance-chain-<職業>.slow.test.ts）；全量在 balance-boss-all.slow.test.ts。 */
defineBossMetric(3, balanceTargets.bossEpic.seeds.front, 3_600_000)
