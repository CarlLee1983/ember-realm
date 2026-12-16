import { defineBossMetric } from './balance-boss-metric'

/** 指標二的前三區（整程窗口在 balance-chain.slow.test.ts）；八區全量在 balance-boss-all.slow.test.ts。 */
defineBossMetric(3, 600_000)
