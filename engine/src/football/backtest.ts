import { LEAGUE } from './leagues.ts';
import { bookOdds, choose, marketProbs, settle, valueBet, MARKETS, type Pick } from './markets.ts';
import { PARAMS, fitLeague, lambdas, type Fit, type Params } from './model.ts';
import type { Match } from './source.ts';

export interface BtRow { m: Match; lh: number; la: number; probs: Map<string, number>; pick: Pick; value: Pick | null }

/** Početak nedelje (ponedeljak 00:00 UTC): model se u simulaciji osvežava jednom nedeljno. */
function weekStart(iso: string): string {
  const d = new Date(iso.slice(0, 10) + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString();
}

/**
 * Simulacija kroz vreme: za svaki odigran meč od `from` model zna samo mečeve pre početka te nedelje.
 * `fast` računa samo igre za ceo meč (za izbor parametara).
 */
export function backtest(all: Match[], from: string, p: Params = PARAMS, fast = false): BtRow[] {
  const byLg = new Map<string, Match[]>();
  for (const m of all) {
    if (m.hg === null) continue;
    const l = byLg.get(m.lg);
    if (l) l.push(m); else byLg.set(m.lg, [m]);
  }
  const ft = MARKETS.filter((x) => !x.half);
  const out: BtRow[] = [];
  for (const [lg, rows] of byLg) {
    const halves = !fast && LEAGUE.get(lg)?.kind === 'main';
    const fits = new Map<string, Fit>();
    for (const m of rows) {
      if (m.date < from) continue;
      const wk = weekStart(m.start);
      let f = fits.get(wk);
      if (!f) { f = fitLeague(rows, wk, p); fits.set(wk, f); }
      // Tim bez ijednog meča u prozoru: procena je samo pretpostavka, takav meč se ne računa.
      if ((f.n.get(m.home) ?? 0) < 3 || (f.n.get(m.away) ?? 0) < 3) continue;
      const [lh, la] = lambdas(f, m.home, m.away);
      const probs = marketProbs(lh, la, f.firstHalf, halves, fast ? ft : MARKETS, p.rho);
      const odds = (id: string) => bookOdds(id, m);
      out.push({ m, lh, la, probs, pick: choose(probs, odds), value: valueBet(probs, odds) });
    }
  }
  return out.sort((a, b) => (a.m.start < b.m.start ? -1 : a.m.start > b.m.start ? 1 : a.m.id < b.m.id ? -1 : 1));
}

/** Log loss za 1X2 i za više/manje od 2,5 gola: mera za izbor parametara (manje je bolje). */
export function score(rows: BtRow[]): { ll1x2: number; llOu: number; n: number } {
  let a = 0, b = 0;
  const eps = 1e-12;
  for (const r of rows) {
    const { hg, ag } = r.m;
    const k = hg! > ag! ? '1' : hg === ag ? 'X' : '2';
    a -= Math.log(Math.max(r.probs.get(k)!, eps));
    const over = hg! + ag! >= 3;
    const po = r.probs.get('UG 3+')!;
    b -= Math.log(Math.max(over ? po : 1 - po, eps));
  }
  return { ll1x2: a / rows.length, llOu: b / rows.length, n: rows.length };
}

/** Isto merilo za kvote kladionica (bez marže), kao poređenje. */
export function marketScore(rows: BtRow[]): { ll1x2: number; n: number } {
  let a = 0, n = 0;
  for (const r of rows) {
    const { oh, od, oa, hg, ag } = r.m;
    if (!oh || !od || !oa) continue;
    const s = 1 / oh + 1 / od + 1 / oa;
    const k = hg! > ag! ? 1 / oh : hg === ag ? 1 / od : 1 / oa;
    a -= Math.log(k / s);
    n++;
  }
  return { ll1x2: n ? a / n : 0, n };
}

export const pickHit = (r: BtRow): boolean | null => settle(r.pick.id, { hg: r.m.hg!, ag: r.m.ag!, h1: r.m.h1, a1: r.m.a1 });
