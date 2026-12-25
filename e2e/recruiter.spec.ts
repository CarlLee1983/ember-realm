import { expect, test } from '@playwright/test'
import { clickNpc, loadSave, noGear, snapshotOf, wardenSave } from './support'

/** 5 級守爐衛帶 9900 金幣站在爐火鎮出生點：招募官在步行距離內；5 級是爐火鎮傭兵的最低等級。 */
const save = wardenSave({
  character: { name: '阿水', classId: 'warden', level: 5, highestLevel: 5, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 110, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  inventory: { gold: 9900, pack: [], ...noGear },
})

test.beforeEach(async ({ page }) => {
  await loadSave(page, save)
})

test('招募官視窗列出兩個條目與價格；雇用刀手後扣金幣、傭兵出現，視窗頂端顯示契約，同種改成續約、另一種停用並寫原因', async ({ page }) => {
  await clickNpc(page, 'recruiter')
  const window = page.getByRole('dialog', { name: '招募官' })
  await expect(window).toBeVisible()
  const offers = window.getByTestId('hire-offer')
  await expect(offers).toHaveCount(2)
  await expect(offers.nth(0)).toHaveText(/爐邊刀手.*近戰.*5 級.*4600 金幣.*契約 30 分鐘.*佔 1 格/)
  await expect(offers.nth(1)).toHaveText(/爐邊弓手.*遠程（射程 5）.*5 級.*5300 金幣/)
  await expect(window.getByTestId('recruiter-current')).toHaveText('沒有')

  await window.getByRole('button', { name: '雇用爐邊刀手' }).click()

  await expect(window.getByTestId('recruiter-gold')).toHaveText('5300')
  await expect(window.getByTestId('recruiter-current')).toHaveText('爐邊刀手（剩 30 分鐘）')
  await expect(window.getByRole('button', { name: '續約爐邊刀手' })).toBeEnabled()
  await expect(window.getByRole('button', { name: '雇用爐邊弓手' })).toBeDisabled()
  await expect(offers.nth(1).getByTestId('hire-blocked')).toHaveText('已有其他傭兵：先解散')
  const { companions } = await snapshotOf(page)
  expect(companions.map(({ name, hireId, remainingMs }) => ({ name, hireId, remainingMs }))).toEqual([{ name: '爐邊刀手', hireId: 'hearth-blade', remainingMs: expect.any(Number) }])
})

test('續約：已雇用的傭兵剩餘時間重設為整份契約、HP 不補，扣一次價格；視窗只顯示分鐘', async ({ page }) => {
  await loadSave(page, wardenSave({ ...save, companions: [{ kind: 'merc-hearth-blade', power: 1, hp: 50, remainingMs: 5 * 60_000 }] }))
  await clickNpc(page, 'recruiter')
  const window = page.getByRole('dialog', { name: '招募官' })
  await expect(window.getByTestId('recruiter-current')).toHaveText('爐邊刀手（剩 5 分鐘）')

  await window.getByRole('button', { name: '續約爐邊刀手' }).click()

  await expect(window.getByTestId('recruiter-gold')).toHaveText('5300')
  await expect(window.getByTestId('recruiter-current')).toHaveText('爐邊刀手（剩 30 分鐘）')
  const { companions } = await snapshotOf(page)
  expect(companions.map(({ hp }) => hp)).toEqual([50])
})

test('等級不足的條目停用並寫原因（最低 5 級）', async ({ page }) => {
  await loadSave(page, wardenSave({ ...save, character: { ...save.character, level: 1, highestLevel: 1 } }))
  await clickNpc(page, 'recruiter')
  const window = page.getByRole('dialog', { name: '招募官' })

  await expect(window.getByRole('button', { name: '雇用爐邊刀手' })).toBeDisabled()
  await expect(window.getByTestId('hire-offer').nth(0).getByTestId('hire-blocked')).toHaveText('等級不足')
  await expect(window.getByTestId('hire-offer').nth(1).getByTestId('hire-blocked')).toHaveText('等級不足')
})

test('金幣不足的條目停用並寫原因', async ({ page }) => {
  await loadSave(page, wardenSave({ ...save, inventory: { gold: 4600, pack: [], ...noGear } }))
  await clickNpc(page, 'recruiter')
  const window = page.getByRole('dialog', { name: '招募官' })

  await expect(window.getByRole('button', { name: '雇用爐邊刀手' })).toBeEnabled()
  await expect(window.getByRole('button', { name: '雇用爐邊弓手' })).toBeDisabled()
  await expect(window.getByTestId('hire-offer').nth(1).getByTestId('hire-blocked')).toHaveText('金幣不足，還差 700')
})
