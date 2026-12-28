import { useState, type ReactNode } from 'react';
import type { GameView, Stats } from '../../../engine/src/types.ts';
import { useData } from '../api.ts';
import { int, num, pct, pickTeam } from '../format.ts';
import { Bars, Diverging } from '../components/charts.tsx';
import { Chip, Empty, Loading } from '../components/ui.tsx';
import { fromEngine, t } from '../i18n/index.ts';
import { groupEn, modelEn, PARAM_EN, statusEn } from '../i18n/engineText.ts';

const share = (v: number) => (v < 0.005 ? t('under 1%', 'ispod 1%') : pct(v));

function Example({ games, weights }: { games: GameView[]; weights: { name: string; weight: number }[] }) {
  const list = games.filter((g) => g.models?.length);
  const [id, setId] = useState(0);
  const g = list.find((x) => x.id === id) ?? list[0];
  if (!g) return <Empty>{t('An example will appear when the next games are published.', 'Primer će se pojaviti kad se objave naredni mečevi.')}</Empty>;
  const pick = pickTeam(g);
  const forPick = (p: number) => (g.pick === 'home' ? p : 1 - p);
  return (
    <>
      <label className="field example">{t('Game', 'Meč')}
        <select value={g.id} onChange={(e) => setId(Number(e.target.value))}>
          {list.map((x) => <option key={x.id} value={x.id}>{x.away.name} @ {x.home.name}</option>)}
        </select>
      </label>
      <p>{t('Pick', 'Izbor')}: <strong>{pick.name}</strong>, {pct(g.confidence)}. {t('Chance for that team from each model:', 'Šansa za taj tim po svakom modelu:')}</p>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Model</th><th className="r">{t('Chance', 'Šansa')}</th><th className="r">{t('Weight', 'Težina')}</th></tr></thead>
          <tbody>
            {g.models!.map((m) => <tr key={m.name}><th scope="row">{fromEngine(modelEn, m.name)}</th><td className="r">{pct(forPick(m.p))}</td><td className="r">{pct(weights.find((w) => w.name === m.name)?.weight ?? 0)}</td></tr>)}
            <tr><th scope="row"><strong>{t('Final', 'Konačno')}</strong></th><td className="r"><strong>{pct(g.confidence)}</strong></td><td className="r">–</td></tr>
          </tbody>
        </table>
      </div>
      <p className="hint">{t('What influenced the logistic regression and the trees most. A longer bar means more impact.', 'Šta je najviše uticalo na logističku regresiju i stabla. Duža traka znači veći uticaj.')}</p>
      <div className="narrow"><Diverging rows={g.factors.map((f) => ({ label: fromEngine(groupEn, f.group), value: f.value }))} left={g.away.abbr} right={g.home.abbr} /></div>
      {[...g.outHome, ...g.outAway].length > 0 && <p className="hint">{t('Injuries taken into account', 'Uzete u obzir povrede')}: {[...g.outHome, ...g.outAway].map((o) => `${o.name} (${fromEngine(statusEn, o.status).toLowerCase()})`).join(', ')}.</p>}
    </>
  );
}

function Q({ q, open, children }: { q: string; open?: boolean; children: ReactNode }) {
  return <details className="faq" open={open}><summary>{q}</summary><div className="faq-a">{children}</div></details>;
}

export function How() {
  const { data: s, error } = useData<Stats>('stats.json', 300_000);
  const games = useData<{ games: GameView[] }>('today.json', 60_000).data?.games ?? [];
  if (!s?.how) return <Loading error={error} />;
  const { groups, params, weights, games: n } = s.how;
  const sure = s.byConfidence.filter((b) => b.min === 0.75 || b.min === 0.8);
  return (
    <section className="faq-list">
      <h2>{t('Frequently asked questions', 'Česta pitanja')}</h2>
      <Q q={t('How is the winner picked?', 'Kako se bira ko će pobediti?')} open>
        <ol className="steps">
          <li>{t(<><strong>Data is collected</strong> that is known before the game: results, statistics, line-ups, injuries, schedule and travel.</>, <><strong>Skupe se podaci</strong> poznati pre meča: rezultati, statistika, sastav, povrede, raspored i putovanje.</>)}</li>
          <li>{t(<><strong>{params.length} parameters are calculated.</strong> Most compare the home and away teams.</>, <><strong>Izračuna se {params.length} parametara.</strong> Većina poredi domaćina i gosta.</>)}</li>
          <li>{t(<><strong>Five models each give a chance.</strong> They learned from {int(s.trainedOn)} games, with recent ones counting more.</>, <><strong>Pet modela daje svoju šansu.</strong> Učili su na {int(s.trainedOn)} mečeva, a noviji vrede više.</>)}</li>
          <li>{t(<><strong>The chances are combined</strong> into one, with weights learned from earlier games.</>, <><strong>Šanse se spoje</strong> u jednu, sa težinama naučenim na ranijim mečevima.</>)}</li>
          <li>{t(<><strong>The team above 50% is picked.</strong> If we recommend a bet on the other side, that becomes the final decision. The decision locks at tip-off and determines a hit or a miss.</>, <><strong>Bira se tim sa više od 50%.</strong> Ako preporučimo opkladu na drugu stranu, ona je konačna odluka. Na početku meča se odluka zaključava i po njoj se računa pogodak ili promašaj.</>)}</li>
        </ol>
      </Q>
      <Q q={t('What affects the pick most?', 'Šta najviše utiče na izbor?')}>
        <p>{t(<>Average impact of each group over the last {int(n)} games. The weights were not set by hand; the model learned them.</>, <>Prosečan uticaj svake grupe u poslednjih {int(n)} mečeva. Težine nisu zadate ručno, model ih je naučio.</>)}</p>
        <Bars rows={groups.map((g) => ({ label: fromEngine(groupEn, g.group), value: g.share, text: share(g.share) }))} />
      </Q>
      <Q q={t('How was the percentage for a game calculated?', 'Kako se došlo do procenta za određeni meč?')}><Example games={games} weights={weights} /></Q>
      <Q q={t('Which parameters are used?', 'Koji se sve parametri koriste?')}>
        <p>{t('The percentage is the share of a parameter in the total impact. Similar parameters (such as Elo and Glicko) share the impact between them.', 'Procenat je udeo parametra u ukupnom uticaju. Slični parametri (na primer Elo i Glicko) dele uticaj između sebe.')}</p>
        {groups.map((g) => {
          const list = params.filter((p) => p.group === g.group);
          return (
            <details key={g.group} className="param-group">
              <summary>{fromEngine(groupEn, g.group)} <span className="muted">{list.length}, {t('group impact', 'uticaj grupe')} {share(g.share)}</span></summary>
              <dl>{list.map((p) => <div key={p.key}><dt>{t(PARAM_EN[p.key]?.[0] ?? p.label, p.label)} <span className="muted">{share(p.share)}</span></dt><dd>{t(PARAM_EN[p.key]?.[1] ?? p.desc, p.desc)}</dd></div>)}</dl>
            </details>
          );
        })}
      </Q>
      <Q q={t('Who chose these parameters?', 'Ko je izabrao ove parametre?')}>
        <p>{t('The starting list comes from the project specification: efficiency per possession, four factors, players, fatigue and travel. It is then tested in time order: the model predicts a month it has not seen. That is how player ratings were added, because they reduced the error on both older and newer seasons. Anything that does not help stays off.', 'Polazna lista je iz specifikacije projekta: efikasnost po posedu, četiri faktora, igrači, zamor i putovanje. Zatim se proverava redom kroz vreme: model predviđa mesec koji nije video. Tako je dodat rejting igrača, jer je smanjio grešku i na starijim i na novijim sezonama. Ono što ne pomaže ostaje isključeno.')}</p>
      </Q>
      <Q q={t('Do odds affect the prediction?', 'Da li kvote utiču na prognozu?')}><p>{t('No. Odds are displayed and used for stake suggestions and comparison, but they are not part of the prediction.', 'Ne. Kvote se prikazuju i služe za predlog uloga i poređenje, ali ne ulaze u prognozu.')}</p></Q>
      <Q q={t('How are injuries taken into account?', 'Kako se uzimaju u obzir povrede?')}>
        <p>{t('A player who is out is removed, and their minutes go to the others or to a replacement-level player. A day-to-day player is given about a 60% chance of playing. Injuries are checked constantly, so the prediction can change until tip-off.', 'Igrač koji ne igra se izbacuje, a njegove minute preuzimaju ostali ili igrač zamenskog nivoa. Neizvesnom igraču se računa oko 60% šanse da igra. Povrede se proveravaju stalno, pa se prognoza može promeniti do početka meča.')}</p>
      </Q>
      <Q q={t('What do Uncertain, Moderate, Safe and Very safe mean?', 'Šta znače Neizvesno, Umereno, Sigurno i Veoma sigurno?')}>
        <ul className="chips">
          {([[0.5, t('under 60%', 'ispod 60%')], [0.6, t('from 60%', 'od 60%')], [0.7, t('from 70%', 'od 70%')], [0.8, t('from 80%', 'od 80%')]] as const).map(([c, text]) => <li key={c}><Chip c={c} /> {text}</li>)}
        </ul>
        <p>{t(<>Even “very safe” picks lose sometimes: {sure.map((b) => `at ${pct(b.min)} and over, ${pct(b.pct, 1)} were correct`).join(', ')}.</>, <>Ni „veoma sigurno” ne znači da se ne gubi: {sure.map((b) => `od ${pct(b.min)} naviše pogođeno je ${pct(b.pct, 1)}`).join(', ')}.</>)}</p>
      </Q>
      <Q q={t('How does the model learn from its misses?', 'Kako model uči iz grešaka?')}>
        <p>{t(<>Team and player ratings change after every game, and the model is retrained regularly. Every miss gets an analysis on the Misses page. Extra corrections by situation are currently {s.lessonGate.active ? 'on' : 'off'}, and by team {s.teamGate.active ? 'on' : 'off'}: they run only while they are shown to reduce the error.</>, <>Posle svakog meča menjaju se rejtinzi timova i igrača, a model se redovno ponovo trenira. Svaki promašaj dobija analizu na strani Greške. Dodatne korekcije po situacijama su trenutno {s.lessonGate.active ? 'uključene' : 'isključene'}, a po timovima {s.teamGate.active ? 'uključene' : 'isključene'}: rade samo dok dokazano smanjuju grešku.</>)}</p>
      </Q>
      <Q q={t('How is the suggested stake calculated?', 'Kako se računa predlog uloga?')}>
        <p>{t(<>With a quarter of the Kelly formula: the better the odds compared with our chance, the larger the stake, up to 3% of the budget. No stake is suggested for games we do not recommend. In simulation these stakes {s.staking.roi < 0 ? 'lost' : 'earned'} {num(Math.abs(s.staking.roi) * 100)} RSD per 100 staked, so follow them on paper.</>, <>Četvrtinom Kelly formule: što je kvota bolja u odnosu na našu šansu, ulog je veći, najviše 3% budžeta. Kad meč ne preporučujemo, ulog se ne predlaže. U simulaciji su ovi ulozi {s.staking.roi < 0 ? 'izgubili' : 'doneli'} {num(Math.abs(s.staking.roi) * 100)} din na svakih 100, pa ih prati na papiru.</>)}</p>
      </Q>
      <Q q={t('How often is the model right?', 'Koliko često model pogađa?')}>
        <p>{t(<>Since 2018/19 it has been right on {pct(s.overall.pct, 1)} of {int(s.overall.total)} games in simulation. All the numbers are on the Stats page.</>, <>Od 2018/19 pogodio je {pct(s.overall.pct, 1)} od {int(s.overall.total)} mečeva u simulaciji. Svi brojevi su na strani Učinak.</>)}</p>
      </Q>
      <Q q={t('What is not used?', 'Šta se ne koristi?')}><p>{t('Camera data on player movement and the split of bets at bookmakers, because there is no free source for them.', 'Podaci sa kamera o kretanju igrača i odnos uplata na kladionicama, jer za njih nema besplatnog izvora.')}</p></Q>
      <Q q={t('When does it say “Bet”?', 'Kada piše „Igraj”?')}>
        <p>{t('When our chance for a team is at least 40% and at least 5% better than the odds require (odds of 2.00 require 50%). It can be an underdog if the analysis sees more than the bookmaker. The recommendation locks at tip-off and is measured on the Stats page. The same rule lost money in simulation, so recommendations are followed on paper for now.', 'Kad naša šansa za tim iznosi bar 40% i bar 5% je bolja od onoga što kvota traži (kvota 2,00 traži 50%). Može biti i autsajder, ako analiza vidi više nego kladionica. Preporuka se zaključava na početku meča i meri se na strani Učinak. Isto pravilo je u simulaciji bilo u minusu, pa se preporuke za sada prate papirno.')}</p>
      </Q>

      <h2 className="faq-sub">{t('Football', 'Fudbal')}</h2>
      <Q q={t('How are football predictions made?', 'Kako se prave fudbalske prognoze?')}>
        <p>{t('Data comes from football-data.co.uk (free, 38 leagues): results, half-time scores, shots on target, xG and average bookmaker odds. Each team gets an attack and defence estimate from matches in the last two years, with recent matches counting more, so form is included. Shots on target are used alongside goals because they depend less on luck. This gives the expected goals for both teams (Dixon-Coles model), and from those the chance of every possible score and every bet: 1X2, double chance, total goals, home and away goals, both teams to score, halves and combinations.', 'Podaci su sa football-data.co.uk (besplatno, 38 liga): rezultati, poluvremena, udarci u okvir, xG i prosečne kvote kladionica. Svaki tim dobija procenu napada i odbrane iz mečeva u poslednje dve godine, a noviji mečevi vrede više, pa je forma uračunata. Pored golova koriste se i udarci u okvir, jer manje zavise od sreće. Iz toga se dobijaju očekivani golovi oba tima (Dixon-Coles model), a iz njih šansa za svaki mogući rezultat i za svaku igru: 1X2, duplu šansu, ukupno golova, golove domaćina i gosta, GG, poluvremena i kombinacije.')}</p>
        <p>{t('Odds do not affect the prediction. Each bet shows its fair odds: the lowest odds at which it pays off.', 'Kvote ne utiču na prognozu. Pored svake igre piše fer kvota: najmanja kvota za koju se igra isplati.')}</p>
      </Q>
      <Q q={t('What is “Our decision” in football?', 'Šta je „Naša odluka” kod fudbala?')}>
        <p>{t('The most likely bet with fair odds of at least 1.30 (a chance of up to 77%). It decides whether the match counts as a hit or a miss. Value bets, where the odds are better than our estimate, lost money in simulation, so they are shown for information only.', 'Najverovatnija igra čija je fer kvota bar 1,30 (šansa do 77%). Po njoj se meč računa kao pogodak ili promašaj. Igre sa vrednošću, gde je kvota bolja od naše šanse, u simulaciji su bile u minusu, pa se samo prikazuju kao informacija.')}</p>
      </Q>
      <Q q={t('Why does a ticket with many matches almost never win?', 'Zašto tiket sa mnogo parova skoro nikad ne prolazi?')}>
        <p>{t('The chances multiply. If each match wins 75% of the time, a ticket of 4 wins 32% of the time and a ticket of 15 only 1.3%. The bookmaker adds a margin to every match, so that multiplies too. The Ticket page shows the real chance and whether the total odds are better than the fair odds.', 'Šanse parova se množe. Ako svaki par prolazi sa 75%, tiket od 4 para prolazi sa 32%, a tiket od 15 parova sa 1,3%. Kladionica na svaki par uračunava maržu, pa se i ona množi. Strana Tiket pokazuje stvarnu šansu i da li je ukupna kvota veća od fer kvote.')}</p>
      </Q>
      <Q q={t('Which leagues are not covered?', 'Koje lige nisu pokrivene?')}><p>{t('Leagues without free data, such as Bosnia and Herzegovina, Serbia and the ABA League. Basketball player bets (player points) are not covered either.', 'Lige bez besplatnih podataka, na primer BiH, Srbija i ABA liga. Košarkaški igrači (poeni igrača) takođe nisu pokriveni.')}</p></Q>

      <h2 className="faq-sub">{t('Glossary', 'Terminologija')}</h2>
      <Q q="Elo">
        <p>{t('A team strength rating that works as it does in chess. Every team has a number (the average is about 1500). After a game the winner takes points from the loser: more for beating a stronger opponent or winning clearly, fewer for beating a weaker one. The rating gap between two teams, plus home advantage, gives the chance of winning.', 'Rejting snage tima, isti princip kao u šahu. Svaki tim ima broj (prosek je oko 1500). Posle meča pobednik uzima poene od poraženog: više ako je pobedio jačeg protivnika ili pobedio ubedljivo, manje ako je pobedio slabijeg. Iz razlike rejtinga dva tima, uz prednost domaćeg terena, dobija se šansa za pobedu.')}</p>
        <p>{t('Example: a team rated 1600 against a team rated 1500 on a neutral court has about a 64% chance.', 'Primer: tim sa 1600 protiv tima sa 1500 na neutralnom terenu ima oko 64% šanse.')}</p>
      </Q>
      <Q q="Glicko">
        <p>{t(<>An improved Elo. Besides the rating it also tracks <strong>how reliable the rating is</strong>. At the start of a season, or after a big change in the team, reliability is low, so the rating reacts faster to new results. Once a team has played many games, the rating settles and changes more slowly.</>, <>Unapređen Elo. Pored rejtinga pamti i <strong>koliko je rejting pouzdan</strong>. Na početku sezone, ili posle velike promene u timu, pouzdanost je mala, pa rejting brže reaguje na nove rezultate. Kad tim odigra mnogo mečeva, rejting se smiri i menja se sporije.</>)}</p>
      </Q>
      <Q q={t('Logistic regression', 'Logistička regresija')}>
        <p>{t('A simple statistical model that gives each parameter (form, fatigue, injuries, efficiency...) a weight: how much it moves the chance and in which direction. The contributions are added up and turned into a percentage between 0 and 100%. Strength: it is easy to see why the model decided something. Weakness: it does not see combinations, for example that fatigue is worse when the team is also travelling.', 'Jednostavan statistički model koji svakom parametru (forma, umor, povrede, efikasnost...) daje težinu: koliko on pomera šansu i u kom smeru. Saberu se svi doprinosi, a zbir se pretvori u procenat između 0 i 100%. Prednost: lako se vidi zašto je model nešto odlučio. Mana: ne vidi kombinacije, na primer da je umor gori kad tim i putuje.')}</p>
      </Q>
      <Q q="Gradient boosting">
        <p>{t('A model made of hundreds of small “decision trees”. A tree asks a series of questions such as “did the favourite play yesterday?” → “is their best player missing?” and gives a small correction for each answer. Every new tree learns from the errors of the previous ones. Unlike logistic regression it captures combinations of factors, but it is harder to explain.', 'Model sastavljen od stotina malih „stabala odlučivanja”. Stablo postavlja niz pitanja tipa „da li je favorit igrao juče?” → „da li mu fali najbolji igrač?” i za svaki odgovor daje malu korekciju. Svako novo stablo uči na greškama prethodnih. Za razliku od logističke regresije, hvata kombinacije faktora, ali ga je teže objasniti.')}</p>
      </Q>
      <Q q={t('Point margin', 'Razlika poena')}>
        <p>{t('The fifth model does not predict the winner, but how many points the home team will win or lose by (for example +4.5). That margin and the usual spread of NBA results give the chance of winning. It is also used for the projected score on the card.', 'Peti model ne predviđa pobednika, nego za koliko poena će domaćin dobiti ili izgubiti (na primer +4,5). Iz te razlike i uobičajenog odstupanja NBA mečeva računa se šansa za pobedu. Koristi se i za projekciju rezultata na kartici.')}</p>
      </Q>
      <Q q={t('RAPM (player estimate)', 'RAPM (procena igrača)')}>
        <p>{t('How many points per 100 possessions a player adds to the team while on court, after accounting for who they played with and against. It is calculated from play-by-play data: each part of a game between two substitutions is one “stint” (these 5 against those 5, with a certain margin over a certain number of possessions). Each player’s contribution is extracted from hundreds of thousands of stints.', 'Koliko poena na 100 napada igrač donosi svom timu kad je na terenu, posle uračunavanja sa kim i protiv koga je igrao. Računa se iz zapisa poen po poen: svaki deo meča između dve izmene je jedna „deonica“ (ovih 5 protiv onih 5, toliko poena razlike na toliko napada). Iz stotina hiljada deonica izdvaja se doprinos svakog igrača.')}</p>
        <p>{t('Example: a player at +5 means the team, on average, gains 5 more points per 100 possessions than with an average player in the same spot. The estimate is calculated every week, only from games played before it, and recent stints count more. With RAPM the model was right on 67.1% of past games instead of 66.8%.', 'Primer: igrač sa +5 znači da tim sa njim, u proseku, dobija 5 poena više na 100 napada nego sa prosečnim igračem na istom mestu. Procena se računa svake nedelje, samo iz mečeva odigranih pre toga, a novije deonice vrede više. Sa RAPM-om model je na istoriji pogodio 67,1% umesto 66,8%.')}</p>
      </Q>
      <Q q={t('Combining the models (weights)', 'Spajanje modela (težine)')}>
        <p>{t('Five models give five chances. They do not count equally: earlier games show which model was more accurate, and it gets a larger weight. The weights are shown in the example at the top of this page.', 'Pet modela daje pet šansi. One se ne sabiraju podjednako: na ranijim mečevima se izmeri koji model je bio tačniji, i on dobija veću težinu. Težine se vide u primeru na vrhu ove strane.')}</p>
      </Q>
      <Q q={t('Four factors', 'Četiri faktora')}>
        <p>{t('The four things that decide a basketball game most (according to analyst Dean Oliver):', 'Četiri stvari koje najviše odlučuju košarkaški meč (po analitičaru Dinu Oliveru):')}</p>
        <ol className="steps">
          <li>{t(<><strong>Shooting (eFG%)</strong>: shooting percentage where a three is worth 1.5 times a two. The most important factor.</>, <><strong>Šut (eFG%)</strong>: procenat šuta gde trojka vredi 1,5 puta više od dvojke. Najvažniji faktor.</>)}</li>
          <li>{t(<><strong>Turnovers (TOV%)</strong>: how many possessions end in a turnover, without a shot.</>, <><strong>Izgubljene lopte (TOV%)</strong>: koliko napada se završi izgubljenom loptom, bez šuta.</>)}</li>
          <li>{t(<><strong>Offensive rebounding (ORB%)</strong>: how many of its own misses a team rebounds for another possession.</>, <><strong>Skok u napadu (ORB%)</strong>: koliko svojih promašaja tim vrati skokom i dobije novi napad.</>)}</li>
          <li>{t(<><strong>Free throws (FTr)</strong>: how often a team gets to the line compared with its number of shots.</>, <><strong>Slobodna bacanja (FTr)</strong>: koliko često tim stiže na liniju u odnosu na broj šuteva.</>)}</li>
        </ol>
        <p>{t('The model looks at each factor on offence and defence (what a team allows its opponent) and compares the two teams.', 'Model gleda svaki faktor u napadu i u odbrani (šta tim dozvoljava protivniku) i poredi dva tima.')}</p>
      </Q>
      <Q q={t('Efficiency per possession', 'Efikasnost po posedu')}>
        <p>{t('How many points a team scores, or allows, per 100 possessions. This makes fast and slow teams comparable: a fast team also scores more because it has more possessions, not only because it is better.', 'Koliko poena tim postigne, odnosno primi, na 100 napada. Ovako se porede timovi koji igraju brzo i sporo: brz tim daje više poena i zato što ima više napada, a ne samo zato što je bolji.')}</p>
      </Q>
      <Q q={t('Regression to the mean', 'Regresija ka sredini')}>
        <p>{t('Unusually good or bad results drift back to average over time, because part of them was luck. Example: a team that normally makes 36% of its threes but has made 45% over the last three games will probably not keep that up. It is expected to return to about 36%.', 'Neobično dobri ili loši rezultati se vremenom vraćaju ka proseku, jer je deo njih bio sreća. Primer: tim koji inače pogađa 36% trojki, a u poslednja tri meča pogađa 45%, verovatno neće nastaviti tako. Očekuje se da se vrati blizu 36%.')}</p>
        <p>{t('The model uses this in three places:', 'Model to koristi na tri mesta:')}</p>
        <ul className="plain">
          <li>{t(<><strong>Shooting:</strong> when a team has recently shot threes far above or below its average, that is not taken as true form.</>, <><strong>Šut:</strong> kad je tim nedavno šutirao trojke mnogo iznad ili ispod svog proseka, to se ne uzima kao prava forma.</>)}</li>
          <li>{t(<><strong>Between seasons:</strong> Elo and Glicko ratings move 25% back towards average, because teams change over the summer.</>, <><strong>Između sezona:</strong> Elo i Glicko rejting se pomere 25% nazad ka proseku, jer se timovi preko leta menjaju.</>)}</li>
          <li>{t(<><strong>Players:</strong> the estimate for a player with few minutes stays closer to average until there is enough data.</>, <><strong>Igrači:</strong> procena igrača sa malo odigranih minuta se drži bliže proseku, dok se ne skupi dovoljno podataka.</>)}</li>
        </ul>
      </Q>
      <Q q={t('Odds, EV and “break-even”', 'Kvota, EV i „treba za nulu”')}>
        <p>{t(<><strong>Decimal odds</strong> show how much comes back for a stake of 1: odds of 1.80 return 1.80. <strong>“Break-even”</strong> is 1 ÷ odds: at 1.80 you must be right at least 55.6% of the time to avoid a loss. <strong>EV</strong> (expected value) is our chance × odds − 1: with a 60% chance and odds of 1.80 that is +8%, so in the long run you would expect a profit of 8 for every 100 staked.</>, <><strong>Decimalna kvota</strong> kaže koliko se vraća za 1 dinar: kvota 1,80 vraća 1,80 din. <strong>„Treba za nulu”</strong> je 1 ÷ kvota: na kvoti 1,80 moraš pogoditi bar 55,6% da ne bi bio u minusu. <strong>EV</strong> (očekivana vrednost) je naša šansa × kvota − 1: kod šanse 60% i kvote 1,80 to je +8%, što znači da se dugoročno očekuje 8 din dobitka na svakih 100 uloženih.</>)}</p>
      </Q>
      <Q q="CLV">
        <p>{t('The difference between the odds we took and the closing odds before the game. If we took 2.10 and the line closed at 1.95, the odds moved towards our pick and CLV is positive. In the long run, positive CLV is the best sign that the analysis sees something before the bookmaker does.', 'Razlika između kvote koju smo uzeli i završne kvote pred meč. Ako smo uzeli 2,10, a završna je 1,95, kvota se pomerila ka našem izboru i CLV je pozitivan. Dugoročno, pozitivan CLV je najbolji znak da analiza vidi nešto pre kladionice.')}</p>
      </Q>
      <Q q={t('Log loss and Brier', 'Log loss i Brier')}>
        <p>{t('They measure how accurate the percentages are, not only whether the winner was right. Saying 90% and being wrong is punished much more than saying 55% and being wrong. Lower is better.', 'Mere koliko su procenti tačni, a ne samo da li je pobednik pogođen. Ko kaže 90% i pogreši, kažnjava se mnogo više od onoga ko kaže 55% i pogreši. Manje je bolje.')}</p>
      </Q>
    </section>
  );
}
