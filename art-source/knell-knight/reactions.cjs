// Derived from Ember Realm play-v1-10 art-source/reactions/pack.cjs, two rows of two poses
'use strict';
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
function magick(args,input){
  return execFileSync('magick',['-limit','thread','1',...args],{input,maxBuffer:96*1024*1024,timeout:60000});
}
function raster(file,idle=false){
  const bytes=fs.readFileSync(file);
  const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20);
  if(!w||!h||w%4||h%4||w*h>16000000) throw Error('invalid grid');
  const crop=idle?['-crop',w/4+'x'+h/4+'+0+'+h/2,'+repage']:[];
  const data=magick([file,...crop,'-alpha','on','-depth','8','rgba:-']);
  if(data.length!==w*h*4/(idle?16:1)) throw Error('expected single PNG');
  return {data,w:idle?w/4:w,h:idle?h/4:h,sha256:hash(bytes)};
}

// Follow complete connected drawings across grid lines, including thin weapon tips.
// Ignore nearly invisible background haze and isolated noise.
function split({w,h,data},count,rows){
  const labels=new Uint32Array(w*h),queue=new Uint32Array(w*h);
  const cells=Array.from({length:2*rows},()=>[]),owners=[-1],parts=[];
  for(let p=0;p<w*h;p++){
    if(labels[p]||data[p*4+3]<=5) continue;
    const id=owners.length;
    let n=1,sx=0,sy=0,peak=0;
    labels[p]=id; queue[0]=p;
    for(let i=0;i<n;i++){
      const q=queue[i],x=q%w,y=Math.floor(q/w);
      sx+=x+.5; sy+=y+.5;
      peak=Math.max(peak,data[q*4+3]);
      for(let v=Math.max(0,y-1);v<=Math.min(h-1,y+1);v++){
        for(let u=Math.max(0,x-1);u<=Math.min(w-1,x+1);u++){
          const a=v*w+u;
          if(!labels[a]&&data[a*4+3]>5){labels[a]=id;queue[n++]=a;}
        }
      }
    }
    const slot=Math.floor(2*sx/n/w)+2*Math.floor(rows*sy/n/h);
    if(peak<64||n<=5){owners.push(-1);continue;}
    owners.push(slot);
    parts.push({id,slot,n,points:queue.slice(0,n)});
  }
  // Only the largest drawing in each cell is registered by its centroid.
  // An alpha gap can leave a weapon tip entirely inside the next cell.
  parts.sort((a,b)=>b.n-a.n);
  const main=new Map();
  for(const part of parts) if(!main.has(part.slot)) main.set(part.slot,part);
  for(let i=0;i<4*rows;i++){
    const present=main.get(i)?.n>w*h/(400*rows);
    if(i<count&&!present) throw Error('missing or joined pose '+i);
    if(i>=count&&present) throw Error('unexpected pose '+i);
  }
  const principals=new Map([...main].filter(([slot])=>slot<count).map(([slot,p])=>[p.id,slot]));
  const radius=Math.ceil(Math.min(w/2,h/rows)/8);
  const search=radius+1; // Include rivals within one pixel of the acceptance boundary.
  for(const {id,n,points} of parts){
    if(!principals.has(id)){
      const distance=Array(count).fill(Infinity);
      for(const p of points){
        const x=p%w,y=Math.floor(p/w);
        for(let v=Math.max(0,y-search);v<=Math.min(h-1,y+search);v++){
          for(let u=Math.max(0,x-search);u<=Math.min(w-1,x+search);u++){
            const slot=principals.get(labels[v*w+u]);
            if(slot!==undefined) distance[slot]=Math.min(distance[slot],(x-u)**2+(y-v)**2);
          }
        }
      }
      const nearest=Math.min(...distance);
      if(nearest>radius**2||distance.filter(d=>d<=(Math.sqrt(nearest)+1)**2).length!==1)
        throw Error('ambiguous detached part '+id+' in cell '+owners[id]);
      owners[id]=distance.indexOf(nearest);
    }
    cells[owners[id]].push(n);
  }
  return {cells,labels,owners,rows};
}
function measure({w,h,data},include=()=>true){
  let l=w,t=h,r=-1,b=-1,area=0,sx=0;
  for(let p=0;p<w*h;p++){
    const a=data[4*p+3]/255;
    if(!a||!include(p)) continue;
    const x=p%w,y=Math.floor(p/w);
    l=Math.min(l,x); t=Math.min(t,y); r=Math.max(r,x); b=Math.max(b,y);
    area+=a; sx+=a*(x+.5);
  }
  if(!area) throw Error('empty frame');
  // Bias toward the weight-bearing lower body but limit influence from long
  // weapons, tail tips and one foot extending well below the other.
  let low=0,mass=0;
  for(let y=Math.floor(b-(b-t)*.25);y<=b;y++) for(let x=l;x<=r;x++){
    const p=y*w+x,a=data[4*p+3]/255;
    if(a&&include(p)){low+=(x+.5)*a;mass+=a;}
  }
  const anchor=.6*sx/area+.4*low/mass;
  return {bounds:[l,t,r-l+1,b-t+1],area,anchor,bottom:b+1};
}
function extract(src,source,issues){
  const {w,h,data,labels,owners,cells}=src;
  const include=p=>owners[labels[p]]===source;
  const pose=measure(src,include);
  const [x,y,width,height]=pose.bounds;
  if(!x||!y||x+width===w||y+height===h) issues.push('source edge '+source);
  if(width>w*.56||height>h/src.rows*1.12) issues.push('large extent '+source);
  if(cells[source][1]>cells[source][0]*.1) issues.push('detached part '+source);
  const pixels=Buffer.alloc(width*height*4);
  for(let j=0;j<height;j++) for(let i=0;i<width;i++){
    const p=(y+j)*w+x+i;
    if(include(p)) data.copy(pixels,4*(j*width+i),4*p,4*p+4);
  }
  return {...pose,source,pixels};
}
function pair(src,actor,i,issues){
  const idle=raster(actor,true);
  const {w,h}=idle,rest=measure(idle);
  const poses=[2*i,2*i+1].map(n=>extract(src,n,issues));
  // Estimate scale jointly so the crouching pose can stay shorter.
  const areaScale=Math.sqrt(2*rest.area/(poses[0].area+poses[1].area));
  const heightScale=rest.bounds[3]/Math.max(...poses.map(p=>p.bounds[3]));
  const nominal=Math.sqrt(areaScale*heightScale);
  const limit=Math.min(...poses.map(({bounds:[x,,width,height],anchor})=>
    Math.min((rest.anchor-2)/(anchor-x),(w-rest.anchor-2)/(x+width-anchor),(rest.bottom-2)/height)));
  const scale=Math.min(nominal,limit);
  if(scale<nominal*.94) issues.push('clearance reduction '+i);
  const output=Buffer.alloc(2*w*h*4);
  const tiles=poses.map(({source,bounds:sourceBounds,pixels,anchor})=>{
    const [left,,width,height]=sourceBounds;
    const dw=Math.round(width*scale),dh=Math.round(height*scale);
    const x=Math.round(rest.anchor-(anchor-left)*scale),y=rest.bottom-dh;
    if(x<1||y<1||x+dw>=w||y+dh>=h) throw Error('unsafe extent '+source);
    const data=magick(['-size',width+'x'+height,'-depth','8','rgba:-','-filter','Lanczos','-resize',dw+'x'+dh+'!','rgba:-'],pixels);
    const result=measure({data,w:dw,h:dh});
    for(let j=0;j<dh;j++) data.copy(output,4*((y+j)*2*w+x+source%2*w),4*j*dw,4*(j+1)*dw);
    const [l,t,bw,bh]=result.bounds;
    const ratio=result.area/rest.area;
    if(ratio<.68||ratio>1.35) issues.push('area ratio '+source);
    return {source,sourceBounds,scale,bounds:[x+l,y+t,bw,bh],areaRatio:ratio};
  });
  const bytes=magick(['-size',2*w+'x'+h,'-depth','8','rgba:-','-strip','-define','png:compression-level=4','png32:-'],output);
  return {bytes,record:{cell:[w,h],idleSha256:idle.sha256,idleBounds:rest.bounds,sha256:hash(bytes),tiles}};
}
module.exports = function reactions(file, atlases) {
  const src=raster(file),issues=[];
  Object.assign(src,split(src,4,2));
  const pairs=atlases.map((atlas,i)=>pair(src,atlas,i,issues));
  return {pairs,issues};
}
