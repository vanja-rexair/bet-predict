import type { GameView } from '../../engine/src/types.ts';
import { locale, t } from './i18n/index.ts';

export const pct = (v: number, d = 0) => `${(v * 100).toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d })}%`;
export const num = (v: number, d = 1) => v.toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d });
export const signed = (v: number, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${num(Math.abs(v), d)}`;
export const int = (v: number) => v.toLocaleString(locale());
export const odds = (v: number | null | undefined) => (v ? num(v, 2) : '–');
/** Iznos u dinarima. */
export const money = (v: number) => `${int(v)} ${t('RSD', 'din')}`;
export const time = (iso: string) => new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
// Na engleskom mesec ide slovima, jer se 3/4 čita različito u Britaniji i SAD.
export const dayTime = (iso: string) => new Date(iso).toLocaleString(locale(), { day: 'numeric', month: t('short' as const, 'numeric' as const), hour: '2-digit', minute: '2-digit' });
export const longDay = (iso: string) => {
  const s = new Date(iso).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
  return s[0].toUpperCase() + s.slice(1);
};
export const monthYear = (month: string) => new Date(month + '-15').toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
/** Datum NBA rasporeda (YYYY-MM-DD) bez pomeranja vremenske zone. */
export function shortDate(d: string, year = true): string {
  const [y, m, dd] = d.split('-').map(Number);
  const en = new Date(Date.UTC(y, m - 1, dd)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return t(`${en}${year ? ` ${y}` : ''}`, `${dd}. ${m}.${year ? ` ${y}.` : ''}`);
}
export const localDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA');

export const pickTeam = (g: GameView) => (g.pick === 'home' ? g.home : g.away);
export type Level = 'top' | 'sure' | 'mid' | 'low';
export const level = (c: number): Level => (c >= 0.8 ? 'top' : c >= 0.7 ? 'sure' : c >= 0.6 ? 'mid' : 'low');
export const levelName = (l: Level): string =>
  ({ top: t('Very safe', 'Veoma sigurno'), sure: t('Safe', 'Sigurno'), mid: t('Moderate', 'Umereno'), low: t('Uncertain', 'Neizvesno') })[l];
export function quarter(p: number, clock: string): string {
  if (p > 4) return t(`OT${p - 4}, ${clock}`, `Produžetak ${p - 4}, ${clock}`);
  return t(`Q${p}, ${clock}`, `${p}. četvrtina, ${clock}`);
}
/** Srpska množina: 1 meč, 2 meča, 5 mečeva. */
function plural(n: number, one: string, few: string, many: string): string {
  const a = n % 10, b = n % 100;
  if (a === 1 && b !== 11) return one;
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few;
  return many;
}
/** Broj sa imenicom, npr. "3 games" / "3 meča". */
export const count = (n: number, en: [one: string, many: string], sr: [one: string, few: string, many: string]): string =>
  t(`${n} ${n === 1 ? en[0] : en[1]}`, `${n} ${plural(n, ...sr)}`);
export const games = (n: number) => count(n, ['game', 'games'], ['meč', 'meča', 'mečeva']);
export const matches = (n: number) => count(n, ['match', 'matches'], ['meč', 'meča', 'mečeva']);
