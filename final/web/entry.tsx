import {useState} from 'react'
import {createRoot,type Root} from 'react-dom/client'
import {Desk} from './context'
import {Recognition} from './recognition'
import {CloseReview} from './closeReview'
import {first,last} from './studyShared'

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
  const code=params.get('q')||'002403'
  const i=stocks.findIndex(([s])=>s.startsWith(code)&&code.length===6)
  const a=stocks[i]?.[0]||(code==='688798'?'688798.SH':'')
  const [watch,setWatch]=useState(loadWatch)
  const [search,setSearch]=useState('')
  const early=params.get('stage')==='early'
  const date=early?first:last
  const hits=search.trim()?stocks.filter(pair=>pair.some(s=>s.normalize('NFKC').toUpperCase().includes(search.trim().normalize('NFKC').toUpperCase()))).slice(0,8):[]
  const url=(p:string,s:string)=>stockUrl(p,s.slice(0,6))
  function setA(s:string){
    setSearch('')
    const next=new URLSearchParams(params)
    next.set('q',s.slice(0,6))
    for(const k of ['part','focus','omit'])next.delete(k)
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
    <div className="line"><div className="tools"><h1>{page==='recognition'?'市场认知':'收盘复盘'}</h1>
      {hasGraph&&<><a href={url('network',a)}>关系图谱</a><a href={url(page==='recognition'?'review':'recognition',a)}>{page==='recognition'?'收盘复盘':'市场认知'}</a></>}</div>
      <div className="tools">
        {watch.length>0&&<select aria-label="我的自选" value="" onChange={e=>setA(e.target.value)}><option value="" disabled>我的自选 · {watch.length}</option>{watch.filter(s=>names[s]).map(s=><option key={s} value={s}>{names[s]}</option>)}</select>}
        <div className="find" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setSearch('')}}>
          <input aria-label="搜索股票名称或代码" type="search" placeholder="搜索股票名称或代码" value={search} autoComplete="off"
            onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&hits.length)setA(hits[0][0]);if(e.key==='Escape')setSearch('')}}/>
          {search&&<div id="picks">{hits.map(([s,n])=><button key={s} onMouseDown={e=>e.preventDefault()} onClick={()=>setA(s)}>{n}<small>{s}</small></button>)}{!hits.length&&<span>未找到该股票</span>}</div>}
        </div>
      </div>
    </div>
    {!a||(!hasGraph&&page!=='recognition')?<div className="state">本期没有该公司的记录。<a href={url(page,'002403')}>查看爱仕达</a></div>:
       page==='recognition'?<Recognition/>:<CloseReview i={i} stocks={stocks}/>}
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
