import type { Decision as Choice } from '../../../engine/src/market.ts';
import type { TeamRef } from '../../../engine/src/types.ts';
import { odds, pct } from '../format.ts';
import { Chip } from './ui.tsx';
import { t } from '../i18n/index.ts';

/** Jedna konačna odluka na kartici; po njoj se meč računa kao pogodak ili promašaj. */
export function Decision({ d, team, tag, note }: { d: Choice; team: TeamRef; /** Da li se igra; bez oznake kad preporuka ne postoji. */ tag?: string; note?: string }) {
  return (
    <div className="decision">
      <p className="decision-main">
        <span><span className="decision-label">{t('Our decision', 'Naša odluka')}</span><strong>{team.name}</strong></span>
        {tag && <span className={`tag${d.play ? ' play' : ''}`}>{tag}</span>}
      </p>
      <p className="decision-meta">
        <span>{t('chance', 'šansa')} <strong>{pct(d.p)}</strong></span>
        {d.odds && <span>{t('odds', 'kvota')} <strong>{odds(d.odds)}</strong></span>}
        <Chip c={d.p} />
      </p>
      {note && <p className="muted small">{note}</p>}
    </div>
  );
}
