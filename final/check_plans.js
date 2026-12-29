const p=require('./preview/planner'),fs=require('fs'),assert=require('node:assert/strict')
const path=__dirname+'/preview/data/',get=s=>JSON.parse(fs.readFileSync(path+s+'.json'))
const items=get('indices').items,keys=items.flatMap(v=>v.nav?[[v.id,'index']]:['equal','float'].map(b=>[v.id,b]))
const done=new Set();let runs=0,n=0
for(const [key,b] of keys){
 const k=key.replace(/^eq/,'')+'-'+b
 if(!fs.existsSync(path+'plan-'+k+'.json')){throw Error('missing '+k)}
 const d=get('plan-'+k),m=d.model, count=items.find(v=>v.id===key).n
 assert.equal(m.members.length,count);assert.equal(new Set(m.members).size,count)
 assert(m.members.every(i=>i>=0&&i<=5212))
 assert(m.edges.every((edges,i)=>edges.length<=10&&edges.every(([j,v])=>j!==i&&j>=0&&j<count&&v>=0&&v<=1e13)))
 assert.equal(d.dates.length,25);assert.equal(d.dates.at(-1),'2026-12-11')
 assert(Math.abs(d.ref[key].at(-1)/1e9-items.find(v=>v.id===key).total)<1e-6)
 assert.equal(Object.keys(d.runs).length,108)
 for(const r of [...Object.values(d.runs),...Object.values(d.control)]){
   const a=p.result(r,key,d.dates)
   assert(a.nav.length===25&&a.nav[0]===0&&a.te>=0&&a.dd<=0&&a.cost>=0&&a.turn>=0&&a.count>=0&&a.monthly.every(Number.isFinite))
   assert(Math.abs(a.monthly.reduce((v,x)=>v*(1+x),1)-1-a.total)<1e-9)
 }
 if(done.has(k))continue
 for(let j=0;j<6;j++)for(const tilt of [25,50,75])for(const power of [0,50,100]){
   const out=p.model(m,d.styles[j],tilt,power,j===5)
   assert(Math.abs(p.sum(out.target)-1)<1e-10)
   for(const size of [1,10])assert(d.runs[[j,tilt,power,size].join('-')])
   for(let i=0;i<count;i++){
     assert(Math.abs(out.target[i]/out.base[i]-1)<=tilt/100+1e-8)
     assert((out.target[i]-out.base[i])*(out.raw[i]-out.base[i])>=-1e-14)
     if(!power)assert.equal(out.target[i],out.raw[i])
   }
   n+=count
 }
 for(const a of [[0,0,0,0,100],[50,24,11,3,12],[100,0,0,0,0]]){
  const x=p.model(m,a,75,100)
  assert.equal(p.sum(p.money(x.target,12345678)),12345678)
  for(const g of new Set(m.groups)){
   let ix=m.groups.flatMap((v,i)=>g===v?[i]:[]),tot=arr=>p.sum(ix.map(i=>arr[i]))
   assert(Math.abs(tot(x.base)-tot(x.target))<1e-9)
   assert(Math.abs(tot(x.raw.map((v,i)=>Math.abs(v-x.base[i])))-tot(x.target.map((v,i)=>Math.abs(v-x.base[i]))))<1e-8)
  }
 }
 done.add(k);runs+=108
}
const codes=new Map([['000001','000001.SZ'],['600036','600036.SH']])
assert.equal(p.parse('000001,20%\n600036,10',codes).get('600036'),.1)
for(const row of ['000001,1\n000001,1','999999,8','000001,110','000001,-1','000001.SH,10'])assert.throws(()=>p.parse(row,codes))
assert.equal(done.size,21)
assert.equal(runs,2268)
console.log('PASS',items.length,'benchmark settings,',runs,'simulations,',n,'target weights')
