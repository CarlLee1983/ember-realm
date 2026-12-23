import { expect, test, type Page } from '@playwright/test'
import { selectPackItem, emptyHotbar, loadSave, messagesOf, noGear, snapshotOf, wardenSave } from './support'

const hudOf = (page: Page) => page.evaluate(() => window.__ember!.hud())
const artOf = (page: Page) => page.evaluate(() => window.__ember!.art())

/** 站在城鎮的守爐衛：背包有兩張一階與一張二階變身卷軸；快捷欄第 1 格放技能、第 2 格放一階卷軸。 */
const scrollSave = (level: number) =>
  wardenSave({
    character: { ...wardenSave().character, level, highestLevel: level, hp: 60 },
    inventory: {
      gold: 0,
      pack: [
        { itemId: 'transform-scroll-1', quantity: 2 },
        { itemId: 'transform-scroll-2', quantity: 1 },
      ],
      ...noGear,
    },
    hotbar: emptyHotbar.map((_, slot) => (slot === 0 ? { kind: 'skill', skillId: 'flame-strike' } : slot === 1 ? { kind: 'item', itemId: 'transform-scroll-1' } : null)),
  })

const formDialog = (page: Page) => page.getByRole('dialog', { name: '選擇形態' })
const quantityOf = async (page: Page, itemId: string) => (await snapshotOf(page)).inventory.pack.find(entry => entry.item.id === itemId)?.quantity ?? 0

/** 開背包、按卷軸的「使用」，等形態選單出現。 */
async function openMenuFromBag(page: Page, scroll: string) {
  await page.keyboard.press('Tab')
  await selectPackItem(page, scroll)
  await page.getByRole('dialog', { name: '背包' }).getByRole('button', { name: `使用${scroll}` }).click()
  await expect(formDialog(page)).toBeVisible()
}

async function becomeEmberClaw(page: Page) {
  await openMenuFromBag(page, '一階變身卷軸')
  await formDialog(page).getByRole('button', { name: '階 1' }).click()
  await formDialog(page).getByRole('button', { name: '變身為燼爪形' }).click()
  await expect.poll(async () => (await snapshotOf(page)).form?.id).toBe('ember-claw')
}

test.describe('形態選單', () => {
  test('人型預設依階排列，同階優先目前武器，預覽警告後可改選並確認', async ({ page }) => {
    const save = scrollSave(15)
    await loadSave(page, {
      ...save,
      character: { ...save.character, classId: 'ashhunter', attributes: { str: 9, dex: 16, con: 10, int: 8, spi: 9 } },
      learnedSkills: ['precise-shot', 'cinder-arrow'],
      inventory: { ...save.inventory, equipment: { ...noGear.equipment, weapon: [{ itemId: 'ash-bow', enhancement: 0 }] } },
      hotbar: emptyHotbar,
    })
    await openMenuFromBag(page, '二階變身卷軸')
    const menu = formDialog(page)
    await expect(menu.getByRole('button', { name: '人型' })).toHaveAttribute('aria-pressed', 'true')
    const cards = menu.getByTestId('form-option')
    await expect(cards).toHaveText([/骷髏弓手形.*骷髏.*遠程/, /灰鬃狼人形.*狼人.*近戰/, /攔路弓匪形.*人類.*遠程/, /骷髏劍士形.*骷髏.*近戰/])
    await expect(cards.first()).toHaveAttribute('aria-pressed', 'true')
    await expect(menu.getByTestId('form-tier')).toHaveText('階 2　15 級')
    await expect(menu).toContainText('出沒於熄火礦坑')
    await expect(menu.getByTestId('form-modifiers').locator('em')).toHaveText(['攻擊 +33%', '攻速 +30%', '移速 -8%', '命中 +13'])
    await cards.nth(1).click()
    await expect(menu).toContainText('不適用，視為徒手')
    expect(await quantityOf(page, 'transform-scroll-2')).toBe(1)
    await cards.first().click()
    await menu.getByRole('button', { name: '變身為骷髏弓手形' }).click()
    expect((await snapshotOf(page)).form?.id).toBe('bone-archer')
    expect(await quantityOf(page, 'transform-scroll-2')).toBe(0)
  })

  test('四階卷軸可預覽八款人型並切回一般與傳奇，小畫面也看得到確認鈕', async ({ page }) => {
    await page.setViewportSize({ width: 960, height: 540 })
    const save = scrollSave(41)
    const itemId = 'transform-scroll-4'
    await loadSave(page, {
      ...save,
      inventory: { ...save.inventory, pack: [{ itemId, quantity: 1 }] },
      hotbar: emptyHotbar.map((_, i) => i === 0 ? { kind: 'item', itemId } : null),
    })
    await page.keyboard.press('F5')
    const menu = formDialog(page)
    const cards = menu.getByTestId('form-option')
    await expect(cards).toHaveCount(8)
    await expect(cards.first()).toContainText('霜牙狼王形')
    await expect(cards.last()).toBeInViewport({ ratio: 1 })
    await expect(menu.getByRole('button', { name: '變身為霜牙狼王形' })).toBeInViewport({ ratio: 1 })
    await menu.getByRole('button', { name: '階 4' }).click()
    await expect(cards).toHaveCount(8)
    await menu.getByRole('button', { name: '傳奇' }).click()
    await expect(cards).toHaveCount(4)
    await menu.getByRole('button', { name: '人型' }).click()
    await menu.getByRole('button', { name: '選擇骷髏盾衛形' }).click()
    await expect(menu).toContainText('可用武器：近戰、遠程')
    expect(await quantityOf(page, itemId)).toBe(1)
  })

  test('背包使用變身卷軸：先開選單、不消耗；選形態後才變身、消耗一張，狀態圖示與玩家外觀跟著換', async ({ page }) => {
    await loadSave(page, scrollSave(1))
    expect((await artOf(page)).playerTexture).toBe('illustrations/classes/warden')

    await openMenuFromBag(page, '一階變身卷軸')
    await formDialog(page).getByRole('button', { name: '階 1' }).click()
    const options = formDialog(page).getByTestId('form-option')
    await expect(options).toHaveCount(8)
    await expect(options.nth(0)).toHaveAttribute('data-form-id', 'ember-claw')
    const detail = formDialog(page)
    await expect(detail.getByTestId('form-tier')).toHaveText('階 1　1 級')
    const modifiers = detail.getByTestId('form-modifiers').locator('em')
    await expect(modifiers).toHaveText(['攻擊 +50%', '攻速 +2%', '移速 +16%', '防禦 -8', '命中 +8'])
    await options.nth(1).click()
    await expect(modifiers).toHaveText(['攻擊 +18%', '攻速 +15%', '移速 +40%', '防禦 +4', '最大 HP +40', '命中 +5', '迴避 +5'])
    await expect(detail).toContainText('可用武器：近戰、遠程')
    await expect(detail).toContainText('封鎖職業技能，解除不退還卷軸')
    await options.nth(0).click()
    expect(await quantityOf(page, 'transform-scroll-1')).toBe(2)
    expect((await snapshotOf(page)).form).toBeNull()

    await formDialog(page).getByRole('button', { name: '變身為燼爪形' }).click()

    await expect(formDialog(page)).toBeHidden()
    await expect.poll(async () => (await snapshotOf(page)).form).toMatchObject({ id: 'ember-claw', name: '燼爪形', tier: 1 })
    expect(await quantityOf(page, 'transform-scroll-1')).toBe(1)
    const chip = page.getByTestId('status-chip')
    await expect(chip).toHaveCount(1)
    await expect(chip).toHaveAttribute('data-group', 'form')
    await expect(chip).toHaveAttribute('aria-label', '解除形態：燼爪形')
    await expect(chip.getByTestId('status-time')).toHaveText(/^(9:5\d|10:00)$/)
    await expect.poll(async () => (await artOf(page)).playerTexture).toBe('illustrations/forms/ember-claw')
  })

  test('選單只列階不高於卷軸、等級也達標的形態：1 級用二階卷軸只能選階 1，15 級才可切換階 2', async ({ page }) => {
    await loadSave(page, scrollSave(1))
    await openMenuFromBag(page, '二階變身卷軸')
    await expect(formDialog(page).getByTestId('form-option')).toHaveCount(2)
    await formDialog(page).getByRole('button', { name: '階 1' }).click()
    await expect(formDialog(page).getByTestId('form-option')).toHaveCount(8)

    await expect(formDialog(page).getByRole('button', { name: '階 2' })).toHaveCount(0)
    await loadSave(page, scrollSave(15))
    await openMenuFromBag(page, '二階變身卷軸')
    await formDialog(page).getByRole('button', { name: '階 2' }).click()
    const ids = await formDialog(page).getByTestId('form-option').evaluateAll(rows => rows.map(row => row.getAttribute('data-form-id')))
    expect(ids).toEqual(['scorch-fang', 'cinder-crow', 'gilt-carapace', 'ivory-quill', 'glass-mantis', 'moss-tapir', 'kite-rider', 'shade-civet'])
    await formDialog(page).getByRole('button', { name: '階 1' }).click()
    await expect(formDialog(page).getByTestId('form-option')).toHaveCount(8)
  })

  test('快捷欄按到變身卷軸也開選單（不消耗）；關閉選單不變身', async ({ page }) => {
    await loadSave(page, scrollSave(1))

    await page.keyboard.press('Digit2')

    await expect(formDialog(page)).toBeVisible()
    expect(await quantityOf(page, 'transform-scroll-1')).toBe(2)
    await formDialog(page).getByRole('button', { name: '關閉' }).click()
    await expect(formDialog(page)).toBeHidden()
    expect((await snapshotOf(page)).form).toBeNull()
  })
})

test.describe('形態中的畫面', () => {
  test('點形態圖示解除要先確認：取消或 Esc 形態還在，確認才解除（不退還卷軸），外觀換回玩家', async ({ page }) => {
    await loadSave(page, scrollSave(1))
    await becomeEmberClaw(page)
    const chip = page.getByTestId('status-chip')

    await chip.click()
    const confirm = page.getByRole('dialog', { name: '確認解除形態' })
    await expect(confirm).toBeVisible()
    await confirm.getByRole('button', { name: '取消' }).click()
    await expect(confirm).toBeHidden()
    expect((await snapshotOf(page)).form?.id).toBe('ember-claw')

    await chip.click()
    await expect(confirm).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(confirm).toBeHidden()
    expect((await snapshotOf(page)).form?.id).toBe('ember-claw')

    await chip.click()
    await confirm.getByRole('button', { name: '確認解除形態' }).click()

    await expect.poll(async () => (await snapshotOf(page)).form).toBeNull()
    await expect(chip).toHaveCount(0)
    await expect.poll(async () => (await artOf(page)).playerTexture).toBe('illustrations/classes/warden')
    expect(await quantityOf(page, 'transform-scroll-1')).toBe(1)
  })

  test('形態封鎖職業技能：快捷欄的技能格灰顯（道具格不灰）、按下被拒並說明；技能視窗那一列灰顯並寫原因；解除就還原', async ({ page }) => {
    await loadSave(page, scrollSave(1))
    expect((await hudOf(page)).hotbar.blocked).toEqual([])
    await becomeEmberClaw(page)

    await expect.poll(async () => (await hudOf(page)).hotbar.blocked).toEqual([0])
    await page.keyboard.press('Digit1')
    await expect.poll(() => messagesOf(page)).toContain('你在形態之中，職業技能被封鎖：先解除形態（藥水與卷軸照常可用）')
    await page.keyboard.press('KeyK')
    const skills = page.getByRole('dialog', { name: '技能' })
    await skills.getByTestId('skill-item').first().click()
    await expect(skills.getByTestId('skill-reason').first()).toHaveText('形態封鎖中，解除後才能使用')
    await expect(skills.getByTestId('skill-item').first()).toContainText('受限')

    await page.getByTestId('status-chip').click()
    await page.getByRole('dialog', { name: '確認解除形態' }).getByRole('button', { name: '確認解除形態' }).click()

    await expect.poll(async () => (await hudOf(page)).hotbar.blocked).toEqual([])
    await expect(skills.getByTestId('skill-reason')).toHaveCount(0)
  })

  test('角色視窗：名額已用／總額一律有，原形與變身狀態都可查看、剩餘時間以分鐘顯示', async ({ page }) => {
    await loadSave(page, scrollSave(1))
    await page.keyboard.press('KeyC')
    const { companionSlots } = await snapshotOf(page)
    await expect(page.getByTestId('info-companion-slots')).toHaveText(`${companionSlots.used} / ${companionSlots.total}`)
    await expect(page.getByTestId('info-form')).toHaveText('原形')

    await becomeEmberClaw(page)
    await page.keyboard.press('KeyC')

    await expect(page.getByTestId('info-form')).toHaveText('燼爪形（剩 10 分鐘）')
  })
})
