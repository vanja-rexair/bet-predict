import type { RecentGame } from '../../../engine/src/types.ts';
import { decide } from '../../../engine/src/market.ts';
import { dayTime, pct, time } from '../format.ts';
import { Decision } from './Decision.tsx';
import { Verdict } from './ui.tsx';
import { fromEngine, t } from '../i18n/index.ts';
import { categoryEn, summaryEn } from '../i18n/engineText.ts';

/** Završen meč: zeleno ako je konačna odluka bila tačna, crveno ako nije. */
export function PastCard({ g }: { g: RecentGame }) {
  const side = (p: 'home' | 'away') => (p === 'home' ? g.home : g.away);
  const conf = (p: number) => Math.max(p, 1 - p);
  const last = g.final ?? g.initial;
  const d = decide({ pick: last.pick, pHome: last.p, closeOddsPick: g.odds, advice: g.advice });
  const changed = g.initial.pick !== d.side;
  const homeWon = g.hs > g.as;
  return (
    <article className={`card ${g.hit ? 'is-hit' : 'is-miss'}`}>
      <header className="card-head">
        <Verdict hit={g.hit} />
        {g.start.includes('T') && <time dateTime={g.start}>{time(g.start)}</time>}
        {g.src === 'test' && <span className="muted">{t('Simulation', 'Simulacija')}</span>}
      </header>
      {[g.away, g.home].map((team, i) => {
        const isHome = i === 1, won = isHome === homeWon;
        return (
          <div key={team.id} className={`team${won ? ' picked' : ''}`}>
            <span className="team-name">{team.name}{won && <span className="sr-only">{t(' (winner)', ' (pobednik)')}</span>}</span>
            <span className={`score${won ? ' won' : ''}`}>{isHome ? g.hs : g.as}</span>
          </div>
        );
      })}
      <Decision d={d} team={side(d.side)} tag={g.advice ? (d.play ? t('Recommended', 'Preporučeno') : t('No bet', 'Bez uloga')) : undefined} />
      {changed && <p className="muted small">{t('First prediction', 'Prva prognoza')}: {side(g.initial.pick).name} {pct(conf(g.initial.p))}{g.initial.ts && `, ${dayTime(g.initial.ts)}`}</p>}
      {!g.hit && g.postmortem && <details className="why"><summary>{t('Reason', 'Razlog')}: {fromEngine(categoryEn, g.postmortem.category).toLowerCase()}</summary><p>{fromEngine(summaryEn, g.postmortem.summary)}</p></details>}
    </article>
  );
}
