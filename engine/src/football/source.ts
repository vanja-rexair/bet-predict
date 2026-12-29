import { parseCsv } from '../sources/csv.ts';
import { request } from '../sources/http.ts';
import { LEAGUES, leagueByCountry, type League } from './leagues.ts';
import type { FbBest, FbBestOdd } from './types.ts';

const BASE = 'https://football-data.co.uk';

/** Jedan meč: odigran (hg/ag postoje) ili zakazan (hg = null). Kvote su prosek kladionica. */
export interface Match {
  id: string; lg: string; season: number; date: string; start: string; home: string; away: string;
  hg: number | null; ag: number | null;
  /** Golovi na poluvremenu. */
  h1: number | null; a1: number | null;
  /** Udarci, udarci u okvir i xG (gde postoje). */
  hs: number | null; as: number | null; hst: number | null; ast: number | null; hxg: number | null; axg: number | null;
  /** Kvote 1, X, 2 i više/manje od 2,5 gola. */
  oh: number | null; od: number | null; oa: number | null; oo: number | null; ou: number | null;
}

export const matchId = (lg: string, date: string, home: string, away: string) => `${lg}:${date}:${home}:${away}`;

const num = (s: string | undefined): number | null => {
  if (s === undefined || s === '') return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
};
const odd = (...xs: (string | undefined)[]): number | null => {
  for (const x of xs) { const v = num(x); if (v && v > 1) return v; }
  return null;
};

/** dd/mm/yyyy ili dd/mm/yy -> yyyy-mm-dd. */
function isoDate(s: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s.trim());
  if (!m) return null;
  const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/** Vreme u fajlovima je londonsko; vraća UTC ISO. */
const LONDON = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
export function londonToUtc(date: string, time: string): string {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = (/^\d{1,2}:\d{2}$/.test(time) ? time : '15:00').split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const p = Object.fromEntries(LONDON.formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
  const shown = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
  return new Date(guess - (shown - guess)).toISOString();
}

/** Sezona se označava godinom završetka; letnje lige (kalendarska godina) godinom igranja. */
export const seasonCode = (end: number) => `${String(end - 1).slice(2)}${String(end).slice(2)}`;
export function currentSeasonEnd(d = new Date()): number {
  return d.getUTCMonth() >= 6 ? d.getUTCFullYear() + 1 : d.getUTCFullYear();
}

const MAIN_COLS = ['Date', 'Time', 'HomeTeam', 'AwayTeam', 'FTHG', 'FTAG', 'HTHG', 'HTAG', 'HS', 'AS', 'HST', 'AST', 'HxG', 'AxG',
  'AvgCH', 'AvgCD', 'AvgCA', 'AvgH', 'AvgD', 'AvgA', 'B365H', 'B365D', 'B365A', 'AvgC>2.5', 'AvgC<2.5', 'Avg>2.5', 'Avg<2.5', 'B365>2.5', 'B365<2.5', 'Div'];

/** Kolone su iste u sezonskim fajlovima i u rasporedu; bez rezultata ostaje zakazan meč. */
function mainRows(text: string, season: number | null, only?: string): Match[] {
  const out: Match[] = [];
  for (const r of parseCsv(text.replace(/^\uFEFF/, ''), MAIN_COLS)) {
    const [dt, tm, home, away, fh, fa, h1, a1, hs, as, hst, ast, hxg, axg, ch, cd, ca, ah, ad, aa, bh, bd, ba, co, cu, ao, au, bo, bu, div] = r;
    const date = isoDate(dt);
    if (!date || !home || !away) continue;
    const lg = only ?? div.replace(/^\uFEFF/, '');
    if (!lg) continue;
    const hg = num(fh), ag = num(fa), done = hg !== null && ag !== null;
    // Za odigrane mečeve uzima se zaključna kvota, za zakazane trenutna.
    out.push({
      id: matchId(lg, date, home, away), lg, season: season ?? currentSeasonEnd(new Date(date)), date, start: londonToUtc(date, tm), home, away,
      hg: done ? hg : null, ag: done ? ag : null, h1: num(h1), a1: num(a1), hs: num(hs), as: num(as), hst: num(hst), ast: num(ast), hxg: num(hxg), axg: num(axg),
      oh: odd(...(done ? [ch, ah] : [ah, ch]), bh), od: odd(...(done ? [cd, ad] : [ad, cd]), bd), oa: odd(...(done ? [ca, aa] : [aa, ca]), ba),
      oo: odd(...(done ? [co, ao] : [ao, co]), bo), ou: odd(...(done ? [cu, au] : [au, cu]), bu),
    });
  }
  return out;
}

const EXTRA_COLS = ['Season', 'Date', 'Time', 'Home', 'Away', 'HG', 'AG', 'AvgCH', 'AvgCD', 'AvgCA', 'AvgH', 'AvgD', 'AvgA', 'B365CH', 'B365CD', 'B365CA', 'B365H', 'B365D', 'B365A', 'Country'];
function extraRows(text: string, fixed?: League): Match[] {
  const out: Match[] = [];
  for (const r of parseCsv(text.replace(/^\uFEFF/, ''), EXTRA_COLS)) {
    const [season, dt, tm, home, away, fh, fa, ch, cd, ca, ah, ad, aa, bch, bcd, bca, bh, bd, ba, country] = r;
    const lg = fixed ?? leagueByCountry.get(country);
    const date = isoDate(dt);
    if (!lg || !date || !home || !away) continue;
    const hg = num(fh), ag = num(fa), done = hg !== null && ag !== null;
    const end = Number(String(season).slice(-4)) || currentSeasonEnd(new Date(date));
    out.push({
      id: matchId(lg.code, date, home, away), lg: lg.code, season: end, date, start: londonToUtc(date, tm), home, away,
      hg: done ? hg : null, ag: done ? ag : null, h1: null, a1: null, hs: null, as: null, hst: null, ast: null, hxg: null, axg: null,
      oh: odd(ch, ah, bch, bh), od: odd(cd, ad, bcd, bd), oa: odd(ca, aa, bca, ba), oo: null, ou: null,
    });
  }
  return out;
}

/** Kladionice u rasporedu. Betfair berza (BFE) se izostavlja, jer se na dobitak plaća provizija. */
const BOOKS: [code: string, name: string][] = [['B365', 'Bet365'], ['BFD', 'Betfred'], ['BV', 'BetVictor'], ['BW', 'Bwin'], ['PP', 'Paddy Power'], ['SKB', 'Sky Bet'], ['PS', 'Pinnacle']];
const KINDS = [['1X2', ['H', 'D', 'A']], ['OU', ['>2.5', '<2.5']]] as const;
const BEST_COLS = ['Div', 'Country', 'Date', 'Time', 'HomeTeam', 'Home', 'AwayTeam', 'Away',
  ...KINDS.flatMap(([, outs]) => outs.flatMap((o) => ['Max' + o, ...BOOKS.map(([c]) => c + o)]))];

/** Najbolja kvota za svaki ishod iz fajla sa rasporedom; meč bez kvote za neki ishod se izostavlja. */
export function bestRows(csv: string): FbBest[] {
  const out: FbBest[] = [];
  for (const row of parseCsv(csv.replace(/^\uFEFF/, ''), BEST_COLS)) {
    const r = Object.fromEntries(BEST_COLS.map((c, i) => [c, row[i] ?? '']));
    const lg = r.Div || leagueByCountry.get(r.Country)?.code, date = isoDate(r.Date), home = r.HomeTeam || r.Home, away = r.AwayTeam || r.Away;
    if (!lg || !date || !home || !away) continue;
    for (const [kind, outs] of KINDS) {
      const best = outs.map((o): FbBestOdd | null => {
        let top: FbBestOdd | null = null;
        for (const [code, book] of BOOKS) { const v = odd(r[code + o]); if (v && v > (top?.odds ?? 0)) top = { odds: v, book }; }
        const max = odd(r['Max' + o]);
        return max && max > (top?.odds ?? 0) ? { odds: max, book: null } : top;
      });
      if (best.every((b) => b !== null)) out.push({ id: matchId(lg, date, home, away), lg, start: londonToUtc(date, r.Time), home, away, kind, best });
    }
  }
  return out;
}

async function text(url: string): Promise<string | null> {
  const r = await request(url, { rps: 2, tries: 3, timeout: 120_000 });
  return r ? r.text() : null;
}

/** Sezonski fajl glavne lige; null ako ne postoji (liga nije postojala te sezone). */
export async function fetchMainSeason(l: League, end: number): Promise<Match[] | null> {
  const t = await text(`${BASE}/mmz4281/${seasonCode(end)}/${l.code}.csv`);
  return t ? mainRows(t, end, l.code) : null;
}
/** Ceo fajl dodatne lige (sve sezone). */
export async function fetchExtra(l: League, fromYear: number): Promise<Match[]> {
  const t = await text(`${BASE}/new/${l.code}.csv`);
  return t ? extraRows(t, l).filter((m) => m.date >= `${fromYear}-01-01`) : [];
}
/** Zakazani mečevi za naredne dane, iz oba fajla sa rasporedom. */
export async function fetchFixtures(): Promise<{ matches: Match[]; best: FbBest[] }> {
  const known = new Set(LEAGUES.map((l) => l.code));
  const [a, b] = await Promise.all([text(`${BASE}/fixtures.csv`), text(`${BASE}/new_league_fixtures.csv`)]);
  return {
    matches: [...(a ? mainRows(a, null) : []), ...(b ? extraRows(b) : [])].filter((m) => known.has(m.lg) && m.hg === null),
    best: [a, b].flatMap((x) => (x ? bestRows(x) : [])).filter((x) => known.has(x.lg)),
  };
}
