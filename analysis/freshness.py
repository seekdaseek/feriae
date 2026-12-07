"""Per case: how fresh is the Sunday-night DEX price? Then split capture by freshness."""
import sqlite3, json, statistics as st, collections, sys
DB='../pegwatch-copy.db'
o=json.load(open('weekends.json'))
c=sqlite3.connect(DB)
import datetime as dt
from zoneinfo import ZoneInfo
NY=ZoneInfo('America/New_York')
res=[]
for r in o:
    d=dt.datetime.strptime(r['weekend'],'%Y-%m-%d').replace(tzinfo=NY)
    a=int(d.timestamp()); b=a+2*86400+3600
    rows=c.execute("select ts,onchain,liq_usd,dex from ticks where symbol=? and session='weekend' and ts>=? and ts<? and abs(dev_bps)<=2000 order by ts",(r['sym'],a,b)).fetchall()
    if len(rows)<100: continue
    px=[x[1] for x in rows]; ts=[x[0] for x in rows]
    changes=sum(1 for i in range(1,len(px)) if px[i]!=px[i-1])
    last=px[-1]; i=len(px)-1
    while i>0 and px[i-1]==last: i-=1
    age_min=(ts[-1]-ts[i])/60+5  # minutes the final price has been unchanged (at least one tick)
    # moves >=5bps counted as real price movement
    moves=sum(1 for i in range(1,len(px)) if abs(px[i]/px[i-1]-1)>=5e-4)
    r2=dict(r); r2.update(n=len(rows),changes=changes,flat_share=1-changes/(len(px)-1),age_min=age_min,moves5=moves,liq=st.median(x[2] for x in rows),dexs=len(set(x[3] for x in rows)))
    res.append(r2)
json.dump(res,open('freshness.json','w'))
print(len(res))
def q(v,ps=(0,.1,.25,.5,.75,.9,1)): s=sorted(v);return [round(s[min(len(s)-1,int(p*len(s)))],2) for p in ps]
print('age_min',q([x['age_min'] for x in res]))
print('flat_share',q([x['flat_share'] for x in res]))
print('changes',q([x['changes'] for x in res]))
print('moves5bps',q([x['moves5'] for x in res]))
by=collections.defaultdict(list)
for x in res: by[x['sym']].append(x)
for s,v in sorted(by.items()): print(s,'median age',round(st.median(x['age_min'] for x in v)),'flat',round(st.median(x['flat_share'] for x in v),2),'changes',round(st.median(x['changes'] for x in v)),'liq$',round(st.median(x['liq'] for x in v)))
