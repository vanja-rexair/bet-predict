/**
 * Rezultati uživo sa ESPN-a. football-data.co.uk objavljuje rezultate i po nekoliko dana kasnije,
 * pa kartice do tada koriste ovaj izvor. Bez Node zavisnosti, jer ga poziva i pregledač.
 */
export interface LiveGame {
  start: string; home: string; away: string; state: 'pre' | 'in' | 'done' | 'off';
  /** Minut kako ga izvor prikazuje, npr. 45'+2'. */
  clock: string; halftime: boolean;
  hg: number; ag: number;
  /** Golovi u prvom poluvremenu; null ako se spisak golova ne slaže sa rezultatom. */
  h1: number | null; a1: number | null;
}

interface EspnEvent {
  date: string;
  status: { displayClock: string; type: { name: string; state: string; completed: boolean } };
  competitions: {
    competitors: { homeAway: string; score?: string; team: { id: string; displayName: string } }[];
    details?: { scoringPlay?: boolean; shootout?: boolean; clock: { displayValue: string }; team?: { id: string } }[];
  }[];
}

/** Dan po kome ESPN grupiše mečeve (istočno vreme SAD), kao YYYYMMDD. */
export const espnDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).replaceAll('-', '');
export const liveUrl = (day: string) => `https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?dates=${day}&limit=1000`;

export function parseLive(json: unknown): LiveGame[] {
  const out: LiveGame[] = [];
  for (const e of (json as { events?: EspnEvent[] } | null)?.events ?? []) {
    const c = e.competitions[0];
    const h = c?.competitors.find((t) => t.homeAway === 'home'), a = c?.competitors.find((t) => t.homeAway === 'away');
    if (!h || !a) continue;
    const { name, state, completed } = e.status.type;
    const hg = Number(h.score ?? 0), ag = Number(a.score ?? 0);
    const goals = (c.details ?? []).filter((d) => d.scoringPlay && !d.shootout);
    const count = (id: string, half: boolean) => goals.filter((d) => d.team?.id === id && (!half || parseInt(d.clock.displayValue, 10) <= 45)).length;
    const known = count(h.team.id, false) === hg && count(a.team.id, false) === ag;
    out.push({
      start: new Date(e.date).toISOString(), home: h.team.displayName, away: a.team.displayName,
      // Završen je samo regularan kraj; odložen i prekinut meč nema ishod.
      state: completed && name === 'STATUS_FULL_TIME' ? 'done' : state === 'pre' ? 'pre' : state === 'in' ? 'in' : 'off',
      clock: e.status.displayClock, halftime: name === 'STATUS_HALFTIME',
      hg, ag, h1: known ? count(h.team.id, true) : null, a1: known ? count(a.team.id, true) : null,
    });
  }
  return out;
}

const ALIAS: Record<string, string> = {
  qpr: 'queens park rangers', utd: 'united', weds: 'wednesday', rvs: 'rovers', sth: 'south', man: 'manchester', "nott'm": 'nottingham', wolves: 'wolverhampton',
  sp: 'sporting', ath: 'athletic', st: 'saint',
  bilbao: 'club', lisbon: 'cp', espanol: 'espanyol', "m'gladbach": 'monchengladbach', rennes: 'rennais', olympiakos: 'olympiacos', levadeiakos: 'levadiakos', buyuksehyr: 'basaksehir',
};
/** Reči koje ima mnogo klubova: pomažu, ali same nisu dovoljne za prepoznavanje. */
const COMMON = new Set(['united', 'city', 'town', 'county', 'rovers', 'rangers', 'athletic', 'sporting', 'real', 'club', 'saint', 'south', 'park', 'albion', 'wanderers', 'deportivo', 'atletico']);
const words = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ø/g, 'o').replace(/ı/g, 'i').split(/[^a-z0-9']+/)
  .flatMap((w) => (ALIAS[w] ?? w.replaceAll("'", '')).split(' ')).filter((w) => w.length > 1);
const same = (a: string, b: string) => a === b || (a.length >= 4 && b.startsWith(a)) || (b.length >= 4 && a.startsWith(b));

/** Sličnost naziva 0-1; 0 kad se ne poklapa nijedna prepoznatljiva reč. */
function similarity(ours: string, theirs: string): number {
  const a = words(ours), b = words(theirs);
  const hit = a.filter((x) => b.some((y) => same(x, y)));
  const key = a.some((x) => !COMMON.has(x)) ? hit.some((x) => !COMMON.has(x)) : hit.length === a.length;
  return key && a.length ? hit.length / a.length : 0;
}

/** Meč sa istim timovima i početkom u razmaku do 3 sata; null kad nije jednoznačan. */
export function findLive(m: { start: string; home: string; away: string }, games: LiveGame[]): LiveGame | null {
  let best: LiveGame | null = null, top = 0, tie = false;
  for (const g of games) {
    if (Math.abs(Date.parse(g.start) - Date.parse(m.start)) > 3 * 3_600_000) continue;
    const h = similarity(m.home, g.home), a = similarity(m.away, g.away);
    if (!h || !a) continue;
    if (h + a > top) { best = g; top = h + a; tie = false; } else if (h + a === top) tie = true;
  }
  return tie ? null : best;
}
