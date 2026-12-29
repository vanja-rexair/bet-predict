import { useMemo, useState } from 'react';
import type { FbMatch, FbResults, FbStats, FbToday, FbRecord } from '../../../../engine/src/football/types.ts';
import { useData, useRefresh } from '../../api.ts';
import { count, dayTime, int, localDay, longDay, matches, money, num, odds, pct, shortDate, signed, time } from '../../format.ts';
import { Empty, Loading, RecordStrip, Section, Segmented, Verdict } from '../../components/ui.tsx';
import { Arbitrage } from './Arbitrage.tsx';
import { MatchCard } from './MatchCard.tsx';
import { useLive, withLive } from './useLive.ts';
import { canCancel } from './played.ts';
import { usePlayed } from './usePlayed.ts';
import { MyTickets } from './MyTickets.tsx';
import { Pending } from './Pending.tsx';
import { PickName } from './PickName.tsx';
import { combine, useTicket, type TicketItem } from './ticket.ts';
import { fairOdds, marketName, parseOdds } from './markets.ts';
import { getLang, t } from '../../i18n/index.ts';
import { leagueEn } from '../../i18n/engineText.ts';

type Tab = 'mecevi' | 'odigrani' | 'tiket' | 'odigrano' | 'arbitraza' | 'ucinak';
const TABS: [Tab, [en: string, sr: string]][] = [['mecevi', ['Matches', 'Mečevi']], ['odigrani', ['Results', 'Odigrani']], ['tiket', ['Ticket', 'Tiket']], ['odigrano', ['My bets', 'Moji tiketi']], ['arbitraza', ['Arbitrage', 'Arbitraža']], ['ucinak', ['Stats', 'Učinak']]];

/** Fudbal: podstranica je deo adrese (#/fudbal/tiket), da radi dugme nazad. */
export function FootballPage({ sub }: { sub: string }) {
  const tab = (TABS.find(([k]) => k === sub)?.[0] ?? 'odigrani') as Tab;
  const ticket = useTicket();
  return (
    <>
      <div className="fb-tabs">
        <Segmented label={t('Football', 'Fudbal')} value={tab} onChange={(v) => { location.hash = `#/fudbal/${v}`; }}
          options={TABS.map(([k, l]) => [k, k === 'tiket' && ticket.items.length ? `${t(...l)} (${ticket.items.length})` : t(...l)])} />
      </div>
      {tab === 'mecevi' && <Matches />}
      {tab === 'odigrani' && <Results />}
      {tab === 'tiket' && <Ticket />}
      {tab === 'odigrano' && <MyTickets />}
      {tab === 'arbitraza' && <Arbitrage />}
      {tab === 'ucinak' && <Performance />}
    </>
  );
}

const rec = (r: FbRecord, label = '') => ({ label, total: r.n, hit: r.hit, miss: r.n - r.hit, pct: r.n ? r.hit / r.n : 0, market: null, logLoss: 0, brier: 0,
  flat: r.bets ? { n: r.bets, hit: r.betHit, odds: r.oddsSum / r.bets, roi: r.wonOdds / r.bets - 1 } : undefined });

const leagueName = (x: { lg: string; country: string; league: string }) => t(leagueEn(x.lg, x.country, x.league), `${x.country}, ${x.league}`);

const NONE: FbMatch[] = [];

/** Kada su podaci napravljeni i dugme za proveru na zahtev. */
function RefreshBar({ at, error, reload }: { at: string; error: boolean; reload: () => Promise<void> }) {
  const { busy, checkedAt, refresh } = useRefresh(reload);
  return (
    <div className="bar-row">
      <span className="muted" role="status">{t('Data from', 'Podaci od')} {dayTime(at)}{error ? t(', no connection to the server', ', nema veze sa servisom') : checkedAt ? `, ${t('checked at', 'provereno u')} ${time(checkedAt)}` : ''}</span>
      <button type="button" className="btn" onClick={refresh} disabled={busy}>{busy ? t('Checking…', 'Proveravam…') : t('Check now', 'Proveri sada')}</button>
    </div>
  );
}

/** Uspešnost odluka zaključanih pre početka meča, bez simulacije. */
function LiveRecord() {
  const { data } = useData<FbStats>('fb-stats.json', 300_000);
  if (!data) return null;
  return (
    <Section title={t('Live record', 'Uspešnost uživo')} hint={t('Only decisions locked before kick-off, without simulation.', 'Samo odluke zaključane pre početka meča, bez simulacije.')}>
      {data.live.n ? <RecordStrip r={rec(data.live)} /> : <p className="muted">{t('No finished matches tracked live yet.', 'Još nema završenih mečeva praćenih uživo.')}</p>}
    </Section>
  );
}

function Matches() {
  const { data, error, reload } = useData<FbToday>('fb-today.json', 120_000);
  const { live, error: liveError, reload: reloadLive } = useLive(data?.matches ?? NONE);
  const ticket = useTicket();
  const [lg, setLg] = useState('');
  const [sure, setSure] = useState(false);
  const leagues = useMemo(() => [...new Map((data?.matches ?? []).map((m) => [m.lg, leagueName(m)]))].sort((a, b) => a[1].localeCompare(b[1], getLang())), [data]);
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
      <LiveRecord />
      <p className="hint gap">{t('Predictions use previous matches (recent ones count more), shots on target, home advantage, form and opponent strength. Odds do not affect the pick; each bet shows the lowest odds at which it pays off.', 'Prognoza gleda prethodne mečeve (noviji vrede više), udarce u okvir, domaći teren, formu i snagu protivnika. Kvote ne utiču na izbor; uz svaku igru piše najmanja kvota za koju se isplati.')}</p>
      <RefreshBar at={data.generatedAt} error={error} reload={async () => { await Promise.all([reload(), reloadLive()]); }} />
      {liveError && <p className="hint gap" role="status">{t('Live scores are not available right now.', 'Rezultati uživo trenutno nisu dostupni.')}</p>}
      <div className="filters">
        <label className="field">{t('League', 'Liga')}
          <select value={lg} onChange={(e) => setLg(e.target.value)}><option value="">{t('All leagues', 'Sve lige')}</option>{leagues.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        </label>
        <label className="level-pick"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> {t('Only decisions with a chance of 75% or more', 'Samo odluke sa šansom 75% i više')}</label>
      </div>
      {!days.length ? <Empty>{t('No scheduled matches for the selected filters. Fixtures are published two to three days ahead.', 'Nema zakazanih mečeva za izabrane filtere. Raspored izlazi dva do tri dana unapred.')}</Empty> : days.map((list) => (
        <section key={localDay(list[0].start)} className="day">
          <h2>{longDay(list[0].start)} <span className="muted">{matches(list.length)}</span></h2>
          <div className="grid-cards">{list.map((g) => <MatchCard key={g.id} g={withLive(g, live.get(g.id))} live={live.get(g.id)} markets={data.markets} ticket={ticket} />)}</div>
        </section>
      ))}
    </>
  );
}

function Results() {
  const { data, error, reload } = useData<FbResults>('fb-results.json', 300_000);
  const info = useData<FbToday>('fb-today.json', 600_000).data;
  const byId = useMemo(() => new Map((info?.markets ?? []).map((m) => [m.id, m])), [info]);
  const [src, setSrc] = useState<'all' | 'live' | 'test'>('live');
  const [res, setRes] = useState<'all' | 'hit' | 'miss'>('all');
  const [limit, setLimit] = useState(80);
  const base = useMemo(() => (data?.rows ?? []).filter((r) => src === 'all' || r.src === src), [data, src]);
  if (!data) return <Loading error={error} />;
  const rows = base.filter((r) => res === 'all' || r.hit === (res === 'hit'));
  const hit = base.filter((r) => r.hit).length;
  return (
    <>
      <RefreshBar at={data.generatedAt} error={error} reload={reload} />
      <Pending list={data.pending ?? []} markets={byId} />
      <div className="filters">
        <Segmented label={t('Source', 'Izvor')} value={src} onChange={setSrc} options={[['live', t('Live', 'Uživo')], ['test', t('Simulation', 'Simulacija')], ['all', t('All', 'Sve')]]} />
        <Segmented label={t('Result', 'Ishod')} value={res} onChange={setRes} options={[['all', t('All', 'Svi')], ['hit', t('Hits', 'Pogođeni')], ['miss', t('Misses', 'Promašeni')]]} />
      </div>
      <RecordStrip r={{ label: '', total: base.length, hit, miss: base.length - hit, pct: base.length ? hit / base.length : 0, market: null, logLoss: 0, brier: 0 }} />
      <p className="hint gap">{t('Live: prediction locked before kick-off. Simulation (last 60 days): for each match the model knew only earlier matches.', 'Uživo: prognoza zaključana pre početka meča. Simulacija (poslednjih 60 dana): model je za svaki meč znao samo ranije mečeve.')}</p>
      {!rows.length ? <Empty>{src === 'live' ? t('No finished matches tracked live yet.', 'Još nema završenih mečeva praćenih uživo.') : t('No matches for the selected filters.', 'Nema mečeva za izabrane filtere.')}</Empty> : (
        <div className="table-wrap">
          <table className="fb-results">
            <thead><tr><th>{t('Date', 'Datum')}</th><th>{t('Match', 'Meč')}</th><th className="r">{t('Score', 'Rezultat')}</th><th>{t('Decision', 'Odluka')}</th><th className="r">{t('Chance', 'Šansa')}</th><th>{t('Result', 'Ishod')}</th><th>{t('Source', 'Izvor')}</th></tr></thead>
            <tbody>
              {rows.slice(0, limit).map((r) => (
                <tr key={r.id} className={r.hit ? 'is-hit' : 'is-miss'}>
                  <td>{shortDate(r.date)}</td><td>{r.home} – {r.away}</td><td className="r">{r.hg} : {r.ag}</td><td><PickName id={r.pick} market={byId.get(r.pick)} home={r.home} away={r.away} score={r} /></td>
                  <td className="r">{pct(r.p)}</td><td><Verdict hit={r.hit} /></td><td className="muted">{r.src === 'live' ? t('Live', 'Uživo') : t('Simulation', 'Simulacija')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > limit && <button type="button" className="btn center" onClick={() => setLimit(limit + 150)}>{t('Show more', 'Prikaži još')}</button>}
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
  const ticket = useTicket();
  const { data } = useData<FbToday>('fb-today.json', 120_000);
  const byId = new Map((data?.markets ?? []).map((m) => [m.id, m]));
  const [stake, setStake] = useState(500);
  const { play } = usePlayed();
  const [played, setPlayed] = useState(false);
  const open = canCancel({ legs: ticket.items });
  const submit = () => {
    if (!stake || !canCancel({ legs: ticket.items })) return;
    play(ticket.items.map((x) => ({ matchId: x.matchId, market: x.market, home: x.home, away: x.away, start: x.start, p: x.p, odds: x.odds! })), stake);
    ticket.replace([]);
    setPlayed(true);
  };
  const c = combine(ticket.items);
  return (
    <>
      <p className="hint gap">{t('Add bets from the cards (the “Add to ticket” button) and enter your bookmaker’s odds. Chances multiply, so every extra match lowers the chance that the ticket wins.', 'Dodaj igre sa kartica (dugme „Na tiket“) i upiši kvote iz svoje kladionice. Šanse parova se množe, pa svaki novi par smanjuje šansu da tiket prođe.')}</p>
      {data && (
        <div className="filters">
          <span className="muted">{t('Suggested ticket from the safest decisions:', 'Predlog tiketa od najsigurnijih odluka:')}</span>
          {[2, 3, 4, 6].map((n) => <button key={n} type="button" className="preset" onClick={() => ticket.replace(suggest(data, n))}>{count(n, ['match', 'matches'], ['par', 'para', 'parova'])}</button>)}
          {ticket.items.length > 0 && <button type="button" className="preset" onClick={() => ticket.replace([])}>{t('Clear', 'Isprazni')}</button>}
        </div>
      )}
      {played && !ticket.items.length && <p className="note" role="status">{t('Ticket played in the simulation.', 'Tiket je odigran u simulaciji.')} <a href="#/fudbal/odigrano">{t('My bets', 'Moji tiketi')}</a></p>}
      {!ticket.items.length ? <Empty>{t('The ticket is empty.', 'Tiket je prazan.')}</Empty> : (
        <>
          <ul className="fb-ticket">
            {ticket.items.map((x) => (
              <li key={x.matchId}>
                <div>
                  <strong>{x.home} – {x.away}</strong>
                  <span className="muted small">{longDay(x.start)}, {time(x.start)}</span>
                  <span>{byId.has(x.market) ? marketName(byId.get(x.market), x.market) : x.name}: {t('chance', 'šansa')} <strong>{pct(x.p)}</strong>, {t('fair odds', 'fer kvota')} {odds(fairOdds(x.p))}</span>
                </div>
                <label className="field">{t('Odds', 'Kvota')}
                  <input inputMode="decimal" defaultValue={x.odds ? String(x.odds).replace('.', t('.', ',')) : ''} placeholder={odds(fairOdds(x.p))}
                    onBlur={(e) => ticket.setOdds(x.matchId, parseOdds(e.target.value))} aria-label={`${t('Odds for', 'Kvota za')} ${x.home} – ${x.away}`} />
                </label>
                <button type="button" className="preset" onClick={() => ticket.remove(x.matchId)} aria-label={`${t('Remove', 'Ukloni')} ${x.home} – ${x.away}`}>{t('Remove', 'Ukloni')}</button>
              </li>
            ))}
          </ul>
          <dl className="record fb-sum">
            <div><dt>{t('Matches', 'Parova')}</dt><dd>{ticket.items.length}</dd></div>
            <div><dt>{t('Chance to win', 'Šansa da prođe')}</dt><dd>{pct(c.p, c.p < 0.1 ? 1 : 0)}</dd></div>
            <div><dt>{t('Fair odds', 'Fer kvota')}</dt><dd>{odds(c.fair)}</dd></div>
            <div><dt>{t('Total odds', 'Ukupna kvota')}</dt><dd>{c.odds ? odds(c.odds) : '–'}</dd></div>
          </dl>
          <label className="field narrow">{t('Stake (RSD)', 'Uplata (din)')}
            <input inputMode="numeric" value={stake} onChange={(e) => setStake(Number(e.target.value.replace(/\D/g, '')) || 0)} />
          </label>
          {c.odds ? (
            <p className={`note${c.ev! < 0 ? ' fb-bad' : ''}`}>
              {t(
                `Payout ${money(Math.round(stake * c.odds))}, with a chance of ${pct(c.p, 1)}. On average a ticket like this ${c.ev! >= 0 ? 'wins' : 'loses'} ${money(Math.abs(Math.round(stake * c.ev!)))} (${signed(c.ev! * 100, 0)}%).`,
                `Dobitak ${money(Math.round(stake * c.odds))}, sa šansom ${pct(c.p, 1)}. Prosečno se po ovakvom tiketu ${c.ev! >= 0 ? 'dobija' : 'gubi'} ${money(Math.abs(Math.round(stake * c.ev!)))} (${signed(c.ev! * 100, 0)}%).`)}{' '}
              {c.ev! < 0
                ? t('The ticket odds are below the fair odds, so it does not pay off in the long run.', 'Kvota tiketa je manja od fer kvote, pa se na duže staze ne isplati.')
                : t('The ticket odds are above the fair odds.', 'Kvota tiketa je veća od fer kvote.')}
            </p>
          ) : <p className="hint">{t('Enter odds for all matches to calculate the payout and whether the ticket pays off.', 'Upiši kvote za sve parove da se izračuna dobitak i da li se tiket isplati.')}</p>}
          {c.odds && (open ? <button type="button" className="btn" disabled={!stake} onClick={submit}>{t('Play in simulation', 'Odigraj u simulaciji')}</button>
            : <p className="hint">{t('A match on the ticket has already started. Remove it to play the ticket.', 'Meč sa tiketa je već počeo. Ukloni ga da bi odigrao tiket.')}</p>)}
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
      <LiveRecord />
      <Section title={t('Simulation: final decision', 'Simulacija: konačna odluka')} hint={t(
        `Simulation since ${shortDate(data.from)}: for each match the model knew only earlier matches. The decision is the most likely bet with fair odds of at least 1.30.`,
        `Simulacija od ${shortDate(data.from)}: za svaki meč model je znao samo ranije mečeve. Odluka je najverovatnija igra čija je fer kvota bar 1,30.`)}>
        <RecordStrip r={rec(data.test)} />
      </Section>
      <Section title={t('Value bets', 'Igre sa vrednošću')} hint={t('Bets where the average bookmaker odds were at least 5% better than our estimate (1X2 and over/under 2.5 goals). This is the real test of whether the model beats the bookmakers.', 'Igre gde je prosečna kvota kladionica bila bar 5% bolja od naše šanse (1X2 i više/manje od 2,5 gola). Ovo je pravi test da li model pobeđuje kladionice.')}>
        <RecordStrip r={rec(data.value)} />
        <p className="note">{roi(data.value) < 0
          ? t(`Return ${signed(roi(data.value) * 100)}%: statistics alone do not beat bookmaker odds, because those already include news, injuries and line-ups. That is why odds are not part of the decision, and value bets are information only.`,
            `Povraćaj ${signed(roi(data.value) * 100)}%: statistika sama ne pobeđuje kvote kladionica, jer one već uračunavaju i vesti, povrede i sastave. Zato kvote ne ulaze u odluku, a igre sa vrednošću su samo informacija.`)
          : t(`Return ${signed(roi(data.value) * 100)}% in simulation.`, `Povraćaj ${signed(roi(data.value) * 100)}% u simulaciji.`)}</p>
        <p className="hint">{t(`1X2 accuracy (log loss, lower is better): model ${num(data.ll.model, 3)}, bookmaker odds ${num(data.ll.market, 3)}, over ${int(data.ll.n)} matches.`,
          `Tačnost 1X2 (log loss, manje je bolje): model ${num(data.ll.model, 3)}, kvote kladionica ${num(data.ll.market, 3)}, na ${int(data.ll.n)} mečeva.`)}</p>
      </Section>
      <Section title={t('Accuracy by bet', 'Tačnost po igrama')} hint={t('For each bet: the average chance the model gave and how often the bet actually won. When the numbers are close, the chances are fair and can be multiplied on a ticket.', 'Za svaku igru: prosečna šansa koju je model davao i koliko puta je igra stvarno prošla. Kad su brojevi bliski, šanse su poštene i mogu se množiti na tiketu.')}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>{t('Bet', 'Igra')}</th><th className="r">{t('Matches', 'Mečeva')}</th><th className="r">{t('Predicted', 'Predviđeno')}</th><th className="r">{t('Actual', 'Stvarno')}</th><th className="r">{t('When chance is 70%+', 'Kad je šansa 70%+')}</th></tr></thead>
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
      <Section title={t('By league', 'Po ligama')} hint={t('Success rate of the final decision in simulation.', 'Uspešnost konačne odluke u simulaciji.')}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>{t('League', 'Liga')}</th><th className="r">{t('Matches', 'Mečeva')}</th><th className="r">{t('Success rate', 'Uspešnost')}</th></tr></thead>
            <tbody>{data.leagues.map((l) => <tr key={l.lg}><td>{leagueName(l)}</td><td className="r">{int(l.rec.n)}</td><td className="r">{pct(l.rec.hit / l.rec.n, 1)}</td></tr>)}</tbody>
          </table>
        </div>
      </Section>
    </>
  );
}
