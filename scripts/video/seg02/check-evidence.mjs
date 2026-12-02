// PART 02 evidence check (read only): every claim in evidence-inventory.json must occur verbatim in its source file,
// every shot must reference known claims, and every still must exist. Writes <WORK>/evidence-check.json with SHA-1s of the
// stills, so a later run can prove that no historical screenshot changed. Exits non-zero on any failure.
// Usage: node scripts/video/seg02/check-evidence.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { HERE, ROOT, TIMELINE as TL, WORK, imagePath, shotImages } from './lib.mjs';

const inv = JSON.parse(fs.readFileSync(path.join(HERE, 'evidence-inventory.json'), 'utf8'));
const fail = [], claims = new Map();
for (const c of inv.claims) {
  const file = path.join(ROOT, c.source);
  if (!fs.existsSync(file)) { fail.push(`${c.id}: missing source ${c.source}`); continue; }
  const txt = fs.readFileSync(file, 'utf8');
  const miss = c.match.filter(m => !txt.includes(m));
  if (miss.length) fail.push(`${c.id}: not found in ${c.source}: ${miss.map(m => JSON.stringify(m)).join(', ')}`);
  claims.set(c.id, c);
}
const stills = {};
for (const s of TL.shots) {
  for (const id of s.ev ?? []) if (!claims.has(id)) fail.push(`${s.id}: unknown claim ${id}`);
  for (const im of shotImages(s)) {
    const f = imagePath(im);
    if (!fs.existsSync(f)) { fail.push(`${s.id}: missing image ${im}`); continue; }
    stills[im] = crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');
  }
}
for (const v of inv.presentations?.videos ?? []) { // earlier presentation films decoded for milestone shots
  const f = path.join(ROOT, v.file);
  if (!fs.existsSync(f)) { fail.push(`${v.shot}: missing presentation video ${v.file}`); continue; }
  stills[v.file] = crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');
}
const prevFile = path.join(WORK, 'evidence-check.json');
const prev = fs.existsSync(prevFile) ? JSON.parse(fs.readFileSync(prevFile, 'utf8')) : null;
const changed = prev ? Object.keys(stills).filter(k => prev.stills?.[k] && prev.stills[k] !== stills[k]) : [];
if (changed.length) fail.push(`historical stills changed since the first check: ${changed.join(', ')}`);
fs.mkdirSync(WORK, { recursive: true });
fs.writeFileSync(prevFile, JSON.stringify({ checkedAt: prev?.checkedAt ?? new Date().toISOString(), lastRun: new Date().toISOString(), claims: claims.size, stills: { ...(prev?.stills ?? {}), ...stills } }, null, 2));
const ok = !fail.length;
console.log(`${ok ? 'PASS' : 'FAIL'}  evidence: ${claims.size} claims verbatim in sources, ${Object.keys(stills).length} stills present${prev ? ' and unchanged' : ''}`);
for (const f of fail) console.log('  - ' + f);
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(ok ? 0 : 1);
export const evidenceOk = ok;
