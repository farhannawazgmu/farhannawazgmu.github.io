// The project in the browser: the simulated channel, the seven numbers that describe it, the three trained networks and
// the table of error rates. The steps are the same as in the Python code.
import data from './nets.js';
export const RATES = [1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4], NAMES = ['1/4', '1/3', '1/2', '2/3', '3/4'], BLOCKS = [128, 256, 512], LISTS = [2, 4, 8, 16], WIN = 10, DELAY = 5;
const f32 = s => { const b = Uint8Array.from(atob(s), c => c.charCodeAt(0)); return new Float32Array(b.buffer); };
export const flights = data.flights;
const cube = f32(data.ber), SG = [...Array(12)].map((_, i) => i * 2 - 2), NK = 4, NC = 60;
const nets = {}; for (const [k, v] of Object.entries(data.nets)) nets[k] = v.map(([shape, b]) => ({ shape, v: f32(b) }));
export const code = (r, n, l) => n * 20 + r * 4 + l, energy = c => { const n = BLOCKS[Math.floor(c / 20)]; return LISTS[c % 4] * n * Math.log2(n); };

// signal (dB) and Rician factor (dB) of every sensor in every slot, and the place of the drone
export function fly(f) {
  const n = Math.floor(800 / f.speed / .2), dref = Math.hypot(200, 100), T = [];
  for (let p = 0; p < 3; p++) for (let i = 0; i < n; i++) { const x = (-400 + 800 * i / (n - 1)) * (p % 2 ? -1 : 1), y = f.passes[p], snr = [], k = [];
    for (const [a, b] of f.nodes) { const r = Math.hypot(x - a, y - b); snr.push(Math.fround(f.snr - 25 * Math.log10(Math.hypot(r, 100) / dref))); k.push(Math.fround(10 * Math.log10(10 * (Math.atan2(100, r) * 180 / Math.PI / 30) ** .6))); }
    T.push({ x, y, pass: p, snr, k }); }
  return T;
}
const pct = (s, p) => { const h = (s.length - 1) * p / 100, i = Math.floor(h); return s[i] + (h - i) * ((s[i + 1] ?? s[i]) - s[i]); };
export function features(t) { const s = [...t.snr].sort((a, b) => a - b), k = [...t.k].sort((a, b) => a - b); return [...[0, 10, 25, 50, 90].map(p => pct(s, p)), pct(k, 0), pct(k, 50)].map((v, i) => (v - data.mu[i]) / data.sd[i]); }

// log10 of the bit error rate, linear between the points of the table
export function ber(snr, k, c) {
  const i = Math.min(10, Math.max(0, Math.floor((snr + 2) / 2))), j = Math.min(2, Math.max(0, Math.floor(k / 5))), a = (snr - SG[i]) / 2, b = k / 5 - j, g = (x, y) => cube[(x * NK + y) * NC + c];
  return (g(i, j) * (1 - b) + g(i, j + 1) * b) * (1 - a) + (g(i + 1, j) * (1 - b) + g(i + 1, j + 1) * b) * a;
}
export const serves = (snr, k, c) => ber(snr, k, c) <= -4;
export const share = (t, c) => { let n = 0; for (let i = 0; i < t.snr.length; i++) n += serves(t.snr[i], t.k[i], c); return n / t.snr.length; };
// the signal that a sensor needs for this code
export function need(k, c) { let hi = 24; if (!serves(hi, k, c)) return hi; for (let s = 24; s > -8; s -= .5) if (!serves(s, k, c)) { let a = s, b = s + .5; for (let q = 0; q < 12; q++) { const m = (a + b) / 2; if (serves(m, k, c)) b = m; else a = m; } return b; } return -8; }

const relu = v => v > 0 ? v : 0, sig = v => 1 / (1 + Math.exp(-v));
const dense = (x, w, b, f) => { const [n, m] = w.shape, o = Array.from(b.v); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) o[j] += x[i] * w.v[i * m + j]; return f ? o.map(f) : o; };
const soft = x => { const m = Math.max(...x), e = x.map(v => Math.exp(v - m)), s = e.reduce((a, b) => a + b); return e.map(v => v / s); };
const conv = (X, w, b) => X.map((_, t) => { const [K, n, m] = w.shape, o = Array.from(b.v); for (let q = 0; q < K; q++) { const x = X[t - K + 1 + q]; if (x) for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) o[j] += x[i] * w.v[(q * n + i) * m + j]; } return o.map(relu); });
function lstm(X, K, U, B) { let h = Array(24).fill(0), c = Array(24).fill(0); for (const x of X) { const z = Array.from(B.v); for (let i = 0; i < 7; i++) for (let j = 0; j < 96; j++) z[j] += x[i] * K.v[i * 96 + j]; for (let i = 0; i < 24; i++) for (let j = 0; j < 96; j++) z[j] += h[i] * U.v[i * 96 + j]; c = c.map((v, j) => sig(z[24 + j]) * v + sig(z[j]) * Math.tanh(z[48 + j])); h = c.map((v, j) => sig(z[72 + j]) * Math.tanh(v)); } return h; }
// window: the last ten slots. The answer: the probabilities of each rate, block length and list size.
export function choose(kind, X) {
  const p = nets[kind]; let h, i;
  if (kind === 'mlp') { h = dense(dense(X.at(-1), p[0], p[1], relu), p[2], p[3], relu); i = 4; }
  else if (kind === 'cnn') { const s = conv(conv(X, p[0], p[1]), p[2], p[3]); h = dense(s[0].map((_, j) => s.reduce((a, r) => a + r[j], 0) / s.length), p[4], p[5], relu); i = 6; }
  else { h = dense(lstm(X, p[0], p[1], p[2]), p[3], p[4], relu); i = 5; }
  const P = [4, 2, 0].map(q => soft(dense(h, p[i + q], p[i + q + 1]))), top = P.map(v => v.indexOf(Math.max(...v))); return { P, top, code: code(...top) };
}
const done = {};
export function run(n) {
  if (done[n]) return done[n]; const f = flights[n], T = fly(f), X = T.map(features), steps = [];
  for (let t = WIN - 1; t < T.length - DELAY; t++) steps.push({ now: t, then: t + DELAY });
  const best = steps.map(s => RATES.map((_, r) => { let m = 0; for (let n = 0; n < 3; n++) for (let l = 0; l < 4; l++) m = Math.max(m, share(T[s.then], code(r, n, l))); return m; }));
  const by = {}; const model = k => by[k] ??= (() => { const S = steps.map(s => { const o = choose(k, X.slice(s.now - WIN + 1, s.now + 1)); o.share = share(T[s.then], o.code); return o; }); S.hit = S.filter(o => o.share >= .9).length / S.length; S.energy = S.reduce((a, o) => a + energy(o.code), 0) / S.length; return S; })();
  return done[n] = { f, T, X, steps, best, model };
}
