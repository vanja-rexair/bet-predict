import { useRef, useState } from 'react';
import { inverseSum, needed, split } from '../../../../engine/src/football/arbitrage.ts';
import { count, dayTime, matches, money, odds, signed, time } from '../../format.ts';
import { Empty, Section, Segmented } from '../../components/ui.tsx';
import { getLang, t } from '../../i18n/index.ts';
import { parseOdds } from './markets.ts';
import { BOOKS, type Offer } from './serbian.ts';
import { useSerbian } from './useSerbian.ts';

const SHOWN = 40;
/** Veća zarada je skoro uvek greška u kvoti, a takvu opkladu kladionica može da poništi. */
const SUSPICIOUS = 5;
const blank = (n: '2' | '3'): string[] => (n === '3' ? ['1', 'X', '2'] : [t('First bet (e.g. 3+)', 'Prva igra (npr. 3+)'), t('Opposite bet (e.g. 0-2)', 'Suprotna igra (npr. 0-2)')]);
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

function Offers({ pick }: { pick: (o: Offer) => void }) {
  const { data, busy, reload } = useSerbian();
  const now = Date.now();
  const offers = (data?.offers ?? []).filter((o) => o.start > now), sure = offers.filter((o) => o.margin > 0).length;
  return (
    <Section title={t('Serbian bookmakers', 'Srpske kladionice')} hint={t(`Live odds from ${BOOKS.map((b) => b.name).join(', ')}. For each match: the bet that comes closest to an arbitrage, with the best odds for every outcome.`, `Trenutne kvote: ${BOOKS.map((b) => b.name).join(', ')}. Za svaki meč: igra najbliža arbitraži, sa najboljom kvotom za svaki ishod.`)}>
      <div className="bar-row">
        <span className="muted" role="status">{!data ? t('Loading odds…', 'Učitavam kvote…') : `${t('Odds from', 'Kvote od')} ${time(data.at)}, ${matches(offers.length)}, ${count(sure, ['arbitrage', 'arbitrages'], ['arbitraža', 'arbitraže', 'arbitraža'])}`}</span>
        <button type="button" className="btn" disabled={busy} onClick={() => void reload()}>{busy ? t('Checking…', 'Proveravam…') : t('Check now', 'Proveri sada')}</button>
      </div>
      {data && data.failed.length > 0 && <p className="note fb-bad">{t('No odds from', 'Nema kvota od')}: {data.failed.join(', ')}.</p>}
      {data && (!offers.length ? <Empty>{t('No matches offered by at least two bookmakers right now.', 'Trenutno nema mečeva koje nude bar dve kladionice.')}</Empty> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>{t('Match', 'Meč')}</th><th className="r">{t('Profit', 'Zarada')}</th><th>{t('Best odds', 'Najbolje kvote')}</th><th>{t('Start', 'Početak')}</th><th>{t('Calculator', 'Kalkulator')}</th></tr></thead>
            <tbody>
              {offers.slice(0, SHOWN).map((o) => (
                <tr key={o.br} className={o.margin > 0 ? 'fb-arb-yes' : undefined}>
                  <td>{o.home} – {o.away}<br /><span className="muted small">{o.league}</span></td>
                  <td className="r"><strong>{signed(o.margin, 2)}%</strong>{o.margin > SUSPICIOUS && <><br /><span className="small">{t('possible odds error', 'moguća greška u kvoti')}</span></>}</td>
                  <td>{o.best.map((b) => <span key={b.label} className="fb-arb-best">{b.label}: <strong>{odds(b.odds)}</strong> <span className="muted">{b.book}</span></span>)}</td>
                  <td>{dayTime(new Date(o.start).toISOString())}</td>
                  <td><button type="button" className="preset" onClick={() => pick(o)} aria-label={`${t('Calculate', 'Izračunaj')} ${o.home} – ${o.away}`}>{t('Calculate', 'Izračunaj')}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </Section>
  );
}

/** Arbitraža: kvote raznih kladionica na sve ishode istog meča, sa raspodelom uloga. */
export function Arbitrage() {
  const [names, setNames] = useState(() => blank('3'));
  const [vals, setVals] = useState<string[]>(['', '', '']);
  const [total, setTotal] = useState(10_000);
  const [match, setMatch] = useState('');
  const calc = useRef<HTMLDivElement>(null);
  const list = vals.map(parseOdds);
  const reset = (n: '2' | '3') => { setNames(blank(n)); setVals(blank(n).map(() => '')); setMatch(''); };
  const pick = (o: Offer) => {
    setNames(o.best.map((b) => `${b.label} (${b.book})`));
    setVals(o.best.map((b) => String(b.odds).replace('.', getLang() === 'sr' ? ',' : '.')));
    setMatch(`${o.home} – ${o.away}`);
    calc.current?.scrollIntoView({ block: 'center' });
  };
  return (
    <>
      <Section title={t('Arbitrage calculator', 'Kalkulator za arbitražu')} hint={t('Enter the best odds for every outcome, each from a different bookmaker, or pick a match from the list below. If the odds are high enough, splitting the stake makes a profit whatever the result.', 'Upiši najbolju kvotu za svaki ishod, svaku iz druge kladionice, ili izaberi meč sa spiska ispod. Ako su kvote dovoljno visoke, podelom uloga zarađuješ kako god da se meč završi.')}>
        <div ref={calc} className="fb-arb">
          <Segmented label={t('Bet type', 'Vrsta igre')} value={names.length === 3 ? '3' : '2'} onChange={reset} options={[['3', t('Three outcomes (1X2)', 'Tri ishoda (1X2)')], ['2', t('Two outcomes', 'Dva ishoda')]]} />
          {match && <p><strong>{match}</strong></p>}
          <div className="fb-arb-odds">
            {names.map((n, i) => (
              <label key={n} className="field">{n}
                <input inputMode="decimal" autoComplete="off" value={vals[i]} placeholder={t('odds', 'kvota')} onChange={(e) => setVals(vals.map((v, k) => (k === i ? e.target.value : v)))} />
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
      <Offers pick={pick} />
    </>
  );
}
