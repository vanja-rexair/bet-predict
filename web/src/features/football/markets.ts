import type { FbMarketInfo } from '../../../../engine/src/football/types.ts';
import { getLang, t } from '../../i18n/index.ts';
import { marketGroupEn, marketLabelEn } from '../../i18n/engineText.ts';

export const groupName = (group: string): string => t(marketGroupEn(group), group);
export const marketLabel = (m: FbMarketInfo): string => t(marketLabelEn(m.group, m.label), m.label);

/** Naziv igre kao na tiketu: "Dupla šansa X2", "Ukupno golova 3+", a kombinacije samo oznakom. */
export function marketName(m: FbMarketInfo | undefined, id: string): string {
  if (!m) return id;
  if (m.group === 'Kombinacije' || m.group === 'Gol u oba poluvremena') return marketLabel(m);
  return `${groupName(m.group)}${t(m.group === 'Oba tima daju gol' ? ':' : '', '')} ${marketLabel(m)}`;
}
/** Kvota iz polja za unos, sa zarezom ili tačkom; null ako nije veća od 1. */
export function parseOdds(v: string): number | null {
  const x = Number(v.trim().replace(',', '.'));
  return Number.isFinite(x) && x > 1 ? x : null;
}
export const fairOdds = (p: number) => (p > 0 ? 1 / p : 0);

interface Words { outcome: Record<string, string>; where: Record<string, string>; goals: (lo: number, hi: number | null, plus: boolean) => string }
const goal = (n: number) => (n === 1 ? 'gol' : n < 5 ? 'gola' : 'golova');
const goalEn = (n: number) => (n === 1 ? 'goal' : 'goals');
const WORDS: Record<'en' | 'sr', Words> = {
  sr: {
    outcome: {
      '1': 'pobeđuje domaćin', X: 'je nerešeno', '2': 'pobeđuje gost',
      '1X': 'domaćin ne gubi (pobeda ili nerešeno)', X2: 'gost ne gubi (pobeda ili nerešeno)', '12': 'neko pobeđuje (nije nerešeno)',
      GG: 'oba tima daju bar po 1 gol', NG: 'bar jedan tim ne daje gol',
    },
    where: { '': 'na meču ukupno padne', UG: 'na meču ukupno padne', D: 'domaćin da', G: 'gost da', I: 'u prvom poluvremenu padne', II: 'u drugom poluvremenu padne' },
    goals: (lo, hi, plus) => (plus ? `bar ${lo} ${goal(lo)}` : hi === null ? `tačno ${lo} ${goal(lo)}` : lo === 0 ? `najviše ${hi} ${goal(hi)}` : `od ${lo} do ${hi} ${goal(hi)}`),
  },
  en: {
    outcome: {
      '1': 'the home team wins', X: 'the match is a draw', '2': 'the away team wins',
      '1X': 'the home team does not lose (win or draw)', X2: 'the away team does not lose (win or draw)', '12': 'either team wins (no draw)',
      GG: 'both teams score at least 1 goal', NG: 'at least one team does not score',
    },
    where: { '': 'the match has', UG: 'the match has', D: 'the home team scores', G: 'the away team scores', I: 'the first half has', II: 'the second half has' },
    goals: (lo, hi, plus) => (plus ? `at least ${lo} ${goalEn(lo)}` : hi === null ? `exactly ${lo} ${goalEn(lo)}` : lo === 0 ? `at most ${hi} ${goalEn(hi)}` : `${lo} to ${hi} goals`),
  },
};

/** Jedan deo igre: ishod ("1X") ili broj golova ("G 0-1", "I1+", a u kombinaciji samo "2-6"). */
function part(s: string): string | null {
  const w = WORDS[getLang()];
  if (w.outcome[s]) return w.outcome[s];
  const m = /^(UG|D|G|II|I|) ?(\d)(?:-(\d)|(\+))?$/.exec(s);
  return m && `${w.where[m[1]]} ${w.goals(Number(m[2]), m[3] ? Number(m[3]) : null, !!m[4])}`;
}

/** Objašnjenje igre običnim rečima; null za nepoznatu oznaku. */
export function explainMarket(id: string): string | null {
  const parts = id.split('&').map(part);
  if (parts.some((p) => p === null)) return null;
  const home = id[0] === 'D';
  const only = /^[DG] /.test(id) ? t(` Only the ${home ? 'home' : 'away'} team's goals count, not the whole match.`, ` Gledaju se samo golovi ${home ? 'domaćina' : 'gosta'}, ne ceo meč.`) : '';
  return t(`Wins if ${parts.join(' and ')}.`, `Prolazi ako ${parts.join(' i ')}.`) + only;
}
