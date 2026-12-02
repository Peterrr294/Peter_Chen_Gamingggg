// Game completeness module for REBOOT-01:
// 1. Spatial Harmony & Progression Score (cities, bridges, DNA crossovers, green balance, architect rank)
// 2. Deterministic Local Auto-Save & Resume via localStorage
// 3. Gentle Web Audio tactile feedback (lazy AudioContext, toggleable)

const SAVE_KEY = 'reboot-01-autosave-v1';

const RANKS = [
  [5000, 'City of Cities'],
  [2000, 'Metropolis Architect'],
  [800, 'Urbanist'],
  [200, 'Town Planner'],
  [0, 'Surveyor'],
];

export function computeWorldScore(S) {
  const cities = S.origins.length;
  const blocks = S.blocks.length;
  const bridges = S.bridges.length;
  let crossovers = 0;
  let parks = 0;
  for (const b of S.blocks) {
    if (b.type === 'park' || b.type === 'campo') parks++;
    const sV = b.sV ?? 0;
    const sM = b.sM ?? 0;
    if (cities > 1 && sV > 0.15 && sV < 0.85 && sM > 0.15 && sM < 0.85) crossovers++;
  }
  const trees = S.urbanTrees.length;
  const greenRatio = blocks ? Math.min(1, (trees * 0.08 + parks * 2.5) / blocks) : 0;
  const score = Math.round(
    cities * 120 +
    blocks * 12 +
    bridges * 45 +
    crossovers * 28 +
    Math.min(trees, blocks * 12) * 1.5 +
    parks * 35
  );
  const rank = (RANKS.find(([min]) => score >= min) ?? RANKS[RANKS.length - 1])[1];
  return { score, rank, cities, blocks, bridges, crossovers, trees, parks, greenPct: Math.round(greenRatio * 100) };
}

export function saveWorldState(seed, events, version) {
  if (!events?.length) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ seed, events, version, savedAt: Date.now() }));
  } catch {}
}

export function loadSavedWorld() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data?.seed && Array.isArray(data?.events) && data.events.length ? data : null;
  } catch {
    return null;
  }
}

export function clearSavedWorld() {
  try { localStorage.removeItem(SAVE_KEY); } catch {}
}

export function createSoundEngine(initialOn = true) {
  let on = !!initialOn;
  let ctx = null;

  function ensure() {
    if (!on) return null;
    if (!ctx && typeof AudioContext !== 'undefined') {
      try { ctx = new AudioContext(); } catch { return null; }
    }
    if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type = 'sine', gain = 0.04, delay = 0) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    isOn: () => on,
    setOn(v) { on = !!v; },
    playFlip: () => tone(520, 0.09, 'triangle', 0.025),
    playFound: () => {
      tone(330, 0.22, 'triangle', 0.045, 0);
      tone(440, 0.24, 'triangle', 0.04, 0.06);
      tone(659, 0.34, 'sine', 0.035, 0.12);
    },
    playDevelop: () => {
      tone(440, 0.12, 'sine', 0.03, 0);
      tone(554, 0.14, 'sine', 0.025, 0.04);
    },
    playInspect: () => tone(660, 0.11, 'sine', 0.025),
  };
}
