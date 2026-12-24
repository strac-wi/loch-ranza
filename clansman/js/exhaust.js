// Her funnel's exhaust: a thin grey smoke off the tops of her two diesels' uptakes, rising, spreading and fading as the
// wind and her own way carry it off; more of it, and darker, as her pitch comes on (and a darker puff as she is opened
// up quickly); and just over the outlets the hot gas itself, a faint warm haze that is gone in a second (the shimmer of
// heat would need the whole picture drawn twice, too dear on a phone).
'use strict';
const EXH_N = 700;
const EXH = (() => {
  const pos = new Float32Array(EXH_N * 3), sa = new Float32Array(EXH_N * 3), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSA', new THREE.BufferAttribute(sa, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), { uH: { value: 600 }, uLit: { value: 1 } }),
    vertexShader: `attribute vec3 aSA; varying float vA; varying float vT; uniform float uH;
      #include <fog_pars_vertex>
      void main(){ vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSA.x * projectionMatrix[1][1] * uH * 0.5 / max(0.3, -mvPosition.z); vA = aSA.y; vT = aSA.z;
        #include <fog_vertex>
      }`,
    fragmentShader: `varying float vA; varying float vT; uniform float uLit;
      #include <fog_pars_fragment>
      void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0 || vA <= 0.0) discard;
        // smoke grey, darker for a heavy puff (vT up to 1), the haze a warm pale (vT < 0)
        vec3 c = vT < 0.0 ? vec3(0.86, 0.82, 0.76) : mix(vec3(0.70, 0.69, 0.68), vec3(0.30, 0.29, 0.28), vT);
        gl_FragColor = vec4(c * uLit, vA * (1.0 - r) * (1.0 - r * 0.6));
        #include <fog_fragment>
      }`,
    transparent: true, depthWrite: false, fog: true });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 2; scene.add(pts);
  return { pts, pos, sa, g, vel: new Float32Array(EXH_N * 3), life: new Float32Array(EXH_N), max: new Float32Array(EXH_N), size: new Float32Array(EXH_N), dark: new Float32Array(EXH_N), i: 0, acc: 0, load: 0 };
})();
const _ev = new THREE.Vector3();
function exhaustStep(dt) {
  if (!GAME.running || !SHIP.motion || dt <= 0) return;
  const E = EXH, load = (Math.abs(SH.pitch[0] || 0) + Math.abs(SH.pitch[1] || 0)) / 2, dl = Math.max(0, load - E.load) / dt; E.load = load;
  E.heavy = Math.max((E.heavy || 0) - dt * 0.5, clamp(dl * 0.8, 0, 1));
  const U = SEA.windKn * KN, to = (SEA.windFrom + 180) * DEG, wx = Math.sin(to) * U, wz = -Math.cos(to) * U, sp = Math.sin(SH.psi), cp = Math.cos(SH.psi), vx = SH.u * sp, vz = -SH.u * cp, rnd = Math.random;
  E.acc += dt * (5 + 16 * load);
  while (E.acc >= 1) {
    E.acc -= 1;
    for (const s of [-1, 1]) {   // her two uptakes, either side of the funnel's middle, at its top
      const zt = 26.5 + (20.9 - C.DECK7) * 0.16 + 0.3; _ev.set(s * 0.55, 21.1, zt).applyMatrix4(SHIP.motion.matrixWorld);
      const i = E.i, k = i * 3; E.i = (E.i + 1) % EXH_N;
      E.pos[k] = _ev.x; E.pos[k + 1] = _ev.y; E.pos[k + 2] = _ev.z; E.vel[k] = vx + (rnd() - 0.5) * 0.6; E.vel[k + 1] = 3.5 + rnd() * 1.5; E.vel[k + 2] = vz + (rnd() - 0.5) * 0.6;
      const haze = rnd() < 0.3; E.life[i] = E.max[i] = haze ? 0.6 + rnd() * 0.5 : 6 + rnd() * 4; E.size[i] = haze ? 1.0 + rnd() * 0.6 : 1.4 + rnd() * 0.8; E.dark[i] = haze ? -1 : clamp(0.05 + load * 0.22 + E.heavy * 0.6, 0, 1);
    }
  }
  const P = E.pos, V = E.vel, A = E.sa;
  for (let i = 0; i < EXH_N; i++) {
    const k = i * 3; if (E.life[i] <= 0) { if (A[k + 1] !== 0) A[k + 1] = 0; continue; }
    E.life[i] -= dt; const f = Math.max(0, E.life[i] / E.max[i]), age = 1 - f, dr = Math.min(1, 0.55 * dt);
    V[k] += (wx - V[k]) * dr; V[k + 2] += (wz - V[k + 2]) * dr; V[k + 1] += (0.25 - V[k + 1]) * Math.min(1, 0.4 * dt);   // the wind takes it; its rise slows as it cools
    P[k] += V[k] * dt; P[k + 1] += V[k + 1] * dt; P[k + 2] += V[k + 2] * dt;
    const haze = E.dark[i] < 0;
    A[k] = E.size[i] * (haze ? 1 + age * 1.5 : 1 + age * 10); A[k + 1] = haze ? 0.05 * f : (0.05 + 0.08 * Math.max(0, E.dark[i])) * Math.min(1, age * 4) * f * f; A[k + 2] = E.dark[i];
  }
  E.g.attributes.position.needsUpdate = true; E.g.attributes.aSA.needsUpdate = true;
  E.pts.material.uniforms.uH.value = renderer.getDrawingBufferSize(_ev2).y; E.pts.material.uniforms.uLit.value = LIGHTS[LIGHT.mode].exp < 1 ? 0.4 + 0.6 * LIGHTS[LIGHT.mode].exp : 1;
}
const _ev2 = new THREE.Vector2();
