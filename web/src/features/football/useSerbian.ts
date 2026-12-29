import { useCallback, useEffect, useRef, useState } from 'react';
import { BOOKS, findOffers, type Offer } from './serbian.ts';

export interface SerbianOdds { offers: Offer[]; at: string; /** Kladionice čija ponuda nije stigla. */ failed: string[] }

/** Pregledač čita kvote direktno od kladionica dok je tab otvoren; na 5 minuta ili na dugme. */
export function useSerbian() {
  const [data, setData] = useState<SerbianOdds | null>(null);
  const [busy, setBusy] = useState(false);
  const ctl = useRef<AbortController | null>(null);
  const reload = useCallback(async () => {
    ctl.current?.abort();
    const c = (ctl.current = new AbortController());
    setBusy(true);
    const got = await Promise.all(BOOKS.map(async (b) => {
      try {
        const r = await fetch(b.url(Date.now()), { cache: 'no-store', headers: b.headers, signal: AbortSignal.any([c.signal, AbortSignal.timeout(30_000)]) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const matches = b.parse(await r.json());
        // Kladionica uvek ima bar neki meč, pa prazna ponuda znači da izvor ne radi.
        if (!matches.length) throw new Error('prazna ponuda');
        return { name: b.name, matches };
      } catch { return { name: b.name, matches: null }; }
    }));
    if (c.signal.aborted) return;
    const ok = got.flatMap((b) => (b.matches ? [{ name: b.name, matches: b.matches }] : []));
    setData({ offers: findOffers(ok, Date.now()), at: new Date().toISOString(), failed: got.filter((b) => !b.matches).map((b) => b.name) });
    setBusy(false);
  }, []);
  useEffect(() => {
    void reload();
    const id = setInterval(() => { if (!document.hidden) void reload(); }, 300_000);
    return () => { clearInterval(id); ctl.current?.abort(); };
  }, [reload]);
  return { data, busy, reload };
}
