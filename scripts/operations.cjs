'use strict'
function operations(d,{Q,vals,stats,esc,fmt,num,tab,panel}){
  const bank=d.industry==='bank', latest=vals.at(-1), end=latest.month
  const windowQ=Q.filter(q=>q.month>end-120), windowM=vals.filter(v=>v.month>end-120)
  const blue='#66b7ef', orange='#ff9a54', gray='#c0c9d4', gold='#ffcf40', cyan='#22c3fb'
  const colors=[blue,orange,gray,gold], result=[], gaps=[], files=[]
  const m=k=>Number(k.slice(0,4))*12+Number(k.at(-1))*3
  const f=new Map(d.financial.filter(r=>r[1]<=latest.day).map(r=>[r[0],r]))
  const valid=k=>/^20\d\dQ[1-4]$/.test(k)
  const ratio=(a,b)=>num(a)&&num(b)&&b>0?100*a/b:null
  const diff=(a,b)=>num(a)&&num(b)?a-b:null
  const prior=k=>(+k.slice(0,4)-1)+k.slice(4)
  const series=(rows,key,label,unit='亿元',color=blue,right=false,bar=false)=>({
    label,color,right,bar,unit,pts:rows.map(x=>[x.month,x[key]??null,x.k||x.day])})
  const check=(ok,msg)=>{if(!ok)throw Error(msg)}
  function draw(no,title,seriesList,caption,refs=[]){
    const S=seriesList.filter(s=>s.pts.some(p=>num(p[1])))
    if(S.length<seriesList.length)gaps.push(no+' '+seriesList.filter(s=>!S.includes(s)).map(s=>s.label).join('、'))
    if(!S.length)return
    if(S.every(s=>s.right))S.forEach(s=>s.right=false)
    const dual=S.some(s=>s.right), W=660,H=300,L=76,R=dual?76:23,T=22,B=254
    const pts=S.flatMap(s=>s.pts),months=pts.map(p=>p[0]),lo=Math.min(...months)-1.4,hi=Math.max(...months)+1.4
    const X=x=>L+(x-lo)/(hi-lo)*(W-L-R)
    const label=(x,y,v,anchor='middle')=>`<text x="${x}" y="${y}" text-anchor="${anchor}" fill="#dce4eb" font-size="15">${esc(v)}</text>`
    let svg=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(no+' '+title)}">`
    function axis(right){
      let a=S.filter(s=>s.right===right),values=a.flatMap(s=>s.pts.map(p=>p[1])).filter(num)
      if(!right)values.push(...refs.map(r=>r.value))
      let min=Math.min(...values),max=Math.max(...values),pad=(max-min||Math.max(1,Math.abs(min)*.1))*.1
      let bottom=a.some(s=>s.bar)?Math.min(0,min-pad):min>=0?Math.max(0,min-pad):min-pad
      let top=Math.max(max+pad,a.some(s=>s.bar)?0:-Infinity)
      const raw=(top-bottom)/4,ten=10**Math.floor(Math.log10(raw)),step=Math.ceil(raw/ten*2)*ten/2
      bottom=Math.floor(bottom/step)*step
      top=Math.ceil((top-bottom)/step)*step+bottom
      const Y=v=>B-(B-T)*(v-bottom)/(top-bottom)
      for(let i=0;i<=Math.round((top-bottom)/step);i++){
        let v=bottom+i*step,y=Y(v)
        if(!right)svg+=`<path d="M${L} ${y}H${W-R}" stroke="#ced8ef" opacity="${Math.abs(v)<1e-8 ? .55 : .15}"/>`
        const tick=Math.abs(v)>=1e6?Number(v.toPrecision(3)).toExponential(1):+v.toFixed(Math.min(7,Math.max(0,1-Math.floor(Math.log10(step)))))
        svg+=label(right?W-R+8:L-8,y+5,tick+(a[0].unit==='%'?'%':''),right?'start':'end')
      }
      return Y
    }
    const A=axis(false),Z=dual?axis(true):A
    let unique=[...new Set(months)].sort((a,b)=>a-b),n=Math.min(6,unique.length)
    let lastX=-Infinity
    for(let j=0;j<n;j++){
      const mm=unique[Math.round(j*(unique.length-1)/Math.max(1,n-1))]
      if(j!==0&&j!==n-1&&(X(mm)-lastX<83||X(unique.at(-1))-X(mm)<98))continue
      lastX=X(mm)
      svg+=label(X(mm),B+27,Math.floor((mm-1)/12)+'.'+String((mm-1)%12+1).padStart(2,'0'),n===1?'middle':j===0?'start':j===n-1?'end':'middle')
    }
    for(const r of refs)svg+=`<path d="M${L} ${A(r.value)}H${W-R}" stroke="${r.color}" stroke-width="2" stroke-dasharray="9 6"/>`
    for(const s of S){
      const Y=s.right?Z:A,c=s.color
      let shape='',markers='',last=null
      const width=Math.min(30,1.45*(W-L-R)/(hi-lo))
      for(const [x,y,k] of s.pts){
        if(!num(y)){last=null;continue}
        let tip=`<title>${esc(k)} · ${esc(s.label)} ${fmt(y)} ${esc(s.unit)}</title>`
        if(s.bar)markers+=`<rect x="${X(x)-width/2}" y="${Math.min(Y(y),Y(0))}" height="${Math.abs(Y(y)-Y(0))}" width="${width}" fill="${c}">${tip}</rect>`
        else{
          shape+=(last===null||x-last>(s.gap||3)?'M':'L')+X(x)+','+Y(y)+' '
          markers+=`<circle cx="${X(x)}" cy="${Y(y)}" r="${s.pts.length>60?2:3.1}" fill="${c}">${tip}</circle>`
        }
        last=x
      }
      if(shape)svg+=`<path d="${shape}" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round" />`
      svg+=markers
    }
    const key=(color,s)=>`<span style="--c:${color}">${esc(s)}</span>`
    const labels=S.map(s=>key(s.color,s.label+' · '+(dual?s.right?'右轴 ':'左轴 ':'')+s.unit)).join('')
    const refLabels=refs.map(r=>key(r.color,r.label+' '+fmt(r.value)+S[0].unit)).join('')
    result.push(`<figure><h3><b>${esc(no)}</b>${esc(title)}</h3><div class="legend">${labels}</div><div class="plot">${svg}</svg></div>${refLabels?`<div class="legend">${refLabels}</div>`:''}<figcaption>${esc(caption)}</figcaption></figure>`)
  }
  const pair=(rows,a,b,x,y,u='亿元',v=u,dual=false)=>[series(rows,a,x,u),series(rows,b,y,v,orange,dual)]
  draw('02','收入与利润是否同步',[series(windowQ,'rev','营收 TTM','亿元',blue,false,true),series(windowQ,'net','归母净利 TTM','亿元',orange,true)],'若收入走弱而利润较稳，核查成本、减值与非经常损益。')
  function normalize(rows){
    const sorted=[...rows].sort((a,b)=>String(a.k).localeCompare(String(b.k)))
    sorted.forEach((a,i)=>check(valid(a.k)&&(!i||sorted[i-1].k!==a.k)&&f.has(a.k),'经营数据需唯一并匹配已披露财报 '+a.k))
    return sorted.map(a=>({...a,month:m(a.k)}))
  }
  function split(rows,keys,names,unit,no,title){
    check(keys.length>=1&&keys.length<=4&&keys.length===names.length,'每组业务需要 1–4 个系列')
    const all=normalize(rows.filter(r=>keys.some(k=>num(r[k])))),by=new Map(all.map(a=>[a.k,a]))
    const list=all.filter(a=>a.month>end-120)
    const growth=list.map(a=>({k:a.k,month:a.month,...Object.fromEntries(keys.map(key=>[key,diff(ratio(a[key],by.get(prior(a.k))?.[key]),100)]))}))
    const gap=all.every(r=>r.k.endsWith('4'))?12:all.every(r=>/[24]$/.test(r.k))?6:3
    const lines=(l,u)=>keys.map((k,i)=>({...series(l,k,names[i],u,colors[i]),gap}))
    draw(no+'a',title+' · 规模',lines(list,unit),'同口径比较各业务的规模和增量。')
    draw(no+'b',title+' · 同比',lines(growth,'%'),'只与上年同期比较，上年基数不为正时留空。核对增速领先者的规模。')
    files.push([no+'业务同比',['期间',...names.map(n=>n+'同比%')],growth.map(r=>[r.k,...keys.map(k=>r[k])])])
  }
  if(bank){
    const fields=['loans','deposits','corp','retail','cd','ct','rd','rt','interestIn','interestOut','loss','spread','nim','npl','nplRate','cover','allowance']
    const names=['贷款总额','存款总额','企业贷款','零售贷款','企业活期','企业定期','零售活期','零售定期','累计利息收入','累计利息支出','累计信用减值损失','净利差%','净利息收益率%','不良额','不良率%','拨备覆盖率%','贷款损失准备']
    const rows=normalize(d.bank||[]),by=new Map(rows.map(r=>[r.k,r]))
    function rolling(a,key){
      if(!num(a[key]))return null
      if(a.k.endsWith('4'))return a[key]
      const annual=by.get(prior(a.k).slice(0,4)+'Q4'),prev=by.get(prior(a.k))
      return num(annual?.[key])&&num(prev?.[key])?annual[key]+a[key]-prev[key]:null
    }
    if(!rows.length)gaps.push('缺少银行经营明细')
    for(const a of rows){
      if(num(a.nplRate)&&num(ratio(a.npl,a.loans))&&Math.abs(a.nplRate-ratio(a.npl,a.loans))>.05)gaps.push(a.k+' 不良率与简算差异超过 0.05 个百分点，核对口径')
      if(num(a.cover)&&num(ratio(a.allowance,a.npl))&&Math.abs(a.cover-ratio(a.allowance,a.npl))>1)gaps.push(a.k+' 覆盖率与简算差异超过 1 个百分点，核对口径')
    }
    let data=rows.filter(r=>r.month>end-120).map(a=>{
      check(fields.every(k=>a[k]==null||num(a[k])),'银行指标请填数字或 null '+a.k)
      check(!(a.interestOut<0||a.deposits<=0&&num(a.deposits)||a.loans<=0&&num(a.loans)),'核对利息支出符号或存贷款单位 '+a.k)
      const income=rolling(a,'interestIn'),expense=rolling(a,'interestOut'),net=diff(income,expense)
      const q=Q.find(x=>x.k===a.k)
      return {...a,ldr:ratio(a.loans,a.deposits),income,expense,net,other:diff(q?.rev,net),impair:rolling(a,'loss'),
        nplRate:a.nplRate??ratio(a.npl,a.loans),cover:a.cover??ratio(a.allowance,a.npl)}
    })
    files.push(['银行经营',['期间',...names,'存贷比%','利息收入TTM','利息支出TTM','净利息收入TTM','非利息净收入TTM','信用减值损失TTM','来源'],data.map(r=>[r.k,...fields.map(k=>r[k]),r.ldr,r.income,r.expense,r.net,r.other,r.impair,f.get(r.k)[7]])])
    draw('03','贷款与客户存款',pair(data,'loans','deposits','贷款及垫款总额','客户存款总额'),'同一合并口径的期末余额。先比较贷款和存款各增加了多少。')
    draw('04','存贷比',[series(data,'ldr','贷款总额 ÷ 客户存款','%')],'简化余额比。下降可能源于存款增长更快，需拆分两端。')
    split(rows,['corp','retail'],['企业贷款','零售贷款'],'亿元','05','企业与零售贷款')
    draw('06','客户存款构成',['cd','ct','rd','rt'].map((key,i)=>({...series(data.filter(a=>['cd','ct','rd','rt'].some(k=>num(a[k]))),key,names[i+4],'亿元',colors[i]),gap:6})),'按企业、零售及活期、定期交叉拆分。结合付息成本检验影响。')
    draw('07','收息与付息',pair(data,'income','expense','利息收入 TTM','利息支出 TTM','亿元','亿元',true),'支出按正数列示。按金额作差，两条曲线的垂直距离没有金额含义。')
    draw('08','营收来自哪里',pair(data,'net','other','净利息收入 TTM','非利息净收入 TTM','亿元','亿元',true),'用营收扣除净利息收入，所得非息净收入应与公告核对。')
    draw('09','息差与收益率',pair(data,'spread','nim','净利差','净利息收益率','%'),'采用报表披露的比率，区分收益率之差和净利息收入对生息资产的比率。')
    draw('10','不良贷款的金额与比例',pair(data,'npl','nplRate','不良贷款','不良率','亿元','%',true),'不良率稳定时也要核查不良余额和贷款分母是否同时上升。')
    draw('11','信用减值与风险缓冲',pair(data,'impair','cover','信用减值损失 TTM','拨备覆盖率','亿元','%',true),'前者是期间费用，后者是期末比率。核对贷款损失准备和不良余额。')
  }
  if(d.ops?.length&&!bank){
    const rows=normalize(d.ops.map(([k,n,r,qty,price,cost])=>({k:k.replace(/\s/g,''),n,avg:n>0&&num(r)?r/n:null,qty,price,cost})))
    draw('A1','轮胎销量与销售均价',pair(rows,'n','avg','销量','销售均价','万条','元/条',true),'均价按自产收入万元除以销量万条，先核对是否同一范围。')
    draw('A2','量、价和原料成本同比',['qty','price','cost'].map((k,i)=>series(rows,k,['销量','销售均价','四项原料采购价'][i],'%',colors[i])),'采用经营公告同比。采购价传导存在时滞，继续回看毛利率。')
    files.push(['轮胎量价',['期间','销量万条','自产收入万元','销量同比%','均价同比%','四项原料同比%'],d.ops])
  }
  for(let [j,s] of (d.segments||[]).entries()){
    const keys=s.names.map((_,i)=>'v'+i)
    let rows=s.rows.map(([k,...z])=>{
      check(z.length===keys.length&&z.every(v=>num(v)||v===null),'请核对分部数据 '+k)
      return {k,...Object.fromEntries(keys.map((p,i)=>[p,z[i]]))}
    })
    split(rows,keys,s.names,s.unit,'S'+(j+1),s.title)
    files.push(['S'+(j+1)+'业务规模',['期间',...s.names.map(n=>n+' / '+s.unit)],s.rows])
  }
  const price=(k,name,unit,c=cyan)=>({...series(windowM,k,name,unit,c),gap:1})
  draw('13','公司市值与归母净利润',[{...series(windowQ,'net','归母净利 TTM','亿元',cyan,false,true),right:true},price('cap','总市值','亿元',gold)],'利润柱对应报告期末，市值按月观察。估值分母另按当时已披露数据配对。')
  for(const [no,k,name,unit] of [['14','pe','市盈率','倍'],['15','dy','股息率','%']]){
    const s=stats(k,120),manual=d.levels?.[k]
    if(manual)check(Array.isArray(manual)&&manual.length===3&&manual.every(num)&&manual[0]<manual[1]&&manual[1]<manual[2]&&!!d.levels.note,'需提供递增的三条参考值并解释依据')
    const a=manual||(s&&s.n>=12&&s.sd>0?[s.mean-s.sd,s.mean,s.mean+s.sd]:[])
    const marks=a.map((value,i)=>({value,label:['低','中','高'][i],color:['#41d492',gold,'#ff6268'][k==='dy'?2-i:i]}))
    const rule=manual?'手设参考线。'+d.levels.note:a.length?'均值及上下一个总体标准差。':'样本不足或无波动，未画参考线。'
    draw(no,name+'的历史位置',[price(k,name,unit)],rule+'有效 '+(s?.n||0)+' 个月。'+(k==='dy'?'高值为绿色，复核分红可持续性。':'低值为绿色，复核利润周期。'),marks)
  }
  const view=panel('经营图解 · '+(bank?'商业银行':'业务拆解'),'按实际数据展示最近十年以内的记录。悬停读数，左右轴独立。图号对应招行课件，字母编号为扩展。',`<div class="matrix">${result.join('')}</div>`+
    (gaps.length?`<p>数据缺口和核对提示（缺项略去）。${esc(gaps.join(' / '))}</p>`:'')+
    (d.diagnosis?.length?'<h3>经营小结</h3>'+tab(['观察','可能的解释','下一次验证'],d.diagnosis):'')+
    '<small>颜色用于辨识历史位置，不能独立决定交易。参考线仅描述所选区间。缺口请核对数据与来源。</small>')
  return {view,files}
}
module.exports=operations
