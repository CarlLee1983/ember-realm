import { expect, test, type Page } from '@playwright/test'
import { saveVersion, continentLayoutVersion } from '../src/core/save'
import { enterSelectedCharacter, emptyHotbar, snapshotOf, noGear, starterSkills, fieldEntrance } from './support'

const storageKey = 'ember-realm:adventure'

/** 站在野外入口、有 3 點未分配屬性點的 1 級守爐衛（升級給點要 30 級起，這裡直接用存檔造起始狀態）。 */
const savedWithPoints = (str: number, unspentPoints: number) => ({
  version: saveVersion,
  continentLayoutVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 1, highestLevel: 1, exp: 0, unspentPoints, essenceUsed: 0, hp: 110, mp: 34, attributes: { str, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'field', ...fieldEntrance },
  inventory: { gold: 0, pack: [], ...noGear },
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
})

async function startWith(page: Page, save: object) {
  await page.goto('/')
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify(save)] as const)
  await page.reload()
  await enterSelectedCharacter(page)
  await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
  await page.keyboard.press('KeyC')
  await page.getByRole('button', { name: '配點' }).click()
}

test('有未分配點數時：預覽加點後的衍生數值，確認才生效', async ({ page }) => {
  await startWith(page, savedWithPoints(14, 3))

  await expect(page.getByTestId('remaining')).toHaveText('3')
  await expect(page.getByTestId('stat-meleeDamage')).toHaveText('15')
  await page.getByRole('button', { name: '增加力量' }).click()
  await page.getByRole('button', { name: '增加力量' }).click()
  await expect(page.getByTestId('attribute-str')).toHaveText('16')
  await expect(page.getByTestId('stat-meleeDamage')).toHaveText('16')
  expect((await snapshotOf(page)).character).toMatchObject({ attributes: { str: 14 }, unspentPoints: 3 })

  await page.getByRole('button', { name: '確認分配' }).click()

  await expect(page.getByTestId('remaining')).toHaveText('1')
  await expect(page.getByTestId('attribute-str')).toHaveText('16')
  expect((await snapshotOf(page)).character).toMatchObject({ attributes: { str: 16 }, unspentPoints: 1, derived: { meleeDamage: 16 } })
})

test('屬性到硬上限 35 就不能再加，即使還有點數', async ({ page }) => {
  await startWith(page, savedWithPoints(34, 3))

  await page.getByRole('button', { name: '增加力量' }).click()

  await expect(page.getByTestId('attribute-str')).toHaveText('35')
  await expect(page.getByRole('button', { name: '增加力量' })).toBeDisabled()
  await expect(page.getByRole('button', { name: '增加敏捷' })).toBeEnabled()
})
