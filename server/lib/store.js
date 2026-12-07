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
  CREATE TABLE IF NOT EXISTS subs (chat_id INTEGER PRIMARY KEY, obligation TEXT NOT NULL, mode TEXT NOT NULL DEFAULT 'risk', fri_key TEXT, mon_key TEXT);
  CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT);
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
    getSub(chat) { return db.prepare('SELECT chat_id, obligation, mode, fri_key, mon_key FROM subs WHERE chat_id=?').get(chat); },
    putSub(chat, obligation, mode, friKey = null, monKey = null) { db.prepare('INSERT OR REPLACE INTO subs VALUES (?,?,?,?,?)').run(chat, obligation, mode, friKey, monKey); },
    setMode(chat, mode) { db.prepare('UPDATE subs SET mode=? WHERE chat_id=?').run(mode, chat); },
    markSent(chat, col, key) { if (col !== 'fri_key' && col !== 'mon_key') throw new Error('bad column'); db.prepare(`UPDATE subs SET ${col}=? WHERE chat_id=?`).run(key, chat); },
    delSub(chat) { return db.prepare('DELETE FROM subs WHERE chat_id=?').run(chat).changes; },
    subs() { return db.prepare('SELECT chat_id, obligation, mode, fri_key, mon_key FROM subs').all(); },
    kvGet(k) { return db.prepare('SELECT v FROM kv WHERE k=?').get(k)?.v ?? null; },
    kvSet(k, v) { db.prepare('INSERT OR REPLACE INTO kv VALUES (?,?)').run(k, String(v)); },
    recons() { return db.prepare('SELECT * FROM recon2 ORDER BY ts DESC').all().map((r) => ({ weekendKey: r.weekend_key, ts: r.ts, ...JSON.parse(r.body) })); },
  };
}
