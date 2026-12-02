// A City of Cities — P00b-01R Road Grade Evaluator (pure data). One evaluator for candidate evaluation, commit and
// verification, so the grade that is judged is the grade of the road that is stored.
//
// Road model: a straight centreline whose height follows the ground (road Z = terrain Z at every profile sample, a
// straight chord between samples; no cut, fill or ramp). The profile is sampled every ≤ baseSpacingM, and an interval
// is split while the grades of its two halves differ from the whole by more than refineGradeTol, or while any of them
// reaches nearLimitShare of the grade limit, down to minSpacingM — so short steep stretches between base samples are found instead of averaged away.
// Limits of the method: the terrain is a noise function without an analytic derivative or error bound here, so this
// is a discrete check at the stated spacing, not a mathematical guarantee for every point of the ground.
export const GRADE_RULES = Object.freeze({
  baseSpacingM: 2, // ≤ 2 m between base samples (P00b-01 used 8 m)
  minSpacingM: 0.25, // adaptive refinement stops at 0.25 m
  refineGradeTol: 0.002, // split an interval while a half differs from the whole by > 0.2 % grade
  nearLimitShare: 0.9, // … and always, down to minSpacingM, where a grade reaches 90 % of the limit
  verifySpacingM: 0.5, // independent verification of committed roads
});
const r3 = v => Math.round(v * 1000) / 1000;
const r2 = v => Math.round(v * 100) / 100;

// Profile of the straight road start → end: [{ s, x, z, y, water }] with s in metres from the start.
export function roadProfile(env, start, end, limit = Infinity) {
  const length = Math.hypot(end.x - start.x, end.z - start.z);
  const at = s => { const t = length ? s / length : 0; const x = start.x + (end.x - start.x) * t; const z = start.z + (end.z - start.z) * t; const p = env.point(x, z); return { s, x, z, y: p.elevation, water: p.water }; };
  const count = Math.max(1, Math.ceil(length / GRADE_RULES.baseSpacingM - 1e-6)); // tolerance: the last bit of cos / sin differs between engines
  const out = [at(0)];
  const refine = (a, b, depth) => {
    if (b.s - a.s >= 2 * GRADE_RULES.minSpacingM - 1e-9 && depth < 10) {
      const m = at((a.s + b.s) / 2); const g = (b.y - a.y) / (b.s - a.s); const g1 = (m.y - a.y) / (m.s - a.s); const g2 = (b.y - m.y) / (b.s - m.s);
      const near = Math.max(Math.abs(g), Math.abs(g1), Math.abs(g2)) >= GRADE_RULES.nearLimitShare * limit;
      if (near || Math.max(Math.abs(g1 - g), Math.abs(g2 - g)) > GRADE_RULES.refineGradeTol) { refine(a, m, depth + 1); refine(m, b, depth + 1); return; }
    }
    out.push(b);
  };
  for (let i = 1; i <= count; i += 1) refine(out.at(-1), at((length * i) / count), 0);
  // Not rounded: the stored road must be exactly the road that was judged (1 mm of rounding on a 0.25 m interval is
  // 0.4 % of grade). Rounding is for display and signatures only.
  return out;
}

// Grades of a profile (rise / run between consecutive samples).
export function profileGrades(profile) {
  let max = 0; let at = 0; let sum = 0; let run = 0;
  for (let i = 1; i < profile.length; i += 1) { const d = profile[i].s - profile[i - 1].s || 1e-9; const g = Math.abs(profile[i].y - profile[i - 1].y) / d; sum += g * d; run += d; if (g > max) { max = g; at = profile[i].s; } }
  return { maxGrade: max, at, meanGrade: run ? sum / run : 0, samples: profile.length, minSpacingM: Math.min(...profile.slice(1).map((q, i) => q.s - profile[i].s)) };
}

// Independent verification of a stored road (its node ends and stored profile) at verifySpacingM: the grade of the
// stored road (chords), the ground grade under the centreline, and how far the chords leave the ground (contact).
export function verifyRoad(env, a, b, profile, spacing = GRADE_RULES.verifySpacingM) {
  const length = Math.hypot(b.x - a.x, b.z - a.z); const n = Math.max(1, Math.ceil(length / spacing - 1e-6));
  const roadY = s => { let i = 1; while (i < profile.length - 1 && profile[i].s < s) i += 1; const p = profile[i - 1]; const q = profile[i]; return p.y + ((q.y - p.y) * (s - p.s)) / (q.s - p.s || 1); };
  let maxGround = 0; let maxRoad = 0; let contact = 0; let wet = 0; let prevG = null; let prevR = null; let prevS = 0;
  for (let i = 0; i <= n; i += 1) {
    const s = (length * i) / n; const x = a.x + ((b.x - a.x) * i) / n; const z = a.z + ((b.z - a.z) * i) / n; const p = env.point(x, z); const r = roadY(s);
    if (p.water) wet += 1; contact = Math.max(contact, Math.abs(p.elevation - r));
    if (prevG !== null) { maxGround = Math.max(maxGround, Math.abs(p.elevation - prevG) / (s - prevS)); maxRoad = Math.max(maxRoad, Math.abs(r - prevR) / (s - prevS)); }
    prevG = p.elevation; prevR = r; prevS = s;
  }
  return { spacingM: r2(length / n), maxRoadGrade: maxRoad, maxGroundGrade: maxGround, maxContactM: contact, wetSamples: wet }; // unrounded: callers compare, then round for display
}
