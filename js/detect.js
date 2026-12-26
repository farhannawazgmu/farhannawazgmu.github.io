// The two methods of the project, running in the browser on 120 simulated recordings. The steps are the same as in the
// Python code: DTW to the nearest known curve, a second distance on the frequencies, both standardized and added.
import * as T from './three.module.min.js';
import { RoundedBoxGeometry } from './RoundedBoxGeometry.js';
import curves from './curves.js';

const L = 128, F = 65, N = 120, BAND = 10, NAMES = ['Four rotors', 'Six rotors', 'Three-blade rotors', 'Large, slow rotors'];
let X = null;
function load() {
  const b = Uint8Array.from(atob(curves.data), c => c.charCodeAt(0)), v = new DataView(b.buffer), k = (curves.hi - curves.lo) / 65535;
  X = Array.from({ length: N }, (_, i) => Float64Array.from({ length: L }, (_, j) => v.getUint16((i * L + j) * 2, true) * k + curves.lo));
  X.freq = X.map(x => { const m = new Float64Array(F); for (let f = 0; f < F; f++) { let a = 0, c = 0; for (let n = 0; n < L; n++) { const w = 2 * Math.PI * f * n / L; a += x[n] * Math.cos(w); c += x[n] * Math.sin(w); } m[f] = Math.hypot(a, c); } return m; });
  X.phi = X.freq.map(m => zed(m.map(Math.log1p)));
  X.sum = X.freq.map(m => { let s = 0; const r = m.map(v => s += v); return r.map(v => v / (s + 1e-9)); });
}
function zed(a) { const m = a.reduce((x, y) => x + y) / a.length, s = Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); return a.map(v => (v - m) / (s + 1e-9)); }
// dynamic time warping with a band; with path = true it also returns which points belong together
function dtw(a, b, path) {
  const n = a.length, m = b.length, W = m + 1, C = new Float64Array((n + 1) * W).fill(Infinity); C[0] = 0;
  for (let i = 1; i <= n; i++) for (let j = Math.max(1, i - BAND + 1), e = Math.min(m, i + BAND - 1); j <= e; j++) { const d = a[i - 1] - b[j - 1]; C[i * W + j] = d * d + Math.min(C[(i - 1) * W + j], C[i * W + j - 1], C[(i - 1) * W + j - 1]); }
  if (!path) return Math.sqrt(C[n * W + m]);
  const p = []; let i = n, j = m; while (i > 0 && j > 0) { p.push([i - 1, j - 1]); const d = C[(i - 1) * W + j - 1], u = C[(i - 1) * W + j], l = C[i * W + j - 1]; if (d <= u && d <= l) { i--; j--; } else if (u <= l) i--; else j--; } return p.reverse();
}
const near = (t, refs, f) => { let d = Infinity, at = 0; for (const r of refs) { const v = f(t, r); if (v < d) { d = v; at = r; } } return [d, at]; };
const euclid = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); };
const done = {};
export function test(u) {
  if (done[u]) return done[u]; if (!X) load();
  const refs = curves.known[u], used = new Set(refs), type = i => Math.floor(i / 30), all = [...Array(N).keys()], tests = [...all.filter(i => type(i) !== u && !used.has(i)), ...all.filter(i => type(i) === u)];
  const sig = tests.map(t => near(t, refs, (a, b) => dtw(X[a], X[b]))), two = tests.map(t => near(t, refs, (a, b) => dtw(X.phi[a], X.phi[b]))), three = tests.map(t => near(t, refs, (a, b) => euclid(X.sum[a], X.sum[b])));
  const build = second => { const a = zed(sig.map(v => v[0])), b = zed(second.map(v => v[0])), s = a.map((v, i) => v + b[i]), known = s.slice(0, 30), neu = s.slice(30), line = [...known].sort((x, y) => x - y)[26];
    let win = 0; for (const n of neu) for (const k of known) win += n > k ? 1 : n === k ? .5 : 0; return { a, b, s, line, second, auc: win / (neu.length * known.length), found: neu.filter(v => v > line).length, alarms: known.filter(v => v > line).length }; };
  return done[u] = { u, tests, type, sig, dual: build(two), shape: build(three) };
}

export default function detect({ stage, gloss, std, add, lerp, clamp, labels, ORANGE, INK, WHITE }) {
  const now = { hidden: 2, way: 'shape', i: 0, since: 0, run: 0, held: false }, root = document.querySelector('[data-detect]'), WHITEC = new T.Color(WHITE), ORG = new T.Color(ORANGE), COOL = new T.Color(0x8fa9b8), PER = 7;
  let R = null; const order = [...Array(30).keys()].flatMap(i => [30 + i, i]);      // a new drone, then a known one, and so on
  const fresh = () => { R = test(now.hidden); now.i = Math.max(0, order.findIndex(k => k >= 30 && R.dual.s[k] > R.dual.line && R.shape.s[k] > R.shape.line)); }, cur = () => { if (!R) fresh(); const k = order[now.i], w = R[now.way]; return { k, id: R.tests[k], sig: R.sig[k], two: w.second[k], w, neu: k >= 30 }; };
  const tell = () => { const c = cur(), w = c.w, high = c.w.s[c.k] > w.line, q = s => root.querySelector(s);
    q('[data-type-now]').textContent = NAMES[R.type(c.id)]; q('[data-kind]').textContent = c.neu ? 'hidden from the radar' : 'known to the radar'; q('[data-one]').textContent = c.sig[0].toFixed(2); q('[data-two]').textContent = c.two[0].toFixed(now.way === 'shape' ? 3 : 2);
    q('[data-near]').textContent = NAMES[R.type(c.sig[1])].toLowerCase(); q('[data-near2]').textContent = NAMES[R.type(c.two[1])].toLowerCase(); q('[data-how]').textContent = now.way === 'shape' ? 'Each line is a running total of the frequencies. The orange area is the difference.' : 'The curves show how strong each frequency is. DTW matches their points.';
    q('[data-says]').textContent = (high ? 'New drone' : 'Known drone') + (high === c.neu ? ', correct' : ', wrong'); q('[data-found]').textContent = `${w.found} of 30`; q('[data-alarms]').textContent = `${w.alarms} of 30`; q('[data-auc]').textContent = w.auc.toFixed(3); };
  const change = () => { now.since = 0; now.run++; tell(); document.dispatchEvent(new Event('recording')); };
  let ready = false; const init = () => { if (ready) return; ready = true; const hold = (sel, f) => root.querySelectorAll(sel).forEach(b => b.addEventListener('click', () => { root.querySelectorAll(sel).forEach(x => x.setAttribute('aria-pressed', x === b)); f(b); change(); }));
    hold('[data-hide]', b => { now.hidden = +b.dataset.hide; fresh(); }); hold('[data-way]', b => { now.way = b.dataset.way; }); root.querySelector('[data-next]').addEventListener('click', () => { now.i = (now.i + 1) % 60; change(); }); const h = root.querySelector('[data-hold]'); h.addEventListener('click', () => { now.held = !now.held; h.textContent = now.held ? 'Play' : 'Pause'; }); if (matchMedia('(prefers-reduced-motion: reduce)').matches) h.hidden = true; tell(); };
  let last = 0; const tick = calm => { const t = performance.now(), dt = Math.min(.1, (t - last) / 1000); if (t - last < 4) return; last = t; if (calm || now.held && now.since > 1.7) return; now.since += dt; if (now.since > PER) { now.i = (now.i + 1) % 60; change(); } };
  const redraw = st => { if (st.calm) document.addEventListener('recording', () => st.once()); };
  // a thick line whose points can move
  const cord = (w, n, color, r = .035) => { const SEG = 8, g = new T.BufferGeometry(), p = new Float32Array(n * SEG * 3), idx = []; for (let i = 0; i < n - 1; i++) for (let s = 0; s < SEG; s++) { const a = i * SEG + s, b = i * SEG + (s + 1) % SEG; idx.push(a, a + SEG, b, b, a + SEG, b + SEG); } g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setIndex(idx); const m = new T.Mesh(g, gloss(color, { side: T.DoubleSide })); m.frustumCulled = false; m.castShadow = true; w.add(m);
    return (x, y, z) => { for (let i = 0; i < n; i++) { const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), dx = x(i1) - x(i0), dy = y(i1) - y(i0), q = Math.hypot(dx, dy) || 1; for (let s = 0; s < SEG; s++) { const a = s / SEG * 2 * Math.PI, c = Math.cos(a) * r; p.set([x(i) - dy / q * c, y(i) + dx / q * c, z + Math.sin(a) * r], (i * SEG + s) * 3); } } g.attributes.position.needsUpdate = true; g.computeVertexNormals(); }; };
  const plate = (w, W, D, y) => add(w, new RoundedBoxGeometry(W, .16, D, 4, .06), std(0x2a3136, { roughness: .75 }), 0, y, 0);
  const ease = (a, b, k) => { for (let i = 0; i < a.length; i++) a[i] += (b[i] - a[i]) * k; };
  const view = (st, W, up, look) => { let px = 0, py = 0, d = 12; return [a => { d = Math.max(9, W / (.425 * a)); }, p => { px = lerp(px, p.x, .05); py = lerp(py, p.y, .05); st.cam.position.set(px * 1.5 + d * .16, d * up - py * .5, d * .95); st.cam.lookAt(0, look, 0); }]; };
  const HEI = .36, at = i => (i / (L - 1) - .5) * 5.4;

  return {
    // step 1: the recording becomes a curve
    curve(el) { init(); const st = stage(el, { fov: 24, shadow: 5 }), w = new T.Group(); st.s.add(w); plate(w, 5.9, 2.1, -1.35); const D = 1.5, n = L * 2, g = new T.BufferGeometry(), p = new Float32Array(n * 3), c = new Float32Array(n * 3), idx = [], y = new Float64Array(L), k = new T.Color(); for (let i = 0; i < L - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      g.setIndex(idx); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(c, 3)); const m = new T.Mesh(g, std(0xffffff, { vertexColors: true, side: T.DoubleSide, roughness: .55 })); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; w.add(m); const edge = cord(w, L, WHITE, .03), head = add(w, new T.BoxGeometry(.03, 2.5, D + .3), new T.MeshBasicMaterial({ color: ORANGE, transparent: true, opacity: .75 }), 0, -.05, 0); head.castShadow = false;
      const [fit, look] = view(st, 6.6, .42, -.25); redraw(st); st.start(fit, (t, dt, q) => { tick(st.calm); ease(y, X[cur().id], st.calm ? 1 : Math.min(1, dt * 6)); const cut = st.calm ? 1 : clamp(now.since / 1.6, 0, 1), end = at(cut * (L - 1));
        for (let i = 0; i < L; i++) { const h = (i / (L - 1) <= cut ? y[i] : -1.6) * HEI; for (const s of [0, 1]) { p.set([at(i), h, (s - .5) * D], (i * 2 + s) * 3); k.copy(COOL).lerp(WHITEC, clamp((y[i] + 1.4) / 1.6, 0, 1)).lerp(ORG, clamp((y[i] - .3) / 1.6, 0, 1)); if (i / (L - 1) > cut) k.setHex(0x3a4349); c.set([k.r, k.g, k.b], (i * 2 + s) * 3); } }
        g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; g.computeVertexNormals(); edge(at, i => p[i * 6 + 1], D / 2); head.position.x = end; head.visible = cut < 1; look(q); }); },
    // step 2: the nearest known curve and the points that DTW puts together
    shape(el) { init(); const st = stage(el, { fov: 24, shadow: 5 }), w = new T.Group(); st.s.add(w); plate(w, 5.9, 2.6, -1.35); const a = cord(w, L, ORANGE), b = cord(w, L, WHITE), web = threads(w, L * 2), A = new Float64Array(L), B = new Float64Array(L); let seen = -1, path = [];
      const [fit, look] = view(st, 6.6, .5, -.25); redraw(st); st.start(fit, (t, dt, q) => { tick(st.calm); const c = cur(), k = st.calm ? 1 : Math.min(1, dt * 6); if (seen !== now.run) { seen = now.run; path = dtw(X[c.id], X[c.sig[1]], true); } ease(A, X[c.id], k); ease(B, X[c.sig[1]], k); a(at, i => A[i] * HEI, .8); b(at, i => B[i] * HEI, -.8); web(path, i => [at(i), A[i] * HEI, .8], j => [at(j), B[j] * HEI, -.8]); look(q); }); },
    // step 3: the same for the frequencies
    freq(el) { init(); const st = stage(el, { fov: 24, shadow: 5 }), w = new T.Group(); st.s.add(w); plate(w, 5.9, 2.6, -1.35); const a = cord(w, F, ORANGE, .024), b = cord(w, F, WHITE, .024), web = threads(w, F * 2), A = new Float64Array(F), B = new Float64Array(F), fx = i => (i / (F - 1) - .5) * 5.4, pairs = [...Array(F).keys()].map(i => [i, i]); let seen = -1, path = [];
      const gap = new T.BufferGeometry(), gp = new Float32Array(F * 6), idx = []; for (let i = 0; i < F - 1; i++) { const n = i * 2; idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); } gap.setIndex(idx); gap.setAttribute('position', new T.BufferAttribute(gp, 3)); const area = new T.Mesh(gap, new T.MeshBasicMaterial({ color: ORANGE, transparent: true, opacity: .45, side: T.DoubleSide, depthWrite: false })); area.frustumCulled = false; w.add(area);
      let sep = 0; const [fit, look] = view(st, 6.6, .5, -.25); redraw(st); st.start(fit, (t, dt, q) => { tick(st.calm); const c = cur(), sh = now.way === 'shape', k = st.calm ? 1 : Math.min(1, dt * 6), S = sh ? X.sum : X.phi, m = v => sh ? v * 2.9 - 1.25 : v * .4 - .1; if (seen !== now.run) { seen = now.run; path = sh ? pairs : dtw(X.phi[c.id], X.phi[c.two[1]], true); } ease(A, S[c.id].map(m), k); ease(B, S[c.two[1]].map(m), k); sep += ((sh ? .04 : .8) - sep) * k; a(fx, i => A[i], sep); b(fx, i => B[i], -sep);
        area.visible = sh; for (let i = 0; i < F; i++) gp.set([fx(i), A[i], sep, fx(i), B[i], -sep], i * 6); gap.attributes.position.needsUpdate = true; web(sh ? [] : path, i => [fx(i), A[i], sep], j => [fx(j), B[j], -sep]); look(q); }); },
    // step 4: all 60 test recordings, their two distances and the sum
    score(el) { init(); const st = stage(el, { fov: 24, shadow: 7 }), w = new T.Group(), label = labels(el, st), S = 1.05; st.s.add(w); add(w, new RoundedBoxGeometry(8.4, .2, 5.6, 5, .08), std(0x2a3136, { roughness: .75 }), 0, -2.1, 0); for (let i = -3; i <= 3; i++) add(w, new T.BoxGeometry(.012, .012, 5.3), std(0x46525a), i * 1.2, -1.99, 0).castShadow = false; for (let i = -2; i <= 2; i++) add(w, new T.BoxGeometry(8.1, .012, .012), std(0x46525a), 0, -1.99, i * 1.2).castShadow = false;
      const balls = Array.from({ length: 60 }, (_, i) => { const b = add(w, new T.SphereGeometry(.12, 24, 18), gloss(i < 30 ? WHITE : ORANGE)), s = add(w, new T.CylinderGeometry(.01, .01, 1, 6), std(0x6d7b84)); s.castShadow = false; b.stem = s; b.position.set(0, -1.9, 0); return b; }), sheet = new T.Mesh(new T.PlaneGeometry(8.4, 5.6), new T.MeshBasicMaterial({ color: 0x9fc0d0, transparent: true, opacity: .2, side: T.DoubleSide, depthWrite: false })); sheet.rotation.x = -Math.PI / 2; w.add(sheet); const ring = add(w, new T.TorusGeometry(.27, .025, 12, 48), new T.MeshBasicMaterial({ color: 0xffffff })); ring.castShadow = false;
      let px = 0, py = 0, d = 14; const v = new T.Vector3(), y = s => clamp(s * .42 - .55, -1.75, 2.3); redraw(st); st.start(a => { d = Math.max(15, 10.4 / (.425 * a)); }, (t, dt, q) => { tick(st.calm); const c = cur(), m = c.w, k = st.calm ? 1 : Math.min(1, dt * 5); balls.forEach((b, i) => { v.set(clamp(m.a[i] * S, -3.9, 3.9), y(m.s[i]), clamp(-m.b[i] * S, -2.6, 2.6)); b.position.lerp(v, k); const h = b.position.y + 2; b.stem.scale.y = h; b.stem.position.set(b.position.x, -2 + h / 2, b.position.z); b.scale.setScalar(lerp(b.scale.x, i === c.k ? 1.6 : 1, k)); }); sheet.position.y += (y(m.line) - sheet.position.y) * k; ring.position.copy(balls[c.k].position); ring.lookAt(st.cam.position); px = lerp(px, q.x, .05); py = lerp(py, q.y, .05); const yaw = -.42 + px * .25 + (st.calm ? 0 : Math.sin(t * .2) * .12); st.cam.position.set(Math.sin(yaw) * d, 4.2 - py, Math.cos(yaw) * d); st.cam.lookAt(0, -.75, 0); label([new T.Vector3(.6, -2.35, 3.3), new T.Vector3(-4.9, -2.2, .2), new T.Vector3(-2.9, sheet.position.y + .4, -2.8)]); }); },
  };
  function threads(w, max) { const g = new T.BufferGeometry(), p = new Float32Array(max * 6); g.setAttribute('position', new T.BufferAttribute(p, 3)); const m = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0xb9c9d2, transparent: true, opacity: .55 })); m.frustumCulled = false; w.add(m); return (path, a, b) => { let n = 0; for (const [i, j] of path) { if (n >= max) break; p.set([...a(i), ...b(j)], n++ * 6); } g.setDrawRange(0, n * 2); g.attributes.position.needsUpdate = true; }; }
}
