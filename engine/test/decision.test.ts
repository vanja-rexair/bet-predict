import test from 'node:test';
import assert from 'node:assert/strict';
import { decide, decisionHit } from '../src/market.ts';

const advice = (play: boolean, side: 'home' | 'away') => ({ play, side, odds: 2.59, p: 0.46, ev: 0.19, reason: '' });

test('preporučeni autsajder je konačna odluka: njegova pobeda je pogodak', () => {
  const d = decide({ pick: 'away', pHome: 0.46, closeOddsPick: 1.53, advice: advice(true, 'home') });
  assert.deepEqual(d, { side: 'home', p: 0.46, odds: 2.59, play: true });
  assert.equal(decisionHit(d, 110, 93), true);
  assert.equal(decisionHit(d, 93, 110), false, 'poraz preporučenog autsajdera je promašaj iako je favorit pobedio');
});

test('bez preporuke računa se poslednji izbor pre meča', () => {
  const d = decide({ pick: 'away', pHome: 0.46, closeOddsPick: 1.53, advice: advice(false, 'away') });
  assert.equal(d.side, 'away');
  assert.equal(d.p, 0.54);
  assert.equal(d.odds, 1.53);
});
