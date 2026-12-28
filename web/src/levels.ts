import type { LevelStat, Stats } from '../../engine/src/types.ts';
import { t } from './i18n/index.ts';

/** Nivoi sigurnosti, isti kao na karticama. */
export const LEVELS = [
  { key: 'low', lo: 0.5, hi: 0.6 },
  { key: 'mid', lo: 0.6, hi: 0.7 },
  { key: 'sure', lo: 0.7, hi: 0.8 },
  { key: 'top', lo: 0.8, hi: 1.01 },
] as const;
export type LevelKey = (typeof LEVELS)[number]['key'];
export const levelRange = (k: LevelKey): string => ({ low: '50–60%', mid: '60–70%', sure: '70–80%', top: t('80% and over', '80% i više') })[k];
export type LevelRow = (typeof LEVELS)[number] & LevelStat;

const empty = (): LevelStat => ({ n: 0, hit: 0, bets: 0, betHit: 0, oddsSum: 0, wonOdds: 0 });

/** Zbir po nivou iz pojedinačnih mečeva (sigurnost, pogodak, kvota na izbor). */
export function levelRows(list: { c: number; hit: boolean; odds?: number | null }[]): LevelRow[] {
  return LEVELS.map((l) => {
    const s = empty();
    for (const r of list) {
      if (r.c < l.lo || r.c >= l.hi) continue;
      s.n++;
      if (r.hit) s.hit++;
      if (!r.odds) continue;
      s.bets++; s.oddsSum += r.odds;
      if (r.hit) { s.betHit++; s.wonOdds += r.odds; }
    }
    return { ...l, ...s };
  });
}

/** Od 2018/19: iz gotovih nivoa ako postoje, inače samo pogoci iz užih grupa (bez kvota). */
export function statsRows(stats: Stats): LevelRow[] {
  if (stats.levels?.length === LEVELS.length) return LEVELS.map((l, i) => ({ ...l, ...stats.levels![i] }));
  return LEVELS.map((l) => {
    const s = empty();
    for (const b of stats.buckets) {
      const c = Number.parseInt(b.label) / 100;
      if (c >= l.lo && c < l.hi) { s.n += b.n; s.hit += b.hit; }
    }
    return { ...l, ...s };
  });
}

/** Sabira izabrane nivoe u jedan zapis. */
export function combine(rows: LevelStat[]): LevelStat {
  return rows.reduce((t, r) => ({
    n: t.n + r.n, hit: t.hit + r.hit, bets: t.bets + r.bets, betHit: t.betHit + r.betHit, oddsSum: t.oddsSum + r.oddsSum, wonOdds: t.wonOdds + r.wonOdds,
  }), empty());
}

/** Povraćaj na isti ulog po meču sa kvotom; null kad kvota nema. */
export const roi = (s: LevelStat): number | null => (s.bets ? s.wonOdds / s.bets - 1 : null);
/** Uspešnost potrebna za nulu pri prosečnoj kvoti izabranih mečeva. */
export const breakEven = (s: LevelStat): number | null => (s.oddsSum ? s.bets / s.oddsSum : null);
