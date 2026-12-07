// Builds an UNSIGNED Kamino repay / deposit transaction with the official SDK and simulates it. Never signs, never holds keys.
import { KaminoAction, getCurrentLedgerInstant, noopSigner } from '@kamino-finance/klend-sdk';
import {
  address, pipe, createTransactionMessage, setTransactionMessageFeePayerSigner, appendTransactionMessageInstructions,
  setTransactionMessageLifetimeUsingBlockhash, compileTransaction, getBase64EncodedWireTransaction,
  compressTransactionMessageUsingAddressLookupTables, fetchAddressesForLookupTables,
} from '@solana/kit';
import BN from 'bn.js';

export async function buildAction(rpc, ctx, { owner, obligationAddress, action, sym, units }) {
  const r = ctx.bySym[sym];
  if (!r) throw new Error('unknown asset');
  if (!['repay', 'deposit'].includes(action)) throw new Error('action must be repay or deposit');
  if (!(units > 0)) throw new Error('amount must be positive');
  const signer = noopSigner(address(owner));
  const ob = await ctx.market.getObligationByAddress(address(obligationAddress));
  if (!ob) throw new Error('obligation not found');
  if (String(ob.state.owner) !== owner) throw new Error('obligation is not owned by this wallet');
  const li = await getCurrentLedgerInstant(rpc);
  const amount = new BN(Math.floor(units * 10 ** r.decimals).toString());
  const props = { kaminoMarket: ctx.market, amount, reserveAddress: address(r.address), owner: signer, obligation: ob, useV2Ixs: true, scopeRefreshConfig: undefined, currentLedgerInstant: li, includeAtaIxs: true, extraComputeBudget: 0 };
  const act = action === 'repay' ? await KaminoAction.buildRepayTxns(props) : await KaminoAction.buildDepositTxns(props);
  const ixs = [...act.computeBudgetIxs, ...act.setupIxs, ...act.lendingIxs, ...(act.postLendingIxs ?? []), ...act.cleanupIxs];
  const { value: bh } = await rpc.getLatestBlockhash({ commitment: 'confirmed' }).send();
  let msg = pipe(createTransactionMessage({ version: 0 }), (m) => setTransactionMessageFeePayerSigner(signer, m),
    (m) => appendTransactionMessageInstructions(ixs, m), (m) => setTransactionMessageLifetimeUsingBlockhash(bh, m));
  let wire = getBase64EncodedWireTransaction(compileTransaction(msg));
  if (Buffer.from(wire, 'base64').length > 1232 && act.luts?.length) {
    const tables = await fetchAddressesForLookupTables(act.luts, rpc);
    msg = compressTransactionMessageUsingAddressLookupTables(msg, tables);
    wire = getBase64EncodedWireTransaction(compileTransaction(msg));
  }
  const size = Buffer.from(wire, 'base64').length;
  if (size > 1232) throw new Error(`transaction too large (${size} bytes)`);
  const sim = await rpc.simulateTransaction(wire, { encoding: 'base64', sigVerify: false, replaceRecentBlockhash: true, commitment: 'confirmed' }).send();
  const v = sim.value;
  return {
    tx: wire, bytes: size, labels: [...act.computeBudgetIxsLabels, ...act.setupIxsLabels, ...act.lendingIxsLabels, ...act.cleanupIxsLabels],
    simulation: { ok: v.err == null, err: v.err ? JSON.stringify(v.err, (k, x) => (typeof x === 'bigint' ? String(x) : x)) : null, unitsConsumed: v.unitsConsumed != null ? Number(v.unitsConsumed) : null, logs: (v.logs ?? []).slice(-8) },
    summary: { action, asset: sym, units, reserve: r.address },
  };
}
