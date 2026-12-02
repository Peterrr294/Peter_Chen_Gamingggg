// Translucent Debug & Research Growth Layer for REBOOT-01.
// Displays live 5-stage pipeline activity, per-commit spatial reasoning / DNA blend trace,
// live code call-chain metrics, and documented research grammar (Classes 06-10).

// the fixed City DNA pipeline of core/citySchema.js (CITY_DNA_SCHEMA.pipeline), shared by built-in and custom cities
const STAGES = [
  ['1. Placement', 'world.js · 768 m spacing, DNA mean cap, 33° peak cap'],
  ['2. Network', 'plan.js · lattice / canal / calle'],
  ['3. Zoning', 'zoning.js + world.js · cliff reserve above 28° mean or 33° peak'],
  ['4. Morphology', 'blockGeometry.js · parcels, courts, storeys'],
  ['5. Flora & Narrative', 'mesh.js & agents.js · trees, civic, cards'],
];

const RESEARCH_NOTES = [
  ['Class 06', 'Slope-gated rural scatter <= 33° (12m lattice, 0 urban overlap)'],
  ['Class 08', '4-state FSM agents (Commute, Gather, Wander, Canal) + bridges'],
  ['Class 09', 'Plan-only zoning: Commercial, Mixed, Residential, Civic/Green'],
  ['Class 10', 'Continuous DNA crossover across >= 0.15 influence threshold'],
  ['G1 Shader', 'Adaptive integer floor & bay facade grid, zero roof clipping'],
  ['N1 Shore', 'Per-pixel SDF aWet shoreline + 2048px PCFSoftShadowMap sun'],
  ['MOUNTAIN-01', '2–3 seeded alpine massifs (190–240 m peak contribution). Blocks above 28° mean or 33° peak are reserves. Grid and canal blocks cap at 18° mean and 26° peak. Hillside DNAs seek eligible 12–28° terraces.'],
  ['CITY-API', 'Custom City DNA: normalizeCitySpec -> registerCityDNA -> same 5-stage pipeline as the 12 built-ins'],
];

export function createDebugOverlay({ root, toggleBtn, closeBtn, onToggle }) {
  if (!root) return { setOpen() {}, recordFound() {}, recordDevelop() {}, updateHover() {}, updateMetrics() {}, tick() {} };

  let open = false;
  let tab = 'growth';
  let animUntil = 0;
  let animStart = 0;
  let entries = [];
  let lastHover = '';
  let lastMetrics = null;

  const tabsEl = root.querySelector('.dbg-tabs');
  const bodyEl = root.querySelector('.dbg-body');

  function setOpen(next) {
    open = !!next;
    root.hidden = !open;
    if (toggleBtn) toggleBtn.setAttribute('aria-pressed', String(open));
    if (open) render();
    onToggle?.(open);
  }

  toggleBtn?.addEventListener('click', () => setOpen(!open));
  closeBtn?.addEventListener('click', () => setOpen(false));
  tabsEl?.addEventListener('click', e => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    tab = b.dataset.tab;
    tabsEl.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    render();
  });

  function triggerAnim() {
    animStart = performance.now();
    animUntil = animStart + 2600;
    if (open) render();
  }

  function recordFound(dna, label, gx, gy, ms, blocks) {
    entries.unshift({
      kind: 'FOUND',
      title: `${label} @ (${gx}, ${gy})`,
      detail: `${blocks} blocks · ${Math.round(ms)} ms`,
      code: `world.js -> found('${dna}') -> plan.js -> blockGeometry.js`,
    });
    entries = entries.slice(0, 14);
    if (!open) setOpen(true);
    triggerAnim();
  }

  function recordDevelop({ kind, blocks, rtt, cold, directive, blend, zone, parts, terraced = 0 }) {
    entries.unshift({
      kind: kind === 'wave' ? 'WAVE' : 'GROW',
      title: `+${blocks} block(s) · ${zone || 'mixed'} · ${directive}${terraced ? ` · ${terraced} terraced` : ''}`,
      detail: `${blend || 'single DNA'} · ${parts ?? '-'} parts · ${Math.round(rtt)} ms (${cold ? 'cold' : 'cached'})`,
      code: 'zoning.js -> influenceAt() -> blockGeometry.js -> mesh.js',
    });
    entries = entries.slice(0, 14);
    triggerAnim();
  }

  function updateHover(text) {
    if (lastHover === text) return;
    lastHover = text;
    if (open && tab === 'growth') {
      const el = root.querySelector('.dbg-probe');
      if (el) el.textContent = text || 'Hover a warm frontier block to inspect live fitness & DNA share.';
    }
  }

  function updateMetrics(m) {
    lastMetrics = m;
    if (open && tab === 'code') render();
  }

  function tick(now) {
    if (!open || tab !== 'growth' || now > animUntil) return;
    const p = Math.min(4, Math.floor(((now - animStart) / 2600) * 5));
    root.querySelectorAll('.dbg-stage').forEach((el, i) => {
      el.classList.toggle('active', i === p);
      el.classList.toggle('done', i < p);
    });
  }

  function render() {
    if (!open || !bodyEl) return;
    if (tab === 'growth') {
      const activeIdx = performance.now() <= animUntil
        ? Math.min(4, Math.floor(((performance.now() - animStart) / 2600) * 5))
        : 4;
      bodyEl.innerHTML = `
        <div class="dbg-stages">${STAGES.map(([n, s], i) => `
          <div class="dbg-stage${i === activeIdx ? ' active' : i < activeIdx ? ' done' : ''}">
            <b>${n}</b><span>${s}</span>
          </div>`).join('')}
        </div>
        <div class="dbg-probe">${lastHover || 'Hover a warm frontier block to inspect live fitness & DNA share.'}</div>
        <div class="dbg-list">${entries.length
          ? entries.map(e => `<div class="dbg-item">
              <div class="dbg-item-head"><span class="dbg-badge">${e.kind}</span><b>${e.title}</b></div>
              <div class="dbg-detail">${e.detail}</div>
              <code>${e.code}</code>
            </div>`).join('')
          : '<div class="dbg-empty">Found a city or click a frontier block to watch live generation & spatial decisions.</div>'}
        </div>`;
    } else if (tab === 'code') {
      const m = lastMetrics ?? {};
      bodyEl.innerHTML = `
        <dl class="dbg-kv">
          <dt>World Seed</dt><dd>${m.seed ?? '-'} (${m.hash ?? 'unfounded'})</dd>
          <dt>Planned / Cached</dt><dd>${m.planned ?? 0} / ${m.cached ?? 0} blocks</dd>
          <dt>Committed</dt><dd>${m.committed ?? 0} blocks · ${m.parts ?? 0} buildings</dd>
          <dt>Urban Flora</dt><dd>${m.urbanTrees ?? 0} street/park trees</dd>
          <dt>Rural Scatter</dt><dd>${m.scatterVisible ?? 0} visible (&le;33° gate)</dd>
          <dt>Active Agents</dt><dd>${m.agents ?? '0'}</dd>
          <dt>Mountains</dt><dd>${m.mountain ? `${m.mountain.massifs?.length ?? m.mountain.massifs ?? 0} massif(s) · peak ${Math.round(m.mountain.peakM)} m · cliff ${m.mountain.cliffHa} ha${m.mountain.cliffBlocks != null ? ` (${m.mountain.cliffBlocks} blocks protected)` : ''} · terraced ${m.mountain.terracedCommitted ?? 0} built` : '-'}</dd>
        </dl>
        <div class="dbg-pipeline-code">
          <b>Execution Pipeline</b>
          <code>main.js (UI/Input) -> worker.js (WebWorker)<br>
          -> core/world.js (Atomic Commit &amp; Cache)<br>
          -> core/plan.js + core/zoning.js (Class 09/10)<br>
          -> core/blockGeometry.js (Lots, Courtyards, Flora)<br>
          -> core/mesh.js -> render.js (GPU Staged Buffers)</code>
        </div>`;
    } else {
      bodyEl.innerHTML = `
        <div class="dbg-research">${RESEARCH_NOTES.map(([k, v]) => `
          <div class="dbg-note"><span class="dbg-badge">${k}</span><span>${v}</span></div>`).join('')}
        </div>`;
    }
  }

  return { setOpen, recordFound, recordDevelop, updateHover, updateMetrics, tick };
}
