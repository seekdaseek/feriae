import sqlite3,json,statistics as st,datetime as dt
from zoneinfo import ZoneInfo
NY=ZoneInfo('America/New_York')
c=sqlite3.connect('../pegwatch-copy.db'); res=json.load(open('basis.json'))
slots=[('Sun 23:55 (current)',(0,0,-5)),('Mon 04:00',(2,4,0)),('Mon 07:00',(2,7,0)),('Mon 09:00',(2,9,0)),('Mon 09:25',(2,9,25))]
def px(sym,ts):
    rows=c.execute("select ts,onchain from ticks where symbol=? and ts between ? and ? order by ts",(sym,ts-900,ts)).fetchall()
    return st.median(x[1] for x in rows[-3:]) if rows else None
def cap(v,kw,ks,ms=0):
    v=[x for x in v if abs(x[ks])>=max(ms,1e-9)]
    return len(v),round(st.median(x[kw]/x[ks] for x in v)*100),round(sum(x[kw]*x[ks] for x in v)/sum(x[ks]**2 for x in v)*100),round(100*sum(1 for x in v if x[kw]*x[ks]>0)/len(v)),round(st.median(abs(x['M']/x['w_'+kw[-2:]]-1) for x in v)*1e4) if False else None
TIM=[]
for name,(d,h,m) in slots:
    vals=[]
    for r in res:
        sat=dt.datetime.strptime(r['weekend'],'%Y-%m-%d').replace(tzinfo=NY)
        t=(sat+dt.timedelta(days=d)).replace(hour=h,minute=0)+dt.timedelta(minutes=m) if d else (sat+dt.timedelta(days=2)).replace(hour=0,minute=0)+dt.timedelta(minutes=m)
        if r['holiday'] and d: t=t+dt.timedelta(0)  # holiday weekends use same Monday clock (Tuesday open); skip them for Monday slots
        if r['holiday'] and d: continue
        w=px(r['sym'],int(t.timestamp()))
        if w is None: continue
        vals.append(dict(F=r['F'],M=r['M'],W=w))
    for x in vals:
        x['wk']=(x['W']/x['F']-1)*1e4; x['st']=(x['M']/x['F']-1)*1e4; x['miss']=abs(x['M']/x['W']-1)*1e4
    out=[]
    for ms in (0,50,200):
        v=[x for x in vals if abs(x['st'])>=max(ms,1e-9)]
        out.append((ms,len(v),round(st.median(x['wk']/x['st'] for x in v)*100),round(sum(x['wk']*x['st'] for x in v)/sum(x['st']**2 for x in v)*100),round(100*sum(1 for x in v if x['wk']*x['st']>0)/len(v))))
    TIM.append(dict(slot=name,median_miss_bps=round(st.median(x['miss'] for x in vals)),n=len(vals),**{f'gap{a}':dict(n=b,median=m,pooled=p,dir=d) for a,b,m,p,d in out}))
    print(f"{name:20s} median miss {st.median(x['miss'] for x in vals):5.0f} bps | "+' | '.join(f"gap>={a}: n={b} median {m}% pooled {p}% dir {d}%" for a,b,m,p,d in out))

json.dump(TIM,open('timing.json','w'),indent=1)
