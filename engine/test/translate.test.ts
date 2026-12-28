import test from 'node:test';
import assert from 'node:assert/strict';
import { advise } from '../src/market.ts';
import { DESCRIBE } from '../src/model/describe.ts';
import { BASE_NAMES } from '../src/model/ensemble.ts';
import { GROUPS } from '../src/model/features.ts';
import { BODY_KEYS, injuryReason } from '../src/model/injury.ts';
import { SEGMENTS } from '../src/model/lessons.ts';
import { LEAGUES } from '../src/football/leagues.ts';
import { MARKETS } from '../src/football/markets.ts';
import * as en from '../../web/src/i18n/engineText.ts';

/** Slova i česte reči koje u engleskom prevodu ne smeju da ostanu. */
const SERBIAN = /[čćžšđ]|\b(tim|meč|igra|kvota|šansa|poena|povreda|poraz|liga|domaćin|gost|golova|iznad|ispod)\b/i;
const clean = (s: string) => assert.doesNotMatch(s, SERBIAN);

test('svaki naziv iz engine-a ima engleski prevod', () => {
  for (const g of Object.values(GROUPS)) { assert.notEqual(en.groupEn(g), g); clean(en.groupEn(g)); }
  for (const s of SEGMENTS) assert.ok(en.LESSON_EN[s.key], s.key);
  for (const k of Object.keys(DESCRIBE)) assert.ok(en.PARAM_EN[k], k);
  for (const m of BASE_NAMES) clean(en.modelEn(m));
  for (const l of LEAGUES) assert.doesNotMatch(en.leagueEn(l.code, l.country, l.name), /[čćžšđ]|Premijer|Serija|\b(Super|Pro|Nacionalna) liga/);
  for (const m of MARKETS) { assert.notEqual(en.marketGroupEn(m.group), m.group); clean(en.marketLabelEn(m.group, m.label)); }
});

test('razlozi preporuke', () => {
  for (const o of [null, { home: 1.5, away: 2.7 }, { home: 2.1, away: 1.75 }, { home: 1.82, away: 2.05 }, { home: 1.65, away: 4 }]) {
    const { reason } = advise(0.62, o), out = en.adviceEn(reason);
    assert.notEqual(out, reason);
    clean(out);
  }
  assert.equal(en.adviceEn('Naša šansa 62%, a kvota 1,82 traži samo 55%.'), 'Our estimate is 62%, while odds of 1.82 need only 55%.');
});

test('povrede', () => {
  for (const b of BODY_KEYS()) for (const side of ['Left', 'Right', '']) clean(en.injuryEn(injuryReason(b, side, 'Sprain')));
  assert.equal(en.injuryEn('povreda desnog skočnog zgloba, uganuće'), 'right ankle injury, sprain');
  assert.equal(en.injuryEn('povreda (Teeth), operacija'), 'Teeth, surgery');
  assert.equal(en.injuryEn('bolest'), 'illness');
  assert.equal(en.injuryEn('nepoznat tekst'), 'nepoznat tekst');
});

test('analiza promašaja i događaji', () => {
  assert.equal(en.summaryEn('Los Angeles Lakers: poraz sa 22 razlike. Tim Hardaway Jr. na terenu mnogo kraće od očekivanog. Bez igrača: Luka Doncic. Najveći gubitak: šut za dva poena (oko 11 poena ispod očekivanog). Računa se kao greška procene: rejtinzi i korekcije su pomereni.'),
    'Los Angeles Lakers lost by 22. Far fewer minutes than expected for Tim Hardaway Jr.. Missing: Luka Doncic. Biggest loss: two-point shooting (about 11 points below expected). Counted as a misjudgement: ratings and corrections were adjusted.');
  assert.equal(en.eventEn('Kyshawn George (WSH): ne igra, povreda desne prepone, bol. Izvor: ESPN.'), 'Kyshawn George (WSH): out, right groin injury, soreness. Source: ESPN.');
  assert.equal(en.eventEn('Promašaj: LAL 100 : 110 BOS (izbor Los Angeles Lakers, 61%). Razlog: zamor (b2b).'), 'Miss: LAL 100 : 110 BOS (pick Los Angeles Lakers, 61%). Reason: fatigue (back-to-back).');
});
