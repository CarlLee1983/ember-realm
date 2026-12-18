'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const {createHash}=require('node:crypto')
const assert=require('node:assert/strict')
const frames=require('./frames.cjs')
const reactions=require('./reactions.cjs')
const inputs=require('./sources.json')

const publicRoot=process.argv[2]
assert(publicRoot,'Pass the destination public directory as the only argument.')
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
function source(name){
  const file=path.join(__dirname,name+'.png')
  assert.equal(hash(fs.readFileSync(file)),inputs[name].sha256,name)
  return file
}
function write(folder,bytes,rear=false){
  const key='knell-knight'+(rear?'-rear':'')+'.png'
  const dir=path.join(publicRoot,folder,'forms')
  fs.mkdirSync(dir,{recursive:true})
  const target=path.join(dir,key)
  fs.writeFileSync(target,bytes)
  console.log(hash(bytes),'',folder+'/forms/'+key)
  return target
}
// Original play-v1-10 legacies/pack.cjs portrait filter and transparent padding.
function portrait(size){
  const edge=size*15/16
  return execFileSync('magick',[source('portrait'),'-filter','Lanczos','-resize',edge+'x'+edge,
    '-background','none','-gravity','center','-extent',size+'x'+size,'-strip',
    '-define','png:exclude-chunk=date,time','PNG32:-'],{env:{...process.env,MAGICK_THREAD_LIMIT:'1'}})
}
const icon=write('illustrations',portrait(96))
write('motion',portrait(288))
const atlases=['front','rear'].map((name,i)=>{
  const {outputs,issues}=frames(source(name),icon,{})
  assert.deepEqual(issues,[],name+' '+issues)
  write('frames',outputs[0],i)
  return write('frames-hd',outputs[1],i)
})
const {pairs,issues}=reactions(source('recoil'),atlases)
assert.deepEqual(issues,[],issues.join(', '))
pairs.forEach(({bytes},i)=>write('reactions',bytes,i))
