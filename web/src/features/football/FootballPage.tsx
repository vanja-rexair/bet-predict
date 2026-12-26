import { useMemo, useState } from 'react';
import type { FbMatch, FbResults, FbStats, FbToday, FbRecord } from '../../../../engine/src/football/types.ts';
import { useData, useRefresh } from '../../api.ts';
import { dayTime, int, localDay, longDay, odds, pct, plural, shortDate, signed, time } from '../../format.ts';
import { Empty, Loading, RecordStrip, Section, Segmented, Verdict } from '../../components/ui.tsx';
import { MatchCard } from './MatchCard.tsx';
import { useLive, withLive } from './useLive.ts';
import { PickName } from './PickName.tsx';
import { combine, useTicket, type TicketItem } from './ticket.ts';
import { fairOdds, marketName } from './markets.ts';

type Tab = 'mecevi' | 'odigrani' | 'tiket' | 'ucinak';
const TABS: [Tab, string][] = [['mecevi', 'Mečevi'], ['odigrani', 'Odigrani'], ['tiket', 'Tiket'], ['ucinak', 'Učinak']];

/** Fudbal: podstranica je deo adrese (#/fudbal/tiket), da radi dugme nazad. */
export function FootballPage({ sub }: { sub: string }) {
  const tab = (TABS.find(([k]) => k === sub)?.[0] ?? 'mecevi');
  const t = useTicket();
  return (
    <>
      <div className="fb-tabs">
        <Segmented label="Fudbal" value={tab} onChange={(v) => { location.hash = `#/fudbal/${v}`; }}
          options={TABS.map(([k, l]) => [k, k === 'tiket' && t.items.length ? `${l} (${t.items.length})` : l])} />
      </div>
      {tab === 'mecevi' && <Matches />}
      {tab === 'odigrani' && <Results />}
      {tab === 'tiket' && <Ticket />}
      {tab === 'ucinak' && <Performance />}
    </>
  );
}

const rec = (r: FbRecord, label = '') => ({ label, total: r.n, hit: r.hit, miss: r.n - r.hit, pct: r.n ? r.hit / r.n : 0, market: null, logLoss: 0, brier: 0,
  flat: r.bets ? { n: r.bets, hit: r.betHit, odds: r.oddsSum / r.bets, roi: r.wonOdds / r.bets - 1 } : undefined });

const NONE: FbMatch[] = [];

/** Kada su podaci napravljeni i dugme za proveru na zahtev. */
function RefreshBar({ at, error, reload }: { at: string; error: boolean; reload: () => Promise<void> }) {
  const { busy, checkedAt, refresh } = useRefresh(reload);
  return (
    <div className="bar-row">
      <span className="muted" role="status">Podaci od {dayTime(at)}{error ? ', nema veze sa servisom' : checkedAt ? `, provereno u ${time(checkedAt)}` : ''}</span>
      <button type="button" className="btn" onClick={refresh} disabled={busy}>{busy ? 'Proveravam…' : 'Proveri sada'}</button>
    </div>
  );
}

function Matches() {
  const { data, error, reload } = useData<FbToday>('fb-today.json', 120_000);
  const { live, error: liveError, reload: reloadLive } = useLive(data?.matches ?? NONE);
  const t = useTicket();
  const [lg, setLg] = useState('');
  const [sure, setSure] = useState(false);
  const leagues = useMemo(() => [...new Map((data?.matches ?? []).map((m) => [m.lg, `${m.country}, ${m.league}`]))].sort((a, b) => a[1].localeCompare(b[1], 'sr')), [data]);
  const days = useMemo(() => {
    const m = new Map<string, NonNullable<typeof data>['matches']>();
    for (const g of data?.matches ?? []) {
      if ((lg && g.lg !== lg) || (sure && (!g.reliable || g.pick.p < 0.75))) continue;
      const k = localDay(g.start);
      m.set(k, [...(m.get(k) ?? []), g]);
    }
    return [...m.values()];
  }, [data, lg, sure]);
  if (!data) return <Loading error={error} />;
  return (
    <>
      <p className="hint gap">Prognoza gleda prethodne mečeve (noviji vrede više), udarce u okvir, domaći teren, formu i snagu protivnika. Kvote ne utiču na izbor; uz svaku igru piše najmanja kvota za koju se isplati.</p>
      <RefreshBar at={data.generatedAt} error={error} reload={async () => { await Promise.all([reload(), reloadLive()]); }} />
      {liveError && <p className="hint gap" role="status">Rezultati uživo trenutno nisu dostupni.</p>}
      <div className="filters">
        <label className="field">Liga
          <select value={lg} onChange={(e) => setLg(e.target.value)}><option value="">Sve lige</option>{leagues.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        </label>
        <label className="level-pick"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> Samo odluke sa šansom 75% i više</label>
      </div>
      {!days.length ? <Empty>Nema zakazanih mečeva za izabrane filtere. Raspored izlazi dva do tri dana unapred.</Empty> : days.map((list) => (
        <section key={localDay(list[0].start)} className="day">
          <h2>{longDay(list[0].start)} <span className="muted">{list.length} {plural(list.length, 'meč', 'meča', 'mečeva')}</span></h2>
          <div className="grid-cards">{list.map((g) => <MatchCard key={g.id} g={withLive(g, live.get(g.id))} live={live.get(g.id)} markets={data.markets} t={t} />)}</div>
        </section>
      ))}
    </>
  );
}

function Results() {
  const { data, error, reload } = useData<FbResults>('fb-results.json', 300_000);
  const info = useData<FbToday>('fb-today.json', 600_000).data;
  const byId = useMemo(() => new Map((info?.markets ?? []).map((m) => [m.id, m])), [info]);
  const [src, setSrc] = useState<'all' | 'live' | 'test'>('all');
  const [res, setRes] = useState<'all' | 'hit' | 'miss'>('all');
  const [limit, setLimit] = useState(80);
  const base = useMemo(() => (data?.rows ?? []).filter((r) => src === 'all' || r.src === src), [data, src]);
  if (!data) return <Loading error={error} />;
  const rows = base.filter((r) => res === 'all' || r.hit === (res === 'hit'));
  const hit = base.filter((r) => r.hit).length;
  return (
    <>
      <RefreshBar at={data.generatedAt} error={error} reload={reload} />
      <div className="filters">
        <Segmented label="Izvor" value={src} onChange={setSrc} options={[['all', 'Sve'], ['live', 'Uživo'], ['test', 'Simulacija']]} />
        <Segmented label="Ishod" value={res} onChange={setRes} options={[['all', 'Svi'], ['hit', 'Pogođeni'], ['miss', 'Promašeni']]} />
      </div>
      <RecordStrip r={{ label: '', total: base.length, hit, miss: base.length - hit, pct: base.length ? hit / base.length : 0, market: null, logLoss: 0, brier: 0 }} />
      <p className="hint gap">Uživo: prognoza zaključana pre početka meča. Simulacija (poslednjih 60 dana): model je za svaki meč znao samo ranije mečeve.</p>
      {!rows.length ? <Empty>{src === 'live' ? 'Još nema završenih mečeva praćenih uživo.' : 'Nema mečeva za izabrane filtere.'}</Empty> : (
        <div className="table-wrap">
          <table className="fb-results">
            <thead><tr><th>Datum</th><th>Meč</th><th className="r">Rezultat</th><th>Odluka</th><th className="r">Šansa</th><th>Ishod</th><th>Izvor</th></tr></thead>
            <tbody>
              {rows.slice(0, limit).map((r) => (
                <tr key={r.id} className={r.hit ? 'is-hit' : 'is-miss'}>
                  <td>{shortDate(r.date)}</td><td>{r.home} – {r.away}</td><td className="r">{r.hg} : {r.ag}</td><td><PickName id={r.pick} market={byId.get(r.pick)} home={r.home} away={r.away} score={r} /></td>
                  <td className="r">{pct(r.p)}</td><td><Verdict hit={r.hit} /></td><td className="muted">{r.src === 'live' ? 'Uživo' : 'Simulacija'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > limit && <button type="button" className="btn center" onClick={() => setLimit(limit + 150)}>Prikaži još</button>}
    </>
  );
}

/** Predlog tiketa: najsigurnije odluke iz rasporeda, po jedna po meču. */
function suggest(data: FbToday, n: number): TicketItem[] {
  const byId = new Map(data.markets.map((m) => [m.id, m]));
  return data.matches.filter((g) => !g.locked && g.reliable).sort((a, b) => b.pick.p - a.pick.p).slice(0, n)
    .map((g) => ({ matchId: g.id, market: g.pick.id, name: marketName(byId.get(g.pick.id), g.pick.id), home: g.home, away: g.away, start: g.start, p: g.pick.p, odds: g.pick.odds }));
}

function Ticket() {
  const t = useTicket();
  const { data } = useData<FbToday>('fb-today.json', 120_000);
  const [stake, setStake] = useState(500);
  const c = combine(t.items);
  const parse = (v: string) => { const x = Number(v.replace(',', '.')); return Number.isFinite(x) && x > 1 ? x : null; };
  return (
    <>
      <p className="hint gap">Dodaj igre sa kartica (dugme „Na tiket“) i upiši kvote iz svoje kladionice. Šanse parova se množe, pa svaki novi par smanjuje šansu da tiket prođe.</p>
      {data && (
        <div className="filters">
          <span className="muted">Predlog tiketa od najsigurnijih odluka:</span>
          {[2, 3, 4, 6].map((n) => <button key={n} type="button" className="preset" onClick={() => t.replace(suggest(data, n))}>{n} {plural(n, 'par', 'para', 'parova')}</button>)}
          {t.items.length > 0 && <button type="button" className="preset" onClick={() => t.replace([])}>Isprazni</button>}
        </div>
      )}
      {!t.items.length ? <Empty>Tiket je prazan.</Empty> : (
        <>
          <ul className="fb-ticket">
            {t.items.map((x) => (
              <li key={x.matchId}>
                <div>
                  <strong>{x.home} – {x.away}</strong>
                  <span className="muted small">{longDay(x.start)}, {time(x.start)}</span>
                  <span>{x.name}: šansa <strong>{pct(x.p)}</strong>, fer kvota {odds(fairOdds(x.p))}</span>
                </div>
                <label className="field">Kvota
                  <input inputMode="decimal" defaultValue={x.odds ? String(x.odds).replace('.', ',') : ''} placeholder={odds(fairOdds(x.p))}
                    onBlur={(e) => t.setOdds(x.matchId, parse(e.target.value))} aria-label={`Kvota za ${x.home} – ${x.away}`} />
                </label>
                <button type="button" className="preset" onClick={() => t.remove(x.matchId)} aria-label={`Ukloni ${x.home} – ${x.away}`}>Ukloni</button>
              </li>
            ))}
          </ul>
          <dl className="record fb-sum">
            <div><dt>Parova</dt><dd>{t.items.length}</dd></div>
            <div><dt>Šansa da prođe</dt><dd>{pct(c.p, c.p < 0.1 ? 1 : 0)}</dd></div>
            <div><dt>Fer kvota</dt><dd>{odds(c.fair)}</dd></div>
            <div><dt>Ukupna kvota</dt><dd>{c.odds ? odds(c.odds) : '–'}</dd></div>
          </dl>
          <label className="field narrow">Uplata (din)
            <input inputMode="numeric" value={stake} onChange={(e) => setStake(Number(e.target.value.replace(/\D/g, '')) || 0)} />
          </label>
          {c.odds ? (
            <p className={`note${c.ev! < 0 ? ' fb-bad' : ''}`}>
              Dobitak {int(Math.round(stake * c.odds))} din, sa šansom {pct(c.p, 1)}. Prosečno se po ovakvom tiketu
              {c.ev! >= 0 ? ' dobija' : ' gubi'} {int(Math.abs(Math.round(stake * c.ev!)))} din ({signed(c.ev! * 100, 0)}%).
              {c.ev! < 0 ? ' Kvota tiketa je manja od fer kvote, pa se na duže staze ne isplati.' : ' Kvota tiketa je veća od fer kvote.'}
            </p>
          ) : <p className="hint">Upiši kvote za sve parove da se izračuna dobitak i da li se tiket isplati.</p>}
        </>
      )}
    </>
  );
}

function Performance() {
  const { data, error } = useData<FbStats>('fb-stats.json', 600_000);
  const info = useData<FbToday>('fb-today.json', 600_000).data;
  if (!data) return <Loading error={error} />;
  const byId = new Map((info?.markets ?? []).map((m) => [m.id, m]));
  const roi = (r: FbRecord) => (r.bets ? r.wonOdds / r.bets - 1 : 0);
  return (
    <>
      <Section title="Konačna odluka" hint={`Simulacija od ${shortDate(data.from)}: za svaki meč model je znao samo ranije mečeve. Odluka je najverovatnija igra čija je fer kvota bar 1,30.`}>
        <RecordStrip r={rec(data.test)} />
        <h4>Uživo (zaključano pre početka meča)</h4>
        {data.live.n ? <RecordStrip r={rec(data.live)} /> : <p className="muted">Još nema završenih mečeva praćenih uživo.</p>}
      </Section>
      <Section title="Igre sa vrednošću" hint="Igre gde je prosečna kvota kladionica bila bar 5% bolja od naše šanse (1X2 i više/manje od 2,5 gola). Ovo je pravi test da li model pobeđuje kladionice.">
        <RecordStrip r={rec(data.value)} />
        <p className="note">{roi(data.value) < 0
          ? `Povraćaj ${signed(roi(data.value) * 100)}%: statistika sama ne pobeđuje kvote kladionica, jer one već uračunavaju i vesti, povrede i sastave. Zato kvote ne ulaze u odluku, a igre sa vrednošću su samo informacija.`
          : `Povraćaj ${signed(roi(data.value) * 100)}% u simulaciji.`}</p>
        <p className="hint">Tačnost 1X2 (log loss, manje je bolje): model {String(data.ll.model).replace('.', ',')}, kvote kladionica {String(data.ll.market).replace('.', ',')}, na {int(data.ll.n)} mečeva.</p>
      </Section>
      <Section title="Tačnost po igrama" hint="Za svaku igru: prosečna šansa koju je model davao i koliko puta je igra stvarno prošla. Kad su brojevi bliski, šanse su poštene i mogu se množiti na tiketu.">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Igra</th><th className="r">Mečeva</th><th className="r">Predviđeno</th><th className="r">Stvarno</th><th className="r">Kad je šansa 70%+</th></tr></thead>
            <tbody>
              {data.markets.map((m) => (
                <tr key={m.id}>
                  <td>{marketName(byId.get(m.id), m.id)}</td><td className="r">{int(m.n)}</td><td className="r">{pct(m.avgP, 1)}</td><td className="r">{pct(m.rate, 1)}</td>
                  <td className="r">{m.sureN >= 30 ? `${pct(m.sureHit / m.sureN, 1)} (${int(m.sureN)})` : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Section title="Po ligama" hint="Uspešnost konačne odluke u simulaciji.">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Liga</th><th className="r">Mečeva</th><th className="r">Uspešnost</th></tr></thead>
            <tbody>{data.leagues.map((l) => <tr key={l.lg}><td>{l.country}, {l.league}</td><td className="r">{int(l.rec.n)}</td><td className="r">{pct(l.rec.hit / l.rec.n, 1)}</td></tr>)}</tbody>
          </table>
        </div>
      </Section>
    </>
  );
}
