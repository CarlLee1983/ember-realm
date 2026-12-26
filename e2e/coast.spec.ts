import { expect, test } from '@playwright/test'
import { zoneFixture } from '../src/core/balance-fixture'
import { beside, gateTo, landing, spawnOf } from '../src/core/test-places'
import { world } from '../src/data/world'
import { towerLookout } from '../src/data/tower-top-map'
import { trainingZones } from '../src/data/zones'
import { clickNpc, clickTile, enterSelectedCharacter, loadSave, messagesOf, snapshotOf, walkTo, walkThroughPortal, worldPoint } from './support'

test('v8 角色帶滿殘芯入港，回灰冠堡交件後可接港口任務，重載不重複發獎', async ({ page }) => {
  // 傳送時核心先切換場景。舊畫面還在時，第一次點擊只會跳過轉場。
  const arrived = async (mapId: string) => {
    await expect.poll(async () => (await snapshotOf(page)).mapId).toBe(mapId)
    await page.waitForFunction(id => window.__ember!.drawnMapId() === id && !document.querySelector('.game-travel-fx'), mapId)
  }
  const legacy = zoneFixture('ashhunter', 'dim-temple')
  delete legacy.experienceCurveVersion
  await loadSave(page, {
    ...legacy, templeLayoutVersion: 1, character: { ...legacy.character, level: 50, highestLevel: 50, exp: 2_000_000, unspentPoints: 9 },
    player: { mapId: 'shoal', x: 14, y: 36 },
    inventory: { ...legacy.inventory, gold: 12_000, pack: [...legacy.inventory.pack, { itemId: 'dead-wick', quantity: 10 }] },
    quests: { ...legacy.quests, 'ashhunter-temple-wick': { state: 'active', kills: 0 } },
  })
  await walkTo(page, await worldPoint(page, 'port', { x: 11, y: 3 }))
  await arrived('port')
  await clickNpc(page, 'port-lamplighter')
  const dialog = page.getByRole('dialog', { name: '任務' })
  const salt = dialog.locator('[data-quest-id="ashhunter-salt-glass"]')
  await expect(salt.getByTestId('quest-status')).toContainText('先回灰冠堡交付「聖殿裡的暗燈」')
  await expect(salt.getByRole('button', { name: '接取看清浪尖' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await clickNpc(page, 'port-teleporter')
  await page.getByRole('button', { name: '傳送到灰冠堡' }).click()
  await arrived('keep')
  await clickNpc(page, 'keep-marshal')
  await dialog.getByRole('button', { name: '回報聖殿裡的暗燈' }).click()
  await expect(dialog.locator('[data-quest-id="ashhunter-temple-wick"]')).toHaveAttribute('data-status', 'done')
  await page.keyboard.press('Escape')
  await clickNpc(page, 'keep-teleporter')
  await page.getByRole('button', { name: '傳送到引燈港' }).click()
  await arrived('port')
  await clickNpc(page, 'port-lamplighter')
  await salt.getByRole('button', { name: '接取看清浪尖' }).click()
  await expect(salt).toHaveAttribute('data-status', 'active')
  await page.reload()
  await enterSelectedCharacter(page)
  const loaded = await snapshotOf(page)
  expect(loaded.character).toMatchObject({ level: 50, exp: 8_000_000 })
  expect(loaded.quests).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: 'ashhunter-temple-wick', status: 'done' }),
    expect.objectContaining({ id: 'ashhunter-salt-glass', status: 'active', progress: 0 }),
  ]))
  expect(loaded.inventory.pack.filter(entry => entry.item.id === 'ashhunter-wind-cloak')).toHaveLength(1)
  expect(loaded.inventory.pack.some(entry => entry.item.id === 'dead-wick')).toBe(false)
})

test('帶八枚殘芯入港，老引燈人指明尚缺數量和交件地點，取消放棄仍保留物品', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 })
  const save = zoneFixture('ashhunter', 'dim-temple')
  await loadSave(page, {
    ...save, character: { ...save.character, level: 50, highestLevel: 50, unspentPoints: 9 },
    player: { mapId: 'port', x: 13, y: 9 },
    inventory: { ...save.inventory, pack: [...save.inventory.pack, { itemId: 'dead-wick', quantity: 8 }] },
    quests: { ...save.quests, 'ashhunter-temple-wick': { state: 'active', kills: 0 } },
  })
  await clickNpc(page, 'port-lamplighter')
  const quest = page.locator('[data-quest-id="ashhunter-salt-glass"]')
  const hint = quest.getByTestId('quest-status')
  await expect(hint).toContainText('還差 2 個熄燈殘芯，收齊後回灰冠堡交付')
  await expect(hint).toContainText('放棄會清除任務物品')
  await expect(hint).toBeInViewport({ ratio: 1 })
  await expect(quest.getByRole('button', { name: '接取看清浪尖' })).toHaveCount(0)
  await page.keyboard.press('KeyJ')
  await page.getByRole('button', { name: '放棄聖殿裡的暗燈' }).click()
  await page.getByRole('dialog', { name: '確認放棄任務' }).getByRole('button', { name: '取消' }).click()
  const after = await snapshotOf(page)
  expect(after.quests.find(q => q.id === 'ashhunter-temple-wick')).toMatchObject({ status: 'active', progress: 8 })
  expect(after.inventory.pack.find(e => e.item.id === 'dead-wick')?.quantity).toBe(8)
})

test('入港時仍有灰沼的擊殺任務，說明剩餘目標及放棄後果', async ({ page }) => {
  const save = zoneFixture('warden', 'shoal')
  await loadSave(page, {
    ...save, player: { mapId: 'port', x: 13, y: 9 },
    quests: { 'warden-marsh-vigil': { state: 'active', kills: 29 } },
  })
  await clickNpc(page, 'port-lamplighter')
  const hint = page.locator('[data-quest-id="warden-salt-glass"]').getByTestId('quest-status')
  await expect(hint).toContainText('還要擊殺 1 隻沼骨獸')
  await expect(hint).toContainText('放棄會清除擊殺進度')
})

for (const ready of [false, true]) {
  const action = ready ? '回報' : '接取'
  test(`窄視窗打開老引燈人對話，無須捲動就能${action} 65 級任務`, async ({ page }) => {
    await page.setViewportSize({ width: 960, height: 540 })
    const save = zoneFixture('warden', 'tower')
    if (ready) {
      save.quests['warden-old-lens'] = { state: 'active', kills: 0 }
      save.inventory.pack.push({ itemId: 'old-lens', enhancement: 0, quantity: 8 })
    }
    await loadSave(page, { ...save, player: { mapId: 'port', x: 13, y: 9 } })
    await clickNpc(page, 'port-lamplighter')
    const dialog = page.getByRole('dialog', { name: '任務' })
    const lens = dialog.locator('[data-quest-id="warden-old-lens"]')
    const button = lens.getByRole('button', { name: action + '守在風口' })
    await expect(dialog.locator('[data-quest-id="warden-salt-glass"]')).toHaveAttribute('data-status', 'done')
    await expect(button).toBeInViewport({ ratio: 1 })
    await button.click()
    await expect(lens).toHaveAttribute('data-status', ready ? 'done' : 'active')
    if (ready) expect((await snapshotOf(page)).inventory.pack.filter(entry => entry.item.id === 'warden-beacon-ring')).toHaveLength(1)
  })
}

test('引燈港商人在窄視窗可篩選海岸、追蹤並製作鹽晶長弓', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 })
  const save = zoneFixture('ashhunter', 'shoal')
  await loadSave(page, {
    ...save, player: { mapId: 'port', x: 8, y: 7 },
    inventory: { ...save.inventory, gold: 10_000, pack: [
      { itemId: 'brine-shell', quantity: 5 }, { itemId: 'ray-fin', quantity: 5 },
    ] },
  })
  await clickNpc(page, 'port-merchant')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('製作').click()
  await button('海岸').click()
  const list = page.getByRole('group', { name: '製作配方' })
  await expect(list.getByRole('button')).toHaveCount(36)
  await button('可製作').click()
  await button('選擇鹽晶長弓').click()
  await button('追蹤配方').click()
  await expect.poll(async () => (await snapshotOf(page)).trackedRecipeId).toBe('shoal-bow')
  await expect(button('製作鹽晶長弓')).toBeInViewport({ ratio: 1 })
  await button('製作鹽晶長弓').click()
  await expect.poll(async () => (await snapshotOf(page)).inventory.gold).toBe(2400)
  expect((await snapshotOf(page)).inventory.pack).toMatchObject([{ item: { id: 'shoal-bow' }, quantity: 1 }])
})

function expedition(mapId: string, x: number, y: number) {
  return {
    ...zoneFixture('warden', mapId === 'cistern' ? 'sluice' : mapId),
    player: { mapId, x, y },
    companions: [{ kind: 'merc-port-arbalist', power: 4, hp: 3345, remainingMs: 120000 }],
  }
}

const dockToSluice = world.maps.dock.portals
  .filter(portal => portal.to === 'sluice')
  .map((enter, index) => {
    const back = world.maps.sluice.portals.find(portal => portal.to === 'dock' && portal.arrival.x === enter.at.x)!
    const [width, height] = index === 0 ? [1280, 720] : [960, 540]
    return { enter, back, width, height }
  })

for (const { enter, back, width, height } of dockToSluice) {
  test(`從船塢第 ${enter.at.x} 欄進危險區，水道第 ${enter.arrival.x} 欄重載後帶同伴原路返回`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await loadSave(page, expedition('dock', back.arrival.x, back.arrival.y))
    expect(await snapshotOf(page)).toMatchObject({ mapId: 'dock', deathGrade: 'normal', character: { level: 55 } })
    await walkThroughPortal(page, enter.at, 'sluice')
    await expect.poll(() => messagesOf(page)).toContain('進入逆潮水道　·　危險區')
    expect((await snapshotOf(page)).player).toMatchObject(enter.arrival)
    await page.reload()
    await enterSelectedCharacter(page)
    await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
    expect(await snapshotOf(page)).toMatchObject({
      mapId: 'sluice', player: enter.arrival, deathGrade: 'danger',
      companions: [{ kind: 'merc-port-arbalist', pending: false }],
    })
    await walkThroughPortal(page, back.at, 'dock')
    // 船塢是大陸的一塊，快照用大陸座標。
    expect(await snapshotOf(page)).toMatchObject({ player: await worldPoint(page, 'dock', back.arrival), deathGrade: 'normal' })
  })
}

const sluiceZone = trainingZones.find(zone => zone.id === 'sluice')!
const valveBossMapId = sluiceZone.maps.find(({ mapId }) => world.maps[mapId].bossSpawns.some(spawn => spawn.kind === 'valve-colossus'))!.mapId
const valveBossStand = beside(world.maps[valveBossMapId], spawnOf(valveBossMapId, 'valve-colossus'))

test('閘心巨像的施法預告同時標示地面範圍與招式名稱', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await loadSave(page, expedition(valveBossMapId, valveBossStand.x, valveBossStand.y))
  await page.evaluate(() => window.__ember!.forceRandom(0))
  await clickTile(page, (await snapshotOf(page)).monsters.find(m => m.kind === 'valve-colossus')!)
  await page.waitForFunction(() => window.__ember!.hud().warning.tiles.length > 0, undefined, { timeout: 30000 })
  await expect.poll(() => messagesOf(page)).toContain('閘心巨像開始施放閘心噴流，快離開範圍')
})

const towerZone = trainingZones.find(zone => zone.id === 'tower')!
const towerBossMapId = towerZone.maps.find(({ mapId }) => world.maps[mapId].bossSpawns.some(spawn => spawn.kind === 'last-watchman'))!.mapId
const towerStart = { x: towerLookout.x, y: towerLookout.y - 7 }

function towerJourney() {
  const base = zoneFixture('warden', 'tower')
  const save = {
    ...base,
    character: { ...base.character, level: 70, highestLevel: 70, unspentPoints: 5 },
    player: { mapId: towerBossMapId, ...towerStart },
    companions: [{ kind: 'merc-port-arbalist', power: 4, hp: 3345, remainingMs: 120000 }],
  }
  return save
}

for (const [width, height] of [[1280, 720], [960, 540]]) {
  test(`沿燈塔岔路前往望海臺，重載後仍有五格同伴名額 ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await loadSave(page, towerJourney())
    await expect(page.getByTestId('companion-slots')).toHaveText('名額 1 / 5')
    await walkTo(page, towerLookout)
    expect((await snapshotOf(page)).monsters.find(m => m.boss)).toMatchObject({ kind: 'last-watchman', mode: 'idle' })
    await page.reload()
    await enterSelectedCharacter(page)
    expect(await snapshotOf(page)).toMatchObject({ mapId: towerBossMapId, character: { level: 70 }, player: towerLookout })
    await expect(page.getByTestId('companion-slots')).toHaveText('名額 1 / 5')
  })
}

test('逆潮水道南端進回燈塔，走回水道仍在同一欄', async ({ page }) => {
  const enter = gateTo('sluice', 'tower')
  const back = gateTo('tower', 'sluice')
  const save = expedition('tower', enter.arrival.x, enter.arrival.y)
  await loadSave(page, { ...save, player: { mapId: 'sluice', ...back.arrival } })
  await walkThroughPortal(page, enter.at, 'tower')
  expect(await snapshotOf(page)).toMatchObject({ player: enter.arrival, deathGrade: 'danger' })
  await walkThroughPortal(page, back.at, 'sluice')
  expect(await snapshotOf(page)).toMatchObject({ player: back.arrival, deathGrade: 'danger' })
})
