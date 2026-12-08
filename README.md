# feriae

Live: https://feriae.ochinimus.app (mobile first). Telegram alerts: @feriaebot.

Kamino lets people borrow against tokenized stocks (xStocks) on Solana. Its oracle holds Friday's price over the weekend and jumps at the Monday open, while the same xStocks keep trading on DEXes all weekend. feriae reads a borrower's Kamino position, compares the weekend DEX price with what the oracle shows, and replays how Monday's open differed from the weekend price on 20 past weekends. The answer is "N of 19 past weekends' outcomes would have liquidated this position", plus the repay or top-up amount that makes at least 90% of those outcomes survive. One tap builds the Kamino repay or deposit transaction, which is simulated before you are asked to sign it.

It is odds from a replay, not a forecast. Monday's open can differ from the weekend price; this shows how often it did.

| Check (a real position, wallet masked) | Example position, build window | This weekend | Track record |
|---|---|---|---|
| ![Check](docs/screenshots/check-real-position-masked.jpg) | ![Example build](docs/screenshots/example-build.jpg) | ![This weekend](docs/screenshots/this-weekend.jpg) | ![Track record](docs/screenshots/track-record.jpg) |

Screenshots were taken on Dec 8 from the live site, phone width. The market was open, so the weekend tab shows the live (quiet) aggregate and, below it, the Dec 5-6 reconciliation. The Example position is a made-up position, labelled on screen, used to show the repay and top-up when the odds are high.

## What the Dec 5-6 weekend showed

The weekend price was flat for TSLAx (-0.2%) and NVDAx (+0.2%). On Monday TSLAx opened -11.2% and NVDAx -5.8% from Friday's close. Monday's news arrives after the weekend, and the weekend price cannot see it. That is why feriae shows the spread of 20 real weekends rather than a forecast: a quiet weekend does not mean a quiet Monday. (Numbers: `analysis/weekends.json`, rows for 2026-12-05; the page shows them on the Track record tab.)

## What it does

- **Check.** Paste a wallet address or connect one (Wallet Standard). Shows each xStocks borrow position: health at the Kamino oracle, health at the live weekend DEX price, odds of liquidation at Monday's open with the sample size next to them, and the repay or top-up amount for a 90% survival share. "Show a typical borrower" shows an anonymised, rounded median position, read only.
- **Act.** Builds Kamino repay or deposit transactions with the official klend-sdk, simulates them against mainnet, and shows the result and size before signing. Nothing is custodied; the server holds no key.
- **This weekend.** Aggregate over all public Kamino xStocks obligations, refreshed every 15 minutes from Friday 20:00 UTC through Monday's open: debt crossing liquidation in a typical weekend (median of the replayed weekends), in the worst replayed weekend, and how many of those weekends had at least one crossing. Coverage is shown (modelled debt against all xStock-collateral debt; cbBTC and HOODx are named as not modelled). Aggregates only; no wallet is listed or linked. After the open it reconciles the prediction against what the oracle actually did.
- **Track record.** Per-symbol and per-weekend accuracy of the weekend price against Monday's open, the weekends where it was wrong, and how much of Monday's move the DEX price had already shown at each time of read.
- **Telegram alerts (@feriaebot).** Send a Kamino obligation address (checked against the chain). Two alerts per weekend: Friday after the market closes (first run at or after 20:00 UTC) with the current odds, and Monday at the 07:00 ET read with refreshed odds and the repay or top-up amounts when the odds are above 0 (`/always` sends them every time). `/status` answers on demand, `/stop` unsubscribes and deletes the row, `/privacy` says what is stored: the chat id, the obligation address, the alert mode and two "already sent" markers. Nothing else.

## Time-of-read calibration

The weekend price absorbs more of Monday's move as the open approaches, so the model is fitted four times, with the DEX price read at Sunday 23:55, Monday 04:00, Monday 07:00 and Monday 09:25 ET. Check, the aggregate and the alerts use the fit nearest to the moment you look, and the page names it ("calibrated for a Monday 07:00 read (ET)"). Measured on 223 Monday cases (Dec 7), the pooled share of Monday's gap that the DEX price had already shown is 31% at Sunday 23:55, 38% at 04:00, 52% at 07:00 and 88% at 09:25. Binance Research reports a median 92% for bStocks on Binance over seven weekends; that is a different venue, sample and statistic, and our median at 09:25 is 77%.

## How CoinGecko API is used

All prices and pool depth come from CoinGecko's onchain API with an Analyst key on the pro host:

- `GET /onchain/simple/networks/solana/token_price/{mints}?include_total_reserve_in_usd=true&include_24hr_vol=true` gives the live DEX price of every xStock (all xStock mints in one call, cached 60 s) and the pool reserve behind it. This is the weekend price used for health, odds, the aggregate and the alerts. "Price data by CoinGecko" appears on every price and chart (a test checks the attribution is on every price payload).
- `/rwas` (list, 1,912 entries including the tokenized-stock issuers) and `/rwas/{id}/tickers` were used to confirm the Solana xStock mints and the venues that trade them (Raydium CLMM, Orca, Meteora). Findings: `/rwas/{id}` carries no token list, and `/rwas/{id}/market_chart` is the tokenized price, not the stock's own close, so CoinGecko does not supply the Friday-close reference; that comes from our own collector (pegwatch, the stock price from Alpaca), see below.

## How Solana is used

- **klend-sdk 14.0.1** reads every obligation in Kamino's xStocks market (about 6,400 obligations in 2-4 s over the free public RPC) and the Sentora xStocks market, and reads the reserves' liquidation thresholds, borrow factors and Scope oracle configuration. The liquidation rule (sum of deposit value x liquidation threshold below sum of borrow value x borrow factor) is implemented in `server/lib/model.js` and tested against the SDK's own limit and debt figures on 40 recorded obligations.
- **Oracle mechanics are read from the chain, not assumed.** The reserve config gives the price heuristic band, max age (300 s) and TWAP divergence (500 bps) of the Scope feed; the page shows the band and the reserve's last refresh time, labelled as such.
- **Transactions.** `KaminoAction.buildRepayTxns` and `buildDepositTxns` build the repay or deposit for the borrower's own obligation as a versioned transaction (address lookup tables when needed), unsigned, simulated with `simulateTransaction` (signature verification off) and returned with the simulation result. The wallet signs and sends (`solana:signAndSendTransaction` through Wallet Standard). Not tested with a real signature yet.
- **Telegram obligation check.** An address is accepted only if `KaminoObligation.load` returns a live obligation of one of the two markets.

## Evidence

Weekend DEX prices come from pegwatch, our own collector (12 xStocks, 5-minute ticks, Jul 20 to Dec 7 2026; 474,096 rows kept after the filter, 385 dropped), compared with the stock's Monday open. Bad reference rows (open and premarket rows with |dev| up to 50M bps, and stale cached references) are dropped (`analysis/pegfilter.py`, tested with a known bad row in `analysis/test_filter.py`). 235 weekend-symbol cases over 20 weekends (Jul 25 to Dec 5).

- Monday opens 4% or more from Friday's close: the weekend price pointed the right way 25 of 29 times but covered only a pooled 30% of the gap (median 41%).
- A stale DEX price does not explain it: cases with an actively trading Sunday-night price (n=126) capture a median 39%, stale ones (n=109) 44%. Timing does, see above.
- Worst: NVDAx Nov 21 (+2,724 bps Monday gap against +410 weekend), and on Dec 5 TSLAx (-1,119 bps gap, weekend showed -17) and NVDAx (-582, weekend +23). The worst weekends are published on the Track record page.
- Out of sample: the first live reconciliation (Dec 5-6 weekend) is in `LOG.md`; the Dec 12-13 aggregate reconciles at Monday Dec 14's open.

## Run it

Needs Node 22 or newer (uses `node:sqlite`) and a CoinGecko key.

```
cd server
npm ci --legacy-peer-deps      # the Orca dependency of klend-sdk needs the flag
npm test                       # 24 tests, no network
cp .env.example .env           # then fill COINGECKO_API_KEY (and TG_BOT_TOKEN for alerts)
node --env-file=.env server.js # http://127.0.0.1:3047
# optional: EXAMPLE_SIM_OBLIGATION=<a Kamino obligation you own>. Only the "Example position" button's build window uses it
# (a real $0.50 USDC repay is built and simulated on that obligation, never signed or sent). Without it the window says the simulation is not set up.
```

The web app is static files in `web/` served by the same process. `scripts/deploy.sh` is the VPS deploy (syntax check, tests, upload, `pm2 delete` + `start` + `save`, then a health check that fails loudly).

Rebuild the model from the data (the pegwatch database is not in the repo; `analysis/weekends.json` is the filtered, committed output of `weekends.py`):

```
cd analysis
python3 build_model.py   # reads weekends.json and ../pegwatch-copy.db (for the time-of-read fits); writes ../server/data/model.json
```

## Layout

- `server/lib/model.js` pure math: health, scenarios, odds, repay and top-up solvers, aggregate, calibration choice.
- `server/lib/kamino.js`, `live.js`, `tx.js`, `prices.js`, `store.js`, `calendar.js`, `alerts.js`.
- `server/data/model.json` the fitted model (gamma, per-symbol scale, 20 weekends of residuals, four time-of-read calibrations, track record tables).
- `analysis/` the weekend accuracy pipeline and its outputs. `LOG.md` the full process log, including every correction.
- `docs/proof/` Telegram end-to-end send logs.

## Limits, stated plainly

- Odds replay 19-20 weekends; they are a sample, not a forecast. Every probability shows its sample size.
- HOODx has no track record and cbBTC is not an xStock: they are shown with their dollar amounts as not modelled. Modelled debt was 93% of xStock-collateral debt on Dec 7.
- Liquidators close part of a position at a time; the aggregate is debt at risk, not debt liquidated.
- US market holidays count as closures; the next one inside the model window is after the submission date.
- The Alpaca stock reference is used for Friday close and Monday open in the evidence; CoinGecko supplies the DEX side.
- Wallet signing has not been tested with a real signature.
- Telegram alerts store the chat id and obligation address only; the address is public on chain, the chat id is Telegram's.

## Built during the hackathon

feriae was started on Dec 7 2026 and everything in this repo (server, web app, model, alerts, tests, analysis scripts) was written then. The one older piece is the data source: pegwatch, our own 5-minute collector of xStock DEX prices against the stock reference, running since Jul 20 2026. It is not in this repo; its filtered weekend output (`analysis/weekends.json`) is.

## Attribution

Price data by CoinGecko. Built by seekdaseek.
