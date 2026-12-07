import json,statistics as st,collections,math
o=json.load(open('weekends.json'))
GAP_MIN=50   # bps: gaps smaller than this are noise for a share ratio
def stats(rows):
    n=len(rows)
    big=[r for r in rows if abs(r['stale_bps'])>=GAP_MIN]
    share=[r['wk_bps']/r['stale_bps'] for r in big]
    sxy=sum(r['wk_bps']*r['stale_bps'] for r in rows); sxx=sum(r['stale_bps']**2 for r in rows)
    dirn=[r for r in rows if abs(r['stale_bps'])>=25]
    hit=sum(1 for r in dirn if r['wk_bps']*r['stale_bps']>0)
    bad=[r for r in big if (r['wk_bps']*r['stale_bps']<=0) or (r['wk_bps']/r['stale_bps']<0.5)]
    # error reduction: W vs F as predictor of M
    return dict(n=n,stale=st.median(abs(r['stale_bps']) for r in rows),resid=st.median(abs(r['resid_bps']) for r in rows),
      mean_stale=st.mean(abs(r['stale_bps']) for r in rows),mean_resid=st.mean(abs(r['resid_bps']) for r in rows),
      nbig=len(big),med_share=st.median(share) if share else float('nan'),pooled=sxy/sxx if sxx else float('nan'),
      hit=hit,ndir=len(dirn),bad=len(bad),badrows=bad)
bysym=collections.defaultdict(list)
for r in o: bysym[r['sym']].append(r)
print(f"| symbol | weekends | median |M-F| bps (stale oracle) | median |M-W| bps (weekend price) | pooled capture | median capture (gaps>={GAP_MIN}bps) | direction hit | bad weekends (wrong dir or <50%) |")
print("|---|---|---|---|---|---|---|---|")
for s,rs in sorted(bysym.items()):
    t=stats(rs)
    print(f"| {s} | {t['n']} | {t['stale']:.0f} | {t['resid']:.0f} | {t['pooled']*100:.0f}% | {t['med_share']*100:.0f}% (n={t['nbig']}) | {t['hit']}/{t['ndir']} | {t['bad']}/{t['nbig']} |")
t=stats(o)
print(f"| ALL | {t['n']} | {t['stale']:.0f} | {t['resid']:.0f} | {t['pooled']*100:.0f}% | {t['med_share']*100:.0f}% (n={t['nbig']}) | {t['hit']}/{t['ndir']} | {t['bad']}/{t['nbig']} |")
print("mean |M-F|",round(t['mean_stale']),"mean |M-W|",round(t['mean_resid']))
# per weekend
byw=collections.defaultdict(list)
for r in o: byw[r['weekend']].append(r)
print("\n| weekend | monday open | median |M-F| | median |M-W| | pooled capture | hit |")
print("|---|---|---|---|---|---|")
for w,rs in sorted(byw.items()):
    t=stats(rs); print(f"| {w} | {rs[0]['m_time']} | {t['stale']:.0f} | {t['resid']:.0f} | {t['pooled']*100:.0f}% | {t['hit']}/{t['ndir']} |")
# worst cases
allbad=sorted([r for r in o if abs(r['stale_bps'])>=GAP_MIN and (r['wk_bps']*r['stale_bps']<=0 or r['wk_bps']/r['stale_bps']<0.5)],key=lambda r:-abs(r['stale_bps']))
print("\nWORST (wrong dir or <50%), by |M-F|:")
for r in allbad[:15]: print(f"{r['sym']} {r['weekend']} F={r['F']} W={r['W']:.2f} M={r['M']} stale={r['stale_bps']:+.0f} wk={r['wk_bps']:+.0f} resid={r['resid_bps']:+.0f}")
# largest Monday misses
print("\nLARGEST |M-W|:")
for r in sorted(o,key=lambda r:-abs(r['resid_bps']))[:8]: print(f"{r['sym']} {r['weekend']} stale={r['stale_bps']:+.0f} wk={r['wk_bps']:+.0f} resid={r['resid_bps']:+.0f}")
