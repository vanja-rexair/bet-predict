import { useRef, useState } from 'react';
import type { FbBest, FbToday } from '../../../../engine/src/football/types.ts';
import { inverseSum, needed, split } from '../../../../engine/src/football/arbitrage.ts';
import { useData } from '../../api.ts';
import { dayTime, money, odds, signed } from '../../format.ts';
import { Empty, Loading, Section, Segmented } from '../../components/ui.tsx';
import { getLang, t } from '../../i18n/index.ts';
import { parseOdds } from './markets.ts';

type Kind = FbBest['kind'];
const outcomes = (k: Kind): string[] => (k === '1X2' ? ['1', 'X', '2'] : [t('First bet (e.g. 3+)', 'Prva igra (npr. 3+)'), t('Opposite bet (e.g. 0-2)', 'Suprotna igra (npr. 0-2)')]);
const kindName = (k: Kind) => (k === '1X2' ? '1X2' : t('Goals 3+ / 0-2', 'Golovi 3+ / 0-2'));
/** Zarada u procentima od ukupnog uloga; negativna kad nije arbitraža. */
const margin = (list: number[]) => (1 / inverseSum(list) - 1) * 100;

function Result({ list, names, total }: { list: number[]; names: string[]; total: number }) {
  const s = split(list, total), ok = s.worst > 0;
  return (
    <>
      <div className="table-wrap">
        <table>
          <thead><tr><th>{t('Outcome', 'Ishod')}</th><th className="r">{t('Stake', 'Ulog')}</th><th className="r">{t('Payout', 'Isplata')}</th><th className="r">{t('Odds needed', 'Potrebna kvota')}</th></tr></thead>
          <tbody>{names.map((n, i) => { const min = needed(list, i); return <tr key={n}><td>{n}</td><td className="r"><strong>{money(s.stakes[i])}</strong></td><td className="r">{money(Math.round(s.payouts[i]))}</td><td className="r">{min ? `> ${odds(min)}` : '–'}</td></tr>; })}</tbody>
        </table>
      </div>
      <p className={`note ${ok ? 'fb-good' : 'fb-bad'}`} role="status">
        {ok ? t(`Arbitrage: at least ${money(Math.floor(s.worst))} profit whatever the result (${signed((s.worst / s.spent) * 100, 2)}%).`, `Arbitraža: bar ${money(Math.floor(s.worst))} zarade, kako god da se završi (${signed((s.worst / s.spent) * 100, 2)}%).`)
          : inverseSum(list) < 1 ? t('The stake is too small: rounding eats the profit.', 'Ulog je premali: zaokruživanje pojede zaradu.')
            : t(`Not an arbitrage: you can lose ${money(Math.ceil(-s.worst))} (${signed(margin(list), 2)}%). One of the odds would have to rise above the last column.`, `Nije arbitraža: možeš da izgubiš ${money(Math.ceil(-s.worst))} (${signed(margin(list), 2)}%). Jedna od kvota bi morala da pređe vrednost iz poslednje kolone.`)}
      </p>
    </>
  );
}

/** Arbitraža: kvote raznih kladionica na sve ishode istog meča, sa raspodelom uloga. */
export function Arbitrage() {
  const { data, error } = useData<FbToday>('fb-today.json', 120_000);
  const [kind, setKind] = useState<Kind>('1X2');
  const [vals, setVals] = useState<string[]>(['', '', '']);
  const [total, setTotal] = useState(10_000);
  const [match, setMatch] = useState('');
  const calc = useRef<HTMLDivElement>(null);
  const names = outcomes(kind);
  const list = names.map((_, i) => parseOdds(vals[i] ?? ''));
  const pick = (b: FbBest) => {
    setKind(b.kind);
    setVals(b.best.map((o) => String(o.odds).replace('.', getLang() === 'sr' ? ',' : '.')));
    setMatch(`${b.home} – ${b.away}`);
    calc.current?.scrollIntoView({ block: 'center' });
  };
  const now = new Date().toISOString();
  const offers = (data?.best ?? []).filter((b) => b.start > now);
  return (
    <>
      <Section title={t('Arbitrage calculator', 'Kalkulator za arbitražu')} hint={t('Enter the best odds for every outcome, each from a different bookmaker. If the odds are high enough, splitting the stake makes a profit whatever the result.', 'Upiši najbolju kvotu za svaki ishod, svaku iz druge kladionice. Ako su kvote dovoljno visoke, podelom uloga zarađuješ kako god da se meč završi.')}>
        <div ref={calc} className="fb-arb">
          <Segmented label={t('Bet type', 'Vrsta igre')} value={kind} onChange={(k) => { setKind(k); setVals(['', '', '']); setMatch(''); }} options={[['1X2', t('Three outcomes (1X2)', 'Tri ishoda (1X2)')], ['OU', t('Two outcomes', 'Dva ishoda')]]} />
          {match && <p><strong>{match}</strong></p>}
          <div className="fb-arb-odds">
            {names.map((n, i) => (
              <label key={n} className="field">{n}
                <input inputMode="decimal" autoComplete="off" value={vals[i] ?? ''} placeholder={t('odds', 'kvota')} onChange={(e) => setVals(names.map((_, k) => (k === i ? e.target.value : vals[k] ?? '')))} />
              </label>
            ))}
            <label className="field">{t('Total stake (RSD)', 'Ukupan ulog (din)')}
              <input inputMode="numeric" value={total} onChange={(e) => setTotal(Number(e.target.value.replace(/\D/g, '')) || 0)} />
            </label>
          </div>
        </div>
        {list.every((x) => x !== null) && total > 0 ? <Result list={list} names={names} total={total} />
          : <p className="hint">{t('Enter odds for all outcomes and the total stake.', 'Upiši kvote za sve ishode i ukupan ulog.')}</p>}
        <p className="hint">{t('Before paying: check that all odds still stand, that both bookmakers settle the bet by the same rules, and count tax and fees, which are not included. Bookmakers often limit accounts that do this.', 'Pre uplate: proveri da sve kvote još važe, da kladionice igru računaju po istim pravilima, i dodaj porez i provizije, jer nisu uračunati. Kladionice često ograniče naloge koji ovo rade.')}</p>
      </Section>
      <Section title={t('Closest matches', 'Najbliži mečevi')} hint={t('Best odds from mostly British bookmakers, as published with the fixtures. They can be hours or days old and your bookmakers may offer different ones, so use this only as a place to start looking.', 'Najbolje kvote uglavnom britanskih kladionica, objavljene uz raspored. Mogu biti stare satima ili danima, a tvoje kladionice mogu imati druge, pa ti ovo služi samo da znaš gde da tražiš.')}>
        {!data ? <Loading error={error} /> : !offers.length ? <Empty>{t('No odds for upcoming matches right now.', 'Trenutno nema kvota za naredne mečeve.')}</Empty> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('Match', 'Meč')}</th><th className="r">{t('Profit', 'Zarada')}</th><th>{t('Best odds', 'Najbolje kvote')}</th><th>{t('Start', 'Početak')}</th><th>{t('Calculator', 'Kalkulator')}</th></tr></thead>
              <tbody>
                {offers.map((b) => {
                  const m = margin(b.best.map((o) => o.odds));
                  return (
                    <tr key={b.id + b.kind} className={m > 0 ? 'fb-arb-yes' : undefined}>
                      <td>{b.home} – {b.away}<br /><span className="muted small">{kindName(b.kind)}</span></td>
                      <td className="r"><strong>{signed(m, 2)}%</strong></td>
                      <td>{b.best.map((o, i) => <span key={i} className="fb-arb-best">{(b.kind === '1X2' ? ['1', 'X', '2'] : ['3+', '0-2'])[i]}: <strong>{odds(o.odds)}</strong> <span className="muted">{o.book ?? t('other', 'druga')}</span></span>)}</td>
                      <td>{dayTime(b.start)}</td>
                      <td><button type="button" className="preset" onClick={() => pick(b)} aria-label={`${t('Calculate', 'Izračunaj')} ${b.home} – ${b.away}, ${kindName(b.kind)}`}>{t('Calculate', 'Izračunaj')}</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}
