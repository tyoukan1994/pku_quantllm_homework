'use strict'
// Target weights are computed from a dated factor snapshot, independent of the historical paths.
const PlanMath = (() => {
 const sum=values=>values.reduce((x,y)=>x+y,0)
 const norm=a=>{const d=sum(a);if(!(d>0))throw Error('至少保留一个因子');return a.map(v=>v/d)}
 const unit=1e9
 function model(m,ratios,tilt,power,neutral=false){
   if(ratios.length!==5||ratios.some(v=>!Number.isFinite(v)||v<0||v>100)||!(tilt>=0&&tilt<=100&&power>=0&&power<=100))throw Error('调整参数超出范围')
   const w=norm(ratios),base=norm(m.base),limit=tilt/100
   const score=m.ranks.map(row=>sum(row.map((x,j)=>w[j]*((x<0||(neutral&&j===4)) ? .5 : x/1e13))))
   const by=[],g=m.groups
   base.forEach((v,i)=>{const a=by[g[i]]??={v:0,s:0,peak:1};a.v+=v;a.s+=v*score[i]})
   const diff=score.map((x,i)=>2*(x-by[g[i]].s/by[g[i]].v))
   diff.forEach((x,i)=>by[g[i]].peak=Math.max(by[g[i]].peak,Math.abs(x)))
   const rel=diff.map((x,i)=>limit*x/by[g[i]].peak)
   const raw=base.map((v,i)=>v*(1+rel[i])),target=raw.slice()
   const pressure=m.edges.map(e=>sum(e.map(([k,a])=>a/1e13*rel[k])))
   // Restore each industry's positive and negative budgets separately, including the stock caps.
   const sides=new Map()
   if(power)rel.forEach((x,i)=>{
     if(Math.abs(x)<1e-12||!m.edges[i].length)return
     const key=2*g[i]+(x>0?1:0)
     if(!sides.has(key))sides.set(key,[])
     sides.get(key).push(i)
   })
   for(const ids of sides.values()){
     if(ids.length<2)continue
     const sign=Math.sign(rel[ids[0]])
     const budget=sum(ids.map(i=>base[i]*Math.abs(rel[i])))
     const project=(i,k)=>Math.min(limit,Math.max(0,Math.abs(rel[i])-power/100*sign*pressure[i]+k))
     let lo=-3,hi=3
     for(let t=0;t<48;t++){
       const k=(lo+hi)/2
       if(sum(ids.map(i=>base[i]*project(i,k)))<budget)lo=k
       else hi=k
     }
     ids.forEach(i=>target[i]=base[i]*(1+sign*project(i,(lo+hi)/2)))
   }
   if(target.some(v=>v< -1e-10)||Math.abs(sum(target)-1)>1e-8)throw Error('权重核对失败')
   return {w,base,score,raw,target,pressure,centers:g.map(s=>by[s].s/by[s].v)}
 }
 function parse(text,codes){
   let rows=text.replace(/^\uFEFF/,'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
   if(!rows.length)throw Error('请粘贴股票代码和持仓占比。')
   if(rows.length>6000)throw Error('最多接受 6,000 行。')
   const result=new Map()
   const split=s=>s.replace(/[，,;；\t]/g,' ').trim().split(/\s+/).map(x=>x.replace(/^"(.+)"$/,'$1'))
   const head=split(rows[0]),codeCol=head.findIndex(k=>/^(股票代码|证券代码|代码|code)$/i.test(k))
   const pctCol=head.findIndex(k=>/^(当前权重|目标权重|当前占比|权重|持仓占比|weight)(?:[%％]|[（(]%[）)])?$/i.test(k))
   const hasHeader=codeCol>=0
   if(hasHeader&&pctCol<0)throw Error('表头需要包含“持仓占比”或“权重”。单位为百分数。')
   if(hasHeader)rows.shift()
   if(!rows.length)throw Error('未读取到持仓记录。')
   const pos=hasHeader?head.findIndex(k=>k.startsWith('目标权重')):-1
   rows.forEach((s,i)=>{
     const cols=split(s),n=i+(hasHeader?2:1)
     if(!hasHeader&&cols.length!==2)throw Error('第 '+n+' 行需要两列，分别为股票代码和占比。')
     const raw=(cols[hasHeader?codeCol:0]||'').replace(/^'/,'').toUpperCase()
     const code=raw.split('.')[0],v=(cols[pos>=0?pos:hasHeader?pctCol:1]||'').replace(/[%％]$/,'')
     if(!/^\d{6}(?:\.(?:SH|SZ))?$/.test(raw)||!codes.has(code)||raw.includes('.')&&codes.get(code)!==raw)throw Error('第 '+n+' 行代码不在股票池，请核对代码和交易所。')
     if(result.has(code))throw Error('第 '+n+' 行代码重复，请先合并同一股票。')
     if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(v)||!Number.isFinite(+v)||+v>100)throw Error('第 '+n+' 行权重应在 0 至 100 之间。')
     result.set(code,+v/100)
   })
   const total=sum([...result.values()])
   if(total>1+1e-7)throw Error('持仓合计超过 100%，请检查占比。')
   if(total>1)result.forEach((v,k)=>result.set(k,v/total))
   return result
 }
 // Distribute rounding remainders so the displayed amounts reconcile to a whole number of yuan.
 function money(a,capital){
   const y=a.map(v=>Math.floor(v*capital))
   const remainder=Math.round(sum(a)*capital)-sum(y)
   const order=a.map((v,i)=>[i,v*capital-y[i]]).sort((x,z)=>z[1]-x[1])
   for(let i=0;i<remainder;i++)y[order[i][0]]++
   return y
 }
 function result(r,ref,dates){
   const [series,dd,cost,turn,count,risks]=r
   const nav=series.map(x=>x/unit)
   return {nav,total:nav.at(-1),dd,cost,turn,count,te:risks[ref][0],ir:risks[ref][1],
    monthly:dates.slice(1).map((d,i)=>(1+nav[i+1])/(1+nav[i])-1)}
 }
 return {model,parse,sum,norm,money,result}
})()
if(typeof module!=='undefined')module.exports=PlanMath

// These parameters can be shared. Pasted positions never enter the URL or persistent storage.
const PlanDesk=(()=>{
 const {sum,model,result,money,parse}=PlanMath
 const factors=['低波动','中期动量','价值','盈利能力','近邻相对强弱']
 const names=['均衡配置','低波优先','动量优先','价值与盈利','近邻优先','近邻信号中性']
 const units=[['1','1 亿元'],['10','10 亿元']]
 const basisNames={equal:'成分等权',float:'流通市值近似',index:'按自编规则'}
 const curves=[['both','累计收益'],['excess','对指数超额'],['spread','关系调仓增量']]
 const sections=[['list','调仓清单'],['sector','行业配置'],['months','分月表现'],['compare','筛选与对照'],['rules','计算口径']]
 const dec=n=>n.toLocaleString('zh-CN',{maximumFractionDigits:0})
 const amount=n=>(n>0?'+':'')+dec(n)
 
 const positive=n=>'<span class="'+tone(n)+'">'+(n>0?'+':'')+pct(n,2)+'</span>'
 const clamp=(v,arr,d)=>arr.includes(v)?v:d
 const byId=(id,html)=>document.getElementById(id).innerHTML=html
 const options=(arr,sel)=>opts(arr.map(([x,y])=>[String(x),y]),String(sel))
 function download(title,rows){
   const csv='\ufeff'+rows.map(r=>r.map(v=>{
    const t=typeof v==='string'&&/^[\s]*[+\-=@*]/.test(v)?"'"+v:String(v??'')
    return '"'+t.replaceAll('"','""')+'"'
   }).join(',')).join('\r\n')
   const a=document.createElement('a'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
   a.href=url;a.download=title+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
 }
 const readSpec=(q,custom)=>{
   const n=k=>Number(q.get(k))
   let weights=q.get('weights')?.split(',').map(Number)
   if(!weights||weights.length!==5||!weights.every(x=>Number.isInteger(x)&&x>=0&&x<=100)||!sum(weights))weights=null
   return {basis:custom?'index':q.get('basis')==='float'?'float':'equal',style:clamp(n('style'),[0,1,2,3,4,5],0),tilt:clamp(n('tilt'),[25,50,75],50),
   power:q.has('power')?clamp(n('power'),[0,50,100],100):100,size:n('size')===10?10:1,weights}
 }
 const keyOf=q=>[q.style,q.tilt,q.power,q.size].join('-')
 const desc=q=>[basisNames[q.basis],q.weights?'手动配比':names[q.style],'偏离 '+q.tilt+'%','调仓 '+q.power+'%',q.size+' 亿'].join(' · ')
 const storeKey=key=>'insight.plan.1.'+key
 const saved=new Map()
 function restore(key,custom){
   if(!saved.has(key)){
     try{const a=localStorage.getItem(storeKey(key));if(a)saved.set(key,readSpec(new URLSearchParams(a),custom))}catch{}
   }
   return saved.get(key)
 }
 function save(key,spec){
   saved.set(key,spec)
   try{if(spec)localStorage.setItem(storeKey(key),new URLSearchParams({...spec,weights:''}).toString());else localStorage.removeItem(storeKey(key));return true}catch{return false}
 }
 let imported=null,source='base',manual=null
 async function screen(params,id){
  const idxLib=await data('indices')
  const item=idxLib.items.find(t=>t.id===params.get('key'))||idxLib.items[0]
  const key=item.id,pack=key.replace(/^eq/,''),custom=!!item.nav
  const spec=readSpec(params,custom)
  const get=kind=>data('plan-'+pack+'-'+kind)
  let pin=restore(key,custom)
  const [d,savedD]=await Promise.all([get(spec.basis),pin?get(pin.basis):null])
  if(id!==revision)return
  const m=d.model
  let pinData=savedD
  const tickers=[...u.stocks,['301611.SZ','珂玛科技']]
  const stocks=new Map(tickers.map(([symbol,label],i)=>[symbol.slice(0,6),{i,symbol,label}]))
  const codes=new Map(tickers.map(([symbol])=>[symbol.slice(0,6),symbol]))
  const sectorMeta=await data('business-meta')
  if(id!==revision)return
  const pools=[]
  m.members.forEach((ix,i)=>{
    if(!sectorMeta.index[ix])return
    const a=pools[m.groups[i]]??=new Map(),label=sectorMeta.labels[sectorMeta.index[ix][0]]
    a.set(label,(a.get(label)||0)+1)
  })
  const groups=pools.map(counts=>[...counts].sort((x,y)=>y[1]-x[1])[0][0])
  const sectorName=g=>g===-1?'计划外持仓':groups[g]||'行业组 '+(g+1)
  let curve=clamp(params.get('curve'),curves.map(a=>a[0]),'both')
  let view=clamp(params.get('view'),sections.map(a=>a[0]),'list')
  let search='',side='all',order='amount',sign=-1,page=0,expanded='',sector=null
  let mix,run,unshifted,passive,ref,previous,rows,cash,planAmount
  const last=d.dates.at(-1),selectedKey=key
  const snapshot=()=>({key:selectedKey,...spec,weights:spec.weights?.join(',')||'',curve,view})
  const url=()=>{
    currentIndex=key;allocationView=''
    currentAllocation=Object.fromEntries(Object.entries(snapshot()).filter(([,v])=>v!==''))
    history.replaceState(null,'','#allocation?'+new URLSearchParams(currentAllocation))
    updateNav()
  }
  const backtest=(cfg,ds=d)=>result(ds.runs[keyOf(cfg)],key,ds.dates)
  const pinText=()=>pin?desc(pin):''
  const chunk=(v)=>'<b class="'+tone(v)+'">'+bp(v)+'</b>'
  const notice=s=>{$('#pNotice').textContent=s}
  const nameOptions=idxLib.items.map(v=>[v.id,v.name+'  '+v.code])
  const archive=['300','500','50','800'].includes(key)
  const glyph=(d,size=15)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="${d}"/></svg>`
  const down=glyph('M8 1v9M4 6l4 4 4-4M2 10v4h12v-4')
  const adjust=glyph('M2 4h3m4 0h5M2 12h6m4 0h2M5 2v4h4V2zM8 10v4h4v-4z')
  const pinIcon=glyph('M4 2h8M5 2v5l-2 3h10l-2-3V2M8 10v5')
  const downloadBtn=(id,title='导出 CSV')=>`<button class="pDownload" id="${id}" aria-label="${title}" title="${title}">${down}<span>${title}</span></button>`
  const config=(id,title,choices,val)=>`<label>${title}<select id="${id}">${options(choices,val)}</select></label>`
  app.innerHTML=`<div class="line pHeading"><div class="caption"><h1>指数增强</h1>
    <p>对比组合与母指数的收益，查看每只股票的调仓金额。</p></div>
    <div class="inlineLabel"><label for="pickIndex">母指数</label><select id="pickIndex">${options(nameOptions,key)}</select>
    <a class="indexInfo" href="#indices?key=${key}" title="在指数库查看${esc(item.name)}">指数资料 ${glyph('M4 12l8-8M5 4h7v7',13)}</a>${['300','500','800'].includes(key)?'<a class="indexInfo" href="#pricing?view=weights&pool='+key+'">相对定价试算 ↗</a>':''}</div></div>
   <div class="pd">
    <div class="pSwitchLine"><span id="compactSpec"></span><button id="pSettings" type="button" class="flat" aria-controls="pChoices" aria-expanded="false">${adjust} 组合设置</button></div>
    <section id="pChoices" aria-label="配置参数">
     <div class="pChoicesRow">
     <label>起始权重<select id="basis" ${custom?'disabled':''}>${options(Object.entries(basisNames).filter(([x])=>custom?x==='index':x!=='index'),spec.basis)}</select></label>
     <div class="pFactor"><label>因子配比<select id="pStyle"></select></label>
     <button id="pEdit" type="button" aria-label="查看并调整五项因子权重" title="查看并调整五项因子权重">${adjust}</button></div>
     ${config('tilt','偏离上限',[[25,'25%'],[50,'50%'],[75,'75%']],spec.tilt)}
     ${config('power','关系调仓',[[0,'关闭'],[50,'50%'],[100,'100%']],spec.power)}
     ${config('size','本金',units,spec.size)}
     <button class="flat" id="resetPlan">恢复默认</button>
     </div>
    </section>
    <div class="pWorkspace" id="pResult"></div>
    <div class="pShelf row shelf">${tabs(sections,view,'planview','配置结果')}
     <div class="pActions">${downloadBtn('pExport')}</div>
    </div>
    <div id="pNotice" role="status"></div>
    <section id="pTable"></section>
   <dialog id="pDialog"><form method="dialog" class="pBetween"><h2>导入当前持仓</h2><button class="flat" aria-label="关闭">关闭</button></form>
    <p>每行填股票代码和占组合总资产的百分比，支持逗号或制表符。未分配部分计为现金，未列股票按零持仓处理。</p>
    <textarea id="pPaste" spellcheck="false" aria-label="代码和持仓占比" placeholder="000001.SZ, 2.5%&#10;600036, 4.2%"></textarea>
    <div class="pBetween"><label class="pFile">选择 CSV<input type="file" id="pFile" accept=".txt,.csv,.tsv"></label><button class="flat" id="pTemplate">下载模板</button></div>
    <p>例如 2.5 和 2.5% 均代表 2.5%。仅在本页内存中使用，刷新即清空。导入导出的调仓表时使用目标权重列。</p>
    <div id="importError" role="alert"></div><button class="dark" id="pUse">应用持仓</button>
   </dialog>
   <dialog id="mixDialog"><form method="dialog" class="pBetween"><h2>自定义因子配比</h2><button class="flat">取消</button></form>
   <p>输入 0 至 100 的整数，按比例归一。可计算本次调仓权重。手动配比未做历史撮合。</p>
   <div id="mixValues"></div><p id="mixError" role="alert"></p><button class="dark" id="mixApply">计算目标权重</button></dialog></div>`
  const sync=(k,v)=>document.querySelectorAll('[data-'+k+']').forEach(b=>{let on=b.dataset[k]===String(v);b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))})
  function compute(){
   mix=model(m,spec.weights||d.styles[spec.style],spec.tilt,spec.power,spec.style===5&&!spec.weights)
   run=spec.weights?null:backtest(spec)
   unshifted=run&&backtest({...spec,power:0})
   passive=result(d.control[spec.size],key,d.dates)
   const nav=d.ref[key].map(x=>x/1e9)
   ref={nav,total:nav.at(-1),monthly:nav.slice(1).map((v,i)=>(1+v)/(1+nav[i])-1)}
   previous=pin?backtest(pin,pinData):null
   holdings()
  }
  function holdings(){
   planAmount=manual||spec.size*1e8
   const own=source==='own'&&imported
   const basePos=m.members.map((ix,i)=>{
    const [symbol,label]=tickers[ix],code=symbol.slice(0,6)
    const from=own?imported.get(code)||0:source==='zero'?0:mix.base[i]
    return {i,ix,symbol,label,code,group:m.groups[i],from,base:mix.base[i],weight:mix.target[i],raw:mix.raw[i],score:mix.score[i]}
   })
   const present=new Set(basePos.map(r=>r.code))
   if(own)for(const [code,from] of imported)if(!present.has(code)&&from){
    const {i:ix,symbol,label}=stocks.get(code)
    basePos.push({i:-1,ix,symbol,label,code,group:-1,from,base:0,weight:0,raw:0,score:null})
   }
   const before=money(basePos.map(x=>x.from),planAmount),after=money(basePos.map(x=>x.weight),planAmount)
   cash=planAmount-sum(before)
   rows=basePos.map((r,j)=>({...r,to:after[j],held:before[j],amount:after[j]-before[j],shift:r.weight-r.raw,active:r.weight-r.base,change:r.weight-r.from}))
  }
  $('#pSettings').onclick=()=>{
    const open=$('#pSettings').getAttribute('aria-expanded')!=='true'
    $('#pSettings').setAttribute('aria-expanded',String(open))
    $('#pChoices').classList.toggle('pOpen',open)
  }
  $('#pEdit').onclick=edit
  function weights(){
   const style=spec.weights?'edit':spec.style
   byId('pStyle',options([...names.map((n,i)=>[i,n]),['edit','自定义配比…']],style))
   const proportions=factors.map((k,i)=>k+' '+(i===4&&style===5?'中性':pct(mix.w[i],spec.weights?1:0))).join('　')
   $('#pEdit').title='调整因子权重　'+proportions
   $('#compactSpec').textContent=[basisNames[spec.basis],spec.weights?'自定义配比':names[spec.style],spec.size+' 亿元'].join(' · ')
   for(const k of ['size','tilt','power'])$('#'+k).value=spec[k]
  }
  let selectedMonth=d.dates.length-1
  function chart(lines){
    const host=$('#chart'),w=Math.max(232,host.clientWidth),h=w<480?214:265
    const colors=lines.map(([name],j)=>name==='固定对照'?'#845ca4':['#175fc2','#c06418','#16857e'][j])
    const f=curve==='spread'?10000:100,data=lines.flatMap(line=>line[1].map(v=>v*f))
    const floor=Math.min(0,...data),top=Math.max(0,...data),span=top-floor
    // Keep zero on the grid, even if the entire change is flat.
    const magnitude=10**Math.floor(Math.log10(span/5||1))
    const step=[1,1.5,2,2.5,3,4,5,6,8,10].map(v=>v*magnitude).find(v=>v>=span/5)||magnitude
    const lo=span?Math.floor(floor/step)*step:-1,hi=span?Math.ceil(top/step)*step:1
    const left=curve==='both'?46:58,right=w-12,low=h-32,high=12
    const x=i=>left+i*(right-left)/(d.dates.length-1)
    const y=v=>low-(v-lo)*(low-high)/(hi-lo)
    const ticks=w<480?4:w<680?6:8
    const format=n=>curve==='spread'?bp(n):curve==='excess'?signed(n*100)+' pp':pct(n)
    let grid=''
    for(let j=0;j<=Math.round((hi-lo)/step);j++){
      const v=lo+j*step,zero=Math.abs(v)<step/100
      const text=+v.toFixed(4)+(curve==='spread'?'':curve==='excess'?' pp':'%')
      grid+=`<path d="M${left} ${y(v)}H${right}" stroke="${zero?'#acbdce':'#e3eaf2'}"/><text x="${left-9}" y="${y(v)+4}" text-anchor="end">${text}</text>`
    }
    for(let i=0;i<=ticks;i++){
      const k=Math.round((d.dates.length-1)*i/ticks)
      grid+=`<text x="${x(k)}" y="${h-6}" text-anchor="${!i?'start':i===ticks?'end':'middle'}">${d.dates[k].slice(2,7).replace('-','/')}</text>`
    }
    // Thin broken line for the starting portfolio, to distinguish nearly overlapping paths.
    const series=lines.map(([,values],j)=>{
      const dots=values.map((v,i)=>[x(i),y(v*f)])
      return `<g stroke="${colors[j]}"><polyline points="${dots.map(p=>p.join(',')).join(' ')}" fill="none" stroke-width="${j===0?2.3:1.9}" stroke-linejoin="round" ${colors[j]==='#16857e'?'stroke-dasharray="5 3"':''}/>${j<2?dots.map(([cx,cy])=>`<circle cx="${cx}" cy="${cy}" r="2.45" fill="white" stroke-width="1.3"/>`).join(''):''}</g>`
    }).reverse().join('')
    host.innerHTML=`<div class="legend pSummary" id="trackLegend"></div><div id="trend"><svg width="${w}" height="${h}" role="slider" aria-label="选择月末日期" aria-valuemin="1" aria-valuemax="${d.dates.length}" tabindex="0">${grid}${series}<g id="cursor"></g></svg></div>`
    const svg=host.querySelector('svg')
    function read(k){
      svg.setAttribute('aria-valuenow',k+1)
      svg.setAttribute('aria-valuetext',d.dates[k]+' '+lines.map(([name,arr])=>name+format(arr[k])).join('，'))
      byId('cursor',`<path d="M${x(k)} ${high}V${low}" stroke="#7d93af" stroke-dasharray="3 3"/>`+lines.map(([,arr],i)=>`<circle cx="${x(k)}" cy="${y(arr[k]*f)}" r="4.5" stroke="white" stroke-width="1.6" fill="${colors[i]}"/>`).reverse().join(''))
      byId('trackLegend',lines.map(([name,arr],i)=>`<span style="--key:${colors[i]}">${name} <b>${format(arr[k])}</b></span>`).join('')+`<time>${d.dates[k]}</time>`)
    }
    const select=k=>{
      selectedMonth=Math.min(d.dates.length-1,Math.max(0,k))
      read(selectedMonth)
      document.querySelectorAll('[data-period]').forEach(row=>row.classList.toggle('selected',Number(row.dataset.period)===selectedMonth))
    }
    const index=e=>{
      const box=svg.getBoundingClientRect()
      return Math.min(d.dates.length-1,Math.max(0,Math.round((w*(e.clientX-box.left)/box.width-left)/(right-left)*(d.dates.length-1))))
    }
    svg.onpointermove=e=>{if(e.pointerType==='mouse')read(index(e))}
    svg.onpointerleave=()=>read(selectedMonth)
    svg.onclick=e=>select(index(e))
    svg.onkeydown=e=>{
      const k={ArrowLeft:selectedMonth-1,ArrowRight:selectedMonth+1,End:d.dates.length-1,Home:0,Escape:d.dates.length-1}[e.key]
      if(k!=null){e.preventDefault();select(k)}
    }
    read(selectedMonth)
    on('[data-month]',el=>select(+el.dataset.month))
  }
  function headline(){
   if(!run){
     renderPlot=null
     const sumAct=sum(rows.map(r=>Math.abs(r.active)))/2,moved=sum(rows.map(r=>Math.abs(r.shift)))/2
     const show=rows.filter(r=>r.i>=0).sort((x,y)=>Math.abs(y.active)-Math.abs(x.active)).slice(0,7)
     byId('pResult',`<div class="trackLayout">
      <section class="trackMain"><div class="row"><h2>目标权重偏离</h2><span class="sub">${m.asof} 收盘信号</span></div>
       <div class="pBars">${show.map(r=>`<button data-drill="${r.code}"><span>${esc(r.label)}</span><i><b style="width:${48*Math.abs(r.active)/(Math.abs(show[0].active)||1)}%;${r.active<0?'right:50%;background:var(--down)':'left:50%;background:var(--up)'}"></b></i><strong class="${tone(r.active)}">${bp(r.active)}</strong></button>`).join('')}</div>
       <p class="sub">相对起始权重偏离最大的七只股票。点击查看调仓依据。</p></section>
      <aside class="readout"><div class="row"><h2>当期试算</h2><button id="pBack" class="flat">恢复预设</button></div>
       <dl>${[['主动份额',pct(sumAct)],['关系调仓转移',pct(moved)],['最大持仓',pct(Math.max(...mix.target))]].map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
       <p class="mixRead">${factors.map((n,i)=>`<span>${n} ${pct(mix.w[i],1)}</span>`).join('')}</p>
       <p>自定义配比仅用于 ${m.effective} 目标权重试算，未做历史回测。</p></aside></div>`)
     $('#pBack').onclick=()=>{spec.weights=null;refresh()}
     on('[data-drill]',el=>drill(el.dataset.drill))
     return
   }
   const a=passive.total-ref.total,b=unshifted.total-passive.total,c=run.total-unshifted.total
   const pieces=[['起始组合与指数差',a],['因子调权',b],['关系调仓',c]]
   const span=Math.max(Math.abs(a),Math.abs(b),Math.abs(c),1e-9)
   const excess=run.total-ref.total
   byId('pResult',`<div class="trackLayout">
    <section class="trackMain"><div class="trackTitle"><div><h2>组合走势</h2><span>2025.01.02 – ${last.replaceAll('-','.')}</span></div>
     ${tabs(curves,curve,'curve','走势指标')}</div>
     <div id="chart"></div><p id="trackHint"></p>
    </section>
    <aside class="readout pReturn">
     <div class="row"><h2>区间超额收益</h2><button id="pPin">${pinIcon}${pin?'替换对照':'固定为对照'}</button></div>
     <div class="pExcess"><strong class="${tone(excess)}">${signed(excess*100)}</strong> 个百分点</div>
     <dl class="pBridge">${pieces.map(([k,v])=>`<div><dt>${k}</dt><dd><i aria-hidden="true"><b style="width:${49*Math.abs(v)/span}%;${v<0?'right:50%;background:var(--down)':'left:50%;background:var(--up)'}"></b></i>${chunk(v)}</dd></div>`).join('')}</dl>
     <dl class="pRisk"><div><dt>年化跟踪误差</dt><dd>${pct(run.te)}</dd></div><div><dt>最大回撤</dt><dd>${pct(run.dd)}</dd></div></dl>
     <p>100 bp 为 1 个百分点。</p>
    </aside></div>
    ${previous?`<div class="pPinned"><span>固定对照　${pinText()}</span><button id="unpin" class="flat">移除</button></div>`:''}`)
   $('#pPin').onclick=()=>{
     pin={...spec};pinData=d
     const ok=save(key,pin);previous=run;headline();panel()
     notice(ok?'已固定当前方案，更改参数后可比较差异。':'仅在此页面保留本次对照。')
   }
   if($('#unpin'))$('#unpin').onclick=()=>{save(key,null);pin=null;previous=null;headline();panel();notice('')}
   switchView('curve',k=>{curve=k;url();renderPlot()})
   renderPlot=()=>{
    const gap=(x,y)=>x.nav.map((v,i)=>v-y.nav[i])
    const lines=curve==='both'?[['增强组合',run.nav],['母指数',ref.nav],['起始组合',passive.nav]]:curve==='excess'?[['增强减指数',gap(run,ref)],['起始组合减指数',gap(passive,ref)]]:[['调仓增量',gap(run,unshifted)]]
    if(previous)lines.push(['固定对照',curve==='both'?previous.nav:gap(previous,curve==='spread'?backtest({...pin,power:0},pinData):ref)])
    $('#trackHint').textContent=(curve==='spread'?'同一因子配比下，关系调仓与关闭调仓的累计收益差。':curve==='both'?'组合收益已扣费，按月末展示。':'相对母指数的累计收益差，单位为百分点（pp）。')+'点击曲线可固定月份。'
    chart(lines)
   }
   renderPlot()
  }
  const sourceName=()=>source==='own'?'导入持仓':source==='zero'?'空仓建仓':'起始权重'
  function drill(code,group=null){
   sector=group;search=code;expanded=code;view='list';side='all';page=0;url();panel()
   $('.pShelf').scrollIntoView({block:'start'})
  }
  function detail(r){
   if(r.i<0)return '此持仓不在本次目标组合内，按退出列示。'
   const i=r.i
   const contributions=factors.map((title,j)=>{
    const raw=m.ranks[i][j],neutral=!spec.weights&&spec.style===5&&j===4
    return `<span>${title} <b>${neutral?'中性':raw<0?'缺失取中性':pct(raw/1e13,1)}</b> × ${pct(mix.w[j],1)}</span>`
   }).join('')
   const links=m.edges[i].map(([j,a])=>[tickers[m.members[j]][1],a/1e13,mix.raw[j]/mix.base[j]-1]).sort((a,b)=>b[1]-a[1])
   return `<div class="pExplain"><div class="pBetween"><h3>${esc(r.label)} · ${sectorName(r.group)}</h3>${r.ix<u.stocks.length?'<a href="#recognition?q='+r.code+'&panel=business">业务对照 ↗</a>':''}<a href="#pricing?q=${r.code}&pool=${['300','500','800'].includes(key)?key:'all'}">相对定价 ↗</a></div>
   <p>因子得分 ${fmt(r.score,4)}，组内加权均值 ${fmt(mix.centers[i],4)}。得分相对均值决定超配或低配方向。</p><div class="pContrib">${contributions}</div>
   <p>起始 ${pct(r.base,4)} → 因子调权 ${pct(r.raw,4)} → 关系调仓后 ${pct(r.weight,4)}（${bp(r.shift)}）。${!spec.power?'关系调仓已关闭。':!links.length?'本期没有合格的正向近邻。':'相似股的加权相对偏离为 '+signed(mix.pressure[i]*100,2)+'%。在同一行业、相同偏离方向内重新分配，保留各组主动预算。'}</p>
   ${links.length?'<p>本次影响权重最高的近邻（权重 / 调仓前相对偏离）　'+links.slice(0,3).map(([s,w,a])=>esc(s)+' '+pct(w,1)+' / '+signed(a*100,1)+'%').join('　')+'</p>':''}</div>`
  }
  function list(){
   const from=sourceName(),buy=sum(rows.map(r=>Math.max(0,r.amount))),sell=sum(rows.map(r=>Math.max(0,-r.amount)))
   const importChoices=[['base','从起始权重调整'],['zero','从空仓建仓'],...(imported?[['own','从导入持仓调整']]:[])]
   byId('pTable',`<div class="pToolbar pBetween">
     <div><select aria-label="当前持仓来源" id="pSource">${options(importChoices,source)}</select>
       <button id="importHoldings">${glyph('M8 11V1M4 5l4-4 4 4M2 10v4h12v-4')}导入持仓</button>
       ${imported?'<button class="flat" id="clearHoldings">清除持仓</button>':''}</div>
     <div><label>试算资产（元） <input type="number" min="1" max="1000000000000" step="1" id="pAmount" value="${planAmount}"></label><button id="pCalc">换算</button>${manual?'<button id="pFollow" class="flat">跟随本金</button>':''}</div>
     <div>${sector!=null?'<button id="sectorClear">'+sectorName(sector)+' ×</button>':''}
       <select id="pSide" aria-label="筛选调仓方向">${options([['all','全部股票'],['more','仅增配'],['less','仅减配'],['impact','关系调仓变化']],side)}</select>
       <input type="search" id="pSearch" placeholder="代码或简称" aria-label="搜索调仓清单" value="${esc(search)}"></div></div>
     <div class="pLedger"><span>${m.effective} 生效　${m.members.length} 只</span><span>增配 <b class="up">${dec(buy)} 元</b></span><span>减配 <b class="down">${dec(sell)} 元</b></span><span>动用现金 ${dec(cash)} 元</span></div>
     <div id="pRows"></div>
     <p class="pHint">点击股票名查看因子与近邻。按 ${m.asof} 收盘信号和${from}试算，未扣费、未按整手取整。换算只影响清单，导出包含全部股票。</p>`)
   $('#pAmount').onkeydown=e=>{if(e.key==='Enter')$('#pCalc').click()}
   $('#pCalc').onclick=()=>{
     const n=Number($('#pAmount').value)
     if(!Number.isSafeInteger(n)||n<1||n>1e12){notice('试算总资产须为 1 至 1 万亿元之间的整数元。');return}
     manual=n;notice('');holdings();list()
   }
   if(manual)$('#pFollow').onclick=()=>{manual=null;holdings();list()}
   $('#pSource').onchange=e=>{source=e.target.value;holdings();list()}
   $('#pSearch').oninput=e=>{search=e.target.value;page=0;expanded='';display()}
   if(sector!=null)$('#sectorClear').onclick=()=>{sector=null;list()}
   $('#importHoldings').onclick=()=>{
     $('#pPaste').value='';$('#pFile').value='';$('#importError').textContent='';$('#pDialog').showModal()
   }
   if(imported)$('#clearHoldings').onclick=()=>{imported=null;source='base';$('#pPaste').value='';$('#pFile').value='';holdings();list();notice('当前页面的导入持仓已清除。')}
   $('#pSide').onchange=e=>{side=e.target.value;page=0;expanded='';display()}
   display()
  }
  const columns=[['code','股票'],['amount','增减金额（元）'],['weight','目标权重'],['from','当前权重'],['base','起始权重'],['raw','因子调权后'],['shift','关系调仓变化'],['to','目标金额（元）']]
  function display(){
   const visible=rows.filter(r=>(sector==null||r.group===sector)&&
    (side==='all'||side==='more'&&r.amount>0||side==='less'&&r.amount<0||side==='impact'&&Math.abs(r.shift)>1e-9)
    &&(r.symbol+' '+r.label).normalize('NFKC').toUpperCase().includes(search.trim().normalize('NFKC').toUpperCase()))
   const sorted=r=>order==='amount'||order==='shift'?Math.abs(r[order]):Number(r[order])
   visible.sort((a,b)=>sign*(sorted(a)-sorted(b))||a.code.localeCompare(b.code))
   const per=15,n=Math.max(1,Math.ceil(visible.length/per));page=Math.max(0,Math.min(n-1,page))
   const chunk=visible.slice(page*per,page*per+per)
   const content=chunk.map(r=>`<tr class="${r.code===expanded?'selected':''}"><td><button data-item="${r.code}" aria-expanded="${r.code===expanded}">${esc(r.label)}<small>${r.code}${r.i<0?' · 退出':''}</small></button></td>
    <td class="${tone(r.amount)}">${amount(r.amount)}</td><td><strong>${pct(r.weight,3)}</strong></td><td>${pct(r.from,3)}</td><td>${pct(r.base,3)}</td><td>${pct(r.raw,3)}</td>
    <td class="${Math.abs(r.shift)>1e-9?tone(r.shift):''}">${Math.abs(r.shift)>1e-9?bp(r.shift):'0.00 bp'}</td>
    <td>${dec(r.to)}</td></tr>`+(expanded===r.code?`<tr><td colspan="8" class="pDetail">${detail(r)}</td></tr>`:'')).join('')
   byId('pRows',table(columns.map(([id,k])=>`<button data-porder="${id}">${k}${order===id?(sign<0?' ↓':' ↑'):''}</button>`),content||'<tr><td colspan="8">没有符合筛选条件的股票。可切回全部或清空搜索。</td></tr>')+
    `<div class="pPaging"><span>${visible.length} 只 · ${order==='amount'||order==='shift'?'按绝对值排序':'按列排序'}</span>
    <button id="pPrev" ${!page?'disabled':''}>上一页</button><select id="pPage" aria-label="清单页码">${options(Array.from({length:n},(_,j)=>[j,(j+1)+' / '+n]),page)}</select><button id="pNext" ${page>=n-1?'disabled':''}>下一页</button></div>`)
   on('[data-item]',el=>{expanded=expanded===el.dataset.item?'':el.dataset.item;const pos=$('#pRows .tablewrap').scrollLeft;display();$('#pRows .tablewrap').scrollLeft=pos;$('#pRows [data-item="'+el.dataset.item+'"]').focus({preventScroll:true})})
   on('[data-porder]',el=>{const f=el.dataset.porder;sign=order===f?-sign:-1;order=f;page=0;display()})
   const next=i=>{page=i;display();$('#pRows').scrollIntoView({block:'start'})}
   $('#pNext').onclick=()=>next(page+1);$('#pPrev').onclick=()=>next(page-1);$('#pPage').onchange=e=>next(+e.target.value)
  }
  function industry(){
   const by=new Map()
   for(const r of rows){
    const g=r.group
    if(!by.has(g))by.set(g,{g,count:0,from:0,target:0,move:0,amount:0,change:0})
    const a=by.get(g)
    a.count++;a.from+=r.from;a.target+=r.weight;a.move+=Math.abs(r.shift)/2;a.amount+=r.amount;a.change+=Math.abs(r.active)/2
   }
   byId('pTable',`<p class="pHint">点击行业查看成分。行业按信号日分组，名称为组内公司对应的业务大类。主动份额为个股相对起始权重的绝对偏离之和的一半。</p>`+
    table(['行业','股票数','当前权重','目标权重','主动份额','关系调仓转移','净调整（元）'],[...by.values()].sort((a,b)=>b.target-a.target).map(a=>
     `<tr><td><button data-industry="${a.g}">${a.g<0?'计划外持仓':sectorName(a.g)}</button></td><td>${a.count}</td><td>${pct(a.from,3)}</td><td>${pct(a.target,3)}</td><td>${pct(a.change,3)}</td><td>${bp(a.move)}</td><td class="${tone(a.amount)}">${amount(a.amount)}</td></tr>`).join('')))
   on('[data-industry]',b=>drill('',+b.dataset.industry))
  }
  const statsRow=(title,a)=>`<tr><td>${title}</td><td>${positive(a.total)}</td><td>${chunk(a.total-ref.total)}</td><td>${pct(a.te,3)}</td><td>${fmt(a.ir,2)}</td><td>${pct(a.dd)}</td><td>${fmt(a.turn,2)} 倍</td><td>${pct(a.cost,3)}</td><td>${dec(a.count)}</td></tr>`
  let limits=['','',''],ranking='te'
  function finder(){
   const pool=[]
   for(let j=0;j<names.length;j++)for(const t of [25,50,75])for(const power of [0,50,100]){
    const s={...spec,style:j,tilt:t,power,weights:null}
    const v=backtest(s)
    const base=backtest({...s,power:0})
    pool.push({s,...v,overlay:v.total-base.total,loss:-v.dd,excess:v.total-ref.total})
   }
   const cap=$('#pCaps')
   const inputs=[...cap.querySelectorAll('input')]
   let ordered=[],limit=8
   const keyRow=s=>names[s.style]+' · '+s.tilt+'% / '+s.power+'%'
   function applyFilters(){
    const vals=inputs.map(el=>el.value===''&&!el.validity.badInput?Infinity:el.valueAsNumber)
    if(vals.some(x=>Number.isNaN(x)||x<0)){
      byId('pCandidates','<p class="pHint">上限须填写非负数。留空表示不限。</p>');$('#pPoolCsv').disabled=true;return
    }
    limits=inputs.map(el=>el.value)
    ranking=$('#pSort').value
    ordered=pool.filter(r=>r.te*100<=vals[0]&&r.loss*100<=vals[1]&&r.turn<=vals[2])
    ordered.sort((a,b)=>((ranking==='excess'||ranking==='overlay')?-1:1)*(a[ranking]-b[ranking]))
    $('#pPoolCsv').disabled=!ordered.length
    byId('pCandidates',`<p class="pHint" role="status">符合条件 ${ordered.length} / 54　·　${item.name} · ${basisNames[spec.basis]} · ${spec.size} 亿元。按未舍入数筛选，阈值留空表示不限。结果为同一历史区间的比较，未经独立样本验证。</p>`+
     (ordered.length?table(['因子配比','偏离上限','关系调仓','年化跟踪误差','最大回撤','双边换手','对指数超额','关系调仓增量','操作'],ordered.slice(0,limit).map((r,i)=>{
      const active=keyOf(r.s)===keyOf(spec)
      return `<tr class="${active?'selected':''}"><td>${names[r.s.style]}</td><td>${r.s.tilt}%</td><td>${r.s.power+'%'}</td><td>${pct(r.te,3)}</td><td>${pct(r.dd)}</td><td>${fmt(r.turn,2)} 倍</td><td>${chunk(r.excess)}</td><td>${chunk(r.overlay)}</td><td><button data-apply="${i}" ${active?'disabled':''}>${active?'当前方案':'应用方案'}</button></td></tr>`
     }).join('')):'<p>没有方案同时满足全部上限，可放宽条件或清空上限。</p>')+(ordered.length>limit?'<button class="flat" id="expandPlans">展开全部 '+ordered.length+' 种</button>':''))
    if($('#expandPlans'))$('#expandPlans').onclick=()=>{limit=54;applyFilters()}
    on('[data-apply]',el=>{
      const chosen=ordered[+el.dataset.apply].s
      if(!pin){pin={...spec};pinData=d;save(key,pin)}
      Object.assign(spec,chosen)
      refresh();notice('已应用 '+keyRow(chosen)+'。原对照保留，可在上方切换曲线。')
      $('.pWorkspace').scrollIntoView({block:'start'})
    })
   }
   inputs.forEach((el,i)=>{el.value=limits[i];el.oninput=applyFilters})
   $('#pSort').value=ranking
   $('#pSort').onchange=applyFilters
   $('#clearLimits').onclick=()=>{inputs.forEach(e=>e.value='');applyFilters()}
   $('#pPoolCsv').onclick=()=>download(item.name+'-历史方案筛选',[
    ['母指数','起始权重','本金亿元','配比','偏离上限%','关系调仓强度%','年化跟踪误差%','最大回撤%','双边换手倍数','累计收益%','超额bp','关系调仓增量bp','截至'],
    ...ordered.map(r=>[item.name,basisNames[r.s.basis],r.s.size,names[r.s.style],r.s.tilt,r.s.power,...[r.te*100,r.dd*100,r.turn,r.total*100,r.excess*10000,r.overlay*10000].map(v=>+v.toFixed(6)),last])])
   applyFilters()
  }
  function compare(){
   if(!run)return byId('pTable','<p class="pHint">当前为单期目标试算。切回预设方案后可比较历史表现。</p>')
   const head=['组合','扣费累计收益','对指数超额','年化跟踪误差','信息比率','最大回撤','双边换手','费用 / 本金','成交笔数']
   byId('pTable',`<p class="pHint">${desc(spec)}。起始组合、仅因子调权和本方案均独立模拟成交，费用包含滑点。</p>
    ${table(head,statsRow('起始组合',passive)+statsRow('仅因子调权',unshifted)+statsRow('本方案',run)+(previous?statsRow('固定对照',previous):''))}
    ${previous?`<div class="pBetween pToolbar"><span>相对固定方案的收益差 ${chunk(run.total-previous.total)}，跟踪误差变化 ${chunk(run.te-previous.te)}</span><button id="loadPlan">恢复对照参数</button></div>`:'<p class="pHint">点击“固定为对照”，再改动配置，可比较两个方案。每条母指数在当前浏览器保留一份对照。</p>'}`)
   $('#pTable').insertAdjacentHTML('beforeend',`<div class="pFinder"><div class="pBetween"><h2>按历史风险筛选</h2>${downloadBtn('pPoolCsv','导出筛选')}</div>
    <div id="pCaps"><label>年化跟踪误差上限（%）<input type="number" min="0" step="any" placeholder="不限"></label><label>最大回撤绝对值上限（%）<input type="number" min="0" step="any" placeholder="不限"></label><label>双边换手上限（倍）<input type="number" min="0" step="any" placeholder="不限"></label>
    <label>排序<select id="pSort">${options([['te','跟踪误差从低到高'],['loss','回撤从小到大'],['turn','换手从低到高'],['excess','超额从高到低'],['overlay','调仓增量从高到低']],ranking)}</select></label><button id="clearLimits" class="flat">清空上限</button></div>
    <div id="pCandidates"></div></div>`)
   finder()
   if(previous)$('#loadPlan').onclick=()=>go('allocation',{key,...pin,weights:'',curve,view})
  }
  function monthly(){
   if(!run)return byId('pTable','<p class="pHint">手动配比仅计算当期目标。选择预设方案可查看分月收益。</p>')
   const wins=a=>run.monthly.slice(0,-1).filter((v,i)=>v>a.monthly[i]).length
   byId('pTable',`<div class="pBetween pToolbar"><span>${run.monthly.length-1} 个完整月中，跑赢母指数 ${wins(ref)} 个月，跑赢起始组合 ${wins(passive)} 个月。末月截至 ${last}。</span>${downloadBtn('monthCSV')}</div>`+
     table(['月份','母指数','起始组合','仅因子调权','本方案','超额收益','关系调仓增量',...(previous?['固定对照']:[])],
     run.monthly.map((v,i)=>`<tr data-period="${i+1}" class="${selectedMonth===i+1?'selected':''}"><td><button data-month="${i+1}">${d.dates[i+1].slice(0,7)}${i===run.monthly.length-1?' 至 '+last.slice(-2)+' 日':''}</button></td><td>${pct(ref.monthly[i])}</td><td>${pct(passive.monthly[i])}</td><td>${pct(unshifted.monthly[i])}</td><td>${positive(v)}</td><td>${chunk(v-ref.monthly[i])}</td><td>${chunk(v-unshifted.monthly[i])}</td>${previous?'<td>'+pct(previous.monthly[i])+'</td>':''}</tr>`).reverse().join('')))
   $('#monthCSV').onclick=()=>download(item.name+'-分月复盘',[
     ['期末','母指数','参数','母指数收益%','起始组合收益%','仅因子调权收益%','本方案收益%','超额bp','关系调仓增量bp',...(previous?['固定对照收益%','固定对照参数']:[])],
     ...run.monthly.map((v,i)=>[d.dates[i+1],item.name,desc(spec),...[ref.monthly[i],passive.monthly[i],unshifted.monthly[i],v].map(x=>+(x*100).toFixed(6)),+((v-ref.monthly[i])*1e4).toFixed(5),+((v-unshifted.monthly[i])*1e4).toFixed(5),...(previous?[+(previous.monthly[i]*100).toFixed(6),pinText()]:[])])])
  }
  function rules(){
   byId('pTable',`<div class="pRules">
   <div class="pBetween"><h3>${esc(item.name)} · ${m.events} 次目标调整</h3>${archive?'<a class="inlineLink" id="archiveLink" href="#allocation?'+new URLSearchParams({...snapshot(),mode:'study'})+'">原四组检验 →</a>':''}</div>
   <p>${custom?'母指数是按自编规则计算的理论组合，起始组合以同样的目标权重实际模拟成交。':'母指数按公开全收益口径比较。没有逐期官方权重，起始组合用当期成分等权或流通市值近似。'}所有历史预设均已逐日独立模拟，页面按参数载入结果。末日按收盘估值，未强行卖出。样本已经反复使用，不代表未来收益。</p>
   <h3>怎样分配权重</h3><p>信号日 ${m.asof}，目标生效日 ${m.effective}。五项分位值加权，缺失按 0.5 处理。“近邻信号中性”将第五项固定为 0.5，其余四项各保留 20%。按行业加权均值确定多配或少配，限制相对偏离。例如起始权重 2%、上限 50%，目标在 1% 至 3% 之间。</p>
   <p>关系调仓使用信号日的学习距离，首期用当时有效的短期相关。相似股票同时偏重或同时偏轻时，尽量分散这种集中，保持行业权重和各方向主动预算。近邻是母指数内部的当期关系，与全市场最新图谱可能不同。</p>
   <h3>收益与风险口径</h3><p>起始组合与指数差额、因子调权增量、关系调仓增量为三段扣费累计收益差。跟踪误差按组合与母指数日收益差的样本标准差乘 √252 计算。信息比率为日均超额乘 252 再除以年化跟踪误差。最大回撤按每日组合净值计算，月末图只展示部分日期。</p>
   <p>模拟本金 ${spec.size} 亿元，佣金单边 1 bp、最低 5 元，过户费 0.1 bp，卖方印花税 5 bp，滑点单边 5 bp。单股每日成交受上日成交额的 1% 约束，按整手、停牌和涨跌停等条件撮合。收盘信号次日生效，同一竞价卖出资金不用于买入。</p>
   <p>清单为本期目标与选定持仓之差。资产换算、导入持仓与手动因子配比都不会改写历史。导出金额按整数元平衡，不含预留费用和整手约束。</p></div>`)
  }
  function panel(){
   sync('planview',view)
   $('#pExport').hidden=view!=='list'
   document.querySelectorAll('.pActions button:not(#pExport)').forEach(b=>b.remove())
   ;({list,sector:industry,months:monthly,compare,rules})[view]()
   const btn=$('#pTable #monthCSV,#pTable #pPoolCsv')
   if(btn)$('.pActions').append(btn)
   if(view==='months'&&run)renderPlot()
  }
  function refresh(){
   notice('');page=0;compute();url();weights();headline();panel()
  }
  function edit(){
   $('#mixError').textContent=''
   byId('mixValues',factors.map((k,i)=>`<label>${k}<input type="number" min="0" max="100" step="1" value="${(spec.weights||d.styles[spec.style])[i]}"></label>`).join(''))
   $('#mixDialog').showModal()
  }
  $('#mixApply').onclick=()=>{
    const a=[...document.querySelectorAll('#mixValues input')].map(x=>x.valueAsNumber)
    if(!a.every(v=>Number.isInteger(v)&&v>=0&&v<=100)||!sum(a)){$('#mixError').textContent='填写 0 至 100 的整数，至少一项非零。';return}
    spec.weights=a;$('#mixDialog').close();view='list';refresh()
  }
  $('#pUse').onclick=()=>{
   try{imported=parse($('#pPaste').value,codes)}
   catch(e){$('#importError').textContent=e.message;return}
   $('#pDialog').close();source='own';search='';side='all';sector=null;expanded='';refresh()
   notice('已应用 '+imported.size+' 条持仓，剩余现金 '+pct(Math.max(0,1-sum([...imported.values()])),3)+'。')
  }
  $('#pFile').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    if(file.size>2500000){$('#importError').textContent='请选择 2.5 MB 以内的 UTF-8 文本文件。';return}
    try{const t=await file.text();if(id===revision){$('#pPaste').value=t;$('#importError').textContent=''}}catch{$('#importError').textContent='读取文件失败，请直接粘贴。'}
  }
  $('#pTemplate').onclick=()=>download('持仓模板',[['股票代码','持仓占比'],...rows.filter(r=>r.i>=0).map(r=>[r.symbol,(r.base*100).toFixed(10)+'%'])])
  $('#pExport').onclick=()=>{
   const label=spec.weights?'手动配比 '+spec.weights.join('/'):names[spec.style]
   download('洞见-'+item.name+'-'+m.effective+'-目标调仓',[
    ['股票代码','简称','行业组','当前权重%','起始权重%','因子调权后%','目标权重%','关系调仓变化bp','当前金额元','目标金额元','增减金额元','信号日','生效日','母指数','起始配置','因子方案','个股偏离上限%','关系调仓强度%','持仓口径','试算资产元','备注'],
    ...rows.map(r=>[r.symbol,r.label,r.group<0?'计划外持仓':sectorName(r.group),...[r.from,r.base,r.raw,r.weight].map(v=>+(v*100).toFixed(10)),+(r.shift*10000).toFixed(6),r.held,r.to,r.amount,m.asof,m.effective,item.name,basisNames[spec.basis],label,spec.tilt,spec.power,sourceName(),planAmount,'目标金额，未扣费用及整手取整'])])
   notice('已生成 '+rows.length+' 行完整调仓清单，含试算条件和目标日期。')
  }
  $('#pickIndex').onchange=e=>{
   const next=idxLib.items.find(x=>x.id===e.target.value)
   const basis=next.nav?'index':next.id.startsWith('eq')||custom?'equal':spec.basis
   go('allocation',{...snapshot(),key:next.id,basis})
  }
  $('#basis').onchange=e=>go('allocation',{...snapshot(),basis:e.target.value})
  $('#pStyle').onchange=e=>{
   if(e.target.value==='edit'){e.target.value=spec.weights?'edit':String(spec.style);edit();return}
   spec.style=+e.target.value;spec.weights=null;refresh()
  }
  for(const k of ['tilt','power','size'])$('#'+k).onchange=e=>{spec[k]=+e.target.value;refresh()}
  switchView('planview',k=>{view=k;notice('');url();panel()})
  $('#resetPlan').onclick=()=>{manual=null;source='base';go('allocation',{key})}
  refresh()
 }
 return {screen}
})()
