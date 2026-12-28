import {useDesk} from './context'
import {Tabs,Status,useData} from './ui'
import {val,codeOf,StudyTitle,first,last,useStudyOptions} from './studyShared'

type Network={themes:string[],gap:(number|null)[],trim:(number|null)[],near:(number|null)[]}
type Item={month:string,firm:number,kind:string,status:string,fy?:number,pct?:number,delta?:number,own?:number,other?:number,alternative?:number[],network?:Network}
type Year={summary:{full:number,revisions:number,moves:number,changed:number,passed:number},cases:Record<string,Record<string,Item[]>>}
type Archive={years:Record<string,Year>,operating:Record<string,{group:string,fy:number,span:number,distance:number,matched:boolean}[]>}
const priority:Record<string,string>={'000338':'电力设备','002594':'汽车','689009':'机器人','600795':'水电'}
export function StudyTabs(){
  const {params,update}=useStudyOptions()
  const view=params.get('panel')||''
  return <Tabs label="认知研究视图" value={['weights','operating'].includes(view)?view:''}
    options={[['','股价与网络'],['weights','估值权重变化'],['operating','跨机构收入预测']]}
    onChange={v=>update({panel:v,part:''})}/>
}
function NetworkTable({d}:{d:Network}){
  return <section className="dsPanel">
    <div className="dsRow"><h2>股价关系网络</h2><span className="sub">{d.themes.join(' − ')}</span></div>
    <div className="dsScroll"><table><thead><tr><th>交易窗口</th><th>去市场相关差</th><th>剔除极端日</th><th>前十近邻数量差</th></tr></thead>
    <tbody>{['调整前 60 日','调整后 1–20 日','调整后 21–60 日'].map((v,i)=><tr key={i}><td>{v}</td><td>{val(d.gap[i],3)}</td><td>{val(d.trim[i],3)}</td><td>{val(d.near[i],0)}</td></tr>)}</tbody></table></div>
    <p>两组业务参照按标题顺序相减。相关差衡量联动，数量差衡量网络结构。{d.gap[2]==null?'后续观察期未满，暂不能判断是否延续。':'同步变化不能证明因果关系。'}</p>
  </section>
}
function Weights({entries,part}:{entries:Record<string,Item[]>,part:string}){
  const {update}=useStudyOptions()
  const rows=entries[part]
  const r=rows.filter(x=>x.delta!=null).at(-1), alt=rows.find(x=>x.alternative)?.alternative
  return <>
    <section className="dsPanel">
      <div className="dsRow"><h2>分部估值占比</h2>
      <select aria-label="业务分部" value={part} onChange={e=>update({part:e.target.value})}>{Object.keys(entries).map(k=><option key={k}>{k}</option>)}</select></div>
      <div className="dsScroll"><table><thead><tr><th>可见月份</th><th>机构</th><th>预测年</th><th>估值权重</th><th>变化（百分点）</th><th>依据</th><th>可比性</th></tr></thead>
      <tbody>{rows.map((t,i)=><tr key={i}><td>{t.month}</td><td>机构 {t.firm}</td><td>{t.fy||'—'}</td>
        <td className="shareCell">{t.pct==null?'—':<><i style={{width:Math.min(100,Math.max(0,t.pct))+'%'}}/>{t.pct.toFixed(2)+'%'}</>}</td><td>{val(t.delta,3)}</td><td>{t.kind}</td><td>{t.status}</td></tr>)}</tbody></table></div>
      {r?<div className="changeNote"><b>{r.month} · 机构 {r.firm} · {part} {val(r.delta,3)} 个百分点</b>
        <p>该业务自身估值变化贡献 {val(r.own,3)} 个百分点，其余项目变化贡献 {val(r.other,3)} 个百分点。{r.kind==='参数反算'?'该项由估值参数反算，未计入严格可比样本。':'两项按未舍入数相加。'}</p></div>:
        <p>缺少同一家机构连续两次可比的估值，暂不判断升降。</p>}
      {alt&&<p>待核记录按目标价计算为 {val(alt[0],3)} 个百分点，按分项合计计算为 {val(alt[1],3)} 个百分点。分母未核清，排除这次调整。</p>}
      <p>机构编号仅在本公司内可比。权重按业务估值除以同口径合计估值计算。单列项目和合计待核的记录不展示权重。横线表示缺少可比结果。</p>
    </section>
    {r?.network&&<NetworkTable d={r.network}/>}
  </>
}
export function Valuation({early,operating}:{early:boolean,operating:boolean}){
  const {a,boot,setA,setDate}=useDesk()
  const {params,update}=useStudyOptions()
  const {data,error,retry}=useData<Archive>(early?'valuation-early':'valuation-final')
  if(!data)return <Status text="正在读取研究结果…" error={error} retry={retry}/>
  const s=a.slice(0,6), year=params.get('year')==='2025'?'2025':'2026'
  const {summary:z,cases}=data.years[year],entries=cases[s],income=data.operating[s]
  const codes=Object.keys(operating?data.operating:cases).sort()
  const asked=params.get('part')||'', keys=Object.keys(entries||{})
  const part=keys.includes(asked)?asked:keys.includes(priority[s])?priority[s]:keys[0]
  const op=Object.values(data.operating).flat()
  return <div className="dsRoot">
    <StudyTitle caption={(operating?'跨机构收入预测':'估值权重变化')+'　·　截至 '+(early?first:last)}>
      <StudyTabs/><button className="outline" onClick={()=>setDate(early?last:first)}>{early?'查看复核结果':'回看 9 月初筛'}</button>
    </StudyTitle>
    <div className="coverage">
    <section className="dsPanel researchScope">
      <div className="dsRow"><h2>有记录的公司 <small>{codes.length} 家</small></h2>
      {!operating&&<Tabs label="可见年份" value={year} options={[['2025','2025 年'],['2026','2026 年']]} onChange={v=>update({year:v,part:''})}/>}</div>
      <div className="dsTags">{codes.map(c=><button key={c} aria-pressed={s===c} className={s===c?'primary':'outline'} aria-label={boot.names[codeOf(c)]||c} onClick={()=>setA(codeOf(c))}>{boot.names[codeOf(c)]||c}<small>{c}</small></button>)}</div>
    </section><div className="researchData">
      {operating?<p>两份预测相隔不超过 60 天，业务和预测年一致。共 {op.length} 项对照，其中 {op.filter(x=>x.matched).length} 项核对了历史基数。收入占比不能替代估值权重。</p>:
      <p>{year} 年样本共 {z.full} 份完整估值表。同一机构前后可比 {z.revisions} 组，共 {z.moves} 项业务对照。{z.changed} 组至少有一项变动达到 0.5 个百分点。60 天内跨机构严格可比 {z.passed} 组。{!z.passed&&'现有证据不足以判断多家机构同步上调。'}</p>}
    {operating?income?<section className="dsPanel"><h2>两家机构的预测差异</h2><div className="dsScroll"><table><thead><tr><th>业务</th><th>预测年</th><th>间隔</th><th>占比绝对差（百分点）</th><th>基数核对</th></tr></thead><tbody>
      {income.map((p,i)=><tr key={i}><td>{p.group}</td><td>{p.fy}</td><td>{p.span} 天</td><td>{p.distance.toFixed(3)}</td><td>{p.matched?'已核对':'待核对'}</td></tr>)}
    </tbody></table></div></section>:null:entries&&<Weights entries={entries} part={part}/>}
    {!(operating?income:entries)&&<section className="dsPanel dsEmpty"><h2>{boot.names[a]}暂无符合条件的{operating?'收入预测对照':'估值记录'}</h2><p>可从名单选择有记录的公司，或切回股价与网络查看当前公司。</p></section>}
    </div></div>
  </div>
}
