interface LightFrame {
  index: number
  rear: boolean
  width: number
  height: number
  now: number
  // 距離第 13 格的毫秒數。預烘圖集省略，實戰未攻擊時明示 null。
  swingMs?: number | null
  reduced: boolean
  layer: 'back' | 'front'
}

// 裂燼的 320 × 288 全身圖。正、背面分別標記未被手套與腿甲遮住的鋼刃。
type Anchor = [rootX:number, rootY:number, tipX:number, tipY:number, shoulderX:number, shoulderY:number,
  eyeX?:number, eyeY?:number]
// 最後兩組光位來自獨立的受擊圖，依序是承受衝擊與回穩。
const front: Anchor[] = [
  [104,166,65,226,155,111,134,99], [107,167,69,225,157,111,135,98],
  [113,170,78,225,162,111,134,101], [118,171,82,228,157,118,135,107],
  [121,165,86,223,153,111,135,97], [121,165,90,222,157,118,132,100],
  [126,174,100,230,153,118,136,109], [107,161,80,218,158,110,133,97],
  [107,179,68,231,168,129,143,117], [96,164,46,202,173,128,144,121],
  [105,118,148,78,171,128,143,118], [130,89,187,57,166,129,139,119],
  [108,127,81,83,164,125,136,120], [80,170,27,175,173,133,142,134],
  [93,202,40,230,170,144,138,147], [100,181,61,227,162,129,136,120],
  [102,191,65,244,172,135,161,109], [99,196,64,245,157,138,118,146],
]
const rear: Anchor[] = [
  [128,149,76,188,132,117], [122,151,79,187,125,116],
  [119,166,90,194,125,120], [124,163,99,186,124,119],
  [132,160,100,192,128,120], [125,161,98,183,127,119],
  [121,166,93,193,131,125], [132,149,93,182,136,128],
  [114,178,71,221,134,119], [110,137,70,103,130,122],
  [119,107,82,77,129,121], [156,84,209,65,123,133],
  [105,115,72,77,129,132], [99,164,50,166,132,139],
  [100,191,46,212,126,158], [107,179,66,222,131,124],
  [111,183,73,238,145,130], [100,194,69,239,119,138],
]
// 頭盔的折線在低頭時離開肩甲上緣，故獨立標記。
const frontHelm = [
  [129,87], [130,86], [131,89], [132,93], [130,84], [130,85],
  [132,96], [130,83], [142,107], [145,109], [141,108], [139,108],
  [137,108], [143,121], [135,135], [139,109], [169,107], [116,132],
]
const rearHelm = [
  [143,84], [136,82], [135,84], [135,83], [136,87], [134,85],
  [133,93], [135,90], [144,90], [141,91], [141,91], [130,105],
  [128,101], [123,115], [116,124], [140,93], [173,99], [114,126],
]
// 胸甲裂紋和背後披風領口各自跟著軀幹轉動，受擊時尤其不能沿用頭盔位移。
const fissure = [
  [133,128], [134,128], [136,130], [137,135], [135,126], [134,129],
  [136,138], [134,128], [142,145], [148,146], [144,145], [143,143],
  [147,146], [159,154], [157,164], [141,145], [145,136], [134,162],
]
const collar = [
  [160,114], [155,113], [151,114], [156,114], [158,115], [153,116],
  [153,121], [155,121], [163,116], [161,118], [159,119], [149,128],
  [148,128], [147,136], [146,146], [160,119], [172,122], [142,128],
]

// 反光沿著甲片或布摺，兩端融進陰影。
function seam(ctx: CanvasRenderingContext2D, x:number,y:number,cx:number,cy:number,
  tx:number,ty:number,width:number,hot=false,peak=.55) {
  const rim = ctx.createLinearGradient(x,y,tx,ty)
  rim.addColorStop(0,'rgba(217,40,4,0)')
  rim.addColorStop(.32,'rgba(255,82,7,.85)')
  rim.addColorStop(peak,hot ? '#fff1a3' : '#ffaf30')
  rim.addColorStop(1,'rgba(255,65,4,0)')
  ctx.beginPath()
  ctx.moveTo(x,y)
  ctx.quadraticCurveTo(cx,cy,tx,ty)
  ctx.lineWidth = width
  ctx.strokeStyle = rim
  ctx.stroke()
}

const ember = '255,87,14'

function glow(ctx: CanvasRenderingContext2D, x:number, y:number, radius:number, color:string, strength:number) {
  const light = ctx.createRadialGradient(x,y,0,x,y,radius)
  light.addColorStop(0, `rgba(${color},${strength})`)
  light.addColorStop(.38, `rgba(${color},${strength * .44})`)
  light.addColorStop(1, `rgba(${color},0)`)
  ctx.fillStyle = light
  ctx.fillRect(x-radius,y-radius,2*radius,2*radius)
}

// 火舌從肩甲後方捲起。外焰隨風偏移，亮芯較短，貼在披風邊緣。
function mantle(ctx: CanvasRenderingContext2D, x:number,y:number,side:number,now:number,power:number) {
  const phase = now/380 + side*1.6
  const drift = 6*Math.sin(phase) + 3*Math.sin(phase*2.3)
  const rise = (side>0 ? 69 : 46) + 6*Math.sin(phase*1.4) + 16*power
  const reach = side*(side>0 ? 26 : 7) + drift
  glow(ctx,x+side*13,y-22,40,'255,53,5',.51)
  glow(ctx,x+reach*.8,y-rise*.69,24,ember,.3)
  function tongue(w:number,h:number,dx:number,color:string) {
    ctx.beginPath()
    ctx.moveTo(x,y+10)
    ctx.bezierCurveTo(x-w*.66,y-h*.66,x+dx+w*.65,y-h*.33,x+dx-w*.4,y-h*.74)
    ctx.bezierCurveTo(x+dx-w*.65,y-h*.83,x+dx-w*.58,y-h*.9,x+dx,y-h)
    ctx.bezierCurveTo(x+dx-w*.45,y-h*.66,x+dx+w*1.1,y-h*.73,x+dx+w*.4,y-h*.39)
    ctx.bezierCurveTo(x+dx+w*.94,y-h*.51,x+dx+w*1.13,y-h*.53,x+dx+w*1.15,y-h*.7)
    ctx.bezierCurveTo(x+dx+w*1.65,y-h*.23,x+w,y-h*.26,x,y+10)
    const heat = ctx.createRadialGradient(x,y,0,x,y,Math.hypot(dx,h)*1.08)
    heat.addColorStop(0,`rgba(${color},.86)`)
    heat.addColorStop(.55,`rgba(${color},.68)`)
    heat.addColorStop(1,'rgba(255,42,3,0)')
    ctx.fillStyle = heat
    ctx.fill()
  }
  tongue(side*17,rise,reach,'231,38,4')
  tongue(side*10,rise*.82,reach*.85,'255,91,5')
  tongue(side*4,rise*.54,reach*.74,'255,206,52')
  for (let i=0;i<4;i++) {
    const age = (now/(1180+i*120) + i*.27 + side*.16 + 1)%1
    const px = x + side*(12+i*6+age*20) + 5*Math.sin(phase+i)
    const py = y - age*(rise+26)
    const size = Math.sin(age*Math.PI)*(i%2 ? 2 : 3)
    ctx.fillStyle = i%2 ? '#ff7917' : '#ffcf55'
    ctx.beginPath()
    ctx.moveTo(px-size,py+size)
    ctx.lineTo(px,py-size)
    ctx.lineTo(px+size,py-size*2)
    ctx.lineTo(px+size*.5,py+size)
    ctx.fill()
  }
}

// 沿前一格劍尖掃向當前刃口。收勢僅留微光。
function sweep(ctx: CanvasRenderingContext2D, anchors: Anchor[], index:number) {
  const [, , fromX, fromY] = anchors[index-1]
  const [x,y,tx,ty] = anchors[index]
  const bend = .24
  const cx = (fromX+tx)/2 + (fromY-ty)*bend
  const cy = (fromY+ty)/2 + (tx-fromX)*bend
  const light = ctx.createLinearGradient(fromX,fromY,tx,ty)
  light.addColorStop(0,'rgba(158,32,5,0)')
  light.addColorStop(.68,'rgba(255,86,9,.72)')
  light.addColorStop(1,'rgba(255,217,104,.88)')
  ctx.globalAlpha *= [ .46, 1, .8, .19 ][index-11]
  if (index === 11) {
    // 高舉時把蓄力的亮邊藏進劍脊，避免劍尖上方多出懸空的切片。
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.quadraticCurveTo(cx,cy,tx,ty)
    ctx.quadraticCurveTo(cx,cy+7,x,y)
    ctx.fillStyle = light
    ctx.fill()
    return
  }
  ctx.beginPath()
  ctx.moveTo(fromX,fromY)
  ctx.quadraticCurveTo(cx,cy,tx,ty)
  ctx.strokeStyle = light
  const alpha = ctx.globalAlpha
  ctx.globalAlpha *= .35
  ctx.lineWidth = 14
  ctx.stroke()
  ctx.globalAlpha = alpha
  ctx.lineWidth = 4
  ctx.stroke()
  ctx.lineTo(tx+(x-tx)*.48,ty+(y-ty)*.48)
  ctx.quadraticCurveTo(cx+(x-cx)*.33,cy+(y-cy)*.33,fromX,fromY)
  ctx.fillStyle = light
  ctx.globalAlpha *= .86
  ctx.fill()
}

// 高舉、破風和接觸三個劍尖決定弧線。亮鋼止在當格的劍尖，
// 尚未換格時只有色帶沿弧線加速，細小的暗燼預示落刃方向。
function crescent(ctx: CanvasRenderingContext2D, anchors: Anchor[], ms:number) {
  if (ms < -45 || ms >= 65) return
  const [,,hx,hy] = anchors[11]
  const [,,mx,my] = anchors[12]
  const [,,tx,ty] = ms < 0 ? anchors[12] : anchors[13]
  const advance = ms < 0 ? (1+ms/45)**2 : 1
  const strength = ms < 0 ? .57+.28*advance : (1-ms/65)**1.5
  const steel = ctx.createLinearGradient(hx,hy,tx,ty)
  steel.addColorStop(0,'rgba(154,41,8,0)')
  steel.addColorStop(.19+.08*advance,'rgba(255,86,8,.53)')
  steel.addColorStop(.47+.15*advance,'#ffb82f')
  steel.addColorStop(.95,'#fff5cd')
  steel.addColorStop(1,'rgba(255,236,165,.45)')
  const alpha = ctx.globalAlpha
  ctx.beginPath()
  ctx.moveTo(hx,hy)
  ctx.quadraticCurveTo(mx+54,my-52,mx,my)
  if (ms >= 0) ctx.quadraticCurveTo(mx-45,my+43,tx,ty)
  ctx.strokeStyle = steel
  ctx.globalAlpha = alpha * strength * .32
  ctx.lineWidth = 13
  ctx.stroke()
  ctx.globalAlpha = alpha * strength
  ctx.lineWidth = 3.5
  ctx.stroke()
  if (ms >= 0) ctx.quadraticCurveTo(mx-24,my+52,mx+8,my+10)
  ctx.quadraticCurveTo(mx+59,my-29,hx,hy)
  ctx.fillStyle = steel
  ctx.globalAlpha *= .7
  ctx.fill()
  if (ms < 0) {
    ctx.fillStyle = 'rgba(255,130,24,.65)'
    ctx.beginPath()
    ctx.moveTo(mx,my)
    ctx.lineTo(mx+4,my+3)
    ctx.lineTo(mx-12*advance,my+15*advance)
    ctx.fill()
  } else {
    for (let i=0;i<3;i++) {
      const sparkX = tx+8-i*8, sparkY = ty-8-i*12
      ctx.beginPath()
      ctx.moveTo(sparkX,sparkY)
      ctx.lineTo(sparkX+3,sparkY+2)
      ctx.lineTo(sparkX+5+i*3,sparkY-13-i*4)
      ctx.fill()
    }
  }
  ctx.globalAlpha = alpha
}

/** 左上原點，翻面由全身圖與光層共用的外部變換處理。 */
export function drawKnellLight(ctx: CanvasRenderingContext2D, frame: LightFrame) {
  const { index, width, height, layer, reduced, now } = frame
  const anchors = frame.rear ? rear : front
  const [x,y,tx,ty,sx,sy,ex,ey] = anchors[index]
  const swing = !reduced && frame.swingMs !== null && index >= 11 && index <= 14
  // 卷軸的靜態圖集每個姿勢取一次代表時刻，實戰及慢動作預覽逐幀取樣。
  const ms = swing ? frame.swingMs ?? [-66,-32,0,75][index-11] : 0
  const power = swing ? Math.max(0,1-Math.abs(ms)/100) : 0
  ctx.save()
  ctx.scale(width/320,height/288)
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha *= reduced ? .88 : .88 + .04 * Math.sin(now/870)
  if (layer === 'front') {
    const [cx,cy] = (frame.rear ? rearHelm : frontHelm)[index]
    glow(ctx,cx,cy,10,'255,126,47',.21)
    glow(ctx,cx,cy,3.5,'255,202,153',.66)
    glow(ctx,sx,sy,21,ember,.54)
    glow(ctx,sx,sy,7,'255,174,58',.8)
    const slope = frame.rear ? 1 : -6
    seam(ctx,sx-15,sy-slope,sx,sy-3,sx+16,sy+slope,3.4,true)
    seam(ctx,sx-12,sy+10-slope,sx+6,sy+4,sx+19,sy+12+slope,2.5)
    if (ex !== undefined && ey !== undefined) {
      glow(ctx,ex,ey,15,'255,44,4',.74)
      glow(ctx,ex,ey,6,'255,145,37',.94)
      seam(ctx,ex-10,ey+1,ex,ey+1,ex+12,ey-3,3,true)
      const [fx,fy] = fissure[index]
      glow(ctx,fx,fy,20,ember,.68)
      seam(ctx,fx-8,fy+11,fx-3,fy-2,fx+11,fy-8,4,true,reduced ? .55 : .55+.16*Math.sin(now/400))
      seam(ctx,fx-8,fy-7,fx-4,fy-3,fx,fy+3,2)
    } else {
      const [bx,by] = collar[index]
      seam(ctx,bx-20,by-6,bx-12,by+2,bx,by,3,true)
      seam(ctx,bx-16,by-2,bx+10,by+18,bx+27,by+9,3)
    }
  } else {
    const [ax,ay] = (frame.rear ? collar : fissure)[index]
    const left = frame.rear ? sx-7 : ax-19
    const right = frame.rear ? ax+9 : sx+6
    const base = (frame.rear ? ay : sy)+4
    glow(ctx,left,base,32,ember,.62)
    glow(ctx,right,base,38,ember,.7)
    if (!reduced) {
      const heat = swing ? [.7,1,.84,.24][index-11] : 0
      mantle(ctx,left,base,-1,now,heat)
      mantle(ctx,right,base,1,now,heat)
    }
  }
  if (tx) {
    const length = Math.hypot(tx-x,ty-y)
    const nx = (y-ty)/length, ny = (tx-x)/length
    // 兩端收尖，沿鋼刃留出深淺不同的反光帶。
    const sheen = ctx.createLinearGradient(x,y,tx,ty)
    sheen.addColorStop(0,'rgba(207,43,9,.25)')
    sheen.addColorStop(.19,'rgba(255,107,15,.82)')
    sheen.addColorStop(.43,'rgba(246,55,6,.58)')
    sheen.addColorStop(.74,'rgba(255,161,43,.94)')
    sheen.addColorStop(1,'rgba(255,68,5,.47)')
    ctx.fillStyle = sheen
    const blade = (width:number, opacity:number) => {
      const mx = x + (tx-x)*.44, my = y + (ty-y)*.44
      ctx.beginPath()
      ctx.moveTo(x,y)
      ctx.quadraticCurveTo(mx+nx*width,my+ny*width,tx,ty)
      ctx.quadraticCurveTo(mx-nx*width,my-ny*width,x,y)
      const alpha = ctx.globalAlpha
      ctx.globalAlpha *= opacity
      ctx.fill()
      ctx.globalAlpha = alpha
    }
    if (layer === 'front') {
      blade(10 + 7*power,.24 + .32*power)
      blade(2.4 + 2.6*power,.81 + .19*power)
      glow(ctx,x,y,10,ember,.34 + .23*power)
      if (power) {
        seam(ctx,x,y,(x+tx)/2,(y+ty)/2,tx,ty,4*power,true)
        crescent(ctx,anchors,ms)
      }
    } else {
      // 背面跨步時只露出半截鋼刃，光暈也隨可見長度收窄。
      const halo = Math.min(20,length * .4)
      blade(halo,.15 + .11*power)
      blade(halo * .7,.26 + .18*power)
      blade(halo * .5,.38 + .2*power)
      if (power) {
        ctx.globalAlpha *= index === 12 ? 1 : power
        sweep(ctx,anchors,index)
      }
    }
  }
  ctx.restore()
}
