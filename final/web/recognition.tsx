import {Business,type Meta} from './business'
import {Valuation} from './valuation'
import {Evolution} from './evolution'
import {useState} from 'react'
import {useDesk} from './context'
import {Dialog,Icon,Status,Tabs,useData} from './ui'
import {codeOf,FirmLinks,first,known,last,ratio,StudyDate,StudyTitle,useStudyOptions,recognitionPanel,val} from './studyShared'

type Stat={g?:number;raw?:number;aa?:number;bb?:number;n:number;drop?:number;diff?:number;nA?:number;nB?:number}
type Fact={end?:string;top:boolean;miss:string;gap:number;age:number;cov:number;usable:boolean;part:number[]}
type FileRow=[string,string,number,number]
type Row={sym:string;keys:number[];src:number;stats:Stat[];sizes:number[];text:number[][][];prior:number[][];file0:FileRow[];file:FileRow[];pred?:number;prev?:number;perm?:number[];events?:[string,number,number,number][];fact?:Fact;extra?:{leave:number[];roll:number[]}}
type Data={days:string[];names:string[];rows:Record<string,Row>;reasons:Record<string,0|[number,number[],number,number]>;
 group:Record<number,string[]>;err:number;coef:number[];tables?:Record<string,{original:string[];current:string[];d1:string;d2:string}>;
 articles?:Record<string,{theme:string;days:string[];org:number;n:number;g:number[];ctrl:string[]}>;
 perms?:{b:number;avg:number;interval:number[];m:number;obs:number;fr:number;n:number;bh:number}[]}
const periods=['基期','发现期','复核期']
const source=[['g','调整后'],['raw','原始'],['drop','剔除极端日']] as const
type Measure=typeof source[number][0]
function turn(r:Row,field:Measure='g'){
  const [a,b]=r.stats.map(t=>t[field])
  return known(a)&&known(b)&&a*b<0&&Math.min(Math.abs(a),Math.abs(b))>=.1
}
function verdict(r:Row,field:Measure='g'){
  const x=r.stats.map(t=>t[field])
  if(!known(x[0])||!known(x[1]))return '样本不足'
  if(!turn(r,field))return '未见切换'
  if(x.length<3)return '待复核'
  if(!known(x[2]))return '缺少复核'
  return x[2]*x[1]>0&&Math.abs(x[2])>=.1?'切换延续':'未延续'
}
const track=(r:Row,d:Data)=>!!r.fact?.usable&&known(r.pred)&&Math.abs(r.pred)>d.err
function quality(f?:Fact){
  if(!f?.end)return '缺少可核对的收入分项。'
  if(f.top)return '两组没有覆盖更大的分项「'+f.miss+'」，占收入的 '+ratio(f.gap)+'。'
  if(f.age>365)return '可用分项距研究日已超过一年。'
  if(Math.min(...f.part)<.05)return '至少有一项业务未单列或占比低于 5%。'
  if(f.cov<.5)return '两项业务合计覆盖不足一半。'
  return '两组业务覆盖收入的 '+ratio(f.cov)+'，通过覆盖检查。'
}
function MarketList({d,early,close}:{d:Data;early:boolean;close:()=>void}){
  const {a,setA,boot,watch}=useDesk()
  const [kind,set]=useState(early?'detected':'held'),[query,filter]=useState('')
  const options=early?[['detected','初筛切换']]:[['held','切换延续'],['track','参照跟踪'],['lost','未延续'],['articles','标题事件'],['tables','可比公司表']]
  options.push(['all','全部可比'],['watch','我的自选'])
  const get=(key:string)=>key==='watch'?watch.map(c=>c.slice(0,6)):key==='articles'?Object.keys(d.articles||{}):key==='tables'?Object.keys(d.tables||{}):
    Object.keys(d.rows).filter(s=>{
      const r=d.rows[s]
      if(key==='all')return r.stats.every(x=>known(x.g))
      if(key==='track')return track(r,d)
      if(key==='detected')return turn(r)
      return verdict(r)===(key==='held'?'切换延续':'未延续')
    })
  const items=get(kind).sort().filter(s=>{
    const r=d.rows[s]
    return [s,boot.names[codeOf(s)],...(r?.keys.map(k=>d.names[k])||[]),d.articles?.[s]?.theme].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  })
  return <Dialog wide title="市场认知 · 公司名单" onClose={close}><div className="dsModal">
    <div className="dsTags">{options.map(([key,label])=><button className={key===kind?'primary':'outline'} aria-pressed={kind===key} key={key} onClick={()=>set(key)}>{label} {get(key).length}</button>)}</div>
    <input type="search" aria-label="筛选复核名单" placeholder="代码、名称或业务" value={query} onChange={e=>filter(e.target.value)}/>
    {kind==='track'&&<p>两项业务各占至少 5%，合计至少一半，组外没有更大单项，报告期距研究日不超过一年。下期推演的历史误差带未跨零。这些公司本轮均未发生切换。</p>}
    <div className="dsList">{items.map(s=>{
      const sym=codeOf(s),r=d.rows[s],art=d.articles?.[s],t=d.tables?.[s]
      const text=kind==='articles'?art?.theme:kind==='tables'?t?.d1+' → '+t?.d2:r?.keys.map(k=>d.names[k]).join(' / ')
      return <button key={s} disabled={!boot.names[sym]} onClick={()=>{setA(sym);close()}} aria-pressed={sym===a}>
        <b>{boot.names[sym]||s}</b><span>{text||'未纳入'}</span>
        <strong>{kind==='track'?val(r.pred,3):kind==='tables'?t?.current.length+' 家':kind==='articles'?art?.days[3]:r?verdict(r):''}</strong>
      </button>})}{!items.length&&<p>没有符合条件的公司。</p>}</div></div></Dialog>
}
function Changes({r,d,groups}:{r:Row;d:Data;groups:string[]}){
  const {params,update}=useStudyOptions()
  const field=source.find(([k])=>k===params.get('line'))?.[0]??'g'
  const result=verdict(r,field),nums=r.stats.map(t=>t[field])
  const max=Math.max(.45,...nums.filter(known).map(Math.abs))*1.06
  const to=groups[Number((nums[1]??0)>0)]
  const switched=turn(r,field)
  return <section className="dsPanel dsChange">
    <div className="dsRow"><h2>业务联动差</h2>
      <Tabs label="联动差口径" options={source} value={field} onChange={key=>update({line:key})}/></div>
    <div className="dsOutcome"><strong>{result}</strong><span>{switched?'从'+groups[Number((nums[0]??0)>0)]+'转向'+to+(result==='未延续'?'，复核期未保持优势。':result==='切换延续'?'，复核期仍领先至少 0.10。':'，还需后续数据验证。'):
      result==='样本不足'?'前两期有效交易日不足。':'前两期未出现方向相反且幅度均达到 0.10 的联动差。'}</span></div>
    <div className="dsAxis"><b>← {groups[0]}</b><b>{groups[1]} →</b></div>
    {r.stats.map((t,i)=>{
      const x=t[field]
      return <div className="dsBar" key={i}><span>{periods[i]}<small>至 {d.days[i+1].slice(5)}</small></span>
        <div>{[-1,1].map(side=><u key={side} style={{left:(50+side*5/max)+'%'}}/>)}{known(x)&&<i className={x>0?'dsRight':''} style={{width:(Math.abs(x)*50/max)+'%'}}/>}</div>
        <strong>{val(x,3)}</strong></div>})}
    <p>联动差 = 与{groups[1]}的相关系数 − 与{groups[0]}的相关系数。虚线为 ±0.10。{field==='raw'?'直接比较复权日收益。':field==='drop'?'每段剔除波动最大的三个交易日后重新比较。':'已扣除市场、行业、成交额和波动风格的影响。'}</p>
  </section>
}
function Forward({r,d,groups,early}:{r:Row;d:Data;groups:string[];early:boolean}){
  const p=r.pred,err=d.err
  return <aside className="dsPanel dsForward"><h2>未来 60 日推演</h2>
    {known(p)?<>
      <div className="dsStat"><strong>{val(p,3)}</strong><b>{Math.abs(p)>err?'偏向'+groups[Number(p>0)]:'方向未明'}</b></div>
      <p>预计联动差 · 历史误差带 {val(p-err,3)} 至 {val(p+err,3)}</p>
      <div className="dsRange"><i style={{left:(50+(p-err)*40)+'%',width:(err*80)+'%'}}/><b style={{left:(50+p*40)+'%'}}/></div>
      {known(r.prev)&&<p>上期预计 {val(r.prev,3)}，实际 {val(r.stats[2].g,3)}。</p>}
      <details><summary>如何推演</summary><p>最近两段调整后联动差的均值 × {d.coef[1].toFixed(4)} {val(d.coef[0],4)}。仅使用当时已结束的历史窗口。误差带取历史绝对误差的第 80 百分位，无法代表个股的确定概率。切换联动差口径不会改变本项。</p></details>
    </>:<p>缺少可用于推演的完整观察窗口。</p>}
    <div className="dsQuality"><h3>{track(r,d)?'已纳入参照跟踪':'业务覆盖'}</h3><p>{early?'沿用 3 月 19 日确定的业务组。复核期尚未结束。':quality(r.fact)}</p></div>
    <p>联动变化不能单独证明市场改变了估值依据。</p>
  </aside>
}
function Evidence({d,s,r,groups}:{d:Data;s:string;r:Row;groups:string[]}){
  const {params,update}=useStudyOptions()
  const options=[['facts','收入与研报'],['check','稳健性'],['members','参照成员']] as const
  const tab=options.find(([k])=>k===params.get('tab'))?.[0]??'facts'
  return <section className="dsPanel evidence">
    <div className="dsRow"><h2>核对依据</h2><Tabs label="认知证据" options={options} value={tab} onChange={v=>update({tab:v})}/></div>
    {tab==='members'?<><p>定组日按已披露收入选取占比至少两成的参照公司。剔除本公司和两组重叠成员。点击公司查看关系图谱。</p>
      {r.keys.map((key,i)=>{
        const other=new Set(d.group[r.keys[1-i]])
        const codes=d.group[key].filter(c=>c!==s&&!other.has(c))
        return <div key={key}><h3>{groups[i]} · {codes.length} 家</h3><FirmLinks codes={codes}/></div>})}</>:tab==='check'?<>
        <div className="dsScroll"><table><thead><tr><th>阶段</th><th>有效日</th><th>{groups[0]}</th><th>{groups[1]}</th><th>调整后差</th><th>去极端日</th><th>斜率差</th><th>分歧日跟随两组</th></tr></thead>
        <tbody>{r.stats.map((v,i)=><tr key={i}><td>{periods[i]}</td><td>{v.n}</td><td>{val(v.aa,3)}</td><td>{val(v.bb,3)}</td><td>{val(v.g,3)}</td><td>{val(v.drop,3)}</td><td>{val(v.diff,3)}</td><td>{known(v.nA)?v.nA+' / '+v.nB:'—'}</td></tr>)}</tbody></table></div>
        <p>每段至少 50 个有效交易日。斜率差取双组同时回归的系数之差。两组方向相反且相差至少 0.5 个百分点时，最后一列依次统计公司跟随左右两组的天数。</p>
        {r.extra&&<p>逐个剔除成员后仍满足切换延续条件的有 {r.extra.leave[0]} / {r.extra.leave[1]} 次，移动窗口分界后有 {r.extra.roll[0]} / {r.extra.roll[1]} 次。</p>}
        {r.perm&&<p>时间重排检验 p = {r.perm[0].toFixed(4)}，多重检验校正后 q = {r.perm[1].toFixed(4)}。</p>}
      </>:<>
        <div className="dsProof">
          <div><h3>收入分项</h3>
            <div className="dsScroll"><table><thead><tr><th>报告期</th>{groups.map((g,i)=><th key={g}>{g}<small>{i<r.src?'分项选入':'标题选入'}</small></th>)}</tr></thead>
            <tbody>{[...r.file0.slice(0,1),...r.file].sort((a,b)=>b[0].localeCompare(a[0])).map(([period,knownDay,x,y],i)=><tr key={i}><td>{period}<small>{knownDay} 可见</small></td><td>{ratio(x)}</td><td>{ratio(y)}</td></tr>)}</tbody></table></div>
            <p>按可单独识别的分项统计。未单列的业务可能计入其他产品。</p></div>
          <div><h3>研报标题中的提及机构数</h3>
            {![r.prior,...r.text].some(x=>x[0][3])?<p>这些观察期均无可核对的研报标题，无法判断机构关注度。</p>:<><div className="dsScroll"><table><thead><tr><th>阶段</th>{groups.map(g=><th key={g}>{g}</th>)}<th>总覆盖</th></tr></thead>
            <tbody>{[r.prior,...r.text].map((x,i)=><tr key={i}><td>{i?periods[i-1]:'定组前一年'}</td>{x.map((v,k)=><td key={k}>{v[3]?v[2]:'—'}</td>)}<td>{x[0][3]||'未覆盖'}</td></tr>)}</tbody></table></div>
            <p>每期按机构去重。未覆盖表示缺少可核对材料。</p></>}</div>
        </div>
        {r.events&&<details><summary>复核期同行业绩预告 · {r.events.length} 个观察日</summary>
          {!!r.events.length&&<div className="dsScroll"><table><thead><tr><th>日期</th><th>业务</th><th>预告同比</th><th>本公司两日反应</th></tr></thead><tbody>{r.events.map(([dt,k,move,rx])=><tr key={dt}><td>{dt}</td><td>{groups[Number(k>0)]}</td><td>{move>0?'改善':'恶化'}</td><td>{val(rx)}%</td></tr>)}</tbody></table></div>}
          <p>两日反应为调整后收益之和，预告同比方向无法代表预期差。样本少或两组观察不齐时无法判断持续性。</p></details>}
      </>}
  </section>
}
function Findings({s,d}:{s:string;d:Data}){
  const t=d.tables?.[s],art=d.articles?.[s]
  if(!t&&!art)return null
  return <section className="dsPanel"><h2>其他研究记录</h2>
    {t&&<div><p>研报可比公司表 · {t.d1} 至 {t.d2}。名称变化需要结合研报原文解释。</p>
      <h3>原有公司</h3><FirmLinks codes={t.original}/><h3>最新公司</h3><FirmLinks codes={t.current}/></div>}
    {art&&<div><p>{art.days[3]} 结束的观察期，{art.org} 家机构在 {art.n} 篇研报标题中提及「{art.theme}」。以下为扣除对照公司的联动差，采用单一主题。</p>
      <div className="dsScroll"><table><thead><tr>{['前两期','前一期','事件期','后一期','后两期'].map(t=><th key={t}>{t}</th>)}</tr></thead>
      <tbody><tr>{art.g.map((v,i)=><td key={i}>{val(v,3)}</td>)}</tr></tbody></table></div>
      <h3>对照公司</h3><FirmLinks codes={art.ctrl}/></div>}
    </section>
}
function Report({d,early}:{d:Data;early:boolean}){
  const {a,setDate}=useDesk()
  const s=a.slice(0,6),r=d.rows[s],groups=r?.keys.map(k=>d.names[k])
  const [list,open]=useState(false)
  const z=d.perms?.find(x=>x.b===10)
  const {params}=useStudyOptions()
  if(!r)return <div className="dsRoot"><Findings d={d} s={s}/></div>
  const initial=params.has('stage')&&!params.has('panel')||params.has('tab')||params.has('line')
  return <details className="bzArchive" open={initial}>
    <summary>原双业务检验 · {groups?.join(' / ')}{r.fact?.top?'　有更大的收入项未覆盖':r.fact?.usable===false?'　覆盖有限':''}</summary>
    <p>保留最初的研究分组和统计检验。与上方重新归类的探索性比较分开解读。{r.fact?.top&&'原两组合计覆盖 '+(r.fact.cov*100).toFixed(2)+'% 的收入。'}</p>
    <div className="djSectionBody dsRoot">
    <StudyTitle caption={'03-19 固定参照　·　'+(early?'初筛至 '+first:'复核至 '+last)}>
      
      <button className="outline" onClick={()=>setDate(early?last:first)}>{early?'查看复核结果':'回看 9 月初筛'}</button>
      <button className="primary" onClick={()=>open(true)}><Icon name="list" size={15}/>公司名单</button>
    </StudyTitle>
    <div className="dsGrid"><Changes d={d} r={r} groups={groups}/><Forward d={d} r={r} groups={groups} early={early}/></div>
      {z&&<div className="dsContext"><Icon name="info" size={16}/><div>初筛出现 69 家切换，其中 1 家复核期不足 50 日。{z.n} 家可比公司中，{z.fr} 家切换，{z.obs} 家延续。时间重排后平均 {z.avg.toFixed(2)} 家延续，{z.bh} 家通过 5% 多重检验。</div></div>}
      <Evidence r={r} d={d} s={s} groups={groups}/>
    <Findings d={d} s={s}/>
    <details className="dsPanel"><summary>样本与检验方法</summary>
      <p>按定组日可见的收入选两项占比不低于 5% 的业务，不足时以过去一年至少两家机构提及的研报主题补足。各期 60 个交易日，前两期联动差方向相反且绝对值均达到 0.10 记为切换，第三期保持新方向且达到同一门槛记为延续。</p>
      {z&&<p>将时间按 {z.b} 日分块，重排 {z.m} 次。延续数的对照区间为 {z.interval.join(' 至 ')} 家。15 批共 6,953 个公司期中，校准后预测联动差的均方误差比沿用上一段低 31.6%。这项检验不衡量投资收益。</p>}</details>
    {list&&<MarketList d={d} early={early} close={()=>open(false)}/>}
  </div></details>
}
function BusinessEvidence({archiveOnly=false}:{archiveOnly?:boolean}){
  const {date}=useDesk(),early=date<last
  const {params}=useStudyOptions()
  const panel=params.get('panel'), isValuation=!archiveOnly&&(panel==='weights'||panel==='operating')
  const {data,error,retry}=useData<Data>(date<first||isValuation?null:early?'initial':'confirmed')
  if(isValuation)return <Valuation early={early} operating={panel==='operating'}/>
  if(date<first)return <StudyDate day={first} reason="初筛需完成前两段观察，最早可回看 2026 年 9 月 10 日。"/>
  if(!data)return <div className="ixLoader"><Status text="正在核对业务参照…" error={error} retry={retry}/></div>
  return <Report d={data} key={String(early)} early={early}/>
}

export function Recognition({index,stocks}:{index:number;stocks:string[][]}){
  const {params,update}=useStudyOptions()
  const {date}=useDesk()
  const early=date<last
  const {data:meta,error,retry}=useData<Meta>(index>=0?'business-meta':null)
  if(index<0)return <><div className="researchNav"><a href="#recognition">全部公司</a></div><BusinessEvidence archiveOnly/></>
  if(!meta)return <Status text="正在读取公司分类…" error={error} retry={retry}/>
  const [sector,keys,,recent,past]=meta.index[index]
  const record=meta.narrative.index[index],text=record[3][0],original=record[1][0]
  const flags=early?past:recent
  const options=[['relations','关系变化'],['business','业务对照']]
  if(flags&3)options.push(['weights','估值权重变化'])
  if(flags&4)options.push(['operating','跨机构收入预测'])
  const requested=recognitionPanel(params)
  const panel=options.some(x=>x[0]===requested)?requested:'business'
  return <>
    <div className="researchNav">
      <Tabs label="认知研究视图" value={panel} options={options.map(([k,t])=>[k,t] as const)}
        onChange={v=>update({panel:v,part:'',tab:'',line:'',year:'',...(v==='relations'?{stage:''}:{})})}/>
      {panel==='relations'&&!early&&<button className="bzJump" onClick={()=>update({panel:'business'})}><span>当前分类</span> {meta.labels[sector]}{keys.length>0?' · '+keys.map(k=>meta.labels[k]).join(' / '):text>=0?' · '+meta.narrative.labels[text]+'（年报）':original>=0?' · '+meta.narrative.labels[original]+'（定组时）':''}　›</button>}
      <a href="#recognition" className="allCompanies">全部公司</a>
    </div>
    {panel==='relations'?<Evolution key={index} index={index} stocks={stocks}/>:panel==='business'?<>
      {requested!==panel&&<p className="bzCaution">本公司没有符合条件的{requested==='weights'?'估值记录':'跨机构预测'}，以下展示可核对的业务和股价。<a href="#recognition?scope=reports">查看有研报对照的公司</a></p>}
      <Business key={index+'-'+date} meta={meta} early={early} index={index} stocks={stocks}/>
      <BusinessEvidence key={index+'-'+date+'-archive'} archiveOnly/>
    </>:<BusinessEvidence/>}
  </>
}
