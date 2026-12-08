import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { health, scenarios, liquidationOdds, solveRepay, solveTopUp, aggregate, modelStatus, realised } from '../lib/model.js';
import { dexPrices } from '../lib/prices.js';
const model = JSON.parse(fs.readFileSync(new URL('../data/model.json', import.meta.url)));
const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/obligations.json', import.meta.url))).positions;

test('health math equals Kamino SDK limit/debt on every recorded obligation', () => {
  assert.ok(fx.length >= 30);
  for (const p of fx) {
    const limit = p.deposits.reduce((a, d) => a + d.valueUsd * d.liqThr, 0);
    const debt = p.borrows.reduce((a, b) => a + b.valueUsd * b.bf, 0);
    assert.ok(Math.abs(limit - p.sdk.limit) <= 1e-9 * Math.max(1, p.sdk.limit), 'limit');
    assert.ok(Math.abs(debt - p.sdk.debtBf) <= 1e-9 * Math.max(1, p.sdk.debtBf), 'bf-adjusted debt');
    assert.ok(Math.abs(health(p) - p.sdk.limit / p.sdk.debtBf) < 1e-9);
  }
});

const pos = { deposits: [{ sym: 'TSLAx', valueUsd: 1000, liqThr: 0.65 }], borrows: [{ sym: 'USDC', valueUsd: 500, bf: 1 }] };

test('liquidation threshold is exact: 650/500 = 1.3, a 23.1% drop crosses 1.0', () => {
  assert.equal(health(pos), 1.3);
  assert.ok(health(pos, { TSLAx: 0.77 }) > 1);
  assert.ok(health(pos, { TSLAx: 0.76 }) < 1);
});

test('weekend-price projection: Monday = W*(1+eps), eps = gamma*wk + scale*e', () => {
  const m = { gamma: 0.25, scale_bps: { TSLAx: 100 }, scenarios: [{ ez: { TSLAx: 2 }, fill: 0 }, { ez: {}, fill: -1 }] };
  const s = scenarios(m, { TSLAx: { dex: 98, oracle: 100 } });
  const wk = -0.02; const e1 = 0.25 * wk + 0.01 * 2; const e2 = 0.25 * wk + 0.01 * -1;
  assert.ok(Math.abs(s[0].TSLAx - 0.98 * (1 + e1)) < 1e-12);
  assert.ok(Math.abs(s[1].TSLAx - 0.98 * (1 + e2)) < 1e-12, 'missing symbol uses the weekend median fill');
});

test('weekend move continues: a -6% weekend has higher odds than a flat one', () => {
  const p = { deposits: [{ sym: 'TSLAx', valueUsd: 1000, liqThr: 0.65 }], borrows: [{ sym: 'USDC', valueUsd: 600, bf: 1 }] };
  const flat = liquidationOdds(p, scenarios(model, { TSLAx: { dex: 100, oracle: 100 } })).p;
  const down = liquidationOdds(p, scenarios(model, { TSLAx: { dex: 94, oracle: 100 } })).p;
  assert.ok(down > flat, `${down} > ${flat}`);
});

test('repay solver: after repaying the solved amount, >= 90% of scenarios survive, and less does not', () => {
  const scen = scenarios(model, { TSLAx: { dex: 94, oracle: 100 } });
  const p = { deposits: [{ sym: 'TSLAx', valueUsd: 1000, liqThr: 0.65 }], borrows: [{ sym: 'USDC', valueUsd: 640, bf: 1 }] };
  const r = solveRepay(p, scen, 0.9);
  assert.ok(r && r.usd > 0);
  const after = (u) => ({ ...p, borrows: [{ ...p.borrows[0], valueUsd: 640 - u }] });
  assert.ok(1 - liquidationOdds(after(r.usd + 0.01), scen).p >= 0.9);
  assert.ok(1 - liquidationOdds(after(r.usd * 0.97), scen).p < 0.9);
});

test('top-up solver reaches the same target', () => {
  const scen = scenarios(model, { TSLAx: { dex: 94, oracle: 100 } });
  const p = { deposits: [{ sym: 'TSLAx', valueUsd: 1000, liqThr: 0.65 }], borrows: [{ sym: 'USDC', valueUsd: 640, bf: 1 }] };
  const t = solveTopUp(p, scen, 0.9);
  assert.ok(t && t.usd > 0);
  const grown = { ...p, deposits: [{ ...p.deposits[0], valueUsd: 1000 * (1 + t.extraShare + 1e-6) }] };
  assert.ok(1 - liquidationOdds(grown, scen).p >= 0.9);
});

test('a symbol with no history gets no probability (HOODx)', () => {
  const p = { deposits: [{ sym: 'HOODx', valueUsd: 1000, liqThr: 0.4 }], borrows: [{ sym: 'USDC', valueUsd: 300, bf: 1 }] };
  const s = modelStatus(p, model);
  assert.equal(s.modelled, false); assert.deepEqual(s.missing, ['HOODx']);
});

test('aggregate: median <= worst, crossings counted per weekend; realised uses actual factors', () => {
  const scen = scenarios(model, { TSLAx: { dex: 94, oracle: 100 } });
  const ps = [640, 600, 450, 300].map((d) => ({ deposits: [{ sym: 'TSLAx', valueUsd: 1000, liqThr: 0.65 }], borrows: [{ sym: 'USDC', valueUsd: d, bf: 1 }] }));
  const a = aggregate(ps, scen);
  assert.ok(a.medianDebt <= a.worstDebt);
  assert.equal(a.scenDebt.length, scen.length);
  assert.equal(a.weekendsWithCrossing, a.scenCount.filter((c) => c > 0).length);
  const r = realised(ps, { TSLAx: 0.7 });
  assert.equal(r.count, 2); assert.equal(r.debt, 640 + 600);
});

test('every price payload carries the CoinGecko attribution', async () => {
  const fake = async () => ({ ok: true, json: async () => ({ data: { attributes: { token_prices: { MINT: '100' }, total_reserve_in_usd: { MINT: '5' }, h24_volume_usd: { MINT: '1' } } } }) });
  const r = await dexPrices(['MINT'], { key: 'k', ttlMs: 0, fetchFn: fake });
  assert.equal(r.attribution, 'Price data by CoinGecko');
  assert.equal(r.prices.MINT.usd, 100);
});

test('public aggregate payload contains no wallet-length base58 strings', () => {
  const scen = scenarios(model, { TSLAx: { dex: 94, oracle: 100 } });
  const a = aggregate(fx, scen);
  const s = JSON.stringify({ a, fx });
  assert.equal(/[1-9A-HJ-NP-Za-km-z]{32,44}/.test(s.replace(/"(reserve|mint)":"[^"]+"/g, '')), false);
});

test('solvers return zero when the position already survives', () => {
  const scen = scenarios(model, { TSLAx: { dex: 94, oracle: 100 } });
  const safe = { deposits: [{ sym: 'TSLAx', valueUsd: 1000, liqThr: 0.65 }], borrows: [{ sym: 'USDC', valueUsd: 300, bf: 1 }] };
  assert.equal(solveRepay(safe, scen).usd, 0); assert.equal(solveTopUp(safe, scen).usd, 0);
});

import { calibrated as _cal } from '../lib/model.js';
test('time-of-read calibration picks the fit nearest to the read time', () => {
  const mk = (id, mins, g) => ({ id, label: id, mins_before_open: mins, gamma: g, gamma_se: 0.1, n_weekends: 19, scenarios: [] });
  const model = { gamma: 9, scenarios: [], n_weekends: 20, calibrations: [mk('sun', 575, 0.2), mk('m4', 330, 0.3), mk('m7', 150, 0.4), mk('m925', 5, 0.5)] };
  const open = Date.UTC(2026, 11, 7, 14, 30);
  const at = (minsBefore) => _cal(model, open - minsBefore * 60000, open).calibration.id;
  assert.equal(at(3000), 'sun');   // Friday night
  assert.equal(at(575), 'sun');
  assert.equal(at(400), 'm4');
  assert.equal(at(200), 'm7');
  assert.equal(at(60), 'm925');
  assert.equal(at(-30), 'm925');   // after the open
  assert.equal(_cal(model, open - 150 * 60000, open).gamma, 0.4);
});

test('hostile inputs: non-finite position values are not modelled (no silent 0% odds)', () => {
  const bad = { deposits: [{ sym: 'TSLAx', valueUsd: NaN, liqThr: 0.65 }], borrows: [{ sym: 'USDC', valueUsd: 500, bf: 1 }] };
  assert.equal(modelStatus(bad, model).modelled, false);
  const neg = { deposits: [{ sym: 'TSLAx', valueUsd: 1000, liqThr: 0.65 }], borrows: [{ sym: 'USDC', valueUsd: -500, bf: 1 }] };
  assert.equal(modelStatus(neg, model).modelled, false);
});

test('hostile inputs: garbage DEX prices (0, NaN, negative, 10x the oracle) never reach the scenarios', async () => {
  const { modelPrices } = await import('../lib/live.js');
  const mk = (dex) => ({ TSLAx: { sym: 'TSLAx', tracked: true, dex, oracle: 100 } });
  for (const d of [0, NaN, -5, 1000, 10, null]) assert.deepEqual(modelPrices(mk(d)), {}, String(d));
  assert.deepEqual(Object.keys(modelPrices(mk(94))), ['TSLAx']);
});

test('example position: hypothetical, health about 1.005, and it needs a non-zero repay and top-up for 90% at every time of read', async () => {
  const { EXAMPLE_POSITION, EXAMPLE_LABEL } = await import('../lib/example.js');
  const { calibrated } = await import('../lib/model.js');
  assert.equal(EXAMPLE_LABEL, 'Example, not a real account');
  const h = health(EXAMPLE_POSITION);
  assert.ok(h > 1.003 && h < 1.008, `health ${h}`);
  assert.equal(modelStatus(EXAMPLE_POSITION, model).modelled, true);
  const open = Date.UTC(2026, 11, 14, 14, 30); // a Monday open
  for (const minsBefore of [575, 330, 150, 5]) {
    const view = calibrated(model, open - minsBefore * 60000, open);
    const scen = scenarios(view, { CRCLx: { dex: 46, oracle: 46 } }); // flat weekend, as the example endpoint uses
    const o = liquidationOdds(EXAMPLE_POSITION, scen);
    assert.ok(o.hit / o.n > 0.1, `${view.calibration.id}: odds above one in ten, got ${o.hit}/${o.n}`);
    const r = solveRepay(EXAMPLE_POSITION, scen), t = solveTopUp(EXAMPLE_POSITION, scen);
    assert.ok(r.usd > 0 && r.usd < 1990, `${view.calibration.id} repay ${r.usd}`);
    assert.ok(t.usd > 0, `${view.calibration.id} top-up ${t.usd}`);
    const after = { ...EXAMPLE_POSITION, borrows: [{ ...EXAMPLE_POSITION.borrows[0], valueUsd: 1990 - r.usd }] };
    const o2 = liquidationOdds(after, scen);
    assert.ok(o2.hit / o2.n <= 0.1 + 1e-9, `${view.calibration.id} after repay ${o2.hit}/${o2.n}`);
  }
});
