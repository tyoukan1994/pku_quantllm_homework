import type {ReactNode} from 'react'
import {useDesk} from './context'
import {Icon} from './ui'

export const last='2026-12-11', first='2026-09-10'
export const codeOf=(s:string)=>s+(s.startsWith('6')?'.SH':'.SZ')
export const known=(x:number|undefined|null):x is number=>typeof x==='number'&&Number.isFinite(x)
export const val=(x:number|undefined|null,d=2)=>known(x)?(x>0?'+':'')+x.toFixed(d):'—'
export const ratio=(x:number|undefined)=>known(x)&&x>0?(100*x).toFixed(1)+'%':'未单列'
export function StudyTitle({caption,children}:{caption:string;children?:ReactNode}){
  const {a,watch,toggle,boot}=useDesk()
  const active=watch.includes(a)
  return <div className="dsTitle">
    <div><div className="dsName"><h1>{boot.names[a]}</h1><span>{a}</span>
      <button title={active?'移出自选':'加入自选'} aria-label={active?'移出自选':'加入自选'} aria-pressed={active} onClick={()=>toggle(a)}><Icon name="star" fill={active} size={18}/></button></div>
      <p>{caption}</p></div>
    <div className="dsActions">{children}</div>
  </div>
}
export function StudyDate({day,reason}:{day:string;reason:string}){
  const {setDate,boot,go}=useDesk()
  return <div className="djSectionBody dsRoot"><section className="dsPanel dsEmpty">
    <h2>当前日期没有可用的复盘结果</h2><p>{reason}</p>
    <div className="dsActions">{boot.dates.includes(day)&&<button className="primary" onClick={()=>setDate(day)}>切换至 {day}</button>}
      <button className="outline" onClick={()=>go('insight','profile')}>查看关系图谱</button></div>
  </section></div>
}
export function useStudyOptions(){
  const {sub,setSub}=useDesk()
  const params=new URLSearchParams(sub)
  function update(values:Record<string,string|number>){
    const next=new URLSearchParams(params)
    for(const [key,value] of Object.entries(values))if(value==='')next.delete(key);else next.set(key,String(value))
    setSub(next.toString())
  }
  return {params,update}
}
export function FirmLinks({codes}:{codes:string[]}){
  const {a,boot,choose}=useDesk()
  return <div className="dsTags">{codes.map(c=>{
    const sym=codeOf(c)
    return <button key={c} className="outline" disabled={sym===a||sym==='688798.SH'||!boot.names[sym]} onClick={()=>choose(a,sym)}>{boot.names[sym]||c}</button>
  })}{!codes.length&&'无'}</div>
}

