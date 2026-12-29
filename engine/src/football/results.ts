import { findLive, type LiveGame } from './live.ts';
import { settle } from './markets.ts';
import type { Match } from './source.ts';
import type { FbPick } from './types.ts';

export interface Gradable {
  id: string; start: string; home: string; away: string; pick: FbPick;
  result: { hg: number; ag: number; h1: number | null; a1: number | null } | null; hit: boolean | null;
  /** Rezultat je sa ESPN-a; zvaničan ga zamenjuje čim stigne. */
  provisional?: boolean;
}

/** Nema ocenu, a još može da je dobije (zvaničan rezultat bez poluvremena je konačan). */
export const awaitsResult = (s: Gradable): boolean => s.hit === null && (!s.result || !!s.provisional);

/** Ocenjuje zaključane prognoze: zvaničan rezultat ima prednost, a dok ne stigne važi ESPN. */
export function gradeResults(preds: Iterable<Gradable>, official: Map<string, Match>, games: LiveGame[]): void {
  for (const s of preds) {
    if (s.result && !s.provisional) continue;
    const m = official.get(s.id);
    if (m && m.hg !== null) {
      s.result = { hg: m.hg, ag: m.ag!, h1: m.h1, a1: m.a1 };
      delete s.provisional;
    } else {
      const g = findLive(s, games);
      if (g?.state !== 'done') continue;
      s.result = { hg: g.hg, ag: g.ag, h1: g.h1, a1: g.a1 };
      s.provisional = true;
    }
    s.hit = settle(s.pick.id, s.result);
  }
}
