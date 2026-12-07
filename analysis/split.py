import json,statistics as st
res=json.load(open('freshness.json'))
def cap(v,minstale=0):
    v=[x for x in v if abs(x['stale_bps'])>=max(minstale,1e-9)]
    if not v: return None
    sxx=sum(x['stale_bps']**2 for x in v)
    return dict(n=len(v),median=st.median(x['wk_bps']/x['stale_bps'] for x in v),pooled=sum(x['wk_bps']*x['stale_bps'] for x in v)/sxx,
       hit=sum(1 for x in v if x['wk_bps']*x['stale_bps']>0),miss_med=st.median(abs(x['resid_bps']) for x in v),gap_med=st.median(abs(x['stale_bps']) for x in v))
def show(name,v):
    for ms in (0,50,200):
        c=cap(v,ms)
        if c: print(f"{name:34s} gap>={ms:3d}: n={c['n']:3d} median {c['median']*100:5.0f}% pooled {c['pooled']*100:5.0f}% dir {c['hit']}/{c['n']} median|gap| {c['gap_med']:.0f} median|miss| {c['miss_med']:.0f}")
show('ALL',res)
for age,ch in ((15,100),(10,100),(30,100),(15,150),(5,0)):
    a=[x for x in res if x['age_min']<=age and x['changes']>=ch]; s=[x for x in res if not (x['age_min']<=age and x['changes']>=ch)]
    print(f'--- active = price changed within {age} min of Sunday night AND >= {ch} price changes over the weekend')
    show(f'active (n={len(a)})',a); show(f'stale (n={len(s)})',s)
# by flat-share terciles
s=sorted(res,key=lambda x:x['flat_share']); k=len(s)//3
print('--- flat-share terciles (lowest flat share = most active)')
for nm,v in (('most active',s[:k]),('middle',s[k:2*k]),('flattest',s[2*k:])): show(nm,v)
