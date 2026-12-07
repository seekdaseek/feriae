"""The pegwatch bad-row filter, in one place. Weekend rows are clean; open/premarket/overnight rows can hold
bad reference values (|dev_bps| up to 50M) and alpaca-cached stale references. Rule: keep a row only if
ref_source != 'alpaca-cached' and |dev_bps| <= DEVMAX (2000)."""
DEVMAX = 2000
KEEP_WHERE = "ref_source!='alpaca-cached' and abs(dev_bps)<=?"
def keep_rows(conn, cols="ts,symbol,onchain,ref,ref_source,session,dev_bps", order="symbol,ts"):
    return conn.execute(f"select {cols} from ticks where {KEEP_WHERE} order by {order}", (DEVMAX,)).fetchall()
