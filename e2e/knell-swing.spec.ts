import { expect, test } from '@playwright/test'
import { nextTo, spawnOf } from '../src/core/test-places'
import { clickTile, loadSave, messagesOf, snapshotOf, wardenSave } from './support'

for (const { name, transformed, hit } of [
  { name: '喪鐘騎士揮空只有揮刀聲', transformed: true, hit: false },
  { name: '喪鐘騎士命中保留刀刃和金屬受擊聲', transformed: true, hit: true },
  { name: '人形持同一把劍不出現喪鐘揮刀聲', transformed: false, hit: true },
]) {
  test(name, async ({ page }) => {
    const { character, inventory } = wardenSave()
    await loadSave(page, wardenSave({
      character: { ...character, level: 41, highestLevel: 41, hp: 350 },
      inventory: { ...inventory, equipment: { ...inventory.equipment, weapon: [{ itemId: 'rusty-sword', enhancement: 0 }] } },
      form: transformed ? { formId: 'knell-knight', remainingMs: 500_000 } : null,
      player: nextTo('vault', 'forge-colossus'),
    }))
    const audio = () => page.evaluate(() => window.__ember!.audio())
    await expect.poll(async () => (await audio()).impactsLoaded, { timeout: 20_000 }).toBe(true)
    await page.evaluate(roll => window.__ember!.forceRandom(roll), hit ? 0 : .999)
    await clickTile(page, spawnOf('vault', 'forge-colossus'))
    if (hit) await expect.poll(async () => (await audio()).cues.hit ?? 0).toBeGreaterThan(0)
    else await expect.poll(() => messagesOf(page)).toContain('你的攻擊沒有命中熔鐵巨像')
    const { samples, cues } = await audio()
    expect(!!samples['knell-swing-1']).toBe(transformed)
    expect(!!samples['knell-1']).toBe(transformed && hit)
    expect(!!samples['metal-1']).toBe(hit)
    expect(!!cues.hit).toBe(hit)
    // 騎士空揮仍有劍身拖尾，只有打中時才在敵人身上補一道接觸刀弧。
    const effects = await page.evaluate(() => window.__ember!.art().battleFx.recent)
    expect(effects.includes('illustrations/effects/slash-knell')).toBe(transformed && hit)
  })
}

test('人形激怒野生喪鐘騎士，騎士揮空仍能聽見揮刀聲', async ({ page }) => {
  await loadSave(page, wardenSave({
    character: { ...wardenSave().character, level: 41, highestLevel: 41, hp: 350 },
    player: nextTo('vault', 'hunt-knell-knight'),
  }))
  const audio = () => page.evaluate(() => window.__ember!.audio())
  await expect.poll(async () => (await audio()).impactsLoaded, { timeout: 20_000 }).toBe(true)
  await page.evaluate(() => window.__ember!.forceRandom(.999))
  await clickTile(page, (await snapshotOf(page)).monsters.find(m => m.kind === 'hunt-knell-knight')!)
  await expect.poll(() => messagesOf(page)).toContain('喪鐘騎士的攻擊沒有命中你')
  const { samples } = await audio()
  expect(samples['knell-swing-1']).toBe(1)
  expect(samples['knell-1']).toBeUndefined()
})
