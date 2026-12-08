# Voiceover: feriae, 2:35 spoken (limit 2:45)

Built on docs/VIDEO.md. About 370 spoken words at 145 a minute. Each block says which screen it plays over (SCREEN). Spoken text is the plain paragraph. Square brackets are not spoken: they mark the two numbers to re-read on the live page before recording.

Numbers read from the live site on Dec 8 2026 (`/api/model`, `/api/weekend`, `POST /api/demo`). Source table at the bottom.

---

**1. Hook (0:00-0:10)**
SCREEN: Track record tab, the card "What the Dec 5-6 weekend showed", TSLAx and NVDAx rows.
On December 6th, Tesla's weekend price was flat. Monday it opened down eleven percent. Nothing on the weekend price gave a warning.

**2. The problem (0:10-0:22)**
SCREEN: Check tab header, then the lead paragraph.
Kamino lets you borrow against tokenized stocks. Its price can sit on Friday's number all weekend, then jump when the market opens. feriae shows you the risk on Saturday, while you can still act.

**3. Check (0:22-0:45)**
SCREEN: Check tab. Paste a real obligation address, press Check. Show "health at the oracle" and "health at the weekend price", then the odds line and the "calibrated for" label. Fall back to "Show a typical borrower": 4,100 dollars of SPYx, 1,400 of USDC.
I paste a Kamino position. feriae shows its health at Kamino's price and at the weekend market price. Then it counts how many of 19 past weekends would have liquidated it. This is a replay of real weekends. It is not a forecast. For this typical borrower, the answer is zero of 19.

**4. Act (0:45-1:07)**
SCREEN: the repay and top-up buttons, the build modal with the simulation result and size.
If the odds are above zero, feriae gives the amount to repay, or the collateral to add, so that nine in ten past weekends stay safe. [Read the real amounts off the screen.] One tap builds the Kamino transaction. It is simulated first, and you see the result. You sign in your own wallet. We hold no key.

**5. This weekend (1:07-1:30)**
SCREEN: This weekend tab: aggregate cards, coverage line, "not modelled" list.
Across Kamino's stock market, we model 8.7 million dollars of debt. That is 93 percent of the total. We leave out cbBTC and HOODx, and the page names them. In a typical past weekend, no position crosses. In the worst of 19, one position does, with about 19 thousand dollars at risk. Aggregates only. No wallet is listed.

**6. Alerts (1:30-1:48)**
SCREEN: Telegram, @feriaebot: the address message, the confirmation, an alert, then /privacy and /stop.
Message the bot your address. It checks the chain and replies. You get a Friday alert, and a Monday alert at the seven a.m. read. It stores your chat id, the address and one setting. Send stop, and it deletes them.

**7. Proof (1:48-2:20)**
SCREEN: Track record tab, headline numbers, then the capture-by-time chart.
Here is how it did over 20 weekends. When Monday's gap was four percent or more, the weekend price had the right direction 25 times out of 29. But it covered only 30 percent of the size. The reason is timing. Read on Sunday night, the weekend price shows 31 percent of Monday's move. At 7 a.m., 52. At 9:25, five minutes before the open, 88. So the odds are calibrated to the time you look. Binance Research reports 92 percent. That is a median over seven weekends of Binance's own stocks, so it is a different measure.

**8. Not proven, and close (2:20-2:35)**
SCREEN: Track record, reconciliation row for Dec 5; then the URL on screen.
Not proven yet: a real wallet signature, Jupiter Lend, and HOODx. Our first live check, December 5th: predicted median zero dollars at risk, and zero positions crossed. [Replace with December 14th if it has landed.] Price data by CoinGecko. feriae dot ochinimus dot app.

---

## Source of each number (Dec 8)
| Line | Value | Where |
|---|---|---|
| Hook | TSLAx weekend -17 bps (flat), Monday gap -1,119 bps (-11.2%); NVDAx +23 and -582 bps | /api/model `worst`; analysis/weekends.json |
| Demo borrower | 4,100 / 1,400 USD, health 2.196, 0 of 19 | POST /api/demo |
| Modelled debt, coverage | 8.71M of 9.40M, 92.6% | /api/weekend `coverage` |
| Not modelled | cbBTC 391k, HOODx 316k | `coverage.notModelled` |
| Typical / worst weekend | 0 positions / 1 position, 19,431 USD | `aggregate` (calibrated for 09:25) |
| Tail | 25 of 29, capture 30% | /api/model `tail400` |
| Capture by time | 31 / 52 / 88% pooled (Sun 23:55 / Mon 07:00 / Mon 09:25) | `capture_by_time` |
| Dec 5 reconciliation | predicted median 0, worst 1,968, 3 of 19; actual 0 | `reconciliations` |

## Notes
- The hook does not say anyone was liquidated: on Dec 5-6 no position crossed (actual 0). It says the weekend price gave no warning, which is the measured fact.
- The page shows the Dec 5-6 weekend until a new snapshot is taken on Fri Dec 11 at 20:00 UTC. Blocks 5 and 8 change after Dec 12-14.
- The worst-weekend figure (19,431 USD) uses the 09:25 calibration. The reconciliation's 1,968 uses the Sunday 23:55 one. Say "the worst of 19" for each and do not compare them.
- "Flat" is the weekend price at -0.2%.
- Spoken words: about 370. Read it once with a timer before recording; cut block 7's last two sentences first if it runs over.
