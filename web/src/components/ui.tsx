import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { int, level, levelName, num, pct, signed } from '../format.ts';
import type { Flat, RecordRow } from '../../../engine/src/types.ts';
import { t } from '../i18n/index.ts';

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}

export function Section({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      <h2>{title}</h2>
      {hint && <p className="hint">{hint}</p>}
      {children}
    </section>
  );
}

/** Da li se isplati: potrebna uspešnost za tu kvotu, stvarni povraćaj i koliko se uzorku sme verovati. */
function WorthIt({ f }: { f: Flat }) {
  const acc = f.hit / f.n, need = f.roi > -1 ? acc / (1 + f.roi) : 1 / f.odds;
  const few = f.n < 300;
  const verdict = few ? (f.roi > 0 ? t('In profit so far, but the sample is too small to conclude', 'Trenutno u plusu, ali je uzorak premali za zaključak') : t('At a loss so far, small sample', 'Trenutno u minusu, uzorak je mali')) : f.roi > 0 ? t('In profit', 'U plusu') : t('Not profitable', 'Ne isplati se');
  return (
    <p className="worth">
      <span>{t('Break-even at', 'Za nulu treba')} <strong>{pct(need, 1)}</strong> {t('correct', 'pogodaka')}</span>
      <span>{t('Return', 'Povraćaj')} <strong>{signed(f.roi * 100)}%</strong></span>
      <span>{verdict} ({int(f.n)})</span>
    </p>
  );
}

/** Ukupno, pogođeni, promašeni i uspešnost: glavni zapis koji se vidi na vrhu. */
export function RecordStrip({ r }: { r: RecordRow }) {
  return (
    <>
    <dl className="record">
      <div><dt>{t('Total', 'Ukupno mečeva')}</dt><dd>{int(r.total)}</dd></div>
      <div><dt>{t('Hits', 'Pogođeni')}</dt><dd>{int(r.hit)}</dd></div>
      <div><dt>{t('Misses', 'Promašeni')}</dt><dd>{int(r.miss)}</dd></div>
      <div><dt>{t('Success rate', 'Uspešnost')}</dt><dd>{r.total ? pct(r.pct, 1) : '–'}{r.flat && r.flat.n > 0 && <span className="avg-odd">{t('average odds', 'prosečna kvota')} {num(r.flat.odds, 2)}</span>}</dd></div>
    </dl>
    {r.flat && r.flat.n > 0 && <WorthIt f={r.flat} />}
    </>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}

export function Loading({ error }: { error: boolean }) {
  return <Empty>{error ? t('Data is not available right now. Check that the server is running and that the address in settings is correct.', 'Podaci trenutno nisu dostupni. Proverite da li servis radi i da li je adresa u podešavanjima tačna.') : t('Loading data…', 'Učitavam podatke…')}</Empty>;
}

export function Verdict({ hit }: { hit: boolean }) {
  return <span className={`verdict ${hit ? 'hit' : 'miss'}`}><span aria-hidden="true">{hit ? '✓' : '✕'}</span> {hit ? t('Hit', 'Pogodak') : t('Miss', 'Promašaj')}</span>;
}

/**
 * Tekst sa objašnjenjem koje se otvara prelaskom miša, fokusom ili dodirom.
 * Oblačić je `fixed` da ga ne bi odsekla tabela koja se pomera u stranu.
 */
export function Explain({ children, tip }: { children: ReactNode; tip: ReactNode }) {
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  const id = useId();
  const show = () => {
    const r = ref.current!.getBoundingClientRect();
    const left = Math.max(12, Math.min(r.left, document.documentElement.clientWidth - 312));
    setPos(r.bottom + 170 > innerHeight ? { left, bottom: innerHeight - r.top + 6 } : { left, top: r.bottom + 6 });
  };
  const hide = () => setPos(null);
  const open = pos !== null;
  useEffect(() => {
    if (!open) return;
    addEventListener('scroll', hide, true);
    addEventListener('resize', hide);
    return () => { removeEventListener('scroll', hide, true); removeEventListener('resize', hide); };
  }, [open]);
  return (
    <>
      <button ref={ref} type="button" className="explain" aria-describedby={open ? id : undefined} onClick={show} onFocus={show} onBlur={hide}
        onPointerEnter={(e) => e.pointerType === 'mouse' && show()} onPointerLeave={(e) => e.pointerType === 'mouse' && hide()}
        onKeyDown={(e) => { if (e.key === 'Escape') hide(); }}>{children}</button>
      {pos && <span role="tooltip" id={id} className="explain-tip" style={pos}>{tip}</span>}
    </>
  );
}

/** Status sigurnosti prognoze; tekst nosi značenje, boja samo pomaže. */
export function Chip({ c }: { c: number }) {
  return <span className={`chip chip-${level(c)}`}>{levelName(level(c))}</span>;
}

