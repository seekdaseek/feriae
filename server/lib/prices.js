// CoinGecko onchain (GeckoTerminal-based) token price for Solana mints. Price data by CoinGecko.
const BASE = 'https://pro-api.coingecko.com/api/v3';
const cache = new Map();
export async function dexPrices(mints, { key = process.env.COINGECKO_API_KEY, ttlMs = 60_000, fetchFn = fetch } = {}) {
  const ck = mints.join(',');
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.t < ttlMs) return hit.v;
  const url = `${BASE}/onchain/simple/networks/solana/token_price/${mints.join(',')}?include_total_reserve_in_usd=true&include_24hr_vol=true`;
  const r = await fetchFn(url, { headers: { 'x-cg-pro-api-key': key, accept: 'application/json' } });
  if (!r.ok) throw new Error(`coingecko ${r.status}`);
  const j = await r.json();
  const a = j.data?.attributes ?? {};
  const out = {};
  for (const m of mints) {
    const p = a.token_prices?.[m] ?? a.token_prices?.[m.toLowerCase()];
    if (p != null && Number.isFinite(Number(p)) && Number(p) > 0) out[m] = { usd: Number(p), reserveUsd: Number(a.total_reserve_in_usd?.[m] ?? NaN), vol24h: Number(a.h24_volume_usd?.[m] ?? NaN) };
  }
  const v = { at: Date.now(), prices: out, attribution: 'Price data by CoinGecko' };
  cache.set(ck, v);
  return v;
}
