const $ = (s, el = document) => el.querySelector(s);
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const usd = (x) => (x == null ? 'n/a' : '$' + Number(x).toLocaleString('en-US', { maximumFractionDigits: x < 100 ? 2 : 0 }));
const bps = (x) => (x == null ? 'n/a' : (x > 0 ? '+' : '') + Math.round(x) + ' bps');
const ATTR = '<span class="muted">Price data by <a href="https://www.coingecko.com" target="_blank" rel="noopener">CoinGecko</a></span>';
const api = async (p, opt) => { const r = await fetch(p, opt); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'request failed'); return j; };

// ---------- tabs
for (const b of document.querySelectorAll('#tabs button')) b.onclick = () => show(b.dataset.tab);
function show(t) {
  document.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x.dataset.tab === t));
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x.id === t));
  if (t === 'weekend') loadWeekend(); if (t === 'record') loadRecord();
  history.replaceState(null, '', '#' + t);
}

// ---------- modal (no native alert)
function modal(html, go) {
  $('#modal-body').innerHTML = html; $('#modal').hidden = false;
  const g = $('#modal-go'); g.hidden = !go; g.onclick = go || null; g.disabled = false;
}
$('#modal-close').onclick = () => { $('#modal').hidden = true; };
$('#modal').onclick = (e) => { if (e.target.id === 'modal') $('#modal').hidden = true; };

// ---------- wallet standard (no dependency)
const wallets = [];
const reg = (...ws) => { for (const w of ws) if (!wallets.includes(w)) wallets.push(w); return () => {}; };
window.addEventListener('wallet-standard:register-wallet', (e) => { try { e.detail({ register: reg }); } catch {} });
try { window.dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: Object.freeze({ register: reg }) })); } catch {}
let connected = null; // {wallet, account}
const solWallets = () => wallets.filter((w) => w.features['standard:connect'] && (w.features['solana:signAndSendTransaction'] || w.features['solana:signTransaction']) && w.chains?.some((c) => c.startsWith('solana:')));
$('#connect').onclick = async () => {
  const ws = solWallets();
  if (!ws.length) return modal('<h3>No Solana wallet found</h3><p class="muted">Open this page in a wallet browser (Phantom, Solflare, Backpack, Seed Vault) or paste an address to check without connecting.</p>');
  const pick = async (w) => {
    try {
      const { accounts } = await w.features['standard:connect'].connect();
      const account = accounts.find((a) => a.chains?.some((c) => c.startsWith('solana:'))) || accounts[0];
      connected = { wallet: w, account }; setAddr(account.address); $('#who').textContent = w.name + ' connected'; $('#modal').hidden = true; runCheck(account.address);
    } catch (e) { modal('<h3>Wallet did not connect</h3><p class="muted">' + esc(e.message || 'cancelled') + '</p>'); }
  };
  if (ws.length === 1) return pick(ws[0]);
  modal('<h3>Choose a wallet</h3>' + ws.map((w, i) => `<div class="row"><button class="ghost pickw" data-i="${i}">${esc(w.name)}</button></div>`).join(''));
  document.querySelectorAll('.pickw').forEach((b) => (b.onclick = () => pick(ws[+b.dataset.i])));
};

// ---------- Check
// The address is shown as first 4 + ... + last 4 once it is pasted or checked; the full address only goes in the request.
const mask = (a) => a.slice(0, 4) + '…' + a.slice(-4);
const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
let realAddr = null;
const setAddr = (a) => { realAddr = a; $('#address').value = mask(a); };
$('#address').addEventListener('paste', (e) => { const t = (e.clipboardData?.getData('text') || '').trim(); if (B58.test(t)) { e.preventDefault(); setAddr(t); } });
$('#address').addEventListener('input', () => { if (realAddr && $('#address').value !== mask(realAddr)) realAddr = null; });
$('#addr').onsubmit = (e) => { e.preventDefault(); const v = $('#address').value.trim(); runCheck(realAddr && v === mask(realAddr) ? realAddr : v); };
$('#demo').onclick = async () => {
  $('#positions').innerHTML = '<p class="muted">Loading…</p>';
  try { const d = await api('/api/demo', { method: 'POST', body: '{}' }); window.__cal = d.calibration; $('#prices').innerHTML = ''; $('#positions').innerHTML = `<p class="muted">A typical borrower from the public sample (${d.sample} positions, rounded, no wallet behind it). Read only.</p>` + posCard({ ...d, market: 'xstocks' }, true); }
  catch (e) { $('#positions').innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
};
$('#example').onclick = async () => {
  $('#positions').innerHTML = '<p class="muted">Loading…</p>'; $('#prices').innerHTML = '';
  try {
    const d = await api('/api/example', { method: 'POST', body: '{}' });
    window.__cal = d.calibration; window.__positions = [d]; window.__addr = null; window.__example = true;
    $('#positions').innerHTML = '<p class="warn"><b>Example, not a real account.</b> A made-up position, shaped like a real Dec 5 position with the debt raised until health is about 1.005, to show what feriae does when the odds are high. Read only.</p>' + posCard(d, false, 0, true);
    document.querySelectorAll('.build').forEach((b) => (b.onclick = () => buildExample(b.dataset.action, b.dataset.sym, +b.dataset.usd)));
  } catch (e) { $('#positions').innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
};
async function buildExample(action, sym, usdAmt) {
  modal('<p class="muted">Building and simulating…</p>');
  try {
    const t = await api('/api/example/build', { method: 'POST', body: '{}' });
    const head = `<h3>${action === 'repay' ? 'Repay' : 'Deposit'} ${usd(usdAmt)} of ${esc(sym)}</h3><p class="warn"><b>Example, not a real account.</b> Nothing here can be signed.</p>`;
    if (t.unavailable) return modal(head + '<p class="muted">The simulation for the example is not set up on this server. For a real position this window builds the Kamino transaction and simulates it on mainnet.</p>');
    const s = t.simulation;
    modal(head + `<p class="muted">The example has no wallet, so its own transaction cannot be simulated. To show the same step for real, feriae built a Kamino USDC repay of $${t.simUsdc} on one of our own test positions and simulated it on mainnet:</p>
      <ul>${t.labels.map((l) => `<li><code>${esc(l.replace(/\[[^\]]*\]/g, ''))}</code></li>`).join('')}</ul>
      <p class="${s.ok ? 'ok' : 'bad'}">Simulation: ${s.ok ? 'succeeds' : 'fails: ' + esc(s.err)}${s.unitsConsumed ? ` (${s.unitsConsumed.toLocaleString()} compute units)` : ''}</p>
      <p class="muted">${t.bytes} bytes. For your own position this window is the same, with your amount, and you can sign it in your wallet. We never hold keys or funds.</p>`);
  } catch (e) { modal(`<h3>Could not build</h3><p class="bad">${esc(e.message)}</p>`); }
}
async function runCheck(addr) {
  $('#positions').innerHTML = '<p class="muted">Reading Kamino…</p>'; $('#prices').innerHTML = '';
  try {
    const d = await api('/api/check?address=' + encodeURIComponent(addr));
    window.__cal = d.calibration;
    $('#prices').innerHTML = priceStrip(d.prices, d.marketClosed);
    window.__positions = d.positions; window.__addr = addr; window.__example = false; if (B58.test(addr)) setAddr(addr);
    $('#positions').innerHTML = (B58.test(addr) ? `<p class="muted">Wallet ${esc(mask(addr))}</p>` : '') + (d.positions.length ? d.positions.map((p, i) => posCard(p, false, i)).join('') : '<div class="card">No Kamino xStocks borrowing found for this wallet.</div>');
    document.querySelectorAll('.build').forEach((b) => (b.onclick = () => build(+b.dataset.i, b.dataset.action, b.dataset.sym, +b.dataset.usd)));
  } catch (e) { $('#positions').innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
}
function priceStrip(prices, closed) {
  return `<div class="card"><div class="row" style="margin:0 0 6px"><b>${closed ? 'Weekend price vs Kamino oracle' : 'Market is open: DEX price vs Kamino oracle'}</b> ${ATTR}</div><div class="scroll"><table><tr><th>xStock</th><th>Kamino oracle</th><th>DEX now</th><th>Move</th><th>Record</th></tr>${prices.map((p) => `<tr><td>${esc(p.sym)}</td><td>${usd(p.oracle)}</td><td>${usd(p.weekendDex)}</td><td class="${Math.abs(p.weekendMoveBps) >= 100 ? 'warn' : ''}">${bps(p.weekendMoveBps)}</td><td>${p.tracked ? 'yes' : '<span class="muted">no track record yet</span>'}</td></tr>`).join('')}</table></div></div>`;
}
const hcls = (h) => (h == null ? '' : h < 1 ? 'bad' : h < 1.15 ? 'warn' : 'ok');
function posCard(p, demo, i, example) {
  const o = p.odds;
  const odds = o ? `<div class="odds ${o.p > 0.1 ? 'bad' : o.p > 0 ? 'warn' : 'ok'}">${o.hit} of ${o.n} past weekends' outcomes would have liquidated this position</div><div class="muted">Sample size: ${o.n} weekends. At the live weekend price, replaying how Monday's open differed from the weekend price.${window.__cal ? ` <b>Odds ${esc(window.__cal.label)}.</b>` : ''}</div>`
    : p.modelled === false ? `<div class="odds warn">No probability: ${p.untracked.map((u) => esc(u.sym)).join(', ') || 'asset'} has no track record yet</div>${p.untracked.map((u) => `<div class="muted">${esc(u.sym)} weekend price: ${usd(u.weekendPrice)}. No track record yet.</div>`).join('')}` : '';
  const acts = (!demo && o && p.repay && p.topUp && (p.repay.usd > 0 || p.topUp.usd > 0))
    ? `<div class="muted" style="margin-top:8px">${esc(p.target)}</div><div class="act">
      <button class="primary build" data-i="${i}" data-action="repay" data-sym="${esc(p.repay.sym)}" data-usd="${p.repay.usd.toFixed(2)}">Repay ${usd(p.repay.usd)} ${esc(p.repay.sym)}</button>
      <button class="ghost build" data-i="${i}" data-action="deposit" data-sym="${esc(p.topUp.sym)}" data-usd="${p.topUp.usd.toFixed(2)}">Add ${usd(p.topUp.usd)} of ${esc(p.topUp.sym)}</button></div>`
    : (o ? '<div class="ok" style="margin-top:8px">No repay or top-up needed to reach 90% survival.</div>' : '');
  return `<div class="card"><div class="row" style="margin:0"><b>${esc(p.market === 'sentora' ? 'Sentora xStocks market' : 'xStocks market')}</b>${demo ? '<span class="pill">typical borrower</span>' : ''}${example ? '<span class="pill warn">Example, not a real account</span>' : ''}</div>
  <div class="grid" style="margin-top:8px">
    <div class="stat"><b>${usd(p.collateralUsd)}</b><span>Collateral: ${(p.deposits || []).map((d) => esc(d.sym)).join(', ')}</span></div>
    <div class="stat"><b>${usd(p.debtUsd)}</b><span>Debt: ${(p.borrows || []).map((d) => esc(d.sym)).join(', ')}</span></div></div>
  <div class="h" style="margin:10px 0"><div>Health now (oracle)<br><b class="${hcls(p.healthOracle)}">${p.healthOracle ?? 'n/a'}</b></div><div>Health at weekend price<br><b class="${hcls(p.healthWeekend)}">${p.healthWeekend ?? 'n/a'}</b></div><div class="muted">Liquidation below 1.0</div></div>
  ${odds}${acts}</div>`;
}

// ---------- Act: build, show, sign
async function build(i, action, sym, usdAmt) {
  const p = window.__positions[i];
  modal('<p class="muted">Building and simulating…</p>');
  try {
    const t = await api('/api/build', { method: 'POST', body: JSON.stringify({ owner: window.__addr, obligation: p.obligation, action, sym, usd: usdAmt }) });
    const s = t.simulation;
    const can = connected && connected.account.address === window.__addr;
    const html = `<h3>${action === 'repay' ? 'Repay' : 'Deposit'} ${usd(usdAmt)} of ${esc(sym)}</h3>
      <p>Kamino instructions in this transaction:</p><ul>${t.labels.map((l) => `<li><code>${esc(l.replace(/\[[^\]]*\]/g, ''))}</code></li>`).join('')}</ul>
      <p class="${s.ok ? 'ok' : 'bad'}">Simulation: ${s.ok ? 'succeeds' : 'fails: ' + esc(s.err)}${s.unitsConsumed ? ` (${s.unitsConsumed.toLocaleString()} compute units)` : ''}</p>
      <p class="muted">${t.bytes} bytes. We simulated it above before asking you to sign; nothing is signed or sent until you approve it in your wallet. We never hold keys or funds.${can ? '' : ' Connect the same wallet to sign.'}</p>`;
    modal(html, s.ok && can ? () => sign(t) : null);
  } catch (e) { modal(`<h3>Could not build</h3><p class="bad">${esc(e.message)}</p>`); }
}
const b58 = (u8) => { const A = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'; let n = 0n; for (const b of u8) n = (n << 8n) | BigInt(b); let s = ''; while (n > 0n) { s = A[Number(n % 58n)] + s; n /= 58n; } for (const b of u8) { if (b) break; s = '1' + s; } return s; };
async function sign(t) {
  const g = $('#modal-go'); g.disabled = true;
  try {
    const bytes = Uint8Array.from(atob(t.tx), (c) => c.charCodeAt(0));
    const f = connected.wallet.features;
    if (!f['solana:signAndSendTransaction']) throw new Error('this wallet cannot send; open feriae in Phantom, Solflare or Backpack');
    const [{ signature }] = await f['solana:signAndSendTransaction'].signAndSendTransaction({ account: connected.account, chain: 'solana:mainnet', transaction: bytes });
    const sig = b58(signature);
    modal(`<h3>Sent</h3><p class="ok">Transaction submitted.</p><pre>${esc(sig)}</pre><p><a href="https://solscan.io/tx/${esc(sig)}" target="_blank" rel="noopener">View on Solscan</a></p>`);
  } catch (e) { modal(`<h3>Not sent</h3><p class="muted">${esc(e.message || 'cancelled in wallet')}</p>`); }
}

// ---------- This weekend
const fmtT = (s) => new Date(s).toUTCString().slice(5, 22) + ' UTC';
async function loadWeekend() {
  const el = $('#wk'); el.innerHTML = '<p class="muted">Loading…</p>';
  try {
    const d = await api('/api/weekend'), a = d.aggregate, c = d.coverage;
    const spark = (() => { const s = d.series; if (s.length < 2) return '<p class="muted">The chart fills in as snapshots arrive (every 15 minutes, Fri 20:00 to Mon 14:30 UTC).</p>'; const mx = Math.max(...s.map((x) => x.worstDebt), 1), W = 600, H = 60; const pts = (k) => s.map((x, i) => `${(i / (s.length - 1)) * W},${H - (x[k] / mx) * (H - 4) - 2}`).join(' '); return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline fill="none" stroke="#ffb454" stroke-width="2" points="${pts('worstDebt')}"/><polyline fill="none" stroke="#7cc4ff" stroke-width="2" points="${pts('medianDebt')}"/></svg><div class="muted">Orange: worst weekend. Blue: typical weekend. Debt that would cross liquidation, per snapshot.</div>`; })();
    el.innerHTML = `
    <div class="card"><b>${d.closed ? 'The stock market is closed' : 'The stock market is open'}</b> <span class="muted">Monday open: ${fmtT(d.mondayOpenUtc)}</span>
      <p class="muted">At today's DEX prices, what would Kamino's xStock borrowers face if Monday's open differed from the weekend price the way it did in ${a.n} past weekends? Aggregates only; no wallet is listed.</p>
      <div class="grid">
        <div class="stat"><b>${usd(a.typicalWeekend.debtUsd)}</b><span>Debt crossing liquidation, ${esc(a.typicalWeekend.label)}</span></div>
        <div class="stat"><b>${usd(a.worstWeekend.debtUsd)}</b><span>${esc(a.worstWeekend.label)} (${a.worstWeekend.positions} positions)</span></div>
        <div class="stat"><b>${a.weekendsWithCrossing.count} of ${a.weekendsWithCrossing.of}</b><span>weekends with at least one position crossing</span></div>
        <div class="stat"><b>${a.alreadyBelow1}</b><span>positions already below 1.0 at the oracle price</span></div></div>
      <p class="muted fine"><b>${a.calibration ? 'Odds ' + esc(a.calibration.label) + '.' : ''}</b> ${esc(a.definition)}</p>${spark}</div>
    <div class="card"><b>Coverage</b>
      <p>Modelled: <b>${usd(c.modelledDebtUsd)}</b> of <b>${usd(c.totalXStockCollateralDebtUsd)}</b> debt backed by xStocks (${Math.round((c.modelledShare ?? 0) * 100)}%, ${c.modelledPositions} of ${c.totalPositions} positions).</p>
      ${c.notModelled.length ? `<p>Not modelled: ${c.notModelled.map((n) => `<b>${esc(n.sym)}</b> ${usd(n.debtUsd)} (${esc(n.reason)})`).join(', ')}.</p>` : ''}</div>
    <div class="card"><div class="row" style="margin:0 0 6px"><b>Prices</b> ${ATTR}</div><div class="scroll"><table><tr><th>xStock</th><th>Kamino oracle</th><th>DEX now</th><th>Move</th><th>Weekends of history</th><th>Reserve last refreshed</th><th>Oracle price band</th></tr>
      ${d.prices.map((p) => `<tr><td>${esc(p.sym)}</td><td>${usd(p.oracle)}</td><td>${usd(p.weekendDex)}</td><td>${bps(p.weekendMoveBps)}</td><td>${p.weekendsOfHistory || '<span class="muted">none</span>'}</td><td>${Math.round(p.reserveRefreshAgeSec / 60)} min ago</td><td class="${p.oracleOutsideBand ? 'bad' : ''}">${p.priceBand ? p.priceBand.join(' to ') : 'n/a'}${p.oracleOutsideBand ? ' (oracle outside)' : ''}</td></tr>`).join('')}</table></div>
      <p class="muted fine">${esc(d.notes.reserveRefresh)} ${esc(d.notes.priceBand)}</p></div>
    <div class="card"><b>Monday reconciliation</b>${d.reconciliations.length ? d.reconciliations.map(recoBlock).join('') : '<p class="muted">Appears after the Monday open: what we expected against what the Kamino oracle did.</p>'}</div>`;
  } catch (e) { el.innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
}
function recoBlock(r) {
  const p = r.predicted, a = r.actual;
  return `<p><b>Weekend of ${esc(r.weekendKey)}</b>: predicted typical ${usd(p.medianDebt)}, worst ${usd(p.worstDebt)}, ${p.weekendsWithCrossing} of ${p.n} weekends with a crossing. Actual at the open: ${usd(a.debt)} (${a.count} positions). <span class="muted">${esc(r.note)}</span></p>${r.predictedSundayNight ? `<p class="muted fine">From the Sunday-night read: typical ${usd(r.predictedSundayNight.medianDebt)}, worst ${usd(r.predictedSundayNight.worstDebt)}, ${r.predictedSundayNight.weekendsWithCrossing} of ${r.predictedSundayNight.n} weekends with a crossing.</p>` : ''}
  <div class="scroll"><table><tr><th>xStock</th><th>Oracle before</th><th>Weekend DEX</th><th>Expected Monday</th><th>Oracle after</th></tr>${Object.entries(r.perSymbol).map(([s, x]) => `<tr><td>${esc(s)}</td><td>${usd(x.oracleBefore)}</td><td>${usd(x.weekendDex)}</td><td>${x.tracked ? usd(x.predictedMonday) : '<span class="muted">no track record yet</span>'}</td><td>${usd(x.oracleAfter)}</td></tr>`).join('')}</table></div>`;
}

// ---------- Track record
function rootCause(m, t) {
  const r = m.root_cause; if (!r) return '';
  const h = r.stale_hypothesis, tm = Object.fromEntries(r.timing.map((x) => [x.slot, x.gap0]));
  const p = (x) => Math.round(x * 100);
  return `Why not 92%? Binance Research reports a median 92% capture for bStocks on Binance over seven weekends. Over all ${m.n_weekends} weekends and every symbol here (${m.all_cases.n} cases) our median capture is ${p(m.all_cases.median_capture)}% (pooled ${p(m.all_cases.pooled_capture)}%); the ${p(t.capture)}% above is only the ${t.n} cases where Monday opened 4% or more away. We tested stale DEX prices first: ${h.active.n} weekends with an actively trading Sunday-night price capture a median ${p(h.active.median)}% (pooled ${p(h.active.pooled)}%) and ${h.stale.n} with a stale one ${p(h.stale.median)}% (pooled ${p(h.stale.pooled)}%), so staleness does not explain it. Removing each token's Friday premium or discount changes the median by about 2 points. What explains most of it is timing: much of Monday's move arrives after Sunday night, in Monday premarket. The same DEX price read later captures more: median ${tm['Sun 23:55 (current)'].median}% and pooled ${tm['Sun 23:55 (current)'].pooled}% at Sunday 23:55 ET, ${tm['Mon 04:00'].median}% and ${tm['Mon 04:00'].pooled}% at Monday 04:00, ${tm['Mon 07:00'].median}% and ${tm['Mon 07:00'].pooled}% at 07:00, ${tm['Mon 09:25'].median}% and ${tm['Mon 09:25'].pooled}% at 09:25 ET, five minutes before the open (Monday slots exclude the holiday weekend). At 09:25 the pooled figure is close to Binance's 92%; the median stays lower at ${tm['Mon 09:25'].median}%, and we cannot say whether that last difference is venue, sample or method. Our odds use the Sunday-night price, the one a borrower can still act on. `;
}
function captureChart(m) {
  const want = ['Sun 23:55 (current)', 'Mon 04:00', 'Mon 07:00', 'Mon 09:25'], rows = want.map((w) => (m.capture_by_time || []).find((x) => x.slot === w)).filter(Boolean);
  if (rows.length < 4) return '';
  const lab = ['Sun 23:55', 'Mon 04:00', 'Mon 07:00', 'Mon 09:25'], W = 320, H = 150, bw = 44, gap = 28, x0 = 24, base = 120, sc = 100 / 100;
  const y = (v) => base - v * sc;
  const bars = rows.map((r, i) => { const v = r.gap0.pooled, x = x0 + i * (bw + gap); return `<rect x="${x}" y="${y(v)}" width="${bw}" height="${v * sc}" fill="#7cc4ff"/><text x="${x + bw / 2}" y="${y(v) - 4}" text-anchor="middle" font-size="11" fill="currentColor">${v}%</text><text x="${x + bw / 2}" y="${base + 14}" text-anchor="middle" font-size="10" fill="currentColor">${lab[i]}</text>`; }).join('');
  const bin = y(92);
  const nM = rows[1].gap0.n, nS = rows[0].gap0.n;
  return `<div class="card"><b>How much of Monday's move the DEX price had already shown, by time of read</b>
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:420px" role="img" aria-label="Share of the Monday gap captured by the DEX price, by time of read (ET)">${bars}<line x1="${x0 - 6}" x2="${W - 6}" y1="${bin}" y2="${bin}" stroke="#ffb454" stroke-dasharray="4 3"/><text x="${x0}" y="${bin - 3}" text-anchor="start" font-size="10" fill="#ffb454">Binance Research: 92% (median)</text></svg>
    <p class="muted fine">Pooled share of the Monday-open gap (Friday close to Monday open) that the Solana DEX price had covered when read at each clock time (ET), n = ${nM} cases for the Monday reads (${nS} for Sunday 23:55; holiday weekends are left out of the Monday reads), ${m.n_weekends} weekends in all. Odds are calibrated for the read time nearest to when you look. Caveat: Binance's 92% is a median for bStocks on Binance over seven weekends, a different venue, sample and statistic; our median at 09:25 is ${rows[3].gap0.median}%. ${ATTR}</p></div>`;
}
async function loadRecord() {
  const el = $('#rec'); el.innerHTML = '<p class="muted">Loading…</p>';
  try {
    const m = await api('/api/model'), t = m.tail400;
    const lesson = (() => { const g = (s) => m.worst.find((w) => w.weekend === '2026-12-05' && w.sym === s); const T = g('TSLAx'), N = g('NVDAx'); if (!T || !N) return ''; const pc = (b) => (b / 100).toFixed(1).replace('-', '−') + '%', mv = (b) => (b >= 0 ? '+' : '−') + (Math.abs(b) / 100).toFixed(1) + '%';
      return `<div class="card"><b>What the Dec 5–6 weekend showed</b><p>The weekend price was flat for TSLAx (${mv(T.wk)}) and NVDAx (${mv(N.wk)}). On Monday TSLAx opened ${pc(T.stale)} and NVDAx ${pc(N.stale)} from Friday's close. Monday's news arrives after the weekend, and the weekend price cannot see it.</p><p class="muted">That is why feriae shows the spread of ${m.n_weekends} real weekends, not a forecast: a quiet weekend does not mean a quiet Monday.</p></div>`; })();
    el.innerHTML = `
    ${lesson}
    <div class="card"><b>How well the weekend price predicted Monday</b>
      <p>Monday opens 4% or more from Friday's close: the weekend price pointed the right way ${t.dir_hit} of ${t.n} times, but covered only ${Math.round(t.capture * 100)}% of the gap.</p>
      <p class="muted">The percentage is the weekend move (Friday close to Sunday-night DEX price) divided by the Monday gap (Friday close to Monday open), pooled over those ${t.n} cases (${Math.round(t.capture * 100)}%). So a borrower who watches the weekend price sees the direction, but not the size, of what Monday does.</p>
      </div>
    ${captureChart(m)}
    <div class="card"><b>By symbol</b><div class="scroll"><table><tr><th>xStock</th><th>Weekends</th><th>Median Friday-close gap</th><th>Median miss of weekend price</th><th>Captured</th><th>Direction right</th><th>Bad weekends</th></tr>
      ${Object.entries(m.table).map(([s, r]) => `<tr><td>${esc(s)}</td><td>${r.n}</td><td>${Math.round(r.med_stale)} bps</td><td>${Math.round(r.med_resid)} bps</td><td>${Math.round(r.pooled_capture * 100)}%</td><td>${r.dir_hit}/${r.dir_n}</td><td>${r.bad}/${r.big_n}</td></tr>`).join('')}</table></div>
      <p class="muted fine">Gap = Monday open vs Friday close. Miss = Monday open vs the Sunday-night DEX price. Bad weekend = gap of 50 bps or more where the weekend price pointed the wrong way or captured under half. HOODx has no record yet.</p></div>
    <div class="card"><b>By weekend</b><div class="scroll"><table><tr><th>Weekend</th><th>Monday open</th><th>Median gap</th><th>Median miss</th></tr>
      ${m.weekend_rows.map((w) => `<tr><td>${esc(w.weekend)}</td><td>${esc(w.monday)}</td><td>${Math.round(w.med_stale)} bps</td><td>${Math.round(w.med_resid)} bps</td></tr>`).join('')}</table></div></div>
    <div class="card"><b>The weekends that went wrong</b><div class="scroll"><table><tr><th>xStock</th><th>Weekend</th><th>Weekend showed</th><th>Monday gap</th></tr>
      ${m.worst.map((w) => `<tr><td>${esc(w.sym)}</td><td>${esc(w.weekend)}</td><td>${bps(w.wk)}</td><td>${bps(w.stale)}</td></tr>`).join('')}</table></div></div>
    <p class="muted fine">${esc(m.note)} ${rootCause(m, t)} Method: ${esc(m.method)}. Across the same ${t.n} cases the median of the per-case capture ratios is ${Math.round(t.median_capture * 100)}% (the median, not the pooled figure above). Continuation estimate: Monday moves a further ${Math.round(m.gamma * 100)}% (±${Math.round(m.gamma_se * 100)}%) of the weekend move. ${ATTR}</p>`;
  } catch (e) { el.innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
}
show((location.hash || '#check').slice(1) in { check: 1, weekend: 1, record: 1 } ? location.hash.slice(1) || 'check' : 'check');

