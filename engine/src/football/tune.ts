import { backtest, marketScore, score } from './backtest.ts';
import { PARAMS, type Params } from './model.ts';
import { loadMatches, type FbDb } from './store.ts';

/** Bira parametre modela proverom kroz vreme na sezonama 2023/24 i 2024/25 (tekuća ostaje za kontrolu). */
export function tune(db: FbDb): void {
  const all = loadMatches(db).filter((m) => m.date < '2025-07-01');
  const grid: Partial<Params>[] = [];
  for (const xi of [0.002, 0.003]) for (const beta of [0.5, 0.7, 0.85]) for (const k of [8, 14, 24]) grid.push({ xi, beta, k });
  const res: { p: Params; s: number; a: number; b: number; n: number }[] = [];
  for (const g of grid) {
    const p = { ...PARAMS, ...g };
    const r = score(backtest(all, '2023-08-01', p, true));
    res.push({ p, s: r.ll1x2 + r.llOu, a: r.ll1x2, b: r.llOu, n: r.n });
    console.log(JSON.stringify(g), r.ll1x2.toFixed(4), r.llOu.toFixed(4), r.n);
  }
  res.sort((x, y) => x.s - y.s);
  const best = res[0].p;
  for (const rho of [-0.12, -0.09, -0.06, -0.03, 0]) {
    const r = score(backtest(all, '2023-08-01', { ...best, rho }, true));
    console.log('rho', rho, r.ll1x2.toFixed(4), r.llOu.toFixed(4));
  }
  console.log('Najbolje:', JSON.stringify(best));
  console.log('Kvote kladionica 1X2:', marketScore(backtest(all, '2023-08-01', best, true)).ll1x2.toFixed(4));
}
