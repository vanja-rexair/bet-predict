import type { FbResult } from '../../../../engine/src/football/types.ts';
import { settle } from '../../../../engine/src/football/markets.ts';

/** Par na odigranom tiketu; kvota je ona koju je korisnik upisao. */
export interface PlayedLeg { matchId: string; market: string; home: string; away: string; start: string; p: number; odds: number }
export interface PlayedTicket { id: string; placed: string; stake: number; legs: PlayedLeg[] }
export type Outcome = 'open' | 'won' | 'lost' | 'void';
/** hit je null dok par čeka; void je odložen meč ili meč bez podataka za ocenu, i računa se po kvoti 1. */
export interface GradedLeg extends PlayedLeg { hit: boolean | null; void: boolean; score: { hg: number; ag: number } | null }
export interface GradedTicket extends Omit<PlayedTicket, 'legs'> { legs: GradedLeg[]; outcome: Outcome; odds: number; payout: number }
export interface Totals { n: number; won: number; staked: number; returned: number }
/** Zbir tiketa koji su ispali iz istorije, da stanje i zarada ostanu tačni. */
export interface Archive { all: Totals; good: Totals }

/** Koliko tiketa istorija pamti. */
export const KEEP = 50;
/** Najmanja prednost u odnosu na fer kvotu da bi opklada imala smisla. */
export const MIN_EDGE = 0.05;
/** Prognoza meča bez rezultata briše se posle 10 dana, pa posle toga ocena više ne može da stigne. */
const VOID_AFTER = 11 * 24 * 3_600_000;

export const edge = (legs: { p: number; odds: number }[]) => legs.reduce((s, x) => s * x.p * x.odds, 1) - 1;
export const noTotals = (): Totals => ({ n: 0, won: 0, staked: 0, returned: 0 });
export const profit = (t: Totals) => t.returned - t.staked;
/** Tiket može da se povuče samo dok nijedan meč nije počeo. */
export const canCancel = (t: { legs: { start: string }[] }, now = Date.now()) => t.legs.every((x) => Date.parse(x.start) > now);

/** Ocena ide po odigranoj igri, jer se naša odluka posle uplate može promeniti do početka meča. */
export function grade(tickets: PlayedTicket[], rows: FbResult[], now = Date.now()): GradedTicket[] {
  const byId = new Map(rows.filter((r) => r.src === 'live').map((r) => [r.id, r]));
  return tickets.map((t) => {
    const legs = t.legs.map((x): GradedLeg => {
      const r = byId.get(x.matchId);
      const hit = r ? settle(x.market, { hg: r.hg, ag: r.ag, h1: r.h1 ?? null, a1: r.a1 ?? null }) ?? (r.pick === x.market ? r.hit : null) : null;
      return { ...x, hit, void: hit === null && Date.parse(x.start) < now - VOID_AFTER, score: r ? { hg: r.hg, ag: r.ag } : null };
    });
    const odds = legs.reduce((s, x) => s * (x.void ? 1 : x.odds), 1);
    const outcome: Outcome = legs.some((x) => x.hit === false) ? 'lost' : legs.some((x) => x.hit === null && !x.void) ? 'open' : legs.every((x) => x.void) ? 'void' : 'won';
    return { ...t, legs, outcome, odds, payout: outcome === 'won' || outcome === 'void' ? t.stake * odds : 0 };
  });
}

/** Zbir završenih tiketa, preko početnog zbira (arhive). Vraćen ulog nije ni dobitak ni gubitak. */
export function total(tickets: GradedTicket[], from: Totals = noTotals()): Totals {
  const s = { ...from };
  for (const t of tickets) {
    if (t.outcome !== 'won' && t.outcome !== 'lost') continue;
    s.n++; s.staked += t.stake; s.returned += t.payout;
    if (t.outcome === 'won') s.won++;
  }
  return s;
}
export const good = (tickets: GradedTicket[]) => tickets.filter((t) => edge(t.legs) >= MIN_EDGE);

/** Preko ${KEEP} tiketa najstariji završeni prelaze u zbir; tiketi koji čekaju se nikad ne brišu. */
export function trim(tickets: GradedTicket[], archive: Archive): { drop: Set<string>; archive: Archive } | null {
  const over = tickets.length - KEEP;
  const old = over > 0 ? tickets.filter((t) => t.outcome !== 'open').sort((a, b) => (a.placed < b.placed ? -1 : 1)).slice(0, over) : [];
  if (!old.length) return null;
  return { drop: new Set(old.map((t) => t.id)), archive: { all: total(old, archive.all), good: total(good(old), archive.good) } };
}
