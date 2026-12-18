import { defineBossMetric } from './balance-boss-metric'

/** 指標二的八區全量，只在 `pnpm run test:slow` 跑（vite.config.ts 把 *.slow.test.ts 排除在 pnpm test 之外），約 10 到 15 分鐘。 */
defineBossMetric(8, 3_600_000)
