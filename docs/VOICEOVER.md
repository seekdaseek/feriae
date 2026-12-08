# Voiceover: feriae, 388 spoken words, 2:40 at 145 words a minute (limit 2:45)

Built on docs/VIDEO.md. Each block says which TAB and BUTTON to use and what is on screen (SCREEN). The plain paragraph under it is what is spoken. Numbers were read from live data on Dec 8 2026; the source table is at the bottom. Nothing in square brackets is spoken. Spoken words: 388 (2:40 at 145 a minute, 2:35 at 150). Time it aloud once before recording; if it runs over, cut the last sentence of block 7 first.

---

**1. Hook (0:00-0:11)**
SCREEN: Track record tab, the top card "What the Dec 5-6 weekend showed" (TSLAx and NVDAx).
Over the weekend of December 5th and 6th, Tesla's price barely moved: down two tenths of a percent. At Monday's open, December 7th, it was down eleven percent. The weekend price gave no warning.

**2. The problem (0:11-0:23)**
SCREEN: Check tab, the opening paragraph.
Kamino lets you borrow against tokenized stocks. Its price can sit on Friday's number all weekend, then jump at the open. feriae shows the risk while you can still act.

**3. Check (0:23-0:44)**
SCREEN: Check tab. Paste the wallet of our own position into the box (it shows as first four and last four characters, "EMzf…7dFD"), press the Check button. Show "Wallet EMzf…7dFD", the collateral and debt, "Health now (oracle)", "Health at weekend price", the odds line and the "calibrated for" label. [Read the numbers off the screen: about $2,100 of GOOGLx against about $1,000 of USDC, health about 1.48.]
I paste the wallet of a real position of ours. The box keeps only four characters at each end. About two thousand dollars of Google stock token, about one thousand borrowed. Health is one point five. Of 19 past weekends, zero would have liquidated it. A replay, not a forecast.

**4. Act (0:44-1:20)**
SCREEN: Check tab, press the "Example position" button. Show the orange label "Example, not a real account", health 1.005, the odds line, and the two buttons "Repay $7.55 USDC" and "Add $19.04 of CRCLx". [Read the amounts off the screen; they change with the clock.] Press the Repay button: the build window opens with the same orange label, the instruction list and "Simulation: succeeds". Close it.
Our position needs nothing. Last weekend's thinnest real position, health one point oh five, needed nothing either. So here is an example, not a real account, with health just above one. Five of 19 past weekends would liquidate it. For nine in ten to stay safe, feriae says repay about eight dollars, or add about nineteen of collateral. A tap builds the transaction. The example has no wallet, so this window simulates a real fifty-cent repay on one of our own positions. Nothing is sent until you approve it in your wallet.

**5. This weekend (1:20-1:42)**
SCREEN: This weekend tab. Scroll to the coverage card, then to the "Monday reconciliation" card for 2026-12-05.
We model 8.7 million dollars of stock-backed debt, 93 percent of the total. cbBTC and HOODx are left out, and the page says so. For December 5th, the worst replay was one position, about two thousand dollars. The actual was zero.

**6. Alerts (1:42-1:57)**
SCREEN: Telegram, @feriaebot: send the address, show the reply, an alert, then /privacy and /stop.
Message the bot a position address. You get a Friday alert, and a Monday alert at the seven a.m. read. It stores your chat id, the address and one setting. Send stop, and it deletes them.

**7. Proof (1:57-2:27)**
SCREEN: Track record tab: the card "How well the weekend price predicted Monday", then the capture-by-time chart.
Over 20 weekends, when Monday's gap was four percent or more, the weekend price had the right direction 25 times out of 29. But it covered only 30 percent of the size. The reason is timing. On Sunday night it shows 31 percent of Monday's move. At 7 a.m., 52. At 9:25, 88. Binance's 92 percent is a different measure: a median over seven weekends of its own stocks.

**8. Not proven, and close (2:27-2:40)**
SCREEN: Track record tab, then the URL on screen.
Not proven yet: a signature from a real wallet, Jupiter Lend, and HOODx. The tracker keeps reading every weekend, and the live page shows the latest result. Price data by CoinGecko. feriae dot ochinimus dot app.

---

## Source of each number (Dec 8)
| Line | Value | Where |
|---|---|---|
| Hook weekend | Stored row weekend "2026-12-05" (the key is the Saturday): Friday close Dec 4 = 411.00, Sunday-night DEX price = 410.31 (-16.8 bps), Monday Dec 7 09:30 ET open = 365.025 (-1,118.6 bps = -11.2%). It is the biggest stock move of that weekend; NVDAx is next at -582 bps. | analysis/weekends.json (TSLAx and NVDAx, weekend 2026-12-05, m_time "Mon 12-07 09:30"); /api/model `worst` |
| Block 3 position | GOOGLx $2,137 deposit, USDC $1,008 borrow, health 1.484 oracle and 1.479 weekend, 0 of 19; wallet shown as EMzf…7dFD | live Check, Dec 8 |
| Block 4 example | CRCLx $5,000 deposit (liq. threshold 0.40), USDC $1,990 borrow, health 1.005, 5 of 19, repay $7.55, top-up $19.04 (09:25 calibration, flat weekend) | live POST /api/example, Dec 8 |
| Block 4 real thinnest | CRCLx $5,172 / USDC $1,968, health 1.051, 2 of 20, repay 0, top-up 0 | stored Dec 5 position blob, read-only, no address |
| Example build window | a real $0.50 USDC repay on one of our own test positions, simulation succeeds, 697 bytes, about 138,000 compute units; no transaction is returned | POST /api/example/build |
| Coverage | 8.71M of 9.41M, 93%; cbBTC 391k and HOODx 318k not modelled | /api/weekend `coverage` |
| Dec 5 reconciliation | predicted worst 1,968 on 1 position; actual 0 positions | /api/weekend `reconciliations` |
| Tail and capture | 25 of 29, 30%; 31 / 52 / 88% at Sun 23:55 / Mon 07:00 / Mon 09:25 | /api/model `tail400`, `capture_by_time` |

## Notes
- Hook date: the stored weekend key 2026-12-05 is the weekend of Sat Dec 5 and Sun Dec 6; its Monday is Dec 7. The hook numbers belong to that weekend, so the Dec 5-6 and Dec 7 labels are right.
- The Example's debt (1,990) puts health at 1.005, not 1.02: a 1.02 version survives the 09:25 read in the replay (0 of 19) and would need nothing. The example assumes a flat weekend, so it does not move with the market; the amounts still change with the time-of-read calibration (about $41 and $107 at the Sunday 23:55 read).
- The pasted wallet shows only as first 4 + last 4 in the box and in the result; the full address appears only in the request.
- Dec 5's real positions needed nothing at the 90% rule; the Example exists to show Act working.
