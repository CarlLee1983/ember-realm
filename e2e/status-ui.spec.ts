import { expect, test, type Page } from '@playwright/test'
import { isWalkable } from '../src/core/map'
import { world } from '../src/data/world'
import { clickTile, emptyHotbar, loadSave, noGear, snapshotOf, wardenSave, fieldEntrance } from './support'

const hudOf = (page: Page) => page.evaluate(() => window.__ember!.hud())

/** 站在野外的刃舞者：手持灰燼迴旋刃，迅刃放在快捷欄第 1 格；位置由呼叫端給。 */
const dancerSave = (at: { x: number; y: number }) =>
  wardenSave({
    character: { name: '舞舞', classId: 'bladedancer', level: 1, highestLevel: 1, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 92, mp: 46, attributes: { str: 16, dex: 14, con: 14, int: 5, spi: 5 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
    player: { mapId: 'field', ...at },
    inventory: { gold: 0, pack: [], ...noGear, equipment: { ...noGear.equipment, weapon: [{ itemId: 'ash-whirlblade', enhancement: 0 }] } },
    learnedSkills: ['swift-cut', 'whirl-slash'],
    hotbar: emptyHotbar.map((_, slot) => (slot === 0 ? { kind: 'skill', skillId: 'swift-cut' } : null)),
  })

/** 野外最肥的野豬（HP 110，被動）旁邊一格可走的格子：刃舞者站在那裡開打，烙痕才有時間疊。 */
async function startBesideBoar(page: Page) {
  await loadSave(page, dancerSave(fieldEntrance))
  const boar = (await snapshotOf(page)).monsters.find(monster => monster.kind === 'cinder-boar')
  const field = world.maps.field
  if (!boar || !field) throw new Error('野外沒有焦野豬')
  const local = await page.evaluate(tile => window.__ember!.localPoint('field', tile), boar)
  const beside = [{ x: local.x + 1, y: local.y }, { x: local.x - 1, y: local.y }, { x: local.x, y: local.y + 1 }, { x: local.x, y: local.y - 1 }].find(tile => isWalkable(field, tile))
  if (!beside) throw new Error('焦野豬旁邊沒有可走的格子')
  await loadSave(page, dancerSave(beside))
  return boar
}

test.describe('可堆疊狀態的顯示', () => {
  test('連擊：每次連擊技成功，圖示列的連擊圖示右上角層數加一；怪物頭上標烙痕層數，隨層數增加', async ({ page }) => {
    const boar = await startBesideBoar(page)
    await page.evaluate(() => window.__ember!.forceRandom(0))
    await clickTile(page, boar)
    await expect.poll(async () => (await snapshotOf(page)).player.target).toBe(boar.id)

    await page.keyboard.press('Digit1')
    const combo = page.locator('[data-testid="status-chip"][data-status="combo"]')
    await expect(combo.getByTestId('status-stacks')).toHaveText('1')
    await expect(combo).toHaveAttribute('data-group', 'positive')
    await expect.poll(async () => (await hudOf(page)).brands[boar.id]).toBe(1)

    // 迅刃冷卻 2 秒，輪流按到第二次成功為止
    await expect
      .poll(async () => {
        await page.keyboard.press('Digit1')
        return combo.getByTestId('status-stacks').textContent()
      }, { timeout: 15_000 })
      .toBe('2')
    await expect.poll(async () => (await hudOf(page)).brands[boar.id]).toBe(2)
  })

  test('連擊窗口（4 秒）一過，連擊圖示就消失', async ({ page }) => {
    const boar = await startBesideBoar(page)
    await page.evaluate(() => window.__ember!.forceRandom(0))
    await clickTile(page, boar)
    await page.keyboard.press('Digit1')
    await expect(page.locator('[data-testid="status-chip"][data-status="combo"]')).toHaveCount(1)

    await expect(page.locator('[data-testid="status-chip"][data-status="combo"]')).toHaveCount(0, { timeout: 15_000 })
  })
})
