import { balanceTargets } from '../data/balance-targets'
import { defineBossMetric } from './balance-boss-metric'

/** 指標二的前三區（整程窗口在 balance-chain-<職業>.slow.test.ts）；全量在 balance-boss-all.slow.test.ts。24 個種子由第一條測試依序跑完，高負載時實測 2.6 小時，逾時留到 4 小時。 */
defineBossMetric(3, balanceTargets.bossEpic.seeds.front, 4 * 3_600_000)
