import type { FbMarketInfo } from '../../../../engine/src/football/types.ts';

/** Naziv igre kao na tiketu: "Dupla šansa X2", "Ukupno golova 3+", a kombinacije samo oznakom. */
export function marketName(m: FbMarketInfo | undefined, id: string): string {
  if (!m) return id;
  if (m.group === 'Kombinacije' || m.group === 'Gol u oba poluvremena') return m.label;
  return `${m.group} ${m.label}`;
}
export const fairOdds = (p: number) => (p > 0 ? 1 / p : 0);
