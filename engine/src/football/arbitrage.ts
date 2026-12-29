/** Zbir obrnutih kvota svih ishoda: ispod 1 je arbitraža, iznad 1 je marža. Bez Node zavisnosti, koristi ga i pregledač. */
export const inverseSum = (odds: number[]): number => odds.reduce((s, o) => s + 1 / o, 0);

export interface Split { stakes: number[]; payouts: number[]; spent: number; /** Zarada u najgorem ishodu, posle zaokruživanja uloga. */ worst: number }
/** Deli ukupan ulog tako da svaki ishod vrati približno isto; ulozi su celi dinari. */
export function split(odds: number[], total: number): Split {
  const s = inverseSum(odds);
  const stakes = odds.map((o) => Math.round(total / o / s));
  const payouts = stakes.map((x, i) => x * odds[i]);
  const spent = stakes.reduce((a, b) => a + b, 0);
  return { stakes, payouts, spent, worst: Math.min(...payouts) - spent };
}

/** Kvota koju ishod `i` mora da pređe da bi uz ostale kvote bila arbitraža; null ako nijedna nije dovoljna. */
export function needed(odds: number[], i: number): number | null {
  const left = 1 - inverseSum(odds.filter((_, k) => k !== i));
  return left > 0 ? 1 / left : null;
}
