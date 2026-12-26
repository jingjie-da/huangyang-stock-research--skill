"""Archive public filings from a reviewed URL manifest or read a web-search export."""
import argparse,csv,datetime,hashlib,html,json,re,time
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import urlopen,Request
from html.parser import HTMLParser
class Rows(HTMLParser):
    def __init__(self):
        super().__init__(); self.out=[]; self.row=[]
    def handle_starttag(self,tag,attrs):
        if tag=='tr': self.row=[]
        if tag in ['td','th']: self.row.append('')
    def handle_data(self,s):
        if self.row: self.row[-1]+=s.strip()
    def handle_endtag(self,tag):
        if tag=='tr' and self.row:
            self.out.append(' '.join(self.row)); self.row=[]
def parse(s):
    if '<tr' in s.lower() and not re.search(r'^L\d+:',s,re.M):
        a=Rows();a.feed(s);return a.out
    return [html.unescape(re.sub('<[^>]+>',' ',re.sub(r'^L\d+:\s*','',l))).strip() for l in s.splitlines()]
def main():
    p=argparse.ArgumentParser()
    p.add_argument('manifest',help='JSON list of [label,https URL] or normalized report JSON')
    p.add_argument('destination',type=Path)
    p.add_argument('--extracts',type=Path,help='Optional UTF-8 JSON mapping label to extracted public text, instead of HTTP')
    a=p.parse_args(); raw=json.loads(Path(a.manifest).read_text(encoding='utf-8-sig'))
    if isinstance(raw,dict) and raw.get('demo'):p.error('示例为虚构数据，无需下载。请准备真实公告链接。')
    jobs=raw if isinstance(raw,list) else [[r[0],r[7]] for r in raw['financial']]+raw['sources']
    local=json.loads(a.extracts.read_text(encoding='utf-8-sig')) if a.extracts else None
    a.destination.mkdir(parents=True,exist_ok=False)
    ledger=[];rows=[]
    for i,(key,u) in enumerate(jobs):
        try:
            parts=urlsplit(u)
            if parts.scheme!='https' or not parts.hostname or parts.username or parts.password: raise ValueError('Use a reviewed public HTTPS address')
            if local is not None:
                s=local[key];b=s.encode();ext='txt'
            else:
                time.sleep(.6)
                with urlopen(Request(u,headers={'User-Agent':'CompanyResearch/1.1'}),timeout=20) as h:
                    b=h.read(30000001); enc=h.headers.get_content_charset()
                if len(b)>30000000:raise ValueError('Review large report separately')
                ext='pdf' if b.startswith(b'%PDF') else 'html'
                s=''
                if ext=='html':
                    for codec in [enc,'utf-8','gb18030']:
                        if not codec:continue
                        try:s=b.decode(codec);break
                        except (LookupError,UnicodeDecodeError):continue
            path=a.destination/f'{i:03d}.{ext}';path.write_bytes(b)
            matches=[t for t in parse(s) if len(t)<400 and re.search('营业收入|营业成本|股东的净利润|经营活动产生的现金流量净额|归属于.*权益|股本|归属于.*净资产|购建固定|应收账款|负债合计|股息率|分红|除息|CN¥|股价|价格同比|销量同比|调整全资|董家口|现金分红|存货|市盈率|净利差|净利息收益率|净息差|客户存款|吸收存款|贷款和垫款|贷款及垫款|贷款总额|企业贷款|公司贷款|零售贷款|个人贷款|票据贴现|活期|定期存款|利息收入|利息支出|非利息净收入|不良贷款|不良率|信用减值损失|拨备覆盖率|贷款损失准备|贷款减值准备|分部收入|分产品|分地区|分行业|销售量|销售均价|采购价格',t) and re.search(r'\d',t)]
            rows.extend([[key,t,u] for t in matches])
            ledger.append([key,u,path.name,hashlib.sha256(b).hexdigest(),len(matches),'核对单位和列名' if matches else '需读原件或换源'])
        except Exception as ex: ledger.append([key,u,'','',0,str(ex)])
    for name,header,records in [('sources',['来源','链接','文件','SHA256','命中行','状态'],ledger),('review',['来源','待核对原行','链接'],rows)]:
        with (a.destination/(name+'.csv')).open('w',encoding='utf-8-sig',newline='') as h:
            w=csv.writer(h);w.writerow(header)
            for r in records:w.writerow(["'"+v if isinstance(v,str) and re.match(r'^[=+@\t-]',v) else v for v in r])
    print(len(ledger),'sources',len(rows),'candidate rows',sum(not x[2] for x in ledger),'failed')
    if any(not x[2] for x in ledger):raise SystemExit(1)
if __name__=='__main__': main()
