import {useState,useMemo,useRef,useEffect} from 'react'
import {createRoot,type Root} from 'react-dom/client'
const normal=(t:string)=>t.trim().normalize('NFKC').toUpperCase()
type Props={stocks:string[][];onPick:(s:string)=>void;hero?:boolean}
export function Lookup({stocks,onPick,hero}:Props){
  const field=useRef<HTMLInputElement>(null)
  const [value,set]=useState(''),[open,show]=useState(false),[active,select]=useState(0)
  const q=normal(value), visible=!!q&&open
  const index=useMemo(()=>stocks.map(([code,name])=>[code,name,normal(name)]),[stocks])
  const hits=useMemo(()=>q?index.filter(([code,_,name])=>code.includes(q)||name.includes(q)).slice(0,9):[],[index,q])
  const close=()=>{show(false);select(0)}
  const pick=(code?:string)=>{
    if(!code){field.current?.focus();show(true);return}
    set('');close();onPick(code)
  }
  useEffect(()=>{if(!visible)return
    const item=document.getElementById('symbol-'+active),list=item?.parentElement
    if(!item||!list)return
    if(item.offsetTop<list.scrollTop)list.scrollTop=item.offsetTop
    if(item.offsetTop+item.offsetHeight>list.scrollTop+list.clientHeight)list.scrollTop=item.offsetTop+item.offsetHeight-list.clientHeight},[active,visible])
  return <form className="find" role="search" onSubmit={e=>{e.preventDefault();pick(hits[active]?.[0])}}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))close()}}>
    <svg className="loupe" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.4"/><path d="m16 16 5.1 5.1"/></svg>
    <input type="search" id="find" aria-label="搜索股票名称或代码" autoComplete="off" spellCheck={false}
      role="combobox" aria-autocomplete="list" aria-expanded={visible} aria-controls="picks"
      aria-activedescendant={visible&&hits.length?'symbol-'+active:undefined}
      ref={field} placeholder={hero?'输入 A 股简称或证券代码':'搜索股票名称或代码'} value={value}
      onFocus={()=>show(true)} onChange={e=>{set(e.target.value);select(0);show(true)}}
      onKeyDown={e=>{
        if(e.nativeEvent.isComposing)return
        if(e.key==='Escape'){e.preventDefault();visible?close():set('');return}
        if(!hits.length||!['ArrowDown','ArrowUp'].includes(e.key))return
        e.preventDefault();show(true)
        select(open?(active+(e.key==='ArrowDown'?1:-1)+hits.length)%hits.length:0)
      }}/>
    {hero&&<button type="submit" className="query">查询</button>}
    <div id="picks" role="listbox" hidden={!visible} aria-label="证券匹配">
      {visible&&hits.map(([s,n],i)=><button type="button" id={'symbol-'+i} role="option" tabIndex={-1} aria-selected={active===i}
        key={s} onMouseMove={()=>select(i)} onMouseDown={e=>e.preventDefault()} onClick={()=>pick(s)}><b>{n}</b><small>{s}</small></button>)}
      {visible&&!hits.length&&<span>本期可比名单中未找到该股票</span>}
    </div>
  </form>
}
let searchRoot:Root|undefined
export function lookup(el:HTMLElement,props:Props){searchRoot=createRoot(el);searchRoot.render(<Lookup {...props}/>)}
export function closeLookup(){searchRoot?.unmount();searchRoot=undefined}

