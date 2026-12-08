// A fixed, hypothetical position for the "Example position" button. Not a real account.
// Shape of the real Dec 5 CRCLx position (liquidation threshold 0.40), with the debt raised until health is about 1.005 (a 1.02 version survives the 09:25 read in the replay, so it would need nothing).
export const EXAMPLE_POSITION = {
  deposits: [{ sym: 'CRCLx', valueUsd: 5000, liqThr: 0.4 }],
  borrows: [{ sym: 'USDC', valueUsd: 1990, bf: 1 }],
};
export const EXAMPLE_LABEL = 'Example, not a real account';
// the build window for the example simulates this small real repay on one of our own test positions
export const EXAMPLE_SIM_USDC = 0.5;
