'use strict'
const assert=require('node:assert/strict'),M=require('./preview/pricing-math'),P=require('./preview/proof')
const read=k=>require('./preview/data/'+k+'.json'),b=read('pricing-base'),meta=read('proof-signals')
let cases=0,robust=0,pairs=0,cross=0
const near=(a,c,e=1e-7)=>assert(Math.abs(a-c)<e,String([a,c]))
for(const [t,a] of Object.entries(meta)){
 assert.equal(a.length,b.stocks.length)
 for(const [v,p,k] of a)if(p||k)assert(P.idate(p)<P.idate(k)&&P.idate(k)<=t)
}
for(const pool of ['300','500','800','all']){
 const src=read('pricing-'+pool),q=read('proof-'+pool),dates=Object.keys(src)
 for(const g of Object.keys(src[dates[0]].graphs)){
  const D=P.build(M,b,src,q,meta,g,10)
  for(const t of dates){
   const a=src[t],f=M.frame(b,t,a,g,10),w=M.frame(b,t,{...a,y:null},g,10)
   assert.equal(f.rows.length,w.rows.length)
   for (const z of f.rows){
    const u=w.by.get(z.id),L=D.link(t,z),C=D.financial(t,z,f),v=D.split(z),r=D.sensitivity(z,f)
    near(z.x,u.x);near(z.v,u.v)
    assert.equal(M.score(z,51),M.score(u,51));assert.equal(z.id,u.id)
    near(v.self+v.peers,z.x)
    assert(L.a.length===L.retain+L.left.length&&L.after.length===L.retain+L.added.length)
    assert(!L.a.includes(z.id)&&!L.after.includes(z.id))
    if(L.x!=null){assert(L.nPair>=5&&Math.abs(L.x)<=1&&Math.abs(L.y)<=1);pairs++}
    for(const d of C.diff)assert(d.delta==null||d.count>=3)
    if(C.known)assert(C.known<=t)
    if(C.newer)assert(C.known>b.anchor[t])
    cases++
    if(r.flip)cross++
    if(z.j%16)continue
    const js=z.neighbors
    const vs=js.map(j=>(a.r[z.j]-M.mean(js.filter(k=>k!==j).map(k=>a.r[k])))/1e8)
    near(r.lo,Math.min(...vs));near(r.hi,Math.max(...vs))
    const manual=f.adjust(z.id,D.values(f,z).filter(i=>i!==r.who))
    near(manual.x,z.x+r.best);assert.equal(D.link(t,manual),null)
    for(const k of Object.keys(P.names))assert.equal(D.passes(t,z,f,k),D.passes(t,u,w,k))
    robust++
   }
   if(pool!=='all'){
    const A=M.allocation(f,{w:77},75,75,false,z=>D.passes(t,z,f,'aligned')),sums=new Map()
    for(const x of A){if(!x.active)assert.equal(x.signal,.5);sums.set(x.sec,(sums.get(x.sec)||0)+x.weight-1/A.length)}
    for(const a of sums.values())near(a,0,1e-10)
   }
  }
 }
}
console.log({cases,robust,pairs,cross})
