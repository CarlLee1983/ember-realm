import { describe, expect, it, vi } from 'vitest'
import { fullFrameImage, fullFrameIndex, fullFrameKey, fullFrameRegion } from './full-frames'

describe('整身逐格原畫', () => {
  it('一般角色依手上武器、盾和面向選擇整套動作', () => {
    const key = 'illustrations/classes/warden'
    const base = {id:'warden', weapon:'one-handed-blade', shield:true, ember:false}
    expect(fullFrameKey(key,base)).toBe('frames/classes/warden')
    expect(fullFrameKey(key,{...base,shield:false})).toBe('frames/classes/warden-sword-bare')
    expect(fullFrameKey(key,{...base,weapon:null,shield:false})).toBe('frames/classes/warden-fist')
    expect(fullFrameKey(key,{...base,weapon:'two-handed-blade'},'melee',true)).toBe('frames/classes/warden-two-handed-blade-rear')
    expect(fullFrameKey('illustrations/poses/battle-ember')).toBe('frames/classes/warden-ember')
    expect(fullFrameKey('illustrations/classes/ashhunter')).toBe('frames/classes/ashhunter')
    expect(fullFrameKey('illustrations/classes/ashhunter',{...base,id:'ashhunter'})).toBe('frames/classes/ashhunter-sword')
  })
  it('保留變身、野怪、伙伴與居民身分，不把原職業的劍貼在牠們身上', () => {
    for (const actor of ['forms/knell-knight','monsters/ash-beetle','npcs/guard','companions/fox']) {
      expect(fullFrameKey('illustrations/'+actor,{id:'warden',weapon:'blunt',shield:true,ember:true})).toBe('frames/'+actor)
    }
    expect(fullFrameKey('illustrations/items/ash')).toBeUndefined()
    expect(fullFrameKey('illustrations/classes/../arm')).toBeUndefined()
    expect(fullFrameImage('frames/classes/warden')).toBeUndefined()
  })
  it('停步回待機，腳程決定八個落腳姿勢，減少動態時保留命中姿', () => {
    expect(fullFrameIndex('walk',0)).toBe(8)
    expect(Array.from({length:8},(_,i) => fullFrameIndex('walk',0.01+i/4))).toEqual([0,1,2,3,4,5,6,7])
    expect(fullFrameIndex('walk',2)).toBe(0)
    expect(fullFrameIndex('walk',1,undefined,'melee',true)).toBe(8)
    expect(fullFrameIndex('walk',1,22,'melee',true)).toBe(13)
  })
  it('舉劍、最高點、下劈、命中、跟進、收劍依時序取樣，放箭先於近戰', () => {
    expect([0,35,65,100,140,160,242,300].map(t=>fullFrameIndex('walk',1,t))).toEqual([8,9,10,11,12,13,14,15])
    expect(fullFrameIndex('walk',1,159)).toBe(12)
    expect(fullFrameIndex('draw',0,144,'arrow')).toBe(12)
    expect(fullFrameIndex('draw',0,145,'arrow')).toBe(13)
    expect(fullFrameIndex('draw',0,145,'spell')).toBe(13)
    expect(fullFrameIndex('draw',0,360)).toBe(8)
  })
  it('四乘四圖集每次只取完整一格，普通、首領與圖鑑的腳底錨點一致', () => {
    expect(fullFrameRegion({width:640,height:576},13)).toEqual({x:160,y:432,width:160,height:144,originX:80,originY:126})
    expect(fullFrameRegion({width:1280,height:1152},11)).toEqual({x:960,y:576,width:320,height:288,originX:160,originY:252})
  })
})

import { fullFrameFailures, warmFullFrames, warmFrameRoster, frameStats, reactionImage } from './full-frames'
import { artPaths, playerTexture } from './art'
import type { Snapshot } from '../core/game'
import { classes } from '../data/classes'
import { forms } from '../data/forms'
// 檢查出貨的 PNG，避免生成時的舊清單漏掉新職業外觀。
const framePaths = (assets: Record<string, unknown>) =>
  Object.keys(assets).map(path => path.replace(/^\/public\/[^/]+\//, 'frames/').replace(/\.png$/, '')).sort()
const sheets = new Set(framePaths(import.meta.glob('/public/frames/*/*.png')))

it('高解析與備援圖集逐檔配對，每個戰鬥外觀都另有受擊圖', () => {
  const hd = framePaths(import.meta.glob('/public/frames-hd/*/*.png'))
  const impact = framePaths(import.meta.glob('/public/reactions/*/*.png'))
  expect(sheets.size).toBe(350)
  expect(hd).toEqual([...sheets])
  expect(impact).toHaveLength(318)
  expect(impact).toEqual(hd.filter(path => !path.startsWith('frames/npcs/')))
})

it('258 個基本外觀與可裝備武器都能取得整身圖集', () => {
  const actors = framePaths(import.meta.glob('/public/illustrations/{classes,forms,monsters,companions,npcs}/*.png'))
  expect(actors).toHaveLength(258)
  for (const actor of actors) {
    expect(fullFrameKey(actor.replace('frames/', 'illustrations/'))).toBe(actor)
    expect(sheets.has(actor), actor).toBe(true)
  }
  for(const [id,role] of Object.entries(classes)){
    for(const weapon of [null,...role.weaponTypes]) for(const shield of [true,false]) for(const rear of [true,false]){
      const texture='illustrations/classes/'+id
      const look={id,weapon,shield,ember:false}
      expect(sheets.has(fullFrameKey(texture,look,'melee',rear)!),JSON.stringify({look,rear})).toBe(true)
      if(id==='warden' && weapon==='one-handed-blade')expect(sheets.has(fullFrameKey(texture,{...look,ember:true},'melee',rear)!)).toBe(true)
    }
  }
  for(const id of Object.keys(forms)) expect(sheets.has('frames/forms/'+id)).toBe(true)
})

it('開場等待圖集解碼，重複角色只讀一次，破損的圖重試一次後留下可見紀錄', async()=>{
  const reads:string[]=[]
  class TestSheet {
    src = ''
    naturalWidth = 640
    naturalHeight = 576
    async decode(){
      reads.push(this.src)
      if(this.src.includes('fault') || reads.filter(s=>s===this.src).length===1) throw Error('not ready')
    }
  }
  vi.stubGlobal('Image',TestSheet)
  try {
    const ok = 'frames/test/loaded', bad = 'frames/test/fault'
    await Promise.all([warmFullFrames([ok,ok,bad]), warmFullFrames([ok])])
    expect(fullFrameImage(ok)).toBeInstanceOf(TestSheet)
    expect(fullFrameImage(bad)).toBeUndefined()
    expect(fullFrameFailures()).toContain(bad)
    expect(reads.filter(s=>s.includes('loaded'))).toEqual(Array(2).fill('/frames-hd/test/loaded.png'))
    expect(reads.filter(s=>s.includes('fault'))).toEqual([
      '/frames-hd/test/fault.png','/frames-hd/test/fault.png','/frames/test/fault.png','/frames/test/fault.png',
    ])
    await warmFullFrames([ok,bad])
    expect(reads).toHaveLength(6)
  } finally { vi.unstubAllGlobals() }
})

it('守爐衛裝卸盾後，鈍器、燼刃與徒手也選擇對應的整身動作',()=>{
  const id='warden',texture='illustrations/classes/'+id
  for(const [weapon,ember,plain,withShield] of [
    ['blunt',false,'warden-blunt-bare','warden-blunt'],
    ['one-handed-blade',true,'warden-ember-bare','warden-ember'],
    [null,false,'warden-fist','warden-fist-shield']
  ] as const) {
    expect(fullFrameKey(texture,{id,weapon,ember,shield:true})).toBe('frames/classes/'+withShield)
    expect(fullFrameKey(texture,{id,weapon,ember,shield:false})).toBe('frames/classes/'+plain)
    if (ember) expect(fullFrameKey('illustrations/poses/hero-ember',{id,weapon,ember,shield:false})).toBe('frames/classes/'+plain)
  }
  for(const id of ['aurora-archer','harbor-bulwark','wind-duelist']) {
    expect(fullFrameKey('illustrations/forms/'+id,undefined,undefined,true)).toBe('frames/forms/'+id+'-rear')
  }
})

it('六職男女各自取用 50 套正背面圖集，未指定裝備的圖鑑保留原身分', () => {
  const variants = ['warden-female','ashhunter-male','smokewalker-female','flamespeaker-female','bladedancer-male','lampbearer-male']
  const keys = new Set<string>()
  for (const variant of variants) {
    const id = variant.split('-')[0]
    for (const art of [id, variant]) {
      const texture = 'illustrations/classes/' + art
      const alternate = variant.split('-')[1]
      const gender = art === variant ? alternate : alternate === 'male' ? 'female' : 'male'
      const snapshot = { character:{classId:id,gender}, inventory:{equipment:{}} } as unknown as Snapshot
      expect(playerTexture(snapshot,false)).toBe(texture)
      expect(playerTexture(snapshot,true)).toBe('illustrations/poses/' + art + '-action')
      expect(artPaths).toContain(texture)
      expect(artPaths).toContain(playerTexture(snapshot,true))
      expect(fullFrameKey(texture)).toBe('frames/classes/' + art)
      function check(weapon:string|null, suffix:string, shield=false, ember=false) {
        for (const rear of [false,true]) {
          const look = {id,weapon,shield,ember}
          const expected = 'frames/classes/' + art + suffix + (rear ? '-rear' : '')
          expect(fullFrameKey(texture,look,'melee',rear)).toBe(expected)
          keys.add(expected)
          if (ember) for (const pose of ['hero','battle']) {
            const path = 'illustrations/poses/' + pose + '-ember' + (art === id ? '' : '-female')
            expect(fullFrameKey(path,look,'melee',rear)).toBe(expected)
          }
        }
      }
      check(null,'-fist')
      check(classes[id].weaponTypes[0],'',true)
      if (id === 'warden') {
        check(null,'-fist-shield',true)
        check('one-handed-blade','-sword-bare')
        check('two-handed-blade','-two-handed-blade')
        check('blunt','-blunt',true)
        check('blunt','-blunt-bare')
        check('one-handed-blade','-ember',true,true)
        check('one-handed-blade','-ember-bare',false,true)
      } else {
        check('one-handed-blade','-sword')
        if (id === 'lampbearer') check('blunt','-blunt')
      }
    }
  }
  expect(keys.size).toBe(100)
})

it('重返時保留低解析圖，離區後等待中與遲到的圖集都受備用快取上限約束', async () => {
  const keys = new Set(['frames/test/a','frames/test/b','frames/test/c'])
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  let offline = true, upgrades = 0
  class Sheet {
    src = ''
    naturalWidth = 2560
    naturalHeight = 2304
    async decode() {
      if (!this.src.includes('frames-hd/')) return
      if (offline) throw Error('offline')
      upgrades++
      await gate
    }
  }
  vi.stubGlobal('Image',Sheet)
  try {
    const empty = new Set<string>()
    await warmFrameRoster(keys,true)
    const key = 'frames/test/c'
    const low = fullFrameImage(key)
    expect(low?.sourceSheet).toBe(key)
    expect(fullFrameFailures()).not.toContain(key)
    offline = false
    const loading = []
    for (const target of keys) {
      await warmFrameRoster(new Set([...keys].filter(k => k !== target)),false)
      loading.push(warmFrameRoster(keys,false))
    }
    const concurrent = warmFrameRoster(keys,true)
    expect(fullFrameImage(key)).toBe(low)
    expect(upgrades).toBe(3)
    await warmFrameRoster(empty,false)
    expect(frameStats().spareBytes).toBeLessThanOrEqual(64 * 1024 * 1024)
    release()
    await Promise.all([...loading,concurrent])
    expect(frameStats().pending).toBe(0)
    expect(frameStats().spareBytes).toBeLessThanOrEqual(64 * 1024 * 1024)
    expect(fullFrameImage(key)?.sourceSheet).toBe('frames-hd/test/c')
  } finally { release(); vi.unstubAllGlobals() }
})

it('只替場上的戰鬥角色並行預讀受擊姿勢，解碼後一起計算快取用量', async () => {
  const reads: string[] = []
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  class Sheet {
    src = ''
    naturalWidth = 640
    naturalHeight = 288
    async decode() {
      reads.push(this.src)
      if (this.src.includes('/reactions/')) await pending
    }
  }
  vi.stubGlobal('Image', Sheet)
  try {
    await warmFullFrames(['frames/classes/warden'])
    const roster = new Set(['frames/forms/wind-duelist-rear','frames/npcs/guard'])
    await warmFrameRoster(roster, true)
    await warmFrameRoster(roster, false)
    expect(reads.filter(path => path.includes('/reactions/'))).toEqual(['/reactions/forms/wind-duelist-rear.png'])
    const before = frameStats()
    expect(before.pending).toBe(1)
    release()
    await vi.waitFor(() => expect(frameStats().pending).toBe(0))
    const after = frameStats()
    expect(after.bytes - before.bytes).toBe(737280)
    expect(after.spareBytes).toBe(before.spareBytes)
    await warmFrameRoster(new Set(), false)
    expect(frameStats().spareBytes).toBe(frameStats().bytes)
  } finally { release(); vi.unstubAllGlobals() }
})

it('受擊圖單獨失敗時不影響主圖，不因鏡頭來回跨界而反覆重試，稍後再入場可恢復', async () => {
  const key = 'frames/monsters/impact-retry'
  const roster = new Set([key])
  const reads: string[] = []
  let offline = true
  class Sheet {
    src = ''
    naturalWidth = 640
    naturalHeight = 288
    async decode() {
      reads.push(this.src)
      if (offline && this.src.includes('/reactions/')) throw Error('offline')
    }
  }
  vi.stubGlobal('Image', Sheet)
  const clock = vi.spyOn(performance,'now').mockReturnValue(100)
  try {
    await Promise.all([warmFrameRoster(roster,true),warmFrameRoster(roster,true)])
    const base = fullFrameImage(key)
    expect(base).toBeInstanceOf(Sheet)
    expect(fullFrameFailures()).not.toContain(key)
    for (let i=0; i<5; i++) {
      await warmFrameRoster(new Set(),false)
      await warmFrameRoster(roster,false)
    }
    expect(reads).toEqual(['/frames-hd/monsters/impact-retry.png',...Array(2).fill('/reactions/monsters/impact-retry.png')])
    expect(reactionImage(key)).toBeUndefined()
    offline = false
    clock.mockReturnValue(1200)
    await warmFrameRoster(new Set(),false)
    await warmFrameRoster(roster,false)
    expect(reactionImage(key)).toBeInstanceOf(Sheet)
    expect(fullFrameImage(key)).toBe(base)
    expect(reads).toHaveLength(4)
  } finally { clock.mockRestore(); vi.unstubAllGlobals() }
})

it('已有普通圖集但沒有 Image 時不啟動受擊圖解碼', async () => {
  const key = 'frames/forms/impact-no-image'
  vi.stubGlobal('Image',class Sheet {
    naturalWidth = 640
    naturalHeight = 576
    async decode() {}
  })
  try {
    await warmFullFrames([key])
    vi.stubGlobal('Image',undefined)
    await warmFrameRoster(new Set([key]),true)
    expect(frameStats().pending).toBe(0)
  } finally { vi.unstubAllGlobals() }
})
