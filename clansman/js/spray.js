// Spray: drops thrown into the air, carried off by the wind, falling back to the sea. Three sources:
//   her bow, when it buries itself in a sea or slams down on one: a burst out and up from the stem and the flare,
//   which the wind and her own way carry back over the foredeck and, in a big sea, the bridge;
//   spindrift, from a gale up: the tops of breaking crests blown off downwind in streaks of spray;
//   the shore, where a swell breaks against rock: a burst up the face as each crest arrives.
'use strict';
const SPRAY_N = 7000;
const SPRAY = (() => {
  const pos = new Float32Array(SPRAY_N * 3), sa = new Float32Array(SPRAY_N * 2), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSA', new THREE.BufferAttribute(sa, 2));
  const mat = new THREE.ShaderMaterial({
    uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), { uH: { value: 600 }, uLit: { value: 1 } }),
    vertexShader: `attribute vec2 aSA; varying float vA; uniform float uH;
      #include <fog_pars_vertex>
      void main(){ vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSA.x * projectionMatrix[1][1] * uH * 0.5 / max(0.15, -mvPosition.z); vA = aSA.y;
        #include <fog_vertex>
      }`,
    fragmentShader: `varying float vA; uniform float uLit;
      #include <fog_pars_fragment>
      void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0 || vA <= 0.0) discard;
        gl_FragColor = vec4(vec3(0.9, 0.94, 0.96) * uLit, vA * (1.0 - r) * (1.0 - r));
        #include <fog_fragment>
      }`,
    transparent: true, depthWrite: false, fog: true });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 3; scene.add(pts);
  return { pts, pos, sa, g, vel: new Float32Array(SPRAY_N * 3), life: new Float32Array(SPRAY_N), max: new Float32Array(SPRAY_N), size: new Float32Array(SPRAY_N), floor: new Float32Array(SPRAY_N), drag: new Float32Array(SPRAY_N), i: 0, live: 0, crestAcc: 0, shoreAcc: 0 };
})();
// one drop (or a cloud of them, drawn as one) at three.js position (x, y, z), velocity (vx, vy, vz), lasting life seconds
function sprayEmit(x, y, z, vx, vy, vz, life, size, floor, drag = 1.2) {
  const S = SPRAY, i = S.i, k = i * 3; S.i = (S.i + 1) % SPRAY_N;
  S.pos[k] = x; S.pos[k + 1] = y; S.pos[k + 2] = z; S.vel[k] = vx; S.vel[k + 1] = vy; S.vel[k + 2] = vz;
  S.life[i] = S.max[i] = life; S.size[i] = size; S.floor[i] = floor; S.drag[i] = drag;
}
const _sv = new THREE.Vector3(), _sq = new THREE.Vector3();
// her bow in a sea: how hard the forefoot is going down into the water, from the dynamics' immersion and its rate
function sprayBow(dt) {
  const spd = Math.max(0, SH.u), rate = SH.bowRate || 0, slam = SH.slamT > (SPRAY.slamSeen || -99);
  let n = 0, up = 0;
  if (slam) { SPRAY.slamSeen = SH.slamT; n = Math.round(clamp(260 + SH.slamV * 120, 260, 1400)); up = 6 + SH.slamV * 2.6; }
  else if (rate > 1.2 && SH.bowImm > -0.5 && SH.bowImm < 2.5 && spd > 2) { SPRAY.bowAcc = (SPRAY.bowAcc || 0) + (rate - 1.2) * (spd / 8) * 900 * dt; n = Math.floor(SPRAY.bowAcc); SPRAY.bowAcc -= n; up = 3 + rate * 2.2; }
  if (!n) return;
  SPRAY.bowN = (SPRAY.bowN || 0) + n;
  const M = SHIP.motion;   // posed (and its matrices brought up to date) by shipPose
  const sp = Math.sin(SH.psi), cp = Math.cos(SH.psi), vx = SH.u * sp, vz = -SH.u * cp, rnd = Math.random;
  for (let k = 0; k < n; k++) {
    const side = rnd() < 0.5 ? -1 : 1, zl = -44 + rnd() * 9, xl = side * (hullHB(zl, 1) + 0.3) * (0.4 + 0.6 * rnd());
    _sv.set(xl, 0.5 + rnd() * 2.5, zl).applyMatrix4(M.matrixWorld);
    const out = (2 + rnd() * 6) * (0.4 + spd / 10), lift = up * (0.5 + rnd() * 0.8), fwd = rnd() * 3;
    // thrown out sideways and up and a little ahead, on top of her own way
    const ox = side * cp, oz = side * sp;   // her starboard in three.js's axes is (cos psi, 0, sin psi)
    sprayEmit(_sv.x, _sv.y, _sv.z, vx + ox * out + sp * fwd, lift, vz + oz * out - cp * fwd, 1.6 + rnd() * 1.8, 0.4 + rnd() * rnd() * 2.4, _sv.y - 4, 0.8 + rnd() * 1.6);
  }
  // and the mist it leaves: big soft clouds, slower to fall, that the wind takes aft along her and over her upperworks
  const mist = Math.round(n * (slam ? 0.22 : 0.08));
  for (let k = 0; k < mist; k++) {
    const side = rnd() < 0.5 ? -1 : 1, zl = -44.5 + rnd() * 12, xl = side * hullHB(zl, 1) * rnd();
    _sv.set(xl, 2 + rnd() * 4, zl).applyMatrix4(M.matrixWorld);
    const lift = up * (0.7 + rnd() * 0.9), ox = side * cp, oz = side * sp, out = 1 + rnd() * 4;
    sprayEmit(_sv.x, _sv.y, _sv.z, vx + ox * out, lift, vz + oz * out, 2.4 + rnd() * 2.2, 2.5 + rnd() * 4.5, _sv.y - 9, 0.35 + rnd() * 0.5);
  }
}
// spindrift: tops of breaking crests about the ship, from Force 8 or so
function sprayCrests(dt) {
  const kn = SEA.windKn; if (kn < 27) return;
  const S = SPRAY, U = kn * KN, to = (SEA.windFrom + 180) * DEG, wx = Math.sin(to) * U, wz = -Math.cos(to) * U, rnd = Math.random;
  S.crestAcc = Math.min(6, S.crestAcc + smooth(27, 55, kn) * 120 * dt);
  let tries = 0;
  while (S.crestAcc >= 1 && tries++ < 60) {
    const a = rnd() * Math.PI * 2, r = 20 + rnd() * rnd() * 380, x = camera.position.x + Math.cos(a) * r, z = camera.position.z + Math.sin(a) * r;
    if (typeof WORLD !== 'undefined' && WORLD.ready && groundAt(x, -z) > -3) continue;
    // the wind sea's height here, against its standard deviation: only the tall crests lose their tops
    let h = 0; for (const c of SEA.trains) if (c.kind === 'wind') h += c.a * Math.sin(c.k * (c.dx * x + c.dz * z) - c.w * SH.t + c.ph);
    if (h * (WORLD.ready ? seaShare(x, -z)[0] : 1) / SEA.sigWind < 1.3) continue;
    S.crestAcc -= 1;
    const y = seaH(x, z, SH.t), m = 6 + Math.floor(rnd() * 10);
    for (let k = 0; k < m; k++) sprayEmit(x + (rnd() - 0.5) * 3, y + rnd() * 0.6, z + (rnd() - 0.5) * 3, wx * (0.35 + rnd() * 0.3), 0.6 + rnd() * 1.8, wz * (0.35 + rnd() * 0.3), 1.0 + rnd() * 1.6, 0.4 + rnd() * 1.2, y - 1, 0.6);
  }
}
// the shore: where a swell runs onto rock near her, a burst up the face as a crest arrives
function sprayShore(dt) {
  if (typeof WORLD === 'undefined' || !WORLD.ready || SEA.swellH < 0.8) return;
  const S = SPRAY, rnd = Math.random; S.shoreAcc = Math.min(6, S.shoreAcc + SEA.swellH * 18 * dt);
  let tries = 0;
  while (S.shoreAcc >= 1 && tries++ < 80) {
    const a = rnd() * Math.PI * 2, r = 60 + rnd() * 2500, x = camera.position.x + Math.cos(a) * r, y = -camera.position.z + Math.sin(a) * r;
    const h0 = groundAt(x, y); if (h0 < -2.5 || h0 > 0.5) continue;   // the water's edge
    const steep = Math.abs(groundAt(x + 12, y) - groundAt(x - 12, y)) + Math.abs(groundAt(x, y + 12) - groundAt(x, y - 12)); if (steep < 6) continue;   // rock, not a beach
    const share = seaShare(x, y)[1]; if (share < 0.15) continue;
    // a crest of the swell arriving now
    let sw = 0; for (const c of SEA.trains) if (c.kind === 'swell') sw += c.a * Math.sin(c.k * (c.dx * x - c.dz * y) - c.w * SH.t + c.ph);
    if (sw < 0.55 * SEA.swellH * 0.5) continue;
    S.shoreAcc -= 1;
    const H = SEA.swellH * share, m = Math.round(clamp(H * 40, 15, 260)), up = 4 + H * 3.2;
    for (let k = 0; k < m; k++) sprayEmit(x + (rnd() - 0.5) * 10, 0.5 + rnd(), -(y + (rnd() - 0.5) * 10), (rnd() - 0.5) * 4, up * (0.4 + rnd() * 0.8), (rnd() - 0.5) * 4, 1.8 + rnd() * 2.2, 0.8 + rnd() * 2.6, -1.5, 0.7);
  }
}
function sprayStep(dt) {
  sprayBow(dt); sprayCrests(dt); sprayShore(dt);
  const S = SPRAY, P = S.pos, V = S.vel, A = S.sa, U = SEA.windKn * KN, to = (SEA.windFrom + 180) * DEG, wx = Math.sin(to) * U, wz = -Math.cos(to) * U;
  let live = 0;
  for (let i = 0; i < SPRAY_N; i++) {
    if (S.life[i] <= 0) { if (A[i * 2 + 1] !== 0) { A[i * 2] = 0; A[i * 2 + 1] = 0; } continue; }
    const k = i * 3; S.life[i] -= dt; live++;
    // the air drags each drop towards the wind's own speed; gravity
    const dr = Math.min(1, S.drag[i] * dt); V[k] += (wx - V[k]) * dr; V[k + 2] += (wz - V[k + 2]) * dr; V[k + 1] -= 9.81 * dt; V[k + 1] *= 1 - 0.3 * dr;
    P[k] += V[k] * dt; P[k + 1] += V[k + 1] * dt; P[k + 2] += V[k + 2] * dt;
    if (P[k + 1] < S.floor[i]) { S.life[i] = 0; A[i * 2 + 1] = 0; continue; }
    const f = S.life[i] / S.max[i]; A[i * 2] = S.size[i] * (1 + 1.6 * (1 - f)); A[i * 2 + 1] = (S.size[i] < 2 ? 0.75 : 0.5) * Math.min(1, f * 2.5) * Math.min(1, (1 - f) * 15 + 0.3);
  }
  S.live = live; S.g.attributes.position.needsUpdate = true; S.g.attributes.aSA.needsUpdate = true;
  S.pts.material.uniforms.uH.value = renderer.getDrawingBufferSize(_s2).y; S.pts.material.uniforms.uLit.value = LIGHTS[LIGHT.mode].exp < 1 ? 0.55 + 0.45 * LIGHTS[LIGHT.mode].exp : 1;
}
const _s2 = new THREE.Vector2();
