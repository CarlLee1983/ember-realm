import { expect, test, type Page } from '@playwright/test'
import { importFile, seedLargePrevious, enterSelectedCharacter, createCharacter, loadSave, snapshotOf, walkTo, worldPoint, wardenSave } from './support'

const key = 'ember-realm:adventure'

// 匯入或接手後，確認選角預設的角色正是預期的存檔。
async function enterCharacter(page: Page, name: string) {
  await enterSelectedCharacter(page)
  expect((await snapshotOf(page)).character?.name).toBe(name)
}

test('第二個分頁必須等原分頁離開，重新載入後才能接續最後進度', async ({ page, context }) => {
  await loadSave(page, wardenSave())
  const other = await context.newPage()
  await other.goto('/')
  await expect(other.getByRole('alert')).toContainText('另一個分頁')
  expect(await other.evaluate(() => !!window.__ember)).toBe(false)
  await page.close({ runBeforeUnload: true })
  await expect.poll(() => other.evaluate(k => JSON.parse(localStorage.getItem(k)!).savedAt, key)).not.toBe(wardenSave().savedAt)
  await other.getByRole('button', { name: '重新載入' }).click()
  await enterCharacter(other, '阿水')
})

test('缺少分頁鎖時不啟動遊戲，也不會嘗試讀檔', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'locks', { value: undefined })
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('不應讀取') } })
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('無法鎖定存檔')
  expect(await page.evaluate(() => !!window.__ember)).toBe(false)
})

test('無法讀取本機儲存空間時提示玩家，不把讀檔失敗當成新遊戲', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError') } })
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('儲存空間')
  expect(await page.evaluate(() => !!window.__ember)).toBe(false)
})

test('備份舊檔時容量不足，停止啟動並保留主檔原文', async ({ page }) => {
  const raw = '{"version": 7}'
  await page.addInitScript(({ key, raw }) => {
    localStorage.setItem(key, raw)
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }
  }, { key, raw })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('儲存空間不足')
  expect(await page.evaluate(k => [localStorage.getItem(k), localStorage.getItem(k + '.legacy')], key)).toEqual([raw, null])
  expect(await page.evaluate(() => !!window.__ember)).toBe(false)
})

test('未取得鎖的外部程式改寫新版主檔，離頁保存也不得蓋掉新內容', async ({ page }) => {
  await loadSave(page, wardenSave())
  const replacement = JSON.stringify(wardenSave({ muted: true }))
  await page.evaluate(({ key, replacement }) => {
    localStorage.setItem(key, replacement)
    window.dispatchEvent(new PageTransitionEvent('pagehide'))
  }, { key, replacement })
  expect(await page.evaluate(k => localStorage.getItem(k), key)).toBe(replacement)
  await expect(page.getByRole('alert')).toContainText('存檔已變更')
})

test('從快取回到舊分頁時重新讀取新進度，不能繼續執行舊局', async ({ page }) => {
  await loadSave(page, wardenSave())
  await page.evaluate(({ key, replacement }) => {
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
    localStorage.setItem(key, replacement)
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
  }, { key, replacement: JSON.stringify(wardenSave({ muted: true })) })
  await enterSelectedCharacter(page)
  await page.waitForFunction(() => window.__ember?.snapshot().muted === true)
})

test('隱藏時立即存檔，頁面恢復可見前不推進時間', async ({ page }) => {
  await loadSave(page, wardenSave())
  const before = await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    return window.__ember!.snapshot().timeMs
  })
  const savedAt = await page.evaluate(k => JSON.parse(localStorage.getItem(k)!).savedAt, key)
  expect(savedAt).not.toBe(wardenSave().savedAt)
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 300)))
  expect((await snapshotOf(page)).timeMs).toBe(before)
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(before)
})

test('從選項匯入後立刻重新載入，離頁保存不會寫回原角色', async ({ page }) => {
  await loadSave(page, wardenSave())
  await page.keyboard.press('KeyO')
  const imported = wardenSave({ character: { ...wardenSave().character, name: '安琪' } })
  page.once('dialog', dialog => dialog.accept())
  await importFile(page, imported)
  await enterCharacter(page, '安琪')
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)!).character.name, key)).toBe('安琪')
})

test('匯入時容量不足不重載，舊局的離頁寫入也已停用', async ({ page }) => {
  await loadSave(page, wardenSave())
  await walkTo(page, await worldPoint(page, 'town', { x: 11, y: 10 }))
  await page.keyboard.press('KeyO')
  const original = await page.evaluate(k => {
    const old = localStorage.getItem(k)
    const setItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      Storage.prototype.setItem = setItem
      throw new DOMException('full', 'QuotaExceededError')
    }
    return old
  }, key)
  expect(JSON.parse(original!).player.y).toBe(9)
  page.once('dialog', dialog => dialog.accept())
  await importFile(page, wardenSave({ character: { ...wardenSave().character, name: '小安' } }))
  await expect(page.getByRole('alert')).toContainText('儲存空間不足')
  const rescue = await downloadRecovery(page, '匯出未存進度')
  expect(JSON.parse(rescue!)).toMatchObject({ character: { name: '阿水' }, player: { mapId: 'town', x: 11, y: 10 } })
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  expect(await page.evaluate(k => localStorage.getItem(k), key)).toBe(original)
})

test('兩個分頁同時重載仍然只有一個可玩，接手者取得最新主檔', async ({ page, context }) => {
  await loadSave(page, wardenSave())
  const other = await context.newPage()
  await other.goto('/')
  await expect(other.getByRole('alert')).toContainText('另一個分頁')
  await Promise.all([page.reload(), other.reload()])
  const states = await Promise.all([page, other].map(async tab => {
    const selector = tab.getByRole('dialog', { name: '選擇角色' })
    const blocked = tab.getByRole('alert').filter({ hasText: '另一個分頁' })
    await selector.or(blocked).waitFor()
    if (await blocked.isVisible()) {
      expect(await tab.evaluate(() => !!window.__ember)).toBe(false)
      return null
    }
    await enterSelectedCharacter(tab)
    return (await snapshotOf(tab)).character?.name
  }))
  expect(states.filter(Boolean)).toEqual(['阿水'])
})

test('主檔損壞只複製原文，重新整理後仍提示建角且保留主檔', async ({ page }) => {
  const raw = '{壞掉'
  await page.goto('/')
  await page.evaluate(({ key, raw }) => localStorage.setItem(key, raw), { key, raw })
  await page.reload()
  expect((await snapshotOf(page)).character).toBeNull()
  await expect(page.getByRole('alert')).toContainText('已備份原檔')
  await page.reload()
  expect((await snapshotOf(page)).character).toBeNull()
  await expect(page.getByRole('alert')).toContainText('已備份原檔')
  expect(await page.evaluate(k => [localStorage.getItem(k), localStorage.getItem(k + '.corrupt')], key)).toEqual([raw, raw])
})

test('舊版保留位置有另一份時等待玩家確認，離頁時不動兩份原文', async ({ page }) => {
  const raw = '{"version": 7}'
  const kept = '{"version": 1}'
  await page.goto('/')
  await page.evaluate(({ key, raw, kept }) => {
    localStorage.setItem(key, raw)
    localStorage.setItem(key + '.legacy', kept)
  }, { key, raw, kept })
  await page.reload()
  expect((await snapshotOf(page)).character).toBeNull()
  await expect(page.getByLabel('取代已保留的舊版存檔')).not.toBeChecked()
  await page.getByLabel('角色名稱').fill('秋風')
  await page.getByRole('button', { name: '推薦配點' }).click()
  await expect(page.locator('.forge-entry footer [role=status]')).toHaveText('尚未確認是否取代舊檔')
  await expect(page.getByRole('button', { name: '進入世界' })).toBeDisabled()
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  expect(await page.evaluate(k => [localStorage.getItem(k), localStorage.getItem(k + '.legacy')], key)).toEqual([raw, kept])
})

const previous = 'ember-realm:save'

test('首次沿用舊 v8 和備份，舊分頁之後定時寫入不再影響新版', async ({ page, context }) => {
  const old = await context.newPage()
  await old.goto('/detail/ui/guard.png')
  const raw = JSON.stringify(wardenSave())
  await old.evaluate(({ previous, raw }) => {
    localStorage.setItem(previous, raw)
    localStorage.setItem(previous + '.legacy', '{"version": 3}')
    localStorage.setItem(previous + '.corrupt', '{壞掉')
  }, { previous, raw })
  await page.goto('/')
  await enterCharacter(page, '阿水')
  expect(await page.evaluate(k => [localStorage.getItem(k), localStorage.getItem(k + '.legacy'), localStorage.getItem(k + '.corrupt')], key))
    .toEqual([raw, '{"version": 3}', '{壞掉'])
  await page.keyboard.press('KeyO')
  page.once('dialog', dialog => dialog.accept())
  await importFile(page, wardenSave({ character: { ...wardenSave().character, name: '小安' } }))
  await enterCharacter(page, '小安')
  expect(await old.evaluate(k => localStorage.getItem(k), previous)).toBe(raw)
  const later = JSON.stringify(wardenSave({ muted: true }))
  await old.evaluate(({ previous, later }) => localStorage.setItem(previous, later), { previous, later })
  await page.reload()
  await enterCharacter(page, '小安')
  expect(await old.evaluate(k => localStorage.getItem(k), previous)).toBe(later)
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)!).savedAt, key)).not.toBe(wardenSave().savedAt)
})

async function holdImport(page: Page) {
  await page.evaluate(text => {
    const read = File.prototype.text
    File.prototype.text = function () {
      File.prototype.text = read
      return new Promise(resolve => {
        window.addEventListener('finish-read', event => {
          event.preventDefault()
          resolve(text)
        }, { once: true })
      })
    }
  }, JSON.stringify(wardenSave()))
  await importFile(page, {})
}

async function finishImport(page: Page) {
  const handled = await page.evaluate(() => !window.dispatchEvent(new Event('finish-read', { cancelable: true })))
  expect(handled).toBe(true)
}

test('改選檔案後，先前尚未完成的讀取不能取代新選擇', async ({ page }) => {
  await page.goto('/')
  await snapshotOf(page)
  await holdImport(page)
  await importFile(page, { version: 1 })
  await expect(page.getByRole('status')).toContainText('版本不符')
  await finishImport(page)
  expect(await page.evaluate(k => localStorage.getItem(k), key)).toBeNull()
})

test('建角完成後，先前的匯入欄位不可再寫入', async ({ page }) => {
  await page.goto('/')
  await snapshotOf(page)
  await holdImport(page)
  await createCharacter(page)
  const saved = () => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null')?.character.name, key)
  expect((await snapshotOf(page)).character?.name).toBe('艾倫')
  await finishImport(page)
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  expect(await saved()).toBe('艾倫')
})

test('從建角返回選角時，換頁完成前也要取消尚未讀完的匯入', async ({ page }) => {
  const original = JSON.stringify(wardenSave({ muted: true }))
  await page.goto('/detail/ui/guard.png')
  await page.evaluate(({ key, original }) => localStorage.setItem(key, original), { key, original })
  await page.goto('/')
  await page.getByRole('button', { name: '建立角色' }).click()
  await snapshotOf(page)
  await holdImport(page)
  const downloads: string[] = []
  page.on('download', file => downloads.push(file.suggestedFilename()))
  // 同一個事件迴圈內結束讀檔，確保換頁前就執行了匯入回呼。
  const effects = await page.getByRole('button', { name: '返回選角' }).evaluate(async (button: HTMLButtonElement) => {
    let prompted = false
    window.confirm = () => { prompted = true; return false }
    button.click()
    const read = !window.dispatchEvent(new Event('finish-read', { cancelable: true }))
    await Promise.resolve()
    return { read, prompted }
  })
  expect(effects).toEqual({ read: true, prompted: false })
  await expect(page.getByRole('dialog', { name: '選擇角色' })).toBeVisible()
  expect(downloads).toEqual([])
  expect(await page.evaluate(k => localStorage.getItem(k), key)).toBe(original)
  expect(await page.evaluate(() => localStorage.getItem('ember-realm:roster'))).toBeNull()
})

test('關閉選項後，即使再開啟也不能套用先前的匯入', async ({ page }) => {
  await loadSave(page, wardenSave({ muted: true }))
  await page.keyboard.press('KeyO')
  await holdImport(page)
  await page.keyboard.press('KeyO')
  await expect(page.getByLabel('匯入存檔')).toHaveCount(0)
  await page.keyboard.press('KeyO')
  await finishImport(page)
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)!).muted, key)).toBe(true)
})

test('匯入超過 5 MiB 的檔案時，開啟文字之前即拒絕', async ({ page }) => {
  await page.goto('/')
  await snapshotOf(page)
  await page.evaluate(() => { File.prototype.text = async () => { throw new Error('不應讀取') } })
  await importFile(page, { large: 'x'.repeat(5 * 1024 * 1024) })
  await expect(page.getByRole('status')).toContainText('5 MiB')
  expect(await page.evaluate(k => localStorage.getItem(k), key)).toBeNull()
})

test('首次讀到舊版保留衝突，必須勾選且驗證通過才可匯入並取代備份', async ({ page }) => {
  const raw = '{"version": 7}'
  const kept = '{"version": 1}'
  await page.goto('/detail/ui/guard.png')
  await page.evaluate(({ previous, raw, kept }) => {
    localStorage.setItem(previous, raw)
    localStorage.setItem(previous + '.legacy', kept)
  }, { previous, raw, kept })
  await page.goto('/')
  await snapshotOf(page)
  const pair = (k: string) => page.evaluate(k => [localStorage.getItem(k), localStorage.getItem(k + '.legacy')], k)
  await importFile(page, wardenSave())
  await expect(page.getByRole('status')).toContainText('請先確認')
  expect(await pair(key)).toEqual([raw, kept])
  await page.getByLabel('取代已保留的舊版存檔').check()
  await importFile(page, { version: 1 })
  await expect(page.getByRole('status')).toContainText('版本不符')
  expect(await pair(key)).toEqual([raw, kept])
  await importFile(page, wardenSave())
  await enterCharacter(page, '阿水')
  expect((await pair(key))[1]).toBe(raw)
  expect(await pair(previous)).toEqual([raw, kept])
})

test('存檔包含無法還原的裝備數量或繼承屬性，匯入失敗並逐字保留原檔', async ({ page }) => {
  await loadSave(page, wardenSave())
  await page.keyboard.press('KeyO')
  const original = await page.evaluate(k => localStorage.getItem(k), key)
  for (const item of [{ itemId: 'hearth-ring', quantity: 4294967296 }, { itemId: 'constructor', quantity: 1 }]) {
    const message = page.getByRole('dialog', { name: '選項' }).getByRole('status')
    await importFile(page, wardenSave({ inventory: { ...wardenSave().inventory, pack: [{ ...item, enhancement: 0 }] } }))
    await expect(message).toContainText('存檔內容不正確')
    expect(await page.evaluate(k => localStorage.getItem(k), key)).toBe(original)
    await page.keyboard.press('KeyO')
    await page.keyboard.press('KeyO')
  }
})

test('舊壞檔占四成配額而第三份放不下時，仍可匯入並獨立保留原文', async ({ page }) => {
  await seedLargePrevious(page, 'corrupt')
  await page.goto('/')
  await snapshotOf(page)
  await expect(page.getByRole('alert')).toContainText('已備份原檔')
  await importFile(page, wardenSave())
  await enterCharacter(page, '阿水')
  expect(await page.evaluate(({ previous, key }) => {
    const original = localStorage.getItem(previous)
    return original !== null && localStorage.getItem(key + '.corrupt') === original
  }, { previous, key })).toBe(true)
})

test('完全無法搬移時仍能匯出原始檔案，重載前不刪除任何存檔', async ({ page }) => {
  await page.addInitScript(previous => {
    localStorage.setItem(previous, '{損壞原文')
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }
  }, previous)
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('儲存空間不足')
  await expect(page.getByRole('button', { name: '匯出原檔' })).toBeVisible()
  expect(await downloadRecovery(page, '匯出原檔')).toBe('{損壞原文')
  expect(await page.evaluate(({ previous, key }) => [localStorage.getItem(previous), localStorage.getItem(key)], { previous, key }))
    .toEqual(['{損壞原文', null])
})

async function downloadRecovery(page: Page, name: string) {
  return page.getByRole('button', { name }).evaluate(async (button: HTMLButtonElement) => {
    let text: Promise<string> | undefined
    const create = URL.createObjectURL
    URL.createObjectURL = blob => {
      if (blob instanceof Blob) text = blob.text()
      return create(blob)
    }
    button.click()
    URL.createObjectURL = create
    return text
  })
}

test('即時存檔超額仍能下載尚未寫入的進度', async ({ page }) => {
  await loadSave(page, wardenSave())
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }
  })
  await page.keyboard.press('KeyM')
  await expect(page.getByRole('alert')).toContainText('儲存空間不足')
  const raw = await downloadRecovery(page, '匯出未存進度')
  expect(JSON.parse(raw!)).toMatchObject({ muted: true, character: { name: '阿水' } })
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)!).muted, key)).toBe(false)
})

test('匯入後仍無法放下舊檔備份時，兩個主檔均保留原文', async ({ page }) => {
  const raw = '{"version":7}'
  await page.addInitScript(({ previous, key, raw }) => {
    localStorage.setItem(previous, raw)
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, text) {
      if (name === key + '.legacy') throw new DOMException('full', 'QuotaExceededError')
      write.call(this, name, text)
    }
  }, { previous, key, raw })
  await page.goto('/')
  await snapshotOf(page)
  await importFile(page, wardenSave())
  await expect(page.getByText(/儲存空間不足/)).toBeVisible()
  expect(await page.evaluate(({ previous, key }) => [localStorage.getItem(previous), localStorage.getItem(key)], { previous, key }))
    .toEqual([raw, raw])
})

test('已確認取代備份後匯入超額，停止寫入前先還原原本保留的舊檔', async ({ page }) => {
  const raw = '{"version":7}'
  const kept = '{"version":1}'
  await page.addInitScript(({ key, raw, kept }) => {
    localStorage.setItem(key, raw)
    localStorage.setItem(key + '.legacy', kept)
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, text) {
      if (name === key) throw new DOMException('full', 'QuotaExceededError')
      write.call(this, name, text)
    }
  }, { key, raw, kept })
  await page.goto('/')
  await snapshotOf(page)
  await page.getByLabel('取代已保留的舊版存檔').check()
  await importFile(page, wardenSave())
  await expect(page.getByText(/儲存空間不足/)).toBeVisible()
  expect(await page.evaluate(k => [localStorage.getItem(k), localStorage.getItem(k + '.legacy')], key)).toEqual([raw, kept])
})

test('滑鼠點建角匯入、鍵盤操作選項匯入都開啟原生選檔器，取消後不影響遊戲', async ({ page }) => {
  await page.goto('/')
  await snapshotOf(page)
  const input = page.getByLabel('匯入存檔')
  const [creation] = await Promise.all([page.waitForEvent('filechooser'), input.click()])
  await creation.setFiles([])
  await createCharacter(page)
  await page.keyboard.press('KeyO')
  await input.focus()
  await expect(input).toBeFocused()
  for (const key of ['Enter', 'Space']) {
    const [options] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), input.press(key)])
    await options.setFiles([])
  }
  expect((await snapshotOf(page)).character?.name).toBe('艾倫')
})

for (const action of ['匯入', '建角']) {
  test('舊版主檔占四成配額且已有小備份，確認取代後能' + action, async ({ page }) => {
    await seedLargePrevious(page, 'conflict')
    await page.goto('/')
    await snapshotOf(page)
    await page.getByLabel('取代已保留的舊版存檔').check()
    if (action === '匯入') {
      await importFile(page, wardenSave())
      await enterCharacter(page, '阿水')
    } else {
      await createCharacter(page)
      await page.reload()
      await enterCharacter(page, '艾倫')
    }
    expect(await page.evaluate(({ previous, key }) => {
      const original = localStorage.getItem(previous)!
      return JSON.parse(original).version === 7 && localStorage.getItem(key + '.legacy') === original
        && localStorage.getItem(previous + '.legacy') === '{"version":1}'
    }, { previous, key })).toBe(true)
  })
}

test('確認取代後主檔與還原寫入都失敗，可下載被取代前的舊檔', async ({ page }) => {
  const raw = '{"version":7}'
  const kept = '{"version":1,"先前角色":"青焰"}'
  await page.addInitScript(({ key, raw, kept }) => {
    localStorage.setItem(key, raw)
    localStorage.setItem(key + '.legacy', kept)
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, text) {
      if (name === key || (name === key + '.legacy' && text === kept)) throw new DOMException('full', 'QuotaExceededError')
      write.call(this, name, text)
    }
  }, { key, raw, kept })
  await page.goto('/')
  await snapshotOf(page)
  await page.getByLabel('取代已保留的舊版存檔').check()
  await importFile(page, wardenSave())
  await expect(page.getByText(/儲存空間不足/)).toBeVisible()
  expect(await page.evaluate(k => [localStorage.getItem(k), localStorage.getItem(k + '.legacy')], key)).toEqual([raw, raw])
  expect(await downloadRecovery(page, '匯出原檔')).toBe(kept)
})
