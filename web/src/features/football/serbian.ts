import { inverseSum } from '../../../../engine/src/football/arbitrage.ts';

/**
 * Kvote srpskih kladionica. Ove četiri koriste istu platformu: isti oblik odgovora, iste šifre igara i
 * isti Betradar broj meča, pa se mečevi uparuju bez poređenja imena. Izvor je nezvaničan.
 */
export const BOOKS = [
  { name: 'MaxBet', url: 'https://www.maxbet.rs/restapi/offer/sr/sport/S/mob?annex=3&locale=sr' },
  { name: 'Soccerbet', url: 'https://www.soccerbet.rs/restapi/offer/sr/sport/S/mob?annex=0&locale=sr' },
  { name: 'Merkur', url: 'https://www.merkurxtip.rs/restapi/offer/sr/sport/S/mob?annex=0&locale=sr' },
  { name: 'BetOle', url: 'https://www.betole.com/restapi/offer/sr/sport/S/mob?annex=0&locale=sr' },
];

/** Igre čiji ishodi zajedno pokrivaju svaki rezultat; brojevi su šifre platforme. */
export const COVERS: { outcomes: [label: string, code: number][] }[] = [
  { outcomes: [['1', 1], ['X', 2], ['2', 3]] },
  { outcomes: [['1X', 7], ['2', 3]] },
  { outcomes: [['12', 8], ['X', 2]] },
  { outcomes: [['1', 1], ['X2', 9]] },
  { outcomes: [['GG', 272], ['NG', 273]] },
  { outcomes: [['0-1', 21], ['2+', 242]] },
  { outcomes: [['0-2', 22], ['3+', 24]] },
  { outcomes: [['0-3', 219], ['4+', 25]] },
];
const CODES = [...new Set(COVERS.flatMap((c) => c.outcomes.map(([, code]) => code)))];

export interface BookMatch { br: number; start: number; home: string; away: string; league: string; odds: Map<number, number> }
export interface Offer { br: number; start: number; home: string; away: string; league: string; best: { label: string; odds: number; book: string }[]; /** Zarada u % od ukupnog uloga; negativna kad nije arbitraža. */ margin: number }

interface RawMatch {
  brMatchId?: number | null; kickOffTime: number; blocked?: boolean; home: string; away: string; leagueName?: string;
  /** Kladionice šalju ili ravnu listu kvota ili kvote sa statusom (U otvorena, L zaključana). */
  odds?: Record<string, number>; betMap?: Record<string, { NULL?: { ov: number; s: string } }>;
}

export function parseBook(json: unknown): BookMatch[] {
  const list = (json as { esMatches?: RawMatch[] } | null)?.esMatches;
  if (!Array.isArray(list)) throw new Error('nepoznat oblik ponude');
  const out: BookMatch[] = [];
  for (const m of list) {
    if (!m.brMatchId || m.blocked) continue;
    const odds = new Map<number, number>();
    for (const c of CODES) {
      const bet = m.betMap?.[c]?.NULL;
      const v = m.odds ? m.odds[c] : bet?.s === 'U' ? bet.ov : undefined;
      if (typeof v === 'number' && v > 1) odds.set(c, v);
    }
    out.push({ br: m.brMatchId, start: m.kickOffTime, home: m.home, away: m.away, league: m.leagueName ?? '', odds });
  }
  return out;
}

/** Po jedna, najisplativija igra za svaki meč koji imaju bar dve kladionice; najbolje prve. */
export function findOffers(books: { name: string; matches: BookMatch[] }[], now: number): Offer[] {
  const byMatch = new Map<number, { name: string; m: BookMatch }[]>();
  for (const b of books) for (const m of b.matches) if (m.start > now) byMatch.set(m.br, [...(byMatch.get(m.br) ?? []), { name: b.name, m }]);
  const out: Offer[] = [];
  for (const [br, list] of byMatch) {
    // Različito vreme početka znači da jedna kladionica ima zastareo ili pogrešan meč.
    if (list.length < 2 || list.some((x) => Math.abs(x.m.start - list[0].m.start) > 3_600_000)) continue;
    let top: Offer | null = null;
    for (const c of COVERS) {
      const best = c.outcomes.map(([label, code]) => {
        let o: Offer['best'][number] | null = null;
        for (const x of list) { const v = x.m.odds.get(code); if (v && v > (o?.odds ?? 0)) o = { label, odds: v, book: x.name }; }
        return o;
      });
      if (!best.every((o) => o !== null)) continue;
      const margin = (1 / inverseSum(best.map((o) => o.odds)) - 1) * 100;
      const { start, home, away, league } = list[0].m;
      if (!top || margin > top.margin) top = { br, start, home, away, league, best, margin };
    }
    if (top) out.push(top);
  }
  return out.sort((a, b) => b.margin - a.margin);
}
