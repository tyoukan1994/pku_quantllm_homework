import {useEffect,useRef,useState,type ReactNode} from 'react'
export function Icon({name,fill=false,size=16}:{name:string;fill?:boolean;size?:number}){
  return <svg width={size} height={size} aria-hidden="true" viewBox="0 0 24 24" fill={fill?'currentColor':'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {name==='star'?<path d="M12 2 15 8.5 22 9.5 17 14.5 18 22 12 18.3 6 22 7 14.5 2 9.5 9 8.5Z"/>:name==='list'?<path d="M3 6h1m4 0h13M3 12h1m4 0h13M3 18h1m4 0h13"/>:<><circle cx={12} cy={12} r={10}/><path d="M12 7v1m0 4v5"/></>}
  </svg>
}
export function Dialog({children,title,onClose}:{children:ReactNode;title:string;wide?:boolean;onClose:()=>void}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const prev=document.activeElement,el=ref.current!
    el.showModal()
    el.querySelector('input')?.focus()
    return ()=>{el.close();if(prev instanceof HTMLElement&&prev.isConnected)prev.focus({preventScroll:true})}
  },[])
  return <dialog className="pickDialog" ref={ref} onCancel={onClose} onClick={e=>{
    if(e.currentTarget!==e.target)return
    const r=e.currentTarget.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)onClose()
  }} aria-label={title}>
    <div className="dsRow"><h2>{title}</h2><button className="dismiss" aria-label="关闭" onClick={onClose}>关闭</button></div>{children}
  </dialog>
}
export function Tabs<T extends string|number>({label,options,value,onChange}:{label:string;options:ReadonlyArray<readonly [T,string]>;value:T;onChange:(v:T)=>void}){
  return <div role="group" aria-label={label} className="tabs">{options.map(([k,n])=>
    <button key={k} className={k===value?'on':''} aria-pressed={k===value} onClick={()=>onChange(k)}>{n}</button>)}</div>
}
export function Status({text,error,retry}:{text:string;error:boolean;retry:()=>void}){
  return <div className="state">{error?<button onClick={retry}>未能读取快照，点击重试</button>:text}</div>
}
export const files=new Map<string,Promise<any>>()
export function read(key:string){
  if(!files.has(key))files.set(key,fetch('data/'+key+'.json').then(r=>{
    if(!r.ok)throw Error(key)
    return r.json()
  }).catch(e=>{files.delete(key);throw e}))
  return files.get(key)!
}
async function report(key:string){
  if(key==='business-meta'){
    const [meta,narrative]=await Promise.all([read(key),read('text-meta')])
    return {...meta,narrative}
  }
  if(key.startsWith('business/')){
    const i=Number(key.split('/')[1]),early=key.endsWith('/early')
    const [meta,u]=await Promise.all([read('business-meta'),read('universe')])
    const [batch,groups,sets,results,links]=await Promise.all([read('business-'+Math.floor(i/meta.step)),read('business-groups'),read('text-groups'),read('text-link'),
      early?null:read('network-'+String(Math.floor(i/u.step)).padStart(2,'0'))])
    return {pair:batch[i%meta.step],groups,sets,scores:results[i],neighbors:links?links[i%u.step].map((x:number[])=>x[0]):[]}
  }
  if(key==='valuation-early'||key==='valuation-final')return read(key)
  if(key.startsWith('review/')){
    const meta=await read('review'),i=Number(key.split('/')[1])
    const pack=await read('review-'+Math.floor(i/meta.step))
    return {...meta,row:pack[i%meta.step]}
  }
  const meta=await read(key)
  const parts=await Promise.all(Array.from({length:meta.parts},(_,i)=>read(key+'-'+i)))
  const articles=key==='confirmed'?await read('events'):undefined
  return {...meta,rows:Object.assign({},...parts),articles}
}
export function useData<T>(key:string|null){
  const [value,set]=useState<{key:string;data?:T;error?:boolean}>(),[tries,again]=useState(0)
  useEffect(()=>{
    let live=true
    if(key)report(key).then(data=>{if(live)set({key,data})}).catch(()=>{if(live)set({key,error:true})})
    return ()=>{live=false}
  },[key,tries])
  return {data:value?.key===key?value?.data:undefined,error:value?.key===key&&!!value?.error,retry:()=>{set(undefined);again(x=>x+1)}}
}
