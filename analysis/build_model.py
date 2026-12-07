"""Builds server/data/model.json from weekends.json.
Outcome of a symbol over a weekend: eps = M/W - 1 (Monday open vs Sunday-night DEX price).
Scale s_sym = median |M/F-1| (bps). z-values are bps/s_sym. Pooled OLS: resid_z = gamma * wk_z + e_z.
Scenarios = one per historical weekend, joint across symbols (keeps correlation)."""
import json,statistics as st,collections,sys
o=json.load(open('weekends.json'))
by=collections.defaultdict(list)
for r in o: by[r['sym']].append(r)
scale={s:max(30.0,st.median(abs(r['stale_bps']) for r in rs)) for s,rs in by.items()}
xs=[r['wk_bps']/scale[r['sym']] for r in o]; ys=[r['resid_bps']/scale[r['sym']] for r in o]
gamma=sum(x*y for x,y in zip(xs,ys))/sum(x*x for x in xs)
# bootstrap-free standard error of gamma (OLS, no intercept)
res=[y-gamma*x for x,y in zip(xs,ys)]
se=(sum(e*e for e in res)/(len(xs)-1)/sum(x*x for x in xs))**0.5
weekends=sorted(set(r['weekend'] for r in o))
scen=[]
for w in weekends:
    rs=[r for r in o if r['weekend']==w]
    ez={r['sym']:(r['resid_bps']/scale[r['sym']]-gamma*r['wk_bps']/scale[r['sym']]) for r in rs}
    med=st.median(ez.values())
    scen.append(dict(weekend=w,monday=rs[0]['m_time'],ez=ez,fill=med))
syms=sorted(scale)
tab={}
for s,rs in sorted(by.items()):
    big=[r for r in rs if abs(r['stale_bps'])>=50]
    sxy=sum(r['wk_bps']*r['stale_bps'] for r in rs); sxx=sum(r['stale_bps']**2 for r in rs)
    dirn=[r for r in rs if abs(r['stale_bps'])>=25]
    tab[s]=dict(n=len(rs),scale_bps=scale[s],med_stale=st.median(abs(r['stale_bps']) for r in rs),med_resid=st.median(abs(r['resid_bps']) for r in rs),
      pooled_capture=sxy/sxx,dir_hit=sum(1 for r in dirn if r['wk_bps']*r['stale_bps']>0),dir_n=len(dirn),
      bad=sum(1 for r in big if r['wk_bps']*r['stale_bps']<=0 or r['wk_bps']/r['stale_bps']<0.5),big_n=len(big))
tail=[r for r in o if abs(r['stale_bps'])>=400]
m=dict(version=1,built=__import__('datetime').datetime.utcnow().isoformat()+'Z',method='pooled across symbols with per-symbol scale; joint weekend scenarios',
  n_weekends=len(weekends),n_cases=len(o),gamma=gamma,gamma_se=se,scale_bps=scale,scenarios=scen,symbols=syms,table=tab,
  all_cases=dict(n=len([r for r in o if r['stale_bps']!=0]),median_capture=st.median(r['wk_bps']/r['stale_bps'] for r in o if r['stale_bps']!=0),pooled_capture=sum(r['wk_bps']*r['stale_bps'] for r in o)/sum(r['stale_bps']**2 for r in o)),
  tail400=dict(n=len(tail),dir_hit=sum(1 for r in tail if r['wk_bps']*r['stale_bps']>0),capture=sum(r['wk_bps']*r['stale_bps'] for r in tail)/sum(r['stale_bps']**2 for r in tail),median_capture=st.median(r['wk_bps']/r['stale_bps'] for r in tail)),
  worst=sorted([dict(sym=r['sym'],weekend=r['weekend'],stale=round(r['stale_bps']),wk=round(r['wk_bps']),resid=round(r['resid_bps'])) for r in o if abs(r['stale_bps'])>=50 and (r['wk_bps']*r['stale_bps']<=0 or r['wk_bps']/r['stale_bps']<0.5)],key=lambda r:-abs(r['stale']))[:12],
  weekend_rows=[dict(weekend=w,monday=[s for s in scen if s['weekend']==w][0]['monday'],**{k:v for k,v in (lambda rs:dict(med_stale=st.median(abs(r['stale_bps']) for r in rs),med_resid=st.median(abs(r['resid_bps']) for r in rs),n=len(rs)))([r for r in o if r['weekend']==w]).items()}) for w in weekends])

# ---- time-of-read calibrations: same model fitted with the DEX price read at later clocks (ET).
import sqlite3,datetime as dt,os
from zoneinfo import ZoneInfo
NY=ZoneInfo('America/New_York')
_c=sqlite3.connect('../pegwatch-copy.db')
def _px(sym,ts):
    rows=_c.execute("select ts,onchain from ticks where symbol=? and ts between ? and ? and ref_source!='alpaca-cached' and abs(dev_bps)<=2000 order by ts",(sym,ts-900,ts)).fetchall()
    return st.median(x[1] for x in rows[-3:]) if rows else None
SLOTS=[('sun2355','Sunday 23:55',575,None),('mon0400','Monday 04:00',330,(2,4,0)),('mon0700','Monday 07:00',150,(2,7,0)),('mon0925','Monday 09:25',5,(2,9,25))]
def fit(rows):
    xs=[r['wk']/scale[r['sym']] for r in rows]; ys=[r['res']/scale[r['sym']] for r in rows]
    g=sum(x*y for x,y in zip(xs,ys))/sum(x*x for x in xs)
    e=[y-g*x for x,y in zip(xs,ys)]
    return g,(sum(v*v for v in e)/(len(xs)-1)/sum(x*x for x in xs))**0.5
cals=[]
for cid,label,mins,spec in SLOTS:
    rows=[]
    for r in o:
        if spec is None: wk,res=r['wk_bps'],r['resid_bps']
        else:
            if r['holiday']: continue
            d,h,mi=spec
            sat=dt.datetime.strptime(r['weekend'],'%Y-%m-%d').replace(tzinfo=NY)
            t=(sat+dt.timedelta(days=d)).replace(hour=h,minute=mi)
            w=_px(r['sym'],int(t.timestamp()))
            if w is None: continue
            wk,res=(w/r['F']-1)*1e4,(r['M']/w-1)*1e4
        rows.append(dict(sym=r['sym'],weekend=r['weekend'],wk=wk,res=res,m_time=r['m_time']))
    g,se_=fit(rows)
    sc=[]
    for w in sorted(set(x['weekend'] for x in rows)):
        rs=[x for x in rows if x['weekend']==w]
        ez={x['sym']:(x['res']-g*x['wk'])/scale[x['sym']] for x in rs}
        sc.append(dict(weekend=w,ez=ez,fill=st.median(ez.values())))
    cals.append(dict(id=cid,label=label,mins_before_open=mins,gamma=g,gamma_se=se_,n_weekends=len(sc),n_cases=len(rows),
      median_miss_bps=st.median(abs(x['res']) for x in rows),scenarios=sc))
    print('cal',cid,'gamma',round(g,3),'se',round(se_,3),'weekends',len(sc),'cases',len(rows),'median miss',round(st.median(abs(x['res']) for x in rows)))
m['calibrations']=cals
if os.path.exists('timing.json'): m['capture_by_time']=json.load(open('timing.json'))

if os.path.exists('root_cause.json'): m['root_cause']=json.load(open('root_cause.json'))
os.makedirs('../server/data',exist_ok=True)
json.dump(m,open('../server/data/model.json','w'),indent=1)
print('gamma',round(gamma,3),'se',round(se,3),'n',len(o),'weekends',len(weekends),'scale',{k:round(v) for k,v in scale.items()})
