import { useCallback, useEffect, useState } from 'react';
import type { FbResult } from '../../../../engine/src/football/types.ts';
import { getBudget } from '../../api.ts';
import { grade, noTotals, trim, type Archive, type PlayedLeg, type PlayedTicket } from './played.ts';

/** Početno stanje se pamti uz prvi tiket, da ga kasnija promena budžeta ne pomeri. */
interface Store { start: number; tickets: PlayedTicket[]; archive: Archive }
const KEY = 'bp.fb.played';
const EVENT = 'bp-fb-played';

const empty = (): Store => ({ start: getBudget(), tickets: [], archive: { all: noTotals(), good: noTotals() } });
function read(): Store {
  try { return (JSON.parse(localStorage.getItem(KEY) ?? 'null') as Store | null) ?? empty(); } catch { return empty(); }
}
function write(s: Store): void {
  localStorage.setItem(KEY, JSON.stringify(s));
  window.dispatchEvent(new Event(EVENT));
}

/** Odigrani tiketi sa virtuelnim novcem; čuvaju se samo na ovom uređaju. */
export function usePlayed() {
  const [store, setStore] = useState<Store>(read);
  useEffect(() => {
    const f = () => setStore(read());
    window.addEventListener(EVENT, f);
    window.addEventListener('storage', f);
    return () => { window.removeEventListener(EVENT, f); window.removeEventListener('storage', f); };
  }, []);
  const play = useCallback((legs: PlayedLeg[], stake: number) => {
    const s = read();
    write({ ...s, tickets: [...s.tickets, { id: crypto.randomUUID(), placed: new Date().toISOString(), stake, legs }] });
  }, []);
  const cancel = useCallback((id: string) => { const s = read(); write({ ...s, tickets: s.tickets.filter((t) => t.id !== id) }); }, []);
  const tidy = useCallback((rows: FbResult[]) => {
    const s = read(), r = trim(grade(s.tickets, rows), s.archive);
    if (r) write({ ...s, tickets: s.tickets.filter((t) => !r.drop.has(t.id)), archive: r.archive });
  }, []);
  return { ...store, play, cancel, tidy };
}
