// The pictures of the message journey: bits, protection, symbols, receiver, repair and the phone.
import * as T from './three.module.min.js';
import { RoundedBoxGeometry } from './RoundedBoxGeometry.js';
import { link, LV } from './link.js';

export default function chain({ stage, gloss, std, add, lerp, clamp, ORANGE, INK, WHITE }) {
  const BACK = new T.Color(0x1f2428), PLAIN = new T.Color(WHITE), CHECK = new T.Color(0x8fa9b8), BALL = new T.Color(WHITE), WRONG = new T.Color(ORANGE), DARK = new T.Color(0x47565f), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), S = new T.Vector3(), P = new T.Vector3(), O = new T.Object3D(), c = new T.Color();
  const canvas = (w, h, draw) => { const v = document.createElement('canvas'); v.width = w; v.height = h; const x = v.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; draw(x); const t = new T.CanvasTexture(v); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  const glyphs = new Map(), glyph = ch => { if (!glyphs.has(ch)) glyphs.set(ch, canvas(128, 128, x => { x.fillStyle = '#fff'; x.font = '700 92px Figtree, sans-serif'; x.fillText(ch, 64, 70); })); return glyphs.get(ch); };
  document.fonts?.load('700 92px Figtree').then(() => { glyphs.forEach(t => t.dispose()); glyphs.clear(); });
  const ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
  const redraw = st => { if (st.calm) document.addEventListener('link', () => st.once()); };

  // rows of tiles on a turning drum. cell(row, column) returns { b: bit, k: colour, x, turn }
  function drum(el, { cols, rowsPer, cell, wide, place }) {
    const st = stage(el, { fov: 24, shadow: 6 }), w = new T.Group(), SEE = 11, N = SEE * cols, R = 3.5, A = .2, size = .56; st.s.add(w); st.s.fog = new T.Fog(0x1f2428, 1, 9); st.s.add(new T.HemisphereLight(0xffffff, 0xffffff, .35));
    const box = new T.InstancedMesh(new RoundedBoxGeometry(size, size, .2, 4, .07), std(0xffffff, { roughness: .8 }), N); box.instanceColor = new T.InstancedBufferAttribute(new Float32Array(N * 3), 3); box.frustumCulled = false; box.castShadow = box.receiveShadow = true; w.add(box);
    const face = new T.PlaneGeometry(size * .82, size * .82), sign = [0, 1].map(b => { const m = new T.InstancedMesh(face, new T.MeshBasicMaterial({ map: glyph(String(b)), transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }), N); m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(N * 3), 3); m.frustumCulled = false; m.renderOrder = 2; w.add(m); return m; });
    const heads = Array.from({ length: SEE }, () => { const g = new T.Group(), b = add(g, new RoundedBoxGeometry(.72, .72, .22, 4, .08), gloss(ORANGE)), t = new T.Mesh(new T.PlaneGeometry(.62, .62), new T.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false })); t.position.z = .113; t.renderOrder = 2; g.add(t); g.b = b; g.t = t; w.add(g); return g; });
    let at = link.cur * rowsPer, px = 0, py = 0, dist = 12, word = -1; redraw(st);
    st.start(a => { dist = Math.max(10.5, wide / (.425 * a)); }, (t, dt, p) => { px = lerp(px, p.x, .05); py = lerp(py, p.y, .05); const goal = link.cur * rowsPer + (rowsPer - 1) / 2; if (st.calm || Math.abs(goal - at) > 8 * rowsPer) at = goal; else at += (goal - at) * Math.min(1, dt * 7);
      const first = Math.round(at) - (SEE >> 1), total = link.letters.length * rowsPer; let n = 0; const cnt = [0, 0]; heads.forEach(h => h.visible = false);
      for (let j = 0; j < SEE; j++) { const row = first + j; if (row < 0 || row >= total) continue; const off = row - at, ang = off * A, li = Math.floor(row / rowsPer), on = li === link.cur, near = on ? 1 : clamp(.62 - Math.abs(off) * .085, .05, .6), lift = on ? .16 : 0, y = -Math.sin(ang) * R, z = Math.cos(ang) * R - R;
        if (row % rowsPer === 0) { const h = heads[j], mid = (row + (rowsPer - 1) / 2 - at) * A; h.visible = true; h.position.set(place, -Math.sin(mid) * R, Math.cos(mid) * R - R + lift); h.rotation.x = mid; h.b.material.color.copy(BACK).lerp(DARK, on ? 1 : near); h.t.material.map = glyph(link.letters[li].ch); h.t.material.color.setScalar(1); }
        for (let k = 0; k < cols; k++) { const d = cell(row, k, on, li); E.set(ang + (d.turn || 0), 0, 0); Q.setFromEuler(E); P.set(d.x, y, z + lift + Math.sin(Math.min(Math.PI, Math.abs(d.turn || 0))) * .4); S.setScalar(1); M.compose(P, Q, S); box.setMatrixAt(n, M); box.setColorAt(n, c.copy(BACK).lerp(d.k, near)); n++;
          O.position.copy(P); O.quaternion.copy(Q); if (Math.cos(d.turn || 0) < 0) O.rotateX(Math.PI); O.translateZ(.104); O.updateMatrix(); const m = sign[d.b]; m.setMatrixAt(cnt[d.b], O.matrix); m.setColorAt(cnt[d.b]++, c.set(INK).lerp(BACK, 1 - near)); } }
      box.count = n; box.instanceMatrix.needsUpdate = box.instanceColor.needsUpdate = true; sign.forEach((m, b) => { m.material.map = glyph(String(b)); m.count = cnt[b]; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; });
      st.s.fog.near = dist - .1; st.s.fog.far = dist + 1.75; st.cam.position.set(px * 1.3, .5 - py * .6, dist); st.cam.lookAt(0, 0, -.2); });
  }

  // the 16 points of 16-QAM on a board, with four balls for the letter
  function board(el, arrive) {
    const st = stage(el, { fov: 24, shadow: 5 }), w = new T.Group(), U = .62, slab = std(0x2a3136, { roughness: .75 }); st.s.add(w); add(w, new RoundedBoxGeometry(5.4, .22, 5.4, 5, .1), slab, 0, -.11, 0);
    const lines = std(0x59656c); for (const v of [-2, 0, 2]) { add(w, new T.BoxGeometry(5.1, .012, .02), lines, 0, .006, v * U).castShadow = false; add(w, new T.BoxGeometry(.02, .012, 5.1), lines, v * U, .006, 0).castShadow = false; }
    const tag = (s, x, z) => { const m = new T.Mesh(new T.PlaneGeometry(.92, .3), new T.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false, color: 0xb9c4ca })), put = () => { m.material.map = canvas(368, 120, k => { k.fillStyle = '#fff'; k.font = '600 88px Figtree, sans-serif'; k.fillText(s, 184, 64); }); m.material.needsUpdate = true; }; put(); document.fonts?.load('600 88px Figtree').then(put); m.rotation.x = -Math.PI / 2; m.position.set(x, .012, z); w.add(m); };
    const pin = new T.CylinderGeometry(.1, .1, .03, 32), dot = std(0x8b979e); for (let i = 0; i < 4; i++) for (let q = 0; q < 4; q++) { add(w, pin, dot, LV[i] * U, .015, -LV[q] * U); tag(`${i >> 1}${i & 1}${q >> 1}${q & 1}`, LV[i] * U, -LV[q] * U + .4); }
    const cloud = arrive && new T.InstancedMesh(new T.SphereGeometry(.05, 12, 10), std(0xffffff), 240); if (cloud) { cloud.instanceColor = new T.InstancedBufferAttribute(new Float32Array(720), 3); cloud.frustumCulled = false; w.add(cloud); }
    const balls = [0, 1, 2, 3].map(() => { const b = add(w, new T.SphereGeometry(.2, 40, 30), gloss(WHITE)); b.from = new T.Vector3(0, .2, 0); b.to = new T.Vector3(0, .2, 0); return b; });
    let key = '', px = 0, py = 0, dist = 14, clock = 9; redraw(st);
    st.start(a => { dist = 14.2 * Math.max(1, 1.25 / a); }, (t, dt, p) => { px = lerp(px, p.x, .05); py = lerp(py, p.y, .05); const L = link.letters[link.cur], now = link.cur + ':' + link.version; clock += dt;
      if (now !== key) { key = now; clock = 0; L[arrive ? 'got' : 'sent'].forEach((s, i) => { const b = balls[i]; b.from.copy(b.position); b.to.set(clamp(s[0], -4.2, 4.2) * U, .2, clamp(-s[1], -4.2, 4.2) * U); b.bad = !!s[2]; });
        for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) if (balls[i].to.distanceTo(balls[j].to) < .1) balls[i].to.y = balls[j].to.y + .36;      // two equal symbols: one ball on the other
        if (cloud) { let n = 0; for (const l of link.letters) for (const g of l.got) { M.makeTranslation(clamp(g[0], -4.2, 4.2) * U, .05, clamp(-g[1], -4.2, 4.2) * U); cloud.setMatrixAt(n, M); cloud.setColorAt(n++, g[2] ? WRONG : CHECK); } cloud.count = n; cloud.instanceMatrix.needsUpdate = cloud.instanceColor.needsUpdate = true; } }
      balls.forEach((b, i) => { const k = st.calm ? 1 : ease((clock - i * .09) / .5); b.position.lerpVectors(b.from, b.to, k); b.position.y += Math.sin(k * Math.PI) * 1.3; b.material.color.lerp(b.bad && k > .9 ? WRONG : BALL, st.calm ? 1 : .25); });
      st.cam.position.set(px * 1.6 + dist * .16, dist * .72, dist * .68 - py); st.cam.lookAt(0, -.15, .1); });
  }

  return {
    bits: el => drum(el, { cols: 8, rowsPer: 1, wide: 7.2, place: -2.95, cell: (r, k) => ({ b: link.letters[r].bits[k], k: PLAIN, x: -1.95 + k * .64 + (k > 3 ? .14 : 0) }) }),
    guard: el => drum(el, { cols: 8, rowsPer: 2, wide: 7.3, place: -3.1, cell: (r, k) => ({ b: link.letters[r >> 1].coded[r & 1][k], k: k > 3 ? CHECK : PLAIN, x: -2.1 + k * .64 + (k > 3 ? .3 : 0) }) }),
    symbols: el => board(el, false),
    arrive: el => board(el, true),
    repair: el => { const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; drum(el, { cols: 8, rowsPer: 2, wide: 7.3, place: -3.1, cell: (r, k, on, li) => { const L = link.letters[li], g = r & 1, h = L.heard[g][k], f = L.final[g][k], was = li < link.cur, v = on ? (calm ? .5 : ease((link.since - .65) / .5)) : was ? 1 : 0, turn = h !== f && on ? v * Math.PI : 0, b = v > .5 ? f : h, base = k > 3 ? CHECK : PLAIN; return { b, k: b !== L.coded[g][k] ? WRONG : base, x: -2.1 + k * .64 + (k > 3 ? .3 : 0), turn }; } }); },
    phone: el => {
      const st = stage(el, { fov: 24, shadow: 5 }), g = new T.Group(); st.s.add(g); add(g, new RoundedBoxGeometry(2.55, 4.7, .26, 8, .13), gloss(0x3b454b, { metalness: .35 })); add(g, new RoundedBoxGeometry(2.43, 4.58, .02, 4, .01), gloss(0x0b0d0e), 0, 0, .13);
      const v = document.createElement('canvas'); v.width = 640; v.height = 1216; const x = v.getContext('2d'), map = new T.CanvasTexture(v); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; const face = new T.Mesh(new T.PlaneGeometry(2.31, 4.39), new T.MeshBasicMaterial({ map, toneMapped: false })); face.position.z = .144; g.add(face);
      const draw = () => { x.fillStyle = '#eceeed'; x.beginPath(); x.fillRect(0, 0, 640, 1216); x.fillStyle = '#fff'; x.fillRect(0, 0, 640, 190); x.fillStyle = '#d3d7d6'; x.fillRect(0, 189, 640, 2); x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillStyle = '#' + WRONG.getHexString(); x.beginPath(); x.arc(92, 118, 42, 0, 7); x.fill(); x.fillStyle = '#15181a'; x.font = '700 44px Figtree, sans-serif'; x.textAlign = 'center'; x.fillText('F', 92, 121); x.textAlign = 'left'; x.font = '700 40px Figtree, sans-serif'; x.fillText('Farhan', 156, 120);
        x.font = '600 50px Figtree, sans-serif'; const lines = [[]]; let wd = 0, i = 0; for (const word of link.letters.map(l => l.ch).join('').split(' ')) { const part = link.letters.slice(i, i + word.length); const need = part.reduce((s, l) => s + x.measureText(l.out).width, 0); if (wd && wd + need > 440) { lines.push([]); wd = 0; } part.forEach((l, k) => { const q = x.measureText(l.out).width; if (wd + q > 470) { lines.push([]); wd = 0; } lines.at(-1).push([l, i + k, wd]); wd += q; }); i += word.length; const sp = link.letters[i]; if (sp) { lines.at(-1).push([sp, i, wd]); wd += x.measureText(sp.out).width; } i++; }
        const H = lines.length * 66 + 56; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(36, 240, 550, H, 34); x.fill(); lines.forEach((ln, r) => ln.forEach(([l, n, a]) => { const y = 240 + 28 + 33 + r * 66, q = x.measureText(l.out).width; if (n === link.cur) { x.fillStyle = '#c9d6dd'; x.beginPath(); x.roundRect(66 + a - 3, y - 31, q + 6, 60, 10); x.fill(); } x.fillStyle = l.ok ? '#15181a' : '#d63a00'; x.fillText(l.out, 66 + a, y + 2); }));
        x.font = '500 32px Figtree, sans-serif'; x.fillStyle = link.stats.wrong ? '#b83200' : '#59636a'; x.fillText(link.stats.wrong ? (link.stats.wrong === 1 ? '1 wrong letter' : link.stats.wrong + ' wrong letters') : 'Received without errors', 56, 240 + H + 42); map.needsUpdate = true; };
      draw(); document.addEventListener('link', draw); document.fonts?.load('700 40px Figtree').then(() => { draw(); if (st.calm) st.once(); }); redraw(st); let px = 0, py = 0, dist = 13;
      st.start(a => { dist = 8.4; }, (t, dt, p) => { px = lerp(px, p.x, .05); py = lerp(py, p.y, .05); g.rotation.set(-.06 + py * .12, -.32 + px * .35 + Math.sin(t * .7) * .05, 0); g.position.y = Math.sin(t * 1.1) * .06; st.cam.position.set(0, .95, dist); st.cam.lookAt(0, .85, 0); });
    },
  };
}
