'use strict'
/*
MIT License

Copyright (c) 2026 huangyang-stock-research contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*/
const num=Number.isFinite,fmt=(x,n=2)=>num(x)?x.toFixed(n):'—',esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const blue='#446fd6',red='#d45d50',green='#269884'
function calculate(d){
const {financial:F,market:M,dividend:D}=d
const bank=d.industry==='bank',multi=d.marketMode==='classes'
if(d.bank&&!bank)throw Error('银行明细需要 industry 设为 bank')
if(bank&&d.ops)throw Error('银行不适用轮胎量价字段')
if(!D.length&&!d.noDividendData&&!d.confirmedZeroDividend)throw Error('无派息记录时请设 noDividendData，已核实无派息时用 confirmedZeroDividend')
if(d.noDividendData&&D.length)throw Error('核对分红缺失标记')
const isDate=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
if(!M.length||M.some(r=>!isDate(r[0]))||F.some(r=>!isDate(r[1]))||D.some(r=>!isDate(r[1])))throw Error('检查行情、披露日或除息日')
if(d.multiClass&&d.code==='DEMO.BANK'&&d.demo!==true)throw Error('请替换演示证券代码')
if(d.marketMode&&!['classes','single','priceOnly'].includes(d.marketMode))throw Error('核对市场口径')
if((d.multiClass||['600036','600036.SH','SH600036'].includes(d.code))&&!multi&&d.marketMode!=='priceOnly')throw Error('多地上市请选择 classes 或 priceOnly')
if(D.some(a=>!Number.isFinite(a[0])||!Number.isFinite(a[2])||!Number.isFinite(a[3])||a[1]>M.at(-1)[0]))throw Error('核验分红年份、除息日与金额')
if(M.some((a,i)=>i&&a[0].slice(0,7)===M[i-1][0].slice(0,7)))throw Error('每月只保留最后交易日')
if(!Object.values(d.balance).every(rows=>rows.every(a=>Number.isFinite(a[1]))))throw Error('核验资产负债表金额')
const num=Number.isFinite, ratio=(v,u)=>num(v)&&num(u)&&u>0?v/u:null
function check(ok,msg){if(!ok)throw new Error(msg)}
for(const L of [F,M]){check(L.length>0,"数据为空");L.forEach(([p],i)=>check(!i||L[i-1][0]<p,"日期须递增且唯一 "+p))}
const by=new Map(F.map(row=>[row[0],row]))
let Q=[]
for(const [k,date,r,c,p,b,o] of F){
 const y=+k.slice(0,4),q=+k.at(-1),prior=by.get((y-1)+'Q'+q),annual=by.get((y-1)+'Q4'),prev=by.get(y+'Q'+(q-1))
 check(/^20\d\dQ[1-4]$/.test(k)&&[r,p].every(num)&&(num(c)||bank&&c===null)&&r>0&&/^\d{4}-\d\d-\d\d$/.test(date)&&date>=k.slice(0,4)+['','-03-31','-06-30','-09-30','-12-31'][q],'核对财报 '+k)
 if(q<4&&(!prior||!annual))continue
 let [rev,cost,net,cfo]=[2,3,4,6].map(j=>{let v=by.get(k)[j];return !num(v)?null:q===4?v:[prior[j],annual[j]].every(num)?annual[j]+v-prior[j]:null})
 const single=j=>q===1?by.get(k)[j]:prev&&num(prev[j])&&num(by.get(k)[j])?by.get(k)[j]-prev[j]:null
 if(!num(b))continue
 check(num(rev)&&rev>0&&num(net),'核对滚动业绩 '+k)
 Q.push({k,date:[date,...(q==4?[]:[prior[1],annual[1]])].sort().at(-1),rev,net,cost,b,cfo,gm:bank||!num(cost)?null:100*(1-cost/rev),nm:100*net/rev,sr:single(2),sc:single(3),sp:single(4),so:single(6),month:y*12+q*3})
}
const vals=[]
for(let [day,px,shares,parts] of M){
 check(/^\d{4}-\d\d-\d\d$/.test(day)&&num(px)&&num(shares)&&px>0&&shares>0,'核对行情 '+day)
 const q=Q.filter(x=>x.date<=day).at(-1)
 if(!q)continue
 const cut=new Date(day);cut.setUTCFullYear(cut.getUTCFullYear()-1)
 const paid=D.filter(a=>a[1]<=day&&a[1]>cut.toISOString().slice(0,10))
 let cap=d.marketMode==='priceOnly'?null:px*shares
 if(multi){
   check(Array.isArray(parts)&&parts.length>=2&&parts.every(a=>Array.isArray(a)&&a.length===3&&a.every(x=>num(x)&&x>0)),'按股类填写股本、收盘、汇率 '+day)
   check(Math.abs(parts.reduce((a,r)=>a+r[0],0)-shares)<.0001&&Math.abs(parts[0][1]-px)<.0001&&parts[0][2]===1,'核对分股类合计及 A 股价格 '+day)
   cap=parts.reduce((a,[n,p,fx])=>a+n*p*fx,0)
 }else check(!parts,'提供分股类数据时请设 marketMode 为 classes')
 vals.push({day,px,shares,cap,pe:ratio(cap,q.net),pb:ratio(cap,q.b),ps:ratio(cap,q.rev),dy:d.noDividendData?null:paid.reduce((a,r)=>a+r[2],0)*100/px,report:q.k,month:+day.slice(0,4)*12+Number(day.slice(5,7))})
}
check(vals.length&&vals.at(-1).day===M.at(-1)[0],"缺少能与收盘日配对的财报")
Q=Q.filter(x=>x.date<=vals.at(-1).day)
const divs=[...new Set(D.map(a=>a[0]))].sort().map(y=>{const ds=D.filter(a=>a[0]===y&&a[1]<=vals.at(-1).day),amt=ds.reduce((a,x)=>a+x[3],0),net=by.get(y+'Q4')?.[1]<=vals.at(-1).day?by.get(y+'Q4')?.[4]:null;return {y,amt,n:ds.length,rate:net>0?amt/net*100:null,net}}).filter(a=>a.n)
function stats(key,n=60){
 let v=vals.at(-1),a=vals.filter(t=>t.month>v.month-n).map(x=>x[key]).filter(num).sort((a,b)=>a-b)
 if(!a.length)return null
 const mean=a.reduce((x,y)=>x+y,0)/a.length,sd=Math.sqrt(a.reduce((s,x)=>s+(x-mean)**2,0)/a.length)
 return {mean,sd,n:a.length,mid:(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2,pct:num(v[key])?100*a.filter(x=>x<=v[key]).length/a.length:null}
}
return {Q,vals,divs,stats}
}
function chart(id,bars,lines,opt={}){
 const W=1040,H=opt.mini?266:342,L=opt.mini?12:68,R=opt.mini?12:(opt.area?121:70),T=34,B=H-(opt.slant?111:44), w=W-L-R
 const data=[...bars,...lines.flatMap(l=>l.pts)],min=opt.cat?-.5:Math.min(...data.map(p=>p.x))-1,max=opt.cat?bars.length-.5:Math.max(...data.map(p=>p.x))+1
 const X=v=>L+w*(v-min)/(max-min)
 function axis(a){
  a=a.filter(num);let lo=Math.min(0,...a),hi=Math.max(0,...a)
  if(hi===lo)hi++
  let raw=(hi-lo)/4,p=10**Math.floor(Math.log10(raw)),step=([1,1.25,1.5,2,2.5,3,4,5,6,7.5,8,9,10].find(s=>s*p>=raw)||10)*p
  let start=Math.floor(lo/step)*step,end=Math.ceil(hi/step)*step
  return {y:v=>B-(v-start)/(end-start)*(B-T),ticks:Array.from({length:Math.round((end-start)/step)+1},(_,i)=>start+step*i)}
 }
 let axes=[0,1].map(i=>axis([...(i?[]:bars.map(b=>b.v)),...lines.filter(l=>+!!l.right===i).flatMap(l=>l.pts.map(p=>p.v)),...(i?[]:(opt.refs||[]).map(t=>t.v))]))
 const y=axes[0].y,labels=(x,y,s,fill='#6d7a91',anchor='middle',extra='')=>`<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${fill}" ${extra}>${esc(s)}</text>`
 let g=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(id)}"><defs><linearGradient id="b${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#608cf0"/><stop offset="1" stop-color="${blue}"/></linearGradient></defs>`
 if(!opt.mini){
 g+=labels(L,17,opt.left||'亿元','#586987','start')+labels(W-R,17,opt.right||'','#586987','end')
 for(let v of axes[0].ticks)g+=`<path d="M${L} ${y(v)}H${W-R}" stroke="${v===0?'#c3ccdc':'#e8ecf3'}"/>`+labels(L-10,y(v)+5,+v.toFixed(2),'#76849a','end')
 if(opt.right)for(let v of axes[1].ticks)g+=labels(W-R+9,axes[1].y(v)+5,+v.toFixed(2)+(opt.right==='%'?'%':''),'#76849a','start')
 if(!opt.cat)for(let m=Math.ceil(min/12)*12;m<max;m+=12){let pos=X(m);if(pos>L-3&&pos<W-R+3&&m>min+0.1)g+=labels(pos,B+25,(m/12-1)+'.12')}
 }else g+=`<path d="M${L} ${y(0)}H${W-R}" stroke="#ced7e7"/>`
 if(opt.split){let a=X(opt.split-.5);g+=`<path d="M${a} ${T-5}V${B}" stroke="#cbd6e9" stroke-dasharray="4 3"/>`}
 let bw=Math.min(opt.mini?84:62,w/(max-min)*(opt.cat ? .57:1.46))
 bars.forEach(({x,v,c,label,tip})=>{
 const pos=X(x),yy=num(v)?y(v):y(0)
 if(num(v))g+=`<rect x="${pos-bw/2}" y="${Math.min(yy,y(0))}" width="${bw}" height="${Math.max(.5,Math.abs(yy-y(0)))}" rx="1.8" fill="${c||`url(#b${id})`}"><title>${esc(tip||label)} · ${fmt(v)}</title></rect>`
 if(opt.cat){
 g+=labels(pos,B+(opt.mini?37:21),label,'#35435b',opt.slant?'end':'middle',opt.slant?`transform="rotate(-38 ${pos} ${B+21})"`:'')
 if(!opt.noText)g+=labels(pos,yy+(id==='d'&&v>0&&B-yy>25?19:v<0?(opt.mini?27:17):-7),fmt(v,opt.slant?1:2)+(opt.suffix||''),id==='d'&&v>0&&B-yy>25?'white':(c||blue))
 }
 })
 for(let l of lines){
 let Y=axes[l.right?1:0].y,pts=l.pts.filter(p=>num(p.v)),path='',go='M'
 if(!pts.length)continue
 for(let p of l.pts){if(!num(p.v)){go='M';continue}path+=`${go}${X(p.x)},${Y(p.v)} `;go='L'}
 if(opt.area&&pts.length===l.pts.length)g+=`<path d="${path}L${X(pts.at(-1).x)} ${B}H${X(pts[0].x)}Z" fill="${blue}" opacity=".08"/>`
 g+=`<path d="${path}" stroke="${l.c}" stroke-width="2.4" fill="none" stroke-linejoin="round"/>`
 for(let p of pts)g+=`<circle cx="${X(p.x)}" cy="${Y(p.v)}" r="${opt.cat?4:2.3}" fill="${l.c}" stroke="white" stroke-width=".6"><title>${esc(p.label)} · ${esc(l.name)} ${fmt(p.v)}${l.unit||''}</title></circle>`
 }
 for(let t of opt.refs||[])g+=`<path d="M${L} ${y(t.v)}H${W-R}" stroke="${t.c}" stroke-dasharray="6 5" stroke-width="1.4"/>`+labels(W-R+9,y(t.v)+4,t.name+' '+fmt(t.v),t.c,'start','style="paint-order:stroke;stroke:white;stroke-width:4"')
 return `<div class="plot${opt.mini?' mini':''}">${g}</svg></div>`
}
function content(d){
 if(!/^[\w.\-]{2,20}$/.test(d.code))throw Error("代码格式错误");
 const {Q,vals,divs,stats}=calculate(d),v=vals.at(-1),q=Q.at(-1),qs=Q.filter(z=>z.month>=q.month-60),vs=vals.filter(t=>t.month>v.month-60)
 const note=i=>(d.notes?.[i]||[]).map((s,j)=>j?`<p>${esc(s)}</p>`:`<h3>${esc(s)}</h3>`).join(''),pct=x=>num(x)?fmt(x)+'%':'—',mul=x=>num(x)?fmt(x)+' 倍':'—'
 const tab=(hs,rows)=>`<div class="scroll"><table><thead><tr>${hs.map(x=>`<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(a=>`<tr>${a.map(x=>`<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
 const legend=(...items)=>`<div class="legend">${items.map(([c,l])=>`<span style="--c:${c}">${esc(l)}</span>`).join('')}</div>`
 const panel=(title,sub,body)=>`<article><h2>${esc(title)}</h2><small>${esc(sub)}</small>${body}</article>`
 const qbars=k=>qs.map(z=>({x:z.month,v:z[k],label:z.k})),line=(list,k,c,name,right=true)=>({c,name,right,pts:list.map(z=>({x:z.month,v:z[k],label:z.k||z.day}))})
 const bank=d.industry==='bank'
 const extra=operations(d,{Q,vals,stats,esc,fmt,num,tab,panel})
 const old=qs.find(t=>t.month===q.month-60)
 function growth(a,b,n){return num(a)&&b>0&&a>=0?((a/b)**(1/n)-1)*100:null}
 let gs=['营收','归母净利','净资产','总市值'].map((s,i)=>{let k=['rev','net','b'][i],b=vals.find(t=>t.month===v.month-60);let val=i===3?growth(v.cap,b?.cap,5):growth(q[k],old?.[k],5);return {x:i,label:s,v:val,c:val<0?red:blue}})
 const tile=(title,value,s)=>`<div class="tile"><small>${title}</small><strong>${value}</strong><small>${s}</small></div>`
 let head=`<div class="hero"><div class="grid">${tile('总市值 · 亿元',fmt(v.cap),'收盘 '+fmt(v.px)+' 元  /  '+fmt(v.shares)+' 亿股')}${tile('营业收入 TTM · 亿元',fmt(q.rev),'归母净利 '+fmt(q.net)+' 亿元')}${tile('市盈率 PE · TTM',mul(v.pe),'PB '+fmt(v.pb)+'  /  PS '+fmt(v.ps))}${tile('归母净利率 · TTM',pct(q.nm),bank?'银行 · 见经营图解':'毛利率 '+pct(q.gm))}</div><article class="growth"><h2>近五年复合增长率</h2><small>${esc(q.k)} 同季比较 · 市值按行情月比较</small>${chart('g',gs,[],{cat:true,mini:true,suffix:'%'})}</article></div>`
 let a=d.marketMode==='priceOnly'?null:panel('业绩 + 市值 双轴图','季度滚动营收与月度总市值 · 悬停查看数值',legend([blue,'营业收入 TTM（左）'],[red,'总市值（右）'])+chart('r',qbars('rev'),[line(vals.filter(x=>x.month>=qs[0].month),'cap',red,'总市值')],{left:'营收 / 亿元',right:'市值 / 亿元'})+`<small>蓝柱对应报告期末，红线为市场当时的价格。左右刻度独立，交点没有估值含义。TTM 表示最近四个季度之和。</small>`+note(0)+(d.ops?tab(['期间','销量 / 万条','均价 / 元每条','销量同比','均价同比','四项原料价格同比'],d.ops.map(([k,n,r,...rest])=>[k,fmt(n),fmt(r/n),...rest.map(pct)])):''))
 let b=bank?null:panel('利润趋势 · TTM 净利润与利润率','同一季末向前滚动四季。归母净利率按归母净利润除以营收计算。',legend([blue,'归母净利润（左）'],[red,'归母净利率（右）'],[green,'毛利率（右）'])+chart('p',qbars('net'),[line(qs,'nm',red,'归母净利率'),line(qs,'gm',green,'毛利率')],{right:'%'})+note(1)+tab(['单季','收入 / 亿','毛利 / 亿','毛利率','归母 / 亿','归母净利率','经营净现金 / 亿'],qs.slice(-8).filter(r=>num(r.sr)&&r.sr>0).map(r=>[r.k,fmt(r.sr),fmt(r.sr-r.sc),pct(100*(1-r.sc/r.sr)),fmt(r.sp),pct(r.sp/r.sr*100),fmt(r.so)])))
 if(bank)b=panel('银行盈利 · 归母净利润与归母净利率','银行净利差、净利息收益率和减值另见经营图解。',legend([blue,'归母净利 TTM（左）'],[red,'归母净利率（右）'])+chart('pbk',qbars('net'),[line(qs,'nm',red,'归母净利率')],{right:'%'})+note(1)+tab(['单季','营收 / 亿','归母 / 亿','归母净利率'],qs.slice(-8).filter(r=>r.sr>0).map(r=>[r.k,fmt(r.sr),fmt(r.sp),pct(100*r.sp/r.sr)])))
 if(d.marketMode==='priceOnly')a=panel('营收趋势','缺少分股类行情，总市值及相应倍数停用。',chart('pr',qbars('rev'),[],{left:'营收 / 亿元'})+note(0))
 let ds=divs.filter(x=>num(x.net))
 let c=panel('年度公司分红与分红率','归属年度合并已实施的中期及年末现金分红 · 紫线为现金分红总额 ÷ 年度归母净利润',legend([blue,'一年一次'],[red,'一年多次'],['#8156b4','分红率（右）'])+(ds.length?chart('d',ds.map((x,i)=>({x:i,label:x.y,c:x.n>1?red:blue,v:x.amt})),[{right:true,c:'#8156b4',name:'分红率',pts:ds.map((x,i)=>({x:i,label:x.y,v:x.rate}))}],{cat:true,right:'%'}):'<p>没有可匹配的分红和年报数据。</p>')+note(2)+tab(['归属年','实施次数','分红 / 亿','全年归母 / 亿','分红率'],divs.map(z=>[z.y,z.n,fmt(z.amt),fmt(z.net),pct(z.rate)])))
 let assets=d.balance['资产'],debts=d.balance['负债'],sum=a=>a.reduce((s,t)=>s+t[1],0)
 let h=panel('资产负债结构',q.k+' 合并报表 · 大项按金额排序，剩余项目分别合并',legend([blue,'资产 '+fmt(sum(assets))+' 亿'],[red,'负债 '+fmt(sum(debts))+' 亿'],['#52617a','资产负债率 '+pct(100*sum(debts)/sum(assets))])+chart('s',[...assets,...debts].map(([k,v],i)=>({x:i,v,label:k.replace('一年内到期的非流动负债','一年内到期非流动负债'),c:i<assets.length?blue:red})),[],{slant:true,cat:true,split:assets.length})+note(3))
 let names=['市盈率 PE','市销率 PS','市净率 PB','股息率'],keys=['pe','ps','pb','dy']
 let e=panel('公司估值趋势','按行情日已披露财务数据计算 · 最近 60 个月，末月截至 '+v.day,`<div class="metrics">`+keys.map((k,i)=>{
 const s=stats(k),suffix=i===3?'%':'倍'
 if(!s)return `<p>${names[i]} 暂无可用数据　</p>`
 let refs=s.n<12||!s.sd?[]:[{v:s.mean+s.sd,name:'+1σ',c:i===3?green:red},{v:s.mean,name:'均值',c:'#b78417'},{v:s.mean-s.sd,name:'−1σ',c:i===3?red:green}]
 return `<input type="radio" name="metric" id="m${i}" ${i===keys.findIndex(x=>stats(x))?'checked':''}><label for="m${i}">${names[i]}　${fmt(v[k])}${suffix}</label><section>${chart('v'+i,[],[line(vs,k,blue,names[i],false)],{left:suffix,refs,area:true})}<p>有效样本 ${s.n} 个　均值 ${fmt(s.mean)}　总体标准差 ${fmt(s.sd)}　中位数 ${fmt(s.mid)}　五年窗口分位 ${pct(s.pct)}<br>近三年窗口　有效样本 ${stats(k,36)?.n||0} 个　中位数 ${fmt(stats(k,36)?.mid)}　当前经验分位 ${pct(stats(k,36)?.pct)}</p></section>`
 }).join('')+`</div><small>虚线表示样本均值及上下一个总体标准差，少于 12 个有效月或无波动时略去。股息率上高下低分别用绿、红，其余指标相反。经验分位为不高于当前值的样本比例。亏损期 PE 留空。股息率按过去 12 个月除息的税前每股现金之和计算，数值高低的含义与 PE 不同。</small>`+note(4)+(d.peers?.length?tab(['同业','市值 / 亿','PE','PB','股息率','营收 / 亿','营收同比','归母 / 亿','归母同比','加权 ROE'],d.peers.map(([nm,code,cap,pe,pb,dy,rev,rg,n,ng,roe])=>[nm,fmt(cap),num(pe)?(pe>0?fmt(pe):'不适用'):'—',fmt(pb,3),pct(dy),fmt(rev),pct(rg),fmt(n),pct(ng),pct(roe)]))+`<small>同行均按 ${esc(q.k)} 年初至报告期末比较。股息率按行情源原口径，PE 为滚动口径。</small>`:''))
 const s=stats('pe')
 if(s&&s.n>=12&&v.pe>0){
 let pegrid=[s.mean-s.sd,s.mid,s.mean,s.mean+s.sd].filter(z=>z>0)
 e+=panel('反推市值需要的利润','每格为假设归母净利 × 假设 PE，单位为亿元。利润上下浮动 20% 用作压力测试。',tab(['归母 / 亿',...pegrid.map(t=>fmt(t)+' 倍')],[.8,1,1.2].map(t=>[fmt(q.net*t),...pegrid.map(x=>fmt(x*q.net*t))]))+`<p>维持当前 ${fmt(v.cap)} 亿元市值，若回到样本中位数 ${fmt(s.mid)} 倍，需要 ${fmt(v.cap/s.mid)} 亿元归母利润。若利润减少 20% 且市值不变，PE 将升至 ${fmt(v.pe/.8)} 倍。情景不代表预测。</p>`)
 }
 let files=[['公司分红',['归属年度','除息日','每股税前元','派现亿元'],d.dividend],['资产负债表',['时点','分类','科目','亿元'],Object.entries(d.balance).flatMap(([k,z])=>z.map(t=>[q.k,k,...t]))],['公司业绩',['报告期','披露日','累计收入亿','累计成本亿','累计归母亿','期末归母净资产亿','累计经营净现金亿','来源'],d.financial],['股本与市值',['行情日','收盘元','总股本亿股','总市值亿','已知财报期','PE','PS','PB','股息率%'],vals.map(z=>[z.day,z.px,z.shares,z.cap,z.report,z.pe,z.ps,z.pb,z.dy])]]
 if(d.marketMode==='classes')files.push(['各类股本',['行情日','序号','股本亿股','收盘原币','人民币汇率'],d.market.flatMap(([day,px,shares,parts])=>parts.map((p,i)=>[day,i+1,...p]))])
 files.push(...extra.files)
 let links=files.map(([nm,hs,rows])=>`<a download="${nm}.csv" href="data:text/csv;charset=utf-8,%EF%BB%BF${encodeURIComponent([hs,...rows].map(a=>a.map(x=>'"'+(typeof x==='string'?x.replace(/^[\s]*[=+@\t-]/,"'$&"):String(x??'')).replaceAll('"','""')+'"').join(',')).join('\r\n'))}">${nm} ↓</a>`).join('')
 const link=([t,u])=>/^https?:\/\//.test(u)?`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)} ↗</a>`:esc(t)
 let data=panel('四张底表、经营明细与原始出处','下载 CSV，或展开下方明细查看。财务金额以亿元计。',`<div class="links">${links}<a download="data.json" href="data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(d))}">全部数据 JSON ↓</a></div><p>${esc(d.method||'')}</p><p>滚动值 = 上年全年 + 当期累计 − 上年同期累计。${d.marketMode==='classes'?'总市值按每类股本 × 各自未复权价 × 当日人民币汇率求和，股息率使用 A 股价格。':d.marketMode==='priceOnly'?'缺少分股类资料，市值及对应倍数停用。':'总市值 = 不复权股价 × 当日总股本。'}PE、PS、PB 分别使用滚动归母利润、滚动营收和最近归母净资产。五年复合增长率 =（期末 ÷ 期初）​的五次方根 − 1。</p><div class="links">${d.sources.map(link).join('')}</div><details><summary>逐季公告及计算结果</summary><div class="links">${d.financial.map(r=>link([r[0],r[7]])).join('')}</div>${tab(['期间','披露日','TTM 营收','TTM 归母','TTM 经营净现金','归母净资产'],Q.map(r=>[r.k,r.date,...[r.rev,r.net,r.cfo,r.b].map(n=>fmt(n))]))}</details>`+files.map(([nm,hs,rows],i)=>`<details><summary>${nm}</summary>${tab(i==2?hs.slice(0,-1):hs,rows.map(r=>(i==2?r.slice(0,-1):r).map(x=>num(x)&&!Number.isInteger(x)?fmt(x,4):x??'—')))}</details>`).join(''))
 return `<header><div><small>公司研究　/　${esc(d.code)}</small><h1>${esc(d.name)} · 经营与估值分析</h1></div><small>行情　${v.day}<br>财报　${q.k}　于 ${q.date} 披露</small></header>`+head+`<main>${[a,b,extra.view,c,h,e,data].map((s,i)=>`<input id="t${i}" type="radio" name="tab" ${i===(bank?2:0)?'checked':''}><label for="t${i}">${['业绩趋势','利润趋势','经营图解','公司分红','资产负债表','估值分析','数据与来源'][i]}</label><section>${s}</section>`).join('')}</main>`+(d.watch?.length?panel('下一期看什么','',`<ol>${d.watch.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>`):'')
}
const fs=require('node:fs')
const operations=require('./operations.cjs')
function build(d){
 const runtime=fs.readFileSync(__filename,'utf8').split("const fs=require(")[0]+'\n'+operations.toString()+'\n'
 return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(d.name)} · 经营与估值分析</title><style>*{box-sizing:border-box}body{margin:0;background:#f3f5f9;color:#16223b;font:15px/1.65 "Microsoft YaHei",system-ui,sans-serif;font-variant-numeric:tabular-nums}#app,footer{max-width:1200px;padding:0 3.2%;margin:auto}header{display:flex;align-items:center;justify-content:space-between;margin:29px 0 18px}header>small{text-align:right}h1,h2,h3,p{margin:0}h1{font-size:clamp(23px,3.3vw,35px);letter-spacing:-.04em}h2{font-size:19px}h3{font-size:18px;margin:22px 0 6px}p,li{color:#384961;margin:8px 0;line-height:1.85}small,.legend,footer{font-size:13px;color:#62728b}article,.tile{background:white;border:1px solid #e4e9f2;border-radius:14px;padding:22px 26px;box-shadow:0 2px 5px #1a377606;min-width:0}article+article,main+article{margin-top:18px}.hero,.grid{display:grid;grid-template-columns:1fr 1fr;gap:13px;min-width:0}.hero{grid-template-columns:1fr 1.05fr}.tile{padding:15px 18px}strong{display:block;font-size:26px;line-height:1.6}.growth{padding:16px 20px}.growth svg{width:100%;height:auto}.plot{overflow:auto}svg{display:block;width:100%;min-width:690px;font-size:14px}rect:hover,circle:hover{opacity:.67;cursor:crosshair}circle:hover{r:5px}.mini svg{min-width:0;font-size:27px;height:145px}.legend{display:flex;gap:22px;flex-wrap:wrap;margin:14px 0}.legend span:before{content:'';display:inline-block;width:10px;height:10px;background:var(--c);margin-right:6px;border-radius:2px}main,.metrics{display:flex;flex-wrap:wrap;align-items:start;margin-top:16px}section{width:100%;order:1;display:none;min-width:0;margin-top:15px}input[type=radio]{position:absolute;opacity:0}label{cursor:pointer;border-bottom:3px solid transparent;padding:10px 18px;font-weight:600;color:#5c6c84}input:checked+label{color:#305dcc;border-color:#386be2}input:focus-visible+label{outline:2px solid #386be2}input:checked+label+section{display:block}.metrics label,.links a,button,.file{font:inherit;font-size:13px;background:#f1f5fc;border:0;border-radius:7px;margin:3px;padding:7px 11px;color:#33558d;text-decoration:none;cursor:pointer}.metrics input:checked+label{background:#345dc6;color:white}.links{display:flex;flex-wrap:wrap;margin:10px 0}.links a:hover,button:hover,.file:hover{background:#dbe6ff}.scroll{overflow:auto;margin:16px 0}table{border-collapse:collapse;min-width:100%;white-space:nowrap;font-size:14px}td,th{text-align:right;padding:9px 11px;border-bottom:1px solid #e8edf6}td:first-child,th:first-child{text-align:left}th{background:#f0f4fb;color:#405374}tbody tr:hover{background:#f6f9ff}summary{cursor:pointer;padding:10px 0;border-bottom:1px solid #e6ebf3;color:#315aaf}footer{margin:21px auto 40px}ol{padding-left:23px}li::marker{color:#386be2;font-weight:700}@media(max-width:860px){.hero{grid-template-columns:1fr}.mini svg{max-height:170px}.tile,article{padding:15px}header{align-items:start;gap:10px}header>small{font-size:11px}label{padding:8px;font-size:14px}.grid{gap:8px}strong{font-size:21px}small{font-size:12px}}@media print{body{background:white;font-size:12px}.plot svg{min-width:0}section{display:block;break-inside:avoid}main,.metrics{display:block}label,.file,button,details{display:none}.metrics label{display:inline-block;color:#234}article{break-inside:auto;margin:16px 0}svg,table,.hero,h2,h3{break-inside:avoid}.scroll{overflow:visible}td,th{font-size:9px;padding:4px}.links{display:none}}.matrix{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:18px 0}
.matrix figure{margin:0;padding:16px 17px;min-width:0;background:radial-gradient(ellipse at center,#454950,#24272e);border-radius:9px;color:white;display:flex;flex-direction:column;break-inside:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.matrix h3{margin:0;font-size:17px;line-height:1.4;font-weight:600}
.matrix b{display:inline-block;min-width:2.5em;color:#79ccff;letter-spacing:.04em;font-size:14px}
.matrix svg{width:100%;min-width:0}
.matrix .legend{font-size:12px;color:#ecf1f8;gap:4px 15px;margin:11px 0}
.matrix .legend span:before{width:15px;height:3px;vertical-align:middle}
.matrix figcaption{font-size:12px;line-height:1.7;color:#d3dce8;margin-top:auto;padding-top:8px}
.matrix figure:nth-child(odd):last-child{grid-column:1/-1}
.matrix figure:nth-child(odd):last-child svg{max-height:355px}
@media screen and (max-width:940px){.matrix{grid-template-columns:1fr}.matrix figure{padding:12px}.matrix svg{min-width:430px}}
@media print{.matrix{display:block}.matrix figure{margin-bottom:12px}.matrix svg{min-width:0;max-height:240px}.matrix figcaption{color:white}.matrix .legend{color:white}main>section{break-inside:auto}}</style><div id="app">${content(d)}</div>
 <footer>参照黄阳的学习分享《AI智能体在股票数据分析上的应用》和《图解公司运营，用数据分析招商银行发展趋势》图示独立制作。取数途径、月频、统计窗口、均值带、同行比较与压力测试为本版实现。仅供研究。<br>
 <label class="file">导入同结构 JSON<input type="file" accept=".json" id="upload" hidden></label><button onclick="window.print()">打印全部图表</button><button id="copy">复制下次调研指令</button><details><summary>如何换一家公司</summary><p>导出全部数据 JSON 可查看字段。将本文件附给助手并发送下方指令，获得新公司的 JSON 后，点击“导入同结构 JSON”。数据仅在本页切换，刷新会恢复原报告。</p><p id="prompt">请按随附 HTML 的七个页签调研【公司名或股票代码】，先确认行业。银行用存贷款、息差与拨备，非银行拆分业务规模和同比。查最新公告、同期财报、历年股本、未复权价格、分红和同行。按文件内 JSON 结构生成新数据，逐项替换旧公司的数据、判断和链接。按披露日配对，复核滚动业绩与最新估值，明确缺项。请交付可导入的 JSON 和带图结论。</p></details><span id="hint"></span></footer>
 <script>${runtime}
 document.getElementById('copy').onclick=async()=>{try{await navigator.clipboard.writeText(document.getElementById('prompt').textContent);document.getElementById('hint').textContent=' 已复制'}catch(e){document.querySelector('footer details').open=true}}
 document.getElementById('upload').onchange=async event=>{
 try{const d=JSON.parse(await event.target.files[0].text());document.getElementById('app').innerHTML=content(d);document.title=d.name+' · 经营与估值分析';document.getElementById('hint').textContent=' 已载入 '+d.code}
 catch(err){document.getElementById('hint').textContent=' 导入未完成 '+err.message}
 }
 </script></html>`
}
if(require.main===module){
 if(!process.argv[2]||!process.argv[3])throw Error('node scripts/render.cjs data.json report.html')
 const d=JSON.parse(fs.readFileSync(process.argv[2],'utf8').replace(/^\ufeff/,''))
 const html=build(d),r=calculate(d)
 fs.writeFileSync(process.argv[3],html)
 console.log(JSON.stringify({latest:r.vals.at(-1),TTM:r.Q.at(-1),PE:r.stats('pe')}))
}
module.exports={build,calculate}
