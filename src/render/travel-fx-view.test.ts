import type Phaser from 'phaser'
import { afterEach, expect, it, vi } from 'vitest'
import { TravelFxView } from './travel-fx-view'

vi.mock('./travel-fx-paint', () => ({ paintTravel() {} }))
afterEach(() => { vi.unstubAllGlobals() })

const home = { type: 'returned-to-settlement', at: { x: 10, y: 4 } } as const
const feet = { x: 111, y: 222 }

function setup() {
  const drawImage = vi.fn()
  const translate = vi.fn()
  const ctx = { drawImage, translate, save() {}, restore() {}, clearRect() {}, scale() {} }
  const canvas = () => ({
    width: 960, height: 540, style: {}, dataset: { stage: '' },
    setAttribute() {}, getContext: () => ctx, remove() {},
  })
  const layer = canvas()
  vi.stubGlobal('document', { createElement: vi.fn(canvas).mockReturnValueOnce(layer) })
  const source = { ...canvas(), after() {}, getBoundingClientRect() { return this } }
  const scene = {
    game: { canvas: source }, cameras: { main: { scrollX: 2, scrollY: 1, zoomX: 1, zoomY: 1 } },
    textures: { get: () => ({ getSourceImage() {} }) }, events: { once() {} },
  } as unknown as Phaser.Scene
  const view = new TravelFxView(scene)
  view.update([], 0, feet)
  return { view, layer, source, drawImage, translate }
}

it('暫停時加倍畫布解析度仍維持起手，舊畫面按比例填滿世界區', () => {
  const { view, layer, source, drawImage, translate } = setup()
  view.update([home], 50, feet)
  source.width *= 2
  source.height *= 2
  view.update([], 50, feet)
  expect(layer.dataset.stage).toBe('depart')
  expect(drawImage).toHaveBeenLastCalledWith(expect.anything(), 0, 0, 1920, 888)
  view.update([], 219, feet)
  expect(layer.dataset.stage).toBe('depart')
  view.update([], 220, feet)
  expect(layer.dataset.stage).toBe('arrive')
  // 世界落點 (10,4) 投影為 (192,224)，扣掉鏡頭偏移，和已移動的角色無關。
  expect(translate).toHaveBeenLastCalledWith(190, 223)
})

it('搭船只換位置，不畫傳送光效', () => {
  const { view, layer, drawImage } = setup()
  view.update([{ type: 'boarded-boat', at: { x: 10, y: 4 }, fromMapId: 'ferry', mapId: 'port', name: '引燈港', gold: 300 }], 50, feet)
  expect(layer.dataset.stage).toBe('')
  expect(drawImage).not.toHaveBeenCalled()
})

it('畫面仍顯示出發地時只揭幕，落地後接受下一次世界點擊', () => {
  const { view, layer } = setup()
  expect(view.consumeWorldClick(0, false)).toBe(false)
  view.update([home], 50, feet)
  expect(view.consumeWorldClick(90, false)).toBe(true)
  view.update([], 100, feet)
  expect(layer.dataset.stage).toBe('arrive')
  expect(view.consumeWorldClick(100, false)).toBe(false)
})

it('傳送已成功但尚未取出事件時的點擊只揭幕，不讓下一次傳送跳過起手', () => {
  const { view, layer } = setup()
  expect(view.consumeWorldClick(0, true)).toBe(true)
  view.update([home], 50, feet)
  expect(layer.dataset.stage).toBe('arrive')
  expect(view.consumeWorldClick(50, false)).toBe(false)
  view.update([home], 100, feet)
  expect(layer.dataset.stage).toBe('depart')
})

it('傳送成功後同幀連續切換 DPR，只複製第一次縮放前的畫面並保留出發腳點', () => {
  const { view, source, layer, drawImage, translate } = setup()
  view.beforeResize(true)
  expect(drawImage).toHaveBeenCalledWith(source, 0, 0)
  source.width *= 2
  source.height *= 2
  view.beforeResize(true)
  source.width = 2880
  source.height = 1620
  expect(drawImage).toHaveBeenCalledTimes(1)
  view.update([{ type:'map-changed', mapId:'town', name:'城鎮' }, home], 100, { x: 340, y: 110 })
  expect(layer.dataset.stage).toBe('depart')
  expect(drawImage).toHaveBeenLastCalledWith(expect.objectContaining({ width:960, height:444 }), 0, 0, 2880, 1332)
  expect(translate).toHaveBeenLastCalledWith(109, 221)
  view.update([], 269, feet)
  expect(layer.dataset.stage).toBe('depart')
  view.update([], 270, feet)
  expect(layer.dataset.stage).toBe('arrive')
})

it('縮放後才收到傳送不複製已清空的畫面', () => {
  const { view, source, layer, drawImage } = setup()
  view.beforeResize(false)
  source.width *= 2
  source.height *= 2
  view.beforeResize(true)
  source.width /= 2
  source.height /= 2
  view.update([home], 100, feet)
  expect(drawImage).not.toHaveBeenCalled()
  expect(layer.dataset.stage).toBe('arrive')
})
