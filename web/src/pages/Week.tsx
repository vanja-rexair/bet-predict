import { useMemo, useState } from 'react';
import type { RecentGame } from '../../../engine/src/types.ts';
import { flat } from '../../../engine/src/market.ts';
import { useData } from '../api.ts';
import { localDay, longDay } from '../format.ts';
import { PastCard } from '../components/PastCard.tsx';
import { Empty, Loading, RecordStrip, Segmented } from '../components/ui.tsx';
import { t } from '../i18n/index.ts';

type Res = 'all' | 'hit' | 'miss';
/** Simulacija ponekad nema tačno vreme početka, pa se tada koristi datum. */
const when = (g: RecentGame) => (g.start.includes('T') ? g.start : `${g.date}T20:00:00`);

export function Week() {
  const { data, error } = useData<{ rows: RecentGame[] }>('recent.json', 60_000);
  const [res, setRes] = useState<Res>('all');
  const rows = data?.rows ?? [];
  const days = useMemo(() => {
    const m = new Map<string, RecentGame[]>();
    for (const g of rows) if (res === 'all' || g.hit === (res === 'hit')) m.set(localDay(when(g)), [...(m.get(localDay(when(g))) ?? []), g]);
    return [...m.values()];
  }, [rows, res]);
  if (!data) return <Loading error={error} />;
  const hit = rows.filter((r) => r.hit).length;
  const sim = rows.some((r) => r.src === 'test');
  return (
    <>
      <div className="record-wrap">
        <RecordStrip r={{ flat: flat(rows), label: '', total: rows.length, hit, miss: rows.length - hit, pct: rows.length ? hit / rows.length : 0, market: null, logLoss: 0, brier: 0 }} />
        <p className="hint">{t('The final decision before tip-off counts: the recommended side or, with no recommendation, the last pick.', 'Računa se konačna odluka pre početka meča: preporučena strana, a bez preporuke poslednji izbor.')}
          {sim && t(' Cards marked Simulation are games from before the app was launched: the model predicted them afterwards, using only earlier data.', ' Kartice sa oznakom Simulacija su mečevi pre puštanja aplikacije: model ih je predvideo naknadno, samo iz ranijih podataka.')}</p>
        <Segmented label={t('Result', 'Ishod')} value={res} onChange={setRes} options={[['all', t('All', 'Svi')], ['hit', t('Hits', 'Pogođeni')], ['miss', t('Misses', 'Promašeni')]]} />
      </div>
      {!days.length ? <Empty>{t('No finished games in the last 7 days.', 'Nema završenih mečeva u poslednjih 7 dana.')}</Empty> : days.map((list) => (
        <section key={localDay(when(list[0]))} className="day">
          <h2>{longDay(when(list[0]))} <span className="muted">{t(`${list.filter((g) => g.hit).length} of ${list.length} correct`, `${list.filter((g) => g.hit).length} od ${list.length} pogođeno`)}</span></h2>
          <div className="grid-cards">{list.map((g) => <PastCard key={g.id} g={g} />)}</div>
        </section>
      ))}
    </>
  );
}
