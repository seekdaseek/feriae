// Test harness: run the real scheduler path (runDue) with a pretend clock, to prove the Friday and Monday sends.
// node --env-file=/opt/feriae/.env tools/force-send.mjs   (on the VPS, next to the running server; uses the live DB)
// Prices are live ones, so the odds reflect today's market, not a weekend. Resets the sent markers afterwards.
import path from 'node:path';
import { openStore } from '../lib/store.js';
import { createAlerts, telegram } from '../lib/alerts.js';
import { makeRpc, obligationPosition } from '../lib/kamino.js';
import { loadAll, priceTable, modelPrices, describe, model } from '../lib/live.js';
import { scenarios, calibrated } from '../lib/model.js';
import { weekendKey, mondayOpenUtc } from '../lib/calendar.js';

const rpc = makeRpc(), store = openStore(), clock = { t: 0 };
const logFile = path.join(import.meta.dirname, '..', 'data', 'tg-force.jsonl');
const context = async () => {
  const c = await loadAll(rpc), { prices } = await priceTable(c);
  const cal = calibrated(model, clock.t, mondayOpenUtc(weekendKey(clock.t)));
  return { c, table: prices, scen: scenarios(cal, modelPrices(prices)), calibration: cal.calibration };
};
const alerts = createAlerts({ store, tg: telegram(process.env.TG_BOT_TOKEN), context, loadPos: (c, a) => obligationPosition(rpc, c, a), describe, now: () => clock.t, logFile });
for (const [name, t] of [['Friday', Date.UTC(2026, 11, 11, 21, 5)], ['Monday 07:00 ET', Date.UTC(2026, 11, 14, 12, 0)]]) {
  clock.t = t; const n = await alerts.runDue(); console.log(name, 'sent', n);
}
for (const s of store.subs()) { store.markSent(s.chat_id, 'fri_key', null); store.markSent(s.chat_id, 'mon_key', null); }
console.log('markers reset');
