import * as THREE from 'three';
import GUI from 'lil-gui';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ChunkView } from '../seed-terrain/ChunkView.js';
import { NetworkView } from '../seed-terrain/NetworkView.js';
import { BuildingView } from '../seed-terrain/BuildingView.js';
import { createSampler } from '../seed-terrain/NetworkGenerator.js';
import { GrowthView } from '../growing-world/GrowthView.js';
import { WorldContext } from './WorldContext.js';
import { CHUNK_SIZE, CITY_IDS, DEFAULT_PARAMS, PARAMS, cityLabel, normaliseParams } from './originConfig.js';
import { OriginView, textSprite } from './OriginView.js';
import { WorldGrowthController } from './WorldGrowthController.js';
import { GROWTH_DNA, GROWTH_PARAMS, GROWTH_RULES } from './growthDNA.js';
import { GrowthOverlay } from './GrowthOverlay.js';
import { TerritoryModel } from './TerritoryModel.js';
import { TerritoryView } from './TerritoryView.js';
import { MorphologicalGrowth, verifyConnections } from './MorphologicalGrowth.js';
import { MorphView } from './MorphView.js';
import { UrbanEncounter } from './UrbanEncounter.js';
import { EncounterView } from './EncounterView.js';
import { cityRoadReach } from './RoadGrowthFrontAdapter.js';
import { RampView } from './RampView.js';
import { EmergentEncounterView } from './EmergentEncounterView.js';
import { ReplayController } from './ReplayController.js';
import { revealOrder } from './GrowthReplay.js';
import { ConnectionOverlay, describePick } from './ConnectionOverlay.js';
import { GRADE_PROFILES } from './RoadRampPlanner.js';
import { analyseChunk, cityRoot, networkIntegrityReport, rootedSides } from './NetworkIntegrity.js';
import { NetworkIntegrityView, describeIntegrityPick } from './NetworkIntegrityView.js';
import { ENCOUNTER_FIXTURES, createFixtureWorld, runFixtureSteps } from './encounterFixture.js';
import { TerrainPreview } from './TerrainPreview.js';
import { CrossCityPathView } from './CrossCityPathView.js';
import { ZONING_MODES, ZoningView, centroidKey, decisionIndex } from './ZoningView.js';
import { applyLandscape } from './TerrainLook.js';
import { VegetationView, vegetationOf } from './Vegetation.js';
import { REGISTRY, STATUS, prototypeOfEngine } from './urbanDNA.js';

// A City of Cities — G01 Multi-Origin Initialization + G02 Procedural Urban Growth. Six city origins placed by the
// world seed and an origin suitability evaluation; each chunk (core or growth) runs the unchanged single-chunk chain.
// G02: WorldGrowthController adds at most one chunk per step from the cities' growth frontiers.
// G03a: TerritoryModel (analysis layer) follows every growth event: spatial states, territories, boundaries,
// ecological constraints, city relationships; TerritoryView draws them as switchable layers.
// G02b: MorphologicalGrowth grows one selected city road-first from its real road ports (grid continuation, inherited
// entries, inherited height centre, recorded cross-chunk connections); MorphView shows fronts / joins / metrics.
// G03b: ?fixture=compatible|incompatible|barrier loads a TEST-ONLY Chicago × Fez world (cores placed by hand) and runs
// its growth steps through UrbanEncounter (detection, boundary context, negotiation); EncounterView draws the result.
// G02c-01: ?growthMode=road (or the folder "Road-driven growth") makes the scheduler take its candidates from real road fronts.
// G02c-02: &grade=conservative|baseline|permissive adds the ramp plan (vertical alignment) to road-driven growth.
// G03c-01: &emergent=1 lets the scheduler detect natural encounters after every commit (road mode only).
// G03c-02: &intercity=1 lets a newcomer chunk take other cities' road ends on a shared edge into its ramp plan.
// VIS-01a: &replay=N grows N real steps, then opens the stage timeline of step N (visibility only, nothing regenerated).
// G02c-03a: &junctions=1 lets a ramp pass one junction; the Connection Overlay (debug, off by default) shows ramps at a
// readable screen width and opens the real long section of a clicked ramp or junction.
// URL: ?worldSeed=… &candidates=1 &debug=1 &frontier=1 &focus=<cityId> &start=0 &steps=N (grow N after the origins)
const query = new URLSearchParams(location.search);
const STORAGE_KEY = 'procedural-mini-world/a-city-of-cities/world-state';

const canvas = document.querySelector('#worldCanvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x081014);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 5, 200000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
scene.add(new THREE.HemisphereLight(0xcde7ef, 0x17231d, 2.2));
const sun = new THREE.DirectionalLight(0xffefd2, 3);
sun.position.set(-2000, 3200, 1600);
scene.add(sun);

const paramsFromQuery = Object.fromEntries([...Object.keys(PARAMS), ...Object.keys(GROWTH_PARAMS)].filter(k => query.has(k)).map(k => [k, Number(query.get(k))]));
const ui = { ...normaliseParams({ ...DEFAULT_PARAMS, ...paramsFromQuery }), ...Object.fromEntries(Object.entries(GROWTH_PARAMS).map(([k, p]) => [k, paramsFromQuery[k] ?? p.initial])), steps: 10, growthMode: query.get('growthMode') === 'road' ? 'road' : 'chunk', gradeProfile: GRADE_PROFILES[query.get('grade')] ? query.get('grade') : 'none', rampAccepted: false, rampRejected: false, rampSeam: false, rampLabels: false, junctionRamps: query.get('junctions') === '1', rampOverlay: false, integrity: query.get('integrity') === '1', integrityLayer: query.get('integrityLayer') === '1', integrityMode: query.get('integrityMode') === 'component' ? 'component' : 'class', emergent: query.get('emergent') === '1', interCity: query.get('intercity') === '1', encBoundary: false, encPorts: false, encLabels: false, growthFrontier: false, history: false, morphCity: query.get('morphCity') ?? 'manhattanGrid', morphFronts: false, inheritedRoads: false, morphology: false, connectivity: false, chunkBorders: true, encounterZones: query.get('encounters') === '1', candidateConnections: false, interfaces: false, encounterConnectivity: false, morphDifference: false, fixture: query.get('fixture') ?? 'compatible', territory: query.get('territory') === '1', boundaries: query.get('boundaries') === '1', constraints: query.get('constraints') === '1', relationships: query.get('relationships') === '1', city: query.get('focus') ?? 'manhattanGrid', candidates: query.get('candidates') === '1', debug: query.get('debug') === '1', frontier: query.get('frontier') === '1', ownership: true, seams: false, visible: Object.fromEntries(CITY_IDS.map(id => [id, true])) };
// WORLD-01 growing world (?world=growing): one city grows chunk by chunk from its origin on one continuous terrain, with the
// unchanged generators of this page (road-front chunk growth G02c, grade ramps, network strategy, blocks, parcels, buildings).
// ORIGIN-01: ?world=origin&city=<one City DNA> grows the world from one origin city (the growing world with one city,
// origin-ordered frontier, surrounding terrain preview). ?world=growing stays the WORLD-04 / 04b baseline.
const ORIGIN = query.get('world') === 'origin';
const animateGrowth = { enabled: query.get('animate') !== '0' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches };
const STAGE_SCALE = Math.min(20, Math.max(1, Number(query.get('stageScale')) || 1)); // test capture only: slows the stage playback, never the geometry
const ORIGIN_CITIES = ['manhattanGrid', 'fezOrganicCore', 'veniceWaterNetwork'];
// TWIN-01: ?world=twin opens the saved Manhattan x Fez showcase (a real growing-world run, seed 6202) at one stage.
const TWIN = query.get('world') === 'twin';
// TWIN-04: the default showcase is the revised run with cross-city entry bridges (real Manhattan–Fez road joins);
// &showcase=twin-01 opens the TWIN-01 baseline (no join), loaded the same way.
// TWIN-06 (experimental, off by default): &frontierGrowth=1 opens the run grown with frontier-based road continuation
// (&frontier=1 already switches the growth-frontier outline overlay).
const FRONTIER = TWIN && query.get('frontierGrowth') === '1';
// TWIN-07: frontier growth opens the recovered run (grid gate connectors, side corridors); &showcase=twin-06 keeps the TWIN-06 run.
const FRONTIER_06 = FRONTIER && query.get('showcase') === 'twin-06';
// WEB-PRESENTATION: static new URL(…, import.meta.url) so the production build emits the snapshots as assets (a plain
// fetch of './showcase/…' is not bundled, and Firebase's catch-all rewrite would answer it with index.html).
const SHOWCASE = { twin01: new URL('./showcase/twin-01-manhattan-fez-6202.json', import.meta.url).href, twin04: new URL('./showcase/twin-04-manhattan-fez-6202.json', import.meta.url).href, twin06: new URL('./showcase/twin-06-manhattan-fez-6202.json', import.meta.url).href, twin07: new URL('./showcase/twin-07-manhattan-fez-6202.json', import.meta.url).href };
const TWIN_FILE = FRONTIER ? (FRONTIER_06 ? SHOWCASE.twin06 : SHOWCASE.twin07) : query.get('showcase') === 'twin-01' ? SHOWCASE.twin01 : SHOWCASE.twin04;
const TWIN_STAGES = FRONTIER_06 ? { before: ['Before contact', 14], contact: ['First contact', 19], after: ['Last grown step', 28] } : FRONTIER ? { before: ['Before contact', 18], contact: ['First contact', 23], after: ['After the join (step 40)', 40] } : { before: ['Before contact', 22], contact: ['First contact', 27], after: ['After contact', 34] }; // TWIN-06: labels; the step itself is read from the snapshot
const TWIN_STAGE = TWIN_STAGES[query.get('stage')] ? query.get('stage') : 'after';
const TWIN_OBSERVE = [-3, -1, -2, 1]; // cells of the observation area: Manhattan c_-3_0 / c_-2_1, Fez c_-2_0 / c_-2_-1 / c_-3_-1
// TWIN-03: the showcase generates the observation area first, in module workers (chunkWorker.js), and keeps the camera free while
// the rest loads. &loader=serial keeps the TWIN-01 serial load on the main thread (comparison); &workers=N sets the pool size.
const TWIN_LOADER = TWIN && query.get('loader') === 'serial' ? 'serial' : 'progressive';
const TWIN_WORKERS = Math.max(1, Math.min(8, Number(query.get('workers')) || Math.min(6, Math.max(1, (navigator.hardwareConcurrency || 4) - 2))));
const inObservation = c => c.worldCoordinate.gx >= TWIN_OBSERVE[0] && c.worldCoordinate.gx <= TWIN_OBSERVE[2] && c.worldCoordinate.gy >= TWIN_OBSERVE[1] && c.worldCoordinate.gy <= TWIN_OBSERVE[3];
const GROWING = query.get('world') === 'growing' || ORIGIN || TWIN;
// TWIN-05 (experimental, off by default): &zoning=1 applies procedural land use (LandUse.js) to building outcomes in the showcase.
const ZONING = TWIN && query.get('zoning') === '1';
// TWIN-02 (showcase only): landscape terrain colours (&look=classes restores the analysis colours) and vegetation (render only).
const LANDSCAPE = TWIN && query.get('look') !== 'classes';
const VERIFIED = REGISTRY.filter(p => p.status === STATUS.verified).map(p => p.prototypeId);
const ORIGIN_PROTOTYPE = () => prototypeOfEngine(ORIGIN_CITIES.includes(query.get('city')) ? query.get('city') : 'manhattanGrid').prototypeId;
const COLLECTION = ORIGIN ? [...new Set([ORIGIN_PROTOTYPE(), ...(query.get('collection') ?? 'manhattan,fez').split(',').filter(id => VERIFIED.includes(id))])].sort() : null; // ORIGIN-04
const GROWING_CITIES = (TWIN ? 'manhattanGrid,fezOrganicCore' : ORIGIN ? (ORIGIN_CITIES.includes(query.get('city')) ? query.get('city') : 'manhattanGrid') : query.get('cities') ?? query.get('growCity') ?? 'manhattanGrid,fezOrganicCore,veniceWaterNetwork').split(',').filter(id => CITY_IDS.includes(id)); // WORLD-02: enabled City DNAs (WORLD-04: all three by default)
if (GROWING) { document.title = 'Growing World'; document.querySelector('.intro h1').innerHTML = 'One terrain,<br />one growing world.'; document.querySelector('.intro h1').title = GROWING_CITIES.join(' + '); document.querySelector('.intro > p').textContent = 'The world starts with one 1024 m chunk around each city origin. Each growth step adds one chunk next to a city: its terrain and water are sampled from one continuous world function, its roads continue the parent roads and must reach the city root on the road graph, and the original strategy of the City DNA builds roads, canals, blocks, parcels and buildings. Earlier chunks never change.'; }
// WORLD-04: the growing world keeps the G02c-R1 network integrity gate on (&integrity=0 turns it off) and hides debug overlays (&debug=1 shows them).
// WORLD-04b: boundary transition bands (&transition=0 turns them off) and the G03c-02 inter-city road joins (&intercity=0) are on.
if (ORIGIN) { document.title = 'Origin World'; document.querySelector('.intro h1').innerHTML = 'One origin,<br />one growing world.'; document.querySelector('.intro > p').textContent = 'The world starts as one 1024 m chunk around the origin of one city. Each growth step adds one chunk on the edge of the committed world, nearer the origin first (seeded, not a fixed radius): its terrain comes from one continuous world function, its roads continue the existing road graph, and the original City DNA builds its roads, blocks, parcels and buildings. Faded terrain around the world is a preview of the terrain function, not grown city.'; }
if (TWIN) { document.title = 'Manhattan x Fez'; document.querySelector('.intro h1').innerHTML = 'Two origins,<br />one meeting edge.'; document.querySelector('.intro > p').textContent = 'A saved real run of the growing world (seed 6202): Manhattan and Fez grow from their own cores with the existing scheduler, road fronts, network integrity gate and inter-city road planner. Choose a stage (before contact, first contact, after contact); the camera opens on the area where the two cities meet. Every chunk is regenerated from the saved state, so the geometry is the real output.'; }
if (GROWING) Object.assign(ui, { growthMode: 'road', gradeProfile: GRADE_PROFILES[query.get('grade')] ? query.get('grade') : 'baseline', junctionRamps: true, terrainSource: 'continuous', integrity: query.get('integrity') !== '0', boundaryTransition: query.get('transition') !== '0', interCity: query.get('intercity') !== '0', ...(ORIGIN ? { urbanDNA: query.get('dna') === '0' ? null : COLLECTION, originGrowth: true, boundaryTransition: query.get('transition') === '1', interCity: false, showPreview: query.get('preview') !== '0' } : {}), chunkBorders: ui.debug, worldDebug: ui.debug, ...(query.has('worldSeed') ? {} : { worldSeed: 6202 }) });
function controllerOptions(extra = {}) { return { growthMode: ui.growthMode, ...(ui.growthMode === 'road' && GRADE_PROFILES[ui.gradeProfile] ? { gradeProfile: ui.gradeProfile } : {}), ...(ui.growthMode === 'road' && ui.emergent ? { encounters: true } : {}), ...(ui.growthMode === 'road' && ui.junctionRamps && GRADE_PROFILES[ui.gradeProfile] ? { junctionRamps: true } : {}), ...(ui.growthMode === 'road' && ui.interCity && GRADE_PROFILES[ui.gradeProfile] ? { interCity: true } : {}), ...(ui.growthMode === 'road' && ui.integrity ? { networkIntegrity: true } : {}), ...(GROWING ? { cities: GROWING_CITIES } : {}), ...extra }; }
let world = new WorldContext(ui);
let growth = new WorldGrowthController(world, controllerOptions());
let replay = null; // VIS-01a
const growthOverlay = new GrowthOverlay(scene);
const rampView = new RampView(scene); // G02c-02
const emergentView = new EmergentEncounterView(scene); // G03c-01
const overlay = new ConnectionOverlay(scene); // G02c-03a
const integrityView = new NetworkIntegrityView(scene); // G02c-R1
const integrityCache = new Map(); // G02c-R1: chunkId|history length → analysed components and evidence of one chunk
const overlaySize = () => new THREE.Vector2(canvas.clientWidth, canvas.clientHeight);
const territoryView = new TerritoryView(scene);
let territory = null; // G03a TerritoryModel
let morph = new MorphologicalGrowth(world); // G02b
const morphView = new MorphView(scene);
const encounterView = new EncounterView(scene); // G03b
let encounter = new UrbanEncounter(world, morph);
const chunkEdges = new Map(); // chunkId → network edges (ids + points) of G02b growth chunks (inherited-road overlay)
const chunkTop = new Map(); // chunkId → max terrain height (overlay heights)
function newTerritory() { territory = new TerritoryModel(world); territory.refresh(growth); }
const growthView = new GrowthView(scene); // ownership frames + frontier outlines (render only, reused)
growthView.setVisible({ ownership: true, frontier: ui.frontier, seams: false });
const originView = new OriginView(scene);
const views = new Map(); // chunkId → { chunk, network, buildings, label }
const vegetation = new VegetationView(scene); // TWIN-02: render only, per chunk
const preview = new TerrainPreview(scene, CHUNK_SIZE); // ORIGIN-01: render only
const crossPathView = new CrossCityPathView(scene); // TWIN-04: debug only
const zoningView = new ZoningView(scene); // TWIN-05: debug only
const refreshPreview = () => { if (!(ORIGIN || TWIN) || !world) { preview.root.visible = false; return; } preview.update(world.worldSeed, [...world.chunks.values()].filter(c => c.outputs).map(c => c.worldCoordinate), ui.showPreview !== false); };
const state = { busy: false, error: null, timing: null, builds: new Map(), mismatches: [], selected: ui.city, selectedChunk: null, cancel: false, growthTiming: [] };
const $ = id => document.querySelector(id);
const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));

const disposeRoot = root => { root.traverse(o => { o.geometry?.dispose(); if (o.material) [o.material].flat().forEach(m => { m.map?.dispose(); m.dispose(); }); }); root.removeFromParent(); };
function clearScene() {
  state.crossPathKey = null; state.crossPath = null; // TWIN-04: recomputed by refreshOverlays for the new world
  preview.clear(); vegetation.clear(); zoningView.clear(); state.vegetationMs = 0;
  for (const v of views.values()) { disposeRoot(v.chunk.root); disposeRoot(v.network.root); disposeRoot(v.buildings.root); disposeRoot(v.label); }
  views.clear(); rampView.clear(); emergentView.clear(); growthView.clear(); originView.clear(); growthOverlay.clear(); territoryView.clear(); chunkTop.clear(); morphView.clear(); chunkEdges.clear(); encounterView.clear();
}
function removeChunkView(chunkId) {
  const v = views.get(chunkId);
  if (!v) return;
  disposeRoot(v.chunk.root); disposeRoot(v.network.root); disposeRoot(v.buildings.root); disposeRoot(v.label);
  views.delete(chunkId); growthView.removeOwnership(chunkId); chunkTop.delete(chunkId); vegetation.remove(chunkId); zoningView.remove(chunkId);
}

function renderChunk(chunk, layers, progressive = false) {
  const { terrain, city } = layers;
  const v = { chunk: new ChunkView(scene), network: new NetworkView(scene), buildings: new BuildingView(scene), label: null };
  v.chunk.update(terrain.fields, terrain.config, 'classes', terrain.analysis, null, null);
  if (LANDSCAPE) applyLandscape(v.chunk.terrain.geometry, terrain.fields); // TWIN-02: colours only
  // TWIN-05: with land use, natural parcels are not urban land for the vegetation (the existing classes may grow there).
  const vegLayers = layers.landUse ? (() => { const idx = decisionIndex(layers.landUse); return { ...layers, city: { ...city, parcels: { ...city.parcels, parcels: city.parcels.parcels.filter(p => idx.get(centroidKey(p.polygon))?.category !== 'natural') } } }; })() : layers;
  if (TWIN) { const t = performance.now(); vegetation.add(chunk.chunkId, vegetationOf(world.worldSeed, vegLayers)); state.vegetationMs = (state.vegetationMs ?? 0) + (performance.now() - t); }
  if (ZONING && layers.landUse) zoningView.add(chunk.chunkId, city.parcels.parcels, layers.landUse, createSampler(terrain.fields).height); // TWIN-05
  v.chunk.terrain.userData.cityId = chunk.cityId;
  v.chunk.terrain.userData.chunkId = chunk.chunkId;
  v.network.update(city.network, createSampler(terrain.fields).height);
  v.network.markers.visible = false; // port / portal points are screen-sized; unreadable at world scale
  const anchors = chunk.generationParameters.growthContext?.entryPorts ?? [];
  const buildings = progressive ? { ...city.buildings, buildings: revealOrder(city.buildings.buildings, anchors.map(entry => entry.point)) } : city.buildings;
  v.buildings.update(buildings, { progressive });
  chunkEdges.set(chunk.chunkId, city.network.edges.map(e => ({ id: e.id, from: e.from, to: e.to, kind: e.kind, roadClass: e.roadClass ?? null, points: e.points, ramp: e.ramp ?? null, rampRole: e.rampRole ?? null, source: e.source ?? null }))); // G02c-R1: every chunk (integrity layer)
  const dna = chunk.outputs?.localDNA; // ORIGIN-04 Urban DNA debug: dominant and contributing DNA, outcome
  v.label = textSprite([`${dna ? dna.dominantPrototype : cityLabel(chunk.cityId)} · ${chunk.chunkId}${chunk.role === 'growth' ? ` · step ${chunk.growthStep}` : ' · core'}`, dna ? `${dna.outcome} · ${Object.entries(dna.weights).map(([k, v]) => `${k} ${v}`).join(' / ')}` : `${chunk.terrainType} · terrain seed ${chunk.terrainSeed} · gen ${chunk.generation}`]);
  v.label.position.set(chunk.worldOrigin.x, terrain.fields.stats.maxHeight + 160, chunk.worldOrigin.z);
  scene.add(v.label);
  views.set(chunk.chunkId, v);
  chunkTop.set(chunk.chunkId, terrain.fields.stats.maxHeight);
  growthView.addOwnership({ chunkId: chunk.chunkId, cityId: chunk.cityId, worldOrigin: chunk.worldOrigin, parentChunkId: chunk.parentChunkId }, terrain.fields.stats);
  state.builds.set(chunk.chunkId, (state.builds.get(chunk.chunkId) ?? 0) + 1);
  applyVisibility();
  return v;
}

async function revealGrowth(view, layers, step) {
  const { terrain, city } = layers;
  const setStage = (stage, label, mode = 'classes') => {
    view.revealStage = stage;
    $('#statusText').textContent = `GROWTH STEP ${step} · ${label}`;
    if (mode !== view.revealMode) {
      if (view.revealMode || mode !== 'classes') view.chunk.update(terrain.fields, terrain.config, mode, terrain.analysis, city.blocks, city.parcels);
      view.revealMode = mode;
    }
    applyVisibility();
  };
  try {
    const stages = [['terrain', 'TERRAIN & WATER'], ['roads', 'ROAD EXTENSION'], ['roads', 'BLOCKS', 'blocks'], ['roads', 'PARCELS', 'parcels']];
    for (const [stage, label, mode] of stages) {
      if (state.cancel || !animateGrowth.enabled) break;
      setStage(stage, label, mode);
      await new Promise(resolve => setTimeout(resolve, 180 * STAGE_SCALE));
    }
    if (!state.cancel && animateGrowth.enabled) {
      setStage('buildings', 'BUILDINGS');
      const start = performance.now();
      let fraction = 0;
      while (fraction < 1 && !state.cancel && animateGrowth.enabled) {
        const now = await new Promise(resolve => requestAnimationFrame(resolve));
        fraction = Math.max(0, Math.min(1, (now - start) / (420 * STAGE_SCALE)));
        view.buildings.reveal(fraction);
      }
    }
  } finally {
    if (view.revealMode && view.revealMode !== 'classes') view.chunk.update(terrain.fields, terrain.config, 'classes', terrain.analysis, city.blocks, city.parcels);
    view.revealMode = null;
    view.revealStage = null;
    view.buildings.reveal(1);
    applyVisibility();
  }
}

function applyVisibility() {
  for (const [chunkId, v] of views) {
    const on = ui.visible[world.chunks.get(chunkId).cityId];
    v.chunk.root.visible = on;
    v.network.root.visible = on && ui.showRoads !== false && v.revealStage !== 'terrain';
    v.buildings.root.visible = on && ui.showBuildings !== false && (!v.revealStage || v.revealStage === 'buildings');
    v.label.visible = on && ui.chunkBorders && !v.revealStage;
    for (const m of [v.chunk.terrain, v.chunk.shell, v.chunk.rim]) m.visible = ui.showTerrain !== false && (m === v.chunk.terrain || !(ORIGIN || TWIN));
    v.chunk.water.visible = ui.showWater !== false;
  }
  vegetation.root.visible = TWIN && ui.showVegetation !== false && ui.showTerrain !== false; // TWIN-02
  originView.setVisible(ui);
  growthView.setVisible({ ownership: ui.ownership && ui.chunkBorders, frontier: ui.frontier, seams: false });
  growthOverlay.setVisible(ui);
  morphView.setVisible(ui);
  rampView.setVisible(ui);
  emergentView.setVisible(ui);
  overlay.setVisible(ui.rampOverlay);
  crossPathView.setVisible(TWIN && ui.crossPath);
  integrityView.setVisible(ui.integrityLayer);
  encounterView.setVisible(ui);
  territoryView.setVisible(ui);
  replay?.seek(replay.t); // the stage timeline owns the event chunk's visibility
}

function refreshOverlays() {
  originView.updateCandidates(world.placement, world.cities, state.selected);
  originView.updateDebug(world.cities, world.chunks);
  const cells = new Map();
  for (const id of world.cities.keys()) for (const f of world.frontierOf(id)) {
    const key = `${f.gx},${f.gy}`;
    if (!cells.has(key)) cells.set(key, { gx: f.gx, gy: f.gy, cities: [] });
    cells.get(key).cities.push(id);
  }
  growthView.updateFrontier([...cells.values()]);
  if (growth.lastFrontier === null && world.cities.size === 6 && [...world.chunks.values()].every(c => c.outputs)) growth.lastFrontier = growth.evaluate(world.growth.step + 1); // preview of the next step
  growthOverlay.updateFrontier(territory?.derived?.frontier ?? growth.lastFrontier); // G03a: frontier after the last step
  territoryView.update(territory?.derived ?? null, id => chunkTop.get(id));
  if ((world.cities.size === 6 || world.fixture) && [...world.chunks.values()].every(c => c.outputs)) { // G03b: also the 2-city fixture
    const events = world.growth.history.filter(e => e.mode === 'g02b-road-first');
    const cities = [...new Set(events.map(e => e.cityId))];
    const connectivity = Object.fromEntries(cities.map(id => [id, { ...morph.connectivity(id), coreChunkId: world.cities.get(id).originChunkId }]));
    state.morphConnectivity = connectivity;
    morphView.update({ fronts: !ui.morphFronts ? [] : ui.morphCity === 'all' ? CITY_IDS.flatMap(id => morph.fronts(id)) : morph.fronts(ui.morphCity), events, connectivity }, id => world.chunks.get(id), id => chunkTop.get(id), id => chunkEdges.get(id));
  }
  if (world.fixture && world.chunks.size && [...world.chunks.values()].every(c => c.outputs)) {
    const encounters = encounter.detect();
    state.encounters = encounters;
    const paths = Object.fromEntries(encounters.filter(e => e.crossCityConnections.length).map(e => [e.encounterId, encounter.path(e.cityA, e.cityB)]));
    state.encounterPaths = paths;
    encounterView.update({ encounters, decisions: world.growth.encounterDecisions ?? [], paths }, id => world.chunks.get(id), id => chunkTop.get(id), id => chunkEdges.get(id));
  }
  // TWIN-04: the Manhattan–Fez RoadGraph path (existing UrbanEncounter.path: recorded joins only, height-checked), once per world state.
  if (TWIN && world.cities.size === 2 && [...world.chunks.values()].every(c => c.outputs) && state.crossPathKey !== `${world.chunks.size}:${world.growth.step}`) {
    state.crossPathKey = `${world.chunks.size}:${world.growth.step}`; state.crossPath = encounter.path('manhattanGrid', 'fezOrganicCore');
    crossPathView.update(state.crossPath, chunkEdges, id => chunkTop.get(id) ?? 0, (world.growth.interCityConnections ?? []).map(r => r.connectionGeometry?.joinNode).filter(Boolean), overlaySize());
  }
  rampView.update(world.growth.history.filter(e => e.ramps), id => world.chunks.get(id), id => chunkEdges.get(id));
  emergentView.update(world.growth.encounters ?? [], id => world.chunks.get(id), id => chunkTop.get(id));
  overlay.update(world.growth.history.filter(e => e.ramps), id => world.chunks.get(id), id => chunkEdges.get(id), overlaySize());
  if (ui.integrityLayer && [...world.chunks.values()].every(c => c.outputs)) refreshIntegrity();
  growthOverlay.updateHistory(world.growth.history, id => world.chunks.get(id));
  applyVisibility();
}

// G02c-R1: classes of pieces the city root cannot reach. A gate record of the commit is used when present; otherwise the
// chunk is regenerated (deterministic, data only) and analysed with the same rule.
function refreshIntegrity() {
  const classes = new Map(); const evidence = new Map();
  for (const e of world.growth.history) for (const c of e.networkIntegrity?.components ?? []) if (!c.rootReachable) classes.set(c.componentId, c);
  const report = networkIntegrityReport(world);
  for (const cityId of Object.keys(report)) {
    const chunks = [...new Set(report[cityId].pieces.map(p => p.chunkId))];
    if (!chunks.length) continue;
    const root = cityRoot(world, cityId);
    for (const id of chunks) {
      const k = `${id}|${world.growth.history.length}`;
      if (!integrityCache.has(k)) { const chunk = world.chunks.get(id); const { layers } = world.generateChunk(id); const fields = layers.worldTerrain.fields; integrityCache.set(k, { comps: analyseChunk(chunk, layers.city.network, fields, root.reach, rootedSides(world, chunk, root.reach)), fields, maxSlopeDeg: layers.city.network.params.maxSlopeDeg }); }
      const r = integrityCache.get(k); evidence.set(id, r);
      for (const c of r.comps) if (!c.rootReachable && !classes.has(c.componentId)) classes.set(c.componentId, c);
    }
  }
  integrityView.mode = ui.integrityMode;
  integrityView.update(world, id => chunkEdges.get(id), classes, evidence, overlaySize());
  state.integrity = { report, classes: [...classes.values()].map(({ componentId, chunkId, class: cls, lengthM, reason }) => ({ componentId, class: cls, lengthM, reason })) };
}
function integrityStatus(chunkId) {
  const e = world.growth.history.find(x => x.newChunkId === chunkId);
  if (!e) return 'core chunk (G01 origin; not gated)';
  return e.networkIntegrity ? `committed by the gate at step ${e.step}: ${e.networkIntegrity.result}` : `committed at step ${e.step} without the gate (no G02c-R1 check)`;
}
function showIntegrityPick(it) {
  let el = document.querySelector('#rampPick');
  if (!el) { el = document.createElement('div'); el.id = 'rampPick'; el.style.cssText = 'margin:8px 0 0;background:rgba(12,16,19,0.92);color:#e6e9eb;font:12px/1.45 "Segoe UI",Arial;padding:8px 10px;border:1px solid #2c363c;border-radius:6px;white-space:pre-wrap'; canvas.insertAdjacentElement('afterend', el); }
  const text = describeIntegrityPick(it, integrityStatus);
  el.innerHTML = `<b>Network integrity · selected</b>\n${text.replace(/</g, '&lt;')}`;
  state.pick = { kind: it.kind, componentId: it.componentId ?? null, candidateId: it.candidateId ?? null, class: it.class ?? null, text };
}

// SCALE-01: street-level camera. On the main road nearest the centre of a Manhattan region of the observation area (else any
// region), at eye height above the real terrain (ray cast onto the terrain mesh), looking along the road. Units are metres.
const EYE_HEIGHT_M = 1.7;
function streetView() {
  resize();
  const ids = [...views.keys()].sort(); const inObs = id => inObservation(world.chunks.get(id)); // sorted: not the worker arrival order
  const id = ids.find(i => inObs(i) && world.chunks.get(i).cityId === 'manhattanGrid') ?? ids.find(inObs) ?? ids[0]; if (!id) return null;
  const o = world.chunks.get(id).worldOrigin; const edges = (chunkEdges.get(id) ?? []).filter(e => e.kind !== 'canal' && e.points.length >= 2);
  const mid = e => e.points[Math.floor(e.points.length / 2)]; const rank = { primary: 0, secondary: 1 };
  const meshes = []; scene.traverseVisible(o => { if (o.isMesh && !o.isLine2) meshes.push(o); });
  const hitsAt = (x, z) => { const r = new THREE.Raycaster(new THREE.Vector3(x, 20000, z), new THREE.Vector3(0, -1, 0)); r.camera = camera; return r.intersectObjects(meshes, false).map(h => ({ object: h.object.name || h.object.parent?.name || h.object.type, y: +h.point.y.toFixed(2) })); };
  // Stand on the drawn road: the first main road (nearest the region centre) whose surface is really under its midpoint.
  const sorted = edges.sort((a, b) => (rank[a.roadClass] ?? 2) - (rank[b.roadClass] ?? 2) || Math.hypot(mid(a).x - o.x, mid(a).z - o.z) - Math.hypot(mid(b).x - o.x, mid(b).z - o.z));
  let e = null; let hits = null; for (const c of sorted.slice(0, 60)) { const h = hitsAt(mid(c).x, mid(c).z); if (h.some(x => /road surface/.test(x.object))) { e = c; hits = h; break; } }
  if (!e) return null;
  const k = Math.floor(e.points.length / 2); const a = e.points[Math.max(0, k - 1)]; const b = e.points[Math.min(e.points.length - 1, k + 1)];
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1; const d = { x: (b.x - a.x) / len, z: (b.z - a.z) / len }; const p = mid(e);
  const deckY = hits.find(x => /road surface/.test(x.object)).y; const terrainY = hits.find(x => /terrain/.test(x.object))?.y ?? deckY;
  camera.near = 0.3; camera.far = 8000; camera.position.set(p.x, deckY + EYE_HEIGHT_M, p.z); controls.target.set(p.x + d.x * 80, deckY + EYE_HEIGHT_M - 3, p.z + d.z * 80); camera.updateProjectionMatrix(); controls.update(); // looks 2° down: the orbit limit (polar ≤ 0.49π) would lift a level gaze by 2.5 m
  state.streetView = { chunkId: id, roadClass: e.roadClass, roadSurfaceY: deckY, terrainY, roadLiftM: +(deckY - terrainY).toFixed(2), eyeHeightM: +(camera.position.y - deckY).toFixed(2), point: { x: +p.x.toFixed(1), z: +p.z.toFixed(1) }, hits };
  return state.streetView;
}

function fitOverview(mode = ui.viewMode ?? 'top') {
  resize(); camera.near = 5; // SCALE-01: back from the street view
  state.streetView = null;
  const cells = [...world.chunks.values()].map(c => c.worldCoordinate);
  const b = cells.length ? { minX: Math.min(...cells.map(c => c.gx)) - 1, maxX: Math.max(...cells.map(c => c.gx)) + 1, minY: Math.min(...cells.map(c => c.gy)) - 1, maxY: Math.max(...cells.map(c => c.gy)) + 1 } : { minX: -3, maxX: 3, minY: -3, maxY: 3 };
  const cx = ((b.minX + b.maxX) / 2) * CHUNK_SIZE; const cz = ((b.minY + b.maxY) / 2) * CHUNK_SIZE;
  const ex = (b.maxX - b.minX + 1) * CHUNK_SIZE; const ez = (b.maxY - b.minY + 1) * CHUNK_SIZE;
  const fit = (Math.max(ez, ex / camera.aspect) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.05;
  controls.target.set(cx, 0, cz);
  if (mode === 'top') camera.position.set(cx, fit, cz + 1); else camera.position.set(cx + fit * 0.3, fit * 0.7, cz + fit * 0.75);
  camera.far = fit * 6; camera.updateProjectionMatrix(); controls.update();
}

// Camera over every probed site of the selected city (origin suitability view).
function fitCandidates(cityId = state.selected) {
  resize();
  const sites = world.placement?.candidates?.[cityId]?.probed ?? [];
  if (!sites.length) return;
  const b = { minX: Math.min(...sites.map(s => s.gx)), maxX: Math.max(...sites.map(s => s.gx)), minY: Math.min(...sites.map(s => s.gy)), maxY: Math.max(...sites.map(s => s.gy)) };
  const cx = ((b.minX + b.maxX) / 2) * CHUNK_SIZE; const cz = ((b.minY + b.maxY) / 2) * CHUNK_SIZE;
  const ex = (b.maxX - b.minX + 1.2) * CHUNK_SIZE; const ez = (b.maxY - b.minY + 1.2) * CHUNK_SIZE;
  const fit = (Math.max(ez, ex / camera.aspect) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.05;
  controls.target.set(cx, 0, cz); camera.position.set(cx, fit, cz + 1); camera.far = fit * 6; camera.updateProjectionMatrix(); controls.update();
}

function focusCity(cityId = state.selected) {
  const o = world.cities.get(cityId);
  if (!o) return;
  const { x, z } = o.worldPosition;
  controls.target.set(x, 20, z); camera.position.set(x + 520, 760, z + 980); camera.far = 30000; camera.updateProjectionMatrix(); controls.update();
}

// ---------- Tasks (serial; the page yields a frame after every probe and every chunk) ----------
let queue = Promise.resolve();
function run(label, task) {
  queue = queue.then(async () => {
    state.busy = true; state.error = null; window.__originLab.ready = false;
    $('#statusText').textContent = label;
    await nextFrame();
    try { await task(); } catch (error) { console.error(error); state.error = error.message; $('#statusText').textContent = `ERROR: ${error.message}`; }
    refreshOverlays();
    renderPanel();
    state.busy = false;
    if (!state.error) $('#statusText').textContent = world.growth.stalled ? `STALLED AT STEP ${world.growth.stalled.step} · ${world.chunks.size} CHUNKS` : `READY · ${world.cities.size} CITIES · ${world.chunks.size} CHUNKS · GROWTH STEP ${world.growth.step}`;
    window.__originLab.ready = true;
  });
  return queue;
}

async function buildChunks(compare) {
  const timing = state.timing;
  const order = [...world.chunks.values()].sort((a, b) => a.growthStep - b.growthStep || a.chunkId.localeCompare(b.chunkId)).map(c => c.chunkId);
  for (const chunkId of order) {
    $('#statusText').textContent = `GENERATING ${chunkId} · ${cityLabel(world.chunks.get(chunkId).cityId).toUpperCase()}`;
    await nextFrame();
    const t0 = performance.now();
    const { chunk, layers } = world.generateChunk(chunkId);
    const t1 = performance.now();
    renderChunk(chunk, layers);
    if (compare && JSON.stringify(chunk.expectedSignatures) !== JSON.stringify(chunk.outputs.signatures)) state.mismatches.push({ chunkId, expected: chunk.expectedSignatures, now: chunk.outputs.signatures });
    timing.chunks.push({ chunkId, cityId: chunk.cityId, dataMs: Math.round(t1 - t0), renderMs: Math.round(performance.now() - t1), stages: chunk.outputs.ms });
    if (timing.firstRenderMs === null) { await nextFrame(); timing.firstRenderMs = Math.round(performance.now() - timing.started); fitOverview(); }
    if (TWIN) await noteObservation(timing); // TWIN-03: same measurement as the progressive loader (comparison)
  }
  timing.totalMs = Math.round(performance.now() - timing.started);
  timing.memoryMB = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
}

function generate(label = 'PLACING CITY ORIGINS') {
  return run(label, async () => {
    clearScene(); state.builds.clear(); state.mismatches = [];
    world = new WorldContext(ui);
    growth = new WorldGrowthController(world, controllerOptions()); state.growthTiming = []; state.selectedChunk = null;
    morph = new MorphologicalGrowth(world); state.morphFailure = null; state.morphRestore = null; encounter = new UrbanEncounter(world, morph);
    state.timing = { started: performance.now(), placementMs: 0, probes: 0, chunks: [], firstRenderMs: null, totalMs: 0, memoryMB: null };
    const it = world.initialiseSteps(GROWING ? GROWING_CITIES : undefined);
    for (let r = it.next(); !r.done; r = it.next()) { $('#statusText').textContent = `EVALUATING ORIGIN SITES · ${cityLabel(r.value.cityId).toUpperCase()} ${r.value.probed} / ${r.value.of}`; await nextFrame(); }
    growth = new WorldGrowthController(world, controllerOptions()); // placement clears the growth state, including its mode
    state.timing.placementMs = Math.round(performance.now() - state.timing.started); state.timing.probes = world.stats.probes;
    fitOverview();
    await buildChunks(false);
    growth.initialEncounters?.(); // G03c-01: cores now exist
    refreshPreview();
    if (!world.placement.failures.length) newTerritory();
    fitOverview();
  });
}
const reset = () => run('RESET', async () => { clearScene(); world = new WorldContext(ui); growth = new WorldGrowthController(world); state.timing = null; state.builds.clear(); state.growthTiming = []; });

// ---------- G02 growth (one chunk per step; the same single-step logic for one or many steps) ----------
function growSteps(n) {
  if (state.twinLoading) return queue; // TWIN-03: not before the showcase is ready (also blocks lab-hook calls)
  const count = Math.min(Math.max(1, Math.round(n)), GROWTH_RULES.maxStepsPerRun);
  return run(`GROWING ${count} STEP(S)`, async () => {
    state.cancel = false;
    for (let i = 0; i < count && !state.cancel; i += 1) {
      $('#statusText').textContent = `GROWING STEP ${world.growth.step + 1} (${i + 1} / ${count}) · ${world.chunks.size} CHUNKS`;
      await nextFrame();
      const t0 = performance.now();
      const r = growth.step();
      if (!r.stalled && Number(query.get('replay')) === r.event.step) state.replayData = { event: r.event, layers: r.layers };
      if (r.stalled) break;
      const tRefresh = performance.now();
      territory.applyEvent(r.event); territory.refresh(growth); // G03a: incremental ownership, derived analysis
      const t1 = performance.now();
      const progressive = ORIGIN && animateGrowth.enabled && !query.has('replay');
      const view = renderChunk(r.chunk, r.layers, progressive);
      for (const x of r.revised ?? []) { removeChunkView(x.chunk.chunkId); renderChunk(x.chunk, x.layers); } // WORLD-04b: band revisions of committed neighbours
      refreshPreview();
      state.selectedChunk = r.chunk.chunkId;
      refreshOverlays();
      if (ui.autoFit !== false) fitOverview();
      // Performance pass: evaluate (candidate search, incl. failed builds) / generate (committed region) / refresh (territory) /
      // render (meshes, preview, overlays) / animation (stage playback, separate; not part of totalMs).
      state.growthTiming.push({ step: r.event.step, chunkId: r.event.newChunkId, cityId: r.event.cityId, evaluateMs: r.event.ms.evaluate, generateMs: r.event.ms.generate, refreshMs: Math.round(t1 - tRefresh), renderMs: Math.round(performance.now() - t1), animationMs: null, totalMs: Math.round(performance.now() - t0), heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null });
      renderPanel();
      if (progressive) { const tA = performance.now(); await revealGrowth(view, r.layers, r.event.step); state.growthTiming.at(-1).animationMs = Math.round(performance.now() - tA); renderPanel(); }
      await nextFrame();
    }
  });
}
// ---------- G02b road-first morphological growth of one city ----------
const growMorph = (cityId = ui.morphCity) => run(`G02B ROAD-FIRST GROWTH · ${cityLabel(cityId).toUpperCase()}`, async () => {
  await nextFrame();
  const r = morph.grow(cityId);
  if (r.failure) { state.morphFailure = r.failure; return; }
  state.morphFailure = null;
  territory?.applyEvent(r.event); territory?.refresh(growth);
  renderChunk(r.chunk, r.layers);
  state.selectedChunk = r.chunk.chunkId;
});
// ---------- G03b encounter fixture (TEST ONLY: Chicago × Fez cores placed by hand) ----------
// upTo: number of fixture growth steps to run (default all); continuing a world skips the steps already in its history.
const runFixture = (name = ui.fixture, upTo = Infinity, fresh = true) => run(`G03B FIXTURE · ${name.toUpperCase()}`, async () => {
  if (fresh) {
    clearScene(); state.builds.clear(); state.mismatches = [];
    world = createFixtureWorld(name);
    growth = new WorldGrowthController(world); state.growthTiming = []; state.selectedChunk = null; territory = null; state.morphRestore = null; state.territoryRestore = null;
    state.timing = { started: performance.now(), placementMs: 0, probes: 0, chunks: [], firstRenderMs: null, totalMs: 0, memoryMB: null };
    ui.fixture = name; ui.worldSeed = world.worldSeed;
  }
  morph = new MorphologicalGrowth(world); encounter = new UrbanEncounter(world, morph);
  const it = runFixtureSteps(world, name, upTo);
  for (let r = it.next(); !r.done; r = it.next()) {
    const v = r.value;
    if (v.kind === 'core') renderChunk(v.chunk, v.layers);
    else if (!v.result.failure) { renderChunk(v.result.chunk, v.result.layers); state.selectedChunk = v.result.chunk.chunkId; }
    $('#statusText').textContent = `G03B FIXTURE · ${name.toUpperCase()} · ${world.chunks.size} CHUNKS · STEP ${world.growth.step}`;
    await nextFrame();
  }
  fitOverview();
});
const resetToOrigins = () => run('RESET TO ORIGINS', async () => {
  for (const c of [...world.chunks.values()]) if (c.role === 'growth') removeChunkView(c.chunkId);
  growth.resetToOrigins(); state.growthTiming = []; state.selectedChunk = null;
  newTerritory();
  fitOverview();
});
// Restore without generating (shared by load and the TWIN-03 progressive loader).
function restoreWorld(saved) {
  clearScene(); state.builds.clear(); state.mismatches = [];
  world = WorldContext.restore(saved);
  growth = new WorldGrowthController(world); state.growthTiming = []; state.selectedChunk = null; // a saved road-driven world continues in that mode
  ui.growthMode = growth.growthMode; ui.gradeProfile = world.growth.gradeProfile ?? 'none';
  morph = new MorphologicalGrowth(world); state.morphFailure = null; encounter = new UrbanEncounter(world, morph);
  world.fixture = [...world.cities.values()][0]?.placementReason?.fixture?.split(':')[1] ?? null; // G03b test fixture
  Object.assign(ui, world.params, world.growthParams);
  gui.controllersRecursive().forEach(c => c.updateDisplay());
  state.timing = { started: performance.now(), placementMs: 0, probes: 0, chunks: [], firstRenderMs: null, totalMs: 0, memoryMB: null, ...(TWIN ? { loader: TWIN_LOADER, observeIds: [...world.chunks.values()].filter(inObservation).map(c => c.chunkId).sort(), observeMs: null, readyMs: null } : {}) };
}
// After every chunk has outputs: connection check and territory analysis (shared by load and the TWIN-03 progressive loader).
function finishRestore(saved) {
  // G02b: every recorded cross-chunk connection is recomputed from the regenerated chunks.
  const checks = verifyConnections(world); state.morphRestore = checks.length ? (checks.every(c => c.same) ? `${checks.length} growth event(s): connections reproduced` : 'CONNECTIONS DIFFER') : null;
  // G03a: replay the history, re-probe the saved evaluated cells, and require the saved analysis to be reproduced.
  if (saved.territory) { territory = TerritoryModel.restore(world, growth, saved.territory); state.territoryRestore = 'exact (saved analysis reproduced)'; }
  else if (!world.fixture && world.cities.size > 0) { territory = TerritoryModel.build(world); territory.refresh(growth); state.territoryRestore = 'rebuilt from history (no saved analysis)'; }
  else { territory = null; state.territoryRestore = 'not applicable (fixture world)'; }
  if (TWIN) state.timing.readyMs = Math.round(performance.now() - state.timing.started); // TWIN-03: every region, connections and territory ready
}
function load(saved) {
  return run('LOADING WORLD STATE', async () => {
    restoreWorld(saved);
    await buildChunks(true);
    finishRestore(saved);
    fitOverview();
  });
}
// TWIN-03: the observation area records when its last region has been drawn (one frame after it was added).
async function noteObservation(timing) {
  if (timing.observeMs !== null || !timing.observeIds.every(id => views.has(id))) return;
  await nextFrame(); timing.observeMs = Math.round(performance.now() - timing.started);
}
// TWIN-03: observation area first, then the rest in growth order, generated by a pool of module workers. The page only adds
// meshes (one region per frame) and then makes the same connection check and territory analysis as load(). The frontier
// evaluation inside that analysis runs once in a worker; its derivable caches (terrain probes, target terrain) are copied in.
function loadProgressive(saved) {
  return run('LOADING MANHATTAN x FEZ SHOWCASE', async () => {
    restoreWorld(saved);
    const timing = state.timing; const total = world.chunks.size;
    const byGrowth = [...world.chunks.values()].sort((a, b) => a.growthStep - b.growthStep || a.chunkId.localeCompare(b.chunkId));
    const order = [...byGrowth.filter(inObservation), ...byGrowth.filter(c => !inObservation(c))].map(c => c.chunkId);
    const n = Math.min(TWIN_WORKERS, order.length); timing.workers = n;
    const progress = phase => { $('#statusText').textContent = `LOADING SHOWCASE · ${views.size} / ${total} REGIONS · OBSERVATION AREA ${timing.observeIds.filter(id => views.has(id)).length} / ${timing.observeIds.length}${phase ? ` · ${phase}` : ''}`; $('#timeInfo').textContent = loadTimingText(timing); };
    const workers = Array.from({ length: n }, () => new Worker(new URL('./chunkWorker.js', import.meta.url), { type: 'module' }));
    try {
      await new Promise((resolve, reject) => {
        let next = 0; let done = 0; let chain = Promise.resolve();
        const feed = w => { if (next < order.length) w.postMessage({ type: 'chunk', chunkId: order[next++] }); };
        for (const w of workers) {
          w.onerror = e => reject(new Error(e.message || 'chunk worker failed'));
          w.onmessage = ({ data }) => {
            if (data.type === 'error') { reject(new Error(data.message)); return; }
            if (data.type !== 'chunk') return;
            feed(w);
            chain = chain.then(async () => {
              const t1 = performance.now();
              world.chunks.set(data.chunkId, data.chunk);
              if (data.chunk.role === 'core') world.cities.set(data.chunk.cityId, { ...world.cities.get(data.chunk.cityId), generationStatus: 'core generated' });
              renderChunk(data.chunk, data.layers);
              if (JSON.stringify(data.chunk.expectedSignatures) !== JSON.stringify(data.chunk.outputs.signatures)) state.mismatches.push({ chunkId: data.chunkId, expected: data.chunk.expectedSignatures, now: data.chunk.outputs.signatures });
              timing.chunks.push({ chunkId: data.chunkId, cityId: data.chunk.cityId, dataMs: data.workerMs, renderMs: Math.round(performance.now() - t1), stages: data.chunk.outputs.ms });
              if (timing.firstRenderMs === null) { await nextFrame(); timing.firstRenderMs = Math.round(performance.now() - timing.started); }
              await noteObservation(timing);
              progress();
              await nextFrame();
              if (++done === order.length) resolve();
            }).catch(reject);
          };
          w.postMessage({ type: 'init', saved });
          feed(w);
        }
      });
      timing.totalMs = Math.round(performance.now() - timing.started);
      progress('CONNECTIONS AND TERRITORY');
      const tw = performance.now();
      const warm = await new Promise((resolve, reject) => { workers[0].onmessage = ({ data }) => (data.type === 'warm' ? resolve(data) : data.type === 'error' ? reject(new Error(data.message)) : null); workers[0].postMessage({ type: 'warm', chunks: [...world.chunks.values()] }); });
      for (const [k, v] of warm.probes) if (!world.probes.has(k)) world.probes.set(k, v);
      if (growth.adapter) for (const [k, v] of warm.terrain) if (!growth.adapter.morph.terrainCache.has(k)) growth.adapter.morph.terrainCache.set(k, { ...v, height: createSampler(v.terrain.fields).height });
      timing.warmMs = Math.round(performance.now() - tw); timing.warmWorkerMs = warm.workerMs;
      const tf = performance.now(); finishRestore(saved); timing.finishMs = Math.round(performance.now() - tf);
    } finally { workers.forEach(w => w.terminate()); }
    timing.memoryMB = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
  });
}
const loadTimingText = t => `${t.loader} load${t.workers ? ` (${t.workers} workers)` : ''} · first region ${t.firstRenderMs ?? '—'} ms · observation area (${t.observeIds.length} regions) ${t.observeMs ?? '—'} ms · all regions ${t.totalMs || '—'} ms · world ready ${t.readyMs ?? '—'} ms${t.previewMs != null ? ` · preview ${t.previewMs} ms` : ''} · longest frame gap ${Math.round(frameWatch.maxGapMs)} ms (${frameWatch.longFrames} over 200 ms)`;
const stateWithTerritory = () => ({ ...world.serialise(), ...(territory?.derived ? { territory: territory.snapshot() } : {}) });
const saveLocal = () => { localStorage.setItem(STORAGE_KEY, JSON.stringify(stateWithTerritory())); $('#saveState').textContent = `saved: seed ${world.worldSeed}, ${world.chunks.size} chunks, growth step ${world.growth.step} (browser storage)`; };
const loadLocal = () => { const raw = localStorage.getItem(STORAGE_KEY); if (!raw) { $('#saveState').textContent = 'nothing saved'; return queue; } return load(JSON.parse(raw)); };

// ---------- UI ----------
const gui = new GUI({ title: 'A City of Cities (G01 + G02)', container: $('#gui') });
const growLocks = []; // TWIN-03: Grow controls disabled while the showcase loads
// WORLD-01: the growing-world controls (existing functions: growSteps, state.cancel, generate, fitOverview).
if (GROWING) {
  const gw = gui.addFolder('Growing world');
  if (ORIGIN) gw.add({ city: GROWING_CITIES[0] }, 'city', { Manhattan: 'manhattanGrid', Fez: 'fezOrganicCore', Venice: 'veniceWaterNetwork' }).name('Origin city (reloads)').onChange(v => { location.search = `?world=origin&city=${v}&worldSeed=${ui.worldSeed}`; });
  const presets = { 'Manhattan + Fez + Venice': 'manhattanGrid,fezOrganicCore,veniceWaterNetwork', 'Manhattan + Fez': 'manhattanGrid,fezOrganicCore', Manhattan: 'manhattanGrid', Fez: 'fezOrganicCore', Venice: 'veniceWaterNetwork', Chicago: 'chicagoGrid' };
  if (TWIN) { gw.add({ stage: TWIN_STAGE }, 'stage', Object.fromEntries(Object.entries(TWIN_STAGES).map(([k, [label, step]]) => [`${label} (step ${step})`, k]))).name('Showcase stage (reloads)').onChange(v => { const q = new URLSearchParams(location.search); q.set('stage', v); location.search = `?${q}`; }); gw.add({ f: () => window.__originLab.fitRegion(...TWIN_OBSERVE) }, 'f').name('Observation area (meeting edge)'); gw.add({ f: () => fitOverview('top') }, 'f').name('Overview (both cities)'); gw.add({ f: () => streetView() }, 'f').name('Street view (eye height 1.7 m)'); }
  if (!ORIGIN && !TWIN) gw.add({ cities: GROWING_CITIES.join(',') }, 'cities', presets).name('City DNA (reloads)').onChange(v => { location.search = `?world=growing&cities=${v}&worldSeed=${ui.worldSeed}`; });
  growLocks.push(gw.add({ f: () => growSteps(1) }, 'f').name('Grow one step'));
  growLocks.push(gw.add({ f: () => growSteps(GROWTH_RULES.maxStepsPerRun) }, 'f').name('Auto grow (up to 30 steps)'));
  gw.add({ f: () => { state.cancel = true; } }, 'f').name('Pause (after the current step)');
  // TWIN-04 presentation: in the showcase, Reset reloads the saved stage (worker loader, same result as opening the page).
  gw.add({ f: () => (TWIN ? (state.twinLoading ? null : loadTwin()) : generate('RESET (SAME SEED)')) }, 'f').name(TWIN ? 'Reset (reload saved stage)' : 'Reset to the initial world');
  gw.add({ f: () => { ui.viewMode = 'top'; fitOverview(); } }, 'f').name('Top view');
  gw.add({ f: () => { ui.viewMode = 'axo'; fitOverview(); } }, 'f').name('Axonometric view');
  for (const [k, label] of [['showTerrain', 'Terrain'], ['showWater', 'Water'], ['showRoads', 'Roads'], ['showBuildings', 'Buildings']]) { ui[k] = true; gw.add(ui, k).name(label).onChange(applyVisibility); }
  if (ORIGIN) { const col = gw.addFolder('Enabled City Collection (reloads)'); for (const id of VERIFIED) { const o = { on: COLLECTION.includes(id) }; col.add(o, 'on').name(`${id}${id === ORIGIN_PROTOTYPE() ? ' (origin)' : ''}`).onChange(v => { const next = v ? [...COLLECTION, id] : COLLECTION.filter(x => x !== id); location.search = `?world=origin&city=${GROWING_CITIES[0]}&worldSeed=${ui.worldSeed}&collection=${next.join(',')}`; }); } }
  if (TWIN) ui.showPreview = query.get('preview') !== '0'; // TWIN-01: the same render-only terrain preview between and around the two cities
  if (TWIN) { ui.showVegetation = query.get('vegetation') !== '0'; gw.add(ui, 'showVegetation').name('Vegetation').onChange(applyVisibility); }
  if (TWIN) { ui.crossPath = query.get('crossPath') === '1'; gw.add(ui, 'crossPath').name('Cross-city RoadGraph path (debug)').onChange(applyVisibility); } // TWIN-04
  if (ZONING) { ui.zoningDebug = 'off'; gw.add(ui, 'zoningDebug', ZONING_MODES).name('Zoning debug (TWIN-05)').onChange(v => zoningView.setMode(v)); } // TWIN-05
  if (ORIGIN || TWIN) gw.add(ui, 'showPreview').name('Surrounding terrain (preview, not grown)').onChange(refreshPreview);
  if (ORIGIN) gw.add(animateGrowth, 'enabled').name('Animate growth stages');
}
gui.add(ui, 'worldSeed', PARAMS.worldSeed.min, PARAMS.worldSeed.max, 1).name('World seed');
gui.add({ f: () => generate() }, 'f').name('Generate six origins');
gui.add({ f: () => generate('REGENERATING (SAME SEED)') }, 'f').name('Regenerate');
gui.add({ f: reset }, 'f').name('Reset');
const grow = gui.addFolder('Growth (G02)');
growLocks.push(grow.add({ f: () => growSteps(1) }, 'f').name('Grow one step'));
grow.add(ui, 'steps', 1, GROWTH_RULES.maxStepsPerRun, 1).name('Steps (max 30)');
growLocks.push(grow.add({ f: () => growSteps(ui.steps) }, 'f').name('Grow multiple steps'));
grow.add({ f: () => { state.cancel = true; } }, 'f').name('Stop after current step');
grow.add({ f: resetToOrigins }, 'f').name('Reset to origins');
grow.add(ui, 'growthFrontier').name('Show growth frontier').onChange(applyVisibility);
grow.add(ui, 'ownership').name('Show city territory').onChange(applyVisibility);
grow.add(ui, 'history').name('Show growth history').onChange(applyVisibility);
const mg = gui.addFolder('Morphological growth (G02b)');
mg.add(ui, 'morphCity', { 'All cities': 'all', ...Object.fromEntries(CITY_IDS.map(id => [cityLabel(id), id])) }).name('City').onChange(() => refreshOverlays());
mg.add({ f: () => growMorph() }, 'f').name('Grow selected city (road-first)');
mg.add(ui, 'morphFronts').name('Show growth fronts').onChange(() => refreshOverlays());
mg.add(ui, 'inheritedRoads').name('Show inherited roads').onChange(applyVisibility);
mg.add(ui, 'morphology').name('Show parent–child morphology').onChange(applyVisibility);
mg.add(ui, 'connectivity').name('Show road connectivity').onChange(applyVisibility);
mg.add(ui, 'chunkBorders').name('Show chunk boundaries').onChange(applyVisibility);
mg.add(ui, 'history').name('Show growth history').onChange(applyVisibility);
const rd = gui.addFolder('Road-driven growth (G02c-01)');
rd.add(ui, 'growthMode', { 'Chunk frontier (G02)': 'chunk', 'Real road fronts (G02c)': 'road' }).name('Scheduler candidates (apply on Generate)');
rd.add(ui, 'gradeProfile', { 'No ramp plan (G02c-01: 3 m rule)': 'none', 'Conservative 4 %': 'conservative', 'Baseline 6 %': 'baseline', 'Permissive 8 %': 'permissive' }).name('Ramp grade (apply on Generate)');
rd.add({ f: () => growSteps(1) }, 'f').name('Grow one scheduled step');
rd.add(ui, 'rampAccepted').name('Show accepted ramps').onChange(applyVisibility);
rd.add(ui, 'rampRejected').name('Show unconnected road ends').onChange(applyVisibility);
rd.add(ui, 'rampSeam').name('Show terrain seam conflicts').onChange(applyVisibility);
rd.add(ui, 'rampLabels').name('Show ramp numbers').onChange(applyVisibility);
rd.add(ui, 'junctionRamps').name('Ramps may pass one junction, G02c-03a (apply on Generate)');
rd.add(ui, 'rampOverlay').name('Connection overlay (debug)').onChange(applyVisibility);
rd.add(ui, 'integrity').name('Network integrity gate, G02c-R1 (apply on Generate)');
rd.add(ui, 'integrityLayer').name('Network integrity layer (debug)').onChange(() => refreshOverlays());
rd.add(ui, 'integrityMode', { 'By class': 'class', 'By component': 'component' }).name('Integrity colours').onChange(() => refreshOverlays());
const em = gui.addFolder('Natural encounters (G03c-01)');
em.add(ui, 'emergent').name('Detect encounters (apply on Generate)');
em.add(ui, 'interCity').name('Inter-city connections, G03c-02 (apply on Generate)');
em.add(ui, 'encBoundary').name('Show encounter boundaries').onChange(applyVisibility);
em.add(ui, 'encPorts').name('Show proposals per road end').onChange(applyVisibility);
em.add(ui, 'encLabels').name('Show encounter states').onChange(applyVisibility);
rd.add(ui, 'morphFronts').name('Show road growth fronts').onChange(() => refreshOverlays());
rd.add(ui, 'growthFrontier').name('Show accepted / rejected candidates').onChange(applyVisibility);
rd.add(ui, 'inheritedRoads').name('Show generated (continued) roads').onChange(applyVisibility);
rd.add(ui, 'history').name('Show parent–child relationship').onChange(applyVisibility);
const enc = gui.addFolder('Urban encounter (G03b, test fixture)');
enc.add(ui, 'fixture', Object.fromEntries(Object.entries(ENCOUNTER_FIXTURES).map(([k, f]) => [f.title, k]))).name('Scenario');
enc.add({ f: () => runFixture(ui.fixture) }, 'f').name('Run Chicago × Fez scenario');
enc.add({ f: () => runFixture(ui.fixture, 1) }, 'f').name('Run first step only');
enc.add({ f: () => runFixture(world.fixture ?? ui.fixture, Infinity, false) }, 'f').name('Continue scenario');
enc.add(ui, 'encounterZones').name('Show encounter zones').onChange(applyVisibility);
enc.add(ui, 'candidateConnections').name('Show candidate connections').onChange(applyVisibility);
enc.add(ui, 'interfaces').name('Show accepted / rejected interfaces').onChange(applyVisibility);
enc.add(ui, 'encounterConnectivity').name('Show road connectivity').onChange(applyVisibility);
enc.add(ui, 'morphDifference').name('Show morphological difference').onChange(applyVisibility);
enc.add(ui, 'chunkBorders').name('Show chunk boundaries').onChange(applyVisibility);
const terr = gui.addFolder('Territory (G03a)');
terr.add(ui, 'territory').name('Show city territories').onChange(applyVisibility);
terr.add(ui, 'boundaries').name('Show territory boundaries').onChange(applyVisibility);
terr.add(ui, 'constraints').name('Show ecological constraints').onChange(applyVisibility);
terr.add(ui, 'growthFrontier').name('Show growth frontiers').onChange(applyVisibility);
terr.add(ui, 'relationships').name('Show city relationships').onChange(applyVisibility);
const growthRules = grow.addFolder('Growth weights (apply on Generate)');
for (const key of Object.keys(GROWTH_PARAMS)) growthRules.add(ui, key, GROWTH_PARAMS[key].min, GROWTH_PARAMS[key].max, GROWTH_PARAMS[key].step).name(key);
growthRules.close();
gui.add({ f: saveLocal }, 'f').name('Save world state');
gui.add({ f: loadLocal }, 'f').name('Load world state');
gui.add({ f: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(stateWithTerritory(), null, 2)], { type: 'application/json' })); a.download = `city-of-cities-${world.worldSeed}-step${world.growth.step}.json`; a.click(); } }, 'f').name('Export state (JSON)');
const fileInput = Object.assign(document.createElement('input'), { type: 'file', accept: 'application/json' });
fileInput.addEventListener('change', async () => { const file = fileInput.files[0]; if (file) load(JSON.parse(await file.text())); fileInput.value = ''; });
gui.add({ f: () => fileInput.click() }, 'f').name('Import state (JSON)');
gui.add(ui, 'city', Object.fromEntries(CITY_IDS.map(id => [cityLabel(id), id]))).name('Selected city').onChange(id => { state.selected = id; refreshOverlays(); renderPanel(); });
gui.add({ f: () => focusCity() }, 'f').name('Focus selected city');
gui.add({ f: () => fitOverview('top') }, 'f').name('Overview (top)');
gui.add({ f: () => fitOverview('axo') }, 'f').name('Overview (oblique)');
gui.add(ui, 'candidates').name('Show origin suitability (selected city)').onChange(applyVisibility);
gui.add({ f: () => fitCandidates() }, 'f').name('View selected city sites');
gui.add(ui, 'debug').name('Show ID / coordinate debug').onChange(applyVisibility);
gui.add(ui, 'frontier').name('Show potential growth directions').onChange(applyVisibility);
const vis = gui.addFolder('City visibility (no regeneration)');
for (const id of CITY_IDS) vis.add(ui.visible, id).name(cityLabel(id)).onChange(applyVisibility);
vis.close();
const rules = gui.addFolder('Placement rules (apply on Generate)');
for (const key of Object.keys(PARAMS).filter(k => k !== 'worldSeed')) rules.add(ui, key, PARAMS[key].min, PARAMS[key].max, PARAMS[key].step).name(key);
rules.close();
// WORLD-04: one Debug switch shows the research folders, panels, legend, chunk labels and frames; off, only the world controls remain.
if (GROWING) {
  const keep = new Set([gui.folders[0], gui.controllers.find(c => c.property === 'worldSeed')]);
  const chrome = on => {
    for (const c of [...gui.folders, ...gui.controllers]) if (!keep.has(c)) c.show(on);
    for (const el of document.querySelectorAll('.stats > div, .legend')) if (!['worldInfo', 'growthInfo', 'timeInfo'].includes(el.querySelector('dd')?.id)) el.hidden = !on;
    ui.chunkBorders = on; applyVisibility();
  };
  gui.folders[0].add(ui, 'worldDebug').name('Debug overlays').onChange(chrome);
  chrome(ui.worldDebug);
}

function renderPanel() {
  const t = state.timing;
  $('#worldInfo').textContent = world.cities.size ? `seed ${world.worldSeed} · ${world.cities.size} origins · ${world.chunks.size} chunks · growth step ${world.growth.step}, max generation ${world.growth.generation}${world.growth.stalled ? ' · STALLED' : ''} · min distance ${world.params.minOriginDistance}, search radius ${world.params.searchRadius}, k ${world.params.selectionSharpness}${world.placement?.failures?.length ? ` · FAILURES: ${world.placement.failures.map(f => `${f.cityId}: ${f.reason}`).join('; ')}` : ''}` : 'no world (Generate world origins)';
  $('#orderInfo').textContent = world.placement ? `claim order (fewest qualified sites first, ties by seeded hash): ${world.placement.order.map(cityLabel).join(' → ')}` : '—';
  const o = world.cities.get(state.selected);
  const c = o ? world.chunks.get(o.originChunkId) : null;
  $('#cityInfo').textContent = o ? `${o.cityId} · origin ${o.originChunkId} · cell (${o.worldCoordinate.gx}, ${o.worldCoordinate.gy}) · world (${o.worldPosition.x}, ${o.worldPosition.z}) m · citySeed ${o.citySeed} · ${o.generationStatus} · generation ${o.growthGeneration}` : '—';
  $('#placementInfo').textContent = o ? `${o.placementReason.text} · ${o.placementReason.screened} screened, ${o.placementReason.probed} probed, ${o.placementReason.rejected} rejected · ${o.placementReason.hypothesis}` : '—';
  $('#chunkInfo').textContent = c ? `terrain seed ${c.terrainSeed} · ${c.terrainType} · variation ${c.generationParameters.variation} · urbanSeed ${c.generationParameters.urbanSeed} · ${c.generationParameters.idMode} · ${c.generationParameters.terrainMode}${c.outputs ? ` · ${c.outputs.counts.roadKm} km roads, ${c.outputs.counts.blocks} blocks, ${c.outputs.counts.parcels} parcels, ${c.outputs.counts.buildings} buildings · resolved DNA ${c.outputs.resolvedDNA} (fit ${c.outputs.fitScore})` : ''}` : '—';
  $('#dnaInfo').textContent = o ? `Morphology: ${Object.entries(o.morphologyDNA).map(([k, v]) => `${k} ${v}`).join(' · ')} | Growth (A): rate ${o.growthDNA.rate}, water ${o.growthDNA.waterDependency}, axis ${o.growthDNA.directionPreference ?? 'none'}, compactness ${o.growthDNA.compactness}` : '—';
  const f = o ? world.frontierOf(o.cityId) : [];
  void f;
  const stats = growth.cityStats();
  $('#growthInfo').innerHTML = CITY_IDS.map(id => { const s = stats[id]; const reasons = Object.entries(s.rejectionReasons).map(([k, v]) => `${k} ×${v}`).join('; '); return `<b>${cityLabel(id)}</b> (${GROWTH_DNA[id].direction}, rate ${GROWTH_DNA[id].rate}): ${s.chunks} chunks, grown ${s.grown}, ${s.eligible} eligible / ${s.rejected} rejected, best ${s.best.toFixed(3)}, idle ${s.stepsSinceLastGrowth} steps${reasons ? ` — ${reasons}` : ''}`; }).join('<br>');
  const sc = state.selectedChunk ? world.chunks.get(state.selectedChunk) : null;
  const sd = sc?.outputs?.localDNA; // ORIGIN-04: click a region to read its Local DNA
  $('#growthChunkInfo').textContent = sc ? `${sd ? `Urban DNA: ${sd.dominantPrototype} (${sd.outcome}) · instance ${sd.cityInstanceId} · shares ${Object.entries(sd.weights).map(([k, v]) => `${k} ${v}`).join(' / ')} · parent ${sd.lineageReference?.parentRegionId ?? '— (origin)'} · ${sd.explanation ?? 'origin DNA'} · `: ''}${sc.chunkId} · ${sc.cityId} · ${sc.role} · parent ${sc.parentChunkId ?? '— (core)'} · core ${sc.coreChunkId} · generation ${sc.generation} · step ${sc.growthStep} · terrain seed ${sc.terrainSeed} (${sc.terrainType}) · ${sc.generationStatus}${sc.growthReason ? ` · ${sc.growthReason.groups ? `suitability: ${Object.entries(sc.growthReason.groups).map(([k, v]) => `${k} ${v}`).join(', ')} · ` : ''}${sc.growthReason.text}${sc.growthReason.unavailable?.length ? ` · unavailable: ${sc.growthReason.unavailable.join('; ')}` : ''}` : ''}${sc.outputs ? ` · ${sc.outputs.counts.roadKm} km roads, ${sc.outputs.counts.buildings} buildings` : ''}` : 'click a chunk';
  const d = territory?.derived;
  const tt = d?.territories.find(x => x.cityId === state.selected);
  const fmt = o => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', ');
  $('#territoryInfo').textContent = tt ? `${tt.cityId}: ${tt.chunkCount} chunks (${tt.viableChunks} with buildings) · chunk coverage ${tt.territoryArea.chunkCoverageKm2} km², built footprint ${tt.territoryArea.builtFootprintKm2} km², parcels ${tt.territoryArea.parcelKm2} km², water inside ${tt.territoryArea.waterInsideKm2} km² · max generation ${tt.maxGeneration} · ${tt.activeFrontiers.length} active / ${tt.blockedFrontiers.length} blocked frontiers${tt.stopReason ? ` · STOPPED: ${tt.stopReason}` : ''} · neighbours: ${tt.neighboringCities.join(', ') || 'none'} · external boundary ${(tt.boundaryLengthM.external / 1000).toFixed(1)} km (${fmt(tt.boundaryLengthM.byType)})` : '—';
  $('#worldTerritoryInfo').textContent = d ? `step ${d.metrics.step} · ${d.metrics.totalChunks} chunks · urbanised: coverage ${d.metrics.urbanized.chunkCoverageKm2} km², built footprint ${d.metrics.urbanized.builtFootprintKm2} km² · cells: ${fmt(d.metrics.cells)} · evaluated non-urban ${d.metrics.evaluatedNonUrbanKm2} km² · ecological ${d.metrics.ecologicalConstraintKm2} km² · inter-city shared edges ${d.metrics.interCityAdjacencies.sharedEdges} (${d.metrics.interCityAdjacencies.cityPairs} pairs, ${d.metrics.interCityAdjacencies.cornerContactPairs} corner contacts)${state.territoryRestore ? ` · load: ${state.territoryRestore}` : ''}` : '—';
  $('#relationInfo').innerHTML = d ? d.relationships.filter(r => r.relation === 'directAdjacency' || r.cornerContact || r.nearest.gapCells <= 3).map(r => `${cityLabel(r.cities[0])}–${cityLabel(r.cities[1])}: <b>${r.relation}</b>${r.cornerContact ? ' (corner contact)' : ''}, ${(r.nearest.centreDistanceM / 1000).toFixed(1)} km, gap ${r.nearest.gapCells} · barrier: ${r.environmentalBarrier} · connection: ${r.verifiedConnection}`).join('<br>') || 'no pair within 3 cells' : '—';
  const me = world.growth.history.filter(e => e.mode === 'g02b-road-first').at(-1);
  const mc = state.morphConnectivity?.[me?.cityId];
  $('#morphInfo').textContent = state.morphFailure ? `FAILED (${state.morphFailure.cityId}, step ${state.morphFailure.step}): ${state.morphFailure.reason} — ${state.morphFailure.fronts.map(f => `${f.growthFrontId.split(':').slice(1).join(' ')}: ${f.reason}`).join('; ')}` : me ? `${me.growthEventId}: ${me.sourceGrowthFrontId} → ${me.targetChunkId} · ${me.connections.length} roads joined (max position error ${Math.max(0, ...me.connections.map(c => c.positionErrorM))} m, max height step ${Math.max(0, ...me.connections.map(c => Math.abs(c.elevationStepM)))} m) · ${me.localAdaptations.unmatchedEntries.length} unmatched entries · ${me.generatedBlockIds.length} blocks, ${me.generatedParcelIds.length} / ${me.parcelsTotal} parcels on inherited roads · rejected: ${me.rejectedConstraints.map(r => r.growthFrontId.split(':').slice(1).join(' ')).join(', ') || 'none'}${mc ? ` · road graph: ${mc.components} component(s), ${Math.round(mc.mainComponentShare * 100)} % connected to the core` : ''}${state.morphRestore ? ` · load: ${state.morphRestore}` : ''}` : 'no G02b growth yet';
  const re = world.growth.history.filter(e => e.scheduler === 'g02c-01').at(-1);
  const attempts = world.growth.roadAttempts ?? [];
  const ramps = world.growth.history.flatMap(e => e.ramps ?? []);
  const rampText = world.growth.gradeProfile ? ` · ramps (${world.growth.gradeProfile}): ${ramps.filter(r => r.status === 'accepted').length} accepted, ${ramps.filter(r => r.status === 'flush').length} flush, ${ramps.filter(r => !['accepted', 'flush'].includes(r.status)).length} unconnected` : '';
  $('#roadInfo').textContent = growth.growthMode !== 'road' ? 'chunk frontier (G02); choose real road fronts and Generate' : rampText + ' · ' + (re ? `${re.growthReason.text} · ${re.connections.length} parent + ${re.neighbourConnections.length} neighbour joins, ${re.localAdaptations.unmatchedEntries.length} unmatched · ${attempts.length} failed attempt(s) so far${world.growth.stalled ? ` · STALLED: ${world.growth.stalled.reason}` : ''}` : `no road-driven step yet${world.growth.stalled ? ` · STALLED: ${world.growth.stalled.reason}` : ''}`);
  const segs = world.growth.encounters ?? [];
  $('#emergentInfo').textContent = world.growth.encounters ? (segs.map(s => `${s.encounterId} (${s.origin === 'placement' ? 'near at placement' : `emerged step ${s.firstStep}`}): ${Object.entries(s.states).filter(([, v]) => v).map(([k]) => k).join(' + ')} · ${s.relationshipStatus} · ${s.validationStatus}`).join(' | ') || 'no encounter yet') : 'detection off (Natural encounters folder, then Generate)';
  const encs = world.fixture ? state.encounters ?? [] : [];
  $('#encounterInfo').textContent = world.fixture ? `TEST FIXTURE ${world.fixture} (cores placed by hand) · ` + (encs.map(e => `${e.encounterId}: ${e.currentRelationship} · states ${Object.entries(e.states).filter(([, v]) => v).map(([k]) => k).join(', ')} · ${e.validationStatus} · ${e.decisionReason}`).join(' | ') || 'no encounter (cities more than 3 cells apart)') + ` · decisions: ${(world.growth.encounterDecisions ?? []).map(d => `${d.newcomer}→${d.targetCell.gx},${d.targetCell.gy}: ${d.outcome} (${d.acceptedInterfaces.length} accepted / ${d.rejectedInterfaces.length} rejected)`).join('; ') || 'none'}` : 'no fixture loaded (Urban encounter folder)';
  const last = state.growthTiming.at(-1);
  $('#growthTimeInfo').textContent = state.growthTiming.length ? `${state.growthTiming.length} steps · last step ${last.totalMs} ms (evaluate ${last.evaluateMs}, generate ${last.generateMs}, refresh ${last.refreshMs ?? 'n/a'}, render ${last.renderMs}) + animation ${last.animationMs ?? 'off'} ms · heap ${last.heapMB ?? 'n/a'} MB` : '—';
  $('#timeInfo').textContent = t?.loader ? `${loadTimingText(t)} · heap ${t.memoryMB ?? 'n/a'} MB` : t ? `placement ${t.placementMs} ms (${t.probes} terrain probes) · first city rendered ${t.firstRenderMs ?? '—'} ms · six chunks ${t.chunks.reduce((s, x) => s + x.dataMs, 0)} ms data + ${t.chunks.reduce((s, x) => s + x.renderMs, 0)} ms render · total ${t.totalMs} ms · heap ${t.memoryMB ?? 'n/a'} MB` : '—';
}

// Click a city to inspect it.
const raycaster = new THREE.Raycaster(); const pointer = new THREE.Vector2(); let down = null;
canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
  if (ui.integrityLayer) {
    const rectI = canvas.getBoundingClientRect();
    const it = integrityView.pick(e.clientX - rectI.left, e.clientY - rectI.top, projectToCanvas);
    if (it) { showIntegrityPick(it); return; }
  }
  if (ui.rampOverlay) {
    const rect1 = canvas.getBoundingClientRect();
    const it = overlay.pick(e.clientX - rect1.left, e.clientY - rect1.top, projectToCanvas);
    if (it) { showPick(it); return; }
  }
  if (replay && replay.view.network.root.visible) {
    const rect0 = canvas.getBoundingClientRect(); pointer.set(((e.clientX - rect0.left) / rect0.width) * 2 - 1, -((e.clientY - rect0.top) / rect0.height) * 2 + 1); raycaster.setFromCamera(pointer, camera);
    const road = raycaster.intersectObjects([replay.view.network.root], true).find(h => /^edge-\d+ /.test(h.object.name));
    if (road) { replay.pick(Number(road.object.name.match(/^edge-(\d+)/)[1])); return; }
  }
  const rect = canvas.getBoundingClientRect();
  pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects([...views.values()].map(v => v.chunk.terrain), false)[0];
  if (hit) { state.selected = hit.object.userData.cityId; state.selectedChunk = hit.object.userData.chunkId; ui.city = state.selected; gui.controllersRecursive().forEach(x => x.updateDisplay()); refreshOverlays(); renderPanel(); }
});

// G02c-03a: a world point in canvas pixels (for overlay picking and tests).
function projectToCanvas(p) { const v = new THREE.Vector3(p.x, p.y + 2, p.z).project(camera); return { x: ((v.x + 1) / 2) * canvas.clientWidth, y: ((1 - v.y) / 2) * canvas.clientHeight }; }
function showPick(it) {
  let el = document.querySelector('#rampPick');
  if (!el) { el = document.createElement('div'); el.id = 'rampPick'; el.style.cssText = 'margin:8px 0 0;background:rgba(12,16,19,0.92);color:#e6e9eb;font:12px/1.45 "Segoe UI",Arial;padding:8px 10px;border:1px solid #2c363c;border-radius:6px;white-space:pre-wrap'; canvas.insertAdjacentElement('afterend', el); }
  const d = describePick(it); el.innerHTML = `<b>Connection overlay · selected</b>\n${d.text.replace(/</g, '&lt;')}${d.svg}`; state.pick = { kind: it.kind, rampId: it.rampId, edgeId: it.edgeId ?? null, text: d.text, profile: Boolean(d.svg) };
}
function resize() {
  const { clientWidth: w, clientHeight: h } = canvas;
  if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); overlay.setResolution(new THREE.Vector2(w, h)); integrityView.setResolution(new THREE.Vector2(w, h)); camera.aspect = w / h; camera.updateProjectionMatrix(); }
}
// TWIN-03: while a showcase loads, the longest interval between two drawn frames (and the count above 200 ms) is recorded.
const frameWatch = { on: false, last: 0, maxGapMs: 0, longFrames: 0, frames: 0 };
renderer.setAnimationLoop(() => {
  if (frameWatch.on) { const t = performance.now(); if (frameWatch.last) { const gap = t - frameWatch.last; frameWatch.maxGapMs = Math.max(frameWatch.maxGapMs, gap); if (gap > 200) frameWatch.longFrames += 1; } frameWatch.last = t; frameWatch.frames += 1; }
  resize(); controls.update(); renderer.render(scene, camera);
});

// Lab hooks for the verifier (scripts/verify-city-of-cities.mjs).
window.__originLab = {
  ready: false,
  state: () => world.serialise(),
  origins: () => [...world.cities.values()],
  chunks: () => [...world.chunks.values()],
  timing: () => state.timing,
  builds: () => Object.fromEntries(state.builds),
  mismatches: () => state.mismatches,
  error: () => state.error,
  generate: seed => { if (seed) ui.worldSeed = seed; return generate(); },
  regenerate: () => generate('REGENERATING (SAME SEED)'),
  reset, saveLocal, loadLocal, load,
  setLayers: layers => { Object.assign(ui, layers); applyVisibility(); },
  setVisible: (cityId, on) => { ui.visible[cityId] = on; applyVisibility(); },
  select: cityId => { state.selected = cityId; ui.city = cityId; refreshOverlays(); renderPanel(); },
  fitCandidates: cityId => fitCandidates(cityId),
  overview: mode => fitOverview(mode),
  focus: cityId => focusCity(cityId),
  sceneChunkCount: () => views.size,
  streetView: () => streetView(), cameraState: () => ({ near: camera.near, far: camera.far, position: camera.position.toArray().map(v => +v.toFixed(2)), target: controls.target.toArray().map(v => +v.toFixed(2)), streetView: state.streetView ?? null }), // SCALE-01
  fitRegion: (gx0, gy0, gx1, gy1) => { resize(); camera.near = 5; state.streetView = null; const cx = ((gx0 + gx1) / 2) * CHUNK_SIZE; const cz = ((gy0 + gy1) / 2) * CHUNK_SIZE; const ex = (gx1 - gx0 + 1) * CHUNK_SIZE; const ez = (gy1 - gy0 + 1) * CHUNK_SIZE; const fit = (Math.max(ez, ex / camera.aspect) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.05; controls.target.set(cx, 0, cz); camera.position.set(cx, fit, cz + 1); camera.far = fit * 6; camera.updateProjectionMatrix(); controls.update(); },
  setAutoFit: on => { ui.autoFit = on; },
  layerSwitches: () => ({ terrain: ui.showTerrain, water: ui.showWater, roads: ui.showRoads, buildings: ui.showBuildings, preview: ui.showPreview ?? null }), // WORLD-03 (+ ORIGIN-01 preview)
  previewCells: () => (preview.root.visible ? [...preview.meshes.values()].map(m => ({ gx: m.userData.gx, gy: m.userData.gy })) : []), // ORIGIN-01
  // G02
  growSteps, resetToOrigins,
  // G02c-01
  roadCities: cities => { growth = new WorldGrowthController(world, controllerOptions({ growthMode: 'road', cities })); },
  roadReplay: replay => { growth = new WorldGrowthController(world, controllerOptions({ growthMode: 'road', replay })); },
  rampEvents: () => world.growth.history.filter(e => e.ramps),
  emergentEncounters: () => world.growth.encounters ?? [],
  // G02c-03a
  overlayItems: () => overlay.items.map(it => ({ kind: it.kind, rampId: it.rampId, role: it.role ?? null, edgeId: it.edgeId ?? null, chunkId: it.chunkId, point: it.points[Math.floor(it.points.length / 2)] })),
  projectToCanvas: p => projectToCanvas(p),
  picked: () => state.pick ?? null,
  // VIS-01a
  replayState: () => replay?.state() ?? null,
  replaySeek: t => replay?.seek(t),
  replayPlay: on => replay?.setPlaying(on),
  replayPickEdge: id => replay?.pick(id) ?? null,
  replayEvent: () => state.replayData?.event ?? null,
  interCityConnections: () => world.growth.interCityConnections ?? [],
  roadReach: cityId => cityRoadReach(world, cityId),
  morphGrow: cityId => growMorph(cityId),
  morphFronts: cityId => morph.fronts(cityId),
  morphConnectivity: cityId => morph.connectivity(cityId),
  morphFailure: () => state.morphFailure ?? null,
  morphRestore: () => state.morphRestore ?? null,
  // G03b
  fixture: (name, upTo = Infinity) => runFixture(name, upTo),
  continueFixture: () => runFixture(world.fixture, Infinity, false),
  encounters: () => state.encounters ?? [],
  encounterDecisions: () => world.growth.encounterDecisions ?? [],
  encounterPaths: () => state.encounterPaths ?? {},
  verifyConnections: () => verifyConnections(world),
  territorySnapshot: () => territory?.snapshot() ?? null,
  territoryRestore: () => state.territoryRestore ?? null,
  focusPoint: (x, z, d) => { controls.target.set(x, 20, z); camera.position.set(x + d * 0.55, d * 0.8, z + d * 0.75); camera.far = 60000; camera.updateProjectionMatrix(); controls.update(); },
  history: () => world.growth.history,
  cityStats: () => growth.cityStats(),
  frontier: () => growth.lastFrontier,
  growthTiming: () => state.growthTiming,
  twinState: () => state.twin ?? null, // TWIN-01 (read only)
  landUse: () => { const counts = {}; for (const c of world.chunks.values()) if (c.outputs?.landUse) { const k = c.cityId; counts[k] ??= { urban: 0, low: 0, productive: 0, natural: 0 }; for (const [cat, n] of Object.entries(c.outputs.landUse)) counts[k][cat] += n; } return { zoning: world.zoning === true, counts }; }, // TWIN-05 (read only)
  setZoningDebug: mode => zoningView.setMode(mode), // TWIN-05
  crossCityPath: () => { const p = state.crossPath; if (!p) return null; const { route, ...rest } = p; return { ...rest, routeNodes: route?.length ?? 0 }; }, // TWIN-04 (read only)
  twinLoad: () => ({ loading: Boolean(state.twinLoading), regions: views.size, timing: state.timing, frames: { maxGapMs: Math.round(frameWatch.maxGapMs), longFrames: frameWatch.longFrames, frames: frameWatch.frames }, camera: { position: camera.position.toArray().map(v => +v.toFixed(2)), target: controls.target.toArray().map(v => +v.toFixed(2)) }, growLocked: growLocks.map(c => c._disabled) }), // TWIN-03 (read only)
  vegetationStats: () => ({ ...vegetation.stats(), buildMs: Math.round(state.vegetationMs ?? 0), visible: vegetation.root.visible }), // TWIN-02 (read only)
  renderMs: (n = 30) => { const gl = renderer.getContext(); renderer.render(scene, camera); gl.finish(); const t = performance.now(); for (let i = 0; i < n; i += 1) { renderer.render(scene, camera); gl.finish(); } return +((performance.now() - t) / n).toFixed(2); }, // TWIN-02: mean frame render time (ms)
  // Performance pass (read only): per chunk, the playback stage and what is visible (for the Grow animation check).
  revealState: () => Object.fromEntries([...views].map(([id, v]) => [id, { stage: v.revealStage ?? null, roads: v.network.root.visible, buildings: v.buildings.root.visible, drawn: v.buildings.mesh ? v.buildings.mesh.geometry.drawRange.count : 0, total: v.buildings.mesh ? v.buildings.mesh.geometry.attributes.position.count : 0 }])),
  selectChunk: id => { state.selectedChunk = id; renderPanel(); },
  focusChunk: id => { const c = world.chunks.get(id); controls.target.set(c.worldOrigin.x, 20, c.worldOrigin.z); camera.position.set(c.worldOrigin.x + 520, 760, c.worldOrigin.z + 980); camera.far = 30000; camera.updateProjectionMatrix(); controls.update(); },
  // G02c-R1
  integrityItems: () => integrityView.items.map(({ points, integrity, ...it }) => ({ ...it, point: points[Math.floor(points.length / 2)] })),
  integrityState: () => state.integrity ?? null,
  integrityReport: () => networkIntegrityReport(world),
  memoryMB: () => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null),
};

fitOverview();
renderPanel();
function startReplay() {
  return run('REPLAY TIMELINE', async () => {
    const d = state.replayData;
    if (!d) throw new Error(`growth step ${query.get('replay')} was not reached (stalled or not grown)`);
    replay = new ReplayController({ scene, world, event: d.event, layers: d.layers, view: views.get(d.event.newChunkId), chunkTop: chunkTop.get(d.event.newChunkId), mount: canvas });
    const a = world.chunks.get(d.event.parentChunkId).worldCoordinate; const b = d.event.targetCoordinate;
    window.__originLab.fitRegion(Math.min(a.gx, b.gx), Math.min(a.gy, b.gy), Math.max(a.gx, b.gx), Math.max(a.gy, b.gy));
  });
}
// TWIN-01: load the saved showcase, cut to the chosen stage (history up to that step), then frame the observation area.
async function loadTwin() {
  ui.autoFit = false; ui.boundaryTransition = false;
  $('#statusText').textContent = 'LOADING MANHATTAN x FEZ SHOWCASE';
  growLocks.forEach(c => c.disable()); state.twinLoading = true; // TWIN-03: Grow only after every region, connections and territory
  frameWatch.on = true; frameWatch.last = 0; frameWatch.maxGapMs = 0; frameWatch.longFrames = 0; frameWatch.frames = 0;
  if (TWIN_LOADER === 'progressive') window.__originLab.fitRegion(...TWIN_OBSERVE); // TWIN-03: camera on the observation area at once; never moved again by the loader
  const saved = await (await fetch(TWIN_FILE)).json(); const k = saved.showcase?.stages?.[TWIN_STAGE] ?? TWIN_STAGES[TWIN_STAGE][1]; // TWIN-06: stages recorded by the build
  const cut = { ...saved, ...(ZONING ? { zoning: true } : {}), chunks: saved.chunks.filter(c => c.growthStep <= k), growth: { ...saved.growth, step: k, stalled: null, history: saved.growth.history.filter(e => e.step <= k), roadAttempts: (saved.growth.roadAttempts ?? []).filter(a => a.step <= k), interCityConnections: (saved.growth.interCityConnections ?? []).filter(r => (r.step ?? 0) <= k) } };
  state.twin = { stage: TWIN_STAGE, label: TWIN_STAGES[TWIN_STAGE][0], step: k, seed: saved.worldSeed, file: TWIN_FILE, loader: TWIN_LOADER, zoning: ZONING, frontier: FRONTIER };
  try {
    if (TWIN_LOADER === 'progressive') await loadProgressive(cut); else await load(cut);
    const tp = performance.now(); refreshPreview(); if (state.timing) state.timing.previewMs = Math.round(performance.now() - tp);
    if (TWIN_LOADER === 'serial') window.__originLab.fitRegion(...TWIN_OBSERVE); // TWIN-01 behaviour (comparison)
  } finally {
    state.twinLoading = false; growLocks.forEach(c => c.enable());
    if (state.timing) state.timing.frames = { maxGapMs: Math.round(frameWatch.maxGapMs), longFrames: frameWatch.longFrames, frames: frameWatch.frames };
    frameWatch.on = false; renderPanel();
  }
}
if (TWIN) loadTwin(); else
if (query.has('replay')) { ui.autoFit = false; generate(); growSteps(Number(query.get('replay'))); startReplay(); } else
if (query.has('fixture')) runFixture(query.get('fixture'), query.has('upTo') ? Number(query.get('upTo')) : Infinity);
else if (query.get('start') === '0') { $('#statusText').textContent = 'READY · NO WORLD'; window.__originLab.ready = true; } else {
  generate();
  if (Number(query.get('steps')) > 0) growSteps(Number(query.get('steps')));
}
