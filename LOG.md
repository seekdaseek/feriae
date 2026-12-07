# feriae LOG
## 2026-12-07 gates + accuracy (Mac + VPS, read-only)
- GATE 1 Analyst key: NOT YET FERIAE'S. A working key (plan=pro host, ping 200, rwas endpoints 200) sits in /opt/acervus/.env. feriae needs its own copy in /opt/feriae/.env = his secret step. Nothing copied.
- GATE 2 klend-sdk 14.0.1 (+ @orca-so/whirlpools-client 2.0.0 needs --legacy-peer-deps): xStocks Market 5wJeMr... = 6,438 obligations read in 2.1 s (Mac) / 3.5 s (VPS) over free public RPC, no rate limit. 6,110 hold xStock collateral ($23.0M), 1,401 of them have debt ($5.8M). Sentora xStocks market 8BNUWR...: 77 obligations, 74 xStock coll ($5.8M), 64 with debt ($3.6M). Backpack market: no xStock reserves. Jupiter Lend NOT tried.
- GATE 3 CoinGecko RWA (paths are /rwas/..., not /rwa/...): list 1,912 RWAs incl tesla/apple/nvidia/coinbase/microstrategy/circle/spy/qqq. /rwas/{id} has NO token list (tokens []). Solana xStocks appear ONLY via /rwas/{id}/tickers (Raydium CLMM, Orca, Meteora rows, mint XsDoVf... for TSLAx). /rwas/{id}/market_chart = hourly TOKENIZED price, not the stock's own close. So no Friday-close stock reference from CoinGecko; F must come from pegwatch (alpaca).
- Kamino xStocks reserves: oracle = Scope feed 3t4JZ... (priceChain per reserve), maxAge 300 s, TWAP divergence check, price heuristic band. TSLAx LTV 55 / liq 65 / borrow factor 225%; liq bonus 5-10%. Weekend mechanism NOT yet decoded (heuristic values hex-encoded in my dump).
- Accuracy: analysis/weekends.py + table.py on pegwatch-copy.db (not committed). 19 complete weekends (Jul 25 - Nov 28); 20th (Dec 5-6) waits for Mon Dec 7 14:30 UTC open, rerun then with a fresh copy. Labor Day weekend uses Tue Sep 8 as the open.
- RESULT (full table in analysis/table.md): all 223 symbol-weekends: pooled weekend-price capture 34%, median 41% (gaps >= 50 bps, n=155); direction right 135/188 (72%) for gaps >= 25 bps; mean |M-F| 185 bps -> mean |M-W| 137 bps (26% error cut); W closer to Monday open than Friday close in 126/223. Gaps >= 400 bps: capture 33%, direction 24/27. Binance's 92% is for bStocks on Binance (deep venue, 7 weekends), not Raydium xStocks.
- Worst: NVDAx Nov 21 weekend (+2,724 bps Monday gap, weekend price showed +410), MSTRx/CRCLx/TSLAx same weekend, CRCLx Sep 19 (+795 vs +22).
- Cleanup: VPS /tmp probe dir removed. Probe code in feriae/probe. Nothing pushed, no repo yet.

## 2026-12-07 later: tests fixed, deployed
- Tests: the 3 failures were TEST bugs, not code bugs. Test position (debt 580) was too safe (650*0.92=598>580) so 0 scenarios liquidated and solvers rightly returned 0; aggregate test expected 3 liquidated at factor 0.7 but 450 debt has health 455/450>1. Fixed positions/expectations, added a "solvers return zero when safe" test. 11/11 pass on Mac and VPS.
- Deploy: /opt/feriae (server/, web/ placeholder), PM2 `feriae` (node --env-file=/opt/feriae/.env server/server.js, :3047, 500M restart cap) + `feriae-tunnel` (tunnel 3392cb71-c7aa-4404-8436-05ddcac07bee, config /root/.cloudflared/feriae.yml, CNAME feriae.ochinimus.app). pm2 save done.
- CoinGecko path PROVEN live on the VPS with the feriae key: onchain token_price for 10 xStock mints, "Data by CoinGecko" attribution; weekend DEX vs Kamino oracle (e.g. NVDAx -359 bps, MSTRx +319 bps at Mon 10:30 UTC premarket).
- /api/check on a real obligation: health, odds 0/19, repay/top-up solver OK. /api/build repay $10 USDC (697 B) and deposit NVDAx (807 B) both simulate ok (unsigned, nothing sent).
- /api/weekend: 1,141 modelled positions $8.77M debt; public payload has 0 base58 strings of 32+ chars.
- Scheduler snapshots every 15 min Fri 20:00 UTC -> Mon 15:00 UTC; first (Dec 5 key) snapshot taken at start, so TODAY's 14:30 UTC open is a free dry run of the reconciliation.
- Observations: Kamino reserve price bands change between reads (SPYx 515-858 earlier, 539-924 now); reserve priceTs is last reserve refresh (age ~2,000 s premarket), not Scope's own timestamp.

## 2026-12-07 UI + aggregate redefinition
- Dropped P90/expected labels. Aggregate now: typical weekend (median of 19), worst weekend of 19, "N of 19 weekends with a crossing"; coverage = modelled debt vs all xStock-collateral debt (9,418,928 total, 8,730,746 modelled = 93%; not modelled: cbBTC $389k (not an xStock), HOODx $312k (no track record)).
- Storage v2 (snaps2/recon2). Reserve refresh time and oracle price band labelled as read from chain; Kamino changes bands over time.
- UI (web/): Check (address/wallet-standard connect, price strip, per-position odds N of 19, repay/top-up for 90% survival, build+simulate modal, signAndSend), This weekend, Track record. Verified in Chrome: renders, typical-borrower flow, weekend and record tabs, no console errors. Wallet signing UNTESTED (no wallet in this browser). Telegram alerts NOT built.
- Local git repo committed as seekdaseek (noreply), no remote, nothing pushed.

## 2026-12-07 root cause of 43% (all weekends) vs Binance's 92%
- Stale-price hypothesis REJECTED (analysis/freshness.py, split.py): active Sunday-night DEX price (changed within 15 min and >=100 price changes over the weekend; n=116) captures median 42% / pooled 31%; stale (n=107) median 44% / pooled 44%. Median age of the final price 10 min, median 171 price changes over 576 ticks. Same result at 5/10/30 min thresholds and flat-share terciles.
- Premium/discount hypothesis: removing Friday's last-hour basis moves median 43% -> 41% (pooled 34% -> 32%). Using Friday's regular close instead of the held reference: 42%/35%. No effect.
- TIMING explains most of it (analysis/timing.py): same DEX price read later vs Monday open (211 non-holiday cases): Sun 23:55 ET median 44% / pooled 34%; Mon 04:00 53/41; Mon 07:00 64/51; Mon 09:00 70/53; Mon 09:25 78/89; direction right 100% for gaps >= 200 bps at 09:00 and 09:25. Pooled 89% at 09:25 is close to Binance's 92%; median 78% remains below, unexplained (venue, sample or method).
- Consequence: model gamma is calibrated to the Sunday-night price, so odds read in Monday premarket are conservative. Reconciliation now uses the snapshot the blob was taken from; blob only updates before Mon 00:30 ET (today's Dec 5 key still holds a Monday-premarket blob, labelled as such).
- Infra: Cloudflare stretched max-age to 4 h on app.js (stale pages in browsers). Fixed with Cache-Control: no-store (passes through) and version-stamped asset URLs.

## Dec 7 2026, step 2: 20th weekend (Dec 5-6) added, first live reconciliation
- pegwatch read only via `sqlite3 .backup` on the VPS (integrity ok), copied to pegwatch-copy.db (to 15:25 UTC). 474,096 rows kept, 385 dropped. 235 weekend-symbol cases, 20 weekends. gamma 0.213 (se 0.096, was 0.247).
- Tail (Monday gap 4%+): 25 of 29 right direction, pooled capture 30%, median 41%. All cases: median 41%, pooled 32%. Timing (non-holiday 223 cases): Sun 23:55 41/31, Mon 04:00 49/38, 07:00 63/52, 09:00 69/54, 09:25 77/88 (median/pooled).
- Deployed: model.json (sha256 df2c5a0f0bb3), index.html counts 19->20, headline pooled % now computed from the model. pm2 delete + start + save. Live prices path (CoinGecko) answers after reload.
- Reconciliation of the Dec 5 weekend. Kamino-side record (Monday-premarket snapshot, oracle read 59 min after the open): predicted median 0 / worst $1,968 / 1 position, 3 of 19 weekends with a crossing; actual $0 and 0 positions crossed. Prediction held.
- Per-symbol, Sunday-night DEX price W vs Monday open M (pegwatch), model median expectation W*(1+0.213*weekend move):
  AAPLx +75 bps miss, AMZNx +108, COINx +31, CRCLx +13, GOOGLx +138, METAx +304, MSFTx +29, MSTRx -338, NVDAx -608, QQQx -110, SPYx -117, TSLAx -1100 (miss = M vs expected, bps). Monday gap vs Friday close: TSLAx -1119, NVDAx -582, METAx +298, GOOGLx +210; weekend move was +23 / -17 bps for NVDAx / TSLAx, so the weekend price gave no warning on the two biggest moves. Kamino oracle after: TSLAx 365.30 vs pegwatch ref 365.02.
- Note: the Kamino-side table above is from a Monday-premarket snapshot, so its weekend DEX prices differ from the Sunday-night W used in the pegwatch comparison.

## Dec 7 2026: time-of-read calibration, premarket refresh, capture-by-time chart
- build_model.py now fits the model four times (DEX price read at Sun 23:55, Mon 04:00, 07:00, 09:25 ET): gamma 0.213 / 0.234 / 0.235 / 0.008, weekends 20 / 19 / 19 / 19 (holiday weekends left out of the Monday reads), median miss 87 / 88 / 77 / 65 bps. model.json carries calibrations[] and capture_by_time[].
- Server: calibrated(model, now, open) picks the fit nearest to the read time (minutes before the open: 575, 330, 150, 5). Check, demo, the aggregate and each snapshot use it and name it on the page ("calibrated for a Monday 07:00 read (ET)"). 12 tests pass on Mac and VPS (new: nearest-calibration test).
- Premarket refresh: the positions blob is now rewritten on every snapshot while the market is closed, up to the open (was: frozen after Mon 00:30 ET). The scheduler already snapshots every 15 min Fri 20:00 UTC to Mon 15:00 UTC. Reconcile uses the last snapshot before the open with its own calibration's gamma and also records the Sunday-night prediction when it differs.
- Track record: bar chart of pooled capture by read time (31 / 38 / 52 / 88%), n = 223 Monday cases (235 Sunday), with the Binance 92% line and its venue/sample/statistic caveat.
- Slip: a stray apostrophe in a server.js string crashed the new build on the VPS for a few minutes (PM2 listed it online until the import failed); fixed, node --check run on every file before deploy from now on.

## Dec 7 2026: Telegram alerts, deploy health check, docs (before his audit)
- Bot @feriaebot (getMe ok, no webhook; token present, 46 chars, never printed). Long polling inside the feriae process; off when TG_BOT_TOKEN is empty. server/lib/alerts.js.
- Subscribe = send an obligation address; validated with KaminoObligation.load against the xStocks and Sentora markets (checked: a real obligation validates, the treasury wallet address is rejected). Stored: chat_id, obligation, mode (risk|always), and two sent markers (fri_key, mon_key). /privacy says so; /stop deletes the row.
- Alerts: Friday = first run when the market is closed and >= 20:00 UTC (that is 21:00 UTC in winter, since the close is 16:00 ET), Monday = from 07:00 ET (150 min before the open) until the open, once per weekend per kind. Subscribing mid-weekend sends the read immediately and counts it as that weekend's Friday alert. Repay/top-up amounts when odds > 0, or always in /always mode.
- 8 new tests (20 total) incl. token never in transport errors, once-per-weekend sending, privacy text.
- scripts/deploy.sh: node --check, tests, upload, pm2 delete+start+save, health check (pm2 online with 0 restarts, /api/health, live CoinGecko prices on every tracked symbol, 4 calibrations, still 0 restarts after 20 s). It would have caught today's apostrophe crash.
- analysis/pegfilter.py holds the bad-row rule; analysis/test_filter.py is the known-bad-row test (|dev| 50M bps, alpaca-cached, boundary at 2000). weekends.py output unchanged (474,096 kept, 385 dropped, 235 cases).
- README, JUDGE_GUIDE, CHECKLIST, docs/VIDEO.md, three screenshots (taken Monday market open; retake on Dec 12-13). Not yet: the end-to-end Telegram test on his chat (needs his /start and an address).

## Dec 7 2026: Telegram end-to-end
- His chat: /start, obligation address (validated on chain, subscribed, mode later "always"), /status, /always. All 4 replies sent, Telegram HTTP 200. Forced Friday-style and Monday-style sends through the real runDue path (server/tools/force-send.mjs, pretend clock): both HTTP 200, calibration sun2355 then mon0700, 0 of 20 / 0 of 19 (live Monday prices). Markers reset afterwards. Logs in docs/proof/ (redacted).
- Wording fixed after the first forced send (double parenthesis, "no repay needed, or no top-up needed"); the final logs are the second run.
- Incident: the first deploy of this build was restarted by PM2 16 s after start: RSS peaked 578 MB while loading ~6,400 obligations for the first snapshot, over the 500 MB cap (pm2.log: "exceeds --max-memory-restart"). The health check caught it. Cap raised to 800 MB with --max-old-space-size=640 (host had 1.5 GB available); steady state about 170-210 MB; 0 restarts after.
- describe() moved from server.js into lib/live.js so tools can import it without starting the server.
- /stop from his chat at 15:57 UTC: reply sent (HTTP 200), subs table count 0 on the VPS. Proof appended in docs/proof/README.md.
