"""Public market series and financial statements. Python >=3.9, curl, bundled xlrd."""
from pathlib import Path
import sys, json, datetime as dt, argparse, subprocess, re, time, hashlib
from urllib.parse import urlencode
from collections import defaultdict
sys.path.insert(0,str(Path(__file__).with_name('xlrd.zip')))
import xlrd
D=dt.date
CSI='https://www.csindex.com.cn/csindex-home/perf/index-perf?'
FILE='https://oss-ch.csindex.com.cn/static/html/csindex/public/uploads/file/autofile/'
EM='https://datacenter-web.eastmoney.com/api/data/v1/get?'
SW='https://www.swsresearch.com/institute-sw/api/index_analysis/index_analysis_report/?'
bank6='601398 601939 601288 601988 601328 601658'.split()
bank9='600036 600000 601166 000001 600016 601998 601818 600015 601916'.split()
def cn_date():
    return dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date()
def day(s):
    return D.fromisoformat(s[:10])
def date8(s):
    return dt.datetime.strptime(str(s)[:8],'%Y%m%d').date().isoformat()
def num(x):
    try: return float(x) if abs(float(x))<1e25 else None
    except (ValueError,TypeError): return None
def yi(x):
    return round(x/1e8,6) if x is not None else None
def weekly(rows):
    weeks={}
    for row in sorted(rows,key=lambda p:p[0]):
        weeks[day(row[0]).isocalendar()[:2]]=row
    return list(weeks.values())
def get(url,excel=False):
    f=cache/(hashlib.sha256(url.encode()).hexdigest()+('.xls' if excel else '.json'))
    if f.exists():raw=f.read_bytes()
    else:
        if args.offline: raise RuntimeError('缺少缓存 '+url[:95])
        time.sleep(.21)
        raw=subprocess.check_output(['curl','-fsSL','--compressed','--max-time','40','--retry','2','--retry-delay','2','-A','Mozilla/5.0','-e','/'.join(url.split('/')[:3])+'/',url])
    if excel:
        w=xlrd.open_workbook(file_contents=raw).sheet_by_index(0)
        data=[w.row_values(i) for i in range(w.nrows)]
    else:
        data=json.loads(raw)
        if str(data.get('code')) not in ('200','0') and data.get('success') is not True: raise RuntimeError(str(data)[:155])
    if not f.exists():f.write_bytes(raw)
    return data
def csi(code):
    u=CSI+urlencode(dict(indexCode=code,startDate=start.replace('-',''),endDate=end.replace('-','')))
    rr=get(u)['data'] or []
    if not rr or any(x['indexCode']!=code for x in rr): raise ValueError(code+' 无匹配行情')
    rows=weekly([[date8(x['tradeDate']),x['close'],num(x.get('peg'))] for x in rr if x.get('close') and start<=date8(x['tradeDate'])<=end])
    return rr[-1]['indexNameCn'],rows,u
def sheet(code,kind):
    url=FILE+kind+'/'+code+kind+'.xls'
    a=get(url,True)
    if len(a)<2 or any(str(row[1])!=code for row in a[1:]): raise ValueError('表格代码不符')
    if kind!='indicator' and len(set(row[0] for row in a[1:]))!=1:raise ValueError('快照日期不一致')
    if kind=='indicator':
        if '股息率' not in a[0][9]:raise ValueError('分红列变更')
        return next(([date8(row[0])]+[num(v) for v in row[6:10]] for row in a[1:] if date8(row[0])<=end),None),url
    if '代码' not in a[0][4] or (kind=='closeweight' and '权重' not in a[0][9]):raise ValueError('成分列变更')
    rows=[[str(row[4]).zfill(6),row[5]]+([float(row[9])] if kind=='closeweight' else []) for row in a[1:]]
    if len(set(r[0] for r in rows))!=len(rows):raise ValueError('成分重复')
    if kind=='closeweight' and abs(sum(r[2] for r in rows)-100)>.6:raise ValueError('权重合计异常')
    return [date8(a[1][0]),rows],url
def sw(codes):
    rows=defaultdict(list);names={}
    for code in ([''] if codes==['all'] else codes):
        p=1
        while True:
            q=dict(page=p,page_size=5000,index_type='一级行业',start_date=start,end_date=end,type='DAY')
            if code:q.update(swindexcode=code)
            d=get(SW+urlencode(q))['data']
            for v in d['results']:
                c=v['swindexcode']
                if code and code!=c: raise ValueError('行业代码不符')
                names.setdefault(c,v['swindexname'])
                rows[c].append([v['bargaindate'][:10],num(v['closeindex']),num(v['pe']),num(v['pb']),num(v['dp'])])
            if not d['next']:break
            if p>60 or not d['results']:raise ValueError('申万分页异常')
            p+=1
    for code in sorted(rows):
        series.append(dict(code=code,name=names[code],kind='申万一级',provider='申万',points=weekly(rows[code]),link=SW+urlencode(dict(page=1,page_size=5000,swindexcode=code,index_type='一级行业',start_date=start,end_date=end,type='DAY'))))
def em(report,columns,codes,key,since):
    quoted=','.join('"'+c+'"' for c in codes)
    filt=f"""(SECURITY_CODE in ({quoted}))({key}>='{since}')({key}<='{end}')"""
    for p in range(1,101):
        url=EM+urlencode(dict(reportName=report,columns='SECURITY_CODE,'+columns,filter=filt,pageNumber=p,pageSize=5000,sortColumns=key+',SECURITY_CODE',sortTypes='-1,1',source='WEB',client='WEB'))
        r=get(url)['result']
        if not r:return
        for row in r['data']:
            if row['SECURITY_CODE'] not in codes:raise ValueError('标的错误')
            yield row
        if p>=r['pages']:return
    raise ValueError('分页超限')
def batches(lst,n):
    for i in range(0,len(lst),n):yield lst[i:i+n]
def companies(codes):
    out={c:dict(name=names.get(c,c),industry='待核',market=[],reports=[],div=[]) for c in codes}
    back=str(int(start[:4])-2)+'-01-01'
    for bunch in batches(codes,45):
        for r in em('RPT_LICO_FN_CPD','SECURITY_NAME_ABBR,BOARD_NAME,REPORTDATE,NOTICE_DATE,PARENT_NETPROFIT,TOTAL_OPERATE_INCOME',bunch,'REPORTDATE',back):
            o=out[r['SECURITY_CODE']]
            if not o['reports']:
                o.update(name=r['SECURITY_NAME_ABBR'],industry=r.get('BOARD_NAME') or '待核')
            if r.get('NOTICE_DATE') and r['NOTICE_DATE'][:10]<=end:
                o['reports'].append([r['REPORTDATE'][:10],r['NOTICE_DATE'][:10],yi(r['TOTAL_OPERATE_INCOME']),yi(r['PARENT_NETPROFIT'])])
        for r in em('RPT_SHAREBONUS_DET','REPORT_DATE,EX_DIVIDEND_DATE,PRETAX_BONUS_RMB,TOTAL_SHARES,ASSIGN_PROGRESS',bunch,'EX_DIVIDEND_DATE',back):
            if r.get('ASSIGN_PROGRESS')=='实施分配' and r['PRETAX_BONUS_RMB'] and r['TOTAL_SHARES']:
                out[r['SECURITY_CODE']]['div'].append([r['EX_DIVIDEND_DATE'][:10],yi(r['PRETAX_BONUS_RMB']*r['TOTAL_SHARES']/10),r['REPORT_DATE'][:10]])
    for j,bunch in enumerate(batches(codes,2)):
        if j%10==0:print('市值',2*j,'/',len(codes),flush=True)
        for r in em('RPT_VALUEANALYSIS_DET','TRADE_DATE,TOTAL_MARKET_CAP',bunch,'TRADE_DATE',start):
            if r['TOTAL_MARKET_CAP'] and r['TOTAL_MARKET_CAP']>0:
                out[r['SECURITY_CODE']]['market'].append([r['TRADE_DATE'][:10],yi(r['TOTAL_MARKET_CAP'])])
    terminal=max((d for o in out.values() for d,v in o['market']),default=end)
    ref=day(terminal)
    try:ref=ref.replace(year=ref.year-1)
    except ValueError:ref=ref.replace(year=ref.year-1,day=28)
    for c,o in out.items():
        o['priorClose']=max(([d,v] for d,v in o['market'] if 0<=(ref-day(d)).days<=10),default=None)
        o['market']=weekly(o['market'])
        if not o['market'] or not o['reports']:warn.append(c+' 缺市值或财报')
    return out
def main():
    global args,cache,warn,series,names,start,end
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('config',type=Path);parser.add_argument('output',type=Path)
    parser.add_argument('--cache',type=Path,default=Path('cache'));parser.add_argument('--offline',action='store_true')
    parser.add_argument('--end',default=cn_date().isoformat())
    args=parser.parse_args()
    cfg=json.loads(args.config.read_text(encoding='utf-8-sig'))
    end=day(args.end).isoformat()
    if day(end)>cn_date():raise ValueError('截止日在未来')
    start=(day(end)-dt.timedelta(days=round(365.25*cfg.get('years',8)))).isoformat()
    cache=args.cache/end;cache.mkdir(exist_ok=True,parents=True)
    warn=[];series=[];groups=[];names={}
    for code,kind in cfg.get('indices',{}).items():
        if not re.fullmatch('[0-9A-Za-z]{6,12}',code):raise ValueError(code)
        print('指数',code,flush=True)
        try: name,points,link=csi(code)
        except Exception as ex:warn.append(code+' 指数行情缺失 '+str(ex)[:85]);continue
        s=dict(code=code,name=name,kind=kind,provider='中证',points=points,link=link)
        series.append(s)
        if code in cfg.get('total',{}):
            tc=cfg['total'][code]
            try:
                tn,tp,tl=csi(tc)
                s.update(tri=[tc,tn,[[p[0],p[1]] for p in tp],tl])
            except Exception:warn.append(code+' 缺配套全收益')
        if code not in cfg.get('deep',[]):continue
        for k in ('cons','closeweight','indicator'):
            try:s[k],s[k+'Link']=sheet(code,k)
            except Exception as ex:warn.append(code+' 缺 '+k+' '+str(ex)[:60])
        if s.get('cons'):
            at,rows=s['cons']
            if at>end:
                warn.append(code+' 成分表晚于截止日，跳过固定样本')
                s.pop('cons');s.pop('closeweight',None);continue
            cc=[r[0] for r in rows]
            if not all(re.fullmatch('[0-9]{6}',c) for c in cc):warn.append(code+' 包含非 A 股，未合并');continue
            names.update(dict(rows));groups.append(dict(name=name,code=code,at=at,codes=cc))
            if s.get('closeweight') and s['closeweight'][0]>end:s.pop('closeweight')
    if cfg.get('sw'):
        print('申万行业',flush=True)
        try:sw(cfg['sw'])
        except Exception as ex:warn.append('申万行业缺失 '+str(ex)[:80])
    custom=dict(cfg.get('groups',{}))
    if cfg.get('banks'):custom.update({'国有六大行':bank6,'股份行九家':bank9})
    for label,cc in custom.items():
        if not cc or len(cc)!=len(set(cc)) or not all(re.fullmatch('[0-9]{6}',c) for c in cc):raise ValueError(label+' 名单错误')
        groups.append(dict(name=label,code='G'+str(len(groups)),at=end,codes=cc))
    cc=sorted(set(c for g in groups for c in g['codes']))
    corp=companies(cc)
    if not series and not groups:raise ValueError('无数据 '+str(warn))
    if cfg.get('focus') and not any(x['code']==cfg['focus'] for x in series+groups):
        warn.append('主对象 '+cfg['focus']+' 未取到，不能把其他对象当作主对象。')
    data=dict(start=start,end=end,title=cfg.get('title','指数与行业观察'),focus=cfg.get('focus',''),series=series,groups=groups,corp=corp,warn=warn)
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    print(len(series),'series',len(corp),'companies',warn)
if __name__=='__main__':main()
