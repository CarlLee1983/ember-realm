import { expect, test } from '@playwright/test'
import { zoneFixture } from '../src/core/balance-fixture'
import { loadSave } from './support'

test('峽谷翼龍的範圍吐息只飛向預警中心，不對每個受擊者補射魔法彈', async ({ page }) => {
  const save = zoneFixture('warden', 'scorch-canyon')
  await loadSave(page, { ...save, player: { mapId: 'canyon', x: 21, y: 42 } })
  await page.evaluate(() => window.__ember!.forceRandom(0))
  // 在吐息結算幀讀取整段效果，排除其他怪物較早發射的彈體。
  const cast = await page.waitForFunction(() => {
    const effects = window.__ember!.art().battleFx.recent
    const start = effects.indexOf('rift-breath')
    return start >= 0 && effects.slice(start)
  }, undefined, { timeout: 15000 })
  expect(await cast.jsonValue()).not.toContain('illustrations/effects/bolt')
})
