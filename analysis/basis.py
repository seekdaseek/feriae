import sqlite3,json,statistics as st,datetime as dt
from zoneinfo import ZoneInfo
NY=ZoneInfo('America/New_York')
c=sqlite3.connect('../pegwatch-copy.db'); res=json.load(open('freshness.json'))
out=[]
for r in res:
    sat=dt.datetime.strptime(r['weekend'],'%Y-%m-%d').replace(tzinfo=NY)
    fri_close=int((sat-dt.timedelta(days=1)).replace(hour=16).timestamp())   # Fri 16:00 NY
    # last regular-hours hour: 15:00-16:00 NY
    rows=c.execute("select ts,onchain,ref,dev_bps from ticks where symbol=? and session='open' and ts between ? and ? and abs(dev_bps)<=2000 order by ts",(r['sym'],fri_close-3600,fri_close)).fetchall()
    if len(rows)<6: continue
    basis=st.median(x[3] for x in rows)            # bps: onchain vs stock, last regular hour of Friday
    ref_close=rows[-1][2]                           # last regular-session reference
    r2=dict(r); r2.update(basis_bps=basis,ref_close=ref_close,F_vs_close_bps=(r['F']/ref_close-1)*1e4)
    # basis-adjusted weekend move: weekend DEX price with Friday's premium/discount removed
    adj=r['W']/(1+basis/1e4)
    r2['wk_adj_bps']=(adj/r['F']-1)*1e4
    # Monday gap vs actual Friday regular close
    r2['stale_close_bps']=(r['M']/ref_close-1)*1e4
    r2['wk_close_adj_bps']=(adj/ref_close-1)*1e4
    out.append(r2)
json.dump(out,open('basis.json','w'))
print(len(out))
def cap(v,key_w,key_s,ms=0):
    v=[x for x in v if abs(x[key_s])>=max(ms,1e-9)]
    return len(v),st.median(x[key_w]/x[key_s] for x in v),sum(x[key_w]*x[key_s] for x in v)/sum(x[key_s]**2 for x in v),sum(1 for x in v if x[key_w]*x[key_s]>0)
print('basis_bps quantiles',[round(q) for q in sorted(x['basis_bps'] for x in out)[::22]])
print('|F vs Fri close| bps median',round(st.median(abs(x['F_vs_close_bps']) for x in out),1),'p90',round(sorted(abs(x['F_vs_close_bps']) for x in out)[int(.9*len(out))],1))
for ms in (0,50,200):
    print(f'gap>={ms}')
    print('  raw            n/median/pooled/dir',cap(out,'wk_bps','stale_bps',ms))
    print('  basis-adjusted n/median/pooled/dir',cap(out,'wk_adj_bps','stale_bps',ms))
    print('  adj + gap vs Fri close',cap(out,'wk_close_adj_bps','stale_close_bps',ms))
# error comparison
print('median |M-W| raw',round(st.median(abs(x['resid_bps']) for x in out)),'median |M-W_adj|',round(st.median(abs((x['M']/(x['W']/(1+x['basis_bps']/1e4))-1)*1e4) for x in out)))
