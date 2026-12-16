import { expect, test } from '@playwright/test'
import { createCharacter, openGame, snapshotOf } from './support'

/** 六個職業各建一次角：職業名稱、屬性、HP／MP、起手技能、快捷欄與起始配備都照職業資料。 */
const expected = [
  { classId: 'warden', className: '守爐衛', attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, hp: 110, mp: 34, skills: ['flame-strike', 'ash-ward'], weapon: null, ammo: null },
  { classId: 'ashhunter', className: '獵燼者', attributes: { str: 9, dex: 16, con: 10, int: 8, spi: 9 }, hp: 88, mp: 44, skills: ['precise-shot', 'cinder-arrow'], weapon: '灰燼短弓', ammo: '灰燼箭' },
  { classId: 'flamespeaker', className: '焰語者', attributes: { str: 5, dex: 9, con: 8, int: 17, spi: 17 }, hp: 70, mp: 70, skills: ['firebolt', 'mend'], weapon: '餘燼法杖', ammo: null },
  { classId: 'smokewalker', className: '煙行者', attributes: { str: 15, dex: 14, con: 10, int: 7, spi: 8 }, hp: 100, mp: 36, skills: ['smoke-veil', 'ambush'], weapon: '煙燼雙刃', ammo: null },
  { classId: 'bladedancer', className: '刃舞者', attributes: { str: 16, dex: 14, con: 14, int: 5, spi: 5 }, hp: 92, mp: 46, skills: ['swift-cut', 'whirl-slash'], weapon: '灰燼迴旋刃', ammo: null },
  { classId: 'lampbearer', className: '執燈者', attributes: { str: 10, dex: 8, con: 11, int: 13, spi: 13 }, hp: 84, mp: 58, skills: ['lamp-ward', 'lamp-mend'], weapon: '灰燼燈杖', ammo: null },
]

for (const entry of expected) {
  test(`建立${entry.className}：角色資訊、起手技能、快捷欄第一格與起始配備`, async ({ page }) => {
    await openGame(page)
    await createCharacter(page, '艾倫', entry.classId)

    const snapshot = await snapshotOf(page)
    expect(snapshot.character).toMatchObject({ classId: entry.classId, className: entry.className, attributes: entry.attributes, hp: entry.hp, mp: entry.mp })
    expect(snapshot.skills.map(skill => skill.id)).toEqual(entry.skills)
    expect(snapshot.hotbar[0]).toMatchObject({ kind: 'skill', skill: { id: entry.skills[0] } })
    expect(snapshot.inventory.equipment.weapon[0]?.name ?? null).toBe(entry.weapon)
    expect(snapshot.inventory.ammo?.item.name ?? null).toBe(entry.ammo)
    await page.keyboard.press('KeyC')
    await expect(page.getByTestId('info-class')).toHaveText(entry.className)
  })
}
