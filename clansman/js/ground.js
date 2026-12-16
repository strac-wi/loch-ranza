// The ground about the two terminals, painted at 45 cm a pixel and laid over the land by its shader (as about the Loch
// Ranza page's terminals): grass on the land at Castlebay, the paved waterfront at Oban's Railway Pier; boulders and
// weed along the shore; a garden and a paved apron round each house; the roads in tarmac with worn verges; and the
// marshalling area, tarmac with its lanes lined in white, over the lanes the queue waits in. From the map's roads, piers
// and buildings, and the berths' lanes; painted once the tiles under it are in.
'use strict';
const GDETAIL = [
  { name: 'Castlebay', R: [-60460, 39700, 560, 360], base: 'grass', yard: 1 },
  { name: 'Oban', R: [63040, -20660, 280, 310], base: 'paved', yard: 0 },
];
function inDetail(x, y) { return GDETAIL.some(({ R }) => x > R[0] && y > R[1] && x < R[0] + R[2] && y < R[1] + R[3]); }
// a line pushed sideways by d metres (to the left of its way for d > 0)
function offsetLine(P, d) {
  return P.map((p, k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [p[0] - dy / l * d, p[1] + dx / l * d]; });
}
function paintDetail(D, F) {
  const [x0, y0, w, h] = D.R, M = WORLD.meta, T = M.tile, px = 0.45, NX = Math.round(w / px), NY = Math.round(h / px), sx = NX / w;
  const c = document.createElement('canvas'); c.width = NX; c.height = NY; const g = c.getContext('2d', { willReadFrequently: true });
  const X = (x) => (x - x0) * sx, Y = (y) => (y0 + h - y) * sx;
  // what the map has here, in the world's frame
  const roads = [], piers = [], houses = [];
  for (let j = Math.floor((y0 - M.box[1]) / T); j <= Math.floor((y0 + h - M.box[1]) / T); j++) for (let i = Math.floor((x0 - M.box[0]) / T); i <= Math.floor((x0 + w - M.box[0]) / T); i++) {
    const f = F['T_' + i + '_' + j]; if (!f) continue; const tx = M.box[0] + i * T, ty = M.box[1] + j * T, pts = (q) => { const P = []; for (let k = 0; k < q.length; k += 2) P.push([tx + q[k], ty + q[k + 1]]); return P; };
    for (const [rw, q] of f.r || []) roads.push([rw, pts(q)]);
    for (const [, q] of f.p || []) piers.push(pts(q));
    for (const [, , q] of f.b || []) { const P = pts(q); if (!inKisimul(P[0][0], P[0][1])) houses.push(P); }
  }
  const path = (P) => { g.beginPath(); P.forEach(([x, y], k) => k ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); };
  const poly = (P, fill) => { path(P); g.closePath(); g.fillStyle = fill; g.fill(); };
  const line = (P, wd, stroke, dash) => { path(P); g.lineWidth = wd * sx; g.strokeStyle = stroke; g.lineCap = g.lineJoin = 'round'; g.setLineDash(dash ? dash.map(d => d * sx) : []); g.stroke(); g.setLineDash([]); };
  const grow = (P, d, fill) => { path(P); g.closePath(); g.fillStyle = fill; g.fill(); g.lineWidth = 2 * d * sx; g.strokeStyle = fill; g.lineJoin = 'round'; g.stroke(); };
  // the ground, a pixel at a time: grass (or paving, low on Oban's waterfront), and the shore's boulders and weed
  const img = g.createImageData(NX, NY), d = img.data;
  for (let jj = 0; jj < NY; jj += 2) for (let ii = 0; ii < NX; ii += 2) {
    const x = x0 + (ii + 1) / sx, y = y0 + h - (jj + 1) / sx, hg = groundAt(x, y); if (hg < -0.9) continue;
    const n = gHash(Math.floor(x * 1.3), Math.floor(y * 1.3)), m = gFbm(x * 0.07, y * 0.07);
    let r, gg, b, a;
    if (hg < 2.4) {   // the shore: rock armour and boulders, dark weed about the tide line
      const v = 88 + m * 46 + n * 30; r = v; gg = v * 0.97; b = v * 0.9; a = 238;
      if (hg < 0.5) { const k = smooth(0.5, -0.3, hg); r *= 1 - 0.55 * k; gg *= 1 - 0.58 * k; b *= 1 - 0.7 * k; }
    } else if (D.base === 'paved' && hg < 9) { const v = 102 + m * 22 + n * 10; r = v; gg = v; b = v * 0.96; a = 230; }
    else { r = 78 + m * 34 + n * 12; gg = 104 + m * 34 + n * 12; b = 52 + m * 16; a = 215 * smooth(2.4, 3.4, hg) + 23; }
    for (const [di, dj] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { if (ii + di >= NX || jj + dj >= NY) continue; const k = ((jj + dj) * NX + ii + di) * 4; d[k] = r; d[k + 1] = gg; d[k + 2] = b; d[k + 3] = a; }
  }
  g.putImageData(img, 0, 0);
  // gardens round the houses, and a paved apron at their walls
  g.filter = 'blur(1px)'; for (const P of houses) grow(P, 5, 'rgba(92,128,60,0.9)'); for (const P of houses) grow(P, 1.2, 'rgba(126,124,116,0.95)'); g.filter = 'none';
  // the marshalling area: tarmac over the berth's lanes and the head of the road off it, the lanes lined in white
  const B = BERTHS[D.yard];
  if (B) {
    const pts = B.lanes.flat().concat(B.out.slice(0, 5), [B.root]), hull = ringOut(convexHull(pts), 3.5);
    g.filter = 'blur(0.6px)'; poly(hull, 'rgba(66,68,70,0.97)'); g.filter = 'none';
    for (const L of B.lanes) for (const dd of [-1.6, 1.6]) line(offsetLine(L, dd), 0.13, 'rgba(232,232,222,0.9)');
  }
  // the roads: worn verges, tarmac, a dashed centre line on the wider ones
  for (const [rw, P] of roads) { if (rw >= 4) line(P, rw + 2.2, 'rgba(104,112,74,0.5)'); }
  for (const [rw, P] of roads) line(P, rw, 'rgba(70,72,74,0.97)');
  for (const [rw, P] of roads) { if (rw >= 6) line(P, 0.14, 'rgba(232,232,222,0.85)', [3, 6]); else line(P, rw * 0.25, 'rgba(92,94,94,0.35)'); }
  // the piers' tops are drawn whole (at the quay's height); under their edges, concrete, so no grass shows at the join
  for (const P of piers) grow(P, 0.6, 'rgba(150,147,138,0.9)');
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.premultiplyAlpha = true; return t;
}
const DET_BLANK = (() => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; })();
Object.assign(GROUND_U, { uDet0: { value: DET_BLANK }, uDet0R: { value: new THREE.Vector4(0, 0, 1, 1) }, uDet1: { value: DET_BLANK }, uDet1R: { value: new THREE.Vector4(0, 0, 1, 1) } });
// once the map's features are in and the tiles under a terminal are loaded, its ground is painted (once)
function groundDetailCheck() {
  if (!NAV.feat) return;
  const M = WORLD.meta, T = M.tile;
  GDETAIL.forEach((D, k) => {
    if (D.done) return;
    const [x0, y0, w, h] = D.R;
    for (const [x, y] of [[x0, y0], [x0 + w, y0], [x0, y0 + h], [x0 + w, y0 + h], [x0 + w / 2, y0 + h / 2]]) { const t = WORLD.tiles.get(Math.floor((x - M.box[0]) / T) + ',' + Math.floor((y - M.box[1]) / T)); if (!t || !t.H) return; }
    D.done = true; GROUND_U['uDet' + k].value = paintDetail(D, NAV.feat); GROUND_U['uDet' + k + 'R'].value.set(x0, y0, w, h);
  });
}
