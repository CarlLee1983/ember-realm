import { expect, test } from '@playwright/test'
import { saveVersion } from '../src/core/save'
import { emptyHotbar, noGear, openGame, snapshotOf, starterSkills } from './support'

const storageKey = 'ember-realm:save'

/** 飽食度只剩 100（10%，低於 15% 門檻）、HP 50 的 1 級守爐衛，背包有 2 份爐邊麵餅。 */
const save = {
  version: saveVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 1, highestLevel: 1, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 50, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 100, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'field', x: 11, y: 1 },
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

const hudOf = (page: import('@playwright/test').Page) => page.evaluate(() => window.__ember!.hud())

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify(save)] as const)
  await page.reload()
  await openGame(page)
})

test('餓了：底部面板與角色視窗顯示飽食度並用警示色，自然回復停止；吃了麵餅後恢復', async ({ page }) => {
  await expect.poll(async () => (await hudOf(page)).satiety).toEqual({ text: '飽食 10%', color: '#f5d76e' })
  await page.keyboard.press('KeyC')
  await expect(page.getByTestId('info-satiety')).toHaveText('10%')

  const before = (await snapshotOf(page)).timeMs
  await expect.poll(async () => (await snapshotOf(page)).timeMs, { timeout: 15_000 }).toBeGreaterThan(before + 6000)
  expect((await snapshotOf(page)).character?.hp).toBe(50)

  await page.keyboard.press('KeyC')
  await page.keyboard.press('KeyI')
  await page.getByRole('dialog', { name: '背包' }).getByRole('button', { name: '使用爐邊麵餅' }).click()

  await expect.poll(async () => (await hudOf(page)).satiety.text).toMatch(/^飽食 (39|40)%$/)
  expect((await hudOf(page)).satiety.color).toBe('#e8dcc0')
  await expect.poll(async () => (await snapshotOf(page)).character?.hp, { timeout: 15_000 }).toBeGreaterThan(50)
})

test('負重階：底部面板負重文字隨階數變色（正常、偏重、超重、滿載）', async ({ page }) => {
  for (const [shells, color] of [[10, '#e8dcc0'], [50, '#f5d76e'], [80, '#ff7a6b'], [90, '#ff7a6b']] as const) {
    const loaded = { ...save, inventory: { ...save.inventory, pack: [{ itemId: 'ash-shell', quantity: shells }] } }
    await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify(loaded)] as const)
    await page.reload()
    await openGame(page)
    await expect.poll(async () => (await hudOf(page)).load).toEqual({ text: `負重 ${shells} / 90（${((shells / 90) * 100).toFixed(1)}%）`, color })
  }
})
