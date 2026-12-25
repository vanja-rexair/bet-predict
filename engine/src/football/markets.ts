import { PARAMS, halfGrid, scoreMatrix } from './model.ts';

/** Ishod meča po poluvremenima; konačan rezultat je zbir. */
interface Score { h: number; a: number; h1: number; a1: number; h2: number; a2: number }
type Test = (s: Score) => boolean;

export interface Market {
  id: string;
  /** Naziv kao na tiketu: grupa i izbor. */
  group: string; label: string;
  /** Da li za proveru treba rezultat na poluvremenu. */
  half: boolean;
  test: Test;
}

const tot = (s: Score) => s.h + s.a;
const t1 = (s: Score) => s.h1 + s.a1, t2 = (s: Score) => s.h2 + s.a2;
const range = (v: number, lo: number, hi = 99) => v >= lo && v <= hi;
const res = { '1': (s: Score) => s.h > s.a, X: (s: Score) => s.h === s.a, '2': (s: Score) => s.h < s.a,
  '1X': (s: Score) => s.h >= s.a, X2: (s: Score) => s.h <= s.a, '12': (s: Score) => s.h !== s.a } as const;

const M = (id: string, group: string, label: string, test: Test, half = false): Market => ({ id, group, label, test, half });
const goals = (lo: number, hi?: number) => (hi === undefined ? `${lo}+` : `${lo}-${hi}`);

export const MARKETS: Market[] = [
  M('1', 'Konačan ishod', '1', res['1']), M('X', 'Konačan ishod', 'X', res.X), M('2', 'Konačan ishod', '2', res['2']),
  M('1X', 'Dupla šansa', '1X', res['1X']), M('X2', 'Dupla šansa', 'X2', res.X2), M('12', 'Dupla šansa', '12', res['12']),
  ...([[0, 1], [0, 2], [1, 3], [2, 3], [2, 4], [2, 5], [2, 6], [1], [2], [3], [4], [5]] as [number, number?][]).map(([lo, hi]) =>
    M(`UG ${goals(lo, hi)}`, 'Ukupno golova', goals(lo, hi), (s) => range(tot(s), lo, hi))),
  M('D 1+', 'Domaćin golova', '1+', (s) => s.h >= 1), M('D 2+', 'Domaćin golova', '2+', (s) => s.h >= 2), M('D 3+', 'Domaćin golova', '3+', (s) => s.h >= 3),
  M('D 0-1', 'Domaćin golova', '0-1', (s) => s.h <= 1),
  M('G 1+', 'Gost golova', '1+', (s) => s.a >= 1), M('G 2+', 'Gost golova', '2+', (s) => s.a >= 2), M('G 3+', 'Gost golova', '3+', (s) => s.a >= 3),
  M('G 0-1', 'Gost golova', '0-1', (s) => s.a <= 1),
  M('GG', 'Oba tima daju gol', 'GG', (s) => s.h > 0 && s.a > 0), M('NG', 'Oba tima daju gol', 'NG', (s) => s.h === 0 || s.a === 0),
  M('GG&3+', 'Oba tima daju gol', 'GG&3+', (s) => s.h > 0 && s.a > 0 && tot(s) >= 3),
  ...(['1', '2', '1X', 'X2'] as const).flatMap((r) => ([[2], [3], [2, 6], [2, 5], [1, 3]] as [number, number?][]).map(([lo, hi]) =>
    M(`${r}&${goals(lo, hi)}`, 'Kombinacije', `${r}&${goals(lo, hi)}`, (s) => res[r](s) && range(tot(s), lo, hi)))),
  M('1&GG', 'Kombinacije', '1&GG', (s) => res['1'](s) && s.h > 0 && s.a > 0), M('2&GG', 'Kombinacije', '2&GG', (s) => res['2'](s) && s.h > 0 && s.a > 0),
  // Poluvremena
  M('I 1+', 'Prvo poluvreme golova', '1+', (s) => t1(s) >= 1, true), M('I 2+', 'Prvo poluvreme golova', '2+', (s) => t1(s) >= 2, true),
  M('I 0-1', 'Prvo poluvreme golova', '0-1', (s) => t1(s) <= 1, true),
  M('II 1+', 'Drugo poluvreme golova', '1+', (s) => t2(s) >= 1, true), M('II 2+', 'Drugo poluvreme golova', '2+', (s) => t2(s) >= 2, true),
  M('II 0-1', 'Drugo poluvreme golova', '0-1', (s) => t2(s) <= 1, true),
  M('I1+&II1+', 'Gol u oba poluvremena', 'I1+&II1+', (s) => t1(s) >= 1 && t2(s) >= 1, true),
  ...(['1', '2', '1X', 'X2'] as const).map((r) => M(`${r}&I1-3&II1-3`, 'Kombinacije', `${r}&I1-3&II1-3`, (s) => res[r](s) && range(t1(s), 1, 3) && range(t2(s), 1, 3), true)),
  M('1&I1+&II1+', 'Kombinacije', '1&I1+&II1+', (s) => res['1'](s) && t1(s) >= 1 && t2(s) >= 1, true),
  M('2&I1+&II1+', 'Kombinacije', '2&I1+&II1+', (s) => res['2'](s) && t1(s) >= 1 && t2(s) >= 1, true),
];
export const MARKET = new Map(MARKETS.map((m) => [m.id, m]));

// Za svaku igru unapred se zna koji rezultati je ispunjavaju; šansa je zbir šansi tih rezultata.
const FT_MAX = 10, HALF_MAX = 6;
const ftCells = new Map<string, number[]>();
const halfIdx = new Map<string, number[]>();
for (const m of MARKETS) {
  const list: number[] = [];
  if (!m.half) {
    for (let h = 0; h <= FT_MAX; h++) for (let a = 0; a <= FT_MAX; a++) if (m.test({ h, a, h1: 0, a1: 0, h2: h, a2: a })) list.push(h * (FT_MAX + 1) + a);
    ftCells.set(m.id, list);
  } else {
    const K = HALF_MAX + 1;
    for (let i = 0; i < K ** 4; i++) {
      const h1 = Math.floor(i / K ** 3), a1 = Math.floor(i / K ** 2) % K, h2 = Math.floor(i / K) % K, a2 = i % K;
      if (m.test({ h: h1 + h2, a: a1 + a2, h1, a1, h2, a2 })) list.push(i);
    }
    halfIdx.set(m.id, list);
  }
}

/** Šansa za svaku igru. Igre za ceo meč idu iz Dixon-Coles tabele rezultata, poluvremena iz posebnog modela. */
export function marketProbs(lh: number, la: number, firstHalf: number, withHalves = true, list: Market[] = MARKETS, rho = PARAMS.rho): Map<string, number> {
  const out = new Map<string, number>();
  const mx = scoreMatrix(lh, la, rho).flat();
  for (const m of list) {
    if (m.half) continue;
    let p = 0;
    for (const i of ftCells.get(m.id)!) p += mx[i];
    out.set(m.id, p);
  }
  if (withHalves && list.some((m) => m.half)) {
    const cells = halfGrid(lh, la, firstHalf, HALF_MAX);
    for (const m of list) {
      if (!m.half) continue;
      let p = 0;
      for (const i of halfIdx.get(m.id)!) p += cells[i];
      out.set(m.id, p);
    }
  }
  return out;
}

/** Da li je igra prošla; null kad nedostaje rezultat poluvremena. */
export function settle(id: string, r: { hg: number; ag: number; h1: number | null; a1: number | null }): boolean | null {
  const m = MARKET.get(id);
  if (!m) return null;
  if (m.half && (r.h1 === null || r.a1 === null)) return null;
  const h1 = r.h1 ?? 0, a1 = r.a1 ?? 0;
  return m.test({ h: r.hg, a: r.ag, h1, a1, h2: r.hg - h1, a2: r.ag - a1 });
}

/** Kvote kladionica postoje samo za 1X2 i više/manje od 2,5 gola. */
export function bookOdds(id: string, o: { oh: number | null; od: number | null; oa: number | null; oo: number | null; ou: number | null }): number | null {
  switch (id) {
    case '1': return o.oh;
    case 'X': return o.od;
    case '2': return o.oa;
    case 'UG 3+': return o.oo;
    case 'UG 0-2': return o.ou;
    default: return null;
  }
}

/** Najmanja poštena kvota za "najsigurniji izbor": ispod nje se ne vredi igrati (npr. UG 1+ po 1,05). */
export const MIN_FAIR = 1.3;
/** Vrednost: naša šansa bar 5% bolja od kvote, i šansa bar 40%. */
export const GOOD_EV = 0.05, MIN_P = 0.4;

export interface Pick { id: string; p: number; odds: number | null; ev: number | null; play: boolean }

/**
 * Konačna odluka za meč (po njoj se meč ocenjuje): najverovatnija igra čija je poštena kvota bar 1,30.
 * Kvote ne utiču na izbor; samo se prikazuju uz njega.
 */
export function choose(probs: Map<string, number>, odds: (id: string) => number | null): Pick {
  let safe: Pick | null = null;
  for (const [id, p] of probs) {
    if (1 / p < MIN_FAIR) continue;
    if (!safe || p > safe.p) { const o = odds(id); safe = { id, p, odds: o, ev: o ? p * o - 1 : null, play: false }; }
  }
  return safe ?? { id: '1X', p: probs.get('1X') ?? 0, odds: null, ev: null, play: false };
}

/** Igra sa kvotom gde je naša šansa bar 5% bolja od kvote (i bar 40%). U simulaciji zasad nije u plusu. */
export function valueBet(probs: Map<string, number>, odds: (id: string) => number | null): Pick | null {
  let best: Pick | null = null;
  for (const [id, p] of probs) {
    const o = odds(id);
    if (!o) continue;
    const ev = p * o - 1;
    if (p >= MIN_P && ev >= GOOD_EV && (!best || ev > best.ev!)) best = { id, p, odds: o, ev, play: true };
  }
  return best;
}
