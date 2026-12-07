import json,statistics as st
res=json.load(open('freshness.json')); bas=json.load(open('basis.json')); tim=json.load(open('timing.json'))
def cap(v):
    return dict(n=len(v),median=round(st.median(x['wk_bps']/x['stale_bps'] for x in v if x['stale_bps']),3),pooled=round(sum(x['wk_bps']*x['stale_bps'] for x in v)/sum(x['stale_bps']**2 for x in v),3))
a=[x for x in res if x['age_min']<=15 and x['changes']>=100]; s=[x for x in res if not (x['age_min']<=15 and x['changes']>=100)]
rc=dict(
  stale_hypothesis=dict(rule='active = DEX price changed within 15 min of Sunday night and at least 100 price changes over the weekend',active=cap(a),stale=cap(s),median_age_min=st.median(x['age_min'] for x in res),median_changes=st.median(x['changes'] for x in res),verdict='rejected: active and stale prices capture about the same'),
  basis=dict(raw=cap(res),verdict='removing each token\'s Friday premium/discount changes the median by about 2 points'),
  timing=tim,
  verdict='Most of the gap is timing: the stock news that moves Monday arrives Sunday night and in Monday premarket, after our Sunday-night price. Measured at 09:25 ET the weekend price captures a pooled 89% (median 78%).')
json.dump(rc,open('root_cause.json','w'),indent=1); print(json.dumps(rc['stale_hypothesis'])); print([ (t['slot'],t['gap0']) for t in tim])
