import { fullFrameFailures, fullFrameImage, warmFullFrames } from './full-frames'
import { it, expect, vi } from 'vitest'
import type { Snapshot } from '../core/game'
import { frameRoster, syncFrameRoster, preparingFrames, prepareFrames } from './frame-preload'

it('只預取當前地圖的角色，同種怪物共用素材，解除變身後也能立即轉身', async()=>{
  const test = {
    character:{classId:'warden'},
    inventory:{weaponType:'two-handed-blade',equipment:{weapon:[{id:'greatsword'}]}},
    form:{id:'knell-knight'},
    monsters:[{kind:'ash-beetle'},{kind:'ash-beetle'},{kind:'hunt-knell-knight'}],
    companions:[{kind:'merc-hearth-blade'}],
    npcs:[{id:'merchant',role:'merchant'}],
  } as unknown as Snapshot
  const roster = frameRoster(test)
  for(const s of ['classes/warden-two-handed-blade','classes/warden-two-handed-blade-rear','forms/knell-knight',
    'forms/knell-knight-rear','monsters/ash-beetle','companions/merc-hearth-blade','npcs/merchant'])
    expect(roster.has('frames/'+s),s).toBe(true)
  expect(roster.size).toBe(7)
  expect(preparingFrames()).toBe(false)
  const done=prepareFrames(test)
  expect(preparingFrames()).toBe(true)
  await done
  expect(preparingFrames()).toBe(false)
})

it('離開預載範圍再返回可恢復逐格圖集，常駐、邊界抖動與並行預載不會重複請求',async()=>{
  const test = {
    inventory:{equipment:{}}, monsters:[{kind:'ash-beetle'}], companions:[], npcs:[],
  } as unknown as Snapshot
  const key='frames/monsters/ash-beetle'
  let reads=0, reactions=0, offline=true
  class Sheet {
    src=''
    naturalWidth=640
    naturalHeight=576
    async decode(){
      if(this.src.endsWith('/monsters/ash-beetle.png')){
        if (this.src.includes('/reactions/')) reactions++
        else reads++
        if(offline)throw Error('offline')
      }
    }
  }
  vi.stubGlobal('Image',Sheet)
  try {
    const clock = vi.spyOn(performance,'now').mockReturnValue(100)
    await prepareFrames(test)
    expect(fullFrameFailures()).toContain(key)
    const away = {...test, monsters:[]}
    await syncFrameRoster(away)
    await Promise.all([syncFrameRoster(test),syncFrameRoster(test)])
    expect(reads).toBe(8)
    expect(reactions).toBe(2)
    for(let i=0;i<10;i++) {
      await syncFrameRoster(i%2 ? test : away)
      expect(fullFrameImage(key)).toBeUndefined()
    }
    expect(reads).toBe(8)
    expect(reactions).toBe(2)
    clock.mockReturnValue(1200)
    offline=false
    for(let i=0;i<10;i++) {
      await syncFrameRoster(test)
      expect(fullFrameImage(key)).toBeUndefined()
    }
    expect(reads).toBe(8)
    expect(reactions).toBe(2)
    await syncFrameRoster(away)
    await syncFrameRoster(test)
    expect(fullFrameImage(key)).toBeInstanceOf(Sheet)
    await Promise.all([prepareFrames(test),prepareFrames(test)])
    expect(fullFrameImage(key)).toBeInstanceOf(Sheet)
    expect(reads).toBe(9)
    expect(reactions).toBe(3)
    expect(fullFrameFailures()).not.toContain(key)
  } finally { vi.restoreAllMocks(); vi.unstubAllGlobals() }
})

it('換圖後釋放舊首領圖集，當前地圖的角色和解碼失敗紀錄不因淘汰而重讀', async () => {
  const reads: string[] = []
  class Sheet {
    src = ''
    naturalWidth = 2560
    naturalHeight = 2304
    async decode() {
      reads.push(this.src)
      if (this.src.includes('missing')) throw Error('offline')
    }
  }
  vi.stubGlobal('Image', Sheet)
  try {
    const test = { character:{classId:'ashhunter'}, inventory:{weaponType:'bow',equipment:{}},
      monsters:[], companions:[], npcs:[] } as unknown as Snapshot
    await prepareFrames(test)
    const bad = 'frames/test/missing'
    await warmFullFrames([bad])
    const bosses = Array.from({length:10}, (_, i) => 'frames/test/boss-' + i)
    await Promise.all([warmFullFrames(bosses), warmFullFrames(bosses)])
    expect(reads.filter(key => key.includes('boss-'))).toHaveLength(10)
    expect(fullFrameImage('frames/classes/ashhunter')).toBeInstanceOf(Sheet)
    expect(fullFrameImage(bad)).toBeUndefined()
    expect(reads.filter(key => key.includes('missing'))).toHaveLength(4)
    expect(fullFrameImage(bosses[0])).toBeUndefined()
    await warmFullFrames([bosses[0]])
    expect(reads.filter(key => key.includes('boss-0'))).toHaveLength(2)
  } finally { vi.unstubAllGlobals() }
})

it('進場後重生的首領待機時，連換五套裝備仍能立刻出招，離場才可淘汰', async () => {
  class Sheet {
    src = ''
    get naturalWidth() { return this.src.includes('broodmother') ? 2560 : 1280 }
    get naturalHeight() { return this.src.includes('broodmother') ? 2304 : 1152 }
    async decode() {}
  }
  vi.stubGlobal('Image', Sheet)
  try {
    const snapshot = (boss:boolean, weaponType:string|null, shield=false) => ({
      inventory:{weaponType,equipment:{offhand:shield ? [{}] : []}},
      monsters:boss ? [{kind:'ash-broodmother'}] : [], companions:[], npcs:[],
    }) as unknown as Snapshot
    const boss = 'frames/monsters/ash-broodmother'
    await prepareFrames(snapshot(false,null))
    await syncFrameRoster(snapshot(true,null))
    const idle = fullFrameImage(boss)
    expect(idle).toBeInstanceOf(Sheet)
    // 第五套受保護，前四套正反面加上首領共 67.5 MiB，超過 64 MiB 備用快取。
    await syncFrameRoster(snapshot(true,'two-handed-blade'))
    for (const weapon of ['blunt','one-handed-blade']) {
      await syncFrameRoster(snapshot(true,weapon))
      await syncFrameRoster(snapshot(true,weapon,true))
    }
    expect(fullFrameImage(boss)).toBe(idle)
    const player = snapshot(false,'one-handed-blade',true)
    await syncFrameRoster(player)
    const form = { ...player, form:{id:'knell-knight'} } as Snapshot
    await syncFrameRoster(form)
    await syncFrameRoster({ ...form, companions:[{kind:'merc-hearth-blade'}] } as unknown as Snapshot)
    await warmFullFrames(Array.from({length:12}, (_,i) => 'frames/test/spare-'+i))
    for (const key of ['classes/warden-rear','forms/knell-knight-rear','companions/merc-hearth-blade']) {
      expect(fullFrameImage('frames/'+key),key).toBeInstanceOf(Sheet)
    }
    expect(fullFrameImage(boss)).toBeUndefined()
    await warmFullFrames([boss])
  } finally { vi.unstubAllGlobals() }
})

it('同職換性別也重建預載，變身時備妥原身的稀有武器與背面', async () => {
  const snapshot = (gender:'male'|'female') => ({
    character:{classId:'warden',gender}, form:{id:'knell-knight'},
    inventory:{weaponType:'one-handed-blade',equipment:{weapon:[{id:'cinder-blade'}]}},
    monsters:[], companions:[], npcs:[],
  }) as unknown as Snapshot
  const female = snapshot('female')
  await prepareFrames(snapshot('male'))
  expect(syncFrameRoster(female)).toBeInstanceOf(Promise)
  expect(frameRoster(female)).toEqual(new Set([
    'frames/classes/warden-female-ember-bare','frames/classes/warden-female-ember-bare-rear',
    'frames/forms/knell-knight','frames/forms/knell-knight-rear',
  ]))
})

it('戶外從鏡頭預取相鄰區的角色，走動改換圖集不會暫停；獨立場景仍保留全圖', async () => {
  const town = {
    spaceId: 'overland', mapId: 'town', player: { x: 20, y: 19.4 },
    inventory: { equipment: {} }, companions: [],
    monsters: [{kind:'ash-beetle',x:20,y:22}, {kind:'rust-crown-lord',x:16,y:130}],
    npcs: [{id:'merchant',role:'merchant',x:25,y:7}, {id:'ferry-merchant',role:'merchant',x:20,y:85}],
  } as unknown as Snapshot
  const keys = frameRoster(town)
  expect(keys.has('frames/monsters/ash-beetle')).toBe(true)
  expect(keys.has('frames/npcs/merchant')).toBe(true)
  expect(keys.has('frames/monsters/rust-crown-lord')).toBe(false)
  expect(keys.has('frames/npcs/ferry-merchant')).toBe(false)
  await prepareFrames(town)
  const ferry = { ...town, mapId:'ferry', player:{...town.player,y:85} }
  const loading = syncFrameRoster(ferry)
  expect(loading).toBeInstanceOf(Promise)
  expect(preparingFrames()).toBe(false)
  await loading
  expect(frameRoster(ferry).has('frames/npcs/ferry-merchant')).toBe(true)
  expect(frameRoster(ferry).has('frames/monsters/ash-beetle')).toBe(false)
  expect(frameRoster({...town, spaceId:undefined}).has('frames/monsters/rust-crown-lord')).toBe(true)
})
