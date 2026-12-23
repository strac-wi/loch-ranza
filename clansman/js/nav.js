// Navigation: the chart in the corner, the ferry routes and the autopilot's track along one, the berths, and her keel
// and hull meeting the ground and the piers.
'use strict';
const NAV = { chart: null, chartImg: null, zoom: 1, zooms: [2500, 6000, 15000, 40000], route: null, routes: [], berths: [], piers: [] };
// ---------- the chart: the overview's land and depths, the routes, the marks, and her ----------
function chartInit() {
  const O = WORLD.ov, c = document.createElement('canvas'); c.width = O.w; c.height = O.h; const g = c.getContext('2d'), im = g.createImageData(O.w, O.h);
  for (let j = 0; j < O.h; j++) for (let i = 0; i < O.w; i++) {
    const h = O.H[j * O.w + i], k = ((O.h - 1 - j) * O.w + i) * 4, d = clamp(-h / 60, 0, 1);
    const col = h > 0 ? [206, 192, 140] : d < 0.17 ? [150, 196, 214] : [lerp(196, 120, d), lerp(222, 170, d), lerp(232, 205, d)];
    im.data[k] = col[0]; im.data[k + 1] = col[1]; im.data[k + 2] = col[2]; im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0); NAV.chartImg = c; NAV.chart = $('chart').getContext('2d');
  mapXInit();
  NAV.routes = ((WORLD.meta.features || {}).routes || []).map(r => ({ n: r.n || '', pts: Array.from({ length: r.pts.length / 2 }, (_, k) => [r.pts[k * 2], r.pts[k * 2 + 1]]) }));
}
// the chart drawn into a canvas: centred on (cx, cy), span metres across its shorter side. The big one, zoomed in, has
// the roads, piers and buildings too, the linkspans, and the places' names
function chartPaint(g, W, H, cx, cy, span, big) {
  const s = Math.min(W, H) / span, O = WORLD.ov, u = big ? MAPX.u : 1;
  const toC = (x, y) => [W / 2 + (x - cx) * s, H / 2 - (y - cy) * s];
  g.fillStyle = '#9cc4d4'; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = true;
  const [ix, iy] = toC(O.x0, O.y0 + O.h * O.step); g.drawImage(NAV.chartImg, ix, iy, O.w * O.step * s, O.h * O.step * s);
  if (big && span < 6000 && NAV.feat) {   // close in: the roads, piers and buildings about the view
    const M = WORLD.meta, T = M.tile, hw = W / s / 2, hh = H / s / 2, i0 = Math.floor((cx - hw - M.box[0]) / T), i1 = Math.floor((cx + hw - M.box[0]) / T), j0 = Math.floor((cy - hh - M.box[1]) / T), j1 = Math.floor((cy + hh - M.box[1]) / T);
    const path = (x0, y0, pts) => { g.beginPath(); for (let k = 0; k < pts.length; k += 2) { const [px, py] = toC(x0 + pts[k], y0 + pts[k + 1]); k ? g.lineTo(px, py) : g.moveTo(px, py); } };
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const F = NAV.feat['T_' + i + '_' + j]; if (!F) continue; const x0 = M.box[0] + i * T, y0 = M.box[1] + j * T;
      g.strokeStyle = '#8c8a82'; g.lineCap = g.lineJoin = 'round';
      for (const [w, pts] of F.r || []) { g.lineWidth = Math.max(1 * u, w * s); path(x0, y0, pts); g.stroke(); }
      g.fillStyle = '#b9b6ad'; for (const [, pts] of F.p || []) { path(x0, y0, pts); g.closePath(); g.fill(); }
      if (span < 3000) { g.fillStyle = '#7c6f66'; for (const [, , pts] of F.b || []) { path(x0, y0, pts); g.closePath(); g.fill(); } }
    }
  }
  g.lineWidth = 1.5 * u; g.setLineDash([5 * u, 4 * u]); g.strokeStyle = 'rgba(160,40,120,0.8)';
  for (const r of NAV.routes) { g.beginPath(); r.pts.forEach(([x, y], k) => { const p = toC(x, y); k ? g.lineTo(...p) : g.moveTo(...p); }); g.stroke(); }
  g.setLineDash([]);
  if (NAV.route) { g.strokeStyle = 'rgba(200,0,140,0.95)'; g.lineWidth = 2.2 * u; g.beginPath(); NAV.route.pts.forEach(([x, y], k) => { const p = toC(x, y); k ? g.lineTo(...p) : g.moveTo(...p); }); g.stroke(); }
  for (const M of MARKS) { const [px, py] = toC(M.m.x, M.m.y); if (px < -5 || py < -5 || px > W + 5 || py > H + 5) continue; const c = markColours(M.m); g.fillStyle = '#' + (c[0] || 0x888888).toString(16).padStart(6, '0'); g.beginPath(); g.arc(px, py, (M.lamp ? 3 : 2.2) * u, 0, 7); g.fill(); }
  if (big) {
    for (const b of BERTHS) { const [ax, ay] = toC(b.root[0], b.root[1]), [bx, by] = toC(b.tip[0], b.tip[1]); g.strokeStyle = '#e3b81f'; g.lineWidth = Math.max(3 * u, 8 * s); g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); }
    g.font = `${Math.round(12 * u)}px "IBM Plex Mono", monospace`; g.textAlign = 'center';
    const minK = span > 40000 ? ['city', 'town'] : span > 12000 ? ['city', 'town', 'village'] : null;
    for (const p of (WORLD.meta.features || {}).places || []) {
      if (minK && !minK.includes(p.k)) continue; const [px, py] = toC(p.x, p.y); if (px < -60 || py < -20 || px > W + 60 || py > H + 20) continue;
      g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillText(p.n, px + 1 * u, py + 1 * u); g.fillStyle = '#2a3238'; g.fillText(p.n, px, py); }
    g.textAlign = 'left';
  }
  // her, to scale once she is big enough to see, else a triangle
  const [sx, sy] = toC(SH.x, SH.y); g.save(); g.translate(sx, sy); g.rotate(SH.psi); g.fillStyle = '#d42c22'; g.strokeStyle = '#111'; g.lineWidth = 1 * u;
  const L = Math.max(10 * u, 99 * s), B = Math.max(5 * u, 15.8 * s); g.beginPath(); g.moveTo(0, -L / 2); g.lineTo(B / 2, -L / 4); g.lineTo(B / 2, L / 2); g.lineTo(-B / 2, L / 2); g.lineTo(-B / 2, -L / 4); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = 'rgba(20,20,20,0.6)'; g.beginPath(); g.moveTo(0, -L / 2); g.lineTo(0, -L / 2 - 30 * u); g.stroke(); g.restore();
  const bar = span / 1852, txt = (bar < 3 ? bar.toFixed(1) : bar.toFixed(0)) + ' nm across';
  g.fillStyle = 'rgba(10,17,21,0.75)'; g.fillRect(0, H - 18 * u, (big ? 130 : 70) * u, 18 * u); g.fillStyle = '#dbe6eb'; g.font = `${Math.round(11 * u)}px "IBM Plex Mono", monospace`; g.fillText(big ? txt : (span / 1852).toFixed(span < 3000 ? 1 : 0) + ' nm', 6 * u, H - 5 * u);
}
function chartDraw() {
  const g = NAV.chart; if (!g || !NAV.chartImg) return;
  if (!document.body.classList.contains('chartOff')) chartPaint(g, g.canvas.width, g.canvas.height, SH.x, SH.y, NAV.zooms[NAV.zoom], false);
  if (MAPX.open) mapXDraw();
}
// ---------- the big chart: tap the corner one. Drag it about, pinch, scroll or + and - to zoom; it follows her till dragged ----------
const MAPX = { open: false, cx: 0, cy: 0, span: 6000, follow: true, u: 1, ptrs: new Map() };
function mapXSize() { const c = $('mapXC'), r = c.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 3); c.width = Math.max(50, Math.round(r.width * dpr)); c.height = Math.max(50, Math.round(r.height * dpr)); MAPX.u = dpr; }
function mapXDraw() { const c = $('mapXC'); if (MAPX.follow) { MAPX.cx = SH.x; MAPX.cy = SH.y; } chartPaint(c.getContext('2d'), c.width, c.height, MAPX.cx, MAPX.cy, MAPX.span, true); }
function mapXOpen(on) { MAPX.open = on; $('mapX').hidden = !on; if (on) { MAPX.follow = true; $('mxCentre').classList.add('on'); MAPX.span = NAV.zooms[NAV.zoom] * 1.5; mapXSize(); mapXDraw(); } }
function mapXZoom(f, px, py) {   // about a point on the canvas (its pixels), or the middle
  const c = $('mapXC'), m = MAPX.span / Math.min(c.width, c.height), ns = clamp(MAPX.span * f, 400, 250000), nm = ns / Math.min(c.width, c.height);
  if (px !== undefined && !MAPX.follow) { MAPX.cx += (px - c.width / 2) * (m - nm); MAPX.cy -= (py - c.height / 2) * (m - nm); }
  MAPX.span = ns; mapXDraw();
}
function mapXInit() {
  const c = $('mapXC');
  $('chart').onclick = () => mapXOpen(true); $('mxClose').onclick = () => mapXOpen(false);
  // the corner chart folds away (and stays folded next time) to leave the view clear
  const fold = (off) => { document.body.classList.toggle('chartOff', off); const b = $('bChartTog'); b.textContent = off ? 'Chart' : '–'; b.title = b.ariaLabel = off ? 'Show the chart' : 'Hide the chart'; try { localStorage.setItem('clansman.chartOff', off ? '1' : ''); } catch (e) { } };
  let off0 = false; try { off0 = localStorage.getItem('clansman.chartOff') === '1'; } catch (e) { } fold(off0);
  $('bChartTog').onclick = () => fold(!document.body.classList.contains('chartOff'));
  $('mxCentre').onclick = () => { MAPX.follow = true; $('mxCentre').classList.add('on'); mapXDraw(); };
  $('mxIn').onclick = () => mapXZoom(1 / 1.6); $('mxOut').onclick = () => mapXZoom(1.6);
  addEventListener('keydown', (e) => { if (MAPX.open && e.code === 'Escape') mapXOpen(false); });
  addEventListener('resize', () => { if (MAPX.open) { mapXSize(); mapXDraw(); } });
  c.addEventListener('wheel', (e) => { e.preventDefault(); const r = c.getBoundingClientRect(), k = c.width / r.width; mapXZoom(Math.exp(e.deltaY * 0.0015), (e.clientX - r.left) * k, (e.clientY - r.top) * k); }, { passive: false });
  c.addEventListener('pointerdown', (e) => { try { c.setPointerCapture(e.pointerId); } catch (x) { } MAPX.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
  c.addEventListener('pointermove', (e) => {
    const P = MAPX.ptrs; if (!P.has(e.pointerId)) return;
    const r = c.getBoundingClientRect(), k = c.width / r.width, m = MAPX.span / Math.min(c.width, c.height) * k;
    if (P.size === 1) { const p = P.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y; if (MAPX.follow && Math.hypot(dx, dy) < 3) return;
      if (MAPX.follow) { MAPX.follow = false; $('mxCentre').classList.remove('on'); } MAPX.cx -= dx * m; MAPX.cy += dy * m; }
    else if (P.size === 2) { const [a, b] = [...P.entries()], o = a[0] === e.pointerId ? b[1] : a[1], p = P.get(e.pointerId), d0 = Math.hypot(p.x - o.x, p.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y);
      if (d0 > 10 && d1 > 10) mapXZoom(d0 / d1, ((e.clientX + o.x) / 2 - r.left) * k, ((e.clientY + o.y) / 2 - r.top) * k); }
    P.set(e.pointerId, { x: e.clientX, y: e.clientY }); mapXDraw();
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(ev, (e) => MAPX.ptrs.delete(e.pointerId));
  featAll().then(F => { NAV.feat = F; if (typeof groundDetailCheck === 'function') groundDetailCheck(); });
}
// ---------- the routes: one picked by name, followed by the autopilot ----------
const OBAN = [63178, -20520];   // the ferry terminal at Oban's Railway Pier, in the world's frame
function routeFind(re) {
  const cands = NAV.routes.filter(r => re.test(r.n)); if (!cands.length) return null;
  // the longest piece of a route with that name, run from its Oban end
  const r = cands.sort((a, b) => b.pts.length - a.pts.length)[0], d = (p) => Math.hypot(p[0] - OBAN[0], p[1] - OBAN[1]);
  if (d(r.pts[0]) > d(r.pts[r.pts.length - 1])) r.pts.reverse();
  return r;
}
// the track-following autopilot: steer for a point a few ship-lengths ahead along the route, from her nearest point on it
function routeSteer() {
  const R = NAV.route; if (!R || !SH.ap.track || PILOT.on) return;
  // near a port with a linkspan, the pilot takes her in
  { const B = berthFor(routeDest(R)); if (B && routeToGo(R, SH.x, SH.y) < 1300) { pilotIn(B); return; } }
  // the last mile in: the clock back to real time, and her pitch eased to dead slow, which brings her from her service
  // speed to six knots in 800 m or so and holds her at about five (once)
  if (!R.slowed && routeToGo(R, SH.x, SH.y) < 1852) { R.slowed = true;
    if (GAME.warp > 1) { GAME.warp = 1; setT($('bWarp'), 'Time ×1'); }
    if (Math.max(SH.lever[0], SH.lever[1]) > 0.1) setLevers(Math.min(SH.lever[0], 0.1), Math.min(SH.lever[1], 0.1));
    uiLog(`A mile to ${routeDest(R)}: the clock is back to real time and the autopilot has eased her to dead slow.`, 'warn'); }
  let { k, t } = routeNearest(R, SH.x, SH.y), ahead = 450, x = 0, y = 0;
  while (k < R.pts.length - 1) { const [ax, ay] = R.pts[k], [bx, by] = R.pts[k + 1], l = Math.hypot(bx - ax, by - ay), rem = l * (1 - t); if (rem >= ahead) { const f = t + ahead / l; x = ax + (bx - ax) * f; y = ay + (by - ay) * f; break; } ahead -= rem; k++; t = 0; x = bx; y = by; }
  if (k >= R.pts.length - 1) { [x, y] = R.pts[R.pts.length - 1]; if (Math.hypot(SH.x - x, SH.y - y) < 600) { SH.ap.track = false; uiLog('End of the track: the autopilot holds her heading. Take her in by hand.', 'warn'); return; } }
  SH.ap.set = wrapA(Math.atan2(x - SH.x, y - SH.y) / DEG, 360);
}
// her nearest point on a route: the leg (k), how far along it (t, 0 to 1), and how far off it she is
function routeNearest(R, x, y) {
  let best = 1e18, bk = 0, bt = 0;
  for (let k = 0; k < R.pts.length - 1; k++) { const [ax, ay] = R.pts[k], [bx, by] = R.pts[k + 1], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1, t = clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1), px = ax + dx * t, py = ay + dy * t, d = (x - px) ** 2 + (y - py) ** 2; if (d < best) { best = d; bk = k; bt = t; } }
  return { k: bk, t: bt, off: Math.sqrt(best) };
}
// what is left of a route, in metres, from her nearest point on it to its end
function routeToGo(R, x, y) {
  const { k, t } = routeNearest(R, x, y); let s = 0;
  for (let i = k; i < R.pts.length - 1; i++) { const [ax, ay] = R.pts[i], [bx, by] = R.pts[i + 1], l = Math.hypot(bx - ax, by - ay); s += i === k ? l * (1 - t) : l; }
  return s;
}
// the point a distance along a route (from its end, if the distance is negative), and the way the route runs there
function routeAt(R, d) {
  const P = R.pts; let L = 0; for (let k = 0; k < P.length - 1; k++) L += Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]);
  let need = clamp(d < 0 ? L + d : d, 0, L);
  for (let k = 0; k < P.length - 1; k++) { const [ax, ay] = P[k], [bx, by] = P[k + 1], l = Math.hypot(bx - ax, by - ay);
    if (need <= l || k === P.length - 2) { const f = l ? Math.min(1, need / l) : 0; return { x: ax + (bx - ax) * f, y: ay + (by - ay) * f, psi: Math.atan2(bx - ax, by - ay) }; }
    need -= l; }
  return { x: P[0][0], y: P[0][1], psi: 0 };
}
// where a route goes: the last part of its name ("Oban - Castlebay" goes to Castlebay)
function routeDest(R) { const n = (R && R.n) || ''; return n.split(/\s+-\s+/).pop() || 'end'; }
// ---------- the ground and the piers against her hull ----------
const HULL_PTS = [[47.5, 0], [40, 5], [40, -5], [25, 7.7], [25, -7.7], [0, 7.9], [0, -7.9], [-25, 7.9], [-25, -7.9], [-47, 6.9], [-47, -6.9], [-49.5, 0]];
function pierAdd(rec, F) { if (!F || !F.p) return; rec.piers = F.p.map(([kind, pts]) => { const P = []; for (let k = 0; k < pts.length; k += 2) P.push([rec.x0 + pts[k], rec.y0 + pts[k + 1]]); return P; }); }
function inPoly(P, x, y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
function pierPush(P, x, y) {   // the shortest way out of a pier from inside it
  let best = 1e18, nx = 0, ny = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, ay] = P[j], [bx, by] = P[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1, t = clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1), px = ax + dx * t, py = ay + dy * t, d = Math.hypot(x - px, y - py); if (d < best) { best = d; nx = (px - x) / (d || 1); ny = (py - y) / (d || 1); } }
  return [best, nx, ny];
}
// what she can strike: the piers about her, and Kisimul Castle's rock
function* contactPolys() { for (const t of WORLD.tiles.values()) yield* (t.piers || []); if (typeof KISIMUL !== 'undefined' && KISIMUL.poly) yield KISIMUL.poly; }
// forces on her (body frame X ahead, Y to starboard, N) from the seabed under her hull and the piers she touches
function contactForces(S) {
  if (!WORLD.ready) return null;
  const sp = Math.sin(S.psi), cp = Math.cos(S.psi); let X = 0, Y = 0, N = 0, ground = 0, hit = 0;
  for (const [xb, yb] of HULL_PTS) {
    const x = S.x + xb * sp + yb * cp, y = S.y + xb * cp - yb * sp, vx = (S.u - S.r * yb) * sp + (S.v + S.r * xb) * cp, vy = (S.u - S.r * yb) * cp - (S.v + S.r * xb) * sp;
    let fx = 0, fy = 0;
    const h = groundAt(x, y), keel = -(Math.abs(xb) > 44 ? 2.4 : C.T) + S.heave;
    if (h > keel) {   // aground: the bottom pushes her up the slope's way out and drags at her
      const pen = Math.min(4, h - keel), gx = groundAt(x + 3, y) - groundAt(x - 3, y), gy = groundAt(x, y + 3) - groundAt(x, y - 3), gl = Math.hypot(gx, gy) || 1;
      fx += -gx / gl * 4e5 * pen - 2.5e5 * vx; fy += -gy / gl * 4e5 * pen - 2.5e5 * vy; ground = Math.max(ground, pen);
    }
    for (const P of contactPolys()) {
      if (!inPoly(P, x, y)) continue;
      const [d, nx, ny] = pierPush(P, x, y), vn = vx * nx + vy * ny;
      fx += nx * (2.5e6 * d + (vn < 0 ? -1.2e6 * vn : 0)) - 3e5 * (vx - vn * nx); fy += ny * (2.5e6 * d + (vn < 0 ? -1.2e6 * vn : 0)) - 3e5 * (vy - vn * ny); hit = Math.max(hit, -vn);
    }
    if (fx || fy) { const fu = fx * sp + fy * cp, fv = fx * cp - fy * sp; X += fu; Y += fv; N += xb * fv - yb * fu; }
  }
  return { X, Y, N, ground, hit };
}
