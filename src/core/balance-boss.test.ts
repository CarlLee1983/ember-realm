import { defineBossMetric } from './balance-boss-metric'

/** 指標二的前三區（整程窗口在 balance-chain-<職業>.slow.test.ts）；八區全量在 balance-boss-all.slow.test.ts。單獨跑約 3 到 4 分鐘，與六個格子檔一起跑時搶 CPU 會拖到十幾二十分鐘，所以逾時放寬到 30 分鐘。 */
defineBossMetric(3, 1_800_000)
