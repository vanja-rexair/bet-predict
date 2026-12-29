import { useEffect } from 'react';
import type { FbMarketInfo, FbResults, FbToday } from '../../../../engine/src/football/types.ts';
import { useData } from '../../api.ts';
import { dayTime, int, matches, money, odds, pct, signed } from '../../format.ts';
import { Empty, Loading, Section } from '../../components/ui.tsx';
import { t } from '../../i18n/index.ts';
import { PickName } from './PickName.tsx';
import { KEEP, canCancel, edge, good, grade, profit, total, type GradedLeg, type GradedTicket, type Outcome, type Totals } from './played.ts';
import { usePlayed } from './usePlayed.ts';

/** Ispod ovoga je rezultat uglavnom sreća. */
const ENOUGH = 300;
const cash = (v: number) => { const x = Math.round(v); return `${x > 0 ? '+' : x < 0 ? '−' : ''}${money(Math.abs(x))}`; };
const label = (o: Outcome) => ({ open: t('Waiting', 'Čeka'), won: t('Won', 'Dobijen'), lost: t('Lost', 'Izgubljen'), void: t('Stake returned', 'Ulog vraćen') })[o];

function Sum({ s }: { s: Totals }) {
  return (
    <>
      <div><dt>{t('Won / finished', 'Dobijeno / završeno')}</dt><dd>{int(s.won)} / {int(s.n)}</dd></div>
      <div><dt>{t('Profit', 'Zarada')}</dt><dd>{s.n ? cash(profit(s)) : '–'}{s.staked > 0 && <span className="avg-odd">{t('return', 'povraćaj')} {signed((profit(s) / s.staked) * 100)}%</span>}</dd></div>
    </>
  );
}

function Mark({ x }: { x: GradedLeg }) {
  const [sign, text] = x.void ? ['–', t('postponed', 'odložen')] : x.hit === null ? ['…', t('waiting', 'čeka')] : x.hit ? ['✓', t('hit', 'pogodak')] : ['✕', t('miss', 'promašaj')];
  return <span className={`fb-mark${x.hit === null ? '' : x.hit ? ' hit' : ' miss'}`}><span aria-hidden="true">{sign}</span><span className="sr-only">{text}</span></span>;
}

function TicketCard({ x, markets, cancel }: { x: GradedTicket; markets: Map<string, FbMarketInfo>; cancel: (id: string) => void }) {
  const ev = edge(x.legs);
  return (
    <li className={`fb-played is-${x.outcome}`}>
      <p className="fb-played-head">
        <strong>{label(x.outcome)}</strong>
        <span className="muted">{dayTime(x.placed)}, {matches(x.legs.length)}</span>
        <strong>{x.outcome === 'open' ? `${t('to win', 'mogući dobitak')} ${money(Math.round(x.stake * x.odds))}` : cash(x.payout - x.stake)}</strong>
      </p>
      <ul className="plain">
        {x.legs.map((l) => (
          <li key={l.matchId}>
            <Mark x={l} />
            <span>{l.home} – {l.away}{l.score ? ` ${l.score.hg} : ${l.score.ag}` : ''}<br /><PickName id={l.market} market={markets.get(l.market)} home={l.home} away={l.away} score={l.score} /></span>
            <span>{odds(l.odds)}</span>
          </li>
        ))}
      </ul>
      <p className="fb-played-foot small">
        <span>{t('Stake', 'Ulog')} {money(x.stake)}, {t('odds', 'kvota')} {odds(x.odds)}, {t('chance', 'šansa')} {pct(x.legs.reduce((s, l) => s * l.p, 1), 1)}, {t('edge', 'prednost')} {signed(ev * 100)}%</span>
        {canCancel(x) && <button type="button" className="preset" onClick={() => cancel(x.id)}>{t('Cancel ticket', 'Povuci tiket')}</button>}
      </p>
    </li>
  );
}

/** Simulacija klađenja: virtuelni novac, stvarne kvote i istorija odigranih tiketa. */
export function MyTickets() {
  const { start, tickets, archive, cancel, tidy } = usePlayed();
  const { data, error } = useData<FbResults>('fb-results.json', 300_000);
  const info = useData<FbToday>('fb-today.json', 600_000).data;
  const rows = data?.rows;
  useEffect(() => { if (rows) tidy(rows); }, [rows, tickets, tidy]);
  if (!rows) return <Loading error={error} />;
  const markets = new Map((info?.markets ?? []).map((m) => [m.id, m]));
  const graded = grade(tickets, rows).sort((a, b) => (a.placed < b.placed ? 1 : -1));
  const all = total(graded, archive.all), sel = total(good(graded), archive.good);
  const open = graded.filter((x) => x.outcome === 'open').reduce((s, x) => s + x.stake, 0);
  return (
    <>
      <Section title={t('Betting simulation', 'Simulacija klađenja')} hint={t('Virtual money, no real bets. Play a ticket from the Ticket tab, or a single match from its card, using your bookmaker’s odds. Saved only on this device.', 'Virtuelni novac, bez pravih uplata. Odigraj tiket sa taba Tiket ili jedan meč sa njegove kartice, po kvotama iz tvoje kladionice. Čuva se samo na ovom uređaju.')}>
        <dl className="record">
          <div><dt>{t('Balance', 'Stanje')}</dt><dd>{money(Math.round(start + profit(all) - open))}{open > 0 && <span className="avg-odd">{t('in play', 'u igri')} {money(open)}</span>}</dd></div>
          <Sum s={all} />
        </dl>
        {all.n < ENOUGH && <p className="hint">{t(`${int(all.n)} of at least ${ENOUGH} finished tickets. Until then, a profit or loss can easily be luck.`, `Završeno ${int(all.n)} od bar ${ENOUGH} tiketa. Do tada i plus i minus lako mogu biti sreća.`)}</p>}
      </Section>
      <Section title={t('Only tickets with an edge of 5% or more', 'Samo tiketi sa prednošću od bar 5%')} hint={t('Shows whether it pays to skip low odds.', 'Pokazuje da li se isplati preskakati niske kvote.')}>
        <dl className="record"><Sum s={sel} /></dl>
      </Section>
      <Section title={t('History', 'Istorija')} hint={t(`The last ${KEEP} tickets. Older ones are removed from the list but stay in the totals.`, `Poslednjih ${KEEP} tiketa. Stariji nestaju sa spiska, ali ostaju u zbiru.`)}>
        {!graded.length ? <Empty>{t('No tickets played yet.', 'Još nema odigranih tiketa.')}</Empty> : <ul className="fb-history">{graded.map((x) => <TicketCard key={x.id} x={x} markets={markets} cancel={cancel} />)}</ul>}
      </Section>
    </>
  );
}
