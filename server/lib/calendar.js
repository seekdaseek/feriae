// The reference market (NYSE) is closed Fri 16:00 ET -> Mon 09:30 ET, plus listed holidays. All in America/New_York.
export const US_HOLIDAYS_2026 = ['2026-12-25', '2027-01-01', '2027-01-18'];
const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export function ny(ts) {
  const p = Object.fromEntries(f.formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return { dow: p.weekday, date: `${p.year}-${p.month}-${p.day}`, mins: Number(p.hour) * 60 + Number(p.minute) };
}
export function marketClosed(ts = Date.now()) {
  const t = ny(ts);
  if (t.dow === 'Sat' || t.dow === 'Sun') return true;
  if (US_HOLIDAYS_2026.includes(t.date)) return true;
  if (t.dow === 'Fri' && t.mins >= 16 * 60) return true;
  if (t.dow === 'Mon' && t.mins < 9 * 60 + 30) return true;
  return false;
}
/** key of the weekend a timestamp belongs to: the Saturday date (Fri evening and Mon morning map to it). */
export function weekendKey(ts = Date.now()) {
  const t = ny(ts);
  const back = { Fri: -1, Sat: 0, Sun: 1, Mon: 2, Tue: 3, Wed: 4, Thu: 5 }[t.dow];
  const [y, m, dd] = t.date.split('-').map(Number);
  const sat = new Date(Date.UTC(y, m - 1, dd - back));
  return sat.toISOString().slice(0, 10);
}
/** Monday-open instant (UTC ms) for a weekend key (EST 09:30 = 14:30 UTC; EDT 13:30 UTC). */
export function mondayOpenUtc(key) {
  const [y, m, d] = key.split('-').map(Number);
  for (const off of [4, 5]) { // try EDT then EST, keep the one that lands on 09:30 NY
    const ts = Date.UTC(y, m - 1, d + 2, 9 + off, 30);
    const t = ny(ts); if (t.mins === 9 * 60 + 30) return ts;
  }
  return Date.UTC(y, m - 1, d + 2, 14, 30);
}
