import { useState } from 'react';
import type { Miss, Stats } from '../../../engine/src/types.ts';
import { useData } from '../api.ts';
import { int, num, pct, shortDate, signed } from '../format.ts';
import { Bars } from '../components/charts.tsx';
import { Empty, Loading, Section, Segmented } from '../components/ui.tsx';
import { fromEngine, t } from '../i18n/index.ts';
import { categoryEn, factorEn, LESSON_EN, summaryEn } from '../i18n/engineText.ts';

type Kind = 'all' | 'greška' | 'varijansa';

export function Mistakes() {
  const { data, error } = useData<{ rows: Miss[] }>('misses.json', 300_000);
  const s = useData<Stats>('stats.json', 300_000).data;
  const [kind, setKind] = useState<Kind>('all');
  const [limit, setLimit] = useState(15);
  if (!data || !s) return <Loading error={error} />;
  const rows = data.rows.filter((r) => kind === 'all' || r.pm.nature === kind);
  return (
    <>
      <Section title={t('Why the model misses', 'Zašto model promašuje')} hint={t(
        `${int(s.missTotal)} misses since 2018/19 have been analysed. In ${pct(s.varianceShare)} of them we estimate that chance decided the game: unusual shooting, a close finish or an injury during play.`,
        `Analizirano je ${int(s.missTotal)} promašaja od 2018/19. U ${pct(s.varianceShare)} slučajeva procena je da je presudila slučajnost: šut koji odstupa od proseka, tesna završnica ili povreda u meču.`)}>
        <Bars rows={s.missCategories.map((c) => ({ label: fromEngine(categoryEn, c.category), value: c.n, text: `${int(c.n)} (${pct(c.share)})` }))} />
      </Section>
      <Section title={t('Lessons learned', 'Naučene lekcije')} hint={t('For each situation we compare how often the favourite should have won with how often it did. A correction is added only when the difference is statistically significant (at least 200 games and |z| of 2).', 'Za svaku situaciju poredi se koliko je favorit trebalo da pobeđuje i koliko je zaista pobeđivao. Korekcija se uvodi samo kad je razlika statistički značajna (najmanje 200 mečeva i |z| od 2).')}>
        <p className="note">
          {s.lessonGate.active
            ? t(`Corrections by situation are on: log loss ${num(s.lessonGate.after, 4)} instead of ${num(s.lessonGate.before, 4)}.`,
              `Korekcije po situacijama su uključene: log loss ${num(s.lessonGate.after, 4)} umesto ${num(s.lessonGate.before, 4)}.`)
            : t(`Corrections by situation are currently off because they did not improve predictions on earlier games (log loss ${num(s.lessonGate.after, 4)} against ${num(s.lessonGate.before, 4)}).`,
              `Korekcije po situacijama su trenutno isključene jer na ranijim mečevima ne poboljšavaju predikciju (log loss ${num(s.lessonGate.after, 4)} prema ${num(s.lessonGate.before, 4)}).`)}{' '}
          {s.teamGate.active ? t('Corrections by team are on.', 'Korekcije po timovima su uključene.') : t('Corrections by team are off for the same reason.', 'Korekcije po timovima su isključene iz istog razloga.')}{' '}
          {t('The core model still learns from every game: it updates ratings, efficiency and player scores, and is retrained regularly.', 'Osnovni model svejedno uči iz svakog meča: menja rejtinge, efikasnost i ocene igrača, i redovno se ponovo trenira.')}
        </p>
        <div className="table-wrap">
          <table>
            <thead><tr><th>{t('Situation', 'Situacija')}</th><th className="r">{t('Games', 'Mečeva')}</th><th className="r">{t('Expected', 'Očekivano')}</th><th className="r">{t('Actual', 'Stvarno')}</th><th className="r">z</th><th>{t('Status', 'Stanje')}</th></tr></thead>
            <tbody>{s.lessons.map((l) => (
              <tr key={l.key}><th scope="row">{t(LESSON_EN[l.key] ?? l.label, l.label)}</th><td className="r">{int(l.n)}</td><td className="r">{pct(l.expected, 1)}</td><td className="r">{pct(l.actual, 1)}</td><td className="r">{signed(l.z)}</td>
                <td className={l.active ? '' : 'muted'}>{l.active ? t('Significant deviation', 'Značajno odstupanje') : t('Well estimated', 'Dobro procenjeno')}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </Section>
      <Section title={t('Latest misses', 'Poslednji promašaji')}>
        <Segmented label={t('Type', 'Vrsta')} value={kind} onChange={setKind} options={[['all', t('All', 'Svi')], ['greška', t('Misjudgement', 'Greška procene')], ['varijansa', t('Chance', 'Slučajnost')]]} />
        {!rows.length ? <Empty>{t('No misses in this group.', 'Nema promašaja u ovoj grupi.')}</Empty> : (
          <ul className="misses">
            {rows.slice(0, limit).map((m) => (
              <li key={m.id}>
                <div className="miss-head"><strong>{m.away} {m.as} : {m.hs} {m.home}</strong><span className="muted">{shortDate(m.date)} {t('Pick', 'Izbor')} {m.pick} {pct(m.p)}{m.src === 'live' ? t(', live', ', uživo') : ''}</span></div>
                <p><span className="tag">{fromEngine(categoryEn, m.pm.category)}</span> {fromEngine(summaryEn, m.pm.summary)}</p>
                {m.pm.factors.length > 0 && <p className="muted small">{m.pm.factors.map((f) => `${fromEngine(factorEn, f.label)}: ${signed(f.points, 0)} ${t('pts', 'p.')}`).join('; ')}</p>}
              </li>
            ))}
          </ul>
        )}
        {rows.length > limit && <button type="button" className="btn center" onClick={() => setLimit(limit + 25)}>{t('Show more', 'Prikaži još')}</button>}
      </Section>
    </>
  );
}
