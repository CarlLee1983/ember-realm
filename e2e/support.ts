import { expect, type Page } from '@playwright/test'
import { hotbarSize } from '../src/data/hotbar'
import { continentLayoutVersion, dungeonLayoutVersion, mineLayoutVersion, saveVersion, sluiceLayoutVersion, templeLayoutVersion, towerLayoutVersion } from '../src/core/save'
import { gateTo } from '../src/core/test-places'
import { world } from '../src/data/world'

/** 存檔裡全空的快捷欄（兩頁共 16 格）。 */
export const emptyHotbar = Array.from({ length: hotbarSize }, () => null)

/** 守爐衛建角時就學會的技能；存檔 fixture 的 learnedSkills 用它。 */
export const starterSkills = ['flame-strike', 'ash-ward']

export async function openGame(page: Page) {
  await page.goto('/')
  await page.waitForFunction(() => window.__ember?.snapshot().timeMs !== undefined)
}

export async function enterSelectedCharacter(page: Page) {
  const selector = page.getByRole('dialog', { name: '選擇角色', exact: true })
  await selector.getByRole('button', { name: '進入世界', exact: true }).click()
  await page.waitForFunction(() => window.__ember?.snapshot().timeMs !== undefined)
}

export async function addPoints(page: Page, attribute: '力量' | '敏捷' | '體質' | '智力' | '精神', count: number) {
  const plus = page.getByRole('button', { name: `增加${attribute}` })
  for (let i = 0; i < count; i++) await plus.click()
}

type PointPlan = readonly (readonly ['力量' | '敏捷' | '體質' | '智力' | '精神', number])[]

/** 各職業建角時把點數分完的配法；守爐衛配成力 14、敏 10、體 12、智 8、精 8，既有的存檔與數值斷言都沿用這組。 */
export const pointPlans: Readonly<Record<string, PointPlan>> = {
  warden: [['力量', 4], ['敏捷', 2], ['體質', 2], ['智力', 2], ['精神', 2]],
  ashhunter: [['力量', 2], ['敏捷', 4], ['體質', 2], ['智力', 2], ['精神', 2]],
  flamespeaker: [['敏捷', 2], ['體質', 2], ['智力', 6], ['精神', 6]],
  smokewalker: [['力量', 4], ['敏捷', 4], ['體質', 2], ['智力', 2], ['精神', 2]],
  bladedancer: [['力量', 5], ['敏捷', 4], ['體質', 5]],
  lampbearer: [['力量', 3], ['敏捷', 2], ['體質', 3], ['智力', 4], ['精神', 3]],
}

/** 建角表單的名稱與職業可以獨立修改。 */
export async function submitName(page: Page, name: string) {
  await page.getByLabel('角色名稱').fill(name)
}

export async function chooseClass(page: Page, classId: string) {
  await page.getByTestId(`class-${classId}`).click()
}

/** 填好名稱、選好職業，保留手動配點。 */
export async function reachPoints(page: Page, classId = 'warden', name = '艾倫') {
  await submitName(page, name)
  await chooseClass(page, classId)
}

/** 建出指定職業的角色並確認（預設守爐衛）。 */
export async function createCharacter(page: Page, name = '艾倫', classId = 'warden') {
  await reachPoints(page, classId, name)
  await page.getByRole('button', { name: '推薦配點' }).click()
  await page.getByRole('button', { name: '進入世界' }).click()
  await expect(page.getByRole('dialog', { name: '建立角色' })).toBeHidden()
}

export async function enterTown(page: Page) {
  await openGame(page)
  await createCharacter(page)
}

/** 觀察入口要等美術載完、場景建好才出現，所以先等它；頁面剛好在重新載入（匯入存檔）時，執行環境被丟掉就重試。 */
export async function snapshotOf(page: Page) {
  for (let attempt = 0; ; attempt++) {
    try {
      await page.waitForFunction(() => window.__ember !== undefined)
      return await page.evaluate(() => window.__ember!.snapshot())
    } catch (error) {
      if (attempt >= 5 || !(error instanceof Error) || !error.message.includes('Execution context was destroyed')) throw error
    }
  }
}

/** 城鎮南邊城門的場景切換點（通往野外，落在野外北端的入口）。 */
export const townGate = { x: 11, y: 19 }
/** 野外北端的入口落腳點、回城鎮的切換點，以及最南端通往地城 1F 南口的切換點。 */
const field = world.maps.field!
export const fieldEntrance = field.entrance!
export const fieldNorthGate = gateTo('field', 'town').at
export const fieldSouthGate = field.portals.filter(portal => portal.to === 'dungeon').at(-1)!.at

/** 點擊場景切換點所在的格子，等角色走上去、核心換到 mapId、畫面也重畫成那張地圖。 */
export async function walkThroughPortal(page: Page, portal: { x: number; y: number }, mapId: string) {
  const { mapId: from, spaceId } = await snapshotOf(page)
  // 相鄰戶外區域沒有傳送，點進下一區一格並等角色走完。
  const arrival = spaceId === 'overland' && (
    from === 'town' && mapId === 'field' ? fieldEntrance
      : (from === 'ferry' && mapId === 'wastes') || (from === 'field' && mapId === 'ferry') ? { x: 11, y: 1 }
      : from === 'field' && mapId === 'town' ? { x: 11, y: 18 } : null)
  await clickTile(page, await worldPoint(page, arrival ? mapId : from, arrival || portal))
  await expect.poll(async () => (await snapshotOf(page)).mapId, { timeout: 15_000 }).toBe(mapId)
  await expect.poll(async () => (await snapshotOf(page)).player.destination).toBeNull()
  await expect.poll(() => page.evaluate(() => window.__ember!.drawnMapId())).toBe(mapId)
}

/** 在選項視窗按「全部設為 1」再關上視窗：新遊戲的倍率預設是 10／10／3，要斷言基礎數值的測試先呼叫它。 */
/** 沒穿任何裝備、彈藥欄是空的；存檔 fixture 的 inventory 用 `{ gold, pack, ...noGear }`。 */
export const noGear = {
  equipment: { weapon: [null], offhand: [null], head: [null], body: [null], hands: [null], feet: [null], cloak: [null], necklace: [null], ring: [null, null] },
  ammo: null,
}

export async function useBaseRates(page: Page) {
  await page.keyboard.press('KeyO')
  const options = page.getByRole('dialog', { name: '選項' })
  await options.getByRole('button', { name: '全部倍率設為 1' }).click()
  await page.keyboard.press('KeyO')
  await expect(options).toBeHidden()
}

/**
 * 重新載入成一個野外入口的守爐衛：1 級、離升級還差 10 點經驗、經驗倍率 28，
 * 打倒一隻灰燼甲蟲（0.5 × 28 = 14 點）就升到 2 級、剩 4 點；1 到 2 級要 1,500 點，從零開始打太久。
 */
export async function startNearLevelUp(page: Page) {
  const save = {
    version: saveVersion,
    continentLayoutVersion,
    savedAt: '2026-12-01T08:00:00.000Z',
    character: { name: '艾倫', classId: 'warden', level: 1, highestLevel: 1, exp: 1490, unspentPoints: 0, essenceUsed: 0, hp: 110, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
    player: { mapId: 'field', ...fieldEntrance },
    inventory: { gold: 0, pack: [], ...noGear },
    storage: [],
    learnedSkills: starterSkills,
    hotbar: emptyHotbar,
    companions: [],
    form: null,
    groundItems: [],
    visitedSettlements: ['ember-hearth'],
    bossRespawns: {},
    quests: {},
    casualMode: false,
    muted: false,
    rates: { exp: 28, gold: 1, drop: 1 },
  }
  // 先等兩個畫面幀：前一步（例如改倍率）排定的存檔在下一幀才寫，晚於這裡寫入就會把存檔 fixture 蓋掉。
  await page.evaluate(
    text =>
      new Promise<void>(resolve => {
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            localStorage.setItem('ember-realm:adventure', text)
            resolve()
          }),
        )
      }),
    JSON.stringify(save),
  )
  await page.reload()
  await enterSelectedCharacter(page)
  await waitForScene(page)
}

// 讀檔後逐幀等遊戲時間推進，讓鏡頭就位。素材解碼與慢幀都計入同一個測試時限。
async function waitForScene(page: Page) {
  await page.waitForFunction(() => (window.__ember?.snapshot().timeMs ?? 0) > 200)
}

/** 守爐衛的存檔 fixture：1 級、空背包、沒穿裝備、倍率全 1、站在城鎮出生點；overrides 逐欄覆蓋（`character`、`inventory` 等整個換掉）。 */
export function wardenSave(overrides: Readonly<Record<string, unknown>> = {}) {
  return {
    version: saveVersion,
    continentLayoutVersion,
    dungeonLayoutVersion,
    mineLayoutVersion,
    templeLayoutVersion,
    sluiceLayoutVersion,
    towerLayoutVersion,
    savedAt: '2026-12-01T08:00:00.000Z',
    character: { name: '阿水', classId: 'warden', level: 1, highestLevel: 1, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 110, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
    player: { mapId: 'town', x: 11, y: 9 },
    inventory: { gold: 0, pack: [], ...noGear },
    storage: [],
    learnedSkills: starterSkills,
    hotbar: emptyHotbar,
    companions: [],
    form: null,
    groundItems: [],
    visitedSettlements: ['ember-hearth'],
    bossRespawns: {},
    quests: {},
    casualMode: false,
    muted: false,
    rates: { exp: 1, gold: 1, drop: 1 },
    ...overrides,
  }
}

/**
 * 把存檔寫進 localStorage 再重新載入成這個存檔的遊戲，等場景跑過幾幀（鏡頭就位，點擊座標換算才準）。
 * scenario 是 `src/dev-scenarios.ts` 的 E2E 情境名稱（網址 ?scenario=<名稱>）；不給就用正式世界。
 */
export async function loadSave(page: Page, save: object, scenario?: string) {
  const url = scenario === undefined ? '/' : `/?scenario=${scenario}`
  await page.goto(url)
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), ['ember-realm:adventure', JSON.stringify(save)] as const)
  await page.reload()
  await enterSelectedCharacter(page)
  await waitForScene(page)
}

/** 點 NPC 所在的格子（NPC 站著不動，位置取自核心快照），角色會走過去互動。 */
export async function clickNpc(page: Page, id: string) {
  const npc = (await snapshotOf(page)).npcs.find(other => other.id === id)
  if (!npc) throw new Error(`這張地圖沒有 NPC ${id}`)
  await clickTile(page, npc)
}

/** 訊息欄目前所有訊息。 */
export const messagesOf = (page: Page) => page.evaluate(() => window.__ember!.messages())

/** 建角後從城鎮出生點走出南邊城門，進入野外。 */
export async function enterField(page: Page) {
  await enterTown(page)
  await walkThroughPortal(page, townGate, 'field')
}

/** 點格子 tile 上的地面（或站在上面的怪物），回傳點擊的瀏覽器座標。 */
export async function clickTile(page: Page, tile: { x: number; y: number }) {
  const point = await page.evaluate(target => window.__ember!.clientPointOf(target), tile)
  await page.mouse.click(point.x, point.y)
}

/** 點地面走到 tile，等角色走到停下。 */
export async function walkTo(page: Page, tile: { x: number; y: number }) {
  await clickTile(page, tile)
  await expect.poll(async () => (await snapshotOf(page)).player, { timeout: 15_000 }).toMatchObject({ ...tile, destination: null })
}

/** 怪物會巡邏。等玩家完成選擇指令，點擊前才取得當幀的目標和畫面座標。 */
export async function clickNearestMonster(page: Page, kind?: string) {
  const target = await page.evaluate(kind => {
    const scene = window.__ember!
    const { player, monsters } = scene.snapshot()
    const distance = (m: { x: number; y: number }) => Math.hypot(m.x - player.x, m.y - player.y)
    const nearest = monsters.filter(m => !kind || m.kind === kind).sort((a, b) => distance(a) - distance(b))[0]
    if (!nearest) throw new Error('場上沒有怪物可打')
    return { id: nearest.id, count: monsters.length, ...scene.clientPointOf(nearest) }
  }, kind)
  await page.mouse.click(target.x, target.y - 5)
  return target
}

/** 點最近的怪（可限定種類），等到同一隻被打倒且畫面已呈現最後一刀。 */
export async function defeatNearestMonster(page: Page, kind?: string) {
  const kills = async () => (await messagesOf(page)).filter(line => line.startsWith('你擊倒了')).length
  const before = await kills()
  const target = await clickNearestMonster(page, kind)
  await expect.poll(async () => {
    const { monsters } = await snapshotOf(page)
    return { count: monsters.length, alive: monsters.some(m => m.id === target.id) }
  }, { timeout: 30_000 }).toEqual({ count: target.count - 1, alive: false })
  // 核心先移除怪物。命中聲、擊倒訊息與升級提示要到接觸幀才出現。
  await expect.poll(kills).toBeGreaterThan(before)
}

/** 點地上的掉落物（走過去撿起）；點擊位置由畫面提供，同格多件掉落物時才不會點錯。 */
export async function clickGroundItem(page: Page, id: number) {
  const point = await page.evaluate(target => window.__ember!.clientPointOfGroundItem(target), id)
  if (!point) throw new Error(`地上沒有編號 ${id} 的掉落物`)
  await page.mouse.click(point.x, point.y)
}

/** 做完 act 之後，等模擬時間再走 300 ms，角色的位置仍沒變，代表點擊沒有穿透成移動。 */
export async function expectPlayerStaysStill(page: Page, act: () => Promise<void>) {
  const before = await page.evaluate(() => window.__ember!.snapshot())
  await act()
  await expect
    .poll(() => page.evaluate(() => window.__ember!.snapshot().timeMs))
    .toBeGreaterThan(before.timeMs + 300)
  expect(await page.evaluate(() => window.__ember!.snapshot().player)).toEqual(before.player)
}

/** 背包以選取的道具顯示詳情與操作。 */
export async function selectPackItem(page: Page, name: string) {
  await page.getByRole('dialog', { name: '背包' }).getByRole('button', { name, exact: true }).click()
}

/** 存檔與關卡資料用區域座標，畫面與即時快照用世界座標。 */
export function worldPoint(page: Page, mapId: string, tile: { x: number; y: number }) {
  return page.evaluate(({ mapId, tile }) => window.__ember!.worldPoint(mapId, tile), { mapId, tile })
}

export async function importFile(page: Page, save: object) {
  await page.getByLabel('匯入存檔').evaluate((input: HTMLInputElement, text: string) => {
    const files = new DataTransfer()
    files.items.add(new File([text], 'import.json', { type: 'application/json' }))
    input.files = files.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }, JSON.stringify(save))
}

export async function seedLargePrevious(page: Page, kind: 'corrupt' | 'legacy' | 'conflict' | 'temporary') {
  await page.goto('/detail/ui/guard.png')
  await page.evaluate(({ k, kind }) => {
    // 以實際可寫的最大長度為基準，避免假設瀏覽器採用的字元計價方式。
    let low = 0
    let high = 16 * 1024 * 1024
    while (high - low > 4096) {
      const size = Math.floor((high + low) / 2)
      try {
        localStorage.setItem(k, 'x'.repeat(size))
        low = size
      } catch (error) {
        if (!(error instanceof DOMException) || error.name !== 'QuotaExceededError') throw error
        high = size
      }
    }
    // 三份 28% 的舊檔只在釋放臨時空間後放得下，三份 40% 的舊檔則始終放不下。
    const padding = 'x'.repeat(Math.floor(low * (kind === 'temporary' ? 0.28 : 0.4)))
    localStorage.setItem(k, kind === 'corrupt' ? padding : JSON.stringify({ version: 7, padding }))
    if (kind === 'temporary') localStorage.setItem('temporary', padding)
    if (kind === 'conflict') localStorage.setItem(k + '.legacy', '{"version":1}')
  }, { k: 'ember-realm:save', kind })
}
