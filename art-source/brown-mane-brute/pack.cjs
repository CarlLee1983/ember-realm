'use strict'
// 由三張透明原畫切格、對位並輸出遊戲圖檔。執行 node pack.cjs <public 目錄>。
const fs=require('node:fs')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const {createHash}=require('node:crypto')
const assert=require('node:assert/strict')
const {sheets,order}=require('./sources.json')

const id='brown-mane-brute'
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
function magick(args,input){
  return execFileSync('magick',['-limit','thread','1',...args],{input,maxBuffer:96*1024*1024,timeout:60000})
}
const rgba=(w,h)=>['-size',w+'x'+h,'-depth','8','rgba:-']
const png=['-strip','-define','png:exclude-chunk=date,time','PNG32:-']

// 整張找連通區，依重心歸格。跨過格線的棒頭仍跟著本體，不做矩形硬切。
function poses(name){
  const {cols,rows,sha256}=sheets[name]
  const file=path.join(__dirname,name+'.png'),bytes=fs.readFileSync(file)
  assert.equal(hash(bytes),sha256,name)
  const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20)
  const data=magick([file,'-alpha','on','-depth','8','rgba:-'])
  const seen=new Uint8Array(w*h),queue=new Uint32Array(w*h)
  const cells=Array.from({length:cols*rows},()=>[])
  for(let p=0;p<w*h;p++){
    if(seen[p]||data[p*4+3]<=8) continue
    let n=1,sx=0,sy=0,peak=0
    seen[p]=1;queue[0]=p
    for(let i=0;i<n;i++){
      const q=queue[i],x=q%w,y=Math.floor(q/w)
      sx+=x;sy+=y;peak=Math.max(peak,data[q*4+3])
      for(let v=Math.max(0,y-1);v<=Math.min(h-1,y+1);v++) for(let u=Math.max(0,x-1);u<=Math.min(w-1,x+1);u++){
        const a=v*w+u
        if(!seen[a]&&data[a*4+3]>8){seen[a]=1;queue[n++]=a}
      }
    }
    if(peak<96||n<40) continue
    cells[Math.floor(sx/n*cols/w)+cols*Math.floor(sy/n*rows/h)].push(queue.slice(0,n))
  }
  return cells.map((parts,i)=>{
    assert(parts.length,name+' 缺第 '+i+' 格')
    parts.sort((a,b)=>b.length-a.length)
    assert(parts.slice(1).every(part=>part.length<parts[0].length*.02),name+' 第 '+i+' 格有脫離的大塊')
    let l=w,t=h,r=0,b=0
    for(const part of parts) for(const p of part){
      const x=p%w,y=Math.floor(p/w)
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
    }
    assert(l>0&&t>0&&r<w-1&&b<h-1,name+' 第 '+i+' 格貼到原稿邊緣')
    const width=r-l+1,height=b-t+1,pixels=Buffer.alloc(width*height*4)
    for(const part of parts) for(const p of part){
      data.copy(pixels,((Math.floor(p/w)-t)*width+p%w-l)*4,p*4,p*4+4)
    }
    return {left:l,top:t,width,height,pixels}
  })
}

// 格寬 160、高 144，腳底在第 126 列；density 2 是高解析版。anchor 是原稿上兩腳中點與地面。
function place(out,outWidth,index,cols,pose,anchor,scale,density){
  const cw=160*density,ch=144*density,s=scale*density/2
  const [ax,ay=pose.top+pose.height]=anchor
  const dw=Math.round(pose.width*s),dh=Math.round(pose.height*s)
  const x=Math.round(cw/2+(pose.left-ax)*s),y=Math.round(126*density+(pose.top-ay)*s)
  assert(x>=1&&y>=1&&x+dw<cw&&y+dh<ch,'第 '+index+' 格超出畫格 '+[x,y,dw,dh])
  const data=magick([...rgba(pose.width,pose.height),'-filter','Lanczos','-resize',dw+'x'+dh+'!','rgba:-'],pose.pixels)
  const ox=index%cols*cw,oy=Math.floor(index/cols)*ch
  for(let j=0;j<dh;j++) data.copy(out,((oy+y+j)*outWidth+ox+x)*4,j*dw*4,(j+1)*dw*4)
}

function sheet(cells,cols,density){
  const w=cols*160*density,h=Math.ceil(cells.length/cols)*144*density,out=Buffer.alloc(w*h*4)
  cells.forEach(({pose,anchor,scale},i)=>place(out,w,i,cols,pose,anchor,scale,density))
  return magick([...rgba(w,h),...png],out)
}

const root=process.argv[2]
assert(root,'請指定輸出的 public 目錄')
function write(folder,bytes){
  const dir=path.join(root,folder,'monsters')
  fs.mkdirSync(dir,{recursive:true})
  fs.writeFileSync(path.join(dir,id+'.png'),bytes)
  console.log(hash(bytes)+'  '+folder+'/monsters/'+id+'.png')
}

const cellsOf=name=>poses(name).map((pose,i)=>({pose,anchor:sheets[name].anchors[i],scale:sheets[name].scale}))
const walk=cellsOf('walk')
const atlas=[...order.map(i=>walk[i]),...cellsOf('attack')]
const hd=sheet(atlas,4,2)
write('frames-hd',hd)
write('frames',sheet(atlas,4,1))
write('reactions',sheet(cellsOf('recoil'),2,2))
// 圖鑑大圖、步態預覽與小圖示都取第九格（扛棒待機）。
const idle=magick(['png:-','-crop','320x288+0+576','+repage','-trim','+repage',...png],hd)
for(const [folder,size] of [['motion',288],['illustrations',96],['art',32]]){
  const edge=Math.round(size*15/16)
  write(folder,magick(['png:-','-filter','Lanczos','-resize',edge+'x'+edge,'-background','none','-gravity','center','-extent',size+'x'+size,...png],idle))
}
