# What-wins checklist: feriae (Trading & Financial Markets)

Lens: correct numbers and risk handled. Updated Dec 7 after the concept change (odds for borrowers, not a trade guard).

- [x] Rubric: usefulness (a Kamino xStocks borrower sees Monday's liquidation risk on the weekend and can act), CoinGecko at work, runs from README, Solana at work, design plus story.
- [x] Numbers shown with their sources and sample sizes: every probability shows "N of 19 weekends"; the headline and the capture chart come from `model.json`; JUDGE_GUIDE.md has the jq checks.
- [x] CoinGecko primitives named: onchain token price with pool reserve (live price of every xStock), RWA list and tickers (mint and venue confirmation), attribution on every price (tested). The finding that CoinGecko carries no Friday-close stock reference is stated.
- [x] Solana at work: klend-sdk obligations and reserves, exact liquidation rule, Scope oracle band and max age read from the chain, repay and deposit transactions built and simulated on mainnet, obligation check for Telegram.
- [x] Action: repay or top-up transaction built and simulated before signing; no key on the server.
- [ ] Action proven end to end with a real wallet signature (UNTESTED).
- [x] Evidence from our own data: 235 cases, 20 weekends, bad-row filter with a test.
- [x] A bad number published with its diagnosis: the weekend price covers 30% of the gap on large Monday moves (25 of 29 right direction), root-caused to timing, stale prices rejected, Binance's 92% compared with venue and sample caveats.
- [x] The weekends and symbols that went wrong are published (worst-weekends table; Dec 5: TSLAx -1,119 bps, NVDAx -582).
- [x] Control: the same DEX price read at four clock times against the same Monday open (analysis/timing.py), and active against stale Sunday-night prices (analysis/root_cause.py).
- [x] Alerts: Telegram (@feriaebot), obligation checked on chain, stores chat id and address only, /stop deletes.
- [x] Live out-of-sample: first reconciliation logged (Dec 5-6). [ ] Dec 12-13 aggregate running from Fri Dec 11 and reconciled at Monday Dec 14's open (to do).
- [x] Runs from the README (`npm test`, `node --env-file=.env server.js`). `server/.env.example` has no real keys. Deploy script with a health check.
- [ ] Screenshots retaken on the Dec 12-13 weekend (current ones are from a Monday, market open).
- [ ] Video recorded after the audit passes (docs/VIDEO.md).
- [ ] Private repo until Dec 15; he submits Dec 15 before 23:59 UTC; liveness kept to Dec 22; post on submit day.
