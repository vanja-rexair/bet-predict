import { useState, type FormEvent } from 'react';
import { cleanServer, getBudget, getServer, isNative, setServer } from '../api.ts';
import { askNotifications, getLevel, syncBackground } from '../native.ts';
import { Section } from '../components/ui.tsx';
import { t } from '../i18n/index.ts';
import { LangSwitch } from '../components/LangSwitch.tsx';

export function Settings() {
  const [url, setUrl] = useState(getServer());
  const [level, setLevel] = useState(getLevel());
  const [budget, setBudget] = useState(String(getBudget()));
  const [saved, setSaved] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    const next = cleanServer(url);
    try {
      if (next) {
        const r = await fetch(`${next}/data/events.json`, { cache: 'no-cache', signal: AbortSignal.timeout(8000) });
        if (!r.ok) throw new Error();
      }
      setServer(next);
      setUrl(next);
      localStorage.setItem('bp.level', String(level));
      if (isNative) {
        const ok = await askNotifications();
        await syncBackground();
        setMsg(ok ? t('Saved. Notifications are on.', 'Sačuvano. Obaveštenja su uključena.') : t('Saved, but notifications are not allowed in the phone settings.', 'Sačuvano, ali obaveštenja nisu dozvoljena u podešavanjima telefona.'));
      } else setMsg(t('Saved.', 'Sačuvano.'));
    } catch {
      setMsg(t('The server at that address is not responding. Check the address, that the computer is on and that the devices are on the same network.', 'Servis na toj adresi ne odgovara. Proverite adresu, da li je računar uključen i da li su uređaji na istoj mreži.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Section title={t('Language', 'Jezik')}><LangSwitch /></Section>
      <Section title={t('Server connection', 'Veza sa servisom')} hint={isNative
        ? t('Enter the address the server prints when it starts on your computer, for example http://192.168.1.10:8787, or your hosting address.', 'Upišite adresu koju servis ispisuje pri pokretanju na računaru, na primer http://192.168.1.10:8787, ili adresu svog hostinga.')
        : t('On the web this usually stays empty. Enter an address only if the server runs on another computer.', 'Na webu obično ostaje prazno. Upišite adresu samo ako servis radi na drugom računaru.')}>
        <form className="form" onSubmit={save}>
          <label className="field">{t('Server address', 'Adresa servisa')}
            <input type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://192.168.1.10:8787" />
          </label>
          {isNative && (
            <label className="field">{t('Notifications (in Serbian)', 'Obaveštenja')}
              <select value={level} onChange={(e) => setLevel(Number(e.target.value))}>
                <option value={1}>{t('All changes', 'Sve promene')}</option>
                <option value={2}>{t('Important: injuries, odds, results', 'Važno: povrede, kvote, ishodi')}</option>
                <option value={3}>{t('Only changes of favourite and key player injuries', 'Samo promena favorita i povrede ključnih igrača')}</option>
                <option value={9}>{t('Off', 'Isključeno')}</option>
              </select>
            </label>
          )}
          <button className="btn primary" type="submit" disabled={busy}>{busy ? t('Checking…', 'Proveravam…') : t('Save', 'Sačuvaj')}</button>
          <p role="status" className="hint">{msg}</p>
        </form>
      </Section>
      <Section title={t('Betting budget', 'Budžet za klađenje')} hint={t('Used to calculate suggested stakes. Enter only an amount you can afford to lose. It stays on this device.', 'Od njega se računa predlog uloga. Upiši samo iznos koji možeš da izgubiš. Ostaje na ovom uređaju.')}>
        <form className="form" onSubmit={(e) => { e.preventDefault(); const v = Math.round(Number(budget.replace(/\D/g, ''))); if (v > 0) { localStorage.setItem('bp.budget', String(v)); setBudget(String(v)); setSaved(true); } }}>
          <label className="field">{t('Total budget (RSD)', 'Ukupan budžet (din)')}
            <input type="text" inputMode="numeric" value={budget} onChange={(e) => { setBudget(e.target.value); setSaved(false); }} />
          </label>
          <button className="btn primary" type="submit">{t('Save budget', 'Sačuvaj budžet')}</button>
          <p role="status" className="hint">{saved ? t('Saved.', 'Sačuvano.') : ''}</p>
        </form>
      </Section>
      <Section title={t('Background tracking', 'Praćenje u pozadini')}>
        <p>{t('The server on your computer or hosting checks games even when the app is closed: every 2 minutes during play and every 4 to 20 minutes before that. It records odds, injuries, changes of favourite and results.', 'Servis na računaru ili hostingu proverava mečeve i kad je aplikacija zatvorena: na 2 minuta dok se igra, na 4 do 20 minuta pre toga. Beleži kvote, povrede, promene favorita i rezultate.')}</p>
        {isNative && <p>{t('The phone checks for new events about every 15 minutes. If notifications are late, turn off battery saving for this app.', 'Telefon proverava nove događaje otprilike na svakih 15 minuta. Ako obaveštenja kasne, isključite štednju baterije za ovu aplikaciju.')}</p>}
      </Section>
      <Section title={t('About the predictions', 'O predikcijama')}>
        <p>{t('The model gives probabilities, not certain results. No model can call every NBA game: even bookmakers’ favourites win only about 68% of the time. If you bet, do it responsibly and only with money you can afford to lose.', 'Model daje verovatnoće, ne sigurne ishode. Nijedan model ne može da pogodi sve NBA mečeve: i kladionice pogađaju favorita u oko 68% mečeva. Ako se kladite, radite to odgovorno i samo novcem koji možete da izgubite.')}</p>
        <p className="hint">{t('Data: ESPN (public API), the official NBA injury report, sportsdataverse and football-data.co.uk. Free, with no accounts or keys.', 'Podaci: ESPN (javni API), zvanični NBA izveštaj o povredama i sportsdataverse. Besplatno, bez naloga i ključeva.')}</p>
      </Section>
    </>
  );
}
