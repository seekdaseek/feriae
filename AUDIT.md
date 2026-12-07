# AUDIT feriae, Dec 7 2026 ~16:05 UTC (Claude, review chat)

## PASS
- Fresh clone of 8196e97: server npm test 20 pass, 0 fail; analysis/test_filter.py OK. Last 4 commits authored seekdaseek with the noreply address.
- pegwatch-copy.db, server/data/feriae.db*, the tg send log and .env are gitignored, so no pegwatch data or secrets are in git.
- Live page has no P90 or "expected" wording, and signing is described as simulated first and sent only if signed.
- Telegram /stop deletes the row (checked on the VPS by the build chat; the proof is in docs/proof).

## FAIL (fix now)
F1 The Dec 5-6 lesson is only in LOG.md. Neither the page nor README or JUDGE_GUIDE contains it (grep finds no "news" or TSLAx text). Add it to the Track record card and README in plain words: TSLAx opened -11.2% and NVDAx -5.8% after flat weekends; the weekend price cannot see Monday news, which is why feriae shows the spread of 20 real weekends instead of a forecast.
F2 The page never mentions @feriaebot, so judges cannot find the alerts. Add a "Get the Friday and Monday alert" line with a t.me/feriaebot link next to Check, and a step in JUDGE_GUIDE.
F3 Page title vs H1: the static HTML renders the brand and headline run together ("feriaeMonday's open") in text extractors. Add a proper separator or element.

## PENDING
- Real wallet signature untested (stated). Dec 11-14 out-of-sample aggregate and reconciliation. Screenshots retaken Dec 12-13. Video after F1-F3.

## FIXES (build chat, Dec 7, after the audit)
Deployed with scripts/deploy.sh: node --check, 20 tests pass, pm2 delete + start + save, HEALTH OK (online, 0 restarts after 20 s, live CoinGecko prices, 4 calibrations), public tunnel OK.
- F1 FIXED. Track record tab now opens with a card "What the Dec 5–6 weekend showed": flat weekend for TSLAx (−0.2%) and NVDAx (+0.2%), then Monday TSLAx −11.2% and NVDAx −5.8%; "Monday's news arrives after the weekend, and the weekend price cannot see it"; "why feriae shows the spread of 20 real weekends, not a forecast". The numbers are read from `/api/model` `worst` (rows for 2026-12-05), not typed. Evidence: live page text extracted in Chrome shows the card first. README has the same section ("What the Dec 5-6 weekend showed"), JUDGE_GUIDE has a table row with a jq check: `jq -c '.[]|select(.weekend=="2026-12-05" and (.sym=="TSLAx" or .sym=="NVDAx"))|{sym,wk_bps,stale_bps}' analysis/weekends.json` gives TSLAx wk −16.8 / gap −1,118.6 bps, NVDAx wk +22.7 / gap −582.3 bps.
- F2 FIXED. Check tab, under the Check button row: "Get the Friday and Monday alert: message t.me/feriaebot a Kamino obligation address. It stores your chat id, that address and your alert setting; /stop deletes them." Link opens https://t.me/feriaebot in a new tab. Evidence: `curl` of the live HTML contains t.me/feriaebot; Chrome text extraction shows the line. JUDGE_GUIDE step 5 names the line and the link.
- F3 FIXED. Header is now `<a class="logo">feriae</a> <span class="sep">·</span> <span class="tag">Monday's open, seen on the weekend</span>`. Evidence: the live header text extracts as "feriae · Monday's open, seen on the weekend Check This weekend Track record". No console errors on load.
- Wording: the on-page alert line says "chat id, that address and your alert setting" (the earlier draft said only chat id and address; /privacy also lists the two sent markers).
