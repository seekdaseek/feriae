// Pure math: Monday-open outcome scenarios, liquidation test (Kamino formula), probability, repay/top-up solver.
// Kamino rule (klend): an obligation is liquidatable when
//   sum_i(deposit_value_i * liquidationThreshold_i)  <  sum_j(borrow_value_j * borrowFactor_j)

export const STABLES = new Set(['USDC', 'USDG', 'USDT', 'PYUSD', 'USDS', 'USD1']);

/** health = borrow limit / borrow-factor-adjusted debt. < 1 means liquidatable. Infinity when no debt. */
export function health(pos, f = {}) {
  let limit = 0, debt = 0;
  for (const d of pos.deposits) limit += d.valueUsd * (f[d.sym] ?? 1) * d.liqThr;
  for (const b of pos.borrows) debt += b.valueUsd * (f[b.sym] ?? 1) * b.bf;
  return debt > 0 ? limit / debt : Infinity;
}

/** A position can be given odds only if every non-stable asset it touches has a track record. */
export function modelStatus(pos, model) {
  const missing = new Set();
  for (const a of [...pos.deposits, ...pos.borrows]) {
    if (!Number.isFinite(a.valueUsd) || a.valueUsd < 0) { missing.add(`${a.sym} (bad value)`); continue; }
    if (STABLES.has(a.sym)) continue;
    if (!model.scale_bps[a.sym]) missing.add(a.sym);
  }
  return { modelled: missing.size === 0, missing: [...missing] };
}

/**
 * Price factors vs the current Kamino oracle price, one object per historical weekend.
 * W = live weekend DEX price, O = Kamino oracle price. wk = W/O - 1 (oracle ~ Friday close on a weekend).
 * Monday price = W * (1 + eps), eps = gamma*wk + scale*e_z (e_z = that weekend's residual for the symbol).
 */
export function scenarios(model, prices) {
  const out = [];
  for (const sc of model.scenarios) {
    const f = {};
    for (const [sym, p] of Object.entries(prices)) {
      const s = model.scale_bps[sym];
      if (!s) continue;
      const wk = p.dex / p.oracle - 1;
      const ez = sc.ez[sym] ?? sc.fill;
      const eps = model.gamma * wk + (s / 1e4) * ez;
      f[sym] = (p.dex / p.oracle) * (1 + eps);
    }
    out.push(f);
  }
  return out;
}

/**
 * Time-of-read calibration: the model was fitted four times, with the weekend DEX price read at
 * Sunday 23:55, Monday 04:00, 07:00 and 09:25 ET. Pick the fit whose read time is nearest to now
 * (measured in minutes before the Monday open) and return a model view that scenarios() can use.
 */
export function calibrated(model, nowMs, openMs) {
  const cals = model.calibrations;
  if (!cals?.length) return { ...model, calibration: { id: 'sun2355', label: 'calibrated for a Sunday 23:55 read', n_weekends: model.n_weekends } };
  const m = (openMs - nowMs) / 60000;
  const c = cals.reduce((a, b) => (Math.abs(b.mins_before_open - m) < Math.abs(a.mins_before_open - m) ? b : a));
  return { ...model, gamma: c.gamma, gamma_se: c.gamma_se, scenarios: c.scenarios,
    calibration: { id: c.id, label: `calibrated for a ${c.label} read (ET)`, n_weekends: c.n_weekends, gamma: c.gamma, median_miss_bps: c.median_miss_bps } };
}

export function liquidationOdds(pos, scen) {
  let hit = 0;
  const flags = scen.map((f) => { const l = health(pos, f) < 1; if (l) hit++; return l; });
  return { hit, n: scen.length, p: scen.length ? hit / scen.length : null, flags };
}

function scaled(pos, patch) {
  return {
    deposits: pos.deposits.map((d) => ({ ...d, valueUsd: d.valueUsd * (patch.dep?.[d.sym] ?? 1) })),
    borrows: pos.borrows.map((b) => ({ ...b, valueUsd: b.valueUsd * (patch.bor?.[b.sym] ?? 1) })),
  };
}

const survivalShare = (pos, scen) => 1 - liquidationOdds(pos, scen).hit / scen.length;

/**
 * Smallest repay (fraction of the largest debt) so that at least `target` of the scenarios survive.
 * Returns usd amount (at current oracle value) and the fraction. null if no debt / cannot reach.
 */
export function solveRepay(pos, scen, target = 0.9) {
  const debt = [...pos.borrows].sort((a, b) => b.valueUsd * b.bf - a.valueUsd * a.bf)[0];
  if (!debt || !scen.length) return null;
  const ok = (phi) => survivalShare(scaled(pos, { bor: { [debt.sym]: 1 - phi } }), scen) >= target - 1e-12;
  if (ok(0)) return { sym: debt.sym, fraction: 0, usd: 0 };
  // when several borrows share a symbol, they share the factor; fine for this solver
  if (!ok(1)) return null;
  let lo = 0, hi = 1;
  for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
  return { sym: debt.sym, fraction: hi, usd: hi * debt.valueUsd };
}

/** Smallest extra collateral (in the largest xStock deposit, as a share of the current amount) for the same target. */
export function solveTopUp(pos, scen, target = 0.9) {
  const dep = [...pos.deposits].filter((d) => !STABLES.has(d.sym)).sort((a, b) => b.valueUsd - a.valueUsd)[0]
    ?? [...pos.deposits].sort((a, b) => b.valueUsd - a.valueUsd)[0];
  if (!dep || !scen.length) return null;
  const ok = (k) => survivalShare(scaled(pos, { dep: { [dep.sym]: 1 + k } }), scen) >= target - 1e-12;
  if (ok(0)) return { sym: dep.sym, extraShare: 0, usd: 0 };
  let hi = 1;
  while (!ok(hi) && hi < 1024) hi *= 2;
  if (!ok(hi)) return null;
  let lo = 0;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
  return { sym: dep.sym, extraShare: hi, usd: hi * dep.valueUsd };
}

export function percentile(sorted, q) {
  if (!sorted.length) return null;
  return sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)];
}

/** Aggregate over many positions. One total per historical weekend scenario (joint across positions). */
export function aggregate(positions, scen, minDebtUsd = 10) {
  const scenDebt = new Array(scen.length).fill(0);
  const scenCount = new Array(scen.length).fill(0);
  let modelled = 0, debtModelled = 0, already = 0, alreadyDebt = 0;
  for (const p of positions) {
    const debtUsd = p.borrows.reduce((a, b) => a + b.valueUsd, 0);
    if (debtUsd < minDebtUsd) continue;
    modelled++; debtModelled += debtUsd;
    if (health(p) < 1) { already++; alreadyDebt += debtUsd; }
    liquidationOdds(p, scen).flags.forEach((l, i) => { if (l) { scenDebt[i] += debtUsd; scenCount[i]++; } });
  }
  const median = (a) => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
  return {
    modelled, debtModelled, already, alreadyDebt, n: scen.length, scenDebt, scenCount,
    medianDebt: median(scenDebt), worstDebt: scen.length ? Math.max(...scenDebt) : null,
    medianCount: median(scenCount), worstCount: scen.length ? Math.max(...scenCount) : null,
    weekendsWithCrossing: scenCount.filter((c) => c > 0).length,
  };
}

/** Realised check at actual prices (reconciliation). */
export function realised(positions, factors, minDebtUsd = 10) {
  let count = 0, debt = 0;
  for (const p of positions) {
    const d = p.borrows.reduce((a, b) => a + b.valueUsd, 0);
    if (d < minDebtUsd) continue;
    if (health(p, factors) < 1) { count++; debt += d; }
  }
  return { count, debt };
}
