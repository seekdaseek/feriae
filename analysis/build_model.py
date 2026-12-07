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
import os
if os.path.exists('root_cause.json'): m['root_cause']=json.load(open('root_cause.json'))
os.makedirs('../server/data',exist_ok=True)
json.dump(m,open('../server/data/model.json','w'),indent=1)
print('gamma',round(gamma,3),'se',round(se,3),'n',len(o),'weekends',len(weekends),'scale',{k:round(v) for k,v in scale.items()})
