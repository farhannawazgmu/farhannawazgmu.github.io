// 3D scenes for the site. Each scene draws only while it is on screen.
import * as T from './three.module.min.js';
import { RoomEnvironment } from './RoomEnvironment.js';
import { RoundedBoxGeometry } from './RoundedBoxGeometry.js';
import surfaces from './surfaces.js';
import flight from './flight.js';
import { link, gain, CH, leadOf } from './link.js';
import chain from './chain.js';
import detect from './detect.js';
import forecast from './forecast.js';

const ORANGE = 0xff4f14, INK = 0x15181a, WHITE = 0xf6f6f3;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const V = (x, y, z) => new T.Vector3(x, y, z);
const NX = 128, NZ = 72, unpack = s => Float32Array.from(atob(s), c => c.charCodeAt(0) / 255);

/* ---------- shared stage ---------- */
// One WebGL renderer draws every scene, and each stage gets a copy on its own 2D canvas.
// Browsers limit the number of WebGL contexts, so ten separate ones would fail on phones.
let gl = null, light = null, big = [0, 0];
function shared() {
  if (gl) return gl;
  gl = new T.WebGLRenderer({ antialias: true, alpha: true });
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
  gl.toneMapping = T.LinearToneMapping; gl.toneMappingExposure = 1; gl.setPixelRatio(1); gl.setScissorTest(true);
  light = new T.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;
  return gl;
}
function stage(el, { fov = 28, shadow = 9 } = {}) {
  const r = shared(), cv = document.createElement('canvas'), ctx = cv.getContext('2d'); cv.setAttribute('aria-hidden', 'true'); el.prepend(cv);
  const s = new T.Scene(), cam = new T.PerspectiveCamera(fov, 1, 0.1, 200); s.environment = light;
  const sun = new T.DirectionalLight(0xffffff, 1.75); sun.position.set(-6, 12, 7); sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536); sun.shadow.radius = 6; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -shadow, right: shadow, top: shadow, bottom: -shadow, far: 40 });
  s.add(sun, sun.target);
  const p = { x: 0, y: 0 };
  addEventListener('pointermove', e => { p.x = e.clientX / innerWidth * 2 - 1; p.y = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  let fit = () => {}, draw = () => {}, on = false, last = 0, t = 0, raf = 0, W = 0, H = 0;
  const size = () => { const w = el.clientWidth, h = el.clientHeight, k = Math.min(devicePixelRatio, 1.75); if (!w || !h) return; W = cv.width = Math.round(w * k); H = cv.height = Math.round(h * k); cam.aspect = w / h; fit(w / h, w, h); cam.updateProjectionMatrix(); if (!on || calm) frame(0); };
  const frame = dt => { if (!W) return; t += dt; draw(t, dt, p);
    if (W > big[0] || H > big[1]) { big = [Math.max(W, big[0]), Math.max(H, big[1])]; r.setSize(big[0], big[1], false); }
    r.setViewport(0, 0, W, H); r.setScissor(0, 0, W, H); r.render(s, cam);
    ctx.clearRect(0, 0, W, H); ctx.drawImage(r.domElement, 0, big[1] - H, W, H, 0, 0, W, H); };
  const loop = now => { if (!on) return; const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; frame(dt); raf = requestAnimationFrame(loop); };
  return { el, s, cam, cv, sun, calm,
    start(f, d) { fit = f; draw = d; size();
      const ro = new ResizeObserver(size); ro.observe(el);
      const io = new IntersectionObserver(([e]) => { on = e.isIntersecting && !calm; cancelAnimationFrame(raf); if (on) { last = performance.now(); raf = requestAnimationFrame(loop); } }, { rootMargin: '40px' }); io.observe(el);
      el.classList.add('live'); },
    once() { frame(0); } };
}
const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .5, envMapIntensity: .75, ...o });
const gloss = (color, o = {}) => new T.MeshPhysicalMaterial({ color, roughness: .34, clearcoat: .7, clearcoatRoughness: .22, envMapIntensity: .8, ...o });
const add = (g, geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
function floor(st, size, opacity = .2, y = 0) { const m = new T.Mesh(new T.PlaneGeometry(size, size), new T.ShadowMaterial({ opacity })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; st.s.add(m); return m; }

/* ---------- models ---------- */
// a smooth pebble: superellipsoid with separate side and height roundness
function pebble(a, b, c, e1 = .55, e2 = .7) {
  const g = new T.SphereGeometry(1, 64, 40), p = g.attributes.position, f = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
  for (let i = 0; i < p.count; i++) { const y = clamp(p.getY(i), -1, 1), k = Math.sqrt(1 - y * y) || 1e-6, x = p.getX(i) / k, z = p.getZ(i) / k; p.setXYZ(i, a * f(k, e1) * f(x, e2), b * f(y, e1), c * f(k, e1) * f(z, e2)); }
  g.computeVertexNormals(); return g;
}
function blade(len) {
  const g = new T.BoxGeometry(len, .012, 1, 26, 1, 5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = clamp(p.getX(i) / len + .5, 0, 1), w = .035 + .105 * Math.sin(Math.PI * Math.pow(u, .62)) * (1 - .35 * u), z = p.getZ(i) * w, tw = lerp(.5, .1, u);
    p.setXYZ(i, u * len, p.getY(i) + z * Math.sin(tw) + .02 * u * u, z * Math.cos(tw) - .05 * u * u); }
  g.computeVertexNormals(); return g;
}
function drone() {
  const g = new T.Group(), white = gloss(WHITE), dark = gloss(INK, { roughness: .42 }), org = gloss(ORANGE), body = new T.Group(); g.add(body);
  add(body, pebble(.42, .2, .74), white, 0, .05, 0);
  add(body, pebble(.36, .16, .66), dark, 0, -.07, .02);
  add(body, pebble(.2, .06, .3, .6, .5), org, 0, .225, -.16);
  add(body, new RoundedBoxGeometry(.05, .012, .22, 3, .006), std(0xffffff), 0, .287, -.16);
  add(body, pebble(.27, .085, .12, .7, .7), dark, 0, .06, .665);                                // visor
  for (const x of [-.11, .11]) { const e = add(body, new T.CylinderGeometry(.036, .036, .03, 24), gloss(0x2a3034, { roughness: .1 }), x, .06, .775); e.rotation.x = Math.PI / 2; }
  const gim = new T.Group(); gim.position.set(0, -.27, .42); body.add(gim);
  add(gim, new RoundedBoxGeometry(.3, .05, .1, 4, .02), dark, 0, .09, 0);
  for (const x of [-.14, .14]) add(gim, new RoundedBoxGeometry(.03, .17, .08, 4, .014), dark, x, .01, 0);
  add(gim, new T.SphereGeometry(.115, 36, 24), white, 0, -.03, 0);
  const lens = add(gim, new T.CylinderGeometry(.066, .075, .08, 32), dark, 0, -.03, .1); lens.rotation.x = Math.PI / 2;
  const glass = add(gim, new T.SphereGeometry(.05, 24, 16), gloss(0x31404a, { roughness: .04, metalness: .5 }), 0, -.03, .125); glass.scale.z = .4;
  const rot = [], len = .66;
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const a = V(sx * .26, .03, sz * .4), b = V(sx * 1.02, .13, sz * .92), d = b.clone().sub(a);
    const arm = add(g, new T.CylinderGeometry(.048, .085, d.length(), 28), white); arm.position.copy(a).addScaledVector(d, .5); arm.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().normalize()); 
    const m = new T.Group(); m.position.copy(b); g.add(m);
    add(m, new T.CylinderGeometry(.115, .1, .16, 40), dark, 0, .02, 0); add(m, new T.CylinderGeometry(.118, .118, .022, 40), org, 0, .062, 0); add(m, new T.CylinderGeometry(.09, .112, .035, 40), white, 0, .118, 0);
    const leg = add(m, new T.CylinderGeometry(.03, .016, .34, 16), dark, 0, -.2, 0); leg.rotation.z = -sx * .12;
    const led = add(m, new T.SphereGeometry(.028, 16, 12), new T.MeshBasicMaterial({ color: sz > 0 ? ORANGE : 0xffffff }), sx * .09, -.03, sz * .07); led.castShadow = false;
    const pr = new T.Group(); pr.position.y = .155; m.add(pr); const bm = std(0x23282b, { roughness: .45, side: T.DoubleSide });
    for (const k of [0, 1]) { const q = add(pr, blade(len), bm); q.rotation.y = k * Math.PI; }
    add(pr, new T.CylinderGeometry(.035, .045, .05, 24), org);
    const disc = new T.Mesh(new T.RingGeometry(.1, len, 64), new T.MeshBasicMaterial({ color: INK, transparent: true, opacity: .07, side: T.DoubleSide, depthWrite: false })); disc.rotation.x = -Math.PI / 2; m.add(disc); disc.position.y = .16;
    pr.dir = sx * sz; pr.rotation.y = Math.random() * 6; rot.push(pr);
  }
  g.spin = dt => rot.forEach(p => p.rotation.y += p.dir * dt * 26);
  return g;
}
function station() {
  const g = new T.Group(), white = gloss(WHITE), dark = std(INK), org = gloss(ORANGE);
  add(g, new T.CylinderGeometry(.62, .68, .12, 64), white, 0, .06, 0); add(g, new T.CylinderGeometry(.24, .3, .2, 48), dark, 0, .2, 0);
  add(g, new T.CylinderGeometry(.07, .125, 3.5, 40), white, 0, 1.95, 0);
  for (const y of [1.25, 2.3]) add(g, new T.CylinderGeometry(.122 - y * .01, .125 - y * .01, .1, 40), org, 0, y, 0);
  add(g, new RoundedBoxGeometry(.34, .5, .24, 5, .04), white, 0, .72, .2); add(g, new RoundedBoxGeometry(.22, .03, .02, 2, .006), org, 0, .86, .325);
  add(g, new T.TorusGeometry(.3, .02, 12, 60), dark, 0, 3.55, 0).rotation.x = Math.PI / 2; add(g, new T.TorusGeometry(.3, .02, 12, 60), dark, 0, 2.95, 0).rotation.x = Math.PI / 2;
  for (let i = 0; i < 3; i++) { const a = new T.Group(); a.rotation.y = i * Math.PI * 2 / 3; g.add(a);
    add(a, new RoundedBoxGeometry(.32, 1.15, .11, 6, .045), white, 0, 3.25, .42); add(a, new RoundedBoxGeometry(.2, .5, .1, 4, .02), dark, 0, 3.2, .33);
    add(a, new RoundedBoxGeometry(.2, .018, .012, 2, .005), org, 0, 2.86, .48); }
  add(g, new T.CylinderGeometry(.012, .02, .6, 12), dark, 0, 3.98, 0); add(g, new T.SphereGeometry(.045, 20, 14), org, 0, 4.3, 0);
  return g;
}

/* ---------- shared helpers for the idea scenes ---------- */
// keeps HTML labels on top of points in the scene
function labels(el, st) {
  const tags = [...el.querySelectorAll('.tag')], q = V(0, 0, 0);
  return at => { st.cam.updateMatrixWorld(); tags.forEach((e, i) => { q.copy(at[i]).project(st.cam); const w = e.offsetWidth / 2 + 6;
    e.style.transform = `translate(-50%,-50%) translate(${clamp((q.x * .5 + .5) * el.clientWidth, w, el.clientWidth - w)}px,${(-q.y * .5 + .5) * el.clientHeight}px)`; }); };
}
// arcs that travel from one point to another; colour shows signal or echo
function beam(world, color, n = 5, size = 1) {
  const mtx = new T.Matrix4(), X = V(0, 0, 0), Y = V(0, 0, 0), Z = V(0, 0, 0), arcs = [...Array(n)].map((_, i) => { const m = new T.Mesh(new T.TorusGeometry(1, .02, 8, 48, 1.15), new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false })); m.k = i / n; world.add(m); return m; });
  return (from, to, t, side = 0, gain = null) => { X.copy(to).sub(from); const L = X.length(); X.normalize(); Z.crossVectors(X, V(0, 1, 0)).normalize(); Y.crossVectors(Z, X); mtx.makeBasis(X, Y, Z);
    for (const m of arcs) { const k = (m.k + t * .2) % 1, R = (.3 + k * .55) * size; m.quaternion.setFromRotationMatrix(mtx); m.rotateZ(-.575); m.scale.set(R, R, 1); m.position.copy(from).addScaledVector(X, k * L - R).addScaledVector(Z, side); m.material.opacity = Math.sin(Math.PI * k) * .9 * (gain ? gain(k) : 1); } };
}
const quiet = m => { m.castShadow = false; return m; };
function profile(points, depth, bevel) { const h = new T.Shape(); h.moveTo(...points[0]); for (const q of points.slice(1)) q.length === 2 ? h.lineTo(...q) : h.quadraticCurveTo(...q); const g = new T.ExtrudeGeometry(h, { depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 6, curveSegments: 16 }); g.translate(0, 0, -(depth - bevel * 2) / 2); return g; }
function car() {
  const g = new T.Group(), white = gloss(WHITE), glass = gloss(0x1b2125, { roughness: .12 }), dark = std(0x23282b);
  add(g, profile([[-1.2, .3], [-1.24, .58], [-1.2, .7, -1.05, .72], [-.6, .74], [.52, .74], [1.02, .68], [1.22, .62, 1.24, .46], [1.22, .3]], 1.04, .07), white);
  add(g, profile([[-.92, .74], [-.62, 1.08], [-.5, 1.16, -.3, 1.17], [.06, 1.17], [.2, 1.16, .3, 1.08], [.68, .74]], .86, .07), glass);
  add(g, profile([[-.56, 1.17], [-.44, 1.235, -.28, 1.24], [.04, 1.24], [.16, 1.235, .24, 1.17]], .8, .03), white);
  add(g, new RoundedBoxGeometry(.05, .4, .9, 3, .02), white, -.16, .98, 0);
  add(g, new RoundedBoxGeometry(2.36, .12, 1.0, 4, .04), dark, 0, .27, 0);
  for (const x of [-.76, .76]) for (const z of [-.5, .5]) { const w = add(g, new T.CylinderGeometry(.235, .235, .16, 40), std(INK), x, .235, z); w.rotation.x = Math.PI / 2; const h = add(g, new T.CylinderGeometry(.13, .13, .17, 28), std(0xd9dbd8), x, .235, z); h.rotation.x = Math.PI / 2; }
  for (const z of [-.36, .36]) { quiet(add(g, new RoundedBoxGeometry(.08, .08, .24, 3, .02), new T.MeshBasicMaterial({ color: 0xffffff }), 1.25, .56, z)); quiet(add(g, new RoundedBoxGeometry(.08, .08, .24, 3, .02), gloss(ORANGE), -1.26, .58, z)); }
  return g;
}
function phoneModel() {
  const dark = gloss(INK), g = new T.Group(); add(g, new RoundedBoxGeometry(.86, 1.62, .11, 8, .05), dark); quiet(add(g, new RoundedBoxGeometry(.76, 1.46, .02, 5, .01), new T.MeshBasicMaterial({ color: 0xfafaf8 }), 0, 0, .055));
  [.42, .2, -.02, -.24].forEach((y, i) => quiet(add(g, new RoundedBoxGeometry(i % 2 ? .4 : .56, .09, .01, 3, .004), new T.MeshBasicMaterial({ color: INK }), i % 2 ? -.08 : 0, y, .07))); return g;
}
function radio(mat) { const g = new T.Group(); add(g, new T.CylinderGeometry(.17, .2, .09, 28), std(INK), 0, .045, 0); add(g, new T.CylinderGeometry(.026, .026, .42, 12), mat, 0, .28, 0); add(g, new T.SphereGeometry(.12, 26, 18), mat, 0, .54, 0); return g; }

/* ---------- 1. opening scene: a base station and a network of small radios ---------- */
function network(el) {
  const st = stage(el, { fov: 25, shadow: 11 }), world = new T.Group(), b = station(); st.s.add(world); world.add(b); floor(st, 90, .17); b.scale.setScalar(1.22);
  const off = new T.Color(0xffffff), hot = new T.Color(ORANGE), nodes = []; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 900 && nodes.length < 40; k++) { const a = rnd() * Math.PI * 2, r = 1.4 + Math.sqrt(rnd()) * 2.9, x = Math.cos(a) * r, z = Math.sin(a) * r; if (nodes.some(n => Math.hypot(n.x - x, n.z - z) < .86)) continue; const mat = gloss(0xffffff), g = radio(mat); g.position.set(x, 0, z); world.add(g); nodes.push({ g, mat, x, z, r: Math.hypot(x, z), j: rnd() * .35 }); }
  const rings = [0, 1, 2].map(i => { const m = new T.Mesh(new T.RingGeometry(.985, 1, 160), new T.MeshBasicMaterial({ color: ORANGE, transparent: true, side: T.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .012; m.k = i / 3; world.add(m); return m; });
  // each radio hears the message from the closest radio that is nearer to the station
  const lp = new Float32Array(nodes.length * 6), lg = new T.BufferGeometry(), lc = new Float32Array(nodes.length * 8);
  nodes.forEach((n, i) => { let best = null, bd = 9e9; for (const m of nodes) if (m.r < n.r - .3) { const d = Math.hypot(m.x - n.x, m.z - n.z); if (d < bd) { bd = d; best = m; } } const f = best && bd < n.r ? [best.x, .54, best.z] : [0, 3.4, 0]; lp.set([...f, n.x, .54, n.z], i * 6); });
  lg.setAttribute('position', new T.BufferAttribute(lp, 3)); lg.setAttribute('color', new T.BufferAttribute(lc, 4)); world.add(new T.LineSegments(lg, new T.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })));
  let dist = 20, px = 0, py = 0;
  // the whole field always fits inside its own half of the page
  st.start(a => { dist = Math.max(17.5, 22.6 / a); }, (t, dt, p) => {
    px = lerp(px, p.x, .05); py = lerp(py, p.y, .05); const T0 = 3.9, tt = st.calm ? 2.1 : t; world.rotation.y = st.calm ? .2 : .2 + Math.sin(t * .12) * .12;
    rings.forEach(m => { const k = (tt / T0 + m.k) % 1, r = .6 + k * 4; m.scale.set(r, r, 1); m.material.opacity = (1 - k) * .75; });
    nodes.forEach((n, i) => { const age = ((tt / T0 * 3 - (n.r - .6) / 4 * 3 - n.j * .3) % 1 + 1) % 1, v = Math.max(0, 1 - age * 2.4); n.mat.color.lerpColors(off, hot, Math.min(1, v * 1.6)); n.g.position.y = Math.sin(Math.min(1, v) * Math.PI) * .16;
      for (const e of [0, 4]) lc.set([hot.r, hot.g, hot.b, v * (e ? .95 : .4)], i * 8 + e); }); lg.attributes.color.needsUpdate = true;
    st.cam.position.set(px * .6, dist * .4 - py * .4, dist * .92); st.cam.lookAt(0, 1.75, 0);
  });
}

/* ---------- topic 1: a radar hears the blades of a drone ---------- */
function radar(el) {
  const st = stage(el, { fov: 24, shadow: 7 }), w = new T.Group(), white = gloss(WHITE, { side: T.DoubleSide }), dark = gloss(INK), org = gloss(ORANGE), d = drone(), out = beam(w, INK, 5, 1), back = beam(w, ORANGE, 5, 1), label = labels(el, st); st.s.add(w); floor(st, 60, .18);
  const base = new T.Group(); base.position.set(-2.95, 0, 0); w.add(base); add(base, new T.CylinderGeometry(.62, .7, .14, 56), white, 0, .07, 0); add(base, new T.CylinderGeometry(.17, .26, 1.15, 40), white, 0, .7, 0); add(base, new T.CylinderGeometry(.2, .2, .1, 40), org, 0, 1.05, 0);
  const head = new T.Group(); head.position.set(0, 1.5, 0); base.add(head); add(head, new RoundedBoxGeometry(.4, .42, .42, 6, .08), dark, -.12, 0, 0);
  const curve = [...Array(24)].map((_, i) => new T.Vector2(i / 23 * .98, Math.pow(i / 23, 2) * .36)); const dish = add(head, new T.LatheGeometry(curve, 72), white, .1, 0, 0); dish.rotation.z = -Math.PI / 2;
  const rim = add(head, new T.TorusGeometry(.98, .025, 12, 90), dark, .46, 0, 0); rim.rotation.y = Math.PI / 2;
  for (const a of [0, 2.1, 4.2]) { const f = V(.44, Math.cos(a) * .8, Math.sin(a) * .8), q = V(.98, 0, 0), v = q.clone().sub(f), m = add(head, new T.CylinderGeometry(.014, .014, v.length(), 10), dark); m.position.copy(f).addScaledVector(v, .5); m.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize()); } add(head, new T.SphereGeometry(.075, 24, 16), org, .98, 0, 0);
  d.scale.setScalar(.98); w.add(d);
  // the echo pattern: energy over time of the simulated four-rotor drone from the project
  const N = 34, map = unpack(surfaces.quad), energy = [...Array(NX)].map((_, i) => { let a = 0; for (let j = 0; j < NZ; j++) a += map[j * NX + i]; return a; }), lo = Math.min(...energy), hi = Math.max(...energy);
  add(w, new RoundedBoxGeometry(5.1, .1, .62, 5, .04), dark, .75, .05, 1.75); const off = new T.Color(0xf3f3ef), hot = new T.Color(ORANGE);
  const bars = [...Array(N)].map((_, i) => { const m = add(w, new RoundedBoxGeometry(.105, 1, .34, 3, .02), std(0xffffff), -1.62 + i * .1435, .1, 1.75); return m; });
  const A = V(-1.9, 1.75, 0), B = V(0, 0, 0); let dist = 14;
  st.start(a => { dist = 13.2 * Math.max(1, 1.45 / a); }, (t, dt, p) => { const tt = st.calm ? 1.2 : t; d.position.set(2.05 + Math.sin(tt * .6) * .18, 2.35 + Math.sin(tt * 1.2) * .08, 0); d.rotation.set(.16, -.75 + Math.sin(tt * .4) * .12, .03); d.spin(dt);
    head.rotation.z = .16; head.rotation.y = Math.sin(tt * .4) * .05; B.copy(d.position).add(V(-1.05, 0, 0)); const up = V(0, .34, 0); out(A.clone().add(up), B.clone().add(up), tt, 0); back(B.clone().sub(up), A.clone().sub(up), tt + .5, 0);
    bars.forEach((m, i) => { const x = ((i * 1.6 - tt * 9) % NX + NX) % NX, k = Math.floor(x), v = lerp(energy[k], energy[(k + 1) % NX], x - k), e = clamp((v - lo) / (hi - lo), 0, 1), h = .06 + e * .95; m.scale.y = h; m.position.y = .1 + h / 2; m.material.color.lerpColors(off, hot, clamp(e * 1.35 - .15, 0, 1)); });
    st.cam.position.set(.2 + p.x * .5, 4.1, dist); st.cam.lookAt(0, 1.45, 0); label([V(-2.95, -.05, 1.15), V(d.position.x + .1, 3.35, 0), V(.75, -.05, 2.5)]); });
}

/* ---------- topic 3: one signal carries data to a phone and finds a car ---------- */
function sense(el) {
  const st = stage(el, { fov: 24, shadow: 7.5 }), w = new T.Group(), b = station(), c = car(), ph = phoneModel(), out = beam(w, INK, 4, 1), back = beam(w, ORANGE, 4, 1), data = beam(w, INK, 4, .9), label = labels(el, st); st.s.add(w); w.add(b, c, ph); floor(st, 60, .18);
  b.position.set(-1.35, 0, -.7); b.scale.setScalar(.92); ph.position.set(-3.75, .86, .55); ph.rotation.set(-.12, .5, 0);
  const road = quiet(add(w, new RoundedBoxGeometry(5.4, .05, 1.9, 4, .02), std(0xd4d6d2), 2.35, .0, .75)); road.receiveShadow = true; for (let i = -2; i < 3; i++) quiet(add(w, new T.BoxGeometry(.5, .01, .05), std(0xffffff), 2.35 + i * 1.05, .03, 1.5));
  const A = V(-.95, 2.95, -.4), A2 = V(-1.7, 2.9, -.35), P = V(-3.55, 1.5, .6), B = V(0, 0, 0), up = V(0, .3, 0); let dist = 14;
  st.start(a => { dist = 13.4 * Math.max(1, 1.62 / a); }, (t, dt, p) => { const tt = st.calm ? 1.2 : t, x = 2.2 + Math.sin(tt * .45) * .6; c.position.set(x, .02, .75); B.set(x - .55, 1.25, .75);
    out(A.clone().add(up), B.clone().add(up), tt); back(B.clone().sub(up), A.clone().sub(up), tt + .5); data(A2, P, tt); st.cam.position.set(.4 + p.x * .5, 4.3, dist); st.cam.lookAt(-.1, 1.5, 0); label([V(-1.35, -.05, .75), V(-3.75, -.05, 1.0), V(x, -.05, 2.15), V((A2.x + P.x) / 2 - .35, 3.0, 0), V((A.x + B.x) / 2 + .75, 3.0, 0)]); });
}

/* ---------- topic 4: a signal takes many paths, and the receiver learns the channel ---------- */
function estimate(el) {
  const st = stage(el, { fov: 24, shadow: 7.5 }), w = new T.Group(), b = station(), ph = phoneModel(), label = labels(el, st), dark = gloss(INK); st.s.add(w); w.add(b, ph); floor(st, 60, .18);
  b.position.set(-3.6, 0, .2); b.scale.setScalar(.72); ph.position.set(1.25, .86, .5); ph.rotation.set(-.12, -.45, 0);
  const tower = (x, z, sx, h) => { const g = new T.Group(); g.position.set(x, 0, z); w.add(g); add(g, new RoundedBoxGeometry(sx, h, .8, 5, .05), gloss(0xe9eae6), 0, h / 2, 0); for (let r = 0; r < Math.floor(h / .42) - 1; r++) for (let q = 0; q < 3; q++) quiet(add(g, new RoundedBoxGeometry(sx * .19, .2, .02, 2, .006), std(0xaebec7), (q - 1) * sx * .28, .42 + r * .42, .405)); };
  tower(-1.75, -2.1, 1.25, 2.5); tower(-.1, -2.3, 1.15, 3.3);
  const S = V(-3.3, 2.35, .4), R = V(1.15, 1.35, .6), routes = [[S, R], [S, V(-1.6, 1.9, -1.66), R], [S, V(-.1, 2.6, -1.86), R], [S, V(-1.0, .04, 1.35), R]].map((pts, i) => { const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + pts[k].distanceTo(pts[k - 1])); const m = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: i ? 0x8d979c : ORANGE })); w.add(m);
    const dots = [0, 1, 2].map(k => { const q = add(w, new T.SphereGeometry(i ? .085 : .11, 22, 14), gloss(i ? INK : ORANGE)); q.k = k / 3; return q; }); return { pts, cum, L: cum[cum.length - 1], dots }; });
  // right side: pale posts are the real channel, orange posts are the estimate that closes in on it
  const real = [.55, .95, .7, 1.25, 1.5, 1.1, .62, .85], first = [1.15, .4, 1.3, .6, .7, .45, 1.2, .35]; add(w, new RoundedBoxGeometry(2.05, .1, 1.0, 5, .04), dark, 3.45, .05, .5);
  real.forEach((h, i) => { const m = add(w, new RoundedBoxGeometry(.17, h, .2, 3, .02), std(0xffffff), 2.62 + i * .237, .1 + h / 2, .27); m.castShadow = false; }); const est = real.map((_, i) => add(w, new RoundedBoxGeometry(.17, 1, .2, 3, .02), gloss(ORANGE), 2.62 + i * .237, .5, .7));
  let dist = 14; st.start(a => { dist = 14.6 * Math.max(1, 1.5 / a); }, (t, dt, p) => { const tt = st.calm ? 3.4 : t, cyc = tt % 7, k = cyc < .6 ? 0 : 1 - Math.exp(-(cyc - .6) * 1.1);
    for (const r of routes) for (const q of r.dots) { let s = ((q.k + tt * 1.5 / r.L) % 1) * r.L, i = 1; const f = s / r.L; while (i < r.cum.length - 1 && s > r.cum[i]) i++; q.position.lerpVectors(r.pts[i - 1], r.pts[i], (s - r.cum[i - 1]) / (r.cum[i] - r.cum[i - 1])); q.scale.setScalar(Math.max(.001, Math.min(1, f * 10, (1 - f) * 10) * (i > 1 ? .72 : 1))); }
    est.forEach((m, i) => { const h = lerp(first[i], real[i], k) + Math.sin(tt * 5 + i * 2) * .05 * (1 - k); m.scale.y = h; m.position.y = .1 + h / 2; });
    st.cam.position.set(.5 + p.x * .5, 4.7, dist); st.cam.lookAt(.3, 1.4, 0); label([V(-3.6, -.05, 1.15), V(1.25, -.05, 1.25), V(3.45, 2.2, .5)]); });
}

/* ---------- topic 5: a tag sends bits by reflecting, or not reflecting, a signal ---------- */
function scatter(el) {
  const st = stage(el, { fov: 24, shadow: 7.5 }), w = new T.Group(), b = station(), white = gloss(WHITE), dark = gloss(INK), label = labels(el, st), wave = beam(w, INK, 5, 1), echo = beam(w, ORANGE, 7, .85); st.s.add(w); w.add(b); floor(st, 60, .18); b.position.set(-3.5, 0, -.2); b.scale.setScalar(.8);
  const tag = new T.Group(); tag.position.set(.1, .95, .4); tag.rotation.set(-.2, -.1, 0); w.add(tag); add(tag, new RoundedBoxGeometry(1.35, .86, .06, 6, .028), white); const coil = std(ORANGE, { roughness: .4 }); [[.56, .33], [.46, .25], [.36, .17]].forEach(([x, y]) => { for (const q of [-1, 1]) { quiet(add(tag, new T.BoxGeometry(x * 2, .025, .014), coil, 0, y * q, .037)); quiet(add(tag, new T.BoxGeometry(.025, y * 2, .014), coil, x * q, 0, .037)); } }); quiet(add(tag, new RoundedBoxGeometry(.2, .16, .04, 3, .01), dark, 0, 0, .045)); add(w, new RoundedBoxGeometry(.9, .1, .5, 4, .04), dark, .1, .05, .4); add(w, new T.CylinderGeometry(.035, .035, .5, 16), dark, .1, .32, .36);
  const rd = new T.Group(); rd.position.set(3.2, 0, .3); w.add(rd); add(rd, new RoundedBoxGeometry(1.5, .72, .8, 7, .1), white, 0, .44, 0); add(rd, new T.CylinderGeometry(.03, .04, .8, 16), dark, -.5, 1.15, 0); add(rd, new T.SphereGeometry(.08, 22, 16), gloss(ORANGE), -.5, 1.58, 0);
  const bits = [1, 0, 1, 1, 0, 0, 1, 0], on = new T.Color(ORANGE), zero = new T.Color(0xcfd3d0), cells = [0, 1, 2, 3, 4].map(i => quiet(add(rd, new RoundedBoxGeometry(.19, .3, .05, 3, .02), new T.MeshBasicMaterial({ color: ORANGE }), -.5 + i * .25, .46, .405)));
  const A = V(-3.0, 2.7, .1), B = V(-.35, 1.15, .45), C = V(.75, 1.15, .45), D = V(2.65, 1.5, .3), step = 1.15, bit = u => bits[((Math.floor(u / step) % 8) + 8) % 8]; let dist = 14;
  st.start(a => { dist = 12.8 * Math.max(1, 1.62 / a); }, (t, dt, p) => { const tt = st.calm ? 8.3 : t + 8; wave(A, B, tt); echo(C, D, tt, 0, k => bit(tt - k * 5)); const now = bit(tt); coil.color.lerp(now ? on : zero, st.calm ? 1 : .2);
    const got = tt - 5; cells.forEach((m, i) => m.material.color.copy(bit(got - (4 - i) * step) ? on : zero)); st.cam.position.set(.3 + p.x * .5, 3.9, dist); st.cam.lookAt(0, 1.4, 0); label([V(-3.5, -.05, .9), V(.1, -.05, 1.0), V(3.2, -.05, 1.1), V(1.75, 2.35, .3)]); });
}

/* ---------- idea: energy and data in one signal, split at a relay ---------- */
function power(el) {
  const st = stage(el, { fov: 24, shadow: 7 }), w = new T.Group(), label = labels(el, st), white = gloss(WHITE), dark = gloss(INK); st.s.add(w); floor(st, 60, .18);
  const b = station(); b.scale.setScalar(.72); b.position.set(-3.3, 0, 0); w.add(b);
  const relay = new T.Group(); relay.position.set(.15, 0, 0); w.add(relay); add(relay, new RoundedBoxGeometry(1.5, .2, 1.1, 5, .08), dark, 0, .1, 0); add(relay, new RoundedBoxGeometry(1.26, .95, .8, 8, .13), white, 0, .68, 0);
  add(relay, new T.CylinderGeometry(.03, .04, .75, 16), dark, .42, 1.5, 0); add(relay, new T.SphereGeometry(.09, 24, 16), gloss(ORANGE), .42, 1.92, 0);
  const cell = quiet(add(relay, new RoundedBoxGeometry(.86, .42, .04, 5, .02), dark, 0, .7, .41)); quiet(add(relay, new RoundedBoxGeometry(.05, .18, .04, 3, .015), dark, .46, .7, .41));
  const bars = [0, 1, 2, 3].map(i => { const m = quiet(add(relay, new RoundedBoxGeometry(.165, .31, .03, 3, .012), new T.MeshBasicMaterial({ color: ORANGE }), -.297 + i * .198, .7, .435)); return m; });
  const phone = new T.Group(); phone.position.set(3.2, .82, 0); phone.rotation.set(-.14, -.42, 0); w.add(phone); add(phone, new RoundedBoxGeometry(.86, 1.62, .11, 8, .05), dark, 0, 0, 0); const screen = quiet(add(phone, new RoundedBoxGeometry(.76, 1.46, .02, 5, .01), new T.MeshBasicMaterial({ color: 0xfafaf8 }), 0, 0, .055));
  const lines2 = [.42, .2, -.02, -.24].map((y, i) => quiet(add(phone, new RoundedBoxGeometry(i % 2 ? .4 : .56, .09, .01, 3, .004), new T.MeshBasicMaterial({ color: INK }), i % 2 ? -.08 : 0, y, .07)));
  const N = 9, energy = [...Array(N)].map((_, i) => { const m = add(w, new T.SphereGeometry(.1, 24, 16), gloss(ORANGE)); m.k = i / N; return m; }), bit = () => add(w, new RoundedBoxGeometry(.17, .17, .17, 4, .035), dark), data = [...Array(N)].map((_, i) => { const m = bit(); m.k = (i + .5) / N; return m; }), sent = [...Array(5)].map((_, i) => { const m = bit(); m.k = i / 5; return m; });
  const path = (m, a, c, k, h) => { m.position.set(lerp(a.x, c.x, k), lerp(a.y, c.y, k) + Math.sin(k * Math.PI) * h, lerp(a.z, c.z, k)); const s = Math.min(1, k * 8, (1 - k) * 8); m.scale.setScalar(Math.max(.001, s)); m.rotation.set(k * 5, k * 4, 0); };
  const A = V(-3.0, 2.35, .2), R1 = V(-.3, 1.0, .3), R2 = V(.57, 1.92, 0), P = V(3.1, 1.3, .1); let dist = 14;
  st.start(a => { dist = 12 * Math.max(1, 1.6 / a); }, (t, dt, p) => { const tt = st.calm ? 1.6 : t, cyc = tt % 6 / 6, full = cyc < .55 ? cyc / .55 : 1 - (cyc - .55) / .45;
    for (const m of energy) path(m, A, R1, (m.k + tt * .24) % 1, .45); for (const m of data) path(m, A, R1, (m.k + tt * .24) % 1, .45);
    sent.forEach(m => path(m, R2, P, (m.k + tt * .28) % 1, .5)); bars.forEach((m, i) => { m.visible = full > (i + .4) / 4.4; });
    st.cam.position.set(.4 + p.x * .5, 4, dist); st.cam.lookAt(0, 1.3, 0); label([V(-3.3, -.05, .95), V(.15, -.05, 1.05), V(3.2, -.05, .75)]); });
}

/* ---------- 2. radar surface: simulated micro-Doppler as a solid block ---------- */
function surface(el) {
  const st = stage(el, { fov: 25, shadow: 7 }), W = 7.2, D = 4.3, H = 1.75, base = -.5, g = new T.Group(); st.s.add(g); floor(st, 40, .2, -.95);
  const maps = Object.fromEntries(['quad', 'hexa', 'quad3', 'bigquad'].map(k => [k, unpack(surfaces[k])])), cur = Float32Array.from(maps.quad); let goal = maps.quad, moving = 1;
  const geo = new T.PlaneGeometry(W, D, NX - 1, NZ - 1); geo.rotateX(-Math.PI / 2); const pos = geo.attributes.position, col = new Float32Array(NX * NZ * 3); geo.setAttribute('color', new T.BufferAttribute(col, 3));
  const top = new T.Mesh(geo, std(0xffffff, { vertexColors: true, roughness: .7, envMapIntensity: .5 })); top.castShadow = top.receiveShadow = true; g.add(top);
  const rim = []; for (let i = 0; i < NX; i++) rim.push(i); for (let j = 1; j < NZ; j++) rim.push(j * NX + NX - 1); for (let i = NX - 2; i >= 0; i--) rim.push((NZ - 1) * NX + i); for (let j = NZ - 2; j >= 0; j--) rim.push(j * NX);
  const sg = new T.BufferGeometry(), sp = new Float32Array(rim.length * 6), ix = []; for (let i = 0; i < rim.length - 1; i++) { const a = i * 2; ix.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); } sg.setIndex(ix); sg.setAttribute('position', new T.BufferAttribute(sp, 3));
  const side = new T.Mesh(sg, std(0xe9e9e5, { side: T.DoubleSide, flatShading: true })); side.castShadow = true; g.add(side);
  add(g, new RoundedBoxGeometry(W + .34, .26, D + .34, 5, .07), gloss(INK, { roughness: .4 }), 0, base - .13, 0);
  const lo = new T.Color(0xf3f3ef), mid = new T.Color(0xffb08c), hi = new T.Color(ORANGE), c = new T.Color();
  const build = () => { for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const n = j * NX + i, v = cur[n]; pos.setY(n, v * H); const e = clamp((v - .12) / .5, 0, 1); e < .5 ? c.lerpColors(lo, mid, e * 2) : c.lerpColors(mid, hi, e * 2 - 1); col[n * 3] = c.r; col[n * 3 + 1] = c.g; col[n * 3 + 2] = c.b; }
    pos.needsUpdate = geo.attributes.color.needsUpdate = true; geo.computeVertexNormals();
    rim.forEach((n, i) => { const x = pos.getX(n), z = pos.getZ(n); sp.set([x, pos.getY(n), z, x, base, z], i * 6); }); sg.attributes.position.needsUpdate = true; sg.computeVertexNormals(); };
  build();
  let yaw = -.55, drag = null, idle = 0; const cv = st.cv; cv.style.touchAction = 'pan-y'; cv.style.cursor = 'grab';
  cv.addEventListener('pointerdown', e => { drag = [e.clientX, yaw]; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; });
  cv.addEventListener('pointermove', e => { if (drag) { yaw = drag[1] + (e.clientX - drag[0]) * .008; idle = 0; if (st.calm) st.once(); } });
  for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { drag = null; cv.style.cursor = 'grab'; });
  const root = el.closest('[data-surface]'), bs = [...root.querySelectorAll('[data-type]')];
  bs.forEach(b => b.addEventListener('click', () => { bs.forEach(x => x.setAttribute('aria-pressed', x === b)); goal = maps[b.dataset.type]; moving = 1; if (st.calm) { cur.set(goal); build(); st.once(); } }));
  const tags = [...el.querySelectorAll('.tag')], at = [V(0, base - .75, D / 2 + .75), V(W / 2 + .9, base - .75, 0)], q = V(0, 0, 0);
  let dist = 15; st.start(a => { dist = Math.max(16.6, 24.5 / a); at[1].y = base - (el.clientWidth < 520 ? 1.9 : .75); }, (t, dt) => {
    idle += dt; if (!drag && idle > 1.5) yaw += (-.55 + Math.sin(t * .22) * .42 - yaw) * .02;
    if (moving) { let m = 0; for (let i = 0; i < cur.length; i++) { const e = goal[i] - cur[i]; cur[i] += e * Math.min(1, dt * 5); m = Math.max(m, Math.abs(e)); } build(); moving = m > .004; }
    g.rotation.y = yaw; st.cam.position.set(0, dist * .5, dist * .86); st.cam.lookAt(0, -.3, .1); g.updateMatrixWorld(); st.cam.updateMatrixWorld();
    tags.forEach((el2, i) => { q.copy(at[i]).applyMatrix4(g.matrixWorld).project(st.cam); el2.style.transform = `translate(-50%,-50%) translate(${clamp((q.x * .5 + .5) * el.clientWidth, el2.offsetWidth / 2 + 14, el.clientWidth - el2.offsetWidth / 2 - 14)}px,${(-q.y * .5 + .5) * el.clientHeight}px)`; });
  });
}

/* ---------- 3. flight replay: which sensors each model really served ---------- */
function replay(el) {
  const root = el.closest('[data-replay]') || el, solo = root === el, st = stage(el, { fov: 24, shadow: 13 }), K = 1 / 38, n = flight.path.length, M = flight.nodes.length; floor(st, 80, .22);
  st.sun.position.set(-5, 14, 6);
  const RC = Math.max(...flight.nodes.map(a => Math.hypot(...a))) * K + .55; const disc = new T.Mesh(new T.CylinderGeometry(RC, RC + .1, .16, 120), gloss(0x8297a3, { roughness: .6, clearcoat: .15 })); disc.position.y = .0; disc.receiveShadow = true; disc.castShadow = true; st.s.add(disc);
  for (const r of [RC * .33, RC * .66, RC * .95]) { const m = new T.Mesh(new T.TorusGeometry(r, .012, 8, 160), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55 })); m.rotation.x = Math.PI / 2; m.position.y = .085; st.s.add(m); }
  const d = drone(); d.scale.setScalar(1.15); st.s.add(d);
  const ok = new T.Color(0xffffff), no = new T.Color(INK), tmp = new T.Color();
  const pucks = flight.nodes.map(([x, z]) => { const g = new T.Group(); g.position.set(x * K, .08, z * K); st.s.add(g); const mat = gloss(0xffffff); add(g, new T.CylinderGeometry(.17, .19, .07, 32), std(INK), 0, .035, 0); const top = new T.Group(); g.add(top); add(top, new T.CylinderGeometry(.03, .03, .36, 14), mat, 0, .2, 0); add(top, new T.SphereGeometry(.115, 28, 18), mat, 0, .43, 0); g.top = top; g.mat = mat; g.v = 1; return g; });
  const lp = new Float32Array(M * 6), lc = new Float32Array(M * 8), lg = new T.BufferGeometry(); lg.setAttribute('position', new T.BufferAttribute(lp, 3)); lg.setAttribute('color', new T.BufferAttribute(lc, 4)); const lines = new T.LineSegments(lg, new T.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })); lines.frustumCulled = false; st.s.add(lines);
  const share = s => { let a = 0; for (const c of s) a += c === '1'; return a; }, hit = { reactive: flight.reactive.map(s => share(s) / M >= .9), predictive: flight.predictive.map(s => share(s) / M >= .9) };
  const strips = [...root.querySelectorAll('canvas[data-strip]')]; const paint = () => strips.forEach(c => { const w = c.width = Math.round(c.clientWidth * Math.min(2, devicePixelRatio)) || 1, h = c.height = 32, x = c.getContext('2d'); hit[c.dataset.strip].forEach((o, i) => { x.fillStyle = o ? '#fff' : '#15181a'; x.fillRect(Math.floor(i / n * w), 0, Math.ceil(w / n) + 1, h); }); }); paint(); const rs = new ResizeObserver(paint); strips.forEach(c => rs.observe(c));
  const range = root.querySelector('input[type=range]'), play = root.querySelector('[data-play]'), now = root.querySelector('[data-now]'), rate = root.querySelector('[data-rate]'), head = root.querySelector('.head'), bs = [...root.querySelectorAll('[data-model]')]; if (range) range.max = n - 1;
  let mode = 'predictive', pos = 22, run = !st.calm, shown = -1;
  const set = m => { mode = m; shown = -1; bs.forEach(b => b.setAttribute('aria-pressed', b.dataset.model === m)); if (st.calm) st.once(); };
  bs.forEach(b => b.addEventListener('click', () => set(b.dataset.model)));
  range?.addEventListener('input', () => { pos = +range.value; run = false; label(); if (st.calm) st.once(); });
  const label = () => { if (play) play.textContent = run ? 'Pause' : 'Play'; }; play?.addEventListener('click', () => { run = !run; label(); }); label(); if (play && st.calm) play.hidden = true; const names = labels(el, st);
  let dist = 24, heading = 1; st.start(a => { dist = a > 1.9 ? 20.5 : a > 1.6 ? 22.5 : a > 1 ? (solo ? 21.5 * Math.max(1, 1.85 / a) : 27.5) : 27; }, (t, dt, p) => {
    if (run) pos = (pos + dt * 14) % n; const i = Math.floor(pos), j = Math.min(n - 1, i + 1), f = pos - i, A = flight.path[i], B = flight.path[j], jump = Math.hypot(A[0] - B[0], A[1] - B[1]) > 60, x = lerp(A[0], jump ? A[0] : B[0], f) * K, z = lerp(A[1], jump ? A[1] : B[1], f) * K;
    const prev = flight.path[Math.max(0, i - 1)], dx = (jump ? A[0] - prev[0] : B[0] - A[0]); heading = lerp(heading, dx >= 0 ? 1 : -1, .06);
    d.position.set(x, 3.25 + Math.sin(t * 1.3) * .05, z); d.rotation.set(0, Math.PI / 2 * heading, 0); d.rotateX(.16); d.spin(dt);
    const bits = flight[mode][i]; pucks.forEach((g, k) => { const s = bits[k] === '1'; g.v = st.calm ? +s : lerp(g.v, +s, Math.min(1, dt * 9 + .001)); g.mat.color.copy(tmp.lerpColors(no, ok, g.v)); g.top.position.y = -.24 * (1 - g.v);
      const o = k * 6; lp[o] = x; lp[o + 1] = d.position.y - .35; lp[o + 2] = z; lp[o + 3] = g.position.x; lp[o + 4] = g.position.y + .43 + g.top.position.y; lp[o + 5] = g.position.z;
      for (const e of [0, 4]) { lc[k * 8 + e] = tmp.r; lc[k * 8 + e + 1] = tmp.g; lc[k * 8 + e + 2] = tmp.b; lc[k * 8 + e + 3] = (e ? .9 : .25) * (.25 + .75 * g.v); } }); lg.attributes.position.needsUpdate = lg.attributes.color.needsUpdate = true;
    if (!solo && i !== shown) { shown = i; const c = share(bits); now.textContent = `${c} of ${M}`; now.parentNode.classList.toggle('miss', !hit[mode][i]); rate.textContent = (mode === 'reactive' ? flight.rr : flight.pr)[i]; rate.textContent = ({ '0.25': '1/4', '0.33': '1/3', '0.5': '1/2', '0.67': '2/3', '0.75': '3/4' })[rate.textContent] ?? rate.textContent; if (document.activeElement !== range || run) range.value = i; head.style.left = i / (n - 1) * 100 + '%'; }
    st.cam.position.set(p.x * 1.2, dist * .4, dist * .9); st.cam.lookAt(0, 1.55, 0); if (solo) names([V(x, 4.75, z), V(0, -.1, RC + .75)]);
  });
}

/* ---------- 4. opportunistic large array: a message spreads hop by hop ---------- */
function array(el) {
  const st = stage(el, { fov: 24, shadow: 9 }), label = labels(el, st), nx = 22, nz = 14, gap = .5, count = nx * nz; floor(st, 80, .14);
  const m = new T.InstancedMesh(new T.SphereGeometry(.13, 20, 14), gloss(0xffffff), count); m.castShadow = true; m.frustumCulled = false; st.s.add(m); const o = new T.Object3D(), c = new T.Color(), A = new T.Color(0x2a2e30), B = new T.Color(ORANGE), rnd = [...Array(count)].map((_, i) => { const s = Math.sin(i * 127.1) * 43758.5; return s - Math.floor(s); });
  let wide = 1; st.start(a => { wide = a; }, (t, dt, p) => { const tt = st.calm ? 3.2 : t;
    for (let i = 0; i < count; i++) { const x = (i % nx - (nx - 1) / 2) * gap + (rnd[i] - .5) * .5, z = (Math.floor(i / nx) - (nz - 1) / 2) * gap + (rnd[(i * 7) % count] - .5) * .5;
      const r = Math.hypot(x + 5.4, z * .9), w = ((tt * 2.1 - r + rnd[i] * .5) % 9 + 9) % 9, k = w < 2.4 ? Math.sin(Math.PI * w / 2.4) : 0; o.position.set(x, .14 + k * .95, z); o.scale.setScalar(1 + k * .45); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.lerpColors(A, B, Math.min(1, k * 1.5))); }
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; const far = 20.5 * Math.max(1, 1.35 / wide); st.cam.position.set(-.6 + p.x, far * .5, far * .87); st.cam.lookAt(0, .1, 0); label([V(-5, 0, 4.6), V(1.4, 0, 4.6)]); });
}

/* ---------- the message in the air ---------- */
// Each letter has four 16-QAM symbols on four neighbouring subcarriers. The line is the size of the OFDM spectrum,
// the sum of all subcarriers, times the gain of the fading channel at that moment. There is no noise here: it comes from the receiver.
function air(el) {
  const st = stage(el, { fov: 24, shadow: 5 }), SUB = CH * 4, ROWS = 58, P = 380, WIDE = 30, STEP = .18, GAP = .27;
  const back = new T.Color(INK), cool = new T.Color(0x7d8d96), white = new T.Color(0xffffff), org = new T.Color(ORANGE), c = new T.Color(), w = new T.Group(); st.s.add(w);
  const amps = at => { const a = []; link.letters.slice(at, at + CH).forEach((l, i) => { l.sent.forEach(([x, y], k) => a.push([i * 4 + k + lead, x / 4.24, y / 4.24])); }); return a; };
  const xs = Float32Array.from({ length: P }, (_, i) => (i / (P - 1) - .5) * WIDE), sub = x => x / STEP + SUB / 2 - .5, sinc = v => Math.abs(v) < 1e-4 ? 1 : Math.sin(Math.PI * v) / (Math.PI * v);
  const shape = a => Float32Array.from(xs, x => { const f = sub(x); let u = 0, v = 0; for (const [k, x, y] of a) { const q = sinc(f - k) * (k % 2 ? -1 : 1); u += x * q; v += y * q; } return Math.hypot(u, v); });
  // one row: a dark curtain that hides the rows behind it, and a bright line on top
  const row = () => { const g = new T.Group(), n = P * 2, idx = []; for (let i = 0; i < P - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const mk = m => { const b = new T.BufferGeometry(); b.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); b.setIndex(idx); const o = new T.Mesh(b, m); o.frustumCulled = false; g.add(o); return o; };
    const veil = mk(new T.MeshBasicMaterial({ color: INK, side: T.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })), line = mk(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, toneMapped: false })); line.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3), 3)); line.position.z = .012; w.add(g);
    return { g, veil: veil.geometry, line: line.geometry, h: new Float32Array(P), wide: .02 }; };
  const rows = Array.from({ length: ROWS }, row);
  let part = 0, lead = 0, to = null, from = null, mixk = 1, clock = 0, lineW = .035, key = '';
  const fill = (r, t) => { for (let i = 0; i < P; i++) r.h[i] = (from[i] + (to[i] - from[i]) * mixk) * gain(sub(xs[i]), t) * 1.25; };
  const paint = (r, age) => { const v = r.veil.attributes.position.array, l = r.line.attributes.position.array, k = r.line.attributes.color.array, near = Math.pow(1 - age, 1.25);
    for (let i = 0; i < P; i++) { const x = xs[i], h = r.h[i], a = i * 6, dx = i && i < P - 1 ? (r.h[i + 1] - r.h[i - 1]) / (xs[i + 1] - xs[i - 1]) : 0, th = lineW * Math.min(3.2, Math.hypot(1, dx)) * .5;
      v[a] = v[a + 3] = x; v[a + 1] = -.6; v[a + 4] = h; l[a] = l[a + 3] = x; l[a + 1] = h - th; l[a + 4] = h + th;
      const u = clamp(h / 1.5, 0, 1), side = clamp((WIDE / 2 - Math.abs(x)) / 6, 0, 1); c.copy(cool).lerp(white, clamp(u * 2.6, 0, 1)).lerp(org, clamp((u - .3) * 2.1, 0, 1)); const e = near * side; c.setRGB(lerp(back.r, c.r, e), lerp(back.g, c.g, e), lerp(back.b, c.b, e));
      k[a] = k[a + 3] = c.r; k[a + 1] = k[a + 4] = c.g; k[a + 2] = k[a + 5] = c.b; }
    r.veil.attributes.position.needsUpdate = r.line.attributes.position.needsUpdate = r.line.attributes.color.needsUpdate = true; };
  // the letters stand in front of the peaks they make
  const pad = document.createElement('canvas'); pad.width = CH * 128; pad.height = 160; const ink = pad.getContext('2d'), tex = new T.CanvasTexture(pad); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
  const sign = new T.Mesh(new T.PlaneGeometry(SUB * STEP, SUB * STEP * 160 / (CH * 128)), new T.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthTest: false })); sign.renderOrder = 9; sign.position.set(0, -.62, .5); w.add(sign);
  const write = () => { ink.clearRect(0, 0, pad.width, pad.height); ink.font = '600 104px Figtree, sans-serif'; ink.textAlign = 'center'; ink.textBaseline = 'middle'; link.letters.slice(part, part + CH).forEach((l, i) => { ink.fillStyle = part + i === link.cur ? '#ff6a33' : '#fff'; ink.fillText(l.ch, i * 128 + 64 + lead * 32, 84); }); tex.needsUpdate = true; };
  const look = now => { const k = Math.floor(link.cur / CH) * CH, id = k + link.text.slice(k, k + CH); if (id !== key) { key = id; part = k; lead = leadOf(k); if (to) from = Float32Array.from(from, (v, i) => v + (to[i] - v) * mixk); to = shape(amps(k)); from ??= to; mixk = now || st.calm ? 1 : 0; } write(); if (st.calm && to) { past(); st.once(); } };
  // rows that are already on the way when the page opens
  const past = () => { rows.forEach((r, i) => { fill(r, link.time - i * .13); }); };
  look(true); past(); document.addEventListener('link', () => look());
  document.fonts?.load('600 104px Figtree').then(() => { write(); if (st.calm) st.once(); });
  let px = 0, py = 0, dist = 16, high = 5, aim = 0;
  st.start(a => { const k = Math.max(1, 1.85 / a); dist = 14.5 * k; high = 5.4 * Math.pow(k, .9); aim = a < 1.4 ? .2 : .35; lineW = .034 * Math.pow(k, .75); }, (t, dt, p) => { px = lerp(px, p.x, .05); py = lerp(py, p.y, .05); const T0 = link.time;
    mixk = Math.min(1, mixk + dt * 5);
    clock += dt / .13; while (clock >= 1) { clock--; const r = rows.pop(); r.h.set(rows[0].h); rows.splice(1, 0, r); }
    fill(rows[0], T0); rows.forEach((r, i) => { const z = i ? i - 1 + clock : 0; r.g.position.z = -z * GAP; r.g.visible = z < ROWS - 1; paint(r, clamp(z / (ROWS - 2), 0, 1)); });
    st.cam.position.set(px * 1.6, high - py * .5, dist); st.cam.lookAt(px * .2, aim, -3.2); });
}

const kinds = { network, radar, sense, estimate, scatter, power, array, surface, replay, air, ...chain({ stage, gloss, std, add, lerp, clamp, ORANGE, INK, WHITE }), ...detect({ stage, gloss, std, add, lerp, clamp, labels, ORANGE, INK, WHITE }), ...forecast({ stage, gloss, std, add, lerp, clamp, labels, ORANGE, INK, WHITE }) };
const boot = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { boot.unobserve(e.target); try { kinds[e.target.dataset.scene](e.target); } catch (x) { console.warn('3D scene not available', x); e.target.classList.add('flat'); } } }, { rootMargin: '300px' });
document.querySelectorAll('[data-scene]').forEach(e => boot.observe(e));
