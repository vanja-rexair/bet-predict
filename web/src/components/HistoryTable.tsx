import { useState } from 'react';
import type { HistoryRow } from '../../../engine/src/types.ts';
import { odds, pct, shortDate } from '../format.ts';
import { Verdict } from './ui.tsx';

/** Tabela odigranih mečeva, sa postepenim učitavanjem dužih lista. */
export function HistoryTable({ rows, step = 60 }: { rows: HistoryRow[]; step?: number }) {
  const [limit, setLimit] = useState(step);
  return (
    <>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Datum</th><th>Meč</th><th className="r">Rezultat</th><th>Izbor</th><th className="r">Šansa</th><th className="r">Kvota</th><th>Ishod</th><th>Izvor</th></tr></thead>
          <tbody>
            {rows.slice(0, limit).map((r) => (
              <tr key={r.id}>
                <td>{shortDate(r.date)}</td><td>{r.away} @ {r.home}</td><td className="r">{r.as} : {r.hs}</td><td>{r.pick === 'home' ? r.home : r.away}</td>
                <td className="r">{pct(r.pick === 'home' ? r.p : 1 - r.p)}</td><td className="r">{odds(r.odds)}</td><td><Verdict hit={r.hit} /></td><td className="muted">{r.src === 'live' ? 'Uživo' : 'Simulacija'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > limit && <button type="button" className="btn center" onClick={() => setLimit(limit + 100)}>Prikaži još</button>}
    </>
  );
}
