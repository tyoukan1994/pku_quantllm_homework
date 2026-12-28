import {useEffect,useState,useRef} from 'react'
import {read,Status,Tabs} from './ui'
import {useStudyOptions} from './studyShared'

type Entry=number[]|null
type Meta={dates:string[];median:(number|null)[];compared:number[];step:number;summary:number[][]}
type Pack={meta:Meta;data:Entry[];index:number}
type Choice='all'|'enter'|'leave'|'held'
type Point={date:string;id:number;row:Entry;change:number|null;mean:number|null;median:number|null}
const traits=[
 ['value','价值','盈利收益率与账面市值比两个分位的均值'],
 ['growth','营收成长','同一报告期内的营收增速分位，少于 30 家不排名'],
 ['size','大盘','流通规模代理值的分位'],
 ['quiet','低波','过去 60 个交易日收益波动的反向分位'],
 ['momentum','动量','向前 120 日中跳过最近 20 日的累计收益分位，至少 90 日有效']
]
const top=(r:Entry)=>r?.slice(0,10)||[]
const average=(r:Entry)=>r?r.slice(10,20).reduce((a,b)=>a+b,0)/100000:null
// Every point uses its own previous-period basket. Never fill a missing peer with zero.
function priorBasket(r:Entry){
  const past=r?.slice(40,50)
  return past?.length===10&&past.every(v=>v!=null)?past.reduce((a,b)=>a+b,0)/100000:null
}
const style=(r:Entry,k:number)=>r&&r[20+k]>=0?r[20+k]/10:null
const score=(r:Entry,i:number)=>r&&i>=0&&r[i]!=null?r[i]/10000:null
const fmt=(x:number|null,d=3)=>x==null?'—':x.toFixed(d)
const diff=(cur:number|null,old:number|null,d=3)=>cur==null||old==null?'—':(cur-old>=.5*10**-d?'+':'')+Number((cur-old).toFixed(d)).toFixed(d)
const replaceCount=(r:Entry,p:Entry)=>r&&p?top(r).filter(i=>!top(p).includes(i)).length:null
const rank=(r:Entry,i:number)=>r?top(r).indexOf(i)+1:0
const shortDay=(day:string,daily:boolean)=>daily?day.slice(5).replace('-','/'):day.slice(2,7).replace('-','/')
function seriesFor({meta,data}:Pack,daily:boolean){
  const start=daily?22:0
  return data.slice(start,daily?52:22).map((row,k)=>({
    date:meta.dates[k+start],id:k+start,row,mean:average(row),
    change:k?replaceCount(row,data[k+start-1]):null,median:meta.median[k+start]
  }))
}
function chartValue(p:Point,k:number){return k<0?p.mean:style(p.row,k)}
function neighbors(points:Point[],at:number){
  const r=points[at].row,p=points[at-1]?.row
  const next=top(r),prev=top(p)
  const enter=p&&r?next.filter(i=>!prev.includes(i)):[]
  const leave=p&&r?prev.filter(i=>!next.includes(i)):[]
  const six=points.slice(Math.max(0,at-5),at+1)
  const enough=six.length===6&&six.every(v=>v.row)
  const held=enough?next.filter(i=>six.every((v,j)=>top(v.row).includes(i)===(j>=3))):[]
  const streak=(i:number)=>{
    let n=0
    for(let k=at;k>=0&&rank(points[k].row,i);k--)n++
    return n
  }
  return {all:next,enter,leave,held,enough,streak}
}
function Trend({points,at,metric,daily,select,preview}:{points:Point[];at:number;metric:number;daily:boolean;select:(n:number)=>void;preview:(i:number|null)=>void}){
  const host=useRef<HTMLDivElement>(null)
  const [width,setWidth]=useState(680)
  useEffect(()=>{
    const el=host.current!
    const update=()=>setWidth(Math.max(245,Math.floor(el.clientWidth)))
    const o=new ResizeObserver(update);o.observe(el);update()
    return ()=>o.disconnect()
  },[])
  const small=width<520
  const left=small?37:46,right=width-12,floor=small?128:147,topY=14,bottom=floor+94
  const x=(i:number)=>left+(right-left)*i/(points.length-1)
  const values=points.map(p=>chartValue(p,metric))
  const follow=points.map(p=>metric<0?priorBasket(p.row):null)
  const valid=values.concat(follow).filter(v=>v!=null) as number[]
  const styleMode=metric>=0
  const spread=valid.length?Math.max(...valid)-Math.min(...valid):0
  const step=styleMode?(spread>32?20:10):spread>.31 ? .1 : spread>.15 ? .05 : spread>.06 ? .025 : .01
  const lo=valid.length?Math.floor((Math.min(...valid)-.1*step)/step):0
  const hi=Math.max(lo+3,valid.length?Math.ceil((Math.max(...valid)+.1*step)/step):4)
  const y=(n:number)=>floor-(n/step-lo)*(floor-topY)/(hi-lo)
  const path=(vs:(number|null)[])=>vs.map((v,k)=>v==null?'':(vs[k-1]!=null?'L':'M')+x(k)+' '+y(v)).join('')
  const barW=Math.min(16,(right-left)/(points.length-1)*.53)
  const labels=Math.min(points.length,small?4:7)
  const ticks=Array.from({length:labels},(_,j)=>Math.round((points.length-1)*j/(labels-1)))
  const selected=points[at],value=values[at]
  const find=(e:React.PointerEvent<SVGSVGElement>|React.MouseEvent<SVGSVGElement>)=>Math.max(0,Math.min(points.length-1,Math.round((e.clientX-e.currentTarget.getBoundingClientRect().left-left)*(points.length-1)/(right-left))))
  return <div ref={host} className="evoPlot">
    <svg width={width} height={bottom+28} viewBox={'0 0 '+width+' '+(bottom+28)}
      role="slider" aria-label="观察日期" tabIndex={0} aria-valuenow={at+1} aria-valuemin={1} aria-valuemax={points.length}
      aria-valuetext={selected.date+' '+fmt(value,styleMode?1:3)}
      onPointerMove={e=>{if(e.pointerType==='mouse')preview(find(e))}} onPointerLeave={()=>preview(null)}
      onClick={e=>select(find(e))} onKeyDown={e=>{
        const j=({ArrowLeft:at-1,ArrowRight:at+1,Home:0,End:points.length-1} as Record<string,number>)[e.key]
        if(j!=null){e.preventDefault();select(Math.max(0,Math.min(j,points.length-1)))}
      }}>
      {Array.from({length:hi-lo+1},(_,j)=>{
        const v=(lo+j)*step
        return <g key={j}><path d={'M'+left+' '+y(v)+'H'+right} stroke="#e2e9f1"/>
          <text x={left-8} y={y(v)+4} textAnchor="end">{v.toFixed(styleMode?0:step===.025?3:2)}</text></g>
      })}
      {metric<0&&<g><path d={path(follow)} fill="none" stroke="#bc671f" strokeWidth={1.8} strokeDasharray="5 3" strokeLinejoin="round"/>
        {follow.map((v,j)=>v!=null&&<circle key={j} cx={x(j)} cy={y(v)} r={j===at?4:2.2} fill="#bd6a24"/>)}</g>}
      <path d={path(values)} fill="none" stroke="#1562ba" strokeWidth={2.2} strokeLinejoin="round"/>
      {values.map((v,j)=>v!=null&&<circle key={j} cx={x(j)} cy={y(v)} r={small?2.2:3} stroke="#1562ba" strokeWidth={1.6} fill="white"/>)}
      {!valid.length&&<text x={(left+right)/2} y={floor/2} textAnchor="middle">该窗口无有效记录</text>}
      <text x={0} y={floor+25}>前十更换家数</text>
      {[0,5,10].map(n=><g key={n}><path d={'M'+left+' '+(bottom-5*n)+'H'+right} stroke="#e3eaf2"/>
        <text x={left-8} y={bottom-5*n+4} textAnchor="end">{n}</text></g>)}
      {points.map((p,j)=>p.change!=null?<rect key={j} x={x(j)-barW/2} y={bottom-Math.max(2,p.change*5)} width={barW} height={Math.max(2,p.change*5)} fill={at===j?'#b86319':'#a2b8d1'}/>:<text key={j} x={x(j)} y={bottom-3} textAnchor="middle">–</text>)}
      <path d={'M'+x(at)+' '+topY+'V'+bottom} stroke="#738ca8" strokeDasharray="3 3"/>
      {value!=null&&<circle cx={x(at)} cy={y(value)} r="5" fill="#135fba" stroke="white" strokeWidth="2"/>}
      {ticks.map((j,k)=><text key={j} x={x(j)} y={bottom+21} textAnchor={k===ticks.length-1?'end':'middle'}>{shortDay(points[j].date,daily)}</text>)}
    </svg>
  </div>
}

function download(points:Point[],symbol:string,daily:boolean,peer:(i:number)=>string){
  const lines=[['日期','有效','前十平均相似度','上期十家本期均值','更换家数','同期更换中位数',...traits.map(t=>t[1]+'分位'),...traits.map(t=>t[1]+'有效数'),...Array.from({length:10},(_,j)=>['第'+(j+1)+'近邻','相似度','上期相似度']).flat()]]
  for(const p of points){
    const r=p.row
    lines.push([p.date,r?'是':'否',fmt(p.mean,5),fmt(priorBasket(r),5),fmt(p.change,0),fmt(p.median,1),...traits.map((_,k)=>fmt(style(r,k),1)),...traits.map((_,k)=>r?String(r[25+k]):''),...Array.from({length:10},(_,j)=>r?[peer(r[j]),fmt(score(r,j+10),4),fmt(score(r,j+30),4)]:['','','']).flat()])
  }
  const csv=lines.map(row=>row.map(x=>'"'+x.replaceAll('"','""')+'"').join(',')).join('\r\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
  a.download='关系变化-'+symbol+'-'+(daily?'日度':'月度')+'.csv';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}

export function Evolution({index,stocks}:{index:number;stocks:string[][]}){
  const [result,setResult]=useState<Pack>(),[failed,fail]=useState(false),[tries,again]=useState(0)
  useEffect(()=>{
    let live=true
    fail(false)
    read('evo-meta').then(async(meta:Meta)=>{
      const batch=await read('evo-'+String(Math.floor(index/meta.step)).padStart(2,'0'))
      const data=batch[index%meta.step]
      if(data?.length!==52||meta.summary.length!==stocks.length)throw Error('invalid snapshot')
      if(live)setResult({meta,data,index})
    }).catch(()=>{if(live)fail(true)})
    return ()=>{live=false}
  },[index,tries])
  if(result?.index!==index)return <Status text="正在读取近邻变化…" error={failed} retry={()=>again(i=>i+1)}/>
  return <Explorer pack={result} stocks={stocks}/>
}

function Explorer({pack,stocks}:{pack:Pack;stocks:string[][]}){
  const {params,update}=useStudyOptions()
  const {meta,index}=pack
  const [months,days]=meta.summary[index]
  const daily=params.get('span')==='days'||(params.get('span')!=='months'&&months<2)
  const count=daily?days:months
  const points=seriesFor(pack,daily)
  const asked=points.findIndex(p=>p.date===params.get('at'))
  const fixed=asked>=0?asked:Math.max(0,points.findLastIndex(p=>p.row!=null))
  const [hover,preview]=useState<number|null>(null)
  const [list,choose]=useState<Choice>('all')
  const at=hover!=null&&hover<points.length?hover:fixed
  const metric=traits.findIndex(v=>v[0]===params.get('style'))
  const cur=points[at],prev=points[at-1],r=cur.row,p=prev?.row
  const ns=neighbors(points,at)
  const unit=daily?'日':'月',period=daily?'交易日':'月末'
  const cut=stocks[index][0].slice(0,6)
  const peer=(i:number)=>stocks[i]?.[1]||'历史池外 '+(i-stocks.length+1)
  const code=(i:number)=>stocks[i]?.[0]||'历史池外 '+(i-stocks.length+1)
  const previous=prev?chartValue(prev,metric):null
  const current=chartValue(cur,metric)
  const decimals=metric<0?3:1
  const setMetric=(k:number)=>update({style:traits[k]?.[0]||''})
  const select=(k:number)=>{
    preview(null)
    if(points[k])update({at:points[k].date})
  }
  const changeSpan=(v:string)=>{preview(null);choose('all');update({span:v,at:''})}
  const comparable=!!r&&!!p
  const held=ns.held
  const title=metric<0?'近邻相似度':traits[metric][1]+'分位均值'
  const arrow=(k:number)=><button className="evoStep" aria-label={k<0?'上一期':'下一期'} disabled={!points[fixed+k]} onClick={()=>select(fixed+k)}>
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.6}><path d={k<0?'M10 3 5 8l5 5':'M6 3l5 5-5 5'}/></svg></button>
  const baseline=cur.median
  const dayLabel=cur.date
  const options:[Choice,string][]=[['all','前十近邻'],['enter','新进 '+(comparable?ns.enter.length:'—')],['leave','退出 '+(comparable?ns.leave.length:'—')],['held','持续新入 '+(ns.enough?held.length:'—')]]
  const range=points.slice(Math.max(0,at-11),at+1)
  const moment=daily?days+' / 30 日':months+' / 22 个月'
  const short=count>0&&count<6
  const start=short&&count>1?Math.max(0,points.findIndex(v=>!!v.row)):0
  const offset=at>=start?start:0
  const oldMean=priorBasket(r)
  return <div className="evoDesk">
    <div className="evoControls">
      <Tabs options={[[ 'months','22 个月末'],['days','近 30 日']]} label="观察窗口" value={daily?'days':'months'} onChange={changeSpan}/>
      <span className="evoRange">{points[0].date} 至 {points.at(-1)!.date}　有效 {moment}</span>
      <div className="evoDate">{arrow(-1)}
        <select aria-label="选择观察日期" value={cur.date} onChange={e=>select(points.findIndex(v=>v.date===e.target.value))}>
          {points.slice().reverse().map(v=><option key={v.date} value={v.date}>{v.date}{v.row?'':' · 缺'}</option>)}
        </select>{arrow(1)}
      </div>
    </div>
    {(months<2||short||!points[fixed].row)&&<div className="evoNotice">
      {!points[fixed].row?'该日未满足可比条件，缺失处不连线。':short?'仅有 '+count+' 个有效'+period+'，暂不判断持续性。':''}
      {months<2&&daily&&'月末记录不足两期，已切换至近期交易日。'}
      {!daily&&months<2&&<button onClick={()=>changeSpan('days')}>查看近期 {days} 个有效交易日 →</button>}
    </div>}
    <div className="evoBody">
      <section className="evoLeft">
        <div className="evoHeadline">
          <h2>{title}</h2>
          <span className="evoFigure">{metric<0&&<i/>}{metric<0?'本期前十均值':''}<strong>{fmt(current,decimals)}</strong></span>
          {metric<0&&<span className="evoFigure prior"><i/>原十家本期均值<strong>{fmt(oldMean)}</strong></span>}
          {metric>=0&&<span>较上{unit} {diff(current,previous,decimals)}</span>}
          {metric>=0&&<button onClick={()=>setMetric(-1)}>返回相似度</button>}
        </div>
        <Trend points={points.slice(offset)} at={at-offset} metric={metric} daily={daily}
          select={k=>select(k+offset)} preview={k=>preview(k===null?null:k+offset)}/>
        <div className="evoNote">{!r?'当期无可比记录。':!comparable?'缺少相邻上期记录，无法判断近邻更换。':
          <>前十更换 <b>{cur.change}</b> 家，同期中位数为 {baseline} 家。{metric<0&&(oldMean==null?'上期名单数据不全。':<>上期十家的平均相似度由 <b>{fmt(prev.mean)}</b> 变为 <b>{fmt(oldMean)}</b>。</>)}</>}
          {metric>=0&&<> 该风格有 {r?.[25+metric]??0} 家可比。</>}
        </div>
      </section>
      <aside className="evoStyles">
        <div className="styleTitle"><h2>近邻风格</h2><small>点击查看走势</small></div>
        <div className="styleAxis"><span>分位均值</span><i><span>0</span><span>50</span><span>100</span></i><span>本期</span><span>变化</span></div>
        {traits.map(([key,label,source],k)=>{
          const a=style(r,k),b=style(p,k)
          return <button key={key} className="styleRow" aria-pressed={metric===k} title={source+'，本期可比 '+(r?.[25+k]||0)+' 家'} onClick={()=>setMetric(metric===k?-1:k)}>
            <span>{label}</span><i aria-hidden="true">
              {a!=null&&b!=null&&<u style={{left:Math.min(a,b)+'%',width:Math.abs(a-b)+'%'}}/>}
              {b!=null&&<em style={{left:b+'%'}}/>}{a!=null&&<b style={{left:a+'%'}}/>}
            </i><strong>{fmt(a,1)}</strong><span>{diff(a,b,1)}</span>
          </button>
        })}
        <div className="styleLegend"><i/>本期 <i/>上期</div>
        <p>{metric<0?'数值越高，前十家公司越偏向该风格。风格分位不能换算成估值权重。':traits[metric][2]+'。每期至少 6 家近邻有效才展示。'}</p>
      </aside>
    </div>
    <div className="evoLedger">
      <div className="row shelf">
        <Tabs<Choice> options={options} label="近邻变动明细" value={list} onChange={choose}/>
        <button className="evoCSV" onClick={()=>download(points,cut,daily,code)}>导出 CSV</button>
      </div>
      <div className="evoSub">{dayLabel}{comparable?' 与 '+prev.date+' 对比':''}　{list==='held'?'最近 3 期均在榜，之前 3 期均未在榜。':list==='leave'?'退出只代表离开前十，相似度仍按同一对股票计算。':'色块数字为当期名次，颜色越深排名越高。点击色块可回看当期。'}</div>
      {ns[list].length?<div className="tablewrap evoRows">
        <table><thead><tr><th>公司</th><th>上期 → 本期</th><th>相似度</th><th>较上期</th>
          <th className="rankHeader"><span>近 {range.length} 期排名</span><small>{shortDay(range[0].date,daily)} – {shortDay(dayLabel,daily)}</small></th>
          <th>连续在榜</th><th>查看</th></tr></thead><tbody>
        {ns[list].map(i=>{
          const j=rank(r,i)-1,k=rank(p,i)-1
          const from=j<0?score(p,k+10):score(r,j+30)
          const to=j<0?score(r,k+40):score(r,j+10)
          const out=stocks[i]==null
          const sym=code(i).slice(0,6)
          const canPair=!out&&months>0&&meta.summary[i][0]>0
          const url='#history?q='+cut+'&peer='+sym+(!daily?'&signal='+dayLabel:'')
          return <tr key={i}>
            <td>{out?<span>{peer(i)}</span>:<a href={'#recognition?q='+sym+'&span='+(daily?'days':'months')+'&at='+dayLabel}>{peer(i)}<small>{sym}</small></a>}</td>
            <td>{!p?'—':k<0?from==null?'缺值':'榜外':k+1} <span className="rankArrow">→</span> {j<0?to==null?'缺值':'榜外':j+1}</td>
            <td>{fmt(to)}</td><td>{diff(to,from)}</td>
            <td><div className="rankStrip">{range.map((v,z)=>{
              const pos=rank(v.row,i)
              const text=v.date+' '+peer(i)+(pos?' 第 '+pos+' 名':!v.row?' 缺少记录':' 未入前十')
              return <button key={v.date} className={!v.row?'missing':!pos?'outside':'place'+Math.ceil(pos/2)}
                aria-label={text} title={text} onClick={()=>select(at-range.length+z+1)}>{pos||(!v.row?'–':'')}</button>
            })}</div></td>
            <td>{j<0?'—':ns.streak(i)+(daily?' 日':' 个月')}</td>
            <td>{canPair?<a href={url}>双股复盘</a>:!out&&daily&&at===points.length-1&&j>=0?<a href={'#network?q='+cut+'&peer='+sym}>关系图谱</a>:'—'}</td>
          </tr>
        })}
      </tbody></table></div>:<p className="evoEmpty">{!r?'当期无近邻记录。':list==='held'&&!ns.enough?'需要连续六期有效记录才能判断。':!comparable?'缺少连续两期记录，暂不比较。':'本期没有符合条件的近邻。'}</p>}
    </div>
    <details className="evoHelp"><summary>指标与样本说明</summary>
      <p>月度取双股复盘的 22 个信号月末。近期取截至 2026 年 12 月 11 日的 30 个交易日。各期使用当时可比的股票和 2024 年末冻结的权重，剔除自身后取前十。历史池外编号代表当时可比、当前股票池以外的公司。月度和日度分开计算。记录较少时，图从首个可比日开始显示。</p>
      <p>模型相似度为 1 − 学习距离² / 2。蓝线为各期前十均值。橙色虚线将上期前十家名单固定一期，用本期相似度重算均值。每个点的参照名单随上期滚动，十家中有缺失则该点留空。橙线与上期蓝线相比衡量同一批公司的变化，和本期蓝线的差异来自换榜。表格中的变化始终比较同一对公司，未进入前十也可比较，当期不具备可比条件时以横线表示。更换家数为本期前十中上期未入榜的家数。同期中位数取当前股票池里两个相邻截面都有效的公司{comparable?'，此处共 '+meta.compared[cur.id]+' 家':''}。</p>
      <p>排名条空白表示当期未入前十，斜线表示中心公司无该期记录。连续在榜从选中日期向前数至断点或窗口开头。“持续新入”只观察此前六期，不使用未来信息。各期窗口重叠，连日入榜不能当作相互独立的验证。</p>
      <p>风格按各期可比池内分位排名，再对前十取等权平均。至少六家有效。{traits.map(([,name,text])=>name+'取'+text+'。')}</p>
      <p>该图展示关系和近邻构成变化。交易联动、市场波动或名单变化都可能导致曲线移动。判断定价依据是否发生变化，还需核对业务与估值证据。双股复盘仅提供月度口径。</p>
    </details>
  </div>
}
