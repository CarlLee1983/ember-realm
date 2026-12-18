import { expect, test } from '@playwright/test'
import { saveVersion } from '../src/core/save'
import { emptyHotbar, loadSave, selectPackItem, snapshotOf, noGear, starterSkills } from './support'

/** 力 14、體 12 的守爐衛攜帶 596 個甲殼重 298，剛好達到停止自然回復的 50%。 */
const save = {
  version: saveVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 1, highestLevel: 1, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 50, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'town', x: 11, y: 9 },
  inventory: { gold: 0, pack: [{ itemId: 'ash-shell', quantity: 596 }], ...noGear },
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
  await loadSave(page, save)
})

test('負重達半：背包與角色視窗顯示比例與狀態，自然回復停止；丟棄後回到正常並恢復回復', async ({ page }) => {
  await page.keyboard.press('Tab')
  const inventory = page.getByRole('dialog', { name: '背包' })
  await expect(page.getByTestId('inventory-weight')).toHaveText('負重 298 / 596　50%　剩餘 298')
  await expect(page.getByTestId('inventory-load')).toHaveText('偏重 · 停止自然回復')

  await page.keyboard.press('KeyC')
  await expect(page.getByTestId('info-load')).toHaveText('298 / 596（50.0%） 偏重（停止自然回復）')
  await page.getByRole('button', { name: '戰鬥數值' }).click()
  await expect(page.getByTestId('current-stat-carryCapacity')).toHaveText('596')

  const before = (await snapshotOf(page)).timeMs
  await expect.poll(async () => (await snapshotOf(page)).timeMs, { timeout: 15_000 }).toBeGreaterThan(before + 6000)
  expect((await snapshotOf(page)).character?.hp).toBe(50)

  // 角色與背包同屬右槽，開背包就取代角色視窗。
  await page.keyboard.press('Tab')
  await selectPackItem(page, '灰燼甲殼')
  await inventory.getByRole('button', { name: '丟棄灰燼甲殼' }).click()
  await page.getByRole('button', { name: '確認丟棄' }).click()
  await expect(page.getByTestId('inventory-weight')).toHaveText('負重 297.5 / 596　49.9%　剩餘 298.5')
  await expect(page.getByTestId('inventory-load')).toHaveText('正常 · 達 50% 停止自然回復')
  await expect.poll(async () => (await snapshotOf(page)).character?.hp, { timeout: 15_000 }).toBeGreaterThan(50)
})
