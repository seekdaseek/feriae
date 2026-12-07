# Telegram end-to-end proof (Dec 7 2026)

Real chat with @feriaebot, real Kamino xStocks obligation (read only, address shown shortened as 8STT…45ac), live mainnet and CoinGecko data. Chat ids are stored as the first 8 hex characters of their SHA-256; obligation addresses are shortened; the bot token appears nowhere (checked: no full address and no token-shaped string in these files).

- `tg-live-sends.jsonl`: what the running bot sent in reply to the user's own messages: `/start` (help), the obligation address (validated against the chain, then "subscribed" with the current read, calibrated for the Monday 09:25 read because the market was open), `/status`, `/always` (mode changed). 0 of 19 past weekends' outcomes would have liquidated this position.
- `tg-forced-sends.jsonl`: the scheduler path (`runDue`) run by `server/tools/force-send.mjs` with a pretend clock, once as Friday Dec 11 21:05 UTC (calibrated for a Sunday 23:55 read, 0 of 20) and once as Monday Dec 14 12:00 UTC (07:00 ET read, 0 of 19). The prices are live Monday-afternoon prices, so the odds are today's, not a weekend's; the point of these two lines is the send path, calibration choice and message. Each kind was sent once; the sent markers were reset afterwards so the real Dec 11 and Dec 14 alerts still go out.
- Each line: `ts, kind, chat (hash), ok, status (HTTP from Telegram), odds, calibration, obligation (shortened), text`.

## /stop (Dec 7 15:57 UTC)
The user sent `/stop`. The last line of `tg-live-sends.jsonl` is the reply ("Stopped. Your chat id and address are deleted."), HTTP 200. Checked on the VPS right after: `select count(*) from subs` returned 0, so the row holding the chat id and obligation address is gone. What remains is the hashed chat id and shortened address in these send logs and Telegram's update offset (a counter, not user data).
