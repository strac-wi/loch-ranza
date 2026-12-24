// The sea: a wind sea and an Atlantic swell, each a handful of long-crested trains, drawn on a mesh of rings about a
// point that follows the ship, and the same sum the ship's motion is worked out from.
'use strict';
const NT = 10;   // trains in all: seven for the wind sea, three for the swell
const BEAUFORT = [['Calm', 0.5], ['Light air', 2], ['Light breeze', 5], ['Gentle breeze', 8.5], ['Moderate breeze', 13.5], ['Fresh breeze', 19], ['Strong breeze', 24.5],
  ['Near gale', 30.5], ['Gale', 37], ['Severe gale', 44], ['Storm', 51.5], ['Violent storm', 59.5], ['Hurricane force', 68]];
const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const SEA = { trains: [], Hs: 0, HsWind: 0, TpWind: 0, sigWind: 1e-3, windKn: 0, windFrom: 0, swellH: 0, swellT: 10, swellFrom: 0, fetch: 150000, storm: 0 };
// The wind sea from the wind (the JONSWAP fits for a fetch, no more than a fully grown Pierson-Moskowitz sea), its energy
// spread over seven trains about the peak and up to 45 degrees either side of the wind; the swell, given, in three
// trains close about its own period and direction. Each train's height is its share of the sea's (Hs = 4 sqrt(m0)).
function seaSetup(o) {
  const rnd = mulberry(o.seed || 7), U = Math.max(0.3, o.windKn * KN), F = o.fetch || SEA.fetchRef || SEA.fetch, x = G * F / (U * U);
  const HsW = Math.min(0.0016 * Math.sqrt(x) * U * U / G, 0.21 * U * U / G), TpW = Math.max(1.2, Math.min(0.286 * Math.cbrt(x) * U / G, 7.16 * U / G));
  const T = [], add = (kind, Tp, from, w, f) => { const L = G * Tp * Tp / (2 * Math.PI), to = (from + 180) * DEG; T.push({ kind, k: 2 * Math.PI / L, w: 2 * Math.PI / Tp, L, Tp, f, dx: Math.sin(to), dz: -Math.cos(to), wt: w, ph: rnd() * Math.PI * 2 }); };
  [[0.8, 0.35, -35], [0.92, 0.85, 20], [1, 1, -8], [1.12, 0.8, 12], [1.3, 0.55, -22], [1.55, 0.32, 40], [1.9, 0.17, -45]].forEach(([f, w, d]) => add('wind', TpW / f, o.windFrom + d, w, f));
  [[1.12, 0.6, -6], [1, 1, 0], [0.9, 0.6, 7]].forEach(([f, w, d]) => add('swell', o.swellT * f, o.swellFrom + d, w));
  for (const kind of ['wind', 'swell']) {
    const Hs = kind === 'wind' ? HsW : o.swellH, L = T.filter(t => t.kind === kind), sw = L.reduce((s, t) => s + t.wt, 0);
    for (const t of L) t.a = (Hs / 4) * Math.sqrt(2 * t.wt / sw);
  }
  // how steep each train is drawn (Gerstner's Q): the crests sharpen and the troughs flatten as the sea gets up, the
  // wind sea most (its waves are the steep ones), never so far that a crest folds over itself
  const storm = smooth(30, 60, o.windKn), Qw = 0.25 + 0.5 * smooth(10, 45, o.windKn), Qs = 0.15 + 0.35 * smooth(2, 8, o.swellH);
  for (const t of T) t.q = t.a > 1e-4 ? Math.min((t.kind === 'wind' ? Qw : Qs) / (t.k * t.a * T.length), 1 / (t.k * t.a * T.length) * 0.9) : 0;
  Object.assign(SEA, { trains: T, fetchRef: F, HsWind: HsW, TpWind: TpW, sigWind: Math.max(HsW / 4, 1e-3), windKn: o.windKn, windFrom: o.windFrom, swellH: o.swellH, swellT: o.swellT, swellFrom: o.swellFrom,
    Hs: Math.sqrt(HsW * HsW + o.swellH * o.swellH), storm });
  WATER_U.uTrK.value = T.map(t => t.kind === 'wind' ? 1 : 0);
}
// The wind sea is drawn for the fetch where she is, so its waves are as long as they are there: short and steep in a
// sound or a bay, long out in the open. As she goes the trains are re-tuned to the fetch about her, a little at a time,
// each train's phase moved so that the sea at her stays where it was; elsewhere each place takes its own height against
// hers from the sea's map (up to twice hers: the open water seen from a sheltered bay).
function seaRetune(F, x, z, t) {
  const U = Math.max(0.3, SEA.windKn * KN), X = G * F / (U * U), N = SEA.trains.length, Qw = 0.25 + 0.5 * smooth(10, 45, SEA.windKn);
  const HsW = Math.min(0.0016 * Math.sqrt(X) * U * U / G, 0.21 * U * U / G), TpW = Math.max(1.2, Math.min(0.286 * Math.cbrt(X) * U / G, 7.16 * U / G));
  const L = SEA.trains.filter(c => c.kind === 'wind'), sw = L.reduce((s, c) => s + c.wt, 0);
  for (const c of L) {
    const Tp = TpW / c.f, w = 2 * Math.PI / Tp, k = w * w / G, d = c.dx * x + c.dz * z;
    c.ph = wrapA(c.ph + (c.k * d - c.w * t) - (k * d - w * t)); Object.assign(c, { k, w, Tp, L: 2 * Math.PI / k, a: (HsW / 4) * Math.sqrt(2 * c.wt / sw) });
    c.q = c.a > 1e-4 ? Math.min(Qw / (c.k * c.a * N), 0.9 / (c.k * c.a * N)) : 0;
  }
  Object.assign(SEA, { fetchRef: F, HsWind: HsW, TpWind: TpW, sigWind: Math.max(HsW / 4, 1e-3), Hs: Math.hypot(HsW, SEA.swellH) });
}
// the height of the sea above its mean at (x, z) (three.js's axes: z is south): each train less where the land shelters
// the place from it, and all of it less in shoal water, as the water draws it
function seaH(x, z, t) {
  let fw = 1, fs = 1;
  if (typeof WORLD !== 'undefined' && WORLD.ready) { const s = seaShare(x, -z), sh = shoalAt(x, -z); fw = s[0] * sh; fs = s[1] * sh; }
  let h = 0; for (const c of SEA.trains) h += c.a * (c.kind === 'wind' ? fw : fs) * Math.sin(c.k * (c.dx * x + c.dz * z) - c.w * t + c.ph);
  return h;
}

// ---------- drawing it ----------
// The near water is rings about its middle, which follows the ship: a twentieth wider each, 0.6 m apart to 12 m out and
// cut into 256 pieces, so a cell looks much the same size on the screen wherever it is, 1,800 m out at the edge. Each
// train is faded out where the cells grow too coarse to carry it (the shading carries it on). Beyond, flat water to the
// horizon, shaded the same. All the sums are worked out in metres from the middle, the phases there each frame in double
// precision, so the water holds steady kilometres from the origin.
const WATER_HALF = 1800, WATER_NTH = 256, WATER_G = 1.05, WATER_R0 = 0.6;
const WATER_U = {
  uOrg: { value: new THREE.Vector2() }, uTr: { value: Array.from({ length: NT }, () => new THREE.Vector4()) }, uTrP: { value: new Float32Array(NT) }, uTrW: { value: new Float32Array(NT) },
  uTrK: { value: new Array(NT).fill(0) }, uSigW: { value: 1 }, uWhM: { value: 0 }, uLanes: { value: 0 }, uWind: { value: new THREE.Vector2(0, 1) }, uWhQ: { value: new THREE.Vector4() }, uWhL: { value: new THREE.Vector4() },
  uChopQ: { value: new THREE.Vector4() }, uChopA: { value: 0.1 }, uNoise: { value: NOISE_TEX }, uCamL: { value: new THREE.Vector3() },
  uDeep: { value: new THREE.Color(0x0f2b36) }, uFog: { value: SKY }, uSkyTop: { value: SKY_TOP }, uSun: { value: SUN_DIR }, uSpec: { value: LIGHT.spec }, uSheen: LIGHT.sheen,
  uFogNear: { value: 1500 }, uFogFar: { value: 16000 }, uGeo: { value: 1 },
  // the sea's map (wind sea and swell shares), and the depth: a fine window round her, and the whole world coarsely
  uSeaMap: { value: null }, uSeaMapR: { value: new THREE.Vector4(0, 0, 1, 1) }, uHasMap: { value: 0 },
  uDep: { value: null }, uDepR: { value: new THREE.Vector4(0, 0, 1, 1) }, uDepOv: { value: null }, uDepOvR: { value: new THREE.Vector4(0, 0, 1, 1) },
  uShallow: { value: new THREE.Color(0x2f6a66) }, uTrQ: { value: new Float32Array(NT) }, uStorm: { value: 0 }, uStreakQ: { value: new THREE.Vector4() }, uSwellH: { value: 0 }, uSurfP: { value: 0 },
  uRefl: { value: null }, uReflMat: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uWaterY: { value: 0 },
  uShip: { value: new THREE.Vector4(0, 0, 0, 1) }, uHull: { value: new THREE.Vector3(7.9, 49.5, 0) }, uSpd: { value: 0 }, uKelLen: { value: 0 },
};
// the vertex part: the surface itself, shared by the water, the wake and the foam
const SEA_MAP_GLSL = `uniform sampler2D uSeaMap; uniform vec4 uSeaMapR; uniform float uHasMap; uniform sampler2D uDep; uniform vec4 uDepR; uniform sampler2D uDepOv; uniform vec4 uDepOvR;
      // the depth (m below mean sea level, 0 on land) at a place in the world's frame (x east, y north)
      float depthAt(vec2 w){
        vec2 a = (w - uDepR.xy) / uDepR.zw;
        if (a.x > 0.01 && a.y > 0.01 && a.x < 0.99 && a.y < 0.99) return texture2D(uDep, a).r * 63.75;
        return texture2D(uDepOv, (w - uDepOvR.xy) / uDepOvR.zw).r * 255.0;
      }
      // the wind sea's share, the swell's, and what the shoaling leaves of both
      vec3 seaShares(vec2 w){
        if (uHasMap < 0.5) return vec3(1.0);
        vec2 sm = texture2D(uSeaMap, (w - uSeaMapR.xy) / uSeaMapR.zw).rg;   // the wind sea's share is stored halved: up to twice what it is where she is
        return vec3(sm.r * 2.0, sm.g, smoothstep(1.0, 6.0, depthAt(w)));
      }
`;
const SEA_GLSL = SEA_MAP_GLSL + `uniform vec2 uOrg; uniform vec4 uTr[${NT}]; uniform float uTrP[${NT}]; uniform float uGeo; uniform float uTrK[${NT}];
      float seaFade(float k, vec2 d, vec2 rh, vec2 cs){ return 1.0 - smoothstep(0.10, 0.26, k * 0.15915 * (abs(dot(d, rh)) * cs.x + abs(d.x * rh.y - d.y * rh.x) * cs.y)); }
      float seaY(vec2 l){
        float r = length(l), h = 0.0; vec2 rh = l / max(r, 0.01), cs = max(r, 12.0) * vec2(${(WATER_G - 1).toFixed(4)}, ${(2 * Math.PI / WATER_NTH).toFixed(5)});
        vec3 sh = seaShares(vec2(uOrg.x + l.x, -(uOrg.y + l.y)));
        for (int i = 0; i < ${NT}; i++) { vec4 c = uTr[i]; h += c.w * mix(sh.y, sh.x, uTrK[i]) * sin(c.z * dot(c.xy, l) + uTrP[i]) * seaFade(c.z, c.xy, rh, cs); }
        h *= sh.z;
        return h * uGeo * (1.0 - smoothstep(${(WATER_HALF * 0.75).toFixed(1)}, ${(WATER_HALF * 0.98).toFixed(1)}, r)); }
`;
function waterMaterial(near) {
  return new THREE.ShaderMaterial({
    extensions: { derivatives: true },
    uniforms: Object.assign({}, WATER_U, { uGeo: { value: near ? 1 : 0 } }),
    vertexShader: SEA_GLSL + `varying vec3 vL; uniform float uTrQ[${NT}];
      // Gerstner's waves: each point of the surface also moves towards the crest coming at it and away from the trough,
      // so the crests are drawn sharp and the troughs broad, as a real sea's are
      vec2 seaXZ(vec2 l){
        float r = length(l); vec2 d = vec2(0.0), rh = l / max(r, 0.01), cs = max(r, 12.0) * vec2(${(WATER_G - 1).toFixed(4)}, ${(2 * Math.PI / WATER_NTH).toFixed(5)});
        vec3 sh = seaShares(vec2(uOrg.x + l.x, -(uOrg.y + l.y)));
        for (int i = 0; i < ${NT}; i++) { vec4 c = uTr[i]; d += uTrQ[i] * c.w * mix(sh.y, min(sh.x, 1.2), uTrK[i]) * cos(c.z * dot(c.xy, l) + uTrP[i]) * c.xy * seaFade(c.z, c.xy, rh, cs); }
        return d * sh.z * uGeo * (1.0 - smoothstep(${(WATER_HALF * 0.75).toFixed(1)}, ${(WATER_HALF * 0.98).toFixed(1)}, r)); }
      void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); wp.y += seaY(position.xz); wp.xz += seaXZ(position.xz);
        vL = vec3(position.x, wp.y, position.z); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: SEA_MAP_GLSL + `uniform vec2 uOrg; uniform vec3 uShallow; uniform vec4 uTr[${NT}]; uniform float uTrP[${NT}]; uniform float uTrW[${NT}]; uniform float uTrK[${NT}]; uniform float uTrQ[${NT}]; uniform float uSigW;
      uniform float uStorm; uniform float uLanes; uniform vec4 uStreakQ; uniform float uSwellH; uniform float uSurfP; uniform float uWhM; uniform vec2 uWind;
      uniform vec4 uWhQ; uniform vec4 uWhL; uniform vec4 uChopQ; uniform float uChopA; uniform vec3 uCamL; uniform vec3 uDeep; uniform vec3 uFog; uniform vec3 uSkyTop; uniform vec3 uSun;
      uniform sampler2D uRefl; uniform mat4 uReflMat; uniform float uReflOn; uniform float uWaterY;
      uniform vec3 uSpec; uniform float uSheen; uniform float uFogNear; uniform float uFogFar; uniform vec4 uShip; uniform vec3 uHull; uniform float uSpd; uniform float uKelLen;
      varying vec3 vL;
      ` + NOISE_GLSL + `
      float wn(vec2 p){ return vnoise(p); }
      // Kelvin ship waves: crests in echelon along two arms 19.5 degrees either side of her track, back from the bow
      float kelvin(vec2 p, vec2 bow, vec2 vd, float spd, float fp){
        vec2 r = p - bow; float b = -dot(r, vd), sd = abs(dot(r, vec2(-vd.y, vd.x)));
        if (b < 0.0 || b > uKelLen) return 0.0;
        float kd = 9.81 / (spd * spd * 0.6667), cu = sd - b * 0.3536;
        float amp = 0.45 * clamp((spd - 1.0) / 5.0, 0.0, 1.0) * smoothstep(0.0, 20.0, b) / sqrt(1.0 + b / 90.0) * (1.0 - smoothstep(uKelLen * 0.6, uKelLen, b));
        float arm = exp(-pow(cu / (5.0 + 0.08 * b), 2.0)) + 0.3 * step(cu, 0.0) * smoothstep(-0.15 * b - 4.0, 0.0, cu) * smoothstep(0.12 * b, 0.25 * b + 2.0, sd);
        return amp * arm * sin(kd * (b * 0.8165 + sd * 0.5774)) * (1.0 - smoothstep(0.6, 1.6, kd * fp));
      }
      void main(){
        vec2 l = vL.xz; float dist = distance(uCamL, vL);
        vec2 fw2 = fwidth(l); float fp = max(fw2.x, fw2.y);   // the size of this pixel on the water, the longer way
        // the slope of every train, each faded before it is finer than the pixel; the wind sea's height and slope whole
        // where this is in the world: three.js's x and z, and east and north
        vec2 wq3 = uOrg + l, wpos = vec2(wq3.x, -wq3.y); vec3 sh = seaShares(wpos); float shw = min(sh.x, 1.0); float depth = uHasMap > 0.5 ? depthAt(wpos) : 200.0;
        vec2 g = vec2(0.0), gw = vec2(0.0); float ce = 0.0, qs = 0.0, cs = 0.0; float cph[${NT}];
        for (int i = 0; i < ${NT}; i++) {
          vec4 c = uTr[i]; float ph = c.z * dot(c.xy, l) + uTrP[i]; cph[i] = ph; float f = mix(sh.y, sh.x, uTrK[i]) * sh.z, fade = 1.0 - smoothstep(0.6, 1.6, c.z * fp);
          vec2 sl = f * c.w * c.z * cos(ph) * c.xy; g += sl * fade;
          qs += uTrQ[i] * f * c.w * c.z * sin(ph) * fade;   // Gerstner's crests: the surface folds up towards them
          ce += f * c.w * sin(ph) * uTrK[i]; gw += sl * uTrK[i]; cs += f * c.w * sin(ph) * (1.0 - uTrK[i]);
        }
        ce /= uSigW;
        // the fine chop on top, a texture of slopes drifting with the wind
        vec2 cg = vec2(0.0); { const float e = 0.25;
          vec2 q = wq3 * 0.35 + uChopQ.xy; float a = wn(q); cg += vec2(wn(q + vec2(e, 0.0)) - a, wn(q + vec2(0.0, e)) - a) / e * 0.5 * (1.0 - smoothstep(0.4, 1.2, 0.35 * 3.0 * fp));
          vec2 r = wq3 * 1.1 + uChopQ.zw; float b = wn(r); cg += vec2(wn(r + vec2(e, 0.0)) - b, wn(r + vec2(0.0, e)) - b) / e * 0.3 * (1.0 - smoothstep(0.4, 1.2, 1.1 * 3.0 * fp)); }
        cg *= uChopA * (0.3 + 0.7 * shw);
        // the ship: her hull's outline (a rounded box), her heading and speed
        vec2 rel = l - uShip.xy, fwd = vec2(uShip.z, uShip.w), stb = vec2(-uShip.w, uShip.z);
        vec2 hq = abs(vec2(dot(rel, stb), dot(rel, fwd))) - uHull.xy + 3.0;
        float hd = length(max(hq, 0.0)) + min(max(hq.x, hq.y), 0.0) - 3.0;
        vec2 kg = vec2(0.0); float kh = 0.0; vec2 bow = uShip.xy + fwd * (uHull.y - 2.0);
        if (uSpd > 1.0 && length(rel) < 1500.0) { const float e = 1.0;
          kh = kelvin(l, bow, fwd, uSpd, fp); kg = vec2(kelvin(l + vec2(e, 0.0), bow, fwd, uSpd, fp) - kh, kelvin(l + vec2(0.0, e), bow, fwd, uSpd, fp) - kh) / e; }
        vec3 n = normalize(vec3(-g.x - cg.x - kg.x, max(0.25, 1.0 - qs), -g.y - cg.y - kg.y));
        vec3 col = mix(uShallow, uDeep, smoothstep(1.0, 16.0, depth)) * (0.55 + 0.45 * clamp(dot(n, uSun), 0.0, 1.0));
        vec3 V = normalize(uCamL - vL), R = reflect(-V, n);
        vec3 sky = mix(uFog, uSkyTop, smoothstep(0.0, 0.5, R.y));
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
        float fmax = 0.72;
        // HD: the mirror image of the scene, drawn each frame from a camera mirrored in the water, moved about by the slope
        // of the surface and drawn out up and down where it is rough; the sky's gradient where it has nothing
        if (uReflOn > 0.5) {
          vec4 rp = uReflMat * vec4(l.x, uWaterY, l.y, 1.0);
          if (rp.w > 0.0) {
            vec2 ruv = clamp(rp.xy / rp.w + vec2(n.x, n.z) * 0.07, 0.001, 0.999);
            float sm = 0.004 + 0.02 * clamp(length(n.xz) * 3.0, 0.0, 1.0);
            sky = texture2D(uRefl, ruv).rgb * 0.4 + texture2D(uRefl, clamp(ruv + vec2(0.0, sm), 0.001, 0.999)).rgb * 0.3 + texture2D(uRefl, clamp(ruv - vec2(0.0, sm), 0.001, 0.999)).rgb * 0.3;
            fmax = 0.86;
          }
        }
        col = mix(col, sky * 0.9, clamp(fres * 0.8, 0.0, fmax));
        vec3 H = normalize(V + uSun); float nh = max(dot(n, H), 0.0);
        col += uSpec * pow(nh, 140.0) + uSpec * uSheen * pow(nh, 9.0);
        // light through the tops of the seas: looking towards the sun, a steep crest shows green-blue where it is thin
        // enough to let the light through (the wind sea's crests most, the swell's a little), by day and near at hand
        { float crest = smoothstep(0.6, 1.8, ce) * shw + 0.5 * smoothstep(0.5, 1.4, cs / max(0.2, uSwellH * 0.35 * sh.y));
          float thin = pow(1.0 - max(dot(n, V), 0.0), 2.0), back = clamp(dot(-V, uSun) * 0.5 + 0.5, 0.0, 1.0);
          col += vec3(0.02, 0.16, 0.13) * crest * (0.35 + 0.65 * thin) * (0.25 + 0.75 * back * back) * smoothstep(-0.05, 0.25, uSun.y) * (1.0 - smoothstep(600.0, 3500.0, dist)); }
        // White horses: a crest of the wind sea high enough breaks where a pattern running with the waves says so, bright
        // on the face it is falling down; the foam it leaves lies where it stood a moment ago, thinning to lace. Far off,
        // where a cap is finer than the pixel, their share whitens the sea instead.
        if (uWhM > 0.0) {
          float nearW = (1.0 - smoothstep(0.4, 1.8, fp)) * step(dist, 4000.0), white = uWhM * 1.3 * shw * shw;
          if (nearW > 0.0) {
            float cap = 0.0, m = smoothstep(0.62, 0.72, wn(wq3 * 0.05 + uWhQ.xy) * 0.6 + wn(wq3 * 0.13 + uWhQ.zw) * 0.4);
            if (m > 0.0) {
              vec2 lq = wq3 + uWhL.xy, wq = lq + 1.2 * (vec2(wn(lq * 0.17), wn(lq * 0.17 + 31.7)) - 0.5);
              float lace = wn(wq * 0.9) * 0.5 + wn(wq * 2.3 + 7.3) * 0.32 + wn(wq * 5.9 + 2.1) * 0.18;
              float face = smoothstep(-0.25, 0.3, -dot(gw, uWind) * 1.0 / (uSigW * 0.8 + 0.05));
              cap = smoothstep(1.3, 1.75, ce + (lace - 0.45) * 0.7) * face * (0.6 + 0.4 * smoothstep(0.22, 0.48, lace));
              float c1 = 0.0, c2 = 0.0;
              for (int i = 0; i < ${NT}; i++) { float a = uTr[i].w * uTrK[i], w = uTrW[i]; c1 += a * sin(cph[i] + w * 0.6); c2 += a * sin(cph[i] + w * 1.4); }
              float res = max(smoothstep(0.9, 1.5, c1 / uSigW) * smoothstep(0.33, 0.52, lace) * 0.9, smoothstep(0.9, 1.5, c2 / uSigW) * smoothstep(0.46, 0.62, lace) * 0.6);
              cap = max(cap, res) * m;
            }
            white = mix(white, cap, nearW);
          }
          // From a gale up the foam is blown in streaks along the wind, long and narrow, more of it the harder it blows,
          // until in a storm the sea is white with it (Beaufort's own words for forces 8 to 12)
          // below a gale, from a fresh breeze, the same lines are wind lanes: few, faint and thin
          if (uStorm > 0.0 || uLanes > 0.0) {
            vec2 sp = wq3 + uStreakQ.xy, sw = vec2(dot(sp, uWind), dot(sp, vec2(-uWind.y, uWind.x)));
            // each streak a thin line where a noise taken across the wind passes its middle; the lines wander, part and
            // join, and break along their length. Where a line is finer than the pixel its share of the sea is drawn instead.
            float y = sw.y + 22.0 * vnoise(sw * vec2(0.0021, 0.011)) + 6.0 * vnoise(sw * vec2(0.009, 0.045) + 3.1);
            float r1 = abs(vnoise(vec2(sw.x * 0.0045, y * 0.12)) - 0.5), r2 = abs(vnoise(vec2(sw.x * 0.008, y * 0.31) + 7.7) - 0.5);
            float brk = smoothstep(0.28, 0.55, vnoise(vec2(sw.x * 0.017, y * 0.06) + 1.3) + 0.25 * uStorm);
            float lace = mix(0.55 + 0.45 * vnoise(sw * vec2(0.25, 0.9)), 0.8, smoothstep(0.3, 1.2, fp)), wv = 0.4 + 1.2 * vnoise(sw * vec2(0.06, 0.4) + 9.0);
            float w1 = (0.006 + 0.03 * uStorm) * wv, w2 = (0.004 + 0.022 * uStorm) * wv, k1 = fwidth(r1) + 1e-4, k2 = fwidth(r2) + 1e-4;
            float l1 = mix(1.0 - smoothstep(w1 - k1, w1 + k1, r1), w1 * 3.2, smoothstep(w1 * 0.6, w1 * 3.0, k1));
            float l2 = mix(1.0 - smoothstep(w2 - k2, w2 + k2, r2), w2 * 3.2, smoothstep(w2 * 0.6, w2 * 3.0, k2));
            float streak = max(l1, l2 * 0.75) * brk * lace * (uStorm > 0.0 ? 0.6 + 0.4 * uStorm : 0.32 * uLanes) * shw;
            // from Force 10 the old foam lies in great patches drawn out along the wind, lacy at the edges, until at the top of
            // the scale it covers nearly all
            float pa = vnoise(vec2(sw.x * 0.011, y * 0.045) + 11.0) * 0.65 + vnoise(vec2(sw.x * 0.035, y * 0.15) + 4.0) * 0.35;
            float lacy = mix(0.5 + 0.5 * vnoise(sw * vec2(0.22, 0.5) + 2.0), 0.75, smoothstep(0.3, 1.2, fp));
            float sheet = smoothstep(0.8 - 0.5 * uStorm, 0.92 - 0.42 * uStorm, pa + (lacy - 0.75) * 0.25) * lacy * uStorm * 0.85 * shw + pow(uStorm, 4.0) * 0.2 * shw;
            white = max(max(white, streak), sheet);
          }
          col = mix(col, vec3(0.93, 0.96, 0.97) * (0.8 + 0.2 * clamp(dot(n, uSun), 0.0, 1.0)), clamp(white * step(0.0, hd), 0.0, 0.94));
        }
        // Surf: where the swell runs into shoal water it steepens and breaks, a white line on each crest as it comes ashore
        // and lacy foam left behind it, the more of it the bigger the swell that reaches the place
        if (uHasMap > 0.5 && depth < 7.0 && sh.y > 0.05) {
          float sz = uSwellH * sh.y, band = (1.0 - smoothstep(2.5, 7.0, depth)) * smoothstep(0.0, 0.6, depth + 0.5);
          float crestS = cs / max(0.15, uSwellH * 0.35 * sh.y), lace = vnoise(wq3 * 0.4) * 0.6 + vnoise(wq3 * 1.3) * 0.4;
          float surfW = band * clamp(sz / 1.2, 0.0, 1.0) * max(smoothstep(0.4, 1.1, crestS), smoothstep(0.55, 0.8, lace) * smoothstep(-0.4, 0.6, crestS) * 0.7);
          col = mix(col, vec3(0.93, 0.96, 0.97), clamp(surfW, 0.0, 0.9));
        }
        // the hull's shadow on the water close against her, and white water about her when she moves
        col *= mix(0.62, 1.0, smoothstep(0.0, 5.0, hd));
        float flk = smoothstep(0.34, 0.62, wn(wq3 * 0.9));
        float churn = (1.0 - smoothstep(0.0, 2.0 + uSpd * 0.25, hd)) * clamp(uSpd / 5.0, 0.0, 1.0) * (0.3 + 0.7 * flk);
        float bb = -dot(l - bow, fwd);
        churn += smoothstep(0.25, 0.6, kh / 0.45) * exp(-max(bb, 0.0) / 120.0) * clamp((uSpd - 3.0) / 4.0, 0.0, 1.0) * (0.25 + 0.75 * flk);
        col = mix(col, vec3(0.9, 0.94, 0.94), clamp(churn, 0.0, 0.8) * step(0.0, hd));
        col = mix(col, uFog, smoothstep(uFogNear, uFogFar, dist));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
      }`,
  });
}
const waterNearMat = waterMaterial(true), waterFarMat = waterMaterial(false);
const WATER_RINGS = (() => { const r = [WATER_R0]; while (r[r.length - 1] < WATER_HALF * 0.97) { const a = r[r.length - 1]; r.push(a + Math.max(0.6, a * (WATER_G - 1))); } r[r.length - 1] = WATER_HALF;
  return r.map(a => ({ r: a, n: Math.max(16, WATER_NTH >> Math.max(0, Math.ceil(Math.log2(12 / a)))) })); })();
const waterNear = new THREE.Mesh((() => {
  const R = WATER_RINGS, base = [1]; for (const q of R) base.push(base[base.length - 1] + q.n);
  const pos = new Float32Array(base[R.length] * 3), idx = [];
  R.forEach((q, k) => { for (let j = 0; j < q.n; j++) { const a = j / q.n * Math.PI * 2, o = (base[k] + j) * 3; pos[o] = q.r * Math.cos(a); pos[o + 2] = q.r * Math.sin(a); } });
  for (let j = 0; j < R[0].n; j++) idx.push(0, 1 + (j + 1) % R[0].n, 1 + j);
  for (let k = 0; k < R.length - 1; k++) {
    const ni = R[k].n, no = R[k + 1].n, I = (j) => base[k] + j % ni, O = (j) => base[k + 1] + j % no;
    for (let j = 0; j < ni; j++) {
      if (no === ni) { if ((j + k) & 1) idx.push(I(j), I(j + 1), O(j), I(j + 1), O(j + 1), O(j)); else idx.push(I(j), I(j + 1), O(j + 1), I(j), O(j + 1), O(j)); }
      else idx.push(I(j), O(2 * j + 1), O(2 * j), I(j), I(j + 1), O(2 * j + 1), I(j + 1), O(2 * j + 2), O(2 * j + 1));
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1)); return g;
})(), waterNearMat);
const waterFar = (() => {
  const N = WATER_NTH, b = 45000, pos = new Float32Array(N * 2 * 3), idx = [];
  for (let j = 0; j < N; j++) { const a = j / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.set([WATER_HALF * c, 0, WATER_HALF * s], j * 3); pos.set([b * c, 0, b * s], (N + j) * 3); }
  for (let j = 0; j < N; j++) { const e = (j + 1) % N; idx.push(j, e, N + j, e, N + e, N + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, waterFarMat); m.material.side = THREE.DoubleSide; return m;
})();
waterNear.frustumCulled = waterFar.frustumCulled = false; waterNear.renderOrder = waterFar.renderOrder = 1;
scene.add(waterNear, waterFar);
// each frame: the water's middle, every phase there, the white horses' and the fine chop's patterns
function waterUpdate(ox, oz, t, tide = 0) {
  const U = WATER_U; U.uOrg.value.set(ox, oz); waterNear.position.set(ox, tide, oz); waterFar.position.set(ox, tide, oz);
  SEA.trains.forEach((c, i) => { U.uTr.value[i].set(c.dx, c.dz, c.k, c.a); U.uTrP.value[i] = wrapA(c.k * (c.dx * ox + c.dz * oz) - c.w * t + c.ph); U.uTrW.value[i] = c.w; });
  const kn = SEA.windKn, Uw = kn * KN, to = (SEA.windFrom + 180) * DEG, tx = Math.sin(to), tz = -Math.cos(to);
  U.uSigW.value = SEA.sigWind; U.uWind.value.set(tx, tz);
  U.uWhM.value = Math.min(0.2, 2 * 3.84e-6 * Math.pow(Uw, 3.41)) * smooth(6, 9, kn);   // Monahan's whitecap cover, doubled for the faint foam it leaves out
  U.uChopA.value = 0.03 + 0.012 * Math.min(kn, 30) + 0.007 * clamp(kn - 30, 0, 34);   // rougher still in a storm
  const cp = SEA.trains.length ? Math.sqrt(G / SEA.trains[2].k) : 5, fo = 0.03 * Uw;
  const dr = (f, v) => [wrapA(-f * tx * v * t, 256), wrapA(-f * tz * v * t, 256)];   // a pattern at f cells a metre drifting downwind at v
  U.uWhQ.value.set(...dr(0.05, 0.6 * cp), ...dr(0.13, 0.6 * cp)); U.uWhL.value.set(-tx * fo * t % 25600, -tz * fo * t % 25600, 0, 0);
  U.uChopQ.value.set(...dr(0.35, 0.6 + 0.08 * Uw), ...dr(1.1, 0.4 + 0.05 * Uw));
  SEA.trains.forEach((c, i) => { U.uTrQ.value[i] = c.q || 0; });
  U.uStorm.value = smooth(30, 64, kn); U.uLanes.value = smooth(14, 30, kn); U.uSwellH.value = SEA.swellH;
  // the streaks drift downwind at a twentieth of the wind's speed; the offsets wrapped at the noise's own repeat, turned as the streaks are
  U.uStreakQ.value.set(-tx * 0.05 * Uw * t % 21000, -tz * 0.05 * Uw * t % 21000, 0, 0);   // the streaks drift downwind at a twentieth of the wind
  U.uCamL.value.set(camera.position.x - ox, camera.position.y - tide, camera.position.z - oz);
  for (const m of [waterNearMat, waterFarMat]) { m.uniforms.uFogFar.value = scene.fog.far; m.uniforms.uFogNear.value = scene.fog.near; }
}

// HD reflections, as on the Loch Ranza's HD page: each frame the scene is drawn once more, smaller, from a camera mirrored in
// the water, into a picture the water reads. An oblique near plane cuts off everything below the surface (Lengyel's method,
// as three.js's Reflector does). Every frame, since a reflection a frame late jumps about at speed.
const REFL = !HD ? null : (() => {
  const rt = new THREE.WebGLRenderTarget(16, 16, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, generateMipmaps: false });
  WATER_U.uRefl.value = rt.texture;
  return { rt, cam: new THREE.PerspectiveCamera(), rot: new THREE.Matrix4(), cp: new THREE.Vector3(), pp: new THREE.Vector3(), look: new THREE.Vector3(), view: new THREE.Vector3(), tgt: new THREE.Vector3(),
    n: new THREE.Vector3(0, 1, 0), org: new THREE.Matrix4(), plane: new THREE.Plane(), clip: new THREE.Vector4(), q: new THREE.Vector4(), size: new THREE.Vector2() };
})();
function hdReflect() {
  if (!REFL) return;
  const R = REFL, U = WATER_U, phone = Math.min(innerWidth, innerHeight) < 700;
  renderer.getDrawingBufferSize(R.size);
  const k = phone ? 0.28 : 0.5, w = Math.max(16, Math.round(R.size.x * k)), h = Math.max(16, Math.round(R.size.y * k));
  if (R.rt.width !== w || R.rt.height !== h) R.rt.setSize(w, h);
  camera.updateMatrixWorld(); R.cp.setFromMatrixPosition(camera.matrixWorld);
  const y0 = waterNear.position.y; R.pp.set(R.cp.x, y0, R.cp.z);
  R.view.subVectors(R.pp, R.cp);
  if (R.view.dot(R.n) > -0.05) { U.uReflOn.value = 0; return; }   // at or below the surface
  R.view.reflect(R.n).negate().add(R.pp);
  R.rot.extractRotation(camera.matrixWorld);
  R.look.set(0, 0, -1).applyMatrix4(R.rot).add(R.cp);
  R.tgt.subVectors(R.pp, R.look).reflect(R.n).negate().add(R.pp);
  const vc = R.cam; vc.position.copy(R.view); vc.up.set(0, 1, 0).applyMatrix4(R.rot).reflect(R.n); vc.lookAt(R.tgt);
  vc.near = camera.near; vc.far = camera.far; vc.updateMatrixWorld(); vc.projectionMatrix.copy(camera.projectionMatrix); vc.matrixWorldInverse.copy(vc.matrixWorld).invert();
  U.uReflMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse)
    .multiply(R.org.makeTranslation(U.uOrg.value.x, 0, U.uOrg.value.y));   // the water shades in metres from uOrg
  U.uWaterY.value = y0;
  // the oblique near plane, on the water
  R.plane.setFromNormalAndCoplanarPoint(R.n, R.pp).applyMatrix4(vc.matrixWorldInverse);
  R.clip.set(R.plane.normal.x, R.plane.normal.y, R.plane.normal.z, R.plane.constant);
  const e = vc.projectionMatrix.elements;
  R.q.set((Math.sign(R.clip.x) + e[8]) / e[0], (Math.sign(R.clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  R.clip.multiplyScalar(2 / R.clip.dot(R.q));
  e[2] = R.clip.x; e[6] = R.clip.y; e[10] = R.clip.z + 1 - 0.003; e[14] = R.clip.w;
  vc.projectionMatrixInverse.copy(vc.projectionMatrix).invert();
  // drawn without the water, the wake, the spray and smoke (sized for the screen, not this picture) or the names; no fresh
  // shadow map; the exposure left to the water
  const hide = [waterNear, waterFar];
  if (typeof WAKE !== 'undefined' && WAKE.mesh) hide.push(WAKE.mesh);
  if (typeof SPRAY !== 'undefined' && SPRAY.pts) hide.push(SPRAY.pts);
  if (typeof EXH !== 'undefined') hide.push(EXH.pts);
  if (typeof LABELS !== 'undefined') for (const L of LABELS) hide.push(L.s);
  const was = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; });
  const exp = renderer.toneMappingExposure, au = renderer.shadowMap.autoUpdate;
  renderer.toneMappingExposure = 1; renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(R.rt); renderer.clear(); renderer.render(scene, vc); renderer.setRenderTarget(null);
  renderer.toneMappingExposure = exp; renderer.shadowMap.autoUpdate = au;
  hide.forEach((o, i) => { o.visible = was[i]; });
  U.uReflOn.value = 1;
}
