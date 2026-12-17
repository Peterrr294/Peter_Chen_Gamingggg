// Render-only weather. The seeded cloud deck, projected shadows, rain and terrain-following mist use the same wind.
//
// Field:     a prevailing sea breeze (heading WIND.heading, slowly veering) whose uphill component is turned along the
//            contour on steep ground (flow around a ridge, WIND.deflect) and whose remaining along-gradient motion lifts the
//            air (orographic lift, WIND.ridgeLift); plus a divergence-free curl eddy (analytic stream function) on top.
// Sprites:   0 sea mist / spray inside |coast| < WIND.coastBand, low over the water and the shore;
//            1 alpine wisps over ground higher than WIND.alpineY;
//            2 faint breeze motes over the island, so the field is readable everywhere.
// Cost:      buffers are allocated during setup. Frames update existing uniforms, transforms and typed arrays.
//            The simulation clock supplies dt, including Pause, Step and time scaling.
import * as THREE from 'three';
import { WORLD, WATER_Y, shoreY, islandSignedDist } from './core/terrain.js';

export const WIND = Object.freeze({
  count: 1600,       // live sprites (mist + wisps + motes)
  speed: 6.5,        // prevailing sea-breeze speed above flat ground (m/s)
  heading: 0.55,     // breeze heading (rad, measured from world +x toward +z)
  coastBand: 180,    // sea-spray / mist band on both sides of the island coastline (m)
  alpineY: 45,       // alpine wisps form over ground higher than this (m)
  deflect: 0.85,     // share of the uphill wind component turned along the contour on steep ground (0..1)
  ridgeLift: 1.0,    // vertical wind per unit terrain gradient along the remaining flow (orographic lift)
  eddy: 1.6,         // curl-noise eddy speed (m/s)
});
const LO = -1400, HI = WORLD + 1400, G = 128, CELL = (HI - LO) / G, M = G + 1; // coarse field grid (~58 m)
const KIND = [ // [share, size m, alpha, min / max height above ground m, min / max life s]
  [0.46, 44, 0.42, 3, 16, 14, 26],
  [0.22, 56, 0.36, 8, 34, 10, 20],
  [0.32, 10, 0.55, 18, 70, 7, 14],
];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const CLOUD_COUNT = 24;
const CLOUD_LO = -1250;
const CLOUD_SPAN = WORLD - 2 * CLOUD_LO;
const MAP_SIZE = 256;
const DRIFT = 2.65; // Wind at cloud height relative to the surface breeze

// Cover is shadow strength. Deck height is the base cloud-layer altitude in metres.
// Each weather mode has its own wind regime (heading rad, speed m/s, eddy) and sky/cloud/fog form.
const WEATHER = Object.freeze({
  clear:  { clouds: 0.45, cloudScale: 0.65, fogBanks: 0, cover: 0.12, deck: 540, mist: 0,    storm: 0,    heading: 0.35,  speed: 3.5,  eddy: 0.8, sky: '#8ab7da', haze: [0.35, 0.48, 0.58] },
  breeze: { clouds: 1.0,  cloudScale: 1.00, fogBanks: 0, cover: 0.34, deck: 500, mist: 0.16, storm: 0,    heading: 0.65,  speed: 7.5,  eddy: 1.6, sky: '#96bdd8', haze: [0.58, 0.68, 0.74] },
  fog:    { clouds: 0,    cloudScale: 1.00, fogBanks: 1, cover: 0.18, deck: 260, mist: 1.15, storm: 0.32, heading: -0.55, speed: 2.2,  eddy: 1.1, sky: '#b8c6ce', haze: [0.73, 0.78, 0.81] },
  rain:   { clouds: 1.0,  cloudScale: 1.65, fogBanks: 0, cover: 0.56, deck: 400, mist: 0.68, storm: 1.0,  heading: 2.25,  speed: 14.5, eddy: 3.4, sky: '#506276', haze: [0.38, 0.46, 0.55] },
});

export function weatherUniforms() {
  return {
    uWeatherTime: { value: 0 }, uCloudCover: { value: 0 }, uWindDir: { value: new THREE.Vector2() },
    uCloudTravel: { value: new THREE.Vector2() }, uWeatherMap: { value: null }, uDeckHeight: { value: 500 },
    uWeatherHaze: { value: new THREE.Vector3() }, uWeatherMist: { value: 0 }, uWeatherStorm: { value: 0 },
  };
}

// RGBA channels: normal/dense deck opacity, cloud altitude offset, and static valley/coast exposure.
// The deck and its projected shadow share the same seeded layout and integrated wind displacement.
export const WEATHER_SURFACE = `
  uniform float uWeatherTime, uCloudCover, uDeckHeight, uWeatherMist, uWeatherStorm;
  uniform vec2 uWindDir, uCloudTravel;
  uniform vec3 uWeatherHaze;
  uniform sampler2D uWeatherMap;
  vec2 weatherUV(vec2 p){ return (p - ${CLOUD_LO.toFixed(1)}) / ${CLOUD_SPAN.toFixed(1)}; }
  vec3 weatherSurface(vec3 c, vec3 p, float d, vec3 sky, vec2 sunSlope, float baseFog){
    if (uCloudCover <= 0.0) return mix(c, sky, baseFog);
    vec2 projected = p.xz - uCloudTravel + (uDeckHeight - p.y) * sunSlope;
    vec4 sample0 = texture2D(uWeatherMap, weatherUV(projected));
    vec4 cloud = texture2D(uWeatherMap, weatherUV(projected + (sample0.b - 0.5) * 140.0 * sunSlope));
    float shadow = mix(cloud.r, cloud.g, smoothstep(0.0, 0.35, uWeatherStorm));
    c *= mix(vec3(1.0), vec3(0.68, 0.77, 0.89), uWeatherStorm);
    // Wet-surface sheen & subtle rain-ripple glints during rainstorms
    if (uWeatherStorm > 0.5) {
      float wet = smoothstep(0.5, 1.0, uWeatherStorm);
      float glint = pow(max(0.0, sin(p.x * 0.25 + uWeatherTime * 9.0) * cos(p.z * 0.27 - uWeatherTime * 8.0)), 6.0);
      c = mix(c, c * 0.84 + vec3(0.08, 0.11, 0.15) * glint, wet * 0.45);
    }
    c *= 1.0 - shadow * uCloudCover * vec3(1.0, 0.91, 0.76);
    float basin = texture2D(uWeatherMap, clamp(weatherUV(p.xz), 0.0, 1.0)).a;
    vec2 drift = p.xz - uWindDir * uWeatherTime * 4.0;
    float bands = 0.74 + 0.15 * sin(dot(drift, vec2(0.008, 0.003))) + 0.11 * sin(dot(drift, vec2(0.002, -0.012)));
    float mist = basin * bands * exp(-max(p.y, 0.0) / 57.0) * smoothstep(30.0, 830.0, d) * uWeatherMist;
    float distanceFog = 1.0 - exp(-max(d, 0.0) * (0.00012 * uWeatherMist + 0.00024 * uWeatherStorm));
    return mix(c, uWeatherHaze, 1.0 - (1.0 - baseFog) * (1.0 - mist) * (1.0 - distanceFog));
  }`;

// True 3D low-poly faceted cumulus cloud shader (Image 4 aesthetic)
const CLOUD_VERTEX = `
  varying vec3 vWorldPos, vViewDir, vLocal;
  varying float vFade;
  void main(){
    vLocal = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vec4 mv = viewMatrix * wp;
    vViewDir = normalize(-mv.xyz);
    vec2 edge = abs(wp.xz - ${(WORLD / 2).toFixed(1)});
    vFade = (1.0 - smoothstep(${(CLOUD_SPAN / 2 - 430).toFixed(1)}, ${(CLOUD_SPAN / 2).toFixed(1)}, max(edge.x, edge.y)))
      * smoothstep(35.0, 260.0, -mv.z);
    gl_Position = projectionMatrix * mv;
  }`;

const CLOUD_FRAGMENT = `
  varying vec3 vWorldPos, vViewDir, vLocal;
  varying float vFade;
  uniform float uWeatherStorm, uWeatherTime;
  void main(){
    vec3 n = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
    vec3 sunDir = normalize(vec3(0.55, 0.72, 0.42));
    float ndl = clamp(dot(n, sunDir) * 0.5 + 0.5, 0.0, 1.0);
    float topGrad = clamp(vLocal.y * 1.3 + 0.35, 0.0, 1.0);
    float sun = mix(topGrad, ndl, 0.72);
    vec3 bottom = mix(vec3(0.58, 0.67, 0.78), vec3(0.24, 0.30, 0.40), uWeatherStorm);
    vec3 top = mix(vec3(1.0, 0.985, 0.94), vec3(0.60, 0.67, 0.75), uWeatherStorm);
    vec3 c = mix(bottom, top, smoothstep(0.10, 0.88, sun));
    float alpha = vFade * mix(0.92, 0.97, uWeatherStorm);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(c, alpha);
  }`;

function buildCloudGeo() {
  // Natural radial cumulus cluster (balanced in X & Z so clouds never look like stretched sausages)
  const puffs = [
    [0.00,  0.18,  0.00, 0.52, 0.42, 0.50],
    [-0.38, 0.08,  0.22, 0.38, 0.32, 0.38],
    [0.36,  0.10, -0.24, 0.40, 0.33, 0.38],
    [-0.28, 0.10, -0.30, 0.35, 0.30, 0.36],
    [0.32,  0.08,  0.28, 0.36, 0.29, 0.34],
    [-0.14, 0.32,  0.08, 0.34, 0.30, 0.34],
    [0.16,  0.30, -0.08, 0.32, 0.28, 0.32],
    [-0.56, 0.00, -0.04, 0.26, 0.22, 0.26],
    [0.54,  0.02,  0.06, 0.25, 0.21, 0.25],
  ];
  const pos = [], nor = [];
  for (const [ox, oy, oz, sx, sy, sz] of puffs) {
    const g = new THREE.IcosahedronGeometry(1, 1); // polyhedra are already non-indexed (toNonIndexed only warned)
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i) * sx + ox, y = p.getY(i) * sy + oy, z = p.getZ(i) * sz + oz;
      if (y < -0.05) y = -0.05 + (y + 0.05) * 0.25;
      pos.push(x, y, z);
      nor.push(n.getX(i) / sx, n.getY(i) / sy, n.getZ(i) / sz);
    }
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return m;
}

// Low-lying coastal & valley fog bank sheets (shown only in Coastal Fog mode instead of high clouds)
function makeFogBanks(uniforms) {
  const geo = new THREE.PlaneGeometry(WORLD * 1.4, WORLD * 1.4);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `varying vec3 vW; uniform float uWeatherTime, uWeatherMist; uniform vec2 uWindDir; uniform sampler2D uWeatherMap;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
      vec2 weatherUV(vec2 p){ return (p - ${CLOUD_LO.toFixed(1)}) / ${CLOUD_SPAN.toFixed(1)}; }
      void main(){
        float basin = texture2D(uWeatherMap, clamp(weatherUV(vW.xz), 0.0, 1.0)).a;
        vec2 drift = vW.xz * 0.0022 - uWindDir * uWeatherTime * 0.035;
        float n = noise(drift) * 0.6 + noise(drift * 2.3 + 4.1) * 0.4;
        float a = smoothstep(0.32, 0.85, n * (0.45 + 0.75 * basin)) * 0.48 * clamp(uWeatherMist, 0.0, 1.0);
        if (a < 0.01) discard;
        gl_FragColor = vec4(0.84, 0.89, 0.92, a);
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(WORLD / 2, 18, WORLD / 2);
  m.renderOrder = 8; m.frustumCulled = false; m.visible = false; m.name = 'coastalFogBanks';
  return m;
}

const RAIN_SPAN = 3200;
function makeRain(uniforms, rand) {
  const count = 22000;
  const drops = new Float32Array(count * 6);
  const ends = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const k = i * 6;
    drops[k] = drops[k + 3] = rand() * RAIN_SPAN;
    drops[k + 1] = drops[k + 4] = rand() * 560;
    drops[k + 2] = drops[k + 5] = rand() * RAIN_SPAN;
    ends[i * 2 + 1] = 1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(drops, 3));
  geo.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute float aEnd; uniform float uWeatherTime; uniform vec2 uWindDir, uRainTravel; varying float vA;
      void main(){
        float y = mod(position.y - uWeatherTime * 38.0, 560.0) - 12.0;
        const float span = ${RAIN_SPAN.toFixed(1)};
        vec2 delta = mod(position.xz + uRainTravel - cameraPosition.xz + span * 0.5, span) - span * 0.5;
        float streak = mix(4.0, 15.0, fract(position.y * 0.071));
        vec2 xz = cameraPosition.xz + delta - uWindDir * (0.67 * streak * aEnd);
        vec4 mv = viewMatrix * vec4(xz.x, y + streak * aEnd, xz.y, 1.0);
        float depth = -mv.z;
        vA = mix(0.10, 0.54, aEnd) * smoothstep(12.0, 65.0, depth) * (1.0 - smoothstep(1350.0, 2250.0, depth));
        vA *= (1.0 - smoothstep(1150.0, 1590.0, max(abs(delta.x), abs(delta.y)))) * (1.0 - smoothstep(470.0, 548.0, y));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(0.70, 0.79, 0.88, vA); }`,
  });
  const rain = new THREE.LineSegments(geo, material);
  rain.name = 'rainStreaks';
  rain.frustumCulled = false;
  rain.renderOrder = 10;
  rain.visible = false;
  return rain;
}

export class WeatherSystem {
  constructor(scene) {
    const n = WIND.count; this.n = n; this.on = true; this.ready = false; this.time = 0; this.active = 0;
    this.p = new Float32Array(n * 3); this.info = new Float32Array(n * 3); this.age = new Float32Array(n); this.life = new Float32Array(n); this.kind = new Uint8Array(n);
    const g = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage); this.infoAttr = new THREE.BufferAttribute(this.info, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.posAttr); g.setAttribute('aInfo', this.infoAttr); g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 1000 }, uOpacity: { value: 1 } }, transparent: true, depthWrite: false, depthTest: true,
      vertexShader: `attribute vec3 aInfo; uniform float uScale; varying float vA; varying float vKind;
        void main(){ vKind = aInfo.y; float size = vKind < 0.5 ? ${KIND[0][1].toFixed(1)} : vKind < 1.5 ? ${KIND[1][1].toFixed(1)} : ${KIND[2][1].toFixed(1)};
          float alpha = vKind < 0.5 ? ${KIND[0][2].toFixed(2)} : vKind < 1.5 ? ${KIND[1][2].toFixed(2)} : ${KIND[2][2].toFixed(2)};
          float f = aInfo.x; vA = alpha * smoothstep(0.0, 0.18, f) * (1.0 - smoothstep(0.72, 1.0, f)) * aInfo.z;
          vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = -mv.z; vA *= 1.0 - smoothstep(7000.0, 16000.0, d);
          float px = size * uScale / max(d, 1.0); vA *= smoothstep(0.6, 2.2, px); // sub-pixel sprites fade instead of sparkling
          gl_PointSize = clamp(px * (vKind < 1.5 ? 2.1 : 1.0), 1.5, 96.0); gl_Position = projectionMatrix * mv; }`,
      // Low wisps are elongated and translucent. Tiny motes keep a circular profile.
      fragmentShader: `uniform float uOpacity; varying float vA; varying float vKind;
        void main(){ vec2 p = gl_PointCoord - 0.5;
          float r = 2.0 * length(p * vec2(1.0, vKind < 1.5 ? 3.2 : 1.0)); if (r > 1.0) discard;
          float a = 1.0 - smoothstep(vKind > 1.5 ? 0.15 : 0.0, 1.0, r); a *= a;
          vec3 c = vKind < 0.5 ? vec3(0.95, 0.97, 0.98) : vKind < 1.5 ? vec3(0.98, 0.985, 1.0) : vec3(0.92, 0.95, 0.97);
          gl_FragColor = vec4(c, a * vA * uOpacity); }`,
    });
    this.points = new THREE.Points(g, this.mat); this.points.name = 'windParticles'; this.points.frustumCulled = false; this.points.renderOrder = 9; this.points.visible = false; scene.add(this.points);
    this.H = new Float32Array(M * M); this.C = new Float32Array(M * M); this.GX = new Float32Array(M * M); this.GZ = new Float32Array(M * M);
    this.s = { h: 0, c: 0, gx: 0, gz: 0 }; // field sample scratch (reused)
    this.rng = 1;
    this.mode = 'breeze';
    this.uniforms = weatherUniforms();
    this.sky = Object.fromEntries(Object.entries(WEATHER).map(([mode, preset]) => [mode, new THREE.Color(preset.sky)]));
    this.presentedMode = null;
    this.scene = scene;
    this.deck = new THREE.Group();
    this.deck.name = 'cloudDeck';
    this.deck.visible = false;
    const cloudGeo = buildCloudGeo();
    const cloudMat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: CLOUD_VERTEX, fragmentShader: CLOUD_FRAGMENT,
      transparent: true, depthWrite: false,
    });
    this.clouds = Array.from({ length: CLOUD_COUNT }, (_, idx) => {
      const mesh = new THREE.Mesh(cloudGeo, cloudMat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 8; // Above ground survey overlays, below the near mist and rain.
      mesh.rotation.y = (idx * 1.618) % (Math.PI * 2);
      this.deck.add(mesh);
      return { mesh, x: 0, z: 0, y: 0, width: 0 };
    });
    const image = new Uint8Array(MAP_SIZE * MAP_SIZE * 4);
    const map = new THREE.DataTexture(image, MAP_SIZE, MAP_SIZE);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.minFilter = map.magFilter = THREE.LinearFilter;
    this.uniforms.uWeatherMap.value = map;
    this.rainTravel = new THREE.Vector2();
    this.rain = makeRain({ ...this.uniforms, uRainTravel: { value: this.rainTravel } }, () => this.rand());
    this.fogBanks = makeFogBanks(this.uniforms);
    this.windOverride = null; // optional { heading, speed } override for live interactive testing
    this.debugOn = false;
    this.debugGroup = new THREE.Group();
    this.debugGroup.name = 'weatherDebug';
    this.debugGroup.visible = false;
    scene.add(this.deck, this.rain, this.fogBanks, this.debugGroup);
  }
  windState() {
    const p = WEATHER[this.mode];
    return {
      heading: this.windOverride?.heading ?? p.heading,
      speed: this.windOverride?.speed ?? p.speed,
      eddy: p.eddy,
    };
  }
  setWind(headingRad, speed) {
    this.windOverride = headingRad == null && speed == null ? null : {
      heading: headingRad ?? this.windState().heading,
      speed: speed ?? this.windState().speed,
    };
    if (this.debugOn) this.rebuildDebug();
    return this.windState();
  }
  rand() { let t = (this.rng = (this.rng + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  // T: { n, step, height, wet } raster of the island sheet; outside the sheet the ground is sampled through groundAt (once)
  setTerrain(T, seed, groundAt) {
    this.T = T; this.seed = seed; this.rng = (seed * 2654435761) >>> 0 ^ 0x77d1;
    const coast = [], alpine = [], land = [];
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const k = j * M + i, x = LO + i * CELL, z = LO + j * CELL; const c = islandSignedDist(seed, x, z); this.C[k] = c;
      this.H[k] = Math.max(WATER_Y, groundAt(x, z)); if (Math.abs(c) < WIND.coastBand) coast.push(k); if (c > 0 && this.H[k] > WIND.alpineY) alpine.push(k); if (c > 0) land.push(k); }
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const k = j * M + i; const a = i > 0 ? k - 1 : k, b = i < M - 1 ? k + 1 : k, c = j > 0 ? k - M : k, d = j < M - 1 ? k + M : k;
      this.GX[k] = (this.H[b] - this.H[a]) / ((b - a) * CELL || 1); this.GZ[k] = (this.H[d] - this.H[c]) / (((d - c) / M) * CELL || 1); }
    this.spawn = [Int32Array.from(coast), Int32Array.from(alpine.length ? alpine : land), Int32Array.from(land.length ? land : coast)];
    this.counts = KIND.map(k => Math.round(k[0] * this.n)); this.counts[2] = this.n - this.counts[0] - this.counts[1];
    let i = 0; for (let k = 0; k < 3; k++) for (let c = 0; c < this.counts[k]; c++, i++) { this.kind[i] = k; this.respawn(i); this.age[i] = this.rand() * this.life[i]; }
    this.ready = this.spawn[0].length > 0; this.active = this.ready ? this.n : 0; this.points.geometry.setDrawRange(0, this.active); this.write();
    this.seedClouds();
  }
  seedClouds() {
    const cell = CLOUD_SPAN / 5;
    const map = this.uniforms.uWeatherMap.value;
    const data = map.image.data;
    data.fill(0);
    this.uniforms.uCloudTravel.value.set(0, 0);
    this.rainTravel.set(0, 0);
    this.uniforms.uWindDir.value.set(Math.cos(WIND.heading), Math.sin(WIND.heading));
    for (let i = 0; i < CLOUD_COUNT; i++) {
      const cloud = this.clouds[i];
      cloud.x = CLOUD_LO + (i % 5 + 0.24 + this.rand() * 0.52) * cell;
      cloud.z = CLOUD_LO + (Math.floor(i / 5) + 0.24 + this.rand() * 0.52) * cell;
      cloud.y = (this.rand() - 0.5) * 140;
      cloud.width = 220 + this.rand() * 210;
      this.paintShadow(data, cloud);
    }
    for (let j = 0; j < MAP_SIZE; j++) for (let i = 0; i < MAP_SIZE; i++) {
      const x = CLOUD_LO + (i + 0.5) * CLOUD_SPAN / MAP_SIZE;
      const z = CLOUD_LO + (j + 0.5) * CLOUD_SPAN / MAP_SIZE;
      this.sample(x, z);
      const T = this.T;
      const inSheet = x >= 0 && z >= 0 && x <= WORLD && z <= WORLD;
      const wet = inSheet ? T.wet[Math.round(z / T.step) * T.n + Math.round(x / T.step)] : Infinity;
      const coast = Math.exp(-Math.abs(this.s.c + 15) / 250);
      const valley = Math.exp(-Math.max(wet, 0) / 250) * clamp(this.s.c / 110, 0, 1);
      data[(j * MAP_SIZE + i) * 4 + 3] = 255 * Math.max(coast, valley, 0.16 * clamp(this.s.c / 130, 0, 1));
    }
    map.needsUpdate = true;
    this.moveClouds();
  }
  paintShadow(data, cloud) {
    const pixel = CLOUD_SPAN / MAP_SIZE;
    const cx = (cloud.x - CLOUD_LO) / pixel - 0.5;
    const cz = (cloud.z - CLOUD_LO) / pixel - 0.5;
    const radius = cloud.width / pixel;
    const reach = Math.ceil(radius * 1.75);
    for (let j = Math.floor(cz) - reach; j <= Math.ceil(cz) + reach; j++) {
      for (let i = Math.floor(cx) - reach; i <= Math.ceil(cx) + reach; i++) {
        const x = (i - cx) / radius, z = (j - cz) / radius;
        const ripple = 0.075 * Math.sin(6 * x + cloud.y) * Math.cos(7 * z);
        const d = Math.hypot(x * 0.94 + 0.20 * z, z * 1.33) + ripple;
        const soft = clamp((1.14 - d) / 0.92, 0, 1);
        const dense = clamp((1.56 - d) / 1.27, 0, 1);
        const k = (((j + MAP_SIZE) % MAP_SIZE) * MAP_SIZE + (i + MAP_SIZE) % MAP_SIZE) * 4;
        if (dense * 255 > data[k + 1]) data[k + 2] = 255 * (0.5 + cloud.y / 140);
        data[k] = Math.max(data[k], 255 * soft * soft * (3 - 2 * soft));
        data[k + 1] = Math.max(data[k + 1], 255 * dense);
      }
    }
  }
  setMode(mode) {
    if (Object.hasOwn(WEATHER, mode)) this.mode = mode;
    this.moveClouds();
    if (this.debugOn) this.rebuildDebug();
    return this.mode;
  }
  setDebug(on) {
    this.debugOn = !!on;
    this.debugGroup.visible = this.debugOn;
    if (this.debugOn) this.rebuildDebug();
    return this.debugOn;
  }
  rebuildDebug() {
    for (const ch of [...this.debugGroup.children]) { ch.geometry?.dispose(); ch.material?.dispose(); this.debugGroup.remove(ch); }
    if (!this.ready || !this.debugOn) return;
    const preset = WEATHER[this.mode];
    const pos = [], col = [], phase = [];
    const pushLine = (ax, ay, az, bx, by, bz, c0, c1 = c0, p0 = 0, p1 = 0) => {
      pos.push(ax, ay, az, bx, by, bz);
      col.push(c0[0], c0[1], c0[2], c1[0], c1[1], c1[2]);
      phase.push(p0, p1);
    };
    const flowAt = (x, z, ux0, uz0, eddy) => {
      this.sample(x, z); const s = this.s;
      let ux = ux0, uz = uz0;
      const gl = Math.hypot(s.gx, s.gz);
      if (gl > 1e-4) {
        const nx = s.gx / gl, nz = s.gz / gl, up = ux * nx + uz * nz, steep = clamp((gl - 0.12) / 0.55, 0, 1);
        if (up > 0) { const r = WIND.deflect * steep * up; ux -= nx * r; uz -= nz * r; }
      }
      const a = 0.0061, bz = 0.0047, t = this.time;
      ux += -eddy * Math.sin(a * x + 0.31 * t) * Math.sin(bz * z - 0.23 * t);
      uz += -eddy * Math.cos(a * x + 0.31 * t) * Math.cos(bz * z - 0.23 * t);
      return { ux, uz, gy: this.ground(x, z), gx: s.gx, gz: s.gz };
    };
    // 1. Live Flowing Curved Wind Streamlines (advected 4 steps along deflected + curl-eddy wind field)
    const W = this.windState();
    const ux0 = Math.cos(W.heading) * W.speed, uz0 = Math.sin(W.heading) * W.speed;
    const step = WORLD / 16;
    const cBase = this.mode === 'rain' ? [0.22, 0.55, 0.95] : this.mode === 'fog' ? [0.65, 0.80, 0.88] : this.mode === 'clear' ? [0.95, 0.72, 0.22] : [0.16, 0.76, 0.68];
    const cTip = [1.0, 1.0, 1.0];
    for (let j = 1; j < 16; j++) for (let i = 1; i < 16; i++) {
      let cx = i * step, cz = j * step;
      let f0 = flowAt(cx, cz, ux0, uz0, W.eddy);
      let cy = f0.gy + 26;
      const segs = 4, dtStep = 3.2;
      for (let s = 0; s < segs; s++) {
        const f = s === 0 ? f0 : flowAt(cx, cz, ux0, uz0, W.eddy);
        const spd = Math.hypot(f.ux, f.uz) || 1;
        const nx = cx + (f.ux / spd) * (14 + spd * dtStep), nz = cz + (f.uz / spd) * (14 + spd * dtStep);
        const ny = this.ground(nx, nz) + 26;
        pushLine(cx, cy, cz, nx, ny, nz, cBase, cTip, s / segs, (s + 1) / segs);
        if (s === segs - 1) {
          const px = (-f.uz / spd) * 14, pz = (f.ux / spd) * 14;
          const ax = (f.ux / spd) * 18, az = (f.uz / spd) * 18;
          pushLine(nx, ny, nz, nx - ax + px, ny, nz - az + pz, cTip, cTip, 1, 1);
          pushLine(nx, ny, nz, nx - ax - px, ny, nz - az - pz, cTip, cTip, 1, 1);
        }
        cx = nx; cz = nz; cy = ny;
      }
    }
    // 2. Per-Weather Procedural Layer
    if (this.mode === 'clear') {
      // Sun-angle ray lattice showing direct solar incidence
      for (let k = 0; k < 12; k++) {
        const x = 600 + (k % 4) * 1100, z = 600 + Math.floor(k / 4) * 1400;
        const gy = this.ground(x, z);
        pushLine(x, gy + 5, z, x + 280, gy + 480, z + 210, [1.0, 0.85, 0.35], [1.0, 0.97, 0.78]);
      }
    } else if (this.mode === 'breeze') {
      // Cloud deck altitude grid + coastal sea-spray & alpine emitter markers
      const yDeck = preset.deck;
      for (let k = 0; k <= 6; k++) {
        const p = (k / 6) * WORLD;
        pushLine(0, yDeck, p, WORLD, yDeck, p, [0.55, 0.85, 1.0]);
        pushLine(p, yDeck, 0, p, yDeck, WORLD, [0.55, 0.85, 1.0]);
      }
      for (let j = 0; j < M; j += 4) for (let i = 0; i < M; i += 4) {
        const k = j * M + i, x = LO + i * CELL, z = LO + j * CELL;
        if (x < 0 || z < 0 || x > WORLD || z > WORLD) continue;
        if (Math.abs(this.C[k]) < WIND.coastBand) pushLine(x, this.H[k] + 4, z, x, this.H[k] + 34, z, [0.35, 0.95, 0.88]);
        else if (this.C[k] > 0 && this.H[k] > WIND.alpineY) pushLine(x, this.H[k] + 4, z, x, this.H[k] + 55, z, [1.0, 0.92, 0.55]);
      }
    } else if (this.mode === 'fog') {
      // Low inversion ceiling grid at 275 m + valley/coast mist basin columns
      const yInv = preset.deck;
      for (let k = 0; k <= 8; k++) {
        const p = (k / 8) * WORLD;
        pushLine(0, yInv, p, WORLD, yInv, p, [0.82, 0.88, 0.92]);
        pushLine(p, yInv, 0, p, yInv, WORLD, [0.82, 0.88, 0.92]);
      }
      for (let j = 0; j < M; j += 3) for (let i = 0; i < M; i += 3) {
        const k = j * M + i, x = LO + i * CELL, z = LO + j * CELL;
        if (x < 0 || z < 0 || x > WORLD || z > WORLD) continue;
        if (this.C[k] > -120 && this.H[k] < 24) pushLine(x, this.H[k] + 2, z, x, this.H[k] + 62, z, [0.78, 0.86, 0.92], [0.95, 0.97, 0.99]);
      }
    } else if (this.mode === 'rain') {
      // Cloud shadow projection rays + precipitation drop shafts from each 3D cloud
      for (const cl of this.clouds) {
        const cx = cl.mesh.position.x, cy = cl.mesh.position.y, cz = cl.mesh.position.z;
        if (cx < -300 || cz < -300 || cx > WORLD + 300 || cz > WORLD + 300) continue;
        const r = cl.width * 0.5;
        for (const [dx, dz] of [[-r, 0], [r, 0], [0, -r], [0, r]]) {
          pushLine(cx + dx, cy - 20, cz + dz, cx + dx + 85, 8, cz + dz + 65, [0.35, 0.72, 1.0], [0.18, 0.42, 0.78]);
        }
        pushLine(cx - r, cy, cz, cx + r, cy, cz, [0.65, 0.88, 1.0]);
        pushLine(cx, cy, cz - r, cx, cy, cz + r, [0.65, 0.88, 1.0]);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
    const flowMat = new THREE.ShaderMaterial({
      uniforms: { uWeatherTime: this.uniforms.uWeatherTime, uFlowRate: { value: 0.28 + W.speed * 0.06 } },
      transparent: true, depthWrite: false,
      vertexShader: `attribute vec3 color; attribute float aPhase; varying vec3 vC; varying float vP;
        void main(){ vC = color; vP = aPhase; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uWeatherTime, uFlowRate; varying vec3 vC; varying float vP;
        void main(){
          float pulse = fract(vP - uWeatherTime * uFlowRate);
          float head = smoothstep(0.15, 0.95, pulse);
          vec3 c = mix(vC * 0.65, vec3(1.0), head * 0.75);
          gl_FragColor = vec4(c, 0.42 + 0.55 * head);
        }`,
    });
    const lines = new THREE.LineSegments(g, flowMat);
    lines.frustumCulled = false; lines.renderOrder = 10;
    this.debugGroup.add(lines);
  }
  moveClouds() {
    const preset = WEATHER[this.mode];
    const travel = this.uniforms.uCloudTravel.value;
    const activeClouds = Math.round(CLOUD_COUNT * preset.clouds);
    for (let i = 0; i < this.clouds.length; i++) {
      const cloud = this.clouds[i];
      cloud.mesh.visible = i < activeClouds;
      const x = CLOUD_LO + (cloud.x - CLOUD_LO + travel.x + CLOUD_SPAN) % CLOUD_SPAN;
      const z = CLOUD_LO + (cloud.z - CLOUD_LO + travel.y + CLOUD_SPAN) % CLOUD_SPAN;
      cloud.mesh.position.set(x, preset.deck + cloud.y, z);
      const w = cloud.width * preset.cloudScale;
      cloud.mesh.scale.set(w, w * (0.42 + 0.10 * preset.storm), w * 0.88);
    }
  }
  present(visible, pixelScale) {
    this.mat.uniforms.uScale.value = pixelScale;
    const mode = this.on && visible && this.ready ? this.mode : 'clear';
    if (mode === this.presentedMode) return;
    this.presentedMode = mode;
    const preset = WEATHER[mode];
    const u = this.uniforms;
    u.uCloudCover.value = preset.cover;
    u.uDeckHeight.value = preset.deck;
    u.uWeatherHaze.value.set(preset.haze[0], preset.haze[1], preset.haze[2]);
    u.uWeatherMist.value = preset.mist;
    u.uWeatherStorm.value = preset.storm;
    this.scene.background = this.sky[mode];
    this.deck.visible = preset.clouds > 0;
    this.fogBanks.visible = preset.fogBanks > 0;
    this.rain.visible = preset === WEATHER.rain;
    this.points.visible = preset.mist > 0;
    this.mat.uniforms.uOpacity.value = preset === WEATHER.fog ? 1.1 : 0.33;
  }
  respawn(i) {
    const K = KIND[this.kind[i]], list = this.spawn[this.kind[i]]; const k = list[Math.floor(this.rand() * list.length)] ?? 0;
    const x = LO + (k % M) * CELL + (this.rand() - 0.5) * CELL, z = LO + Math.floor(k / M) * CELL + (this.rand() - 0.5) * CELL;
    this.sample(x, z); this.p[i * 3] = x; this.p[i * 3 + 2] = z; this.p[i * 3 + 1] = this.ground(x, z) + K[3] + this.rand() * (K[4] - K[3]);
    this.age[i] = 0; this.life[i] = K[5] + this.rand() * (K[6] - K[5]);
  }
  // bilinear field sample (height, coast distance, gradient) into this.s; no allocation
  sample(x, z) {
    const fx = clamp((x - LO) / CELL, 0, G - 0.001), fz = clamp((z - LO) / CELL, 0, G - 0.001); const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * M + i;
    const w0 = (1 - u) * (1 - v), w1 = u * (1 - v), w2 = (1 - u) * v, w3 = u * v; const s = this.s;
    s.h = this.H[k] * w0 + this.H[k + 1] * w1 + this.H[k + M] * w2 + this.H[k + M + 1] * w3; s.c = this.C[k] * w0 + this.C[k + 1] * w1 + this.C[k + M] * w2 + this.C[k + M + 1] * w3;
    s.gx = this.GX[k] * w0 + this.GX[k + 1] * w1 + this.GX[k + M] * w2 + this.GX[k + M + 1] * w3; s.gz = this.GZ[k] * w0 + this.GZ[k + 1] * w1 + this.GZ[k + M] * w2 + this.GZ[k + M + 1] * w3;
  }
  // rendered ground under (x, z): exact 6 m raster on the sheet (island coast blended to sea as MAT.terrain does), coarse grid beyond; call after sample()
  ground(x, z) {
    const T = this.T; if (!(x >= 0 && z >= 0 && x <= WORLD && z <= WORLD)) return this.s.h;
    const s = T.step, n = T.n; const fx = clamp(x / s, 0, n - 1.001), fz = clamp(z / s, 0, n - 1.001); const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i;
    const h = (shoreY(T.wet[k], T.height[k]) * (1 - u) + shoreY(T.wet[k + 1], T.height[k + 1]) * u) * (1 - v) + (shoreY(T.wet[k + n], T.height[k + n]) * (1 - u) + shoreY(T.wet[k + n + 1], T.height[k + n + 1]) * u) * v;
    const t = clamp((this.s.c + 4) / 8, 0, 1), sh = t * t * (3 - 2 * t); return Math.max(WATER_Y, WATER_Y * (1 - sh) + h * sh);
  }
  step(dt) {
    if (!this.ready || dt <= 0) return; this.time += dt; const t = this.time, W = WIND, ws = this.windState();
    const th = ws.heading + 0.18 * Math.sin(t * 0.045), ux0 = Math.cos(th) * ws.speed, uz0 = Math.sin(th) * ws.speed;
    const u = this.uniforms, travel = u.uCloudTravel.value;
    u.uWeatherTime.value = t;
    u.uWindDir.value.set(ux0 / (ws.speed || 1), uz0 / (ws.speed || 1));
    travel.x = (travel.x + ux0 * DRIFT * dt) % CLOUD_SPAN;
    travel.y = (travel.y + uz0 * DRIFT * dt) % CLOUD_SPAN;
    this.rainTravel.x = (this.rainTravel.x + ux0 * 3.9 * dt) % RAIN_SPAN;
    this.rainTravel.y = (this.rainTravel.y + uz0 * 3.9 * dt) % RAIN_SPAN;
    this.moveClouds();
    if (!this.on || this.mode === 'clear') return;
    for (let i = 0; i < this.n; i++) {
      this.age[i] += dt; const b = i * 3; let x = this.p[b], y = this.p[b + 1], z = this.p[b + 2];
      if (this.age[i] >= this.life[i] || x < LO || x > HI || z < LO || z > HI) { this.respawn(i); continue; }
      this.sample(x, z); const s = this.s; const gy = this.ground(x, z); const hag = y - gy; const K = KIND[this.kind[i]];
      const prof = 0.55 + 0.45 * clamp(hag / 60, 0, 1); let ux = ux0 * prof, uz = uz0 * prof; // log-like wind profile near the ground
      const gl = Math.hypot(s.gx, s.gz);
      if (gl > 1e-4) { const nx = s.gx / gl, nz = s.gz / gl; const up = ux * nx + uz * nz; const steep = clamp((gl - 0.12) / 0.55, 0, 1); // tan 7..33 deg
        if (up > 0) { const r = W.deflect * steep * up; ux -= nx * r; uz -= nz * r; } }
      // curl eddy from psi = A sin(a x + t) cos(b z - t): u = d psi / dz, w = -d psi / dx (divergence-free)
      const a = 0.0061, bz = 0.0047, A = ws.eddy; const sx = Math.sin(a * x + 0.31 * t), cx = Math.cos(a * x + 0.31 * t), sz = Math.sin(bz * z - 0.23 * t), cz = Math.cos(bz * z - 0.23 * t);
      ux += -A * sx * sz; uz += -A * cx * cz;
      let vy = W.ridgeLift * (ux * s.gx + uz * s.gz) * clamp(1 - hag / 140, 0.2, 1); // terrain-following lift, fading aloft
      vy += (0.5 * (K[3] + K[4]) - hag) * 0.06; // relax toward the sprite's height band
      x += ux * dt; z += uz * dt; y += vy * dt; this.sample(x, z); const g2 = this.ground(x, z); if (y < g2 + K[3] * 0.5) y = g2 + K[3] * 0.5;
      this.p[b] = x; this.p[b + 1] = y; this.p[b + 2] = z;
    }
    this.write();
  }
  write() { // life fraction, kind and domain fade (mist thins away from the coast band, wisps below the alpine line)
    for (let i = 0; i < this.n; i++) { const b = i * 3, k = this.kind[i]; this.sample(this.p[b], this.p[b + 2]); const s = this.s;
      const fade = k === 0 ? 1 - clamp((Math.abs(s.c) - WIND.coastBand) / 120, 0, 1) : k === 1 ? clamp((s.h - (WIND.alpineY - 20)) / 20, 0, 1) : clamp((s.c + 40) / 80, 0, 1);
      this.info[b] = this.age[i] / this.life[i]; this.info[b + 1] = k; this.info[b + 2] = fade; }
    this.posAttr.needsUpdate = true; this.infoAttr.needsUpdate = true;
  }
  stats() { return { on: this.on, mode: this.mode, clouds: this.deck.visible ? CLOUD_COUNT : 0, raining: this.rain.visible, particles: this.points.visible ? this.active : 0, kinds: this.counts ? { mist: this.counts[0], alpine: this.counts[1], breeze: this.counts[2] } : null, simTime: +this.time.toFixed(2), params: { ...WIND } }; }
}
