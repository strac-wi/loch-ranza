// The world round the ship: the land and seabed from the files tools/hebrides/build.py makes (world/), streamed in as
// she goes; the sea's map (how far the wind has had to raise a sea from each direction, how open each place is to the
// Atlantic swell, how deep it is); and the height of the ground anywhere, for her keel.
// The world's frame: metres east (x) and north (y) of 56.6 N, 6.5 W on a transverse Mercator; three.js's z is -y.
'use strict';
const WORLD = { meta: null, ov: null, ex: null, tiles: new Map(), want: new Set(), ready: false, cover: null, loading: 0 };
const COVER_COL = [[0.16, 0.30, 0.36], [0.74, 0.68, 0.52], [0.48, 0.47, 0.44], [0.40, 0.54, 0.29], [0.47, 0.44, 0.30], [0.20, 0.31, 0.18], [0.58, 0.57, 0.55], [0.36, 0.40, 0.28], [0.14, 0.24, 0.30]];
function loadImg(url) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; }); }
function imgData(im) { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; }
// 16-bit heights: tenths of a metre from 300 m below the sea; rows in the file run north to south
function decodeHeights(d, w, h) { const a = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = ((h - 1 - j) * w + i) * 4; a[j * w + i] = (d[k] * 256 + d[k + 1]) / 10 - 300; } return a; }
async function worldInit() {
  const meta = WORLD.meta = await (await fetch('world/meta.json')).json();
  const [ov, ex] = await Promise.all([loadImg('world/overview.png'), loadImg('world/exposure.png')]);
  { const d = imgData(ov), w = ov.width, h = ov.height; WORLD.ov = { w, h, H: decodeHeights(d, w, h), x0: meta.box[0], y0: meta.box[1], step: meta.overview.step }; }
  { const d = imgData(ex), w = ex.width, h = ex.height, n = w * h, F = new Uint8Array(n), S = new Uint8Array(n);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = ((h - 1 - j) * w + i) * 4; F[j * w + i] = d[k]; S[j * w + i] = d[k + 1]; }
    WORLD.ex = { w: w / 16, h, F, S, step: meta.exposure.step, x0: meta.box[0], y0: meta.box[1] }; }
  WORLD.tileSet = new Set(meta.tiles.map(t => t[0] + ',' + t[1]));
  buildFarLand(); groundInit(); depthInit(); seaMapBuild(); WORLD.ready = true;
}
// ---------- heights ----------
function ovHeight(x, y) {
  const O = WORLD.ov; if (!O) return -50;
  const fx = (x - O.x0) / O.step - 0.5, fy = (y - O.y0) / O.step - 0.5, i = Math.floor(fx), j = Math.floor(fy);
  if (i < 0 || j < 0 || i >= O.w - 1 || j >= O.h - 1) return -100;
  const tx = fx - i, ty = fy - j, H = O.H, w = O.w, k = j * w + i;
  return (H[k] * (1 - tx) + H[k + 1] * tx) * (1 - ty) + (H[k + w] * (1 - tx) + H[k + w + 1] * tx) * ty;
}
// the ground at (x, y): from the tile there if it is loaded, else the overview
function groundAt(x, y) {
  const M = WORLD.meta; if (!M) return -50;
  const T = M.tile, N = M.tileN, i = Math.floor((x - M.box[0]) / T), j = Math.floor((y - M.box[1]) / T), t = WORLD.tiles.get(i + ',' + j);
  if (!t || !t.H) return ovHeight(x, y);
  const st = T / N, fx = (x - t.x0) / st, fy = (y - t.y0) / st, a = Math.min(N - 1, Math.floor(fx)), b = Math.min(N - 1, Math.floor(fy)), tx = fx - a, ty = fy - b, H = t.H, w = N + 1, k = b * w + a;
  return (H[k] * (1 - tx) + H[k + 1] * tx) * (1 - ty) + (H[k + w] * (1 - tx) + H[k + w + 1] * tx) * ty;
}
// ---------- the land far off: the overview at 400 m, one mesh, not drawn where a tile has been loaded ----------
const LAND_U = { uCov: { value: null }, uCovR: { value: new THREE.Vector4() }, uNoise: { value: NOISE_TEX }, uSeaCut: { value: -6 } };
// ---------- the ground's look: the colours and textures made for Loch Sween on the Loch Ranza page ----------
// value noise on the CPU, for the vertex colours (the same hash and octaves as that page's)
function gHash(i, j) { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967295; }
function gNoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(gHash(xi, yi), gHash(xi + 1, yi), sx), lerp(gHash(xi, yi + 1), gHash(xi + 1, yi + 1), sx), sy); }
const gFbm = (x, y) => gNoise(x, y) * 0.55 + gNoise(x * 2.1 + 17, y * 2.1 - 9) * 0.3 + gNoise(x * 4.3 - 31, y * 4.3 + 5) * 0.15;
const FIELD_PAL = [[0.37, 0.46, 0.26], [0.41, 0.49, 0.28], [0.34, 0.43, 0.24], [0.47, 0.49, 0.31], [0.43, 0.45, 0.29], [0.39, 0.47, 0.25]];
// The made ground texture: four tileable greyscale detail maps in one RGBA image, each mid-grey on average so it adds
// texture without shifting the colours: R pasture (speckle over tussocks), G heather and bracken (clumps with dark gaps),
// B rock (cracked slabs), A sand (grain and ripples). Used until the photographs arrive, or if they never do.
function groundTex(N = 256) {
  const rnd = mulberry(9157), P = 64, lat = new Float32Array(P * P).map(() => rnd());
  const vn = (x, y, f) => {
    x *= f; y *= f; const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const L = (a, b) => lat[((((a % f) + f) % f) * 7 + (((b % f) + f) % f) * 13 + f * 3) % (P * P)];
    return lerp(lerp(L(i, j), L(i + 1, j), ux), lerp(L(i, j + 1), L(i + 1, j + 1), ux), uy);
  };
  const fbm2 = (x, y, f, o) => { let v = 0, a = 0.5, s = 0; for (let k = 0; k < o; k++) { v += a * vn(x, y, f << k); s += a; a *= 0.5; } return v / s; };
  const cells = (f) => { const c = new Float32Array(f * f * 2); for (let i = 0; i < c.length; i++) c[i] = rnd(); return c; };
  const worley = (x, y, f, C) => {
    const gx = x * f, gy = y * f, i = Math.floor(gx), j = Math.floor(gy); let d1 = 9, d2 = 9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const ci = ((i + a) % f + f) % f, cj = ((j + b) % f + f) % f, k = (cj * f + ci) * 2, d = Math.hypot(i + a + C[k] - gx, j + b + C[k + 1] - gy);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    return [d1, d2];
  };
  const C1 = cells(24), C2 = cells(7), C3 = cells(40), ch = [0, 1, 2, 3].map(() => new Float32Array(N * N));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, k = y * N + x;
    ch[0][k] = 0.45 * fbm2(u, v, 64, 3) + 0.3 * (1 - smooth(0.15, 0.75, worley(u, v, 40, C3)[0])) + 0.25 * vn(u, v, 6);
    ch[1][k] = 0.55 * (1 - smooth(0.05, 0.62, worley(u, v, 24, C1)[0])) + 0.3 * fbm2(u, v, 96, 2) + 0.15 * vn(u, v, 5);
    const [r1, r2] = worley(u, v, 7, C2);
    ch[2][k] = 0.55 * fbm2(u, v, 8, 5) + 0.25 * smooth(0.0, 0.07, r2 - r1) + 0.2 * (fbm2(u, v, 48, 2) > 0.62 ? 1 : 0.4);
    ch[3][k] = 0.5 * fbm2(u, v, 128, 2) + 0.3 * (0.5 + 0.5 * Math.sin((v + 0.08 * fbm2(u, v, 4, 3)) * Math.PI * 2 * 22)) + 0.2 * vn(u, v, 10);
  }
  const data = new Uint8Array(N * N * 4);
  ch.forEach((c, i) => {   // each to a mean of 0.5 and a spread of about 0.17
    let m = 0, s2 = 0; for (const q of c) m += q; m /= c.length; for (const q of c) s2 += (q - m) ** 2; const sd = Math.sqrt(s2 / c.length) || 1;
    for (let k = 0; k < c.length; k++) data[k * 4 + i] = Math.round(clamp(0.5 + (c[k] - m) / sd * 0.17, 0, 1) * 255);
  });
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
// the photographs of real ground (Poly Haven, CC0) the Loch Ranza page's HD version uses, with each one's average colour:
// short turf, rough grazing, rock, beach sand, weed and stones. Only their light and shade is used, so the land keeps its own colours.
const GROUND_PH = [['pasture', [0.313, 0.308, 0.11]], ['rough', [0.382, 0.312, 0.157]], ['rock', [0.431, 0.363, 0.205]], ['sand', [0.509, 0.449, 0.359]], ['wrack', [0.294, 0.268, 0.177]]];
// the painted ground about the terminals (ground.js fills these in; until then, and if it never does, a clear pixel)
const DET_BLANK = (() => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; })();
const GROUND_U = { uDet0: { value: DET_BLANK }, uDet0R: { value: new THREE.Vector4(0, 0, 1, 1) }, uDet1: { value: DET_BLANK }, uDet1R: { value: new THREE.Vector4(0, 0, 1, 1) },
  uGnd: { value: 0 }, uGround: { value: null }, uGP0: { value: null }, uGP1: { value: null }, uGP2: { value: null }, uGP3: { value: null }, uGP4: { value: null },
  uGPM: { value: GROUND_PH.map(([, m]) => new THREE.Vector3(...m)) } };
function groundInit() {
  const made = () => { if (GROUND_U.uGnd.value) return; GROUND_U.uGround.value = groundTex(); GROUND_U.uGnd.value = 1; };
  if (location.protocol === 'file:') return made();
  const L = new THREE.TextureLoader(); let n = 0, bad = false;
  GROUND_PH.forEach(([name], i) => L.load('../hd/tex/' + name + '.jpg', (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    GROUND_U['uGP' + i].value = t; if (++n === GROUND_PH.length && !bad) GROUND_U.uGnd.value = 2;
  }, undefined, () => { bad = true; made(); }));
  setTimeout(() => { if (!GROUND_U.uGnd.value) made(); }, 8000);   // slow to come: the made ones meanwhile, the photos once all are in
}
const LAND_NEAR_GLSL = `
        { float dist = length(vWP - cameraPosition); vec2 p = vec2(vWP.x, -vWP.z);
          // the finer two turned off the grid, so the value noise's square cells do not line up into a lattice
          float n1 = vnoise(p * 0.045), n2 = vnoise(mat2(0.8, -0.6, 0.6, 0.8) * p * 0.19 + 7.3), n3 = vnoise(mat2(0.6, 0.8, -0.8, 0.6) * p * 0.83 + 3.1);
          float near = 1.0 - smoothstep(60.0, 320.0, dist), mid = 1.0 - smoothstep(400.0, 2600.0, dist);
          vec3 fn = normalize(cross(dFdx(vWP), dFdy(vWP)));
          float slope = 1.0 - abs(fn.y), h = vWP.y;
          // bare rock on the steep faces and crags
          vec3 rock = vec3(0.43, 0.42, 0.39) * (0.8 + 0.4 * n2);
          diffuseColor.rgb = mix(diffuseColor.rgb, rock, smoothstep(0.42, 0.68, slope + (n1 - 0.5) * 0.25) * step(1.2, h));
          // the ground painted about the terminals: roads, the marshalling area, gardens, the shore (ground.js)
          vec4 dt = detailAt(uDet0, uDet0R, p) + detailAt(uDet1, uDet1R, p);
          diffuseColor.rgb = mix(diffuseColor.rgb, dt.rgb / max(dt.a, 0.001), dt.a);
          // mottled ground: tussocks, heather clumps, sheep tracks (less of it on tarmac)
          diffuseColor.rgb *= 1.0 + (((n1 - 0.5) * 0.22 + (n2 - 0.5) * 0.16) * mid + (n3 - 0.5) * 0.14 * near) * (1.0 - 0.75 * dt.a);
          // darker wet ground and weed just above the water
          diffuseColor.rgb *= 1.0 - 0.3 * (1.0 - smoothstep(0.05, 0.9, h)) * step(-0.6, h);
          // ground texture close in, picked by what the ground is: rock on the steep, sand and weed along the shore,
          // pasture where it is green, heather and bracken where it is brown; two scales so the repeat does not show
          float dn = (1.0 - smoothstep(80.0, 750.0, dist)) * step(0.5, uGnd) * (1.0 - 0.6 * dt.a);
          if (dn > 0.0) {
            vec3 c = diffuseColor.rgb;
            float green = clamp((c.g - max(c.r, c.b)) * 7.0, 0.0, 1.0);
            float wR = smoothstep(0.38, 0.62, slope + (n1 - 0.5) * 0.2) * step(1.2, h);
            float wS = (1.0 - smoothstep(0.6, 2.8, h)) * (1.0 - green) * step(-0.6, h);
            float wG = green * (1.0 - wR), wH = (1.0 - green) * (1.0 - wR) * (1.0 - wS), wsum = max(wG + wH + wR + wS, 0.001);
            vec2 a = p * 0.07, b = p * 0.016 + 0.37, cc = p * 0.31 + 0.71; float fine = (1.0 - smoothstep(10.0, 60.0, dist)) * 0.5;
            vec3 det;
            if (uGnd > 1.5) {
              float wW = wS * (1.0 - smoothstep(0.3, 1.1, h)); wS -= wW;
              vec3 acc = vec3(0.0);
              if (wG > 0.01) acc += wG * gp(uGP0, uGPM[0], a, b, cc, fine);
              if (wH > 0.01) acc += wH * gp(uGP1, uGPM[1], a, b, cc, fine);
              if (wR > 0.01) acc += wR * gp(uGP2, uGPM[2], a, b, cc, fine);
              if (wS > 0.01) acc += wS * gp(uGP3, uGPM[3], a, b, cc, fine);
              if (wW > 0.01) acc += wW * gp(uGP4, uGPM[4], a, b, cc, fine);
              det = 1.0 + (acc / wsum - 1.0) * 1.2;
            } else {
              vec4 gt = mix(texture2D(uGround, a) * 0.6 + texture2D(uGround, b) * 0.4, texture2D(uGround, cc), fine);
              det = vec3(0.3 + 1.4 * (gt.r * wG + gt.g * wH + gt.b * wR + gt.a * wS) / wsum);
            }
            diffuseColor.rgb *= mix(vec3(1.0), max(det, 0.0), dn);
          }
        }`;
function landMaterial(far) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  if (!far) m.extensions = { derivatives: true };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, LAND_U, far ? {} : GROUND_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform sampler2D uCov; uniform vec4 uCovR; uniform float uSeaCut;\n' + NOISE_GLSL + (far ? '' : `
        uniform sampler2D uDet0; uniform vec4 uDet0R; uniform sampler2D uDet1; uniform vec4 uDet1R;
        vec4 detailAt(sampler2D t, vec4 R, vec2 p){ vec2 uv = (p - R.xy) / R.zw; float e = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y)); return e < 0.0 ? vec4(0.0) : texture2D(t, uv) * smoothstep(0.0, 0.1, e); }
        uniform float uGnd; uniform sampler2D uGround; uniform sampler2D uGP0; uniform sampler2D uGP1; uniform sampler2D uGP2; uniform sampler2D uGP3; uniform sampler2D uGP4; uniform vec3 uGPM[5];
        vec3 gp(sampler2D t, vec3 m, vec2 a, vec2 b, vec2 c, float fine){
          vec3 x = mix(texture2D(t, a).rgb * 0.6 + texture2D(t, b).rgb * 0.4, texture2D(t, c).rgb, fine);
          const vec3 L = vec3(0.3, 0.55, 0.15);
          return mix(vec3(dot(x, L) / dot(m, L)), x / m, 0.35);   // mostly light and shade, a little of the photo's own colour
        }`))
      .replace('void main() {', 'void main() {\n' + (far ? '  vec2 cuv = (vec2(vWP.x, -vWP.z) - uCovR.xy) / uCovR.zw; if (texture2D(uCov, cuv).r > 0.5) discard;\n' : '') + '  if (vWP.y < uSeaCut) discard;\n')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (far ? `
        { float d = length(vWP - cameraPosition); vec2 p = vec2(vWP.x, -vWP.z);
          float n = vnoise(p * 0.09) * 0.5 + vnoise(p * 0.37) * 0.3 + vnoise(p * 1.4) * 0.2;   // a mottle on the ground, finer than the mesh
          diffuseColor.rgb *= mix(1.0, 0.78 + 0.44 * n, 1.0 - smoothstep(300.0, 3000.0, d)); }` : LAND_NEAR_GLSL));
  };
  return m;
}
const LAND_FAR_MAT = landMaterial(true), LAND_MAT = landMaterial(false);
// A point's colour, by what covers it (the cover classes tools/hebrides/build.py writes) and where it is: Loch Sween's
// recipe. Most of the islands are rough grazing, olive with bracken patches, going over to brown heather moor with
// height; the odd run of improved fields lower down; grey knolls on the ridges; weed, grey rock and the odd sandy bay
// along the shore. (The old palette painted all of it a lawn green.)
function colourFor(cls, h, slope, out, k, x, y, beach) {
  const n = gFbm(x * 0.01, y * 0.01); let c;
  if (cls === 0 || cls === 8) c = COVER_COL[cls];
  else if (cls === 1 && beach) c = h < 0.7 ? [0.52 + n * 0.05, 0.47 + n * 0.04, 0.36] : [0.70 + n * 0.05, 0.65 + n * 0.04, 0.50];   // a beach the map draws
  else if (h < -0.6) c = [0.24, 0.25, 0.19];
  else if (h < 1.7 || (cls === 1 && h < 2.5)) {
    // sandy bays where the noise says so, otherwise bladderwrack over rock, then bare grey rock at the top of the shore
    if (gFbm(x * 0.0035 + 2, y * 0.0035 - 7) > 0.62) c = [0.70 + n * 0.05, 0.65 + n * 0.04, 0.50];
    else c = h < 0.7 ? [0.22 + n * 0.04, 0.20 + n * 0.03, 0.12] : [0.40 + n * 0.06, 0.39 + n * 0.05, 0.34];
  }
  else if (cls === 2) c = [0.44 + n * 0.05, 0.43 + n * 0.05, 0.39];
  else if (cls === 5) c = [0.17 + n * 0.03, 0.24 + n * 0.03, 0.15];
  else if (cls === 6) c = [0.39 + n * 0.05, 0.45 + n * 0.04, 0.31];   // a village: houses among gardens and grass
  else if (cls === 7) c = [0.36 + n * 0.05, 0.37 + n * 0.04, 0.26];   // bog
  else if (cls === 4) c = [0.37 + n * 0.05, 0.33 + n * 0.04, 0.25];   // heather moor
  else if (h < 4) c = [0.43 + n * 0.04, 0.45 + n * 0.04, 0.30];
  else if (h > 22 && gFbm(x * 0.012 + 40, y * 0.012) > 0.66) c = [0.44 + n * 0.05, 0.43 + n * 0.05, 0.39];   // grey rocky knolls on the ridges
  else if (h < 45 && gFbm(x * 0.0015 + 11, y * 0.0015) > 0.63) {
    const f = FIELD_PAL[Math.floor(gHash(Math.floor((x + 9000) / 190), Math.floor((y + 9000) / 150)) * FIELD_PAL.length)];
    c = [f[0] + n * 0.03, f[1] + n * 0.03, f[2]];
  } else {
    // rough grazing, with bracken patches, grading into heather moor on the tops
    const br = smooth(0.58, 0.7, gFbm(x * 0.004 - 13, y * 0.004 + 21)), t = clamp((h - 30) / 80, 0, 1);
    c = [lerp(lerp(0.38, 0.43, br), 0.37, t) + n * 0.05, lerp(lerp(0.43, 0.38, br), 0.33, t) + n * 0.04, lerp(lerp(0.27, 0.25, br), 0.25, t) + n * 0.02];
  }
  // bare rock on the steepest (the shader adds more, finer, close in)
  if (slope > 0.6 && cls !== 6 && cls !== 0 && cls !== 8) { const t = clamp((slope - 0.6) / 0.6, 0, 1); c = [lerp(c[0], 0.44, t), lerp(c[1], 0.43, t), lerp(c[2], 0.39, t)]; }
  out[k] = c[0]; out[k + 1] = c[1]; out[k + 2] = c[2];
}
// A shore point is part of a beach the map draws if it, or a shore point beside it, has no sea beside it: the strip the
// builder marks along every coast is a single row of points, all of them next to the sea.
function beachAt(cls, nx, ny, i, j) {
  const inner = (a, b) => { if (cls[b * nx + a] !== 1) return false; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const u = clamp(a + p, 0, nx - 1), v = clamp(b + q, 0, ny - 1); if (cls[v * nx + u] === 0) return false; } return true; };
  for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) if (inner(clamp(i + p, 0, nx - 1), clamp(j + q, 0, ny - 1))) return true;
  return false;
}
function gridMesh(H, nx, ny, step, x0, y0, cls, mat) {
  const pos = new Float32Array(nx * ny * 3), col = new Float32Array(nx * ny * 3);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, h = H[k], hx = H[j * nx + Math.min(nx - 1, i + 1)] - H[j * nx + Math.max(0, i - 1)], hy = H[Math.min(ny - 1, j + 1) * nx + i] - H[Math.max(0, j - 1) * nx + i];
    pos[k * 3] = i * step; pos[k * 3 + 1] = h; pos[k * 3 + 2] = -j * step;
    const c = cls ? cls[k] : (h > 0.8 ? 3 : 0);
    colourFor(c, h, Math.hypot(hx, hy) / (2 * step), col, k * 3, x0 + i * step, y0 + j * step, c === 1 && cls && beachAt(cls, nx, ny, i, j));
  }
  const idx = new Uint32Array((nx - 1) * (ny - 1) * 6); let q = 0;
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; if ((i + j) & 1) idx.set([a, b, c, b, d, c], q); else idx.set([a, d, c, a, b, d], q); q += 6; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.position.set(x0, 0, -y0); m.receiveShadow = true; return m;
}
function buildFarLand() {
  const O = WORLD.ov, K = 2, nx = Math.floor(O.w / K), ny = Math.floor(O.h / K), H = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let s = -1e9; for (let b = 0; b < K; b++) for (let a = 0; a < K; a++) s = Math.max(s, O.H[(j * K + b) * O.w + i * K + a]); H[j * nx + i] = s; }
  // the earth's curve, so far land drops below the horizon: d^2 / 2R with refraction (R about 7,330 km)
  LAND_FAR_MAT.onBeforeCompile = ((f) => (sh) => { f(sh); sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `vec4 cwp = modelMatrix * vec4(transformed, 1.0); float cd = distance(cwp.xz, cameraPosition.xz);
      transformed.y -= cd * cd / 1.466e7;
      #include <project_vertex>`); })(LAND_FAR_MAT.onBeforeCompile);
  const m = gridMesh(H, nx, ny, O.step * K, O.x0 + O.step * K / 2, O.y0 + O.step * K / 2, null, LAND_FAR_MAT); m.frustumCulled = false; m.receiveShadow = false; scene.add(m); WORLD.far = m;
  // which tiles are loaded, as a texture the far mesh reads, one texel a tile
  const M = WORLD.meta, tw = Math.ceil((M.box[2] - M.box[0]) / M.tile), th = Math.ceil((M.box[3] - M.box[1]) / M.tile);
  const t = new THREE.DataTexture(new Uint8Array(tw * th * 4), tw, th, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true;
  WORLD.cov = { t, tw, th }; LAND_U.uCov.value = t; LAND_U.uCovR.value.set(M.box[0], M.box[1], tw * M.tile, th * M.tile);
}
function coverSet(i, j, on) { const C = WORLD.cov; if (!C || i < 0 || j < 0 || i >= C.tw || j >= C.th) return; C.t.image.data[(j * C.tw + i) * 4] = on ? 255 : 0; C.t.needsUpdate = true; }
// ---------- the tiles near her ----------
async function tileLoad(i, j) {
  const key = i + ',' + j, M = WORLD.meta, T = M.tile, N = M.tileN, rec = { i, j, x0: M.box[0] + i * T, y0: M.box[1] + j * T, H: null, mesh: null, feat: null };
  WORLD.tiles.set(key, rec); WORLD.loading++;
  try {
    const im = await loadImg(`world/tiles/T_${i}_${j}.png`), d = imgData(im), w = N + 1;
    rec.H = decodeHeights(d, w, w); if (typeof kisimulFlatten === 'function') kisimulFlatten(rec, w, T / N); const cls = new Uint8Array(w * w);
    for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) cls[b * w + a] = d[((w - 1 - b) * w + a) * 4 + 2] >> 4;
    rec.cls = cls;
    if (!WORLD.want.has(key)) { WORLD.tiles.delete(key); return; }
    rec.mesh = gridMesh(rec.H, w, w, T / N, rec.x0, rec.y0, cls, LAND_MAT); scene.add(rec.mesh); coverSet(i, j, true); if (typeof groundDetailCheck === 'function') groundDetailCheck();
    tileFeatures(rec);
    WORLD.dirty = true;
  } catch (e) { rec.failed = true; }
  finally { WORLD.loading--; }
}
function tileDrop(key) {
  const t = WORLD.tiles.get(key); if (!t) return; WORLD.tiles.delete(key);
  if (t.mesh) { scene.remove(t.mesh); t.mesh.geometry.dispose(); } if (t.feat) { scene.remove(t.feat); t.feat.traverse(o => o.geometry && o.geometry.dispose()); }
  coverSet(t.i, t.j, false); WORLD.dirty = true;
}
// keep the tiles within about 5 km of a point loaded, and no others; nearest first, a few at a time
function worldUpdate(x, y) {
  if (!WORLD.ready) return;
  const M = WORLD.meta, T = M.tile, R = 5200, ci = (x - M.box[0]) / T, cj = (y - M.box[1]) / T, rr = R / T, want = new Set(), list = [];
  for (let j = Math.floor(cj - rr); j <= Math.floor(cj + rr); j++) for (let i = Math.floor(ci - rr); i <= Math.floor(ci + rr); i++) {
    const key = i + ',' + j; if (!WORLD.tileSet.has(key)) continue;
    const d = Math.hypot(i + 0.5 - ci, j + 0.5 - cj) * T; if (d > R) continue; want.add(key); if (!WORLD.tiles.has(key)) list.push([d, i, j]);
  }
  WORLD.want = want;
  for (const key of [...WORLD.tiles.keys()]) if (!want.has(key)) tileDrop(key);
  list.sort((a, b) => a[0] - b[0]);
  for (const [, i, j] of list.slice(0, Math.max(0, 3 - WORLD.loading))) tileLoad(i, j);
}
// ---------- the sea's map: for today's wind and swell, how much of each reaches each place ----------
// The wind sea grows with the fetch (the JONSWAP fit, to a fully grown sea); a place's fetch is the distance to the
// land to windward in its own direction and 20 degrees either side. The swell is the Atlantic's: open water to the
// world's edge lets it all in; land upwind, a share growing with how far off it is. Both are worked out on the 1 km
// grid and drawn into a texture the water reads, so the sea under her and the sea she rides on are the same.
const SEA_MAP = { tex: null, w: 0, h: 0, data: null, x0: 0, y0: 0, step: 1000 };
function hsFetch(U, F) { const x = G * F / (U * U); return Math.min(0.0016 * Math.sqrt(x) * U * U / G, 0.21 * U * U / G); }
function seaMapBuild() {
  const E = WORLD.ex; if (!E) return;
  const w = E.w, h = E.h, data = SEA_MAP.data || new Uint8Array(w * h * 4);
  const U = Math.max(0.5, SEA.windKn * KN), wd = ((SEA.windFrom % 360) + 360) % 360 / 22.5, sd = ((SEA.swellFrom % 360) + 360) % 360 / 22.5;
  const Hopen = hsFetch(U, SEA.fetchRef || SEA.fetch), at = (A, i, j, f) => { const a = Math.floor(f) % 16, b = (a + 1) % 16, t = f - Math.floor(f); return A[j * w * 16 + i * 16 + a] * (1 - t) + A[j * w * 16 + i * 16 + b] * t; };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = (j * w + i) * 4; let F = 0; for (const o of [-0.9, 0, 0.9]) F += at(E.F, i, j, wd + o + 16) * (o ? 0.25 : 0.5);
    const wet = at(E.S, i, j, sd + 16) > 0 || F > 0;
    // stored halved; a square the map calls land (a harbour or a narrow sound, under its kilometre) has a harbour's chop
    data[k] = Math.round(127.5 * clamp(hsFetch(U, (wet ? Math.max(0.3, F) : 0.5) * 1000) / Math.max(Hopen, 1e-3), 0.06, 2));
    data[k + 1] = wet ? Math.round(at(E.S, i, j, sd + 16)) : 0;
    data[k + 2] = 0; data[k + 3] = 255;
  }
  Object.assign(SEA_MAP, { w, h, data, x0: E.x0, y0: E.y0, step: E.step });
  if (!SEA_MAP.tex) { SEA_MAP.tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat); SEA_MAP.tex.magFilter = SEA_MAP.tex.minFilter = THREE.LinearFilter; WATER_U.uSeaMap.value = SEA_MAP.tex; }
  SEA_MAP.tex.needsUpdate = true; WATER_U.uSeaMapR.value.set(E.x0, E.y0, w * E.step, h * E.step);
}
// the wind sea's and the swell's shares at (x, y), as the water reads them
function seaShare(x, y) {
  const S = SEA_MAP; if (!S.data) return [1, 1];
  const fx = (x - S.x0) / S.step - 0.5, fy = (y - S.y0) / S.step - 0.5, i = clamp(Math.floor(fx), 0, S.w - 2), j = clamp(Math.floor(fy), 0, S.h - 2), tx = clamp(fx - i, 0, 1), ty = clamp(fy - j, 0, 1), d = S.data;
  const v = (c) => { const k = (j * S.w + i) * 4 + c, k2 = k + S.w * 4; return ((d[k] * (1 - tx) + d[k + 4] * tx) * (1 - ty) + (d[k2] * (1 - tx) + d[k2 + 4] * tx) * ty) / 255; };
  return [v(0) * 2, v(1)];
}
// the wind's fetch at (x, y) in metres, as the sea's map takes it: the open water to windward, from the exposure map
function fetchAt(x, y) {
  const E = WORLD.ex; if (!E) return SEA.fetch;
  const w = E.w, wd = ((SEA.windFrom % 360) + 360) % 360 / 22.5, fx = (x - E.x0) / E.step - 0.5, fy = (y - E.y0) / E.step - 0.5;
  const i0 = clamp(Math.floor(fx), 0, w - 2), j0 = clamp(Math.floor(fy), 0, E.h - 2), tx = clamp(fx - i0, 0, 1), ty = clamp(fy - j0, 0, 1);
  const at = (i, j, f) => { const a = Math.floor(f) % 16, b = (a + 1) % 16, t = f - Math.floor(f); return E.F[j * w * 16 + i * 16 + a] * (1 - t) + E.F[j * w * 16 + i * 16 + b] * t; };
  const cell = (i, j) => { let F = 0; for (const o of [-0.9, 0, 0.9]) F += at(i, j, wd + o + 16) * (o ? 0.25 : 0.5); return F; };
  const F = (cell(i0, j0) * (1 - tx) + cell(i0 + 1, j0) * tx) * (1 - ty) + (cell(i0, j0 + 1) * (1 - tx) + cell(i0 + 1, j0 + 1) * tx) * ty;
  return Math.max(300, F * 1000);
}
// how much of the sea survives into shallow water: none in a metre, all of it in six
function shoalAt(x, y) { return smooth(-1, -6, groundAt(x, y)); }
// ---------- depth for the water: the whole world from the overview, and a fine window round her from the tiles ----------
const DEP = { N: 512, step: 12, x0: 0, y0: 0, tex: null, data: null, cx: 1e9, cy: 1e9 };
function depthInit() {
  const O = WORLD.ov, d = new Uint8Array(O.w * O.h * 4);
  for (let k = 0; k < O.w * O.h; k++) { d[k * 4] = Math.round(clamp(-O.H[k], 0, 255)); d[k * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, O.w, O.h, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  WATER_U.uDepOv.value = t; WATER_U.uDepOvR.value.set(O.x0, O.y0, O.w * O.step, O.h * O.step);
  DEP.data = new Uint8Array(DEP.N * DEP.N * 4); DEP.tex = new THREE.DataTexture(DEP.data, DEP.N, DEP.N, THREE.RGBAFormat); DEP.tex.magFilter = DEP.tex.minFilter = THREE.LinearFilter;
  WATER_U.uDep.value = DEP.tex; WATER_U.uHasMap.value = 1;
}
// refilled when she has moved a kilometre from its middle, or a tile has come or gone
function depthWindowUpdate(x, y) {
  if (!DEP.data) return;
  if (Math.hypot(x - DEP.cx, y - DEP.cy) < 1000 && !WORLD.dirty) return;
  WORLD.dirty = false; DEP.cx = x; DEP.cy = y;
  const N = DEP.N, st = DEP.step, x0 = x - N * st / 2, y0 = y - N * st / 2, d = DEP.data;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = (j * N + i) * 4; d[k] = Math.round(clamp(-groundAt(x0 + (i + 0.5) * st, y0 + (j + 0.5) * st) * 4, 0, 255)); d[k + 3] = 255; }
  DEP.tex.needsUpdate = true; WATER_U.uDepR.value.set(x0, y0, N * st, N * st);
}
