/** Oblik fudbalskih JSON fajlova koje čitaju web i Android aplikacija. */

export interface FbMarketInfo { id: string; group: string; label: string; half: boolean }
export interface FbOdds { oh: number | null; od: number | null; oa: number | null; oo: number | null; ou: number | null }
/** Konačna odluka za meč: po njoj se meč računa kao pogodak ili promašaj. */
export interface FbPick { id: string; p: number; odds: number | null; ev: number | null; play: boolean }
export interface FbFormGame { date: string; opp: string; home: boolean; gf: number; ga: number }
export interface FbTeamStats {
  /** Mesto na tabeli tekuće sezone (null ako tim još nije igrao). */
  pos: number | null; played: number; pts: number; gf: number; ga: number;
  /** Prosek poslednjih 10 mečeva. */
  last: { n: number; gf: number; ga: number; sot: number | null; sotA: number | null; xg: number | null; xgA: number | null };
  form: FbFormGame[];
}
export interface FbH2H { date: string; home: string; away: string; hg: number; ag: number }
export interface FbMatch {
  id: string; lg: string; league: string; country: string; start: string; home: string; away: string;
  /** Očekivani golovi po modelu. */
  lh: number; la: number;
  /** Šansa za svaku igru (id iz kataloga). */
  probs: Record<string, number>;
  odds: FbOdds; pick: FbPick;
  /** Igra gde je kvota bolja od naše šanse; samo informacija dok se u simulaciji ne pokaže isplativom. */
  value: FbPick | null;
  /** Prva prognoza, ako se razlikuje od trenutne. */
  first: FbPick | null;
  home_: FbTeamStats; away_: FbTeamStats; h2h: FbH2H[];
  /** Oba tima imaju bar 10 mečeva u ligi u poslednje dve godine. */
  reliable: boolean;
  locked: boolean;
  result: { hg: number; ag: number; h1: number | null; a1: number | null; hit: boolean | null } | null;
}
/** Najbolja ponuđena kvota po ishodu; book je null kad izvor ne navodi kladionicu. */
export interface FbBestOdd { odds: number; book: string | null }
/** Najbolje kvote više kladionica za isti meč: 1X2 (1, X, 2) ili OU (3+, 0-2). */
export interface FbBest { id: string; lg: string; start: string; home: string; away: string; kind: '1X2' | 'OU'; best: FbBestOdd[] }
export interface FbToday { generatedAt: string; markets: FbMarketInfo[]; matches: FbMatch[]; /** Najbliži arbitraži prvi; ne postoji u starijim fajlovima. */ best?: FbBest[] }

/** Odigran meč u istoriji: `live` je zaključan pre početka, `test` je simulacija. */
export interface FbResult {
  id: string; lg: string; date: string; home: string; away: string; hg: number; ag: number;
  pick: string; p: number; odds: number | null; play: boolean; hit: boolean; src: 'live' | 'test';
  /** Golovi na poluvremenu, samo za mečeve praćene uživo: po njima se ocenjuju papirne opklade. */
  h1?: number | null; a1?: number | null;
}
/** Prognoza bez konačne ocene; prikazuje se od početka meča dok ne stigne rezultat. */
export interface FbPending { id: string; lg: string; start: string; home: string; away: string; pick: string; p: number }
export interface FbResults { generatedAt: string; rows: FbResult[]; /** Ne postoji u starijim fajlovima. */ pending?: FbPending[] }

export interface FbRecord { n: number; hit: number; bets: number; betHit: number; oddsSum: number; wonOdds: number }
export interface FbStats {
  generatedAt: string; from: string; params: { xi: number; beta: number; k: number; rho: number };
  /** Konačna odluka: simulacija i uživo. */
  test: FbRecord; live: FbRecord;
  /** Po nivou sigurnosti odluke (donja granica šanse). */
  levels: { from: number; rec: FbRecord }[];
  /** Igre sa vrednošću (kvota bolja od naše šanse), nezavisno od konačne odluke. */
  value: FbRecord;
  /** Svaka igra: koliko puta je predviđena šansa bila tačna. */
  markets: { id: string; n: number; avgP: number; rate: number; /** Igre gde je šansa bila bar 70%. */ sureN: number; sureHit: number }[];
  leagues: { lg: string; league: string; country: string; rec: FbRecord }[];
  /** Log loss za 1X2: model i kvote kladionica (manje je bolje). */
  ll: { model: number; market: number; n: number };
}
