import { useState } from 'react';
import type { LevelStat } from '../../../engine/src/types.ts';
import { int, num, pct, signed } from '../format.ts';
import { breakEven, combine, LEVELS, roi, type LevelKey, type LevelRow } from '../levels.ts';

const STORE = 'bp.levels';
const ALL = LEVELS.map((l) => l.key);

/** Izabrani nivoi, pamte se između poseta. */
export function useLevelPick() {
  const [pick, setPick] = useState<Set<LevelKey>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null') as unknown;
      if (Array.isArray(saved)) return new Set(ALL.filter((k) => saved.includes(k)));
    } catch { /* pokvaren zapis: kreće se od svih */ }
    return new Set(ALL);
  });
  const save = (next: Set<LevelKey>) => {
    setPick(next);
    localStorage.setItem(STORE, JSON.stringify([...next]));
  };
  const toggle = (k: LevelKey) => {
    const next = new Set(pick);
    if (next.has(k)) next.delete(k); else next.add(k);
    save(next);
  };
  return { pick, toggle, setAll: (keys: readonly LevelKey[]) => save(new Set(keys)) };
}

const PRESETS: [string, LevelKey[]][] = [
  ['Svi', ['low', 'mid', 'sure', 'top']],
  ['Bez neizvesnih', ['mid', 'sure', 'top']],
  ['Sigurno i više', ['sure', 'top']],
  ['Samo veoma sigurno', ['top']],
];

function Cells({ s }: { s: LevelStat }) {
  const miss = s.n - s.hit, r = roi(s);
  return (
    <>
      <td className="r">{int(s.n)}</td><td className="r">{int(s.hit)}</td><td className="r">{int(miss)}</td>
      <td className="r"><strong>{s.n ? pct(s.hit / s.n, 1) : '–'}</strong></td>
      <td className="r">{!s.n ? '–' : miss ? `${num(s.hit / miss, 2)} : 1` : `${int(s.hit)} : 0`}</td>
      <td className={`r ${r === null ? '' : r > 0 ? 'pos' : 'neg'}`}>{r === null ? '–' : `${signed(r * 100)}%`}</td>
    </>
  );
}

/** Odigrani, pogođeni i povraćaj po nivou, uz zbir za nivoe koje korisnik izabere. */
export function LevelTable({ rows, pick, onToggle, onPreset }: {
  rows: LevelRow[]; pick: Set<LevelKey>; onToggle: (k: LevelKey) => void; onPreset: (keys: LevelKey[]) => void;
}) {
  const chosen = rows.filter((r) => pick.has(r.key));
  const sum = combine(chosen), r = roi(sum), need = breakEven(sum);
  const noOdds = rows.every((x) => !x.bets);
  const same = (keys: LevelKey[]) => keys.length === pick.size && keys.every((k) => pick.has(k));
  return (
    <div className="levels">
      <div className="presets" role="group" aria-label="Brz izbor nivoa">
        {PRESETS.map(([label, keys]) => (
          <button key={label} type="button" className="preset" aria-pressed={same(keys)} onClick={() => onPreset(keys)}>{label}</button>
        ))}
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Sigurnost</th><th className="r">Odigrani</th><th className="r">Pogođeni</th><th className="r">Izgubljeni</th><th className="r">Uspešnost</th><th className="r">Odnos</th><th className="r">Povraćaj</th></tr></thead>
          <tbody>{rows.map((row) => (
            <tr key={row.key} className={pick.has(row.key) ? undefined : 'off'}>
              <th scope="row">
                <label className="level-pick">
                  <input type="checkbox" checked={pick.has(row.key)} onChange={() => onToggle(row.key)} />
                  <span className={`chip chip-${row.key}`}>{row.label}</span> <span className="muted">{row.range}</span>
                </label>
              </th>
              <Cells s={row} />
            </tr>
          ))}</tbody>
          <tfoot>
            <tr>
              <th scope="row">Izabrano</th>
              {chosen.length ? <Cells s={sum} /> : <td className="r muted" colSpan={6}>Izaberi bar jedan nivo</td>}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="hint">
        {noOdds
          ? 'Povraćaj za ovaj period stiže posle sledećeg treniranja modela.'
          : <>Povraćaj: isti ulog na svaki izabrani meč sa kvotom ({int(sum.bets)}), po završnoj kvoti.{need !== null && chosen.length ? <> Za nulu je potrebno oko <strong>{pct(need, 1)}</strong> pogodaka{r !== null ? (r > 0 ? ', izbor je u plusu.' : ', izbor je u minusu.') : '.'}</> : null}</>}
      </p>
    </div>
  );
}
