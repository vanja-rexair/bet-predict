import { useMemo, useState } from 'react';
import type { TeamRow } from '../../../engine/src/types.ts';
import { useData } from '../api.ts';
import { num, pct, signed } from '../format.ts';
import { Loading, Section } from '../components/ui.tsx';
import { t } from '../i18n/index.ts';

type Key = 'net' | 'elo' | 'off' | 'def' | 'pace' | 'efg' | 'tov' | 'orb' | 'ftr' | 'w' | 'acc';
type Text = [en: string, sr: string];
const COLS: [Key, Text, Text, (t: TeamRow) => string, boolean][] = [
  ['w', ['Record', 'Skor'], ['Wins and losses', 'Pobede i porazi'], (t) => `${t.w}–${t.l}`, false],
  ['net', ['NetRtg', 'NetRtg'], ['Point margin per 100 possessions, adjusted for opponents', 'Razlika poena na 100 poseda, prilagođena protivnicima'], (t) => signed(t.net), false],
  ['off', ['OffRtg', 'OffRtg'], ['Points per 100 possessions', 'Poeni na 100 poseda'], (t) => num(t.off), false],
  ['def', ['DefRtg', 'DefRtg'], ['Points allowed per 100 possessions (lower is better)', 'Primljeni poeni na 100 poseda (manje je bolje)'], (t) => num(t.def), true],
  ['elo', ['Elo', 'Elo'], ['Elo rating', 'Elo rejting'], (t) => num(t.elo, 0), false],
  ['pace', ['Pace', 'Pace'], ['Possessions per 48 minutes', 'Poseda na 48 minuta'], (t) => num(t.pace), false],
  ['efg', ['eFG%', 'eFG%'], ['Effective field-goal percentage', 'Efektivni procenat šuta'], (t) => pct(t.efg, 1), false],
  ['tov', ['TOV%', 'TOV%'], ['Turnovers per possession (lower is better)', 'Izgubljene lopte po posedu (manje je bolje)'], (t) => pct(t.tov, 1), true],
  ['orb', ['OREB%', 'OREB%'], ['Offensive rebounding', 'Skok u napadu'], (t) => pct(t.orb, 1), false],
  ['ftr', ['FT Rate', 'FT Rate'], ['Free throws per field-goal attempt', 'Slobodna bacanja po šutu iz igre'], (t) => num(t.ftr, 2), false],
  ['acc', ['Correct', 'Pogođeno'], ["Prediction success rate in this team's games", 'Uspešnost predikcija u mečevima ovog tima'], (t) => (t.picks ? pct(t.hit / t.picks) : '–'), false],
];
const val = (t: TeamRow, k: Key) => (k === 'acc' ? (t.picks ? t.hit / t.picks : 0) : k === 'w' ? t.w / Math.max(1, t.w + t.l) : t[k]);

export function Teams() {
  const { data, error } = useData<{ rows: TeamRow[] }>('teams.json', 300_000);
  const [sort, setSort] = useState<{ k: Key; asc: boolean }>({ k: 'net', asc: false });
  const rows = useMemo(() => [...(data?.rows ?? [])].sort((a, b) => (val(a, sort.k) - val(b, sort.k)) * (sort.asc ? 1 : -1)), [data, sort]);
  if (!data) return <Loading error={error} />;
  return (
    <Section title={t('Team strength', 'Snaga timova')} hint={t("Values are the model's current estimate (recent games count more), so they differ from official season averages.", 'Vrednosti su trenutna procena modela (noviji mečevi vrede više), pa se razlikuju od zvaničnog proseka sezone.')}>
      <div className="table-wrap">
        <table>
          <thead><tr><th className="sticky">{t('Team', 'Tim')}</th>{COLS.map(([k, label, title, , asc]) => (
            <th key={k} className="r" aria-sort={sort.k === k ? (sort.asc ? 'ascending' : 'descending') : 'none'}>
              <button type="button" title={t(...title)} onClick={() => setSort(sort.k === k ? { k, asc: !sort.asc } : { k, asc })}>{t(...label)}{sort.k === k ? (sort.asc ? ' ↑' : ' ↓') : ''}</button>
            </th>
          ))}</tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id}><th scope="row" className="sticky">{r.name}</th>{COLS.map(([k, , , f]) => <td key={k} className="r">{f(r)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </Section>
  );
}
