import { expect, test, type Page } from '@playwright/test'
import { isWalkable } from '../src/core/map'
import { nextTo, spawnOf } from '../src/core/test-places'
import { world } from '../src/data/world'
import { clickTile, emptyHotbar, loadSave, noGear, snapshotOf, wardenSave } from './support'

const skills = ['swift-cut', 'whirl-slash', 'triple-edge', 'finale', 'phantom-step', 'blade-frenzy', 'ember-dance-awakening']

async function startDancer(page: Page, at: { x: number; y: number }, scenario?: string) {
  await loadSave(page, wardenSave({
    character: {
      ...wardenSave().character, classId: 'bladedancer', level: 41, highestLevel: 41, hp: 400, mp: 160,
      attributes: { str: 16, dex: 14, con: 14, int: 5, spi: 5 },
    },
    player: { mapId: 'vault', x: at.x, y: at.y },
    inventory: { gold: 0, pack: [], ...noGear, equipment: { ...noGear.equipment, weapon: [{ itemId: 'ash-whirlblade', enhancement: 0 }] } },
    learnedSkills: skills,
    hotbar: emptyHotbar.map((_, slot) => skills[slot] ? { kind: 'skill', skillId: skills[slot] } : null),
  }), scenario)
  await page.evaluate(() => window.__ember!.forceRandom(0))
}

const effects = (page: Page) => page.evaluate(() => window.__ember!.art().battleFx.recent)

async function expectDance(page: Page, sequence: string[]) {
  await expect.poll(async () => (await effects(page)).filter(key => key.startsWith('dance/'))).toEqual(sequence)
  const recent = await effects(page)
  for (const id of skills) expect(recent).not.toContain('illustrations/casts/' + id)
}

async function lockColossus(page: Page) {
  const boss = (await snapshotOf(page)).monsters.find(m => m.kind === 'forge-colossus')!
  await clickTile(page, boss)
  await expect.poll(async () => (await snapshotOf(page)).player.target).toBe(boss.id)
  return boss.id
}

test('迅刃一斬，三連刃依序正斬、反斬、突刺，再用終幕舞引爆烙痕', async ({ page }) => {
  await startDancer(page, nextTo('vault', 'forge-colossus'))
  const boss = await lockColossus(page)
  const brands = () => page.evaluate(id => window.__ember!.hud().brands[id] ?? 0, boss)

  await page.keyboard.press('Digit1')
  await expect.poll(brands).toBe(1)
  await expectDance(page, ['dance/cut'])

  await page.keyboard.press('Digit3')
  await expect.poll(brands).toBe(4)
  const combo = ['dance/cut', 'dance/cut', 'dance/reverse', 'dance/pierce']
  await expectDance(page, combo)

  await page.keyboard.press('Digit4')
  await expect.poll(brands).toBe(0)
  await expectDance(page, [...combo, 'dance/finish'])
})

test('迴旋斬同時命中多隻怪物，只畫一次旋斬', async ({ page }) => {
  // 站在熔渣石像與砧背獸的視野交會處，等兩隻都走進範圍才出手。
  await startDancer(page, { x: 7, y: 7 }, 'pair')
  await page.getByRole('region', { name: '快捷欄' }).locator('[data-index="2"]').hover()
  await expect.poll(() => page.evaluate(() => window.__ember!.hud().preview.length)).toBeGreaterThanOrEqual(2)
  await page.keyboard.press('Digit2')
  await expect.poll(() => page.evaluate(() => Object.keys(window.__ember!.hud().brands).length)).toBeGreaterThanOrEqual(2)
  await expectDance(page, ['dance/whirl'])
})

test('步影衝向首領，接著施放刃舞狂熱與舞燼覺醒', async ({ page }) => {
  const { x, y } = spawnOf('vault', 'forge-colossus')
  // 離首領五格：依西、東、南找第一個走得到的格子。
  const start = [{ x: x - 5, y }, { x: x + 5, y }, { x, y: y + 5 }].find(tile => isWalkable(world.maps.vault!, tile))!
  await startDancer(page, start)
  // 起點走不到時載入會改放到鄰格，衝刺就不是從預期的距離出手。
  expect((await snapshotOf(page)).player).toMatchObject(start)
  await lockColossus(page)
  await page.keyboard.press('Digit5')
  await expectDance(page, ['dance/step'])
  await page.keyboard.press('Digit6')
  await expectDance(page, ['dance/step', 'dance/frenzy'])
  await page.keyboard.press('Digit7')
  await expectDance(page, ['dance/step', 'dance/frenzy', 'dance/awaken'])
})
