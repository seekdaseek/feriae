// Aggregate-only storage. Position blobs hold value arrays, never addresses, and are never served.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export function openStore(file = process.env.FERIAE_DB || path.join(import.meta.dirname, '..', 'data', 'feriae.db')) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
  CREATE TABLE IF NOT EXISTS snaps2 (ts INTEGER PRIMARY KEY, weekend_key TEXT, closed INTEGER, body TEXT);
  CREATE TABLE IF NOT EXISTS blobs (weekend_key TEXT PRIMARY KEY, ts INTEGER, oracle TEXT, positions TEXT);
  CREATE TABLE IF NOT EXISTS recon2 (weekend_key TEXT PRIMARY KEY, ts INTEGER, body TEXT);
  `);
  const parse = (r) => r && { ts: r.ts, weekendKey: r.weekend_key, closed: !!r.closed, ...JSON.parse(r.body) };
  return {
    db,
    addSnap(s) { db.prepare('INSERT OR REPLACE INTO snaps2 VALUES (?,?,?,?)').run(s.ts, s.weekendKey, s.closed ? 1 : 0, JSON.stringify(s.body)); },
    putBlob(weekendKey, ts, oracle, positions) { db.prepare('INSERT OR REPLACE INTO blobs VALUES (?,?,?,?)').run(weekendKey, ts, JSON.stringify(oracle), JSON.stringify(positions)); },
    getBlob(weekendKey) { const r = db.prepare('SELECT * FROM blobs WHERE weekend_key=?').get(weekendKey); return r && { ts: r.ts, oracle: JSON.parse(r.oracle), positions: JSON.parse(r.positions) }; },
    snaps(weekendKey) { return db.prepare('SELECT * FROM snaps2 WHERE weekend_key=? ORDER BY ts').all(weekendKey).map(parse); },
    lastSnap() { return parse(db.prepare('SELECT * FROM snaps2 ORDER BY ts DESC LIMIT 1').get()); },
    lastSnapBefore(weekendKey, ts) { return parse(db.prepare('SELECT * FROM snaps2 WHERE weekend_key=? AND ts<=? ORDER BY ts DESC LIMIT 1').get(weekendKey, ts)); },
    putRecon(key, ts, body) { db.prepare('INSERT OR REPLACE INTO recon2 VALUES (?,?,?)').run(key, ts, JSON.stringify(body)); },
    recons() { return db.prepare('SELECT * FROM recon2 ORDER BY ts DESC').all().map((r) => ({ weekendKey: r.weekend_key, ts: r.ts, ...JSON.parse(r.body) })); },
  };
}
