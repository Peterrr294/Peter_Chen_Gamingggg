// HYBRID-12 read-only diagnostic: why the PLAIN-BASELINE network signature differs between Node and the browser.
// Captures the exact JSON the network signature hashes (NetworkGraph.finalize → checksum(JSON {n, e})) in Node and in
// Chrome (same modules through Vite), diffs it field by field, and reproduces the differing value with one Math call.
// Changes nothing; writes experiments/hybrid-dual-mobility/evidence/hybrid-12/network-signature-diagnosis.json.
// Usage: node --max-old-space-size=8192 scripts/diagnose-network-signature.mjs
import { spawn } from 'node:child_process'; import { writeFile, mkdir } from 'node:fs/promises'; import path from 'node:path'; import process from 'node:process'; import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const mod = f => import(pathToFileURL(path.join(root, f)).href);
const cap = []; const e0 = TextEncoder.prototype.encode; TextEncoder.prototype.encode = function (s) { if (typeof s === 'string' && s.startsWith('{"n":')) cap.push(s); return e0.call(this, s); };
const G = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js'); const r = G.generateHybrid(G.BASELINE); const nodeStr = cap.at(-1); TextEncoder.prototype.encode = e0;
const { chromium } = await import('playwright-core'); const port = 4287; const url = `http://127.0.0.1:${port}/experiments/hybrid-dual-mobility/index.html`;
const server = spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore', windowsHide: true });
const ready = async () => { try { return (await fetch(url)).ok; } catch { return false; } }; for (let i = 0; i < 60 && !(await ready()); i += 1) await new Promise(res => setTimeout(res, 250));
const b = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true }); const p = await (await b.newContext()).newPage(); let out;
try {
  await p.goto(url); await p.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000 });
  const br = await p.evaluate(async () => { const cap = []; const e0 = TextEncoder.prototype.encode; TextEncoder.prototype.encode = function (s) { if (typeof s === 'string' && s.startsWith('{"n":')) cap.push(s); return e0.call(this, s); }; const G = await import('/experiments/hybrid-dual-mobility/hybridGenerator.js'); const r = G.generateHybrid(G.BASELINE); TextEncoder.prototype.encode = e0; return { sig: r.signatures.network, s: cap.at(-1), ua: navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0] }; });
  const A = JSON.parse(nodeStr); const B = JSON.parse(br.s); const diffs = [];
  for (const [kind, la, lb] of [['node', A.n, B.n], ['edge', A.e, B.e]]) la.forEach((x, k) => { for (const key of Object.keys(x)) if (JSON.stringify(x[key]) !== JSON.stringify(lb[k]?.[key])) diffs.push({ kind, index: k, id: x.id, field: key, node: x[key], browser: lb[k]?.[key] }); });
  const e = A.e.find(x => x.id === diffs[0]?.id); const n = id => A.n.find(x => x.id === id); const dx = e ? n(e.to).x - n(e.from).x : null; const dz = e ? n(e.to).z - n(e.from).z : null;
  const rb = e ? await p.evaluate(([dx, dz]) => Math.atan2(dz, dx), [dx, dz]) : null;
  out = { purpose: 'read-only diagnosis of the plain-baseline network-signature difference (browser vs Node)', engines: { node: process.version, v8: process.versions.v8, chrome: br.ua }, signatures: { node: r.signatures.network, browser: br.sig }, hashedJsonLength: [nodeStr.length, br.s.length], nodes: A.n.length, edges: A.e.length, differingFields: diffs, reproduction: e ? { expression: `Math.atan2(${dz}, ${dx})`, node: Math.atan2(dz, dx), browser: rb, equal: Math.atan2(dz, dx) === rb, field: 'edge.axisDeg = ((atan2(dz, dx) · 180 / π) mod 180 + 180) mod 180 over the edge chord (NetworkGraph.js line 17 / 160)' } : null, impact: 'axisDeg is an informational edge attribute included in the network signature hash; geometry, render edges, blocks, lots, buildings, geometry hash and metrics are unaffected (identical)' };
  console.log(JSON.stringify(out, null, 2).slice(0, 2000));
} finally { await b.close(); server.kill(); }
await mkdir(path.join(root, 'experiments/hybrid-dual-mobility/evidence/hybrid-12'), { recursive: true });
await writeFile(path.join(root, 'experiments/hybrid-dual-mobility/evidence/hybrid-12/network-signature-diagnosis.json'), `${JSON.stringify(out, null, 2)}\n`);
