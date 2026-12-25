import { expect, test, type Page } from '@playwright/test'
import { saveVersion, continentLayoutVersion } from '../src/core/save'
import { enterSelectedCharacter, emptyHotbar, snapshotOf, noGear, starterSkills, fieldEntrance } from './support'

const storageKey = 'ember-realm:adventure'

/** 站在野外入口、背包有餘燼精華且放在快捷欄第 1 格的守爐衛；等級與已用精華數由測試給。 */
const withEssence = (level: number, essenceUsed: number) => ({
  version: saveVersion,
  continentLayoutVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level, highestLevel: level, exp: 0, unspentPoints: 0, essenceUsed, hp: 110, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'field', ...fieldEntrance },
  inventory: { gold: 0, pack: [{ itemId: 'ember-essence', quantity: 2 }], ...noGear },
  storage: [],
  learnedSkills: starterSkills,
  hotbar: [{ kind: 'item', itemId: 'ember-essence' }, ...emptyHotbar.slice(1)],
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
}

const lastMessage = (page: Page) => page.evaluate(() => window.__ember!.messages().at(-1))

test('等級不足時按快捷欄使用餘燼精華：訊息欄說明原因，道具不消耗', async ({ page }) => {
  await startWith(page, withEssence(29, 0))

  await page.keyboard.press('Digit1')

  await expect.poll(() => lastMessage(page)).toBe('等級不足，還不能使用這件道具')
  expect(await snapshotOf(page)).toMatchObject({ character: { unspentPoints: 0, essenceUsed: 0 }, inventory: { pack: [{ quantity: 2 }] } })
})

test('已用滿 5 顆時再使用：訊息欄說明已達上限，道具不消耗', async ({ page }) => {
  await startWith(page, withEssence(30, 5))

  await page.keyboard.press('Digit1')

  await expect.poll(() => lastMessage(page)).toBe('餘燼精華已經用到上限（5 顆）')
  expect(await snapshotOf(page)).toMatchObject({ character: { unspentPoints: 0, essenceUsed: 5 }, inventory: { pack: [{ quantity: 2 }] } })
})

test('達到等級且未滿上限時使用：未分配點數與已用顆數各加 1，角色視窗顯示已用／上限', async ({ page }) => {
  await startWith(page, withEssence(30, 2))

  await page.keyboard.press('Digit1')
  await page.keyboard.press('KeyC')

  await expect(page.getByTestId('info-essence')).toHaveText('3 / 5')
  await page.getByRole('button', { name: '配點' }).click()
  await expect(page.getByTestId('remaining')).toHaveText('1')
  expect(await snapshotOf(page)).toMatchObject({ character: { unspentPoints: 1, essenceUsed: 3 }, inventory: { pack: [{ quantity: 1 }] } })
})
