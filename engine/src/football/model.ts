import type { Match } from './source.ts';

/**
 * Dixon-Coles model golova. Svaki tim ima napad (a) i slabost odbrane (d):
 *   golovi domaćina ~ Poisson(exp(mu + dom + a_dom + d_gost)), golovi gosta ~ Poisson(exp(mu + a_gost + d_dom)).
 * Noviji mečevi vrede više (forma), a umesto samih golova cilj je mešavina golova i udaraca u okvir,
 * jer su udarci stabilniji pokazatelj kvaliteta od golova koji zavise od sreće.
 */
export interface Params {
  /** Opadanje težine po danu: težina = exp(-xi * starost). */
  xi: number;
  /** Udeo udaraca u okvir u cilju (0 = samo golovi). */
  beta: number;
  /** Koliko "mečeva" vredi početna procena tima (smiruje timove sa malo podataka). */
  k: number;
  /** Dixon-Coles ispravka za rezultate 0:0, 1:0, 0:1 i 1:1. */
  rho: number;
  /** Koliko dana unazad se gleda. */
  window: number;
}
/** Izabrano proverom kroz vreme (scripts: npm -w engine run cli -- football-tune). */
export const PARAMS: Params = { xi: 0.003, beta: 0.5, k: 8, rho: -0.06, window: 730 };

/** Početna procena za tim bez mečeva u ligi (obično tek promovisan): nešto slabiji od proseka. */
const PRIOR_A = -0.15, PRIOR_D = 0.15;

export interface Fit {
  mu: number; home: number; a: Map<string, number>; d: Map<string, number>;
  /** Udeo golova u prvom poluvremenu u ovoj ligi. */
  firstHalf: number;
  /** Prosečan broj golova po meču (za proveru). */
  goals: number;
  /** Broj mečeva po timu u prozoru, za procenu pouzdanosti. */
  n: Map<string, number>;
}

const DAY = 86_400_000;

/** Procena snage timova jedne lige na dan `asOf` (samo mečevi pre tog trenutka). */
export function fitLeague(rows: Match[], asOf: string, p: Params = PARAMS): Fit {
  const t0 = Date.parse(asOf), from = t0 - p.window * DAY;
  const used: Match[] = [];
  const ts: number[] = [];
  for (const m of rows) {
    if (m.hg === null || m.start >= asOf) continue;
    const t = Date.parse(m.start);
    if (t < from) continue;
    used.push(m); ts.push(t);
  }
  // Udarci u okvir se pretvaraju u "golove" po stopi realizacije u ligi.
  let g = 0, s = 0, h1 = 0, ft = 0;
  for (const m of used) {
    if (m.hst !== null && m.ast !== null) { g += m.hg! + m.ag!; s += m.hst + m.ast; }
    if (m.h1 !== null && m.a1 !== null) { h1 += m.h1 + m.a1; ft += m.hg! + m.ag!; }
  }
  const conv = s > 0 ? g / s : 0;
  const idx = new Map<string, number>();
  const id = (t: string) => { let i = idx.get(t); if (i === undefined) { i = idx.size; idx.set(t, i); } return i; };
  const N = used.length;
  const H = new Int32Array(N), A = new Int32Array(N), W = new Float64Array(N), YH = new Float64Array(N), YA = new Float64Array(N);
  let totW = 0;
  for (let i = 0; i < N; i++) {
    const m = used[i];
    const sot = conv > 0 && m.hst !== null && m.ast !== null;
    const b = sot ? p.beta : 0;
    H[i] = id(m.home); A[i] = id(m.away);
    W[i] = Math.exp((-p.xi * (t0 - ts[i])) / DAY);
    YH[i] = (1 - b) * m.hg! + b * (sot ? m.hst! * conv : 0);
    YA[i] = (1 - b) * m.ag! + b * (sot ? m.ast! * conv : 0);
    totW += W[i];
  }
  const T = idx.size;
  const a = new Float64Array(T), d = new Float64Array(T), cnt = new Float64Array(T);
  for (let i = 0; i < N; i++) { cnt[H[i]]++; cnt[A[i]]++; }
  let mu = Math.log(1.3), home = 0.25;
  const S = new Float64Array(T), E = new Float64Array(T);
  const ka = p.k * Math.exp(PRIOR_A), kd = p.k * Math.exp(PRIOR_D);
  for (let it = 0; it < (N ? 30 : 0); it++) {
    // Napad: postignuto / očekivano bez napada (uz početnu procenu vrednu k mečeva).
    S.fill(0); E.fill(0);
    const em = Math.exp(mu), eh = Math.exp(mu + home);
    for (let i = 0; i < N; i++) {
      const w = W[i];
      S[H[i]] += w * YH[i]; E[H[i]] += w * eh * Math.exp(d[A[i]]);
      S[A[i]] += w * YA[i]; E[A[i]] += w * em * Math.exp(d[H[i]]);
    }
    for (let t = 0; t < T; t++) a[t] = Math.log((S[t] + ka) / (E[t] + p.k));
    S.fill(0); E.fill(0);
    for (let i = 0; i < N; i++) {
      const w = W[i];
      S[A[i]] += w * YH[i]; E[A[i]] += w * eh * Math.exp(a[H[i]]);
      S[H[i]] += w * YA[i]; E[H[i]] += w * em * Math.exp(a[A[i]]);
    }
    for (let t = 0; t < T; t++) d[t] = Math.log((S[t] + kd) / (E[t] + p.k));
    let yh = 0, xh = 0, yall = 0, eall = 0;
    for (let i = 0; i < N; i++) {
      const w = W[i], x = Math.exp(a[H[i]] + d[A[i]]), y = Math.exp(a[A[i]] + d[H[i]]);
      yh += w * YH[i]; xh += w * em * x;
      yall += w * (YH[i] + YA[i]); eall += w * (Math.exp(home) * x + y);
    }
    home = Math.log(yh / xh); // xh je bez prednosti domaćeg terena
    mu = Math.log(yall / eall);
  }
  const am = new Map<string, number>(), dm = new Map<string, number>(), n = new Map<string, number>();
  for (const [t, i] of idx) { am.set(t, a[i]); dm.set(t, d[i]); n.set(t, cnt[i]); }
  let gw = 0;
  for (let i = 0; i < N; i++) gw += W[i] * (YH[i] + YA[i]);
  return { mu, home, a: am, d: dm, firstHalf: ft > 50 ? h1 / ft : 0.44, goals: totW > 0 ? gw / totW : 2.7, n };
}

/** Očekivani golovi domaćina i gosta. */
export function lambdas(f: Fit, home: string, away: string): [number, number] {
  const ah = f.a.get(home) ?? PRIOR_A, dh = f.d.get(home) ?? PRIOR_D;
  const aa = f.a.get(away) ?? PRIOR_A, da = f.d.get(away) ?? PRIOR_D;
  return [Math.exp(f.mu + f.home + ah + da), Math.exp(f.mu + aa + dh)];
}

const MAXG = 10;
function poisson(l: number, max: number): number[] {
  const out = [Math.exp(-l)];
  for (let k = 1; k <= max; k++) out.push((out[k - 1] * l) / k);
  return out;
}

/** Verovatnoća svakog konačnog rezultata [domaćin][gost], sa Dixon-Coles ispravkom. */
export function scoreMatrix(lh: number, la: number, rho = PARAMS.rho): number[][] {
  const ph = poisson(lh, MAXG), pa = poisson(la, MAXG);
  const m: number[][] = [];
  let s = 0;
  for (let i = 0; i <= MAXG; i++) {
    m.push([]);
    for (let j = 0; j <= MAXG; j++) {
      let tau = 1;
      if (i === 0 && j === 0) tau = 1 - lh * la * rho;
      else if (i === 0 && j === 1) tau = 1 + lh * rho;
      else if (i === 1 && j === 0) tau = 1 + la * rho;
      else if (i === 1 && j === 1) tau = 1 - rho;
      const v = ph[i] * pa[j] * Math.max(tau, 0);
      m[i].push(v);
      s += v;
    }
  }
  for (const r of m) for (let j = 0; j < r.length; j++) r[j] /= s;
  return m;
}

/** Raspodela po poluvremenima, indeks ((g1d*K + g1g)*K + g2d)*K + g2g, bez Dixon-Coles ispravke. */
export function halfGrid(lh: number, la: number, f: number, M: number): Float64Array {
  const K = M + 1;
  const p1h = poisson(lh * f, M), p1a = poisson(la * f, M), p2h = poisson(lh * (1 - f), M), p2a = poisson(la * (1 - f), M);
  const out = new Float64Array(K ** 4);
  let s = 0;
  for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) for (let c = 0; c < K; c++) for (let d = 0; d < K; d++) {
    const v = p1h[a] * p1a[b] * p2h[c] * p2a[d];
    out[((a * K + b) * K + c) * K + d] = v;
    s += v;
  }
  for (let i = 0; i < out.length; i++) out[i] /= s;
  return out;
}
