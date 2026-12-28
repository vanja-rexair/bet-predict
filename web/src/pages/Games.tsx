import { useMemo, useState } from 'react';
import type { GameView, HistoryRow, Stats } from '../../../engine/src/types.ts';
import { getBudget, useData, useRefresh } from '../api.ts';
import { games, localDay, longDay, money, num, time } from '../format.ts';
import { GameCard } from '../components/GameCard.tsx';
import { Empty, Loading, RecordStrip, Segmented } from '../components/ui.tsx';
import { LevelTable, useLevelPick } from '../components/LevelTable.tsx';
import { levelRows, statsRows } from '../levels.ts';
import { HistoryTable } from '../components/HistoryTable.tsx';
import { t } from '../i18n/index.ts';

type Scope = 'live' | 'season' | 'all';

export function Games() {
  const { data, error, reload } = useData<{ generatedAt: string; games: GameView[] }>('today.json', 45_000);
  const stats = useData<Stats>('stats.json', 300_000).data;
  const hist = useData<{ rows: HistoryRow[] }>('history.json', 300_000).data;
  const [scope, setScope] = useState<Scope>('season');
  const { busy, refresh } = useRefresh(reload);
  const days = useMemo(() => {
    const m = new Map<string, GameView[]>();
    for (const g of data?.games ?? []) {
      const k = localDay(g.start);
      m.set(k, [...(m.get(k) ?? []), g]);
    }
    return [...m.values()];
  }, [data]);
  const levels = useMemo(() => {
    if (scope === 'all') return stats ? statsRows(stats) : null;
    if (!hist) return null;
    return levelRows(hist.rows.filter((r) => scope === 'season' || r.src === 'live').map((r) => ({ c: Math.max(r.p, 1 - r.p), hit: r.hit, odds: r.odds })));
  }, [scope, stats, hist]);
  // Odigrani mečevi za izabrani period; history.json pokriva samo tekuću sezonu.
  const played = useMemo(() => (hist && scope !== 'all' ? hist.rows.filter((r) => scope === 'season' || r.src === 'live') : []), [hist, scope]);
  const { pick, toggle, setAll } = useLevelPick();
  const rec = stats && (scope === 'live' ? stats.live : scope === 'season' ? stats.season : stats.overall);
  return (
    <>
      {stats?.staking && !stats.betProven && (
        <p className="note gap">{t(
          `Suggested stakes assume a budget of ${money(getBudget())} (change it in settings). In simulation, every 100 RSD staked ${stats.staking.roi < 0 ? 'lost' : 'earned'} ${num(Math.abs(stats.staking.roi) * 100)} RSD, so follow them on paper for now.`,
          `Predlozi uloga su za budžet od ${money(getBudget())} (menja se u podešavanjima). U simulaciji su svakih 100 uloženih dinara ${stats.staking.roi < 0 ? 'izgubila' : 'donela'} ${num(Math.abs(stats.staking.roi) * 100)} din, pa ih zasad prati na papiru.`)}</p>
      )}
      {rec && (
        <div className="record-wrap">
          <Segmented label="Period" value={scope} onChange={setScope} options={[['live', t('Live', 'Uživo')], ['season', t('This season', 'Ova sezona')], ['all', t('Since 2018/19', 'Od 2018/19')]]} />
          <div className="record-row">
            <div><RecordStrip r={rec} /></div>
            {levels && <LevelTable rows={levels} pick={pick} onToggle={toggle} onPreset={setAll} />}
          </div>
          <p className="hint">{scope === 'live'
            ? t('Only predictions locked before tip-off, since the app was launched.', 'Samo predikcije zaključane pre početka meča, od puštanja aplikacije.')
            : t('Simulation: for each game the model used only data from before that game.', 'Simulacija: za svaki meč model je koristio samo podatke od pre tog meča.')}</p>
        </div>
      )}
      <div className="bar-row">
        <span className="muted">{data ? `${t('Updated at', 'Ažurirano u')} ${time(data.generatedAt)}` : ''}{error && data ? t(', no connection to the server', ', nema veze sa servisom') : ''}</span>
        <button type="button" className="btn" onClick={refresh} disabled={busy}>{busy ? t('Checking…', 'Proveravam…') : t('Check now', 'Proveri sada')}</button>
      </div>
      {!data ? <Loading error={error} /> : !days.length ? <Empty>{t('No games scheduled in the next two days.', 'Nema zakazanih mečeva u naredna dva dana.')}</Empty> : days.map((list) => (
        <section key={localDay(list[0].start)} className="day">
          <h2>{longDay(list[0].start)} <span className="muted">{games(list.length)}</span></h2>
          <div className="grid-cards">{list.map((g) => <GameCard key={g.id} g={g} past={stats?.highlight ?? null} proven={stats?.betProven ?? false} />)}</div>
        </section>
      ))}
      {scope !== 'all' && hist && (
        <section className="day">
          <h2>{t('Played games', 'Odigrani mečevi')} <span className="muted">{games(played.length)}, {played.filter((r) => r.hit).length} {t('correct', 'pogođeno')}</span></h2>
          {!played.length ? <Empty>{scope === 'live' ? t('No finished games with a live locked prediction yet.', 'Još nema završenih mečeva sa prognozom zaključanom uživo.') : t('No games played this season yet.', 'Još nema odigranih mečeva ove sezone.')}</Empty> : <HistoryTable key={scope} rows={played} />}
        </section>
      )}
    </>
  );
}
