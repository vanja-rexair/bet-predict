import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../config.ts';
import type { Match } from './source.ts';

export const FB_DB_PATH = path.join(DATA_DIR, 'football.sqlite');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS matches(
  id TEXT PRIMARY KEY, lg TEXT, season INT, date TEXT, start TEXT, home TEXT, away TEXT, hg INT, ag INT, h1 INT, a1 INT,
  hs INT, as_ INT, hst INT, ast INT, hxg REAL, axg REAL, oh REAL, od REAL, oa REAL, oo REAL, ou REAL);
CREATE INDEX IF NOT EXISTS matches_lg_date ON matches(lg, date);
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);
`;

export type FbDb = DatabaseSync;

export function openFbDb(file = FB_DB_PATH): FbDb {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=30000;');
  db.exec(SCHEMA);
  return db;
}

export function getMeta(db: FbDb, k: string): string | null {
  return (db.prepare('SELECT v FROM meta WHERE k=?').get(k) as { v: string } | undefined)?.v ?? null;
}
export function setMeta(db: FbDb, k: string, v: string): void {
  db.prepare('INSERT INTO meta(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, v);
}

/**
 * Upisuje mečeve. Zakazan meč nikad ne briše već upisan rezultat, a kvote zakazanog
 * meča ostaju dok rezultat ne stigne sa zaključnim kvotama.
 */
export function saveMatches(db: FbDb, rows: Match[]): void {
  const ins = db.prepare(`INSERT INTO matches(id,lg,season,date,start,home,away,hg,ag,h1,a1,hs,as_,hst,ast,hxg,axg,oh,od,oa,oo,ou)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET season=excluded.season, start=excluded.start,
      hg=excluded.hg, ag=excluded.ag, h1=excluded.h1, a1=excluded.a1, hs=excluded.hs, as_=excluded.as_, hst=excluded.hst, ast=excluded.ast,
      hxg=excluded.hxg, axg=excluded.axg,
      oh=COALESCE(excluded.oh, matches.oh), od=COALESCE(excluded.od, matches.od), oa=COALESCE(excluded.oa, matches.oa),
      oo=COALESCE(excluded.oo, matches.oo), ou=COALESCE(excluded.ou, matches.ou)
    WHERE matches.hg IS NULL OR excluded.hg IS NOT NULL`);
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const m of rows) {
      ins.run(m.id, m.lg, m.season, m.date, m.start, m.home, m.away, m.hg, m.ag, m.h1, m.a1, m.hs, m.as, m.hst, m.ast, m.hxg, m.axg, m.oh, m.od, m.oa, m.oo, m.ou);
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export function loadMatches(db: FbDb): Match[] {
  return (db.prepare('SELECT * FROM matches ORDER BY start, id').all() as any[]).map((r) => ({
    id: r.id, lg: r.lg, season: r.season, date: r.date, start: r.start, home: r.home, away: r.away, hg: r.hg, ag: r.ag, h1: r.h1, a1: r.a1,
    hs: r.hs, as: r.as_, hst: r.hst, ast: r.ast, hxg: r.hxg, axg: r.axg, oh: r.oh, od: r.od, oa: r.oa, oo: r.oo, ou: r.ou,
  }));
}
