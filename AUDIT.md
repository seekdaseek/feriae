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


# RECHECK Dec 8 2026 (build chat, pro audit + rules). Repo at f5c293a plus the fixes below.

## Audit table
| # | Check | Result | Evidence |
|---|---|---|---|
| A1 | Fresh clone of origin main (f5c293a), install, tests | PASS | `git clone` + `npm ci --legacy-peer-deps`; server tests 20 pass, 0 fail; analysis/test_filter.py OK. After fixes: 23 pass, 0 fail. |
| A2 | Live endpoints | PASS | /api/health ok, /api/model 20 weekends and 235 cases, /api/weekend 1,053 positions modelled of 1,475 (92.6%), POST /api/demo returns health 2.196 and 0 of 19. All carry the attribution. |
| A3 | Wallets in public payloads | PASS | /api/weekend has 0 base58 32-44 character strings (regex validated on a known positive first); test "public aggregate payload contains no wallet-length base58 strings" passes. |
| A4 | Telegram path | PASS | getMe ok for @feriaebot, no webhook set (long polling), 0 pending updates, 0 stored subscribers, pm2 online 0 restarts, RSS 218 MB. 17 hostile messages (100 kB text, RTL char, NUL, SQL, template string, mixed commands, null) through the real handler: no throw, no state written, no token text. |
| A5 | Hostile check inputs | PASS | empty, 1 char, SQL, 10 kB, repeated param, script tag: all 400 {"error":"enter a Solana wallet address"}. Dead but valid address: 200 with an empty list. Bad JSON and a 3 MB body: 400. Proto-pollution body on /api/demo: no effect. Rate limit returns 429 (4 per window). |
| F4 | /api/build hostile inputs returned 500 "server error" (sym "__proto__", action "withdraw", usd "1e999" or 1e30, a non-Kamino address) | FAIL, FIXED | Now 400 with a plain message each: bad asset or amount, action must be repay or deposit, not a Kamino obligation address. usd must be a finite number up to 10,000,000. Symbols checked with Object.hasOwn. Re-run on the live server after deploy: all six cases 400. |
| F5 | Unknown /api/x path returned the HTML page with 200; /server/data/feriae.db returned 200 (the HTML, not the file) | FAIL, FIXED | Unknown /api/ paths now 404 JSON; any path with a file extension that does not exist is 404; static root check uses WEB + separator. /.env still returns the index page (no extension rule for dotfiles) and not the file: no leak. |
| F6 | Weekend model with hostile positions: NaN, Infinity or negative values silently gave 0% odds | FAIL, FIXED | 11 position shapes x normal and bad prices run through health, odds, both solvers and aggregate: no throw, no non-finite output. modelStatus now marks non-finite or negative values as not modelled. New test. |
| F7 | Garbage DEX price (0, NaN, negative, 10x oracle) could reach the scenarios | FAIL, FIXED | prices.js drops non-finite or non-positive prices; modelPrices drops any price more than 2x or under 0.5x the oracle. New test over 6 bad values. |
| F8 | Telegram list unbounded (one scheduler pass reads every subscriber) | FAIL, FIXED | Capped at 500 subscribers; existing ones can still change settings. New test. |
| A6 | Deploy and health after fixes | PASS | scripts/deploy.sh: node --check, 23 tests, HEALTH OK (online, 0 restarts after 20 s, 4 calibrations), public tunnel OK. |
| A7 | Real wallet signature | N/A for the Solana rule, PENDING as a claim | See R16 and the paragraph below. The page says "simulated before you sign" and the video says nothing is sent until you approve it in your wallet; the video also lists the signature under "not proven yet". |
| A8 | Dec 11-14 out-of-sample aggregate and reconciliation | PENDING | Scheduler window opens Fri Dec 11 20:00 UTC. |
| A9 | Screenshots | PASS (changed) | Retaken Dec 8 from the live site, phone width, with the Dec 5-6 data (Track record card, the Dec 5 reconciliation, Dec 5-6 snapshot chart). No Dec 12-13 retake needed. |

## Rules table (live listing read from the Earn API on Dec 8: status OPEN, deadline 2026-12-15T23:59:59Z)
| # | Rule from the listing | Result | Evidence |
|---|---|---|---|
| R1 | Built during the hackathon; an existing project needs a new, separate feature from 1 Dec, described in the README | PASS | First commit b8e2530 is Dec 7 12:43 +0200 (16 commits, all after Dec 6). README "Built during the hackathon" names pegwatch (running since Jul 20, not in the repo) as the one older piece. |
| R2 | README with setup steps | PASS | README "Run it". |
| R3 | .env.example with no real keys | PASS | server/.env.example (c53a95b) documents COINGECKO_API_KEY, SOLANA_RPC_URL, TG_BOT_TOKEN, PORT; no values. |
| R4 | Short "How Coingecko API is used" section | PASS | README heading "How CoinGecko API is used" (endpoints named). |
| R5 | "How Solana is used" section | PASS | README heading "How Solana is used". |
| R6 | Two to four screenshots or GIFs | PASS | docs/screenshots: 3 jpg, embedded in README line 11. To be retaken Dec 12-13 (A9). |
| R7 | Coingecko data attributed wherever shown, following the attribution guide | FAIL, FIXED | The guide (brand.coingecko.com/resources/attribution-guide) lists "Price data by Coingecko", "Data provided by Coingecko", "Powered by Coingecko API". We showed "Data by CoinGecko", not a listed phrase, and without a link. Now "Price data by CoinGecko" with a link, in the footer of every tab and next to the prices; API payloads and Telegram alerts say "Price data by CoinGecko". Live page checked. The recorded proof logs in docs/proof keep the older text because they are real sends. No logo is used. |
| R8 | Never commit API keys | PASS | The live CoinGecko key (27 characters), the Telegram token (46) and every file in history: 0 matches for the real values across `git log --all -p`; key-shaped regexes 0 (validated on known positives). .env, feriae.db and pegwatch-copy.db are gitignored. Only server/.env.example is tracked. |
| R9 | No legal name | PASS | 0 hits for the legal name in the tree or in history. Authors and committers: only 290621456+seekdaseek@users.noreply.github.com. No gmail or proton address anywhere. |
| R10 | Coingecko API data a core part of the product | PASS | Every price, odd and alert starts from the onchain token price endpoint. |
| R11 | Uses Solana | PASS | klend SDK reads, mainnet simulation, Wallet Standard signing, Kamino program transactions. |
| R12 | A link to the live app and a public repo | PENDING | Live app OK. The repo is private until Dec 15 by the brief; you make it public. |
| R13 | Demo video up to 3 minutes | PENDING | docs/VOICEOVER.md is 2:35 spoken, not recorded. |
| R14 | Fabricated results out | PASS | Every number on the page is read from the model or the chain; the weak results (30% capture, the Dec 5 misses) are shown. |
| R15 | One project, one track | PASS | feriae is entered only in Trading. |
| R16 | The project must use Solana: onchain data, OR a user connects a wallet, signs a transaction, pays, or uses a program | PASS; wallet signature N/A | feriae meets the rule on the first branch: it reads every Kamino xStocks obligation and the reserve config on chain, and simulates Kamino transactions on mainnet. A signature is not needed. |
| R17 | Attribution link per the guide (Dec 8 change) | PASS | The guide pairs "Price data by Coingecko" with https://www.coingecko.com. Every attribution link on the page is now exactly https://www.coingecko.com (footer, price table, chart note); no utm, no /en/api. Live HTML and app.js checked. The Telegram alert and /start text now end "Price data by CoinGecko https://www.coingecko.com" (link shown as plain text, previews off). Link text colour fixed (it was dark blue on dark). Alert text verified through the real runDue path with a captured transport (see below). A delivery to a real chat is not shown here: nobody is subscribed, and sending needs your /start. |

## What "real wallet signature" would prove (A7)
It would prove one thing: that the repay or deposit transaction feriae builds is accepted by a real wallet's signAndSendTransaction call and lands on mainnet. Everything before that step is tested (the build, the simulation, the size check). It needs a separate small wallet you create for this, never cj7 or main custody, funded with a few dollars of USDC and about 0.01 SOL, with a tiny Kamino xStocks position (a deposit of a few dollars and a loan of one or two). Dry run is the default: on the Check tab you click Connect wallet (that test wallet), paste its address, press Check, and click the repay or deposit button on the position. feriae builds and simulates the transaction and shows "Simulation: succeeds"; nothing is sent. Only if you then press the confirm button and approve in the wallet does a real transaction go out, with a Solscan link; reject it in the wallet and the page says "Not sent". Because the Solana rule is met by onchain data, the entry does not need this. It only decides whether the sentence "you can sign it in your wallet" is a tested claim, so until it is run the video lists it as not proven.

## Dec 8, third pass (hook date, masked address, Example position)
| # | Item | Result | Evidence |
|---|---|---|---|
| H1 | The hook's weekend: does the TSLAx -17 bps / -11.2% row belong to Dec 5-6 and Monday Dec 7? | PASS, confirmed | analysis/weekends.json, TSLAx, weekend "2026-12-05" (the key is the Saturday): F 411.00, W 410.31 (-16.8 bps), M 365.025, m_time "Mon 12-07 09:30" (-1,118.6 bps). Biggest stock move of that weekend (NVDAx next, -582 bps). The script now says "weekend of December 5th and 6th" and "Monday's open, December 7th". |
| M1 | Pasted wallet shown in full on screen | FAIL, FIXED | The box now shows first 4 + "…" + last 4 as soon as an address is pasted and after Check, and the result shows "Wallet EMzf…7dFD". The full address is only in the request (checked in a headless Chrome run on the live page: after paste "EMzf…7dFD", after Check the same, request URL contains the full address, result text does not, no 32+ character base58 string anywhere on the page). |
| E1 | Act was never shown working: the typical borrower and our own position both need 0 | FAIL, FIXED | New "Example position" button: a fixed hypothetical (CRCLx $5,000, liquidation threshold 0.40, USDC $1,990, health 1.005), labelled "Example, not a real account" on the card, the banner and the build window. Live now: 5 of 19, repay $7.55, top-up $19.04. It assumes a flat weekend so it does not move with the market. |
| E2 | Health 1.02 as asked | NOTE | At health 1.02 the replay gives 0 of 19 at the Monday 09:25 read (the weekend price has shown 88% of the move by then), so no repay or top-up. Debt was raised to 1,990 (health 1.005) so the amounts are non-zero at every read time. A test checks all four read times. |
| E3 | Example build window with a simulation | PASS, with a stated limit | The example has no wallet, so its own transaction cannot be simulated. The window builds and simulates a real $0.50 USDC repay on one of our own test positions (address only in the server env, not in git) and says so; it returns no transaction, so nothing can be signed; the position and wallet addresses are replaced in the labels. Live: "Simulation: succeeds", 697 bytes, about 138,000 compute units. If EXAMPLE_SIM_OBLIGATION is unset the window says the simulation is not set up. |
| E4 | Tests | PASS | 24 pass, 0 fail (new: example position test over all four time-of-read calibrations, with the repay reaching the 90% target). |
| E5 | Deploy | PASS | scripts/deploy.sh: HEALTH OK, 0 restarts, public tunnel OK, twice. |
