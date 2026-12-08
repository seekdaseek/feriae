# Voiceover: feriae, 367 spoken words, about 2:32 at 145 words a minute (limit 2:45)

Built on docs/VIDEO.md. Each block says which screen it plays over (SCREEN). The plain paragraph under it is what is spoken. Numbers were read from live data on Dec 8 2026; the source table is at the bottom. Nothing in square brackets is spoken.

---

**1. Hook (0:00-0:10)**
SCREEN: Track record tab, the card "What the Dec 5-6 weekend showed".
On December 6th, Tesla's weekend price was flat, down two tenths of a percent. On Monday it opened down eleven percent. The weekend price gave no warning.

**2. The problem (0:10-0:22)**
SCREEN: Check tab, the opening paragraph.
Kamino lets you borrow against tokenized stocks. Its price can sit on Friday's number all weekend, then jump at the open. feriae shows the risk on Saturday, while you can still act.

**3. Check (0:22-0:42)**
SCREEN: Check tab. Paste the wallet of a real Kamino position, press Check. Show "Health now (oracle)", "Health at weekend price", the odds line and the "calibrated for" label. [Our own position: about 2,100 dollars of GOOGLx against about 1,000 of USDC. Its wallet address shows on screen; to avoid that, press "Show a typical borrower" and read what it shows.]
I paste a real Kamino position: about two thousand dollars of Google stock token, about one thousand borrowed. Its health is one point five, at Kamino's price and at the weekend price. feriae counts how many of 19 past weekends would have liquidated it. Here, zero of 19. It is a replay, not a forecast.

**4. Act (0:42-1:07)**
SCREEN: the green line "No repay or top-up needed to reach 90% survival" on the same result. If a position with a repay button is on hand, show the build window and its simulation result.
When the odds are higher, feriae gives the repay amount, or the collateral to add, so nine in ten past weekends stay safe. Here that is zero. Last weekend's thinnest real position, health one point oh five, also needed nothing. A tap builds the Kamino transaction, simulated first. Nothing is sent until you approve it in your wallet.

**5. This weekend (1:07-1:30)**
SCREEN: This weekend tab: the coverage card, then the "Monday reconciliation" card for 2026-12-05.
We model 8.7 million dollars of stock-backed debt, 93 percent of the total. cbBTC and HOODx are left out, and the page says so. For December 5th, the replay's worst case was one position, about two thousand dollars. The actual was zero. Aggregates only.

**6. Alerts (1:30-1:46)**
SCREEN: Telegram, @feriaebot: the address message, the reply, an alert, then /privacy and /stop.
Message the bot a position address. You get a Friday alert, and a Monday alert at the seven a.m. read. It stores your chat id, the address and one setting. Send stop, and it deletes them.

**7. Proof (1:46-2:16)**
SCREEN: Track record tab: the headline card, then the capture-by-time chart.
Over 20 weekends, when Monday's gap was four percent or more, the weekend price had the right direction 25 times out of 29. But it covered only 30 percent of the size. The reason is timing. On Sunday night it shows 31 percent of Monday's move. At 7 a.m., 52. At 9:25, 88. So the odds are calibrated to when you look. Binance Research's 92 percent is a different measure: a median over seven weekends of its own stocks.

**8. Not proven, and close (2:16-2:30)**
SCREEN: Track record tab, then the URL on screen.
Not proven yet: a signature from a real wallet, Jupiter Lend, and HOODx. The tracker keeps reading every weekend, and the live page shows the latest result. Price data by CoinGecko. feriae dot ochinimus dot app.

---

## Source of each number (Dec 8)
| Line | Value | Where |
|---|---|---|
| Hook | TSLAx weekend -17 bps (-0.2%), Monday gap -1,119 bps (-11.2%) | /api/model `worst`; the Track record card |
| Block 3 position | GOOGLx 2,138 USD deposit, USDC 1,008 USD borrow, health 1.485 oracle and 1.486 weekend, 0 of 19, repay 0, top-up 0 | live read of our own obligation (calibrated for 09:25), Dec 8 |
| Block 4 example | CRCLx 5,172 / USDC 1,968, health 1.051, 2 of 20 (Sunday 23:55 read), repay 0, top-up 0 | stored Dec 5 position blob, read-only; no address kept |
| 90% rule | repay and top-up are zero when at most one weekend in ten crosses | lib/model.js solvers |
| Coverage | 8.71M of 9.41M, 93%; cbBTC 391k and HOODx 318k not modelled | /api/weekend `coverage` |
| Dec 5 reconciliation | predicted typical 0, worst 1,968 on 1 position, 3 of 19 weekends with a crossing; actual 0 positions | /api/weekend `reconciliations` |
| Tail and capture | 25 of 29, 30%; 31 / 52 / 88% at Sun 23:55 / Mon 07:00 / Mon 09:25 | /api/model `tail400`, `capture_by_time` |

## Notes
- The live aggregate cards move while the market is open (today they read $0 and 0 of 19, because the weekend price is back near the oracle). The script therefore quotes the Dec 5 reconciliation, which does not change.
- The typical-borrower card changes with the sample (it showed SPYx 4,100 earlier and MSTRx 6,600 today). Do not quote it unless you read it off the screen at recording.
- The 2,100 / 1,000 USD figures and health 1.49 move with prices; re-read them on the screen just before you record.
- Spoken words: 367 (2:32 at 145 a minute, 2:27 at 150). Time it aloud once before recording; if it runs over, cut the last sentence of block 7 first.
