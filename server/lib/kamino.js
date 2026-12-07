import { KaminoMarket, KaminoObligation, getCurrentLedgerInstant } from '@kamino-finance/klend-sdk';
import { createSolanaRpc, address } from '@solana/kit';

export const MARKETS = {
  xstocks: '5wJeMrUYECGq41fxRESKALVcHnNX26TAWy4W98yULsua',
  sentora: '8BNUWRSibVasaAmhYpBCFpGgMisGKfVAf9ho3Cmf6vjr',
};
export const makeRpc = (url = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com') => createSolanaRpc(url);

const num = (x) => Number(String(x));

export async function loadMarket(rpc, key) {
  const market = await KaminoMarket.load(rpc, address(MARKETS[key] ?? key), 400);
  const reserves = {};
  for (const r of market.reserves.values()) {
    const c = r.state.config, ti = c.tokenInfo, h = ti.heuristic;
    const sym = r.getTokenSymbol();
    const exp = 10 ** num(h.exp);
    reserves[String(r.address)] = {
      address: String(r.address), sym, mint: String(r.getLiquidityMint()), decimals: r.getMintDecimals?.() ?? 8,
      liqThr: c.liquidationThresholdPct / 100, ltv: c.loanToValuePct / 100, bf: num(c.borrowFactorPct) / 100,
      bonusMin: c.minLiquidationBonusBps / 1e4, bonusMax: c.maxLiquidationBonusBps / 1e4,
      oracle: num(r.getOracleMarketPrice()),
      priceTs: num(r.state.liquidity.marketPriceLastUpdatedTs),
      band: num(h.upper) ? [num(h.lower) / exp, num(h.upper) / exp] : null,
      maxAgeSec: num(ti.maxAgePriceSeconds), twapAgeSec: num(ti.maxAgeTwapSeconds), twapDivBps: num(ti.maxTwapDivergenceBps),
    };
  }
  return { market, reserves, bySym: Object.fromEntries(Object.values(reserves).map((r) => [r.sym, r])) };
}

/** Plain position from a KaminoObligation (no addresses kept unless keepAddress). */
export function toPosition(ob, reserves, { keepAddress = false } = {}) {
  const dep = ob.getDeposits().map((d) => {
    const r = reserves[String(d.reserveAddress)];
    return { sym: r.sym, reserve: r.address, mint: r.mint, valueUsd: num(d.marketValueRefreshed), units: num(d.amount) / num(d.mintFactor), liqThr: r.liqThr };
  });
  const bor = ob.getBorrows().map((b) => {
    const r = reserves[String(b.reserveAddress)];
    return { sym: r.sym, reserve: r.address, mint: r.mint, valueUsd: num(b.marketValueRefreshed), units: num(b.amount) / num(b.mintFactor), bf: r.bf };
  });
  const s = ob.refreshedStats;
  const pos = { deposits: dep, borrows: bor, sdk: { limit: num(s.borrowLiquidationLimit), debtBf: num(s.userTotalBorrowBorrowFactorAdjusted), debt: num(s.userTotalBorrow), dep: num(s.userTotalDeposit) } };
  if (keepAddress) pos.obligation = String(ob.obligationAddress);
  return pos;
}

export async function allPositions(rpc, ctx) {
  const li = await getCurrentLedgerInstant(rpc);
  const obs = await ctx.market.getAllObligationsForMarket(li);
  return obs.map((o) => toPosition(o, ctx.reserves)).filter((p) => p.deposits.length || p.borrows.length);
}

export async function userPositions(rpc, ctx, owner) {
  const li = await getCurrentLedgerInstant(rpc);
  const obs = await ctx.market.getAllUserObligations(address(owner), li);
  return obs.map((o) => ({ ob: o, pos: toPosition(o, ctx.reserves, { keepAddress: true }) })).filter((x) => x.pos.deposits.length || x.pos.borrows.length);
}

/** Read one obligation by its own address, checked against the chain: null unless it is a live obligation of one of the loaded markets. */
export async function obligationPosition(rpc, ctxs, obligationAddress) {
  const li = await getCurrentLedgerInstant(rpc);
  for (const [market, ctx] of Object.entries(ctxs)) {
    let ob = null;
    try { ob = await KaminoObligation.load(ctx.market, address(obligationAddress), li); } catch { ob = null; }
    if (ob && String(ob.obligationAddress) === obligationAddress) {
      const pos = toPosition(ob, ctx.reserves, { keepAddress: true });
      if (pos.deposits.length || pos.borrows.length) return { market, pos };
    }
  }
  return null;
}
