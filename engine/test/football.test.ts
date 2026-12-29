import test from 'node:test';
import assert from 'node:assert/strict';
import { MARKETS, choose, marketProbs, settle, valueBet } from '../src/football/markets.ts';
import { fitLeague, lambdas, scoreMatrix } from '../src/football/model.ts';
import { londonToUtc, type Match } from '../src/football/source.ts';
import { findLive, parseLive } from '../src/football/live.ts';
import { inverseSum, needed, split } from '../src/football/arbitrage.ts';
import { awaitsResult, gradeResults, type Gradable } from '../src/football/results.ts';
import { KEEP, good, grade, noTotals, profit, total, trim, type PlayedTicket } from '../../web/src/features/football/played.ts';
import { findOffers, parseAdmiral, parsePlatform } from '../../web/src/features/football/serbian.ts';
import { explainMarket } from '../../web/src/features/football/markets.ts';
import { setLang } from '../../web/src/i18n/index.ts';

const close = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('tabela rezultata je raspodela: zbir 1, a 1X2 i dupla šansa se slažu', () => {
  const m = scoreMatrix(1.6, 1.1);
  close(m.flat().reduce((s, x) => s + x, 0), 1);
  const p = marketProbs(1.6, 1.1, 0.44);
  close(p.get('1')! + p.get('X')! + p.get('2')!, 1);
  close(p.get('1X')!, p.get('1')! + p.get('X')!);
  close(p.get('UG 3+')! + p.get('UG 0-2')!, 1);
  close(p.get('GG')! + p.get('NG')!, 1);
  assert.ok(p.get('1')! > p.get('2')!, 'jači domaćin je favorit');
});

test('poluvremena: zbir golova u oba poluvremena je isti kao u celom meču', () => {
  const p = marketProbs(1.5, 1.2, 0.45);
  // I 0-1 i I 2+ pokrivaju sve ishode prvog poluvremena.
  close(p.get('I 0-1')! + p.get('I 2+')!, 1, 1e-6);
  assert.ok(p.get('I1+&II1+')! < p.get('I 1+')!);
});

test('provera igara po rezultatu, uključujući kombinacije i poluvremena', () => {
  const r = { hg: 2, ag: 1, h1: 1, a1: 0 };
  assert.equal(settle('1', r), true);
  assert.equal(settle('X2', r), false);
  assert.equal(settle('1&2-6', r), true);
  assert.equal(settle('1&I1-3&II1-3', r), true);
  assert.equal(settle('1&I1-3&II1-3', { hg: 2, ag: 0, h1: 2, a1: 0 }), false, 'drugo poluvreme bez gola');
  assert.equal(settle('UG 3+', r), true);
  assert.equal(settle('GG', r), true);
  assert.equal(settle('I 1+', { hg: 2, ag: 1, h1: null, a1: null }), null, 'bez poluvremena nema ocene');
});

test('G 0-1 gleda samo golove gosta: Olympiakos - AEK 1:1 je pogodak', () => {
  const r = { hg: 1, ag: 1, h1: null, a1: null };
  assert.equal(settle('G 0-1', r), true);
  assert.equal(settle('UG 0-1', r), false, 'ukupno golova bi bio promašaj');
  assert.equal(settle('G 0-1', { ...r, ag: 2 }), false);
});

test('ESPN: poluvreme iz spiska golova, odložen meč nema ishod', () => {
  const ev = (name: string, completed: boolean, hs: string, mins: string[]) => ({ date: '2026-12-26T15:00Z', status: { displayClock: "90'", type: { name, state: 'post', completed } },
    competitions: [{ competitors: [{ homeAway: 'home', score: hs, team: { id: '1', displayName: 'Queens Park Rangers' } }, { homeAway: 'away', score: '0', team: { id: '2', displayName: 'Bristol City' } }],
      details: mins.map((m) => ({ scoringPlay: true, clock: { displayValue: m }, team: { id: '1' } })) }] });
  const [a, b, c] = parseLive({ events: [ev('STATUS_FULL_TIME', true, '2', ["45'+2'", "46'"]), ev('STATUS_FULL_TIME', true, '2', ["10'"]), ev('STATUS_POSTPONED', false, '0', [])] });
  assert.deepEqual([a.state, a.hg, a.h1, a.a1], ['done', 2, 1, 0]);
  assert.equal(b.h1, null, 'nepotpun spisak golova ne daje poluvreme');
  assert.equal(c.state, 'off');
});

test('uparivanje sa ESPN-om traži oba tima i isto vreme', () => {
  const g = (home: string, away: string) => ({ start: '2026-12-26T15:00:00.000Z', home, away, state: 'done' as const, clock: '', halftime: false, hg: 0, ag: 0, h1: 0, a1: 0 });
  const list = [g('Queens Park Rangers', 'Bristol City'), g('Bristol Rovers', 'Walsall'), g('Dundee', 'St Mirren'), g('Falkirk', 'Dundee United'), g("Partick Thistle", "Queen's Park")];
  const find = (home: string, away: string, start = '2026-12-26T15:00:00.000Z') => findLive({ start, home, away }, list)?.home;
  assert.equal(find('QPR', 'Bristol City'), 'Queens Park Rangers');
  assert.equal(find('Bristol Rvs', 'Walsall'), 'Bristol Rovers');
  assert.equal(find('Falkirk', 'Dundee United'), 'Falkirk');
  assert.equal(find('Partick', 'Queens Park'), 'Partick Thistle');
  assert.equal(find('Cove Rangers', 'Peterhead'), undefined);
  assert.equal(find('QPR', 'Bristol City', '2026-12-27T15:00:00.000Z'), undefined);
});

test('svaka igra ima objašnjenje', () => {
  for (const m of MARKETS) assert.ok(explainMarket(m.id), m.id);
  assert.equal(explainMarket('G 0-1'), "Wins if the away team scores at most 1 goal. Only the away team's goals count, not the whole match.");
  assert.equal(explainMarket('1X&2-6'), 'Wins if the home team does not lose (win or draw) and the match has 2 to 6 goals.');
  setLang('sr');
  for (const m of MARKETS) assert.ok(explainMarket(m.id), m.id);
  assert.equal(explainMarket('G 0-1'), 'Prolazi ako gost da najviše 1 gol. Gledaju se samo golovi gosta, ne ceo meč.');
  assert.equal(explainMarket('UG 2'), 'Prolazi ako na meču ukupno padne tačno 2 gola.');
  assert.equal(explainMarket('1X&2-6'), 'Prolazi ako domaćin ne gubi (pobeda ili nerešeno) i na meču ukupno padne od 2 do 6 golova.');
  assert.equal(explainMarket('GG&3+'), 'Prolazi ako oba tima daju bar po 1 gol i na meču ukupno padne bar 3 gola.');
});

test('odluka ne zavisi od kvota, a vrednost je posebna informacija', () => {
  const p = new Map([['1', 0.6], ['1X', 0.8], ['UG 1+', 0.95], ['X2', 0.4]]);
  const a = choose(p, () => null), b = choose(p, (id) => (id === 'X2' ? 3.5 : null));
  assert.equal(a.id, '1');
  assert.equal(b.id, '1', 'kvota ne menja odluku');
  assert.equal(valueBet(p, (id) => (id === 'X2' ? 3.5 : null))?.id, 'X2');
  assert.equal(valueBet(p, () => 1.05), null, 'nijedna kvota nije bolja od naše šanse');
});

test('model prepoznaje jači tim iz ranijih mečeva', () => {
  const rows: Match[] = [];
  const teams = ['A', 'B', 'C', 'D'];
  let day = 1;
  for (let r = 0; r < 6; r++) for (const h of teams) for (const a of teams) {
    if (h === a) continue;
    const date = `2025-0${1 + Math.floor(day / 28)}-${String(1 + (day % 28)).padStart(2, '0')}`;
    day++;
    const hg = h === 'A' ? 3 : a === 'A' ? 0 : 1, ag = a === 'A' ? 2 : h === 'A' ? 0 : 1;
    rows.push({ id: `${date}${h}${a}`, lg: 'T', season: 2025, date, start: `${date}T15:00:00.000Z`, home: h, away: a, hg, ag, h1: null, a1: null,
      hs: null, as: null, hst: null, ast: null, hxg: null, axg: null, oh: null, od: null, oa: null, oo: null, ou: null });
  }
  const f = fitLeague(rows, '2025-12-01T00:00:00.000Z');
  const [lh, la] = lambdas(f, 'A', 'B');
  assert.ok(lh > 1.5 && la < 0.7, `A dominira: ${lh} : ${la}`);
});

test('londonsko vreme u UTC (zimi isto, leti sat ranije)', () => {
  assert.equal(londonToUtc('2026-12-26', '15:00'), '2026-12-26T15:00:00.000Z');
  assert.equal(londonToUtc('2026-08-22', '12:30'), '2026-08-22T11:30:00.000Z');
});

test('ocena uživo: ESPN važi dok ne stigne zvaničan rezultat', () => {
  const start = '2026-12-26T15:00:00.000Z';
  const s: Gradable = { id: 'x', start, home: 'Arsenal', away: 'Chelsea', pick: { id: '12', p: 0.76, odds: null, ev: null, play: false }, result: null, hit: null };
  const game = { start, home: 'Arsenal', away: 'Chelsea', clock: '', halftime: false, hg: 1, ag: 0, h1: null, a1: null };
  gradeResults([s], new Map(), [{ ...game, state: 'in' }]);
  assert.equal(s.hit, null);
  gradeResults([s], new Map(), [{ ...game, state: 'done' }]);
  assert.deepEqual([s.hit, s.provisional], [true, true]);
  const official = new Map([['x', { id: 'x', hg: 1, ag: 1, h1: 0, a1: 0 } as Match]]);
  gradeResults([s], official, []);
  assert.deepEqual([s.hit, s.provisional], [false, undefined]);
});

test('čeka rezultat: dok nema ocene, osim kad je zvaničan rezultat bez poluvremena', () => {
  const s: Gradable = { id: 'x', start: '', home: 'A', away: 'B', pick: { id: 'I 1+', p: 0.76, odds: null, ev: null, play: false }, result: null, hit: null };
  const result = { hg: 1, ag: 0, h1: null, a1: null };
  assert.equal(awaitsResult(s), true);
  assert.equal(awaitsResult({ ...s, result, provisional: true }), true);
  assert.equal(awaitsResult({ ...s, result }), false);
  assert.equal(awaitsResult({ ...s, result, hit: true }), false);
});

const NOW = Date.parse('2026-12-29T12:00:00.000Z');
const leg = (matchId: string, market: string, odds: number, start = '2026-12-28T15:00:00.000Z') => ({ matchId, market, home: 'A', away: 'B', start, p: 0.76, odds });
const played = (id: string, legs: PlayedTicket['legs'], placed = '2026-12-27T10:00:00.000Z'): PlayedTicket => ({ id, placed, stake: 100, legs });
const row = (id: string, src: 'live' | 'test' = 'live') => ({ id, lg: 'E0', date: '', home: 'A', away: 'B', hg: 1, ag: 0, h1: 0, a1: 0, pick: '12', p: 0.76, odds: null, play: false, hit: true, src });

test('simulacija: tiket prolazi samo ako prođu svi parovi, po odigranoj igri', () => {
  const old = '2026-12-10T15:00:00.000Z';
  const g = grade([
    played('dobijen', [leg('a', '12', 1.4), leg('b', '1X', 1.5)]),
    // Naša odluka je posle uplate prešla na 12: važi odigrana igra.
    played('izgubljen', [leg('a', '12', 1.4), leg('b', 'I 1+', 1.5)]),
    played('čeka', [leg('a', '12', 1.4), leg('c', '12', 2)]),
    played('odložen par', [leg('a', '12', 1.4), leg('x', '12', 2, old)]),
    played('vraćen ulog', [leg('x', '12', 2, old)]),
  ], [row('a'), row('b'), row('c', 'test')], NOW);
  assert.deepEqual(g.map((x) => x.outcome), ['won', 'lost', 'open', 'won', 'void']);
  assert.deepEqual(g.map((x) => Math.round(x.payout)), [210, 0, 0, 140, 100]);
  const s = total(g);
  assert.deepEqual([s.n, s.won, Math.round(profit(s))], [3, 2, 50]);
});

test('simulacija: istorija pamti 50 tiketa, a zbir ostaje isti', () => {
  const at = (i: number) => new Date(NOW - (100 - i) * 60_000).toISOString();
  const list = Array.from({ length: KEEP + 3 }, (_, i) => played(String(i), [leg(i === 0 ? 'nema' : 'a', i % 2 ? '12' : 'X', 1.4)], at(i)));
  const g = grade(list, [row('a')], NOW), before = total(g), beforeGood = total(good(g));
  const r = trim(g, { all: noTotals(), good: noTotals() })!;
  // Najstariji tiket još čeka, pa ostaje.
  assert.deepEqual([...r.drop], ['1', '2', '3']);
  const rest = g.filter((x) => !r.drop.has(x.id)), near = (a: object, b: object) => assert.deepEqual(Object.values(a).map((v) => Math.round(v)), Object.values(b).map((v) => Math.round(v)));
  assert.equal(rest.length, KEEP);
  near(total(rest, r.archive.all), before);
  near(total(good(rest), r.archive.good), beforeGood);
  assert.equal(trim(rest, r.archive), null);
});

test('arbitraža: podela uloga donosi zaradu u svakom ishodu', () => {
  const list = [2.1, 2.1], s = split(list, 1000);
  assert.ok(inverseSum(list) < 1);
  assert.deepEqual([s.stakes, s.spent, Math.round(s.worst)], [[500, 500], 1000, 50]);
  // Uz maržu najgori ishod je gubitak, a potrebna kvota je tačna granica.
  assert.ok(split([1.9, 1.9], 1000).worst < 0);
  assert.ok(Math.abs(inverseSum([1.9, needed([1.9, 1.9], 1)!]) - 1) < 1e-9);
  assert.equal(needed([1.5, 2.5, 3], 2), null);
});

test('srpske kladionice: najbolja kvota po ishodu, bez zaključanih kvota i neuparenih mečeva', () => {
  const start = 2_000, base = { brMatchId: 7, kickOffTime: start, home: 'Hull', away: 'Leeds', leagueName: 'Engleska 1' };
  const a = parsePlatform({ esMatches: [{ ...base, odds: { 1: 2.5, 2: 3.3, 3: 2.9, 22: 2.1, 24: 1.7 } }, { ...base, brMatchId: null, odds: { 1: 9 } }, { ...base, brMatchId: 8, odds: { 1: 9, 2: 9, 3: 9 } }] });
  const b = parsePlatform({ esMatches: [{ ...base, betMap: { 1: { NULL: { ov: 9, s: 'L' } }, 3: { NULL: { ov: 2.8, s: 'U' } }, 22: { NULL: { ov: 1.7, s: 'U' } }, 24: { NULL: { ov: 2.1, s: 'U' } } } }] });
  const books = [{ name: 'A', matches: a }, { name: 'B', matches: b }], got = findOffers(books, 1_000);
  assert.equal(got.length, 1);
  assert.deepEqual(got[0].best, [{ label: '0-2', odds: 2.1, book: 'A' }, { label: '3+', odds: 2.1, book: 'B' }]);
  assert.ok(Math.abs(got[0].margin - 5) < 1e-9);
  assert.equal(findOffers(books, start).length, 0);
  // Isti broj meča, a drugo vreme početka: ne upoređuje se.
  assert.equal(findOffers([books[0], { name: 'B', matches: b.map((m) => ({ ...m, start: start + 2 * 3_600_000 })) }], 1_000).length, 0);
  assert.throws(() => parsePlatform({ error: 1 }));
});

test('Admiral: iste šifre igara kao ostale, vreme je UTC, a specijali se preskaču', () => {
  const o = (betTypeOutcomeId: number, odd: number, isPlayable = true) => ({ betTypeOutcomeId, odd, isPlayable });
  const e = { betRadarEventId: 7, eventTypeId: 1, dateTime: '2026-12-29T19:30:00', name: 'Hull - Leeds', competitionName: 'Engleska 1', isPlayable: true, bets: [
    { sbv: null, isPlayable: true, betOutcomes: [o(424, 4.6), o(425, 3.5, false), o(426, 1.85)] },
    { sbv: '2.5', isPlayable: true, betOutcomes: [o(429, 1.75), o(430, 2.05)] },
    { sbv: '4.5', isPlayable: true, betOutcomes: [o(430, 6)] },
    { sbv: '1.5', isPlayable: false, betOutcomes: [o(429, 3.3)] }] };
  const [m, ...rest] = parseAdmiral([e, { ...e, betRadarEventId: 8, eventTypeId: 2 }, { ...e, betRadarEventId: null }]);
  assert.equal(rest.length, 0);
  assert.deepEqual([m.br, m.home, m.away, new Date(m.start).toISOString()], [7, 'Hull', 'Leeds', '2026-12-29T19:30:00.000Z']);
  assert.deepEqual([...m.odds], [[1, 4.6], [3, 1.85], [22, 1.75], [24, 2.05]]);
});
