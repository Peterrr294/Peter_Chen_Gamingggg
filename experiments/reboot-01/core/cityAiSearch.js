// REBOOT-01 AI City Retrieval & DNA Code-Generation Pipeline.
// Connects OpenAI (ChatGPT) or Google Gemini (with a zero-key local heuristic demo mode) to retrieve a city's real-world
// urban morphology, synthesize a 5-stage City DNA JSON spec, validate/clamp it against CITY_DNA_SCHEMA, and register it.
import { CITY_DNA_SCHEMA, normalizeCitySpec } from './citySchema.js';

export const AI_PROVIDERS = Object.freeze({
  openai: { id: 'openai', label: 'OpenAI (ChatGPT)', defaultModel: 'gpt-4o-mini', needsKey: true },
  gemini: { id: 'gemini', label: 'Google Gemini', defaultModel: 'gemini-2.5-flash', needsKey: true },
  offline: { id: 'offline', label: 'Local Demo (No API Key)', defaultModel: 'urban-heuristic-v1', needsKey: false },
});

export const AI_PIPELINE_STEPS = Object.freeze([
  { id: 'retrieve', title: '1. Retrieve urban morphology & context' },
  { id: 'synthesize', title: '2. Generate 5-stage City DNA JSON' },
  { id: 'validate', title: '3. Validate & clamp spatial parameters' },
  { id: 'cover', title: '4. Paint library card cover' },
  { id: 'register', title: '5. Register card & 2D/3D chunk preview' },
]);

export function buildCityDnaPrompt(query) {
  return [
    'You are an urban morphologist generating a procedural City DNA JSON for REBOOT-01.',
    `Target city or urban concept: "${query}".`,
    'Return ONLY a single valid JSON object (no markdown fences) matching this schema:',
    JSON.stringify({
      name: 'Short city name (<= 40 chars)',
      category: 'One of: grid | canal | radial | hillside | organic | polycentric',
      descriptor: 'One-sentence urban form summary (<= 120 chars)',
      cardColor: '#hex6',
      density: '0.5..2.0',
      placement: { minLandRatio: '0.25..0.95', maxWaterDistanceM: 'null or 150..800' },
      network: { primarySpan: '3..10', secondarySpan: '1..6', latticeWarp: '0..45', canalProb: '0..0.35', alleyProb: '0..0.9' },
      morphology: { depthM: '8..48', frontM: '4..28', courtProb: '0..0.95', roofType: 'flat | gabled | hipped | mansard', facadeStyle: 'string', landscapeStyle: 'string' },
      narrative: { tagline: '4-8 words', networkIntro: '1-2 sentences explaining its street/water/park morphology' },
    }),
    `Reference example: ${JSON.stringify(CITY_DNA_SCHEMA.example)}`,
  ].join('\n');
}

function localUrbanSynthesize(query) {
  const q = query.trim();
  const low = q.toLowerCase();
  let category = 'grid', roofType = 'gabled', cardColor = '#4a6572', density = 1.0;
  let primarySpan = 6, secondarySpan = 3, latticeWarp = 10, canalProb = 0, alleyProb = 0.25;
  let depthM = 18, frontM = 10, courtProb = 0.35, maxWaterDistanceM = null;
  let descriptor = `${q} urban fabric adapted to island terrain`;

  if (/canal|venice|suzhou|bruges|stockholm|copenhagen|苏州|威尼斯|阿姆斯特丹/.test(low)) {
    category = 'canal'; cardColor = '#2f6b78'; canalProb = 0.20; latticeWarp = 22; alleyProb = 0.45;
    maxWaterDistanceM = 400; depthM = 15; frontM = 8; courtProb = 0.4;
    descriptor = `${q} canal-threaded quarters, bridges & waterside quays`;
  } else if (/alpine|hill|mountain|dubrovnik|prague|chongqing|valparaiso|reykjavik|zermatt|zurich|布拉格|重庆|山/.test(low)) {
    category = 'hillside'; cardColor = '#5b6f8a'; latticeWarp = 26; alleyProb = 0.55; primarySpan = 5; secondarySpan = 2;
    depthM = 14; frontM = 8; courtProb = 0.3; density = 0.85; roofType = 'gabled';
    descriptor = `${q} terraced slopes, winding lanes & ridge viewpoints`;
  } else if (/medina|old|historic|havana|marrakech|istanbul|rome|古城|老城/.test(low)) {
    category = 'organic'; cardColor = '#8d5b3e'; latticeWarp = 32; alleyProb = 0.82; primarySpan = 4; secondarySpan = 2;
    depthM = 16; frontM = 8; courtProb = 0.85; roofType = 'flat';
    descriptor = `${q} dense historic fabric with shaded inner courtyards & alleys`;
  } else if (/paris|vienna|barcelona|madrid|washington|放射/.test(low)) {
    category = 'radial'; cardColor = '#7d6347'; latticeWarp = 18; primarySpan = 7; secondarySpan = 3;
    depthM = 18; frontM = 13; courtProb = 0.65; roofType = 'mansard';
    descriptor = `${q} grand boulevards, civic squares & perimeter courtyard blocks`;
  } else if (/singapore|garden|eco|park|green|花园|生态/.test(low)) {
    category = 'polycentric'; cardColor = '#3a6b50'; latticeWarp = 12; primarySpan = 8; secondarySpan = 4;
    depthM = 24; frontM = 20; courtProb = 0.35; roofType = 'flat'; density = 1.2;
    descriptor = `${q} linked green corridors, civic hubs & biophilic parks`;
  } else {
    category = 'grid'; cardColor = '#3f5266'; latticeWarp = 0; primarySpan = 7; secondarySpan = 3;
    depthM = 24; frontM = 14; courtProb = 0.25; roofType = 'flat'; density = 1.25;
    descriptor = `${q} structured grid avenues, deep urban lots & mid-block alleys`;
  }

  return {
    name: q.slice(0, 40),
    category,
    descriptor,
    cardColor,
    density,
    placement: { minLandRatio: category === 'canal' ? 0.45 : 0.75, maxWaterDistanceM },
    network: { primarySpan, secondarySpan, latticeWarp, canalProb, alleyProb },
    morphology: { depthM, frontM, courtProb, roofType },
    narrative: {
      tagline: `${q} procedural DNA`,
      networkIntro: `${q} synthesized via 5-stage urban morphology pipeline (${category} archetype).`,
    },
  };
}

async function fetchJsonFromProvider({ provider, apiKey, model, prompt }) {
  if (provider === 'openai') {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: model || AI_PROVIDERS.openai.defaultModel,
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}: ${(await res.text()).slice(0, 140)}`);
    const data = await res.json();
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new Error('OpenAI returned an empty response');
    return JSON.parse(text);
  }
  if (provider === 'gemini') {
    const m = encodeURIComponent(model || AI_PROVIDERS.gemini.defaultModel);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, responseMimeType: 'application/json' },
      }),
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 140)}`);
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Gemini returned an empty response');
    return JSON.parse(text);
  }
  throw new Error(`Unknown AI provider "${provider}"`);
}

// Optional DALL-E cover (OpenAI key only). Returns the raw base64 PNG data URI; the page shrinks it to the 320 x 200 card size.
export async function fetchOpenAiCover({ apiKey, city }) {
  const prompt = `Muted oil / gouache painting, warm golden-hour light, hand-inked outlines, miniature landscape illustration of ${city.name}: ${city.descriptor}. `
    + `Urban form: ${city.category}. Accent colour ${city.cardColor}. Wide 16:10 composition, no text, no lettering, no people in focus.`;
  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: 'dall-e-3', prompt, n: 1, size: '1792x1024', response_format: 'b64_json' }),
  });
  if (!res.ok) throw new Error(`OpenAI image HTTP ${res.status}`);
  const b64 = (await res.json()).data?.[0]?.b64_json; if (!b64) throw new Error('OpenAI image response was empty');
  return `data:image/png;base64,${b64}`;
}

// paintCover(city) -> data URI (cardArt.js generateCityCover, page-side); fitCover(uri) -> Promise<data URI> (page-side resize).
// The cover step never fails: any AI image error falls back to the procedural painting.
export async function runCityAiPipeline({ query, provider = 'offline', apiKey = '', model = '', onStep = () => {}, paintCover = null, fitCover = null, aiCover = true }) {
  const q = String(query ?? '').trim();
  if (!q) return { ok: false, error: 'Enter a city name or urban description first.' };
  const prov = AI_PROVIDERS[provider] ?? AI_PROVIDERS.offline;
  if (prov.needsKey && !String(apiKey).trim()) {
    return { ok: false, error: `${prov.label} requires an API key (or switch to "Local Demo (No API Key)").` };
  }

  onStep('retrieve', 'running', `Preparing urbanism query for "${q}"…`);
  const prompt = buildCityDnaPrompt(q);
  await new Promise(r => setTimeout(r, 80));
  onStep('retrieve', 'done', `Structured schema prompt ready (${prov.label})`);

  onStep('synthesize', 'running', prov.needsKey ? `Calling ${prov.label} (${model || prov.defaultModel})…` : `Synthesizing ${q} DNA locally…`);
  let raw;
  try {
    raw = prov.needsKey ? await fetchJsonFromProvider({ provider: prov.id, apiKey: apiKey.trim(), model, prompt }) : localUrbanSynthesize(q);
  } catch (err) {
    onStep('synthesize', 'error', err.message);
    return { ok: false, error: err.message };
  }
  onStep('synthesize', 'done', `Received City DNA JSON for "${raw.name ?? q}"`);

  onStep('validate', 'running', 'Validating & clamping against CITY_DNA_SCHEMA…');
  const norm = normalizeCitySpec(raw);
  if (!norm.ok) {
    onStep('validate', 'error', norm.error);
    return norm;
  }
  onStep('validate', 'done', `Validated ${norm.city.category} template (${norm.warnings.length} clamped)`);

  if (paintCover && !norm.city.coverUrl) {
    onStep('cover', 'running', `Painting ${norm.city.name} cover (${norm.city.category})…`);
    let cover = null, how = 'procedural gouache';
    if (prov.id === 'openai' && aiCover && fitCover) {
      try { cover = await fitCover(await fetchOpenAiCover({ apiKey: apiKey.trim(), city: norm.city })); how = 'DALL-E 3'; }
      catch (err) { cover = null; how = `procedural gouache (AI image failed: ${err.message})`; }
    }
    try { cover ??= paintCover(norm.city); } catch { cover = null; }
    if (cover) raw = { ...raw, coverUrl: cover };
    onStep('cover', cover ? 'done' : 'error', cover ? `Cover painted (${how})` : 'No cover; the library paints one on demand');
  }

  onStep('register', 'running', 'Registering card & building 2D/3D preview…');
  const final = raw.coverUrl ? normalizeCitySpec(raw) : norm;
  return { ok: true, raw, city: final.ok ? final.city : norm.city, warnings: norm.warnings };
}
