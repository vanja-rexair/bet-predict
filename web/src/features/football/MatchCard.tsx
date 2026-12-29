import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { FbMarketInfo, FbMatch, FbPick, FbTeamStats } from '../../../../engine/src/football/types.ts';
import type { LiveGame } from '../../../../engine/src/football/live.ts';
import { num, odds, pct, shortDate, signed, time } from '../../format.ts';
import { Chip, Verdict } from '../../components/ui.tsx';
import { fairOdds, groupName, marketLabel, marketName } from './markets.ts';
import { PickName } from './PickName.tsx';
import { QuickBet } from './QuickBet.tsx';
import { useTicket, type TicketItem } from './ticket.ts';
import { t } from '../../i18n/index.ts';
import { leagueEn } from '../../i18n/engineText.ts';

type Ticket = ReturnType<typeof useTicket>;

function item(g: FbMatch, id: string, name: string, p: number, bookOdds: number | null): TicketItem {
  return { matchId: g.id, market: id, name, home: g.home, away: g.away, start: g.start, p, odds: bookOdds };
}
/** Kvota kladionice postoji samo za 1X2 i više/manje od 2,5 gola. */
function bookOdds(g: FbMatch, id: string): number | null {
  const o = g.odds;
  return id === '1' ? o.oh : id === 'X' ? o.od : id === '2' ? o.oa : id === 'UG 3+' ? o.oo : id === 'UG 0-2' ? o.ou : null;
}

/** Dugme koje dodaje igru na tiket ili je skida. */
function AddButton({ g, id, name, p, ticket }: { g: FbMatch; id: string; name: string; p: number; ticket: Ticket }) {
  const on = ticket.has(g.id, id);
  return (
    <button type="button" className={`fb-add${on ? ' on' : ''}`} aria-pressed={on} onClick={() => ticket.toggle(item(g, id, name, p, bookOdds(g, id)))}>
      {on ? t('On ticket', 'Na tiketu') : t('Add to ticket', 'Na tiket')}
    </button>
  );
}

function Form({ s }: { s: FbTeamStats }) {
  if (!s.form.length) return <span className="muted">{t('no matches', 'nema mečeva')}</span>;
  return (
    <span className="fb-form">
      {s.form.map((f) => {
        const r = f.gf > f.ga ? 'W' : f.gf === f.ga ? 'D' : 'L';
        const label = r === 'W' ? t('win', 'pobeda') : r === 'D' ? t('draw', 'nerešeno') : t('loss', 'poraz');
        return <span key={f.date + f.opp} className={`fb-r fb-${r}`} title={`${shortDate(f.date)} ${f.home ? t('vs', 'protiv') : t('at', 'kod')} ${f.opp} ${f.gf}:${f.ga}`}>
          <span aria-hidden="true">{t(r, r === 'W' ? 'P' : r === 'D' ? 'N' : 'I')}</span><span className="sr-only">{label} {f.gf}:{f.ga} {t('against', 'protiv')} {f.opp}</span>
        </span>;
      })}
    </span>
  );
}

/** Mesto na tabeli. */
const place = (n: number) => t(`#${n}`, `${n}.`);

function StatsTable({ g }: { g: FbMatch }) {
  const h = g.home_, a = g.away_;
  const rows: [string, string, string][] = [
    [t('League position', 'Mesto na tabeli'), h.pos ? place(h.pos) : '–', a.pos ? place(a.pos) : '–'],
    [t('Points (played)', 'Bodovi (mečeva)'), `${h.pts} (${h.played})`, `${a.pts} (${a.played})`],
    [t('Season goals', 'Gol razlika u sezoni'), `${h.gf}:${h.ga}`, `${a.gf}:${a.ga}`],
    [t('Scored / conceded (last 10)', 'Dato / primljeno (posl. 10)'), `${num(h.last.gf, 1)} / ${num(h.last.ga, 1)}`, `${num(a.last.gf, 1)} / ${num(a.last.ga, 1)}`],
  ];
  if (h.last.sot !== null && a.last.sot !== null) rows.push([t('Shots on target (last 10)', 'Udarci u okvir (posl. 10)'), `${num(h.last.sot, 1)} / ${num(h.last.sotA ?? 0, 1)}`, `${num(a.last.sot, 1)} / ${num(a.last.sotA ?? 0, 1)}`]);
  if (h.last.xg !== null && a.last.xg !== null) rows.push([t('xG for / against (last 10)', 'xG za / protiv (posl. 10)'), `${num(h.last.xg, 2)} / ${num(h.last.xgA ?? 0, 2)}`, `${num(a.last.xg, 2)} / ${num(a.last.xgA ?? 0, 2)}`]);
  return (
    <div className="table-wrap">
      <table className="fb-stats">
        <thead><tr><th>{t('Statistic', 'Statistika')}</th><th className="r">{g.home}</th><th className="r">{g.away}</th></tr></thead>
        <tbody>{rows.map(([k, x, y]) => <tr key={k}><td>{k}</td><td className="r">{x}</td><td className="r">{y}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

/** Sve igre po grupama, sa šansom i poštenom kvotom. */
function AllMarkets({ g, markets, ticket }: { g: FbMatch; markets: FbMarketInfo[]; ticket: Ticket }) {
  const groups = new Map<string, FbMarketInfo[]>();
  for (const m of markets) if (g.probs[m.id] !== undefined) groups.set(m.group, [...(groups.get(m.group) ?? []), m]);
  return (
    <div className="fb-groups" role="region" aria-label={t('All markets', 'Sve igre')} tabIndex={0}>
      {[...groups].map(([name, list]) => (
        <div key={name}>
          <h4>{groupName(name)}</h4>
          <ul className="fb-markets">
            {list.map((m) => {
              const p = g.probs[m.id], bo = bookOdds(g, m.id);
              return (
                <li key={m.id}>
                  <span className="fb-m-label">{marketLabel(m)}</span>
                  <span className="fb-m-p">{pct(p)}</span>
                  <span className="fb-m-odd">{t('fair', 'fer')} {odds(fairOdds(p))}{bo ? <>, {t('odds', 'kvota')} {odds(bo)}</> : null}</span>
                  {!g.locked && <AddButton g={g} id={m.id} name={marketName(m, m.id)} p={p} ticket={ticket} />}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function PickBlock({ g, pick, markets, ticket }: { g: FbMatch; pick: FbPick; markets: Map<string, FbMarketInfo>; ticket: Ticket }) {
  const name = marketName(markets.get(pick.id), pick.id);
  return (
    <div className="decision">
      <p className="decision-main">
        <span><span className="decision-label">{t('Our decision', 'Naša odluka')}</span><strong><PickName id={pick.id} market={markets.get(pick.id)} home={g.home} away={g.away} score={g.result} /></strong></span>
        {!g.locked && <AddButton g={g} id={pick.id} name={name} p={pick.p} ticket={ticket} />}
      </p>
      <p className="decision-meta">
        <span>{t('chance', 'šansa')} <strong>{pct(pick.p)}</strong></span>
        <span>{t('bet if odds are at least', 'igraj ako je kvota bar')} <strong>{odds(fairOdds(pick.p))}</strong></span>
        {pick.odds && <span>{t('average odds', 'prosečna kvota')} <strong>{odds(pick.odds)}</strong></span>}
        <Chip c={pick.p} />
      </p>
      {!g.locked && <QuickBet g={g} />}
    </div>
  );
}

export function MatchCard({ g, live, markets, ticket }: { g: FbMatch; live?: LiveGame; markets: FbMarketInfo[]; ticket: Ticket }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const card = useRef<HTMLElement>(null);
  // Dugme je na dnu: posle zatvaranja kartica bi inače ostala iznad vidljivog dela ekrana.
  const toggle = () => {
    flushSync(() => setOpen(!open));
    if (open) card.current?.scrollIntoView({ block: 'nearest' });
  };
  const byId = new Map(markets.map((m) => [m.id, m]));
  const r = g.result;
  const playing = !r && live?.state === 'in' ? live : null;
  const score = r ?? playing;
  const cls = r && r.hit !== null ? (r.hit ? ' is-hit' : ' is-miss') : '';
  // Najverovatnije igre koje još imaju smisla (poštena kvota bar 1,10), bez konačne odluke.
  const top = Object.entries(g.probs).filter(([k, p]) => k !== g.pick.id && p <= 0.91 && p >= 0.5).sort((x, y) => y[1] - x[1]).slice(0, 5);
  return (
    <article ref={card} className={`card fb-card${cls}`}>
      <header className="card-head">
        {r && r.hit !== null ? <Verdict hit={r.hit} />
          : playing ? <span className="live"><i aria-hidden="true" />{playing.halftime ? t('Half-time', 'Poluvreme') : `${t('Live', 'Uživo')} ${playing.clock}`}</span> : <time dateTime={g.start}>{time(g.start)}</time>}
        <span>{t(leagueEn(g.lg, g.country, g.league), `${g.country}, ${g.league}`)}</span>
        {r && r.hit === null && <span className="tag">{t('Finished, no half-time data', 'Završen, nema podataka o poluvremenu')}</span>}
        {g.locked && !score && <span className="tag">{live?.state === 'off' ? t('Postponed or abandoned', 'Odložen ili prekinut') : t('Started, waiting for the result', 'Počeo, čeka rezultat')}</span>}
      </header>
      {([[g.home, g.home_, g.lh, score?.hg], [g.away, g.away_, g.la, score?.ag]] as const).map(([name, s, xg, goals]) => (
        <div key={name} className="team">
          <span className="team-name">{name}{s.pos ? <span className="muted"> ({place(s.pos)})</span> : null}</span>
          <Form s={s} />
          {goals !== undefined ? <span className="score">{goals}</span> : <span className="prob" title={t('Expected goals', 'Očekivani golovi')}>{num(xg, 1)}</span>}
        </div>
      ))}
      <p className="fb-1x2">
        {(['1', 'X', '2'] as const).map((k) => (
          <span key={k}><span className="muted">{k}</span> <strong>{pct(g.probs[k])}</strong>{bookOdds(g, k) ? <span className="muted"> · {odds(bookOdds(g, k))}</span> : null}</span>
        ))}
        <span className="muted">{t('expected', 'očekivano')} {num(g.lh, 1)} : {num(g.la, 1)}</span>
      </p>
      <PickBlock g={g} pick={g.pick} markets={byId} ticket={ticket} />
      {g.first && <p className="muted small">{t('First prediction', 'Prva prognoza')}: {marketName(byId.get(g.first.id), g.first.id)} {pct(g.first.p)}</p>}
      {!g.reliable && <p className="muted small">{t('Little data for one of the teams (promoted or new to the league), so the estimate is less reliable.', 'Malo podataka za jedan od timova (tek promovisan ili nov u ligi), pa je procena manje pouzdana.')}</p>}
      {g.value && (
        <p className="fb-value small">
          {t(<>Odds of {odds(g.value.odds)} for {marketName(byId.get(g.value.id), g.value.id)} are better than our estimate ({pct(g.value.p)}, edge {signed((g.value.ev ?? 0) * 100, 0)}%). Bets like this have not made a profit in simulation, so this is information only.</>,
            <>Kvota {odds(g.value.odds)} za {marketName(byId.get(g.value.id), g.value.id)} je bolja od naše šanse ({pct(g.value.p)}, prednost {signed((g.value.ev ?? 0) * 100, 0)}%). Ovakve igre u simulaciji zasad nisu u plusu, pa je ovo samo informacija.</>)}
        </p>
      )}
      {!g.locked && top.length > 0 && (
        <div className="fb-top">
          <span className="decision-label">{t('Other likely bets', 'Još verovatnih igara')}</span>
          <ul className="fb-markets">
            {top.map(([k, p]) => (
              <li key={k}>
                <span className="fb-m-label">{marketName(byId.get(k), k)}</span>
                <span className="fb-m-p">{pct(p)}</span>
                <span className="fb-m-odd">{t('fair', 'fer')} {odds(fairOdds(p))}</span>
                <AddButton g={g} id={k} name={marketName(byId.get(k), k)} p={p} ticket={ticket} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {open && (
        <div className="details" id={id}>
          <StatsTable g={g} />
          <h4>{t('Head-to-head', 'Međusobni mečevi')}</h4>
          {g.h2h.length ? (
            <ul className="plain fb-h2h">{g.h2h.map((m) => <li key={m.date}>{shortDate(m.date)} {m.home} {m.hg}:{m.ag} {m.away}</li>)}</ul>
          ) : <p className="muted">{t('No meetings in this league since 2021.', 'Nema međusobnih mečeva u ovoj ligi od 2021.')}</p>}
          <AllMarkets g={g} markets={markets} ticket={ticket} />
        </div>
      )}
      <button type="button" className="more" aria-expanded={open} aria-controls={id} onClick={toggle}>{open ? t('Hide details', 'Sakrij detalje') : t('Stats, head-to-head and all markets', 'Statistika, međusobni i sve igre')}</button>
    </article>
  );
}
