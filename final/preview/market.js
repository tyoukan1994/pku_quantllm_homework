'use strict'
let bannerTimer,lastPair='',menuDelay
const indexViews=new Map(),bookStates=new Map()
const compact=()=>matchMedia('(max-width:920px)').matches
const guidance={
 stocks:'按代码或区间表现查找公司，点星标加入自选。',
 network:'距离越小，两家公司越相似。点选近邻可查看各项贡献。',
 recognition:'比较股价与两项业务的联动，再核对收入和估值证据。',
 review:'比较个股与参照组的区间涨跌幅，判断相对强弱。',
 history:'选择两只股票，对照相同区间的涨跌幅和近邻排名。',
 indices:'查看指数区间表现。自编指数可叠加另一条曲线。',
 allocation:'固定选股信号，比较启用关系调仓前后的收益和风险。',
 tour:'按研究问题查阅计算方法、判断依据和适用范围。'
}
function closeMenu(){
 clearTimeout(menuDelay)
 document.querySelectorAll('header .family').forEach(el=>{
   el.firstElementChild.setAttribute('aria-expanded','false')
   el.lastElementChild.hidden=true
 })
 $('#navButton').setAttribute('aria-expanded','false')
 $('#mainNav').classList.remove('expanded')
}
function initMenu(){
 const trigger=$('#navButton'),nav=$('#mainNav')
 function openMenu(group){
   clearTimeout(menuDelay)
   nav.querySelectorAll('.family').forEach(el=>{
     const show=group===el
     el.firstElementChild.setAttribute('aria-expanded',String(show))
     el.lastElementChild.hidden=!show
   })
 }
 trigger.setAttribute('aria-label','栏目菜单')
 trigger.onclick=()=>{
   if(nav.classList.contains('expanded'))return closeMenu()
   nav.classList.add('expanded');trigger.setAttribute('aria-expanded','true')
   openMenu(nav.querySelector('.family.current'))
 }
 for(const el of nav.querySelectorAll('.family')){
   const button=el.firstElementChild
   button.onclick=e=>openMenu((compact()||e.detail===0)&&!el.lastElementChild.hidden?null:el)
   el.onpointerenter=e=>{if(!compact()&&e.pointerType==='mouse')openMenu(el)}
   el.onpointerleave=e=>{if(!compact()&&e.pointerType==='mouse')menuDelay=setTimeout(()=>openMenu(null),185)}
   el.onkeydown=e=>{
     const links=[...el.querySelectorAll('a')]
     if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(compact()){closeMenu();trigger.focus()}else{openMenu(null);button.focus()}return}
     if(!['ArrowDown','ArrowUp'].includes(e.key))return
     e.preventDefault();openMenu(el)
     const delta=e.key==='ArrowDown'?1:-1,at=links.indexOf(e.target)
     links[at<0?(delta===1?0:links.length-1):(at+links.length+delta)%links.length].focus()
   }
 }
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('header'))closeMenu()})
 document.addEventListener('focusin',e=>{
   if(!e.target.closest('header'))closeMenu()
   else if(!compact()&&!e.target.closest('.family .dropdown'))openMenu(null)
 })
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('expanded')){closeMenu();trigger.focus()}else if(e.key==='Escape'&&nav.querySelector('[aria-expanded=true]')){openMenu(null)}})
 nav.addEventListener('click',e=>{
   const a=e.target.closest('a')
   if(a){closeMenu();if(location.hash===a.hash)window.scrollTo(0,0)}
 })
 matchMedia('(max-width:920px)').addEventListener('change',closeMenu)
}
function getList(key){
 try{const value=JSON.parse(localStorage.getItem('dongjian-'+key)||'[]');return Array.isArray(value)?value.filter(v=>typeof v==='string'):[]}catch{return []}
}
function keep(key,values){
 try{localStorage.setItem('dongjian-'+key,JSON.stringify(values))}catch{}
}
function recordVisit(code){
 if(!u||idx(code)<0)return
 const sym=stock(idx(code))[0]
 keep('recent',[sym,...getList('recent').filter(v=>v!==sym)].slice(0,40))
}
function starButton(i){
 const on=getList('favorites').includes(stock(i)[0])
 return `<button data-star="${i}" aria-pressed="${on}" aria-label="${on?'移出自选':'加入自选'}" title="${on?'移出自选':'加入自选'}"><svg width="17" height="17" aria-hidden="true" viewBox="0 0 24 24" fill="${on?'currentColor':'none'}" stroke="currentColor" stroke-width="1.7"><path d="M12 2 15 8.5 22 9.5 17 14.5 18 22 12 18.3 6 22 7 14.5 2 9.5 9 8.5Z"/></svg></button>`
}
function bindStars(refresh){
 on('[data-star]',el=>{
   const i=+el.dataset.star,sym=stock(i)[0],f=getList('favorites')
   keep('favorites',f.includes(sym)?f.filter(v=>v!==sym):[sym,...f])
   if(refresh)refresh()
   else el.outerHTML=starButton(i)
   if(!refresh)bindStars()
   $('[data-star="'+i+'"]')?.focus({preventScroll:true})
 })
}
const toPct=x=>x==null?'—':signed(Math.sign(x)*Math.round(Math.abs(x)/100)/100)+'%'
const toGap=(x,y)=>x==null||y==null?'—':toPct(x-y).slice(0,-1)
const reviewAt=async i=>{const {step}=await data('review');return (await data('review-'+Math.floor(i/step)))[i%step][0]}
const topTen=async i=>(await data('network-'+String(Math.floor(i/u.step)).padStart(2,'0')))[i%u.step]
async function reviewAll(){
 const {step}=await data('review')
 return (await Promise.all(Array.from({length:Math.ceil(u.stocks.length/step)},(_,j)=>data('review-'+j)))).flat()
}
async function comparable(){
 const {parts,names}=await data('confirmed')
 const batches=await Promise.all(Array.from({length:parts},(_,k)=>data('confirmed-'+k)))
 return {names,rows:Object.assign({},...batches)}
}
async function universe(params,id,target='stocks'){
 const graph=target==='network',compare=target==='review',research=target==='recognition',to=target==='stocks'?'network':target
 const paired=target==='stocks'&&params.get('for')==='pair'
 const dest=s=>paired?'#history?q='+s:stockUrl(to,s)
 const report=research?await comparable():null
 const rows=research?null:graph?(await Promise.all(Array.from({length:Math.ceil(u.stocks.length/u.step)},(_,i)=>data('network-'+String(i).padStart(2,'0'))))).flat():await reviewAll()
 if(id!==revision)return
 const saved=bookStates.get(target)
 const size=18
 let scope=['all','watch','recent'].includes(params.get('scope'))?params.get('scope'):'all'
 let page=0,key='code',down=false
 if(saved&&(!params.has('scope')||params.get('scope')===saved.scope))({page,key,down,scope}=saved)
 const cols=graph?['学习距离','反向名次','双向近邻数']:compare?['20 日涨跌幅','相对近邻','相对行业']:research?['基期','发现期','复核期']:['5 日','10 日','20 日']
 const stats=i=>{
   if(graph)return [rows[i][0][2]/1e7,rows[i][0][1],rows[i].filter(x=>x[1]<=10).length]
   if(compare){
     const [x,n,g]=rows[i][0][2]
     return [x,x!=null&&n!=null?x-n:null,x!=null&&g!=null?x-g:null]
   }
   return research?report.rows[short(i)]?.stats.map(t=>t.g):rows[i]?.[0].map(t=>t[0])
 }
 app.innerHTML=`<div class="line"><div class="tools">${lineTitle(pages[target][0],guidance[target])}</div><div class="filter"><input id="filter" aria-label="筛选股票" type="search" placeholder="输入代码、简称${research?'或业务':''}筛选"></div></div>
 <div class="book"><div class="row shelf">${tabs([['all',research?'业务对照':'全部股票'],['watch','我的自选'],['recent','最近浏览']],scope,'universe','股票范围')}<span id="range"></span></div>
 <div class="smallprint">${graph?'第一近邻按学习距离选取，双向近邻数统计前十中互相入榜的公司。':compare?'相对差值以百分点计。':research?'调整后联动差为右侧业务减左侧业务。搜索可查未入样公司。':'区间累计涨跌幅，截至 '+u.day+'。'}　${paired?'点击公司作为第一只股票':'点击公司查看'+pages[to][0]}</div>
 <div id="board"></div><div class="paging"><button id="backPage">上一页</button><label>第 <select id="pageNo" aria-label="页码"></select> 页</label><button id="nextPage">下一页</button></div></div>`
 if(saved)$('#filter').value=saved.needle
 $('#filter').onkeydown=e=>{
   if(e.key==='Enter'&&!e.isComposing&&$('#filter').value.trim()&&$('#board a'))$('#board a').click()
 }
 function refresh(){
   const needle=$('#filter').value.trim().normalize('NFKC').toUpperCase()
   const codes=scope==='all'?u.stocks.map((_,i)=>i):getList(scope==='watch'?'favorites':'recent').map(idx).filter(i=>i>=0)
   const list=[]
   for(const i of codes){
     const info=report?.rows[short(i)]
     if(research&&!info&&scope==='all'&&!needle)continue
     const label=info?info.keys.map(k=>report.names[k]).join(' / '):''
     if(needle&&!(stock(i).join(' ')+label).normalize('NFKC').toUpperCase().includes(needle))continue
     list.push({i,label,values:stats(i)||[]})
   }
   if(key!=='code'||scope==='all'||down)list.sort((a,b)=>{
     const l=key==='code'?+short(a.i):a.values[+key],r=key==='code'?+short(b.i):b.values[+key]
     if(l==null||r==null)return Number(l==null)-Number(r==null)
     return (down?-1:1)*(l-r)||a.i-b.i
   })
   const n=Math.max(1,Math.ceil(list.length/size));page=Math.min(page,n-1)
   bookStates.set(target,{page,key,down,scope,needle:$('#filter').value})
   $('#range').textContent=list.length.toLocaleString('en-US')+' 家'
   const sort=(k,t)=>`<button data-sort="${k}">${t}</button>`
   $('#board').innerHTML=list.length?table(['自选',sort('code','代码'),'公司',...(graph?['第一近邻']:research?['业务参照']:[]),...cols.map((t,i)=>sort(i,t))],list.slice(page*size,(page+1)*size).map(({i,label,values})=>{
     return `<tr class="click" data-firm="${i}"><td>${starButton(i)}</td><td>${stock(i)[0]}</td><td><a href="${dest(short(i))}">${name(i)}</a></td>${graph?'<td>'+name(rows[i][0][0])+'</td>':research?'<td>'+esc(label||'未纳入')+'</td>':''}${cols.map((_,j)=>`<td class="${research||graph?'':tone(values[j])}">${graph?(j?values[j]:fmt(values[0],4)):compare&&j?(values[j]==null?'—':toPct(values[j]).slice(0,-1)):research?(values[j]==null?'—':signed(values[j],3)):toPct(values[j])}</td>`).join('')}</tr>`
   }).join('')):`<p class="blank">${needle?'未找到匹配的股票。':scope==='watch'?'还没有自选股。点击股票旁的星标即可添加。':'还没有浏览记录。'}</p>`
   document.querySelectorAll('[data-sort]').forEach(b=>b.parentElement.setAttribute('aria-sort',key===b.dataset.sort?down?'descending':'ascending':'none'))
   on('[data-sort]',b=>{down=key===b.dataset.sort?!down:true;key=b.dataset.sort;page=0;refresh();$('[data-sort="'+key+'"]').focus({preventScroll:true})})
   bindStars(refresh)
   document.querySelectorAll('[data-firm]').forEach(el=>el.onclick=e=>{if(!e.target.closest('button,a'))location.hash=dest(short(+el.dataset.firm))})
   $('#pageNo').innerHTML=opts(Array.from({length:n},(_,i)=>[String(i),i+1]),String(page))
   $('#backPage').disabled=!page;$('#nextPage').disabled=page>=n-1
   $('.paging').hidden=n<2
 }
 function move(j){page=j;refresh();$('.book').scrollIntoView({block:'start'})}
 $('#filter').oninput=()=>{page=0;refresh()}
 $('#pageNo').onchange=e=>move(+e.target.value);$('#backPage').onclick=()=>move(page-1);$('#nextPage').onclick=()=>move(page+1)
 switchView('universe',k=>{scope=k;page=0;key='code';down=false;refresh();history.replaceState(null,'','#'+target+'?scope='+scope+(paired?'&for=pair':''))})
 refresh()
}
async function pairDesk(params,id,archive){
 const a=idx(params.get('q')),b=idx(params.get('peer'))
 if(params.has('archive')){
   app.innerHTML=`<div class="line">${lineTitle("双股复盘",guidance.history)}<a href="#history">返回区间对比</a></div><section class="book"><h2>逐月检验样本</h2><p class="smallprint">仅以下六组有 22 个信号月的逐月记录。区间涨跌幅对比可自选沪深股票。</p>
   ${table(['股票','对照股','信号月','最后兑现日'],archive.map(r=>`<tr class="click" data-archive="${r.a.slice(0,6)}"><td><button>${ref(r.a)}</button></td><td>${ref(r.b)}</td><td>${r.rows.length}</td><td>${r.rows.at(-1).end}</td></tr>`).join(''))}</section>`
   on('[data-archive]',el=>go('history',{q:el.dataset.archive,monthly:1}));return
 }
 const second=b>=0&&b!==a?b:-1
 const full=a>=0&&second>=0
 const peers=a<0?[]:await topTen(a)
 const other=full?await topTen(second):[]
 const [va,vb]=full?await Promise.all([reviewAt(a),reviewAt(second)]):[null,null]
 if(id!==revision)return
 const forward=peers.findIndex(row=>row[0]===second),reverse=other.findIndex(row=>row[0]===a)
 const right=forward>=0?peers[forward][1]:reverse>=0?reverse+1:null,left=reverse>=0?other[reverse][1]:forward>=0?forward+1:null
 const row=peers[forward]||other[reverse]
 const record=archive.find(t=>idx(t.a)===a&&idx(t.b)===second||idx(t.b)===a&&idx(t.a)===second)
 const url=new URLSearchParams()
 if(a>=0)url.set('q',short(a))
 if(full)url.set('peer',short(second))
 lastPair=url.toString()
 if(a>=0){views.set('history'+short(a),lastPair);if(currentCompany)views.set('history'+currentCompany,lastPair)}
 updateNav()
 const max=full?Math.max(1,...[...va,...vb].map(r=>Math.abs(r[0]||0))):1
 const quote=(i,x,c)=>`<div class="barPair"><span>${name(i)}</span><div>${x==null?'':`<i style="${x<0?'right':'left'}:50%;width:${Math.abs(x)*49/max}%;background:var(--i${c})"></i>`}</div><b class="${tone(x)}">${toPct(x)}</b></div>`
 app.innerHTML=`<div class="line">${lineTitle("双股复盘",guidance.history)}<a href="#history?archive=1">逐月检验 · 6 组有记录</a></div>
 <div class="pairTools"><button id="firstStock">${a<0?'选择股票':name(a)+'　'+short(a)}</button><button id="swap" title="交换两只股票" aria-label="交换两只股票" ${full?'':'disabled'}>⇄</button>
 <button id="secondStock" ${a<0?'disabled':''}>${full?name(second)+'　'+short(second):'选择对照股'}</button><div id="lookup"></div></div>
 <div id="pairWarning" role="status"></div><div class="spread comparison"><section>
 ${full?`<div class="row"><h2>累计涨跌幅</h2><small>截至 ${u.day}</small></div>
 ${[5,10,20].map((span,j)=>`<div class="window"><div class="row"><h3>${span} 日</h3><span class="sub">相差 ${toGap(va[j][0],vb[j][0])} 个百分点</span></div>${quote(a,va[j][0],'a')}${quote(second,vb[j][0],'b')}</div>`).join('')}
 <p class="smallprint">差值按第一只减第二只计算。三个窗口相互重叠，不能据此估算收益相关系数。</p>`:
 `<h2>${a<0?'选择第一只股票':'为'+name(a)+'选择对照股'}</h2><p class="smallprint">搜索股票名称或代码，或从${a<0?'自选股':'前十近邻'}中选择。</p>
 ${a<0&&!getList('favorites').length?'<a href="#stocks?for=pair">从股票池选择 →</a>':''}<div class="choices">${(a<0?getList('favorites').map(idx).filter(n=>n>=0):peers.map(r=>r[0])).map((n,j)=>`<button data-peer="${n}">${name(n)}<small>${a<0?short(n):'第 '+(j+1)+' 名'}</small></button>`).join('')}</div>`}
 </section><aside class="readout">${full?`<h2>近邻关系</h2><div class="judgement">${!row?'双方均未进入前十':left<=10&&right<=10?'互为前十':'单向前十'}</div>
 <dl><div><dt>${name(a)} → ${name(second)}</dt><dd>${left?'第 '+left+' 名':'前十外'}</dd></div><div><dt>${name(second)} → ${name(a)}</dt><dd>${right?'第 '+right+' 名':'前十外'}</dd></div><div><dt>学习距离</dt><dd>${row?fmt(row[2]/1e7,4):'—'}</dd></div></dl>
 ${row?`<a href="#network?q=${short(forward>=0?a:second)}&peer=${short(forward>=0?second:a)}">查看该配对的距离拆解 →</a>`:'<p>公开快照未提供这对公司的精确距离。</p>'}
 ${record?`<p><a href="#history?q=${record.a.slice(0,6)}&monthly=1">核对 22 个月的方向检验 →</a></p>`:''}`:`<h2>最近浏览</h2><div class="recents">${getList('recent').map(idx).filter(i=>i>=0&&i!==a).slice(0,7).map(n=>`<button data-peer="${n}">${name(n)} <small>${short(n)}</small></button>`).join('')||'<p>还没有其他记录</p>'}</div>`}</aside></div>`
 let first=a<0
 const select=n=>{
   const x=first?n:a,y=first?second:n
   if(x===y){$('#pairWarning').textContent='请选另一只股票';$('#find').focus();return}
   go('history',{q:short(x),...(y>=0?{peer:short(y)}:{})})
 }
 Studies.lookup($('#lookup'),{stocks:u.stocks,onPick:s=>select(idx(s))})
 const edit=k=>{
   first=k
   $('#firstStock').setAttribute('aria-pressed',String(k))
   $('#secondStock').setAttribute('aria-pressed',String(!k))
   if($('#find')){$('#find').placeholder=k?'输入第一只股票':'输入对照股';$('#find').focus()}
 }
 $('#lookup').addEventListener('input',()=>$('#pairWarning').textContent='')
 $('#firstStock').onclick=()=>edit(true);$('#secondStock').onclick=()=>edit(false)
 $(first?'#firstStock':'#secondStock').setAttribute('aria-pressed','true')
 $('#swap').onclick=()=>go('history',{q:short(second),peer:short(a)})
 on('[data-peer]',el=>{first=a<0;select(+el.dataset.peer)})
}
async function features(id){
 const [all,ds,lib]=await Promise.all([reviewAll(),data('allocation'),data('indices')])
 if(id!==revision)return
 const returns=all.map(r=>r[0][2][0]).filter(Number.isFinite)
 const diff=ds.map(q=>({label:q.index+(q.basis==='equal'?' 等权':' 市值'),v:(q.paths.both.total-q.paths.signal.total)*1e4}))
 const indices=lib.items.filter(r=>!r.nav)
 const limits=[-10,-5,0,5,10,Infinity]
 const dist=limits.map((n,k)=>returns.filter(x=>x/10000<n&&x/10000>=(limits[k-1]??-Infinity)).length)
 const pos=returns.filter(x=>x>0).length
 const slides=[
  ['沪深市场 · 20 日','涨跌幅分布',returns.length.toLocaleString('en-US')+' 家有完整结果，其中 '+pos.toLocaleString('en-US')+' 家上涨。','按公司查看','#stocks',dist,['低于−10%','−10~−5%','−5~0%','0~5%','5~10%','≥10%'],String],
  ['指数库 · 区间对照','公开指数累计收益','7 条公开指数，2025-01-02 至 '+u.day+'。','对比指数','#indices',indices.map(r=>r.total),indices.map(r=>r.name),x=>pct(x,1)],
  ['指数增强 · 8 组模拟','关系调仓的收益差',diff.filter(t=>t.v>0).length+' 组扣费累计收益改善。市值按流通市值近似，单位为基点。','核对模拟','#allocation',diff.map(t=>t.v),diff.map(t=>t.label),x=>signed(x,1)]
 ]
 const box=$('#features')
 const icons=['M12 4 6 10l6 6','M7 4l6 6-6 6']
 const icon=d=>`<svg width="17" height="17" viewBox="0 0 20 20" stroke="currentColor" fill="none" stroke-width="1.8" aria-hidden="true"><path d="${d}"/></svg>`
 box.innerHTML='<div id="story"></div><div class="reel"><button aria-label="上一张">'+icon(icons[0])+'</button><span></span><button aria-label="下一张">'+icon(icons[1])+'</button><button></button></div>'
 let slide=0,paused=!motion()
 const [back,next,pause]=box.querySelectorAll('button')
 function show(n){
   slide=(n+slides.length)%slides.length
   const [cap,title,content,link,path,values,names,format]=slides[slide]
   const max=Math.max(...values,0),min=Math.min(...values,0),step=696/values.length,unit=112/(max-min||1),y=24+unit*max
   const svg=values.map((v,j)=>{
     const x=step*(j+.5),end=y-v*unit
     return `<rect x="${x-18}" y="${Math.min(y,end)}" width="36" height="${Math.abs(unit*v)}" fill="${slide===0?(j<3?'#138c81':'#cc5552'):v<0?'#258b8a':'#326aba'}"/><text x="${x}" y="${end+(v<0?16:-7)}" font-weight="600">${format(v)}</text><text x="${x}" y="176">${names[j]}</text>`
   }).join('')
   $('#story').innerHTML=`<div><small>${cap}</small><h2>${title}</h2><p>${content}</p><a href="${path}">${link} →</a></div><svg viewBox="0 0 696 185" role="img" aria-label="${esc(names.map((v,k)=>v+' '+format(values[k])).join('，'))}" text-anchor="middle"><path d="M0 ${y}H696" stroke="#bdccdb"/>${svg}</svg>`
   if(motion())$('#story').animate([{opacity:.5,transform:'translateX(6px)'},{opacity:1,transform:'translateX(0)'}],{duration:230})
   box.querySelector('.reel span').textContent=(slide+1)+' / '+slides.length
 }
 function toggle(){
   pause.setAttribute('aria-label',paused?'开始轮播':'暂停轮播')
   pause.innerHTML=icon(paused?'M6 4l9 6-9 6Z':'M7 4v12M13 4v12')
 }
 back.onclick=()=>show(slide-1);next.onclick=()=>show(slide+1)
 pause.onclick=()=>{paused=!paused;toggle();if(!paused)pause.blur()}
 show(0);toggle()
 bannerTimer=setInterval(()=>{if(!paused&&!document.hidden&&!box.matches(':focus-within')&&(!matchMedia('(hover:hover)').matches||!box.matches(':hover'))&&id===revision)show(slide+1)},9000)
}
