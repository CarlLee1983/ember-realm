// Derived from Ember Realm play-v1-10 art-source/full/tools/pack.cjs
'use strict';
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const round=x=>Math.round(x*1000)/1000;
const indices=Array.from({length:16},(_,i)=>i);
function median(a) {
  const v=[...a].sort((x,y)=>x-y);
  return (v[v.length/2-1]+v[v.length/2])/2;
}
function magick(args,input){
  return execFileSync('magick',['-limit','thread','1',...args],{input,maxBuffer:96*1024*1024,timeout:60000});
}
function raster(file){
  const bytes=fs.readFileSync(file);
  const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20);
  if(!w||!h||w*h>16000000) throw Error('invalid PNG size');
  const data=magick([file,'-alpha','on','-depth','8','rgba:-']);
  if(data.length!==w*h*4) throw Error('expected one PNG');
  return {w,h,data,sha256:hash(bytes)};
}
function box(){return {l:Infinity,t:Infinity,r:-1,b:-1,n:0,sx:0,sy:0};}
function add(c,x,y){
  c.l=Math.min(c.l,x); c.r=Math.max(c.r,x);
  c.t=Math.min(c.t,y); c.b=Math.max(c.b,y);
  c.n++; c.sx+=x+.5; c.sy+=y+.5;
}
const bounds=c=>[c.l,c.t,c.r-c.l+1,c.b-c.t+1];
const center=c=>[round(c.sx/c.n),round(c.sy/c.n)];
function measure({w,data},x0,y0,width,height){
  const c=box();
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    if(data[((y+y0)*w+x+x0)*4+3]) add(c,x,y);
  }
  if(!c.n) throw Error('empty image');
  return c;
}
// Some PNGs have a low-alpha veil across every pose. Sample the perimeter
// per cell, then use a single sheet-wide curve so crossed grid lines stay
// invisible. Never infer transparency from color or erase an opaque matte.
function cleanVeil({data,w,h},rows,alphaFloor){
  const floors=indices.slice(0,4*rows).map(i=>{
    const x=Math.floor(i%4*w/4), y=Math.floor(Math.floor(i/4)*h/rows);
    const right=Math.floor(x+w/4)-1, bottom=Math.floor(y+h/rows)-1;
    const samples=[];
    for(let u=x;u<=right;u++) samples.push(data[(y*w+u)*4+3],data[(bottom*w+u)*4+3]);
    for(let v=y;v<=bottom;v++) samples.push(data[(v*w+x)*4+3],data[(v*w+right)*4+3]);
    samples.sort((a,b)=>a-b);
    return samples[Math.floor(samples.length/4)];
  });
  const floor=median(floors);
  if(alphaFloor===undefined){
    if(floors.filter(a=>a>5&&a<=32).length<3*rows) return null;
  }else if(!Number.isInteger(alphaFloor)||alphaFloor<6||alphaFloor>96){
    throw Error('invalid alpha floor');
  }
  const black=alphaFloor??Math.min(64,6*floor),white=245;
  for(let i=3;i<data.length;i+=4){
    data[i]=Math.max(0,Math.min(255,Math.round((data[i]-black)*255/(white-black))));
  }
  return {floors,black,white};
}
// Label the entire sheet first. Even where two bounding boxes overlap, each
// actual pixel belongs to exactly one component, with no rectangular cuts.
function segment({w,h,data},rows){
  const labels=new Uint32Array(w*h),queue=new Uint32Array(w*h);
  const cells=indices.slice(0,4*rows).map(()=>[]),owners=[-1];
  let discarded=0;
  for(let p=0;p<w*h;p++){
    if(labels[p]||data[p*4+3]<=5) continue;
    const id=owners.length,c=box();
    let peak=0,length=1;
    labels[p]=id; queue[0]=p;
    for(let i=0;i<length;i++){
      const q=queue[i],x=q%w,y=Math.floor(q/w);
      add(c,x,y);
      peak=Math.max(peak,data[q*4+3]);
      for(let yy=Math.max(0,y-1);yy<=Math.min(h-1,y+1);yy++){
        for(let xx=Math.max(0,x-1);xx<=Math.min(w-1,x+1);xx++){
          const a=yy*w+xx;
          if(!labels[a]&&data[a*4+3]>5){labels[a]=id;queue[length++]=a;}
        }
      }
    }
    if(peak<32||length<=4&&peak<96){discarded+=length;owners.push(-1);continue;}
    const slot=Math.floor(4*c.sx/c.n/w)+4*Math.floor(rows*c.sy/c.n/h);
    owners.push(slot); cells[slot].push(c);
  }
  const poses=cells.map((pieces,i)=>{
    pieces.sort((a,b)=>b.n-a.n);
    const main=pieces[0];
    if(!main||main.n<w*h/(400*rows)) throw Error('missing or merged pose '+i);
    const c=box();
    for(const p of pieces){
      c.l=Math.min(c.l,p.l); c.r=Math.max(c.r,p.r);
      c.t=Math.min(c.t,p.t); c.b=Math.max(c.b,p.b);
    }
    return {...c,main,parts:pieces.length,second:pieces[1]?.n??0};
  });
  return {labels,owners,poses,discarded};
}
// Area sampling in premultiplied alpha. Reuse the same continuous geometry
// at both densities and always sample the original, never the smaller atlas.
function draw(src,out,tile,density,index){
  const {w,data,labels,owners}=src;
  const {source,sourceBounds:[left,top,width,height],scale,anchorX,footY}=tile;
  const cw=out.w/4,ch=out.h/4,s=scale*density;
  const layer=new Float32Array(cw*ch*4);
  for(let y=top;y<top+height;y++) for(let x=left;x<left+width;x++){
    const p=y*w+x;
    if(owners[labels[p]]!==source) continue;
    const x0=x*s-Math.round(anchorX*scale)*density+cw/2,y0=(y-top-height)*s+footY*density;
    const x1=x0+s,y1=y0+s;
    for(let j=Math.floor(y0);j<y1;j++) for(let i=Math.floor(x0);i<x1;i++){
      if(i<1||j<1||i>=cw-1||j>=ch-1) throw Error('pose '+source+' needs more clearance');
      const weight=(Math.min(i+1,x1)-Math.max(i,x0))*(Math.min(j+1,y1)-Math.max(j,y0))*data[p*4+3];
      const q=(j*cw+i)*4;
      for(let k=0;k<3;k++) layer[q+k]+=data[p*4+k]*weight;
      layer[q+3]+=weight;
    }
  }
  const ox=index%4*cw,oy=Math.floor(index/4)*ch;
  for(let j=0;j<ch;j++) for(let i=0;i<cw;i++){
    const q=(j*cw+i)*4,a=layer[q+3];
    if(a<.5) continue;
    const pos=((j+oy)*out.w+i+ox)*4;
    for(let k=0;k<3;k++) out.data[pos+k]=Math.round(layer[q+k]/a);
    out.data[pos+3]=Math.min(255,Math.round(a));
  }
  const c=measure(out,ox,oy,cw,ch);
  const digest=createHash('sha256');
  for(let y=c.t;y<=c.b;y++){
    const start=((y+oy)*out.w+ox+c.l)*4;
    digest.update(out.data.subarray(start,start+(c.r-c.l+1)*4));
  }
  return {bounds:bounds(c),center:center(c),pixels:c.n,sha256:digest.digest('hex')};
}
function layout(src,order,unit,height,override){
  const rows=order.length/4;
  const alphaCleanup=cleanVeil(src,rows,override.alphaFloor);
  Object.assign(src,segment(src,rows));
  const {poses}=src;
  const walk=order.slice(0,8).map(i=>poses[i].main);
  const nominal=height/median(walk.map(c=>bounds(c)[3]));
  const area=median(walk.map(c=>c.n));
  const issues=[];
  const tiles=order.map(source=>{
    const c=poses[source],m=c.main;
    const {dx=0,dy=0,scale=1}=override.frames?.[source]??{};
    const factor=scale*(override.scale??1);
    if(![dx,dy,factor].every(Number.isFinite)||factor<=0) throw Error('bad override');
    const anchorX=m.sx/m.n-dx/(nominal*factor),footY=126*unit+dy;
    if(!c.t||!c.l||c.r===src.w-1||c.b===src.h-1) issues.push('source edge '+source);
    if(c.second>m.n*.2) issues.push('large detached part '+source);
    if(m.n/area<.6||m.n/area>1.5) issues.push('area outlier '+source);
    return {source,sourceBounds:bounds(c),sourceCenter:center(m),parts:c.parts,areaRatio:round(m.n/area),anchorX,footY,factor};
  });
  const limit=Math.min(...tiles.map(({sourceBounds:[x,,w,h],anchorX,footY,factor})=>
    Math.min((80*unit-2)/Math.max(anchorX-x,x+w-anchorX),(footY-2)/h)/factor));
  const common=Math.min(limit,nominal);
  if(common<nominal*.95) issues.push('sheet reduced for clearance');
  for(const tile of tiles) tile.scale=common*tile.factor;
  return {alphaCleanup,nominal,common,issues,tiles};
}
module.exports = function frames(file, portrait, override) {
  const src=raster(file),rest=raster(portrait);
  if(![96,192].includes(rest.w)||rest.w!==rest.h) throw Error('unexpected rest dimensions');
  const unit=rest.w/96,restBounds=bounds(measure(rest,0,0,rest.w,rest.h));
  const order=override.order??indices;
  if(order.length!==16||!indices.every(i=>order.includes(i))) throw Error('invalid order');
  const {issues,tiles}=layout(src,order,unit,restBounds[3],override);
  const outputs=[];
  for(const density of [1,2]){
    const w=640*unit*density,h=576*unit*density;
    const out={w,h,data:Buffer.alloc(w*h*4)};
    tiles.forEach((tile,i)=>{
      const result=draw(src,out,tile,density,i);
      if(density===1) Object.assign(tile,result);
      else tile.hd=result;
    });
    const bytes=magick(['-size',w+'x'+h,'-depth','8','rgba:-','-strip','-define','png:compression-level=4','png32:-'],out.data);
    outputs.push(bytes);
  }
  const heights=tiles.slice(0,8).map(t=>t.bounds[3]);
  const walkHeightRange=[Math.min(...heights),Math.max(...heights)];
  if(walkHeightRange[1]>1.2*walkHeightRange[0]) issues.push('walk height variation');
  if(new Set(tiles.map(t=>t.sha256)).size<16) issues.push('duplicate poses');
  return {outputs,tiles,issues};
}
