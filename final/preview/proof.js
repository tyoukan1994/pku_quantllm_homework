'use strict'
// All joins use permanent universe indices, never row positions across periods.
const PeerProof=(()=>{
 const names={any:'全部归因',own:'本股弱于行业',other:'参照强于行业',drag:'双方共同拉开',unstable:'留存少且联动减弱',aligned:'留存多且联动未减',weak:'营收与利润增速均落后',changed:'本月有新报告',flip:'剔除一家后反向'}
 const idate=d=>d?String(d).replace(/^(....)(..)(..)$/,'$1-$2-$3'):''
 function build(M,b,src,extra,stat,g,n){
  const times=Object.keys(src),index=new Map(),positions=new Map(),curr=new Map(),map=new WeakMap()
  for(let i=0;i<times.length;i++){
   const d=times[i],end=extra.ends?extra.ends[d]:src[times[i+1]]||extra.last
   if(!end)continue
   index.set(d,new Map(end.id.map((v,j)=>[v,j])))
   curr.set(d,end);positions.set(d,i)
  }
  function split(z){
   // Gap = stock - (ex-self industry mean) + (ex-self industry mean) - peers.
   const self=z.indX,peers=z.x-self,side=z.x<0?-1:1
   const p=side*self>1e-8,q=side*peers>1e-8
   const kind=Math.abs(z.x)<1e-8?'tie':p&&q?'drag':p?'own':'other'
   const label=kind==='tie'?'几乎持平':kind==='drag'?'双方拉开':kind==='own'?(side<0?'本股偏弱':'本股偏强'):(side<0?'参照偏强':'参照偏弱')
   return {self,peers,kind,label}
  }
  function link(t,z){
   if(g==='ind'||z.manual)return null
   if(map.has(z))return map.get(z)
   const d=src[t],end=curr.get(t),k=index.get(t)?.get(z.id),links=end?.graphs[g]?.[k]
   if(!links)return null
   const before=d.graphs[g][z.j].slice(0,n),a=before.filter(i=>i>=0).map(i=>d.id[i])
   const after=links.slice(0,n).filter(i=>i>=0).map(i=>end.id[i])
   const left=a.filter(i=>!after.includes(i)),added=after.filter(i=>!a.includes(i))
   const retain=a.length-left.length,valid=after.length>=5&&a.length>=5
   const pack=extra.corr[t][g][z.j]
   const m=[],r=[]
   for(let j=0;j<before.length;j++)if(pack[j]>=0&&z.neighbors.includes(before[j])){
    m.push((Math.floor(pack[j]/2001)-1000)/1000);r.push((pack[j]%2001-1000)/1000)
   }
   const nPair=m.length,x=nPair>=5?M.med(m):null,y=nPair>=5?M.med(r):null
   const worse=x!==null&&y<x,stable=x!==null&&y>=x
   const state=!valid||x==null?'short':retain*2<a.length&&worse?'unstable':retain*2>=a.length&&stable?'aligned':'mixed'
   const value={a,after,left,added,retain,valid,nPair,x,y,state}
   map.set(z,value);return value
  }
  function values(f,z){return (z.neighbors||f.group(z.j)).map(k=>f.ids[k])}
  function financial(t,z,f){
   let a=stat[t],u=a[z.id],others=values(f,z).map(j=>a[j]),period=u[1],known=idate(u[2])
   const same=others.filter(o=>o[1]===period&&o[2]&&idate(o[2])<=t)
   const min=3
   const diff=[3,4,5].map(j=>{
    const obs=same.map(o=>o[j]).filter(Number.isFinite)
    return {count:obs.length,delta:period&&known<=t&&u[j]!=null&&obs.length>=min?(u[j]-M.med(obs))/1000:null}
   })
   const pb=others.map(o=>o[0]).filter(Number.isFinite)
   return {diff,period:idate(period),known,matched:same.length,newer:!!known&&known>b.anchor[t]&&known<=t,
    raw:pb.length===others.length&&u[0]!=null?Math.expm1((u[0]-M.med(pb))/1e7)*100:null}
  }
  function sensitivity(z,f){
   const js=z.neighbors||f.group(z.j)
   if(js.length<2)return null
   const r=f.src.r
   let best=0,who,lo=Infinity,hi=-Infinity
   for(let j of js){
    const delta=((r[j]-r[z.j])/1e8+z.x)/(js.length-1)
    if(who==null||Math.abs(delta)>Math.abs(best)){best=delta;who=f.ids[j]}
    lo=Math.min(lo,z.x+delta);hi=Math.max(hi,z.x+delta)
   }
   return {best,who,lo,hi,flip:lo<-1e-7&&hi>1e-7}
  }
  function passes(t,z,f,r){
   switch(r){
    case 'own':return z.indX<0
    case 'other':return z.x<z.indX-1e-8
    case 'drag':return split(z).kind==='drag'
    case 'unstable':case 'aligned':return link(t,z)?.state===r
    case 'changed':{const v=idate(stat[t][z.id][2]);return v&&v>b.anchor[t]&&v<=t}
    case 'weak':return financial(t,z,f).diff.slice(0,2).every(x=>x.delta!=null&&x.delta<0)
    case 'flip':return !!sensitivity(z,f)?.flip
    default:return true
   }
  }
  return {split,link,financial,values,sensitivity,passes}
 }
 return {names,idate,build}
})()
if(typeof module!=='undefined')module.exports=PeerProof
