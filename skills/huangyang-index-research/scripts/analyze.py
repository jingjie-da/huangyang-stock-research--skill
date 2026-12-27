"""Build standalone HTML. No network access. Units are 100m CNY and percent."""
from pathlib import Path
import argparse,datetime as dt,calendar,json,math,html
from bisect import bisect_right
from collections import Counter
from functools import lru_cache
D=dt.date
@lru_cache(None)
def when(s):return D.fromisoformat(s)
def shift(s,n=-1):
    d=when(s)
    try:return d.replace(year=d.year+n).isoformat()
    except ValueError:return d.replace(year=d.year+n,day=28).isoformat()
def qnum(s):return int(s[:4])*4+(int(s[5:7])-1)//3
def qend(i):
    y,k=divmod(i,4);m=(k+1)*3
    return D(y,m,calendar.monthrange(y,m)[1]).isoformat()
def rnd(x):
    return round(x,4) if x is not None and math.isfinite(x) else None
def growth(v,u):return rnd((v/u-1)*100) if u is not None and u>0 and v is not None else None
def ttm(reports,cut):
    # A published restatement may replace an earlier version. Respect the latest
    # availability date of all operands, even when a prior period was revised.
    r={}
    for end,pub,rev,profit in sorted(reports,key=lambda x:x[1]):
        if pub>cut:continue
        if end!=qend(qnum(end)) or pub<end:raise ValueError('检查报告日期 '+end)
        if rev is None or profit is None:continue
        r[end]=(pub,rev,profit)
    result={}
    for end,(pub,rev,p) in sorted(r.items()):
        if end.endswith('12-31'): result[end]=(pub,rev,p);continue
        last=r.get(str(int(end[:4])-1)+'-12-31');same=r.get(shift(end))
        if last and same:
            result[end]=(max(pub,last[0],same[0]),rnd(rev+last[1]-same[1]),rnd(p+last[2]-same[2]))
    return result
def prepare(o,cut):
    market=dict(o['market'])
    if len(market)!=len(o['market']):raise ValueError('市值日期重复')
    market={d:v for d,v in market.items() if d<=cut and v and v>0}
    t=ttm(o['reports'],cut);dd=sorted(market);qs=sorted(t,reverse=True)
    div=sorted(o.get('div',[]))
    def one(d,mode):
        i=bisect_right(dd,d)-1
        if i<0 or (when(d)-when(dd[i])).days>10:return
        # Date-only announcements become usable on the following day.
        q=next((q for q in qs if (t[q][0]<d if mode==0 else qnum(q)<=qnum(d))),None)
        if not q or (when(d)-when(q)).days>230:return
        a,r,p=t[q];cash=sum(row[1] for row in div if shift(d)<row[0]<=d)
        return (market[dd[i]],r,p,cash,q,a,dd[i])
    return one,t
def sums(rows,date):
    if not rows:return [date,None,None,None,None,0,0]
    return [date]+[rnd(sum(x[i] for x in rows)) for i in range(4)]+[len(rows),sum(x[2]<0 for x in rows)]
def build(data):
    cut=data['end'];when(cut);corp=data.pop('corp',{})
    if data.get('focus') and not any(x['code']==data['focus'] for x in data['series']+data['groups']):
        raise ValueError('主对象缺失，请检查代码或数据源 '+str(data.get('warn',[])))
    for s in data['series']:
        pts=s['points']
        if not pts or len(set(x[0] for x in pts))!=len(pts) or pts!=sorted(pts) or pts[-1][0]>cut:
            raise ValueError('核对指数日期 '+s['code'])
    weeks={}
    for o in corp.values():
        for d,v in o['market']:
            if data['start']<=d<=cut:
                key=when(d).isocalendar()[:2];weeks[key]=max(weeks.get(key,d),d)
    dates=sorted(weeks.values())
    prepared={c:prepare(o,cut) for c,o in corp.items()}
    for g in data['groups']:
        cc=g.pop('codes')
        if len(cc)!=len(set(cc)) or not cc:raise ValueError('成分重复或为空')
        if not dates:raise ValueError('自算组合缺周市值')
        g['size']=len(cc);g['members']=[];g['date']=dates[-1];d=dates[-1]
        for c in cc:
            o=corp[c];one,t=prepared[c];x=one(d,0)
            m=dict(code=c,name=o['name'],sector=o['industry'])
            if x:
                cap,rev,pr,cash,q,a,md=x
                prior=t.get(shift(q));old=one(shift(d),0)
                base=o.get('priorClose') or ([old[6],old[0]] if old else None)
                if base and not 0<=(when(shift(d))-when(base[0])).days<=10:base=None
                ref=shift(d)
                oldcash=sum(row[1] for row in o.get('div',[]) if shift(ref)<row[0]<=ref)
                m.update(cap=cap,rev=rnd(rev),profit=rnd(pr),cash=rnd(cash),period=q,notice=a,marketDate=md,
                         revYoY=growth(rev,prior[1]) if prior else None,profitYoY=growth(pr,prior[2]) if prior else None,
                         before=rnd(prior[2]) if prior else None,oldRev=rnd(prior[1]) if prior else None,
                         oldCap=base[1] if base else None,oldDate=base[0] if base else None,oldCash=rnd(oldcash) if base else None,
                         events=[v for v in o.get('div',[]) if shift(ref)<v[0]<=d])
            g['members'].append(m)
        # Hold exactly the same list for both endpoints in matched changes.
        for mode,key in enumerate(['asof','review']):
            by={c:[prepared[c][0](d,mode) for d in dates] for c in cc}
            g[key]=[sums([by[c][i] for c in cc if by[c][i]],d) for i,d in enumerate(dates)]
            stable=[c for c in cc if by[c][0] and by[c][-1] and sum(x is not None for x in by[c])>=.97*len(dates)]
            if stable and len(stable)<len(cc):
                g[key+'Core']=[sums([by[c][i] for c in stable if by[c][i]],d) for i,d in enumerate(dates)]
                g[key+'List']=stable
        g['quarters']=[]
        for qi in range(qnum(data['start']),qnum(cut)+1):
            q=qend(qi)
            if q>cut:continue
            t=[prepared[c][1][q] for c in cc if q in prepared[c][1]]
            if t:g['quarters'].append([q,rnd(sum(r[1] for r in t)),rnd(sum(r[2] for r in t)),len(t),max(r[0] for r in t)])
        print(g['name'],len(cc),'current',g['asof'][-1],'full weeks',sum(x[5]==len(cc) for x in g['asof']),'core',len(g.get('asofList',[])),Counter(m.get('period') for m in g['members']))
    return data
def render(data,path):
    template=Path(__file__).resolve().parent.parent/'assets'/'report.html'
    doc=template.read_text(encoding='utf-8')
    payload=json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False).replace('<','\\u003c').replace('&','\\u0026')
    if doc.count('@@DATA@@')!=1:raise ValueError('模板异常')
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(doc.replace('@@TITLE@@',html.escape(data['title'])).replace('@@DATA@@',payload),encoding='utf8')
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('input',type=Path);p.add_argument('output',type=Path);p.add_argument('--notes',type=Path)
    a=p.parse_args();data=build(json.loads(a.input.read_text(encoding='utf-8-sig')))
    if a.notes:data['notes']=json.loads(a.notes.read_text(encoding='utf-8-sig'))
    render(data,a.output)
