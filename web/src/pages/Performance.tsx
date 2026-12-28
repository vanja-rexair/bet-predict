import type { RecordRow, Stats } from '../../../engine/src/types.ts';
import { useData } from '../api.ts';
import { dayTime, int, monthYear, num, pct, shortDate, signed } from '../format.ts';
import { Bars, BucketChart, CalibrationChart } from '../components/charts.tsx';
import { Loading, Section } from '../components/ui.tsx';
import { fromEngine, t } from '../i18n/index.ts';
import { groupEn, modelEn, oddsRangeEn } from '../i18n/engineText.ts';

export function Performance() {
  const { data: s, error } = useData<Stats>('stats.json', 300_000);
  if (!s) return <Loading error={error} />;
  const rows: RecordRow[] = [{ ...s.live, label: t('Live (locked before the game)', 'Uživo (zaključano pre meča)') }, ...[...s.seasons].reverse(), { ...s.overall, label: t('Simulation total', 'Ukupno simulacija') }];
  const strong = s.buckets.slice(6);
  const sn = strong.reduce((a, b) => a + b.n, 0), sh = strong.reduce((a, b) => a + b.hit, 0);
  return (
    <>
      <Section title={t('Record by season', 'Zapis po sezonama')} hint={t('The simulation moves through time in order: before each game the model knows only what was known then. Only the line-ups come from the played game, so real live results are usually slightly lower.', 'Simulacija ide redom kroz vreme: pre svakog meča model zna samo ono što se znalo tada. Jedino sastavi dolaze iz odigranog meča, pa je stvarni učinak uživo obično malo niži.')}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>{t(t('Period', 'Period'), 'Period')}</th><th className="r">{t('Total', 'Ukupno')}</th><th className="r">{t('Hits', 'Pogođeni')}</th><th className="r">{t('Misses', 'Promašeni')}</th><th className="r">{t('Success rate', 'Uspešnost')}</th><th className="r">{t('Average odds', 'Prosečna kvota')}</th><th className="r">{t('Return', 'Povraćaj')}</th><th className="r">{t('Bookmaker', 'Kladionica')}</th><th className="r">Log loss</th><th className="r">Brier</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th><td className="r">{int(r.total)}</td><td className="r">{int(r.hit)}</td><td className="r">{int(r.miss)}</td>
                  <td className="r"><strong>{r.total ? pct(r.pct, 1) : '–'}</strong></td><td className="r">{r.flat?.n ? num(r.flat.odds, 2) : '–'}</td><td className="r">{r.flat?.n ? `${signed(r.flat.roi * 100)}%` : '–'}</td><td className="r">{r.market === null ? '–' : pct(r.market, 1)}</td>
                  <td className="r">{r.total ? num(r.logLoss, 3) : '–'}</td><td className="r">{r.total ? num(r.brier, 3) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="hint">{t('Bookmaker column: how often the favourite by closing odds wins. For comparison only: odds are not used in the prediction.', 'Kolona Kladionica: koliko često pobeđuje favorit po završnoj kvoti. Služi samo za poređenje: kvote ne ulaze u prognozu.')}</p>
      </Section>
      <Section title={t('Success rate by confidence', 'Uspešnost po sigurnosti')} hint={sn > 0 ? t(`When the model gives 80% or more, it was right ${pct(sh / sn, 1)} of the time (${int(sh)} of ${int(sn)}). Choosing only safer games raises the success rate.`,
        `Kad model da 80% ili više, pogodio je ${pct(sh / sn, 1)} (${int(sh)} od ${int(sn)}). Biranjem samo sigurnijih mečeva uspešnost raste.`) : undefined}>
        <BucketChart rows={s.buckets} />
        <details><summary>{t('Show table', 'Prikaži tabelu')}</summary>
          <div className="table-wrap"><table>
            <thead><tr><th>{t('Confidence', 'Sigurnost')}</th><th className="r">{t('Games', 'Mečeva')}</th><th className="r">{t('Hits', 'Pogođeni')}</th><th className="r">{t('Success rate', 'Uspešnost')}</th><th className="r">{t('Expected', 'Očekivano')}</th></tr></thead>
            <tbody>{s.buckets.map((b) => <tr key={b.label}><td>{b.label}</td><td className="r">{int(b.n)}</td><td className="r">{int(b.hit)}</td><td className="r">{pct(b.pct, 1)}</td><td className="r">{pct(b.expected, 1)}</td></tr>)}</tbody>
          </table></div>
        </details>
      </Section>
      <Section title={t('Calibration', 'Kalibracija')} hint={t('The closer the points are to the line, the more the percentages can be trusted.', 'Što su tačke bliže liniji, to se procentima više može verovati.')}>
        <CalibrationChart rows={s.calibration} />
        <details><summary>{t('Show table', 'Prikaži tabelu')}</summary>
          <div className="table-wrap"><table>
            <thead><tr><th className="r">{t('Predicted', 'Predviđeno')}</th><th className="r">{t('Actual', 'Stvarno')}</th><th className="r">{t('Games', 'Mečeva')}</th></tr></thead>
            <tbody>{s.calibration.map((c) => <tr key={c.p}><td className="r">{pct(c.p, 1)}</td><td className="r">{pct(c.actual, 1)}</td><td className="r">{int(c.n)}</td></tr>)}</tbody>
          </table></div>
        </details>
      </Section>
      <Section title={t('Model comparison', 'Poređenje modela')} hint={t('Lower log loss and Brier are better. The bookmaker is measured only on games with odds.', 'Manji log loss i Brier su bolji. Kladionica je merena samo na mečevima za koje postoji kvota.')}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Model</th><th className="r">{t('Success rate', 'Uspešnost')}</th><th className="r">Log loss</th><th className="r">Brier</th></tr></thead>
            <tbody>{s.models.map((m) => <tr key={m.name}><th scope="row">{fromEngine(modelEn, m.name)}</th><td className="r">{pct(m.acc, 1)}</td><td className="r">{num(m.logLoss, 4)}</td><td className="r">{num(m.brier, 4)}</td></tr>)}</tbody>
          </table>
        </div>
      </Section>
      <Section title={t('Hit rate and profit', 'Procenat pogodaka i zarada')} hint={t('The same stake on every pick above the given confidence, at closing odds since 2018/19. A higher hit rate comes with lower odds.', 'Isti ulog na svaki izbor iznad zadate sigurnosti, po završnoj kvoti od 2018/19. Veći procenat pogodaka dolazi sa manjom kvotom.')}>
        <div className="table-wrap"><table>
          <thead><tr><th>{t('Confidence', 'Sigurnost')}</th><th className="r">{t('Games', 'Mečeva')}</th><th className="r">{t('Correct', 'Pogođeno')}</th><th className="r">{t('Average odds', 'Prosečna kvota')}</th><th className="r">{t('Break-even', 'Potrebno za nulu')}</th><th className="r">{t('Return', 'Povraćaj')}</th></tr></thead>
          <tbody>
            {s.byConfidence.filter((b) => b.n > 0).map((b) => <tr key={b.min}><th scope="row">{b.min === 0.5 ? t('All games', 'Svi mečevi') : `${pct(b.min)} ${t('and over', 'i više')}`}</th><td className="r">{int(b.n)}</td><td className="r">{pct(b.pct, 1)}</td><td className="r">{num(b.odds, 2)}</td><td className="r">{pct(b.pct / (1 + b.roi), 1)}</td><td className="r">{signed(b.roi * 100)}%</td></tr>)}
            <tr><th scope="row">{t('Suggested stakes (Kelly)', 'Predloženi ulozi (Kelly)')}</th><td className="r">{int(s.staking.n)}</td><td className="r">{pct(s.staking.pct, 1)}</td><td className="r">–</td><td className="r">–</td><td className="r">{signed(s.staking.roi * 100)}%</td></tr>
            <tr><th scope="row">★ {t('Safe pick, good odds', 'Siguran i dobra kvota')}</th><td className="r">{int(s.highlight.n)}</td><td className="r">{pct(s.highlight.pct, 1)}</td><td className="r">{num(s.highlight.odds, 2)}</td><td className="r">{s.highlight.n ? pct(s.highlight.pct / (1 + s.highlight.roi), 1) : '–'}</td><td className="r">{signed(s.highlight.roi * 100)}%</td></tr>
          </tbody>
        </table></div>
      </Section>
      {s.byOdds && (
        <Section title={t('Return by odds range', 'Isplativost po visini kvote')} hint={t('Our picks since 2018/19, the same stake on each, at closing odds.', 'Naši izbori od 2018/19, isti ulog na svaki, po završnoj kvoti.')}>
          <div className="table-wrap"><table>
            <thead><tr><th>{t('Odds', 'Kvota')}</th><th className="r">{t('Games', 'Mečeva')}</th><th className="r">{t('Correct', 'Pogođeno')}</th><th className="r">{t('Average odds', 'Prosečna kvota')}</th><th className="r">{t('Break-even', 'Za nulu treba')}</th><th className="r">{t('Return', 'Povraćaj')}</th></tr></thead>
            <tbody>{s.byOdds.filter((b) => b.n > 0).map((b) => <tr key={b.label}><th scope="row">{fromEngine(oddsRangeEn, b.label)}</th><td className="r">{int(b.n)}</td><td className="r">{pct(b.hit / b.n, 1)}</td><td className="r">{num(b.odds, 2)}</td><td className="r">{pct(b.hit / b.n / (1 + b.roi), 1)}</td><td className="r">{signed(b.roi * 100)}%</td></tr>)}</tbody>
          </table></div>
        </Section>
      )}
      {s.liveAdvice && (
        <Section title={t('Live recommendations', 'Moje preporuke uživo')} hint={t('Every card says “Bet” or “No bet”. The recommendation locks at tip-off and is measured here. The rule: our chance is at least 40% and at least 5% better than the odds. The same rule lost money in simulation since 2018/19, so recommendations are on paper for now.', 'Na svakoj kartici piše „Igraj” ili „Bez uloga”. Preporuka se zaključava na početku meča i ovde se meri. Pravilo: naša šansa bar 40% i bar 5% bolja od kvote. Isto pravilo u simulaciji od 2018/19 je bilo u minusu, pa su preporuke za sada papirne.')}>
          <dl className="facts wide">
            <div><dt>{t('Recommended', 'Preporučeno')}</dt><dd>{int(s.liveAdvice.play.n)}{s.liveAdvice.play.n ? `, ${t('correct', 'pogođeno')} ${int(s.liveAdvice.play.hit)} (${pct(s.liveAdvice.play.pct, 1)})` : ''}</dd></div>
            <div><dt>{t('Average odds', 'Prosečna kvota')}</dt><dd>{s.liveAdvice.play.n ? num(s.liveAdvice.play.odds, 2) : '–'}</dd></div>
            <div><dt>{t('Return on recommendations', 'Povraćaj preporuka')}</dt><dd>{s.liveAdvice.play.n ? `${signed(s.liveAdvice.play.roi * 100)}%` : '–'}</dd></div>
            <div><dt>{t('Not recommended', 'Nije preporučeno')}</dt><dd>{int(s.liveAdvice.skip.n)}{s.liveAdvice.skip.n ? t(`, pick still won ${int(s.liveAdvice.skip.pickHit)}`, `, izbor ipak pobedio ${int(s.liveAdvice.skip.pickHit)}`) : ''}</dd></div>
          </dl>
        </Section>
      )}
      <Section title={t('Live paper bets', 'Papirne opklade uživo')} hint={t('Tracked automatically, without money. Only a profit over at least 200 bets, at better than closing odds (CLV), shows a real edge.', 'Prate se automatski, bez novca. Tek plus na bar 200 opklada, uz bolju kvotu od završne (CLV), znači da postoji prednost.')}>
        <dl className="facts wide">
          <div><dt>★ {t('Highlighted picks', 'Istaknuti izbori')}</dt><dd>{int(s.liveHighlight.n)}{s.liveHighlight.n ? `, ${t('return', 'povraćaj')} ${signed(s.liveHighlight.roi * 100)}%` : ''}</dd></div>
          <div><dt>{t('All good odds', 'Sve dobre kvote')}</dt><dd>{int(s.liveValue.n)}{s.liveValue.n ? `, ${t('return', 'povraćaj')} ${signed(s.liveValue.roi * 100)}%` : ''}</dd></div>
          <div><dt>{t('Average CLV', 'Prosečan CLV')}</dt><dd>{s.liveValue.clv === null ? '–' : `${signed(s.liveValue.clv * 100, 2)}%`}</dd></div>
          <div><dt>{t('Status', 'Stanje')}</dt><dd>{s.betProven ? t('Profit proven', 'Plus je dokazan') : t('Not proven yet', 'Još nije dokazano')}</dd></div>
          <div><dt>{t('All good odds in simulation', 'Sve dobre kvote u simulaciji')}</dt><dd>{int(s.value.n)}, {t('return', 'povraćaj')} {signed(s.value.roi * 100)}%</dd></div>
          <div><dt>{t('Total points error', 'Greška ukupnih poena')}</dt><dd>{num(s.totals.mae)}{s.totals.marketMae !== null ? ` (${t('bookmaker', 'kladionica')} ${num(s.totals.marketMae)})` : ''}</dd></div>
        </dl>
        {!s.betProven && <p className="note">{t('Until a profit is proven, do not stake real money.', 'Dok plus nije dokazan, ne ulaži pravi novac.')}</p>}
      </Section>
      <Section title={t('What the model uses most', 'Šta model najviše koristi')}>
        <Bars rows={(s.how?.groups ?? s.importance).map((i) => ({ label: fromEngine(groupEn, i.group), value: i.share, text: pct(i.share) }))} />
      </Section>
      <Section title={t('By month', 'Po mesecima')}>
        <div className="table-wrap"><table>
          <thead><tr><th>{t('Month', 'Mesec')}</th><th className="r">{t('Total', 'Ukupno')}</th><th className="r">{t('Hits', 'Pogođeni')}</th><th className="r">{t('Misses', 'Promašeni')}</th><th className="r">{t('Success rate', 'Uspešnost')}</th></tr></thead>
          <tbody>{[...s.months].reverse().map((m) => <tr key={m.month}><th scope="row">{monthYear(m.month)}</th><td className="r">{int(m.total)}</td><td className="r">{int(m.hit)}</td><td className="r">{int(m.total - m.hit)}</td><td className="r">{pct(m.pct, 1)}</td></tr>)}</tbody>
        </table></div>
      </Section>
      <p className="hint">{t(`Model trained ${dayTime(s.trainedAt)} on ${int(s.trainedOn)} games. Data since ${shortDate('2013-10-29')}`, `Model treniran ${dayTime(s.trainedAt)} na ${int(s.trainedOn)} mečeva. Podaci od ${shortDate('2013-10-29')}`)}</p>
    </>
  );
}
