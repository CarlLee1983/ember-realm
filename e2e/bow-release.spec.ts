import { expect, test } from '@playwright/test'
import { nextTo } from '../src/core/test-places'
import { clickTile, loadSave, messagesOf, noGear, snapshotOf, wardenSave } from './support'

for (const hit of [true, false]) {
  test(hit ? '射中時先響弓弦，再有釘入聲與迸光' : '射空仍聽得到弓弦，沒有命中聲與迸光', async ({ page }) => {
    const { character, inventory } = wardenSave()
    await loadSave(page, wardenSave({
      character: { ...character, classId: 'ashhunter', level: 41, highestLevel: 41, hp: 350 },
      learnedSkills: ['precise-shot', 'cinder-arrow'],
      inventory: {
        ...inventory, ammo: { itemId: 'ash-arrow', quantity: 100 },
        equipment: { ...noGear.equipment, weapon: [{ itemId: 'ash-bow', enhancement: 0 }] },
      },
      player: nextTo('vault', 'forge-colossus'),
    }))
    const audio = () => page.evaluate(() => window.__ember!.audio())
    await expect.poll(async () => (await audio()).impactsLoaded, { timeout: 20_000 }).toBe(true)
    await page.evaluate(roll => window.__ember!.forceRandom(roll), hit ? 0 : .999)
    const boss = (await snapshotOf(page)).monsters.find(m => m.kind === 'forge-colossus')
    if (!boss) throw new Error('封印地庫沒有熔鐵巨像')
    await clickTile(page, boss)
    if (hit) await expect.poll(async () => (await audio()).cues.hit ?? 0).toBeGreaterThan(0)
    else await expect.poll(() => messagesOf(page)).toContain('你的攻擊沒有命中熔鐵巨像')
    const { samples } = await audio()
    expect(samples['bowstring-1']).toBeGreaterThan(0)
    expect(!!samples['arrow-1']).toBe(hit)
    const effects = await page.evaluate(() => window.__ember!.art().battleFx.recent)
    expect(effects).toContain('illustrations/effects/arrow')
    expect(effects.includes('illustrations/effects/arrow-hit')).toBe(hit)
  })
}
