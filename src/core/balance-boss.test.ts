import { defineBossMetric } from './balance-boss-metric'

/** 指標二的前三區（跟 balance.test.ts 平行跑）；八區全量在 balance-boss-all.slow.test.ts。 */
defineBossMetric(3, 600_000)
