import { expect, test } from '@playwright/test'
import { saveVersion } from '../src/core/save'
import { emptyHotbar, openGame, snapshotOf, noGear, starterSkills } from './support'

const storageKey = 'ember-realm:save'

/** 力 14 的劍士負重上限 90；背包放 50 個灰燼甲殼（重 50）= 55.6%，超過 45%。 */
const save = {
  version: saveVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 1, highestLevel: 1, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 50, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'town', x: 11, y: 9 },
  inventory: { gold: 0, pack: [{ itemId: 'ash-shell', quantity: 50 }], ...noGear },
  storage: [],
  learnedSkills: starterSkills,
  hotbar: emptyHotbar,
  companions: [],
  form: null,
  groundItems: [],
  visitedSettlements: ['ember-hearth'],
  bossRespawns: {},
  quests: {},
  casualMode: false,
  muted: false,
  rates: { exp: 1, gold: 1, drop: 1 },
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify(save)] as const)
  await page.reload()
  await openGame(page)
})

test('負重過半：背包與角色視窗顯示比例與狀態，自然回復停止；丟棄後回到正常並恢復回復', async ({ page }) => {
  await page.keyboard.press('KeyI')
  const inventory = page.getByRole('dialog', { name: '背包' })
  await expect(page.getByTestId('inventory-weight')).toHaveText('50 / 90（55.6%）')
  await expect(page.getByTestId('inventory-load')).toHaveText('偏重（停止自然回復）')

  await page.keyboard.press('KeyC')
  await expect(page.getByTestId('info-load')).toHaveText('50 / 90（55.6%） 偏重（停止自然回復）')
  await expect(page.getByTestId('stat-carryCapacity')).toHaveText('90')

  const before = (await snapshotOf(page)).timeMs
  await expect.poll(async () => (await snapshotOf(page)).timeMs, { timeout: 15_000 }).toBeGreaterThan(before + 6000)
  expect((await snapshotOf(page)).character?.hp).toBe(50)

  // 角色與背包同屬右槽，開背包就取代角色視窗。
  await page.keyboard.press('KeyI')
  for (let i = 0; i < 10; i++) await inventory.getByRole('button', { name: '丟棄灰燼甲殼' }).click()
  await expect(page.getByTestId('inventory-weight')).toHaveText('40 / 90（44.4%）')
  await expect(page.getByTestId('inventory-load')).toHaveText('正常')
  await expect.poll(async () => (await snapshotOf(page)).character?.hp, { timeout: 15_000 }).toBeGreaterThan(50)
})
