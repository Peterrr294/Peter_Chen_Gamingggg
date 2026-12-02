// REBOOT-01 City DNA schema and public registration API. Every city, built-in or custom, runs through the SAME fixed,
// deterministic five-stage pipeline; a City DNA spec only supplies the numbers each stage reads. A custom spec is
// validated and completed here (unknown fields dropped, numbers clamped to their spatial ranges, missing groups taken
// from a built-in `template` DNA of the same category), then registered in core/cityRegistry.js like the built-ins.
// Pure: no DOM, so Node, the worker, replay and the page normalise a spec to the identical object.
import { CITY_REGISTRY, BUILTIN_CITY_IDS, TERRAIN_RULES, getCityDNA, addCityToRegistry, listCities } from './cityRegistry.js';
import { hash32 } from './rng.js';

export const CITY_SCHEMA_VERSION = 'REBOOT-01/city-dna/v1';
export const CATEGORIES = Object.freeze(['grid', 'canal', 'radial', 'hillside', 'organic', 'polycentric']);
// built-in DNA that lends a custom city of each category its per-city tables (storeys, districts, floors, preview)
export const CATEGORY_TEMPLATE = Object.freeze({ grid: 'barcelona', canal: 'amsterdam', radial: 'paris', hillside: 'lisbon', organic: 'fez', polycentric: 'tokyo' });
const uniq = key => Object.freeze([...new Set(BUILTIN_CITY_IDS.map(id => CITY_REGISTRY[id].morphology[key]))]);
export const ROOF_TYPES = uniq('roofType'), FACADE_STYLES = uniq('facadeStyle'), LANDSCAPE_STYLES = uniq('landscapeStyle');

// [min, max, unit / meaning]. Every public parameter has a spatial meaning (AGENTS.md rule 6).
const RANGES = {
  'placement.minLandRatio': [0.2, 0.95, 'share of land in the 224 m founding sample'],
  'placement.maxWaterDistanceM': [150, 900, 'm to open water from the origin; null = water optional'],
  'network.primarySpan': [3, 10, 'cells of the 40 m lattice between avenues'],
  'network.secondarySpan': [1, 6, 'cells of the 40 m lattice between streets (<= primarySpan)'],
  'network.latticeWarp': [0, 40, 'm of organic lattice displacement'],
  'network.canalProb': [0, 0.3, 'probability a planned edge becomes a canal'],
  'network.alleyProb': [0, 0.9, 'probability of a calle / service alley'],
  'morphology.depthM': [6, 45, 'm lot depth'],
  'morphology.frontM': [4, 24, 'm lot frontage'],
  'morphology.courtProb': [0, 0.9, 'share of lots with an inner court'],
  'terrain.maxSlopeDeg': [6, 28, 'deg steepest mean founding slope'],
  'terrain.slopeAffinity': [-1, 1, 'growth preference for 12-28 deg terraced blocks (+ seeks, - avoids)'],
  'massing.heightScale': [0.5, 2, 'x the template floor range'],
};
export const CITY_DNA_SCHEMA = Object.freeze({
  version: CITY_SCHEMA_VERSION,
  pipeline: Object.freeze([
    { stage: 1, name: 'placement', reads: ['placement', 'terrain.maxSlopeDeg'], code: 'core/world.js placementCheck -> found', does: 'snap the origin to a 256 m cell; check island, coast, spacing (768 m), land share, water distance and slope' },
    { stage: 2, name: 'network', reads: ['network', 'category'], code: 'core/plan.js computePlan', does: 'one shared 40 m lattice: avenues / streets / alleys / canals from the local DNA shares' },
    { stage: 3, name: 'zoning', reads: ['category', 'terrain.slopeAffinity'], code: 'core/zoning.js blockZone + core/world.js candidates', does: 'commercial / mixed / residential / civic per block; terrace affinity; cliff reserve above 28 deg mean or 33 deg peak, with stricter limits under grid and canal DNA' },
    { stage: 4, name: 'morphology', reads: ['morphology', 'massing.heightScale'], code: 'core/blockGeometry.js generateBlock', does: 'parcels from frontage, courts, roofs, facades and storey heights' },
    { stage: 5, name: 'flora & narrative', reads: ['morphology.landscapeStyle', 'descriptor', 'cardColor', 'image', 'coverUrl'], code: 'core/mesh.js + main.js cards', does: 'street / yard trees and civic pieces; card art, descriptor and colour in the library' },
  ]),
  required: ['name'],
  enums: { category: CATEGORIES, roofType: ROOF_TYPES, facadeStyle: FACADE_STYLES, landscapeStyle: LANDSCAPE_STYLES, template: BUILTIN_CITY_IDS },
  ranges: Object.freeze(Object.fromEntries(Object.entries(RANGES).map(([k, [min, max, meaning]]) => [k, { min, max, meaning }]))),
  fixed: { 'placement.minSpacingM': 768 },
  example: {
    name: 'Zermatt (Alpine)', category: 'hillside', descriptor: 'Chalet terraces stepping up an alpine valley flank',
    cardColor: '#5b6f8a', density: 0.8, placement: { minLandRatio: 0.8, maxWaterDistanceM: null },
    network: { primarySpan: 4, secondarySpan: 2, latticeWarp: 28, alleyProb: 0.6 },
    morphology: { depthM: 12, frontM: 9, courtProb: 0.15, roofType: 'gabled', facadeStyle: 'timber-lattice', landscapeStyle: 'stone-terraces' },
    terrain: { maxSlopeDeg: 26, slopeAffinity: 1 },
  },
});

const num = (v, [lo, hi], dflt) => { const n = Number(v); if (v === null || v === undefined || v === '' || !Number.isFinite(n)) return dflt; return Math.min(hi, Math.max(lo, n)); };
const r2 = v => Math.round(v * 100) / 100;
export const slugCityId = name => String(name ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
const HEX = /^#[0-9a-f]{6}$/i;
export const COVER_URI = /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function hsl(h, s, l) { const f = n => { const k = (n + h / 30) % 12; const a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; }
// deterministic card colour from the id: a muted ink in the library's palette range
export const fallbackColor = id => hsl(hash32(...[...id].map(c => c.charCodeAt(0))) % 360, 0.32, 0.36);

// Deterministic card cover (SVG data URI): a cartographic diagram of the category on survey paper, inked in cardColor.
export function cityCardSvg({ id, name, category, cardColor }) {
  const ink = cardColor, h = hash32(...[...id].map(c => c.charCodeAt(0))); const R = (k) => ((hash32(h, k) % 1000) / 1000);
  let art = '';
  if (category === 'grid') for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) art += `<rect x="${14 + i * 38}" y="${14 + j * 38}" width="30" height="30" rx="2" fill="${ink}" fill-opacity="${(0.35 + 0.5 * R(i * 7 + j)).toFixed(2)}"/>`;
  else if (category === 'canal') { for (const r of [40, 76, 112, 148]) art += `<path d="M${128 - r} 256A${r} ${r} 0 0 1 ${128 + r} 256" fill="none" stroke="#7fa9b8" stroke-width="9"/>`; for (let k = 0; k < 40; k++) { const a = Math.PI * (1 + R(k)), r = 52 + 100 * R(k + 50); art += `<rect x="${(128 + r * Math.cos(a)).toFixed(1)}" y="${(256 + r * Math.sin(a)).toFixed(1)}" width="9" height="12" fill="${ink}" fill-opacity="0.75"/>`; } }
  else if (category === 'radial' || category === 'polycentric') { const cs = category === 'radial' ? [[128, 128]] : [[80, 90], [176, 100], [124, 184]]; for (const [cx, cy] of cs) { for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 + R(k); art += `<line x1="${cx}" y1="${cy}" x2="${(cx + 140 * Math.cos(a)).toFixed(1)}" y2="${(cy + 140 * Math.sin(a)).toFixed(1)}" stroke="${ink}" stroke-opacity="0.45" stroke-width="3"/>`; } art += `<circle cx="${cx}" cy="${cy}" r="16" fill="${ink}"/>`; } }
  else if (category === 'hillside') { for (let k = 0; k < 9; k++) { const y = 40 + k * 24; art += `<path d="M0 ${y} C 64 ${y - 18}, 160 ${y + 22}, 256 ${y - 6}" fill="none" stroke="#8e897f" stroke-width="1.2"/>`; for (let x = 8; x < 250; x += 22) if (R(k * 40 + x) > 0.35) art += `<rect x="${x}" y="${(y + 4 - 10 * Math.sin(x / 50 + k)).toFixed(1)}" width="15" height="10" fill="${ink}" fill-opacity="0.8"/>`; } art += '<path d="M150 70 L190 18 L232 70 Z" fill="#f4f2ec" stroke="#8e897f"/>'; }
  else for (let k = 0; k < 60; k++) art += `<rect x="${(12 + 220 * R(k)).toFixed(1)}" y="${(12 + 200 * R(k + 99)).toFixed(1)}" width="${(10 + 18 * R(k + 7)).toFixed(1)}" height="${(10 + 18 * R(k + 8)).toFixed(1)}" fill="${ink}" fill-opacity="0.7" transform="rotate(${(30 * R(k + 3) - 15).toFixed(1)})"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" fill="#eee8db"/>${art}<rect x="0" y="212" width="256" height="44" fill="${ink}"/><text x="12" y="240" font-family="Segoe UI, system-ui, sans-serif" font-size="17" font-weight="600" fill="#fbfaf7">${esc(name).slice(0, 26)}</text><rect x="1" y="1" width="254" height="254" fill="none" stroke="${ink}" stroke-width="2"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// Validate and complete any partial City DNA spec (object or JSON string). Returns { ok, city, warnings } or { ok: false, error }.
export function normalizeCitySpec(input) {
  let src = input; const warnings = [];
  if (typeof src === 'string') { try { src = JSON.parse(src); } catch (e) { return { ok: false, error: `Invalid JSON: ${e.message}` }; } }
  if (!src || typeof src !== 'object' || Array.isArray(src)) return { ok: false, error: 'A City DNA spec must be a JSON object' };
  const name = String(src.name ?? '').trim().slice(0, 40); if (!name) return { ok: false, error: 'The spec needs a "name"' };
  const id = slugCityId(src.id ?? name); if (!id) return { ok: false, error: 'The name / id must contain letters or digits' };
  let category = String(src.category ?? '').toLowerCase(); if (!CATEGORIES.includes(category)) { if (src.category != null) warnings.push(`unknown category "${src.category}", using "organic"`); category = 'organic'; }
  const template = BUILTIN_CITY_IDS.includes(src.template) ? src.template : CATEGORY_TEMPLATE[category]; const T = CITY_REGISTRY[template];
  const g = (grp, key) => src[grp]?.[key]; const R = k => RANGES[k];
  const pick = (val, list, dflt, label) => { if (val == null) return dflt; if (list.includes(val)) return val; warnings.push(`${label} "${val}" is not one of ${list.join(', ')}; using "${dflt}"`); return dflt; };
  const primarySpan = Math.round(num(g('network', 'primarySpan'), R('network.primarySpan'), T.network.primarySpan));
  const water = g('placement', 'maxWaterDistanceM');
  const city = {
    id, name, descriptor: String(src.descriptor ?? `${name}: a custom ${category} City DNA`).trim().slice(0, 120), category, template, custom: true,
    cardColor: HEX.test(src.cardColor ?? '') ? src.cardColor.toLowerCase() : fallbackColor(id),
    placement: {
      minLandRatio: r2(num(g('placement', 'minLandRatio'), R('placement.minLandRatio'), T.placement.minLandRatio)),
      maxWaterDistanceM: water === null ? null : water === undefined ? T.placement.maxWaterDistanceM : Math.round(num(water, R('placement.maxWaterDistanceM'), T.placement.maxWaterDistanceM ?? 400)),
      minSpacingM: CITY_DNA_SCHEMA.fixed['placement.minSpacingM'],
    },
    network: {
      primarySpan, secondarySpan: Math.min(primarySpan, Math.round(num(g('network', 'secondarySpan'), R('network.secondarySpan'), Math.min(primarySpan, T.network.secondarySpan)))),
      latticeWarp: Math.round(num(g('network', 'latticeWarp'), R('network.latticeWarp'), T.network.latticeWarp)),
      canalProb: r2(num(g('network', 'canalProb'), R('network.canalProb'), T.network.canalProb)),
      alleyProb: r2(num(g('network', 'alleyProb'), R('network.alleyProb'), T.network.alleyProb)),
    },
    morphology: {
      depthM: r2(num(g('morphology', 'depthM'), R('morphology.depthM'), T.morphology.depthM)),
      frontM: r2(num(g('morphology', 'frontM'), R('morphology.frontM'), T.morphology.frontM)),
      courtProb: r2(num(g('morphology', 'courtProb'), R('morphology.courtProb'), T.morphology.courtProb)),
      roofType: pick(g('morphology', 'roofType'), ROOF_TYPES, T.morphology.roofType, 'roofType'),
      facadeStyle: pick(g('morphology', 'facadeStyle'), FACADE_STYLES, T.morphology.facadeStyle, 'facadeStyle'),
      landscapeStyle: pick(g('morphology', 'landscapeStyle'), LANDSCAPE_STYLES, T.morphology.landscapeStyle, 'landscapeStyle'),
    },
    terrain: {
      maxSlopeDeg: r2(num(g('terrain', 'maxSlopeDeg'), R('terrain.maxSlopeDeg'), TERRAIN_RULES[category].maxSlopeDeg)),
      slopeAffinity: r2(num(g('terrain', 'slopeAffinity'), R('terrain.slopeAffinity'), TERRAIN_RULES[category].slopeAffinity)),
    },
    massing: { heightScale: r2(num(src.density ?? g('massing', 'heightScale'), R('massing.heightScale'), 1)) },
  };
  if (city.network.canalProb > 0 && city.category !== 'canal') warnings.push('canalProb > 0 on a non-canal category: canals will be planned near this origin');
  const img = typeof src.image === 'string' ? src.image.trim() : '';
  city.image = /^(data:image\/(png|jpeg|webp|svg\+xml)[;,]|https?:\/\/|\.\/assets\/)/i.test(img) && img.length < 600000 ? img : cityCardSvg(city);
  if (img && city.image !== img) warnings.push('image must be a data:image URI, an http(s) URL or ./assets/ path; using the generated card');
  // painted library cover (cardArt.js generateCityCover or an AI image, made on the page): a raster data URI < 600 KB, kept verbatim
  // so the worker / replay re-normalise to the identical object; absent -> the page paints one on demand
  const cover = typeof src.coverUrl === 'string' ? src.coverUrl.trim() : '';
  if (cover) { if (COVER_URI.test(cover) && cover.length < 600000) city.coverUrl = cover; else warnings.push('coverUrl must be a base64 png / jpeg / webp data URI under 600 KB; the page paints a cover instead'); }
  return { ok: true, city: Object.freeze(Object.fromEntries(Object.entries(city).map(([k, v]) => [k, v && typeof v === 'object' ? Object.freeze(v) : v]))), warnings };
}

// Normalise and register. Re-registering an identical spec is a no-op success (replay / worker sync); a different spec under
// an existing id, or a built-in id, is refused so a founded world can never change under its own feet.
export function registerCityDNA(input) {
  const n = normalizeCitySpec(input); if (!n.ok) return n;
  if (BUILTIN_CITY_IDS.includes(n.city.id)) return { ok: false, error: `"${n.city.id}" is a built-in city id; choose another name` };
  const prev = getCityDNA(n.city.id);
  if (prev) return JSON.stringify(prev) === JSON.stringify(n.city) ? { ok: true, city: prev, warnings: n.warnings, existing: true } : { ok: false, error: `A different city "${n.city.id}" is already registered` };
  addCityToRegistry(n.city); return { ok: true, city: n.city, warnings: n.warnings };
}
export const citySummaries = () => listCities().map(c => ({ id: c.id, name: c.name, category: c.category, custom: !!c.custom, template: c.template ?? null }));
