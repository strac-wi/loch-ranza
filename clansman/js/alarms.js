// Car alarms on the car deck (each sounding its car's own horn, in bursts: no sirens), as on the Loch Ranza: a shock sensor in most, a tilt sensor in about a third, each as touchy
// as its own. A shock sensor feels a knock, not the slow rise and fall of a seaway however big (that is the tilt
// sensor's business); set a minute after she sails (the drivers having locked up and gone up to the lounges), noting how the
// car lay then. A hard slam, a lasting heel or a heavy knock alongside sets the touchy ones off: 25 seconds of noise, the
// indicators flashing, twice at most before the owner is called down to switch it off.
'use strict';
const ALARM_SOUNDS = ['sweep', 'whoop', 'two-tone', 'horn'];
const AL = { armAt: 0, jolts: [], ringing: 0, total: 0, told: -99, fT: 0, fP: 0 }, AL_MAX = 2;
function alarmsInit(seed = 5) {
  const rnd = mulberry(seed);
  // Almost every alarm shrugs off a seaway. A tilt sensor answers a change of the car's lie that lasts (a wheel off, a
  // jack under it), not the roll she swings through and back, so it reads her attitude smoothed over several seconds:
  // a lasting heel of 15 to 25 degrees for most, 7 to 10 for a touchy one. A shock sensor wants a hard knock: a heavy
  // slam, a bad landing, the ground. About one car in twenty-five is touchy (an old unit, or set to its most sensitive),
  // and those are what is heard, now and then, in the fiercest weather (Force 11 and 12): below that the sea sets none off.
  for (const c of CARS) { const touchy = rnd() < 0.04; if (c.alarm && c.alarm.snd) alarmStop(c.alarm);
    c.alarm = { has: !c.big && !c.gone && rnd() < 0.85, touchy, tilt: rnd() < (touchy ? 0.6 : 0.3), tiltLim: (touchy ? 7 + rnd() * 3 : 15 + rnd() * 10) * DEG, shock: touchy ? 1.6 + rnd() * 0.8 : 4.5 + rnd() * 2,
      kind: ALARM_SOUNDS.indexOf('horn'), hornF: 360 + rnd() * 150, hornGap: 1.15 + rnd() * 0.25, hornRate: 1.1 + rnd() * 0.8, armT: 0, ref: null, until: -99, n: 0, rest: -99, snd: null, chirpT: -99 }; }
  AL.armAt = SH.t + 45; AL.fT = SH.theta; AL.fP = SH.phi;
}
function alarmJolt(g, sea) { if (g > 0.25 && (!sea || SEA.windKn >= 55)) AL.jolts.push(g); }   // the sea's knocks count only in the fiercest wind, Force 11 and 12
function alarmsUpdate(dt, deck, listen) {
  const t = SH.t, jolts = AL.jolts; AL.jolts = []; let ringing = 0, changed = false, live = AL.ringing;
  { const k = 1 - Math.exp(-dt / 6); AL.fT += (SH.theta - AL.fT) * k; AL.fP += (SH.phi - AL.fP) * k; }   // her attitude, smoothed: the roll she swings through and back averages out
  for (const c of CARS) {
    const L = c.alarm; if (!L || !L.has || c.gone || c.moving) { if (L && L.snd) alarmStop(L); if (L && L.lit) { L.lit = false; deck.ind.setColorAt(c.i, _alc.setHex(0x6b4a1c)); deck.ga[c.i] = 0; changed = true; } continue; }   // gone ashore, or her driver at the wheel
    if (!L.armT) L.armT = AL.armAt + Math.random() * 40;
    if (t < L.armT) continue;
    if (!L.ref) { L.ref = [AL.fT, AL.fP]; L.blipT = t + 0.35; }
    const xb = -c.z;   // forward of amidships: a slam is felt most at the bow
    let shock = 0;
    for (const g of jolts) shock = Math.max(shock, g * clamp(0.5 + 0.5 * (xb + 45) / 90, 0.35, 1) * (0.8 + 0.4 * Math.random()));
    const tilt = SEA.windKn >= 55 ? Math.max(Math.abs(AL.fT - L.ref[0]), Math.abs(AL.fP - L.ref[1])) : 0;
    const on0 = t < L.until;
    if (!on0 && L.n < 2 && t > L.rest) {
      const why = shock > L.shock ? 'shock' : L.tilt && tilt > L.tiltLim ? 'tilt' : null;
      // heard, not reported: no message on the screen; and never more than a few at once (the crew go down to the rest)
      if (why && live < AL_MAX + (why === 'shock' && shock > 5 ? 1 : 0)) { L.until = t + 25; L.n++; AL.total++; live++; }   // a really hard knock wakes a few more
      else if (why) L.rest = t + 20 + Math.random() * 40;
      else if (L.touchy && shock > L.shock * 0.8 && t - L.chirpT > 12) { L.chirpT = t; alarmChirp(c, listen); }
    }
    if (on0 && t >= L.until - dt) { L.rest = t + 30; L.ref = [AL.fT, AL.fP]; }
    const on = t < L.until, lit = on ? Math.floor(t * 2.6) % 2 === 0 : (L.blipT && t < L.blipT && Math.floor((L.blipT - t) * 12) % 2 === 0);
    if (lit !== L.lit) { L.lit = lit; deck.ind.setColorAt(c.i, _alc.setHex(lit ? 0xffb431 : 0x6b4a1c)); deck.ga[c.i] = lit ? 1 : 0; changed = true; }
    if (on) { ringing++; if (!L.snd) alarmStart(L); } else if (L.snd) alarmStop(L);
    if (L.snd) alarmPlace(c, L, listen);
  }
  if (changed) { deck.ind.instanceColor.needsUpdate = true; deck.glow.geometry.attributes.aA.needsUpdate = true; }
  AL.ringing = ringing;
}
const _alc = new THREE.Color(), _alv = new THREE.Vector3();
// how loud a car is: on the car deck by its distance; from the bridge or outside, through steel, faintly. Many going at
// once are a din, not many times as loud: each is turned down by the square root of how many are going
function alarmLevel(c, listen) {
  if (!AU.ctx || !AU.on) return 0;
  _alv.set(c.x, c.y + 0.8, c.z); SHIP.motion.localToWorld(_alv); const d = _alv.distanceTo(camera.position), n = Math.sqrt(Math.max(1, AL.ringing));
  return (listen === 'carDeck' ? 0.08 / (1 + Math.max(0, d - 4) / 14) : 0.004 / (1 + d / 60)) / n;
}
function alarmVoice(kind, L = {}) {
  const ctx = AU.ctx, o = ctx.createOscillator(), lfo = ctx.createOscillator(), dep = ctx.createGain(), gate = ctx.createGain(), out = ctx.createGain(), lp = ctx.createBiquadFilter(), pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  lp.type = 'lowpass'; lp.frequency.value = 6000; out.gain.value = 0; const extra = [];
  if (kind === 'sweep') { o.type = 'square'; o.frequency.value = 1050; lfo.type = 'triangle'; lfo.frequency.value = 0.9; dep.gain.value = 450; gate.gain.value = 1; }
  else if (kind === 'whoop') { o.type = 'sawtooth'; o.frequency.value = 1000; lfo.type = 'sawtooth'; lfo.frequency.value = 1.6; dep.gain.value = 500; gate.gain.value = 1; }
  else if (kind === 'two-tone') { o.type = 'square'; o.frequency.value = 1100; lfo.type = 'square'; lfo.frequency.value = 2.2; dep.gain.value = 170; gate.gain.value = 1; }
  else { const f = L.hornF || 405; o.type = 'sawtooth'; o.frequency.value = f; const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = f * (L.hornGap || 1.25); o2.connect(gate); o2.start(); extra.push(o2);
    lfo.type = 'square'; lfo.frequency.value = L.hornRate || 1.4; dep.gain.value = 0; gate.gain.value = 0.5; const g2 = ctx.createGain(); g2.gain.value = 0.5; lfo.connect(g2); g2.connect(gate.gain); extra.push(g2); lp.frequency.value = 2400; }
  lfo.connect(dep); dep.connect(o.frequency); o.connect(gate); gate.connect(lp); lp.connect(out);
  // the car deck's echo: the same signal again a little later and lower, the steel box ringing
  const dl = ctx.createDelay(0.5), dg = ctx.createGain(); dl.delayTime.value = 0.09; dg.gain.value = 0.35; lp.connect(dl); dl.connect(dg); dg.connect(out);
  if (pan) { out.connect(pan); pan.connect(AU.master); } else out.connect(AU.master);
  o.start(); lfo.start(); return { o, lfo, out, lp, pan, extra };
}
function alarmStart(L) { if (!AU.ctx) return; try { L.snd = alarmVoice(ALARM_SOUNDS[L.kind], L); } catch (e) { L.snd = null; } }
function alarmStop(L) { const v = L.snd; L.snd = null; if (!v) return; v.out.gain.setTargetAtTime(0, AU.ctx.currentTime, 0.05);
  setTimeout(() => { try { v.o.stop(); v.lfo.stop(); v.extra.forEach(x => x.stop && x.stop()); v.out.disconnect(); } catch (e) { } }, 400); }
function alarmChirp(c, listen) {
  const k = alarmLevel(c, listen) * 0.5; if (!(k > 0.001)) return;
  // two short toots of the car's own horn
  const ctx = AU.ctx, t = ctx.currentTime, L = c.alarm || {}, f = L.hornF || 405, g = ctx.createGain(), lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = listen === 'carDeck' ? 2400 : 700; g.gain.value = 0;
  for (const t0 of [0.01, 0.22]) { g.gain.setValueAtTime(k, t + t0); g.gain.setValueAtTime(0, t + t0 + 0.1); }
  for (const fr of [f, f * (L.hornGap || 1.25)]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(lp); o.start(t); o.stop(t + 0.4); }
  lp.connect(g); g.connect(AU.master);
}
function alarmPlace(c, L, listen) {
  const v = L.snd, t = AU.ctx.currentTime; v.out.gain.setTargetAtTime(alarmLevel(c, listen), t, 0.1);
  v.lp.frequency.setTargetAtTime(listen === 'carDeck' ? (ALARM_SOUNDS[L.kind] === 'horn' ? 2400 : 6000) : 700, t, 0.1);
  if (v.pan) { _alv.set(c.x, c.y + 0.8, c.z); SHIP.motion.localToWorld(_alv); _alv.project(camera); v.pan.pan.setTargetAtTime(clamp(_alv.x, -0.9, 0.9), t, 0.1); }
}
