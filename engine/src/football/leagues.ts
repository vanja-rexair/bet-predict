/**
 * Lige sa besplatnim podacima na football-data.co.uk.
 * Glavne lige imaju poluvreme, udarce i kvote za više igara; dodatne samo konačan rezultat i kvote 1X2.
 */
export interface League {
  code: string; name: string; country: string;
  /** main: fajl po sezoni (mmz4281/2627/E0.csv); extra: jedan fajl sa svim sezonama (new/SWE.csv). */
  kind: 'main' | 'extra';
  /** Za dodatne lige: naziv zemlje u njihovom fajlu sa rasporedom. */
  feedCountry?: string;
}

const main = (code: string, country: string, name: string): League => ({ code, country, name, kind: 'main' });
const extra = (code: string, country: string, name: string, feedCountry: string): League => ({ code, country, name, kind: 'extra', feedCountry });

export const LEAGUES: League[] = [
  main('E0', 'Engleska', 'Premijer liga'), main('E1', 'Engleska', 'Čempionšip'), main('E2', 'Engleska', 'Liga 1'),
  main('E3', 'Engleska', 'Liga 2'), main('EC', 'Engleska', 'Nacionalna liga'),
  main('SC0', 'Škotska', 'Premijer liga'), main('SC1', 'Škotska', 'Čempionšip'), main('SC2', 'Škotska', 'Liga 1'), main('SC3', 'Škotska', 'Liga 2'),
  main('D1', 'Nemačka', 'Bundesliga'), main('D2', 'Nemačka', '2. Bundesliga'),
  main('I1', 'Italija', 'Serija A'), main('I2', 'Italija', 'Serija B'),
  main('SP1', 'Španija', 'La Liga'), main('SP2', 'Španija', 'Segunda'),
  main('F1', 'Francuska', 'Liga 1'), main('F2', 'Francuska', 'Liga 2'),
  main('N1', 'Holandija', 'Eredivizi'), main('B1', 'Belgija', 'Pro liga'), main('P1', 'Portugal', 'Primeira liga'),
  main('T1', 'Turska', 'Super liga'), main('G1', 'Grčka', 'Super liga'),
  extra('ARG', 'Argentina', 'Primera', 'Argentina'), extra('AUT', 'Austrija', 'Bundesliga', 'Austria'),
  extra('BRA', 'Brazil', 'Serija A', 'Brazil'), extra('CHN', 'Kina', 'Super liga', 'China'),
  extra('DNK', 'Danska', 'Superliga', 'Denmark'), extra('FIN', 'Finska', 'Veikausliiga', 'Finland'),
  extra('IRL', 'Irska', 'Premijer divizija', 'Ireland'), extra('JPN', 'Japan', 'J1 liga', 'Japan'),
  extra('MEX', 'Meksiko', 'Liga MX', 'Mexico'), extra('NOR', 'Norveška', 'Eliteserien', 'Norway'),
  extra('POL', 'Poljska', 'Ekstraklasa', 'Poland'), extra('ROU', 'Rumunija', 'Liga 1', 'Romania'),
  extra('RUS', 'Rusija', 'Premijer liga', 'Russia'), extra('SWE', 'Švedska', 'Alsvenskan', 'Sweden'),
  extra('SWZ', 'Švajcarska', 'Super liga', 'Switzerland'), extra('USA', 'SAD', 'MLS', 'USA'),
];
export const LEAGUE = new Map(LEAGUES.map((l) => [l.code, l]));
export const leagueByCountry = new Map(LEAGUES.filter((l) => l.feedCountry).map((l) => [l.feedCountry!, l]));
