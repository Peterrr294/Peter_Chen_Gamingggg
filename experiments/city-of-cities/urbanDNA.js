// A City of Cities — ORIGIN-02 / 03 / 04 Urban DNA Library and Local DNA Resolver (pure data; runs in Node and the page).
//
// Three identities, never mixed:
//   prototypeId      a real-city reference DNA (registry entry); finite, versioned
//   cityInstanceId   a city that actually grows in one world: prototype + world seed + origin cell (stable, unbounded)
//   chunkId          a storage cell only (never an identity)
// Every growth region stores one Local DNA state (resolved BEFORE its roads, parcels and buildings are generated):
//   weights over enabled, generator-supported prototypes (dominant = largest), effective parcel / building traits blended
//   from the existing rule tables by those weights, the environment that pulled them, and its lineage (parent region).
// The resolver is deterministic: no random draw, neighbours read in stable order, environment from the world function.
import { DNA_STRATEGY } from '../seed-terrain/networkStrategies.js';
import { PARCEL_RULES } from '../seed-terrain/parcelRules.js';
import { BUILDING_RULES } from '../seed-terrain/buildingRules.js';

export const LIBRARY_VERSION = 'urban-dna-library/1';
// Support levels (ORIGIN-04): only Verified prototypes may take part in world growth.
export const STATUS = Object.freeze({ verified: 'Verified', supported: 'Generator Supported', configured: 'Profile Configured', reference: 'Reference Only' });
// Families of the existing research database (research/city-longlist-60.md, F1-F10). An entry may belong to several.
export const FAMILIES = Object.freeze({
  F1: 'Water network / island fabric', F2: 'Strong orthogonal grid', F3: 'Radial / axis / ring', F4: 'Organic historic core', F5: 'City wall / gate boundary',
  F6: 'Mountain / slope adaptation', F7: 'River / delta / flood adaptation', F8: 'Modernist planning / superblock', F9: 'Coast / narrow corridor', F10: 'Polycentric / network nodes',
});
// Morphological capabilities the generators really have (ORIGIN-04 section 02).
export const CAPABILITIES = Object.freeze({ gridNetwork: 'grid strategy', organicNetwork: 'organic strategy (least-cost lanes from entries)', canalNetwork: 'canalStreet strategy (needs real water)', terrainAdaptation: 'slope / water masks in every strategy', parcelScale: 'per-position parcel target (ParcelGenerator targetAt)', buildingDensity: 'per-position building rule (BuildingGenerator ruleAt)' });

// engine: the existing City DNA id that drives the generators (only six exist). Statuses are evidence-based:
// Verified = grew in the continuous growing world with a passing verifier (WORLD-01 Chicago, WORLD-02 / 04 Manhattan and
// Fez, WORLD-03 / 04 Venice); Generator Supported = runs on an existing strategy, not verified in the growing world.
const P = (prototypeId, displayName, families, status, traits, engine = null) => ({ prototypeId, displayName, families, status, engine, supportedGenerator: engine ? DNA_STRATEGY[engine] : null, ...traits });
const T = (terrainAffinity, waterAffinity, networkTraits, parcelTraits, buildingTraits) => ({ terrainAffinity, waterAffinity, networkTraits, parcelTraits, buildingTraits });
export const REGISTRY = Object.freeze([
  P('manhattan', 'Manhattan', ['F2'], STATUS.verified, T('flat', 'neutral', 'orthogonal grid, avenue / street hierarchy', 'regular frontage lots, 15 m', 'high-rise, height peaks at the centre'), 'manhattanGrid'),
  P('chicago', 'Chicago', ['F2'], STATUS.verified, T('flat', 'neutral', 'continuous grid cut by a river', 'large regular blocks', 'mid / high-rise, transport nodes'), 'chicagoGrid'),
  P('fez', 'Fez el-Bali', ['F4'], STATUS.verified, T('moderate slope', 'avoid', 'organic lanes from gates and entries', 'irregular small lots, 10 m', 'low-rise courtyards'), 'fezOrganicCore'),
  P('lisbon', 'Lisbon', ['F6', 'F4'], STATUS.supported, T('hills', 'seek', 'valley roads, contour paths', 'small irregular lots', 'low / mid-rise on slopes'), 'lisbonHillCore'),
  P('venice', 'Venice', ['F1'], STATUS.verified, T('flat', 'required', 'canals, quays, lanes, bridge candidates', 'narrow waterfront lots', 'low-rise continuous fabric'), 'veniceWaterNetwork'),
  P('amsterdam', 'Amsterdam', ['F1'], STATUS.supported, T('flat', 'seek', 'canal rings and radial streets', 'narrow lots perpendicular to banks', 'mid-rise canal houses'), 'amsterdamCanalRing'),
  // Reference Only (research database, ORIGIN-03 first batch): no generator capability is claimed.
  P('suzhou', 'Suzhou', ['F1', 'F2'], STATUS.reference, T('flat', 'required', 'dual orthogonal waterway / street network', 'fine small blocks', 'low-rise')),
  P('stockholm', 'Stockholm', ['F1', 'F9'], STATUS.reference, T('mixed', 'required', 'island modules, few bridges', 'island-scale blocks', 'density gradient by island')),
  P('barcelona', 'Barcelona', ['F2'], STATUS.reference, T('flat', 'neutral', 'even grid of chamfered blocks', 'perimeter blocks', 'perimeter buildings, inner courts')),
  P('kyoto', 'Kyoto', ['F2'], STATUS.reference, T('flat', 'neutral', 'large grid, multi-level subdivision', 'narrow-frontage deep lots', 'low-rise')),
  P('buenosAires', 'Buenos Aires', ['F2'], STATUS.reference, T('flat', 'neutral', 'square grid with inserted avenues', 'square blocks', 'mid-rise')),
  P('paris', 'Paris', ['F3'], STATUS.reference, T('flat', 'river', 'nodes and sight axes, infill streets', 'polygonal blocks', 'continuous mid-rise street walls')),
  P('washington', 'Washington, D.C.', ['F3', 'F2'], STATUS.reference, T('flat', 'river', 'grid overlaid by radial axes', 'grid blocks cut by diagonals', 'low / mid-rise, height limit')),
  P('marrakesh', 'Marrakesh', ['F4'], STATUS.reference, T('flat', 'avoid', 'market paths, recursive lanes', 'inward courtyards', 'low-rise courtyards')),
  P('naples', 'Naples', ['F4', 'F6'], STATUS.reference, T('slope', 'coast', 'old main-street skeleton with later paths', 'narrow plots', 'continuous street walls')),
  P('jaipur', 'Jaipur', ['F5', 'F2'], STATUS.reference, T('flat', 'avoid', 'gates linked by a main-axis grid', 'market blocks', 'low / mid-rise')),
  P('dubrovnik', 'Dubrovnik', ['F5', 'F6'], STATUS.reference, T('slope', 'coast', 'grid inside a defensive boundary, slope lanes', 'small blocks', 'low / mid-rise')),
  P('chongqing', 'Chongqing', ['F6'], STATUS.reference, T('steep', 'river', 'ridge and gentle-slope roads, vertical links', 'terraced plots', 'high-rise on platforms')),
  P('valparaiso', 'Valparaíso', ['F6', 'F9'], STATUS.reference, T('steep', 'coast', 'coastal axis, slope layers', 'slope plots', 'low-rise on slopes')),
  P('rotterdam', 'Rotterdam', ['F7'], STATUS.reference, T('flat', 'river', 'harbour basins, streets on higher ground', 'large harbour plots', 'mixed, high-rise nodes')),
  P('brasilia', 'Brasília', ['F8'], STATUS.reference, T('flat', 'lake', 'monumental and traffic axes', 'superblocks', 'standard slab blocks')),
  P('chandigarh', 'Chandigarh', ['F8'], STATUS.reference, T('flat', 'neutral', 'sector grid with street hierarchy', 'sectors', 'low-rise units')),
  P('rioDeJaneiro', 'Rio de Janeiro', ['F9', 'F6'], STATUS.reference, T('steep', 'coast', 'coastal corridor between pockets', 'pocket fabric', 'mixed')),
  P('tokyo', 'Tokyo', ['F10'], STATUS.reference, T('flat', 'bay', 'rail graph and interchange nodes', 'fine lots', 'density peaks at nodes')),
]);
export const prototypeOf = id => REGISTRY.find(p => p.prototypeId === id) ?? null;
export const prototypeOfEngine = engine => REGISTRY.find(p => p.engine === engine) ?? null;
// Prototypes that may grow: Verified only, and only those enabled for this world (stable id order).
export function growablePrototypes(enabled) { return REGISTRY.filter(p => p.status === STATUS.verified && enabled.includes(p.prototypeId)).map(p => p.prototypeId).sort(); }

// Stable city instance id: same prototype + seed + origin cell -> same id; another seed or origin -> another instance.
export const cityInstanceIdOf = (prototypeId, worldSeed, gx, gy) => `city:${prototypeId}:${worldSeed}:${gx}_${gy}`;

// ---------- Local DNA resolver (ORIGIN-04) ----------
export const DNA_RULES = Object.freeze({
  maxShareChangePerStep: 0.25, // bound of the environmental pull on the inherited weights in one growth step
  minShare: 0.02, // shares below this are dropped (bounded, traceable contributions)
});
const SUPPORTED_TRANSITIONS = Object.freeze({ 'grid>organic': 'organic lanes start from the parent grid road ends (G02b entries)', 'grid>grid': 'grid anchor inherited', 'organic>organic': 'entries', 'canalStreet>canalStreet': 'entries + shared water runs' });
const norm = w => { const s = Object.values(w).reduce((a, b) => a + b, 0) || 1; return Object.fromEntries(Object.entries(w).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, +(v / s).toFixed(4)])); };
const dominantOf = (w, prefer = null) => Object.entries(w).sort(([a, x], [b, y]) => y - x || (a === prefer ? -1 : b === prefer ? 1 : a.localeCompare(b)))[0][0];

// input: { neighbours: [{ regionId, weights }] (committed 4-neighbours of the cell, parent included), parent: { regionId,
//   dominant }, suitability: { prototypeId: { base, valid, reason } } (existing growth evaluation of the cell per enabled
//   prototype), growable: [prototypeId], sharpness: k (existing selection sharpness) }
export function resolveLocalDNA(input, rules = DNA_RULES) {
  const { neighbours, parent, suitability, growable, sharpness } = input;
  const ordered = [...neighbours].sort((a, b) => a.regionId.localeCompare(b.regionId));
  // 1. Inheritance: mean of the committed neighbours' weights (stable order; the parent is one of them).
  const inherited = {}; for (const n of ordered) for (const [k, v] of Object.entries(n.weights)) if (growable.includes(k)) inherited[k] = (inherited[k] ?? 0) + v / ordered.length;
  const from = norm(Object.keys(inherited).length ? inherited : { [parent.dominant]: 1 });
  const inheritedDominant = dominantOf(from, parent.dominant);
  // 2. Environment: only valid prototypes that suit this cell better than the inherited dominant pull the weights.
  const valid = growable.filter(k => suitability[k]?.valid);
  const domBase = suitability[inheritedDominant]?.valid ? suitability[inheritedDominant].base : -Infinity;
  const better = valid.filter(k => k !== inheritedDominant && suitability[k].base > domBase);
  let target = from; let pull = 0;
  if (better.length) { target = norm(Object.fromEntries([inheritedDominant, ...better].filter(k => suitability[k]?.valid).map(k => [k, Math.max(suitability[k].base, 1e-6) ** sharpness]))); pull = rules.maxShareChangePerStep; }
  const mixed = {}; for (const k of new Set([...Object.keys(from), ...Object.keys(target)])) mixed[k] = (1 - pull) * (from[k] ?? 0) + pull * (target[k] ?? 0);
  // Invalid prototypes cannot stay in a region whose environment rules them out (e.g. a canal DNA without water).
  for (const k of Object.keys(mixed)) if (suitability[k] && !suitability[k].valid) delete mixed[k];
  for (const k of Object.keys(mixed)) if (mixed[k] < rules.minShare) delete mixed[k];
  const weights = norm(Object.keys(mixed).length ? mixed : { [inheritedDominant]: 1 });
  // 3. Strategy: the dominant may change only where the generators can continue the parent's real roads.
  let dominant = dominantOf(weights, inheritedDominant); let transition = null;
  const sOf = id => prototypeOf(id)?.supportedGenerator;
  if (dominant !== parent.dominant) {
    const key = `${sOf(parent.dominant)}>${sOf(dominant)}`;
    if (SUPPORTED_TRANSITIONS[key]) transition = { from: parent.dominant, to: dominant, supported: true, how: SUPPORTED_TRANSITIONS[key] };
    else { transition = { from: parent.dominant, to: dominant, supported: false, reason: `Unsupported Transition ${key}: no generator continues these roads; parent strategy kept` }; dominant = parent.dominant; }
  }
  const shifted = Object.keys({ ...weights, ...from }).some(k => Math.abs((weights[k] ?? 0) - (from[k] ?? 0)) > 0.005);
  const outcome = dominant !== parent.dominant ? 'mutation' : shifted ? 'adaptation' : 'continuation';
  const explanation = outcome === 'mutation' ? `${dominant} share ${weights[dominant]} overtook ${parent.dominant} after the environment favoured it (${transition.how})`
    : outcome === 'adaptation' ? `environment favours ${better.join(', ')} over ${inheritedDominant} here (base ${better.map(k => suitability[k].base).join(', ')} vs ${domBase}); shares moved by at most ${rules.maxShareChangePerStep}${transition && !transition.supported ? `; ${transition.reason}` : ''}`
      : `inherited from ${ordered.map(n => n.regionId).join(', ')}; no enabled prototype suits this cell better than ${inheritedDominant}`;
  return {
    libraryVersion: LIBRARY_VERSION, dominantPrototype: dominant, engineDNA: prototypeOf(dominant).engine, strategy: sOf(dominant),
    weights, contributingPrototypes: Object.entries(weights).map(([prototypeId, share]) => ({ prototypeId, share })), inherited: from, outcome, transition,
    environmentalInfluence: { pull, favoured: better, suitability: Object.fromEntries(Object.entries(suitability).map(([k, s]) => [k, { base: s.base, valid: s.valid, ...(s.reason ? { reason: s.reason } : {}) }])) },
    lineageReference: { parentRegionId: parent.regionId, neighbours: ordered.map(n => n.regionId) }, explanation,
  };
}

// Effective traits: the existing parcel / building rule tables blended by the local weights (numbers only; the dominant
// gives the type). These are inputs to the existing generators, not a new generator.
const blend = (rules, weights, dominantEngine) => {
  const entries = Object.entries(weights).map(([id, w]) => [rules[prototypeOf(id).engine], w]); const base = rules[dominantEngine]; const out = JSON.parse(JSON.stringify(base));
  const walk = (o, path) => { for (const [k, v] of Object.entries(o)) { const at = r => path.reduce((x, p) => x?.[p], r)?.[k]; if (typeof v === 'number') o[k] = +entries.reduce((s, [r, w]) => s + w * (at(r) ?? v), 0).toFixed(3); else if (Array.isArray(v) && v.every(x => typeof x === 'number')) o[k] = v.map((x, i) => +entries.reduce((s, [r, w]) => s + w * (at(r)?.[i] ?? x), 0).toFixed(3)); else if (v && typeof v === 'object') walk(v, [...path, k]); } };
  walk(out, []); return out;
};
export function effectiveTraits(local) {
  const engine = local.engineDNA;
  return { parcel: blend(PARCEL_RULES.byDNA, local.weights, engine), building: blend(BUILDING_RULES.byDNA, local.weights, engine) };
}
