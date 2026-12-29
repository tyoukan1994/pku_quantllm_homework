'use strict'
let bannerTimer,lastPair='',menuDelay
const indexViews=new Map(),bookStates=new Map()
const compact=()=>matchMedia('(max-width:920px)').matches
const guidance={
 stocks:'按代码或区间表现查找公司，点星标加入自选。',
 network:'距离越小，两家公司越相似。点选近邻可查看各项贡献。',
 recognition:'点公司查看关系变化，点业务或行业查看收入构成和股价联动。',
 review:'比较个股与参照组的区间涨跌幅，判断相对强弱。',
 history:'自选两只股票，逐月对照模型相似度与实际收益相关性。',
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
async function universe(params,id,target='stocks'){
 const graph=target==='network',compare=target==='review',research=target==='recognition',to=target==='stocks'?'network':target
 const paired=target==='stocks'&&params.get('for')==='pair'
 const dest=s=>paired?'#history?q='+s:research?'#recognition?q='+s+(scope==='annual'?'&panel=business':scope==='reports'?'&panel='+(report.index[idx(s)][3]&3?'weights':'operating'):''):stockUrl(to,s)
 const [report,evo,textbook]=research?await Promise.all([data('business-meta'),data('evo-meta'),data('text-meta')]):[]
 const rows=research?null:graph?(await Promise.all(Array.from({length:Math.ceil(u.stocks.length/u.step)},(_,i)=>data('network-'+String(i).padStart(2,'0'))))).flat():await reviewAll()
 if(id!==revision)return
 if(research&&params.has('reset'))bookStates.delete(target)
 const saved=bookStates.get(target)
 const size=18
 let scope=['all','watch','recent',...(research?['business','annual','dual','reports']:[])].includes(params.get('scope'))?params.get('scope'):'all'
 let page=0,key='code',down=false
 if(saved&&(!params.has('scope')||params.get('scope')===saved.scope))({page,key,down,scope}=saved)
 const cols=graph?['学习距离','反向名次','双向近邻数']:compare?['20 日涨跌幅','相对近邻','相对行业']:research?['前十平均相似度','较上日更换','有效月末','近 30 日有效']:['5 日','10 日','20 日']
 const stats=i=>{
   if(graph)return [rows[i][0][2]/1e7,rows[i][0][1],rows[i].filter(x=>x[1]<=10).length]
   if(compare){
     const [x,n,g]=rows[i][0][2]
     return [x,x!=null&&n!=null?x-n:null,x!=null&&g!=null?x-g:null]
   }
   if(research){
     const [months,days,,sum,shift]=evo.summary[i]
     return [sum/100000,shift,months,days]
   }
   return rows[i]?.[0].map(t=>t[0])
 }
 app.innerHTML=`<div class="line"><div class="tools">${lineTitle(pages[target][0],guidance[target])}</div><div class="filter"><input id="filter" aria-label="筛选股票" type="search" placeholder="输入代码、简称${research?'或业务':''}筛选"></div></div>
 <div class="book ${research?'bizBook':''}"><div class="row shelf">${tabs([['all','全部股票'],...(research?[['business','业务组联动'],['annual','年报补充'],['dual','双组对照'],['reports','研报对照']]:[]),['watch','我的自选'],['recent','最近浏览']],scope,'universe','股票范围')}<span id="range"></span></div>
 <div class="smallprint">${graph?'第一近邻按学习距离选取，双向近邻数统计前十中互相入榜的公司。':compare?'相对差值以百分点计。':research?'近邻与相似度截至 '+u.day+'。月度共 22 期，历史不足两期的股票默认展示近期日度变化。':'区间累计涨跌幅，截至 '+u.day+'。'}　${paired?'点击公司作为第一只股票':'点击公司查看'+pages[to][0]}</div>
 <div id="board"></div><div class="paging"><button id="backPage">上一页</button><label>第 <select id="pageNo" aria-label="页码"></select> 页</label><button id="nextPage">下一页</button></div></div>`
 if(saved)$('#filter').value=saved.needle
 $('#filter').onkeydown=e=>{
   if(e.key==='Enter'&&!e.isComposing&&$('#filter').value.trim()&&$('#board a'))$('#board a').click()
 }
 function refresh(){
   const needle=$('#filter').value.trim().normalize('NFKC').toUpperCase()
   if(research)document.querySelector('.bizBook .smallprint').textContent=({
     business:'含收入分组、银行分组和年报同业组。业务列展示当前分类，联动按 3 月 19 日可见信息定组。',
     annual:'原先只有行业组的公司。点业务名切换年报同业组与行业组。这里显示定组时的年报分类。',
     dual:'有两组独立参照的公司，含按批发和零售业务占比划分的银行。点业务名称查看两组联动。',
     reports:'有同机构分部估值或跨机构预测对照。点击估值或预测查看记录。',
    })[scope]||'截至 '+u.day+'。“年报”来自业务描述，“分类”仅表示行业大类。月末记录最多 22 期。'
   const codes=!['watch','recent'].includes(scope)?u.stocks.map((_,i)=>i):getList(scope==='watch'?'favorites':'recent').map(idx).filter(i=>i>=0)
   const list=[]
   for(const i of codes){
     const info=report?.index[i],record=textbook?.index[i],now=record?.[3][0],prior=record?.[1][0]
     if(research&&(scope==='business'&&info[2]<2&&!record[4]||scope==='annual'&&!record[4]||scope==='dual'&&!info[6]||scope==='reports'&&!info[3]))continue
     const label=info?(scope==='annual'?textbook.labels[prior]+'（年报）':info[1].length?info[1].map(k=>report.labels[k]).join(' / '):now>=0?textbook.labels[now]+'（年报）':prior>=0?textbook.labels[prior]+'（定组时）':report.labels[info[0]]+'（分类）'):''
     const extra=info?(report.labels[info[0]]+' '+(textbook.labels[now]||'')+' '+(textbook.labels[prior]||'')+' '+(info[3]&3?'估值权重':'')+(info[3]&4?'收入预测':'')):''
     if(needle&&!(stock(i).join(' ')+label+extra).normalize('NFKC').toUpperCase().includes(needle))continue
     list.push({i,label,values:stats(i)||[]})
   }
   if(key!=='code'||!['watch','recent'].includes(scope)||down)list.sort((a,b)=>{
     const l=key==='code'?+short(a.i):a.values[+key],r=key==='code'?+short(b.i):b.values[+key]
     if(l==null||r==null)return Number(l==null)-Number(r==null)
     return (down?-1:1)*(l-r)||a.i-b.i
   })
   const n=Math.max(1,Math.ceil(list.length/size));page=Math.min(page,n-1)
   bookStates.set(target,{page,key,down,scope,needle:$('#filter').value})
   $('#range').textContent=list.length.toLocaleString('en-US')+' 家'
   const sort=(k,t)=>`<button data-sort="${k}">${t}</button>`
   $('#board').innerHTML=list.length?table(['自选',sort('code','代码'),'公司',...(graph?['第一近邻']:research?['业务 / 行业分类','第一近邻']:[]),...cols.map((t,i)=>sort(i,t))],list.slice(page*size,(page+1)*size).map(({i,label,values})=>{
     return `<tr class="click" data-firm="${i}"><td>${starButton(i)}</td><td>${stock(i)[0]}</td><td><a href="${dest(short(i))}">${name(i)}</a>${research?'<small class="bzCode">'+short(i)+'</small>':''}</td>${graph?'<td>'+name(rows[i][0][0])+'</td>':research?'<td>'+(label?'<a href="#recognition?q='+short(i)+'&panel=business">'+esc(label)+'</a>'+(scope==='reports'?((report.index[i][3]&3?' <a href="#recognition?q='+short(i)+'&panel=weights">估值</a>':'')+(report.index[i][3]&4?' <a href="#recognition?q='+short(i)+'&panel=operating">预测</a>':'')):'') :'—')+'</td><td>'+name(evo.summary[i][2])+'</td>':''}${cols.map((_,j)=>`<td class="${research||graph?'':tone(values[j])}">${graph?(j?values[j]:fmt(values[0],4)):compare&&j?(values[j]==null?'—':toPct(values[j]).slice(0,-1)):research?(values[j]==null?'—':j===0?fmt(values[0]):values[j]+['',' 家',' / 22',' / 30'][j]):toPct(values[j])}</td>`).join('')}</tr>`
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
function tickerField(key,i,hint,disabled=false){
 return `<div class="tickerField"><svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" fill="none" stroke-width="1.7" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
 <input type="text" id="${key}" role="combobox" aria-label="${hint}" placeholder="${hint}" aria-controls="${key}List" aria-expanded="false" aria-autocomplete="list" autocomplete="off" spellcheck="false" value="${i>=0?name(i)+'  '+short(i):''}" ${disabled?'disabled':''}>
 <div id="${key}List" role="listbox" hidden></div></div>`
}
function bindTicker(key,choose){
 const input=$('#'+key),menu=$('#'+key+'List')
 let matches=[],item=0
 function close(reset=true){
   menu.hidden=true;input.setAttribute('aria-expanded','false')
   input.removeAttribute('aria-activedescendant')
   if(reset)input.value=input.defaultValue
 }
 function highlight(n){
   item=n
   const options=menu.querySelectorAll('button')
   options.forEach((el,j)=>el.setAttribute('aria-selected',String(j===item)))
   if(options[item]){
     input.setAttribute('aria-activedescendant',options[item].id)
     const el=options[item]
     if(el.offsetTop<menu.scrollTop)menu.scrollTop=el.offsetTop
     if(el.offsetTop+el.offsetHeight>menu.scrollTop+menu.clientHeight)menu.scrollTop=el.offsetTop+el.offsetHeight-menu.clientHeight
   }else input.removeAttribute('aria-activedescendant')
 }
 const select=n=>{const i=matches[n];if(i!=null){close();choose(i)}}
 input.onfocus=()=>input.select()
 input.onclick=()=>{if(input.value===input.defaultValue)input.select()}
 input.onblur=()=>close()
 input.oninput=()=>{
   $('#pairWarning').textContent=''
   const q=input.value.trim().normalize('NFKC').toUpperCase()
   if(!q)return close(false)
   matches=[]
   for(let i=0;i<u.stocks.length;i++){
     if(stock(i).some(x=>x.normalize('NFKC').toUpperCase().includes(q)))matches.push(i)
     if(matches.length>=10)break
   }
   menu.innerHTML=matches.map((i,k)=>`<button id="${key}-${k}" type="button" role="option" tabindex="-1"><b>${name(i)}</b><small>${short(i)}</small></button>`).join('')||'<span>股票池内没有匹配项</span>'
   menu.querySelectorAll('button').forEach((el,j)=>{
     el.onmousedown=e=>e.preventDefault()
     el.onmousemove=()=>highlight(j)
     el.onclick=()=>select(j)
   })
   menu.hidden=false;input.setAttribute('aria-expanded','true')
   highlight(0)
 }
 input.onkeydown=e=>{
   if(e.isComposing)return
   if(e.key==='Escape'){close();input.select();return}
   if(menu.hidden||!matches.length)return
   if(e.key==='Enter'){e.preventDefault();select(item)}
   if(['ArrowDown','ArrowUp'].includes(e.key)){
     e.preventDefault();highlight((item+(e.key==='ArrowDown'?1:-1)+matches.length)%matches.length)
   }
 }
}
async function pairDesk(params,id){
 const a=idx(params.get('q')),b=idx(params.get('peer'))
 const second=b>=0&&b!==a?b:-1
 const full=a>=0&&second>=0
 const peers=a<0?[]:await topTen(a)
 const other=full?await topTen(second):[]
 const [va,vb]=full?await Promise.all([reviewAt(a),reviewAt(second)]):[null,null]
 if(id!==revision)return
 const forward=peers.findIndex(row=>row[0]===second),reverse=other.findIndex(row=>row[0]===a)
 const right=forward>=0?peers[forward][1]:reverse>=0?reverse+1:null,left=reverse>=0?other[reverse][1]:forward>=0?forward+1:null
 const row=peers[forward]||other[reverse]
 const url=new URLSearchParams()
 if(a>=0)url.set('q',short(a))
 if(full)url.set('peer',short(second))
 lastPair=url.toString()
 if(a>=0){
   views.set('history'+short(a),lastPair)
   if(full)views.set('history'+short(second),'q='+short(second)+'&peer='+short(a))
 }
 updateNav()
 const max=full?Math.max(1,...[...va,...vb].map(r=>Math.abs(r[0]||0))):1
 const quote=(i,x,c)=>`<div class="barPair"><span>${name(i)}</span><div>${x==null?'':`<i style="${x<0?'right':'left'}:50%;width:${Math.abs(x)*49/max}%;background:var(--i${c})"></i>`}</div><b class="${tone(x)}">${toPct(x)}</b></div>`
 app.innerHTML=`<div class="line">${lineTitle("双股复盘",guidance.history)}<span class="pairRange">2025.01 – 2026.10　·　22 个信号月</span></div>
 <div class="pairTools">${tickerField('firstStock',a,'输入股票名称或代码')}<button id="swap" title="交换两只股票" aria-label="交换两只股票" ${full?'':'disabled'}>⇄</button>
 ${tickerField('secondStock',second,'输入对照股',a<0)}
 ${full?'<a href="#history" class="resetPair">重新选股</a>':'<a href="#stocks?for=pair" class="resetPair">打开股票池</a>'}</div>
 <div id="pairWarning" role="status"></div>${full?`<div class="pairNav">${tabs([['time','历史检验'],['recent','近期涨跌与排名']],'time','pairtab','复盘视图')}</div>
 <div id="timeDesk"><p class="boardLoading">正在计算两只股票的月度关系…</p></div>`:''}
 <div id="recentDesk" class="spread comparison" ${full?'hidden':''}><section>
 ${full?`<div class="row"><h2>累计涨跌幅</h2><small>截至 ${u.day}</small></div>
 ${[5,10,20].map((span,j)=>`<div class="window"><div class="row"><h3>${span} 日</h3><span class="sub">相差 ${toGap(va[j][0],vb[j][0])} 个百分点</span></div>${quote(a,va[j][0],'a')}${quote(second,vb[j][0],'b')}</div>`).join('')}
 <p class="smallprint">差值按第一只减第二只计算。三个窗口相互重叠，不能据此估算收益相关系数。</p>`:
 `<h2>${a<0?'我的自选':name(a)+'的前十近邻'}</h2><p class="smallprint">${a<0?getList('favorites').length?'点击股票开始比较。':'在上方输入股票名称或代码，或到股票池点星号收藏。':'可直接选择近邻，也可在上方搜索任意其他股票。'}</p>
 <div class="choices">${(a<0?getList('favorites').map(idx).filter(n=>n>=0):peers.map(r=>r[0])).map((n,j)=>`<button data-peer="${n}">${name(n)}<small>${a<0?short(n):'第 '+(j+1)+' 名'}</small></button>`).join('')}</div>`}
 </section><aside class="readout">${full?`<h2>近邻关系 · ${u.day}</h2><div class="judgement">${!row?'双方均未进入前十':left<=10&&right<=10?'互为前十':'单向前十'}</div>
 <dl><div><dt>${name(a)} → ${name(second)}</dt><dd>${left?'第 '+left+' 名':'前十外'}</dd></div><div><dt>${name(second)} → ${name(a)}</dt><dd>${right?'第 '+right+' 名':'前十外'}</dd></div><div><dt>学习距离</dt><dd>${row?fmt(row[2]/1e7,4):'—'}</dd></div></dl>
 ${row?`<a href="#network?q=${short(forward>=0?a:second)}&peer=${short(forward>=0?second:a)}">查看该配对的距离拆解 →</a>`:'<p>本期收盘快照只列前十的距离。历史检验可查两股的逐月距离。</p>'}
`:`<h2>最近浏览</h2><div class="recents">${getList('recent').map(idx).filter(i=>i>=0&&i!==a).slice(0,7).map(n=>`<button data-peer="${n}">${name(n)} <small>${short(n)}</small></button>`).join('')||'<p>还没有其他记录</p>'}</div>`}</aside></div>`
 const select=(first,n)=>{
   const x=first?n:a,y=first?second:n
   if(x===y){$('#pairWarning').textContent='请选两只不同的股票';$(first?'#firstStock':'#secondStock').select();return}
   go('history',{q:short(x),...(y>=0?{peer:short(y)}:{})})
 }
 bindTicker('firstStock',n=>select(true,n))
 bindTicker('secondStock',n=>select(false,n))
 $('#swap').onclick=()=>go('history',{q:short(second),peer:short(a)})
 on('[data-peer]',el=>select(a<0,+el.dataset.peer))
 if(!full){
   if(!compact())$(a<0?'#firstStock':'#secondStock').focus({preventScroll:true})
   return
 }
 switchView('pairtab',key=>{
   $('#timeDesk').hidden=key!=='time'
   $('#recentDesk').hidden=key!=='recent'
   if(key==='time')renderPlot?.()
 })
 async function load(){
   try{
     const rows=await Tracks.pair(a,second)
     if(id===revision)drawTrack(rows,a,second,params.get('signal'))
   }catch(e){
     if(id!==revision)return
     $('#timeDesk').innerHTML='<p class="boardLoading">月度结果未能载入。 <button id="retryTrack">重新加载</button></p>'
     $('#retryTrack').onclick=load
   }
 }
 await load()
}

async function features(id){
 const lib=await data('indices')
 if(id!==revision)return
 const board=$('#marketBoard')
 const chevron=d=>`<svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.7"><path d="${d}"/></svg>`
 const arrow=chevron('M6 3l6 6-6 6')
 const sets=[['规模与行业',['broad200','star50','gem100','tech100','med60','machine80']],['风格与策略',['quiet100','value80','quality100','momentum80','active100']]]
 const groups=sets.map(([_,keys])=>keys.map(k=>lib.items.find(v=>v.id===k)))
 const start=lib.dates[0],end=lib.dates.at(-1)
 const link=$('#mainNav a[href^="#history"]').hash
 board.innerHTML=`<div class="breadth">
  <div class="breadthTools"><h2>个股涨跌</h2>${tabs([['0','5 日'],['1','10 日'],['2','20 日']],'2','period','涨跌周期')}</div>
  <div id="breadthData" aria-live="polite">正在汇总…</div>
  <a id="pairEntry" href="${link}"><svg width="42" height="32" viewBox="0 0 42 32" fill="none" stroke-width="2.1" stroke-linejoin="round" aria-hidden="true"><path d="M1 26l9-10 8 6L28 9l6 4 6-9" stroke="#1762bd"/><path d="M1 13l9-7 8 7 10 8 6-6 6 5" stroke="#cb7c29"/></svg><span><strong>双股复盘</strong><small>比较 22 个月的相似度与相关性</small></span>${arrow}</a>
 </div>
 <div class="marketSection" aria-label="自编指数轮播" aria-roledescription="轮播">
  <div class="indexFocus">
   <div class="boardHead"><h2>自编指数走势</h2>
   <div class="rollButtons"><button aria-label="上一条指数">${chevron('M12 3 6 9l6 6')}</button><button></button><button aria-label="下一条指数">${arrow}</button></div></div>
   <div id="indexRead"></div><div id="homeTrend"></div>
   <div class="indexFoot"><span>累计收益　${start} 至 ${end}</span><a id="goIndex">指数详情 ${arrow}</a></div>
  </div>
  <div class="homeList">
   <div class="boardHead">${tabs(sets.map(([k],j)=>[String(j),k]),'0','category','指数分类')}<a href="#indices">全部指数 ${arrow}</a></div>
   <div class="indexItem listNames"><span>指数名称</span><span>区间走势</span><span>累计收益</span></div><div id="indexChoices"></div>
  </div>
 </div>`
 let period=2,all
 function breadth(){
   if(!all||id!==revision)return
   const xs=all.map(r=>r[0][period][0]).filter(Number.isFinite)
   const pos=xs.filter(v=>v>0).length,neg=xs.filter(v=>v<0).length,flat=xs.length-pos-neg
   const labels=[['上涨',pos,'up'],['平盘',flat,'flat'],['下跌',neg,'down']]
   $('#breadthData').innerHTML=`<div>${labels.map(([title,n,c])=>`<span class="${c}">${title} <b>${n.toLocaleString('en-US')}</b></span>`).join('')}</div>
    <div class="breadthLine" aria-hidden="true">${labels.map(([_,n,c])=>n?`<i class="${c}" style="flex:${n}"></i>`:'').join('')}</div>`
 }
 switchView('period',v=>{period=+v;breadth()})
 reviewAll().then(data=>{all=data;breadth()}).catch(()=>{if(id===revision)$('#breadthData').textContent='本期涨跌分布暂不可用'})
 const box=$('.marketSection'),[prev,pause,next]=board.querySelectorAll('.rollButtons button')
 const percent=value=>signed(value*100,2)+'%'
 const curve=(values,x,y)=>values.map((v,j)=>(j?'L':'M')+x(j).toFixed(1)+' '+y(v).toFixed(1)).join('')
 function spark(r){
   const lo=Math.min(...r.nav),hi=Math.max(...r.nav)
   const path=curve(r.nav,j=>j*101/(r.nav.length-1),v=>25-23*(v-lo)/(hi-lo||1))
   return `<svg aria-hidden="true" viewBox="0 0 101 27" preserveAspectRatio="none" class="${tone(r.total)}"><path d="${path}V27H0Z" fill="currentColor" opacity=".075"/><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`
 }
 let family=0,index=0,paused=!motion()
 function list(){
   $('#indexChoices').innerHTML=groups[family].map((r,i)=>`<button class="indexItem" data-benchmark="${i}"><span>${esc(r.name)}</span>${spark(r)}<b class="${tone(r.total)}">${percent(r.total)}</b></button>`).join('')
   on('[data-benchmark]',el=>show(+el.dataset.benchmark))
 }
 function chart(){
   const host=$('#homeTrend'),w=Math.max(265,host.clientWidth),h=w<500?188:220
   const r=groups[family][index],series=r.nav.map(x=>x-1)
   const span=Math.max(0,...series)-Math.min(0,...series)
   const step=[.01,.02,.025,.05,.1,.15,.2,.25,.4,.5,1,2].find(s=>span<=s*4.2)||1
   const low=Math.floor(Math.min(0,...series)/step),high=Math.ceil(Math.max(0,...series)/step)||1
   const l=46,right=w-10,top=13,floor=h-26,last=series.length-1
   const x=i=>l+(right-l)*i/last,y=v=>floor-(floor-top)*(v/step-low)/(high-low)
   let scale=''
   for(let t=low;t<=high;t++){
     scale+=`<path d="M${l} ${y(t*step)}H${right}" stroke="${t===0?'#b6c5d5':'#e4ebf3'}"/><text x="${l-9}" y="${y(t*step)+4}" text-anchor="end">${+(t*step*100).toFixed(1)}%</text>`
   }
   const ticks=w<440?[0,Math.round(last/2),last]:[0,19,38,57,76,last]
   const path=curve(series,x,y)
   host.innerHTML=`<svg width="${w}" height="${h}" tabindex="0" role="slider" aria-label="${r.name}累计收益" aria-valuemin="1" aria-valuemax="${last+1}">
    <defs><linearGradient id="washTrend" x2="0" y2="1"><stop stop-color="#498ef3" stop-opacity=".29"/><stop offset="1" stop-color="#a3c8fc" stop-opacity=".04"/></linearGradient></defs>
    ${scale}${ticks.map((i,j)=>`<text x="${x(i)}" y="${h-5}" text-anchor="${j===ticks.length-1?'end':j===0?'start':'middle'}">${lib.dates[i].slice(0,7).replace('-','.')}</text>`).join('')}
    <path d="${path}V${floor}H${l}Z" fill="url(#washTrend)"/><path d="${path}" fill="none" stroke="#1a63bf" stroke-width="2.15" stroke-linejoin="round"/><g id="homePin"></g></svg>`
   const svg=host.firstElementChild
   let fixed=last
   function read(k){
     $('#indexRead').innerHTML=`<b>${esc(r.name)}</b><strong class="${tone(series[k])}">${percent(series[k])}</strong><time>${lib.dates[k]}</time>`
     $('#homePin').innerHTML=`${k===last?'':`<path d="M${x(k)} ${top}V${floor}" stroke="#6895c4" stroke-dasharray="3 3"/>`}<circle cx="${x(k)}" cy="${y(series[k])}" r="7.5" fill="#1567c526"/><circle cx="${x(k)}" cy="${y(series[k])}" r="4.5" stroke="white" stroke-width="1.8" fill="#125cb4"/>`
     svg.setAttribute('aria-valuenow',k+1)
     svg.setAttribute('aria-valuetext',lib.dates[k]+' '+percent(series[k]))
   }
   const at=e=>Math.max(0,Math.min(last,Math.round((e.clientX-svg.getBoundingClientRect().left-l)*last/(right-l))))
   svg.onpointermove=e=>{if(e.pointerType==='mouse')read(at(e))}
   svg.onpointerleave=()=>read(fixed)
   svg.onclick=e=>read(fixed=at(e))
   svg.onkeydown=e=>{
     const k={ArrowRight:fixed+1,ArrowLeft:fixed-1,Home:0,End:last}[e.key]
     if(k!==undefined){e.preventDefault();read(fixed=Math.max(0,Math.min(last,k)))}
   }
   read(last)
   $('#goIndex').href='#indices?key='+r.id
 }
 function show(k){
   const n=groups[family].length
   index=(k+n)%n
   board.querySelectorAll('[data-benchmark]').forEach((el,j)=>el.setAttribute('aria-pressed',String(index===j)))
   chart()
   if(motion())$('#homeTrend').animate([{opacity:.35,transform:'translateX(5px)'},{opacity:1,transform:'none'}],{duration:225})
 }
 function toggle(){
   pause.setAttribute('aria-label',paused?'开始轮播':'暂停轮播')
   pause.innerHTML=chevron(paused?'M6 4l8 5-8 5Z':'M6 4v10M12 4v10')
 }
 prev.onclick=()=>show(index-1);next.onclick=()=>show(index+1)
 pause.onclick=()=>{paused=!paused;toggle();if(!paused)pause.blur()}
 switchView('category',key=>{family=+key;list();show(0)})
 renderPlot=chart
 list();show(0);toggle()
 bannerTimer=setInterval(()=>{
   if(!paused&&!document.hidden&&!box.matches(':focus-within')&&(!matchMedia('(hover:hover)').matches||!box.matches(':hover'))&&id===revision)show(index+1)
 },10000)
}
