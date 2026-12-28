import {useDesk} from './context'
import {Status,Tabs,useData} from './ui'
import {StudyTitle,useStudyOptions,known,val} from './studyShared'

type Summary={days:string[],extra:string[][],mae:number[],row:[(number|null)[][],number[],number[]]}
const captions=['近邻组','行业组','240 日相关组','60 日相关组']
const pp=(x?:number|null)=>known(x)?val(Math.sign(x)*Math.round(Math.abs(x)/100)/100):'—'
const show=(x?:number|null)=>known(x)?pp(x)+'%':'—'
const gap=(x?:number|null,y?:number|null)=>known(x)&&known(y)?x-y:null
export function CloseReview({i,stocks}:{i:number;stocks:string[][]}){
  const {a,boot,choose}=useDesk()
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
  const members=params.get('detail')==='members'
  return <div className="dsRoot reviewDesk">
    <StudyTitle caption={data.days.at(-span-1)+' 至 '+data.days.at(-1)+'　·　11 月 13 日固定名单'}>
      <Tabs label="复盘窗口" value={span} options={[[5,'5 日'],[10,'10 日'],[20,'20 日']]} onChange={span=>update({span})}/>
    </StudyTitle>
    <section className="dsPanel">
      <div className="reviewTitle"><div><span>累计涨跌幅</span><strong className={known(own)?own>0?'up':own<0?'down':'':''}>{show(own)}</strong></div>
      <div><span>相对{captions[selected]}</span><strong>{known(diff)?pp(diff):'—'} <small>个百分点</small></strong></div>
      <p>{known(diff)?'点选下方任一参照组可切换比较。':'有效样本不足，未补零。'}{known(d1)&&known(d2)&&d1*d2<0&&'相对近邻和相对行业的强弱方向相反。'}</p></div>
      <div className="returnRow headings"><span>比较对象</span><span>区间表现</span><span>涨跌幅</span><span>相差（百分点）</span></div>
      {labels.map((label,k)=>{
        const x=row[k]
        const bar=<><span>{label}</span><span className="barTrack">{known(x)&&<i style={{width:(Math.abs(x)/extent*49)+'%',[x<0?'right':'left']:'50%',background:x<0?'var(--down)':'var(--up)'}}/>}</span>
          <b className={known(x)?x<0?'down':x>0?'up':'':''}>{show(x)}</b><strong>{k?pp(gap(own,x)):'—'}</strong></>
        return k?<button key={k} className="returnRow" aria-pressed={k===selected+1} onClick={()=>update({rank:k-1})}>{bar}</button>:<div key={k} className="returnRow own">{bar}</div>
      })}
      <p>组内每日等权，当日至少八成成员有有效收益才计入。{known(lo)&&known(hi)&&'逐一剔除一家期初近邻后，相对近邻组的差值为 '+pp(lo)+' 至 '+pp(hi)+' 个百分点。'+(lo*hi<0?'相对强弱取决于成员选择。':'')}</p>
    </section>
    <section className="dsPanel evidence">
      <div className="dsRow"><Tabs label="复盘依据" options={[[0,'历史偏差'],[1,'期初近邻 · '+peers.length+' 家']]} value={members?1:0} onChange={k=>update({detail:k?'members':''})}/></div>
      {members?<div><p>点击成员查看其期末图谱。期初名单与期末近邻可能不同。</p><br/>
        <div className="dsTags">{peers.map(j=>{
          const [code,label]=stocks[j]||data.extra[j-stocks.length]
          return <button key={code} className="outline" disabled={!stocks[j]} onClick={()=>choose(a,code)}>{label}</button>
        })}{!peers.length&&'本期未形成近邻组。'}</div></div>:
      <div><h2>日收益平均绝对偏差</h2>
        <p>{fit[0]?fit[0]+' 期可比记录中，近邻组比行业组更贴近的有 '+fit[1]+' 期。':'没有可比记录。'}偏差越小，走势越接近。</p>
        <div className="dsScroll"><table><thead><tr><th>基点</th>{captions.slice(0,3).map(t=><th key={t}>{t}</th>)}</tr></thead>
        <tbody><tr><td>本公司</td>{data.mae.map((_,i)=><td key={i}>{known(fit[i+2])?(fit[i+2]/10).toFixed(1):'—'}</td>)}</tr>
        <tr><td>全市场 · 22 期</td>{data.mae.map((v,i)=><td key={i}>{v.toFixed(1)}</td>)}</tr></tbody></table></div>
      </div>}
    </section></div>
}
