'use strict'
// The public files contain compressed similarity and correlation matrices.
// Ranges address one stock across all 22 observations. A plain HTTP server may
// ignore Range and return a full shard instead.
const Tracks=(()=>{
 const entries=new Map()
 let base
 async function buffer(file,offset,length){
   const slice=length!=null
   const res=await fetch('data/track-'+file+'.bin',slice?{headers:{Range:'bytes='+offset+'-'+(offset+length-1)}}:{})
   if(!res.ok)throw Error('missing history')
   let b=await res.arrayBuffer()
   if(slice&&res.status===200)b=b.slice(offset,offset+length)
   if(slice&&b.byteLength!==length)throw Error('incomplete history')
   return b
 }
 async function catalog(){
   const [meta,b]=await Promise.all([data('track-meta'),buffer('scale')])
   let at=0
   for(const m of meta.months){
     m.scale=new Float32Array(m.dims)
     const v=new DataView(b,at,m.dims*4)
     for(let k=0;k<m.dims;k++)m.scale[k]=v.getFloat32(4*k,true)
     at+=4*m.dims
   }
   if(at!==b.byteLength||meta.ranges.length!==u.stocks.length)throw Error('history version')
   return meta
 }
 const dot=(x,y)=>{let s=0;for(let k=0;k<x.length;k++)s+=x[k]*y[k];return Math.min(1,Math.max(-1,s))}
 function unpack(b,months,n){
   const v=new DataView(b)
   let p=0
   const byte=()=>v.getUint8(p++),word=()=>v.getUint16((p+=2)-2,true)
   const series=dim=>{
     const mode=byte()
     if(!mode)return null
     if(mode===2){const start=p;p+=n*2;return {at:i=>{const a=v.getInt16(start+i*2,true);return a===-32768?null:a/32767}}}
     if(mode!==1)throw Error('correlation')
     const x=new Float64Array(dim)
     for(let k=0;k<dim;k++){x[k]=v.getInt16(p,true)/32767;p+=2}
     return {x}
   }
   const result=months.map(m=>{
     const row={top:[],scores:new Map(),flags:new Map()}
     if(byte()){
       for(let k=0;k<10;k++)row.top.push(word())
       row.x=new Float64Array(m.dims)
       for(let k=0;k<m.dims;k+=2){
         const w=word()+byte()*65536
         row.x[k]=((w&4095)-2048)*m.scale[k]
         row.x[k+1]=((w>>12)-2048)*m.scale[k+1]
       }
       for(let k=word();k>0;k--){row.scores.set(word(),v.getFloat32(p,true));p+=4}
     }
     row.current=series(m.current)
     row.forward=series(m.forward)
     for(let k=word();k>0;k--)row.flags.set(word(),byte())
     return row
   })
   if(p!==b.byteLength)throw Error('history size')
   return result
 }
 function read(i,meta){
   if(!entries.has(i)){
     if(entries.size>=20)entries.delete(entries.keys().next().value)
     const [chunk,start,size]=meta.ranges[i]
     const item=buffer(String(chunk).padStart(3,'0'),start,size).then(b=>unpack(b,meta.months,meta.ranges.length))
     entries.set(i,item)
     item.catch(()=>{if(entries.get(i)===item)entries.delete(i)})
   }
   return entries.get(i)
 }
 const change=(x,y)=>x==null||y==null?null:x-y
 async function pair(a,b){
   if(a===b||a<0||b<0)throw Error('invalid comparison')
   const meta=await (base??=catalog().catch(e=>{base=null;throw e}))
   const i=Math.min(a,b),j=Math.max(a,b)
   const [one,two]=await Promise.all([read(i,meta),read(j,meta)])
   const rows=[]
   for(const [t,m] of meta.months.entries()){
     const l=one[t],r=two[t],both=l.x&&r.x
     const score=both?l.scores.get(j)??dot(l.x,r.x):null
     const corr=(x,y)=>!x||!y?null:x.at?x.at(j):y.at?y.at(i):dot(x.x,y.x)
     const current=corr(l.current,r.current),outcome=corr(l.forward,r.forward)
     const distance=both?Math.sqrt(Math.max(0,2-2*score)):null
     const delta=change(distance,rows[t-3]?.distance),diff=change(outcome,rows[t-3]?.outcome)
     const test=l.flags.get(j)??(diff==null||delta==null||Math.abs(delta)<.025?0:1+2*Number(delta>0)+Number(delta*diff<0))
     const rank=(x,k)=>both?x.top.indexOf(k)+1||null:null
     rows.push({day:m.day,end:m.end,days:m.days,minimum:m.minimum,score,distance,current,outcome,delta,change:diff,test,
       left:a===i?rank(l,j):rank(r,i),right:a===i?rank(r,i):rank(l,j),
       absent:[!l.x?i:null,!r.x?j:null].filter(k=>k!==null)})
   }
   return rows
 }
 return {pair}
})()

function exportTrack(rows,a,b){
 const fields=['月末信号日','相似度','当月收益相关','学习距离','随后20日去市场相关','兑现日',short(a)+'看'+short(b)+'前十排名',short(b)+'看'+short(a)+'前十排名','距离变化(三个月)','随后相关变化(三个月)','方向检验']
 const lines=rows.map(r=>[r.day,r.score,r.current,r.distance,r.outcome,r.end,r.left,r.right,r.delta,r.change,r.test?r.test%2?'未符合':'符合':''].map(v=>typeof v==='number'?+v.toFixed(6):v).join(','))
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob(['\ufeff'+[fields.join(','),...lines].join('\r\n')],{type:'text/csv;charset=utf-8'}))
 link.download='洞见-'+short(a)+'-'+short(b)+'-202501-202610.csv'
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000)
}

function drawTrack(rows,a,b,signal){
 const count=k=>rows.filter(m=>m[k]!=null).length
 const result=list=>list.length?list.filter(m=>m.test%2===0).length+' / '+list.length:'—'
 const active=rows.filter(r=>r.test)
 const codes=x=>x==null?'—':signed(x,3)
 const strong=rows.filter(m=>m.left&&m.right).length
 const rank=(m,x)=>m.score==null?'—':x?'第 '+x+' 名':'前十外'
 const verdict=m=>m.test?m.test%2?'未符合':'符合':m.delta==null||m.change==null?'无对照':'变化小'
 const fmtRows=list=>list.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('')
 const rec=rows.slice().reverse()
 $('#timeDesk').innerHTML=`<div class="trackLayout"><section class="trackMain">
 <div class="trackTitle"><div><h2>关系走势</h2><span>2025.01 – 2026.10</span></div>
 ${tabs([['current','当月相关'],['outcome','随后 20 日']],'current','window','相关性口径')}</div>
 <div id="trackLegend"></div><div id="trend"></div><p id="trackHint"></p></section>
 <aside class="readout"><div class="row"><h2>单月数据</h2><select id="signal" aria-label="选择信号日">${opts(rec.map(m=>[m.day,m.day]),rec[0].day)}</select></div>
 <div id="monthRead"></div></aside></div>
 <div class="ledger"><div class="row shelf">${tabs([['months','逐月明细'],['summary','方向检验'],['method','计算说明']],'months','record','双股记录')}
 <button id="savePair"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M8 1v9M4 6l4 4 4-4M2 10v4h12v-4"/></svg>导出 CSV</button></div>
 <div id="months">${table(['信号日','模型相似度','当月收益相关','随后 20 日去市场相关','学习距离','正向 / 反向排名','距离变化','随后相关变化','方向','兑现日'],rec.map(m=>`<tr class="click" data-month="${m.day}"><td><button>${m.day}</button></td><td>${fmt(m.score)}</td><td>${fmt(m.current)}</td><td>${fmt(m.outcome)}</td><td>${fmt(m.distance)}</td><td>${m.left||'—'} / ${m.right||'—'}</td><td>${codes(m.delta)}</td><td>${codes(m.change)}</td><td>${verdict(m)}</td><td>${m.end}</td></tr>`).join(''))}</div>
 <div id="summary" hidden class="pairSummary"><div>${table(['统计项','次数 / 可比月数'],[['互为前十',count('score')?strong+' / '+count('score'):'—'],['距离缩短后相关提高',result(active.filter(m=>m.test<3))],['距离拉长后相关下降',result(active.filter(m=>m.test>2))],['方向符合 / 明显变化',result(active)]].map(([l,v])=>`<tr><td>${l}</td><td>${v}</td></tr>`).join(''))}</div>
 <div><h3>距离变化能否预示后续联动？</h3><p>与三个月前相比，学习距离至少变化 0.025 才计入。距离缩短、随后相关提高，或距离拉长、随后相关下降，记为符合。两期都使用各自月末之后 20 个交易日的去市场相关。</p>
 <p>全市场原研究按月等权，方向符合率 46.70%，始终判断相关下降为 50.32%。单对股票最多只有 19 次对照，不能据此推断交易胜率。</p></div></div>
 <div id="method" hidden><p><b>模型相似度</b>　按 2024 年末冻结的权重计算每个月末的学习距离 d，再换算为 1 − d² / 2。数值越大越相似，不能读作概率。正向是对照股在第一只股票近邻中的排名，反向相反，仅列前十。</p>
 <p><b>当月收益相关</b>　用该自然月内两只股票的日收益率计算皮尔逊相关，包含市场共同涨跌。它与月末模型使用的历史窗口有重叠，只用于同期对照。</p>
 <p><b>随后 20 日</b>　用信号日估计的市场敏感度，扣除之后 20 个交易日的市场影响，计算两组剩余收益的相关系数。结果到兑现日才可知。当前快照截止 ${u.day}，11 月末信号还未走完窗口。</p>
 <p>两条相关曲线均要求共同有效天数达到窗口的 90%，且收益有波动。月末不在模型范围内时缺少相似度与后续检验。压缩结果保留约三位小数精度，方向判定使用原始计算的边界校正。</p></div></div>`
 $('#savePair').onclick=()=>exportTrack(rows,a,b)
 switchView('record',k=>{for(const t of ['summary','months','method'])$('#'+t).hidden=k!==t})
 let fixed=rows.findIndex(m=>m.day===signal),field='current'
 if(fixed<0)fixed=rows.length-1
 function plotSeries(){
   const panel=$('#trend'),w=Math.max(272,panel.clientWidth),h=w<480?225:272
   const start=42,end=w-14,low=h-34,high=14
   const values=rows.flatMap(r=>[r.score,r[field]]).filter(Number.isFinite)
   const max=Math.min(1,Math.max(.4,Math.ceil((Math.max(...values,0)+.03)*5)/5))
   const min=Math.max(-1,Math.min(0,Math.floor((Math.min(...values)-.03)*5)/5))
   const x=k=>start+k*(end-start)/(rows.length-1),y=v=>low-(v-min)*(low-high)/(max-min)
   const colors=['#175fc2','#c06418'],keys=['score',field],labels=['模型相似度',field==='current'?'当月收益相关':'随后 20 日去市场相关']
   const series=keys.map((key,i)=>{
     let d='',dots='',join=false
     rows.forEach((m,j)=>{
       if(m[key]==null){join=false;return}
       const p=x(j),q=y(m[key])
       d+=(join?'L':'M')+p+' '+q;join=true
       dots+='<circle cx="'+p+'" cy="'+q+'" r="2.6" stroke-width="1.5" fill="white"/>'
     })
     return `<g stroke="${colors[i]}"><path d="${d}" stroke-width="2.3" fill="none" stroke-linejoin="round"/>${dots}</g>`
   }).join('')
   let grid=''
   for(let v=min;v<=max+.001;v+=max-min>1.65?.4:.2){
     grid+=`<path d="M${start} ${y(v)}H${end}" stroke="${Math.abs(v)<.01?'#abbccf':'#e3eaf2'}"/><text x="${start-9}" y="${y(v)+4}" text-anchor="end">${fmt(Math.abs(v)<.01?0:v,1)}</text>`
   }
   if(!values.length)grid+='<text x="'+((start+end)/2)+'" y="'+((high+low)/2)+'" text-anchor="middle">本期没有可比的月度记录</text>'
   const ticks=w<480?[0,7,14,21]:[0,3,6,9,12,15,18,21]
   panel.innerHTML=`<svg width="${w}" height="${h}" role="slider" aria-label="选择历史月份" tabindex="0" aria-valuemin="1" aria-valuemax="22">${grid}${ticks.map(k=>`<text x="${x(k)}" y="${h-8}" text-anchor="${k===21?'end':'middle'}">${rows[k].day.slice(2,7).replace('-','/')}</text>`).join('')}${series}<g id="cursor"></g></svg>`
   $('#trackHint').textContent=(field==='current'?'按自然月比较日收益率，包含市场共同涨跌。':'按信号月排列，去除市场影响后计算。到兑现日才可知。')+
     (count('score')<22||count(field)<22?'相似度 '+count('score')+' 个月，相关性 '+count(field)+' 个月。缺值留空。':'点击图中月份可固定读数。')
   const chart=panel.firstElementChild
   function read(k){
     const m=rows[k]
     chart.setAttribute('aria-valuenow',k+1)
     chart.setAttribute('aria-valuetext',m.day+' '+keys.map((key,j)=>labels[j]+fmt(m[key])).join('，'))
     $('#trackLegend').innerHTML=keys.map((key,j)=>`<span style="--key:${colors[j]}">${labels[j]} <b>${fmt(m[key])}</b></span>`).join('')+'<time>'+m.day.slice(0,7)+'</time>'
     $('#cursor').innerHTML=`<path d="M${x(k)} ${high}V${low}" stroke="#7d93af" stroke-dasharray="3 3"/>`+keys.map((key,i)=>m[key]==null?'':`<circle cx="${x(k)}" cy="${y(m[key])}" r="4.5" fill="${colors[i]}" stroke="white" stroke-width="1.6"/>`).join('')
     $('#signal').value=m.day
     const missing=[]
     if(m.absent.length)missing.push(m.absent.map(name).join('、')+'当月末不在模型可比范围。')
     if(m.current==null)missing.push('当月共同有效天数不足 '+m.minimum+' 日或收益无波动。')
     if(m.score!=null&&m.outcome==null)missing.push('后续窗口共同有效天数不足 18 日或收益无波动。')
     $('#monthRead').innerHTML='<dl>'+fmtRows([['模型相似度',fmt(m.score)],['当月收益相关',fmt(m.current)],['随后 20 日去市场相关',fmt(m.outcome)],['兑现日',m.outcome==null?'—':m.end],['学习距离',fmt(m.distance)], [name(a)+' → '+name(b),rank(m,m.left)], [name(b)+' → '+name(a),rank(m,m.right)]])+'</dl>'+(missing.length?'<p>'+missing.join('')+'</p>':'')
     document.querySelectorAll('[data-month]').forEach(row=>row.classList.toggle('selected',row.dataset.month===m.day))
   }
   const index=e=>Math.max(0,Math.min(21,Math.round((e.clientX-chart.getBoundingClientRect().left-start)*21/(end-start))))
   function pin(k){fixed=k;read(k)}
   chart.onpointermove=e=>{if(e.pointerType==='mouse')read(index(e))}
   chart.onpointerleave=()=>read(fixed)
   chart.onclick=e=>pin(index(e))
   chart.onkeydown=e=>{
     const k={Home:0,End:21,ArrowLeft:fixed-1,ArrowRight:fixed+1}[e.key]
     if(k!=null){e.preventDefault();pin(Math.max(0,Math.min(21,k)))}
   }
   $('#signal').onchange=e=>pin(rows.findIndex(m=>m.day===e.target.value))
   on('[data-month]',el=>{pin(rows.findIndex(m=>m.day===el.dataset.month));$('.trackLayout').scrollIntoView({block:'start',behavior:motion()?'smooth':'auto'})})
   read(fixed)
 }
 switchView('window',k=>{field=k;plotSeries()})
 renderPlot=()=>{if(!$('#timeDesk').hidden)plotSeries()}
 renderPlot()
}
