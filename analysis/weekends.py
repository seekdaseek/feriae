"""Weekend-to-Monday accuracy of the xStock DEX price, from pegwatch ticks.
F = last reference held over the closure (Friday close), W = DEX price Sunday night,
M = first reference of the next regular session. Filters: |dev_bps|>2000 and ref_source alpaca-cached dropped."""
import sqlite3, datetime as dt, statistics as st, json, sys
from zoneinfo import ZoneInfo
NY=ZoneInfo('America/New_York')
DB=sys.argv[1] if len(sys.argv)>1 else '../pegwatch-copy.db'
c=sqlite3.connect(DB)
DEVMAX=2000
rows=c.execute("select ts,symbol,onchain,ref,ref_source,session,dev_bps from ticks where ref_source!='alpaca-cached' and abs(dev_bps)<=? order by symbol,ts",(DEVMAX,)).fetchall()
dropped=c.execute("select count(*) from ticks").fetchone()[0]-len(rows)
by={}
for r in rows: by.setdefault(r[1],[]).append(r)
def ny(ts): return dt.datetime.fromtimestamp(ts,NY)
out=[]
for sym,rs in sorted(by.items()):
    # split into weekend blocks: contiguous 'weekend' session rows
    blocks=[];cur=[]
    for r in rs:
        if r[5]=='weekend':
            if cur and r[0]-cur[-1][0]>6*3600: blocks.append(cur);cur=[]
            cur.append(r)
        else:
            if cur: blocks.append(cur);cur=[]
    if cur: blocks.append(cur)
    for b in blocks:
        if len(b)<100: continue  # need near-complete weekend (576 ticks at 5 min)
        start=b[0][0]; end=b[-1][0]
        F=b[0][3]
        if len(set(x[3] for x in b))>1: F=st.median([x[3] for x in b[:3]])  # ref should be constant; flag
        W=st.median([x[2] for x in b[-3:]])
        # Monday (next regular session) open: first 'open' row after the block
        nxt=[r for r in rs if r[0]>end and r[5]=='open' and abs(r[3]-F)>1e-9]  # ref must have moved (Labor Day: ref frozen)
        if not nxt: continue
        m=nxt[0]
        wk=ny(end)
        mt=ny(m[0])
        days_gap=(mt.date()-wk.date()).days
        out.append(dict(sym=sym,weekend=ny(start).strftime('%Y-%m-%d'),F=F,W=W,M=m[3],m_time=mt.strftime('%a %m-%d %H:%M'),holiday=(mt.weekday()!=0),late_min=((mt.hour*60+mt.minute)-(9*60+30)),nticks=len(b),
            fridge_ref_const=len(set(x[3] for x in b))==1))
for o in out:
    o['stale_bps']=(o['M']/o['F']-1)*1e4
    o['wk_bps']=(o['W']/o['F']-1)*1e4
    o['resid_bps']=(o['M']/o['W']-1)*1e4
json.dump(out,open('weekends.json','w'),indent=1)
print('rows kept',len(rows),'dropped',dropped,'weekend-symbol cases',len(out),'weekends',len(set(o['weekend'] for o in out)))
