import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FbMatch } from '../../../../engine/src/football/types.ts';
import { espnDay, findLive, liveUrl, parseLive, type LiveGame } from '../../../../engine/src/football/live.ts';
import { settle } from '../../../../engine/src/football/markets.ts';

interface Tracked { id: string; start: string; home: string; away: string; result?: FbMatch['result'] }

/**
 * Rezultati uživo za mečeve koji su počeli, a zvaničan rezultat još nije stigao.
 * Pregledač ih uzima direktno sa ESPN-a, pa ne zavise od rasporeda provera na GitHub-u.
 */
export function useLive(matches: Tracked[]) {
  const [games, setGames] = useState<LiveGame[]>([]);
  const [error, setError] = useState(false);
  const ctl = useRef<AbortController | null>(null);
  const now = new Date().toISOString();
  const days = [...new Set(matches.filter((m) => !m.result && m.start <= now).map((m) => espnDay(m.start)))].sort().join();
  const reload = useCallback(async () => {
    ctl.current?.abort();
    if (!days) return;
    const c = (ctl.current = new AbortController());
    try {
      const got = await Promise.all(days.split(',').map(async (d) => {
        const r = await fetch(liveUrl(d), { signal: c.signal });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return parseLive(await r.json());
      }));
      setGames(got.flat());
      setError(false);
    } catch {
      if (!c.signal.aborted) setError(true);
    }
  }, [days]);
  useEffect(() => {
    const tick = () => { if (!document.hidden) void reload(); };
    tick();
    const t = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); ctl.current?.abort(); };
  }, [reload]);
  const live = useMemo(() => {
    const out = new Map<string, LiveGame>();
    for (const m of matches) {
      const g = m.result ? null : findLive(m, games);
      if (g && g.state !== 'pre') out.set(m.id, g);
    }
    return out;
  }, [matches, games]);
  return { live, error, reload };
}

/** Završen meč dobija rezultat i ocenu po istoj odluci kao u zvaničnom zapisu. */
export function withLive(m: FbMatch, g: LiveGame | undefined): FbMatch {
  if (m.result || !g) return m;
  if (g.state !== 'done') return { ...m, locked: true };
  const r = { hg: g.hg, ag: g.ag, h1: g.h1, a1: g.a1 };
  return { ...m, locked: true, result: { ...r, hit: settle(m.pick.id, r) } };
}
