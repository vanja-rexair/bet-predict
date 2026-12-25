import test from 'node:test';
import assert from 'node:assert/strict';
import { choose, marketProbs, settle, valueBet } from '../src/football/markets.ts';
import { fitLeague, lambdas, scoreMatrix } from '../src/football/model.ts';
import { londonToUtc, type Match } from '../src/football/source.ts';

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
