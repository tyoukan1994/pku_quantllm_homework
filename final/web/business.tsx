import {useState} from 'react'
import {useDesk} from './context'
import {first,last,useStudyOptions} from './studyShared'
import {Status,useData} from './ui'

export type Meta={index:[number,number[],number,number,number,number,number][],labels:string[]}
type Profile=[number,number,[number,number,number|null][],number]
type Value=number|null
type Comparison=[number,number[],number[],number[],Value[][],Value[][],number?]
type Pack={pair:[Profile,Profile|null,Comparison],groups:number[][],neighbors:number[]}
const pct=(n:number)=>(n/100).toFixed(2)+'%'
const score=(n:Value)=>n==null?'—':(n/10000).toFixed(3)
const caption=(n:number)=>Math.floor(n/100)+' 年'+(n%100===6?'半年报':n%100===12?'年报':(n%100)+' 月')
const colors=['#205fb3','#b46a24','#48938b','#868daf','#abb9c7']
const url=(q:string)=>'#recognition?q='+q.slice(0,6)+'&panel=business'
function ProfileView({row,labels}:{row:Profile,labels:string[]}){
 const [sector,period,lines,reason]=row
 const [more,setMore]=useState(false)
 const total=lines.reduce((x,r)=>x+r[1],0)
 const hasPrior=lines.some(r=>r[2]!=null)
 const shown=more?lines:lines.slice(0,4)
 return <section className="bzFacts">
  <div className="bzTitle"><h2>{period?'收入构成':'行业与业务范围'}</h2><small>{period?'最近可用 · '+caption(period):'仅作分类参照'}</small></div>
  {reason!==0&&<p className="bzCaution"><strong>{labels[sector]}</strong>　{['','最大收入项无法可靠归类。'+(lines.length?'下表只列能识别的分项。':'暂不判断具体主营。'),'近两年缺少通过一致性检查的分项。','没有可核对的收入分项。'][reason]}</p>}
  {lines.length>0&&<>
   <div className="bzStrip" aria-hidden="true">{lines.map(([k,v],i)=><i key={k} style={{width:v/100+'%',background:colors[Math.min(4,i)]}}/>)}</div>
   <div className="bzLine bzLabels"><span>业务分类</span><span>收入占比</span><span>上年同期</span><span>变化（百分点）</span></div>
   {shown.map(([k,v,b],i)=><div className="bzLine" key={k}><span><i style={{background:colors[Math.min(i,4)]}}/>{labels[k]}</span>
    <strong>{pct(v)}</strong><span>{b!=null?pct(b):'—'}</span><span>{b==null?'—':(v>b?'+':'')+((v-b)/100).toFixed(2)}</span></div>)}
   {lines.length>4&&<button className="bzLink" onClick={()=>setMore(!more)}>{more?'收起分项':'另有 '+(lines.length-4)+' 项，展开查看'}</button>}
   <p>{total<9999?'其余及未归类 '+pct(10000-total)+'。':''}{!hasPrior?'缺少同口径的上年同期分项。':lines.some(r=>r[2]==null)?'“—”表示缺少同口径分项。':''}</p>
   {labels[sector]==='商业银行'&&lines.some(r=>['零售金融','批发金融'].includes(labels[r[0]]))&&<p>批发金融主要面向企业和机构，零售金融主要面向个人客户。各行划分略有差异。</p>}
  </>}
  {!lines.length&&<p>仅凭同行业或股价相近，无法确定公司各项业务的收入占比。</p>}
 </section>
}
function explain(ks:string[],a:Value[][],lastIndex:number){
 const x=a[0]?.[lastIndex],y=a[1]?.[lastIndex]
 if(x==null||ks.length>1&&y==null)return '本期有效记录不足，不能判断联动强弱。'
 if(ks.length===1){
  const z=a[0][lastIndex-1]
  return '最近一期与'+ks[0]+'组的相关系数为 '+score(x)+(z==null?'。':x===z?'，与上期持平。':'，较上期'+(x>z?'上升 ':'下降 ')+score(Math.abs(x-z))+'。')
 }
 const gap=x-y!
 if(Math.abs(gap)<1000)return '最近一期两组仅相差 '+score(Math.abs(gap))+'，未见明显偏向。'
 const all=a[0].slice(0,lastIndex+1).every((v,j)=>v!=null&&a[1][j]!=null&&(v-a[1][j]!)*Math.sign(gap)>0)
 return (all?(lastIndex===2?'三期均与':'前两期均与'):'最近一期与')+ks[gap>0?0:1]+'组的相关系数更高，最近一期相差 '+score(Math.abs(gap))+'。'
}
function Plot({ks,values,n,trim,tones}:{tones:string[],ks:string[],values:Value[][],n:number[],trim:boolean}){
 const days=['06-17','09-10','12-11'].slice(0,n.length)
 return <div className="bzPlot" role="table" aria-label="控制市场后的收益相关系数">
  <div className="bzValues bzLabels" role="row"><span>参照组</span>{days.map(d=><span key={d}>{d}</span>)}</div>
  {ks.map((k,j)=><div className="bzValues" key={k} role="row"><span>{k}</span>{days.map((d,i)=>{
    const v=values[j][i]
    return <div key={d}><strong>{score(v)}</strong><div className="bzMeter">{v!=null&&<i style={{left:50+Math.min(0,v)/200+'%',width:Math.abs(v)/200+'%',background:tones[j]}}/>}</div></div>
  })}</div>)}
  <div className="bzValues bzLabels"><span>共同交易日</span>{n.map((v,i)=><span key={i}>{v>=50&&trim?v-3:v} 天</span>)}</div>
 </div>
}
export function Business({meta,index,stocks,early}:{meta:Meta,index:number,stocks:string[][],early:boolean}){
 const {setDate}=useDesk()
 const {update}=useStudyOptions()
 const {data,error,retry}=useData<Pack>('business/'+index+(early?'/early':''))
 const [trim,toggle]=useState(false)
 const [all,show]=useState(false)
 if(!data)return <Status text="正在核对业务分类与参照名单…" error={error} retry={retry}/>
 const {labels,index:book}=meta,{pair:[recent,past,comp],groups,neighbors}=data
 const row=early&&past?past:recent
 const [mode,keys,links,days,raw,clean,formation]=comp
 const ks=keys.map(k=>labels[k])
 const lists=links.map(g=>groups[g].filter(i=>i!==index))
 const end=early?1:2
 const n=days.slice(0,end+1)
 const values=trim?raw.map((_,j)=>clean.map(t=>t[j])):raw
 const has=values.length>0&&values[0].slice(0,end+1).some(v=>v!=null)
 const tones=ks.map((k,j)=>{
  const same=row[2].findIndex(([l])=>labels[l]===k||({偏批发银行:'批发金融',偏零售银行:'零售金融',仓储与物流服务:'粮油仓储与物流',整车:'汽车及相关产品'} as Record<string,string>)[k]===labels[l])
  return same>=0&&same<4?colors[same]:mode===1?'#507392':['#35788e','#986180'][j]
 })
 const double=ks.length===2
 const same=neighbors.filter(i=>book[i][0]===row[0])
 const intro=mode===1?'定组时缺少足够的同业务公司，仅比较行业整体。':mode===3?'按零售在两条业务中的比重，将银行分为偏批发和偏零售两组。两组都经营两项业务。':
 ks.includes('仓储与物流服务')?'仓储与物流组覆盖多类货物，不能单独代表粮油仓储。':mode===2&&!double?'只有一个业务组符合条件，无法比较两项业务的偏向。':''
 const active=neighbors.slice(0,all?10:5)
 return <div className="bzDesk">
  <div className="bzHead"><div><span>{labels[row[0]]}</span>{row[3]===0&&row[2].slice(0,2).map(([k,v],i)=>i===0||v>=500?<strong key={k}>{labels[k]} {pct(v)}</strong>:null)}</div>
   <button className="bzLink" onClick={()=>setDate(early?last:first)}>{early?'查看 12 月复核':'回看 9 月初筛'}</button></div>
  <div className="bzBody">
   <ProfileView row={row} labels={labels}/>
   <section className="bzRelations">
    <div className="bzTitle"><h2>{mode===1?'股价与行业的联动':double?'股价更接近哪组公司？':'股价与参照组的联动'}</h2>
    {n.some(d=>d>=50)&&<label><input type="checkbox" checked={trim} onChange={()=>toggle(!trim)}/>剔除极端日</label>}</div>
    {has?<><div className="bzRead">{explain(ks,values,end)}</div>
      <Plot ks={ks} values={values} n={n} trim={trim} tones={tones}/>
      <p>2026 年各期末向前 60 个交易日，已扣除市场影响。{trim?'各期去掉个股涨跌幅绝对值最大的 3 天。':''}{intro}</p>
      {!!formation&&<p className="bzVintage">3 月 19 日固定参照组 · 本公司定组依据为 {caption(formation)}。</p>}
      {lists.map((list,j)=><details key={ks[j]} className="bzMembers"><summary>{ks[j]}组 · {list.length} 家 <small>{list.slice(0,3).map(i=>stocks[i][1]).join('、')}等</small></summary>
       <div>{list.map(i=><a href={url(stocks[i][0])} key={i}>{stocks[i][1]}</a>)}</div></details>)}
      </>:<><p className="bzCaution">{mode===0?'3 月 19 日定组时，该股的有效交易记录不足。':mode===4?'剔除自身后，同业务及同行业均不足 6 家。':'共同交易日或收益波动不足。'}未生成分期相关系数。</p>
      <button className="bzLink" onClick={()=>update({panel:'relations',stage:'',span:'days'})}>查看近期逐日近邻变化 →</button></>}
   </section>
  </div>
  {!early&&<section className="bzNear">
   <div className="bzTitle"><h2>近邻在做什么</h2><small>12 月 11 日 · 前十近邻中有 {same.length} 家同类</small></div>
   <div className="bzPeers">{active.map(j=>{
    const [g,k]=book[j]
    return <a key={j} href={url(stocks[j][0])}><b>{stocks[j][1]}</b><span>{k.length?k.map(v=>labels[v]).join(' / '):labels[g]+'（分类）'}</span></a>
   })}</div>
   <div className="bzFoot"><span>同类指行业或业务大类相同。近邻由关系模型选出，与上方固定参照组独立。</span><button className="bzLink" onClick={()=>show(!all)}>{all?'收起':'查看全部 10 家'}</button></div>
  </section>}
  <details className="bzMethod"><summary>分类、参照组与计算方法</summary>
   <p>截至 {early?first:last}，按最近两年可用收入分项归类，每项只计一次。占比不足 0.5% 的小项合并至其余。数字经四舍五入，变化按页面占比相减。去年同期分类成员变化时不比较。自动分类可能有误。</p>
   <p>以当前股票池为范围，按 2026 年 3 月 19 日已知信息定组，部分分项仅到 2024 年中报。优先选当时收入占比靠前的两类业务，各自至少占 5%。参照公司对应业务占比至少 20%。排除自己和两组重叠成员，每组至少 6 家。不足时保留第一组或单列同行业。</p>
   <p>银行须分别列出批发与零售金融，且合计不低于一半。剔除本行后，按零售占两者之和的比例排序，各取最高和最低三分之一。公司银行与对公业务归入批发金融，个人银行归入零售金融。</p>
   <p>每日至少八成组员有收益才等权计算。个股与各组在同一批有效日期上分别回归市场等权收益，取残差的相关系数。各期至少 50 天。条形中线为零，两端为 −1 和 1。两组相差小于 0.10 时标为接近，此阈值仅供阅读。联动不能推算分部估值或证明市场认知改变。</p>
  </details>
 </div>
}
