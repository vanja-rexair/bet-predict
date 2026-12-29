import { useMemo } from 'react';
import type { FbMarketInfo, FbPending } from '../../../../engine/src/football/types.ts';
import type { LiveGame } from '../../../../engine/src/football/live.ts';
import { settle } from '../../../../engine/src/football/markets.ts';
import { dayTime, pct } from '../../format.ts';
import { Section, Verdict } from '../../components/ui.tsx';
import { t } from '../../i18n/index.ts';
import { PickName } from './PickName.tsx';
import { useLive } from './useLive.ts';

function Status({ pick, live }: { pick: string; live: LiveGame | undefined }) {
  if (live?.state === 'off') return <>{t('Postponed or abandoned', 'Odložen ili prekinut')}</>;
  if (live?.state === 'in') return <>{live.halftime ? t('Half-time', 'Poluvreme') : `${t('Live', 'Uživo')} ${live.clock}`}</>;
  const hit = live?.state === 'done' ? settle(pick, live) : null;
  return hit === null ? <>{t('Waiting for the result', 'Čeka rezultat')}</> : <Verdict hit={hit} />;
}

/** Započeti mečevi bez zvanične ocene, da između početka i objave rezultata ne nestanu sa sajta. */
export function Pending({ list, markets }: { list: FbPending[]; markets: Map<string, FbMarketInfo> }) {
  const now = new Date().toISOString();
  const started = useMemo(() => list.filter((m) => m.start <= now).reverse(), [list, now.slice(0, 16)]);
  const { live, error } = useLive(started);
  if (!started.length) return null;
  return (
    <Section title={`${t('Waiting for the result', 'Čeka rezultat')} (${started.length})`} hint={t('Predictions locked before kick-off. They count towards the success rate once the result is recorded.', 'Prognoze zaključane pre početka meča. U uspešnost ulaze kad rezultat bude upisan.')}>
      {error && <p className="hint gap" role="status">{t('Live scores are not available right now.', 'Rezultati uživo trenutno nisu dostupni.')}</p>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>{t('Start', 'Početak')}</th><th>{t('Match', 'Meč')}</th><th className="r">{t('Score', 'Rezultat')}</th><th>{t('Decision', 'Odluka')}</th><th className="r">{t('Chance', 'Šansa')}</th><th>{t('Status', 'Status')}</th></tr></thead>
          <tbody>
            {started.map((m) => {
              const g = live.get(m.id), score = g && g.state !== 'off' ? g : null;
              return (
                <tr key={m.id}>
                  <td>{dayTime(m.start)}</td><td>{m.home} – {m.away}</td><td className="r">{score ? `${score.hg} : ${score.ag}` : '–'}</td>
                  <td><PickName id={m.pick} market={markets.get(m.pick)} home={m.home} away={m.away} score={score} /></td><td className="r">{pct(m.p)}</td><td><Status pick={m.pick} live={g} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
