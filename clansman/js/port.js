// The ports: the linkspans at Oban and Castlebay, making her fast to one, and the cars off and on.
// A linkspan is a steel bridge hinged at the quay, its seaward end hung from two towers and raised or lowered to meet her
// ramp whatever the tide. Castlebay's is where OpenStreetMap has it: the spur off the pier, with its two dolphins at the tip.
// Oban's is not on the map; it is put at the head of the dredged pocket at the Railway Pier, where the ferry routes come
// ashore, along their line out. She may lie to either end-on: bow in, and the cars cross her bow ramp; stern in, her
// stern door. Ashore the cars leave by the road off the berth and wait for her in the marshalling lanes beside it.
'use strict';
const BERTHS = [
  { name: 'Oban', root: [63180, -20423], sea: 323.5, len: 26,
    out: [[63168, -20438], [63162, -20448], [63156, -20461], [63147, -20487], [63131, -20546], [63127, -20556], [63132, -20558], [63134, -20566], [63117, -20620]],
    join: [[63176, -20440]],
    lanes: [[[63172, -20468], [63162, -20482], [63155, -20499], [63139, -20549]], [[63174, -20470], [63166, -20483], [63159, -20495], [63142, -20549]],
      [[63177, -20473], [63171, -20479], [63166, -20488], [63160, -20504], [63148, -20544]]] },
  // she swings in the open water west of the berth (clear of the old pier's arm and of Kisimul Castle), and leaves past them on the same side
  { name: 'Castlebay', root: [-60152, 39909], tip: [-60145, 39868], swing: [-60185, 39745], outVia: [-60190, 39640],
    out: [[-60142, 39917], [-60138, 39917], [-60133, 39916], [-60126, 39912], [-60110, 39898], [-60098, 39882], [-60097, 39875], [-60089, 39854],
      [-60084, 39847], [-60076, 39841], [-60067, 39839], [-60056, 39840], [-60047, 39843], [-60038, 39850], [-60031, 39859], [-60024, 39874], [-60015, 39905]],
    join: [],
    lanes: [[[-60141, 39922], [-60130, 39920], [-60125, 39918], [-60109, 39904], [-60099, 39894]],
      [[-60139, 39925], [-60134, 39924], [-60128, 39922], [-60121, 39918], [-60098, 39898]],
      [[-60141, 39928], [-60136, 39928], [-60129, 39926], [-60119, 39921], [-60098, 39902]],
      [[-60140, 39932], [-60135, 39932], [-60127, 39930], [-60117, 39924], [-60097, 39906]]] },
];
const QUAY = 3.2;   // the quay's top above the sea, as the piers are drawn
const angGap = (a) => wrapA(a + Math.PI) - Math.PI;   // the shorter way round, -pi to pi
const toward = (v, t, r) => v < t ? Math.min(t, v + r) : Math.max(t, v - r);
for (const b of BERTHS) {   // the seaward bearing and the tip, from whichever the berth was given
  if (b.tip) { b.sea = Math.atan2(b.tip[0] - b.root[0], b.tip[1] - b.root[1]) / DEG; b.len = Math.hypot(b.tip[0] - b.root[0], b.tip[1] - b.root[1]); }
  const a = b.sea * DEG; b.dir = [Math.sin(a), Math.cos(a)]; b.side = [Math.cos(a), -Math.sin(a)];   // seaward, and to the right looking seaward
  b.tip = [b.root[0] + b.dir[0] * b.len, b.root[1] + b.dir[1] * b.len]; b.mid = [b.root[0] + b.dir[0] * b.len / 2, b.root[1] + b.dir[1] * b.len / 2];
  b.tipH = 2.6;
}
// her two ends: where the ramp's tip lies when it is down, in her frame (y up from the waterline, -z ahead)
const SHIP_END = { bow: { z: -45.11, y: 2.37, door: 'bow' }, stern: { z: 54.45, y: 1.87, door: 'stern' } };
const PORT = { moor: null, near: null, phase: '', agents: [], onSeq: [], rel: {}, t: 0, said: {}, built: false, set: 0, landed: 0, boarded: 0 };   // set: which of the two sets of cars is aboard
// where she lies at a berth, end-on: bow in (her bow to the quay), or stern in
function berthPose(b, end) {
  const psi = (end === 'bow' ? b.sea + 180 : b.sea) * DEG, f = [Math.sin(psi), Math.cos(psi)], z = SHIP_END[end].z;
  return { x: b.tip[0] + f[0] * z, y: b.tip[1] + f[1] * z, psi: wrapA(psi) };
}
// the ground a car drives on ashore: a quay, a pier or the berth's abutment at the quay's height, else the road
function surfaceAt(x, y) {
  for (const b of BERTHS) { const dx = x - b.root[0], dy = y - b.root[1], w = -(dx * b.dir[0] + dy * b.dir[1]), u = dx * b.side[0] + dy * b.side[1]; if (w >= -0.5 && w <= 7 && Math.abs(u) <= 5.2) return QUAY; }
  for (const t of WORLD.tiles.values()) for (const P of t.piers || []) if (inPoly(P, x, y)) return QUAY;
  return Math.max(groundAt(x, y), 1.4) + 0.12;
}
// keep the map's own pier from burying the linkspan: a pier outline that holds its middle is cut back to the quay's edge
function berthClip(x0, y0, pts) {
  const n = pts.length / 2; let P = []; for (let k = 0; k < n; k++) P.push([x0 + pts[k * 2], y0 + pts[k * 2 + 1]]);
  for (const b of BERTHS) {
    if (!inPoly(P, b.mid[0], b.mid[1])) continue;
    const d = (p) => (p[0] - b.root[0]) * b.dir[0] + (p[1] - b.root[1]) * b.dir[1], Q = [];
    for (let k = 0; k < P.length; k++) { const a = P[k], c = P[(k + 1) % P.length], da = d(a), dc = d(c);
      if (da <= 0) Q.push(a); if ((da < 0) !== (dc < 0)) { const t = da / (da - dc); Q.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]); } }
    P = Q;
  }
  const out = []; for (const [x, y] of P) out.push(x - x0, y - y0); return out;
}
// ---------- the linkspans ----------
function portBuild() {
  if (PORT.built) return; PORT.built = true;
  const steel = new THREE.MeshLambertMaterial({ color: 0x6f777b }), deckM = new THREE.MeshLambertMaterial({ color: 0x4c5254 }), yel = new THREE.MeshLambertMaterial({ color: 0xe3b81f }),
    conc = new THREE.MeshLambertMaterial({ color: 0x9a978e }), box = (w, h, d, m, x, y, z, par) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; par.add(o); return o; };
  for (const b of BERTHS) {
    const g = new THREE.Group(); g.position.set(b.root[0], QUAY, -b.root[1]); g.rotation.y = -b.sea * DEG; scene.add(g);   // -z: seaward
    const L = b.len, span = new THREE.Group(); g.add(span);
    box(8, 0.5, L, deckM, 0, -0.25, -L / 2, span);                                   // the deck
    for (const s of [-1, 1]) {
      box(0.45, 1.5, L, steel, s * 4.2, -0.6, -L / 2, span);                         // the side girders
      box(0.3, 0.3, L, yel, s * 3.85, 0.15, -L / 2, span);                           // kerbs
      box(0.07, 0.07, L, yel, s * 4.25, 1.15, -L / 2, span);                         // the handrail
      for (let z = 0; z <= L; z += 3) box(0.06, 1.0, 0.06, yel, s * 4.25, 0.65, -z, span);
    }
    for (let z = 2; z < L; z += 1.5) box(7.4, 0.04, 0.12, steel, 0, 0.02, -z, span);   // ribs across the deck, for the tyres' grip
    // the two towers by the tip, the beam across their tops, and the hangers down to the span
    const tz = -(L - 2), TH = 9;
    for (const s of [-1, 1]) { box(1.4, TH + 11, 1.4, steel, s * 5.6, (TH - 11) / 2, tz, g); box(1.5, 0.6, 1.5, yel, s * 5.6, TH - 0.3, tz, g); }
    box(12.6, 1.0, 1.2, steel, 0, TH + 0.5, tz, g);
    const hang = [-1, 1].map(s => box(0.12, 1, 0.12, steel, s * 4.2, 0, tz, g));
    // the abutment under its hinge
    box(10.4, QUAY + 8, 7.5, conc, 0, -(QUAY + 8) / 2, 3.5, g);
    Object.assign(b, { g, span, hang, tz, TH });
    linkspanPose(b);
  }
}
function linkspanPose(b) {
  const a = Math.asin(clamp((b.tipH - QUAY) / b.len, -0.5, 0.5)); b.span.rotation.x = a;
  const yTip = Math.sin(a) * (-b.tz) + 0.3;   // the span's side at the hangers, in the group's frame
  for (const h of b.hang) { const len = b.TH - yTip; h.scale.y = Math.max(0.1, len); h.position.y = yTip + len / 2; }
}
// ---------- making fast ----------
function portNear() {
  PORT.near = null; if (PORT.moor) return;
  const kn = Math.hypot(SH.u, SH.v) / KN;
  for (const b of BERTHS) {
    if (Math.hypot(SH.x - b.tip[0], SH.y - b.tip[1]) > 300) continue;
    for (const end of ['bow', 'stern']) {
      const T = berthPose(b, end), f = [Math.sin(SH.psi), Math.cos(SH.psi)], z = SHIP_END[end].z, tx = SH.x - f[0] * z, ty = SH.y - f[1] * z;
      const d = Math.hypot(tx - b.tip[0], ty - b.tip[1]), da = Math.abs(angGap(SH.psi - T.psi));
      if (d < 40 && da < 30 * DEG && kn < 1.5) { PORT.near = { b, end, d }; if (!PORT.said[b.name + end]) { PORT.said[b.name + end] = 1; uiLog(`Close enough to the linkspan at ${b.name}, ${end} in: L (or Lines) puts her lines ashore and the crew heave her in.`); } return; }
    }
  }
}
function portLines() {
  const M = PORT.moor;
  if (M) {
    if (PORT.phase === 'off' || PORT.phase === 'on') { uiLog('Not with cars crossing the ramp.', 'warn'); return; }
    const D = DOOR; if ((M.end === 'bow' ? D.v : D.s) > 0) { uiLog(`Shut the ${M.end === 'bow' ? 'bow' : 'stern door'} before she lets go.`, 'warn'); return; }
    PORT.moor = null; PORT.phase = ''; uiLog(`Let go at ${M.b.name}. She is yours.`); return;
  }
  if (!PORT.near) { uiLog('No linkspan near: stop her end-on to one (within about 40 m, under 1.5 kn) first.', 'warn'); return; }
  const { b, end } = PORT.near, T = berthPose(b, end);
  PORT.moor = { b, end, from: { x: SH.x, y: SH.y, psi: SH.psi }, to: T, t: 0, T: clamp(8 + PORT.near.d * 0.4, 8, 22), fast: false };
  if (SH.ap.on) apToggle(); setLevers(0, 0); setRudder(0); PORT.phase = '';
  uiLog(`Lines ashore at ${b.name}: the crew are heaving her in to the linkspan.`);
}
// called after each step of her physics: while she is fast, the lines hold her where she lies
function portHold() {
  const M = PORT.moor; if (!M) return;
  const k = smooth(0, 1, M.t / M.T), F = M.from, T = M.to;
  SH.x = lerp(F.x, T.x, k); SH.y = lerp(F.y, T.y, k); SH.psi = wrapA(F.psi + angGap(T.psi - F.psi) * k); SH.u = SH.v = SH.r = 0; SH.hit = 0; SH.ground = 0;
}
// a berth's start: lying at Castlebay, stern in, her stern door shut
function portAlongside(name, end) {
  const b = BERTHS.find(q => q.name === name), T = berthPose(b, end);
  PORT.moor = { b, end, from: T, to: T, t: 1, T: 1, fast: true }; return T;
}
// ---------- the cars: a path each, out or in, and every car keeping its distance ----------
// A path is a list of points, each in her frame (on her decks and ramps) or in the world's (the linkspan, the quay and
// the roads); the world's are brought into her frame as she lies, so a car on the ramp moves with her and one ashore
// does not. Cars go one stream each side, two abreast down the ramp and over the linkspan, single file ashore.
const _pm = new THREE.Matrix4(), _pv = new THREE.Vector3();
function node(x, y, z, w, v) { return { p: new THREE.Vector3(x, y, z), w, v }; }
function wnode(x, y, h, v) { return node(x, h, -y, true, v); }   // world: east, north, height
function lanePlan(sp) {
  const G = SHIP.deck.geo, lane = Math.round((sp.x + G.half - 1.22) / 2.45), port = sp.x < 0;
  return { lane, port, xs: port ? -1.25 : 1.2, mezz: sp.y > G.y0 + 1 };
}
// her part of a car's way from its place to the ramp's tip (the exit at e = -1 her bow, +1 her stern)
function deckPath(sp, end) {
  const G = SHIP.deck.geo, e = end === 'bow' ? -1 : 1, E = SHIP_END[end], P = lanePlan(sp), xs = P.xs, zDoor = e < 0 ? G.zA : G.zB, pts = [], V = 3.2;
  let z = sp.z; pts.push(node(sp.x, sp.y, z, false, V));
  if (P.mezz) {   // along the mezzanine to its end, and down its ramp to the car deck
    const zEnd = e < 0 ? G.mz0 + 1 : G.mz1 - 1; pts.push(node(sp.x, G.my, zEnd, false, 2.4)); z = zEnd + e * 9; pts.push(node(sp.x, G.y0, z, false, V));
  }
  const dx = Math.abs(sp.x - xs);
  if (dx > 0.3) {   // along its lane, then over into the stream's line well short of the door
    const J = Math.max(5, 2.2 * dx), zj = zDoor - e * (1 + J), ze = zDoor - e * 1;
    if ((zj - z) * e > 0) { pts.push(node(sp.x, G.y0, zj, false, V)); z = zj; }
    pts.push(node(xs, G.y0, (ze - z) * e > 0.5 ? ze : z + e * 3, false, V));
  }
  pts.push(node(xs, G.y0, zDoor, false, V));
  if (e > 0) pts.push(node(xs, G.y0 - 0.3, 49.5, false, V));   // the step down onto the stern door's hinge
  pts.push(node(xs, E.y, E.z, false, V));
  return pts;
}
// the world's part, from the linkspan's tip ashore along the road off the berth
function shorePath(b, xs) {
  const o = xs * sideSign(b), pts = [wnode(b.tip[0] + b.side[0] * o, b.tip[1] + b.side[1] * o, b.tipH, 3.2), wnode(b.root[0] + b.side[0] * o, b.root[1] + b.side[1] * o, QUAY, 4)];
  const land = [b.root[0] - b.dir[0] * 6.5, b.root[1] - b.dir[1] * 6.5]; pts.push(wnode(land[0], land[1], QUAY, 5));
  for (const [x, y] of b.out) pts.push(wnode(x, y, surfaceAt(x, y), 7));
  return pts;
}
// her starboard, seen from the quay: which side of the linkspan a stream on her starboard side takes
function sideSign(b) { const M = PORT.moor; return M && M.end === 'bow' ? -1 : 1; }   // bow in, her starboard is on the left looking seaward
function pathLen(pts, M) {
  let L = 0; pts[0].s = 0;
  for (let k = 1; k < pts.length; k++) { L += localOf(pts[k - 1], M, _a1).distanceTo(localOf(pts[k], M, _a2)); pts[k].s = L; }
  return L;
}
const _a1 = new THREE.Vector3(), _a2 = new THREE.Vector3(), _a3 = new THREE.Vector3(), _a4 = new THREE.Vector3();
function localOf(n, M, out) { return n.w ? out.copy(n.p).applyMatrix4(M) : out.copy(n.p); }
function pathAt(A, s, M, out) {
  const P = A.path; s = clamp(s, 0, A.L);
  while (A.k < P.length - 2 && P[A.k + 1].s < s) A.k++;
  while (A.k > 0 && P[A.k].s > s) A.k--;
  const a = P[A.k], b = P[A.k + 1], t = (s - a.s) / Math.max(1e-6, b.s - a.s);
  localOf(a, M, _a1); localOf(b, M, _a2); return out.copy(_a1).lerp(_a2, t);
}
function agentMake(i, path, kind, order) {
  return { i, path, kind, order, gate: 0, released: false, s: 0, v: 0, k: 0, L: pathLen(path, _pm), pos: new THREE.Vector3(), yaw: CARS[i].yaw || 0, pitch: 0, done: false, spawned: kind !== 'in' };
}
// the cars ashore off her, then the ones waiting for her, lane by lane
function portCycleStart() {
  const M = PORT.moor, b = M.b, end = M.end, e = end === 'bow' ? -1 : 1, D = SHIP.deck, n = D.spots.length; _pm.copy(SHIP.motion.matrixWorld).invert();
  PORT.agents = []; PORT.rel = { port: { last: null, t: -99 }, stbd: { last: null, t: -99 }, on: { last: null, t: -99 } };
  // off: in each stream the inner lane first, then the next out, the mezzanine last; in a lane the car nearest the door first
  const prio = (sp) => { const P = lanePlan(sp); return P.mezz ? 10 + P.lane : P.port ? 2 - P.lane : P.lane - 3; };
  const aboard = CARS.filter(c => !c.gone), by = { port: [], stbd: [] };
  for (const c of aboard) by[lanePlan(D.spots[c.slot]).port ? 'port' : 'stbd'].push(c);
  let order = 0;
  for (const k of ['port', 'stbd']) {
    by[k].sort((a, c) => prio(D.spots[a.slot]) - prio(D.spots[c.slot]) || (a.z - c.z) * -e);
    for (const c of by[k]) { const sp = D.spots[c.slot], A = agentMake(c.i, deckPath(sp, end).concat(shorePath(b, lanePlan(sp).xs)), 'off', order++); A.stream = k; PORT.agents.push(A); }
  }
  // on: the other set, about nine places in ten; the far ones (the mezzanine, the outer lanes, the end away from the door)
  // first, the two streams taken turn about, each car to the next lane of the queue ashore
  const other = PORT.set ? 0 : n, rnk = (sp) => { const P = lanePlan(sp); return P.mezz ? -10 : P.port ? -(2 - P.lane) * 2 : -(P.lane - 3) * 2; };
  const fill = []; for (let j = 0; j < n; j++) if (Math.random() < 0.88) fill.push(j);
  fill.sort((a, c) => rnk(D.spots[a]) - rnk(D.spots[c]) || (D.spots[a].z - D.spots[c].z) * e);
  const ps = fill.filter(j => lanePlan(D.spots[j]).port), ss = fill.filter(j => !lanePlan(D.spots[j]).port), seq = [];
  for (let k = 0; k < Math.max(ps.length, ss.length); k++) { if (ss[k] !== undefined) seq.push(ss[k]); if (ps[k] !== undefined) seq.push(ps[k]); }
  PORT.onSeq = seq.map((j, k) => {
    const sp = D.spots[j], lane = b.lanes[k % b.lanes.length], ashore = [];
    for (let q = lane.length - 1; q >= 0; q--) ashore.push(wnode(lane[q][0], lane[q][1], surfaceAt(lane[q][0], lane[q][1]), 6));
    const gate = ashore.length - 1;
    for (const [x, y] of b.join) ashore.push(wnode(x, y, surfaceAt(x, y), 4));
    ashore.push(wnode(b.root[0] - b.dir[0] * 6.5, b.root[1] - b.dir[1] * 6.5, QUAY, 4));
    const link = shorePath(b, lanePlan(sp).xs).slice(0, 2).reverse(), aboardP = deckPath(sp, end).reverse();
    CARS[j + other].yaw = 0;
    const A = agentMake(j + other, ashore.concat(link, aboardP), 'in', order++); A.gate = A.path[gate].s; A.lane = k % b.lanes.length; A.tail = lane[lane.length - 1];
    return A;
  });
  PORT.phase = aboard.length ? 'off' : 'on'; PORT.t = 0; PORT.landed = 0; PORT.boarded = 0; PORT.offN = aboard.length;
  uiLog(aboard.length ? `Cars coming off at ${b.name}: ${aboard.length} of them, two streams down the ${end === 'bow' ? 'bow ramp' : 'stern door'}.` : `The queue at ${b.name} is coming aboard over the ${end === 'bow' ? 'bow ramp' : 'stern door'}.`);
}
function portStep(dt) {
  if (!GAME.running) return;
  PORT.nAcc = (PORT.nAcc || 0) + dt; if (PORT.nAcc > 0.25) { PORT.nAcc = 0; portNear(); }
  const M = PORT.moor;
  if (M && !M.fast) { M.t += dt; if (M.t >= M.T) { M.fast = true; uiLog(`Made fast at ${M.b.name}. ${M.end === 'bow' ? 'Open the bow (B)' : 'Let the stern door down (N)'} and the cars will come off.`); } }
  // the linkspan's tip rises or falls to meet her ramp (a hydraulic pace), and back to rest when she has gone
  for (const b of BERTHS) {
    if (!b.span) continue; let want = 2.6;
    if (M && M.b === b && M.fast && (M.end === 'bow' ? DOOR.r : DOOR.s) > 0.9) { _pv.set(0, SHIP_END[M.end].y, SHIP_END[M.end].z); SHIP.motion.localToWorld(_pv); want = _pv.y; }
    const was = b.tipH; b.tipH = toward(b.tipH, want, 0.4 * dt); if (b.tipH !== was) linkspanPose(b);
  }
  if (M && M.fast && !PORT.phase && (M.end === 'bow' ? DOOR.r : DOOR.s) >= 1 && Math.abs(M.b.tipH - _pv.y) < 0.15) portCycleStart();   // the span down on her ramp
  // in steps of a quarter of a second at most, however fast the clock runs: a longer one let a car jump clean through
  // the gap it keeps to the one ahead, and once two overlap neither sees the other in front
  if (PORT.phase === 'off' || PORT.phase === 'on') { const n = Math.min(60, Math.ceil(dt / 0.25)); for (let k = 0; k < n && (PORT.phase === 'off' || PORT.phase === 'on'); k++) agentsStep(dt / n); }
}
function agentsStep(dt) {
  PORT.t += dt; const t = PORT.t, R = PORT.rel; _pm.copy(SHIP.motion.matrixWorld).invert();
  // let the next go: off, in each stream when the one before has gone 7 m; on, from the lanes' heads, one at a time
  if (PORT.phase === 'off') {
    for (const k of ['port', 'stbd']) { const r = R[k], next = PORT.agents.find(A => A.kind === 'off' && A.stream === k && !A.released);
      if (next && t - r.t > 1.0 && (!r.last || r.last.s > 7 || r.last.done)) { next.released = true; CARS[next.i].moving = true; r.last = next; r.t = t; } }
    if (PORT.agents.every(A => A.kind !== 'off' || A.done)) { PORT.phase = 'on'; uiLog(`All ${PORT.landed} ashore. The queue is coming aboard.`); }
  }
  // the queue: a car joins the back of its lane when there is room there (while she lands her cars, and after)
  for (const A of PORT.onSeq) {
    if (A.spawned) continue;
    if (PORT.onSeq.some(B => B.lane === A.lane && B.order < A.order && !B.spawned)) continue;
    if (PORT.onSeq.some(B => B.lane === A.lane && B.spawned && !B.done && B.s < 8)) continue;
    A.spawned = true; const c = CARS[A.i]; c.gone = false; c.moving = true; if (!SHIP.deck.spots[c.slot].big) SHIP.deck.paint(A.i, SHIP.deck.cols[Math.floor(Math.random() * SHIP.deck.cols.length)]);
    PORT.agents.push(A);
  }
  if (PORT.phase === 'on') {
    const r = R.on, next = PORT.onSeq.find(A => !A.released);
    if (next && next.spawned && next.s >= next.gate - 0.6 && t - r.t > 1.2 && (!r.last || r.last.s > r.last.gate + 9 || r.last.done)) { next.released = true; r.last = next; r.t = t; }
    if (PORT.onSeq.every(A => A.done)) { PORT.phase = 'done'; portLoaded(); return; }
  }
  const live = PORT.agents.filter(A => !A.done && A.spawned);
  // where each is, and which way it faces: along the chord across its wheelbase, so it turns smoothly through a corner
  for (const A of live) {
    pathAt(A, A.s, _pm, A.pos); pathAt(A, A.s - 1.4, _pm, _a4); const c2 = pathAt(A, A.s + 1.4, _pm, _a3);
    const dx = c2.x - _a4.x, dz = c2.z - _a4.z, dy = c2.y - _a4.y, h = Math.hypot(dx, dz);
    if (h > 0.05 && (A.released || A.kind === 'in')) { A.yaw = Math.atan2(-dx, -dz); A.pitch = Math.atan2(dy, h); }
    A.hx = -Math.sin(A.yaw); A.hz = -Math.cos(A.yaw);
  }
  // no car drives into the one ahead of it: it eases off over the last four metres and stops 1.8 m short (bumper to
  // bumper); if two each see the other, the one that went first has the way
  const room = (A, B) => { const dx = B.pos.x - A.pos.x, dz = B.pos.z - A.pos.z, f = dx * A.hx + dz * A.hz, l = Math.abs(dx * A.hz - dz * A.hx);
    return f > 0 && l < 2.1 && Math.abs(B.pos.y - A.pos.y) < 1.5 ? f - (spotLen(A) + spotLen(B)) / 2 - 1.8 : Infinity; };
  for (const A of live) {
    if (A.kind === 'off' && !A.released) continue;   // still parked
    // a car still parked or queueing holds up only the one queueing behind it in its own lane; a car on the move, anyone
    // (so no two can each be waiting for the other to go)
    let gap = Infinity;
    for (const B of live) { if (B === A || !(B.released || (A.kind === 'in' && !A.released && B.kind === 'in' && B.lane === A.lane))) continue;
      const g = room(A, B); if (g > 4) continue; if (room(B, A) < 4 && A.order < B.order) continue; gap = Math.min(gap, g); }
    const seg = A.path[Math.min(A.k + 1, A.path.length - 1)], vt = Math.min(seg.v || 3, Math.max(0, gap) * 1.5);
    A.v = gap <= 0 ? 0 : vt < A.v ? vt : toward(A.v, vt, 2.2 * dt);
    A.s += Math.min(A.v * dt, Math.max(0, gap));
    if (!A.released && A.s > A.gate) { A.s = A.gate; A.v = 0; }
    const c = CARS[A.i];
    if (A.s >= A.L - 0.05) {
      A.done = true; c.moving = false;
      if (A.kind === 'off') { c.gone = true; SHIP.deck.place(A.i, 0, -50, 0, 0, 0, false); PORT.landed++; continue; }
      PORT.boarded++; pathAt(A, A.L, _pm, A.pos); A.pitch = 0;
    }
    c.x = A.pos.x; c.y = A.pos.y; c.z = A.pos.z; c.yaw = A.yaw;
    SHIP.deck.place(A.i, A.pos.x, A.pos.y, A.pos.z, A.yaw, A.pitch, true);
  }
}
function spotLen(A) { return SHIP.deck.spots[CARS[A.i].slot].len; }
function portLoaded() {
  const D = SHIP.deck, n = D.spots.length, M = PORT.moor, to = M && M.b.name === 'Oban' ? 'Castlebay' : 'Oban';
  PORT.set = PORT.set ? 0 : n;
  for (const c of CARS) { c.moving = false; if (c.gone) continue; const s = D.spots[c.slot]; c.x = s.x; c.y = s.y; c.z = s.z; }
  alarmsInit(Math.floor(Math.random() * 1e6));
  uiLog(`All aboard: ${CARS.filter(c => !c.gone).length} cars for ${to}. ${M && M.end === 'bow' ? 'Shut the bow (B)' : 'Raise the stern door (N)'}, then L lets her go.`);
}
// a fresh start: the first set of cars in their places, facing the way they drove on (aft if she is bound for Castlebay,
// so there they drive straight off over her stern), the other set ashore and out of sight; the lines in; the linkspans at rest
function portReset(yaw) {
  Object.assign(PORT, { moor: null, near: null, phase: '', agents: [], onSeq: [], said: {}, set: 0, landed: 0, boarded: 0 });
  const D = SHIP.deck, n = D.spots.length;
  for (const c of CARS) { const s = D.spots[c.slot], on = c.i < n; Object.assign(c, { x: s.x, y: s.y, z: s.z, yaw, gone: !on, moving: false }); D.place(c.i, s.x, s.y, s.z, yaw, 0, on); }
  for (const b of BERTHS) { b.tipH = 2.6; if (b.span) linkspanPose(b); }
}
// may that door shut? not while cars are crossing it
function portDoorBusy(which) { const M = PORT.moor; return !!(M && M.end === which && (PORT.phase === 'off' || PORT.phase === 'on')); }
// an empty start: no cars aboard, every one of both sets ashore
function portEmpty() { for (const c of CARS) { c.gone = true; c.moving = false; SHIP.deck.place(c.i, 0, -50, 0, 0, 0, false); } }
// the same route run the other way: Castlebay to Oban
function routeReverse(R) { return R && { n: R.n.split(/\s+-\s+/).reverse().join(' - '), pts: R.pts.slice().reverse(), rev: true }; }
// ---------- the pilot: the last of the way in, and the first of the way out ----------
// An autopilot only holds a heading or a track; berthing is the master's (or a pilot's). Here the pilot takes her over
// once the track has her within 1,300 m of a port with a linkspan: at Castlebay she slows to a stop off the berth, swings
// round on her bow thruster and propellers and backs in, stern first; at Oban she lines up and comes in bow first. Made
// fast, her door at that end comes down and the cars start. From the berth, P has him shut her door, take her out (astern
// first if she lay bow in) and swing her onto the track for the other port, where the autopilot has her again. Anything
// she is given by hand (helm, levers, thrusters) and he hands her back.
const PILOT = { on: false, legs: [], k: 0, s: 0, v: 0, t: 0 };
const PILOT_KEYS = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyZ', 'KeyX', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
function berthFor(name) { return BERTHS.find(b => b.name === name); }
function berthEnd(b) { return b.name === 'Castlebay' ? 'stern' : 'bow'; }   // the drive-through: in over the bow at Oban, off over the stern at Castlebay
// a route from her nearest point on it to a point a distance short of its end: the points, the last with the way it runs there
function routeTail(R, x, y, short) {
  const P = R.pts, cum = [0]; for (let k = 1; k < P.length; k++) cum.push(cum[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
  const n = routeNearest(R, x, y), s0 = cum[n.k] + n.t * (cum[n.k + 1] - cum[n.k]), s1 = cum[cum.length - 1] - short, out = [[x, y]];
  if (s1 <= s0 + 20) return [[x, y, SH.psi]];
  for (let k = n.k + 1; k < P.length && cum[k] < s1; k++) out.push([P[k][0], P[k][1]]);
  let k = 1; while (k < cum.length - 1 && cum[k] < s1) k++;
  const a = P[k - 1], b = P[k], t = (s1 - cum[k - 1]) / Math.max(1e-6, cum[k] - cum[k - 1]);
  out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[0] - a[0], b[1] - a[1])]);
  return out;
}
function legPath(pts, dir, vMax, vEnd) {
  const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  return { type: 'path', pts, cum, L: cum[cum.length - 1], dir, vMax, vEnd };
}
function legAt(L, s) {
  s = clamp(s, 0, L.L); let k = 1; while (k < L.cum.length - 1 && L.cum[k] < s) k++;
  const a = L.pts[k - 1], b = L.pts[k], t = (s - L.cum[k - 1]) / Math.max(1e-6, L.cum[k] - L.cum[k - 1]); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
// a smooth way from where she is, heading as she heads, to a point she must reach heading a given way
function bezier(x0, y0, h0, x3, y3, h3, n = 60) {
  const D = Math.hypot(x3 - x0, y3 - y0) * 0.4, x1 = x0 + Math.sin(h0) * D, y1 = y0 + Math.cos(h0) * D, x2 = x3 - Math.sin(h3) * D, y2 = y3 - Math.cos(h3) * D, P = [];
  for (let k = 0; k <= n; k++) { const t = k / n, u = 1 - t; P.push([u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3]); }
  return P;
}
function pilotGo(legs, msg) { Object.assign(PILOT, { on: true, legs, k: 0, s: 0, t: 0, v: Math.max(0, SH.u) }); GAME.touched = false; SH.ap.on = true; SH.ap.track = false; $('bAP').classList.add('on'); if (msg) uiLog(msg); }
function pilotOff(msg) { if (!PILOT.on) return; PILOT.on = false; SH.ap.on = false; $('bAP').classList.remove('on'); SH.btOut = 0; if (msg) uiLog(msg, 'warn'); }
// in: from the track to the berth
function pilotIn(b) {
  const end = berthEnd(b), C = berthPose(b, end), f = [Math.sin(C.psi), Math.cos(C.psi)], legs = [];
  // along the track itself till 330 m short of its end (it keeps her in the fairway: at Castlebay, well clear of Kisimul
  // Castle), then a smooth turn to where she stops or lines up
  const way = (P, h) => { const T = routeTail(NAV.route, SH.x, SH.y, 330), [lx, ly, lh] = T.pop(); return T.concat(bezier(lx, ly, lh, P[0], P[1], h)); };
  if (end === 'bow') {   // lined up 160 m out along the linkspan's line, then straight in, slowing to a stop on it
    const P = [C.x - f[0] * 160, C.y - f[1] * 160];
    legs.push(legPath(way(P, C.psi), 1, 3.2, 1.6), legPath([P, [C.x, C.y]], 1, 1.6, 0));
  } else {               // to a stop 90 m off, her bow to the quay; round on the spot; then astern on to the linkspan
    // then sideways on her bow thruster and propellers, her head held, to 55 m off on the linkspan's line, and straight astern
    const P = b.swing || [C.x + f[0] * 90, C.y + f[1] * 90], A = [C.x + f[0] * 55, C.y + f[1] * 55], crab = legPath([P, A], -1, 0.6, 0); crab.hdg = C.psi;
    legs.push(legPath(way(P, C.psi + Math.PI), 1, 3.2, 0), { type: 'turn', x: P[0], y: P[1], psi0: C.psi + Math.PI, dpsi: Math.PI }, crab, legPath([A, [C.x, C.y]], -1, 0.8, 0));
  }
  legs.push({ type: 'do', fn: () => {
    PORT.moor = { b, end, from: C, to: C, t: 1, T: 1, fast: true }; PORT.phase = ''; pilotOff();
    uiLog(`Made fast at ${b.name}: the pilot has her alongside. ${end === 'bow' ? 'Opening the bow' : 'Letting the stern door down'} for the cars.`);
    doorCmd(end); } });
  pilotGo(legs, `The pilot has her for the berth at ${b.name}: ${end === 'bow' ? 'lining her up to go in bow first' : 'she will swing off the berth and go in stern first'}. Any helm, lever or thruster and she is yours again.`);
}
// out: from the berth to the track for the other port
function pilotOut() {
  const M = PORT.moor; if (!M || !M.fast) return false;
  if (PORT.phase === 'off' || PORT.phase === 'on') { uiLog('Not with cars crossing the ramp: the pilot takes her out when they are all aboard.', 'warn'); return true; }
  const b = M.b, end = M.end, C = berthPose(b, end), f = [Math.sin(C.psi), Math.cos(C.psi)], base = routeFind(/^Oban - Castlebay$/);
  const R = b.name === 'Castlebay' ? routeReverse(base) : base; if (!R) return false;
  const legs = [{ type: 'do', fn: () => { if (end === 'bow' ? DOOR.bow : DOOR.stern) doorCmd(end); } },
    { type: 'wait', cond: () => (end === 'bow' ? DOOR.v + DOOR.r : DOOR.s) <= 0 },
    { type: 'do', fn: () => { PORT.moor = null; PORT.phase = ''; uiLog(`Lines let go at ${b.name}.`); } }];
  let Q;
  if (end === 'bow') { Q = [C.x - f[0] * 170, C.y - f[1] * 170]; legs.push(legPath([[C.x, C.y], Q], -1, 1.0, 0)); }
  else if (b.outVia) { Q = b.outVia; const n = routeNearest(R, Q[0], Q[1]), k = Math.min(n.k + 1, R.pts.length - 1); legs.push(legPath(bezier(C.x, C.y, C.psi, Q[0], Q[1], Math.atan2(R.pts[k][0] - Q[0], R.pts[k][1] - Q[1])), 1, 2.4, 2.4)); }
  else { Q = [C.x + f[0] * 130, C.y + f[1] * 130]; legs.push(legPath([[C.x, C.y], Q], 1, 2.4, 2.4)); }
  const trackHdg = () => { const n = routeNearest(R, Q[0], Q[1]), k = Math.min(n.k + 1, R.pts.length - 1); return Math.atan2(R.pts[k][0] - Q[0], R.pts[k][1] - Q[1]); };
  if (end === 'bow') legs.push({ type: 'turn', x: Q[0], y: Q[1], psi0: C.psi, dpsi: angGap(trackHdg() - C.psi) });
  legs.push({ type: 'do', fn: () => { pilotOff(); NAV.route = R; R.slowed = false; SH.ap = { on: true, set: Math.round(SH.psi / DEG), track: true }; $('bAP').classList.add('on');
    setLevers(0.7, 0.7); SH.pitch = [0.5, 0.5]; uiLog(`Clear of ${b.name}: the autopilot has her on the track for ${routeDest(R)}.`); } });
  pilotGo(legs, `The pilot is taking her out of ${b.name}: ${end === 'bow' ? 'the bow shut, then astern off the berth and round' : 'the stern door up, then ahead off the berth'}.`);
  return true;
}
// one step of his: called after each step of her physics, so the sea still heaves and rolls her
function pilotStep(dt) {
  if (!PILOT.on) return;
  if (GAME.touched || SH.bt || PILOT_KEYS.some(k => GAME.keys.has(k))) { pilotOff('She is yours: the pilot has handed her back.'); return; }
  const L = PILOT.legs[PILOT.k]; if (!L) { pilotOff(); return; }
  const next = () => { PILOT.k++; PILOT.s = 0; PILOT.t = 0; };
  if (L.type === 'do') { next(); L.fn(); return; }
  if (L.type === 'wait') { if (L.cond()) next(); return; }
  if (L.type === 'turn') {   // round on the spot: the bow thruster and the propellers, one ahead and one astern
    PILOT.t += dt; const T = Math.max(25, Math.abs(L.dpsi) / (2.4 * DEG)), k = smooth(0, 1, PILOT.t / T), k2 = smooth(0, 1, (PILOT.t + dt) / T), sg = Math.sign(L.dpsi);
    SH.x = L.x; SH.y = L.y; SH.psi = wrapA(L.psi0 + L.dpsi * k); SH.u = SH.v = 0; SH.ground = 0; SH.hit = 0; SH.r = L.dpsi * (k2 - k) / dt; SH.btOut = sg * 0.85 * (k < 0.95 ? 1 : 0); setLevers(0.25 * sg, -0.25 * sg);
    if (PILOT.t >= T) next(); return;
  }
  // along a way, ahead or astern: easing up to its pace, and down to its last pace in good time (0.035 m/s²)
  const rem = L.L - PILOT.s, vt = Math.min(L.vMax, Math.sqrt(L.vEnd * L.vEnd + 2 * 0.035 * rem));
  PILOT.v = Math.min(PILOT.v + 0.08 * dt, vt); if (rem < 0.3 && L.vEnd === 0) PILOT.v = Math.min(PILOT.v, rem * 0.5 + 0.02);
  PILOT.s = Math.min(L.L, PILOT.s + PILOT.v * dt);
  const [x, y] = legAt(L, PILOT.s), a = legAt(L, PILOT.s - 3), b = legAt(L, PILOT.s + 3), mv = Math.atan2(b[0] - a[0], b[1] - a[1]), hd = L.hdg ?? mv + (L.dir < 0 ? Math.PI : 0);
  const was = SH.psi, rel = mv - hd; SH.x = x; SH.y = y; SH.psi = wrapA(hd); SH.u = PILOT.v * Math.cos(rel); SH.v = PILOT.v * Math.sin(rel); SH.r = dt > 0 ? angGap(SH.psi - was) / dt : 0; SH.btOut = 0; SH.ground = 0; SH.hit = 0;   // crabbing: some of her way is sideways
  const lv = Math.sign(SH.u || L.dir) * clamp(0.08 + Math.abs(SH.u) / 7, 0, 0.75); setLevers(lv, lv); if (L.hdg !== undefined) SH.btOut = clamp(SH.v * 2, -0.8, 0.8);
  if (PILOT.s >= L.L - 0.01) next();
}
