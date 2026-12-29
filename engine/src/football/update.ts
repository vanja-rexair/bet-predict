import fs from 'node:fs';
import path from 'node:path';
import { PUBLIC_DIR, STATE_DIR } from '../config.ts';
import { inverseSum } from './arbitrage.ts';
import { backtest, marketScore, pickHit, score, type BtRow } from './backtest.ts';
import { ingest } from './ingest.ts';
import { getJson } from '../sources/http.ts';
import { LEAGUE, type League } from './leagues.ts';
import { espnDay, liveUrl, parseLive, type LiveGame } from './live.ts';
import { MARKETS, bookOdds, choose, marketProbs, settle, valueBet } from './markets.ts';
import { PARAMS, fitLeague, lambdas, type Fit } from './model.ts';
import { awaitsResult, gradeResults, type Gradable } from './results.ts';
import type { Match } from './source.ts';
import { getMeta, loadMatches, openFbDb, setMeta } from './store.ts';
import type { FbFormGame, FbH2H, FbMatch, FbPick, FbRecord, FbResult, FbResults, FbStats, FbTeamStats, FbToday } from './types.ts';

const HOUR = 3_600_000, DAY = 24 * HOUR;
/** Koliko dana unapred se prikazuju mečevi. */
const AHEAD = 5;
/** Koliko mečeva najbližih arbitraži ide na sajt. */
const BEST_SHOWN = 30;
/** Simulacija za statistiku počinje od sezone 2023/24. */
const BT_FROM = '2023-08-01';

/** Prognoza uživo: menja se do početka meča, posle toga je zaključana. */
interface Stored extends Gradable {
  lg: string; created: string;
  first: FbPick; value: FbPick | null; probs: Record<string, number>; lh: number; la: number;
}
const STATE_FILE = path.join(STATE_DIR, 'football.json');
function loadState(): Map<string, Stored> {
  if (!fs.existsSync(STATE_FILE)) return new Map();
  const j = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as { preds: Stored[] };
  return new Map(j.preds.map((s) => [s.id, s]));
}
function saveState(st: Map<string, Stored>): void {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(STATE_FILE + '.tmp', JSON.stringify({ preds: [...st.values()] }));
  fs.renameSync(STATE_FILE + '.tmp', STATE_FILE);
}
function write(name: string, data: unknown): void {
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  const f = path.join(PUBLIC_DIR, name);
  fs.writeFileSync(f + '.tmp', JSON.stringify(data));
  fs.renameSync(f + '.tmp', f);
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;
const halves = (lg: string) => LEAGUE.get(lg)?.kind === 'main';
const emptyRec = (): FbRecord => ({ n: 0, hit: 0, bets: 0, betHit: 0, oddsSum: 0, wonOdds: 0 });
function add(r: FbRecord, hit: boolean, odds: number | null): void {
  r.n++;
  if (hit) r.hit++;
  if (odds) { r.bets++; r.oddsSum += odds; if (hit) { r.betHit++; r.wonOdds += odds; } }
}

/** Tabela, prosek poslednjih 10 mečeva i forma (poslednjih 5) pre početka meča. */
function teamStats(team: string, before: string, league: Match[], table: Map<string, number>): FbTeamStats {
  const seasonRows = league.filter((m) => m.hg !== null && m.start < before && (m.home === team || m.away === team));
  const cur = seasonRows.length ? Math.max(...seasonRows.map((m) => m.season)) : 0;
  let played = 0, pts = 0, gf = 0, ga = 0;
  for (const m of seasonRows) {
    if (m.season !== cur) continue;
    const home = m.home === team, f = home ? m.hg! : m.ag!, a = home ? m.ag! : m.hg!;
    played++; gf += f; ga += a; pts += f > a ? 3 : f === a ? 1 : 0;
  }
  const last = seasonRows.slice(-10);
  const avg = (fn: (m: Match, home: boolean) => number | null) => {
    const v = last.map((m) => fn(m, m.home === team)).filter((x): x is number => x !== null);
    return v.length === last.length && v.length ? r2(v.reduce((s, x) => s + x, 0) / v.length) : null;
  };
  const form: FbFormGame[] = seasonRows.slice(-5).reverse().map((m) => {
    const home = m.home === team;
    return { date: m.date, opp: home ? m.away : m.home, home, gf: home ? m.hg! : m.ag!, ga: home ? m.ag! : m.hg! };
  });
  return {
    pos: table.get(team) ?? null, played, pts, gf, ga, form,
    last: {
      n: last.length, gf: avg((m, h) => (h ? m.hg : m.ag)) ?? 0, ga: avg((m, h) => (h ? m.ag : m.hg)) ?? 0,
      sot: avg((m, h) => (h ? m.hst : m.ast)), sotA: avg((m, h) => (h ? m.ast : m.hst)),
      xg: avg((m, h) => (h ? m.hxg : m.axg)), xgA: avg((m, h) => (h ? m.axg : m.hxg)),
    },
  };
}

/** Mesto na tabeli tekuće sezone lige: bodovi, gol razlika, postignuti golovi. */
function standings(league: Match[]): Map<string, number> {
  const done = league.filter((m) => m.hg !== null);
  if (!done.length) return new Map();
  const season = Math.max(...done.map((m) => m.season));
  const t = new Map<string, { pts: number; gd: number; gf: number }>();
  for (const m of done) {
    if (m.season !== season) continue;
    for (const [team, f, a] of [[m.home, m.hg!, m.ag!], [m.away, m.ag!, m.hg!]] as const) {
      const r = t.get(team) ?? { pts: 0, gd: 0, gf: 0 };
      r.pts += f > a ? 3 : f === a ? 1 : 0; r.gd += f - a; r.gf += f;
      t.set(team, r);
    }
  }
  return new Map([...t.entries()].sort((a, b) => b[1].pts - a[1].pts || b[1].gd - a[1].gd || b[1].gf - a[1].gf).map(([team], i) => [team, i + 1]));
}

function h2h(all: Match[], home: string, away: string, before: string): FbH2H[] {
  return all.filter((m) => m.hg !== null && m.start < before && ((m.home === home && m.away === away) || (m.home === away && m.away === home)))
    .slice(-6).reverse().map((m) => ({ date: m.date, home: m.home, away: m.away, hg: m.hg!, ag: m.ag! }));
}

function predict(f: Fit, m: Match): { lh: number; la: number; probs: Map<string, number>; pick: FbPick; value: FbPick | null } {
  const [lh, la] = lambdas(f, m.home, m.away);
  const probs = marketProbs(lh, la, f.firstHalf, halves(m.lg));
  const odds = (id: string) => bookOdds(id, m);
  return { lh, la, probs, pick: choose(probs, odds), value: valueBet(probs, odds) };
}

/** ESPN rezultati za započete mečeve bez zvaničnog rezultata; greška izvora ne prekida proveru. */
async function pendingGames(st: Map<string, Stored>, official: Map<string, Match>, now: string, log: (s: string) => void): Promise<LiveGame[]> {
  // Privremeni rezultat bez ocene (nepoznato poluvreme) ostaje u redu dok izvor ne dopuni golove.
  const pending = [...st.values()].filter((s) => s.start <= now && s.hit === null && (official.get(s.id)?.hg ?? null) === null);
  const days = [...new Set(pending.map((s) => espnDay(s.start)))];
  const got = await Promise.all(days.map((d) => getJson(liveUrl(d), { tries: 2, timeout: 30_000 }).then(parseLive)
    .catch((e) => { log(`ESPN fudbal ${d}: ${(e as Error).message}`); return [] as LiveGame[]; })));
  return got.flat();
}

/** Statistika iz simulacije (od sezone 2023/24) i zapisa uživo. */
function buildStats(bt: BtRow[], st: Map<string, Stored>, now: string): FbStats {
  const test = emptyRec(), value = emptyRec();
  const levels = [0.6, 0.7, 0.73, 0.75].map((from) => ({ from, rec: emptyRec() }));
  const per = new Map(MARKETS.map((m) => [m.id, { n: 0, sumP: 0, hit: 0, sureN: 0, sureHit: 0 }]));
  const lgRec = new Map<string, FbRecord>();
  for (const r of bt) {
    const hit = pickHit(r);
    if (hit !== null) {
      add(test, hit, r.pick.odds);
      const lv = [...levels].reverse().find((l) => r.pick.p >= l.from);
      if (lv) add(lv.rec, hit, r.pick.odds);
      const lr = lgRec.get(r.m.lg) ?? emptyRec();
      add(lr, hit, r.pick.odds);
      lgRec.set(r.m.lg, lr);
    }
    if (r.value) { const v = settle(r.value.id, { hg: r.m.hg!, ag: r.m.ag!, h1: r.m.h1, a1: r.m.a1 }); if (v !== null) add(value, v, r.value.odds); }
    for (const [id, p] of r.probs) {
      const h = settle(id, { hg: r.m.hg!, ag: r.m.ag!, h1: r.m.h1, a1: r.m.a1 });
      if (h === null) continue;
      const q = per.get(id)!;
      q.n++; q.sumP += p; if (h) q.hit++;
      if (p >= 0.7) { q.sureN++; if (h) q.sureHit++; }
    }
  }
  const live = emptyRec();
  for (const s of st.values()) if (s.hit !== null) add(live, s.hit, s.pick.odds);
  const s = score(bt), mk = marketScore(bt);
  return {
    generatedAt: now, from: BT_FROM, params: { xi: PARAMS.xi, beta: PARAMS.beta, k: PARAMS.k, rho: PARAMS.rho },
    test, live, levels, value,
    markets: MARKETS.map((m) => { const q = per.get(m.id)!; return { id: m.id, n: q.n, avgP: q.n ? r3(q.sumP / q.n) : 0, rate: q.n ? r3(q.hit / q.n) : 0, sureN: q.sureN, sureHit: q.sureHit }; }),
    leagues: [...lgRec.entries()].map(([lg, rec]) => ({ lg, league: LEAGUE.get(lg)!.name, country: LEAGUE.get(lg)!.country, rec })).sort((a, b) => b.rec.hit / b.rec.n - a.rec.hit / a.rec.n),
    ll: { model: r3(s.ll1x2), market: r3(mk.ll1x2), n: mk.n },
  };
}

export async function footballUpdate(log = console.log): Promise<void> {
  const db = openFbDb();
  const offers = await ingest(db, log);
  const all = loadMatches(db);
  const nowMs = Date.now(), now = new Date(nowMs).toISOString();
  const byLg = new Map<string, Match[]>();
  for (const m of all) { const l = byLg.get(m.lg); if (l) l.push(m); else byLg.set(m.lg, [m]); }
  const st = loadState();

  // Rezultati za zaključane prognoze.
  const byId = new Map(all.map((m) => [m.id, m]));
  gradeResults(st.values(), byId, await pendingGames(st, byId, now, log));
  // Meč koji 10 dana posle zakazanog početka nema rezultat je odložen: prognoza se briše.
  for (const [id, s] of st) if (!s.result && Date.parse(s.start) < nowMs - 10 * DAY) st.delete(id);

  // Zakazani mečevi: od početka današnjeg dana do AHEAD dana unapred.
  const dayStart = now.slice(0, 10) + 'T00:00:00.000Z', until = new Date(nowMs + AHEAD * DAY).toISOString();
  const upcoming = all.filter((m) => m.start >= dayStart && m.start <= until && (m.hg === null || st.has(m.id)));
  const fits = new Map<string, Fit>();
  const tables = new Map<string, Map<string, number>>();
  const view: FbMatch[] = [];
  for (const m of upcoming) {
    const league = byLg.get(m.lg)!;
    if (!fits.has(m.lg)) { fits.set(m.lg, fitLeague(league, now)); tables.set(m.lg, standings(league)); }
    const f = fits.get(m.lg)!;
    const started = m.start <= now;
    let s = st.get(m.id);
    if (!started) {
      const p = predict(f, m);
      const probs = Object.fromEntries([...p.probs].map(([k, v]) => [k, r3(v)]));
      s = { id: m.id, lg: m.lg, start: m.start, home: m.home, away: m.away, created: s?.created ?? now, first: s?.first ?? p.pick,
        pick: p.pick, value: p.value, probs, lh: r2(p.lh), la: r2(p.la), result: null, hit: null };
      st.set(m.id, s);
    }
    if (!s) continue; // počeo pre nego što je praćen
    const lg = LEAGUE.get(m.lg) as League;
    view.push({
      id: m.id, lg: m.lg, league: lg.name, country: lg.country, start: m.start, home: m.home, away: m.away, lh: s.lh, la: s.la,
      probs: s.probs, odds: { oh: m.oh, od: m.od, oa: m.oa, oo: m.oo, ou: m.ou }, pick: s.pick, value: s.value ?? null,
      first: s.first.id !== s.pick.id ? s.first : null,
      home_: teamStats(m.home, m.start, league, tables.get(m.lg)!), away_: teamStats(m.away, m.start, league, tables.get(m.lg)!),
      h2h: h2h(league, m.home, m.away, m.start),
      reliable: (f.n.get(m.home) ?? 0) >= 10 && (f.n.get(m.away) ?? 0) >= 10,
      locked: started, result: s.result ? { ...s.result, hit: s.hit } : null,
    });
  }
  saveState(st);
  const cost = (b: (typeof offers)[number]) => inverseSum(b.best.map((o) => o.odds));
  const best = offers.filter((b) => b.start > now).sort((a, b) => cost(a) - cost(b)).slice(0, BEST_SHOWN);
  const today: FbToday = { generatedAt: now, markets: MARKETS.map(({ id, group, label, half }) => ({ id, group, label, half })), matches: view, best };
  write('fb-today.json', today);

  // Simulacija i istorija: ponovo samo kad stignu novi rezultati.
  const key = `${getMeta(db, 'results_at')}:${all.filter((m) => m.hg !== null).length}`;
  if (getMeta(db, 'bt_key') === key && fs.existsSync(path.join(PUBLIC_DIR, 'fb-stats.json')) && !process.env.FB_FORCE) {
    // Zapis uživo se menja i bez novih rezultata simulacije.
    const prev = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'fb-results.json'), 'utf8')) as { rows: FbResult[] };
    write('fb-results.json', results(prev.rows.filter((r) => r.src === 'test'), st, now));
    const stats = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'fb-stats.json'), 'utf8')) as FbStats;
    stats.live = emptyRec();
    for (const s of st.values()) if (s.hit !== null) add(stats.live, s.hit, s.pick.odds);
    write('fb-stats.json', { ...stats, generatedAt: now });
    log(`Fudbal: ${view.length} mečeva u prikazu`);
    return;
  }
  const bt = backtest(all, BT_FROM);
  write('fb-stats.json', buildStats(bt, st, now));
  // Istorija: tekuća sezona svake lige.
  const curSeason = new Map<string, number>();
  for (const m of all) if (m.hg !== null) curSeason.set(m.lg, Math.max(curSeason.get(m.lg) ?? 0, m.season));
  // Simulacija u istoriji samo za poslednjih 60 dana, da fajl ostane mali; zapis uživo ostaje ceo.
  const histFrom = new Date(nowMs - 60 * DAY).toISOString().slice(0, 10);
  const test: FbResult[] = [];
  for (const r of bt) {
    if (r.m.season !== curSeason.get(r.m.lg) || r.m.date < histFrom) continue;
    const hit = pickHit(r);
    if (hit === null) continue;
    test.push({ id: r.m.id, lg: r.m.lg, date: r.m.date, home: r.m.home, away: r.m.away, hg: r.m.hg!, ag: r.m.ag!, pick: r.pick.id, p: r3(r.pick.p), odds: r.pick.odds, play: r.pick.play, hit, src: 'test' });
  }
  write('fb-results.json', results(test, st, now));
  setMeta(db, 'bt_key', key);
  log(`Fudbal: ${view.length} mečeva u prikazu, simulacija ${bt.length} mečeva`);
}

/** Uz istoriju idu i neocenjene prognoze, i buduće: meč koji počne između dve provere mora odmah da se vidi. */
function results(test: FbResult[], st: Map<string, Stored>, now: string): FbResults {
  const pending = [...st.values()].filter(awaitsResult).sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0))
    .map((s) => ({ id: s.id, lg: s.lg, start: s.start, home: s.home, away: s.away, pick: s.pick.id, p: s.pick.p }));
  return { generatedAt: now, rows: mergeResults(test, st), pending };
}

/** Zapis uživo ima prednost nad simulacijom za isti meč; najnoviji prvi. */
function mergeResults(test: FbResult[], st: Map<string, Stored>): FbResult[] {
  const out = new Map(test.map((r) => [r.id, r]));
  for (const s of st.values()) {
    if (!s.result || s.hit === null) continue;
    out.set(s.id, { id: s.id, lg: s.lg, date: s.start.slice(0, 10), home: s.home, away: s.away, hg: s.result.hg, ag: s.result.ag, h1: s.result.h1, a1: s.result.a1,
      pick: s.pick.id, p: s.pick.p, odds: s.pick.odds, play: s.pick.play, hit: s.hit, src: 'live' });
  }
  return [...out.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? -1 : 1));
}
