// The game: her controls (keys, a pad, the panel's sliders), the cameras, the sound, the screen's readouts, and the loop.
'use strict';
const SHIP = buildClansman();
const AU = { ctx: null, on: true };
const GAME = { running: false, warp: 1, warps: [1, 2, 4, 8, 16, 32], view: 'chase', views: ['chase', 'bridge', 'wingP', 'wingS', 'carDeck', 'top'], look: { yaw: 0, pitch: -0.05 },
  cam: { az: 0.6, el: 0.22, dist: 170 }, keys: new Set(), log: [], trial: null, lastTrial: '' };
const VIEW_NAMES = { chase: 'Chase', bridge: 'Bridge', wingP: 'Port wing', wingS: 'Stbd wing', carDeck: 'Car deck', top: 'From above' };
// ---------- the sea's settings ----------
// The swell from the wind: the Atlantic's, arriving with a westerly, as high as a share of the sea the wind would raise in
// the open ocean, longer the harder it blows, from a point or so west of the wind; with an easterly blowing off the land
// only a low background swell from the west-south-west. (A rule of thumb for the Hebrides, not a forecast.)
function autoSwell(kn, from) {
  const U = kn * KN, west = smooth(-0.3, 0.6, -Math.sin(from * DEG));
  return { H: 0.4 + Math.min(9.6, 0.45 * 0.21 * U * U / G) * west, T: clamp(7 + 0.17 * (kn - 10), 7, 15), from: west > 0.4 ? from + 20 : 247.5 };
}
function seaFromPanel() {
  const bft = +$('sBft').value, wpt = +$('sWdir').value, auto = $('sSwH').value === 'auto';
  let sh = +$('sSwH').value, st = +$('sSwT').value, sp = +$('sSwDir').value, sFrom = sp * 22.5;
  if (auto) { const A = autoSwell(BEAUFORT[bft][1], wpt * 22.5); sh = A.H; st = A.T; sFrom = A.from;
    $('sSwT').value = [7, 8, 9, 10, 11, 12, 13, 14, 16, 18].reduce((b, v) => Math.abs(v - st) < Math.abs(b - st) ? v : b, 7); $('sSwDir').value = Math.round(sFrom / 22.5) % 16; }
  $('sSwT').disabled = $('sSwDir').disabled = auto;
  seaSetup({ windKn: BEAUFORT[bft][1], windFrom: wpt * 22.5, swellH: sh, swellT: st, swellFrom: sFrom, seed: 11 });
  const U = BEAUFORT[bft][1] * KN, to = (wpt * 22.5 + 180) * DEG; SH.wind = { x: Math.sin(to) * U, y: Math.cos(to) * U };
  scene.fog.far = clamp(16000 - 250 * BEAUFORT[bft][1], 5000, 16000); SKY_U.uCov.value = 0.62 - 0.03 * bft;
  if (WORLD.ready) seaMapBuild();
  stormLight();
  seaNote();
  try { localStorage.setItem('clansman.sea', JSON.stringify({ v: 2, bft, wpt, sh: auto ? 'auto' : sh, st: +$('sSwT').value, sp: +$('sSwDir').value, light: $('sLight').value })); } catch (e) { }
}
// the sea where she is: the wind sea for the fetch to windward of her, the swell less what the land keeps off, both less in
// shoal water; and what the open sea is doing
function seaHere() {
  const s = WORLD.ready ? seaShare(SH.x, SH.y) : [1, 1], so = WORLD.ready ? shoalAt(SH.x, SH.y) : 1;
  return { w: s[0] * SEA.HsWind * so, s: s[1] * SEA.swellH * so, Hs: so * Math.hypot(s[0] * SEA.HsWind, s[1] * SEA.swellH) };
}
function seaNote() {
  const H = seaHere(), bft = +$('sBft').value, auto = $('sSwH').value === 'auto', Fk = (SEA.fetchRef / 1000);
  setT($('sNote'), `Wind ${BEAUFORT[bft][1]} kn from ${POINTS[+$('sWdir').value]} · here: wind sea ${H.w.toFixed(1)} m, ${SEA.TpWind.toFixed(1)} s (${Fk < 10 ? Fk.toFixed(1) : Fk.toFixed(0)} km of fetch), ` +
    `swell ${H.s.toFixed(1)} m · open sea: swell ${SEA.swellH.toFixed(1)} m, ${SEA.swellT.toFixed(0)} s from ${POINTS[Math.round(SEA.swellFrom / 22.5) % 16]}${auto ? ' (from the wind)' : ''}`);
}
// a storm darkens the day: low cloud over the whole sky, less sun, a grey sea, spray in the air close to it
function stormLight() {
  const L = LIGHTS[LIGHT.mode] || LIGHTS.day, st = smooth(28, 64, SEA.windKn);
  setLight(LIGHT.mode);
  sun.intensity = L.sun[1] * (1 - 0.65 * st); hemi.intensity = L.hemi[2] * (1 + 0.15 * st);
  SKY.lerp(new THREE.Color(0x8c969b).multiplyScalar(L.exp), st * 0.8); SKY_TOP.lerp(new THREE.Color(0x59636a).multiplyScalar(L.exp), st * 0.85); scene.fog.color.copy(SKY);
  SKY_U.uCov.value = lerp(0.62 - 0.03 * +$('sBft').value, 0.18, st); WATER_U.uDeep.value.setHex(0x0f2b36).lerp(new THREE.Color(0x26363c), st * 0.7);
  scene.fog.near = lerp(1500, 250, st);
  // spray and rain in the air: from Force 10 the visibility closes in, to a mile or so at the top of the scale
  scene.fog.far = Math.min(scene.fog.far, lerp(5000, 1800, smooth(48, 68, SEA.windKn)));
}
function panelInit() {
  BEAUFORT.forEach(([n], i) => $('sBft').add(new Option(`${i} · ${n}`, i))); POINTS.forEach((n, i) => { $('sWdir').add(new Option(n, i)); $('sSwDir').add(new Option(n, i)); });
  $('sSwH').add(new Option('From the wind', 'auto')); [0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10].forEach(h => $('sSwH').add(new Option(h ? h + ' m' : 'None', h))); [7, 8, 9, 10, 11, 12, 13, 14, 16, 18].forEach(t => $('sSwT').add(new Option(t + ' s', t)));
  let P = { bft: 5, wpt: 10, sh: 'auto', st: 10, sp: 11, light: 'day' }; try { Object.assign(P, JSON.parse(localStorage.getItem('clansman.sea') || '{}')); } catch (e) { }
  if (P.v !== 2) P.sh = 'auto';   // settings saved before the swell could follow the wind start from the wind
  $('sBft').value = P.bft; $('sWdir').value = P.wpt; $('sSwH').value = P.sh; $('sSwT').value = P.st; $('sSwDir').value = P.sp; $('sLight').value = P.light;
  for (const id of ['sBft', 'sWdir', 'sSwH', 'sSwT', 'sSwDir']) $(id).onchange = seaFromPanel;
  $('sLight').onchange = () => { LIGHT.mode = $('sLight').value; seaFromPanel(); };
  // the start screen's Light and Weather, as on the Loch Ranza's: four set weathers or your own force and point, all of
  // them written into Sea & weather (which changes them as she goes, and what is changed there is your own from then);
  // the set weathers bring the swell from the wind
  {
    const SET = { flat: [1, 9], calm: [2, 9], moderate: [4, 10], fresh: [6, 12] }, ls = (k, v) => { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch (e) { } };
    BEAUFORT.forEach(([n], i) => $('mBft').add(new Option(`${i} · ${n}`, i))); POINTS.forEach((n, i) => $('mDir').add(new Option(n, i)));
    let wk = 'custom', own = [+$('sBft').value, +$('sWdir').value];
    try { wk = localStorage.getItem('clansman.wx') || 'custom'; const o = JSON.parse(localStorage.getItem('clansman.wxOwn') || 'null'); if (o) own = o; } catch (e) { }
    if (!SET[wk] && wk !== 'custom') wk = 'custom';
    const mark = (k) => { const r = document.querySelector(`input[name=mWx][value=${k}]`); if (r) r.checked = true; };
    const note = () => setT($('mNote'), `${BEAUFORT[own[0]][1]} kn mean, ${POINTS[own[1]]} is ${String(Math.round(own[1] * 22.5)).padStart(3, '0')}°`);
    const pick = (k) => { wk = k; ls('clansman.wx', k); const v = SET[k] || own;
      $('sBft').value = v[0]; $('sWdir').value = v[1]; if (SET[k]) $('sSwH').value = 'auto'; seaFromPanel(); };
    $('mBft').value = own[0]; $('mDir').value = own[1]; mark(wk); note();
    document.querySelectorAll('input[name=mWx]').forEach(r => r.onchange = () => pick(r.value));
    $('mBft').onchange = $('mDir').onchange = () => { own = [+$('mBft').value, +$('mDir').value]; ls('clansman.wxOwn', own); mark('custom'); note(); pick('custom'); };
    for (const id of ['sBft', 'sWdir']) { const f = $(id).onchange; $(id).onchange = () => { f(); own = [+$('sBft').value, +$('sWdir').value]; ls('clansman.wxOwn', own); ls('clansman.wx', wk = 'custom');
      $('mBft').value = own[0]; $('mDir').value = own[1]; mark('custom'); note(); }; }
    const lr = document.querySelector(`input[name=mLight][value=${$('sLight').value}]`); if (lr) lr.checked = true;
    document.querySelectorAll('input[name=mLight]').forEach(r => r.onchange = () => { $('sLight').value = r.value; $('sLight').onchange(); });
    const fl = $('sLight').onchange; $('sLight').onchange = () => { fl(); const r = document.querySelector(`input[name=mLight][value=${$('sLight').value}]`); if (r) r.checked = true; };
  }
  LIGHT.mode = P.light; seaFromPanel();
}
// ---------- controls ----------
const CTL = { link: true };
function setLevers(p, s) { SH.lever = [clamp(p, -1, 1), clamp(s, -1, 1)]; $('cPort').value = Math.round(SH.lever[0] * 100); $('cStbd').value = Math.round(SH.lever[1] * 100); }
function setRudder(deg) { SH.rudderCmd = clamp(deg, -35, 35) * DEG; $('cRud').value = Math.round(deg); }
function apToggle() {
  if (PILOT.on) { pilotOff('The pilot has handed her back: hand steering.'); return; }
  if (PORT.moor && PORT.moor.fast && !SH.ap.on && pilotOut()) return;   // at a berth: the pilot takes her out
  SH.ap.on = !SH.ap.on; SH.ap.set = Math.round(SH.psi / DEG); SH.ap.track = SH.ap.on && !!NAV.route;
  uiLog(SH.ap.on ? (SH.ap.track ? `Autopilot on, following the track for ${routeDest(NAV.route)}` : `Autopilot on, holding ${fmt3(SH.ap.set)}°`) : 'Autopilot off: hand steering'); $('bAP').classList.toggle('on', SH.ap.on); }
function cycleView() { GAME.view = GAME.views[(GAME.views.indexOf(GAME.view) + 1) % GAME.views.length]; GAME.look.yaw = GAME.view === 'wingP' ? -2.75 : GAME.view === 'wingS' ? 2.75 : 0; GAME.look.pitch = GAME.view === 'carDeck' ? -0.2 : GAME.view.startsWith('wing') ? -0.28 : -0.05; setT($('bView'), 'View: ' + VIEW_NAMES[GAME.view]); }
function cycleWarp() { GAME.warp = GAME.warps[(GAME.warps.indexOf(GAME.warp) + 1) % GAME.warps.length]; setT($('bWarp'), 'Time ×' + GAME.warp); }
// ---------- her doors: the bow visor and the ramp inside it, the stern door. They open only with her all but stopped; the
// bow in sequence, visor up then ramp down, and the reverse to shut. (Their times are a guess, quicker than hers.)
const DOOR = { bow: false, stern: false, v: 0, r: 0, s: 0, moving: false, bowSaid: 'shut', sternSaid: 'shut', warnT: -99 };
const DOOR_T = { v: 30, r: 20, s: 25 };   // seconds for the visor, the ramp and the stern door to travel
function doorCmd(which) {
  const kn = Math.hypot(SH.u, SH.v) / KN, open = which === 'bow' ? !DOOR.bow : !DOOR.stern, name = which === 'bow' ? 'the bow visor' : 'the stern door';
  if (open && kn > 1.5) { uiLog(`She is making ${kn.toFixed(1)} kn: ${name} stays shut until she is all but stopped (under 1.5 kn).`, 'warn'); return; }
  if (!open && portDoorBusy(which)) { uiLog(`Not with cars crossing ${which === 'bow' ? 'the ramp' : 'the stern door'}.`, 'warn'); return; }
  DOOR[which] = open;
  uiLog(which === 'bow' ? (open ? 'Opening the bow: the visor lifts, then the ramp comes down.' : 'Shutting the bow: the ramp comes up, then the visor down.')
    : (open ? 'Letting the stern door down.' : 'Raising the stern door.'));
}
function doorsStep(dt) {
  const D = DOOR, mv = (k, to) => { const was = D[k]; D[k] = to > was ? Math.min(to, was + dt / DOOR_T[k]) : Math.max(to, was - dt / DOOR_T[k]); return D[k] !== was; };
  let m = false;
  if (D.bow) { m = mv('v', 1) || m; if (D.v >= 1) m = mv('r', 1) || m; } else { m = mv('r', 0) || m; if (D.r <= 0) m = mv('v', 0) || m; }
  m = mv('s', D.stern ? 1 : 0) || m; D.moving = m;
  const bowNow = D.v <= 0 ? 'shut' : D.r >= 1 ? 'open' : D.bow ? 'opening' : 'shutting', sternNow = D.s <= 0 ? 'shut' : D.s >= 1 ? 'open' : D.stern ? 'opening' : 'shutting';
  if (bowNow !== D.bowSaid) { if (bowNow === 'open') uiLog('Bow open: the visor up and the ramp down.'); if (bowNow === 'shut' && D.bowSaid === 'shutting') uiLog('Bow shut: the ramp up and the visor down and secured.'); D.bowSaid = bowNow; }
  if (sternNow !== D.sternSaid) { if (sternNow === 'open') uiLog('Stern door down.'); if (sternNow === 'shut' && D.sternSaid === 'shutting') uiLog('Stern door up and secured.'); D.sternSaid = sternNow; }
  const kn = Math.hypot(SH.u, SH.v) / KN;
  if ((D.v > 0 || D.s > 0) && kn > 3 && SH.t - D.warnT > 30) { D.warnT = SH.t; uiLog(`${D.v > 0 ? 'Bow visor' : 'Stern door'} open at ${kn.toFixed(1)} kn: shut it before she gathers way.`, 'warn'); }
}
function doorsReset() { Object.assign(DOOR, { bow: false, stern: false, v: 0, r: 0, s: 0, moving: false, bowSaid: 'shut', sternSaid: 'shut', warnT: -99 }); }
const DOOR_WORD = { shut: 'shut', open: 'open', opening: 'opening…', shutting: 'shutting…' };
// on a phone the controls are compact: shorter words on the buttons; and what sits above them (the chart, its fold
// button) is kept clear of them however tall they come out (--ctlH)
const NARROW = matchMedia('(max-width:760px)');
const SHORT = { bStop: ['Zero pitch', 'Zero'], bMid: ['Midships', 'Mid'], bBtP: ['◀ Thruster', '◀ Thr'], bBtS: ['Thruster ▶', 'Thr ▶'] };
function ctlFit() {
  for (const [id, [w, n]] of Object.entries(SHORT)) setT($(id), NARROW.matches ? n : w);
  requestAnimationFrame(() => document.documentElement.style.setProperty('--ctlH', $('ctl').offsetHeight + 'px'));
}
function panelControls() {
  ctlFit(); NARROW.addEventListener ? NARROW.addEventListener('change', ctlFit) : NARROW.addListener(ctlFit); addEventListener('resize', ctlFit);
  $('cPort').oninput = () => { GAME.touched = true; const v = $('cPort').value / 100; setLevers(v, CTL.link ? v : SH.lever[1]); };
  $('cStbd').oninput = () => { GAME.touched = true; const v = $('cStbd').value / 100; setLevers(CTL.link ? v : SH.lever[0], v); };
  $('cLink').onchange = () => { CTL.link = $('cLink').checked; };
  $('cRud').oninput = () => { GAME.touched = true; if (SH.ap.on) apToggle(); SH.rudderCmd = $('cRud').value * DEG; };
  const bt = (v) => () => { SH.bt = v; };
  for (const [id, v] of [['bBtP', -1], ['bBtS', 1]]) { $(id).addEventListener('pointerdown', bt(v)); }
  addEventListener('pointerup', () => { if (!GAME.keys.has('KeyZ') && !GAME.keys.has('KeyX')) SH.bt = 0; });
  $('bAP').onclick = apToggle; $('bView').onclick = cycleView; $('bWarp').onclick = cycleWarp; $('bMid').onclick = () => { GAME.touched = true; if (SH.ap.on) apToggle(); setRudder(0); };
  $('bStop').onclick = () => { GAME.touched = true; setLevers(0, 0); }; $('bBow').onclick = () => doorCmd('bow'); $('bStern').onclick = () => doorCmd('stern'); $('bLines').onclick = () => portLines();
  $('bSound').onclick = () => { AU.on = !AU.on; setT($('bSound'), AU.on ? 'Sound on' : 'Sound off'); };
  $('bHorn').addEventListener('pointerdown', () => { GAME.horn = true; }); addEventListener('pointerup', () => { GAME.horn = false; });
  $('bPanel').onclick = () => { $('seaPanel').hidden = !$('seaPanel').hidden; };
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
    GAME.keys.add(e.code); if (e.repeat) return;
    if (e.code === 'KeyP') apToggle(); if (e.code === 'KeyV') cycleView(); if (e.code === 'KeyT') cycleWarp(); if (e.code === 'KeyC') { if (SH.ap.on) apToggle(); setRudder(0); }
    if (e.code === 'KeyM') $('bSound').click(); if (e.code === 'Space') setLevers(0, 0); if (e.code === 'KeyB') doorCmd('bow'); if (e.code === 'KeyN') doorCmd('stern'); if (e.code === 'KeyL') portLines();
  });
  addEventListener('keyup', (e) => GAME.keys.delete(e.code)); addEventListener('blur', () => GAME.keys.clear());
  // looking about: drag on the picture; zooming the chase and top views: the wheel, a pinch, or + and -
  const ptrs = new Map(); let drag = null, pinch = 0;
  const zoom = (k) => { GAME.cam.dist = clamp(GAME.cam.dist * k, CAM_NEAR, CAM_FAR); };
  canvas.addEventListener('pointerdown', (e) => { ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId);
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); drag = null; } else drag = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size >= 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch > 0 && d > 0) zoom(pinch / d); pinch = d; return; }   // fingers apart: closer
    if (!drag) return; const dx = (e.clientX - drag.x) / innerWidth, dy = (e.clientY - drag.y) / innerHeight; drag = { x: e.clientX, y: e.clientY };
    if (GAME.view === 'chase' || GAME.view === 'top') { GAME.cam.az -= dx * 4; GAME.cam.el = clamp(GAME.cam.el + dy * 2, 0.02, 1.5); } else { GAME.look.yaw += dx * 3; GAME.look.pitch = clamp(GAME.look.pitch - dy * 2, -1.2, 0.9); } });
  const up = (e) => { ptrs.delete(e.pointerId); pinch = 0; drag = null; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { zoom(Math.exp(e.deltaY * 0.001)); e.preventDefault(); }, { passive: false });
  addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return; if (e.code === 'Equal' || e.code === 'NumpadAdd') zoom(0.85); if (e.code === 'Minus' || e.code === 'NumpadSubtract') zoom(1 / 0.85); });
}
const CAM_NEAR = 35, CAM_FAR = 2500;   // the chase camera: from just off her rail to well out, to see a whole harbour
function keysStep(dt) {
  const K = GAME.keys, ax = (a, b) => (K.has(a) ? 1 : 0) - (K.has(b) ? 1 : 0);
  const lv = ax('KeyW', 'KeyS') + ax('ArrowUp', 'ArrowDown'); if (lv) setLevers(SH.lever[0] + lv * 0.25 * dt, SH.lever[1] + lv * 0.25 * dt);
  const st = ax('KeyD', 'KeyA') + ax('ArrowRight', 'ArrowLeft');
  if (st) { if (SH.ap.on) { SH.ap.track = false; SH.ap.set = wrapA(SH.ap.set + st * 5 * dt, 360); } else setRudder(SH.rudderCmd / DEG + st * 12 * dt); }
  const bt = ax('KeyX', 'KeyZ'); if (bt || K.has('KeyZ') || K.has('KeyX')) SH.bt = bt;
  GAME.hornKey = K.has('KeyH');
}
// a pad in the browser's standard layout: R2 and L2 move both levers (they stay where left), the left stick is the helm
// (centring when let go), L1 and R1 the bow thrusters, ✕ the autopilot, △ the view, □ the horn, D-pad right the time
const GP = { prev: [], stick: false };
function padStep(dt) {
  const ps = navigator.getGamepads ? navigator.getGamepads() : []; const p = [...ps].find(q => q); if (!p) return;
  const v = (i) => p.buttons[i] ? (p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0)) : 0, now = p.buttons.map((b, i) => v(i) > 0.5), edge = (i) => now[i] && !GP.prev[i];
  const tr = v(7) - v(6); if (Math.abs(tr) > 0.05) setLevers(SH.lever[0] + tr * 0.3 * dt, SH.lever[1] + tr * 0.3 * dt);
  const sx = p.axes[0] || 0;
  if (Math.abs(sx) > 0.12) { if (SH.ap.on) apToggle(); setRudder(Math.sign(sx) * Math.pow((Math.abs(sx) - 0.12) / 0.88, 1.3) * 35); GP.stick = true; } else if (GP.stick) { GP.stick = false; setRudder(0); }
  SH.bt = now[5] ? 1 : now[4] ? -1 : (GAME.keys.has('KeyZ') || GAME.keys.has('KeyX')) ? SH.bt : (GP.bt ? 0 : SH.bt); GP.bt = now[4] || now[5];
  if (edge(0)) apToggle(); if (edge(3)) cycleView(); if (edge(15)) cycleWarp(); GAME.hornPad = now[2];
  const rx = p.axes[2] || 0, ry = p.axes[3] || 0;
  if (Math.abs(rx) > 0.15 || Math.abs(ry) > 0.15) { if (GAME.view === 'chase' || GAME.view === 'top') { GAME.cam.az -= rx * 1.8 * dt; GAME.cam.el = clamp(GAME.cam.el + ry * dt, 0.02, 1.5); } else { GAME.look.yaw += rx * 1.6 * dt; GAME.look.pitch = clamp(GAME.look.pitch - ry * dt, -1.2, 0.9); } }
  if (SH.slamN !== GP.slamN) { GP.slamN = SH.slamN; try { p.vibrationActuator && p.vibrationActuator.playEffect('dual-rumble', { duration: 200, strongMagnitude: clamp(SH.slamV / 6, 0.3, 1), weakMagnitude: 0.4 }); } catch (e) { } }
  GP.prev = now;
}
// ---------- the cameras ----------
const _cv = new THREE.Vector3(), _cq = new THREE.Quaternion(), _ce = new THREE.Euler(0, 0, 0, 'YXZ');
function cameraStep(rdt = 0) {
  const V = GAME.view, M = SHIP.motion;
  if (V === 'chase' || V === 'top') {
    const c = GAME.cam, h = SH.psi + Math.PI + c.az, el = V === 'top' ? 1.45 : c.el, d = V === 'top' ? Math.max(c.dist, 140) : c.dist;
    const sx = SH.x + Math.sin(h) * Math.cos(el) * d, sy = SH.y + Math.cos(h) * Math.cos(el) * d;
    // kept above the sea under it: lifted with a crest as it comes, let down again slowly after, so it does not bob
    const fl = seaH(sx, -sy, SH.t) + 2; GAME.camFloor = GAME.camFloor === undefined || fl > GAME.camFloor ? fl : GAME.camFloor + (fl - GAME.camFloor) * Math.min(1, rdt / 1.5);
    camera.position.set(sx, Math.max(SH.heave + 2 + Math.sin(el) * d, GAME.camFloor), -sy);
    camera.up.set(0, 1, 0); camera.lookAt(SH.x, 8, -SH.y); camera.fov = 50;
  } else {
    camera.position.copy(SHIP.eyes[V]).applyMatrix4(M.matrixWorld);
    M.getWorldQuaternion(_cq); _ce.set(GAME.look.pitch, GAME.look.yaw === 0 ? 0 : -GAME.look.yaw, 0, 'YXZ');
    camera.quaternion.copy(_cq).multiply(new THREE.Quaternion().setFromEuler(_ce)); camera.fov = V === 'carDeck' ? 70 : 60;
  }
  camera.near = V === 'carDeck' || V === 'bridge' ? 0.1 : 0.5; camera.updateProjectionMatrix();
}
// ---------- the bridge windows: wetted by the spray she throws over her bow and by a gale's blown spume, drying slowly;
// the wipers run while they are wet and park at the end of their sweep when dry
// a drop of spray striking the wheelhouse front at its windows (spray.js): a burst on the glass, a little more wet, and
// heard on the bridge as a slap of water (a few at a time, not every drop)
function glassHit(x, y, size) {
  GAME.glassN = (GAME.glassN || 0) + 1;
  const t = SH.t; if (Math.random() < 0.35 && t - (GAME.splatT || -9) > 0.04) { GAME.splatT = t; SHIP.bridge.splat(x, y, size); }
  if (AU.ctx && AU.on && GAME.warp <= 4 && t - (GAME.slapT || -9) > 0.18) { GAME.slapT = t; const k = GAME.view === 'bridge' ? 1 : GAME.view.startsWith('wing') ? 0.5 : 0.08 / (1 + GAME.cam.dist / 150);
    const ctx = AU.ctx, s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain(), t0 = ctx.currentTime + 0.01;
    s.buffer = AU.noise; bp.type = 'bandpass'; bp.frequency.value = 700 + Math.random() * 900; bp.Q.value = 0.8; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.09 * k * clamp(0.5 + size * 0.3, 0.5, 1.3), t0 + 0.01); g.gain.setTargetAtTime(0, t0 + 0.03, 0.09);
    s.connect(bp); bp.connect(g); g.connect(AU.master); s.start(t0, Math.random() * 1.5); s.stop(t0 + 0.6); }
}
// ---------- the wheelhouse's instruments: drawn only while you are on the bridge ----------
function bridgeStep(dt) {
  const K = SHIP.bridge && SHIP.bridge.kit; if (!K) return;
  K.levers.forEach((p, i) => { p.rotation.x = -(SH.pitch[i] || 0) * 0.55; }); K.joy.rotation.z = -(SH.btOut || 0) * 0.45;
  if (GAME.view !== 'bridge') return;
  K.tA += dt; K.tB += dt; K.tC += dt; K.sweep = (K.sweep + dt * 2.5) % (Math.PI * 2);
  if (K.tC > 2) { K.tC = 0; radarEchoes(K); }
  if (K.tA > 0.125) { K.tA = 0; radarDraw(K); }
  if (K.tB > 0.25) { K.tB = 0; connDraw(K); overDraw(K); if ((K.n = (K.n || 0) + 1) % 2 === 0 && NAV.chartImg) { chartPaint(K.ecdis.g, 256, 176, SH.x, SH.y, 3000, false); K.ecdis.t.needsUpdate = true; } }
}
const RADAR_NM = 2;
// the radar's picture of the land: along each bearing out to its range, where the ground stands above the sea (the
// near shore bright, the land behind it duller); head up
function radarEchoes(K) {
  const c = K.echo.getContext('2d'), R = 120, L = RADAR_NM * 1852, N = 64; c.clearRect(0, 0, 256, 256);
  for (let b = 0; b < 360; b += 2) {
    const a = b * DEG, ba = SH.psi + a, sa = Math.sin(a), ca = Math.cos(a); let first = true;
    for (let r = 1; r <= N; r++) { const d = r * L / N, h = groundAt(SH.x + Math.sin(ba) * d, SH.y + Math.cos(ba) * d); if (h < 0.4) { first = true; continue; }
      c.fillStyle = first ? 'rgba(120,255,150,0.95)' : 'rgba(70,200,100,0.45)'; c.fillRect(128 + sa * r * R / N - 1.6, 128 - ca * r * R / N - 1.6, 3.2, 3.2); first = false; }
  }
}
function radarDraw(K) {
  const g = K.radar.g, R = 120; g.fillStyle = '#020604'; g.fillRect(0, 0, 256, 256);
  g.save(); g.beginPath(); g.arc(128, 128, R, 0, 7); g.clip(); g.fillStyle = '#04120a'; g.fillRect(0, 0, 256, 256); g.drawImage(K.echo, 0, 0);
  for (let k = 0; k < 16; k++) { const a = K.sweep - k * 0.045; g.strokeStyle = `rgba(90,255,130,${0.32 * (1 - k / 16)})`; g.lineWidth = 3; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(a) * R, 128 - Math.cos(a) * R); g.stroke(); }
  g.restore();
  g.strokeStyle = 'rgba(80,200,110,0.35)'; g.lineWidth = 1; for (const f of [1 / 3, 2 / 3, 1]) { g.beginPath(); g.arc(128, 128, R * f, 0, 7); g.stroke(); }
  g.strokeStyle = 'rgba(200,255,210,0.8)'; g.beginPath(); g.moveTo(128, 128); g.lineTo(128, 128 - R); g.stroke();   // her heading line
  g.fillStyle = '#7dffa0'; g.font = '12px monospace'; g.fillText(`${RADAR_NM} nm  H UP`, 8, 16); g.fillText(fmt3(SH.psi / DEG) + '°', 200, 16);
  K.radar.t.needsUpdate = true;
}
function connDraw(K) {
  const g = K.conn.g, sp = Math.sin(SH.psi), cp = Math.cos(SH.psi), vx = SH.u * sp + SH.v * cp, vy = SH.u * cp - SH.v * sp, sog = Math.hypot(vx, vy) / KN, rot = SH.r / DEG * 60, rd = SH.rudder / DEG, depth = Math.max(0, -groundAt(SH.x, SH.y));
  g.fillStyle = '#05080b'; g.fillRect(0, 0, 256, 176); g.font = '13px monospace'; g.fillStyle = '#7f96a6';
  const rows = [['HDG', fmt3(SH.psi / DEG) + '°'], ['SOG', sog.toFixed(1) + ' kn'], ['ROT', Math.abs(rot).toFixed(0) + (rot > 0.5 ? ' S' : rot < -0.5 ? ' P' : '') + ' °/min'], ['RUDDER', Math.abs(rd).toFixed(0) + (rd > 0.5 ? ' S' : rd < -0.5 ? ' P' : '')],
    ['PITCH', SH.pitch.map(p => Math.round(p * 100)).join(' / ') + ' %'], ['WIND', `${POINTS[+$('sWdir').value]} ${SEA.windKn.toFixed(0)} kn`], ['DEPTH', depth > 150 ? '150+ m' : depth.toFixed(0) + ' m'], ['AUTOPILOT', SH.ap.on ? fmt3(SH.ap.set) + '°' : 'OFF']];
  rows.forEach(([k, v], i) => { const y = 20 + i * 20; g.fillStyle = '#7f96a6'; g.fillText(k, 10, y); g.fillStyle = k === 'DEPTH' && depth < 8 ? '#ff6a4a' : '#e9c46a'; g.fillText(v, 120, y); });
  K.conn.t.needsUpdate = true;
}
function overDraw(K) {
  const g = K.over.g, W = 768, H = 96, n = 6, w = W / n; g.fillStyle = '#0a0d10'; g.fillRect(0, 0, W, H);
  const dial = (i, label, a, txt) => { const cx = w * i + w / 2, cy = 56, r = 30; g.strokeStyle = '#3d4a52'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, r, Math.PI, 0); g.stroke();
    if (a !== null) { g.strokeStyle = '#f0f3f4'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * r, cy - Math.cos(a) * r); g.stroke(); }
    g.fillStyle = '#8fa2ae'; g.font = '13px monospace'; g.textAlign = 'center'; g.fillText(label, cx, 16); g.fillStyle = '#e9c46a'; g.font = '15px monospace'; if (txt) g.fillText(txt, cx, 86); g.textAlign = 'left'; };
  const rd = SH.rudder / DEG, rot = SH.r / DEG * 60, sog = Math.hypot(SH.u, SH.v) / KN, wr = wrap180(SEA.windFrom - SH.psi / DEG), t = SH.t + 9 * 3600;
  dial(0, 'RUDDER', clamp(rd / 35, -1, 1) * Math.PI / 2, Math.abs(rd).toFixed(0) + (rd > 0.5 ? ' S' : rd < -0.5 ? ' P' : ''));
  dial(1, 'HEADING', null, fmt3(SH.psi / DEG) + '°'); dial(2, 'ROT °/min', clamp(rot / 60, -1, 1) * Math.PI / 2, Math.abs(rot).toFixed(0));
  dial(3, 'SPEED kn', null, sog.toFixed(1)); dial(4, 'WIND (rel)', clamp(wr / 180, -1, 1) * Math.PI / 2, SEA.windKn.toFixed(0) + ' kn');
  dial(5, 'TIME', ((t / 3600) % 12) / 12 * Math.PI * 2 - Math.PI, `${String(Math.floor(t / 3600) % 24).padStart(2, '0')}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}`);
  K.over.t.needsUpdate = true;
}
function glassStep(dt) {
  const B = SHIP.bridge;
  // wetted by the spray that actually reaches the glass (glassHit), and by a gale's blown spume; drying slowly
  GAME.wet = clamp((GAME.wet || 0) + (GAME.glassN || 0) * 0.004 + smooth(30, 60, SEA.windKn) * 0.03 * dt - 0.012 * dt, 0, 1); GAME.glassN = 0;
  B.dropM.opacity = Math.min(1, GAME.wet * 1.4); B.splatStep(dt);   // the wipers stay parked
}
// ---------- the sound: her engines, the sea along her side, the wind, her horn ----------
function audioInit() {
  if (AU.ctx) return; try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)(); AU.ctx = ctx; AU.master = ctx.createGain(); AU.master.gain.value = 0.6; AU.master.connect(ctx.destination);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = (f, q, type) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const b = ctx.createBiquadFilter(); b.type = type || 'bandpass'; b.frequency.value = f; b.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); g.connect(AU.master); s.start(0, Math.random()); return { g, b }; };
    // two medium-speed diesels at 600 rpm: their eight cylinders fire forty times a second, and the hull carries it
    AU.eng = [38.6, 40.3].map(f => { const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; o2.type = 'triangle'; o2.frequency.value = f * 2; lp.type = 'lowpass'; lp.frequency.value = 160; g.gain.value = 0; o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(AU.master); o.start(); o2.start(); return { g, lp }; });
    AU.noise = noise; AU.wash = src(380, 0.5); AU.wind = src(900, 0.4); AU.hum = src(120, 0.8); AU.gale = src(1700, 2.2); AU.surf = src(250, 0.4); AU.hyd = src(170, 1.6);
    AU.horn = (() => { const g = ctx.createGain(); g.gain.value = 0; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; [113, 141].forEach(f => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(); }); lp.connect(g); g.connect(AU.master); return g; })();
  } catch (e) { AU.ctx = null; }
}
function audioStep() {
  if (!AU.ctx) return; const t = AU.ctx.currentTime, m = AU.on ? 1 : 0, V = GAME.view, inside = V === 'bridge' || V === 'carDeck', spd = Math.hypot(SH.u, SH.v);
  const near = V === 'chase' || V === 'top' ? 1 / (1 + GAME.cam.dist / 120) : 1;
  AU.eng.forEach((E, i) => { const load = 0.35 + 0.65 * Math.abs(SH.pitch[i]); E.g.gain.setTargetAtTime(m * (V === 'carDeck' ? 0.16 : V === 'bridge' ? 0.05 : 0.07 * near) * load, t, 0.3); E.lp.frequency.setTargetAtTime(110 + 90 * load, t, 0.3); });
  AU.hum.g.gain.setTargetAtTime(m * (V === 'carDeck' ? 0.05 : V === 'bridge' ? 0.025 : 0.01), t, 0.3);
  AU.hyd.g.gain.setTargetAtTime(m * (DOOR.moving ? (V === 'carDeck' ? 0.07 : V === 'bridge' ? 0.02 : 0.05 * near) : 0), t, 0.4);   // the doors' hydraulics
  AU.wash.g.gain.setTargetAtTime(m * clamp(spd / 9, 0, 1) * (0.05 + 0.04 * SEA.Hs) * (inside ? 0.25 : near), t, 0.3);
  AU.wind.g.gain.setTargetAtTime(m * clamp(SEA.windKn / 40, 0, 1) * (inside ? 0.02 : 0.1 * near + (V.startsWith('wing') ? 0.08 : 0)), t, 0.3);
  AU.horn.gain.setTargetAtTime(m * (GAME.horn || GAME.hornKey || GAME.hornPad ? 0.25 : 0), t, 0.04);
  // a gale howling in the rails and the rigging, gusting; the sea breaking about her
  const st = smooth(30, 64, SEA.windKn), gust = 0.6 + 0.4 * Math.sin(SH.t * 0.7) * Math.sin(SH.t * 0.23 + 1);
  AU.gale.g.gain.setTargetAtTime(m * st * gust * (inside ? 0.03 : 0.13), t, 0.3); AU.gale.b.frequency.setTargetAtTime(1300 + 900 * gust * st, t, 0.4);
  AU.surf.g.gain.setTargetAtTime(m * clamp(SEA.Hs / 6, 0, 1) * (inside ? 0.04 : 0.1) * (0.5 + 0.5 * clamp((SH.bowRate || 0) / 3, 0, 1)), t, 0.2);
}
// ---------- the ship working in a seaway ----------
// A steel hull does not creak as a wooden one does: what you hear inside her in a big sea is the fitting-out working as
// she twists, a lining panel, a door in its frame, a chair's joints. A creak is stick-slip: a few dry ticks, then the slips
// coming faster and faster until they run together into a thin, bright creak, then slowing again; each slip rings the
// panel's own few modes (bright, between about 650 Hz and 5 kHz, dying in a few milliseconds). Ten of them are made when
// the sound starts. They come as a roll or a pitch turns, when the twist is greatest, and not every time. Then a low
// moan from the structure as she comes over the top of a big sea, and, when the bow slams, a boom and a shudder that rings
// on for a few seconds (the hull whipping, at about 1.5 Hz). Loud inside, on the bridge and the car deck; faint on deck.
function hullLevel() { const V = GAME.view; return V === 'bridge' ? 1 : V === 'carDeck' ? 1.2 : V.startsWith('wing') ? 0.3 : 0.08 / (1 + GAME.cam.dist / 150); }
function creakBank(ctx) {
  const sr = ctx.sampleRate, rnd = mulberry(4711), bank = [];
  for (let v = 0; v < 10; v++) {
    const dur = 0.45 + rnd() * 0.85, n = Math.floor(sr * dur), buf = ctx.createBuffer(1, n, sr), x = buf.getChannelData(0), imp = new Float32Array(n);
    const base = 650 + rnd() * 900, M = [1, 1.55 + rnd() * 0.25, 2.3 + rnd() * 0.35, 3.3 + rnd() * 0.6].map((m, k) => {
      const f = Math.min(base * m, sr * 0.45), tau = (0.003 + rnd() * 0.01) / (1 + k * 0.5), r = Math.exp(-1 / (tau * sr)), w = 2 * Math.PI * f / sr;
      return { c1: 2 * r * Math.cos(w), c2: -r * r, y1: 0, y2: 0, g: [1, 0.65, 0.45, 0.3][k] * (0.6 + rnd() * 0.8) };
    });
    // the slips: from a few ticks a second up to 60-200 (a creak's pitch) and back
    const top = 60 + rnd() * 140, low = 5 + rnd() * 12, pk = 0.25 + rnd() * 0.4;
    for (let t = 0.004; t < dur - 0.03;) {
      const u = t / dur, e = u < pk ? u / pk : (1 - u) / (1 - pk);
      imp[Math.floor(t * sr)] = (0.3 + 0.7 * e) * (0.6 + 0.8 * rnd()) * (rnd() < 0.5 ? 1 : -1);
      t += (0.8 + 0.4 * rnd()) / (low + (top - low) * e * e);
    }
    let mx = 1e-6;
    for (let i = 0; i < n; i++) { let o = 0; for (const q of M) { const y = q.c1 * q.y1 + q.c2 * q.y2 + imp[i]; q.y2 = q.y1; q.y1 = y; o += y * q.g; } x[i] = o; mx = Math.max(mx, Math.abs(o)); }
    for (let i = 0; i < n; i++) x[i] = x[i] / mx * Math.min(1, (n - i) / (sr * 0.03));
    bank.push(buf);
  }
  return bank;
}
function creakOne(k) {
  const ctx = AU.ctx; if (!AU.creaks) AU.creaks = creakBank(ctx);
  const t = ctx.currentTime + 0.01, s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = AU.creaks[Math.floor(Math.random() * AU.creaks.length)]; s.playbackRate.value = 0.85 + Math.random() * 0.3;
  hp.type = 'highpass'; hp.frequency.value = 400; g.gain.value = k; s.connect(hp); hp.connect(g);
  if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = (Math.random() - 0.5) * 1.2; g.connect(p); p.connect(AU.master); } else g.connect(AU.master);   // somewhere about her
  s.start(t);
}
// the structure's moan: noise through a few narrow low bands, swelling and dying, sinking a little in pitch (no buzz)
function groanOne(k) {
  const ctx = AU.ctx, t = ctx.currentTime + 0.01, d = 1.8 + Math.random() * 1.8, f = 75 + Math.random() * 40, s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = AU.noise; s.loop = true;
  for (const [m, q, a] of [[1, 22, 1], [1.53, 16, 0.55], [2.41, 12, 0.3]]) {
    const b = ctx.createBiquadFilter(), ga = ctx.createGain(); b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f * m, t); b.frequency.linearRampToValueAtTime(f * m * 0.93, t + d);
    ga.gain.value = a; s.connect(b); b.connect(ga); ga.connect(g);
  }
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + d * 0.4); g.gain.setTargetAtTime(0, t + d * 0.55, d * 0.18);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320; g.connect(lp); lp.connect(AU.master); s.start(t, Math.random() * 1.5); s.stop(t + d + 1.5);   // no hiss above it
}
function slamSound(v) {
  if (!AU.ctx || !AU.on) return; const ctx = AU.ctx, t = ctx.currentTime + 0.01, k = hullLevel() * clamp((v - 2.5) / 5, 0.15, 1);
  // the boom: a thump of low noise
  const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = AU.noise; lp.type = 'lowpass'; lp.frequency.value = 140;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9 * k, t + 0.02); g.gain.setTargetAtTime(0, t + 0.05, 0.25);
  s.connect(lp); lp.connect(g); g.connect(AU.master); s.start(t, Math.random()); s.stop(t + 2);
  // the shudder: a low rumble beating at the hull's whipping frequency, dying away
  const o = ctx.createOscillator(), w = ctx.createOscillator(), wg = ctx.createGain(), am = ctx.createGain(), lp2 = ctx.createBiquadFilter(), g2 = ctx.createGain();
  o.type = 'triangle'; o.frequency.value = 42 + Math.random() * 10; w.frequency.value = 1.4 + Math.random() * 0.3; wg.gain.value = 0.5; am.gain.value = 0.5;
  w.connect(wg); wg.connect(am.gain); o.connect(am); am.connect(lp2); lp2.type = 'lowpass'; lp2.frequency.value = 120; lp2.connect(g2); g2.connect(AU.master);
  g2.gain.setValueAtTime(0.3 * k, t + 0.05); g2.gain.setTargetAtTime(0, t + 0.3, 1.1);
  o.start(t); w.start(t); o.stop(t + 6); w.stop(t + 6);
  if (Math.random() < 0.5) setTimeout(() => { if (AU.on && AU.ctx) creakOne(0.08 * k); }, 300 + Math.random() * 500);   // and the fittings answer
}
function hullStep() {
  if (!AU.ctx || !AU.on || !GAME.running || GAME.warp > 4) return;
  const big = smooth(1.5, 7, SEA.Hs), lvl = hullLevel(), now = SH.t; if (big <= 0 || lvl < 0.01) return;
  // a creak as a roll turns, now and then (never two within seven seconds)
  const rs = Math.sign(SH.phiV || 0);
  if (rs && rs !== AU.rSign) { const sw = Math.abs(SH.phi - (AU.rLast ?? SH.phi)); AU.rSign = rs; AU.rLast = SH.phi;
    if (sw > 4 * DEG && now - (AU.creakT ?? -99) > 7 && Math.random() < 0.35 * big) { AU.creakT = now; creakOne(0.09 * lvl * big * (0.5 + 0.5 * Math.random())); } }
  // over the top of a sea her pitch turns: the bigger the swing, the likelier a moan, or else a creak
  const sg = Math.sign(SH.thetaV || 0);
  if (sg && sg !== AU.pSign) { const sw = Math.abs(SH.theta - (AU.pLast ?? SH.theta)); AU.pSign = sg; AU.pLast = SH.theta;
    if (sw > 2.5 * DEG && now - (AU.groanT ?? -99) > 15 && Math.random() < 0.3 * big) { AU.groanT = now; groanOne(GROAN_K * lvl * clamp(sw / (6 * DEG), 0.3, 1)); }
    else if (sw > 2 * DEG && now - (AU.creakT ?? -99) > 7 && Math.random() < 0.15 * big) { AU.creakT = now; creakOne(0.07 * lvl * big * (0.5 + 0.5 * Math.random())); } }
}
const GROAN_K = 1.0;
// ---------- what she shows on screen ----------
// a message stays long enough to read (a warning a little longer), then fades away; the same one again, while it is
// still up, is not shown twice
function uiLog(text, kind) {
  const L = $('log'); for (const m of L.children) if (m.textContent === text && !m.classList.contains('gone')) m.remove();
  const el = document.createElement('div'); el.className = 'msg' + (kind ? ' ' + kind : ''); el.textContent = text; L.prepend(el);
  while (L.children.length > 4) L.lastChild.remove();
  const life = Math.min(16000, 6000 + text.length * 45) + (kind === 'warn' ? 4000 : 0);
  setTimeout(() => { el.classList.add('gone'); setTimeout(() => el.remove(), 1600); }, life);
}
function uiStep() {
  const sp = Math.sin(SH.psi), cp = Math.cos(SH.psi), vx = SH.u * sp + SH.v * cp, vy = SH.u * cp - SH.v * sp, sog = Math.hypot(vx, vy) / KN, cog = Math.atan2(vx, vy) / DEG;
  setT($('hHdg'), fmt3(SH.psi / DEG) + '°'); setT($('hSog'), sog.toFixed(1));
  setT($('hWind'), `${POINTS[+$('sWdir').value]} ${SEA.windKn.toFixed(0)} · ${seaHere().Hs.toFixed(1)} m`); if (!$('seaPanel').hidden) seaNote();
  // what the panel no longer shows is on the controls: the autopilot's course on its button, a thruster's button lit while it runs
  setT($('bAP'), (NARROW.matches ? 'AP' : 'Autopilot') + (SH.ap.on ? ` ${fmt3(SH.ap.set)}°` : ''));
  $('bBtP').classList.toggle('on', SH.btOut < -0.05); $('bBtS').classList.toggle('on', SH.btOut > 0.05);
  // how far is left to the end of the track, and how long at her speed over the ground
  if (NAV.route && routeNearest(NAV.route, SH.x, SH.y).off < 3000) { const m = routeToGo(NAV.route, SH.x, SH.y), nm = m / 1852, hrs = sog > 1 ? nm / sog : 0, hh = Math.floor(hrs), mm = Math.round((hrs - hh) * 60);
    setT($('hTrkL'), 'To ' + routeDest(NAV.route)); setT($('hTrk'), (nm < 10 ? nm.toFixed(1) : nm.toFixed(0)) + ' nm' + (hrs > 0 && hrs < 48 ? ` ${hh}:${String(mm % 60).padStart(2, '0')}` : '')); }
  $('cTrk').hidden = !(NAV.route && routeNearest(NAV.route, SH.x, SH.y).off < 3000);   // off any track, nothing to show
  setT($('hTrial'), GAME.lastTrial);
  { const hC = $('ctl').offsetHeight; if (hC !== GAME.ctlH) { GAME.ctlH = hC; document.documentElement.style.setProperty('--ctlH', hC + 'px'); } }   // the chart kept clear of the controls as their buttons change
  const sep = NARROW.matches ? ' ' : ': '; setT($('bBow'), 'Bow' + sep + DOOR_WORD[DOOR.bowSaid]); setT($('bStern'), 'Stern' + sep + DOOR_WORD[DOOR.sternSaid]);
  setT($('bLines'), NARROW.matches ? (PORT.moor ? (PORT.moor.fast ? 'Let go' : 'Heaving…') : PORT.near ? 'Make fast' : 'Lines') : PORT.moor ? (PORT.moor.fast ? 'Lines: let go' : 'Lines: heaving in…') : PORT.near ? 'Lines: make fast' : 'Lines'); $('bLines').classList.toggle('on', !!PORT.near || !!PORT.moor);
}
// a turning trial measured whenever the helm goes hard over from a steady course: the advance at 90 degrees, the
// tactical diameter at 180
function trialStep() {
  const T = GAME.trial, hard = Math.abs(SH.rudderCmd) > 20 * DEG && !SH.ap.on;
  if (!T && hard && Math.abs(SH.r) < 0.004) GAME.trial = { psi0: SH.psi, x0: SH.x, y0: SH.y, turned: 0, last: SH.psi, adv: null, kn: Math.hypot(SH.u, SH.v) / KN };
  if (!T) return;
  if (!hard) { GAME.trial = null; return; }
  let d = SH.psi - T.last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; T.turned += Math.abs(d); T.last = SH.psi;
  const s = Math.sin(T.psi0), c = Math.cos(T.psi0), dx = SH.x - T.x0, dy = SH.y - T.y0, along = dx * s + dy * c, across = Math.abs(dx * c - dy * s);
  if (T.adv === null && T.turned >= Math.PI / 2) T.adv = along;
  if (T.turned >= Math.PI) { GAME.lastTrial = `Turn from ${T.kn.toFixed(1)} kn: advance ${T.adv.toFixed(0)} m, tactical diameter ${across.toFixed(0)} m (${(across / 99).toFixed(1)} L)`; uiLog(GAME.lastTrial); GAME.trial = null; }
}
// ---------- her wake: a ribbon laid along her track, on the sea ----------
const WAKE = (() => {
  const N = 400, pos = new Float32Array(N * 6), aw = new Float32Array(N * 6), idx = new Uint16Array((N - 1) * 6), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aw', new THREE.BufferAttribute(aw, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.ShaderMaterial({ uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), WATER_U, { uGeo: { value: 1 } }),
    vertexShader: SEA_GLSL + `attribute vec3 aw; varying vec3 vAw;
      #include <fog_pars_vertex>
      void main(){ vAw = aw; vec3 p = position; p.y = seaY(p.xz - uOrg) + 0.08; vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `varying vec3 vAw;
      #include <fog_pars_fragment>
      ` + NOISE_GLSL + `
      void main(){ float x = abs(vAw.x), z = vAw.z; vec2 m = vec2(vAw.x * 14.0, vAw.y);
        float lace = vnoise(m * 0.25) * 0.5 + vnoise(vec2(m.x * 0.9, m.y * 0.5) + 3.1) * 0.3 + vnoise(m * 1.9 + 9.7) * 0.2;
        float edge = 1.0 - smoothstep(0.5, 1.0, x + (vnoise(vec2(m.y * 0.1, sign(vAw.x) * 5.0)) - 0.5) * 0.4);
        float white = smoothstep(mix(0.74, 0.2, z), mix(0.74, 0.2, z) + 0.17, lace) * edge * (0.3 + 0.7 * z);
        float pale = edge * sqrt(z) * 0.4 * (0.4 + 0.6 * smoothstep(0.25, 0.7, lace));
        gl_FragColor = vec4(mix(vec3(0.5, 0.72, 0.72), vec3(0.93, 0.96, 0.96), clamp(white * 1.2, 0.0, 1.0)), clamp(max(white * 0.9, pale), 0.0, 0.9));
        #include <tonemapping_fragment>
        #include <fog_fragment>
      }`, transparent: true, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 2; scene.add(mesh);
  return { N, pos, aw, idx, g, mesh, pts: [] };
})();
function wakeStep() {
  const W = WAKE, P = W.pts, t = SH.t, sp = Math.sin(SH.psi), cp = Math.cos(SH.psi), spd = Math.hypot(SH.u, SH.v);
  const x = SH.x - sp * 48, y = SH.y - cp * 48, last = P[P.length - 1], gap = last ? Math.hypot(x - last.x, y - last.y) : 1e9;
  const I = clamp(0.25 * smooth(0.5, 3, spd) + 0.55 * smooth(3, 8, spd) + 0.2 * (Math.abs(SH.pitch[0]) + Math.abs(SH.pitch[1])) / 2, 0, 1);
  if (I > 0.03 && gap > 6) { P.push({ x, y, t, I, s: last ? last.s + gap : 0 }); if (P.length > W.N - 1) P.shift(); }
  while (P.length && P[0].I * Math.exp(-(t - P[0].t) / 90) < 0.03) P.shift();
  const pts = P.slice(); if (I > 0.03 && P.length && gap > 0.5) pts.push({ x, y, t, I, s: P[P.length - 1].s + gap });
  let q = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let tx = b.x - a.x, ty = b.y - a.y; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const age = t - p.t, str = p.I * Math.exp(-age / 90), hw = 7 + 0.18 * age;
    for (const sd of [-1, 1]) { const k = (i * 2 + (sd > 0 ? 1 : 0)) * 3; W.pos[k] = p.x - ty * hw * sd; W.pos[k + 1] = 0; W.pos[k + 2] = -(p.y + tx * hw * sd); W.aw[k] = sd; W.aw[k + 1] = p.s; W.aw[k + 2] = str; }
    if (i > 0) { const v = (i - 1) * 2; W.idx.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], q); q += 6; }
  }
  W.g.setDrawRange(0, q); W.g.attributes.position.needsUpdate = true; W.g.attributes.aw.needsUpdate = true; W.g.index.needsUpdate = true;
}
// ---------- the loop ----------
let last = performance.now(), uiAcc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const rdt = clamp((now - last) / 1000, 0, 0.1); last = now;
  if (GAME.running) {
    keysStep(rdt); padStep(rdt);
    // her physics in equal steps that use up exactly this frame's time, none longer than 0.05 s. (Stepping a fixed 0.05 s
    // and drawing whatever the last step left moved her, the view from her bridge and the sea, which runs on her clock,
    // only every third frame on a 60 Hz screen and every sixth on a 120 Hz one: a shudder.)
    const span = rdt * GAME.warp, n = span > 0 ? Math.min(80, Math.ceil(span / 0.05 - 1e-9)) : 0;
    for (let i = 0; i < n; i++) { shipStep(span / n); pilotStep(span / n); portHold(); trialStep(); }   // the pilot, or her lines, hold her where they will   // made fast, her lines hold her
    shipPose(SHIP);   // posed at once, so the spray and the wake below start from where she is now
    if (SH.slamT > (GAME.slamSeen || -99)) { GAME.slamSeen = SH.slamT; alarmJolt(SH.slamV * 0.45, true); if (GAME.warp <= 4) slamSound(SH.slamV); if (SH.slamV > 4.5 && (!GAME.slamTold || SH.t - GAME.slamTold > 60)) { GAME.slamTold = SH.t; uiLog(`She slammed: the bow came down at ${SH.slamV.toFixed(1)} m/s. Ease her, or take the sea at an angle.`, 'warn'); } }
    alarmsUpdate(rdt * GAME.warp, SHIP.deck, GAME.view); doorsStep(span); portStep(span);
    wakeStep(); sprayStep(Math.min(rdt * GAME.warp, 0.1)); exhaustStep(Math.min(rdt * GAME.warp, 0.1));
  }
  shipPose(SHIP); SHIP.doors.pose(DOOR.v, DOOR.r, DOOR.s); cameraStep(rdt); glassStep(GAME.running ? rdt * GAME.warp : 0); bridgeStep(rdt);
  if (WORLD.ready) {
    GAME.wAcc = (GAME.wAcc || 0) + rdt; if (GAME.wAcc > 0.4) { GAME.wAcc = 0; worldUpdate(SH.x, SH.y); }
    depthWindowUpdate(SH.x, SH.y); marksUpdate(SH.t, LIGHT.mode !== 'day'); labelsUpdate();
    LAND_U.uSeaCut.value = -1.2 * Math.hypot(2 * SEA.HsWind, SEA.swellH) - 1.5;
    // the wind sea re-tuned to the fetch about her, at most a sixth either way a second
    // (once a second of her time, but no more than three times a real second, however fast the clock runs)
    GAME.fAcc = (GAME.fAcc || 0) + (GAME.running ? rdt * GAME.warp : 0); GAME.fReal = (GAME.fReal || 0) + rdt; if (GAME.fAcc > 1 && GAME.fReal > 0.33) { GAME.fAcc = 0; GAME.fReal = 0; const r = clamp(fetchAt(SH.x, SH.y), 1500, SEA.fetch) / SEA.fetchRef;
      if (Math.abs(Math.log(r)) > 0.04) { seaRetune(SEA.fetchRef * clamp(r, 0.85, 1.18), SH.x, -SH.y, SH.t); seaMapBuild(); } }
  }
  // the water's middle a little towards the eye from her, so the fine part lies where it is seen
  const dx = camera.position.x - SH.x, dz = camera.position.z + SH.y, far = Math.hypot(dx, dz) > 600;
  const ox = far ? camera.position.x : SH.x + dx * 0.35, oz = far ? camera.position.z : -SH.y + dz * 0.35;
  waterUpdate(ox, oz, SH.t);
  { const U = WATER_U, sp = Math.sin(SH.psi), cp = Math.cos(SH.psi); U.uShip.value.set(SH.x - ox, -SH.y - oz, sp, -cp); U.uSpd.value = Math.max(0, SH.u); U.uKelLen.value = Math.min(1500, 60 + Math.max(0, SH.u) * 90); }
  sun.target.position.set(SH.x, 0, -SH.y); sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 400);
  skyDome.position.copy(camera.position); SKY_U.uOff.value.x += rdt * 0.004;
  const night = LIGHT.mode !== 'day';
  for (const L of SHIP.lights) {
    let show = night; if (show) { const a = Math.atan2(camera.position.x - SH.x, -camera.position.z - SH.y) / DEG - SH.psi / DEG, rel = wrap180(a); show = L.from < 0 ? (rel >= L.from && rel <= L.to) : L.from > 100 ? Math.abs(rel) >= 112.5 : (rel >= L.from && rel <= L.to); }
    L.s.visible = show; L.s.scale.setScalar(Math.max(1.5, camera.position.distanceTo(sun.target.position) * 0.012));
  }
  uiAcc += rdt; if (uiAcc > 0.1) { hullStep(); uiAcc = 0; uiStep(); audioStep(); }
  GAME.cAcc = (GAME.cAcc || 0) + rdt; if (GAME.cAcc > 0.25) { GAME.cAcc = 0; chartDraw(); }
  if (SH.hit > 0.12) { alarmJolt(SH.hit / 0.12); if (!GAME.hitT || SH.t - GAME.hitT > 10) { GAME.hitT = SH.t; uiLog(`Contact with the pier at ${(SH.hit / KN).toFixed(1)} kn`, SH.hit > 0.3 ? 'warn' : ''); } } SH.hit = 0;
  if (SH.ground > 0.3 && (!GAME.gndT || SH.t - GAME.gndT > 20)) { GAME.gndT = SH.t; alarmJolt(3); uiLog('Aground! Stop her and back off the way she came.', 'warn'); }
  if (HD) hdReflect();
  renderer.render(scene, camera);
}
// where she starts: stopped in Oban Bay, 250 m along the track and clear of the pier; off Oban, 700 m along the track for
// Craignure or for Castlebay and running; 4 nm out from Castlebay coming in; or out in the Firth of Lorn for trials
const START_ROUTE = { castlebay: /^Oban - Castlebay$/, barra: /^Oban - Castlebay$/, alongside: /^Oban - Castlebay$/, obanEmpty: /^Oban - Castlebay$/, castlebayEmpty: /^Oban - Castlebay$/ };
const AT_CASTLEBAY = { alongside: 1, castlebayEmpty: 1 };   // at Castlebay, her next run is to Oban: the track the other way
function startPlace(kind) {
  const R = NAV.route;
  if (kind === 'alongside' || kind === 'castlebayEmpty' || kind === 'obanEmpty') { const T = kind === 'obanEmpty' ? portAlongside('Oban', 'bow') : portAlongside('Castlebay', 'stern'); return { x: T.x, y: T.y, psi: T.psi, u: 0, lever: 0, ap: false, track: false }; }
  if (kind === 'trials' || !R) { const [x, y] = [47000, -32000]; return { x, y, psi: 225 * DEG, u: 16 * KN, lever: 0.72, ap: true, track: false }; }   // the Firth of Lorn, 160 m deep
  const P = routeAt(R, kind === 'barra' ? -7400 : kind === 'berth' ? 250 : 700);
  if (kind === 'berth') return { x: P.x, y: P.y, psi: P.psi, u: 0, lever: 0, ap: false, track: false };
  if (kind === 'barra') return { x: P.x, y: P.y, psi: P.psi, u: 15 * KN, lever: 0.7, ap: true, track: true };
  return { x: P.x, y: P.y, psi: P.psi, u: 12 * KN, lever: 0.6, ap: true, track: true };
}
function start() {
  audioInit(); if (AU.ctx && AU.ctx.state === 'suspended') AU.ctx.resume(); $('log').replaceChildren();   // a fresh start: none of the last run's messages
  const kind = (document.querySelector('input[name=start]:checked') || {}).value || 'underway';
  NAV.route = routeFind(START_ROUTE[kind] || /Craignure/i) || NAV.route; if (AT_CASTLEBAY[kind]) NAV.route = routeReverse(NAV.route); if (NAV.route) NAV.route.slowed = false;
  PILOT.on = false; GAME.touched = false; portReset(START_ROUTE[kind] ? Math.PI : 0);   // bound for Castlebay, her cars face aft, to drive off over her stern there
  const P = startPlace(kind);
  Object.assign(SH, { x: P.x, y: P.y, psi: wrapA(P.psi), u: P.u, v: 0, r: 0, t: 0, heave: 0, heaveV: 0, theta: 0, thetaV: 0, phi: 0, phiV: 0 });
  setLevers(P.lever, P.lever); SH.pitch = [P.lever, P.lever]; setRudder(0);
  SH.ap = { on: P.ap, set: Math.round(SH.psi / DEG), track: P.track }; $('bAP').classList.toggle('on', P.ap); doorsReset(); WAKE.pts.length = 0;
  const empty = kind === 'obanEmpty' || kind === 'castlebayEmpty'; if (empty) portEmpty(); alarmsInit();
  if (empty) doorCmd(kind === 'obanEmpty' ? 'bow' : 'stern');   // her door coming down for the queue ashore
  $('menu').hidden = true; GAME.running = true; if (WORLD.ready) SEA.fetchRef = clamp(fetchAt(SH.x, SH.y), 1500, SEA.fetch); seaFromPanel(); if (innerWidth < 760) $('seaPanel').hidden = true;   // on a phone the panel opens from its button
  if (WORLD.ready) { worldUpdate(SH.x, SH.y); DEP.cx = 1e9; }
  uiLog(kind === 'obanEmpty' ? 'Alongside at Oban, bow in, with her car deck empty. The bow is opening; the queue drives on for Castlebay. When they are all aboard, P has the pilot take her out and the autopilot run her there.'
    : kind === 'castlebayEmpty' ? 'Alongside at Castlebay, stern in, with her car deck empty. The stern door is coming down; the queue drives on for Oban. When they are all aboard, P has the pilot take her out and the autopilot run her there.'
    : kind === 'alongside' ? 'Alongside at Castlebay, stern in to the linkspan. Let the stern door down (N): the cars drive off, and the queue ashore comes aboard for Oban. Then raise the door and L lets her go.'
    : kind === 'berth' ? 'Stopped in Oban Bay. Pitch ahead (W) and helm (A/D) to get her going; P puts the autopilot on the track for Craignure. B and N work the bow and stern doors.'
    : kind === 'trials' ? 'Out in the Firth of Lorn on the autopilot. W/S the pitch, A/D the helm, P the autopilot, Z/X the bow thrusters, V the view.'
    : kind === 'castlebay' ? 'Off Oban on the track for Castlebay: 76 nm, nearly five hours at her service speed. T (or Time) runs the clock up to 32 times as fast. A/D takes her off the track; P puts her back.'
    : kind === 'barra' ? 'Coming in to Castlebay on the autopilot, 4 nm out. A mile out it eases her to dead slow; then the pilot swings her off the berth, backs her on to the linkspan and lets her stern door down. Any helm, lever or thruster and she is yours.'
    : 'Off Oban, following the track for Craignure on the autopilot. A/D or the helm takes her off it; P puts it back.');
}
panelInit(); panelControls();
// the HD page and the standard one link to each other, and each to the Loch Ranza's page of the same kind
{ const a = $('hdLink'); a.textContent = HD ? 'Standard graphics' : 'HD graphics (beta)';
  a.title = HD ? 'Lighter on the phone: no reflections' : 'Water that reflects the land, the ship and the sky. Needs a recent phone or a computer.';
  a.href = location.pathname + (HD ? '' : '?hd') + location.hash;
  const lr = document.querySelector('.shipSwitch a'); if (lr && HD) lr.href = '../hd/index.html'; }
$('bGo').onclick = start; $('bMenu').onclick = () => { $('menu').hidden = !$('menu').hidden; };
GAME.names = true;
$('bGo').disabled = true; setT($('bGo'), 'Loading the world…');
worldInit().then(() => { portBuild(); buildKisimul(); buildMarks(); buildLabels(); chartInit(); NAV.route = routeFind(/Craignure/i); const P = startPlace('underway'); Object.assign(SH, { x: P.x, y: P.y, psi: P.psi }); worldUpdate(SH.x, SH.y); })
  .catch((e) => { console.error(e); uiLog('The world did not load: open water only.', 'warn'); })
  .finally(() => { $('bGo').disabled = false; setT($('bGo'), 'Start'); });
resize(); requestAnimationFrame(frame);
window.clansman = { SH, SEA, SPRAY, AL, CARS, PORT, BERTHS, PILOT, portLines, apToggle, GAME, SHIP, WORLD, NAV, MARKS, DOOR, doorCmd, groundAt, seaH, shipStep, start, setLevers, setRudder, cycleView, camera, renderer, info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }) };
