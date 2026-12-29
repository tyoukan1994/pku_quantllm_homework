'use strict'
const Pricing=(()=>{
 const M=RelativePrice,pools={all:'沪深全市场',800:'中证 800',300:'沪深 300',500:'中证 500'}
 const graphs={learn:'学习距离',old:'原评分',short:'60 日相关',ind:'同行业'}
 const states={any:'全部状态',dual:'落后且折价',deep:'落后且折价扩大',lag:'仅价格落后',cheap:'仅估值折价',other:'均不符合',only:'仅网络认定双低',both:'网络和行业均双低'}
 const last=new Map(),custom=new Map()
 function getFrame(pool,base,src,date,g,n){
  const k=pool+g+n
  if(!last.has(k)){
   if(last.size>1)last.delete(last.keys().next().value)
   last.set(k,new Map())
  }
  const hit=last.get(k)
  if(!hit.has(date))hit.set(date,M.frame(base,date,src[date],g,n))
  return hit.get(date)
 }
 const sel=(id,title,choices,val)=>`<label>${title}<select id="${id}">${opts(choices.map(([k,v])=>[String(k),v]),String(val))}</select></label>`
 const num=(x,k=2)=>x==null?'—':fmt(x,k),pretty=(x,s='%',k=2)=>x==null?'—':signed(x,Math.abs(x)>0&&Math.abs(x)<.005?4:k)+s
 const color=(x,unit='')=>`<span class="${tone(x)}">${pretty(x,unit)}</span>`
 const cls=z=>states[M.cat(z.x,z.v)], normal=x=>String(x).trim().normalize('NFKC').toUpperCase()
 const rowLink=(code,label)=>`<button class="pvName flat" data-firmcode="${code}">${label} <small>${code}</small></button>`
 const chips=(items,k,attr)=>tabs(items,k,attr,'相对定价视图')
 const clean=(q,ls,d)=>ls.includes(q)?q:d
 const sum=a=>a.reduce((s,x)=>s+x,0)
 function download(name,rows){
  const quote=x=>'"'+(typeof x==='string'&&/^\s*[=+@-]/.test(x)?"'":"")+String(x??'').replaceAll('"','""')+'"'
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
  a.download='洞见-相对定价-'+name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
 }
 async function page(params,id){
  const pool=clean(params.get('pool'),Object.keys(pools),'all')
  const all=pool==='all'
  if(!app.querySelector('.pv'))app.innerHTML='<div class="state">正在载入可比公司与历史估值…</div>'
  const [base,src,cash,extra,stat]=await Promise.all(['pricing-base','pricing-'+pool,'pricing-net','proof-'+pool,'proof-signals'].map(data))
  if(id!==revision)return
  const dates=Object.keys(src).sort(),end=dates.at(-1)
  const stocks=base.stocks,codes=new Map(stocks.map(([a],i)=>[a.slice(0,6),i]))
  const code=i=>stocks[i][0].slice(0,6),label=i=>esc(stocks[i][1]),sector=i=>esc((base.sec[i]||'').replace(/^[A-Z]\d+/,''))
  const graphOptions=all?['learn','ind']:['old','learn','short','ind']
  const q=params.get('q')?.slice(0,6),target=codes.get(q)
  const views=[['list','股票筛选'],...(target!=null?[['stock','个股对照']]:[]),['test','条件检验'],...(!all?[['weights','组合试算']]:[])]
  const param=(k,a,b)=>+clean(params.get(k),a.map(String),String(b))
  const s={pool,date:clean(params.get('date'),dates,end),g:clean(params.get('g'),graphOptions,graphOptions[0]),n:param('n',[5,6,7,8,9,10],10),
   w:param('w',Array.from({length:101},(_,i)=>i),50),state:clean(params.get('state'),Object.keys(states),'any'),sec:clean(params.get('sec'),base.sec.map((_,i)=>String(i)),''),
   min:param('min',Array.from({length:21},(_,i)=>5*i),0),view:clean(params.get('view'),views.map(r=>r[0]),target!=null?'stock':'list'),
   portion:param('portion',[0,10,20,30,40,50,75,100],20),tilt:param('tilt',[25,50,75],50)}
  if(s.g==='ind'&&['only','both'].includes(s.state))s.state='dual'
  const reasons=Object.entries(PeerProof.names).filter(([k])=>s.g!=='ind'||!['other','drag','unstable','aligned'].includes(k))
  s.reason=clean(params.get('reason'),reasons.map(r=>r[0]),'any')
  const compute=()=>PeerProof.build(M,base,src,extra,stat,s.g,s.n)
  let D=compute()
  const selected=(t,z,f)=>M.test(z,f,s)&&D.passes(t,z,f,s.reason)
  for(const key of ['lag','cheap','gap']){
   const v=params.get(key);s[key]=v!=null&&/^\d{1,4}(?:\.\d{1,2})?$/.test(v)&&Number(v)<={lag:500,cheap:100,gap:5000}[key]?String(+v):''
  }
  const limits=()=>[s.lag!==''?'落后 ≥ '+s.lag+' pp':'',s.cheap!==''?'折价 ≥ '+s.cheap+'%':'',s.gap!==''?'比常态低 ≥ '+s.gap+' pp':''].filter(Boolean)
  if(target!=null)s.q=q
  const filtered=()=>s.reason!=='any'||s.state!=='any'||s.sec!==''||s.min>0||limits().length>0
  const url=patch=>{const v=new URLSearchParams()
   Object.entries({...s,...patch}).forEach(([k,x])=>{if(x!=null&&x!=='')v.set(k,x)})
   return '#pricing?'+v}
  const sync=()=>{history.replaceState(null,'',url());if(s.q&&idx(s.q)>=0)rememberStock('pricing',s.q,new URLSearchParams(location.hash.split('?')[1]));else updateNav()}
  const change=patch=>{const next=url(patch);if(next!==location.hash)location.hash=next}
  const open=c=>change({view:'stock',q:c})
  const F=t=>getFrame(pool,base,src,t,s.g,s.n)
  const namekey=()=>pool+'-'+q,personal=()=>custom.get(namekey())
  const ids=idx(q)
  const kbook='pricing'+pool
  const initial=bookStates.get(kbook)
  let pg=0,order='score',desc=true,needle='',fav=false,showOutcome=false,chartMode='proof'
  if(s.view==='list'&&initial&&s.q&&initial.url===url({q:null}))({pg,order,desc,needle,fav}=initial)
  const poolPairs=['all','800','300','500'].map(k=>[k,pools[k]])
  const gg=Object.keys(states).filter(k=>s.g!=='ind'||!['only','both'].includes(k))
  const weight=()=>`价格 ${s.w}% · 估值 ${100-s.w}%`
  const settings=()=>[pools[pool],s.date,graphs[s.g],s.g==='ind'?'全部同业':s.n+' 家',weight()]
  const conditions=()=>[[states[s.state],...(s.reason==='any'?[]:[PeerProof.names[s.reason]]),...limits()].join(' · '),s.sec===''?'全部行业':base.sec[s.sec],'≥ '+s.min+' 分']
  const stamp=()=>base.anchor[s.date]
  app.innerHTML=`<div class="line"><div class="caption"><h1>相对定价${target!=null&&s.view==='stock'?`<span class="identity">${label(target)} <span class="ticker">${stocks[target][0]}</span>${ids>=0?starButton(ids):''}</span>`:''}</h1>
  <p>观察个股相对可比公司的涨跌与估值，检验偏离之后的表现。</p></div><div class="tools"><div id="lookup"></div></div></div>
  <div class="pv"><div class="pvBar">${sel('pvPool','范围',poolPairs,pool)}${sel('pvDate','信号日',dates.slice().reverse().map(t=>[t,t]),s.date)}
  ${sel('pvGraph','参照',graphOptions.map(k=>[k,graphs[k]]),s.g)}
  ${s.g!=='ind'?sel('pvCount','近邻',[5,6,7,8,9,10].map(n=>[n,n+' 家']),s.n):''}
  <label class="pvSlide"><span id="pvRead">${weight()}</span><input type="range" id="pvMix" aria-label="价格分位权重" min="0" max="100" step="1" value="${s.w}"></label>
  <button class="flat" id="pvReset">重置</button></div>
  <div class="row shelf">${chips(views,s.view,'pricingtab')}<div class="pvActions">${['test','list'].includes(s.view)?'<button class="flat" id="pvLocks">跟踪名单</button><button class="flat" id="pvRules">我的筛选</button>':''}<button class="flat" id="pvHelp">计算口径</button><button id="pvSave">导出 CSV</button></div></div>
  <div id="pvMain"></div><dialog class="pvDialog" id="pvDialog"></dialog></div>`
  if($('#pvLocks'))$('#pvLocks').onclick=tracking
  if($('#pvRules'))$('#pvRules').onclick=preset
  const body=$('#pvMain'),save=$('#pvSave')
  Studies.lookup($('#lookup'),{stocks,onPick:c=>open(c.slice(0,6))})
  if(target!=null&&s.view==='stock'&&ids>=0)bindStars()
  on('[data-pricingtab]',el=>change({view:el.dataset.pricingtab}))
  $('#pvPool').onchange=e=>change({pool:e.target.value,g:null,sec:'',view:s.view==='weights'&&e.target.value==='all'?'list':s.view})
  $('#pvGraph').onchange=e=>{if(s.view==='stock')custom.delete(namekey());change({g:e.target.value})}
  $('#pvDate').onchange=e=>{s.date=e.target.value;pg=0;showOutcome=false;sync();paint()}
  if($('#pvCount'))$('#pvCount').onchange=e=>{s.n=+e.target.value;D=compute();if(s.view==='stock')custom.delete(namekey());pg=0;sync();paint()}
  $('#pvMix').oninput=e=>{s.w=+e.target.value;$('#pvRead').textContent=weight();if(s.view==='stock')$('#pvCombined')?.replaceChildren(scoreText())}
  $('#pvMix').onchange=()=>{pg=0;sync();paint()}
  $('#pvReset').onclick=()=>{custom.delete(namekey());const link='#pricing'+(target!=null&&s.view==='stock'?'?q='+q:'');if(location.hash===link)route();else location.hash=link}
  function modal(title,html){
   const el=$('#pvDialog');el.innerHTML=`<form method="dialog" class="row"><h2>${title}</h2><button>关闭</button></form>${html}`;el.showModal();return el
  }
  $('#pvHelp').onclick=()=>modal('相对定价口径',`<h3>两个日期，两次比较</h3>
  <p>用 ${stamp()} 的成员、近邻和估值，观察截至 ${s.date} 的整月复权涨幅。价格差是本股减参照均值，单位为百分点。条件市净率差以本股的对数市净率残差减参照残差中位数，取指数再减一。负值表示相对便宜。</p>
  <p>在每月正市净率股票中按代码分五折，用另外四折估计市净率。控制行业、盈利能力、营收增速、规模和波动。历史常态使用相同近邻回看锚点之前 12 个月，至少需要 9 个月有效记录。</p>
  <h3>筛选和打分</h3><p>先限定两期都在范围内的公司，要求有效行情、估值与风险状态，以及行业和对照图均有参照。全市场使用学习图，三个指数在成分内另有原评分与 60 日相关图。选前 N 家后至少五家有效，行业排除自身。行业口径历史至少一名同行。</p>
  <p>落后、折价分别按股票池从低到高打分，越落后、越便宜分数越高。上方权重决定两项分位的加权平均。行业和条件仅筛选结果，不改变分位。折价扩大要求已落后且有折价，并比过去常态更低。双低指同时落后和折价。得分不代表概率或目标涨幅。</p>
  <h3>偏离归因</h3><p>本股涨幅减参照涨幅，等于本股减同行业、再加行业减参照。行业排除本股。「双方共同拉开」指本股和参照位于行业两侧。单项条件可重叠。剔除检验每次拿掉一家有效参照，检查价格差是否跨零。</p><p>近邻留存以一半为界。联动比较原名单在期初前 60 日和当月的日收益相关中位数，先扣除市场涨跌。经营差只比较截至信号日已可见的同报告期数据，至少三家。各项是诊断线索，不能证明错误定价。</p>
  <h3>检验边界</h3><p>逐月按当时的规则重新选股。后续表现以次月首个交易日可买开盘至月末的相对收益衡量，要求本股与各组均可观察，未扣费用。最新月无完整结果。手选参照按今天的判断向前回看，存在事后选择偏差，只影响个股对照。历史反复试参会高估收益。</p>`)
  function editRules(){
   const el=modal('自定义定价条件',`<p>新门槛与现有筛选条件同时生效。填写正数，留空表示不限制。改变门槛会同步重算各月的入选名单。</p>
   <form id="pvRule">
    <div class="pvLimit"><label>本月落后至少<input name="lag" type="number" min="0" max="500" step="0.01" value="${s.lag}" placeholder="不限">个百分点</label>
    <label>期初折价至少<input name="cheap" type="number" min="0" max="100" step="0.01" value="${s.cheap}" placeholder="不限">%</label>
    <label>比常态再低至少<input name="gap" type="number" min="0" step="0.01" max="5000" value="${s.gap}" placeholder="不限">个百分点</label></div>
    <p class="pvFoot">「比常态再低」用过去一年估值差中位数减本期估值差。历史不足的股票不参与这项筛选。若仅设置这项，仍有可能筛出溢价缩小的股票。</p>
    <div class="pvEnd"><button type="button" id="pvNoLimit" class="flat">取消三项门槛</button><button class="pvPrimary" type="submit">应用条件</button></div>
   </form>`)
   const form=$('#pvRule')
   $('#pvNoLimit').onclick=()=>{for(const x of form.querySelectorAll('input'))x.value=''}
   form.onsubmit=e=>{e.preventDefault()
    for(const [k,v] of new FormData(form))s[k]=v===''?'':String(Number(v))
    el.close();pg=0;sync();paint()}
  }
  const ruleBook='dongjian-pricing-rules-1'
  function tracking(){
   const key='dongjian-pricing-lock-1-'+pool,t=s.date
   const f=F(t),picks=f.rows.filter(z=>selected(t,z,f)),rules=url({view:'list',q:null})
   let book=[]
   try{const a=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(a))book=a.filter(e=>e&&Array.isArray(e.rows)&&e.groups&&typeof e.desc==='string'&&typeof e.t==='string'&&typeof e.ts==='string'&&typeof e.rules==='string'&&e.rules.startsWith('#pricing?'))}catch{}
   const desc=[graphs[s.g],s.g==='ind'?'全部同业':s.n+' 家',weight(),...conditions()].join(' · ')
   const el=modal('跟踪名单　·　'+pools[pool],`<p>${t}　${picks.length} 家　${esc(desc)}</p>
    <button class="pvPrimary" id="pvFreeze">固定本期名单</button>
    <p class="pvFoot">按规则保存股票、得分、有效参照和行业组，不含临时搜索、自选和手选。仅保存在本浏览器。更新快照后，再打开这里核对次月表现。历史补录不能作为事前检验。</p>
    <div role="status" id="pvLockMessage"></div><div id="pvTrace"></div>`)
   const message=$('#pvLockMessage'),lock=$('#pvFreeze')
   function store(a){
    try{localStorage.setItem(key,JSON.stringify(a));book=a;show();return true}catch{message.textContent='本地空间不足或浏览器禁止存储，记录未更改。';return false}
   }
   function result(e){
    const r=src[e.t],it=dates.indexOf(e.t),next=it>=0?dates[it+1]:null
    const ready=r?.y&&next&&next<=t
    const observable=ready?M.frame(base,e.t,r,'ind',10):null
    const y=new Map(ready?r.id.map((id,i)=>[code(id),r.y[i]]):[])
    const ref=(c,list,min)=>{
     if(y.get(c)==null)return null
     const a=list.filter(k=>k!==c&&y.get(k)!=null).map(k=>y.get(k))
     return a.length>=min?(y.get(c)-M.mean(a))/1e6:null
    }
    const rows=e.rows.map(([c,score,group,ids])=>{
     const peers=ids||e.groups[group].filter(k=>k!==c)
     const rel=ref(c,peers,ids?5:1),vs=ref(c,e.groups[group],1)
     const valid=observable?.by.get(codes.get(c))?.vs!=null&&rel!=null&&vs!=null
     return [c,score,valid?rel:null,valid?vs:null,peers]
    })
    const common=rows.filter(a=>a[2]!=null&&a[3]!=null)
    const avg=j=>pretty(M.mean(common.map(a=>a[j])),' bp')
    const text=!r?'该信号月不在当前快照内。':!ready?next&&next>t?'所选日期早于结果日。':'等待完整次月快照。':`${next}　可比 ${common.length} / ${rows.length} 家　对参照 ${avg(2)}　对行业 ${avg(3)}　·　等权未扣费`
    return {rows,text,next:ready?next:''}
   }
   function show(){
    const exists=book.some(e=>e.rules===rules)
    lock.disabled=exists||!picks.length
    lock.textContent=exists?'已固定这组规则和名单':!picks.length?'当前没有入选公司':'固定本期名单'
    $('#pvTrace').innerHTML=book.map((e,j)=>{
     const r=result(e)
     return `<section class="ppArchive"><b>${esc(e.t)}　${e.rows.length} 家　·　${e.live?'当日留档':'历史回看'}</b><small>　保存于 ${esc(e.ts)}</small><p>${esc(e.desc)}</p>
      <p>${esc(r.text)}</p><details><summary>查看固定名单</summary><div>${table(['公司','原得分','次月对参照 bp','对行业 bp'],r.rows.map(([c,a,b,h])=>`<tr><td>${codes.has(c)?label(codes.get(c)):''} ${esc(c)}</td><td>${num(a,1)}</td><td>${pretty(b,'')}</td><td>${pretty(h,'')}</td></tr>`).join(''))}</div></details>
      <div class="pvEnd"><button class="flat" data-unlock-view="${j}">回看规则</button><button class="flat" data-lock-export="${j}">导出名单</button><button class="flat" data-lock-remove="${j}">删除</button></div></section>`
    }).join('')||'<p>本范围还没有留档。</p>'
    on('[data-unlock-view]',a=>{el.close();location.hash=book[+a.dataset.unlockView].rules})
    on('[data-lock-export]',a=>{
     const e=book[+a.dataset.lockExport],r=result(e)
     download(pool+'-跟踪-'+e.t,[['范围','信号日','保存时间','类型','规则','代码','得分','次月截至','次月对参照_bp','次月对行业_bp','固定参照'],...r.rows.map(([c,w,b,h,l])=>[pools[pool],e.t,e.ts,e.live?'当日留档':'历史回看',e.desc,c,w,r.next,b,h,l.join(' ')])])
    })
    on('[data-lock-remove]',a=>{
     if(a.textContent==='删除'){a.textContent='确认删除';return}
     if(store(book.filter((e,j)=>j!==+a.dataset.lockRemove)))message.textContent='已删除该期记录。'
    })
   }
   lock.onclick=()=>{
    const groups={},rows=picks.map(z=>{
     if(!groups[z.sec])groups[z.sec]=[code(z.id),...f.group(z.j).map(j=>code(f.ids[j]))]
     return [code(z.id),+M.score(z,s.w).toFixed(5),z.sec,z.neighbors?D.values(f,z).map(code):null]
    })
    const now=new Date(),ts=now.toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})
    const sh=new Date(+now+28800000).toISOString()
    const live=!src[t].y&&t===end&&sh.slice(0,10)===t&&sh.slice(11,16)>='15:00'
    if(store([{rows,groups,rules,t,ts,live,desc},...book]))message.textContent='已固定名单。之后调整筛选不会改写这条记录。'
   }
   show()
  }
  function preset(){
   let rules=[]
   try{const v=JSON.parse(localStorage.getItem(ruleBook)||'[]');if(Array.isArray(v))rules=v.filter(r=>r&&typeof r.name==='string'&&typeof r.value==='string'&&r.value.startsWith('#pricing?'))}catch{}
   const el=modal('我的筛选',`<p>保存范围、参照、权重和筛选条件，再次使用时按最新信号日打开。不保存手选近邻和临时搜索词。条件仅保存在这台设备的当前浏览器。</p>
    <p>${[...settings().filter((x,i)=>i!==1),...conditions()].map(esc).join('　·　')}</p>
    <form class="pvSaveRule"><input type="text" placeholder="输入条件名称" maxlength="28" required aria-label="条件名称"><button class="pvPrimary">保存当前条件</button></form>
    <div id="pvMessage" role="status"></div><div id="pvSavedList"></div>`)
   const message=$('#pvMessage')
   function keepRule(rows){
    try{localStorage.setItem(ruleBook,JSON.stringify(rows));rules=rows;show();return true}catch{message.textContent='无法写入本地存储，请检查浏览器权限。';return false}
   }
   function show(){
    $('#pvSavedList').innerHTML=rules.length?rules.map(({name},j)=>`<div class="pvEnd"><button class="flat" data-use-rule="${j}">${esc(name)}</button><button class="flat" data-del-rule="${j}">删除</button></div>`).join(''):'<p>还没有保存的筛选。</p>'
    on('[data-use-rule]',a=>{const v=rules[+a.dataset.useRule].value;el.close();if(v===location.hash)route();else location.hash=v})
    on('[data-del-rule]',a=>{if(keepRule(rules.filter((r,i)=>i!==+a.dataset.delRule)))message.textContent='已删除该条件'})
   }
   show()
   $('.pvSaveRule').onsubmit=e=>{e.preventDefault()
    const i=$('.pvSaveRule input'),name=i.value.trim()
    if(!name||rules.some(r=>r.name===name)){message.textContent='请输入未使用的名称';return}
    if(keepRule([{name,value:url({q:null,date:null,view:'list'})},...rules])){message.textContent='已保存';i.value=''}
   }
  }
  function stability(observations){
   const n=observations.length
   if(n<6)return '不足 6 个有效月份，暂不估计重抽区间。'
   if(n!==observations.at(-1).ix-observations[0].ix+1)return '有效月份不连续，暂不估计连续月份的重抽区间。'
   const a=observations.map(z=>z.vs),peak=Math.max(...a),t=observations[a.indexOf(peak)].next
   let seed=89651
   const out=[]
   for(let step=0;step<10000;step++){
    let s=0
    for(let j=0;j<n;j+=3){
     seed=(Math.imul(1664525,seed)+1013904223)>>>0
     const i=Math.floor(n*seed/4294967296)
     for(let k=0;k<3&&k+j<n;k++)s+=a[(i+k)%n]
    }
    out.push(s/n)
   }
   out.sort((x,y)=>x-y)
   return '剔除最有利的 '+t.slice(0,7)+' 后，对行业月均 '+pretty((sum(a)-peak)/(n-1),' bp')+'。以连续 3 个月为一块循环重抽 10,000 次，月均值的 95% 区间为 '+pretty(out[250],'')+' 至 '+pretty(out[9749],' bp')+'。'
  }

  function filters(){
   const pairs=base.sec.map((v,i)=>[String(i),v]).filter(([i,v])=>v&&Object.values(src).some(x=>x.sec.includes(+i))).sort((a,b)=>a[1].localeCompare(b[1]))
   return `<div class="pvFilters">${sel('pvState','条件',gg.map(k=>[k,states[k]]),s.state)}${sel('pvSec','行业',[['','全部行业'],...pairs],s.sec)}
   ${sel('pvReason','归因',reasons,s.reason)}${sel('pvMin','综合分',Array.from({length:21},(_,i)=>[i*5,i?'≥ '+i*5:'不限']),s.min)}
   ${filtered()?'<button class="flat" id="pvClear">清空条件</button>':''}<button id="pvLimits" class="flat">自定义门槛${limits().length?' ('+limits().length+')':''}</button><div id="pvExtra"></div></div>${limits().length?'<div class="pvTags">'+limits().join('　·　')+'</div>':''}`
  }
  function bindFilters(){
   $('#pvLimits').onclick=editRules
   for(const [k,v] of [['pvState','state'],['pvReason','reason'],['pvSec','sec'],['pvMin','min']])$('#'+k).onchange=e=>{s[v]=v==='min'?+e.target.value:e.target.value;pg=0;sync();paint()}
   if($('#pvClear'))$('#pvClear').onclick=()=>{Object.assign(s,{min:0,sec:'',state:'any',reason:'any',lag:'',cheap:'',gap:''});pg=0;sync();paint()}
  }
  function pager(list,draw){
   const count=Math.max(1,Math.ceil(list.length/16));pg=Math.min(pg,count-1)
   $('#pvPages').innerHTML=`<span>${list.length.toLocaleString()} 家</span>${count>1?`<button id="pvPrev" ${pg?'':'disabled'}>上一页</button><select aria-label="分页" id="pvPage">${opts(Array.from({length:count},(_,j)=>[j,(j+1)+' / '+count]),pg)}</select><button id="pvNext" ${pg<count-1?'':'disabled'}>下一页</button>`:''}`
   if(count>1){$('#pvPage').onchange=e=>{pg=+e.target.value;draw()};$('#pvNext').onclick=()=>{pg++;draw()};$('#pvPrev').onclick=()=>{pg--;draw()}}
   return list.slice(pg*16,pg*16+16)
  }
  const bindOpen=()=>on('[data-firmcode]',b=>open(b.dataset.firmcode))
  function screen(){
   const frame=F(s.date)
   body.innerHTML=filters()+`<div class="pvStatus"><span id="pvCoverage"></span><div id="pvPages"></div></div><div id="pvRows"></div><p class="pvFoot">价格差为本股减参照涨幅，单位为百分点。估值差为控制基本面后的相对市净率。两项均负表示落后且折价。点击公司查看每家参照。</p>`
   bindFilters()
   $('#pvExtra').innerHTML=`<label><input type="checkbox" id="pvFav" ${fav?'checked':''}>只看自选</label><input id="pvSearch" type="search" aria-label="在结果中查找" value="${esc(needle)}" placeholder="在结果中查找">`
   const cols=[['id','公司'],['sec','行业'],['count','参照数'],['x','价格差 (pp)'],['v','估值差'],['normal','一年常态'],['delta','较常态'],['score','综合分'],['k','状态'],['driver','价差来源']]
   const rows=frame.rows.filter(z=>selected(s.date,z,frame)).map(z=>{
    const a=frame.normal(z);return {...z,score:M.score(z,s.w),normal:a,delta:a==null?null:z.v-a,k:cls(z),driver:D.split(z).label}
   })
   function draw(){
    const watch=new Set(getList('favorites'))
    const list=rows.filter(z=>(!fav||watch.has(stocks[z.id][0]))&&normal(stocks[z.id].join(' ')).includes(normal(needle)))
    list.sort((a,b)=>{let x=a[order],y=b[order];if(x==null||y==null)return (x==null)-(y==null)
     return (desc?-1:1)*(x>y?1:x<y?-1:0)||a.id-b.id})
    $('#pvCoverage').innerHTML=`${s.date}　可评分 ${frame.rows.length.toLocaleString()} / ${frame.members.size.toLocaleString()}　<button class="flat" id="pvLacks">未评分 ${frame.issues.size}</button>`
    if(s.reason==='any'&&s.g!=='ind'&&list.length){
     const flips=list.filter(z=>D.sensitivity(z,frame)?.flip).length
     if(flips){
      $('#pvCoverage').insertAdjacentHTML('beforeend',`　<button class="flat" id="pvFlips">剔除一家后价差反向 ${flips.toLocaleString()} 家</button>`)
      $('#pvFlips').onclick=()=>{s.reason='flip';pg=0;sync();paint()}
     }
    }
    $('#pvLacks').onclick=()=>modal('未评分的公司',table(['公司','原因'],[...frame.issues].map(([i,x])=>`<tr><td>${label(i)} ${code(i)}</td><td>${x}</td></tr>`).join('')))
    const part=pager(list,draw)
    bookStates.set(kbook,{pg,order,desc,needle,fav,url:url({q:null})})
    $('#pvRows').innerHTML=list.length?table(cols.map(([k,v])=>`<button data-pvsort="${k}">${v} ${order===k?desc?'↓':'↑':''}</button>`),part.map(z=>`<tr data-jumpcode="${code(z.id)}"><td>${rowLink(code(z.id),label(z.id))}</td><td>${sector(z.sec)}</td><td>${z.count}</td><td>${color(z.x)}</td><td>${color(z.v,'%')}</td><td>${pretty(z.normal)}</td><td>${pretty(z.delta,' pp')}</td><td><b>${num(z.score,1)}</b></td><td>${z.k}</td><td>${z.driver}</td></tr>`).join('')):'<p class="pvEmpty">没有符合条件的股票。可降低分数要求或放宽筛选。</p>'
    on('[data-pvsort]',b=>{const k=b.dataset.pvsort;desc=k===order?!desc:!['id','x','v','delta'].includes(k);order=k;pg=0;draw()})
    on('[data-jumpcode]',b=>open(b.dataset.jumpcode))
    save.disabled=!list.length
    save.onclick=()=>download(pool+'-'+s.date,[['范围','日期','参照','数量','权重','筛选','行业限制','分数限制','代码','简称','行业','实际家数','价格差_pp','估值差_pct','过去一年常态_pct','较常态_pp','综合分','状态',...explainColumns],...list.map(z=>[...settings(),...conditions(),...stocks[z.id],base.sec[z.sec],z.count,z.x,z.v,z.normal,z.delta,z.score,z.k,...explainRow(s.date,z,frame)])])
   }
   $('#pvSearch').oninput=e=>{needle=e.target.value;pg=0;draw()}
   $('#pvFav').onchange=e=>{fav=e.target.checked;pg=0;draw()};draw()
  }
  function chart(box,times,lines,unit,select,cur){
   const el=$('#'+box),W=780,H=236,p=times.length<8?106:58,right=times.length<8?106:24,dx=times.length===1?96:(W-p-right)/Math.max(1,times.length-1)
   const a=lines.flatMap(l=>l[2]).filter(Number.isFinite)
   if(!a.length){el.innerHTML='<p class="pvEmpty">该条件下暂无有效观测。</p>';return}
   const hi=Math.max(0,...a),lo=Math.min(0,...a)
   const raw=(hi-lo||1)/4,m=10**Math.floor(Math.log10(raw)),step=m*[1,2,2.5,5,10].find(n=>n>=raw/m)
   const top=Math.ceil(hi/step)*step||(!lo?step:0),btm=Math.floor(lo/step)*step
   const X=i=>times.length===1?W/2:p+i*dx,Y=v=>16+(top-v)*186/(top-btm)
   let grid='',plot=''
   for(let y=btm;y<=top+1e-10;y+=step)grid+=`<path d="M${p} ${Y(y)}H${W-16}" stroke="${Math.abs(y)<1e-10?'#93aac1':'#e1e9ef'}" /><text x="${p-9}" y="${Y(y)+4}" text-anchor="end">${+y.toFixed(3)}</text>`
   lines.forEach(([title,color,vs,type])=>{
    let path='',points=''
    vs.forEach((n,i)=>{
     if(n==null)return
     if(type==='bars'){points+=`<rect x="${X(i)-Math.min(dx,70)*.27}" width="${Math.min(dx,70)*.54}" y="${Math.min(Y(0),Y(n))}" height="${Math.abs(Y(0)-Y(n))}" fill="${n>=0?'#c9544f':'#13867b'}" />`;return}
     path+=(vs[i-1]==null?'M':'L')+X(i)+' '+Y(n)
     points+=`<circle cx="${X(i)}" cy="${Y(n)}" r="${times[i]===cur?4.6:2.6}" fill="${color}" stroke="white" />`
    })
    plot+=`<path d="${path}" fill="none" stroke="${color}" stroke-width="2.1" stroke-linejoin="round"/>${points}`
   })
   const at=times.indexOf(cur)
   el.innerHTML=`<div class="pvLegend">${lines.map(([name,c])=>`<span style="--c:${c}">${esc(name)}</span>`).join('')}<small>单位　${unit}</small></div>
   <div class="pvPlot"><svg viewBox="0 0 780 236" tabindex="0" aria-label="${lines[0][0]}趋势，方向键逐月查看">${grid}${at>=0?`<path d="M${X(at)} 10V205" stroke="#829fbb" stroke-dasharray="4 4"/>`:''}${plot}
   ${times.map((t,i)=>`${(i%4===0&&i<times.length-2)||i===times.length-1?`<text x="${X(i)}" y="226" text-anchor="${i===times.length-1?'end':'middle'}">${t.slice(0,7).replace('-','.')}</text>`:''}<rect x="${Math.max(0,X(i)-dx/2)}" width="${Math.min(W,X(i)+dx/2)-Math.max(0,X(i)-dx/2)}" y="3" height="205" data-monthidx="${i}" fill="transparent"/>`).join('')}</svg></div>
   <div class="pvHover"></div>`
   const read=i=>el.querySelector('.pvHover').textContent=times[i]+'　'+lines.map(([k,c,v])=>k+' '+pretty(v[i],unit)).join('　')
   read(at>=0?at:times.length-1)
   el.querySelectorAll('rect[data-monthidx]').forEach((r,i)=>{r.onpointerenter=()=>read(i);r.onclick=()=>select(times[i])})
   const svg=el.querySelector('svg');svg.onpointerleave=()=>read(at>=0?at:times.length-1)
   svg.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
    e.preventDefault();select(times[e.key==='Home'?0:e.key==='End'?times.length-1:Math.max(0,Math.min(times.length-1,at+(e.key==='ArrowLeft'?-1:1)))])
    $('#'+box+' svg')?.focus({preventScroll:true})}
  }
  function pickMonth(t){s.date=t;$('#pvDate').value=t;showOutcome=false;sync();paint()}
  function scoreText(){const z=F(s.date).adjust(target,personal());return z?num(M.score(z,s.w),1)+' 分':'—'}
  function editor(f,list){
   let draft=[...list]
   const el=modal('自选可比公司',`<p>可以选 1 至 20 家。手选名单只对本公司生效，回看历史时固定这些公司。名单不足五家时需全部有效，否则至少五家。</p>
   <input id="pvAdd" aria-label="查找新参照" type="search" placeholder="输入股票名称或代码添加"><div id="pvMatches"></div>
   <div class="row"><h3 id="pvHowMany"></h3><button class="flat" id="pvClearPeers">清空</button></div><div id="pvBag"></div>
   <p class="pvFoot">按当前选择回看可能产生事后偏差。自选名单仅保留在本次打开的平台中，不参与全池检验或组合配置。</p>
   <div class="pvEnd"><button id="pvDefault">恢复模型名单</button><button class="primary" id="pvApply">应用名单</button></div>`)
   function show(){
    $('#pvHowMany').textContent='已选 '+draft.length+' 家'
    $('#pvBag').innerHTML=draft.map(k=>`<button data-rm="${k}" title="移除">${label(k)}　×</button>`).join('')
    on('[data-rm]',a=>{draft=draft.filter(i=>i!==+a.dataset.rm);show()})
    $('#pvApply').disabled=!draft.length
    const t=normal($('#pvAdd').value)
    const hits=t?stocks.map(([c,n],i)=>i).filter(i=>i!==target&&!draft.includes(i)&&normal(stocks[i].join(' ')).includes(t)).slice(0,8):[]
    $('#pvMatches').innerHTML=t?(hits.map(k=>`<button data-add="${k}" ${draft.length>=20||!f.relative(f.by.get(target),k)?'disabled':''}>${label(k)} ${code(k)}　${f.relative(f.by.get(target),k)?'＋':'当期不可比'}</button>`).join('')||'没有可添加的公司'):''
    on('[data-add]',a=>{draft.push(+a.dataset.add);$('#pvAdd').value='';show();$('#pvAdd').focus()})
   }
   $('#pvAdd').oninput=show;$('#pvClearPeers').onclick=()=>{draft=[];show()}
   $('#pvApply').onclick=()=>{custom.set(namekey(),draft);el.close();showOutcome=false;paint()}
   $('#pvDefault').onclick=()=>{custom.delete(namekey());el.close();paint()};show();$('#pvAdd').focus()
  }
  const stateNames={short:'可比样本不足',unstable:'留存少，联动减弱',aligned:'留存多，联动未减',mixed:'两项未同向'}
  const explainColumns=['价格差来源','本股减行业_pp','行业减参照_pp','逐一剔除最低_pp','逐一剔除最高_pp','最敏感公司','方向改变','原始相对市净率_pct','近邻留存','期初名单家数','联动样本','期初相关','当月相关','关系观察','报告期','本股可见日','同报告期家数','营收增速差_pp','归母增速差_pp','现金回报差_pp']
  function explainRow(t,z,f){
   const a=D.split(z),k=D.link(t,z),p=D.financial(t,z,f),r=D.sensitivity(z,f)
   return [a.label,a.self,a.peers,r?.lo,r?.hi,r?code(r.who):null,r?+r.flip:null,p.raw,k?.retain,k?.a.length,k?.nPair,k?.x,k?.y,k?stateNames[k.state]:'',p.period,p.known,p.matched,...p.diff.map(e=>e.delta)]
  }
  function why(z,f,vals){
   const a=D.split(z),k=D.link(s.date,z),p=D.financial(s.date,z,f),r=D.sensitivity(z,f),at=dates.indexOf(s.date)
   const i=s.g==='ind'&&!z.manual
   const scale=Math.max(.001,Math.abs(a.self),Math.abs(a.peers),Math.abs(z.x))
   const line=(title,x)=>`<div class="ppBar"><span>${title}</span><div><b style="width:${49*Math.abs(x)/scale}%;${x<0?'right:50%;background:#28837b':'left:50%'}"></b></div><strong>${pretty(x,' pp')}</strong></div>`
   const prior=at>0&&vals[at-1]?D.link(dates[at-1],vals[at-1]):null
   const names=l=>l.length?l.map(j=>rowLink(code(j),label(j))).join('　'):'无'
   const info=k?`<div class="ppHead"><h3>近邻还同步吗</h3><span>${stateNames[k.state]}${k.state==='unstable'&&prior?.state==='unstable'?'　连续两个月':''}</span></div>
   <div class="ppLine"><span>期末留在前 ${s.n} 名</span><b>${k.retain} / ${k.a.length} 家</b><span>原近邻相关中位数</span><b>${k.x==null?'样本不足':num(k.x,3)+' → '+num(k.y,3)}</b></div>
   <details><summary>查看名单变化和计算口径</summary><div>调出　${names(k.left)}</div><div>调入　${names(k.added)}</div>
   名单按期初、期末分别排名，至少一半留在前列记为留存多。相关只跟踪期初有效近邻，逐日扣除市场涨跌后，比较期初前 60 个交易日和当月。两段至少各有 40 天、10 天，共 ${k.nPair} 家两段可比，少于 5 家不判断。短期相关波动和名单变动不能直接证明主业变化。</details>`:''
   const diag=p.diff.map(d=>d.delta==null?'—':pretty(d.delta,' pp'))
   const note=p.diff.slice(0,2).some(d=>d.delta===null)?'增速证据不足':p.diff[0].delta<0&&p.diff[1].delta<0?'两项增速均落后':p.diff[0].delta>0&&p.diff[1].delta>0?'两项增速均领先':'两项增速表现不一'
   const prev=vals.slice(0,at).filter(v=>v&&v.rel!=null&&M.cat(v.x,v.v)===M.cat(z.x,z.v))
   const hist=!prev.length?'此前没有同状态的完整月份。':`此前同为「${cls(z)}」共 ${prev.length} 个月，次月有 ${prev.filter(v=>v.rel>0).length} 个月跑赢参照，平均 ${pretty(M.mean(prev.map(v=>v.rel)),' bp')}。${prev.length<6?'样本很少。':''}`
   return `<div id="pvWhy"><div class="ppHead"><h3>${i?'相对行业':a.label}</h3><span>${stamp()} → ${s.date}　·　百分点</span></div>
    ${line('本股 − 行业',a.self)}${i?'':line('行业 − 参照',a.peers)+line('合计价差',z.x)}
    <p class="pvFoot">${r?`逐家剔除后，价差在 ${pretty(r.lo,'')} 至 ${pretty(r.hi,' pp')} 之间。影响最大的是 ${label(r.who)}，剔除后 ${pretty(z.x+r.best,' pp')}。${z.count<=20?` <button class="flat" id="pvOmit" data-id="${r.who}">暂时移除${label(r.who)}</button> `:''}${r.flip?'<b>部分剔除会改变方向。</b>':''}`:'只有一家参照，无法检验单家公司对结果的影响。'}</p>
    ${info}
    <div class="ppHead"><h3>估值与经营</h3><span>${note}</span></div>
    <div class="ppLine"><span>期初市净率差</span><b>${pretty(p.raw)}</b><span>控制基本面后</span><b>${pretty(z.v)}</b></div>
    ${p.period?`<p class="ppDate">报告期 ${p.period}　·　${p.known} 可见　·　${p.newer?'本月可见的新报告':'沿用旧报告'}　·　同报告期 ${p.matched} 家</p>`:'<p class="ppDate">截至信号日，没有可用的经营报告。</p>'}
    ${p.period?`<div class="ppMetrics">${['营收同比差','归母净利同比差','经营现金回报差'].map((name,j)=>`<span>${name}<b>${diag[j]}</b></span>`).join('')}</div>`:''}
    <details><summary>经营差异如何解读</summary>期初比较相对市净率和控制行业、盈利、增速、规模与波动后的估值差。经营指标独立使用截至信号日可见的最近一期报告，减去同报告期参照中位数。经营现金回报取每股经营现金流净额除以每股净资产。三项分别有 ${p.diff.map(d=>d.count).join('、')} 家可比。少于三家或本股缺失留空。利润增速受低基数影响，经营差异无法证明股价变化的原因。金融公司的现金流需结合其业务性质解读。</details>
    <p class="pvFoot ppHist">${hist}${z.manual?'手选名单固定回看，未扣费，存在事后选择偏差。':'每月按当时期初名单比较，未扣费。'}</p></div>`
  }
  function stockView(){
   const f=F(s.date),orig=f.by.get(target),chosen=personal(),z=f.adjust(target,chosen)
   const tools=`<div class="pvLinks">${ids<0?'':`<a href="#network?q=${q}">关系图谱 ↗</a><a href="${stockUrl('recognition',q)}">市场认知 ↗</a>`}${chosen?'<button class="flat" id="pvResume">恢复模型名单</button>':''}</div>`
   const status=chosen?'手选 '+chosen.length+' 家':graphs[s.g]+(s.g==='ind'?'':'前 '+s.n+' 家')
   const vals=dates.map(t=>{const at=F(t),e=at.adjust(target,chosen);if(e)at.normal(e);return e})
   function linkBack(){
    if($('#pvResume'))$('#pvResume').onclick=()=>{custom.delete(namekey());showOutcome=false;paint()}
   }
   if(!z){
    const usable=dates.filter((t,k)=>vals[k])
    body.innerHTML=`<div class="pvStatus"><b>${status}</b>${tools}</div><div class="pvMissing"><h2>${!f.members.has(target)?'本月不在所选范围内':f.issues.get(target)||'自选参照在本月数据不足'}</h2>
    <p>${usable.length?'有 '+usable.length+' 个信号月可以对照。':'可以更换公司、范围或参照方式。'}</p>
    ${usable.length?`<button id="pvValid">最近可用月　${usable.at(-1)}</button>`:''}
    ${all?'':`<button id="pvAll">切到沪深全市场</button>`}</div>`
    if($('#pvValid'))$('#pvValid').onclick=()=>pickMonth(usable.at(-1))
    if($('#pvAll'))$('#pvAll').onclick=()=>change({pool:'all',g:'learn'})
    save.disabled=true;linkBack();return
   }
   f.normal(z)
   const peers=chosen||((z.neighbors||f.group(z.j)).map(j=>f.ids[j]))
   const delta=z.normal==null?null:z.v-z.normal
   const manual=!!chosen
   const k=cls(z),agree=cls({x:z.indX,v:z.indV})
   const head=manual?'手选参照':graphs[s.g]
   const mode=chartMode==='valuation'
   const fact=(title,x,small)=>`<div><span>${title}</span><strong>${x}</strong><small>${small}</small></div>`
   const details=peers.map(i=>[i,f.relative(z,i)])
   const compare=(title,x,v)=>`<tr><td>${title}</td><td>${color(x)}</td><td>${color(v,'%')}</td><td>${states[M.cat(x,v)]}</td></tr>`
   body.innerHTML=`<div class="pvStatus"><b>${sector(z.sec)}　/　${status}　·　${z.count} 家有效</b>${tools}</div>
    <div class="pvSplit"><div class="pvLeft">
    <div class="pvFacts">${fact('本月价格差',color(z.x,' pp'),'落后分位 '+num(z.p,1))}${fact('期初估值差',color(z.v,'%'),'折价分位 '+num(z.b,1))}${fact('过去一年常态',pretty(z.normal),'本期差 '+pretty(delta,' pp'))}${fact('综合分','<span id="pvCombined">'+scoreText()+'</span>',k)}</div>
    <div class="pvStatus"><h2>${chartMode==='proof'?'本期对照':mode?'相对估值走势':'相对涨跌走势'}</h2>${chips([['proof','偏离归因'],['valuation','估值差'],['price','价格差']],chartMode,'pvtrend')}</div>
    ${chartMode==='proof'?why(z,f,vals):`<div id="pvChart"></div>
    <div class="pvFoot">点击月份切换信号日。${manual?'当前自选名单固定回看，存在事后选择偏差。':'每个月使用各自期初冻结的参照。'}${mode?'估值点对应信号日前一个月末，低于零为折价。':'价格差为本股减参照，低于零为落后。'} 缺数月份不连线。</div>
    <div class="pvStatus"><h2>换个参照看　<small>${stamp()} → ${s.date}</small></h2></div>
    ${table(['参照方式','价格差 (pp)','估值差','状态'],compare(head,z.x,z.v)+(manual&&s.g!=='ind'?compare(graphs[s.g],orig.x,orig.v):'')+(s.g==='ind'&&!manual?'':compare('同行业',z.indX,z.indV)))}
    <p class="pvFoot">${(s.g!=='ind'||manual)?(k===agree?'和同行业判断一致。':'与行业组判断不同，建议核查主业与资产风险。'):''}价格和估值都偏低也可能源于经营预期变化。${manual?'评分基于原参照下的全池分位作插值。':''}</p>
    `}<div id="pvReveal"></div></div>
    <aside><div class="pvStatus"><h2>可比公司 <small>${z.count}</small></h2><button id="pvEdit">调整名单</button></div>
    <p class="pvFoot">以下为各参照减去${label(target)}。点击公司看其定价，点“双股”复盘走势。</p>
    ${table(['公司','价格差 (pp)','估值差',''],details.map(([i,a])=>`<tr><td>${rowLink(code(i),label(i))}</td><td>${a?color(a.x):'—'}</td><td>${a?color(a.v,'%'):'—'}</td><td>${ids>=0&&idx(code(i))>=0?`<a href="#history?q=${q}&peer=${code(i)}">双股</a>`:''}</td></tr>`).join(''))}
    <p class="pvFoot">${s.g==='ind'&&!manual?'行业按估值残差升序排列，编辑时取前 10 家起步。':'估值差按比率比较，互换公司后百分数不对称。'} pp 为百分点。</p></aside></div>`
   linkBack();bindOpen()
   if($('#pvOmit'))$('#pvOmit').onclick=e=>{
    const reduced=D.values(f,z).filter(j=>j!==+e.currentTarget.dataset.id)
    if(!reduced.length)return
    custom.set(namekey(),reduced);showOutcome=false;stockView()
   }
   $('#pvEdit').onclick=()=>editor(f,peers.length>20?peers.slice(0,10):peers)
   function reveal(){
    $('#pvReveal').innerHTML=!src[s.date].y?'下月尚未完整，未计入历史检验。':z.rel==null?'缺少可比的下一月表现。':`<button class="flat" id="pvOutcome">${showOutcome?'收起':'查看次月相对表现'}</button>${showOutcome?`　截至 ${dates[dates.indexOf(s.date)+1]}　相对参照 ${color(z.rel,' bp')}　相对行业 ${color(z.vs,' bp')}（未扣费）`:''}`
    if($('#pvOutcome'))$('#pvOutcome').onclick=()=>{showOutcome=!showOutcome;reveal()}
   }
   reveal();on('[data-pvtrend]',a=>{chartMode=a.dataset.pvtrend;stockView()})
   if(chartMode!=='proof')chart('pvChart',dates,mode?[[head,'#175dba',vals.map(z=>z?.v)],['过去一年常态','#c58837',vals.map(z=>z?.normal)]]:[[head,'#175dba',vals.map(z=>z?.x)],...(s.g==='ind'&&!manual?[]:[['行业','#9bafc3',vals.map(z=>z?.indX)]])],mode?'%':' pp',pickMonth,s.date)
   save.onclick=()=>download(q,[['代码','简称','范围','信号日','参照','价格权重','有效家数','价格差_pp','估值差_pct','常态_pct','综合分','行业价格差_pp','行业估值差_pct','下月对参照_bp','下月对行业_bp','参照名单',...explainColumns],...vals.map((v,i)=>[...stocks[target],pools[pool],dates[i],status,s.w,...(v?[v.count,v.x,v.v,v.normal,M.score(v,s.w),v.indX,v.indV,v.rel,v.vs,(chosen||(v.neighbors||F(dates[i]).group(v.j)).map(j=>src[dates[i]].id[j])).map(code).join(' '),...explainRow(dates[i],v,F(dates[i]))]:Array(10+explainColumns.length).fill(''))])])
  }
  function trialView(){
   body.innerHTML=filters()+`<div id="pvTrial"></div>`;bindFilters()
   const endAt=dates.indexOf(s.date)
   const samples=dates.slice(0,endAt).filter(t=>src[t].y)
   const list=samples.map((t,ix)=>{
    const f=F(t),l=f.rows.filter(z=>selected(t,z,f)),a=l.filter(z=>z.rel!=null)
    return {t,ix,next:dates[dates.indexOf(t)+1],l:l.length,n:a.length,vs:M.mean(a.map(z=>z.vs)),rel:M.mean(a.map(z=>z.rel)),win:100*(M.mean(a.map(z=>+(z.vs>0)))??0),median:M.med(a.map(z=>z.vs))}
   })
   const ok=list.filter(v=>v.n)
   if(!ok.length){save.disabled=true;$('#pvTrial').innerHTML='<p class="pvEmpty">截至所选日期没有可检验的完整月份。请放宽条件或选择更晚的信号日。</p>';return}
   const avg=k=>M.mean(ok.map(v=>v[k])),wins=ok.filter(v=>v.vs>0).length
   const fact=(k,x,y)=>`<div><span>${k}</span><strong>${x}</strong><small>${y}</small></div>`
   $('#pvTrial').innerHTML=`<div class="pvStatus"><b>${samples[0]} 至 ${s.date}　·　逐月重选</b><small>下月开盘至月末　/　未扣交易费用</small></div>
    <div class="pvFacts">${fact('有效样本',sum(ok.map(v=>v.n)).toLocaleString(),'公司月，覆盖 '+ok.length+' / '+samples.length+' 个月')}${fact('次月对行业',color(avg('vs'),' bp'),'逐月等权平均')}${fact('次月对参照',color(avg('rel'),' bp'),'当期名单固定')}${fact('跑赢行业月份',wins+' / '+ok.length,'个股平均胜率 '+num(avg('win'),1)+'%')}</div>
    <div class="pvSplit"><div class="pvLeft"><div class="pvStatus"><h2>各月相对行业表现</h2><small>按收益月显示</small></div><div id="pvBars"></div>
    <p id="pvConfidence">${stability(ok)}</p>
    <p class="pvFoot">截至所选日，只用后续月份已完整的观察。每月将入选公司相对各自行业的收益等权平均，缺失不计。100 bp 为 1 个百分点。点击柱形回看当时选中了谁。</p>
    <p class="pvFoot">这里只验证筛选条件，不模拟成交。综合分门槛为「不限」时，调权只影响排序。个股手选、自选名单和关键词不参与。反复调整参数会增加过拟合风险。</p>
    <button id="pvTrialList">查看本期筛选</button></div>
    <aside>${table(['信号日','有效 / 入选','对行业 bp','对参照 bp'],[...list].reverse().map(r=>`<tr><td><button class="flat" data-screen="${r.t}">${r.t}</button></td><td>${r.n} / ${r.l}</td><td>${color(r.vs)}</td><td>${color(r.rel)}</td></tr>`).join(''))}</aside></div>`
   on('[data-screen]',a=>change({date:a.dataset.screen,view:'list'}))
   $('#pvTrialList').onclick=()=>change({view:'list'})
   chart('pvBars',list.map(z=>z.next),[['对行业','#356994',list.map(z=>z.vs),'bars']],' bp',d=>change({date:list.find(z=>z.next===d).t,view:'list'}),ok.at(-1).next)
   save.onclick=()=>download(pool+'-条件检验',[['范围','检验截至','参照','数量','权重','条件','行业','分数','信号日','截至','入选','可观察','相对行业_bp','行业中位差_bp','相对参照_bp','行业胜率_pct'],...list.map(z=>[...settings(),...conditions(),z.t,z.next,z.l,z.n,z.vs,z.median,z.rel,z.n?z.win:null])])
  }
  function weights(){
   const f=F(s.date),a=M.allocation(f,s,s.portion,s.tilt,false,z=>selected(s.date,z,f)),b=M.allocation(f,s,s.portion,s.tilt,true)
   const list=a.map((x,i)=>({...x,other:b[i].weight,diff:x.weight-b[i].weight})).sort((x,y)=>Math.abs(y.diff)-Math.abs(x.diff))
   const key=(s.w===50?'B':s.w===100?'P':s.w===0?'V':'?')+'_'+s.g
   const ds=cash[pool],d=ds.dates.indexOf(s.date)
   const exact=!filtered()&&(s.n===10||s.g==='ind')&&s.portion===20&&s.tilt===50&&ds[key]&&d>0
   const compareKey=key[0]+'_ind'
   body.innerHTML=`<div class="pvFilters">${sel('pvPortion','相对定价权重',[0,10,20,30,40,50,75,100].map(x=>[x,x+'%']),s.portion)}
    ${sel('pvTilt','偏离上限',[25,50,75].map(x=>[x,x+'%']),s.tilt)}
    <div id="pvExtra"><a href="#allocation?key=${pool}&basis=equal&power=0">指数增强 · 原方案 ↗</a></div></div>
    <div class="pvStatus"><h2>${pools[pool]}　目标权重</h2><b>相对信号中性，单边调整 ${pct(sum(list.map(r=>Math.abs(r.diff)))/2)}</b></div>
    <p class="pvFoot">${s.date} 成分等权起步，低波、动量、价值、盈利平分剩余预算。保持行业权重，不做二次关系调仓。${list.filter(x=>x.active).length} 家启用评分，其余取中性 50 分。手选近邻、搜索和自选不参与。</p>${filtered()?`<div class="pvTags">已启用　${conditions().map(esc).join('　')}　<button class="flat" data-pr-edit>修改筛选</button></div>`:''}
    <div class="pvSplit"><div class="pvLeft"><div class="pvStatus"><input id="pvWeightSearch" type="search" aria-label="查找成分" placeholder="查找成分股"><div id="pvPages"></div></div><div id="pvTarget"></div></div>
    <aside><h2>扣费历史对照</h2><div id="pvNet" aria-live="polite"></div>
     <p class="pvFoot">目标清单为收盘试算，未按整手取整。行业对照保留相同的入选名单，只替换评分。若筛选已使用网络，两者之差仅反映评分的影响。对母指数的收益差还包括等权和其他因子的影响。指数增强页使用其原有近邻因子，试算不会覆盖原组合。</p>
     <details><summary>查看成交假设</summary><p class="pvFoot">1 亿元，逐月按信号日重选，月中调样时沿用上月评分，新增成分取中性。次日开盘起，整手、风险警示、涨跌停、上日成交额 1% 等约束。单边佣金 1 bp，最低 5 元，过户 0.1 bp，滑点 5 bp，卖出印花税 5 bp。期末收盘估值。已反复研究的历史不属于独立盲测。</p></details></aside></div>`
   for(const [key,name] of [['pvPortion','portion'],['pvTilt','tilt']])$('#'+key).onchange=e=>{s[name]=+e.target.value;sync();pg=0;paint()}
   function draw(){
    const t=normal($('#pvWeightSearch').value),part=pager(list.filter(z=>normal(stocks[z.id].join(' ')).includes(t)),draw)
    $('#pvTarget').innerHTML=part.length?table(['成分股','综合分','中性权重','试算权重','变化 bp'],part.map(z=>`<tr><td>${rowLink(code(z.id),label(z.id))}</td><td>${!z.active?'中性':num(z.signal*100,1)}</td><td>${pct(z.other,4)}</td><td>${pct(z.weight,4)}</td><td>${color(z.diff*10000)}</td></tr>`).join('')):'<p class="pvEmpty">未找到成分股。</p>';bindOpen()
   }
   on('[data-pr-edit]',()=>change({view:'list'}))
   $('#pvWeightSearch').oninput=()=>{pg=0;draw()};draw()
   const pane=$('#pvNet')
   function display(A,H,N,meta){
    const totals=[A,H,N,ds.tri].map(v=>v[d]-1)
    const months=ds.dates.slice(1,d+1).map((t,j)=>{
     const a=[A,H,N,ds.tri].map(v=>v[j+1]/v[j]-1)
     return [t,...a,(a[0]-a[1])*1e4,(a[0]-a[2])*1e4,(a[0]-a[3])*1e4,1e4*(A[d]*A[j]/A[j+1]-H[d]*H[j]/H[j+1])]
    })
    const ranked=months.slice().sort((a,b)=>a[8]-b[8]),lo=ranked[0]
    const cmp=j=>color(1e4*(totals[0]-totals[j]),' bp')
    const same=s.g==='ind'||s.portion===0
    pane.innerHTML=`<p class="pvFoot">${ds.dates[0]} 至 ${s.date}　·　${d} 个月　·　${meta?'本机重算':'预先撮合'}</p>
    <dl><dt>当前方案</dt><dd>${pct(totals[0],4)}</dd><dt>行业方案</dt><dd>${pct(totals[1],4)}</dd><dt>相对行业方案</dt><dd>${cmp(1)}</dd><dt>相对第五项中性</dt><dd>${cmp(2)}</dd><dt>相对母指数全收益</dt><dd>${cmp(3)}</dd>
    ${d>1&&!same?`<dt>跑赢行业方案</dt><dd>${months.filter(m=>m[5]>1e-7).length} / ${d} 月</dd><dt>剔除最有利月后</dt><dd>${color(lo[8],' bp')}</dd>`:''}
    ${meta?`<dt>费用占本金</dt><dd>${num(meta.cost)} bp</dd><dt>日净值最大回撤</dt><dd>${pct(meta.draw)}</dd><dt>双边换手</dt><dd>${num(meta.turn)} 倍</dd>`:''}</dl>
    ${!same&&d>1&&lo[8]<0&&totals[0]>totals[1]?`<p class="pvFoot">去掉 ${lo[0].slice(0,7)} 的收益后，累计优势转负。</p>`:''}
    <button class="flat" id="pvMonthList">查看逐月对照与导出 →</button>`
    $('#pvMonthList').onclick=()=>{
     modal('扣费后逐月收益',`<p>${[...settings(),...conditions()].map(esc).join(' · ')}。第五项 ${s.portion}%，偏离上限 ${s.tilt}%。行业方案固定相同的入选名单，仅把评分换成行业分。中性方案全部取 50 分。母指数采用全收益口径。</p>
     <div id="pvLedger">${table(['截至','当前','行业','中性','母指数','对行业 bp'],months.map(a=>`<tr><td>${a[0]}</td>${a.slice(1,5).map(x=>`<td>${pct(x)}</td>`).join('')}<td>${pretty(a[5],'')}</td></tr>`).join(''))}</div>
     <p>剔除测试同步删除两条路径同一月的收益后复合，仅用于检查单月影响。没有重跑当月订单。</p><button id="pvNetCSV">导出逐月 CSV</button>`)
     $('#pvNetCSV').onclick=()=>download(pool+'-扣费逐月-'+s.date,[['范围','检验截至','参照','数量','权重','条件','行业','分数','第五项_pct','上限_pct','月份截至','当前_pct','行业_pct','中性_pct','母指数_pct','相对行业_bp','相对中性_bp','相对母指数_bp','删除本月后累计相对行业_bp'],...months.map(a=>[...settings(),...conditions(),s.portion,s.tilt,a[0],...a.slice(1,5).map(x=>x*100),...a.slice(5,8),d>1?a[8]:null])])
    }
   }
   if(exact)display(ds[key],ds[compareKey],ds.neutral)
   else{
    pane.innerHTML=`<p class="pvFoot">${d<1?'尚无完整收益月。':'此参数没有预先撮合记录。自定义撮合需要本机研究环境。'}</p><button class="flat" id="pvLoad">恢复已撮合参数并清空条件</button>`
    $('#pvLoad').onclick=()=>change({g:s.g,n:10,w:50,min:0,sec:'',state:'any',reason:'any',lag:'',cheap:'',gap:'',portion:20,tilt:50,date:d>0?s.date:end})
   }
   save.onclick=()=>download(pool+'-目标权重-'+s.date,[['范围','日期','参照','数量','权重','第五项占比_pct','偏离上限_pct','代码','简称','行业','得分','是否缺失','是否启用','条件','中性权重_pct','目标权重_pct','变化_bp'],...list.map(z=>[...settings(),s.portion,s.tilt,...stocks[z.id],base.sec[z.sec],z.signal*100,+z.missing,+z.active,conditions().join(' / '),z.other*100,z.weight*100,z.diff*1e4])])
  }
  function paint(){save.disabled=false;({list:screen,stock:stockView,test:trialView,weights})[s.view]()}
  sync();paint()
 }
 return {page}
})()
