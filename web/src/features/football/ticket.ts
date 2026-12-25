import { useCallback, useEffect, useState } from 'react';

/** Jedan par na tiketu. Kvotu kladionice upisuje korisnik; šansa je naša. */
export interface TicketItem { matchId: string; market: string; name: string; home: string; away: string; start: string; p: number; odds: number | null }

const KEY = 'bp.fb.ticket';
const EVENT = 'bp-fb-ticket';

function read(): TicketItem[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as TicketItem[]; } catch { return []; }
}
function write(items: TicketItem[]): void {
  localStorage.setItem(KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(EVENT));
}

/**
 * Tiket se čuva samo na ovom uređaju. Na jednom meču može biti samo jedan par,
 * kao kod kladionica, pa novi par za isti meč menja stari.
 */
export function useTicket() {
  const [items, setItems] = useState<TicketItem[]>(read);
  useEffect(() => {
    const f = () => setItems(read());
    window.addEventListener(EVENT, f);
    window.addEventListener('storage', f);
    return () => { window.removeEventListener(EVENT, f); window.removeEventListener('storage', f); };
  }, []);
  const toggle = useCallback((it: TicketItem) => {
    const cur = read();
    const same = cur.find((x) => x.matchId === it.matchId);
    write(same?.market === it.market ? cur.filter((x) => x.matchId !== it.matchId) : [...cur.filter((x) => x.matchId !== it.matchId), it]);
  }, []);
  const setOdds = useCallback((matchId: string, odds: number | null) => write(read().map((x) => (x.matchId === matchId ? { ...x, odds } : x))), []);
  const remove = useCallback((matchId: string) => write(read().filter((x) => x.matchId !== matchId)), []);
  const replace = useCallback((list: TicketItem[]) => write(list), []);
  return { items, toggle, setOdds, remove, replace, has: (matchId: string, market: string) => items.some((x) => x.matchId === matchId && x.market === market) };
}

/** Zajednička šansa i kvota: parovi su različiti mečevi, pa se šanse množe. */
export function combine(items: TicketItem[]): { p: number; fair: number; odds: number | null; ev: number | null } {
  const p = items.reduce((s, x) => s * x.p, 1);
  const all = items.length > 0 && items.every((x) => x.odds && x.odds > 1);
  const odds = all ? items.reduce((s, x) => s * x.odds!, 1) : null;
  return { p, fair: p > 0 ? 1 / p : 0, odds, ev: odds ? p * odds - 1 : null };
}
