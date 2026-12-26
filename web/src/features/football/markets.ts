import type { FbMarketInfo } from '../../../../engine/src/football/types.ts';

/** Naziv igre kao na tiketu: "Dupla šansa X2", "Ukupno golova 3+", a kombinacije samo oznakom. */
export function marketName(m: FbMarketInfo | undefined, id: string): string {
  if (!m) return id;
  if (m.group === 'Kombinacije' || m.group === 'Gol u oba poluvremena') return m.label;
  return `${m.group} ${m.label}`;
}
export const fairOdds = (p: number) => (p > 0 ? 1 / p : 0);

const OUTCOME: Record<string, string> = {
  '1': 'pobeđuje domaćin', X: 'je nerešeno', '2': 'pobeđuje gost',
  '1X': 'domaćin ne gubi (pobeda ili nerešeno)', X2: 'gost ne gubi (pobeda ili nerešeno)', '12': 'neko pobeđuje (nije nerešeno)',
  GG: 'oba tima daju bar po 1 gol', NG: 'bar jedan tim ne daje gol',
};
const WHERE: Record<string, string> = {
  '': 'na meču ukupno padne', UG: 'na meču ukupno padne', D: 'domaćin da', G: 'gost da', I: 'u prvom poluvremenu padne', II: 'u drugom poluvremenu padne',
};
const goal = (n: number) => (n === 1 ? 'gol' : n < 5 ? 'gola' : 'golova');

/** Jedan deo igre: ishod ("1X") ili broj golova ("G 0-1", "I1+", a u kombinaciji samo "2-6"). */
function part(s: string): string | null {
  if (OUTCOME[s]) return OUTCOME[s];
  const m = /^(UG|D|G|II|I|) ?(\d)(?:-(\d)|(\+))?$/.exec(s);
  if (!m) return null;
  const lo = Number(m[2]), hi = m[3] ? Number(m[3]) : null;
  const n = m[4] ? `bar ${lo} ${goal(lo)}` : hi === null ? `tačno ${lo} ${goal(lo)}` : lo === 0 ? `najviše ${hi} ${goal(hi)}` : `od ${lo} do ${hi} ${goal(hi)}`;
  return `${WHERE[m[1]]} ${n}`;
}

/** Objašnjenje igre običnim rečima; null za nepoznatu oznaku. */
export function explainMarket(id: string): string | null {
  const parts = id.split('&').map(part);
  if (parts.some((p) => p === null)) return null;
  const only = /^[DG] /.test(id) ? ` Gledaju se samo golovi ${id[0] === 'D' ? 'domaćina' : 'gosta'}, ne ceo meč.` : '';
  return `Prolazi ako ${parts.join(' i ')}.${only}`;
}
