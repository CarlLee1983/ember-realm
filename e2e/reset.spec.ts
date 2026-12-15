import { expect, test } from '@playwright/test'
import { emptyHotbar, openGame, snapshotOf } from './support'

const storageKey = 'ember-realm:save'

/** 31 級、到過 33 級（升級池 4 點）、用過 1 顆餘燼精華（精華池 1 點）、背包有一個屬性重置道具的守爐衛；快捷欄第 1 格放著重置道具。 */
const veteran = {
  version: 2,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level: 31, highestLevel: 33, exp: 0, unspentPoints: 0, essenceUsed: 1, hp: 110, mp: 34, attributes: { str: 20, dex: 10, con: 12, int: 8, spi: 8 } },
  player: { mapId: 'field', x: 11, y: 1 },
  inventory: { gold: 0, pack: [{ itemId: 'attribute-reset', quantity: 1 }], equipment: { weapon: null, armor: null } },
  storage: [],
  hotbar: [{ kind: 'item', itemId: 'attribute-reset' }, ...emptyHotbar.slice(1)],
  groundItems: [],
  casualMode: false,
  muted: false,
  rates: { exp: 1, gold: 1, drop: 1 },
}

async function startVeteran(page: Parameters<typeof openGame>[0]) {
  await page.goto('/')
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify(veteran)] as const)
  await page.reload()
  await openGame(page)
  await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
}

const resetDialog = (page: Parameters<typeof openGame>[0]) => page.getByRole('dialog', { name: '重置屬性' })

test('背包使用重置道具先開配點彈出層，三池剩餘量照最高等級與已用精華計算；取消不消耗道具', async ({ page }) => {
  await startVeteran(page)
  await page.keyboard.press('KeyI')

  await page.getByRole('button', { name: '使用屬性重置道具' }).click()

  await expect(resetDialog(page)).toBeVisible()
  await expect(page.getByTestId('reset-creation-remaining')).toHaveText('12')
  await expect(page.getByTestId('reset-extra-remaining')).toHaveText('5')
  await expect(resetDialog(page)).toContainText('升級點數 4、餘燼精華點數 1')
  await expect(page.getByTestId('reset-attribute-str')).toHaveText('8')
  await expect(page.getByRole('button', { name: '確認重置屬性' })).toBeDisabled()

  await page.getByRole('button', { name: '取消重置' }).click()

  await expect(resetDialog(page)).toBeHidden()
  expect(await snapshotOf(page)).toMatchObject({ character: { attributes: { str: 20 }, unspentPoints: 0 }, inventory: { pack: [{ quantity: 1 }] } })
})

test('按快捷欄數字鍵使用重置道具也開彈出層；分配完按確認才重置，屬性＝基礎＋新分配，已用精華不變', async ({ page }) => {
  await startVeteran(page)

  await page.keyboard.press('Digit1')
  await expect(resetDialog(page)).toBeVisible()
  for (let i = 0; i < 12; i++) await page.getByRole('button', { name: i < 10 ? '增加力量的建角點' : '增加體質的建角點' }).click()
  await expect(page.getByRole('button', { name: '增加力量的建角點' })).toBeDisabled()
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '增加智力的其餘點' }).click()
  await expect(page.getByTestId('reset-creation-remaining')).toHaveText('0')
  await expect(page.getByTestId('reset-extra-remaining')).toHaveText('2')
  await expect(page.getByTestId('reset-attribute-str')).toHaveText('18')
  expect((await snapshotOf(page)).character).toMatchObject({ attributes: { str: 20 } })

  await page.getByRole('button', { name: '確認重置屬性' }).click()

  await expect(resetDialog(page)).toBeHidden()
  expect(await snapshotOf(page)).toMatchObject({
    character: { attributes: { str: 18, dex: 8, con: 10, int: 11, spi: 8 }, unspentPoints: 2, essenceUsed: 1 },
    inventory: { pack: [] },
  })
})
