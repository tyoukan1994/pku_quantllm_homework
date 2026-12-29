'use strict'
const assert=require('node:assert/strict'),M=require('./preview/pricing-math')
const load=k=>require('./preview/data/pricing-'+k+'.json')
const b=load('base'),paths=load('net')
for(const pool of ['800','all','300','500']){
 const src=load(pool),dates=Object.keys(src)
 let total=0,observed=0,dual=0,after=[]
 for (const t of dates){
  const a=src[t],g=pool==='all'?'learn':'old',f=M.frame(b,t,a,g,10)
  assert(b.anchor[t]<t)
  assert.equal(!a.y,t===dates.at(-1))
  total+=f.rows.length;observed+=f.rows.filter(z=>z.vs!==null).length
  const common=f.rows.filter(z=>z.vs!==null&&z.v<0&&z.x<0)
  if(common.length){dual+=common.length;after.push(M.mean(common.map(z=>z.vs)))}
  for (const z of f.rows){
    assert(z.neighbors.length>=5&&!z.neighbors.includes(z.j))
    assert(M.score(z,0)===z.b||Math.abs(M.score(z,0)-z.b)<1e-10)
    const h=f.adjust(z.id,z.neighbors.map(k=>f.ids[k]))
    assert(h&&h.x===z.x&&h.v===z.v&&M.score(h,50)===M.score(z,50))
  }
  if(pool!=='all')for(const w of [0,30,50,75,100]){
   const res=M.allocation(f,{w},30,50,false),inc=new Map()
   for(const z of res){assert(z.weight>=.499999/res.length&&z.weight<=1.50001/res.length);inc.set(z.sec,(inc.get(z.sec)||0)+z.weight-1/res.length)}
   assert([...inc.values()].every(i=>Math.abs(i)<1e-10))
  }
 }
 if(pool==='800'){
  assert.equal(dual,4401);assert.equal(observed,17065)
  assert(Math.abs(M.mean(after)-10.61238)<.0001)
  const end=paths[pool]
  assert(Math.abs(1e4*(end.B_old.at(-1)-end.B_ind.at(-1))-16.494822)<.00001)
 }
 console.log(pool,{total,observed,dual})
}
