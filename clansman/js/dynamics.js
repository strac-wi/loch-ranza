// How she handles and how she moves in a sea.
// Manoeuvring: surge, sway and yaw in her own frame (u ahead, v to starboard, r turning to starboard), with added mass
// from Clarke's (1982) regressions for her proportions; the hull's linear forces from the same, cross-flow drag on top
// for low speed and big drift angles; her resistance fitted so that 7.68 MW gives a little under 18 kn flat out and
// 16.5 kn at three quarters pitch; the propellers' thrust at constant shaft speed falling with her speed; the rudders
// in the propellers' slipstream (so they bite at low speed with the pitch on, and hardly at all with it off);
// two bow thrusters of 7.0 tonnes each, losing their grip above four knots; the wind on her topsides.
// Seakeeping: heave, pitch and roll, each a damped oscillator at her own natural period, driven by the sea's surface
// worked out under her at fifteen points, so she follows long waves, filters short ones and rolls up when the
// swell meets her near her roll period (about 9.5 s for a GM of 1.8 m, both assumed). Her bow can leave the water in a
// big head sea, and comes down with a slam.
'use strict';
const SH = {
  x: 0, y: 0, psi: 0, u: 0, v: 0, r: 0,
  lever: [0, 0], pitch: [0, 0], rudderCmd: 0, rudder: 0, bt: 0, btOut: 0, rpm: 600,
  heave: 0, heaveV: 0, theta: 0, thetaV: 0, phi: 0, phiV: 0, acc: [0, 0, 0],
  ap: { on: false, set: 0 }, slamT: -99, slamV: 0, slamN: 0, bowOut: false, bowImm: 1, t: 0,
  wind: { x: 0, y: 0 }, F: { T: [0, 0], R: 0, Yr: 0 },
};
let NR_K = 2.0;
const DYN = (() => {
  const L = C.L, T = C.T, m = C.disp, piTL = Math.PI * (T / L) ** 2, BT = C.B / T, BL = C.B / L, Cb = 0.6;
  const Yv = -piTL * (1 + 0.4 * Cb * BT), Yr = -piTL * (-0.5 + 2.2 * BL - 0.08 * BT), Nv = -piTL * (0.5 + 2.4 * T / L), Nr = -piTL * (0.25 + 0.039 * BT - 0.56 * BL);
  const Yvd = piTL * (1 + 0.16 * Cb * BT - 5.1 * BL * BL) * 0.5 * RHO * L ** 3, Nrd = piTL * (1 / 12 + 0.017 * Cb * BT - 0.33 * BL) * 0.5 * RHO * L ** 5;
  // her skegs, rudders and the twin-screw stern add to the bare hull's damping in sway and yaw: Clarke's bare-hull
  // figures let her overshoot a 10/10 zig-zag by twice the IMO limit; with these she meets it
  return { Yv: Yv * 1.3, Yr, Nv, Nr: Nr * NR_K, mx: m * 1.05, my: m + Yvd, Iz: m * (0.25 * L) ** 2 + Nrd,
    T0: 440e3,             // each propeller's bollard thrust at full pitch (about 115 kN per MW, a CPP's usual)
    Vz: 28.6,              // the speed at which full pitch would give no thrust
    Rc: 4253,              // resistance: Rc u|u| (1 + 0.5 (u / 8.49)^4)
    xR: -46, yP: 4.2, AR: 6.5, LamR: 1.5, Dp: 3.8, aH: 0.3, xH: -44.5, w: 0.18,   // rudders and propellers (assumed)
    BT: 2 * 68.7e3, xBT: 40,
    AF: 330, AL: 1550, xW: 4,
    wH: 2 * Math.PI / 5.0, zH: 0.3, wP: 2 * Math.PI / 5.2, zP: 0.35, wR: 2 * Math.PI / 9.5, zR: 0.05, cR: 0.9, GM: 1.8, KG: 7.0,
    PITCH_RATE: 1 / 12, RUDDER_RATE: 2.4 * DEG, RUDDER_MAX: 35 * DEG };
})();
const SAMPLE = []; for (const xb of [-42, -21, 0, 21, 42]) for (const yb of [-7, 0, 7]) SAMPLE.push([xb, yb]);
// the sea at a point in her own frame (xb ahead, yb to starboard) at time t
function seaAtBody(xb, yb, t) { const s = Math.sin(SH.psi), c = Math.cos(SH.psi), ex = SH.x + xb * s + yb * c, ny = SH.y + xb * c - yb * s; return seaH(ex, -ny, t); }
function shipStep(dt) {
  const D = DYN, S = SH, t = S.t;
  // the controls: pitch eases to its lever, the steering gear to its order (or the autopilot's), the thrusters spin up
  for (let i = 0; i < 2; i++) S.pitch[i] += clamp(S.lever[i] - S.pitch[i], -D.PITCH_RATE * dt, D.PITCH_RATE * dt);
  if (S.ap.on && typeof routeSteer === 'function') routeSteer();
  if (S.ap.on) { const err = wrap180(S.ap.set - S.psi / DEG) * DEG; S.rudderCmd = clamp(1.6 * err - 28 * S.r, -20 * DEG, 20 * DEG); }
  S.rudder += clamp(S.rudderCmd - S.rudder, -D.RUDDER_RATE * dt, D.RUDDER_RATE * dt);
  S.btOut += (S.bt - S.btOut) * Math.min(1, dt / 3);
  const u = S.u, v = S.v, r = S.r, U = Math.hypot(u, v);
  let X = 0, Y = 0, N = 0;
  // hull
  X -= D.Rc * u * Math.abs(u) * (1 + 0.5 * (Math.abs(u) / 8.49) ** 4) + 0.5 * RHO * C.L * C.T * 0.1 * v * Math.abs(v) * 0;
  const qL = 0.5 * RHO * C.L * C.L * U;
  Y += qL * (D.Yv * v + D.Yr * C.L * r); N += qL * C.L * (D.Nv * v + D.Nr * C.L * r);
  for (let k = 0; k < 10; k++) { const xb = -C.L / 2 + (k + 0.5) * C.L / 10, vl = v + xb * r, f = -0.5 * RHO * C.T * 1.1 * vl * Math.abs(vl) * C.L / 10; Y += f; N += f * xb; }
  // propellers
  const Ap = Math.PI * (D.Dp / 2) ** 2, Va = u * (1 - D.w);
  for (let i = 0; i < 2; i++) {
    // ahead, thrust falls with her speed and a part-pitched propeller drags; astern, about half as much thrust
    const p = S.pitch[i], Ti = p >= 0 ? D.T0 * (p * (1 - u / D.Vz) - (1 - p) * 0.35 * u / D.Vz) : p * 0.4 * D.T0 - 0.35 * D.T0 * u / D.Vz;
    S.F.T[i] = Ti; X += Ti; N += (i === 0 ? 1 : -1) * D.yP * Ti;   // [0] port, [1] starboard: the starboard screw ahead swings her bow to port
    // its rudder, in its slipstream
    const uR2 = Math.max(0, Va) ** 2 + (Ti > 0 ? 0.85 * 2 * Ti / (RHO * Ap) : 0), uR = Math.sqrt(uR2);
    if (uR > 0.05) {
      const beta = 0.5 * Math.atan2(v + D.xR * r, uR), a = S.rudder - beta, aa = Math.abs(a);
      const CL = Math.sign(a) * (aa < 0.61 ? 2.51 * aa : Math.max(0.75, 1.25 - (aa - 0.61) * 1.2));
      const q = 0.5 * RHO * D.AR * uR2, Lf = q * CL, Df = q * (0.012 + CL * CL / (Math.PI * D.LamR * 0.8));
      Y -= Lf * (1 + D.aH); N -= Lf * (D.xR + D.aH * D.xH); X -= Df;
    }
  }
  S.F.R = S.rudder;
  // bow thrusters
  const k = 1 / (1 + (u / 2.2) ** 2), Fb = S.btOut * D.BT * k; Y += Fb; N += Fb * D.xBT;
  // wind on her topsides: the air's velocity relative to her, in her frame
  const sp = Math.sin(S.psi), cp = Math.cos(S.psi), wa = S.wind.x * sp + S.wind.y * cp - u, wl = S.wind.x * cp - S.wind.y * sp - v;
  X += 0.5 * RHO_AIR * D.AF * 0.75 * wa * Math.abs(wa); const Yw = 0.5 * RHO_AIR * D.AL * 0.9 * wl * Math.abs(wl); Y += Yw; N += Yw * D.xW;
  // the seabed and the piers, once there is a world under her
  if (typeof contactForces === 'function') { const c = contactForces(S); if (c) { X += c.X; Y += c.Y; N += c.N; S.ground = c.ground; S.hit = Math.max(S.hit || 0, c.hit); } }
  // integrate the manoeuvring
  S.u += (X / D.mx + v * r * D.my / D.mx) * dt;
  S.v += (Y / D.my - u * r * D.mx / D.my) * dt;
  S.r += (N / D.Iz) * dt;
  S.psi = wrapA(S.psi + S.r * dt);
  S.x += (S.u * sp + S.v * cp) * dt; S.y += (S.u * cp - S.v * sp) * dt;
  // seakeeping: the surface under her, fifteen points; its mean, its slope along and across her
  let h0 = 0, hx = 0, hy = 0;
  for (const [xb, yb] of SAMPLE) { const h = seaAtBody(xb, yb, t); h0 += h; hx += h * xb; hy += h * yb; }
  h0 /= 15; hx /= (3 * 2 * (42 * 42 + 21 * 21)); hy /= (5 * 2 * 49);
  const heel = -(Yw * 7) / (C.disp * G * D.GM) - (u * r) * (D.KG - C.T / 2) / (G * D.GM);   // the wind leans her over, and a turn outwards
  const aH = D.wH ** 2 * (h0 - S.heave) - 2 * D.zH * D.wH * S.heaveV;
  const aP = D.wP ** 2 * (Math.atan(hx) * 0.9 - S.theta) - 2 * D.zP * D.wP * S.thetaV;
  const aRl = D.wR ** 2 * (-Math.atan(hy) * 0.8 + heel - S.phi) - 2 * D.zR * D.wR * S.phiV - D.cR * S.phiV * Math.abs(S.phiV);
  S.heaveV += aH * dt; S.heave += S.heaveV * dt; S.thetaV += aP * dt; S.theta += S.thetaV * dt; S.phiV += aRl * dt; S.phi += S.phiV * dt;
  S.acc = [aH, aP, aRl];
  // the forefoot: out of the water, and how hard she comes back down
  const zb = S.heave + Math.sin(S.theta) * 42, imm = seaAtBody(42, 0, t) - zb + 3.0, rate = (imm - S.bowImm) / dt;
  if (imm < -0.2) S.bowOut = true;
  else if (S.bowOut && imm > 0) { S.bowOut = false; if (rate > 3.0) { S.slamT = t; S.slamV = rate; S.slamN++; } }
  S.bowRate = S.bowRate === undefined ? 0 : S.bowRate + ((imm - S.bowImm) / dt - S.bowRate) * Math.min(1, dt * 6);   // how fast the forefoot is going down into the sea
  S.bowImm = imm;
  S.t += dt;
}
// her pose for drawing: where she is, which way she heads, and how she lies
function shipPose(ship) {
  ship.root.position.set(SH.x, 0, -SH.y); ship.root.rotation.y = -SH.psi;
  ship.motion.position.y = SH.heave; ship.motion.rotation.set(SH.theta, 0, -SH.phi, 'YXZ');   // bow up is +theta about her x; starboard down is +phi
  // her matrices now, from the root down: the views from her bridge and car deck, and the spray off her bow, are placed by them,
  // and a stale root left them where she was a frame ago (3 m astern of her at 32 times the clock)
  ship.root.updateMatrixWorld(true);
}
