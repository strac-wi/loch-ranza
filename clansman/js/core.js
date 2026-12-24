// MV Clansman: renderer, scene, light, sky and the small helpers every other file uses.
// Units: metres, seconds, radians. The world: x east, z south (three.js's own axes), so a place north of the origin
// has negative z. A ship's heading is clockwise from north.
'use strict';
const DEG = Math.PI / 180, KN = 0.514444, G = 9.81, RHO = 1025, RHO_AIR = 1.225;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const wrapA = (a, m = Math.PI * 2) => ((a % m) + m) % m;
const wrap180 = (d) => ((d % 360) + 540) % 360 - 180;
const fmt3 = (deg) => String(Math.round(wrapA(deg, 360)) % 360).padStart(3, '0');
const $ = (id) => document.getElementById(id);
const setT = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// HD (?hd in the address, as on the Loch Ranza's page): water that reflects the land, the ship and the sky
const HD = /[?&]hd\b/i.test(location.search);
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
// the picture held to about two and a half million pixels, whatever the screen (a laptop at 200% would draw five)
const basePR = () => Math.min(window.devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(2.5e6 / Math.max(1, innerWidth * innerHeight))));
renderer.setPixelRatio(basePR());
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.LinearToneMapping; renderer.toneMappingExposure = 1;
const scene = new THREE.Scene();
const SKY = new THREE.Color(0xb1c3cf), SKY_TOP = new THREE.Color(0x6f93ad);
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 1500, 16000);
const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 45000);
const hemi = new THREE.HemisphereLight(0xd6e2ea, 0x3e4a35, 0.72); scene.add(hemi);
const SUN_DIR = new THREE.Vector3(-3000, 4200, 2600).normalize();
const sun = new THREE.DirectionalLight(0xffedd0, 0.95);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 800 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);
function resize() {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  renderer.setPixelRatio(basePR()); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);

// value noise from a texture rather than hashed in the shader (a hash breaks into seams on some Windows drivers)
const NOISE_TEX = (() => {
  const N = 256, rnd = mulberry(4242), d = new Uint8Array(N * N * 4);
  for (let i = 0; i < d.length; i++) d[i] = Math.floor(rnd() * 256);
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
})();
const NOISE_GLSL = `uniform sampler2D uNoise;
      float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f); return texture2D(uNoise, (i + f + 0.5) / 256.0).r; }`;

// the sky: a dome shaded from the horizon to the zenith, the sun's glow, and a drifting cloud deck
const SKY_U = { top: { value: SKY_TOP }, hor: { value: SKY }, sunDir: { value: SUN_DIR }, uGlow: { value: new THREE.Color(1, 0.88, 0.68) }, uCloudCol: { value: new THREE.Color(1, 1, 1) },
  uCov: { value: 0.55 }, uOff: { value: new THREE.Vector2() }, uNoise: { value: NOISE_TEX } };
const skyDome = (() => {
  const m = new THREE.ShaderMaterial({ uniforms: SKY_U, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 uGlow; uniform vec3 uCloudCol; uniform float uCov; uniform vec2 uOff; varying vec3 vD;
      ` + NOISE_GLSL + `
      float fbm(vec2 p){ return vnoise(p) * 0.55 + vnoise(p * 2.1 + 3.7) * 0.28 + vnoise(p * 4.3 + 9.1) * 0.17; }
      void main(){ vec3 d = normalize(vD);
        vec3 c = mix(hor, top, smoothstep(0.0, 0.42, d.y));
        float s = max(dot(d, sunDir), 0.0);
        c += uGlow * (pow(s, 600.0) * 1.4 + pow(s, 14.0) * 0.16);
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.06) * 2.2 + uOff;
          float n = fbm(uv), dens = smoothstep(uCov, uCov + 0.2, n) * smoothstep(0.0, 0.16, d.y);
          float lit = clamp(0.55 + (n - fbm(uv + sunDir.xz * 0.15)) * 5.0, 0.0, 1.0);
          c = mix(c, mix(vec3(0.68, 0.72, 0.78), vec3(1.05, 1.03, 1.0), lit) * uCloudCol + uGlow * pow(s, 8.0) * 0.25, dens * 0.9);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
      }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), m); s.frustumCulled = false; s.renderOrder = -1; scene.add(s); return s;
})();
// day, dusk and night: the light, the sky's colours and the exposure
const LIGHTS = {
  day:   { exp: 1, hemi: [0xd6e2ea, 0x3e4a35, 0.72], sun: [0xffedd0, 0.95], dir: [-3000, 4200, 2600], hor: 0xb1c3cf, top: 0x6f93ad, glow: [1, 0.88, 0.68], cloud: [1, 1, 1], spec: [0.75, 0.71, 0.64], sheen: 0 },
  dusk:  { exp: 0.62, hemi: [0x9aa0c0, 0x2e2a28, 0.75], sun: [0xff8a50, 0.45], dir: [-0.93, 0.03, 0.34], hor: 0xe0a27a, top: 0x41587e, glow: [1.6, 0.75, 0.35], cloud: [0.95, 0.66, 0.6], spec: [1.2, 0.6, 0.3], sheen: 0 },
  night: { exp: 0.42, hemi: [0x5a6c92, 0x0d1014, 0.95], sun: [0xb4c4e6, 0.7], dir: [0.45, 0.55, 0.62], hor: 0x2a3a58, top: 0x0b1428, glow: [2.4, 2.5, 2.7], cloud: [0.22, 0.25, 0.32], spec: [1.4, 1.5, 1.7], sheen: 0.16 },
};
const LIGHT = { mode: 'day', spec: new THREE.Color(0.75, 0.71, 0.64), sheen: { value: 0 } };
function setLight(mode) {
  const L = LIGHTS[mode] || LIGHTS.day; LIGHT.mode = mode;
  renderer.toneMappingExposure = L.exp;
  hemi.color.setHex(L.hemi[0]); hemi.groundColor.setHex(L.hemi[1]); hemi.intensity = L.hemi[2];
  sun.color.setHex(L.sun[0]); sun.intensity = L.sun[1]; SUN_DIR.set(...L.dir).normalize();
  SKY.setHex(L.hor); SKY_TOP.setHex(L.top); scene.fog.color.setHex(L.hor);
  SKY_U.uGlow.value.setRGB(...L.glow); SKY_U.uCloudCol.value.setRGB(...L.cloud); LIGHT.spec.setRGB(...L.spec); LIGHT.sheen.value = L.sheen;
}
const MAT = (c, o) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, o || {}));
// a list of geometries in one, position and normal only (for folding fixed parts into a mesh per colour)
function mergeGeos(list) {
  const parts = list.map(g => g.index ? g.toNonIndexed() : g);
  const n = parts.reduce((t, g) => t + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const g of parts) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return m;
}
