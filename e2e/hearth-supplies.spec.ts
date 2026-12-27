import { expect, test } from '@playwright/test'
import { physicalMap, withOverland } from '../src/core/overland'
import { canSee } from '../src/core/sight'
import { huntWorld } from '../src/data/hunts'
import { weaponTypes } from '../src/data/weapons'
import { clickTile, loadSave, noGear, snapshotOf, wardenSave, fieldEntrance } from './support'

const player = { mapId: 'field', ...fieldEntrance }
const equipment = { ...noGear.equipment, ring: [null, { itemId: 'hearth-ring', enhancement: 0 }] }

test('超重提示不擋回城記點與返場確認', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 })
  await loadSave(page, wardenSave({
    player,
    inventory: { gold: 0, equipment, ammo: null, pack: [{ itemId: 'ash-shell', quantity: 1020 }] },
  }))
  const home = page.getByRole('button', { name: '回城記點' })
  const notice = page.locator('.hearth-ring [role=status]')
  await expect(home).toBeVisible()
  await expect(home).toHaveAttribute('title', /超重.*R 回城賣貨或存倉，再按 R 回到這裡/)
  await expect(notice).toBeInViewport({ ratio: 1 })
  await expect(notice).toContainText('超重')
  await page.keyboard.press('KeyR')
  await expect(page.getByRole('button', { name: '返回獵場' })).not.toHaveAttribute('title', /超重/)
  await expect(notice).toContainText('已抵達')
  await expect(home).toBeHidden()
  await page.getByRole('button', { name: '返回獵場' }).click({ delay: 500 })
  await expect(notice).toContainText('已返回')
  await expect(home).toHaveAttribute('title', /超重/)
  await expect(notice).toContainText('超重')
  await expect(notice).toHaveText('')
  await expect(home).toHaveAttribute('title', /超重/)
  await page.keyboard.press('Tab')
  await expect(home).toBeHidden()
})

test('弓手先用背包的箭，裝上後箭量仍少才提示回城買箭', async ({ page }) => {
  await page.clock.install()
  await loadSave(page, wardenSave({
    player,
    character: { ...wardenSave().character, classId: 'ashhunter', hp: 88, mp: 44, attributes: { str: 9, dex: 16, con: 10, int: 8, spi: 9 } },
    learnedSkills: ['precise-shot', 'cinder-arrow'],
    inventory: {
      gold: 0,
      equipment: { ...equipment, weapon: [{ itemId: 'ash-bow', enhancement: 0 }] },
      ammo: null,
      pack: [{ itemId: 'ash-arrow', quantity: 19 }],
    },
  }))
  const home = page.getByRole('button', { name: '回城記點' })
  await expect(home).toHaveAttribute('title', /雙擊.*灰燼箭/)
  await page.keyboard.press('Tab')
  await page.getByRole('button', { name: '灰燼箭', exact: true }).dblclick()
  await expect(page.getByTestId('pack-item')).toHaveCount(0)
  await page.keyboard.press('Tab')
  await expect(home).toHaveAttribute('title', /箭矢不足.*R 回城買箭，再按 R 回到這裡/)
  const notice = page.locator('.hearth-ring [role=status]')
  await expect(notice).toHaveText('')
  // 裝箭時甲蟲仍在巡邏。固定畫面再選射程內、視線沒被擋住的目標。
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  const { player: archer, monsters } = await snapshotOf(page)
  const field = physicalMap(withOverland(huntWorld), 'field')
  const target = monsters.find(m => m.kind === 'ash-beetle' && canSee(field, archer, m, weaponTypes.bow!.range))
  if (!target) throw new Error('野外入口射程內沒有看得見的灰燼甲蟲')
  await clickTile(page, target)
  await page.clock.runFor(32)
  expect((await snapshotOf(page)).player.target).toBe(target.id)
  await page.clock.resume()
  await expect.poll(async () => (await snapshotOf(page)).inventory.ammo?.quantity).toBeLessThan(19)
  expect(await notice.textContent()).toBe('')
})
