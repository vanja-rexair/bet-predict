import { setLang, t, useLang, type Lang } from '../i18n/index.ts';

const LANGS: [Lang, string, string][] = [['en', 'EN', 'English'], ['sr', 'SR', 'Srpski']];

export function LangSwitch() {
  const lang = useLang();
  return (
    <div className="lang" role="group" aria-label={t('Language', 'Jezik')}>
      {LANGS.map(([k, short, name]) => (
        <button key={k} type="button" lang={k} title={name} aria-label={name} aria-pressed={k === lang} onClick={() => setLang(k)}>{short}</button>
      ))}
    </div>
  );
}
