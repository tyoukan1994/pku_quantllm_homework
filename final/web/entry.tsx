import {Lookup} from './lookup'
export {lookup,closeLookup} from './lookup'
import {Icon} from './ui'
import {useState} from 'react'
import {createRoot,type Root} from 'react-dom/client'
import {Desk} from './context'
import {Recognition} from './recognition'
import {CloseReview} from './closeReview'
import {first,last,recognitionPanel} from './studyShared'

let root:Root|undefined
type StockURL=(page:string,code:string)=>string
type Props={page:string;query:string;stocks:string[][];stockUrl:StockURL}
const key='dongjian-favorites'
function loadWatch():string[]{
  try{
    const arr=JSON.parse(localStorage.getItem(key)||'[]')
    return Array.isArray(arr)?arr.filter(s=>typeof s==='string'):[]
  }catch{return []}
}
function Page({page,query,stocks,stockUrl}:Props){
  const params=new URLSearchParams(query)
  const names:Record<string,string>=Object.fromEntries(stocks)
  names['688798.SH']='688798'
  const code=params.get('q')||''
  const i=stocks.findIndex(([s])=>s.startsWith(code)&&code.length===6)
  const a=stocks[i]?.[0]||(code==='688798'?'688798.SH':'')
  const [watch,setWatch]=useState(loadWatch)
  const early=params.get('stage')==='early'
  const date=early?first:last
  const url=(p:string,s:string)=>stockUrl(p,s.slice(0,6))
  function setA(s:string){
    const next=new URLSearchParams(params)
    next.set('q',s.slice(0,6))
    for(const k of ['part','focus','omit','at','year','tab','line'])next.delete(k)
    if(page==='recognition'&&recognitionPanel(params)==='relations')next.delete('span')
    setSub(next.toString())
  }
  function toggle(s:string){
    const next=watch.includes(s)?watch.filter(c=>c!==s):[s,...watch]
    setWatch(next)
    try{localStorage.setItem(key,JSON.stringify(next))}catch{}
  }
  function setSub(sub:string){
    const next=new URLSearchParams(sub)
    if(!next.has('q'))next.set('q',code)
    location.hash='#'+page+'?'+next.toString()
  }
  const hasGraph=i>=0
  return <Desk.Provider value={{a,boot:{names,dates:[first,last]},date,watch,toggle,sub:query,setSub,
    setDate:day=>{params.set('stage',day===first?'early':'final');setSub(params.toString())},setA,
    go:()=>{location.hash=url('network',a)},choose:(_,s)=>{if(names[s]&&s!=='688798.SH')location.hash=url('network',s)}}}>
    <div className="line"><div className="caption"><h1>{page==='recognition'?'市场认知':'收盘复盘'}
      {a&&<span className="identity">{names[a]} <span className="ticker">{a}</span>
      <button aria-pressed={watch.includes(a)} title={watch.includes(a)?'移出自选':'加入自选'} aria-label={watch.includes(a)?'移出自选':'加入自选'} onClick={()=>toggle(a)}><Icon name="star" fill={watch.includes(a)} size={17}/></button></span>}</h1><p>{page==='review'?'比较个股与参照组的区间涨跌幅，判断相对强弱。':params.get('panel')==='weights'?'比较同一机构给各项业务的估值占比，区分业务自身和其他分部的影响。':params.get('panel')==='operating'?'比较不同机构对同一业务的收入占比预测。收入占比不等于估值权重。':recognitionPanel(params)==='business'||!hasGraph?'核对收入构成，比较股价与业务参照组的联动。':'看哪些公司与它越来越像，以及这些近邻的风格如何变化。'}</p></div>
      <div className="tools">
        {watch.length>0&&<select aria-label="我的自选" value="" onChange={e=>setA(e.target.value)}><option value="" disabled>我的自选 · {watch.length}</option>{watch.filter(s=>names[s]).map(s=><option key={s} value={s}>{names[s]}</option>)}</select>}
        {page==='recognition'&&<a className="evoMobileBack" href="#recognition?scope=all&reset=1">全部公司</a>}
        {hasGraph&&<a className="pvRail" href={url('pricing',a)}>相对定价 ↗</a>}
        <Lookup key={a} stocks={stocks} onPick={setA}/>
      </div>
    </div>
    {!a||(!hasGraph&&page!=='recognition')?<div className="state">本期没有该公司的记录。<a href={'#'+page}>重新选择股票</a></div>:
       page==='recognition'?<Recognition index={i} stocks={stocks}/>:<CloseReview i={i} stocks={stocks}/>}
  </Desk.Provider>
}
export function mount(el:HTMLElement,page:string,query:string,stocks:string[][],stockUrl:StockURL){
  if(!root)root=createRoot(el)
  root.render(<Page key={page} page={page} query={query} stocks={stocks} stockUrl={stockUrl}/>)
}
export function close(){
  root?.unmount()
  root=undefined
}
