// MV Clansman (1998, Appledore; IMO 9158953). Her particulars, as CMAL and CalMac publish them:
//   length 99.00 m, breadth 15.80 m (16.28 m over the belting), draught 3.22 m, 5,499 gt, 733 t deadweight;
//   two MaK 8M32 diesels (10,299 hp in all) through Ulstein 1500 AGSC gearboxes to two controllable-pitch propellers;
//   two Ulstein 90TV electric bow thrusters of 7.0 tonnes thrust each; 16.5 kn in service;
//   638 passengers, 90 cars on the main car deck (4.95 m clear) and 10 on a hoistable mezzanine half the length of the
//   starboard side, 485 lane metres, 12 HGVs; a marine evacuation system and liferafts in place of her lifeboats since 2018.
// Not published, and so worked out or assumed here (and marked so where they are used): her displacement (about 3,000 t,
// from her dimensions with a block coefficient of 0.6), the heights of her decks, her rudders (two, behind the
// propellers), her propellers' size, and the lines of her hull and superstructure, which are drawn to her dimensions
// and the general arrangement of a CalMac major unit of her day rather than from her plans.
// The ship's own frame: x to starboard, y up from the waterline, -z forward; the middle of her length at the origin.
'use strict';
const CLANSMAN = {
  L: 99.0, LWL: 94.0, B: 15.8, Bbelt: 16.28, T: 3.22, gt: 5499, dwt: 733, disp: 3.0e6,   // displacement in kg (assumed)
  P: 7680e3, cars: 90, mezz: 10, laneM: 485, deckH: 4.95, serviceKn: 16.5,
  CAR_DECK: 2.6, DECK5: 8.9, DECK6: 11.9, DECK7: 14.9, BRIDGE: 14.9, TOP: 18.0,   // deck heights above the waterline (scaled off photographs)
  W5: 7.95, W7: 7.0, ZF5: -31.4, ZF6: -30.9, ZF7: -29.8,   // the superstructure's half-breadths and the fronts of its decks (likewise)
  VISOR: -38.6, VCUT: 2.3,   // the bow visor's after edge, just forward of her name, and its foot, a little below the car deck (likewise)
  BOW_W: 6.4, STERN_W: 7.3, STERN_H: 4.97,   // the bow ramp's width, the stern door's width and height (likewise)
};
const C = CLANSMAN;
// the hull's half-breadth at the waterline along her length, to +49.5 at the transom; forward of z -22 (at any height y)
// it narrows to nothing at the stem at that height, so the bow's lines follow the stem's rake
function hbWL(z, y = 0) {
  if (z < -22) { const t = Math.min(1, (-22 - z) / (-22 - stemZ(y))); return 7.9 * Math.pow(Math.max(0, 1 - Math.pow(t, 1.7)), 0.85); }
  if (z > 36) { const t = (z - 36) / 13.5; return 7.9 - 1.1 * t * t; }
  return 7.9;
}
function draftAt(z) { return z > 28 ? lerp(C.T, 0.9, smooth(28, 49.5, z)) : C.T; }   // her keel: level forward until the stem's foot cuts it away
// the sheer: rising 0.7 m under her superstructure, then level along the forecastle to the stem, as the photographs show her
function deckAt(z) { return C.DECK5 + 0.7 * smooth(-12, -34, z); }
// the front of a deck of the superstructure, rounded: aft from its middle (zF) towards its sides
function frontZ(zF, hw, x) { return zF + 1.3 * (x / hw) * (x / hw); }
function flareAt(z) { return 0.25 + 2.6 * smooth(-18, -48, z); }
// the stem: raked about half a metre in a metre above the waterline, more towards its head (scaled off a broadside photograph),
// the forefoot cut away below; her length on the waterline so about 94 m and overall about 99.5 m
function stemZ(y) { return y >= 0 ? -44.0 - 0.45 * y - 0.012 * y * y : -44.0 + 0.25 * y * y; }
// the half-breadth of the hull at height y (from the keel up to the deck edge) at station z
function hullHB(z, y) {
  const w = hbWL(z, y), T = draftAt(z), p = lerp(1.6, 5, smooth(-42, -22, z) * (1 - smooth(34, 48, z)));
  if (y < 0) { const u = Math.min(1, -y / T); return w * Math.pow(Math.max(0, 1 - Math.pow(u, p)), 1 / p); }
  return w + flareAt(z) * Math.pow(Math.min(1, y / C.DECK5), 1.3) * (w > 0.5 ? 1 : w / 0.5);
}
const SHIPC = { black: 0x15171a, red: 0xa3241f, white: 0xeeefec, grey: 0x9aa0a3, dark: 0x2a2f33, deck: 0x6c7a62, glass: 0x1d2a33, yellow: 0xf2c230, funnelRed: 0xc22a22 };
function textTex(lines, w, h, opt = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = opt.bg || 'rgba(0,0,0,0)'; g.fillRect(0, 0, w, h); g.fillStyle = opt.fg || '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach(([t, size, y]) => { g.font = `700 ${size}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; g.fillText(t, w / 2, y); });
  const tx = new THREE.CanvasTexture(c); tx.anisotropy = 4; return tx;
}
// the funnel's sides: red, a black top, and CalMac's yellow disc with the red lion rampant
function funnelTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);   // the funnel's own red shows round the disc
  g.fillStyle = '#f2c230'; g.beginPath(); g.arc(128, 150, 62, 0, Math.PI * 2); g.fill();
  // the lion, drawn rather than traced: rearing, facing left, in red
  g.fillStyle = '#c22a22'; g.beginPath();
  g.moveTo(106, 196); g.lineTo(112, 160); g.lineTo(100, 140); g.lineTo(104, 118); g.lineTo(96, 104); g.lineTo(108, 102); g.lineTo(118, 110); g.lineTo(130, 104);
  g.lineTo(134, 118); g.lineTo(150, 124); g.lineTo(160, 112); g.lineTo(166, 122); g.lineTo(154, 140); g.lineTo(150, 168); g.lineTo(160, 196); g.lineTo(146, 196);
  g.lineTo(138, 172); g.lineTo(126, 174); g.lineTo(122, 196); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(150, 170); g.quadraticCurveTo(178, 168, 170, 140); g.lineTo(176, 138); g.quadraticCurveTo(186, 176, 152, 178); g.closePath(); g.fill();   // the tail
  return new THREE.CanvasTexture(c);
}
function buildClansman() {
  const root = new THREE.Group(), motion = new THREE.Group(); root.add(motion); scene.add(root);
  const addTo = (M) => (geo, color, opt) => { const k = color + JSON.stringify(opt || {}); if (!M.has(k)) M.set(k, { m: MAT(color, opt), g: [] }); M.get(k).g.push(geo); };
  const byMat = new Map(), add = addTo(byMat), visorMat = new Map(), vadd = addTo(visorMat);
  const box = (w, h, d, color, x, y, z, opt) => add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color, opt);
  // glass: a pane facing out (nx, nz), so from inside one sees through it
  const pane = (w, h, x, y, z, nx, nz) => add(new THREE.PlaneGeometry(w, h).rotateY(Math.atan2(nx, nz)).translate(x, y, z), SHIPC.glass);
  // the bow visor swings on two pedestals on the forecastle, abaft its edge and above its bulwark, up and forward
  const zS = C.VISOR, yC = C.VCUT, Dv = deckAt(zS), hB = 1.7, yH = Dv + hB + 0.25, zH = zS + 0.9;
  const visor = new THREE.Group(), vin = new THREE.Group(); visor.position.set(0, yH, zH); vin.position.set(0, -yH, -zH); visor.add(vin); motion.add(visor);
  // ---- the hull: stations from the transom to the visor's edge, each a half-section from the keel to the deck edge,
  // mirrored; forward of that the bow in columns running out to the stem at each height: below the visor's foot the fixed
  // forefoot, above it the visor. The transom has the stern door's opening in it, the bulkhead behind the visor the bow's.
  {
    const NS = 80, NU = 16, NR = 26, JC = 16, c = new THREE.Color(), hullMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const zs = []; for (let i = 0; i <= NS; i++) zs.push(49.5 - (49.5 - zS) * (i / NS));
    // a section's rows: twelve below the waterline, four up to the visor's foot, ten from there to the deck edge
    const ys = (z) => { const T = draftAt(z), D = deckAt(z), a = []; for (let j = 0; j <= NR; j++) a.push(j <= 12 ? -T * (1 - j / 12) : j <= JC ? yC * (j - 12) / (JC - 12) : yC + (D - yC) * (j - JC) / (NR - JC)); return a; };
    const zBow = (u, y) => zS + (stemZ(y) - zS) * u;   // u from 0 at the visor's edge to 1 at the stem
    const mkS = () => ({ pos: [], col: [], idx: [] });
    const pt = (S, z, y, stem) => { const w = stem ? 0 : hullHB(z, y), r = []; for (const s of [1, -1]) { S.pos.push(s * w, y, z); c.setHex(y < 0.35 ? SHIPC.red : SHIPC.black); S.col.push(c.r, c.g, c.b); r.push(S.pos.length / 3 - 1); } return r; };
    const faces = (S, G, keel) => { for (let i = 0; i + 1 < G.length; i++) { for (let j = 0; j + 1 < G[i].length; j++) for (const s of [0, 1]) {
        const a = G[i][j][s], b = G[i][j + 1][s], cc = G[i + 1][j][s], d = G[i + 1][j + 1][s]; if (s === 0) S.idx.push(a, cc, b, b, cc, d); else S.idx.push(a, b, cc, b, d, cc); }
      if (keel) { const a = G[i][0][0], b = G[i][0][1], cc = G[i + 1][0][0], d = G[i + 1][0][1]; S.idx.push(a, b, cc, b, d, cc); } } };
    const shell = (S, parent) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(S.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(S.col, 3)); g.setIndex(S.idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, hullMat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
    const H = mkS(), GA = zs.map(z => ys(z).map(y => pt(H, z, y))), yS = ys(zS);
    const GL = [GA[NS].slice(0, JC + 1)]; for (let u = 1; u <= NU; u++) GL.push(yS.slice(0, JC + 1).map(y => pt(H, zBow(u / NU, y), y, u === NU)));
    faces(H, GA, true); faces(H, GL, true); shell(H, motion);
    const V = mkS(), GV = []; for (let u = 0; u <= NU; u++) GV.push(yS.slice(JC).map(y => pt(V, zBow(u / NU, y), y, u === NU))); faces(V, GV, false); shell(V, vin);
    // the transom: red below the boot-topping, black above, with the stern door's opening
    { const rows = ys(49.5), tw = (y) => hullHB(49.5, y), lo = rows.filter(y => y < 0.35).concat([0.35]), hi = [0.35].concat(rows.filter(y => y > 0.35));
      const shp = (r, skip0, hole) => { const pts = r.map(y => [tw(y), y]).concat(r.slice().reverse().map(y => [-tw(y), y]).slice(0, skip0 ? -1 : undefined));
        const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); if (hole) s.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y)))); return new THREE.ShapeGeometry(s).translate(0, 0, 49.5); };
      const x0 = C.STERN_W / 2, y0 = C.CAR_DECK - 0.3, y1 = y0 + C.STERN_H;
      add(shp(lo, true), SHIPC.red); add(shp(hi, false, [[-x0, y0], [x0, y0], [x0, y1], [-x0, y1]]), SHIPC.black); }
    // the bulkhead behind the visor, under the forecastle, with the opening that the bow ramp shuts
    { const zf = zS + 0.02, r = yS.slice(JC), pts = r.map(y => [hullHB(zf, y), y]).concat(r.slice().reverse().map(y => [-hullHB(zf, y), y])), x0 = C.BOW_W / 2 + 0.1;
      const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); s.holes.push(new THREE.Path([[-x0, C.CAR_DECK], [x0, C.CAR_DECK], [x0, C.CAR_DECK + C.deckH], [-x0, C.CAR_DECK + C.deckH]].map(([x, y]) => new THREE.Vector2(x, y))));
      add(new THREE.ShapeGeometry(s).rotateY(Math.PI).translate(0, 0, zf), 0xe4e0d4); }
    // the decks: the foredeck and the open deck aft, the visor's own piece of forecastle, the forefoot's top under the visor
    const plate = (pts, color, put) => { const P = []; for (let i = 0; i + 1 < pts.length; i++) { const [z0, y0, w0] = pts[i], [z1, y1, w1] = pts[i + 1];
        P.push(-w0, y0, z0, w0, y0, z0, -w1, y1, z1, w0, y0, z0, w1, y1, z1, -w1, y1, z1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); put(g, color, { side: THREE.DoubleSide }); };
    const dk = (z) => { const y = deckAt(z) - 0.02; return [z, y, hullHB(z, y)]; };
    plate(zs.filter(z => z >= 37.4).map(dk), SHIPC.deck, add); plate([C.ZF5 + 0.9, ...zs.filter(z => z < C.ZF5 + 0.9)].map(dk), SHIPC.deck, add);
    plate(Array.from({ length: NU + 1 }, (_, u) => { const z = zBow(u / NU, Dv); return [z, Dv - 0.02, u === NU ? 0.05 : hullHB(z, Dv - 0.02)]; }), SHIPC.deck, vadd);
    plate(Array.from({ length: NU + 1 }, (_, u) => { const z = zBow(u / NU, yC); return [z, yC, u === NU ? 0.05 : hullHB(z, yC)]; }), 0x50565b, add);
    // the white bulwark round the forecastle, 1.7 m high, the black of her side rising to it: abaft the visor's edge, and on the visor
    const bulwark = (pts, put) => { const P = []; for (let i = 0; i + 1 < pts.length; i++) { const [zb0, zt0, w0, D0] = pts[i], [zb1, zt1, w1, D1] = pts[i + 1];
        for (const s of [-1, 1]) P.push(s * w0, D0, zb0, s * w1, D1, zb1, s * w0, D0 + hB, zt0, s * w1, D1, zb1, s * w1, D1 + hB, zt1, s * w0, D0 + hB, zt0); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); put(g, SHIPC.white, { side: THREE.DoubleSide }); };
    bulwark([-30, ...zs.filter(z => z < -30)].map(z => [z, z, hullHB(z, deckAt(z)), deckAt(z)]), add);
    bulwark(Array.from({ length: NU + 1 }, (_, u) => { const z = zBow(u / NU, Dv); return [z, zS + (stemZ(Dv + hB) - zS) * u / NU, u === NU ? 0 : hullHB(z, Dv), Dv]; }), vadd);
  }
  // the visor's hinge pedestals on the forecastle and its arms; a rail across the forecastle's fore edge, shown with the visor up
  for (const s of [-1, 1]) { box(0.5, yH - Dv, 0.8, SHIPC.grey, s * 2.4, (Dv + yH) / 2, zH);
    const dy = Dv + hB - 0.1 - yH, dz = zS - 3.4 - zH, L = Math.hypot(dy, dz); vadd(new THREE.BoxGeometry(0.35, 0.45, L).rotateX(Math.atan2(-dy, dz)).translate(s * 2.4, yH + dy / 2, zH + dz / 2), SHIPC.grey); }
  const frail = new THREE.Group(); frail.visible = false; motion.add(frail);
  { const w = hullHB(zS + 0.3, Dv) - 0.25, g = []; for (let i = 0; i <= 8; i++) g.push(new THREE.BoxGeometry(0.05, 1.05, 0.05).translate(-w + i * w / 4, Dv + 0.52, zS + 0.3));
    g.push(new THREE.BoxGeometry(2 * w, 0.06, 0.06).translate(0, Dv + 1.05, zS + 0.3), new THREE.BoxGeometry(2 * w, 0.04, 0.04).translate(0, Dv + 0.55, zS + 0.3)); frail.add(new THREE.Mesh(mergeGeos(g), MAT(SHIPC.white))); }
  // ---- the superstructure, drawn from photographs of her: her lengths along the side scaled off a broadside view against
  // her 99 m, her heights the same way (so good to half a metre or so). Three decks of white: the lower two flush with her
  // sides, the top one set in, with the wheelhouse at its fore end; rounded fronts; rows of windows.
  const W = C.W5, W7 = C.W7;
  const tier = (y0, y1, zF, zA, hw) => {
    const s = new THREE.Shape(), N = 16; s.moveTo(-hw, -zA); s.lineTo(hw, -zA);
    for (let i = 0; i <= N; i++) { const x = hw * (1 - 2 * i / N); s.lineTo(x, -frontZ(zF, hw, x)); }
    add(new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y0, 0), SHIPC.white);
  };
  tier(C.DECK5, C.DECK6, C.ZF5, 38.2, W); tier(C.DECK6, C.DECK7, C.ZF6, 36.0, W); tier(C.DECK7, C.TOP, C.ZF7, 10.5, W7);
  // windows: a row down each side, from aft forward; a band round each front, following its curve
  const side = (y, h, z0, z1, w, pitch, hw) => { for (let z = z0; z >= z1 - 1e-6; z -= pitch) for (const s of [-1, 1]) pane(w, h, s * (hw + 0.02), y, z, s, 0); };
  const front = (zF, hw, y, h, n, gap) => { for (let i = 0; i < n; i++) {
    const xa = 0.94 * hw * (2 * i / n - 1), xb = 0.94 * hw * (2 * (i + 1) / n - 1), za = frontZ(zF, hw, xa), zb = frontZ(zF, hw, xb);
    const L = Math.hypot(xb - xa, zb - za), nx = (zb - za) / L, nz = -(xb - xa) / L;
    pane(L - gap, h, (xa + xb) / 2 + nx * 0.06, y, (za + zb) / 2 + nz * 0.06, nx, nz); } };
  side(C.DECK5 + 1.75, 0.95, 35, 3, 1.2, 3.2, W); side(C.DECK5 + 1.7, 1.15, -1.2, -28.2, 2.3, 3.0, W);          // deck 5: cabins aft, the lounge forward
  side(C.DECK6 + 1.75, 0.9, 33, 3, 1.0, 3.0, W); side(C.DECK6 + 1.75, 1.2, -0.6, -27.6, 2.5, 3.1, W);          // deck 6
  side(C.DECK7 + 1.6, 0.9, 8.6, -12.4, 1.0, 2.4, W7); side(C.DECK7 + 1.775, 1.6, -15.0, -27.0, 1.75, 2.0, W7);  // deck 7: crew aft, the wheelhouse
  front(C.ZF5, W, C.DECK5 + 1.7, 1.0, 6, 0.8); front(C.ZF6, W, C.DECK6 + 1.75, 1.15, 6, 0.6); front(C.ZF7, W7, C.DECK7 + 1.775, 1.65, 7, 0.14);
  // the bridge wings, out to her full breadth at the wheelhouse's floor, a bulwark round them, the roof carried out over them
  for (const s of [-1, 1]) { const x1 = C.Bbelt / 2, xc = s * (W7 + x1) / 2, wd = x1 - W7, zc = C.ZF7 + 2.0;
    box(wd, 0.2, 4.2, SHIPC.white, xc, C.BRIDGE - 0.1, zc); box(0.12, 1.15, 4.2, SHIPC.white, s * (x1 - 0.06), C.BRIDGE + 0.57, zc); box(wd, 1.15, 0.12, SHIPC.white, xc, C.BRIDGE + 0.57, zc - 2.04); }
  box(C.Bbelt, 0.25, 4.6, SHIPC.white, 0, C.TOP - 0.12, C.ZF7 + 2.2);
  // rails: round the open deck on deck 6's roof and along its sides, round the top of deck 7, round the open deck at the stern
  const strut = (ax, ay, az, bx, by, bz, r, color) => {
    const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz), len = a.distanceTo(b);
    const m = new THREE.Matrix4().lookAt(a, b, Math.abs(by - ay) > 0.99 * len ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)); m.setPosition(a.clone().add(b).multiplyScalar(0.5));
    add(new THREE.BoxGeometry(r, r, len).applyMatrix4(m), color);
  };
  const rail = (x, y, z0, z1) => { for (let z = z0; z <= z1 + 1e-6; z += 1.6) box(0.05, 1.05, 0.05, SHIPC.white, x, y + 0.52, z);
    box(0.06, 0.06, z1 - z0, SHIPC.white, x, y + 1.05, (z0 + z1) / 2); box(0.04, 0.04, z1 - z0, SHIPC.white, x, y + 0.55, (z0 + z1) / 2); };
  for (const s of [-1, 1]) { rail(s * (W - 0.08), C.DECK7, -25.4, 36); rail(s * (W7 - 0.08), C.TOP, -24.6, 10.3); }
  box(W * 2, 0.06, 0.06, SHIPC.white, 0, C.DECK7 + 1.05, 36); box(W7 * 2, 0.06, 0.06, SHIPC.white, 0, C.TOP + 1.05, 10.3);
  { const zz = []; for (let z = 38.6; z <= 48.7; z += 1.45) zz.push(z);
    for (const s of [-1, 1]) zz.forEach((z, i) => { const x = s * (hullHB(z, C.DECK5) - 0.12); box(0.05, 1.05, 0.05, SHIPC.white, x, C.DECK5 + 0.52, z);
      if (i) { const zp = zz[i - 1]; strut(s * (hullHB(zp, C.DECK5) - 0.12), C.DECK5 + 1.05, zp, x, C.DECK5 + 1.05, z, 0.06, SHIPC.white); } });
    const xe = hullHB(48.7, C.DECK5) - 0.12; box(xe * 2, 0.06, 0.06, SHIPC.white, 0, C.DECK5 + 1.05, 48.7); }
  // liferaft canisters and the evacuation system on deck 6's roof aft, the orange rescue boat in her cradle to starboard
  for (const s of [-1, 1]) for (let z = 12.5; z <= 21; z += 2.1) add(new THREE.CylinderGeometry(0.33, 0.33, 1.3, 10).rotateZ(Math.PI / 2).translate(s * (W - 0.9), C.DECK7 + 0.4, z), SHIPC.white);
  box(1.5, 2.3, 3.0, SHIPC.white, -(W - 1.0), C.DECK7 + 1.15, 32.5);
  box(1.6, 0.6, 3.6, SHIPC.grey, W - 1.8, C.DECK7 + 0.3, 32.0); box(2.1, 0.95, 5.4, 0xe8661e, W - 1.8, C.DECK7 + 1.05, 32.0); box(1.2, 0.55, 1.8, 0xf08a3c, W - 1.8, C.DECK7 + 1.8, 31.6);
  box(0.25, 3.2, 0.25, SHIPC.grey, W - 0.4, C.DECK7 + 1.6, 35.0); box(1.7, 0.22, 0.22, SHIPC.grey, W - 1.15, C.DECK7 + 3.1, 35.0);
  // domes and aerials on the roof
  for (const [x, z, r] of [[2.6, -3, 0.6], [-2.4, 4, 0.5]]) { add(new THREE.SphereGeometry(r, 14, 10).translate(x, C.TOP + 0.6 + r, z), SHIPC.white); box(0.18, 0.6, 0.18, SHIPC.white, x, C.TOP + 0.3, z); }
  for (const [x, z] of [[-5, -12], [5, -12], [-4, 6], [4.5, 2]]) add(new THREE.CylinderGeometry(0.03, 0.04, 3.4, 5).translate(x, C.TOP + 1.7, z), SHIPC.white);
  // the radar mast on the wheelhouse roof: a yellow lattice, tapering, with two platforms for the scanners, a pole on top
  {
    const z0 = -20.5, y0 = C.TOP, H = 6.6, Y = SHIPC.yellow, P = (t, sx, sz) => { const b = lerp(1.1, 0.45, t); return [sx * b, y0 + H * t, z0 + sz * b]; };
    const K = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const [sx, sz] of K) strut(...P(0, sx, sz), ...P(1, sx, sz), 0.16, Y);
    for (let i = 0; i < 5; i++) for (let k = 0; k < 4; k++) { const a = K[k], b = K[(k + 1) % 4];
      strut(...P(i / 5, ...a), ...P((i + 1) / 5, ...b), 0.07, Y); strut(...P((i + 1) / 5, ...a), ...P((i + 1) / 5, ...b), 0.08, Y); }
    box(2.8, 0.12, 2.4, Y, 0, y0 + 2.6, z0 + 0.6); box(4.6, 0.2, 0.42, SHIPC.dark, 0, y0 + 3.1, z0 + 0.6); box(0.4, 0.4, 0.4, SHIPC.dark, 0, y0 + 2.85, z0 + 0.6);
    box(2.0, 0.12, 1.8, Y, 0, y0 + 5.0, z0); box(3.2, 0.18, 0.36, SHIPC.dark, 0, y0 + 5.45, z0);
    box(2.4, 0.1, 0.1, Y, 0, y0 + H, z0); add(new THREE.CylinderGeometry(0.05, 0.07, 4.0, 6).translate(0, y0 + H + 2.0, z0), SHIPC.grey);
  }
  // the stern door's frame on the transom
  { const x0 = C.STERN_W / 2, y0 = C.CAR_DECK - 0.3, y1 = y0 + C.STERN_H; box(2 * x0 + 0.24, 0.12, 0.1, SHIPC.grey, 0, y1 + 0.06, 49.53); for (const s of [-1, 1]) box(0.12, y1 - y0, 0.1, SHIPC.grey, s * (x0 + 0.06), (y0 + y1) / 2, 49.53); }
  // anchors in their pockets abaft the visor, the bow thrusters' tunnels under their marks, the rubbing strake down her side
  for (const s of [-1, 1]) { box(0.1, 1.0, 1.4, SHIPC.dark, s * (hullHB(-36.4, 6.6) + 0.02), 6.6, -36.4); }
  for (const z of [-32.0, -29.6]) add(new THREE.CylinderGeometry(0.95, 0.95, 2 * hullHB(z, -1.4) + 0.06, 16).rotateZ(Math.PI / 2).translate(0, -1.4, z), 0x050505);
  for (const s of [-1, 1]) for (let z = -34; z < 46; z += 2) { const zb = Math.min(46, z + 2), y = 6.0, xa = s * (hullHB(z, y) + 0.05), xb = s * (hullHB(zb, y) + 0.05);
    add(new THREE.BoxGeometry(0.12, 0.16, Math.hypot(xb - xa, zb - z) + 0.02).rotateY(Math.atan2(xb - xa, zb - z)).translate((xa + xb) / 2, y, (z + zb) / 2), 0x30363b); }
  // the funnel, well aft on deck 6's roof: red, raked, a black top, the company's disc; a short mast on it
  {
    const fl = 5.0, fw = 2.3, zc = 26.5, rake = 0.16, yR = 19.4, yT = 20.9;
    const shape = new THREE.Shape(); shape.absarc(0, -fl + fw, fw, Math.PI, 2 * Math.PI, false); shape.absarc(0, fl - fw, fw, 0, Math.PI, false);
    const mk = (y0, y1, sc) => { const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: 10 }).rotateX(-Math.PI / 2).scale(sc, 1, sc).translate(0, y0, zc);
      const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + (p.getY(i) - C.DECK7) * rake); return g; };
    add(mk(C.DECK7, yR, 1), SHIPC.funnelRed); add(mk(yR, yT, 1.012), 0x121314);
    const dm = new THREE.MeshLambertMaterial({ map: funnelTex(), transparent: true });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 5.0), dm); p.position.set(s * (fw + 0.03), 17.6, zc + (17.6 - C.DECK7) * rake); p.rotation.y = s * Math.PI / 2; motion.add(p); }
    const zm = zc + (yT - C.DECK7) * rake + 1.2;
    add(new THREE.CylinderGeometry(0.09, 0.12, 3.0, 6).translate(0, yT + 1.5, zm), SHIPC.dark); box(1.4, 0.1, 0.1, SHIPC.dark, 0, yT + 2.3, zm);
  }
  // the saltire on the jackstaff at her bow
  { const zj = stemZ(Dv) + 0.7, yb = Dv + hB; vadd(new THREE.CylinderGeometry(0.04, 0.05, 3.2, 6).translate(0, yb + 1.6, zj), SHIPC.white);
    const ft = paintTex(96, 64, (g, w, h) => { g.fillStyle = '#0065bd'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 11; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke(); });
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.9), new THREE.MeshLambertMaterial({ map: ft, side: THREE.DoubleSide })); f.rotation.y = Math.PI / 2; f.position.set(0, yb + 2.75, zj + 0.7); vin.add(f); }
  // ---- her name and the company's, as painted on her. The lettering on the hull follows the curve of her side; the sizes and
  // places are scaled off the photographs (the company's name about 31 m long with capitals 2.1 m high, hers at the bow drawn a little larger than she wears it, 6.8 m,
  // so it reads at a distance, between the front of her superstructure and the visor's edge, as on her).
  {
    const SANS = '"Helvetica Neue", Arial, "Liberation Sans", "DejaVu Sans", sans-serif', SERIF = 'Georgia, "Times New Roman", "Liberation Serif", "Noto Serif", "DejaVu Serif", serif';
    const cmT = decalMat(paintTex(2048, 224, (g, w, h) => fitText(g, 'Caledonian MacBrayne', `700 200px ${SERIF}`, w / 2, 148, w * 0.98, '#f3f2ec')));
    const nmT = decalMat(paintTex(1024, 173, (g, w, h) => fitText(g, 'CLANSMAN', `700 200px ${SANS}`, w / 2, 160, w * 0.97, '#f3f2ec')));
    const rdT = decalMat(paintTex(1024, 128, (g, w, h) => fitText(g, 'CLANSMAN', `700 150px ${SANS}`, w / 2, 118, w * 0.97, '#c8231d')));
    const wbT = decalMat(paintTex(1024, 96, (g, w, h) => fitText(g, 'www.calmac.co.uk', `600 80px ${SANS}`, w / 2, 70, w * 0.97, '#c8231d')));
    const btT = decalMat(paintTex(128, 128, (g) => { g.strokeStyle = '#f3f2ec'; g.lineWidth = 11; g.beginPath(); g.arc(64, 64, 55, 0, 7); g.stroke();
      g.lineWidth = 15; g.beginPath(); g.moveTo(36, 36); g.lineTo(92, 92); g.moveTo(92, 36); g.lineTo(36, 92); g.stroke(); }));
    const flat = (mat, x, y, z, w, h, s) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); p.position.set(x, y, z); p.rotation.y = s * Math.PI / 2; p.receiveShadow = true; motion.add(p); };
    for (const s of [-1, 1]) {
      hullDecal(motion, cmT, 11.0, 3.26, 31, 3.4, s);
      hullDecal(motion, nmT, -34.4, Dv - 0.85, 6.8, 1.15, s);
      for (const z of [-29.6, -32.0]) hullDecal(motion, btT, z, 3.9, 1.3, 1.3, s);
      flat(rdT, s * (W + 0.03), C.DECK6 + 0.5, -25.6, 7.6, 0.95, s);
      flat(wbT, s * (W + 0.03), C.DECK6 + 0.45, 6.0, 8.4, 0.79, s);
    }
    const tt = textTex([['CLANSMAN', 110, 50], ['GLASGOW', 64, 125]], 1024, 160), tm = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.25), new THREE.MeshBasicMaterial({ map: tt, transparent: true, depthWrite: false }));
    tm.position.set(0, 1.4, 49.58); motion.add(tm);
  }
  for (const [M, parent] of [[byMat, motion], [visorMat, vin]]) for (const { m, g } of M.values()) { const mm = new THREE.Mesh(mergeGeos(g), m); mm.castShadow = mm.receiveShadow = true; parent.add(mm); }
  const deck = buildCarDeck(motion), bridge = buildWheelhouse(motion), lights = buildNavLights(motion), doors = buildDoors(motion, visor, frail);
  root.visible = true;
  return { root, motion, deck, bridge, lights, doors, eyes: {
    bridge: new THREE.Vector3(-0.6, C.BRIDGE + 1.72, C.ZF7 + 2.55), wingS: new THREE.Vector3(7.6, C.BRIDGE + 1.7, C.ZF7 + 1.8), wingP: new THREE.Vector3(-7.6, C.BRIDGE + 1.7, C.ZF7 + 1.8),
    carDeck: new THREE.Vector3(-3.0, C.CAR_DECK + 3.1, 46.2) } };
}
// a painted canvas as a texture, and text squeezed or stretched to a width
function paintTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const tx = new THREE.CanvasTexture(c); tx.anisotropy = 8; return tx;
}
function fitText(g, t, font, x, base, maxW, col) {
  g.font = font; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const k = maxW / Math.max(1, g.measureText(t).width); g.save(); g.translate(x, base); g.scale(k, 1); g.fillText(t, 0, 0); g.restore();
}
function decalMat(tex) { return new THREE.MeshLambertMaterial({ map: tex, emissive: 0x3a3a3a, emissiveMap: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); }
// lettering laid on the hull: a grid that follows her side, reading from stern to bow to starboard and bow to stern to port
function hullDecal(motion, mat, zc, yc, len, h, s) {
  const nu = Math.max(6, Math.ceil(len / 0.8)), nv = 4, pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, z = zc + s * (0.5 - u) * len, y = yc + (v - 0.5) * h; pos.push(s * (hullHB(z, y) + 0.05), y, z); uv.push(u, v); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; motion.add(m); return m;
}
// ---- the wheelhouse, seen from inside: the console under the windows, the mullions, the deckhead; following the curve of her front
function buildWheelhouse(motion) {
  const g = new THREE.Group(); motion.add(g); const y0 = C.BRIDGE, zf = C.ZF7, hw = C.W7 - 0.15, H = C.TOP - C.BRIDGE, fz = (x) => frontZ(zf, C.W7, x);
  const ins = (w, h, d, c, x, y, z, basic = true) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), basic ? new THREE.MeshBasicMaterial({ color: c }) : MAT(c, { side: THREE.DoubleSide })); m.position.set(x, y, z); g.add(m); return m; };
  // a strip along the inside of the front, set in from the glass by d
  const along = (y, h, dep, d, c, xr = hw, n = 10) => { for (let i = 0; i < n; i++) { const xa = -xr + 2 * xr * i / n, xb = xa + 2 * xr / n, za = fz(xa) + d, zb = fz(xb) + d;
    const m = ins(Math.hypot(xb - xa, zb - za) + 0.02, h, dep, c, (xa + xb) / 2, y, (za + zb) / 2); m.rotation.y = -Math.atan2(zb - za, xb - xa); } };
  ins(hw * 2, 0.04, 7.5, 0x2e363c, 0, y0 + 0.02, zf + 5.05); along(y0 + 0.02, 0.04, 1.4, 0.7, 0x2e363c);                     // the deck: dark linoleum
  ins(hw * 2, 0.04, 7.5, 0xc9cdcf, 0, y0 + H - 0.14, zf + 5.05); along(y0 + H - 0.14, 0.04, 1.4, 0.7, 0xc9cdcf);           // the deckhead
  along(y0 + 0.44, 0.88, 0.9, 0.55, 0x2c3236, hw - 0.4); along(y0 + 0.9, 0.06, 1.0, 0.57, 0x3d454b, hw - 0.4);              // the console
  // the window frames and mullions: black, as a bridge's are, so as not to glare
  along(y0 + 2.67, 0.3, 0.12, 0.07, 0x1d2225); along(y0 + 0.95, 0.12, 0.14, 0.07, 0x23292c); along(y0 + 2.6, 0.05, 0.05, 0.13, 0x0f1214);
  for (const x of [-6.58, -4.7, -2.82, -0.94, 0.94, 2.82, 4.7, 6.58]) ins(0.11, 1.65, 0.1, 0x1d2225, x, y0 + 1.775, fz(x) + 0.1);   // mullions
  for (const sx of [-1, 1]) { ins(0.1, 0.95, 7.4, 0xc9cdcf, sx * hw, y0 + 0.475, zf + 5.1); ins(0.1, 0.35, 7.4, 0xc9cdcf, sx * hw, y0 + H - 0.3, zf + 5.1); ins(0.1, H, 0.3, 0xc9cdcf, sx * hw, y0 + H / 2, zf + 8.7); }
  ins(hw * 2, H, 0.1, 0xc9cdcf, 0, y0 + H / 2, zf + 8.85);                                                                    // the after bulkhead
  ins(0.55, 1.0, 0.5, 0x2c3236, 0, y0 + 0.5, zf + 2.05);   // the steering stand
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 6, 20), new THREE.MeshBasicMaterial({ color: 0x15191c })); wheel.position.set(0, y0 + 1.12, zf + 1.75); wheel.rotation.x = -0.9; g.add(wheel);
  // ---- the glass, seen from inside: a faint grey-green tint, the smoked sun screens drawn down over the head of each pane,
  // a haze of dried salt thickest along the foot; over that the wet (spray and rain), shown as she is wetted (the wipers stay
  // parked, so it lies on every pane alike)
  const PW = 1.74, PH = 1.65, piv = 0.08, ARC = 0.68, ARM = 1.4, rnd = mulberry(77);
  const tintT = paintTex(256, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(14,20,24,0.66)'); gr.addColorStop(0.21, 'rgba(14,20,24,0.58)'); gr.addColorStop(0.215, 'rgba(8,10,12,0.9)');
    gr.addColorStop(0.225, 'rgba(70,92,98,0.10)'); gr.addColorStop(0.8, 'rgba(80,100,104,0.08)'); gr.addColorStop(1, 'rgba(150,160,158,0.2)'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let k = 0; k < 900; k++) { const y = h * (1 - Math.pow(rnd(), 2.2)), x = rnd() * w; c.fillStyle = `rgba(225,230,228,${0.05 + 0.12 * rnd() * (y / h)})`; c.fillRect(x, y, 1 + rnd() * 1.5, 1 + rnd() * 1.5); }
    for (let k = 0; k < 40; k++) { const x = rnd() * w, y = h * (0.3 + 0.7 * rnd()); c.fillStyle = 'rgba(220,226,224,0.05)'; c.fillRect(x, y, 1, 10 + rnd() * 40); } });   // a few runs of dried spray
  const dropsTex = () => paintTex(512, 512, (c, w, h) => {
    for (let k = 0; k < 2600; k++) {
      const x = rnd() * w, y = rnd() * h, r = (0.8 + 2.6 * Math.pow(rnd(), 2)) * (1 + 0.6 * (y / h));
      const gd = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r); gd.addColorStop(0, 'rgba(235,242,244,0.55)'); gd.addColorStop(0.45, 'rgba(160,176,180,0.18)'); gd.addColorStop(0.85, 'rgba(18,26,30,0.4)'); gd.addColorStop(1, 'rgba(18,26,30,0)');
      c.fillStyle = gd; c.beginPath(); c.ellipse(x, y, r, r * (1 + 0.5 * rnd()), 0, 0, 7); c.fill();
      if (r > 2.4 && rnd() < 0.35) { c.fillStyle = 'rgba(200,214,218,0.16)'; c.fillRect(x - r * 0.4, y, r * 0.8, 6 + rnd() * 26); }   // a run down from a big one
    } });
  const gm = (t, o) => new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const tintM = gm(tintT, 1), dropM = gm(dropsTex(), 0), wipers = [];   // the wipers stay parked: the spray lies on every pane alike
  const glass = (w, h, x, y, z, ry) => { for (const m of [tintM, dropM]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.rotation.y = ry; p.renderOrder = 3; g.add(p); } };
  const n = 7, yc = C.DECK7 + 1.775;
  for (let i = 0; i < n; i++) {
    const xa = 0.94 * C.W7 * (2 * i / n - 1), xb = 0.94 * C.W7 * (2 * (i + 1) / n - 1), za = frontZ(zf, C.W7, xa), zb = frontZ(zf, C.W7, xb);
    const L = Math.hypot(xb - xa, zb - za), nx = (zb - za) / L, nz = -(xb - xa) / L, mx = (xa + xb) / 2, mz = (za + zb) / 2, ry = Math.atan2(nx, nz), wiped = i >= 2 && i <= 4;
    glass(L - 0.02, PH, mx - nx * 0.04, yc, mz - nz * 0.04, ry);   // to the mullions' middles, so no untinted chink shows beside them
    if (wiped) {   // a wiper outside the glass, parked, its arm pivoted at the pane's lower corner
      const base = new THREE.Group(), sweep = new THREE.Group(); base.position.set(mx + nx * 0.14, yc - PH / 2 + piv, mz + nz * 0.14); base.rotation.y = ry; base.add(sweep); g.add(base);
      const k = new THREE.MeshBasicMaterial({ color: 0x0c0e10 });
      for (const [w, h, d, y] of [[0.035, 0.42, 0.03, 0.21], [0.03, 1.0, 0.05, 0.9]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), k); m.position.y = y; sweep.add(m); }
      sweep.position.x = -(PW / 2 - 0.12); sweep.rotation.z = -Math.PI / 2; wipers.push(sweep);   // parked: lying along the foot of the pane from its corner
    }
  }
  // the side windows: four panes a side, mullioned as the front, between a corner post (closing the angle from the last
  // front pane) and the post by the after bulkhead; frames along their head and sill
  { const za = zf + 1.62, zb = zf + 8.42, nP = 4, pw = (zb - za) / nP, xs = hw + 0.02;
    for (const s of [-1, 1]) {
      for (let i = 0; i <= nP; i++) ins(0.12, 1.72, i === 0 || i === nP ? 0.3 : 0.11, 0x1d2225, s * xs, y0 + 1.775, za + i * pw);
      for (let i = 0; i < nP; i++) glass(pw - 0.02, PH, s * (xs + 0.05), yc, za + (i + 0.5) * pw, s * Math.PI / 2);
      ins(0.14, 0.3, zb - za + 0.3, 0x1d2225, s * xs, y0 + 2.67, (za + zb) / 2); ins(0.14, 0.12, zb - za + 0.3, 0x23292c, s * xs, y0 + 0.95, (za + zb) / 2);
      const x1 = s * 6.58, z1 = fz(6.58) + 0.1, x2 = s * xs, z2 = za, L = Math.hypot(x2 - x1, z2 - z1), post = ins(L + 0.12, 1.9, 0.12, 0x1d2225, (x1 + x2) / 2, y0 + 1.8, (z1 + z2) / 2);
      post.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    } }
  // spray striking the glass: a burst where it hits, running down the pane and fading (a pool of them, reused)
  const splT = paintTex(128, 128, (c, w, h) => {
    const rr = mulberry(9), cx = w / 2, cy = h * 0.42;
    for (let k = 0; k < 9; k++) {   // the sheet: overlapping blobs, bright at their middles, dark at their rims (water bends the light)
      const x = cx + (rr() - 0.5) * w * 0.3, y = cy + (rr() - 0.5) * h * 0.24, r = w * (0.08 + rr() * 0.12), gd = c.createRadialGradient(x - r * 0.25, y - r * 0.25, 1, x, y, r);
      gd.addColorStop(0, 'rgba(236,244,247,0.45)'); gd.addColorStop(0.7, 'rgba(170,188,195,0.22)'); gd.addColorStop(0.95, 'rgba(20,30,36,0.35)'); gd.addColorStop(1, 'rgba(20,30,36,0)');
      c.fillStyle = gd; c.beginPath(); c.ellipse(x, y, r, r * (0.7 + rr() * 0.5), rr() * 3, 0, 7); c.fill(); }
    for (let k = 0; k < 16; k++) { const a = rr() * 7, d = w * (0.2 + rr() * 0.18), r = 1.5 + rr() * 3.5, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.8;   // drops flung off its edge
      const gd = c.createRadialGradient(x, y, 0, x, y, r); gd.addColorStop(0, 'rgba(236,244,247,0.55)'); gd.addColorStop(0.8, 'rgba(25,35,40,0.35)'); gd.addColorStop(1, 'rgba(25,35,40,0)'); c.fillStyle = gd; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    for (let k = 0; k < 5; k++) { const x = cx + (rr() - 0.5) * w * 0.34, w2 = 2 + rr() * 3, gr = c.createLinearGradient(0, cy, 0, h); gr.addColorStop(0, 'rgba(215,228,233,0.35)'); gr.addColorStop(1, 'rgba(215,228,233,0)'); c.fillStyle = gr; c.fillRect(x, cy, w2, h * (0.3 + rr() * 0.28)); } });   // runs down from it
  const splats = []; for (let k = 0; k < 40; k++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: splT, transparent: true, depthWrite: false, opacity: 0, fog: false, side: THREE.DoubleSide })); m.visible = false; m.renderOrder = 4; g.add(m); splats.push({ m, t: 9 }); }
  let sk = 0;
  const splat = (x, y, size) => {
    const S = splats[sk]; sk = (sk + 1) % splats.length; const za = fz(x - 0.05), zb = fz(x + 0.05);
    S.m.position.set(x, y, fz(x) + 0.06); S.m.rotation.set(0, -Math.atan2(zb - za, 0.1), Math.random() * 6.28); S.t = 0; S.s = clamp(0.25 + size * 0.22, 0.25, 0.9); S.m.visible = true;
  };
  const splatStep = (dt) => { for (const S of splats) { if (S.t > 3.2) { if (S.m.visible) S.m.visible = false; continue; } S.t += dt;
    const k = S.s * (0.55 + 0.45 * Math.min(1, S.t / 0.08)); S.m.scale.set(k, k * (1 + 0.5 * smooth(0.3, 3, S.t)), 1); S.m.material.opacity = 0.9 * (1 - smooth(0.25, 3.0, S.t));
    if (S.t > 0.3) S.m.position.y -= 0.06 * dt; } };
  const kit = buildBridgeKit(g, ins, y0, zf, hw, H, fz);
  return { group: g, wheel, dropM, wipers, arc: ARC, splat, splatStep, kit };
}
// ---- what fills a ferry's wheelhouse: the screens on the console (two radars, the chart, the conning display), the
// instruments hung from the deckhead over the windows, the pitch levers and the thruster's joystick by the helm, two
// pilot chairs, the chart table aft under its lamp, a door in the after bulkhead, the lights in the deckhead
function buildBridgeKit(g, ins, y0, zf, hw, H, fz) {
  const canvasTex = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return { c, g: c.getContext('2d'), t }; };
  // a screen, and its bezel set just behind it along the way it faces (so the frame never covers the picture)
  const screen = (T, w, h, x, y, z, tilt) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: T.t, toneMapped: false })); m.position.set(x, y, z); m.rotation.x = tilt; g.add(m);
    const ny = -Math.sin(tilt), nz = Math.cos(tilt), b = ins(w + 0.06, h + 0.06, 0.04, 0x14181b, x - 0 * ny, y - ny * 0.03, z - nz * 0.03); b.rotation.x = tilt; return m; };
  const radar = canvasTex(256, 256), ecdis = canvasTex(256, 176), conn = canvasTex(256, 176), over = canvasTex(768, 96);
  // the screens, set into the console's sloping face, tilted up to the eye
  for (const [T, x, w, h] of [[radar, -3.3, 0.6, 0.6], [ecdis, -1.75, 0.68, 0.47], [conn, 1.75, 0.68, 0.47], [radar, 3.3, 0.6, 0.6]]) screen(T, w, h, x, y0 + 1.12, fz(x) + 0.95, -0.75);
  // the instruments over the windows, angled down to the helm
  { screen(over, 3.9, 0.36, 0, y0 + H - 0.36, fz(0) + 1.0, 0.5); ins(4.0, 0.08, 0.34, 0x1d2225, 0, y0 + H - 0.16, fz(0) + 0.95); }   // above the windows' heads, not in front of them
  // the pitch levers (port, starboard) and the bow thruster's joystick, on the console in front of the helm
  const levers = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(0.55 + s * 0.09, y0 + 0.93, fz(0.55) + 1.15); g.add(p);
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.26, 0.035), new THREE.MeshBasicMaterial({ color: 0x8a9296 })); h.position.y = 0.13; p.add(h);
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), new THREE.MeshBasicMaterial({ color: s < 0 ? 0xb01e1e : 0x1e8a3a })); k.position.y = 0.27; p.add(k); return p; });
  ins(0.32, 0.05, 0.24, 0x23292c, 0.55, y0 + 0.92, fz(0.55) + 1.15);
  const joy = new THREE.Group(); joy.position.set(1.05, y0 + 0.93, fz(1.05) + 1.15); g.add(joy);
  { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.16, 8), new THREE.MeshBasicMaterial({ color: 0x2a2f33 })); h.position.y = 0.08; joy.add(h); const k = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ color: 0x3a4146 })); k.position.y = 0.17; joy.add(k); }
  ins(0.14, 0.04, 0.14, 0x23292c, 1.05, y0 + 0.92, fz(1.05) + 1.15);
  // two pilot chairs on their pedestals, and the chart table aft with its lamp and the chart on it
  for (const [x, z] of [[1.6, zf + 2.4], [-2.7, zf + 2.4]]) {
    ins(0.12, 0.62, 0.12, 0x23292c, x, y0 + 0.31, z, false); ins(0.42, 0.06, 0.42, 0x23292c, x, y0 + 0.04, z, false);
    ins(0.56, 0.12, 0.52, 0x30353b, x, y0 + 0.68, z, false); ins(0.54, 0.62, 0.1, 0x30353b, x, y0 + 1.05, z + 0.24, false);
    for (const s of [-1, 1]) ins(0.06, 0.06, 0.42, 0x23292c, x + s * 0.3, y0 + 0.88, z + 0.02, false);
  }
  const tz = zf + 7.7; ins(1.7, 0.9, 0.95, 0x4f565c, -4.6, y0 + 0.45, tz, false); ins(1.74, 0.04, 0.99, 0x2a2f33, -4.6, y0 + 0.92, tz, false);
  ins(1.3, 0.005, 0.8, 0xd9d3bb, -4.6, y0 + 0.945, tz);
  ins(0.025, 0.5, 0.025, 0x2a2f33, -5.3, y0 + 1.2, tz - 0.35); { const sh = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.12, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x1c2124, side: THREE.DoubleSide })); sh.position.set(-5.15, y0 + 1.42, tz - 0.3); sh.rotation.z = -0.5; g.add(sh); }
  ins(0.9, 2.05, 0.05, 0x8d9396, 2.6, y0 + 1.04, zf + 8.79); ins(0.05, 0.05, 0.12, 0x3a4044, 2.25, y0 + 1.05, zf + 8.75);   // the door aft, and its handle
  for (let k = 0; k < 6; k++) ins(0.62, 0.02, 0.16, 0xe6ecee, -3.75 + (k % 3) * 3.75, y0 + H - 0.165, zf + 3.4 + Math.floor(k / 3) * 3.2);   // lights in the deckhead
  return { radar, ecdis, conn, over, levers, joy, echo: (() => { const c = document.createElement('canvas'); c.width = c.height = 256; return c; })(), sweep: 0, tA: 9, tB: 9, tC: 99 };
}
// ---- her lights: masthead lights on the radar mast and the funnel's mast, sidelights at the bridge wings, the sternlight; shown from dusk
function buildNavLights(motion) {
  const tex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const L = [], mk = (col, x, y, z, from, to) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); s.position.set(x, y, z); s.scale.setScalar(2.2); motion.add(s); L.push({ s, from, to }); };
  mk(0xfff6e8, 0, C.TOP + 2.85, -21.0, -112.5, 112.5); mk(0xfff6e8, 0, 24.0, 28.6, -112.5, 112.5);   // masthead lights, forward and aft
  mk(0xff3a2a, -8.2, C.TOP + 0.35, C.ZF7 + 1.6, -112.5, 0); mk(0x2aff6a, 8.2, C.TOP + 0.35, C.ZF7 + 1.6, 0, 112.5); mk(0xfff6e8, 0, C.DECK5 + 1.6, 49.6, 112.5, 247.5);
  return L;
}
// ---- her doors. The bow: the visor (built with the hull) lifts, then the ramp inside it, which is also the inner door, comes
// down to the linkspan. The stern: a door hinged at its foot that is its own ramp. Each is posed from 0 (shut) to 1 (open).
function buildDoors(motion, visor, frail) {
  const zS = C.VISOR, y0 = C.CAR_DECK, D = deckAt(zS), RW = C.BOW_W, RL = D - y0 - 0.5, steel = 0x8d9395, kerb = SHIPC.yellow;
  const faces = (pz, nz, edge) => [MAT(edge), MAT(edge), MAT(edge), MAT(edge), MAT(pz), MAT(nz)];   // a box's sides, its +z face, its -z face
  const part = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  // the bow ramp, hinged at the car deck's fore edge: standing in the opening when shut, its deck (green, kerbed in yellow) to the cars
  const ramp = new THREE.Group(); ramp.position.set(0, y0, zS - 0.02); motion.add(ramp);
  part(ramp, new THREE.BoxGeometry(RW, RL, 0.3), faces(0x4a6b52, 0xe4e0d4, steel), 0, RL / 2, -0.15);
  for (const s of [-1, 1]) part(ramp, new THREE.BoxGeometry(0.35, RL, 0.25), MAT(kerb), s * (RW / 2 - 0.18), RL / 2, 0.125);
  // the stern door, hinged at the foot of its opening in the transom: black outside like her hull, a steel ramp inside
  const SW = C.STERN_W - 0.1, SL = C.STERN_H, stern = new THREE.Group(); stern.position.set(0, y0 - 0.3, 49.5); motion.add(stern);
  part(stern, new THREE.BoxGeometry(SW, SL, 0.3), faces(SHIPC.black, steel, steel), 0, SL / 2, -0.15);
  for (const s of [-1, 1]) part(stern, new THREE.BoxGeometry(0.35, SL, 0.25), MAT(kerb), s * (SW / 2 - 0.18), SL / 2, -0.425);
  // how far each swings: the visor up 68 degrees, the ramp down to two below level, the stern door to five below
  const pose = (v, r, st) => { const e = (t) => t * t * (3 - 2 * t);
    visor.rotation.x = 68 * DEG * e(v); ramp.rotation.x = -92 * DEG * e(r); stern.rotation.x = 95 * DEG * e(st); frail.visible = v > 0.35; };
  pose(0, 0, 0);
  return { visor, ramp, stern, frail, pose };
}
// ---- the car deck: enclosed, from the bow door to the stern door; six lanes, the mezzanine down the starboard side
const CARS = [];
function buildCarDeck(motion) {
  const g = new THREE.Group(); motion.add(g);
  const y0 = C.CAR_DECK, y1 = C.CAR_DECK + C.deckH + 0.05, zA = C.VISOR + 0.02, zB = 49.15, half = 7.4;
  // its sides follow the hull's, a little inside it: full breadth amidships, narrowing to the bow door
  const halfAt = (z) => Math.max(1.5, Math.min(half, hullHB(z, y0) - 0.35, hullHB(z, y1) - 0.35));
  const flat = (c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
  const strip = (fn, c) => { const P = []; for (let z = zA; z < zB - 0.01; z += 1.5) { const z2 = Math.min(zB, z + 1.5); P.push(...fn(z, z2)); } const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const m = new THREE.Mesh(gg, flat(c)); g.add(m); return m; };
  const quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d];
  strip((z, z2) => quad([-halfAt(z), y0, z], [halfAt(z), y0, z], [halfAt(z2), y0, z2], [-halfAt(z2), y0, z2]), 0x5d6b5a);           // the deck
  strip((z, z2) => quad([-halfAt(z), y1, z], [halfAt(z), y1, z], [halfAt(z2), y1, z2], [-halfAt(z2), y1, z2]), 0x8d9294).castShadow = true;   // the deckhead (keeping the sun off the cars)
  for (const sd of [-1, 1]) strip((z, z2) => quad([sd * halfAt(z), y0, z], [sd * halfAt(z2), y0, z2], [sd * halfAt(z2), y1, z2], [sd * halfAt(z), y1, z]), 0xa7acad);
  const pl = (w, d, c, x, y, z, rx = -Math.PI / 2) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), flat(c)); m.rotation.x = rx; m.position.set(x, y, z); g.add(m); return m; };
  // its ends, either side of the openings that the bow ramp and the stern door shut
  for (const [z, ho, c] of [[zA, C.BOW_W / 2 + 0.1, 0x6e7476], [zB, C.STERN_W / 2, 0x4b5053]]) { const hw = halfAt(z); if (hw > ho + 0.05) for (const sd of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(hw - ho, y1 - y0), flat(c)); w.position.set(sd * (ho + hw) / 2, (y0 + y1) / 2, z); g.add(w); } }
  // lane lines and the lights along the deckhead
  for (let i = -2; i <= 2; i++) { const x = i * 2.45; let z0 = zA + 2; while (halfAt(z0) < Math.abs(x) + 0.3) z0 += 1; pl(0.1, zB - 2 - z0, 0xe2c23a, x, y0 + 0.01, (z0 + zB - 2) / 2); }
  for (let z = zA + 4; z < zB; z += 6) for (const x of [-4.9, 0, 4.9]) if (halfAt(z) > Math.abs(x) + 0.5) pl(0.25, 2.2, 0xf6fbff, x, y1 - 0.02, z, Math.PI / 2);
  // the mezzanine, lowered (cars on it), from amidships aft down the starboard side
  const mz0 = -12, mz1 = 30, my = y0 + 2.25;
  pl(half - 2.45, mz1 - mz0, 0x55605a, (2.45 + half) / 2, my, (mz0 + mz1) / 2); pl(half - 2.45, mz1 - mz0, 0x55605a, (2.45 + half) / 2, my - 0.12, (mz0 + mz1) / 2, Math.PI / 2);
  for (let z = mz0; z <= mz1; z += 6) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.25, 0.2), flat(0xe2c23a)); p.position.set(2.5, y0 + 1.12, z); g.add(p); }
  // the cars: instanced bodies, cabins and wheels; a few vans and lorries among them
  const rnd = mulberry(1998), spots = [];
  for (let lane = 0; lane < 6; lane++) { const x = -half + 1.22 + lane * 2.45; let z = zA + 3.5;
    // a car goes in only if the hull's sides clear it all along its length, and it stops short of the stern door
    // (the hull narrows aft: the outer lanes used to run on through the sides and the transom)
    const fits = (a, b) => { if (b > zB - 0.5) return false; for (let q = a; q < b + 0.25; q += 0.5) if (halfAt(Math.min(q, b)) < Math.abs(x) + 1.05) return false; return true; };
    while (z < zB && !fits(z, z + 4.8)) z += 0.5;
    for (;;) {
      const under = x > 2.45 && z > mz0 && z < mz1; let big = !under && (lane === 2 || lane === 3) && rnd() < 0.12, len = big ? 11 : 4.3 + rnd() * 0.5;
      if (big && !fits(z, z + len)) { big = false; len = 4.5; }
      if (!fits(z, z + len)) break;
      spots.push({ x, z: z + len / 2, y: y0, len, big, van: !big && rnd() < 0.15 }); z += len + 0.6;
    } }
  for (let lane = 4; lane < 6; lane++) { const x = -half + 1.22 + lane * 2.45; for (let z = mz0 + 2; z + 4.5 < mz1; z += 5.0) if (halfAt(z) >= Math.abs(x) + 1.05 && halfAt(z + 4.5) >= Math.abs(x) + 1.05) spots.push({ x, z: z + 2.3, y: my, len: 4.4, big: false, van: false }); }
  // two sets of cars, each one to a place: the set aboard, and the one that waits ashore for her and comes on as the
  // first drives off (each set's car of a place is the same shape: car, van or lorry)
  const n = spots.length, NI = n * 2, cols = [0xb8bcc0, 0x2a2e33, 0x7f1b1b, 0x1e3a66, 0xe6e6e2, 0x4a5257, 0x5d6b2a, 0x8a8f94, 0x1a1a1a, 0xa44a1c];
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.75, 1), MAT(0xffffff), NI), cab = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.55, 1), MAT(0x223039), NI);
  const wheels = new THREE.InstancedMesh(mergeGeos([[-0.86, -1], [0.86, -1], [-0.86, 1], [0.86, 1]].map(([x, s]) => new THREE.BoxGeometry(0.26, 0.55, 0.6).translate(x, 0.27, s * 0.33))), MAT(0x131313), NI);
  const ind = new THREE.InstancedMesh(mergeGeos([-1, 1].flatMap(sx => [-1, 1].map(sz => new THREE.BoxGeometry(0.28, 0.12, 0.08).translate(sx * 0.78, 0, sz * 0.5)))), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), NI);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), cc = new THREE.Color();
  spots.forEach((s, i) => {
    const h = s.big ? 3.6 : s.van ? 1.75 : 0.75, w = s.big ? 2.5 : s.van ? 1.95 : 1.8;
    body.setMatrixAt(i, m4.compose(p.set(s.x, s.y + 0.32 + h / 2, s.z), q, sc.set(w / 1.8, h / 0.75, s.len))); body.setColorAt(i, cc.setHex(s.big ? 0xd9dbd6 : cols[Math.floor(rnd() * cols.length)]));
    cab.setMatrixAt(i, m4.compose(p.set(s.x, s.y + 1.25, s.z + (s.big ? -s.len / 2 + 1.1 : 0.1)), q, sc.set(s.big ? 1.5 : s.van ? 0.01 : 1, s.big ? 4.2 : 1, s.big ? 2.0 : 2.1)));
    wheels.setMatrixAt(i, m4.compose(p.set(s.x, s.y, s.z), q, sc.set(w / 1.8, s.big ? 1.6 : 1, s.len * 0.8)));
    ind.setMatrixAt(i, m4.compose(p.set(s.x, s.y + 0.75 + (s.van ? 0.15 : 0), s.z), q, sc.set(w / 1.8, 1, s.len / 1.0 * 0.99))); ind.setColorAt(i, cc.setHex(0x6b4a1c));
    CARS.push({ i, slot: i, x: s.x, y: s.y, z: s.z, big: s.big, van: s.van, mezz: s.y > y0 + 1, yaw: 0, gone: false });
  });
  const zero = m4.makeScale(0, 0, 0).clone();
  spots.forEach((s, j) => { const i = j + n; for (const M of [body, cab, wheels, ind]) M.setMatrixAt(i, zero); body.setColorAt(i, cc.setHex(s.big ? 0xd9dbd6 : cols[Math.floor(rnd() * cols.length)])); ind.setColorAt(i, cc.setHex(0x6b4a1c));
    CARS.push({ i, slot: j, x: s.x, y: s.y, z: s.z, big: s.big, van: s.van, mezz: s.y > y0 + 1, yaw: 0, gone: true }); });
  // drawn whatever part of her is in view: three.js would otherwise judge all of them by one car's box at her middle,
  // and the cars driving ashore are far outside even her
  for (const m of [body, cab, wheels, ind]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.frustumCulled = false; g.add(m); }
  for (const m of [body, cab, wheels]) m.receiveShadow = true;
  // the glow of the lit indicators: one point per car, shown only while it flashes
  const gp = new Float32Array(NI * 3), ga = new Float32Array(NI);
  spots.forEach((s, i) => { gp.set([s.x, s.y + 0.9, s.z], i * 3); });
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gp, 3)); gg.setAttribute('aA', new THREE.BufferAttribute(ga, 1));
  const glow = new THREE.Points(gg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float aA; varying float vA; void main(){ vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aA > 0.0 ? 2600.0 / max(1.0, -mv.z) : 0.0; }',
    fragmentShader: 'varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; gl_FragColor = vec4(1.0, 0.66, 0.15, vA * (1.0 - r) * 0.7); }' }));
  glow.frustumCulled = false; g.add(glow);
  for (const z of [-15, 25]) { const L = new THREE.PointLight(0xf2f6ff, 0.9, 70, 1); L.position.set(0, y1 - 0.6, z); g.add(L); }
  // a car anywhere, facing anywhere (yaw 0: her bow), nosing up or down (pitch); or put away (show false). In her frame.
  const qy = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), off = new THREE.Vector3(), base = new THREE.Vector3();
  const place = (i, x, y, z, yaw, pitch, show) => {
    const s = spots[i % n], h = s.big ? 3.6 : s.van ? 1.75 : 0.75, w = s.big ? 2.5 : s.van ? 1.95 : 1.8, k = show === false ? 0 : 1;
    eu.set(pitch || 0, yaw || 0, 0); qy.setFromEuler(eu); base.set(x, y, z);
    const put = (M, ox, oy, oz, sx, sy, sz) => { off.set(ox, oy, oz).applyQuaternion(qy).add(base); M.setMatrixAt(i, m4.compose(off, qy, sc.set(sx * k, sy * k, sz * k))); M.instanceMatrix.needsUpdate = true; };
    put(body, 0, 0.32 + h / 2, 0, w / 1.8, h / 0.75, s.len);
    put(cab, 0, 1.25, s.big ? -s.len / 2 + 1.1 : 0.1, s.big ? 1.5 : s.van ? 0.01 : 1, s.big ? 4.2 : 1, s.big ? 2.0 : 2.1);
    put(wheels, 0, 0, 0, w / 1.8, s.big ? 1.6 : 1, s.len * 0.8);
    put(ind, 0, 0.75 + (s.van ? 0.15 : 0), 0, w / 1.8, 1, s.len * 0.99);
    gp[i * 3] = x; gp[i * 3 + 1] = y + 0.9; gp[i * 3 + 2] = z; gg.attributes.position.needsUpdate = true;
  };
  const paint = (i, hex) => { body.setColorAt(i, cc.setHex(hex)); body.instanceColor.needsUpdate = true; };
  return { group: g, ind, glow, ga, spots, place, paint, cols, geo: { y0, zA, zB, mz0, mz1, my, half, halfAt } };
}
