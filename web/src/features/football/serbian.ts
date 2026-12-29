import { inverseSum } from '../../../../engine/src/football/arbitrage.ts';

/**
 * Kvote srpskih kladionica iz nezvaničnih izvora. Sve šalju isti Betradar broj meča, pa se mečevi
 * uparuju bez poređenja imena. MaxBet, Soccerbet, Merkur i BetOle koriste istu platformu.
 */
export interface Book { name: string; url: (now: number) => string; headers?: Record<string, string>; parse: (json: unknown) => BookMatch[] }
const platform = (name: string, host: string, annex: number): Book =>
  ({ name, url: () => `https://${host}/restapi/offer/sr/sport/S/mob?annex=${annex}&locale=sr`, parse: parsePlatform });
/** Admiral prima i šalje vreme u UTC-u, ali bez oznake zone. */
const admiralTime = (ms: number) => new Date(ms).toISOString().slice(0, -1);
export const BOOKS: Book[] = [
  platform('MaxBet', 'www.maxbet.rs', 3), platform('Soccerbet', 'www.soccerbet.rs', 0),
  platform('Merkur', 'www.merkurxtip.rs', 0), platform('BetOle', 'www.betole.com', 0),
  {
    // Bez broja poslovnice (138 je sajt) server vraća praznu listu umesto greške.
    name: 'Admiral', parse: parseAdmiral, headers: { officeid: '138' },
    url: (now) => `https://srboffer.admiralbet.rs/api/offer/getWebEventsSelections?pageId=35&sportId=1&isLive=false&dateFrom=${admiralTime(now)}&dateTo=${admiralTime(now + 14 * 86_400_000)}&eventMappingTypes=1&eventMappingTypes=2`,
  },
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

export function parsePlatform(json: unknown): BookMatch[] {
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

interface AdmiralEvent {
  betRadarEventId?: number | null; eventTypeId: number; dateTime: string; name: string; competitionName?: string; isPlayable: boolean;
  bets: { sbv: string | null; isPlayable: boolean; betOutcomes: { betTypeOutcomeId: number; odd: number; isPlayable: boolean }[] }[];
}
/** Admiralove šifre ishoda (uz granicu golova) prevedene u šifre platforme; duplu šansu i NG ne šalje u ovoj listi. */
const ADMIRAL: Record<string, number> = { '424': 1, '425': 2, '426': 3, '429|1.5': 21, '430|1.5': 242, '429|2.5': 22, '430|2.5': 24, '429|3.5': 219, '430|3.5': 25, '4996': 272 };

export function parseAdmiral(json: unknown): BookMatch[] {
  if (!Array.isArray(json)) throw new Error('nepoznat oblik ponude');
  const out: BookMatch[] = [];
  for (const e of json as AdmiralEvent[]) {
    // Tip 1 je meč; ostalo su specijali za celo kolo.
    if (!e.betRadarEventId || e.eventTypeId !== 1 || !e.isPlayable) continue;
    const odds = new Map<number, number>();
    for (const b of e.bets) for (const o of b.betOutcomes) {
      const code = ADMIRAL[b.sbv ? `${o.betTypeOutcomeId}|${b.sbv}` : o.betTypeOutcomeId];
      if (code && b.isPlayable && o.isPlayable && o.odd > 1) odds.set(code, o.odd);
    }
    const [home, away = ''] = e.name.split(' - ');
    out.push({ br: e.betRadarEventId, start: Date.parse(e.dateTime + 'Z'), home, away, league: e.competitionName ?? '', odds });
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
