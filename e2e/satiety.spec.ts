import { expect, test } from '@playwright/test'
import { saveVersion, continentLayoutVersion } from '../src/core/save'
import { emptyHotbar, noGear, loadSave, selectPackItem, snapshotOf, starterSkills, fieldEntrance } from './support'

/** 飽食度只剩 100（10%，低於 15% 門檻）、HP 50 的 1 級守爐衛，背包有 2 份爐邊麵餅。 */
const save = {
  version: saveVersion,
  continentLayoutVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 1, highestLevel: 1, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 50, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 100, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'field', ...fieldEntrance },
  inventory: { gold: 0, pack: [{ itemId: 'hearth-cake', quantity: 2 }], ...noGear },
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

test('餓了：底部面板與角色視窗顯示飽食度並用警示色，自然回復停止；吃了麵餅後恢復', async ({ page }) => {
  await loadSave(page, save)
  const food = page.getByRole('region', { name: '冒險狀態' }).getByText(/^飽食 /)
  await expect(food).toHaveText('飽食 10%')
  await expect(food).toHaveAttribute('title', /100 \/ 1000.*死亡.*100 點.*低於 15%/)
  await expect(food).toHaveCSS('color', 'rgb(255, 155, 130)')
  await page.keyboard.press('KeyC')
  await expect(page.getByTestId('info-satiety')).toHaveText('10%')
  await expect(page.getByTestId('info-satiety')).toHaveAttribute('title', /死亡.*100 點/)

  const before = (await snapshotOf(page)).timeMs
  await expect.poll(async () => (await snapshotOf(page)).timeMs, { timeout: 15_000 }).toBeGreaterThan(before + 6000)
  expect((await snapshotOf(page)).character?.hp).toBe(50)
  expect((await snapshotOf(page)).character?.satiety).toBe(100)

  await page.keyboard.press('KeyC')
  await page.keyboard.press('Tab')
  await selectPackItem(page, '爐邊麵餅')
  await page.getByRole('dialog', { name: '背包' }).getByRole('button', { name: '使用爐邊麵餅' }).click()

  await expect(food).toHaveText('飽食 40%')
  await expect(food).toHaveCSS('color', 'rgb(209, 191, 162)')
  await expect.poll(async () => (await snapshotOf(page)).character?.hp, { timeout: 15_000 }).toBeGreaterThan(50)
})

test('負重階：底部面板負重文字隨階數變色（正常、偏重、超重、滿載）', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 810 })
  const weight = page.getByTestId('hud-weight')
  for (const [loadWeight, text, spare, color] of [
    [10, '負重 1.7%', '剩 586', 'rgb(169, 228, 191)'],
    [298, '偏重 50%', '剩 298', 'rgb(255, 206, 119)'],
    [495, '超重 83.1%', '剩 101', 'rgb(255, 173, 129)'],
    [596, '滿載 100%', '剩 0', 'rgb(255, 145, 139)'],
  ] as const) {
    const loaded = { ...save, inventory: { ...save.inventory, pack: [{ itemId: 'ash-shell', quantity: loadWeight * 2 }] } }
    await loadSave(page, loaded)
    await expect(weight).toHaveText(text)
    await expect(page.locator('.purse-line').getByText(spare, { exact: true })).toBeInViewport({ ratio: 0.99 })
    await expect(weight).toHaveCSS('color', color)
  }
})
