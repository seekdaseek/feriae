// Telegram alerts: minimal scope. Stored per chat: chat_id, obligation address, alert mode, and two
// "already sent this weekend" markers. Nothing else (no username, name, wallet owner or message history).
import crypto from 'node:crypto';
import fs from 'node:fs';
import { weekendKey, mondayOpenUtc, marketClosed } from './calendar.js';

const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const MAX_SUBS = 500; // keeps one scheduler pass bounded
export const short = (a) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const usd = (x) => '$' + Math.round(x).toLocaleString('en-US');

export const HELP = `feriae: Monday's liquidation risk for Kamino xStocks borrowers.

Send me a Kamino obligation address (read-only, I only read it) and I message you twice per weekend: Friday after 20:00 UTC with the current odds, and Monday at the 07:00 ET read with refreshed odds and the repay or top-up amount.

/status  the odds right now
/always  send the repay/top-up amounts on every alert (default: only when the odds are above 0)
/risk    back to the default
/stop    unsubscribe and delete what I stored
/privacy what I store

Monday's open can differ from the weekend price; this is how often it did, not a forecast. Price data by CoinGecko (https://www.coingecko.com). feriae.ochinimus.app`;

export const PRIVACY = `What feriae stores about you: your Telegram chat id, the obligation address you sent, your alert mode (default or always), and two markers that say which weekend's Friday and Monday alerts were already sent. Nothing else: no name, username, wallet owner or message history. /stop deletes the row. Alerts are sent from feriae.ochinimus.app; the odds are described there.`;

/** pure: the alert text */
export function formatAlert(kind, d, calibration, obligation, mode) {
  const title = { friday: 'Friday read', monday: 'Monday 07:00 ET read', status: 'Right now' }[kind];
  const L = [`feriae · ${title}${calibration ? ` · ${calibration.label}` : ''}`, `Position ${short(obligation)}`];
  if (d.healthOracle != null) L.push(`Health at Kamino's oracle: ${d.healthOracle}. At the weekend DEX price: ${d.healthWeekend}.`);
  if (d.odds) {
    L.push(`Odds: ${d.odds.hit} of ${d.odds.n} past weekends' outcomes would have liquidated this position at Monday's open.`);
    const want = d.odds.hit > 0 || mode === 'always';
    if (want && (d.repay || d.topUp)) {
      const none = (!d.repay || d.repay.usd <= 0) && (!d.topUp || d.topUp.usd <= 0);
      if (none) L.push('Nothing to add: this position already survives at least 90% of the replayed outcomes.');
      else {
        const parts = [];
        if (d.repay) parts.push(d.repay.usd > 0 ? `repay about ${usd(d.repay.usd)} of ${d.repay.sym}` : 'no repay needed');
        if (d.topUp) parts.push(d.topUp.usd > 0 ? `add about ${usd(d.topUp.usd)} of ${d.topUp.sym}` : 'no top-up needed');
        L.push(`For a 90% chance of surviving the replay: ${parts.join(', or ')}.`);
        L.push('Build and simulate the transaction at feriae.ochinimus.app before you sign anything.');
      }
    } else if (!want) L.push('Nothing to do at these odds.');
  } else if (d.untracked?.length) L.push(`No probability: ${d.untracked.map((u) => u.sym).join(', ')} has no track record yet.`);
  else L.push('No borrow on this position, so nothing can be liquidated.');
  L.push('Price data by CoinGecko https://www.coingecko.com');
  return L.join('\n');
}

const fri20 = (key) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d - 1, 20, 0); };
export function dueKinds(now) {
  const key = weekendKey(now), open = mondayOpenUtc(key), out = [];
  if (now >= fri20(key) && now < open) out.push('friday');
  if (now >= open - 150 * 60000 && now < open) out.push('monday');
  return { key, kinds: out };
}

/** deps: store, tg {send(chat,text)->{ok,status}}, context() -> {c,table,scen,calibration}, loadPos(c, addr)->{market,pos}|null, describe, now, logFile */
export function createAlerts({ store, tg, context, loadPos, describe, now = Date.now, logFile = null }) {
  const lastMsg = new Map();
  const logSend = (e) => { if (logFile) fs.appendFileSync(logFile, JSON.stringify(e) + '\n'); };
  const hash = (chat) => crypto.createHash('sha256').update(String(chat)).digest('hex').slice(0, 8);

  async function read(addr, ctx) {
    ctx = ctx || await context();
    const got = await loadPos(ctx.c, addr);
    if (!got) return null;
    return { d: describe(got.pos, ctx.table, ctx.scen), calibration: ctx.calibration };
  }
  async function send(chat, kind, text, extra = {}) {
    const r = await tg.send(chat, text);
    logSend({ ts: new Date(now()).toISOString(), kind, chat: hash(chat), ok: r.ok, status: r.status, ...extra, text });
    if (!r.ok && r.status === 403) store.delSub(chat); // user blocked the bot: drop the row
    return r;
  }

  async function onMessage(chat, text) {
    const t = (text || '').trim();
    const cmd = t.split(/[\s@]/)[0].toLowerCase();
    if (cmd === '/start' || cmd === '/help') return send(chat, 'help', HELP);
    if (cmd === '/privacy') return send(chat, 'privacy', PRIVACY);
    if (cmd === '/stop') { const n = store.delSub(chat); return send(chat, 'stop', n ? 'Stopped. Your chat id and address are deleted.' : 'You were not subscribed. Nothing is stored about you.'); }
    const sub = store.getSub(chat);
    if (cmd === '/always' || cmd === '/risk') {
      if (!sub) return send(chat, 'mode', 'Send a Kamino obligation address first.');
      store.setMode(chat, cmd === '/always' ? 'always' : 'risk');
      return send(chat, 'mode', cmd === '/always' ? 'Every alert will include the repay and top-up amounts.' : 'Repay and top-up amounts only when the odds are above 0.');
    }
    if (cmd === '/status') {
      if (!sub) return send(chat, 'status', 'Send a Kamino obligation address first.');
      const r = await read(sub.obligation);
      if (!r) return send(chat, 'status', 'That obligation is empty or gone now. /stop to delete it, or send another address.');
      return send(chat, 'status', formatAlert('status', r.d, r.calibration, sub.obligation, sub.mode), { odds: r.d.odds ? `${r.d.odds.hit}/${r.d.odds.n}` : null, obligation: short(sub.obligation), calibration: r.calibration?.id });
    }
    if (B58.test(t)) {
      if (!sub && store.subs().length >= MAX_SUBS) return send(chat, 'full', 'The alert list is full for now. Try again later.');
      const last = lastMsg.get(chat) || 0; lastMsg.set(chat, now());
      if (now() - last < 4000) return send(chat, 'rate', 'One address at a time, please wait a few seconds.');
      let r = null;
      try { r = await read(t); } catch { return send(chat, 'error', 'Could not read the chain just now. Try again in a minute.'); }
      if (!r) return send(chat, 'reject', 'That address is not a live Kamino obligation in the xStocks or Sentora markets. Send the obligation address (not a wallet address).');
      const { key, kinds } = dueKinds(now());
      store.putSub(chat, t, sub?.mode || 'risk', kinds.includes('friday') ? key : null, kinds.includes('monday') ? key : null);
      return send(chat, 'subscribed', 'Subscribed. I will message you Friday after 20:00 UTC and Monday at the 07:00 ET read. Here is the read right now:\n\n' + formatAlert('status', r.d, r.calibration, t, sub?.mode || 'risk'),
        { odds: r.d.odds ? `${r.d.odds.hit}/${r.d.odds.n}` : null, obligation: short(t), calibration: r.calibration?.id });
    }
    return send(chat, 'help', 'Send a Kamino obligation address, or /help.');
  }

  /** the scheduler: send what is due, once per weekend per kind */
  async function runDue() {
    const { key, kinds } = dueKinds(now());
    if (!kinds.length || !marketClosed(now())) return 0;
    const todo = store.subs().filter((s) => (kinds.includes('friday') && s.fri_key !== key) || (kinds.includes('monday') && s.mon_key !== key));
    if (!todo.length) return 0;
    const ctx = await context(); let n = 0;
    for (const s of todo) {
      const r = await read(s.obligation, ctx).catch(() => null);
      if (!r) continue;
      for (const [kind, col] of [['friday', 'fri_key'], ['monday', 'mon_key']]) {
        if (!kinds.includes(kind) || s[col] === key) continue;
        const res = await send(s.chat_id, kind, formatAlert(kind, r.d, r.calibration, s.obligation, s.mode), { odds: r.d.odds ? `${r.d.odds.hit}/${r.d.odds.n}` : null, obligation: short(s.obligation), calibration: r.calibration?.id });
        if (res.ok) { store.markSent(s.chat_id, col, key); n++; }
        await new Promise((ok) => setTimeout(ok, 100));
      }
    }
    return n;
  }
  return { onMessage, runDue };
}

/** Telegram transport: long polling, token only inside this closure, never logged. */
export function telegram(token, fetchFn = fetch) {
  const call = async (method, body, ms = 40_000) => {
    const res = await fetchFn(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
    return { status: res.status, json: await res.json().catch(() => ({})) };
  };
  return {
    async send(chat, text) { try { const r = await call('sendMessage', { chat_id: chat, text, disable_web_page_preview: true }, 15_000); return { ok: r.status === 200 && r.json.ok, status: r.status }; } catch (e) { return { ok: false, status: e.name }; } },
    updates(offset) { return call('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] }); },
  };
}

export async function poll(tg, alerts, store, log = console.error) {
  let offset = Number(store.kvGet('tg_offset') || 0);
  for (;;) {
    try {
      const r = await tg.updates(offset);
      if (r.status !== 200 || !r.json.ok) { log('tg getUpdates status', r.status); await new Promise((ok) => setTimeout(ok, 5000)); continue; }
      for (const u of r.json.result) {
        offset = u.update_id + 1; store.kvSet('tg_offset', offset);
        const m = u.message;
        if (m?.chat?.type === 'private' && typeof m.text === 'string' && m.text.length < 300) await alerts.onMessage(m.chat.id, m.text).catch((e) => log('tg handler', e.message));
      }
    } catch (e) { log('tg poll', e.name); await new Promise((ok) => setTimeout(ok, 5000)); }
  }
}
