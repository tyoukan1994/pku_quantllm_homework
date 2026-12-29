'use strict'
// Relative observations use a common offset per date. All operations below cancel it.
const RelativePrice=(()=>{
 const U=1e10, mean=a=>a.length?a.reduce((v,w)=>v+w,0)/a.length:null
 const med=a=>{if(!a.length)return null;a.sort((v,w)=>v-w);return (a[a.length>>1]+a[(a.length-1)>>1])/2}
 const ratio=x=>x==null?null:100*Math.expm1(x/U)
 function rank(rows,k,key){
  const a=rows.map(r=>r[k]).sort((x,y)=>y-x),positions=new Map()
  for(let i=0;i<a.length;){let j=i+1;while(j<a.length&&a[i]===a[j])j++
   positions.set(a[i],a.length===1?50:50*(i+j-1)/(a.length-1));i=j}
  for(const r of rows)r[key]=positions.get(r[k])
  return v=>{if(positions.has(v))return positions.get(v)
   let lo=0,hi=a.length;while(lo<hi){const m=(lo+hi)>>1;if(a[m]>v)lo=m+1;else hi=m}
   return 100*lo/a.length}
 }
 function frame(base,t,src,g,n){
  const at=base.dates.indexOf(t)+12, ids=src.id,ix=new Map(ids.map((a,b)=>[a,b])), members=new Set(src.members)
  const r=src.r,y=src.y||[],V=base.values[at],secs=new Map(),rows=[],by=new Map(),issues=new Map()
  const valid=j=>j!=null&&j>=0&&r[j]!=null&&V[ids[j]]!=null
  const eligible=list=>list.filter(valid)
  const value=j=>V[ids[j]]
  // Per-industry sums and order statistics. Remove the anchor from its own comparison.
  ids.forEach((id,j)=>{
   if(!valid(j)||!base.sec[src.sec[j]])return
   const key=src.sec[j]
   if(!secs.has(key))secs.set(key,{peers:[],r:0,y:0,ny:0,order:new Map()})
   const s=secs.get(key);s.peers.push(j);s.r+=r[j]
   if(y[j]!=null){s.y+=y[j];s.ny++}
  })
  for(const s of secs.values()){
   s.peers.sort((a,b)=>value(a)-value(b));s.peers.forEach((v,i)=>s.order.set(v,i))
  }
  const future=(list,min)=>{
   const z=list.map(j=>y[j]).filter(v=>v!=null)
   return z.length>=min?mean(z):null
  }
  const group=j=>secs.get(src.sec[j])?.peers.filter(k=>k!==j)||[]
  function row(j,list,manual=false){
   const id=ids[j],s=secs.get(src.sec[j]),N=s.peers.length-1,pos=s.order.get(j)
   const pick=p=>value(s.peers[p+(pos<=p?1:0)])
   const indX=(r[j]-(s.r-r[j])/N)/U*100,indL=value(j)-(pick(N>>1)+pick((N-1)>>1))/2
   const industry=!manual&&g==='ind',min=manual?Math.min(5,list.length):5
   const nearby=industry?null:eligible(list)
   if(!industry&&(!list.length||nearby.length<min))return null
   const x=industry?indX:(r[j]-mean(nearby.map(k=>r[k])))*100/U
   const l=industry?indL:value(j)-med(nearby.map(value))
   const visible=Object.values(src.graphs).every(a=>future(eligible(a[j]),5)!=null)
   const b=y[j]!=null&&s.ny>1&&visible?(s.y-y[j])/(s.ny-1):null
   const h=industry?b:future(nearby,min)
   const ok=b!=null&&h!=null
   return {id,j,sec:src.sec[j],x,v:ratio(l),indX,indV:ratio(indL),neighbors:nearby,count:industry?N:nearby.length,
    rel:ok?(y[j]-h)*1e4/U:null,vs:ok?(y[j]-b)*1e4/U:null,manual}
  }
  for(const id of src.members){
   const j=ix.get(id)
   let issue=j==null?'上月不在该范围，缺少期初关系':!valid(j)?'估值、行情或风险状态不满足可比要求':
    !(secs.get(src.sec[j])?.peers.length>1)?'同业参照不足':Object.values(src.graphs).some(a=>eligible(a[j]).length<5)?'对照网络中有效近邻不足五家':''
   if(issue){issues.set(id,issue);continue}
   const z=row(j,g==='ind'?[]:src.graphs[g][j].slice(0,n))
   if(!z){issues.set(id,'选定范围内有效近邻不足五家');continue}
   rows.push(z);by.set(id,z)
  }
  const P=rank(rows,'x','p'),B=rank(rows,'v','b')
  function adjust(id,chosen){
   const original=by.get(id)
   if(!original||!chosen)return original
   const list=[...new Set(chosen)].filter(i=>i!==id).map(i=>ix.get(i))
   const z=row(original.j,list,true)
   if(z){z.p=P(z.x);z.b=B(z.v)}
   return z
  }
  function normal(z){
   if('normal' in z)return z.normal
   if(!z.neighbors){
    // Calculate leave-one-out historical medians once per date and industry.
    const sector=secs.get(z.sec)
    if(!sector.normal){
     const out=new Map(sector.peers.map(j=>[j,[]]))
     for(let d=at-12;d<at;d++){
      const v=base.values[d]
      const order=sector.peers.filter(j=>v[ids[j]]!=null).sort((a,b)=>v[ids[a]]-v[ids[b]])
      const N=order.length-1
      if(!N)continue
      order.forEach((j,pos)=>{
       const pick=p=>v[ids[order[p+(pos<=p?1:0)]]]
       out.get(j).push(v[ids[j]]-(pick(N>>1)+pick((N-1)>>1))/2)
      })
     }
     sector.normal=new Map(Array.from(out,([k,a])=>[k,a.length>=9?ratio(med(a)):null]))
    }
    z.normal=sector.normal.get(z.j)
    return z.normal
   }
   const peers=z.neighbors.map(k=>ids[k])
   const series=[],cut=z.neighbors?Math.min(5,peers.length):1
   for(let d=at-12;d<at;d++){
    const v=base.values[d]
    if(v[z.id]==null)continue
    const values=peers.map(k=>v[k]).filter(a=>a!=null)
    if(values.length>=cut)series.push(v[z.id]-med(values))
   }
   z.normal=series.length>=9?ratio(med(series)):null
   return z.normal
  }
  function relative(z,i){
   const j=ix.get(i)
   if(!valid(j))return null
   return {x:100*(r[j]-r[z.j])/U,v:ratio(value(j)-value(z.j)),sec:src.sec[j]}
  }
  return {rows,by,normal,group,adjust,relative,issues,src,members,ids}
 }
 const score=(z,w)=>(z.p*w+z.b*(100-w))/100
 const cat=(x,v)=>x<0?v<0?'dual':'lag':v<0?'cheap':'other'
 function test(z,f,s){
  if(s.sec!==''&&s.sec!==String(z.sec))return false
  if(score(z,s.w)+1e-9<s.min)return false
  if(s.lag&&z.x> -Number(s.lag))return false
  if(s.cheap&&z.v> -Number(s.cheap))return false
  if(s.gap&&(f.normal(z)==null||z.normal-z.v<Number(s.gap)))return false
  const k=cat(z.x,z.v),b=cat(z.indX,z.indV)
  if(s.state==='deep')return k==='dual'&&f.normal(z)!=null&&z.v<z.normal
  if(s.state==='only')return k==='dual'&&b!=='dual'
  if(s.state==='both')return k==='dual'&&b==='dual'
  return s.state==='any'||s.state===k
 }
 // Same long-only industry budgets and relative tilt as the platform, no second redistribution.
 function allocation(f,s,portion,tilt,neutral,allow){
  const d=f.src,n=d.members.length,group=new Map()
  if(!d.factors)throw Error('指数成分缺失')
  const v=d.members.map((id,i)=>{
   const sec=d.groups[i],z=f.by.get(id),active=!!z&&(!allow||allow(z)),signal=neutral||!active?0.5:score(z,s.w)/100
   const x=mean(d.factors[i])/1e8*(1-portion/100)+signal*portion/100
   if(!group.has(sec))group.set(sec,{sum:0,n:0,peak:1})
   const a=group.get(sec);a.sum+=x;a.n++
   return {id,sec,x,signal,active,missing:!z}
  })
  for(const r of v){const a=group.get(r.sec);r.dev=2*(r.x-a.sum/a.n);a.peak=Math.max(a.peak,Math.abs(r.dev))}
  for(const r of v)r.weight=(1+tilt/100*r.dev/group.get(r.sec).peak)/n
  return v
 }
 return {frame,score,cat,test,mean,med,allocation}
})()
if(typeof module!=='undefined')module.exports=RelativePrice
