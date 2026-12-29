import { useState, type FormEvent } from 'react';
import type { FbMatch } from '../../../../engine/src/football/types.ts';
import { getBudget } from '../../api.ts';
import { money, odds, signed } from '../../format.ts';
import { t } from '../../i18n/index.ts';
import { parseOdds } from './markets.ts';
import { MIN_EDGE, canCancel, edge } from './played.ts';
import { usePlayed } from './usePlayed.ts';

/** Naša odluka kao pojedinačan tiket u simulaciji, po kvoti iz korisnikove kladionice; ulog je 1% budžeta. */
export function QuickBet({ g }: { g: FbMatch }) {
  const { tickets, play, cancel } = usePlayed();
  const [error, setError] = useState('');
  const mine = tickets.find((x) => x.legs.length === 1 && x.legs[0].matchId === g.id);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const value = parseOdds(String(new FormData(e.currentTarget).get('odds') ?? ''));
    if (!value) return setError(t('Enter odds above 1, for example 1.40.', 'Upiši kvotu veću od 1, na primer 1,40.'));
    // Kartica može biti starija od početka meča.
    if (!canCancel({ legs: [g] })) return setError(t('The match has already started.', 'Meč je već počeo.'));
    setError('');
    play([{ matchId: g.id, market: g.pick.id, home: g.home, away: g.away, start: g.start, p: g.pick.p, odds: value }], Math.max(1, Math.round(getBudget() / 100)));
  };
  if (mine) {
    const ev = edge(mine.legs), [leg] = mine.legs;
    return (
      <div className="fb-quick">
        <p className="small">{t('In simulation', 'U simulaciji')}: <strong>{leg.market}</strong> {t('at', 'po')} <strong>{odds(leg.odds)}</strong>, {t('stake', 'ulog')} {money(mine.stake)}.{' '}
          {ev >= MIN_EDGE ? t(`Edge ${signed(ev * 100)}% by our estimate.`, `Prednost ${signed(ev * 100)}% po našoj proceni.`)
            : t(`Edge ${signed(ev * 100)}%: too low for real money.`, `Prednost ${signed(ev * 100)}%: premalo za pravi novac.`)}</p>
        {canCancel(mine) && <button type="button" className="preset" onClick={() => cancel(mine.id)} aria-label={`${t('Cancel bet', 'Povuci opkladu')} ${g.home} – ${g.away}`}>{t('Cancel', 'Povuci')}</button>}
      </div>
    );
  }
  return (
    <form className="fb-quick" onSubmit={submit}>
      <label className="field">{t('Your bookmaker’s odds', 'Kvota u tvojoj kladionici')}
        <input name="odds" inputMode="decimal" autoComplete="off" placeholder={odds((1 + MIN_EDGE) / g.pick.p)} aria-invalid={!!error} />
      </label>
      <button type="submit" className="btn">{t('Simulate bet', 'Odigraj u simulaciji')}</button>
      {error && <p className="small" role="alert">{error}</p>}
    </form>
  );
}
