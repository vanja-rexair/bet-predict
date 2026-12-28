import { useState } from 'react';
import type { LevelStat } from '../../../engine/src/types.ts';
import { int, levelName, num, pct, signed } from '../format.ts';
import { breakEven, combine, LEVELS, levelRange, roi, type LevelKey, type LevelRow } from '../levels.ts';
import { t } from '../i18n/index.ts';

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

const PRESETS: [[en: string, sr: string], LevelKey[]][] = [
  [['All', 'Svi'], ['low', 'mid', 'sure', 'top']],
  [['No uncertain', 'Bez neizvesnih'], ['mid', 'sure', 'top']],
  [['Safe and above', 'Sigurno i više'], ['sure', 'top']],
  [['Very safe only', 'Samo veoma sigurno'], ['top']],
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
      <div className="presets" role="group" aria-label={t('Quick level selection', 'Brz izbor nivoa')}>
        {PRESETS.map(([label, keys]) => (
          <button key={label[0]} type="button" className="preset" aria-pressed={same(keys)} onClick={() => onPreset(keys)}>{t(...label)}</button>
        ))}
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>{t('Confidence', 'Sigurnost')}</th><th className="r">{t('Played', 'Odigrani')}</th><th className="r">{t('Hits', 'Pogođeni')}</th><th className="r">{t('Misses', 'Izgubljeni')}</th><th className="r">{t('Success rate', 'Uspešnost')}</th><th className="r">{t('Ratio', 'Odnos')}</th><th className="r">{t('Return', 'Povraćaj')}</th></tr></thead>
          <tbody>{rows.map((row) => (
            <tr key={row.key} className={pick.has(row.key) ? undefined : 'off'}>
              <th scope="row">
                <label className="level-pick">
                  <input type="checkbox" checked={pick.has(row.key)} onChange={() => onToggle(row.key)} />
                  <span className={`chip chip-${row.key}`}>{levelName(row.key)}</span> <span className="muted">{levelRange(row.key)}</span>
                </label>
              </th>
              <Cells s={row} />
            </tr>
          ))}</tbody>
          <tfoot>
            <tr>
              <th scope="row">{t('Selected', 'Izabrano')}</th>
              {chosen.length ? <Cells s={sum} /> : <td className="r muted" colSpan={6}>{t('Select at least one level', 'Izaberi bar jedan nivo')}</td>}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="hint">
        {noOdds
          ? t('The return for this period arrives after the next model training.', 'Povraćaj za ovaj period stiže posle sledećeg treniranja modela.')
          : <>
              {t(`Return: the same stake on every selected game with odds (${int(sum.bets)}), at closing odds.`, `Povraćaj: isti ulog na svaki izabrani meč sa kvotom (${int(sum.bets)}), po završnoj kvoti.`)}
              {need !== null && chosen.length ? <> {t('Breaking even takes about', 'Za nulu je potrebno oko')} <strong>{pct(need, 1)}</strong> {t('correct', 'pogodaka')}{r !== null ? (r > 0 ? t(', this selection is in profit.', ', izbor je u plusu.') : t(', this selection is at a loss.', ', izbor je u minusu.')) : '.'}</> : null}
            </>}
      </p>
    </div>
  );
}
