import { useId, useState } from 'react';
import type { BetStat, GameView, OutPlayer, TeamRef } from '../../../engine/src/types.ts';
import { dayTime, int, num, odds, pct, quarter, shortDate, signed, time } from '../format.ts';
import { getBudget } from '../api.ts';
import { decide, decisionHit, stakeRsd, type Decision as Choice } from '../../../engine/src/market.ts';
import { Decision } from './Decision.tsx';
import { Verdict } from './ui.tsx';
import { Diverging } from './charts.tsx';

function TeamLine({ t, p, strong, score, won, odd }: { t: TeamRef; /** Šansa i kvota se posle meča ne prikazuju. */ p: number | null; strong: boolean; score: number | null; won: boolean; odd: number | null }) {
  return (
    <div className={`team${strong ? ' picked' : ''}`}>
      <span className="team-name">{t.name}{won && <span className="sr-only"> (pobednik)</span>}</span>
      {p !== null && <span className="odd"><span className="odd-label">kvota</span> {odds(odd)}</span>}
      {p !== null && <span className="prob">{pct(p)}</span>}
      {score !== null && <span className={`score${won ? ' won' : ''}`}>{score}</span>}
    </div>
  );
}

/** Odakle je podatak o povredi i kada je objavljen. */
function Source({ o }: { o: OutPlayer }) {
  if (!o.reason) return null;
  const when = o.reported ? `, ${dayTime(o.reported)}` : '';
  const src = o.source === 'NBA' ? 'zvanični NBA izveštaj' : 'ESPN';
  return <span className="src">Izvor: {o.url ? <a href={o.url} target="_blank" rel="noreferrer">{src}</a> : src}{when}</span>;
}

/** Neizvesni igrači stoje odmah na kartici, sa razlogom i izvorom. */
function Doubtful({ g }: { g: GameView }) {
  const list = ([[g.away, g.outAway], [g.home, g.outHome]] as const).flatMap(([t, l]) => l.filter((o) => o.status !== 'Ne igra').map((o) => ({ t, o })));
  if (!list.length) return null;
  return (
    <div className="doubt">
      <strong>Neizvesni</strong>
      <ul>
        {list.map(({ t, o }) => (
          <li key={t.id + o.name}>
            {o.name} ({t.abbr}): {o.reason ?? 'razlog se učitava'}{o.expected ? `, moguć povratak ${shortDate(o.expected).replace(/ [0-9]{4}[.]$/, '')}` : ''} <Source o={o} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Outs({ t, list }: { t: TeamRef; list: OutPlayer[] }) {
  if (!list.length) return <p><strong>{t.name}:</strong> nema prijavljenih povreda važnih igrača.</p>;
  return (
    <div>
      <strong>{t.name}</strong>
      <ul className="plain">
        {list.map((o) => <li key={o.name}>{o.name}: {o.status.toLowerCase()}{o.reason ? `, ${o.reason}` : ''} <span className="muted">(prosek {o.min} min, uticaj {signed(o.impact)})</span> <Source o={o} /></li>)}
      </ul>
    </div>
  );
}

/** Predlog uloga na preporučenu stranu: zavisi od šanse, kvote i budžeta. */
function Stake({ d, proven }: { d: Choice; proven: boolean }) {
  const s = d.play && d.odds ? stakeRsd(d.p, d.odds, getBudget()) : 0;
  if (!s) return null;
  return <p className="stake"><span>Predlog uloga: <strong>{int(s)} din</strong></span><span className="muted small">dobitak +{int(Math.round(s * (d.odds! - 1)))} din{proven ? '' : ', papirno'}</span></p>;
}

/** Objašnjenje zvezdice; otvara se prelaskom miša, fokusom ili dodirom. */
function StarTip({ g }: { g: GameView }) {
  const [pinned, setPinned] = useState(false);
  const [hover, setHover] = useState(false);
  const id = useId();
  const odd = g.closeOddsPick ?? 0;
  return (
    <span className="star" onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(true)} onPointerLeave={() => setHover(false)}
      onKeyDown={(e) => { if (e.key === 'Escape') { setPinned(false); setHover(false); } }}>
      <button type="button" aria-expanded={pinned || hover} aria-describedby={pinned || hover ? id : undefined} onClick={() => setPinned(!pinned)} onBlur={() => setPinned(false)}>
        ★ Siguran i dobra kvota <span className="q" aria-hidden="true">?</span>
      </button>
      {(pinned || hover) && (
        <span role="tooltip" id={id} className="star-tip">
          <strong>Zvezdica</strong> znači dve stvari odjednom: analiza timu daje bar 70% šanse, a kvota je bar 5% bolja od naše procene.
          <br /><br />
          <strong>Bolja kvota:</strong> za šansu od {pct(g.confidence)} poštena kvota je {odds(1 / g.confidence)}, a nudi se {odds(odd)}. Razlika je {signed((g.confidence * odd - 1) * 100)}%.
          <br /><br />
          Kvota ne utiče na prognozu i zvezdica nije garancija dobitka.
        </span>
      )}
    </span>
  );
}

export function GameCard({ g, past, proven }: { g: GameView; past: BetStat | null; proven: boolean }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const d = decide(g);
  const side = (s: 'home' | 'away') => (s === 'home' ? g.home : g.away);
  const live = g.live.state === 'in';
  const started = g.live.state !== 'pre';
  const wp = g.live.winProb;
  // Tokom meča prikazuje se šansa uživo, a predikcija pre meča ostaje zapisana ispod.
  const shown = live && wp !== null ? wp : g.pHome;
  // Boja i ishod idu po konačnoj odluci, ne po prvoj prognozi.
  const hit = g.result ? decisionHit(d, g.result.hs, g.result.as) : null;
  const homeWon = g.result ? g.result.hs > g.result.as : null;
  const hs = g.result?.hs ?? g.live.hs, as = g.result?.as ?? g.live.as;
  const projH = (g.total + g.margin) / 2, projA = (g.total - g.margin) / 2;
  return (
    <article className={`card${hit === null ? (g.highlight ? ' is-top' : '') : hit ? ' is-hit' : ' is-miss'}`}>
      <header className="card-head">
        {live ? <span className="live"><i aria-hidden="true" />Uživo, {quarter(g.live.period, g.live.clock)}</span>
          : g.result ? <Verdict hit={hit!} /> : started ? <span className="muted">Čeka se zvaničan rezultat</span> : <time dateTime={g.start}>{time(g.start)}</time>}
        {g.playoff && <span className="muted">Plej-of</span>}
        {g.highlight && <StarTip g={g} />}
      </header>
      <TeamLine t={g.away} p={hit === null ? 1 - shown : null} strong={homeWon === null ? d.side === 'away' : !homeWon} score={started ? as : null} won={homeWon === false} odd={g.odds?.away ?? null} />
      <TeamLine t={g.home} p={hit === null ? shown : null} strong={homeWon === null ? d.side === 'home' : homeWon} score={started ? hs : null} won={homeWon === true} odd={g.odds?.home ?? null} />
      {hit === null && (
        <div className="split" role="img" aria-label={`${g.away.name} ${pct(1 - shown)}, ${g.home.name} ${pct(shown)}`}>
          <span className={d.side === 'away' ? 'on' : ''} style={{ flexGrow: 1 - shown }} /><span className={d.side === 'home' ? 'on' : ''} style={{ flexGrow: shown }} />
        </div>
      )}
      <Decision d={d} team={side(d.side)} tag={g.advice && (d.play ? (proven ? 'Igraj' : 'Igraj, papirno') : 'Bez uloga')} note={started ? undefined : g.advice?.reason} />
      {g.highlight && !started && past && past.n > 0 && (
        <p className="small muted">Ovakvi izbori u simulaciji: {pct(past.pct, 1)} pogođeno od {int(past.n)}, povraćaj {signed(past.roi * 100)}%.</p>
      )}
      {!started && <Doubtful g={g} />}
      {!started && <Stake d={d} proven={proven} />}
      {hit === false && g.postmortem && <p className="pm-short">Razlog: <strong>{g.postmortem.category.toLowerCase()}</strong></p>}
      <button type="button" className="more" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{open ? 'Sakrij detalje' : 'Detalji'}</button>
      {open && (
        <div id={id} className="details">
          {hit === false && g.postmortem && <p>{g.postmortem.summary}</p>}
          {started && g.advice && <p className="muted">{g.advice.reason}</p>}
          <dl className="facts">
            <div><dt>Favorit po analizi</dt><dd>{side(g.pick).abbr} {pct(g.confidence)}</dd></div>
            <div><dt>Projekcija</dt><dd>{g.home.abbr} {num(projH, 0)} : {num(projA, 0)} {g.away.abbr}</dd></div>
            <div><dt>Razlika domaćina</dt><dd>{signed(g.margin)}</dd></div>
            <div><dt>Ukupno poena</dt><dd>{num(g.total, 0)}{g.odds?.total ? ` (granica ${num(g.odds.total, 1)})` : ''}</dd></div>
            <div><dt>Prva prognoza</dt><dd>{side(g.initial.pick).abbr} {pct(Math.max(g.initial.p, 1 - g.initial.p))}</dd></div>
            {g.odds && <div><dt>Kvote ({g.odds.provider})</dt><dd>{g.home.abbr} {odds(g.odds.home)}, {g.away.abbr} {odds(g.odds.away)}</dd></div>}
            {g.odds?.homeOpen && <div><dt>Početne kvote</dt><dd>{g.home.abbr} {odds(g.odds.homeOpen)}, {g.away.abbr} {odds(g.odds.awayOpen)}</dd></div>}
            {g.odds && <div><dt>Šansa po kvoti (ne utiče)</dt><dd>{g.home.abbr} {pct(g.odds.implied, 1)}</dd></div>}
            {g.clv !== null && <div><dt>CLV</dt><dd>{signed(g.clv * 100)}%</dd></div>}
          </dl>
          {g.notes.length > 0 && <ul className="plain">{g.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          <h4>Šta je odlučilo</h4>
          <Diverging rows={g.factors.map((f) => ({ label: f.group, value: f.value }))} left={g.away.abbr} right={g.home.abbr} />
          <h4>Sastavi</h4>
          <Outs t={g.home} list={g.outHome} />
          <Outs t={g.away} list={g.outAway} />
          {g.events.length > 0 && (
            <>
              <h4>Praćenje meča</h4>
              <ol className="timeline">{g.events.map((e) => <li key={e.id}><time dateTime={e.ts}>{dayTime(e.ts)}</time><span>{e.text}</span></li>)}</ol>
            </>
          )}
        </div>
      )}
    </article>
  );
}
