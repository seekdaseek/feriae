import fs from 'node:fs';
import path from 'node:path';
import { loadMarket, allPositions, makeRpc, MARKETS } from './kamino.js';
import { dexPrices } from './prices.js';
import { scenarios, calibrated, aggregate, modelStatus, STABLES, realised, health, liquidationOdds, solveRepay, solveTopUp } from './model.js';
import { marketClosed, weekendKey, mondayOpenUtc } from './calendar.js';

export const model = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '..', 'data', 'model.json'), 'utf8'));
const round = (x, d = 2) => (x == null || !isFinite(x) ? null : Number(x.toFixed(d)));
export const ATTRIBUTION = 'Price data by CoinGecko';

/** Per-symbol price table: Kamino oracle vs live weekend DEX price (CoinGecko onchain). */
export async function priceTable(ctxs, opts = {}) {
  const reserves = Object.values(ctxs).flatMap((c) => Object.values(c.reserves)).filter((r) => !STABLES.has(r.sym) && /x$/.test(r.sym));
  const mints = [...new Set(reserves.map((r) => r.mint))];
  const dex = await dexPrices(mints, opts);
  const out = {};
  for (const r of reserves) {
    const d = dex.prices[r.mint];
    out[r.sym] = {
      sym: r.sym, mint: r.mint, oracle: r.oracle, dex: d?.usd ?? null, wkBps: d ? (d.usd / r.oracle - 1) * 1e4 : null,
      poolReserveUsd: d?.reserveUsd ?? null, tracked: !!model.scale_bps[r.sym], history: model.table[r.sym]?.n ?? 0,
      oraclePriceAgeSec: Math.max(0, Math.round(Date.now() / 1000 - r.priceTs)),
      band: r.band, outsideBand: r.band ? r.oracle < r.band[0] || r.oracle > r.band[1] : null,
    };
  }
  return { prices: out, attribution: ATTRIBUTION, at: dex.at };
}

/** priceMap for model.scenarios(): only symbols with history AND a live DEX price. */
export function modelPrices(table) {
  const m = {};
  for (const p of Object.values(table)) if (p.tracked && Number.isFinite(p.dex) && p.dex > 0 && p.dex / p.oracle > 0.5 && p.dex / p.oracle < 2) m[p.sym] = { dex: p.dex, oracle: p.oracle };
  return m;
}

export async function loadAll(rpc = makeRpc()) {
  const ctxs = {};
  for (const k of Object.keys(MARKETS)) ctxs[k] = await loadMarket(rpc, k);
  return ctxs;
}

export async function snapshot(rpc, ctxs, store, { persist = true } = {}) {
  const ts = Date.now();
  const { prices: table } = await priceTable(ctxs);
  const mp = modelPrices(table);
  const closedNow = marketClosed(ts), wkNow = weekendKey(ts);
  const cal = calibrated(model, ts, mondayOpenUtc(wkNow));
  const scen = scenarios(cal, mp);
  const modelled = [], unmodelled = {};
  let totalXDebt = 0, totalXPositions = 0;
  const oracleNow = {};
  for (const ctx of Object.values(ctxs)) {
    for (const r of Object.values(ctx.reserves)) oracleNow[r.sym] = r.oracle;
    for (const p of await allPositions(rpc, ctx)) {
      if (!p.borrows.length) continue;
      const debt = p.borrows.reduce((a, b) => a + b.valueUsd, 0);
      if (!p.deposits.some((d) => /x$/.test(d.sym) && !STABLES.has(d.sym))) continue; // coverage base: xStock-collateral debt
      totalXDebt += debt; totalXPositions++;
      const st = modelStatus(p, model);
      const noPrice = [...p.deposits, ...p.borrows].filter((a) => !STABLES.has(a.sym) && model.scale_bps[a.sym] && !mp[a.sym]).map((a) => a.sym);
      if (st.modelled && !noPrice.length) modelled.push(p);
      else for (const s of new Set([...st.missing, ...noPrice])) unmodelled[s] = (unmodelled[s] || 0) + debt;
    }
  }
  const agg = aggregate(modelled, scen);
  const demo = demoPosition(modelled);
  const closed = marketClosed(ts), wk = weekendKey(ts);
  const body = {
    calibration: cal.calibration,
    agg: { modelled: agg.modelled, debtModelled: agg.debtModelled, medianDebt: agg.medianDebt, worstDebt: agg.worstDebt, medianCount: agg.medianCount, worstCount: agg.worstCount, weekendsWithCrossing: agg.weekendsWithCrossing, n: agg.n, already: agg.already, alreadyDebt: agg.alreadyDebt, scenDebt: agg.scenDebt },
    coverage: { totalXDebt, totalXPositions, modelledDebt: agg.debtModelled, modelledPositions: agg.modelled, unmodelledDebtBySymbol: unmodelled },
    prices: Object.fromEntries(Object.values(table).map((p) => [p.sym, { oracle: p.oracle, dex: p.dex, wkBps: p.wkBps, reserveRefreshAgeSec: p.oraclePriceAgeSec, outsideBand: p.outsideBand, band: p.band }])),
  };
  if (persist && store) {
    store.addSnap({ ts, weekendKey: wk, closed, body });
    if (closed) store.putBlob(wk, ts, oracleNow, modelled.map((p) => ({ deposits: p.deposits.map(({ sym, valueUsd, liqThr }) => ({ sym, valueUsd, liqThr })), borrows: p.borrows.map(({ sym, valueUsd, bf }) => ({ sym, valueUsd, bf })) })));
  }
  return { ts, weekendKey: wk, closed, ...body, table, demo, totalWithDebt: totalXPositions };
}

/** Compare the last pre-open snapshot with what the Kamino oracle did after the open. */
export async function reconcile(rpc, ctxs, store, key) {
  const open = mondayOpenUtc(key);
  const blob = store.getBlob(key);
  const snap = store.lastSnapBefore(key, blob?.ts ?? open);
  if (!blob || !snap) return { ok: false, note: 'no pre-open snapshot stored' };
  const factors = {}, oracleAfter = {};
  for (const ctx of Object.values(ctxs)) for (const r of Object.values(ctx.reserves)) if (blob.oracle[r.sym] && !STABLES.has(r.sym)) { factors[r.sym] = r.oracle / blob.oracle[r.sym]; oracleAfter[r.sym] = r.oracle; }
  const real = realised(blob.positions, factors);
  const gam = snap.calibration?.gamma ?? model.gamma;
  const sun = store.lastSnapBefore(key, open - 570 * 60000);
  const agg = (x) => ({ medianDebt: x.agg.medianDebt, worstDebt: x.agg.worstDebt, medianCount: x.agg.medianCount, worstCount: x.agg.worstCount, weekendsWithCrossing: x.agg.weekendsWithCrossing, n: x.agg.n });
  const perSymbol = {};
  for (const [sym, p] of Object.entries(snap.prices)) {
    if (!oracleAfter[sym]) continue;
    const wk = p.dex && p.oracle ? p.dex / p.oracle - 1 : null;
    const predicted = p.dex ? p.dex * (1 + (model.scale_bps[sym] ? gam * wk : 0)) : null; // expected Monday price = W*(1+gamma*wk), gamma of the calibration used at that read
    perSymbol[sym] = { oracleBefore: p.oracle, weekendDex: p.dex, predictedMonday: model.scale_bps[sym] ? predicted : null, oracleAfter: oracleAfter[sym], tracked: !!model.scale_bps[sym] };
  }
  const readLabel = snap.calibration?.label || 'calibrated for a Sunday 23:55 read';
  const body = { snapTs: snap.ts, calibration: readLabel, predicted: agg(snap), predictedSundayNight: sun && sun.ts !== snap.ts ? { ts: sun.ts, ...agg(sun) } : undefined,
    actual: { debt: real.debt, count: real.count }, perSymbol, note: `Predictions from the last snapshot before the open (${Math.round((open - snap.ts) / 60000)} min before it, ${readLabel}). Kamino oracle read ${Math.round((Date.now() - open) / 60000)} min after the open (the oracle may lag the true open)` };
  store.putRecon(key, Date.now(), body);
  return { ok: true, body };
}

/** Anonymised typical borrower (median by debt among single-xStock-collateral, single-stable-debt positions >= $500), rounded. */
export function demoPosition(modelled) {
  const c = modelled.filter((p) => p.deposits.length === 1 && !STABLES.has(p.deposits[0].sym) && p.borrows.length === 1 && STABLES.has(p.borrows[0].sym) && p.borrows[0].valueUsd >= 500)
    .sort((a, b) => a.borrows[0].valueUsd - b.borrows[0].valueUsd);
  if (!c.length) return null;
  const m = c[Math.floor(c.length / 2)];
  const r2 = (x) => Number(x.toPrecision(2));
  return { deposits: [{ sym: m.deposits[0].sym, valueUsd: r2(m.deposits[0].valueUsd), liqThr: m.deposits[0].liqThr, units: r2(m.deposits[0].units) }], borrows: [{ sym: m.borrows[0].sym, valueUsd: r2(m.borrows[0].valueUsd), bf: m.borrows[0].bf, units: r2(m.borrows[0].units) }], sample: c.length };
}

export function describe(pos, table, scen, extra = {}) {
  const st = modelStatus(pos, model);
  const now = health(pos);
  const f = {};
  for (const a of [...pos.deposits, ...pos.borrows]) { const p = table[a.sym]; if (p?.dex) f[a.sym] = p.dex / p.oracle; }
  const atWeekend = health(pos, f);
  const untracked = [...pos.deposits, ...pos.borrows].filter((a) => !STABLES.has(a.sym) && !model.scale_bps[a.sym]).map((a) => ({ sym: a.sym, weekendPrice: table[a.sym]?.dex ?? null, note: 'no track record yet' }));
  const out = { healthOracle: round(now, 3), healthWeekend: round(atWeekend, 3), debtUsd: round(pos.borrows.reduce((a, b) => a + b.valueUsd, 0)), collateralUsd: round(pos.deposits.reduce((a, b) => a + b.valueUsd, 0)), modelled: st.modelled && scen.length > 0, untracked, ...extra };
  if (out.modelled && pos.borrows.length) {
    const o = liquidationOdds(pos, scen);
    out.odds = { p: round(o.p, 3), hit: o.hit, n: o.n, basis: `${o.hit} of ${o.n} historical weekends' outcomes would cross the liquidation threshold` };
    out.repay = solveRepay(pos, scen, 0.9); out.topUp = solveTopUp(pos, scen, 0.9);
    out.target = 'at least 90% of the historical outcomes stay above the liquidation threshold (health 1.0)';
  }
  return out;
}

