import { defineCellSuite } from './balance-suite'

/** 每格 10 個種子的完整組加上界組，只在 `pnpm run test:balance-full` 跑。 */
defineCellSuite('flamespeaker', 'full')
