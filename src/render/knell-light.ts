interface LightFrame {
  index: number
  rear: boolean
  width: number
  height: number
  now: number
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
const ember = '255,87,14'

function glow(ctx: CanvasRenderingContext2D, x:number, y:number, radius:number, color:string, strength:number) {
  const light = ctx.createRadialGradient(x,y,0,x,y,radius)
  light.addColorStop(0, `rgba(${color},${strength})`)
  light.addColorStop(.38, `rgba(${color},${strength * .44})`)
  light.addColorStop(1, `rgba(${color},0)`)
  ctx.fillStyle = light
  ctx.fillRect(x-radius,y-radius,2*radius,2*radius)
}

// 沿前一格劍尖掃向當前刃口。收勢僅留微光，接觸的火星另由戰鬥事件處理。
function sweep(ctx: CanvasRenderingContext2D, anchors: Anchor[], index:number) {
  const [, , fromX, fromY] = anchors[index-1]
  const [x,y,tx,ty] = anchors[index]
  const bend = index === 11 ? -.16 : .24
  const cx = (fromX+tx)/2 + (fromY-ty)*bend
  const cy = (fromY+ty)/2 + (tx-fromX)*bend
  const light = ctx.createLinearGradient(fromX,fromY,tx,ty)
  light.addColorStop(0,'rgba(158,32,5,0)')
  light.addColorStop(.68,'rgba(255,86,9,.44)')
  light.addColorStop(1,'rgba(255,217,104,.88)')
  ctx.globalAlpha *= [ .46, 1, .8, .19 ][index-11]
  ctx.beginPath()
  ctx.moveTo(fromX,fromY)
  ctx.quadraticCurveTo(cx,cy,tx,ty)
  ctx.strokeStyle = light
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.lineTo(tx+(x-tx)*.48,ty+(y-ty)*.48)
  ctx.quadraticCurveTo(cx+(x-cx)*.33,cy+(y-cy)*.33,fromX,fromY)
  ctx.fillStyle = light
  ctx.globalAlpha *= .65
  ctx.fill()
}

/** 左上原點，翻面由全身圖與光層共用的外部變換處理。 */
export function drawKnellLight(ctx: CanvasRenderingContext2D, frame: LightFrame) {
  const { index, width, height, layer, reduced, now } = frame
  const anchors = frame.rear ? rear : front
  const [x,y,tx,ty,sx,sy,ex,ey] = anchors[index]
  ctx.save()
  ctx.scale(width/320,height/288)
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha *= reduced ? .88 : .88 + .04 * Math.sin(now/870)
  if (layer === 'front') {
    const [cx,cy] = (frame.rear ? rearHelm : frontHelm)[index]
    glow(ctx,cx,cy,12,'255,126,47',.32)
    glow(ctx,cx,cy,3.5,'255,202,153',.66)
    glow(ctx,sx,sy,16,'255,105,40',.48)
    glow(ctx,sx,sy,4,'255,191,112',.72)
    // 肩甲的窄反光只沿最上層斜切鋼片延伸。
    const slope = frame.rear ? 1 : -5
    const rim = ctx.createLinearGradient(sx-13,sy,sx+13,sy)
    rim.addColorStop(0,'rgba(195,92,19,0)')
    rim.addColorStop(.52,'rgba(255,208,101,.91)')
    rim.addColorStop(1,'rgba(218,123,44,0)')
    ctx.beginPath()
    ctx.moveTo(sx-12,sy-slope)
    ctx.quadraticCurveTo(sx,sy-1,sx+12,sy+slope)
    ctx.lineWidth = 1.7
    ctx.strokeStyle = rim
    ctx.stroke()
    if (ex !== undefined && ey !== undefined) {
      glow(ctx,ex,ey,12,'255,39,4',.79)
      glow(ctx,ex,ey,4,'255,145,37',.94)
    }
  } else {
    glow(ctx,sx,sy,30,'241,73,19',.27)
  }
  if (tx) {
    const swing = !reduced && index >= 11 && index <= 14
    const power = swing ? [.7,1,.84,.24][index-11] : 0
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
      blade(10,.24 + .23*power)
      blade(2.4 + 1.4*power,.81 + .19*power)
      glow(ctx,x,y,10,ember,.34 + .23*power)
      if (power) glow(ctx,tx,ty,18,ember,.66*power)
    } else {
      // 背面跨步時只露出半截鋼刃，光暈也隨可見長度收窄。
      const halo = Math.min(20,length * .4)
      blade(halo,.15 + .11*power)
      blade(halo * .7,.26 + .18*power)
      blade(halo * .5,.38 + .2*power)
      if (swing) sweep(ctx,anchors,index)
    }
  }
  ctx.restore()
}
