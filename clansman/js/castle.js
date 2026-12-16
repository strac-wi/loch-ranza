// Kisimul Castle, on its rock in Castlebay: the MacNeils' seat, restored 1938-70. Its plan from OpenStreetMap's outlines
// of the buildings inside it, which match the published descriptions (Historic Environment Scotland, Canmore): the keep,
// a tower just under 9 m by just over 8 m, three storeys, its door high in the wall (5.5 m up), at the south-east of the
// enclosure; against it the kitchen; the Tanist (heir's) house in the western corner; the great hall and the chapel along
// the north and north-east; the watchman's house by the gate, which faces the castle's landing. A curtain wall closes
// them in round the edge of the rock, battlemented, the keep standing above it. No published figure gives the wall's
// height: from photographs it is a little short of the keep's, which is given as 11 m.
'use strict';
const KISIMUL = {
  c: [-60087, 39650], r: 34, rock: 2.6, wallH: 8.6, keepH: 11.5,
  keep: [[-60086, 39635], [-60085, 39644], [-60077, 39643], [-60078, 39635]],
  houses: [   // name, outline, eaves above the rock
    ['kitchen', [[-60096, 39637], [-60094, 39643], [-60086, 39641], [-60086, 39635], [-60095, 39636]], 6.2],
    ['Tanist house', [[-60100, 39640], [-60095, 39643], [-60102, 39650], [-60106, 39646]], 6.8],
    ['house', [[-60098, 39655], [-60093, 39649], [-60097, 39647], [-60101, 39653]], 5.6],
    ['great hall', [[-60093, 39649], [-60080, 39656], [-60081, 39660], [-60085, 39663], [-60089, 39661], [-60097, 39656]], 7.2],
    ['watchman\'s house', [[-60082, 39660], [-60079, 39662], [-60081, 39664], [-60085, 39663]], 4.6],
    ['chapel', [[-60081, 39658], [-60070, 39650], [-60068, 39656], [-60079, 39663]], 6.4],
    ['house', [[-60072, 39646], [-60080, 39649], [-60076, 39654], [-60070, 39650]], 5.8],
  ],
  gate: [-60070, 39645],   // the landing's head
};
// the survey's ground under the castle, 16 m a point, makes a sandbank of the islet: under the castle's own rock it is
// let down below the sea (the rock and the walls are drawn in its place)
function kisimulFlatten(rec, w, st) {
  const [cx, cy] = KISIMUL.c; if (Math.abs(rec.x0 + w * st / 2 - cx) > w * st / 2 + 60 || Math.abs(rec.y0 + w * st / 2 - cy) > w * st / 2 + 60) return;
  for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) { const r = Math.hypot(rec.x0 + a * st - cx, rec.y0 + b * st - cy); if (r > 50) continue; const k = b * w + a; rec.H[k] = Math.min(rec.H[k], lerp(-3.5, rec.H[k], smooth(36, 50, r))); }
}
function inKisimul(x, y) { return Math.hypot(x - KISIMUL.c[0], y - KISIMUL.c[1]) < KISIMUL.r; }
// rubble stone, a few hundred stones of a few greys in lime mortar; and lime harl, a rough off-white
function stoneTex(harl) {
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), rnd = mulberry(harl ? 41 : 1440);
  g.fillStyle = harl ? '#b9b4a7' : '#7d786e'; g.fillRect(0, 0, N, N);
  if (harl) { for (let k = 0; k < 4000; k++) { const v = 150 + rnd() * 60; g.fillStyle = `rgba(${v},${v - 4},${v - 12},0.35)`; g.fillRect(rnd() * N, rnd() * N, 2, 2); } }
  else {
    for (let y = 0; y < N; y += 14 + rnd() * 6) for (let x = -10; x < N; ) {
      const w = 14 + rnd() * 26, h = 9 + rnd() * 9, v = 90 + rnd() * 70, t = rnd() * 14;
      g.fillStyle = `rgb(${v + t},${v + t - 3},${v - 6})`; g.beginPath(); g.ellipse(x + w / 2, y + h / 2 + (rnd() - 0.5) * 3, w / 2 - 1, h / 2 - 1, 0, 0, 7); g.fill();
      for (const xx of [x + w / 2 - N, x + w / 2 + N]) { g.beginPath(); g.ellipse(xx, y + h / 2, w / 2 - 1, h / 2 - 1, 0, 0, 7); g.fill(); }   // wrap across the edge
      x += w + 1;
    }
    for (let k = 0; k < 220; k++) { g.fillStyle = `rgba(200,196,184,${0.06 + rnd() * 0.12})`; g.fillRect(rnd() * N, rnd() * N, 6 + rnd() * 20, 3 + rnd() * 10); }   // old harl clinging on
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
// a box whose texture is the same size on every face: TEX metres to a repeat
function castleBox(w, h, d, x, y, z, ry, TEX = 4) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0] / TEX, uv.getY(i) * dims[f][1] / TEX); }
  g.rotateY(ry || 0); g.translate(x, y, z); return g;
}
// several geometries in one, keeping their texture co-ordinates (a part with none gets noughts)
function castleMerge(list) {
  const parts = list.map(g => g.index ? g.toNonIndexed() : g), n = parts.reduce((t, g) => t + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
  for (const g of parts) { if (!g.attributes.normal) g.computeVertexNormals(); pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); m.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return m;
}
function convexHull(P) {
  const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.slice().reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));   // anticlockwise
}
// a ring pushed out from a convex ring by d metres (each corner along the bisector)
function ringOut(R, d) {
  const n = R.length, cx = R.reduce((s, p) => s + p[0], 0) / n, cy = R.reduce((s, p) => s + p[1], 0) / n;
  return R.map(([x, y]) => { const dx = x - cx, dy = y - cy, l = Math.hypot(dx, dy) || 1; return [x + dx / l * d, y + dy / l * d]; });
}
function buildKisimul() {
  const K = KISIMUL, root = new THREE.Group(), [ox, oy] = K.c, R0 = K.rock;
  root.position.set(ox, 0, -oy); scene.add(root);
  const L = (p) => [p[0] - ox, p[1] - oy];   // local: east, north from its middle
  const stoneM = new THREE.MeshLambertMaterial({ map: stoneTex(false) }), harlM = new THREE.MeshLambertMaterial({ map: stoneTex(true) }), slateM = new THREE.MeshLambertMaterial({ color: 0x40464c }),
    darkM = new THREE.MeshLambertMaterial({ color: 0x15181a }), rockM = new THREE.MeshLambertMaterial({ color: 0x6c665b });
  const mesh = (geos, m) => { const o = new THREE.Mesh(castleMerge(geos), m); o.castShadow = o.receiveShadow = true; root.add(o); return o; };
  const all = [K.keep, ...K.houses.map(h => h[1])].flat().map(L), hull = convexHull(all);
  // the rock: a weedy foot about the tide line, grey rock above, its edge broken
  const rnd = mulberry(1427), jag = (ring, d, a) => ringOut(ring, d).map(([x, y], k) => [x + (rnd() - 0.5) * a, y + (rnd() - 0.5) * a]);
  const fine = []; for (let k = 0; k < hull.length; k++) { const a = hull[k], b = hull[(k + 1) % hull.length]; for (let t = 0; t < 1; t += 0.34) fine.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  // the rock falls away from the wall's foot under the sea: rings round it, broken, joined by a skirt, grey above the
  // tide and dark with weed about it
  const rings = [[ringOut(fine, 1.0), R0], [jag(fine, 3.2, 1.4), 1.4], [jag(fine, 6.5, 2.2), -0.5], [jag(fine, 10.5, 3), -5.5]], rp = [], rc = [];
  const shade = (y) => y > 1.1 ? [0.35 + rnd() * 0.05, 0.34 + rnd() * 0.05, 0.31 + rnd() * 0.04] : y > -1 ? [0.23 + rnd() * 0.03, 0.21 + rnd() * 0.03, 0.14] : [0.17, 0.17, 0.13];
  for (let q = 0; q < rings.length - 1; q++) { const [A, ya] = rings[q], [B, yb] = rings[q + 1], n = A.length;
    for (let k = 0; k < n; k++) { const k2 = (k + 1) % n, a1 = [A[k][0], ya, -A[k][1]], a2 = [A[k2][0], ya, -A[k2][1]], b1 = [B[k][0], yb, -B[k][1]], b2 = [B[k2][0], yb, -B[k2][1]];
      for (const v of [a1, b1, a2, a2, b1, b2]) { rp.push(...v); rc.push(...shade(v[1])); } } }
  { const s = new THREE.Shape(rings[0][0].map(([x, y]) => new THREE.Vector2(x, y))), cap = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).translate(0, R0, 0), o = new THREE.Mesh(cap, rockM); o.receiveShadow = true; root.add(o); }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); g.computeVertexNormals();
    const o = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); o.receiveShadow = true; root.add(o); }
  KISIMUL.poly = rings[1][0].map(([x, y]) => [x + ox, y + oy]);   // what her hull meets
  // the curtain wall: 1.6 m thick round the outside of the buildings, battlemented
  const W = ringOut(hull, 0.8), wall = [], merl = [], T = 1.6, H = K.wallH;
  for (let k = 0; k < W.length; k++) {
    const a = W[k], b = W[(k + 1) % W.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = Math.atan2(b[1] - a[1], b[0] - a[0]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    wall.push(castleBox(len + T, H, T, mx, R0 - 0.4 + H / 2, -my, ry));
    for (let d = 0.8; d < len - 0.5; d += 1.75) { const x = a[0] + (b[0] - a[0]) * d / len, y = a[1] + (b[1] - a[1]) * d / len; merl.push(castleBox(0.95, 0.95, T, x, R0 - 0.4 + H + 0.47, -y, ry)); }
  }
  mesh(wall, stoneM); mesh(merl, stoneM);
  // the gate, facing the landing: a dark round-headed opening in the wall's face
  { const g = L(K.gate); let best = null; for (let k = 0; k < W.length; k++) { const a = W[k], b = W[(k + 1) % W.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = clamp(((g[0] - a[0]) * dx + (g[1] - a[1]) * dy) / l2, 0.2, 0.8), px = a[0] + dx * t, py = a[1] + dy * t, d = Math.hypot(g[0] - px, g[1] - py); if (!best || d < best.d) best = { d, px, py, ry: Math.atan2(dy, dx), nx: dy / Math.sqrt(l2), ny: -dx / Math.sqrt(l2) }; }
    const { px, py, ry, nx, ny } = best, x = px + nx * (T / 2 + 0.02), y = py + ny * (T / 2 + 0.02);
    const door = [castleBox(2.0, 2.4, 0.08, x, R0 + 1.2, -y, ry), new THREE.CylinderGeometry(1.0, 1.0, 0.08, 16, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).rotateY(ry).translate(x, R0 + 2.4, -y)];
    mesh(door, darkM); }
  // the keep: a plain square tower, its parapet on a corbelled course, battlemented; slit windows; the door high up
  { const P = K.keep.map(L), cx = P.reduce((s, p) => s + p[0], 0) / 4, cy = P.reduce((s, p) => s + p[1], 0) / 4, ux = P[3][0] - P[0][0], uy = P[3][1] - P[0][1], ry = Math.atan2(uy, ux);
    const w = Math.hypot(ux, uy) + 0.6, d = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]) + 0.6, Hk = K.keepH, parts = [castleBox(w, Hk + 0.4, d, cx, R0 - 0.4 + (Hk + 0.4) / 2, -cy, ry)];
    parts.push(castleBox(w + 0.5, 0.45, d + 0.5, cx, R0 + Hk - 0.2, -cy, ry));   // the corbel course
    const c = Math.cos(ry), s = Math.sin(ry), at = (u, v) => [cx + u * c - v * s, cy + u * s + v * c];
    for (const [hw, hd, along] of [[w / 2 + 0.25, d / 2 + 0.25, true], [w / 2 + 0.25, d / 2 + 0.25, false]]) {
      const len = along ? 2 * hw : 2 * hd;
      for (let q = -len / 2 + 0.5; q <= len / 2 - 0.4; q += 1.6) for (const sg of [-1, 1]) {
        const [x, y] = along ? at(q, sg * hd) : at(sg * hw, q);
        parts.push(castleBox(along ? 0.9 : 0.5, 1.0, along ? 0.5 : 0.9, x, R0 + Hk + 0.5, -y, ry)); }
    }
    mesh(parts, stoneM);
    const holes = [];
    for (const [u, v, f, hy] of [[0, d / 2, 1, 5.5], [-1.5, -d / 2, -1, 4], [1.5, -d / 2, -1, 8], [w / 2, 0.5, 2, 7], [-w / 2, -1, 2, 6], [-w / 2, 1.5, 2, 9.5], [1.8, d / 2, 1, 9]]) {
      const [x, y] = at(u + (f === 2 ? Math.sign(u) * 0.03 : 0), v + (f !== 2 ? Math.sign(v) * 0.03 : 0)), door = hy === 5.5 && f === 1;
      holes.push(castleBox(f === 2 ? 0.06 : (door ? 1.1 : 0.32), door ? 2.0 : 1.1, f === 2 ? 0.32 : 0.06, x, R0 + hy, -y, ry));
    }
    mesh(holes, darkM); }
  // the houses in the court: harled walls, slate roofs pitched along their length (most of their roofs show over the wall)
  const hw = [], hr = [];
  for (const [, pts, eave] of K.houses) {
    const P = pts.map(L), n = P.length; let cx = 0, cy = 0; for (const [x, y] of P) { cx += x / n; cy += y / n; }
    let best = 0, ux = 1, uy = 0; for (let k = 0; k < n; k++) { const a = P[k], b = P[(k + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; ux = (b[0] - a[0]) / l; uy = (b[1] - a[1]) / l; } }
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [x, y] of P) { const u = (x - cx) * ux + (y - cy) * uy, v = -(x - cx) * uy + (y - cy) * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const l = u1 - u0, w = v1 - v0, mx = cx + ux * (u0 + u1) / 2 - uy * (v0 + v1) / 2, my = cy + uy * (u0 + u1) / 2 + ux * (v0 + v1) / 2, ry = Math.atan2(uy, ux);
    hw.push(castleBox(l, eave, w, mx, R0 + eave / 2, -my, ry));
    const rise = Math.min(4, w * 0.55), sh = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.3, 0), new THREE.Vector2(w / 2 + 0.3, 0), new THREE.Vector2(0, rise)]);
    hr.push(new THREE.ExtrudeGeometry(sh, { depth: l + 0.4, bevelEnabled: false }).translate(0, 0, -(l + 0.4) / 2).rotateY(Math.PI / 2).rotateY(ry).translate(mx, R0 + eave, -my));
  }
  mesh(hw, harlM); mesh(hr, slateM);
  KISIMUL.group = root;
}
