'use strict'
const $=s=>document.querySelector(s), app=$('#app'), cache=new Map()
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const fmt=(n,k=3)=>n==null?'—':Number(n).toFixed(k)
const pct=(n,k=2)=>n==null?'—':fmt(n*100,k)+'%'
const signed=(n,k=2)=>(n>0?'+':'')+fmt(n,k)
const tone=n=>n>0?'up':n<0?'down':''
const bp=n=>signed(n*1e4,2)+' bp'
const metrics=list=>`<div class="metrics ${list.length===4?'four':''}">${list.map(([k,v,t])=>`<div class="metric"><small>${k}</small><b class="${t||''}">${v}</b></div>`).join('')}</div>`
const table=(cols,rows)=>`<div class="tablewrap"><table><thead><tr>${cols.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`
const opts=(ls,sel)=>ls.map(([v,l])=>`<option value="${esc(v)}" ${v===sel?'selected':''}>${esc(l)}</option>`).join('')
const data=f=>{
 if(!cache.has(f))cache.set(f,fetch('data/'+f+'.json').then(r=>{if(!r.ok)throw Error('读取失败');return r.json()}).catch(e=>{cache.delete(f);throw e}))
 return cache.get(f)
}
let u, revision=0, renderPlot
const stock=i=>u.stocks[i], name=i=>esc(stock(i)[1]), short=i=>stock(i)[0].slice(0,6)
const idx=c=>u.stocks.findIndex(x=>x[0]===c||x[0].slice(0,6)===c)
const ref=c=>{const i=idx(c);return i<0?esc(c):name(i)}
const go=(p,query={})=>{let s='#'+p+(Object.keys(query).length?'?'+new URLSearchParams(query):'');if(location.hash===s)route();else location.hash=s}
const on=(sel,fn)=>{document.querySelectorAll(sel).forEach(el=>el.onclick=()=>fn(el))}
const tabs=(pairs,sel,action)=>`<div class="tabs" role="group" aria-label="选择母指数">${pairs.map(([id,n])=>`<button data-${action}="${id}" class="${sel===id?'on':''}" aria-pressed="${sel===id}">${n}</button>`).join('')}</div>`
function bindSearch(hero=false){
 Studies.lookup($('#lookup'),{stocks:u.stocks,hero,onPick:s=>go('network',{q:s.slice(0,6)})})
}
async function network(params,id){
 let i=idx(params.get('q')||'600519')
 if(i<0){app.innerHTML=`<div class="state">本期没有该公司记录。<a href="#network">返回图谱</a></div>`;return}
 const frame=await data('network-'+String(Math.floor(i/u.step)).padStart(2,'0'))
 if(id!==revision)return
 let rows=frame[i%u.step].map(([n,b,d,...local],j)=>({n,b,d:d/1e7,k:j+1,x:local.map(t=>t/1e6)}))
 let pick=rows.find(o=>short(o.n)===(params.get('peer')||(short(i)==='600519'?'000858':short(i)==='002403'?'301398':'')))||rows[0]
 const outside=params.has('peer')&&short(pick.n)!==params.get('peer')
 rememberStock('network',short(i),new URLSearchParams({q:short(i),peer:short(pick.n)}))
 let w=u.weights.slice()
 const chosen=[['600519','贵州茅台'],['002403','爱仕达'],['000333','美的集团'],['600036','招商银行']]
 app.innerHTML=`<div class="line"><div class="tools"><h1>关系图谱</h1><a href="${stockUrl('recognition',short(i))}">市场认知</a><a href="${stockUrl('review',short(i))}">收盘复盘</a></div>
 <div class="tools"><div class="switch">${chosen.map(([code,label])=>`<button class="${code===short(i)?'on':''}" aria-pressed="${code===short(i)}" data-code="${code}">${label}</button>`).join('')}</div>
 <div id="lookup"></div></div></div>
 <div class="layout"><section class="panel pad map"><div class="row"><div class="tools"><h2>${name(i)}</h2><span class="sub">${stock(i)[0]}</span></div>
 <div class="legend"><span><i></i>双向前十</span><span><i class="dotted"></i>单向前十</span></div></div>
 <div class="graph" id="map"></div>
 <div class="end"><span>互为近邻 <b>${rows.filter(r=>r.b<=10).length}</b> / 10　·　点选节点查看距离</span><a href="#list" id="down">排名明细</a></div></section>
 <section class="panel pad"><div class="row"><h2 id="pair"></h2><button class="flat" id="reset">恢复学习权重</button></div><div id="numbers"></div>${outside?'<p class="sub" id="outside">指定股票未入前十，当前展示第一近邻。</p>':''}
 <div class="weight whead"><span>信息类别</span><span>相对权重</span><span>占比</span><span>贡献</span></div>
 <div class="weights">${u.groups.map((g,j)=>`<label class="weight"><span>${g}</span><input aria-label="${g}权重" type="range" min="0" max="10000" value="${Math.round(w[j]*10000)}" data-w="${j}"><span id="w${j}"></span><span id="g${j}"></span></label>`).join('')}</div>
 <div class="note" id="detail"></div><button id="follow" class="dark full"></button></section></div>
 <section class="panel section" id="list"><div class="row thead"><h2>前十近邻</h2><div class="tools"><span class="sub">原始名次基于全市场，试调后仅在这十家内重排。</span><button id="csv">导出对照</button></div></div>
 <div id="near"></div></section>`
 bindSearch()
 on('.switch [data-code]',el=>go('network',{q:el.dataset.code}))
 $('#down').onclick=e=>{e.preventDefault();$('#list').scrollIntoView({block:'start',behavior:motion()?'smooth':'auto'});$('#near tr.selected button')?.focus({preventScroll:true})}
 $('#follow').onclick=()=>go('network',{q:short(pick.n)})
 let sorted
 $('#csv').onclick=()=>{
   const lines=[['中心公司','近邻公司','原始名次','反向名次','原距离','组内试排名','试调距离',...u.groups],...sorted.map((r,j)=>[stock(i)[0],stock(r.n)[0],r.k,r.b,r.d,j+1,fmt(r.now,6),...w.map(v=>fmt(v/w.reduce((a,b)=>a+b),6))])]
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+lines.map(l=>l.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download='洞见-'+short(i)+'-近邻.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
 }
 const draw=()=>{
   const xy=k=>{let a=k*Math.PI/5;return [50+[0,25,36,36,25,0,-25,-36,-36,-25][k],50-39*Math.cos(a)]}
   $('#map').innerHTML=`<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    ${rows.map((r,k)=>{let [x,y]=xy(k);return `<line data-edge="${r.k}" vector-effect="non-scaling-stroke" x1="50" y1="50" x2="${x}" y2="${y}" stroke="${r.b<=10?'#7b9dc4':'#a9bdd3'}" stroke-width="1.3" stroke-dasharray="${r.b<=10?'none':'5 4'}"/>`}).join('')}</svg>
    <div class="node core">${name(i)}<small>${short(i)}</small></div>
    ${rows.map((r,k)=>{const [x,y]=xy(k);return `<button class="node ${r===pick?'active':''}" data-pick="${r.k}" aria-pressed="${r===pick}" style="left:${x}%;top:${y}%">${name(r.n)}<small>第 ${r.k} 名</small></button>`}).join('')}`
   on('.node[data-pick]',el=>select(+el.dataset.pick))
 }
 function select(k){
    pick=rows[k-1];$('#outside')?.remove();rememberStock('network',short(i),new URLSearchParams({q:short(i),peer:short(pick.n)}));history.replaceState(null,'','#network?q='+short(i)+'&peer='+short(pick.n));show()
 }
 function show(){
    document.querySelectorAll('[data-pick]').forEach(node=>{
      const k=+node.dataset.pick,active=k===pick.k
      node.setAttribute('aria-pressed',String(active))
      node.classList.toggle('active',active)
      $('#map [data-edge="'+k+'"]').classList.toggle('active',active)
    })
    const sum=w.reduce((a,b)=>a+b),norm=w.map(v=>v/sum),changed=w.some((v,j)=>v!==u.weights[j])
    document.querySelectorAll('[data-w]').forEach((el,j)=>{
      el.style.setProperty('--fill',el.value/100+'%')
      el.setAttribute('aria-valuetext',pct(el.value/10000,2)+'，归一化占比 '+pct(norm[j],1))
    })
    $('#reset').disabled=!changed
    for(const r of rows)r.now=changed?Math.sqrt(Math.max(0,2-2*norm.reduce((s,a,j)=>s+a*r.x[j],0))):r.d
    sorted=rows.slice().sort((a,b)=>a.now-b.now||a.k-b.k)
    const vals=norm.map((v,j)=>v*pick.x[j]),strong=vals.indexOf(Math.max(...vals)),pos=sorted.indexOf(pick)+1
    $('#pair').innerHTML=`${name(i)} <span class="sub">与</span> ${name(pick.n)}`
    $('#numbers').innerHTML=metrics([['学习距离',fmt(pick.d,4)],['正向 / 反向',pick.k+' / '+pick.b],['试调距离',fmt(pick.now,4),'gain']])
    vals.forEach((v,j)=>{$('#w'+j).textContent=pct(norm[j],1);const el=$('#g'+j);el.textContent=signed(v,3);el.className=v>0?'gain':v<0?'loss':'sub'})
    $('#detail').innerHTML=`<b>${pick.b<=10?'双向近邻':'单向近邻'}</b>　${vals[strong]>0?u.groups[strong]+'对拉近距离的贡献最大。':'当前没有正向贡献。'}${changed?'试调后在这十家中排第 '+pos+'，图上仍标原始名次。':'正值拉近，负值拉远。拖动滑块可查看组内排名变化。'}`
    $('#follow').textContent='以'+stock(pick.n)[1]+'为中心查看'
    const horizontal=$('#near .tablewrap')?.scrollLeft||0
    const key=$('#near button:focus')?.closest('tr')?.dataset.sel
    $('#near').innerHTML=table(['公司','代码','全市场名次','反向名次','关系','学习距离','试调距离','组内试排名'],sorted.map((r,j)=>`<tr class="click ${r===pick?'selected':''}" data-sel="${r.k}"><td><button>${name(r.n)}</button></td><td>${stock(r.n)[0]}</td><td>${r.k}</td><td>${r.b}</td><td>${r.b<=10?'双向':'单向'}</td><td>${fmt(r.d,4)}</td><td>${fmt(r.now,4)}</td><td>${j+1}</td></tr>`).join(''))
    $('#near .tablewrap').scrollLeft=horizontal
    if(key)$('#near [data-sel="'+key+'"] button').focus({preventScroll:true})
    on('[data-sel]',el=>{
      select(+el.dataset.sel)
      const r=$('#pair').getBoundingClientRect()
      if(r.top<58||r.bottom>innerHeight)$('#pair').scrollIntoView({block:'center',behavior:motion()?'smooth':'auto'})
    })
 }
 document.querySelectorAll('[data-w]').forEach(el=>el.oninput=()=>{
    let j=+el.dataset.w;w[j]=+el.value/10000
    if(!w.some(t=>t>0)){el.value=1;w[j]=.0001}
    show()
 })
 $('#reset').onclick=()=>{w=u.weights.slice();document.querySelectorAll('[data-w]').forEach((el,j)=>el.value=Math.round(10000*w[j]));show()}
 function trace(k,over){
   for(const target of ['edge','pick','sel'])document.querySelector('[data-'+target+'="'+k+'"]')?.classList.toggle('traced',over)
 }
 for(const box of [$('#map'),$('#near')]){
   for(const event of ['pointerover','pointerout','focusin','focusout'])box.addEventListener(event,e=>{
     const el=e.target.closest('[data-pick],[data-sel]')
     if(!el||el.contains(e.relatedTarget))return
     trace(el.dataset.pick||el.dataset.sel,event==='pointerover'||event==='focusin')
   })
 }
 $('#map').onkeydown=e=>{
   const k=+e.target.dataset.pick
   if(!k||!['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(e.key))return
   e.preventDefault()
   const next=(k+(e.key==='ArrowRight'||e.key==='ArrowDown'?10:8))%10+1
   $('[data-pick="'+next+'"]').focus({preventScroll:true})
 }
 draw();show()
}

const palette=['#1764dc','#da8720','#0b9774','#8a61bb']
function plot(dates,lines,format,subtitle=''){
 const el=$('#chart'),W=Math.max(330,el.clientWidth),H=W>650?305:250,L=64,T=22,R=13,B=H-37
 const values=lines.flatMap(line=>line[1]).filter(Number.isFinite)
 let lo=Math.min(...values),hi=Math.max(...values),pad=(hi-lo)*.12||.05
 lo-=pad;hi+=pad
 const x=i=>L+i*(W-L-R)/(dates.length-1),y=v=>B-(v-lo)*(B-T)/(hi-lo)
 const grid=Array.from({length:5},(_,i)=>{let v=lo+i*(hi-lo)/4;return `<path d="M${L} ${y(v)}H${W-R}" stroke="#e5ebf4"/><text x="${L-7}" y="${y(v)+5}" text-anchor="end">${format(v,true)}</text>`}).join('')
 const cnt=W<540?3:5
 const axis=Array.from({length:cnt},(_,k)=>{let i=Math.round(k*(dates.length-1)/(cnt-1));return `<text x="${x(i)}" y="${H-6}" text-anchor="${!k?'start':k===cnt-1?'end':'middle'}">${dates[i].slice(0,7)}</text>`}).join('')
 el.innerHTML=`<div class="legend">${lines.map(([label,ar],j)=>`<span class="keyline"><i style="background:${palette[j]}"></i>${label} <b>${format(ar.at(-1))}</b></span>`).join('')}</div>
 <div class="plot" tabindex="0" aria-label="走势图，可按左右方向键查看日期"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${lines.map(l=>l[0]).join('与')}走势图">${grid}${axis}
 ${lo<=0&&hi>=0?`<path d="M${L} ${y(0)}H${W-R}" stroke="#bccbdc" stroke-dasharray="3 4"/>`:''}
 ${lines.map(([,ar],j)=>`<polyline fill="none" stroke="${palette[j]}" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" points="${ar.map((v,i)=>x(i)+','+y(v)).join(' ')}"/>`).join('')}
 <g id="cross"></g></svg><div class="tip"></div></div><small>${subtitle}</small>`
 let k=dates.length-1
 const svg=el.querySelector('svg'),tip=el.querySelector('.tip'),box=el.querySelector('.plot')
 const read=i=>{
  k=Math.max(0,Math.min(dates.length-1,i))
  $('#cross').innerHTML=`<path d="M${x(k)} ${T}V${B}" stroke="#90a9c9" stroke-dasharray="3 3"/>`+lines.map(([,ar],j)=>`<circle cx="${x(k)}" cy="${y(ar[k])}" r="4" fill="${palette[j]}" stroke="white"/>`).join('')
  tip.innerHTML=`<b>${dates[k]}</b>`+lines.map(([name,ar],j)=>`<div><i style="background:${palette[j]}"></i>${name}<strong>${format(ar[k])}</strong></div>`).join('')
  tip.style.display='block';tip.style.left=(x(k)<W*.55?'auto':'8px');tip.style.right=x(k)<W*.55?'8px':'auto'
 }
 svg.onpointermove=svg.onpointerdown=e=>{const t=svg.getBoundingClientRect();read(Math.round(((e.clientX-t.left)*W/t.width-L)/(W-R-L)*(dates.length-1)))}
 box.onfocus=()=>read(k)
 box.onkeydown=e=>{
   if(e.key==='Escape'){box.blur();return}
   const i={ArrowLeft:k-1,ArrowRight:k+1,Home:0,End:dates.length-1}[e.key]
   if(i!=null){e.preventDefault();read(i)}
 }
 box.onblur=()=>{tip.style.display='none';el.querySelector('#cross').innerHTML=''}
 box.onpointerleave=e=>{if(e.pointerType!=='touch')box.onblur()}
}
async function historyPage(params,id){
 const a=await data('history');if(revision!==id)return
 const pair=a.find(p=>p.a.slice(0,6)===(params.get('q')||'600519'))
 if(!pair){app.innerHTML='<div class="state">该公司未纳入六组双股复盘。<a href="#history">查看复盘样本</a></div>';return}
 const r=pair.rows
 rememberStock('history',pair.a.slice(0,6),params)
 const centre=idx(pair.a),frame=await data('network-'+String(Math.floor(centre/u.step)).padStart(2,'0'))
 if(revision!==id)return
 const inTop=frame[centre%u.step].some(([n])=>stock(n)[0]===pair.b)
 const active=r.filter(m=>m.change!=null&&m.delta!=null&&Math.abs(m.delta)>=.025),aligned=m=>m.delta*m.change<0
 const matches=active.filter(aligned).length
 app.innerHTML=`<div class="line"><div class="tools"><h1>双股复盘</h1><span class="sub">22 个信号月</span></div>
 <select id="case" aria-label="选择公司对">${opts(a.map(p=>[p.a,ref(p.a)+' 与 '+ref(p.b)]),pair.a)}</select></div>
 <div class="layout"><section class="panel pad"><div class="row"><h2>${ref(pair.a)} 与 ${ref(pair.b)}</h2><a class="sub" href="#network?q=${pair.a.slice(0,6)}${inTop?'&peer='+pair.b.slice(0,6):''}">${inTop?'查看当前配对':ref(pair.b)+'未入当前前十 · 查看近邻'}</a></div>
 ${metrics([['互为前十',r.filter(m=>m.left&&m.right).length+' / '+r.length],['距离明显变化',active.length+' 次'],['后续变化符合',matches+' / '+active.length]])}
 <div id="chart"></div></section><section class="panel pad"><h2>方向判断</h2>
 <p class="sub section">与三个月前比，距离至少变化 0.025 才判断方向。距离缩短后相关提高，或距离拉长后相关下降，记为符合。</p>
 ${metrics([['距离缩短后相关提高',active.filter(m=>m.delta<0&&aligned(m)).length+' / '+active.filter(m=>m.delta<0).length],['距离拉长后相关下降',active.filter(m=>m.delta>0&&aligned(m)).length+' / '+active.filter(m=>m.delta>0).length]])}
 <div class="note">全市场逐对核验中，方向符合率为 <b>46.70%</b>，同期始终判断相关下降为 <b>50.32%</b>。数字按月等权，与交易胜率无关。</div>
 <h3 class="section">最近一次已完成观察</h3>
 ${metrics([['信号日',r.at(-1).day],['兑现日',r.at(-1).end]])}
 <a class="sub" href="report.html">阅读完整研究设计</a></section></div>
 <section class="panel section"><div class="row thead"><h2>逐月明细</h2><span class="sub">仅保留前十名次，未入榜用横线表示</span></div>
 ${table(['信号日','距离','随后相关','正向 / 反向','距离变化','相关变化','是否符合','兑现日'],r.slice().reverse().map(m=>`<tr><td>${m.day}</td><td>${fmt(m.distance,4)}</td><td>${fmt(m.outcome)}</td><td>${m.left||'—'} / ${m.right||'—'}</td><td>${m.delta==null?'—':signed(m.delta,3)}</td><td>${m.change==null?'—':signed(m.change,3)}</td><td>${!active.includes(m)?'—':aligned(m)?'符合':'未符合'}</td><td>${m.end}</td></tr>`).join(''))}</section>`
 $('#case').onchange=e=>go('history',{q:e.target.value.slice(0,6)})
 renderPlot=()=>plot(r.map(m=>m.day),[['学习距离',r.map(m=>m.distance)],['随后 20 日去市场相关',r.map(m=>m.outcome)]],(v,axis)=>fmt(v,axis?2:3),'横轴按信号日排列。相关在后续 20 个交易日结束后才可知。')
 renderPlot()
}
async function indices(params,id){
 const prev=$('.library .tablewrap'), from=prev?.scrollTop
 const focused=prev?.contains(document.activeElement)
 const lib=await data('indices');if(id!==revision)return
 const items=lib.items,r=items.find(v=>v.id===params.get('key'))||items.find(v=>v.id==='asd30')
 currentIndex=r.id
 const mother=r.id.replace(/^eq/,'')
 if(!r.nav)currentAllocation={key:mother,basis:r.id.startsWith('eq')?'equal':currentAllocation.basis}
 updateNav()
 app.innerHTML=`<div class="line"><div class="tools"><h1>指数库</h1><span class="sub">7 条公开指数　·　13 条自编规则</span></div><select aria-label="选择指数" id="choose">${opts(items.map(v=>[v.id,v.name]),r.id)}</select></div>
 <div class="layout library"><section class="panel"><div class="row thead"><h2>区间表现</h2><span class="sub">2025-01-02 至 2026-12-11</span></div>
 ${table(['指数','类别','数量','累计收益','最大回撤'],items.map(v=>`<tr class="click ${r===v?'selected':''}" aria-selected="${r===v}" data-index="${v.id}"><td><button>${v.name}</button><small>${v.code}</small></td><td>${v.kind}</td><td>${v.n}</td><td class="${tone(v.total)}">${pct(v.total)}</td><td>${pct(v.drawdown,1)}</td></tr>`).join(''))}</section>
 <section class="panel pad"><div class="row"><div class="tools"><h2>${r.name}</h2><span class="tag">${r.nav?'自编规则':'公开指数'}</span></div>${r.nav?`<select id="compare" aria-label="叠加对比"><option value="">不叠加</option>${opts(items.filter(v=>v.nav&&v!==r).map(v=>[v.id,v.name]),params.get('compare')??(r.id==='asd30'?'maotai30':r.id==='maotai30'?'asd30':''))}</select>`:''}</div>
 <p class="sub">${r.about}</p>
 ${metrics([['累计收益',pct(r.total),tone(r.total)],['最大回撤',pct(r.drawdown)],['年化波动',pct(r.vol)]])}
 <div id="chart"></div>
 ${r.anchor?`<div class="note section">与参照股 <b>${ref(r.anchor.code)}</b> 的关系　<a href="#network?q=${r.anchor.code.slice(0,6)}">打开图谱</a>
 ${metrics([['日收益相关',fmt(r.anchor.raw)],['去市场相关',fmt(r.anchor.net)],['调样平均保留',pct(r.anchor.retention,1)]])}
 参照股不纳入指数。按季度从当时合格的公司中选出 30 只等权配置。首次选样使用当时可用的 60 日相关。</div>`:''}
 ${!r.nav?`<div class="note">公开基准仅展示区间汇总，不提供历史点位。增强实验采用${refIndex(mother)}的成分股，起始权重${currentAllocation.basis==='equal'?'为等权':'按流通市值近似'}，与公开指数口径有别。</div><a class="full" href="#allocation?${new URLSearchParams(currentAllocation)}">查看指数增强</a>`:''}
 <div class="sub section">最近调样生效日　${r.trade}　·　区间内共 ${r.count} 期</div>
 </section></div>
 ${r.rotations?`<section class="panel section"><div class="row thead"><h2>调样记录</h2><span class="sub">每期 30 家</span></div>${table(['信号日','生效日','保留比例','新进','移出'],r.rotations.slice().reverse().map(f=>`<tr><td>${f.day}</td><td>${f.trade}</td><td>${pct(f.retained,1)}</td><td>${f.added}</td><td>${f.removed}</td></tr>`).join(''))}</section>`:''}`
 const viewport=$('.library .tablewrap'),sel=viewport.querySelector('.selected')
 if(from!=null)viewport.scrollTop=from
 const bounds=viewport.getBoundingClientRect(), row=sel.getBoundingClientRect()
 if(row.top<bounds.top+36||row.bottom>bounds.bottom)
   viewport.scrollTop+=row.top-bounds.top-(viewport.clientHeight-row.height)/2
 if(focused)sel.querySelector('button').focus({preventScroll:true})
 on('[data-index]',el=>go('indices',{key:el.dataset.index}))
 $('#choose').onchange=e=>go('indices',{key:e.target.value})
 if(r.nav){
   renderPlot=()=>{
     const series=[r,items.find(v=>v.id===$('#compare').value)].filter(Boolean)
     plot(lib.dates,series.map(v=>[v.name,v.nav.map(n=>n-1)]),(v,axis)=>pct(v,axis?0:2),'理论累计收益，未扣交易费用。曲线每五个交易日取一点，指标按日计算。')
   }
   $('#compare').onchange=()=>{
     const next=new URLSearchParams({key:r.id,compare:$('#compare').value})
     history.replaceState(null,'','#indices?'+next)
     renderPlot()
   };renderPlot()
 }
}

async function allocation(params,id){
 const ds=await data('allocation')
 if(id!==revision)return
 const choices=[['300','沪深300'],['500','中证500'],['50','上证50'],['800','中证800']]
 const q=ds.find(d=>d.index===(params.get('key')||'300')&&d.basis===(params.get('basis')||'equal'))||ds[0]
 currentAllocation={key:q.index,basis:q.basis}
 if(currentIndex!==q.index&&!(currentIndex==='eq'+q.index&&q.basis==='equal'))currentIndex=q.index
 updateNav()
 const labels={signal:'仅近邻信号',both:'信号与调仓',plain:'两项关闭',allocation:'仅关系调仓'}
 const s=q.paths.signal,b=q.paths.both,months=q.months.slice(0,-1)
 app.innerHTML=`<div class="line"><div class="tools"><h1>指数增强</h1><a href="#indices?key=${currentIndex}">查看指数库</a></div><div class="tools">${tabs(choices,q.index,'base')}<select id="basis" aria-label="起始权重">${opts([['equal','成分等权'],['float','流通市值近似']],q.basis)}</select></div></div>
 <div class="layout"><section class="panel pad"><div class="row"><h2>关系调仓的增量</h2><span class="sub">2025-01-02 至 2026-12-11</span></div>
 ${metrics([['累计收益变化',bp(b.total-s.total),tone(b.total-s.total)],['跟踪误差变化',bp(b.tracking-s.tracking)],['收益改善月数',months.filter(r=>r.both>r.signal).length+' / '+months.length]])}
 <div id="chart"></div></section>
 <section class="panel pad"><div class="row"><h2>如何比较</h2><span class="tag">1 亿元　·　行业内调整</span></div>
 <p class="sub">保留近邻选股信号，对比启用调仓前后。若多只相似股票已被同时超配，调仓会在同行业内重新分配权重，维持原来的主动投入。</p>
 ${metrics([['平均转移权重',pct(q.average.moved)],['基准收益',pct(q.benchmark)],['完整月份',months.length+' 个月']])}
 <div class="note"><b>相对公开指数的年化跟踪误差</b><br>${pct(s.tracking,4)} 调整至 ${pct(b.tracking,4)}<br><br><b>相对同规则参照的年化跟踪误差</b><br>${pct(s.relativeTE,4)} 调整至 ${pct(b.relativeTE,4)}</div>
 <p class="mini section">同规则参照与策略使用相同的交易及成本假设。缺少公开指数逐期官方权重，仅可近似比较。1 bp 等于 0.01 个百分点。</p></section></div>
 <section class="panel section"><div class="row thead"><h2>四组独立模拟</h2><span class="sub">其他四个因子的配比不变</span></div>
 ${table(['组合','扣费累计收益','对基准的超额','对指数跟踪误差','对参照跟踪误差','双边换手','费用 / 初始资金'],['plain','signal','allocation','both'].map(k=>{let p=q.paths[k];return `<tr class="${k==='both'?'selected':''}"><td>${labels[k]}</td><td class="${tone(p.total)}">${pct(p.total,4)}</td><td>${signed(100*(p.total-q.benchmark),3)} 个百分点</td><td>${pct(p.tracking,4)}</td><td>${pct(p.relativeTE,4)}</td><td>${fmt(p.turnover)} 倍</td><td>${pct(p.cost,3)}</td></tr>`}).join(''))}
 <div class="pad sub">单边佣金 1 bp，最低 5 元，过户费 0.1 bp，卖方印花税 5 bp，单边滑点 5 bp。单股上限为上日成交额的 1%。末日按收盘估值。<a href="report.html">查看核验报告</a></div></section>
 <section class="panel section"><div class="row thead"><h2>分月收益</h2><span class="sub">末月未完结，未计入改善月数</span></div>${table(['月份','基准','仅信号','信号与调仓','调仓增量'],q.months.slice().reverse().map(r=>`<tr><td>${r.label}</td><td>${pct(r.benchmark)}</td><td>${pct(r.signal)}</td><td>${pct(r.both)}</td><td class="${tone(r.both-r.signal)}">${bp(r.both-r.signal)}</td></tr>`).join(''))}</section>`
 on('[data-base]',el=>go('allocation',{key:el.dataset.base,basis:q.basis}))
 $('#basis').onchange=e=>go('allocation',{key:q.index,basis:e.target.value})
 renderPlot=()=>plot(q.dates,['signal','both'].map(k=>[labels[k],q.nav[k].map(x=>x-1)]),(v,axis)=>pct(v,axis?0:2),'扣费累计收益，每五个交易日取一点。下表提供四组结果。')
 renderPlot()
}
function tour(){
 app.innerHTML=`<div class="line"><h1>研究说明</h1><a href="report.html">图谱与指数 · 8 页附录</a></div><article class="panel article">
 <h2>一家公司，该和谁比较？</h2>
 <p>在<a href="#network">关系图谱</a>里搜索名称或六位代码。按 2026 年 12 月 11 日收盘时的学习距离，展示 5,212 家公司各自最接近的十家。实线表示互为前十，虚线表示仅单向入榜。节点按原始名次沿圆周排列，线长不代表距离。</p>
 <h2>手调权重时，什么会变？</h2>
 <p>模型把 41 组坐标归为六类。每组内积乘以归一化权重，得到页面上的贡献。距离等于 √(2 − 2 × 各组贡献之和)。距离越小，两家越像。两家共同缺失的信息不产生正贡献。调节滑块只在该股票原有十家近邻内重排，保留全市场原始名次。未发布全量股票对矩阵。更换中心公司会恢复模型权重。</p>
 <h2>如何区分短期联动与定价变化？</h2>
 <p><a href="#recognition?q=002403">市场认知</a>以两组业务为参照。先看 9 月初筛，再核对 12 月的延续、去极端日和收入覆盖。方向切换只提供研究线索。<a href="#review?q=000333">收盘复盘</a>则固定期初名单，对比不同参照下的相对表现。前者看相关系数之差，后者看涨跌幅之差。</p>
 <p><a href="#recognition?q=000338&panel=weights">潍柴动力的电力设备估值权重</a>从 41.19% 增至 44.60%。其中 1.117 个百分点来自该业务自身，2.287 个百分点来自其余项目。短期股价联动增强，前十近邻数量差没有变化。仅凭这一家机构的调整，无法认定市场共识发生了变化。</p>
 <h2>找得准，能判断关系会变近吗？</h2>
 <p>2024 年末冻结权重，之后 22 个已兑现的信号月中，学习距离选出的近邻有 21 个月比原评分更同步。但距离变化预测单对股票后续相关变化的方向符合率仅 46.70%。<a href="#history">查看六组双股复盘</a>，区分长期相近和短期靠近。</p>
 <h2>加入关系调仓后，收益和风险如何变化？</h2>
 <p><a href="#indices">指数库</a>展示 7 条基准的区间统计和 13 条自编指数的理论走势。<a href="#allocation">指数增强</a>提供四组独立成交模拟。相同选股信号下，沪深 300 成分等权方案启用调仓后跟踪误差略降，累计收益少了 34.43 个基点。</p>
 <h2>在线版的使用范围</h2>
 <p>本页面读取固定日期的计算结果，不接入实时行情。研究终端的自编指数、任意双股逐期计算、重新训练和交易仿真需要本地环境。部分补充试验使用过同一段历史，不能当作新样本验证。结果仅供课程研究。</p>
 <p><a href="https://github.com/tyoukan1994/pku_quantllm_homework/tree/main/final">查看计算方法和结果表</a></p></article>`
}
const homeSigns=[
 '<path d="M9 10 17 17 28 7M18 18l10 9M17 18 7 28"/><circle cx="6" cy="7" r="4"/><circle cx="7" cy="28" r="4"/><circle cx="29" cy="7" r="4"/><circle cx="29" cy="28" r="4"/><circle cx="17.8" cy="17.6" r="6" class="fill"/>',
 '<path d="M4 8v22h28M7 23l7-9 7 4L31 6"/><path d="m7 14 7 6 7-9 10 11" class="alt"/><circle cx="31" cy="6" r="2.6" class="fill"/>',
 '<path d="M10 4H4v26h22v-5M10 4h21v21H10z"/><path d="M15 20v-5m5 5V9m6 11v-8" class="alt"/>',
 '<path d="M4 31h28M7 26v-6m7 6V15m7 11v-9m7 9V12"/><path d="m5 14 8-6 7 3 10-8m-7 0h7v7" class="alt"/>'
]
function home(){
 app.innerHTML=`<section class="hero">
  <div class="sky"></div><div class="front"><h1>洞见 · 股票关系研究</h1>
  <div id="lookup"></div>
  <div class="quick"><span>查看图谱</span><a href="#network?q=002403">爱仕达</a><a href="#network?q=000333">美的集团</a><a href="#network?q=600519">贵州茅台</a><small>沪深市场　2026.12.11</small></div></div></section>
  <div class="workLinks">${[['network?q=600519','关系图谱','5,212 家公司 · 调节权重'],['history','双股复盘','6 组股票 · 22 期观察'],['indices','指数库','7 条基准 · 13 条自编指数'],['allocation','指数增强','4 组母指数 · 8 种设置']].map(([url,title,detail],i)=>`<a class="panel" href="#${url}"><svg viewBox="0 0 36 36" aria-hidden="true">${homeSigns[i]}</svg><span><strong>${title}</strong><small>${detail}</small></span></a>`).join('')}</div>
  <div class="deskGrid"><section class="panel pad">
  <div class="row"><h2>股价跟哪项业务走得更近？</h2><a href="#recognition?q=002403">查看爱仕达</a></div>
  <p class="sub">爱仕达 · 机器人与家电的相关系数之差</p>
  <div class="miniChart">${[['基期','+0.306',.306],['发现期','−0.272',-.272],['复核期','−0.125',-.125]].map(([label,num,x])=>`<div><span>${label}</span><div><i style="${x>0?'left':'right'}:50%;width:${Math.abs(x)*135}%;background:var(${x>0?'--ib':'--ia'})"></i></div><strong>${num}</strong></div>`).join('')}</div>
  <p class="note">剔除三个极端日后，联动差缩至 −0.054，低于延续门槛。<a href="#recognition?q=002403&line=drop">核对稳健性</a></p></section>
  <section class="panel pad"><div class="row"><h2>比较参照组</h2><a href="#review?q=000333">收盘复盘</a></div>
  <p class="sub">美的集团 · 近 20 个交易日</p>
  ${metrics([['累计涨跌幅','+3.58%','up'],['相对近邻','−4.09','down'],['相对行业','+8.56','up']])}
  <p class="note">相对差单位为百分点，11 月 13 日固定名单。<a href="#review?q=000333&span=5">查看最近 5 日</a></p></section></div>
  <a class="panel weightLink" href="#recognition?q=000338&panel=weights"><strong>潍柴动力 · 电力设备</strong><span>同一机构估值权重</span><b>41.19%　→　44.60%</b><span>2026 年 8 月至 11 月</span><em>查看权重变化</em></a>`
 bindSearch(true)
}
const stockUrl=(target,code)=>'#'+target+'?'+(views.get(target+code)||'q='+code)
const studyPage=page=>params=>Studies.mount(app,page,params.toString(),u.stocks,stockUrl)
const pages={home:['首页',home],recognition:['市场认知',studyPage('recognition')],review:['收盘复盘',studyPage('review')],network:['关系图谱',network],history:['双股复盘',historyPage],indices:['指数库',indices],allocation:['指数增强',allocation],tour:['研究说明',tour]}
const refIndex=k=>({'300':'沪深300','500':'中证500','50':'上证50','800':'中证800'})[k]
const views=new Map()
let currentCompany='',currentAllocation={key:'300',basis:'equal'},currentIndex='',active='home'
function rememberStock(page,code,params){
 if(!/^\d{6}$/.test(code)||code==='688798'||u&&idx(code)<0)return
 currentCompany=code
 const next=new URLSearchParams({q:code})
 const allowed={recognition:['stage','line','panel','part','year','tab'],review:['span','rank'],network:['peer'],history:[]}
 for(const key of allowed[page])if(params.has(key))next.set(key,params.get(key))
 views.set(page+code,next.toString())
 updateNav()
}
function updateNav(page=active){
 active=page
 document.querySelectorAll('header nav a').forEach(a=>{
   const target=a.hash.slice(1).split('?')[0]
   let link='#'+target
   if(currentCompany&&(['network','recognition','review'].includes(target)||target==='history'&&['600519','002403','000333','600036','601318','600030'].includes(currentCompany)))
     link+='?'+(views.get(target+currentCompany)||'q='+currentCompany)
   if(target==='indices'&&currentIndex) link+='?key='+currentIndex
   if(target==='allocation'&&currentIndex) link+='?'+new URLSearchParams(currentAllocation)
   a.href=link
   a.classList.toggle('on',target===active)
   if(target===active){
     a.setAttribute('aria-current','page')
     const nav=a.parentElement
     if(nav.scrollWidth>nav.clientWidth)nav.scrollLeft=a.offsetLeft-nav.offsetLeft-(nav.clientWidth-a.clientWidth)/2
   }else a.removeAttribute('aria-current')
 })
}
async function route(){
 const id=++revision, [key,query]=location.hash.slice(1).split('?'),p=Object.hasOwn(pages,key)?key:'home'
 document.title=pages[p][0]+' · 洞见'
 const params=new URLSearchParams(query)
 if(['recognition','review'].includes(p))rememberStock(p,params.get('q')||'002403',params)
 if(p==='network')rememberStock(p,params.get('q')||'600519',params)
 updateNav(p)
 renderPlot=null
 const study=['recognition','review'].includes(p)
 Studies.closeLookup()
 if(!study)window.Studies?.close()
 const y=window.scrollY
 if(y>0&&(app.dataset.view!==p||app.dataset.company!==(params.get('q')||'')))window.scrollTo(0,0)
 if(app.dataset.view!==p) {
   app.getAnimations().forEach(a=>a.cancel())
   if(motion())app.animate([{opacity:.65},{opacity:1}],{duration:135,easing:'ease-out'})
 }
 app.dataset.view=p
 app.dataset.company=new URLSearchParams(query).get('q')||''
 const previous=document.activeElement?.closest('main select,main button[data-base],main .switch button')
 const focusKey=previous?.id||previous?.dataset?.base||previous?.dataset?.code
 const timer=setTimeout(()=>{if(id===revision&&!study)app.innerHTML='<div class="state">正在读取研究结果…</div>'},300)
 try{
  if(['network','history','indices','home','recognition','review'].includes(p))u=await data('universe')
  if(id===revision)await pages[p][1](new URLSearchParams(query),id)
  if(id===revision&&focusKey&&!study&&document.activeElement===document.body){
   const control=previous.id?document.getElementById(focusKey):previous.dataset.code?$('.switch .on'):document.querySelector('[data-base="'+focusKey+'"]')
   control?.focus({preventScroll:true})
  }
 }catch(e){if(id===revision){window.Studies?.close();app.innerHTML='<div class="state">本页未能载入。请通过在线地址或本机 HTTP 服务打开。 <button id="retry">重试</button>　<a href="report.html">阅读报告</a></div>';$('#retry').onclick=route}}
 finally{clearTimeout(timer)}
}
const motion=()=>!matchMedia('(prefers-reduced-motion:reduce)').matches
document.addEventListener('keydown',e=>{
 const group=e.target.closest('.tabs,.switch')
 if(!group||!e.target.matches('button')||e.altKey||e.metaKey||e.ctrlKey)return
 const buttons=[...group.querySelectorAll('button:not(:disabled)')]
 const at=buttons.indexOf(e.target)
 const to={ArrowLeft:at-1,ArrowRight:at+1,Home:0,End:buttons.length-1}[e.key]
 if(to==null)return
 e.preventDefault()
 const next=buttons[(to+buttons.length)%buttons.length]
 next.focus({preventScroll:true});next.click()
})
let debounce
window.addEventListener('resize',()=>{clearTimeout(debounce);debounce=setTimeout(()=>renderPlot?.(),90)})
window.addEventListener('hashchange',route)
route()
