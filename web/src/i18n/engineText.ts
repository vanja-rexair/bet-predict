/**
 * Engine upisuje tekstove na srpskom, i oni trajno stoje u zapisu odigranih mečeva.
 * Ovde se prevode pri prikazu, pa prevod važi i za stare podatke. Nepoznat tekst ostaje kakav jeste.
 * Bez zavisnosti od pregledača, jer ga proverava engine/test/translate.test.ts.
 */
import { BODY, DETAIL, WHOLE } from '../../../engine/src/model/injury.ts';

type Dict = Record<string, string>;
const lookup = (d: Dict) => (s: string): string => d[s] ?? s;
const dot = (s: string) => s.replaceAll(',', '.');

export const groupEn = lookup({
  'Snaga tima (Elo/Glicko)': 'Team strength (Elo/Glicko)', 'Efikasnost po posedu': 'Efficiency per possession', 'Četiri faktora': 'Four factors',
  'Regresija ka sredini (šut)': 'Regression to the mean (shooting)', Forma: 'Form', 'Zamor i raspored': 'Fatigue and schedule', 'Putovanje i visina': 'Travel and altitude',
  'Sastav i povrede': 'Line-up and injuries', 'Domaći teren': 'Home court', Kontekst: 'Context',
});
export const modelEn = lookup({
  'Logistička regresija': 'Logistic regression', 'Razlika poena': 'Point margin', 'Konačan model (bez kvota)': 'Final model (no odds)', 'Kladionica, samo za poređenje': 'Bookmaker, for comparison only',
});
export const categoryEn = lookup({
  'Promašene trojke': 'Missed threes', 'Protivnik pogađao trojke': 'Opponent hit their threes', 'Slobodna bacanja': 'Free throws', 'Izgubljene lopte': 'Turnovers', Skok: 'Rebounding',
  Faulovi: 'Fouls', 'Šut za dva i odbrana reketa': 'Two-point shooting and paint defence', 'Ključni igrač igrao manje': 'Key player played less', 'Nesreća u šutu': 'Bad shooting luck',
  'Tesna završnica': 'Close finish', 'Oslabljen sastav': 'Weakened line-up', 'Zamor (B2B)': 'Fatigue (back-to-back)',
});
const FACTOR: Dict = {
  'Trojke izabranog tima (u odnosu na njihov prosek)': "Our pick's threes (compared with their average)", 'Trojke protivnika (u odnosu na njihov prosek)': "Opponent's threes (compared with their average)",
  'Realizacija slobodnih bacanja': 'Free-throw accuracy', 'Izgubljene lopte': 'Turnovers', 'Skok u napadu': 'Offensive rebounding', 'Iznuđivanje faulova': 'Drawing fouls', 'Šut za dva poena': 'Two-point shooting',
};
export const factorEn = lookup(FACTOR);
const FACTOR_LOWER: Dict = Object.fromEntries(Object.entries(FACTOR).map(([sr, en]) => [sr.toLowerCase(), en.toLowerCase()]));

/** "1,18–1,30", "ispod 1,06" i "2,20 i više". */
export const oddsRangeEn = (s: string): string => dot(s).replace(/^ispod /, 'under ').replace(/ i više$/, ' and over');

const STATUS: Dict = { 'Ne igra': 'Out', Neizvestan: 'Day-to-day', 'ne igra': 'out', neizvestan: 'day-to-day' };
export const statusEn = lookup(STATUS);

/** Obrnuti rečnik; kad više izraza ima isti prevod, važi prvi. */
const invert = (d: Dict): Dict => Object.fromEntries(Object.entries(d).map(([en, sr]) => [sr, en]).reverse());
const PART: Dict = {
  ...invert(DETAIL), ...invert(WHOLE),
  'G liga (dvojni ugovor)': 'G League (two-way contract)', 'poslat u G ligu': 'on G League assignment', 'lični razlozi': 'personal reasons', 'nije sa timom': 'not with team',
  'suspenzija tima': 'team suspension', 'zdravstveni protokol': 'health and safety protocols', 'protokol za potres mozga': 'concussion protocol',
  'stomačne tegobe': 'stomach illness', 'razlog nije objavljen': 'reason not disclosed',
};
const BODY_EN: Dict = { ...invert(Object.fromEntries(Object.entries(BODY).map(([en, [sr]]) => [en, sr]))), 'Ahilove tetive': 'Achilles', 'prednjeg ukrštenog ligamenta': 'ACL', 'unutrašnjeg ligamenta kolena': 'MCL', 'donjeg dela leđa': 'lower back' };
const SIDE: Dict = { levog: 'left ', leve: 'left ', desnog: 'right ', desne: 'right ' };
const parts = (s: string) => s.split(', ').map((p) => PART[p] ?? p).join(', ');

export function injuryEn(s: string): string {
  const raw = /^povreda \((.+?)\)(?:, (.+))?$/.exec(s);
  if (raw) return raw[1] + (raw[2] ? `, ${parts(raw[2])}` : '');
  const m = /^povreda (?:(levog|leve|desnog|desne) )?([^,]+)(?:, (.+))?$/.exec(s);
  if (!m || !BODY_EN[m[2]]) return parts(s);
  return `${SIDE[m[1]] ?? ''}${BODY_EN[m[2]]} injury${m[3] ? `, ${parts(m[3])}` : ''}`;
}

type Rule = [RegExp, (...g: string[]) => string];
/** Prvo pravilo koje odgovara celom tekstu. */
const rules = (list: Rule[]) => (s: string): string => {
  for (const [re, f] of list) { const m = re.exec(s); if (m) return f(...m.slice(1)); }
  return s;
};

export const adviceEn = rules([
  [/^Kvote još nisu objavljene\.$/, () => 'Odds have not been published yet.'],
  [/^Naša šansa (\S+), a kvota (\S+) traži samo (\S+)\.$/, (p, o, n) => `Our estimate is ${p}, while odds of ${dot(o)} need only ${n}.`],
  [/^Autsajder: po analizi ima (\S+) šanse, a kvota (\S+) traži samo (\S+)\.$/, (p, o, n) => `Underdog: we give them ${p}, while odds of ${dot(o)} need only ${n}.`],
  [/^Kvota (\S+) traži (\S+), a naša šansa je (\S+)\.$/, (o, n, p) => `Odds of ${dot(o)} need ${n}, but our estimate is ${p}.`],
  [/^Prednost od (\S+) je premala; treba bar (\S+) \(kvota (\S+)\)\.$/, (e, n, o) => `An edge of ${e} is too small; at least ${n} is needed (odds ${dot(o)}).`],
]);

export const noteEn = rules([
  [/^(.+): drugi meč u dva dana\.$/, (t) => `${t}: second game in two days.`],
  [/^(.+): (\d+) km puta u 7 dana\.$/, (t, km) => `${t}: ${km} km travelled in 7 days.`],
  [/^(.+) igra na (\d+) m nadmorske visine\.$/, (t, m) => `${t} play at ${m} m above sea level.`],
  [/^Kvota se pomerila ka timu (.+) \((\S+) od otvaranja\)/, (t, p) => `The odds have moved towards ${t} (${p} since opening): a possible sign of sharp money or line-up news.`],
  [/^Naša analiza i kvota se razlikuju za (\S+)\. Kvota ne utiče na prognozu\.$/, (p) => `Our analysis and the odds differ by ${p}. The odds do not affect the prediction.`],
]);

export const eventEn = rules([
  [/^Meč je odložen ili otkazan\.$/, () => 'The game has been postponed or cancelled.'],
  [/^Prva procena: (.+)$/, (x) => `First estimate: ${x}`],
  [/^Promena favorita: sada (.+)$/, (x) => `New favourite: now ${x}`],
  [/^(.+) \((\w+)\) više nije na listi povređenih\.$/, (n, t) => `${n} (${t}) is no longer on the injury list.`],
  [/^(.+) \((\w+)\): ([^,]+?)(?:, (.+))?\. Izvor: (.+)\.$/, (n, t, st, why, src) => `${n} (${t}): ${statusEn(st)}${why ? `, ${injuryEn(why)}` : ''}. Source: ${src}.`],
  [/^Kvota pomerena ka timu (.+)$/, (x) => `Odds moved towards ${x}`],
  [/^Preporučujem da igraš: (.+) na kvotu ([\d,]+)\.$/, (t, o) => `Recommended bet: ${t} at odds of ${dot(o)}.`],
  [/^Više ne preporučujem da igraš ovaj meč\.$/, () => 'This game is no longer a recommended bet.'],
  [/^Siguran izbor i dobra kvota: (.+) na ([\d.]+)\.$/, (x, o) => `Safe pick at good odds: ${x} at ${o}.`],
  [/^Odluka zaključana: (.+)$/, (x) => `Decision locked: ${x}`],
  [/^Meč je počeo\.$/, () => 'The game has started.'],
  [/^Poluvreme je iza nas: (.+)$/, (x) => `Half-time has passed: ${x}`],
  [/^Produžetak: (.+)$/, (x) => `Overtime: ${x}`],
  [/^Naš izbor \((.+?)\) je u problemu: (.+), šansa (\S+)\.$/, (t, s, p) => `Our pick (${t}) is in trouble: ${s}, chance ${p}.`],
  [/^Naš izbor \((.+?)\) preuzima meč: (.+), šansa (\S+)\.$/, (t, s, p) => `Our pick (${t}) is taking over: ${s}, chance ${p}.`],
  [/^(Pogodak|Promašaj): (.+) \(izbor (.+), (\S+)\)\.(?: Razlog: (.+)\.)?$/, (v, s, t, p, why) =>
    `${v === 'Pogodak' ? 'Hit' : 'Miss'}: ${s} (pick ${t}, ${p}).${why ? ` Reason: ${CATEGORY_LOWER(why)}.` : ''}`],
]);
/** Kategorija je u događajima napisana malim slovima. */
const CATEGORY_LOWER = (s: string): string => {
  const en = categoryEn(s[0].toUpperCase() + s.slice(1).replace('(b2b)', '(B2B)'));
  return en.toLowerCase();
};

export function summaryEn(s: string): string {
  const m = /^(.+?): poraz sa (\d+) razlike\.(?: (.+?) na terenu mnogo kraće od očekivanog\.)?(?: Bez igrača: (.+?)\.(?= Bez odstupanja| Najveći gubitak))?(.*)$/.exec(s);
  if (!m) return s;
  const [, team, by, early, missing, rest] = m;
  return `${team} lost by ${by}.${early ? ` Far fewer minutes than expected for ${early}.` : ''}${missing ? ` Missing: ${missing}.` : ''}${rest
    .replace(/Bez odstupanja u trojkama i slobodnim bacanjima \((\d+) poena na štetu\) izabrani tim bi pobedio\./, 'Without unusual three-point and free-throw shooting (which cost $1 points), our pick would have won.')
    .replace(/Najveći gubitak: (.+) \(oko (\d+) poena ispod očekivanog\)\./, (_x, f: string, p: string) => `Biggest loss: ${FACTOR_LOWER[f] ?? f} (about ${p} points below expected).`)
    .replace('Tim je igrao drugi meč u dva dana.', 'The team was playing its second game in two days.')
    .replace('Računa se kao greška procene: rejtinzi i korekcije su pomereni.', 'Counted as a misjudgement: ratings and corrections were adjusted.')
    .replace('Uglavnom slučajnost: jedan ovakav meč ne menja mnogo procenu tima.', 'Mostly chance: one game like this does not change the team estimate much.')}`;
}

/** Situacije iz lessons.ts, po ključu. */
export const LESSON_EN: Dict = {
  fav_b2b: 'Favourite on the second game in two days', dog_b2b: 'Underdog on the second game in two days', fav_in4: 'Favourite on 3 games in 4 days', fav_away: 'Favourite playing away',
  fav_big: 'Strong favourite (over 80%)', tossup: 'Even game (under 56%)', fav_missing: 'Favourite missing important players', dog_missing: 'Underdog missing important players',
  early: 'Start of the season (first 10 games)', late: 'End of the regular season', playoff: 'Playoffs', fav_hot3: 'Favourite shooting threes above their average', fav_cold3: 'Favourite shooting threes below their average',
  fav_form: 'Favourite on a run (form gap over 10 points)', fav_travel: 'Favourite travelled much further', altitude: 'Home team at altitude (Denver, Utah)',
};

/** Nazivi i opisi parametara iz describe.ts, po ključu. */
export const PARAM_EN: Record<string, [string, string]> = {
  eloLogit: ['Elo rating', 'Team strength that rises after a win and falls after a loss. Beating a strong team or winning by a lot counts more.'],
  glickoLogit: ['Glicko rating', 'Similar to Elo, but also tracks how certain we are about the team.'],
  glickoRd: ['Rating uncertainty', 'How unreliable the strength estimates still are, mostly at the start of a season.'],
  expMargin: ['Expected point margin', "One team's offence against the other's defence, times expected possessions, plus home advantage."],
  netAdj: ['NetRtg', 'Points scored minus points allowed per 100 possessions, adjusted for opponent strength.'],
  pace: ['Pace', 'Expected number of possessions. More possessions reduce the effect of chance.'],
  expTotal: ['Expected total points', "Pace times both teams' efficiency."],
  efgNet: ['eFG%', 'Field-goal quality, with threes worth more: our shooting against what we allow.'],
  tovNet: ['TOV%', 'Turnovers per possession: how many we commit and how many we force.'],
  orbNet: ['OREB%', 'Share of available offensive rebounds.'],
  ftrNet: ['FT Rate', 'How many free throws a team earns relative to its shots.'],
  luck3: ['Threes above or below average', 'If a team has shot unusually well or badly over its last 5 games, a return to average is expected.'],
  oppLuck3: ["Opponents' threes above or below average", 'The same, for shooting the team has allowed.'],
  form5: ['Form over the last 5 games', 'Average point margin.'],
  win10: ['Wins in the last 10 games', 'Share of wins, softened when few games have been played.'],
  resid: ['Better or worse than expected', 'How far a team has recently beaten or missed its estimate. This is where the model learns from its misses.'],
  h2h: ['Head-to-head this season', 'Point margin in earlier games between these teams.'],
  restH: ['Home team rest', 'Days since the previous game.'],
  restA: ['Away team rest', 'Days since the previous game.'],
  b2bH: ['Home team back-to-back', 'Whether this is their second game in two days.'],
  b2bA: ['Away team back-to-back', 'Whether this is their second game in two days.'],
  in4H: ['3 games in 4 days, home', 'A busy schedule.'],
  in4A: ['3 games in 4 days, away', 'A busy schedule.'],
  in5H: ['4 games in 5 days, home', 'The hardest schedule.'],
  in5A: ['4 games in 5 days, away', 'The hardest schedule.'],
  games7: ['Games in the last 7 days', 'Who has played more.'],
  load7: ['Key player minutes in 7 days', 'How long the top eight players have been on court.'],
  km7: ['Kilometres travelled in 7 days', 'Difference in travel between the teams.'],
  tzShift: ['Time zone change', 'How many zones the team has crossed in 7 days.'],
  altitude: ['Altitude', 'Advantage of a home team at altitude (Denver, Utah) over a visitor from lower ground.'],
  lineup: ['Strength of the available line-up', "Total impact of the players who can play, spread over 240 minutes. Others take over absent players' minutes."],
  missH: ['Loss from injuries, home', 'How much weaker the line-up is than when everyone is healthy.'],
  missA: ['Loss from injuries, away', 'How much weaker the line-up is than when everyone is healthy.'],
  missUsg: ['USG% of absent players', 'How many possessions the absent players normally finish.'],
  missMin: ['Minutes of absent players', 'How many minutes of play are missing.'],
  starGap: ['Best player on court', "Difference between the two teams' best available players."],
  playerElo: ['Player rating', 'Total rating of the players expected to play. Each one changes after every game, based on how the team does with them on court.'],
  playerMargin: ['Margin from player ratings', 'Player ratings converted into points, with pace and home advantage.'],
  continuity: ['Continuity', 'How much of the usual rotation is available.'],
  rapm: ['Line-up RAPM', 'Points per 100 possessions the available players add, taking into account who they played with and against (from play-by-play data).'],
  homeSplit: ['Home and away performance', 'Whether the home team is better at home, and the visitor weaker away, than their strength suggests.'],
  leagueHca: ['League home advantage', 'How many points home court is currently worth across the league.'],
  neutral: ['Neutral court', 'When neither team is truly at home.'],
  progress: ['Stage of the season', 'How many games have been played, because later estimates are more reliable.'],
  playoff: ['Playoffs', 'Whether this is a playoff game.'],
};

const COUNTRY = lookup({
  Engleska: 'England', Škotska: 'Scotland', Nemačka: 'Germany', Italija: 'Italy', Španija: 'Spain', Francuska: 'France', Holandija: 'Netherlands', Belgija: 'Belgium', Turska: 'Turkey', Grčka: 'Greece',
  Austrija: 'Austria', Kina: 'China', Danska: 'Denmark', Finska: 'Finland', Irska: 'Ireland', Meksiko: 'Mexico', Norveška: 'Norway', Poljska: 'Poland', Rumunija: 'Romania', Rusija: 'Russia',
  Švedska: 'Sweden', Švajcarska: 'Switzerland', SAD: 'USA',
});
const LEAGUE: Dict = {
  E0: 'Premier League', E1: 'Championship', E2: 'League One', E3: 'League Two', EC: 'National League', SC0: 'Premiership', SC1: 'Championship', SC2: 'League One', SC3: 'League Two',
  I1: 'Serie A', I2: 'Serie B', F1: 'Ligue 1', F2: 'Ligue 2', N1: 'Eredivisie', B1: 'Pro League', P1: 'Primeira Liga', T1: 'Süper Lig', G1: 'Super League',
  BRA: 'Série A', CHN: 'Super League', IRL: 'Premier Division', JPN: 'J1 League', RUS: 'Premier League', SWE: 'Allsvenskan', SWZ: 'Super League',
};
export const leagueEn = (lg: string, country: string, league: string): string => `${COUNTRY(country)}, ${LEAGUE[lg] ?? league}`;

export const marketGroupEn = lookup({
  'Konačan ishod': 'Match result', 'Dupla šansa': 'Double chance', 'Ukupno golova': 'Total goals', 'Domaćin golova': 'Home goals', 'Gost golova': 'Away goals', 'Oba tima daju gol': 'Both teams to score',
  Kombinacije: 'Combinations', 'Prvo poluvreme golova': 'First-half goals', 'Drugo poluvreme golova': 'Second-half goals', 'Gol u oba poluvremena': 'Goal in both halves',
});
/** "1&GG" -> "1 & BTTS", "I1+&II1+" -> "1H 1+ & 2H 1+"; u svojoj grupi GG i NG su samo Yes i No. */
export function marketLabelEn(group: string, label: string): string {
  const own = group === 'Oba tima daju gol';
  return label.split('&').map((p) => (p === 'GG' ? (own ? 'Yes' : 'BTTS') : p === 'NG' ? 'No' : p.replace(/^II(?=\d)/, '2H ').replace(/^I(?=\d)/, '1H '))).join(' & ');
}
