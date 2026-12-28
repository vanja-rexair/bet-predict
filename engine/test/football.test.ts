import test from 'node:test';
import assert from 'node:assert/strict';
import { MARKETS, choose, marketProbs, settle, valueBet } from '../src/football/markets.ts';
import { fitLeague, lambdas, scoreMatrix } from '../src/football/model.ts';
import { londonToUtc, type Match } from '../src/football/source.ts';
import { findLive, parseLive } from '../src/football/live.ts';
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
