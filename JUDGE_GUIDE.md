# Judge guide: check every headline number in five minutes

Live: https://feriae.ochinimus.app. No number on the site is typed by hand: each comes from `server/data/model.json` (served at `/api/model`) or from a live read. `analysis/weekends.json` holds the 235 weekend-symbol cases behind it (fields: `F` Friday close, `W` Sunday-night DEX price, `M` Monday open, `wk_bps` weekend move, `stale_bps` Monday gap, `resid_bps` Monday open vs weekend price).

| The site says | Where it comes from | Check it yourself |
|---|---|---|
| "pointed the right way 25 of 29 times, covered only 30%" | `/api/model` `tail400` | `jq '[.[]\|select((.stale_bps\|fabs)>=400)]\|length' analysis/weekends.json` is 29; add `and .wk_bps*.stale_bps>0` for 25; the pooled share is sum(wk x gap) / sum(gap^2) over those 29 cases. |
| Capture by time of read (31 / 38 / 52 / 88%) | `/api/model` `capture_by_time` | `analysis/timing.py` re-reads the DEX price at each clock from the pegwatch ticks (not in the repo; the output is `analysis/timing.json`). n = 223 Monday cases, 235 for Sunday 23:55. |
| "Odds calibrated for a Monday 07:00 read" | `calibrated()` in `server/lib/model.js` | Picks the fit whose read time is nearest to now, measured in minutes before the Monday open (575, 330, 150, 5). Tested in `server/test/model.test.js`. |
| "N of 19 past weekends' outcomes would have liquidated this position" | `liquidationOdds` | One scenario per replayed weekend, Monday price = weekend price x (1 + gamma x weekend move + scale x that weekend's residual). `/api/model` has gamma and the per-symbol scales. |
| Health numbers | `health()` in `model.js` | Liquidatable when sum(deposit value x liquidation threshold) < sum(borrow value x borrow factor). `model.test.js` checks it against the klend SDK's own limit and debt on 40 recorded obligations. |
| Repay / top-up for 90% survival | `solveRepay`, `solveTopUp` | Smallest amount so that at least 90% of the replayed outcomes stay above health 1.0; bisection, tested. |
| Aggregate: typical weekend, worst weekend, "N of 19 weekends with a crossing", coverage | `/api/weekend` | Aggregates only, no wallet anywhere (a test scans the payload for address-length strings). Coverage = modelled debt over all xStock-collateral debt, with cbBTC and HOODx named as not modelled. |
| Oracle price band and reserve refresh time | `/api/weekend` `prices[]` | `priceBand` is the heuristic band in the Kamino reserve config, read live; `reserveRefreshAgeSec` is the time since the reserve last refreshed its price. The page labels both. |
| "What the Dec 5–6 weekend showed" (TSLAx −11.2%, NVDAx −5.8% after flat weekends) | `/api/model` `worst` rows for 2026-12-05 | `jq '.[]\|select(.weekend=="2026-12-05" and (.sym=="TSLAx" or .sym=="NVDAx"))\|{sym,wk_bps,stale_bps}' analysis/weekends.json`: wk −17 / +23 bps, gap −1,119 / −582 bps. |
| Dec 5-6 reconciliation | `LOG.md` section "step 2" and `/api/weekend` `reconciliations` | Kamino-side: predicted worst $1,968 (1 position), actual $0. Per symbol: Sunday-night price vs Monday open in the log. |
| Prices carry "Price data by CoinGecko" | every price payload | Test "every price payload carries the CoinGecko attribution". |

## Try the product (2 minutes)

1. Open the site, tap "Show a typical borrower": a rounded median position from the public sample, health now vs at the weekend price, the odds with their sample size.
2. Paste any Solana wallet that has a Kamino xStocks borrow (the box shows it as first 4 + last 4 characters; the full address only goes in the request), or tap "Connect wallet". The position cards show odds, and the repay or top-up amount when the odds are above 0.
3. Tap "Example position": a made-up position (labelled "Example, not a real account") whose health is about 1.005, so the odds are high and the repay and top-up buttons show non-zero amounts. Tap a build button: the transaction is built by the Kamino SDK and simulated on mainnet; you see the result before anything is signed. (The example has no wallet, so the window builds and simulates a real $0.50 USDC repay on one of our own test positions and says so; it needs EXAMPLE_SIM_OBLIGATION on the server.) On a real position the same window is for that position's amount. Signing with a wallet has not been tested with a real signature.
4. This weekend tab: the aggregate and its coverage. Track record: the accuracy tables, the capture-by-time chart, the weekends that went wrong.
5. Telegram: the Check tab has a "Get the Friday and Monday alert" line linking to https://t.me/feriaebot. Message @feriaebot a Kamino obligation address (not a wallet). `/status`, `/privacy`, `/stop`. Send logs from the end-to-end test are in `docs/proof/`.

## Verify a Kamino position yourself

Open the obligation on Kamino or Solscan; deposits, borrows, liquidation LTV and borrow factors are there. Compare with the health the Check tab reports at the oracle price.

## Run the tests

```
cd server && npm ci --legacy-peer-deps && npm test      # 20 tests, no network
cd ../analysis && python3 test_filter.py                # known bad pegwatch row is dropped
```

## What is not claimed

- Not a forecast: odds are a replay of 19-20 past weekends.
- No claim the weekend price matches Binance Research's 92% capture: that is a median for bStocks on Binance over seven weekends; ours differs by venue, sample and statistic, and the gap is mostly timing (see the chart).
- HOODx and cbBTC are not modelled. Jupiter Lend was not tried.
- Wallet signing is untested with a real signature.
- The Dec 12-13 aggregate and its Monday Dec 14 reconciliation are the out-of-sample check; they are not in this repo's logs until they happen.
