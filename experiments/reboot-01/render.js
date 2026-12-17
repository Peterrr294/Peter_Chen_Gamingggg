// REBOOT-01 renderer. One Three.js scene for World, City and Explore views; every view draws the same committed buffers
// (nothing is regenerated when the camera changes). Construction stages are played on the GPU from per-vertex birth times,
// so many local developments can settle at once without CPU work per frame and without restarting earlier animations.
import * as THREE from 'three';
import { WORLD, shoreY, WATER_Y, islandSignedDist, islandHarbors, islandInfrastructure, terrainSample } from './core/terrain.js';
import { INFLUENCE } from './core/plan.js';
import { clipToRaster, renderedY } from './core/surface.js';
import { WeatherSystem, weatherUniforms, WEATHER_SURFACE } from './wind.js';

const DEG = Math.PI / 180; const clamp = (v, a, b) => Math.max(a, Math.min(b, v)); const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const smoothstep4 = c => { const t = clamp((c + 4) / 8, 0, 1); return t * t * (3 - 2 * t); }; // MAT.terrain's island shore blend across aCoast -4..4 m
const wrap = a => { a %= 2 * Math.PI; return a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a; };
// Figure-ground: warm survey vellum (#ece9e0) for the unexplored sheet against a muted drafting-slate table / sky (#b2bac3).
export const SLATE = [236 / 255, 233 / 255, 224 / 255]; const SKY = new THREE.Color('#9fb3c1');
const SUN = new THREE.Vector3(-0.58, 0.68, 0.45).normalize();
const CANAL_COLOR = [0.53, 0.68, 0.77]; // roadMesh's canal ribbon palette
const CANAL_SIDES = [1, 1, -1, -1, 1, -1]; // across the two ribbon triangles in roadMesh order
const LIGHT = `#include <common>
#include <packing>
#include <shadowmap_pars_fragment>
uniform bool receiveShadow;
#include <shadowmask_pars_fragment>
vec3 shade(vec3 c, vec3 n){
  return c * mix(vec3(0.68, 0.77, 0.89), vec3(1.06, 0.99, 0.90), smoothstep(-0.12, 0.68, dot(normalize(n), vec3(${SUN.toArray().join(', ')}))) * getShadowMask());
}
vec3 shadeWeather(vec3 c, vec3 n, float storm, float mist){
  float sunAtten = clamp(1.0 - smoothstep(0.0, 0.85, storm) * 0.92 - mist * 0.38, 0.0, 1.0);
  float sm = mix(1.0, getShadowMask(), sunAtten);
  float sun = smoothstep(-0.12, 0.68, dot(normalize(n), vec3(${SUN.toArray().join(', ')}))) * sm * sunAtten;
  vec3 amb = mix(vec3(0.46, 0.54, 0.66), vec3(0.68, 0.77, 0.89), sunAtten);
  return c * mix(amb, vec3(1.06, 0.99, 0.90), sun);
}
float fogK(float d){ return smoothstep(7000.0, 18000.0, d); }`;
const WATER = `uniform float uWaterTime;
float shimmer(vec2 p){
  float phase = dot(p, vec2(0.18, 0.61)) + 1.7 * sin(dot(p, vec2(0.09, -0.14))) - uWaterTime * 0.95;
  return (smoothstep(0.35, 0.96, sin(phase)) - 0.18) * (1.0 - smoothstep(0.4, 2.0, fwidth(phase)));
}`;
// ZFIGHT-01 growth: everything above GROW_BASE (0.4 m, over the 0.18 m plate and 0.21-0.33 m park layers) rises from 5%
// of its height to 100%, so roofs, parapets, cornices and rooftop pieces never collapse onto ONE plane (the old k = 0 frame
// flattened every face of a building to aY0 + 0.35 and they z-fought for 0.3 s). Below GROW_BASE the geometry is exact, so
// walls stand on (and slightly into) the plate instead of floating 0.17 m above it.
const BUILDING_POSITION = `attribute float aY0; attribute float aBirth; uniform float uTime;
vec3 buildingPosition(float t, float k) {
  vec3 p = position; float h = position.y - aY0;
  p.y = aY0 + min(h, 0.4) + max(h - 0.4, 0.0) * (0.05 + 0.95 * k);
  return t < 0.0 ? vec3(p.x, aY0 - 90.0, p.z) : p;
}`;
const SKYV = `vec3(${SKY.r.toFixed(3)}, ${SKY.g.toFixed(3)}, ${SKY.b.toFixed(3)})`;
const WEATHER_LIGHT = `${WEATHER_SURFACE}
  vec3 atmosphere(vec3 c, vec3 p, float d){
    return weatherSurface(c, p, d, ${SKYV}, vec2(${SUN.x / SUN.y}, ${SUN.z / SUN.y}), fogK(d));
  }`;
// PWB Shader & Visual Debug Lab (Class 02 / 03 / 05 / 11). One float uniform per material switches the colour model in
// place (no geometry rebuild, nothing read from or written to the World, so World hashes and replay cannot change):
// 0 Painterly (default: every viz branch is skipped), 1 Slope & Cliffs, 2 Hypsometric, 3 Normals, 4 DNA Blend.
// Wireframe is the material's own `wireframe` flag over the painterly colours.
export const VIZ_MODES = Object.freeze({ painterly: 0, slope: 1, hypsometric: 2, normals: 3, dna: 4, wireframe: 0 });
export const DNA_MAX = 12;
const VIZ = `uniform float uVizMode; uniform int uDnaN; uniform vec3 uDnaP[${DNA_MAX}]; uniform vec3 uDnaC[${DNA_MAX}];
// core/plan.js influenceAt kernel: absolute a = 1 - smoothstep(r0, r1, d) per origin; colour = share-weighted card colours, w = A
vec4 dnaBlend(vec2 p){ vec3 acc = vec3(0.0); float A = 0.0;
  for (int i = 0; i < ${DNA_MAX}; i++) { if (i >= uDnaN) break; float a = 1.0 - smoothstep(${INFLUENCE.r0.toFixed(1)}, ${INFLUENCE.r1.toFixed(1)}, distance(p, uDnaP[i].xz)); acc += a * uDnaC[i]; A += a; }
  return vec4(A > 1e-4 ? acc / A : vec3(0.0), A); }
vec3 vizNormal(vec3 n){ return normalize(n) * 0.5 + 0.5; }
float vizGray(vec3 c){ return dot(c, vec3(0.30, 0.59, 0.11)); }`;
// Agent Vision palette (legend in main.js uses the same hex values). FSM index order = agents.js STATE.
export const VISION_HEX = Object.freeze({ fsm: ['#2747b8', '#2f9a3c', '#8a4fc9', '#1d9ad6'], yield: { clear: '#0f8f7f', follow: '#e09a12', junction: '#e0482a', bridge: '#c0277a' } });
const rgb = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const VISION_FSM = VISION_HEX.fsm.map(rgb); const VISION_YIELD = Object.fromEntries(Object.entries(VISION_HEX.yield).map(([k, h]) => [k, rgb(h)]));
const VISION_HALF = [35 * Math.PI / 180, 22 * Math.PI / 180, 26 * Math.PI / 180]; // wedge half-angle per mode (pedestrian, vehicle, boat)
const vizUniforms = () =>({ uVizMode: { value: 0 }, uDnaN: { value: 0 }, uDnaP: { value: Array.from({ length: DNA_MAX }, () => new THREE.Vector3()) }, uDnaC: { value: Array.from({ length: DNA_MAX }, () => new THREE.Vector3()) } });
// Terrain colour models. Slope (deg) comes from the interpolated heightfield normal; bands follow the planning rules:
// < 12 flat valley (green), 12-28 terraced foothill (amber), > 28 unbuildable cliff (crimson), > 33 hatched (Class 06
// scatter gate). Hypsometric tints span sea level to 240 m,
// with crisp 4 m and 20 m (index) contours that fade out before they would moire.
const VIZ_TERRAIN = `float vizEdge(float x, float e){ float f = max(fwidth(x), 1e-4); return smoothstep(e - f, e + f, x); }
float vizContour(float v, float s, float wPx){ float u = v / s; float fw = max(fwidth(u), 1e-5); float g = abs(fract(u - 0.5) - 0.5) / (fw * wPx); return (1.0 - min(g, 1.0)) * (1.0 - smoothstep(0.2, 0.45, fw)); }
vec3 vizTerrain(vec3 painterly, vec3 n, float y, float w, vec2 p){
  vec3 nn = normalize(n); float land = smoothstep(-0.6, 0.6, w); vec3 o = painterly;
  if (uVizMode < 1.5) {
    float deg = degrees(acos(clamp(nn.y, 0.0, 1.0)));
    vec3 c = mix(vec3(0.40, 0.66, 0.38), vec3(0.58, 0.75, 0.40), clamp(deg / 12.0, 0.0, 1.0));
    c = mix(c, vec3(0.95, 0.70, 0.25), vizEdge(deg, 12.0)); c = mix(c, vec3(0.80, 0.17, 0.16), vizEdge(deg, 28.0));
    float hx = (p.x + p.y) / 9.0; float hf = fwidth(hx); float hl = 1.0 - smoothstep(0.17 - hf, 0.17 + hf, abs(fract(hx) - 0.5)); hl = mix(hl, 0.34, smoothstep(0.3, 0.8, hf));
    c = mix(c, vec3(0.36, 0.04, 0.08), 0.8 * hl * vizEdge(deg, 33.0));
    c = mix(c, vec3(0.30, 0.27, 0.24), 0.35 * vizContour(y, 20.0, 1.0) * step(0.5, y));
    o = mix(vec3(0.72, 0.79, 0.84), shade(c, nn), land);
  } else if (uVizMode < 2.5) {
    float h = clamp(y, 0.0, 240.0);
    vec3 c = mix(vec3(0.43, 0.67, 0.44), vec3(0.74, 0.81, 0.52), smoothstep(0.0, 20.0, h));
    c = mix(c, vec3(0.89, 0.78, 0.47), smoothstep(20.0, 75.0, h));
    c = mix(c, vec3(0.78, 0.56, 0.38), smoothstep(75.0, 125.0, h));
    c = mix(c, vec3(0.82, 0.86, 0.91), smoothstep(125.0, 180.0, h));
    c = mix(c, vec3(1.0, 0.99, 0.98), smoothstep(180.0, 240.0, h));
    c *= 0.80 + 0.26 * clamp(dot(nn, vec3(${SUN.toArray().join(', ')})), 0.0, 1.0); // light relief only, so the band hue stays readable
    c = mix(c, vec3(0.22, 0.20, 0.18), max(0.30 * vizContour(y, 4.0, 1.0), 0.70 * vizContour(y, 20.0, 1.5)) * step(0.4, y));
    vec3 sea = mix(vec3(0.62, 0.80, 0.88), vec3(0.24, 0.42, 0.62), smoothstep(-2.0, -420.0, w));
    o = mix(sea, c, land);
  } else if (uVizMode < 3.5) o = vizNormal(nn);
  else { vec4 d = dnaBlend(p); vec3 base = mix(vec3(vizGray(painterly)), painterly, 0.3);
    o = mix(base, shade(d.rgb, nn), 0.85 * smoothstep(0.0, 0.25, d.w) * land); }
  return o; }`;

// Full-viewport lat / lon graticule (Scene3D island mode, terrain + skirt + open sea): anti-aliased 1 px ink lines every 256 m
// (one arc-minute cell; 0.16 over sea, 0.22 over the island) and a firmer major line every 3 cells = 768 m (0.30). Lines
// fade out where a cell shrinks below ~4 px so distant sea never moires. Origin at world (0, 0), so lines stay on GRID.
const GRATICULE = `float gridLine(vec2 p, float cell, float wPx){ vec2 u = p / cell; vec2 fw = max(fwidth(u), vec2(1e-6)); vec2 g = abs(fract(u - 0.5) - 0.5) / (fw * wPx);
    return (1.0 - min(min(g.x, g.y), 1.0)) * (1.0 - smoothstep(0.12, 0.25, max(fw.x, fw.y))); }
  vec3 graticule(vec3 c, vec2 p, float land){ float a = max(gridLine(p, 256.0, 1.0) * mix(0.16, 0.22, land), gridLine(p, 768.0, 1.4) * 0.30);
    return mix(c, vec3(0.133, 0.145, 0.169), a); }`;
function material(vs, fs, extra = {}) { return new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uGrid: { value: 0 } }, vertexShader: vs, fragmentShader: fs, side: THREE.DoubleSide, ...extra }); }
function shadowReceiver(vs, fs, options, normal = 'normal') {
  const vertex = `#include <common>
#include <shadowmap_pars_vertex>
` + vs.replace('gl_Position =', `
    vec3 transformedNormal = normalMatrix * ${normal};
    vec4 worldPosition = modelMatrix * vec4(p, 1.0);
    #include <shadowmap_vertex>
    gl_Position =`);
  return material(vertex, fs, { ...options, lights: true, uniforms: {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
    uTime: { value: 0 }, uGrid: { value: 0 }, uWaterTime: { value: 0 }, ...vizUniforms(), ...weatherUniforms(),
  } });
}

export function markCanalBanks(geometry, start = 0, count = geometry.attributes.color.count) {
  const { color } = geometry.attributes;
  let sides = geometry.getAttribute('aCanalAcross');
  if (!sides) {
    sides = new THREE.BufferAttribute(new Float32Array(color.count), 1);
    geometry.setAttribute('aCanalAcross', sides);
  }
  // The buffer mixes full six-vertex canal ribbons with land triangles and street furniture.
  for (let i = start; i < start + count; i += 3) {
    if (!CANAL_COLOR.every((c, j) => Math.abs(color.array[i * 3 + j] - c) < 0.001)) continue;
    sides.array.set(CANAL_SIDES, i);
    i += 3;
  }
  sides.addUpdateRange(start, count);
  sides.needsUpdate = true;
}

export function enableSunShadows(renderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
}

export function createSun(scene, resolution) {
  const sun = new THREE.DirectionalLight(0xffe6c5, 1.55);
  sun.castShadow = true;
  sun.shadow.mapSize.set(resolution, resolution);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  sun.shadow.autoUpdate = false;
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xc4d8ff, 0x8d9cba, 1.65));
  return sun;
}

// ZFIGHT-01: the shadow frustum follows the camera target in whole shadow-map texels (light-space x / y), so panning no
// longer re-samples every shadow edge at a sub-texel offset (the shimmer / flicker of shadow borders while moving).
const LIGHT_X = new THREE.Vector3(0, 1, 0).cross(SUN).normalize(), LIGHT_Y = SUN.clone().cross(LIGHT_X).normalize(); const _snap = new THREE.Vector3();
export function aimSun(sun, target, halfSpan) {
  const { shadow } = sun;
  const camera = shadow.camera;
  const texel = (2 * halfSpan) / shadow.mapSize.width; const ax = target.dot(LIGHT_X), ay = target.dot(LIGHT_Y);
  target = _snap.copy(target).addScaledVector(LIGHT_X, Math.round(ax / texel) * texel - ax).addScaledVector(LIGHT_Y, Math.round(ay / texel) * texel - ay);
  if (camera.right === halfSpan && sun.target.position.equals(target)) return;
  sun.target.position.copy(target);
  sun.position.copy(target).addScaledVector(SUN, halfSpan + 280);
  if (camera.right !== halfSpan) {
    camera.left = camera.bottom = -halfSpan;
    camera.right = camera.top = halfSpan;
    camera.near = 1;
    camera.far = 2 * halfSpan + 420;
    camera.updateProjectionMatrix();
  }
  shadow.needsUpdate = true;
}

export function shadowMesh(mesh, building = false) {
  mesh.receiveShadow = true;
  if (!building) return;
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = shader => {
    shader.uniforms.uTime = mesh.material.uniforms.uTime;
    shader.vertexShader = BUILDING_POSITION + '\nvarying float vBuildAge;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      vBuildAge = uTime - aBirth;
      vec3 transformed = buildingPosition(vBuildAge, smoothstep(0.0, 0.9, vBuildAge - 0.3));
    `);
    shader.fragmentShader = 'varying float vBuildAge;\n' + shader.fragmentShader.replace('void main() {', 'void main() { if (vBuildAge < 0.0) discard;');
  };
  mesh.castShadow = true;
  mesh.customDepthMaterial = depth;
}
export const MAT = { // P1: exported so the card chunk preview reuses the same staged shaders
  // Building walls: the mesh stores a facade rhythm code in the red channel (r + 2 * code). The fragment shader draws that
  // rhythm in wall space (u along the wall, vH above the base, vTop the distance below the eave) and fades each stripe to
  // its mean tone once it falls below a pixel, so City scale keeps the style's average tone and Explore scale shows detail.
  // G1 adaptive facade grid: walls carry wall-local (u, wallLen, wallH). For each wall the shader fits an INTEGER number of
  // floors between a ground plinth and a 0.45 m eave margin (floorH = usableH / round(usableH / target)) and an integer
  // number of bays inside the 0.2 m corner margins (bayW = (wallLen - 0.4) / round((wallLen - 0.4) / target)), so every
  // window sits whole inside one floor and one bay: none is cut by the roof / cornice or split across a building corner.
  // Non-wall faces (wallLen = 0) keep the old world-space rhythm.
  building: () => shadowReceiver(`${BUILDING_POSITION} attribute vec3 color; attribute vec3 aWall; varying vec3 vC; varying vec3 vN; varying float vK; varying float vD; varying float vH; varying float vS; varying float vU; varying vec2 vXZ; varying vec3 vW; varying float vZ; varying float vSurfaceY;
    void main(){ float t = uTime - aBirth; float k = smoothstep(0.0, 0.9, t - 0.3); vec3 p = buildingPosition(t, k); float h = position.y - aY0;
      vZ = floor(color.r / 16.0); float r = color.r - 16.0 * vZ; vS = floor(r / 2.0); vC = vec3(r - 2.0 * vS, color.g, color.b); vU = h > 0.01 ? 1.0 : 0.0; vXZ = position.xz; vW = aWall;
      vN = normal; vH = p.y - aY0; vSurfaceY = p.y; vK = clamp(t / 0.3, 0.0, 1.0) * (0.35 + 0.65 * smoothstep(0.0, 0.35, k)); vec4 mv = modelViewMatrix * vec4(p, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    `${LIGHT} ${WEATHER_LIGHT} ${VIZ} varying vec3 vC; varying vec3 vN; varying float vK; varying float vD; varying float vH; varying float vS; varying float vU; varying vec2 vXZ; varying vec3 vW; varying float vZ; varying float vSurfaceY;
    // coverage of a stripe of width w (fraction of one period) centred in each period, antialiased, mean value when sub-pixel
    float stripe(float x, float w){ float fw = fwidth(x); float d = abs(fract(x) - 0.5); float s = 1.0 - smoothstep(w * 0.5 - fw, w * 0.5 + fw, d); return mix(s, w, smoothstep(0.3, 0.8, fw)); }
    // target storey height of each rhythm code (m); grid() fits the integer floor count to the real wall
    float tFloor(float code){ return code < 0.5 ? 3.4 : code < 1.5 ? 3.6 : code < 2.5 ? 3.2 : code < 3.5 ? 3.1 : code < 4.5 ? 3.1 : 3.2; }
    // grid = (floor coordinate, bay coordinate, window mask): integer floors and bays fitted to this wall
    vec3 grid(float u, float y, float L, float H, float tF, float tB){
      if (L < 0.01) return vec3(y / tF, u / tB, 1.0); // non-wall face: legacy world-space rhythm
      float plinth = H > 4.5 ? 0.85 : 0.35; float uh = max(H - plinth - 0.45, 0.0);
      float fl = max(1.0, floor(uh / (tF * (vZ > 2.5 ? 1.3 : 1.0)) + 0.5)); float span = max(L - 0.4, 1e-3); float bays = max(1.0, floor(span / tB + 0.5)); // bays fill [0.2, L - 0.2]
      float m = step(plinth, y) * step(y, plinth + uh) * step(0.2, u) * step(u, L - 0.2) * step(1.2, L) * step(1.6, uh);
      return vec3((y - plinth) * fl / max(uh, 1e-3), (u - 0.2) * bays / span, m); }
    vec3 rhythm(vec3 c, float code, float u, float y, float top, float L, float H, float baseOpenings, out float winLit){
      float near = 1.0 - smoothstep(500.0, 1400.0, vD); vec3 o = c; winLit = 0.0; // one exit: HLSL flags early-exit chains
      if (L < 1.2 || H < 2.2) return o; // never draw windows or glow on narrow trim, bands, or rooftop parapets
      if (code < 0.5) { vec3 g = grid(u, y, L, H, 3.4, 3.0); float f = abs(fract(g.x) - 0.5) / fwidth(g.x); o = c * (1.0 - 0.07 * g.z * (1.0 - min(f, 1.0)) * (1.0 - smoothstep(250.0, 900.0, vD))); }
      else if (code < 1.5) { // glazed curtain wall: dark blue-grey glass bays, crisp light mullions and floor slabs
        vec3 gr = grid(u, y, L, H, 3.6, 1.6); float glass = gr.z * stripe(gr.y, 0.8) * stripe(gr.x, 0.72); vec3 g = vec3(0.30, 0.37, 0.46) + 0.10 * smoothstep(0.0, 120.0, y);
        float wSeed = fract(sin(dot(floor(gr.xy) + floor(vXZ * 0.17), vec2(12.9898, 78.233))) * 43758.5453);
        winLit = glass * baseOpenings * step(0.48, wSeed) * near;
        o = mix(c * 1.06, g, 0.72 * glass * near * baseOpenings + 0.25 * gr.z * (1.0 - near)); }
      else if (code < 2.5) { // European masonry: rusticated plinth, punched windows, string courses between floors, warm cornice
        vec3 g = grid(u, y, L, H, 3.2, 2.8); float win = g.z * stripe(g.y, 0.42) * stripe(g.x, 0.52); c *= y < (H > 4.5 ? 0.85 : 0.35) ? 0.86 : 1.0;
        float wSeed = fract(sin(dot(floor(g.xy) + floor(vXZ * 0.17), vec2(12.9898, 78.233))) * 43758.5453);
        winLit = win * baseOpenings * step(0.45, wSeed) * near;
        c = mix(c, vec3(0.20, 0.22, 0.26), 0.68 * win * near * baseOpenings);
        c = mix(c, c * 1.16 + vec3(0.05, 0.035, 0.0), g.z * stripe(g.x + 0.5, 0.07) * near * 0.8);
        o = mix(c, min(c * 1.22 + vec3(0.09, 0.06, 0.01), vec3(1.0)), (1.0 - smoothstep(0.7, 1.0, top)) * 0.9); }
      else if (code < 3.5) { // canal houses: narrow bays, tall windows with light frames, dark base, light coping
        vec3 g = grid(u, y, L, H, 3.1, 2.2); float frame = g.z * stripe(g.y, 0.6) * stripe(g.x, 0.7); float win = g.z * stripe(g.y, 0.42) * stripe(g.x, 0.56);
        float wSeed = fract(sin(dot(floor(g.xy) + floor(vXZ * 0.17), vec2(12.9898, 78.233))) * 43758.5453);
        winLit = win * baseOpenings * step(0.42, wSeed) * near;
        c = mix(c, vec3(0.93, 0.91, 0.86), 0.55 * (frame - win) * near * baseOpenings); c = mix(c, vec3(0.16, 0.18, 0.21), 0.72 * win * near * baseOpenings);
        c *= y < 1.2 ? 0.75 : 1.0; o = mix(c, vec3(0.92, 0.90, 0.85), (1.0 - smoothstep(0.35, 0.6, top)) * 0.7); }
      else if (code < 4.5) { // timber frame: dark posts at bay lines and rails at floor lines over warm plaster, dark street lattice
        vec3 g = grid(u, y, L, H, 3.1, 1.8); vec3 plaster = vec3(0.90, 0.86, 0.76); float post = g.z * stripe(g.y + 0.5, 0.13); float rail = g.z * stripe(g.x + 0.5, 0.09);
        float wSeed = fract(sin(dot(floor(g.xy) + floor(vXZ * 0.17), vec2(12.9898, 78.233))) * 43758.5453);
        winLit = g.z * (1.0 - max(post, rail)) * step(1.2, y) * step(0.55, wSeed) * near * 0.65;
        c = mix(c, plaster, 0.55 * (1.0 - post) * step(1.0, y) * near);
        c = mix(c, vec3(0.24, 0.17, 0.12), max(post, rail) * (0.75 * near + 0.2));
        o = mix(c, vec3(0.26, 0.19, 0.14) * (0.8 + 0.4 * stripe(u / 0.35, 0.5)), step(y, 2.2) * 0.6 * near); }
      else { // whitewash and render: thick walls, few small deep openings, a slightly grey plinth
      vec3 g = grid(u, y, L, H, 3.2, 3.0); float hole = g.z * stripe(g.y, 0.3) * stripe(g.x, 0.36) * (L < 0.01 ? step(1.0, y) : 1.0);
      float wSeed = fract(sin(dot(floor(g.xy) + floor(vXZ * 0.17), vec2(12.9898, 78.233))) * 43758.5453);
      winLit = hole * baseOpenings * step(0.45, wSeed) * near;
      c = mix(c, vec3(0.20, 0.26, 0.34), 0.75 * hole * near * baseOpenings); o = c * (y < 0.8 ? 0.84 : 1.0); }
      return o; }
    void main(){ vec3 c = vC; float winLit = 0.0; if (abs(vN.y) < 0.5) { float top = vH * (1.0 - vU) / max(vU, 1e-3); float L = vW.y; float u = vW.x;
        if (L < 0.01) { vec2 tg = normalize(vec2(-vN.z, vN.x)); u = dot(vXZ, tg); }
        float commercial = step(0.5, vZ) * (1.0 - step(1.5, vZ)); float civic = step(2.5, vZ);
        vec3 groundGrid = grid(u, vH, L, vW.z, tFloor(vS), mix(2.4, 3.6, civic));
        // The shopfront or arcade owns the ground floor, leaving one opening pattern there.
        float groundUse = step(0.01, L) * (commercial + civic) * (1.0 - step(1.0, groundGrid.x));
        c = rhythm(c, vS, u, vH, top, L, L < 0.01 ? vH + top : vW.z, 1.0 - groundUse, winLit);
        if (commercial > 0.5 && L >= 1.2 && vW.z >= 2.2) { // glazed shopfront
          float shop = groundGrid.z * groundUse * stripe(groundGrid.y, 0.86) * smoothstep(0.08, 0.2, groundGrid.x) * (1.0 - smoothstep(0.82, 0.9, groundGrid.x));
          winLit = max(winLit, shop * 0.9 * (1.0 - smoothstep(500.0, 1400.0, vD)));
          c = mix(c, vec3(0.22, 0.27, 0.32), 0.78 * shop * (1.0 - smoothstep(500.0, 1400.0, vD))); }
        if (civic > 0.5 && L >= 1.2 && vW.z >= 2.2) { // civic arcade
          float arc = groundGrid.z * groundUse * stripe(groundGrid.y, 0.62) * (1.0 - smoothstep(0.78, 0.86, groundGrid.x));
          winLit = max(winLit, arc * 0.55 * (1.0 - smoothstep(500.0, 1400.0, vD)));
          c = mix(c, vec3(0.24, 0.23, 0.22), 0.7 * arc * (1.0 - smoothstep(500.0, 1400.0, vD))); }
        float groundAO = mix(0.78, 1.0, smoothstep(0.0, 3.5, vH));
        float eaveAO = mix(0.92, 1.0, smoothstep(0.15, 0.85, vW.z - vH));
        c *= groundAO * mix(1.0, eaveAO, step(0.01, L)); }
      // Cities: Skylines light environment: exact window-aligned glow + warm streetlamp bounce on lower facades
      float cityGlow = smoothstep(0.18, 0.95, uWeatherStorm);
      vec3 glow = vec3(1.0, 0.81, 0.44) * winLit * cityGlow * 0.95 * vK;
      float streetBounce = cityGlow * (1.0 - smoothstep(0.0, 12.0, vH)) * (0.45 + 0.55 * max(0.0, sin(vXZ.x * 0.22) * cos(vXZ.y * 0.22))) * 0.22 * vK;
      c = mix(vec3(0.30, 0.33, 0.38), shadeWeather(c, vN, uWeatherStorm, uWeatherMist), vK) + glow + vec3(1.0, 0.78, 0.38) * streetBounce;
      if (uVizMode > 0.5) { vec3 g = vec3(0.86, 0.85, 0.82); vec4 d = dnaBlend(vXZ); // PWB viz: neutral massing under Slope / Hypsometric
        vec3 v = uVizMode > 3.5 ? shade(mix(g, d.rgb, 0.85 * smoothstep(0.0, 0.2, d.w)), vN) : uVizMode > 2.5 ? vizNormal(vN) : shade(g, vN);
        c = mix(vec3(0.30, 0.33, 0.38), v, vK); }
      gl_FragColor = vec4(atmosphere(c, vec3(vXZ.x, vSurfaceY, vXZ.y), vD), 1.0); }`),
  plate: () => shadowReceiver(`attribute vec3 color; attribute float aBirth; uniform float uTime; varying vec3 vC; varying float vD; varying vec3 vP; void main(){ vec3 p = position; if (uTime < aBirth) p.y -= 90.0; vC = color; vP = p; vec4 mv = modelViewMatrix * vec4(p, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    `${LIGHT} ${WEATHER_LIGHT} ${VIZ} varying vec3 vC; varying float vD; varying vec3 vP; void main(){ vec3 up = vec3(0.0, 1.0, 0.0); vec3 c = shadeWeather(vC, up, uWeatherStorm, uWeatherMist);
      float cityGlow = smoothstep(0.15, 0.85, uWeatherStorm);
      float poolWave = pow(max(0.0, sin(vP.x * 0.22) * cos(vP.z * 0.22)), 2.0);
      c += vec3(1.0, 0.78, 0.38) * poolWave * cityGlow * 0.16 * (1.0 - smoothstep(450.0, 1300.0, vD));
      if (uVizMode > 0.5) { vec3 g = vec3(0.80, 0.79, 0.76); vec4 d = dnaBlend(vP.xz); // PWB viz: block plates neutral, or tinted by the DNA field
        c = uVizMode > 3.5 ? shade(mix(g, d.rgb, 0.9 * smoothstep(0.0, 0.2, d.w)), up) : uVizMode > 2.5 ? vizNormal(up) : shade(g, up); }
      gl_FragColor = vec4(atmosphere(c, vP, vD), 1.0); }`, { polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2 }, 'vec3(0.0, 1.0, 0.0)'), // WEB-07: units only (the -1 slope factor pulled plates metres forward at World range, tying them with pits, planters and wall bases)
  road: () => shadowReceiver(`attribute vec3 color; attribute float aBirth; attribute float aAlong; attribute float aCanalAcross; uniform float uTime; varying vec3 vC; varying float vA; varying float vT; varying float vD; varying float vM; varying vec3 vRoadP; varying float vCanalAcross;
    void main(){ vec3 p = position; vT = uTime - aBirth; if (vT < 0.0) p.y -= 90.0; vC = color; vRoadP = p; vCanalAcross = aCanalAcross; vM = step(1.5, aAlong); vA = aAlong - 2.0 * vM; vec4 mv = modelViewMatrix * vec4(p, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; gl_Position.z -= vM * 1.5e-6 * gl_Position.w; }`,
    // L1: avenue markings (aAlong + 2) get a small depth bias over their ribbon and are dropped beyond city range
    `${LIGHT} ${WEATHER_LIGHT} ${WATER} varying vec3 vC; varying float vA; varying float vT; varying float vD; varying float vM; varying vec3 vRoadP; varying float vCanalAcross;
    void main(){
      float fw = fwidth(vCanalAcross);
      float ripple = shimmer(vRoadP.xz);
      if (vA > clamp(vT / 0.5, 0.0, 1.0) + 0.001) discard; if (vM > 0.5 && vD > 1100.0) discard;
      float canal = 1.0 - step(0.001, distance(vC, vec3(${CANAL_COLOR.join(', ')})));
      vec3 c = vC + canal * ripple * vec3(0.065, 0.081, 0.085);
      float edge = smoothstep(0.84 - fw, 1.0, abs(vCanalAcross)) * (1.0 - smoothstep(0.2, 0.7, fw));
      c = mix(c, vec3(0.30, 0.43, 0.48), 0.57 * canal * edge);
      float isLamp = 1.0 - step(0.05, distance(vC, vec3(0.95, 0.87, 0.62)));
      float cityGlow = smoothstep(0.15, 0.85, uWeatherStorm);
      vec3 shaded = shadeWeather(c, vec3(0.0, 1.0, 0.0), uWeatherStorm, uWeatherMist);
      // Warm streetlight pools along urban roads/sidewalks + shimmering reflections on canals in storm/fog
      float poolWave = pow(max(0.0, sin(vRoadP.x * 0.22) * cos(vRoadP.z * 0.22)), 2.0);
      shaded += (1.0 - canal) * vec3(1.0, 0.78, 0.38) * poolWave * cityGlow * 0.26 * (1.0 - smoothstep(450.0, 1300.0, vD));
      shaded += canal * vec3(1.0, 0.80, 0.42) * max(0.0, ripple) * cityGlow * 0.35;
      shaded += isLamp * vec3(1.15, 0.90, 0.42) * cityGlow;
      gl_FragColor = vec4(atmosphere(shaded, vRoadP, vD), 1.0); }`, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      defaultAttributeValues: { aCanalAcross: [0] } }, 'vec3(0.0, 1.0, 0.0)'),
  line: () => material(`attribute float aBirth; uniform float uTime; varying float vT; void main(){ vT = uTime - aBirth; vec3 p = position; if (vT < 0.0) p.y -= 90.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    `varying float vT; void main(){ float a = smoothstep(0.0, 0.2, vT) * mix(0.9, 0.3, smoothstep(1.2, 2.4, vT)); gl_FragColor = vec4(0.42, 0.40, 0.36, a); }`, { transparent: true, depthWrite: false }),
  // Discovery curtain: the raw per-vertex reveal time is interpolated (linear in distance from the reveal centre), so the
  // survey front is a crisp anti-aliased line in screen space; unknown vertices are pinned just ahead of "now" so the
  // interpolated front never smears across a whole triangle. Behind the front, blank survey paper settles into shaded
  // topography and 4 m contours are inked (index contour every 20 m), stronger while fresh. No glow, no bloom.
  // Island worldview (Scene3D only, uIsland = 1): the whole island (core sheet AND coastal skirt) is one natural landscape
  // from the start: true terrain.js height (shoreY), biome meadow tint, river and organic coastline (aCoast), rising from
  // -18 m over 1.8 s (uIslandRise). Founding / development only plays a subtle, self-erasing survey pulse (aReveal): faint
  // fresh contours and a thin front line that exist only inside fully revealed triangles (vRev = 1), so the edge of a reveal
  // disc (aReveal 1e7 next door) never leaves a permanent ring or tint. Card preview keeps uIsland = 0 (survey curtain).
  terrain: () => { const m = shadowReceiver(`attribute vec3 color; attribute float aReveal; attribute float aWet; attribute float aCoast; attribute float aLodSink; uniform float uLod; uniform float uTime; uniform float uIsland; uniform float uIslandRise; varying vec3 vC; varying vec3 vN; varying float vR; varying vec3 vW; varying float vD; varying float vWet; varying float vY; varying float vCoast; varying vec3 vNx; varying float vRev;
    void main(){ float k = smoothstep(aReveal, aReveal + 0.9, uTime); vec3 p = position; vec3 nn = normal; vCoast = 1e4; vRev = aReveal < 1e6 ? 1.0 : 0.0;
      if (uIsland > 0.5) { vCoast = aCoast; float r = clamp(uIslandRise, 0.0, 1.0); float easeRise = 1.0 - pow(1.0 - r, 3.0);
        float yS = mix(${WATER_Y.toFixed(2)}, position.y, smoothstep(-4.0, 4.0, aCoast)); // ground beyond the island shore is sea
        p.y = mix(-18.0, yS, easeRise); }
      else p.y = mix(-0.6, position.y, k);
      p.y -= uLod * aLodSink; // ZFIGHT-01: World view's 18 m triangles drop to <= the 6 m surface roads and plates rest on
      vC = color; vWet = aWet; vN = nn; vNx = nn;
      vR = min(aReveal, uTime + 2.0); vW = position; vY = p.y; vec4 mv = modelViewMatrix * vec4(p, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    `${LIGHT} ${WEATHER_LIGHT} ${WATER} ${GRATICULE} ${VIZ} ${VIZ_TERRAIN} uniform float uGrid; uniform float uTime; uniform float uIsland; uniform float uIslandRise; varying vec3 vC; varying vec3 vN; varying float vR; varying vec3 vW; varying float vD; varying float vWet; varying float vY; varying float vCoast; varying vec3 vNx; varying float vRev;
    // N1 shoreline: per-pixel, anti-aliased from the interpolated signed distance (metres). Water: shallow turquoise at the
    // line to deep river / sea blue by -60 m; land: damp silt rim (0..1.2 m) easing into riparian meadow by 3.5 m, then the
    // vertex biome tint. fw keeps the edge a ~1 px blend at any zoom, so curved banks never show the 6 m triangle staircase.
    // Island mode: w also carries the island coastline, the sheet edge is forced to deep sea, and a soft animated foam
    // band lines the water side of every shore (faded out where it would alias at distance).
    vec3 shore(vec3 landC, float w, float deep){ float fw = max(fwidth(w), 0.15); float isLand = smoothstep(-fw, fw, w);
      vec3 water = mix(vec3(0.56, 0.80, 0.84), vec3(0.42, 0.61, 0.72), max(smoothstep(-3.0, -75.0, w), deep));
      float beachW = 38.0 + 18.0 * sin(vW.x * 0.007 + vW.z * 0.005) + 10.0 * cos(vW.z * 0.014 - vW.x * 0.011);
      float gentle = smoothstep(0.76, 0.94, normalize(vN).y);
      float isCoast = uIsland * smoothstep(24.0, 70.0, vWet) * (1.0 - smoothstep(beachW * 0.55, beachW, vCoast)) * gentle;
      vec3 wetSand = vec3(0.76, 0.69, 0.54), drySand = vec3(0.91, 0.85, 0.69), duneGrass = vec3(0.75, 0.80, 0.55);
      vec3 beachC = mix(wetSand, drySand, smoothstep(0.5, 6.5, w));
      beachC = mix(beachC, duneGrass, smoothstep(beachW * 0.55, beachW * 0.92, w));
      vec3 bank = mix(vec3(0.847, 0.824, 0.737), vec3(0.784, 0.835, 0.663), smoothstep(0.4, 3.5, w)); bank = mix(bank, landC, smoothstep(3.0, 9.0, w));
      bank = mix(bank, beachC, isCoast);
      water += shimmer(vW.xz) * vec3(0.055, 0.072, 0.078);
      float surf1 = (1.0 - smoothstep(0.0, 18.0, -w)) * (0.55 + 0.45 * sin(-w * 0.48 + uWaterTime * 1.8));
      float surf2 = (1.0 - smoothstep(10.0, 32.0, -w)) * (0.5 + 0.5 * sin(-w * 0.32 + uWaterTime * 1.3 + 2.1));
      float foam = max(surf1, surf2 * 0.65) * (1.0 - smoothstep(2.0, 7.0, fw)) * uIsland;
      water = mix(water, vec3(0.96, 0.97, 0.96), 0.48 * foam);
      float ink = (1.0 - smoothstep(0.25, 0.75 + fw, abs(w))) * (1.0 - smoothstep(1.0, 5.0, fw));
      return mix(mix(water, bank, isLand), vec3(0.32, 0.44, 0.46), 0.40 * ink); }
    // Rock strata follow the surface. Snow collects on ledges and gentle upper slopes.
    vec3 alpine(vec3 c, vec3 p, vec3 n){
      vec3 nn = normalize(n);
      float rock = (1.0 - smoothstep(0.79, 0.92, nn.y)) * smoothstep(19.0, 53.0, p.y);
      float tundra = smoothstep(75.0, 125.0, p.y);
      float sun = dot(nn, vec3(${SUN.toArray().join(', ')}));
      float stratum = (p.y + 0.24 * p.x - 0.12 * p.z) * 0.28 + sin(p.z * 0.029) * 1.45;
      float stone = mix(0.5, 0.5 + 0.36 * sin(stratum), 1.0 - smoothstep(0.3, 1.8, fwidth(stratum)));
      vec3 granite = mix(vec3(127.0, 123.0, 115.0), vec3(152.0, 147.0, 137.0), stone) / 255.0;
      float snow = smoothstep(125.0, 155.0, p.y - 9.0 * sun + 5.0 * sin(p.x * 0.04 + p.z * 0.031))
        * mix(0.09, 1.0, smoothstep(0.57, 0.89, nn.y + 0.10 * smoothstep(156.0, 214.0, p.y)));
      c = mix(c, vec3(0.61, 0.60, 0.49), 0.78 * tundra);
      c = mix(c, granite, rock);
      c = mix(c, vec3(0.945, 0.955, 0.969), snow);
      // Negative horizontal normal divergence marks concave gullies. Derivatives reconstruct it in world metres.
      vec2 px = dFdx(p.xz), pz = dFdy(p.xz), nx = dFdx(nn.xz), nz = dFdy(nn.xz);
      float det = px.x * pz.y - px.y * pz.x;
      float concavity = -(nx.x * pz.y - nz.x * px.y - nx.y * pz.x + nz.y * px.x) * det / max(det * det, 1e-7);
      float ao = 1.0 - 0.27 * smoothstep(0.001, 0.023, concavity);
      vec3 relief = mix(vec3(0.59, 0.67, 0.79), vec3(1.20, 1.13, 1.03), smoothstep(-0.22, 0.73, sun));
      return c * mix(vec3(1.0), relief * ao, smoothstep(20.0, 80.0, p.y)); }
    void main(){ vec3 slate = vec3(${SLATE.map(v => v.toFixed(3)).join(',')});
      float age = uTime - vR; float aw = max(fwidth(age), 1e-5); float known = clamp(age / aw + 0.5, 0.0, 1.0);
      float settle = smoothstep(0.0, 0.9, age); float edge = min(min(vW.x, ${WORLD.toFixed(1)} - vW.x), min(vW.z, ${WORLD.toFixed(1)} - vW.z));
      float near = 1.0 - smoothstep(2500.0 + 3000.0 * uIsland, 8000.0 + 4000.0 * uIsland, vD); vec3 c; float w = vWet; float inkK = known;
      float fresh = 1.0 - smoothstep(0.0, 1.2, age); float rev = step(0.999, vRev); // rev: whole triangle revealed (no ring at a disc edge)
      if (uIsland > 0.5) {
        float wK = min(vWet, vCoast); // the river and the island coast (aCoast) only: no square sheet-edge sea anywhere
        c = shadeWeather(shore(alpine(vC, vW, vN), wK, 0.0), vN, uWeatherStorm, uWeatherMist); w = wK; // one natural landscape everywhere: biome meadow, relief, river, coast
        fresh *= rev; inkK = smoothstep(0.0, 6.0, wK) * mix(0.35 + 0.5 * smoothstep(14.0, 30.0, vW.y), 1.0, fresh); // faint contours island-wide, briefly stronger in a fresh survey pulse
        float sub = smoothstep(-0.45, -7.0, vY); vec3 sea = (vec3(0.498, 0.651, 0.741) + shimmer(vW.xz) * vec3(0.051, 0.067, 0.072)) * vec3(1.06, 0.99, 0.90);
        c = mix(c, sea, 0.92 * sub); // still submerged while the island rises
      } else {
        slate = mix(slate, mix(slate, ${SKYV}, 0.45), 1.0 - smoothstep(0.0, 512.0, edge)); // unsurveyed vellum melts toward the sea at the sheet edge
        c = mix(slate, mix(vec3(0.925, 0.915, 0.885), shade(shore(alpine(vC, vW, vN), w, 0.0), vN), settle), known);
      }
      if (vW.y > 0.5) { float h = vW.y / 4.0; float cl = 1.0 - min(abs(fract(h - 0.5) - 0.5) / fwidth(h), 1.0); float hi = vW.y / 20.0; float ci = 1.0 - min(abs(fract(hi - 0.5) - 0.5) / fwidth(hi), 1.0);
        float alpineInk = mix(1.0, 0.38, smoothstep(35.0, 130.0, vW.y));
        float ink = max(cl * 0.22, ci * 0.44) * alpineInk * (1.0 + 0.8 * fresh) * inkK * near;
        c = mix(c, vec3(0.36, 0.33, 0.29), clamp(ink, 0.0, 0.75)); }
      float front = 1.0 - smoothstep(0.6, 1.4, abs(age) / aw); if (uIsland > 0.5) front *= 0.4 * rev; c = mix(c, vec3(0.24, 0.26, 0.29), front * 0.85); // island: only a moving pulse, never a permanent ring
      if (uVizMode > 0.5) c = vizTerrain(c, vN, vW.y, w, vW.xz); // PWB Shader Lab: analytic colour models (skipped in Painterly)
      if (uIsland > 0.5) { // Keep the chart visible across the lowlands and soften it over alpine faces.
        vec3 chart = graticule(c, vW.xz, smoothstep(-2.0, 2.0, w) * smoothstep(0.7, 1.0, uIslandRise));
        c = mix(chart, c, 0.83 * smoothstep(20.0, 110.0, vW.y));
      }
      c = mix(c, vec3(0.30, 0.34, 0.40), gridLine(vW.xz, 256.0, 1.0) * uGrid * 0.24);
      gl_FragColor = vec4(atmosphere(c, vec3(vW.x, vY, vW.z), vD), 1.0); }`, { side: THREE.FrontSide });
    Object.assign(m.uniforms, { uIsland: { value: 0 }, uIslandRise: { value: 1 }, uLod: { value: 0 } }); m.defaultAttributeValues = { ...m.defaultAttributeValues, aLodSink: [0] }; return m; },
};
// Island coastline: core/terrain.js islandSignedDist is the single source; setTerrain uploads it per vertex as aCoast.

class Pool {
  constructor(scene, layout, mat, kind = 'mesh') { this.scene = scene; this.layout = layout; this.stride = layout.reduce((s, [, n]) => s + n, 0); this.mat = mat; this.kind = kind; this.n = 0; this.cap = 0; this.obj = null; this.lastBirth = -Infinity; this.grow(8192); }
  grow(min) {
    const cap = Math.max(min, this.cap * 2); const geo = new THREE.BufferGeometry();
    for (const [name, size] of this.layout) { const arr = new Float32Array(cap * size); const old = this.obj?.geometry.getAttribute(name); if (old) arr.set(old.array.subarray(0, this.n * size)); const at = new THREE.BufferAttribute(arr, size); at.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, at); }
    if (this.kind === 'road') {
      const sides = new THREE.BufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage);
      const old = this.obj?.geometry.getAttribute('aCanalAcross');
      if (old) sides.array.set(old.array.subarray(0, this.n));
      geo.setAttribute('aCanalAcross', sides);
    }
    geo.setDrawRange(0, this.n); if (this.obj) { this.obj.geometry.dispose(); this.obj.geometry = geo; } else { this.obj = this.kind === 'line' ? new THREE.LineSegments(geo, this.mat) : new THREE.Mesh(geo, this.mat); this.obj.frustumCulled = false; this.scene.add(this.obj); }
    this.cap = cap;
  }
  append(data, birth) {
    const m = data.length / this.stride; if (!m) return; if (this.n + m > this.cap) this.grow(this.n + m); const geo = this.obj.geometry; let off = 0;
    for (const [name, size] of this.layout) { const at = geo.getAttribute(name); const a = at.array; const isBirth = name === 'aBirth';
      for (let v = 0; v < m; v++) { const src = v * this.stride + off, dst = (this.n + v) * size; for (let c = 0; c < size; c++) a[dst + c] = data[src + c] + (isBirth ? birth : 0); }
      if (isBirth && this.obj.castShadow) for (let v = this.n; v < this.n + m; v++) this.lastBirth = Math.max(this.lastBirth, a[v]);
      at.addUpdateRange(this.n * size, m * size); at.needsUpdate = true; off += size; }
    if (this.kind === 'road') markCanalBanks(geo, this.n, m);
    this.n += m; geo.setDrawRange(0, this.n);
  }
  clear() { this.n = 0; this.lastBirth = -Infinity; this.obj.geometry.setDrawRange(0, 0); }
  get vertices() { return this.n; }
}

// Open sea chart: no neatline, apron, perimeter labels or box around the [0, WORLD]^2 sheet. The lat / lon graticule
// (GRATICULE) is drawn per pixel by the terrain, the coastal skirt and the sea ring alike, so one continuous chart spans the
// whole viewport (-14000 .. WORLD + 14000) and the irregular island breaks freely across it.
// Coastal skirt: a 12 m ring mesh from -SKIRT to WORLD + SKIRT around the 6 m core terrain (no overlap, so no depth
// fighting), sharing MAT.terrain and aCoast = islandSignedDist, so headlands past x / z = 0 and WORLD run on into the sea.
// It samples the same exact terrain (terrainSample: river wet, coastal-plain height, biome tint) as the core raster, so the
// x / z = 0 and WORLD joins carry no seam, and reveal() writes its aReveal too.
const SKIRT = 1400, SKIRT_STEP = 12, SKIRT_LO = -Math.ceil(SKIRT / SKIRT_STEP) * SKIRT_STEP; // skirt spans [SKIRT_LO, WORLD - SKIRT_LO]
// Open sea around the island sheet: a ring of four quads outside the coastal skirt [SKIRT_LO, WORLD - SKIRT_LO] (no overlap
// with the terrain or skirt, so no depth fighting), the same deep-water colour, sun tint and shimmer as the terrain shader's sea, fading into the sky by fog.
function buildSeaRing() {
  const R = 14000, a = SKIRT_LO, W = WORLD - SKIRT_LO, y = -2.0; const p = [];
  for (const [x0, z0, x1, z1] of [[-R, -R, WORLD + R, a], [-R, W, WORLD + R, WORLD + R], [-R, a, a, W], [W, a, WORLD + R, W]]) p.push(x0, y, z0, x0, y, z1, x1, y, z0, x1, y, z0, x0, y, z1, x1, y, z1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const mat = new THREE.ShaderMaterial({ uniforms: { uWaterTime: { value: 0 }, ...weatherUniforms() }, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vW; varying float vD; void main(){ vW = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${WATER} ${GRATICULE} varying vec3 vW; varying float vD; float fogK(float d){ return smoothstep(7000.0, 18000.0, d); } ${WEATHER_LIGHT}
      void main(){ float off = length(vW.xz - vec2(${(WORLD / 2).toFixed(1)})) - ${((WORLD / 2 - SKIRT_LO) * Math.SQRT2).toFixed(1)}; // radial, beyond the skirt corners
        vec3 c = mix(vec3(0.498, 0.651, 0.741), vec3(0.452, 0.604, 0.700), smoothstep(400.0, 4000.0, off)) + shimmer(vW.xz) * vec3(0.051, 0.067, 0.072);
        gl_FragColor = vec4(atmosphere(graticule(c * vec3(1.06, 0.99, 0.90), vW.xz, 0.0), vW, vD), 1.0); }` });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = -12; mesh.name = 'seaRing'; return { mesh, mat };
}
// I1 / O1 biome tint (land only): lush valley meadow near water / lowland, softer meadow green on mid-hills, warm grassland
// only on the high ridges, so unbuilt ground reads as living nature that the cities are carved into. Shared by sheet and skirt.
const BIOME = { meadow: new THREE.Color('#c6d3a5'), land: new THREE.Color('#ced7ad'), high: new THREE.Color('#dad5bc') };
function biomeTint(wv, h, c) { const wl = Math.max(wv, 0), hl = Math.max(h, 0.9); const ridge = clamp((hl - 2) / 16, 0, 1); const moist = Math.max(1 - clamp(wl / 140, 0, 1), 1 - clamp((hl - 0.5) / 5, 0, 1)) * (1 - ridge);
  return c.copy(BIOME.land).lerp(BIOME.high, ridge).lerp(BIOME.meadow, clamp(moist * 0.9, 0, 1)); }
const SKIRT_GRID = { lo: SKIRT_LO, step: SKIRT_STEP, m: Math.round((WORLD - 2 * SKIRT_LO) / SKIRT_STEP) + 1 };
function buildSkirt(seed, mat) {
  const lo = SKIRT_LO, st = SKIRT_STEP, m = SKIRT_GRID.m, N = m * m;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), nor = new Float32Array(N * 3), coast = new Float32Array(N), wet = new Float32Array(N); const c = new THREE.Color();
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const k = j * m + i, x = lo + i * st, z = lo + j * st; pos[k * 3] = x; pos[k * 3 + 2] = z;
    if (x > st && x < WORLD - st && z > st && z < WORLD - st) { coast[k] = 1e4; wet[k] = 1e4; pos[k * 3 + 1] = 0.9; continue; } // interior: never indexed (the core sheet draws it)
    const t = terrainSample(seed, x, z); coast[k] = islandSignedDist(seed, x, z); wet[k] = t.wet; pos[k * 3 + 1] = shoreY(t.wet, t.height); biomeTint(t.wet, t.height, c).toArray(col, k * 3); }
  const hy = k => pos[k * 3 + 1];
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const k = j * m + i; const dx = (hy(i < m - 1 ? k + 1 : k) - hy(i > 0 ? k - 1 : k)) / ((i > 0 && i < m - 1 ? 2 : 1) * st), dz = (hy(j < m - 1 ? k + m : k) - hy(j > 0 ? k - m : k)) / ((j > 0 && j < m - 1 ? 2 : 1) * st); const l = Math.hypot(dx, 1, dz); nor[k * 3] = -dx / l; nor[k * 3 + 1] = 1 / l; nor[k * 3 + 2] = -dz / l; }
  const idx = []; for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) {
    const x0 = lo + i * st, z0 = lo + j * st; if (x0 >= 0 && x0 + st <= WORLD && z0 >= 0 && z0 + st <= WORLD) continue; // the core sheet draws this quad
    const a = j * m + i, b = a + 1, e = a + m, f = e + 1; idx.push(a, e, b, b, e, f); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  const ra = new THREE.BufferAttribute(new Float32Array(N).fill(1e7), 1); ra.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aReveal', ra); g.setAttribute('aWet', new THREE.BufferAttribute(wet, 1)); g.setAttribute('aCoast', new THREE.BufferAttribute(coast, 1));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.name = 'coastSkirt'; return mesh;
}
// Reveal wave on one regular grid mesh (origin lo, spacing step, m x m vertices): aReveal = t + 0.45 * d / r inside r.
function revealGrid(mesh, lo, step, m, x, z, r, t) {
  const at = mesh.geometry.getAttribute('aReveal'); const a = at.array; let first = Infinity, last = -1;
  const i0 = clamp(Math.floor((x - r - lo) / step), 0, m - 1), i1 = clamp(Math.ceil((x + r - lo) / step), 0, m - 1), j0 = clamp(Math.floor((z - r - lo) / step), 0, m - 1), j1 = clamp(Math.ceil((z + r - lo) / step), 0, m - 1);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(lo + i * step - x, lo + j * step - z); if (d > r) continue; const k = j * m + i; const v = t + (d / r) * 0.45; if (v < a[k]) { a[k] = v; first = Math.min(first, k); last = Math.max(last, k); } }
  if (last >= 0) { at.addUpdateRange(first, last - first + 1); at.needsUpdate = true; }
}

// Coastal harbors (core/terrain.js islandHarbors): render-only, true size in metres, in a local frame whose +z is the
// outward sea normal and +x the shore tangent. A stone quay apron on the shore, a 120 m timber pier and a 70 m finger pier
// on piles, a curved rubble breakwater ending in a red / white beacon, a gabled warehouse and shed on land (< 45 m inland,
// so inside the 48 m no-build shore margin of core/world.js), and two moored boats.
const HARBOR_MAT = {};
const harborMat = (hex, emissive = null) => HARBOR_MAT[hex + (emissive ?? '')] ??= new THREE.MeshLambertMaterial({ color: hex, ...(emissive ? { emissive, emissiveIntensity: 0.9 } : {}) });
function buildHarbor(h, groundAt, seed) {
  const g = new THREE.Group(); g.name = `harbor-${h.id}`; g.userData = { harbor: h };
  g.position.set(h.x, 0, h.z); g.rotation.y = Math.atan2(h.nx, h.nz); g.updateMatrixWorld();
  const tx = h.nz, tz = -h.nx; const ground = (lx, lz) => { const x = h.x + tx * lx + h.nx * lz, z = h.z + tz * lx + h.nz * lz; const c = islandSignedDist(seed, x, z); const u = clamp((c + 10) / 50, 0, 1); return Math.max(0.3, groundAt(x, z), -1.5 + 6 * u * u * (3 - 2 * u)); }; // >= the undiscovered plateau of MAT.terrain
  const add = (geo, hex, x, y, z, ry = 0, emissive = null) => { const m = new THREE.Mesh(geo, harborMat(hex, emissive)); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const box = (w, hgt, d, hex, x, y0, z, ry = 0) => add(new THREE.BoxGeometry(w, hgt, d), hex, x, y0 + hgt / 2, z, ry);
  const DECK = 1.7;
  box(96, DECK + 1.2, 16, '#a29a8b', 0, -1.2, -4); // stone quay apron on the shoreline
  const pier = (x, z0, len, w) => { box(w, 0.6, len, '#8a6a4a', x, DECK - 0.6, z0 + len / 2); for (let z = z0 + 6; z <= z0 + len; z += 10) for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.45, 0.45, DECK + 4, 6), '#5b4532', x + s * (w / 2 - 0.4), DECK / 2 - 2, z); };
  pier(0, 4, 120, 7); pier(34, 4, 70, 5);
  // breakwater: rubble arm from the shore that curls round the basin
  const arm = [[-44, 2], [-47, 50], [-42, 100], [-26, 142], [2, 164], [32, 172]];
  for (let i = 1; i < arm.length; i++) { const [ax, az] = arm[i - 1], [bx, bz] = arm[i]; const len = Math.hypot(bx - ax, bz - az) + 8; box(10, 5.4, len, '#8f8a80', (ax + bx) / 2, -3, (az + bz) / 2, Math.atan2(bx - ax, bz - az)); }
  // red / white beacon on the breakwater head
  const [lx, lz] = arm.at(-1); add(new THREE.CylinderGeometry(4.2, 4.6, 3, 12), '#8f8a80', lx, 3.9, lz);
  for (let k = 0; k < 5; k++) { const r0 = 2.6 - k * 0.16, r1 = r0 - 0.16; add(new THREE.CylinderGeometry(r1, r0, 3.2, 12), k % 2 ? '#f2efe8' : '#c23b2e', lx, 5.4 + 1.6 + k * 3.2, lz); }
  const top = 5.4 + 16; add(new THREE.CylinderGeometry(2.4, 2.4, 0.4, 12), '#3d3a36', lx, top + 0.2, lz);
  add(new THREE.CylinderGeometry(1.3, 1.3, 2.2, 10), '#ffe08a', lx, top + 1.5, lz, 0, '#ffcc4d');
  add(new THREE.ConeGeometry(1.8, 2, 10), '#c23b2e', lx, top + 3.6, lz);
  // warehouse and shed on land behind the quay, gabled roofs (triangular prisms along the shore)
  const shed = (x, z, w, hgt, d, wall, roof) => { const y0 = ground(x, z) - 0.2; box(w, hgt, d, wall, x, y0, z); const r = new THREE.CylinderGeometry(d / Math.sqrt(3), d / Math.sqrt(3), w, 3); r.rotateZ(Math.PI / 2); r.rotateX(-Math.PI / 2); r.scale(1, 0.5, 1); add(r, roof, x, y0 + hgt + d / (4 * Math.sqrt(3)), z); };
  shed(10, -30, 36, 9, 16, '#d8cfbd', '#a5523f'); shed(-26, -24, 14, 6, 10, '#cdbfa6', '#6f6a63');
  // two moored boats alongside the main pier: a trawler and a sloop
  const boat = (x, z, len, hull, cabin, mast) => { const b = new THREE.Group(); b.position.set(x, 0, z);
    const m = (geo, hex, px, py, pz) => { const o = new THREE.Mesh(geo, harborMat(hex)); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; b.add(o); };
    m(new THREE.BoxGeometry(4.2, 1.9, len), hull, 0, 0.5, 0); const bow = new THREE.ConeGeometry(2.1, 5, 4); bow.rotateX(Math.PI / 2); bow.rotateZ(Math.PI / 4); bow.scale(1, 0.64, 1); m(bow, hull, 0, 0.5, len / 2 + 2.5);
    m(new THREE.BoxGeometry(4.25, 0.35, len + 0.05), '#f2efe8', 0, 1.3, 0); m(new THREE.BoxGeometry(3, 2.2, len * 0.3), cabin, 0, 2.55, -len * 0.12);
    if (mast) m(new THREE.CylinderGeometry(0.15, 0.18, mast, 6), '#e8e4da', 0, 1.4 + mast / 2, len * 0.12); g.add(b); };
  boat(8.5, 58, 16, '#2f4a68', '#f2efe8', 0); boat(-8.5, 92, 12, '#f2efe8', '#c9b48a', 13);
  return g;
}
function buildIslandInfra(seed, ground) {
  const { ring, feeders } = islandInfrastructure(seed);
  const pos = [], nor = [], col = [];
  const pushTri = (a, b, c, rgb) => { pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { nor.push(0, 1, 0); col.push(...rgb); } };
  const pushQuad = (a0, a1, b0, b1, rgb) => { pushTri(a0, b0, b1, rgb); pushTri(a0, b1, a1, rgb); };
  const sampleY = (x, z, nx, nz, hw) => {
    const gc = ground(x, z), gl = ground(x + nx * hw, z + nz * hw), gr = ground(x - nx * hw, z - nz * hw);
    const gMax = Math.max(gc, gl, gr);
    return gc < 0.8 ? Math.max(gMax, WATER_Y + 3.2) : gMax;
  };
  const deck = [0.33, 0.35, 0.38], shoulder = [0.78, 0.75, 0.69], pier = [0.58, 0.56, 0.52];
  // Build a continuous mitered, non-overlapping multi-strip ribbon (4 m steps < 6 m terrain raster) so there are
  // zero corner notches, zero coplanar Z-fighting triangles, and >= 0.65 m clearance above any terrain bump.
  const buildRibbon = (pts, closed, hwDeck, hwSh) => {
    const dense = [];
    const nSeg = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < nSeg; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        dense.push([ax + (bx - ax) * t, az + (bz - az) * t]);
      }
    }
    if (!closed) dense.push(pts[pts.length - 1]);
    const M = dense.length;
    const verts = dense.map(([x, z], i) => {
      const p0 = dense[closed ? (i - 1 + M) % M : Math.max(0, i - 1)];
      const p1 = dense[closed ? (i + 1) % M : Math.min(M - 1, i + 1)];
      const dx = p1[0] - p0[0], dz = p1[1] - p0[1], l = Math.hypot(dx, dz) || 1;
      const nx = -dz / l, nz = dx / l;
      const yBase = sampleY(x, z, nx, nz, hwSh);
      const yDeck = yBase + 0.68, ySh = yBase + 0.62, yBot = Math.min(yBase - 0.6, ground(x, z) - 0.4);
      return {
        dL: [x + nx * hwDeck, yDeck, z + nz * hwDeck], dR: [x - nx * hwDeck, yDeck, z - nz * hwDeck],
        sL0: [x + nx * hwSh, ySh, z + nz * hwSh], sL1: [x + nx * hwDeck, ySh, z + nz * hwDeck],
        sR0: [x - nx * hwDeck, ySh, z - nz * hwDeck], sR1: [x - nx * hwSh, ySh, z - nz * hwSh],
        bL: [x + nx * hwSh, yBot, z + nz * hwSh], bR: [x - nx * hwSh, yBot, z - nz * hwSh],
      };
    });
    const mSeg = closed ? M : M - 1;
    for (let i = 0; i < mSeg; i++) {
      const a = verts[i], b = verts[(i + 1) % M];
      pushQuad(a.dL, a.dR, b.dL, b.dR, deck);
      pushQuad(a.sL0, a.sL1, b.sL0, b.sL1, shoulder);
      pushQuad(a.sR0, a.sR1, b.sR0, b.sR1, shoulder);
      pushQuad(a.bL, a.sL0, b.bL, b.sL0, pier);
      pushQuad(a.sR1, a.bR, b.sR1, b.bR, pier);
    }
  };
  buildRibbon(ring, true, 8.5, 11.5);
  for (const f of feeders) buildRibbon(f, false, 6.8, 9.5);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  m.receiveShadow = true; m.frustumCulled = false; m.name = 'islandInfra';
  return m;
}
export const harborMarkers = seed => islandHarbors(seed);

export class Scene3D {
  constructor(host) {
    this.canvas = document.createElement('canvas'); this.canvas.id = 'view'; this.canvas.tabIndex = 0; this.canvas.setAttribute('aria-label', 'World view'); host.prepend(this.canvas);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' }); this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    enableSunShadows(this.renderer);
    this.scene = new THREE.Scene(); this.scene.background = SKY; this.camera = new THREE.PerspectiveCamera(42, 1, 1, 40000); this.camera.rotation.order = 'YXZ';
    this.sun = createSun(this.scene, 2048);
    this.walkSunTarget = new THREE.Vector3();
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    this.mats = { building: MAT.building(), plate: MAT.plate(), road: MAT.road(), line: MAT.line(), terrain: MAT.terrain() }; this.mats.terrain.uniforms.uIsland.value = 1; this.riseT0 = -Infinity;
    this.pools = {
      plate: new Pool(this.scene, [['position', 3], ['color', 3], ['aBirth', 1]], this.mats.plate),
      road: new Pool(this.scene, [['position', 3], ['color', 3], ['aAlong', 1], ['aBirth', 1]], this.mats.road, 'road'),
      furniture: new Pool(this.scene, [['position', 3], ['color', 3], ['aAlong', 1], ['aBirth', 1]], this.mats.road),
      line: new Pool(this.scene, [['position', 3], ['aBirth', 1]], this.mats.line, 'line'),
      building: new Pool(this.scene, [['position', 3], ['normal', 3], ['color', 3], ['aY0', 1], ['aBirth', 1], ['aWall', 3]], this.mats.building),
    };
    for (const key of ['building', 'plate', 'road', 'furniture']) shadowMesh(this.pools[key].obj, key === 'building');
    this.sea = buildSeaRing(); this.scene.add(this.sea.mesh);
    // PWB lab state (render-only): viz mode, wind particles, simulation water clock (null = wall clock), per-frame GPU counters
    this.viz = { mode: 'painterly', dna: 0 }; this.wind = new WeatherSystem(this.scene); this.simClock = null;
    for (const mat of [this.mats.terrain, this.mats.building, this.mats.plate, this.mats.road, this.sea.mat]) {
      Object.assign(mat.uniforms, this.wind.uniforms);
    }
    this.perf = { calls: 0, triangles: 0, points: 0, lines: 0 };
    this.overlay = new THREE.Group(); this.scene.add(this.overlay); this.ghost = new THREE.Group(); this.scene.add(this.ghost); this.markers = new THREE.Group(); this.scene.add(this.markers); this.harbors = new THREE.Group(); this.harbors.name = 'harbors'; this.scene.add(this.harbors);
    this.mode = 'world'; this.orbit = { target: new THREE.Vector3(WORLD / 2, 0, WORLD / 2), yaw: 0, pitch: -89.5 * DEG, dist: 7000 }; this.pose = this.orbitPose(this.orbit); this.tween = null; this.walk = { keys: new Set(), vel: [0, 0] };
    this.t0 = performance.now(); this.frames = []; this.last = performance.now(); this.applyPose();
  }
  now() { return (performance.now() - this.t0) / 1000; }
  islandRise(t = this.now()) { return this.reducedMotion.matches ? 1 : clamp((t - this.riseT0) / 1.8, 0, 1); } // 0 -> 1 over 1.8 s after setTerrain
  resize(w, h) { this.renderer.setSize(w, h, false); this.camera.aspect = w / Math.max(1, h); this.camera.updateProjectionMatrix(); }
  // ---------- terrain ----------
  setTerrain(T, seed = 0) {
    this.T = T; this.riseT0 = this.now(); // a new world rises from the sea
    if (this.terrain) { this.scene.remove(this.terrain); this.terrain.geometry.dispose(); } const n = T.n, s = T.step; const N = n * n;
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), rev = new Float32Array(N).fill(1e7), wet = new Float32Array(N), coast = new Float32Array(N);
    // I1 biome tint (land only); O1: lush valley meadow near water / lowland, softer meadow green on mid-hills, warm
    // grassland only on the high ridges, so unbuilt ground reads as living nature that the cities are carved into.
    // N1: water colour, bathymetry and the shoreline are drawn per pixel from the continuous signed distance aWet (see
    // MAT.terrain), and the vertex height eases across the bank (shoreY), so curved rivers and coasts have no grid steps.
    const c = new THREE.Color(); // biomeTint: O1 living meadow / forest-floor greens, warm only on high ridges
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; const wv = T.wet[k], h = T.height[k]; wet[k] = wv; coast[k] = islandSignedDist(seed, i * s, j * s); pos[k * 3] = i * s; pos[k * 3 + 1] = shoreY(wv, h); pos[k * 3 + 2] = j * s;
      biomeTint(wv, h, c).toArray(col, k * 3); }
    const idx = new Uint32Array((n - 1) * (n - 1) * 6); let q = 0; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, e = a + n, f = e + 1; idx[q] = a; idx[q + 1] = e; idx[q + 2] = b; idx[q + 3] = b; idx[q + 4] = e; idx[q + 5] = f; q += 6; }
    // Coarser 18 m terrain index buffer for World overview (9x fewer triangles, shares identical vertex/reveal buffers)
    const wStep = 3, wn = Math.floor((n - 1) / wStep);
    const idxWorld = new Uint32Array(wn * wn * 6); let qw = 0;
    for (let j = 0; j < n - wStep; j += wStep) for (let i = 0; i < n - wStep; i += wStep) {
      const a = j * n + i, b = a + wStep, e = a + n * wStep, f = e + wStep;
      idxWorld[qw] = a; idxWorld[qw + 1] = e; idxWorld[qw + 2] = b; idxWorld[qw + 3] = b; idxWorld[qw + 4] = e; idxWorld[qw + 5] = f; qw += 6;
    }
    this._terrainLod = { n, wStep, wn }; this._terrainY0 = pos.slice(); // ZFIGHT-01: original heights (road-bed carving is undone by clearWorld)
    this._terrainIdxFull = new THREE.BufferAttribute(idx, 1);
    this._terrainIdxWorld = new THREE.BufferAttribute(idxWorld, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); const ra = new THREE.BufferAttribute(rev, 1); ra.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aReveal', ra); g.setAttribute('aWet', new THREE.BufferAttribute(wet, 1)); g.setAttribute('aCoast', new THREE.BufferAttribute(coast, 1)); g.setIndex(this.mode === 'world' ? this._terrainIdxWorld : this._terrainIdxFull);
    // analytic heightfield normals (central differences on the raster) instead of computeVertexNormals over ~1.2 M triangles
    const nor = new Float32Array(N * 3); const hy = k => pos[k * 3 + 1];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; const dx = (hy(i < n - 1 ? k + 1 : k) - hy(i > 0 ? k - 1 : k)) / ((i > 0 && i < n - 1 ? 2 : 1) * s), dz = (hy(j < n - 1 ? k + n : k) - hy(j > 0 ? k - n : k)) / ((j > 0 && j < n - 1 ? 2 : 1) * s); const l = Math.hypot(dx, 1, dz); nor[k * 3] = -dx / l; nor[k * 3 + 1] = 1 / l; nor[k * 3 + 2] = -dz / l; }
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('aLodSink', new THREE.BufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage));
    this.terrain = new THREE.Mesh(g, this.mats.terrain); this.lodSink(0, 0, n - 1, n - 1); this.terrain.frustumCulled = false; shadowMesh(this.terrain); this.scene.add(this.terrain);
    if (this.skirt) { this.scene.remove(this.skirt); this.skirt.geometry.dispose(); } this.skirt = buildSkirt(seed, this.mats.terrain); shadowMesh(this.skirt); this.scene.add(this.skirt);
    this.setHarbors(seed);
    this.wind.setTerrain(T, seed, (x, z) => this.groundAt(x, z));
  }
  // ZFIGHT-01: per World-LOD vertex, how far its 18 m triangles rise above the 6 m surface inside the four coarse cells
  // around it (+2 cm). Both meshes split cells on the same anti-diagonal, so every 6 m triangle lies in one 18 m triangle
  // and the difference is linear on it: sinking each corner by its max keeps the World mesh <= the 6 m surface everywhere.
  lodSink(i0, j0, i1, j1) {
    const L = this._terrainLod; if (!L) return; const { n, wStep: w, wn } = L; const g = this.terrain.geometry; const pos = g.attributes.position.array, sink = g.attributes.aLodSink.array;
    const y = (i, j) => pos[(j * n + i) * 3 + 1]; const c0 = Math.max(0, Math.floor(i0 / w) - 1), c1 = Math.min(wn - 1, Math.ceil(i1 / w) + 1), r0 = Math.max(0, Math.floor(j0 / w) - 1), r1 = Math.min(wn - 1, Math.ceil(j1 / w) + 1);
    const cell = new Float32Array((c1 - c0 + 1) * (r1 - r0 + 1));
    for (let cj = r0; cj <= r1; cj++) for (let ci = c0; ci <= c1; ci++) { const I = ci * w, J = cj * w; const a = y(I, J), b = y(I + w, J), e = y(I, J + w), f = y(I + w, J + w); let m = 0;
      for (let dj = 0; dj <= w; dj++) for (let di = 0; di <= w; di++) { const u = di / w, t = dj / w; const c = u + t <= 1 ? a + (b - a) * u + (e - a) * t : f + (e - f) * (1 - u) + (b - f) * (1 - t); const d = c - y(I + di, J + dj); if (d > m) m = d; }
      cell[(cj - r0) * (c1 - c0 + 1) + ci - c0] = m; }
    for (let cj = r0 + (r0 > 0 ? 1 : 0); cj <= r1 + (r1 === wn - 1 ? 1 : 0); cj++) for (let ci = c0 + (c0 > 0 ? 1 : 0); ci <= c1 + (c1 === wn - 1 ? 1 : 0); ci++) { let m = 0;
      for (const [x, z] of [[ci - 1, cj - 1], [ci, cj - 1], [ci - 1, cj], [ci, cj]]) if (x >= c0 && x <= c1 && z >= r0 && z <= r1) m = Math.max(m, cell[(z - r0) * (c1 - c0 + 1) + x - c0]);
      sink[(cj * w) * n + ci * w] = m > 0 ? m + 0.02 : 0; }
    g.attributes.aLodSink.needsUpdate = true;
  }
  // ZFIGHT-01 road bed: a road ribbon is one flat quad between its two nodes, so on convex ground the 6 m terrain rose up to
  // 0.76 m through it. Every drawn terrain triangle that overlaps a near-horizontal road / pad / canal triangle in plan (2D
  // separating-axis test) gets its three nodes lowered to 0.1 m under that road triangle's plane, so the drawn terrain is
  // below the road everywhere under it (linear under linear). Render-only (groundAt and the World keep the true heights);
  // clearWorld restores the original heights.
  carveRoadBed(buf, stride = 8) {
    if (!this.terrain || !this.T) return; const g = this.terrain.geometry, pos = g.attributes.position.array, n = this.T.n, s = this.T.step; let lo = [n, n], hi = [-1, -1];
    const axes = t => [0, 1, 2].map(k => { const p = t[k], q = t[(k + 1) % 3]; return [q[1] - p[1], p[0] - q[0]]; });
    const apart = (A, B) => { for (const [nx, nz] of [...axes(A), ...axes(B)]) { let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const p of A) { const d = p[0] * nx + p[1] * nz; a0 = Math.min(a0, d); a1 = Math.max(a1, d); } for (const p of B) { const d = p[0] * nx + p[1] * nz; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
      if (a1 < b0 - 1e-6 || b1 < a0 - 1e-6) return true; } return false; };
    for (let q = 0; q + 3 * stride <= buf.length; q += 3 * stride) {
      const ax = buf[q], ay = buf[q + 1], az = buf[q + 2], bx = buf[q + stride], by = buf[q + stride + 1], bz = buf[q + stride + 2], cx = buf[q + 2 * stride], cy = buf[q + 2 * stride + 1], cz = buf[q + 2 * stride + 2];
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-9 || Math.abs(ny) < 0.7 * nl) continue; const det = ux * vz - uz * vx; if (Math.abs(det) < 1e-9) continue;
      const R = [[ax, az], [bx, bz], [cx, cz]];
      const i0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) / s)), i1 = Math.min(n - 2, Math.floor(Math.max(ax, bx, cx) / s)), j0 = Math.max(0, Math.floor(Math.min(az, bz, cz) / s)), j1 = Math.min(n - 2, Math.floor(Math.max(az, bz, cz) / s));
      const lower = (i, j) => { const px = i * s - ax, pz = j * s - az; const l1 = (px * vz - pz * vx) / det, l2 = (ux * pz - uz * px) / det; const k = (j * n + i) * 3 + 1; const yp = ay + uy * l1 + vy * l2 - 0.1;
        if (pos[k] > yp) { pos[k] = yp; if (i < lo[0]) lo[0] = i; if (j < lo[1]) lo[1] = j; if (i > hi[0]) hi[0] = i; if (j > hi[1]) hi[1] = j; } };
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const t of [[[i, j], [i, j + 1], [i + 1, j]], [[i + 1, j], [i, j + 1], [i + 1, j + 1]]]) // render.js cell split
        if (!apart(R, t.map(([a, b]) => [a * s, b * s]))) for (const [a, b] of t) lower(a, b);
    }
    if (hi[0] < 0) return; g.attributes.position.needsUpdate = true; this.lodSink(lo[0], lo[1], hi[0], hi[1]); this.carved = true;
  }
  setHarbors(seed) {
    for (const c of [...this.harbors.children]) { c.traverse(o => { o.geometry?.dispose(); if (o.material && o.material !== this.mats.harbor) o.material.dispose(); }); this.harbors.remove(c); }
    const gFn = (x, z) => this.groundAt(x, z);
    for (const h of islandHarbors(seed)) this.harbors.add(buildHarbor(h, gFn, seed));
    this.harbors.add(buildIslandInfra(seed, gFn));
    this.sun.shadow.needsUpdate = true;
  }
  reveal(x, z, r, t) { // survey pulse: a wave outward from (x, z) over the core sheet AND the coastal skirt
    if (!this.T) return; revealGrid(this.terrain, 0, this.T.step, this.T.n, x, z, r, t); if (this.skirt) revealGrid(this.skirt, SKIRT_GRID.lo, SKIRT_GRID.step, SKIRT_GRID.m, x, z, r, t);
  }
  groundAt(x, z) { const T = this.T; if (!T) return 0; const s = T.step, n = T.n;
    if (x < 0 || z < 0 || x > WORLD || z > WORLD) { const t = terrainSample(T.seed, x, z); const k = smoothstep4(islandSignedDist(T.seed, x, z)); return WATER_Y * (1 - k) + shoreY(t.wet, t.height) * k; } // coastal skirt, as MAT.terrain draws it
    const fx = clamp(x / s, 0, n - 1.001), fz = clamp(z / s, 0, n - 1.001); const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j; const k = j * n + i; const h = T.height, w = T.wet;
    const hv = q => shoreY(w[q], h[q]); return (hv(k) * (1 - u) + hv(k + 1) * u) * (1 - v) + (hv(k + n) * (1 - u) + hv(k + n + 1) * u) * v; }
  // ---------- committed geometry ----------
  addBlock(b, birth) { this.pools.plate.append(b.plate, birth + b.offset); this.pools.line.append(b.lines, birth + b.offset); this.pools.building.append(b.b, birth + b.offset); this.sun.shadow.needsUpdate = true; }
  addRoads(buf, birth) { this.pools.road.append(buf, birth); this.carveRoadBed(buf); }
  setStreetFurniture(buf) { this.pools.furniture.clear(); this.pools.furniture.append(buf, -1); }
  clearWorld() { if (this.carved && this.terrain) { const g = this.terrain.geometry; g.attributes.position.array.set(this._terrainY0); g.attributes.position.needsUpdate = true; this.lodSink(0, 0, this.T.n - 1, this.T.n - 1); this.carved = false; }
    for (const p of Object.values(this.pools)) p.clear(); this.overlay.clear(); this.ghost.clear(); this.markers.clear(); this.sun.shadow.needsUpdate = true; }
  vertices() { return Object.fromEntries(Object.entries(this.pools).map(([k, p]) => [k, p.vertices])); }
  // ---------- overlays (rebuilt wholesale; small) ----------
  setOverlay(name, obj) { const old = this.overlay.getObjectByName(name); if (old) { this.overlay.remove(old); old.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); } if (obj) { obj.name = name; this.overlay.add(obj); } }
  // ZFIGHT-01: overlay quads are clipped to the drawn 6 m terrain triangles (core/surface.js) so ground bumps no longer cut holes in them
  quadMesh(quads, color, alpha, lift = 0.6) { const p = []; const T = this.T; for (const q of quads) for (let c = 0; c < q.length; c += 8) { const P = k => [q[c + 2 * k], q[c + 2 * k + 1]];
      for (const tri of [[P(0), P(1), P(2)], [P(0), P(2), P(3)]]) { if (!T) { for (const [x, z] of tri) p.push(x, this.groundAt(x, z) + lift, z); continue; } for (const [x, z] of clipToRaster(T, tri)) p.push(x, Math.max(renderedY(T, x, z), this.groundAt(x, z)) + lift, z); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: alpha, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); m.renderOrder = 2; m.frustumCulled = false; return m; }
  // outer boundary of a set of cell quads (edges shared by two quads are interior and dropped) as a crisp ink line
  quadOutline(quads, color, alpha, lift = 0.9) { const e = new Map(); const key = (x, z) => `${Math.round(x * 10)},${Math.round(z * 10)}`;
    for (const q of quads) for (let c = 0; c < q.length; c += 8) for (let k = 0; k < 4; k++) { const a = c + 2 * k, b = c + 2 * ((k + 1) % 4); const ka = key(q[a], q[a + 1]), kb = key(q[b], q[b + 1]); const id = ka < kb ? ka + '|' + kb : kb + '|' + ka; const v = e.get(id); if (v) v.n++; else e.set(id, { n: 1, s: [q[a], q[a + 1], q[b], q[b + 1]] }); }
    const p = []; for (const { n, s } of e.values()) if (n === 1) p.push(s[0], this.groundAt(s[0], s[1]) + lift, s[1], s[2], this.groundAt(s[2], s[3]) + lift, s[3]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: alpha, depthWrite: false })); m.renderOrder = 3; m.frustumCulled = false; return m; }
  lineSet(arr, stride, color, alpha, lift = 0.7, filter = null) { const p = []; for (let i = 0; i < arr.length; i += stride) { if (filter && !filter(arr, i)) continue; p.push(arr[i], this.groundAt(arr[i], arr[i + 1]) + lift, arr[i + 1], arr[i + 2], this.groundAt(arr[i + 2], arr[i + 3]) + lift, arr[i + 3]); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const l = new THREE.LineSegments(g, new THREE.LineDashedMaterial({ color, transparent: true, opacity: alpha, dashSize: 6, gapSize: 5, depthWrite: false })); l.computeLineDistances(); l.renderOrder = 3; l.frustumCulled = false; return l; }
  ring(x, z, r, color, alpha = 0.9, segs = 64) { const p = []; for (let s = 0; s <= segs; s++) { const a = (s / segs) * Math.PI * 2; const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; p.push(px, this.groundAt(px, pz) + 1.2, pz); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: alpha, depthTest: false })); l.renderOrder = 5; l.frustumCulled = false; return l; }
  disc(x, z, r, color, alpha) { const g = new THREE.CircleGeometry(r, 48); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: alpha, depthWrite: false, depthTest: false })); m.position.set(x, this.groundAt(x, z) + 1, z); m.renderOrder = 4; return m; }
  square(x, z, half, color, alpha) { const p = []; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]]) { const px = x + a * half, pz = z + b * half; p.push(px, this.groundAt(px, pz) + 1.5, pz); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: alpha, depthTest: false })); l.renderOrder = 5; return l; }
  pin(x, z, color, h = 70) { const g = new THREE.CylinderGeometry(2.2, 2.2, h, 8); g.translate(0, h / 2, 0); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color })); m.position.set(x, this.groundAt(x, z), z); const top = new THREE.Mesh(new THREE.SphereGeometry(9, 16, 12), new THREE.MeshBasicMaterial({ color })); top.position.set(x, this.groundAt(x, z) + h, z); const gr = new THREE.Group(); gr.add(m, top); return gr; }
  // ---------- camera ----------
  orbitPose(o) { const f = fwd(o.yaw, o.pitch); return { x: o.target.x - f.x * o.dist, y: o.target.y - f.y * o.dist, z: o.target.z - f.z * o.dist, yaw: o.yaw, pitch: o.pitch }; }
  // ZFIGHT-01 depth precision: a fixed near = 1 m with far = 40 km left ~3 m depth steps at World altitude (7 km) and ~0.13 m
  // at City range, so 0.01-0.2 m layers (terrain / plate / park / road / pad) fought. near follows the camera height above the
  // ground (3%, 0.5..250 m): nothing can be closer than that, and the step at 7 km drops to ~1.4 cm, at 1.5 km to ~5 mm.
  applyPose(p = this.pose) { const near = clamp(0.03 * (p.y - this.groundAt(p.x, p.z)), 0.5, 250); if (Math.abs(near - this.camera.near) > 1e-3 * near) { this.camera.near = near; this.camera.updateProjectionMatrix(); }
    this.camera.position.set(p.x, p.y, p.z); this.camera.rotation.set(p.pitch, -p.yaw, 0, 'YXZ'); this.camera.updateMatrixWorld(); this.syncViewLOD(); }
  setOrbit(o, ms = 0, label = 'camera') { this.orbit = { target: o.target.clone ? o.target.clone() : new THREE.Vector3(o.target.x, o.target.y ?? 0, o.target.z), yaw: o.yaw, pitch: o.pitch, dist: o.dist }; this.orbit.target.y = this.groundAt(this.orbit.target.x, this.orbit.target.z); const to = this.orbitPose(this.orbit); if (ms) this.transition(to, ms, label); else { this.tween = null; this.pose = to; this.applyPose(); } }
  transition(to, ms, label) { this.tween = { from: { ...this.pose }, to, t0: performance.now(), ms, label, frames: [] }; }
  stepTween(now) { const tw = this.tween; if (!tw) return; const k = Math.min(1, (now - tw.t0) / tw.ms); const e = ease(k); const a = tw.from, b = tw.to; this.pose = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, z: a.z + (b.z - a.z) * e, yaw: a.yaw + wrap(b.yaw - a.yaw) * e, pitch: a.pitch + (b.pitch - a.pitch) * e }; this.applyPose(); if (k >= 1) this.tween = null; }
  ray(px, py) { const r = this.canvas.getBoundingClientRect(); const v = new THREE.Vector3(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1, 0.5).unproject(this.camera).sub(this.camera.position).normalize(); return { o: this.camera.position.clone(), d: v }; }
  ground(px, py) { const { o, d } = this.ray(px, py); if (d.y > -1e-3) return null; let y = 0; let p = null; for (let k = 0; k < 4; k++) { const t = (y - o.y) / d.y; p = { x: o.x + d.x * t, z: o.z + d.z * t }; y = this.groundAt(p.x, p.z); } return p; }
  panPx(dx, dy) { const o = this.orbit; const s = (o.dist * Math.tan((this.camera.fov * DEG) / 2) * 2) / this.canvas.clientHeight; const rx = Math.cos(o.yaw), rz = Math.sin(o.yaw), fx = Math.sin(o.yaw), fz = -Math.cos(o.yaw); const k = this.mode === 'world' ? 1 : 1 / Math.max(0.35, Math.abs(Math.sin(o.pitch)));
    o.target.x = clamp(o.target.x - rx * dx * s + fx * dy * s * k, -300, WORLD + 300); o.target.z = clamp(o.target.z - rz * dx * s + fz * dy * s * k, -300, WORLD + 300); o.target.y = this.groundAt(o.target.x, o.target.z); this.tween = null; this.pose = this.orbitPose(o); this.applyPose(); }
  rotatePx(dx, dy) { const o = this.orbit; o.yaw = wrap(o.yaw + dx * 0.005); o.pitch = clamp(o.pitch - dy * 0.004, -89.5 * DEG, -10 * DEG); this.tween = null; this.pose = this.orbitPose(o); this.applyPose(); }
  zoom(delta, at) { const o = this.orbit; const old = o.dist; o.dist = clamp(o.dist * Math.exp(delta * 0.0012), this.mode === 'world' ? 300 : 70, 9500); if (at) { const k = 1 - o.dist / old; o.target.x += (at.x - o.target.x) * k; o.target.z += (at.z - o.target.z) * k; o.target.y = this.groundAt(o.target.x, o.target.z); } this.tween = null; this.pose = this.orbitPose(o); this.applyPose(); }
  look(dx, dy) { this.pose.yaw = wrap(this.pose.yaw + dx * 0.0035); this.pose.pitch = clamp(this.pose.pitch - dy * 0.0035, -75 * DEG, 55 * DEG); this.applyPose(); }
  stepWalk(dt, blocked, surfaceY = null) { // surfaceY(x, z): optional walk surface (bridge decks); default is ground clamped to 0
    const k = this.walk.keys; const f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0), s = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const max = k.has('ShiftLeft') || k.has('ShiftRight') ? 18 : 6; const y = this.pose.yaw; let tx = Math.sin(y) * f + Math.cos(y) * s, tz = -Math.cos(y) * f + Math.sin(y) * s; const l = Math.hypot(tx, tz); if (l) { tx = (tx / l) * max; tz = (tz / l) * max; }
    const a = Math.min(1, 10 * dt); const v = this.walk.vel; v[0] += (tx - v[0]) * a; v[1] += (tz - v[1]) * a; if (Math.hypot(v[0], v[1]) < 0.02 && !l) { v[0] = v[1] = 0; return false; }
    let nx = this.pose.x + v[0] * dt, nz = this.pose.z + v[1] * dt; if (blocked(nx, nz)) { if (!blocked(nx, this.pose.z)) nz = this.pose.z; else if (!blocked(this.pose.x, nz)) nx = this.pose.x; else { nx = this.pose.x; nz = this.pose.z; v[0] = v[1] = 0; } }
    this.pose.x = nx; this.pose.z = nz; const ty = (surfaceY ? surfaceY(nx, nz) : Math.max(this.groundAt(nx, nz), 0)) + 1.7; this.pose.y += (ty - this.pose.y) * Math.min(1, 12 * dt); this.applyPose(); return true;
  }
  footprint() { const out = []; const v = new THREE.Vector3(); const cam = this.camera; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.set(a, b, 0.5).unproject(cam).sub(cam.position).normalize(); const cap = this.mode === 'explore' ? 400 : 9000; if (v.y < -0.02) { const t = Math.min((0 - cam.position.y) / v.y, cap); out.push([cam.position.x + v.x * t, cam.position.z + v.z * t]); } else { const h = Math.hypot(v.x, v.z) || 1; out.push([cam.position.x + (v.x / h) * cap, cam.position.z + (v.z / h) * cap]); } } return out; }
  frame(now, blocked, surfaceY = null) {
    const dt = Math.min(0.1, (now - this.last) / 1000); const iv = now - this.last; this.last = now; this.stepTween(now); if (this.mode === 'explore' && !this.tween) this.stepWalk(dt, blocked, surfaceY);
    const t = this.now(); for (const m of Object.values(this.mats)) m.uniforms.uTime.value = t; this.mats.terrain.uniforms.uGrid.value = this.gridOn ? 1 : 0;
    const waterTime = this.reducedMotion.matches ? 0 : this.simClock ?? t; // PWB time control drives the water when set
    this.mats.terrain.uniforms.uWaterTime.value = this.mats.road.uniforms.uWaterTime.value = this.sea.mat.uniforms.uWaterTime.value = waterTime;
    this.mats.terrain.uniforms.uIslandRise.value = this.islandRise(t); this.harbors.visible = this.islandRise(t) > 0.95;
    const risen = this.harbors.visible; for (const [k, p] of Object.entries(this.pools)) if (p.obj) p.obj.visible = risen && !(k === 'furniture' && this.mode === 'world');
    if (risen !== this.risen) { this.risen = risen; if (this.scatter) { if (risen) this.syncViewLOD(true); else for (const M of this.scatter) M.visible = false; } } // ZFIGHT-01: committed roads / plates / buildings wait for the rising terrain instead of being crossed by it
    const target = this.mode === 'explore' ? this.walkSunTarget.set(this.pose.x, this.pose.y - 1.7, this.pose.z) : this.orbit.target;
    aimSun(this.sun, target, this.mode === 'world' ? 2400 : 650);
    if (this.shadowTime <= this.pools.building.lastBirth + 1.2) this.sun.shadow.needsUpdate = true;
    this.shadowTime = t;
    this.wind.present(this.islandRise(t) > 0.95, this.canvas.height / (2 * Math.tan(this.camera.fov * DEG / 2)));
    this.sun.castShadow = !(this.wind.on && this.wind.mode === 'rain');
    const r0 = performance.now(); this.renderer.render(this.scene, this.camera); this.frames.push([iv, performance.now() - r0]); if (this.frames.length > 6000) this.frames.splice(0, 1000);
    const ri = this.renderer.info.render, P = this.perf; P.calls = ri.calls; P.triangles = ri.triangles; P.points = ri.points; P.lines = ri.lines; // this frame, shadow pass included
  }
  // ---------- PWB Shader & Visual Debug Lab ----------
  // Switching only writes uniforms / the wireframe flag on the shared materials: no geometry is rebuilt, nothing in the World changes.
  setVizMode(name) {
    if (!(name in VIZ_MODES)) return this.viz.mode; this.viz.mode = name; const v = VIZ_MODES[name], wire = name === 'wireframe';
    for (const key of ['terrain', 'building', 'plate']) { const m = this.mats[key]; m.uniforms.uVizMode.value = v; m.wireframe = wire; }
    return name;
  }
  // DNA Blend field: one entry per founded origin, { x, z, color: '#rrggbb' } (render-only copy of S.origins)
  setDnaField(list) {
    const n = Math.min(DNA_MAX, list.length); const c = new THREE.Color();
    for (const key of ['terrain', 'building', 'plate']) { const u = this.mats[key].uniforms; u.uDnaN.value = n;
      for (let i = 0; i < n; i++) { u.uDnaP.value[i].set(list[i].x, 0, list[i].z); c.set(list[i].color); u.uDnaC.value[i].set(c.r, c.g, c.b); } }
    this.viz.dna = n;
  }
  // ---------- PWB Agent Vision (render-only, OFF by default): one pre-allocated LineSegments buffer ----------
  // Per agent 12 segments: a perception wedge (two rays + a 6-segment arc) whose radius is the agent's lane look-ahead
  // (agents.js AGENTS.lookahead) coloured by its yield cause, a velocity arrow (1.2 s of travel) and a state stem, both in
  // the FSM state colour. Drawn at the same cartographic marker scale as the agent models.
  setAgentVision(list, on, lookahead = [4, 16, 14]) {
    const SEG = 12, CAP = 300;
    if (!this.vision) { const g = new THREE.BufferGeometry(); const pos = new THREE.BufferAttribute(new Float32Array(CAP * SEG * 6), 3).setUsage(THREE.DynamicDrawUsage), col = new THREE.BufferAttribute(new Float32Array(CAP * SEG * 6), 3).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('position', pos); g.setAttribute('color', col); g.setDrawRange(0, 0);
      this.vision = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }));
      this.vision.name = 'agentVision'; this.vision.frustumCulled = false; this.vision.renderOrder = 8; this.scene.add(this.vision); this.visionCount = 0; this.visionYield = 0;
      // translucent filled wedge under each outline (6 fan triangles per agent), same pre-allocated, write-only pattern
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CAP * 18 * 3), 3).setUsage(THREE.DynamicDrawUsage)); fg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(CAP * 18 * 3), 3).setUsage(THREE.DynamicDrawUsage)); fg.setDrawRange(0, 0);
      this.visionFill = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.26, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
      this.visionFill.name = 'agentVisionFill'; this.visionFill.frustumCulled = false; this.visionFill.renderOrder = 7; this.scene.add(this.visionFill); }
    const V = this.vision, Fm = this.visionFill; V.visible = Fm.visible = on; if (!on) { this.visionCount = 0; return; }
    const P = V.geometry.attributes.position.array, Cc = V.geometry.attributes.color.array, FP = Fm.geometry.attributes.position.array, FC = Fm.geometry.attributes.color.array; let v = 0, n = 0, y = 0, f = 0;
    const vtx = (px, h, pz, rgb) => { const b = f * 3; FP[b] = px; FP[b + 1] = h; FP[b + 2] = pz; FC[b] = rgb[0]; FC[b + 1] = rgb[1]; FC[b + 2] = rgb[2]; f++; };
    const tri = (x0, z0, x1, z1, x2, z2, h, rgb) => { vtx(x0, h, z0, rgb); vtx(x1, h, z1, rgb); vtx(x2, h, z2, rgb); };
    const k = this.mode === 'explore' ? 1 : clamp(this.camera.position.distanceTo(this.orbit.target) / 240, 1, 7);
    const cx = this.mode === 'explore' ? this.pose.x : this.orbit.target.x, cz = this.mode === 'explore' ? this.pose.z : this.orbit.target.z, R = this.mode === 'explore' ? 260 : Math.max(320, this.orbit.dist * 1.3);
    const put = (x0, y0, z0, x1, y1, z1, rgb) => { const b = v * 3; P[b] = x0; P[b + 1] = y0; P[b + 2] = z0; P[b + 3] = x1; P[b + 4] = y1; P[b + 5] = z1; Cc[b] = Cc[b + 3] = rgb[0]; Cc[b + 1] = Cc[b + 4] = rgb[1]; Cc[b + 2] = Cc[b + 5] = rgb[2]; v += 2; };
    for (let i = 0; i < list.length && n < CAP; i++) { const a = list[i]; if (Math.abs(a.x - cx) > R || Math.abs(a.z - cz) > R) continue; n++; if (a.yielding) y++;
      const sc = a.mode === 0 ? Math.min(k, 3.5) : Math.min(k, 3); const hx = Math.sin(a.yaw), hz = -Math.cos(a.yaw); const y0 = a.y + (k - 1) * 0.25 + 0.35 * sc;
      const L = lookahead[a.mode] * sc, half = VISION_HALF[a.mode], yc = VISION_YIELD[a.yielding ?? 'clear'] ?? VISION_YIELD.clear, fc = VISION_FSM[a.state] ?? VISION_FSM[0];
      const ang = Math.atan2(hz, hx); let px = a.x + Math.cos(ang - half) * L, pz = a.z + Math.sin(ang - half) * L;
      put(a.x, y0, a.z, px, y0, pz, yc);
      for (let s = 1; s <= 6; s++) { const t = ang - half + (2 * half * s) / 6; const qx = a.x + Math.cos(t) * L, qz = a.z + Math.sin(t) * L; put(px, y0, pz, qx, y0, qz, yc); tri(a.x, a.z, px, pz, qx, qz, y0, yc); px = qx; pz = qz; }
      put(a.x, y0, a.z, px, y0, pz, yc);
      const len = Math.max(a.v * 1.2, 0.05) * sc, ex = a.x + hx * len, ez = a.z + hz * len, hl = Math.min(len * 0.35, 1.6 * sc), ya = y0 + 0.1 * sc; // velocity arrow (1.2 s ahead)
      put(a.x, ya, a.z, ex, ya, ez, fc); put(ex, ya, ez, ex - (hx * 0.94 - hz * 0.34) * hl, ya, ez - (hz * 0.94 + hx * 0.34) * hl, fc); put(ex, ya, ez, ex - (hx * 0.94 + hz * 0.34) * hl, ya, ez - (hz * 0.94 - hx * 0.34) * hl, fc);
      put(a.x, a.y + 1.9 * sc, a.z, a.x, a.y + 3.4 * sc, a.z, fc); } // FSM state stem above the model
    const FG = Fm.geometry; FG.setDrawRange(0, f); FG.attributes.position.addUpdateRange(0, f * 3); FG.attributes.position.needsUpdate = true; FG.attributes.color.addUpdateRange(0, f * 3); FG.attributes.color.needsUpdate = true;
    V.geometry.setDrawRange(0, v); V.geometry.attributes.position.addUpdateRange(0, v * 3); V.geometry.attributes.position.needsUpdate = true; V.geometry.attributes.color.addUpdateRange(0, v * 3); V.geometry.attributes.color.needsUpdate = true;
    this.visionCount = n; this.visionYield = y;
  }
  // ---------- G2 behavior-first agents, M2 3D models: one InstancedMesh per model part (render-only) ----------
  // M2 replaces the flat chevron with three low-poly 3D models, all nose toward local -z (the agent's heading), true size
  // in metres: vehicle 3.8 x 1.7 x 1.45 m (chassis + setback cabin + 4 wheels), pedestrian 1.75 m (legs + torso + head),
  // canal boat 5.4 x 1.8 m (tapered-bow hull + raised canopy). Body parts take the per-agent colour (pedestrians by FSM
  // state, vehicles and boats by mode, amber when yielding); glass, wheels, heads and canopies keep fixed tones.
  // `agentMesh` stays as a read-only view (visible, count, instanceMatrix.array in list order) for the older scripts.
  ensureAgents(cap) {
    if (this.agentParts && this.agentCap >= cap) return;
    if (this.agentParts) for (const M of this.agentParts) { this.scene.remove(M); M.geometry.dispose(); }
    const col = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
    const paint = (g, rgb) => {
      const n = g.getAttribute('position').count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { a[i * 3] = rgb[0]; a[i * 3 + 1] = rgb[1]; a[i * 3 + 2] = rgb[2]; }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
    };
    const box = (w, h, l, x, y, z, rgb = [1, 1, 1], rx = 0) => {
      const g = new THREE.BoxGeometry(w, h, l);
      if (rx) g.rotateX(rx);
      g.translate(x, y + h / 2, z);
      return paint(g.index ? g.toNonIndexed() : g, rgb);
    };
    const cyl = (rt, rb, h, seg, x, y, z, rgb = [1, 1, 1], rx = 0, ry = 0, rz = 0) => {
      const g = new THREE.CylinderGeometry(rt, rb, h, seg);
      if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
      g.translate(x, y, z);
      return paint(g.index ? g.toNonIndexed() : g, rgb);
    };
    const sph = (r, x, y, z, rgb = [1, 1, 1], sx = 1, sy = 1, sz = 1) => {
      const g = new THREE.SphereGeometry(r, 10, 8);
      g.scale(sx, sy, sz); g.translate(x, y, z);
      return paint(g.index ? g.toNonIndexed() : g, rgb);
    };
    const merge = (...gs) => {
      const pos = [], nor = [], clr = [];
      for (const g0 of gs) {
        const g = g0.index ? g0.toNonIndexed() : g0;
        pos.push(...g.getAttribute('position').array);
        nor.push(...g.getAttribute('normal').array);
        const ca = g.getAttribute('color');
        if (ca) clr.push(...ca.array); else for (let i = 0; i < g.getAttribute('position').count; i++) clr.push(1, 1, 1);
      }
      const m = new THREE.BufferGeometry();
      m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      m.setAttribute('color', new THREE.Float32BufferAttribute(clr, 3));
      return m;
    };
    const C_GLASS = col('#84c8e8'), C_TIRE = col('#1c1e22'), C_RIM = col('#e4e7eb'), C_BUMP = col('#2b2f36');
    const C_HEAD = col('#fff3b0'), C_TAIL = col('#e63946'), C_GRILLE = col('#aeb6bf'), C_DARK = col('#24272d');
    const carWheels = (xs, zs, r = 0.32, w = 0.22) => {
      const gs = [];
      for (const x of xs) for (const z of zs) {
        gs.push(cyl(r, r, w, 10, x, r, z, C_TIRE, 0, 0, Math.PI / 2));
        gs.push(cyl(r * 0.56, r * 0.56, w + 0.02, 8, x, r, z, C_RIM, 0, 0, Math.PI / 2));
      }
      return gs;
    };
    const carLightsAndBumpers = (w, hw, zFront, zRear, yLight = 0.56) => [
      box(w + 0.06, 0.14, 0.14, 0, 0.24, zFront, C_BUMP),
      box(w + 0.06, 0.14, 0.14, 0, 0.24, zRear, C_BUMP),
      box(w * 0.44, 0.18, 0.08, 0, 0.38, zFront + 0.01, C_GRILLE),
      box(0.24, 0.14, 0.08, -hw + 0.24, yLight, zFront + 0.01, C_HEAD),
      box(0.24, 0.14, 0.08, hw - 0.24, yLight, zFront + 0.01, C_HEAD),
      box(0.26, 0.12, 0.08, -hw + 0.25, yLight, zRear - 0.01, C_TAIL),
      box(0.26, 0.12, 0.08, hw - 0.25, yLight, zRear - 0.01, C_TAIL),
    ];

    // 4 Vehicle archetypes (Images 1 & 2): 0 = sedan, 1 = taxi, 2 = bus, 3 = van
    const sedanPaint = merge(box(1.74, 0.56, 3.82, 0, 0.28, 0), box(1.50, 0.54, 1.85, 0, 0.84, 0.25));
    const sedanDetail = merge(
      ...carWheels([0.78, -0.78], [-1.18, 1.18], 0.32),
      ...carLightsAndBumpers(1.74, 0.87, -1.91, 1.91, 0.52),
      box(1.36, 0.44, 0.14, 0, 0.88, -0.66, C_GLASS, -0.28),
      box(1.36, 0.42, 0.14, 0, 0.88, 1.16, C_GLASS, 0.24),
      box(1.54, 0.38, 1.46, 0, 0.90, 0.25, C_GLASS)
    );
    const taxiPaint = merge(box(1.74, 0.58, 3.86, 0, 0.28, 0), box(1.50, 0.56, 1.92, 0, 0.86, 0.22));
    const taxiDetail = merge(
      ...carWheels([0.78, -0.78], [-1.18, 1.18], 0.32),
      ...carLightsAndBumpers(1.74, 0.87, -1.93, 1.93, 0.54),
      box(1.36, 0.46, 0.14, 0, 0.90, -0.72, C_GLASS, -0.26),
      box(1.54, 0.40, 1.52, 0, 0.92, 0.22, C_GLASS),
      box(0.56, 0.18, 0.26, 0, 1.42, 0.15, col('#fff4b8')),
      box(0.60, 0.05, 0.30, 0, 1.40, 0.15, C_DARK)
    );
    const busPaint = merge(box(2.04, 0.62, 5.45, 0, 0.34, 0), box(2.00, 1.25, 4.45, 0, 0.96, 0.46), box(1.94, 0.55, 0.95, 0, 0.36, -2.28));
    const busWindows = [];
    for (let k = -1.3; k <= 2.3; k += 0.72) busWindows.push(box(2.04, 0.56, 0.52, 0, 1.38, k, C_GLASS));
    const busDetail = merge(
      ...carWheels([0.92, -0.92], [-1.65, 1.65], 0.38, 0.26),
      ...carLightsAndBumpers(2.04, 1.02, -2.75, 2.72, 0.62),
      box(1.82, 0.68, 0.14, 0, 1.34, -1.78, C_GLASS, -0.14),
      box(1.05, 0.22, 0.14, 0, 2.02, -1.78, C_DARK),
      ...busWindows
    );
    const vanPaint = merge(box(1.84, 0.60, 4.25, 0, 0.30, 0), box(1.80, 1.05, 3.35, 0, 0.90, 0.40));
    const vanDetail = merge(
      ...carWheels([0.84, -0.84], [-1.30, 1.30], 0.34, 0.24),
      ...carLightsAndBumpers(1.84, 0.92, -2.13, 2.12, 0.56),
      box(1.62, 0.58, 0.14, 0, 1.10, -1.28, C_GLASS, -0.18),
      box(1.84, 0.50, 0.95, 0, 1.14, -0.72, C_GLASS),
      box(0.84, 0.14, 0.26, 0, 1.95, -0.70, col('#3b82f6'))
    );

    // 4 Pedestrian / Agent archetypes (Images 3 & 4 + Flavor Clash modular head/hair/hat/jacket/backpack)
    const C_SKIN1 = col('#f2c7a5'), C_SKIN2 = col('#e4b087'), C_SKIN3 = col('#74b9ff');
    const C_PANTS1 = col('#2b3642'), C_PANTS2 = col('#38485a'), C_PANTS3 = col('#a8b4c0');
    const C_SHOE = col('#222429'), C_SOLE = col('#eef1f4'), C_HAIR1 = col('#543828'), C_HAIR2 = col('#d6923c');
    const pedBase = (pantsRgb, shoeRgb, armRaise = 0) => [
      box(0.15, 0.12, 0.24, 0.11, 0, -0.02, shoeRgb), box(0.15, 0.12, 0.24, -0.11, 0, -0.02, shoeRgb),
      box(0.15, 0.04, 0.25, 0.11, 0, -0.02, C_SOLE), box(0.15, 0.04, 0.25, -0.11, 0, -0.02, C_SOLE),
      cyl(0.08, 0.07, 0.70, 8, 0.11, 0.47, 0, pantsRgb), cyl(0.08, 0.07, 0.70, 8, -0.11, 0.47, 0, pantsRgb),
      cyl(0.06, 0.05, 0.46, 8, 0.29, 1.14 + armRaise * 0.12, -armRaise * 0.12, C_SKIN1, armRaise),
      cyl(0.06, 0.05, 0.46, 8, -0.29, 1.14 - armRaise * 0.08, armRaise * 0.08, C_SKIN1, -armRaise * 0.6),
    ];
    const pedHead = (skinRgb, hatGeo) => [
      sph(0.17, 0, 1.59, 0, skinRgb, 1, 1.06, 0.98),
      sph(0.025, -0.055, 1.60, -0.155, C_DARK), sph(0.025, 0.055, 1.60, -0.155, C_DARK),
      ...hatGeo,
    ];
    // 0: Parka walker (Image 3 fur collar + jacket + swept hair)
    const p0Paint = merge(box(0.46, 0.58, 0.28, 0, 0.82, 0), cyl(0.075, 0.065, 0.36, 8, 0.29, 1.20, 0), cyl(0.075, 0.065, 0.36, 8, -0.29, 1.20, 0));
    const p0Detail = merge(...pedBase(C_PANTS1, C_SHOE, 0.15), cyl(0.21, 0.23, 0.11, 10, 0, 1.42, 0.02, col('#cbb59d')),
      ...pedHead(C_SKIN1, [sph(0.175, 0, 1.67, 0.02, C_HAIR1, 1.02, 0.72, 1.05)]));
    // 1: Sporty hoodie / runner (Image 3 swinging arms + white inner shirt)
    const p1Paint = merge(box(0.44, 0.54, 0.26, 0, 0.84, 0), cyl(0.07, 0.06, 0.34, 8, 0.28, 1.20, -0.05, [1, 1, 1], 0.4), cyl(0.07, 0.06, 0.34, 8, -0.28, 1.16, 0.04, [1, 1, 1], -0.25));
    const p1Detail = merge(...pedBase(C_PANTS3, C_SHOE, 0.45), box(0.16, 0.50, 0.27, 0, 0.85, -0.01, col('#f4f5f7')),
      ...pedHead(C_SKIN2, [sph(0.175, 0, 1.68, 0.01, C_HAIR2, 1.02, 0.74, 1.02), sph(0.07, 0, 1.76, 0.12, C_HAIR2)]));
    // 2: Flavor Clash delivery courier (Image 4 yellow delivery backpack + sun hat)
    const p2Paint = merge(box(0.44, 0.54, 0.26, 0, 0.84, 0), cyl(0.07, 0.06, 0.34, 8, 0.28, 1.18, 0), cyl(0.07, 0.06, 0.34, 8, -0.28, 1.18, 0));
    const p2Detail = merge(...pedBase(C_PANTS2, col('#e6b800'), 0.1), box(0.38, 0.46, 0.22, 0, 0.90, 0.22, col('#f2c12e')),
      ...pedHead(C_SKIN3, [cyl(0.28, 0.30, 0.04, 12, 0, 1.70, 0, col('#e8dec8')), cyl(0.16, 0.19, 0.12, 10, 0, 1.76, 0, col('#e8dec8'))]));
    // 3: Stylized toy character (Image 4 playful costume + cap/crown)
    const p3Paint = merge(box(0.46, 0.56, 0.28, 0, 0.82, 0), cyl(0.07, 0.06, 0.34, 8, 0.29, 1.18, 0), cyl(0.07, 0.06, 0.34, 8, -0.29, 1.18, 0));
    const p3Detail = merge(...pedBase(C_PANTS1, col('#e65c4f'), 0.2),
      ...pedHead(C_SKIN1, [cyl(0.17, 0.17, 0.14, 10, 0, 1.75, 0, col('#f4b925')), box(0.20, 0.04, 0.16, 0, 1.69, -0.14, col('#e63946'))]));

    // boat: 5.4 m hull, beam 1.8 m, bow tapers over the front 1.5 m to a point at -2.7 m; canopy 1.2 x 1.4 x 0.7 m aft
    const hs = new THREE.Shape(); hs.moveTo(-0.9, 2.7); hs.lineTo(0.9, 2.7); hs.lineTo(0.9, -1.2); hs.lineTo(0, -2.7); hs.lineTo(-0.9, -1.2); hs.closePath();
    const hull = paint(new THREE.ExtrudeGeometry(hs, { depth: 0.55, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, 0.55, 0), [1, 1, 1]); // ExtrudeGeometry is already non-indexed
    const canopy = merge(box(1.3, 0.08, 2.0, 0, 1.2, 0.9), box(0.08, 0.65, 0.08, 0.6, 0.55, 0), box(0.08, 0.65, 0.08, -0.6, 0.55, 0), box(0.08, 0.65, 0.08, 0.6, 0.55, 1.8), box(0.08, 0.65, 0.08, -0.6, 0.55, 1.8), box(1.2, 0.35, 0.9, 0, 0.55, 1.2));
    const lit = this._agentMat ?? (this._agentMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true }));
    // [geometry, mode, variant (-1 = all), fixed colour or null (= agent colour)]
    const parts = [
      [sedanPaint, 1, 0, null], [sedanDetail, 1, 0, '#ffffff'],
      [taxiPaint, 1, 1, null], [taxiDetail, 1, 1, '#ffffff'],
      [busPaint, 1, 2, null], [busDetail, 1, 2, '#ffffff'],
      [vanPaint, 1, 3, null], [vanDetail, 1, 3, '#ffffff'],
      [p0Paint, 0, 0, null], [p0Detail, 0, 0, '#ffffff'],
      [p1Paint, 0, 1, null], [p1Detail, 0, 1, '#ffffff'],
      [p2Paint, 0, 2, null], [p2Detail, 0, 2, '#ffffff'],
      [p3Paint, 0, 3, null], [p3Detail, 0, 3, '#ffffff'],
      [hull, 2, -1, null], [canopy, 2, -1, '#efe9dc'],
    ];
    this.agentCap = cap; this.agentParts = parts.map(([g, mode, variant, fixed]) => {
      const M = new THREE.InstancedMesh(g, lit, cap); M.count = 0; M.frustumCulled = false; M.renderOrder = 6;
      M.instanceMatrix.setUsage(THREE.DynamicDrawUsage); M.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      M.userData = { mode, variant, fixed: fixed ? new THREE.Color(fixed) : null }; this.scene.add(M); return M;
    });
    this._agentAll = new Float32Array(cap * 16); const view = this;
    this.agentMesh = { visible: false, count: 0, get instanceMatrix() { return { array: view._agentAll }; } };
  }
  setAgents(list, on) {
    this.ensureAgents(Math.max(64, list.length)); this.agentMesh.visible = on; for (const M of this.agentParts) M.visible = on;
    if (!on) { if (this.wakeMesh) this.wakeMesh.visible = false; if (this.headlightMesh) this.headlightMesh.visible = false; return; }
    // cartographic marker scale: true size in Explore, enlarged with camera distance in City / World so the model stays legible
    const k = this.mode === 'explore' ? 1 : clamp(this.camera.position.distanceTo(this.orbit.target) / 240, 1, 7); const o = this._ao ?? (this._ao = new THREE.Object3D()); const c = this._ac ?? (this._ac = new THREE.Color());
    const PED = [0x3b424c, 0xd63838, 0xd48b28, 0x2f6b4f, 0x4361ee, 0x7b2cbf];
    const VEH_BY_V = [[0xd64550, 0x3b82f6, 0x4ea8de, 0xe76f51, 0x264653], [0xf4b925], [0xf5b82e, 0xe67e22, 0x2a9d8f], [0x4a607a, 0xedf0f4, 0xc85a44]];
    const BOAT = 0x1f4e6e, YIELD = 0xc2741f; const n = this.agentParts.map(() => 0);
    for (let i = 0; i < list.length; i++) {
      const a = list[i]; const sc = a.mode === 0 ? Math.min(k, 3.5) : Math.min(k, 3);
      const v = (a.id ?? i) & 3;
      o.position.set(a.x, a.y + (k - 1) * 0.25, a.z); o.rotation.set(0, -a.yaw, 0); o.scale.setScalar(sc); o.updateMatrix(); o.matrix.toArray(this._agentAll, i * 16);
      if (a.yielding) c.setHex(YIELD);
      else if (a.mode === 0) c.setHex(PED[(a.id ?? i + a.state) % PED.length]);
      else if (a.mode === 1) { const pal = VEH_BY_V[v]; c.setHex(pal[(a.id ?? i) % pal.length]); }
      else c.setHex(BOAT);
      for (let p = 0; p < this.agentParts.length; p++) {
        const M = this.agentParts[p];
        if (M.userData.mode !== a.mode || (M.userData.variant >= 0 && M.userData.variant !== v)) continue;
        M.setMatrixAt(n[p], o.matrix); M.setColorAt(n[p], M.userData.fixed ?? c); n[p]++;
      }
    }
    this.agentParts.forEach((M, p) => { M.count = n[p]; M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true; }); this.agentMesh.count = list.length;
    this.setHeadlights(list, k);
    this.setWakes(list, k);
  }
  // Translucent warm headlight beams projected ahead of vehicles in Rain / Coastal Fog
  setHeadlights(list, k) {
    const show = this.wind?.on && (this.wind.mode === 'rain' || this.wind.mode === 'fog');
    if (!this.headlightMesh) {
      const p = [];
      for (const sx of [-0.55, 0.55]) {
        p.push(sx - 0.14, 0.35, -1.9, sx - 1.35, 0.08, -7.8, sx + 1.35, 0.08, -7.8);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      const m = new THREE.MeshBasicMaterial({ color: 0xffe49e, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide });
      this.headlightMesh = new THREE.InstancedMesh(g, m, 256); this.headlightMesh.frustumCulled = false; this.headlightMesh.renderOrder = 5;
      this.headlightMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(this.headlightMesh);
    }
    if (!show) { this.headlightMesh.visible = false; return; }
    const o = this._ho ?? (this._ho = new THREE.Object3D()); let n = 0;
    for (const a of list) {
      if (a.mode !== 1 || n >= 256) continue;
      const sc = Math.min(k, 3);
      o.position.set(a.x, a.y + (k - 1) * 0.25, a.z); o.rotation.set(0, -a.yaw, 0); o.scale.setScalar(sc); o.updateMatrix();
      this.headlightMesh.setMatrixAt(n++, o.matrix);
    }
    this.headlightMesh.count = n; this.headlightMesh.visible = n > 0; this.headlightMesh.instanceMatrix.needsUpdate = true;
  }
  // L1 (render-only): a Kelvin-style V wake (19.5 deg half-angle) trails each moving canal boat from its stern; its length
  // grows with the boat's speed. Flat, translucent, drawn just above the canal ribbon.
  setWakes(list, k) {
    if (!this.wakeMesh) {
      const t = Math.tan(19.5 * DEG), p = [];
      for (const s of [1, -1]) { const w0 = 0.035, w1 = 0.09; const A = [s * w0, 0, 0], B = [0, 0, 0], C2 = [s * (t + w1), 0, 1], D = [s * t, 0, 1]; p.push(...A, ...B, ...D, ...A, ...D, ...C2); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      const m = new THREE.MeshBasicMaterial({ color: 0xf1f5f3, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      this.wakeMesh = new THREE.InstancedMesh(g, m, 128); this.wakeMesh.frustumCulled = false; this.wakeMesh.renderOrder = 5; this.wakeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(this.wakeMesh); this.wakeCount = 0;
    }
    const W = this.wakeMesh, o = this._wo ?? (this._wo = new THREE.Object3D()); let n = 0;
    for (const a of list) { if (a.mode !== 2 || a.v < 0.4) continue; if (n >= 128) break;
      const sc = Math.min(k, 3), L = sc * (5.4 + 8 * Math.min(1, a.v / a.vMax)); // M2: starts at the 5.4 m hull's stern (+2.7 m)
      o.position.set(a.x, a.y + (k - 1) * 0.25 + 0.04, a.z); o.rotation.set(0, -a.yaw, 0); o.scale.set(1, 1, 1); o.translateZ(2.7 * sc); o.scale.set(L, 1, L); o.updateMatrix(); W.setMatrixAt(n++, o.matrix); }
    W.count = n; W.visible = n > 0; W.instanceMatrix.needsUpdate = true; this.wakeCount = n;
  }
  // ---------- G2 Debug Particle Layer (OFF by default): GPU-advected points along precomputed field vectors ----------
  // Each particle stores a start point, a field vector (dx, dz, length) and a colour; the vertex shader moves it along the
  // vector with its own phase, so the layer costs no CPU per frame. It is a debug instrument, never scenery.
  setDebugFlow(data) { // data: Float32Array stride 10: [x, y0, z, dx, dz, len, y1, r, g, b]
    if (this.flow) { this.scene.remove(this.flow); this.flow.geometry.dispose(); this.flow = null; } if (!data || !data.length) return;
    const n = data.length / 10; const pos = new Float32Array(n * 3), dir = new Float32Array(n * 4), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const b = i * 10; pos.set([data[b], data[b + 1], data[b + 2]], i * 3); dir.set([data[b + 3], data[b + 4], data[b + 5], data[b + 6]], i * 4); col.set([data[b + 7], data[b + 8], data[b + 9]], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aDir', new THREE.BufferAttribute(dir, 4)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.mats.flow ??= material(`attribute vec4 aDir; attribute vec3 color; uniform float uTime; varying vec3 vC; varying float vA;
      void main(){ float ph = fract(sin(dot(position.xz, vec2(12.9898, 78.233))) * 43758.5453); float f = fract(uTime * 0.45 + ph); vec3 p = position; p.x += aDir.x * aDir.z * f; p.z += aDir.y * aDir.z * f; p.y = mix(position.y, aDir.w, f) + 1.2;
        vC = color; vA = smoothstep(0.0, 0.15, f) * (1.0 - smoothstep(0.75, 1.0, f)); vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = clamp(2600.0 / -mv.z, 2.0, 7.0); gl_Position = projectionMatrix * mv; }`,
    `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; if (dot(d, d) > 0.25) discard; gl_FragColor = vec4(vC, 0.9 * vA); }`, { transparent: true, depthWrite: false });
    this.flow = new THREE.Points(g, this.mats.flow); this.flow.frustumCulled = false; this.flow.renderOrder = 7; this.scene.add(this.flow);
  }
  // ---------- G2 / I1 Class 06 scatter: one InstancedMesh per object part, rebuilt from the visible site list ----------
  // kinds: 0 boulder, 1 shrub, 2 reed tuft, 3 spreading forked oak, 4 ridge windmill (tower + cap + sails), and since O1:
  // 5 layered pine, 6 silver birch, 7 blossom tree, 8 grass tuft. Every tree part stays inside SCATTER_FOOT_M[kind] per unit
  // scale (oak 2.3, pine 1.6, birch 1.4, blossom 1.95 m) so the urban clearance audit keeps holding.
  setScatter(sites, idx) { // sites: Float32Array stride 10 (see core/mesh.js SCATTER_STRIDE); idx: indices of visible sites
    const KINDS = 9; const total = new Array(KINDS).fill(0); for (let b = 3; b < sites.length; b += 10) total[sites[b]]++;
    if (this.scatter && total.some((v, k) => v > this.scatterCap[k])) { for (const M of this.scatter) { this.scene.remove(M); M.dispose(); } this.scatter = null; }
    if (!this.scatter) {
      this.scatterCap = total.map(v => Math.max(64, v));
      const lit = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const merge = (...gs) => { const pos = [], nor = []; for (const g0 of gs) { const g = g0.index ? g0.toNonIndexed() : g0; pos.push(...g.getAttribute('position').array); nor.push(...g.getAttribute('normal').array); } const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return m; };
      const at = (g, x, y, z, sx = 1, sy = 1, sz = 1) => { g.scale(sx, sy, sz); g.translate(x, y, z); return g; };
      const rock = new THREE.IcosahedronGeometry(0.7, 0); rock.scale(1, 0.55, 0.85); rock.translate(0, 0.2, 0);
      const bush = new THREE.DodecahedronGeometry(0.9, 0); bush.scale(1, 0.8, 1); bush.translate(0, 0.55, 0);
      const blade = (a, h, ry = 0, r = 0.08) => { const b = new THREE.ConeGeometry(r, h, 3, 1); b.translate(0, h / 2, 0); b.rotateZ(a); if (ry) b.rotateY(ry); return b; };
      const reed = merge(blade(0, 1.36), blade(0.18, 1.2), blade(-0.2, 1.25), blade(0.14, 1.32, 1.9), blade(-0.12, 1.34, 4.1), blade(0.08, 1.4, 2.8)); // J1: slender clusters, 1.1-1.8 m tall after the site scale
      const grass = merge(blade(0, 0.62, 0, 0.07), blade(0.35, 0.5, 0.4, 0.06), blade(-0.38, 0.55, 1.3, 0.06), blade(0.3, 0.46, 2.5, 0.06), blade(-0.3, 0.58, 3.6, 0.06), blade(0.42, 0.42, 5.0, 0.05));
      // a limb: a tapered cylinder from the trunk at height y0, leaning by `lean` rad toward azimuth az, length len
      const limb = (y0, len, lean, az, r0, r1) => { const g = new THREE.CylinderGeometry(r1, r0, len, 4); g.translate(0, len / 2, 0); g.rotateZ(-lean); g.rotateY(az); g.translate(0, y0, 0); return g; };
      // 3-tier View-Dependent Tree Geometries (World = macro 1-polyhedron, City = stylized low-poly, Explore = Hero botanical)
      // 3 spreading forked oak
      const oakWoodCity = merge(at(new THREE.CylinderGeometry(0.17, 0.27, 1.9, 6), 0, 0.95, 0), limb(1.6, 1.7, 0.62, 0.3, 0.14, 0.08), limb(1.5, 1.5, 0.55, 3.4, 0.13, 0.07));
      const oakCrownCity = merge(at(new THREE.IcosahedronGeometry(1.35, 0), 0.15, 3.7, 0.05, 1, 0.82, 1), at(new THREE.IcosahedronGeometry(1.0, 0), 1.05, 3.15, -0.35, 1, 0.8, 1), at(new THREE.IcosahedronGeometry(0.95, 0), -0.95, 3.35, 0.45, 1, 0.85, 1));
      const oakTopCity = at(new THREE.IcosahedronGeometry(0.85, 0), -0.2, 4.45, -0.3, 1, 0.8, 1);
      const oakWoodHero = merge(
        at(new THREE.CylinderGeometry(0.18, 0.34, 2.1, 7), 0, 1.05, 0),
        limb(0.15, 0.55, 1.05, 0.4, 0.18, 0.08), limb(0.15, 0.55, 1.05, 2.5, 0.18, 0.08), limb(0.15, 0.55, 1.05, 4.6, 0.18, 0.08),
        limb(1.5, 1.85, 0.65, 0.3, 0.15, 0.07), limb(1.45, 1.75, 0.60, 2.4, 0.14, 0.07), limb(1.6, 1.65, 0.58, 4.4, 0.14, 0.07),
        limb(2.2, 1.35, 0.48, 1.2, 0.09, 0.04), limb(2.1, 1.30, 0.52, 3.8, 0.09, 0.04)
      );
      const oakCrownHero = merge(
        at(new THREE.IcosahedronGeometry(1.20, 1), 0.1, 3.8, 0.05, 1.08, 0.78, 1.08),
        at(new THREE.IcosahedronGeometry(0.95, 1), 1.15, 3.25, 0.32, 1.0, 0.76, 1.0),
        at(new THREE.IcosahedronGeometry(0.92, 1), -1.05, 3.35, 0.42, 1.0, 0.78, 1.0),
        at(new THREE.IcosahedronGeometry(0.88, 1), 0.25, 3.40, -1.05, 1.0, 0.76, 1.0),
        at(new THREE.IcosahedronGeometry(0.82, 1), -0.65, 3.70, -0.75, 1.0, 0.80, 1.0)
      );
      const oakTopHero = merge(
        at(new THREE.IcosahedronGeometry(0.88, 1), -0.15, 4.55, -0.1, 1.05, 0.78, 1.05),
        at(new THREE.IcosahedronGeometry(0.66, 1), 0.68, 4.25, 0.35, 1.0, 0.78, 1.0),
        at(new THREE.IcosahedronGeometry(0.62, 1), -0.62, 4.20, 0.40, 1.0, 0.78, 1.0)
      );
      const oakWoodWorld = at(new THREE.CylinderGeometry(0.18, 0.25, 1.6, 4), 0, 0.8, 0);
      const oakCrownWorld = at(new THREE.IcosahedronGeometry(1.65, 0), 0, 3.3, 0, 1, 0.85, 1);

      // 5 tall layered pine
      const pineWoodCity = at(new THREE.CylinderGeometry(0.11, 0.2, 2.6, 5), 0, 1.3, 0);
      const pineConesCity = merge(at(new THREE.ConeGeometry(1.5, 2.6, 7), 0, 2.3, 0), at(new THREE.ConeGeometry(1.15, 2.3, 7), 0, 3.75, 0));
      const pineTipCity = at(new THREE.ConeGeometry(0.78, 2.1, 7), 0, 5.35, 0);
      const pineWoodHero = merge(at(new THREE.CylinderGeometry(0.10, 0.24, 3.0, 6), 0, 1.5, 0), limb(0.12, 0.42, 1.0, 0.8, 0.14, 0.06), limb(0.12, 0.42, 1.0, 3.9, 0.14, 0.06));
      const pineConesHero = merge(
        at(new THREE.ConeGeometry(1.55, 2.0, 8), 0, 2.0, 0), at(new THREE.ConeGeometry(1.36, 1.9, 8), 0, 2.9, 0),
        at(new THREE.ConeGeometry(1.14, 1.8, 8), 0, 3.8, 0), at(new THREE.ConeGeometry(0.92, 1.7, 8), 0, 4.65, 0)
      );
      const pineTipHero = merge(at(new THREE.ConeGeometry(0.70, 1.6, 8), 0, 5.45, 0), at(new THREE.ConeGeometry(0.45, 1.3, 7), 0, 6.2, 0));
      const pineWoodWorld = at(new THREE.CylinderGeometry(0.12, 0.18, 1.6, 4), 0, 0.8, 0);
      const pineConesWorld = at(new THREE.ConeGeometry(1.45, 4.6, 5), 0, 3.6, 0);

      // 6 slender silver birch
      const birchWoodCity = merge(at(new THREE.CylinderGeometry(0.07, 0.12, 4.6, 5), 0, 2.3, 0), limb(2.6, 1.0, 0.45, 1.9, 0.05, 0.03));
      const birchBands = merge(...[0.7, 1.5, 2.4, 3.1].map((y, k) => at(new THREE.CylinderGeometry(0.115 - 0.01 * k, 0.12 - 0.01 * k, 0.12, 5), 0, y, 0)));
      const birchCrownCity = merge(at(new THREE.IcosahedronGeometry(0.8, 0), 0, 4.55, 0, 1, 1.75, 1), at(new THREE.IcosahedronGeometry(0.55, 0), 0.55, 3.55, -0.15, 1, 1.4, 1));
      const birchWoodHero = merge(at(new THREE.CylinderGeometry(0.07, 0.14, 4.8, 6), 0, 2.4, 0), limb(2.3, 1.2, 0.48, 1.8, 0.06, 0.03), limb(2.9, 1.0, 0.45, 4.4, 0.05, 0.03));
      const birchCrownHero = merge(
        at(new THREE.IcosahedronGeometry(0.76, 1), 0, 4.7, 0, 1, 1.55, 1),
        at(new THREE.IcosahedronGeometry(0.58, 1), 0.60, 3.7, -0.15, 1, 1.25, 1),
        at(new THREE.IcosahedronGeometry(0.52, 1), -0.45, 4.0, 0.35, 1, 1.20, 1)
      );
      const birchWoodWorld = at(new THREE.CylinderGeometry(0.08, 0.12, 2.0, 4), 0, 1.0, 0);
      const birchCrownWorld = at(new THREE.IcosahedronGeometry(0.95, 0), 0, 4.2, 0, 1, 1.8, 1);

      // 7 wild blossom tree
      const blossomWoodCity = merge(at(new THREE.CylinderGeometry(0.12, 0.2, 1.4, 5), 0, 0.7, 0), limb(1.2, 1.2, 0.7, 0.8, 0.1, 0.06), limb(1.25, 1.1, 0.6, 3.9, 0.1, 0.06));
      const blossomCrownCity = merge(at(new THREE.DodecahedronGeometry(1.15, 0), 0, 2.75, 0, 1, 0.72, 1), at(new THREE.DodecahedronGeometry(0.72, 0), 1.05, 2.45, 0.3, 1, 0.8, 1), at(new THREE.DodecahedronGeometry(0.7, 0), -0.85, 2.6, -0.65, 1, 0.8, 1));
      const blossomTopCity = at(new THREE.DodecahedronGeometry(0.62, 0), 0.2, 3.35, 0.15, 1, 0.8, 1);
      const blossomWoodHero = merge(at(new THREE.CylinderGeometry(0.13, 0.24, 1.5, 6), 0, 0.75, 0), limb(1.1, 1.35, 0.72, 0.7, 0.11, 0.05), limb(1.2, 1.25, 0.65, 2.9, 0.10, 0.05), limb(1.25, 1.15, 0.62, 4.9, 0.09, 0.05));
      const blossomCrownHero = merge(
        at(new THREE.IcosahedronGeometry(1.05, 1), 0, 2.8, 0, 1.08, 0.72, 1.08),
        at(new THREE.IcosahedronGeometry(0.78, 1), 1.0, 2.45, 0.35, 1, 0.78, 1),
        at(new THREE.IcosahedronGeometry(0.76, 1), -0.88, 2.55, -0.58, 1, 0.78, 1),
        at(new THREE.IcosahedronGeometry(0.68, 1), 0.15, 2.60, -0.92, 1, 0.78, 1)
      );
      const blossomTopHero = merge(at(new THREE.IcosahedronGeometry(0.68, 1), 0.18, 3.45, 0.15, 1.05, 0.76, 1.05), at(new THREE.IcosahedronGeometry(0.52, 1), -0.45, 3.25, 0.45, 1, 0.76, 1));
      const blossomWoodWorld = at(new THREE.CylinderGeometry(0.12, 0.18, 1.2, 4), 0, 0.6, 0);
      const blossomCrownWorld = at(new THREE.DodecahedronGeometry(1.45, 0), 0, 2.6, 0, 1, 0.76, 1);

      const tower = new THREE.CylinderGeometry(1.5, 2.3, 8, 8); tower.translate(0, 4, 0); const cap = new THREE.ConeGeometry(1.9, 2, 8); cap.translate(0, 9, 0);
      const sail = a => { const s = new THREE.BoxGeometry(0.5, 5.2, 0.08); s.translate(0, 2.8, 0); s.rotateZ(a); s.translate(0, 8.2, 2.1); return s; };
      const hub = new THREE.CylinderGeometry(0.25, 0.25, 0.7, 6); hub.rotateX(Math.PI / 2); hub.translate(0, 8.2, 1.9);
      const sails = merge(sail(0.3), sail(0.3 + Math.PI / 2), sail(0.3 + Math.PI), sail(0.3 + 1.5 * Math.PI), hub);
      // parts: [cityGeo, kind, fixed colour or null (= site tint), tint multiplier, worldGeo, exploreGeo]
      const parts = [[rock, 0, null], [bush, 1, null], [reed, 2, null], [grass, 8, null],
        [oakWoodCity, 3, '#6e5a47', 1, oakWoodWorld, oakWoodHero], [oakCrownCity, 3, null, 1, oakCrownWorld, oakCrownHero], [oakTopCity, 3, null, 1.12, oakCrownWorld, oakTopHero],
        [pineWoodCity, 5, '#4a3b2f', 1, pineWoodWorld, pineWoodHero], [pineConesCity, 5, null, 0.86, pineConesWorld, pineConesHero], [pineTipCity, 5, null, 1.05, pineConesWorld, pineTipHero],
        [birchWoodCity, 6, '#dcd9ce', 1, birchWoodWorld, birchWoodHero], [birchBands, 6, '#3c3833'], [birchCrownCity, 6, null, 1, birchCrownWorld, birchCrownHero],
        [blossomWoodCity, 7, '#6b5444', 1, blossomWoodWorld, blossomWoodHero], [blossomCrownCity, 7, null, 1, blossomCrownWorld, blossomCrownHero], [blossomTopCity, 7, null, 1.04, blossomCrownWorld, blossomTopHero],
        [tower, 4, null], [cap, 4, '#9c6f5a'], [sails, 4, '#5a5650']];
      this.scatter = parts.map(([g, kind, fixed, mul = 1, gWorld = g, gExplore = g]) => {
        const cap = this.scatterCap[kind]; const m = new THREE.InstancedMesh(g, lit, cap);
        m.count = 0; m.frustumCulled = false; m.castShadow = kind !== 2 && kind !== 8; m.receiveShadow = true;
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
        m.userData = { kind, fixed: fixed ? new THREE.Color(fixed) : null, mul, gWorld, gCity: g, gExplore };
        this.scene.add(m); return m;
      });
    }
    this._scatterSites = sites; this._scatterIdx = idx;
    this._lodMode = null; // force LOD geometry & visibility sync
    this.syncViewLOD(true);
    const vis = new Array(KINDS).fill(0);
    for (const i of idx) vis[sites[i * 10 + 3]]++;
    this.sun.shadow.needsUpdate = true;
    return { rocks: vis[0], bushes: vis[1], reeds: vis[2], trees: vis[3] + vis[5] + vis[6] + vis[7], windmills: vis[4], oaks: vis[3], pines: vis[5], birches: vis[6], blossoms: vis[7], grass: vis[8] };
  }
  syncViewLOD(force = false) {
    if (!this.scatter) return;
    const mode = this.mode;
    const cam = this.camera.position;
    const moved = !this._lodCam || Math.hypot(cam.x - this._lodCam.x, cam.z - this._lodCam.z) > 120;
    if (!force && this._lodMode === mode && (mode !== 'explore' || !moved)) return;
    this._lodMode = mode;
    if (mode === 'explore') this._lodCam = { x: cam.x, z: cam.z };
    // Toggle sub-pixel street furniture in World view to save GPU triangles
    if (this.pools?.furniture?.obj) this.pools.furniture.obj.visible = mode !== 'world' && this.risen !== false;
    const isWorld = mode === 'world', isExplore = mode === 'explore';
    if (this.terrain?.geometry && this._terrainIdxFull && this._terrainIdxWorld) {
      const want = isWorld ? this._terrainIdxWorld : this._terrainIdxFull;
      if (this.terrain.geometry.getIndex() !== want) { this.terrain.geometry.setIndex(want); this.sun.shadow.needsUpdate = true; }
      this.mats.terrain.uniforms.uLod.value = isWorld ? 1 : 0;
    }
    const sites = this._scatterSites, idx = this._scatterIdx;
    if (!sites || !idx) return;
    const o = new THREE.Object3D(), c = new THREE.Color(), cm = new THREE.Color();
    const byKind = Array.from({ length: 9 }, () => []);
    for (let k = 0; k < this.scatter.length; k++) {
      const M = this.scatter[k], u = M.userData;
      M.geometry = isWorld ? u.gWorld : isExplore ? u.gExplore : u.gCity;
      M.castShadow = !isWorld && u.kind !== 2 && u.kind !== 8;
      // Hide sub-pixel ground clutter (rocks, bushes, reeds, grass) in World view
      M.visible = this.risen !== false && (isWorld ? (u.kind >= 3 && u.kind <= 7) : isExplore ? true : (u.kind !== 8));
      byKind[u.kind].push(k);
    }
    const n = new Array(this.scatter.length).fill(0);
    const maxD2 = isExplore ? 580 * 580 : Infinity;
    for (const i of idx) {
      const b = i * 10, kind = sites[b + 3];
      if (isWorld && (kind < 3 || kind === 8)) continue;
      if (!isExplore && kind === 8) continue;
      if (isExplore) {
        const dx = sites[b] - cam.x, dz = sites[b + 2] - cam.z;
        if (dx * dx + dz * dz > maxD2) continue;
      }
      o.position.set(sites[b], sites[b + 1], sites[b + 2]); o.rotation.set(0, sites[b + 5], 0); o.scale.setScalar(sites[b + 4]); o.updateMatrix();
      c.setRGB(sites[b + 6], sites[b + 7], sites[b + 8]);
      for (const k of byKind[kind]) {
        const M = this.scatter[k], u = M.userData;
        M.setMatrixAt(n[k], o.matrix); M.setColorAt(n[k], u.fixed ?? (u.mul === 1 ? c : cm.copy(c).multiplyScalar(u.mul))); n[k]++;
      }
    }
    this.scatter.forEach((M, k) => { M.count = n[k]; M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true; });
  }
  clearAgentLayers() { this.setDebugFlow(null); if (this.vision) { this.vision.geometry.setDrawRange(0, 0); this.visionFill.geometry.setDrawRange(0, 0); this.visionCount = 0; } if (this.agentMesh) this.agentMesh.count = 0; if (this.agentParts) for (const M of this.agentParts) M.count = 0; if (this.scatter) for (const M of this.scatter) M.count = 0; this.sun.shadow.needsUpdate = true; }
  rendererName() { const gl = this.renderer.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); }
}
export const fwd = (yaw, pitch) => ({ x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });
export { DEG };
