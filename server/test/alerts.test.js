import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../lib/store.js';
import { createAlerts, formatAlert, dueKinds, telegram, PRIVACY, short } from '../lib/alerts.js';

const OB = '7xQzAbCdEfGhJkLmNpQrStUvWxYz123456789kPm3';
const dRisk = { healthOracle: 1.31, healthWeekend: 1.22, odds: { hit: 3, n: 20, p: 0.15 }, repay: { sym: 'USDC', usd: 1234.4 }, topUp: { sym: 'TSLAx', usd: 2400 } };
const dSafe = { ...dRisk, odds: { hit: 0, n: 20, p: 0 }, repay: { sym: 'USDC', usd: 0 }, topUp: { sym: 'TSLAx', usd: 0 } };
const cal = { id: 'mon0700', label: 'calibrated for a Monday 07:00 read (ET)' };

function mk(now, loadPos) {
  const store = openStore(':memory:'), sent = [];
  const tg = { send: async (chat, text) => { sent.push({ chat, text }); return { ok: true, status: 200 }; } };
  const a = createAlerts({ store, tg, context: async () => ({ c: {}, table: {}, scen: [], calibration: cal }), loadPos: loadPos ?? (async (c, addr) => (addr === OB ? { market: 'xstocks', pos: {} } : null)), describe: () => dRisk, now: () => now.t });
  return { store, sent, a, now };
}
const FRI = Date.UTC(2026, 11, 11, 21, 5), MON = Date.UTC(2026, 11, 14, 12, 0);

test('alert text: amounts only above 0 odds unless always; never the full address', () => {
  const r = formatAlert('monday', dRisk, cal, OB, 'risk');
  assert.match(r, /3 of 20 past weekends/); assert.match(r, /repay about \$1,234/); assert.match(r, /add about \$2,400 of TSLAx/); assert.match(r, /calibrated for a Monday 07:00 read/);
  assert.ok(!r.includes(OB)); assert.ok(r.includes(short(OB)));
  const s = formatAlert('monday', dSafe, cal, OB, 'risk');
  assert.match(s, /0 of 20/); assert.ok(!/repay about/.test(s)); assert.match(s, /Nothing to do/);
  assert.match(formatAlert('monday', dSafe, cal, OB, 'always'), /Nothing to add/);
  assert.match(r, /Price data by CoinGecko/);
});

test('an address that is not a live obligation is rejected and nothing is stored', async () => {
  const { a, store, sent } = mk({ t: FRI });
  await a.onMessage(5, '11111111111111111111111111111111');
  assert.equal(store.subs().length, 0); assert.match(sent[0].text, /not a live Kamino obligation/);
});

test('subscribe stores only chat id, address, mode and the sent markers; /stop deletes the row', async () => {
  const { a, store, sent } = mk({ t: FRI });
  await a.onMessage(5, OB);
  assert.deepEqual(Object.keys(store.getSub(5)).sort(), ['chat_id', 'fri_key', 'mode', 'mon_key', 'obligation']);
  assert.match(sent.at(-1).text, /Subscribed/);
  assert.equal(store.getSub(5).fri_key, '2026-12-12'); // the confirmation read counts as this weekend's Friday alert
  await a.onMessage(5, '/privacy'); assert.match(sent.at(-1).text, /chat id.*obligation address/s);
  await a.onMessage(5, '/stop'); assert.equal(store.getSub(5), undefined); assert.equal(store.subs().length, 0);
});

test('/status answers on demand; /always changes the mode', async () => {
  const { a, store, sent } = mk({ t: FRI });
  await a.onMessage(7, OB); await a.onMessage(7, '/always'); assert.equal(store.getSub(7).mode, 'always');
  await a.onMessage(7, '/status'); assert.match(sent.at(-1).text, /Right now/);
});

test('scheduler: Friday after the close and Monday 07:00 ET, once each per weekend', async () => {
  const now = { t: Date.UTC(2026, 11, 11, 19, 0) };
  const { a, store, sent } = mk(now);
  store.putSub(9, OB, 'risk');
  assert.equal(await a.runDue(), 0);                       // Friday 19:00 UTC: market still open
  now.t = FRI; assert.equal(await a.runDue(), 1); assert.equal(await a.runDue(), 0); // once
  now.t = Date.UTC(2026, 11, 14, 11, 0); assert.equal(await a.runDue(), 0);           // Monday 06:00 ET: not yet
  now.t = MON; assert.equal(await a.runDue(), 1); assert.equal(await a.runDue(), 0);
  assert.deepEqual(sent.map((x) => x.text.split('\n')[0].includes('Friday') ? 'fri' : 'mon'), ['fri', 'mon']);
  now.t = Date.UTC(2026, 11, 18, 21, 5); assert.equal(await a.runDue(), 1);           // next weekend sends again
});

test('dueKinds', () => {
  assert.deepEqual(dueKinds(MON).kinds, ['friday', 'monday']);
  assert.deepEqual(dueKinds(Date.UTC(2026, 11, 14, 15, 0)).kinds, []); // after the open
});

test('transport errors never carry the bot token', async () => {
  const token = '123456:SECRETSECRETSECRET';
  const tg = telegram(token, async (url) => { throw Object.assign(new Error('fetch failed ' + url), { name: 'TypeError' }); });
  const r = await tg.send(1, 'x');
  assert.equal(r.ok, false); assert.ok(!JSON.stringify(r).includes('SECRET'));
});

test('privacy text names what is stored', () => { for (const w of ['chat id', 'obligation address', 'alert mode', '/stop']) assert.ok(PRIVACY.includes(w), w); });

test('hostile: the alert list is capped at 500 and existing subscribers can still change settings', async () => {
  const { a, store, sent } = mk({ t: FRI });
  for (let i = 0; i < 500; i++) store.putSub(1000 + i, OB, 'risk', null, null);
  await a.onMessage(9999, OB);
  assert.match(sent.at(-1).text, /list is full/);
  assert.equal(store.getSub(9999), undefined);
  await a.onMessage(1000, '/always');
  assert.match(sent.at(-1).text, /Every alert/);
});
