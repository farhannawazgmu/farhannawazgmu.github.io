// A small wireless link that really runs in the browser: text, bits, error protection, 16-QAM, OFDM, fading, receiver noise, repair, text.
export const IDLE = 'Hello Farhan, let us talk about 6G', LV = [-3, -1, 3, 1];
const PER = 1.7;                                        // seconds for each letter
const clean = s => [...s].map(c => c === '\n' ? ' ' : c >= ' ' && c <= '~' ? c : '?').join('').slice(0, 60);
const nib = v => [v >> 3 & 1, v >> 2 & 1, v >> 1 & 1, v & 1];
// extended Hamming (8,4): 4 data bits, then 4 check bits. It can repair one wrong bit in each group of 8.
const encode = ([a, b, c, d]) => [a, b, c, d, a ^ b ^ d, a ^ c ^ d, b ^ c ^ d, a ^ b ^ c];
const WHERE = { 6: 0, 5: 1, 3: 2, 7: 3, 4: 4, 2: 5, 1: 6 };
function decode(r) {
  const o = [...r], s = (r[0] ^ r[1] ^ r[3] ^ r[4]) << 2 | (r[0] ^ r[2] ^ r[3] ^ r[5]) << 1 | (r[1] ^ r[2] ^ r[3] ^ r[6]), odd = r.reduce((x, y) => x ^ y);
  if (odd) o[s ? WHERE[s] : 7] ^= 1; return o;
}
const nearest = v => { let k = 0; for (let i = 1; i < 4; i++) if (Math.abs(v - LV[i]) < Math.abs(v - LV[k])) k = i; return k; };
let spare = null;
const gauss = () => { if (spare !== null) { const v = spare; spare = null; return v; } const r = Math.sqrt(-2 * Math.log(1 - Math.random())), a = 2 * Math.PI * Math.random(); spare = r * Math.sin(a); return r * Math.cos(a); };

// The channel: the signal comes on six paths with different delays, and each path turns slowly. The mean power is 1.
// f is the subcarrier and t is the time. fading = 0 gives only the direct path, fading = 1 gives Rayleigh fading.
const PATHS = [[.28, 0, .05], [.22, .011, -.08], [.18, .024, .11], [.14, .04, -.13], [.1, .058, .09], [.08, .08, -.06]].map(p => [Math.sqrt(p[0]), p[1], p[2], Math.random() * 2 * Math.PI]);
const scatter = (f, t) => { let x = 0, y = 0; for (const [a, d, v, o] of PATHS) { const w = 2 * Math.PI * (v * t - d * f) + o; x += a * Math.cos(w); y += a * Math.sin(w); } return [x, y]; };
const mix = ([x, y], s) => [Math.sqrt(1 - s) + Math.sqrt(s) * x, Math.sqrt(s) * y];
export const gain = (f, t) => Math.hypot(...mix(scatter(f, t), link.fading));
export const CH = 14;                                   // letters that are sent at the same time
export const leadOf = at => (CH - Math.min(CH, link.text.length - at)) * 2;

export const link = { text: '', idle: true, fading: .15, noise: .4, cur: 0, since: 0, time: 0, letters: [], stats: {}, version: 0 };
// the sender: letter, 8 bits, 16 protected bits, 4 symbols
function send(ch) {
  const v = ch.charCodeAt(0), bits = [...nib(v >> 4), ...nib(v & 15)], coded = [encode(bits.slice(0, 4)), encode(bits.slice(4))], all = coded.flat(), sent = [];
  for (let k = 0; k < 16; k += 4) sent.push([LV[all[k] * 2 + all[k + 1]], LV[all[k + 2] * 2 + all[k + 3]]]);
  return { ch, bits, coded, sent };
}
// the air and the receiver: y = h x + noise, then the receiver divides by h and takes the closest point
function receive(i, fresh) {
  const L = link, l = L.letters[i], at = Math.floor(i / CH) * CH, sigma = Math.sqrt(10 / Math.pow(10, (24 - 15 * L.noise) / 10) / 2), got = [], back = [];
  if (fresh || !l.air) { l.air = l.sent.map((s, k) => scatter((i - at) * 4 + k + leadOf(at), L.time)); l.hiss = l.sent.map(() => [gauss(), gauss()]); }
  l.h = l.air.map(a => mix(a, L.fading));
  l.sent.forEach(([I, Q], k) => { const [a, b] = l.h[k], yr = a * I - b * Q + sigma * l.hiss[k][0], yi = a * Q + b * I + sigma * l.hiss[k][1], n = Math.max(1e-9, a * a + b * b), x = (yr * a + yi * b) / n, y = (yi * a - yr * b) / n, p = nearest(x), q = nearest(y);
    got.push([x, y, LV[p] !== I || LV[q] !== Q]); back.push(p >> 1, p & 1, q >> 1, q & 1); });
  l.got = got; l.heard = [back.slice(0, 8), back.slice(8)]; l.final = l.heard.map(decode);
  const v = parseInt([...l.final[0].slice(0, 4), ...l.final[1].slice(0, 4)].join(''), 2); l.ok = v === l.ch.charCodeAt(0); l.out = v >= 32 && v <= 126 ? String.fromCharCode(v) : '\u25a1';
}
function count() {
  let bad = 0, fixed = 0, wrong = 0; for (const l of link.letters) { if (!l.ok) wrong++; l.heard.forEach((h, g) => { const e = h.filter((b, j) => b !== l.coded[g][j]).length; bad += e; if (e && l.final[g].every((b, j) => b === l.coded[g][j])) fixed += e; }); }
  link.stats = { bits: link.letters.length * 16, bad, fixed, wrong }; link.version++; document.dispatchEvent(new Event('link'));
}
export function run(fresh) { if (fresh) link.letters = [...link.text].map(send); link.letters.forEach((l, i) => receive(i, fresh)); count(); }
export function say(text) { const L = link, s = clean(text.trim() ? text : IDLE); L.idle = !text.trim(); if (s === L.text) return; const typed = s.length > L.text.length && s.startsWith(L.text); L.text = s; L.cur = L.idle ? 0 : typed || s.length < L.cur + 1 ? s.length - 1 : L.cur; L.since = L.idle ? 0 : -1.5; run(true); }
let last = 0;
// the message is sent again and again, so each letter is received with the channel of that moment
export function tick(now = performance.now()) { const L = link, dt = Math.min(.1, (now - last) / 1000); last = now; L.since += dt; L.time += dt; if (L.since > PER) { L.since = 0; do { L.cur = (L.cur + 1) % L.text.length; receive(L.cur, true); } while (L.text[L.cur] === ' '); count(); } }
say('');

// the controls on the page
const box = document.getElementById('words');
if (box) {
  const echo = document.querySelector('.echo'), result = document.querySelector('.result'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const show = () => { echo.replaceChildren(...[...link.text].map((c, i) => { const e = document.createElement(i === link.cur ? 'b' : 'span'); e.textContent = c; return e; })); };
  const report = () => { const s = link.stats; result.textContent = s.bad ? `${s.bad === 1 ? '1 bit' : s.bad + ' bits'} out of ${s.bits} arrived wrong. The receiver repaired ${s.bad === 1 ? (s.fixed ? 'it' : 'none') : s.fixed === s.bad ? 'all of them' : s.fixed + ' of them'}. ${s.wrong ? (s.wrong === 1 ? 'One letter is' : s.wrong + ' letters are') + ' wrong.' : 'Every letter is correct.'}` : `All ${s.bits} bits arrived correctly.`; };
  document.addEventListener('link', () => { show(); report(); }); show(); report();
  box.addEventListener('input', () => say(box.value)); for (const n of ['fading', 'noise']) { const e = document.getElementById(n); link[n] = e.value / 100; e.addEventListener('input', () => { link[n] = e.value / 100; run(false); }); } run(false);
  if (calm) link.since = .9; else { const go = now => { tick(now); requestAnimationFrame(go); }; requestAnimationFrame(go); }
}
