import { LEAGUES } from './leagues.ts';
import { currentSeasonEnd, fetchExtra, fetchFixtures, fetchMainSeason, type Match } from './source.ts';
import type { FbBest } from './types.ts';
import { getMeta, loadMatches, saveMatches, setMeta, type FbDb } from './store.ts';

/** Prva sezona u bazi (2021/22): dve sezone za zagrevanje, ostalo za proveru. */
export const FIRST_SEASON = 2022;
const HOUR = 3_600_000;

/**
 * Preuzima podatke. Stare sezone samo jednom, tekuću najviše svaka 3 sata (sajt se osvežava
 * par puta dnevno), a raspored svaki put jer kvote i vremena početka mogu da se promene.
 * Vraća najbolje kvote iz rasporeda; one se ne čuvaju u bazi.
 */
export async function ingest(db: FbDb, log = console.log): Promise<FbBest[]> {
  const cur = currentSeasonEnd();
  const now = Date.now();
  const fresh = now - Number(getMeta(db, 'results_at') ?? 0) < 3 * HOUR;
  let n = 0;
  for (const l of LEAGUES) {
    if (l.kind === 'main') {
      for (let s = FIRST_SEASON; s <= cur; s++) {
        const key = `got:${l.code}:${s}`;
        if (s < cur && getMeta(db, key)) continue;
        if (s === cur && fresh) continue;
        const rows = await fetchMainSeason(l, s).catch((e) => { log(`${l.code} ${s}: ${(e as Error).message}`); return undefined; });
        if (rows === undefined) continue;
        if (rows) { saveMatches(db, rows); n += rows.length; }
        if (s < cur) setMeta(db, key, '1');
      }
    } else if (!fresh) {
      const rows = await fetchExtra(l, FIRST_SEASON - 1).catch((e) => { log(`${l.code}: ${(e as Error).message}`); return [] as Match[]; });
      saveMatches(db, rows);
      n += rows.length;
    }
  }
  if (!fresh) setMeta(db, 'results_at', String(now));
  const { matches: fx, best } = await fetchFixtures().catch((e) => { log(`raspored: ${(e as Error).message}`); return { matches: [] as Match[], best: [] as FbBest[] }; });
  // Raspored ne zna sezonu dodatnih liga (neke igraju po kalendarskoj godini): uzima se poslednja poznata.
  const last = new Map<string, number>();
  for (const m of loadMatches(db)) if (m.hg !== null) last.set(m.lg, Math.max(last.get(m.lg) ?? 0, m.season));
  saveMatches(db, fx.map((m) => ({ ...m, season: last.get(m.lg) ?? m.season })));
  log(`Fudbal: ${n} rezultata, ${fx.length} zakazanih mečeva`);
  return best;
}
