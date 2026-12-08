import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { makeRpc } from './lib/kamino.js';
import { createAlerts, telegram, poll } from './lib/alerts.js';
import { obligationPosition } from './lib/kamino.js';
import { describe, loadAll, snapshot, reconcile, model, ATTRIBUTION, priceTable } from './lib/live.js';
import { userPositions } from './lib/kamino.js';
import { health, scenarios, calibrated, liquidationOdds, solveRepay, solveTopUp, modelStatus, STABLES } from './lib/model.js';
import { buildAction } from './lib/tx.js';
import { EXAMPLE_POSITION, EXAMPLE_LABEL, EXAMPLE_SIM_USDC } from './lib/example.js';
import { openStore } from './lib/store.js';
import { marketClosed, weekendKey, mondayOpenUtc } from './lib/calendar.js';
import { modelPrices } from './lib/live.js';

const PORT = Number(process.env.PORT || 3047);
const WEB = path.join(import.meta.dirname, '..', 'web');
const rpc = makeRpc();
const store = openStore();
let ctxs = null, ctxAt = 0, state = null, stateAt = 0, busy = false;

async function ctxFresh() {
  if (!ctxs || Date.now() - ctxAt > 60_000) { ctxs = await loadAll(rpc); ctxAt = Date.now(); }
  return ctxs;
}
async function refreshState(persist) {
  if (busy) return state;
  busy = true;
  try { const c = await ctxFresh(); state = await snapshot(rpc, c, store, { persist }); stateAt = Date.now(); }
  finally { busy = false; }
  return state;
}

// ---- scheduler: every 15 min from Fri 20:00 UTC to Mon open + 25 min; reconcile after the open
function inWindow(ts) {
  const d = new Date(ts); const dow = d.getUTCDay(), h = d.getUTCHours() + d.getUTCMinutes() / 60;
  if (dow === 5) return h >= 20; if (dow === 6 || dow === 0) return true; if (dow === 1) return h < 15.0; return false;
}
async function tick() {
  try {
    const now = Date.now();
    if (inWindow(now) && (!store.lastSnap() || now - store.lastSnap().ts >= 14.5 * 60_000)) { ctxs = null; await refreshState(true); }
    const key = weekendKey(now - 3 * 3600_000); // Monday morning still maps to the weekend
    const open = mondayOpenUtc(key);
    if (now >= open + 5 * 60_000 && now <= open + 3 * 3600_000) {
      const have = store.recons().find((r) => r.weekend_key === key);
      if (!have || now >= open + 25 * 60_000 && Date.parse(new Date(have.ts).toISOString()) < open + 25 * 60_000) { ctxs = null; const c = await ctxFresh(); await reconcile(rpc, c, store, key); }
    }
  } catch (e) { console.error('tick', e.message); }
}
setInterval(tick, 60_000);

// ---- Telegram alerts (long polling; off when TG_BOT_TOKEN is not set)
let alerts = null;
if (process.env.TG_BOT_TOKEN) {
  const tg = telegram(process.env.TG_BOT_TOKEN);
  alerts = createAlerts({ store, tg, context: () => tableAndScen(), loadPos: (c, a) => obligationPosition(rpc, c, a), describe, logFile: path.join(import.meta.dirname, 'data', 'tg-send.jsonl') });
  poll(tg, alerts, store);
  setInterval(() => alerts.runDue().catch((e) => console.error('alerts', e.message)), 60_000);
}

// ---- helpers
const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj, (k, v) => (typeof v === 'bigint' ? String(v) : v))); };
const buckets = new Map();
function limited(ip, cost = 1) { const now = Date.now(); const b = buckets.get(ip) ?? { t: now, n: 0 }; if (now - b.t > 60_000) { b.t = now; b.n = 0; } b.n += cost; buckets.set(ip, b); return b.n > 40; }
const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const round = (x, d = 2) => (x == null || !isFinite(x) ? null : Number(x.toFixed(d)));

async function tableAndScen() {
  const c = await ctxFresh();
  const { prices } = await priceTable(c);
  const now = Date.now(), cal = calibrated(model, now, mondayOpenUtc(weekendKey(now)));
  return { c, table: prices, scen: scenarios(cal, modelPrices(prices)), calibration: cal.calibration };
}

const routes = {
  'GET /api/health': async () => [200, { ok: true, snapAgeMin: store.lastSnap() ? round((Date.now() - store.lastSnap().ts) / 60000, 1) : null, marketClosed: marketClosed(), attribution: ATTRIBUTION }],
  'GET /api/model': async () => [200, { ...model, scenarios: undefined, attribution: ATTRIBUTION, note: 'Odds pool all symbols with a per-symbol scale because per-symbol history is only ~20 weekends.' }],
  'GET /api/weekend': async () => {
    if (!state || Date.now() - stateAt > 15 * 60_000) await refreshState(false);
    const key = weekendKey(Date.now() - 3 * 3600_000), open = mondayOpenUtc(key);
    const series = store.snaps(key).map((s) => ({ ts: s.ts, modelledDebt: round(s.agg.debtModelled, 0), medianDebt: round(s.agg.medianDebt, 0), worstDebt: round(s.agg.worstDebt, 0), weekendsWithCrossing: s.agg.weekendsWithCrossing }));
    const { agg, coverage, table, demo } = state;
    const un = coverage.unmodelledDebtBySymbol;
    return [200, {
      now: state.ts, closed: marketClosed(), weekendKey: key, mondayOpenUtc: new Date(open).toISOString(),
      aggregate: {
        calibration: state.calibration,
        n: agg.n, basis: `${agg.n} historical weekends`, positions: agg.modelled, modelledDebtUsd: round(agg.debtModelled, 0),
        typicalWeekend: { label: `typical weekend (median of ${agg.n})`, debtUsd: round(agg.medianDebt, 0), positions: round(agg.medianCount, 1) },
        worstWeekend: { label: `worst weekend of ${agg.n}`, debtUsd: round(agg.worstDebt, 0), positions: agg.worstCount },
        weekendsWithCrossing: { label: `${agg.weekendsWithCrossing} of ${agg.n} weekends have at least one position crossing`, count: agg.weekendsWithCrossing, of: agg.n },
        alreadyBelow1: agg.already,
        definition: 'The model is refitted for the clock time of the read (Sunday 23:55, Monday 04:00, 07:00 and 09:25 ET; the nearest one is used and named above), because the weekend price absorbs more of the Monday move as the open approaches. Debt of positions whose health would fall below 1.0 at the replayed Monday-open price. Liquidators close a part of a position at a time, so this is debt at risk, not debt liquidated.',
      },
      coverage: { totalXStockCollateralDebtUsd: round(coverage.totalXDebt, 0), totalPositions: coverage.totalXPositions, modelledDebtUsd: round(coverage.modelledDebt, 0), modelledPositions: coverage.modelledPositions,
        modelledShare: coverage.totalXDebt ? round(coverage.modelledDebt / coverage.totalXDebt, 3) : null,
        notModelled: Object.entries(un).map(([sym, usd]) => ({ sym, debtUsd: round(usd, 0), reason: sym === 'cbBTC' ? 'not an xStock; no weekend model' : 'no weekend track record yet' })) },
      prices: Object.values(table).map((p) => ({ sym: p.sym, oracle: round(p.oracle, 2), weekendDex: round(p.dex, 2), weekendMoveBps: round(p.wkBps, 0), tracked: p.tracked, weekendsOfHistory: p.history, reserveRefreshAgeSec: p.oraclePriceAgeSec, priceBand: p.band, oracleOutsideBand: p.outsideBand })),
      series, reconciliations: store.recons().map((r) => ({ weekendKey: r.weekendKey, ...r, ts: undefined })),
      demo, attribution: ATTRIBUTION,
      notes: { reserveRefresh: 'Time since the Kamino reserve last refreshed its price on chain. A reserve refreshes when someone transacts, so a high value is not by itself a stale oracle.', priceBand: 'The sanity band Kamino stores per reserve; it is read live and Kamino changes it over time.' },
    }];
  },
  'GET /api/check': async (req, url) => {
    const a = url.searchParams.get('address') || '';
    if (!B58.test(a)) return [400, { error: 'enter a Solana wallet address' }];
    const { c, table, scen, calibration } = await tableAndScen();
    const out = [];
    for (const [k, ctx] of Object.entries(c)) {
      for (const { pos } of await userPositions(rpc, ctx, a)) out.push({ market: k, obligation: pos.obligation, deposits: pos.deposits.map(({ sym, valueUsd, units }) => ({ sym, valueUsd: round(valueUsd), units: round(units, 6) })), borrows: pos.borrows.map(({ sym, valueUsd, units }) => ({ sym, valueUsd: round(valueUsd), units: round(units, 6) })), ...describe(pos, table, scen) });
    }
    return [200, { address: a, marketClosed: marketClosed(), positions: out, prices: Object.values(table).map((p) => ({ sym: p.sym, oracle: round(p.oracle, 2), weekendDex: round(p.dex, 2), weekendMoveBps: round(p.wkBps, 0), tracked: p.tracked })), sample: { weekends: model.n_weekends }, calibration, attribution: ATTRIBUTION }];
  },
  'POST /api/demo': async (req, url, body) => {
    if (!state) await refreshState(false);
    if (!state.demo) return [404, { error: 'no sample yet' }];
    const { table, scen, calibration } = await tableAndScen();
    // read-only: a typical borrower, no wallet behind it
    return [200, { ...describe(state.demo, table, scen, { demo: true }), deposits: state.demo.deposits, borrows: state.demo.borrows, sample: state.demo.sample, calibration, attribution: ATTRIBUTION }];
  },
  'POST /api/example': async () => {
    // The example always assumes a flat weekend (weekend price = Kamino's price), so what it shows does not move with the live market.
    const { table, calibration } = await tableAndScen();
    const now = Date.now(), flat = { CRCLx: { dex: table.CRCLx.oracle, oracle: table.CRCLx.oracle } };
    const scen = scenarios(calibrated(model, now, mondayOpenUtc(weekendKey(now))), flat);
    return [200, { ...describe(EXAMPLE_POSITION, { ...table, CRCLx: { ...table.CRCLx, dex: table.CRCLx.oracle } }, scen, { example: true }), deposits: EXAMPLE_POSITION.deposits, borrows: EXAMPLE_POSITION.borrows, example: true, label: EXAMPLE_LABEL, calibration, attribution: ATTRIBUTION }];
  },
  // The example has no account, so a transaction for it cannot be simulated. To show the build step honestly this builds and
  // simulates a real USDC repay of EXAMPLE_SIM_USDC on one of our own test positions (address in the server env, not in git).
  // The response carries no transaction, so nothing in it can be signed.
  'POST /api/example/build': async () => {
    const ob = process.env.EXAMPLE_SIM_OBLIGATION;
    if (!ob || !B58.test(ob)) return [200, { example: true, unavailable: true, label: EXAMPLE_LABEL }];
    const { c } = await tableAndScen();
    for (const ctx of Object.values(c)) {
      let o = null;
      try { o = await ctx.market.getObligationByAddress(ob); } catch { o = null; }
      if (!o) continue;
      const { tx, ...rest } = await buildAction(rpc, ctx, { owner: String(o.state.owner), obligationAddress: ob, action: 'repay', sym: 'USDC', units: EXAMPLE_SIM_USDC });
      const own = String(o.state.owner);
      const clean = (x) => String(x).split(ob).join('(our test position)').split(own).join('(our test wallet)');
      const sim = { ok: rest.simulation.ok, err: rest.simulation.err == null ? null : clean(JSON.stringify(rest.simulation.err)), unitsConsumed: rest.simulation.unitsConsumed };
      return [200, { bytes: rest.bytes, labels: rest.labels.map(clean), simulation: sim, example: true, label: EXAMPLE_LABEL, simUsdc: EXAMPLE_SIM_USDC }];
    }
    return [200, { example: true, unavailable: true, label: EXAMPLE_LABEL }];
  },
  'POST /api/build': async (req, url, body) => {
    const { owner, obligation, action, sym, usd } = body;
    if (!B58.test(owner || '') || !B58.test(obligation || '')) return [400, { error: 'bad address' }];
    if (!['repay', 'deposit'].includes(action)) return [400, { error: 'action must be repay or deposit' }];
    const amt = typeof usd === 'number' ? usd : NaN;
    if (!Number.isFinite(amt) || !(amt > 0) || amt > 10_000_000) return [400, { error: 'bad asset or amount' }];
    const { c, table } = await tableAndScen();
    const p = typeof sym === 'string' ? Object.values(c).map((x) => (Object.hasOwn(x.bySym, sym) ? x.bySym[sym] : null)).find(Boolean) : null;
    if (!p) return [400, { error: 'bad asset or amount' }];
    const ctx = Object.values(c).find((x) => Object.values(x.reserves).some((r) => r.address === p.address));
    if (!ctx) return [400, { error: 'bad asset or amount' }];
    const price = table[sym]?.oracle ?? p.oracle;
    const units = STABLES.has(sym) ? amt : amt / price;
    try {
      return [200, await buildAction(rpc, ctx, { owner, obligationAddress: obligation, action, sym, units })];
    } catch (e) {
      const m = String(e.message);
      if (/doesn't belong to this program|invalid|not a valid/i.test(m)) return [400, { error: 'not a Kamino obligation address' }];
      if (/obligation not found|not owned by this wallet|transaction too large|amount must be positive/.test(m)) return [400, { error: m }];
      throw e;
    }
  },
};

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const CSP = "default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'";

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const ip = req.headers['cf-connecting-ip'] || req.socket.remoteAddress;
  try {
    const key = `${req.method} ${url.pathname}`;
    if (routes[key]) {
      if (limited(ip, key.includes('check') || key.includes('build') ? 4 : 1)) return json(res, 429, { error: 'slow down' });
      let body = {};
      if (req.method === 'POST') { let s = ''; for await (const ch of req) { s += ch; if (s.length > 20_000) break; } try { body = JSON.parse(s || '{}'); } catch { return json(res, 400, { error: 'bad json' }); } }
      const [code, obj] = await routes[key](req, url, body);
      return json(res, code, obj);
    }
    if (req.method !== 'GET' || url.pathname.startsWith('/api/')) return json(res, 404, { error: 'not found' });
    let f = path.join(WEB, url.pathname === '/' ? 'index.html' : url.pathname);
    if (path.extname(url.pathname) && !(f.startsWith(WEB + path.sep) && fs.existsSync(f))) return json(res, 404, { error: 'not found' });
    if (!f.startsWith(WEB + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(WEB, 'index.html');
    const hdr = { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' };
    if (path.basename(f) === 'index.html') { // version stamps so no browser or CDN copy of the scripts outlives a deploy
      const v = Math.max(...['app.js', 'style.css', 'index.html'].map((n) => fs.statSync(path.join(WEB, n)).mtimeMs)).toString(36);
      res.writeHead(200, hdr); return res.end(fs.readFileSync(f, 'utf8').replace('/app.js"', `/app.js?v=${v}"`).replace('/style.css"', `/style.css?v=${v}"`));
    }
    res.writeHead(200, hdr);
    fs.createReadStream(f).pipe(res);
  } catch (e) { console.error(key(req), e.message); json(res, 500, { error: 'server error' }); }
}).listen(PORT, '127.0.0.1', () => { console.log('feriae on', PORT); tick(); });
function key(req) { return `${req.method} ${req.url.split('?')[0]}`; }
