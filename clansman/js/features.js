// What stands on the land and in the water, from OpenStreetMap: buildings, piers and roads on each tile as it loads;
// the seamarks and lights, the places' names and the ferry routes once for the world.
'use strict';
const WALLS = [0xece9e1, 0xe4dfd2, 0xf1efe8, 0xd8d3c6, 0xb9b3a6, 0x8f8a80, 0xe9e4d6, 0xcfc7b4], ROOFS = [0x3c4248, 0x454b50, 0x2f3438, 0x56524c, 0x6b3b2e];
const FEAT_MATS = { wall: new THREE.MeshLambertMaterial({ vertexColors: true }), roof: new THREE.MeshLambertMaterial({ vertexColors: true }),
  pier: MAT(0x8f8b80), road: new THREE.MeshLambertMaterial({ color: 0x45484b, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }) };
function tileHeight(rec, lx, ly) {   // the ground on a tile, at metres from its corner
  const N = WORLD.meta.tileN, st = WORLD.meta.tile / N, fx = clamp(lx / st, 0, N - 0.001), fy = clamp(ly / st, 0, N - 0.001), a = Math.floor(fx), b = Math.floor(fy), tx = fx - a, ty = fy - b, H = rec.H, w = N + 1, k = b * w + a;
  return (H[k] * (1 - tx) + H[k + 1] * tx) * (1 - ty) + (H[k + w] * (1 - tx) + H[k + w + 1] * tx) * ty;
}
// every tile's features in one file, fetched once with the first tile that has any
let FEAT_ALL = null;
const featAll = () => FEAT_ALL || (FEAT_ALL = fetch('world/tiles/features.json').then(r => r.json()).catch(() => ({})));
async function tileFeatures(rec) {
  const info = WORLD.meta.tiles.find(t => t[0] === rec.i && t[1] === rec.j); if (!info || !info[4]) return;
  const F = (await featAll())[`T_${rec.i}_${rec.j}`]; if (!F) return;
  if (WORLD.tiles.get(rec.i + ',' + rec.j) !== rec) return;
  pierAdd(rec, F);
  const g = new THREE.Group(); g.position.set(rec.x0, 0, -rec.y0);
  const rnd = mulberry(rec.i * 7919 + rec.j * 104729), wp = [], wc = [], rp = [], rc = [], c = new THREE.Color();
  const tri = (arr, col, a, b, d, colr) => { arr.push(...a, ...b, ...d); for (let k = 0; k < 3; k++) col.push(colr.r, colr.g, colr.b); };
  // buildings: walls up from the lowest ground under them; a pitched roof on a small house, flat on anything big
  for (const [hgt, kind, pts] of F.b) {
    const n = pts.length / 2; if (n < 3) continue;
    { let cx = 0, cy = 0; for (let k = 0; k < n; k++) { cx += pts[k * 2] / n; cy += pts[k * 2 + 1] / n; } if (typeof inKisimul === 'function' && inKisimul(rec.x0 + cx, rec.y0 + cy)) continue; }   // the castle is built whole, in castle.js
    let base = 1e9; for (let k = 0; k < n; k++) base = Math.min(base, tileHeight(rec, pts[k * 2], pts[k * 2 + 1]));
    let area = 0; for (let k = 0; k < n; k++) { const a = k * 2, b = ((k + 1) % n) * 2; area += pts[a] * pts[b + 1] - pts[b] * pts[a + 1]; }
    const ccw = area > 0, small = Math.abs(area) / 2 < 260 && n <= 8 && hgt < 12, eave = base + (small ? hgt * 0.62 : hgt), wall = c.setHex(WALLS[Math.floor(rnd() * WALLS.length)]).clone(), roof = c.setHex(ROOFS[Math.floor(rnd() * ROOFS.length)]).clone();
    const P = (k, y) => [pts[k * 2], y, -pts[k * 2 + 1]];
    for (let k = 0; k < n; k++) { const k2 = (k + 1) % n, a = P(k, base - 0.5), b = P(k2, base - 0.5), d = P(k2, eave), e = P(k, eave); if (ccw) { tri(wp, wc, a, b, d, wall); tri(wp, wc, a, d, e, wall); } else { tri(wp, wc, a, d, b, wall); tri(wp, wc, a, e, d, wall); } }
    if (small) {
      // a ridge along the footprint's longer axis (its widest pair of opposite sides), the roof falling to the eaves all round
      let cx = 0, cy = 0; for (let k = 0; k < n; k++) { cx += pts[k * 2] / n; cy += pts[k * 2 + 1] / n; }
      let best = 0, ux = 1, uy = 0; for (let k = 0; k < n; k++) { const k2 = (k + 1) % n, dx = pts[k2 * 2] - pts[k * 2], dy = pts[k2 * 2 + 1] - pts[k * 2 + 1], l = Math.hypot(dx, dy); if (l > best) { best = l; ux = dx / l; uy = dy / l; } }
      let w = 0; for (let k = 0; k < n; k++) w = Math.max(w, Math.abs((pts[k * 2] - cx) * -uy + (pts[k * 2 + 1] - cy) * ux));
      const ridge = eave + Math.min(hgt * 0.38, w * 0.75), L = best * 0.32, r1 = [cx + ux * L, ridge, -(cy + uy * L)], r2 = [cx - ux * L, ridge, -(cy - uy * L)];
      for (let k = 0; k < n; k++) { const k2 = (k + 1) % n, a = P(k, eave), b = P(k2, eave), mx = (pts[k * 2] + pts[k2 * 2]) / 2 - cx, my = (pts[k * 2 + 1] + pts[k2 * 2 + 1]) / 2 - cy, r = mx * ux + my * uy > 0 ? r1 : r2;
        if (ccw) tri(rp, rc, a, b, r, roof); else tri(rp, rc, a, r, b, roof);
        const ra = (pts[k * 2] - cx) * ux + (pts[k * 2 + 1] - cy) * uy, rb = (pts[k2 * 2] - cx) * ux + (pts[k2 * 2 + 1] - cy) * uy;
        if ((ra > 0) !== (rb > 0)) { if (ccw) tri(rp, rc, r1, r2, ra > 0 ? b : a, roof); else tri(rp, rc, r1, ra > 0 ? b : a, r2, roof); } }
    } else {
      for (let k = 1; k < n - 1; k++) { const a = P(0, eave), b = P(k, eave), d = P(k + 1, eave); if (ccw) tri(rp, rc, a, b, d, roof); else tri(rp, rc, a, d, b, roof); }
    }
  }
  const mk = (p, col, mat) => { if (!p.length) return; const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); gg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); gg.computeVertexNormals(); const m = new THREE.Mesh(gg, mat); m.castShadow = m.receiveShadow = true; g.add(m); };
  mk(wp, wc, FEAT_MATS.wall); mk(rp, rc, FEAT_MATS.roof);
  // piers and breakwaters: a deck three metres above the sea (above high water springs), sides down into it
  for (const [kind, pts0] of F.p) {
    const pts = typeof berthClip === 'function' ? berthClip(rec.x0, rec.y0, pts0) : pts0, n = pts.length / 2; if (n < 3) continue; const top = kind === 'breakwater' ? 2.6 : 3.2, sh = new THREE.Shape();   // cut back where a linkspan runs out over it
    for (let k = 0; k < n; k++) (k ? sh.lineTo : sh.moveTo).call(sh, pts[k * 2], pts[k * 2 + 1]);
    const gg = new THREE.ExtrudeGeometry(sh, { depth: top + 8, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -8, 0);
    const m = new THREE.Mesh(gg, FEAT_MATS.pier); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  // roads: ribbons laid on the ground
  { const p = [], idx = []; let v = 0;
    for (const [w, pts] of F.r) {
      const n = pts.length / 2; if (n < 2) continue; if (typeof inDetail === 'function' && inDetail(rec.x0 + pts[0], rec.y0 + pts[1])) continue; const S = [];   // (inside a painted terminal, the road is in its ground: ground.js)
      for (let k = 0; k < n - 1; k++) { const ax = pts[k * 2], ay = pts[k * 2 + 1], bx = pts[k * 2 + 2], by = pts[k * 2 + 3], l = Math.hypot(bx - ax, by - ay), m = Math.max(1, Math.ceil(l / 8)); for (let s = 0; s < m; s++) S.push([ax + (bx - ax) * s / m, ay + (by - ay) * s / m]); }
      S.push([pts[(n - 1) * 2], pts[(n - 1) * 2 + 1]]);
      for (let k = 0; k < S.length; k++) { const a = S[Math.max(0, k - 1)], b = S[Math.min(S.length - 1, k + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * w / 2, ny = dx / l * w / 2;
        for (const s of [-1, 1]) { const x = S[k][0] + nx * s, y = S[k][1] + ny * s; p.push(x, Math.max(tileHeight(rec, x, y), 1.4) + 0.12, -y); }
        if (k) { idx.push(v - 2, v - 1, v, v - 1, v + 1, v); } v += 2; }
    }
    if (p.length) { const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); gg.setIndex(idx); gg.computeVertexNormals(); const m = new THREE.Mesh(gg, FEAT_MATS.road); m.receiveShadow = true; g.add(m); } }
  scene.add(g); rec.feat = g;
}
// ---------- the seamarks and lights ----------
// A buoy or beacon in its IALA A colours and shape, with its topmark; a light's character read from its OSM tags
// (Fl, LFl, Q, VQ, Iso, Oc, F, with its group and period) and shown by night as it flashes.
const MARKS = [];
const MARK_COL = { red: 0xc8302a, green: 0x1f8a3e, yellow: 0xe8b81e, black: 0x141516, white: 0xeeeeea };
function markColours(m) { return (m.col || '').split(';').map(c => MARK_COL[c] || 0x888888); }
function buildMarks() {
  const F = WORLD.meta.features || {}, glowTex = SHIP.lights[0].s.material.map;
  for (const m of F.marks || []) {
    const g = new THREE.Group(), cols = markColours(m), t = m.t || '', isBuoy = t.startsWith('buoy'), isBeacon = t.startsWith('beacon'), isLight = t.startsWith('light') || t === 'lighthouse' || t === 'landmark';
    const add = (geo, col, y) => { const o = new THREE.Mesh(geo, MAT(col)); o.position.y = y; o.castShadow = true; g.add(o); return o; };
    if (isBuoy) {
      const shape = m.shape || (t.includes('cardinal') || t.includes('isolated') ? 'pillar' : m.cat === 'port' ? 'can' : m.cat === 'starboard' ? 'conical' : 'spherical');
      const H = shape === 'pillar' || shape === 'spar' ? 3.6 : 2.2, bands = Math.max(1, cols.length);
      if (shape === 'conical') add(new THREE.ConeGeometry(0.9, H, 12).translate(0, H / 2, 0), cols[0], 0);
      else if (shape === 'spherical') add(new THREE.SphereGeometry(0.9, 12, 8).translate(0, 0.7, 0), cols[0], 0);
      else for (let b = 0; b < bands; b++) add(new THREE.CylinderGeometry(shape === 'can' ? 0.8 : 0.55, shape === 'can' ? 0.8 : 0.75, H / bands, 12).translate(0, H / bands / 2, 0), cols[bands - 1 - b] || cols[0], b * H / bands);
      if (m.top) { const tc = MARK_COL[(m.topc || '').split(';')[0]] || 0x141516; for (const [k, up] of [[0, 1], [1, m.top.includes('cones') ? (m.top.includes('point down') || m.top.includes('base') ? -1 : 1) : 1]]) { if (k && !m.top.includes('2')) break; const c = m.top.includes('cone') ? new THREE.ConeGeometry(0.35, 0.5, 8).rotateX(up < 0 ? Math.PI : 0) : m.top.includes('sphere') ? new THREE.SphereGeometry(0.28, 8, 6) : m.top.includes('cylinder') ? new THREE.CylinderGeometry(0.3, 0.3, 0.5, 8) : new THREE.BoxGeometry(0.5, 0.08, 0.5); add(c, tc, H + 0.5 + k * 0.6); } }
    } else if (isBeacon) {
      add(new THREE.CylinderGeometry(0.18, 0.25, 5, 8).translate(0, 2.5, 0), cols[0] || 0x888888, 0);
      if (m.top) add(m.top.includes('cone') ? new THREE.ConeGeometry(0.4, 0.6, 8) : m.top.includes('cylinder') ? new THREE.CylinderGeometry(0.35, 0.35, 0.6, 8) : new THREE.SphereGeometry(0.3, 8, 6), MARK_COL[(m.topc || '').split(';')[0]] || cols[0] || 0x141516, 5.4);
    } else if (isLight) {
      const tall = t === 'light_major' || t === 'lighthouse', Ht = tall ? 14 : 5;
      add(new THREE.CylinderGeometry(tall ? 1.4 : 0.5, tall ? 2.0 : 0.6, Ht, 12).translate(0, Ht / 2, 0), 0xeeeeea, 0); add(new THREE.CylinderGeometry(tall ? 1.2 : 0.4, tall ? 1.2 : 0.4, 1.4, 10).translate(0, 0.7, 0), 0x2a2d30, Ht);
    } else continue;
    const ground = groundAt(m.x, m.y), floats = isBuoy;
    g.position.set(m.x, floats ? 0 : Math.max(ground, 0), -m.y); scene.add(g);
    let lamp = null;
    if (m.lc || isLight) {
      const col = { red: 0xff3a2a, green: 0x2aff6a, white: 0xfff6e8, yellow: 0xffd23a }[(m.lc || 'white').split(';')[0]] || 0xfff6e8;
      lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      lamp.position.y = isBuoy ? 4.2 : isBeacon ? 6.2 : (t === 'light_major' || t === 'lighthouse' ? 15 : 6); lamp.visible = false; g.add(lamp);
    }
    MARKS.push({ m, g, lamp, floats, ph: (m.x * 0.37 + m.y * 0.11) % 1 });
  }
}
// is a light lit at time t? Its character: F fixed; Fl flashes (a group of them) each period; LFl long flashes; Q and VQ
// quick and very quick; Iso equal light and dark; Oc lit, eclipsed briefly
function lightOn(m, t, ph) {
  const ch = (m.lch || 'Fl').replace(/\(.*\)/, ''), P = parseFloat(m.lp) || (ch === 'Q' ? 1 : ch === 'VQ' ? 0.5 : 4), grp = parseInt((m.lg || '1').split('+')[0]) || 1, u = ((t + ph * P) % P + P) % P;
  if (ch === 'F') return true;
  if (ch === 'Iso') return u < P / 2;
  if (ch === 'Oc') return u < P * 0.75;
  if (ch === 'Q' || ch === 'VQ') return u < P * 0.4;
  const fl = ch === 'LFl' ? 2 : Math.min(0.5, P / (grp * 3)), gap = Math.min(1, P / (grp * 2.5));
  for (let k = 0; k < grp; k++) if (u >= k * (fl + gap) && u < k * (fl + gap) + fl) return true;
  return false;
}
function marksUpdate(t, night) {
  for (const M of MARKS) {
    const d = Math.hypot(M.m.x - camera.position.x, -M.m.y - camera.position.z), vis = d < 9000; M.g.visible = vis || !!M.lamp; if (!M.g.visible) continue;
    if (M.floats) { M.g.position.y = seaH(M.m.x, -M.m.y, t) - 0.3; M.g.rotation.set(Math.sin(t * 0.9 + M.ph * 6) * 0.08 * SEA.Hs, 0, Math.cos(t * 0.8 + M.ph * 6) * 0.08 * SEA.Hs); }
    if (M.lamp) { M.lamp.visible = night && lightOn(M.m, t, M.ph); M.lamp.scale.setScalar(Math.max(2, d * 0.006)); M.g.children.forEach(o => { if (o !== M.lamp) o.visible = vis; }); }
  }
}
// ---------- places' names ----------
const LABELS = [];
function buildLabels() {
  for (const p of (WORLD.meta.features || {}).places || []) {
    if (!['town', 'village', 'island'].includes(p.k)) continue;   // hamlets, islets and localities on the chart only: a label each would be thousands
    const c = document.createElement('canvas'), big = p.k === 'town' || p.k === 'island'; c.width = 512; c.height = 96; const g = c.getContext('2d');
    g.font = `600 ${big ? 54 : 44}px "Barlow Condensed", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 7; g.strokeStyle = 'rgba(10,17,21,0.7)'; g.fillStyle = '#eef3f5';
    g.strokeText(p.n.toUpperCase(), 256, 50); g.fillText(p.n.toUpperCase(), 256, 50);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, depthTest: false, sizeAttenuation: false, toneMapped: false }));
    s.scale.set(0.16, 0.03, 1); s.position.set(p.x, Math.max(groundAt(p.x, p.y), 0) + 40, -p.y); s.renderOrder = 5; scene.add(s); LABELS.push({ s, p, big });
  }
}
// The names are drawn over everything, so as to show over the hills; but not over her, where she stands in front of one: hidden
// where they fall inside the outline of her on the screen (a box round her, from outside her only) and lie beyond her.
const _lbV = new THREE.Vector3();
function labelsUpdate() {
  const out = GAME.view === 'chase' || GAME.view === 'top', M = SHIP.motion.matrixWorld, sd = camera.position.distanceTo(_lbV.setFromMatrixPosition(M));
  let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
  if (out) for (const x of [-8.2, 8.2]) for (const y of [-3.3, 27]) for (const z of [-52, 49.7]) { _lbV.set(x, y, z).applyMatrix4(M).project(camera); x0 = Math.min(x0, _lbV.x); x1 = Math.max(x1, _lbV.x); y0 = Math.min(y0, _lbV.y); y1 = Math.max(y1, _lbV.y); }
  for (const L of LABELS) { const d = camera.position.distanceTo(L.s.position); let show = GAME.names && d < (L.big ? 14000 : 6000) && d > 150;
    if (show && out && d > sd) { _lbV.copy(L.s.position).project(camera); if (_lbV.x > x0 && _lbV.x < x1 && _lbV.y > y0 && _lbV.y < y1) show = false; }
    L.s.visible = show; } }
