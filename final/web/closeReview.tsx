import {useDesk} from './context'
import {Status,Tabs,useData} from './ui'
import {StudyTitle,useStudyOptions,known,val} from './studyShared'

type Summary={days:string[],extra:string[][],mae:number[],row:[(number|null)[][],number[],number[]]}
const captions=['近邻组','行业组','240 日相关组','60 日相关组']
const pp=(x?:number|null)=>known(x)?val(Math.sign(x)*Math.round(Math.abs(x)/100)/100):'—'
const show=(x?:number|null)=>known(x)?pp(x)+'%':'—'
const gap=(x?:number|null,y?:number|null)=>known(x)&&known(y)?x-y:null
export function CloseReview({i,stocks}:{i:number;stocks:string[][]}){
  const {a,boot,choose,go}=useDesk()
  const {params,update}=useStudyOptions()
  const {data,error,retry}=useData<Summary>('review/'+i)
  if(!data)return <Status text="正在读取复盘…" error={error} retry={retry}/>
  const span=[5,10,20].find(k=>k===Number(params.get('span')))||20
  const selected=[0,1,2,3].find(k=>k===Number(params.get('rank')))??0
  const [horizons,fit,peers]=data.row, row=horizons[[5,10,20].indexOf(span)]
  const [own,near,sector,,,lo,hi]=row,ref=row[selected+1]
  const diff=gap(own,ref), d1=gap(own,near), d2=gap(own,sector)
  const extent=Math.max(100,...row.slice(0,5).filter(known).map(Math.abs))
  const labels=[boot.names[a],...captions]
  return <div className="dsRoot">
    <StudyTitle caption="收盘复盘　·　2026-11-13 固定名单　·　2026-12-11 收盘">
      <button className="primary" onClick={()=>go('network')}>期末关系图谱 →</button>
    </StudyTitle>
    <div className="dsGrid">
      <section className="dsPanel">
        <div className="dsRow"><h2>累计涨跌幅</h2><Tabs label="复盘窗口" value={span} options={[[5,'5 日'],[10,'10 日'],[20,'20 日']]} onChange={span=>update({span})}/></div>
        <div className="dsOutcome"><strong>{show(own)}</strong><span>{known(diff)?'相对'+captions[selected]+' '+pp(diff)+' 个百分点。':'有效样本不足，未补零。'}</span></div>
        <div className="returns">{labels.map((label,k)=>{
          const x=row[k]
          return <div key={k} data-active={k===0||k===selected+1}><span>{label}</span>
            <div>{known(x)&&<i style={{width:(Math.abs(x)/extent*49)+'%',[x<0?'right':'left']:'50%',background:x<0?'var(--down)':'var(--up)'}}/>}</div><strong>{show(x)}</strong></div>
        })}</div>
        <p>{data.days.at(-span-1)} 收盘至 {data.days.at(-1)} 收盘。所有窗口沿用 11 月 13 日名单。组内每日等权，当日至少八成成员有有效收益才计入。</p>
      </section>
      <aside className="dsPanel dsCompare"><h2>切换参照组</h2><div><span>参照</span><span>涨跌幅</span><span>差值（百分点）</span></div>
        {captions.map((label,k)=><button key={k} aria-pressed={k===selected} onClick={()=>update({rank:k})}><b>{label}</b><span>{show(row[k+1])}</span><strong>{pp(gap(own,row[k+1]))}</strong></button>)}
        {known(d1)&&known(d2)&&d1*d2<0&&<p>相对近邻和相对行业的强弱方向相反。</p>}
        {known(lo)&&known(hi)&&<p>从期初近邻中逐一剔除一家，差值为 {pp(lo)} 至 {pp(hi)} 个百分点。{lo*hi<0?'相对强弱取决于成员选择。':''}</p>}
      </aside>
    </div>
    <div className="dsProof">
      <section className="dsPanel"><h2>期初近邻 · {peers.length} 家</h2>
        <p>点击查看该成员的期末图谱。期初名单与期末近邻可能不同。</p><br/>
        <div className="dsTags">{peers.map(j=>{
          const [code,label]=stocks[j]||data.extra[j-stocks.length]
          return <button key={code} className="outline" disabled={!stocks[j]} onClick={()=>choose(a,code)}>{label}</button>
        })}{!peers.length&&'本期未形成近邻组。'}</div></section>
      <section className="dsPanel"><h2>历史检验 · 日收益平均绝对偏差</h2>
        <p>{fit[0]?fit[0]+' 期可比记录中，近邻组比行业组更贴近的有 '+fit[1]+' 期。':'没有可比记录。'}偏差越小，走势越接近。</p>
        <div className="dsScroll"><table><thead><tr><th>基点</th>{captions.slice(0,3).map(t=><th key={t}>{t}</th>)}</tr></thead>
        <tbody><tr><td>本公司</td>{data.mae.map((_,i)=><td key={i}>{known(fit[i+2])?(fit[i+2]/10).toFixed(1):'—'}</td>)}</tr>
        <tr><td>全市场 · 22 期</td>{data.mae.map((v,i)=><td key={i}>{v.toFixed(1)}</td>)}</tr></tbody></table></div>
      </section>
    </div></div>
}
