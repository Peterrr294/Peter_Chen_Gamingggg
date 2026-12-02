// CITY-02D continuous Urban DNA influence (pure). Queryable at any world point; never aligned to chunks.
//   I_o(p) = 1 - smoothstep(coreM, outerM, |p - origin|)          absolute strength of origin o (no normalisation)
//   strength(p) = sum of I over origins;  composition(p) = I / strength   (only where strength >= MIN_STRENGTH)
// Absolute strength and relative composition are stored separately, so a 50/50 mix far from every city (strength ~ 0)
// is reported as "no significant influence", never as a hybrid.
export const INFLUENCE_VERSION = 'CITY-02D/dna-influence/v1';
export const INFLUENCE = Object.freeze({ coreM: 1024, outerM: 3072, minStrength: 0.05 });
export const PROTOTYPE = Object.freeze({ manhattanGrid: 'manhattan', veniceWaterNetwork: 'venice' });
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const strengthOf = (o, x, z, P = INFLUENCE) => 1 - smooth(P.coreM, P.outerM, Math.hypot(x - o.x, z - o.z));

// sources: [{ id, dna, x, z }] (founded origins). Several origins of one DNA add their strength to that DNA.
export function influenceAt(sources, x, z, P = INFLUENCE) {
  const absolute = {}; let strength = 0;
  for (const o of sources) { const v = strengthOf(o, x, z, P); if (v > 0) { absolute[o.dna] = (absolute[o.dna] ?? 0) + v; strength += v; } }
  const significant = strength >= P.minStrength;
  const relative = significant ? Object.fromEntries(Object.entries(absolute).map(([k, v]) => [k, v / strength])) : null;
  const dominant = significant ? Object.entries(absolute).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0] : null;
  return { absolute, strength: +strength.toFixed(6), relative, dominant, significant };
}

// Adapter with the field interface the existing sessions read (play-01b dnaField: { sources, at(x, z) }):
// weights = relative composition by prototype; engineDNA = the dominant DNA (null where no influence is significant).
export function influenceField(sources, P = INFLUENCE) {
  return Object.freeze({ version: INFLUENCE_VERSION, params: P, sources: Object.freeze(sources.map(s => Object.freeze({ ...s, prototype: PROTOTYPE[s.dna], coreM: P.coreM, outerM: P.outerM }))),
    at(x, z) { const r = influenceAt(sources, x, z, P); const weights = Object.fromEntries(Object.keys(PROTOTYPE).map(d => [PROTOTYPE[d], r.relative?.[d] ?? 0])); return { weights, absolute: r.absolute, strength: r.strength, engineDNA: r.dominant, dominantPrototype: r.dominant ? PROTOTYPE[r.dominant] : null }; },
    influence: (x, z) => influenceAt(sources, x, z, P) });
}
