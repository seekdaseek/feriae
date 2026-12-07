"""Filter test with a known bad row: python3 test_filter.py"""
import sqlite3, unittest
from pegfilter import keep_rows
class T(unittest.TestCase):
    def test_known_bad_rows_are_dropped(self):
        c = sqlite3.connect(':memory:')
        c.execute("create table ticks(ts int,symbol text,onchain real,ref real,ref_source text,session text,dev_bps real)")
        rows = [
            (1, 'TSLAx', 410.0, 410.5, 'alpaca', 'weekend', -12.0),                 # clean
            (2, 'TSLAx', 410.0, 0.0082, 'alpaca', 'open', 49_999_000.0),            # known bad: reference ~0, |dev| 50M bps
            (3, 'TSLAx', 410.0, 300.0, 'alpaca-cached', 'premarket', 3000.0),        # stale cached reference
            (4, 'TSLAx', 410.0, 411.0, 'alpaca-cached', 'weekend', -24.0),           # cached even though small dev
            (5, 'TSLAx', 410.0, 402.0, 'alpaca', 'open', 2001.0),                    # just over the limit
            (6, 'TSLAx', 410.0, 402.0, 'alpaca', 'open', 2000.0),                    # exactly at the limit stays
        ]
        c.executemany("insert into ticks values(?,?,?,?,?,?,?)", rows)
        kept = [r[0] for r in keep_rows(c)]
        self.assertEqual(kept, [1, 6])
        self.assertNotIn(2, kept)
if __name__ == '__main__': unittest.main()
