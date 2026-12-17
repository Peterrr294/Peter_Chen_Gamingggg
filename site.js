import { renderMarkdown } from './markdown-viewer.js';
import { showArchive, showCities, showFilm, showHome, showProcess, showResearch } from './web-pages.js';

// Each section names its title and page; register new pages here first.
export const sections = {
  // Three top-level tabs: Play, Film, Archive; #home is the landing page behind the brand. nav names the tab a section
  // highlights; every other section (legacy experiments, files) falls under Archive. Old hashes all still resolve.
  home: { title: 'A City of Cities', main: true, nav: 'home' },
  // Final review: the 3:30 film (1080p web edition) and the playable REBOOT-01 world it was recorded from.
  film: { title: 'Final Review Film', main: true, nav: 'film' },
  play: { title: 'REBOOT-01', page: './experiments/reboot-01/index.html', main: true, nav: 'play' },
  archive: { title: 'Archive', main: true, nav: 'archive' },
  // WEB-01 pages, now reached from the Archive. #home?stage=… / #home?city=… links redirect to #tour.
  tour: { title: 'Procedural Film (WEB-01)', page: './experiments/procedural-film/index.html', main: true, filmLink: true },
  process: { title: 'The Process', main: true },
  cities: { title: 'Urban Identities', main: true },
  research: { title: 'Research', main: true },
  world: { title: 'Six Origins and Growth', page: './experiments/city-of-cities/index.html', main: true },
  miniWorld: { title: '3 × 3 World Grid', navLabel: '3 × 3 World Grid', page: './experiments/world-grid/index.html', description: 'Nine 1024 m chunks: seed terrain, City DNA per slot, roads, parcels, buildings, and harmonised seams.' },
  seedTerrain: { title: 'Single Chunk', navLabel: 'Single Chunk', page: './experiments/seed-terrain/index.html', description: 'One seed-terrain chunk through the full chain: terrain fields, City DNA match, network, blocks, parcels, buildings.', parent: 'miniWorld' },
  manhattanTerrain: { title: 'Manhattan Terrain Greybox', page: './experiments/manhattan-terrain-greybox/index.html', description: 'Earlier seeded Manhattan terrain, water, slope, and buildability study.', parent: 'miniWorld' },
  game: { title: 'Starlight Collection', page: './legacy-game.html', description: 'Guide a lantern, collect starlight, and avoid shadows in a 30-second game.' },
  noise: { title: 'Cellular Noise', page: './experiments/cellular-noise/index.html', description: 'Explore layered noise, height fields, map simulation, and terrain resolution.' },
  voxel: { title: 'Voxel Terrain', page: './experiments/voxel-terrain/index.html', description: 'Learn density fields, CSG, chunking, and surface meshing one stage at a time.' },
  scene: { title: '3D Learning (React Three Fiber)', page: './scene.html', description: 'Learn 3D scenes through geometry, coordinates, cameras, and lighting.' },
  shader: { title: 'Shader Basics', page: './experiments/shader-basics/index.html', description: 'Compare vertex and fragment work, uniforms, UV patterns, and coordinate spaces on one plane.' },
  pcg: { title: 'PCG Terrain Lab', page: './experiments/pcg-terrain/index.html', description: 'Experiments in terrain scattering, spline paths, vector fields, particles, and procedural environmental systems.' },
  flavor: { title: 'Flavor Clash', page: './experiments/flavor-clash-prototype/index.html', description: 'Open the finite map and its focused Iceland terrain, surface-query, road-projection, and road-mesh studies.' },
  iceland: { title: 'Iceland Region Lab', page: './experiments/iceland-region/index.html', description: 'Shape one reproducible Iceland height field with layered noise, ridges, coastal falloff, and an independent sea level.', parent: 'flavor' },
  roadProjection: { title: 'Road Projection Lab', page: './experiments/road-projection/index.html', description: 'Project normalized road inputs onto terrain data, validate slope and water constraints, and export serializable path samples.', parent: 'flavor' },
  roadMesh: { title: 'Road Mesh Lab', page: './experiments/road-mesh/index.html', description: 'Turn frozen projected paths into deterministic road ribbons with terrain normals, continuous UVs, and limited miter joins.', parent: 'flavor' },
  terrainSeam: { title: 'Terrain Seam', page: './experiments/terrain-seam/index.html', description: 'Compare two separate terrain meshes blended toward one deterministic shared boundary.', parent: 'flavor' },
  portfolio: { title: 'Original Portfolio Website', page: './archive/portfolio/index.html', description: 'Explore the original website, project stories, and development roadmap.' },
  files: { title: 'Files', main: true, description: 'Read learning notes, Markdown documents, and game and experiment source code.' },
};

// Vite 在开发和构建时登记这些文件；raw 表示把内容作为文本读取。
// 明确范围，避免把依赖、生成目录或本机配置放进网站。
const files = import.meta.glob([
  './*.md', './*.html', './*.js', './*.css', './*.json', './*.cmd',
  './docs/**/*.md',
  './src/**/*.{js,jsx,css}',
  './experiments/**/*.{md,html,js,css}',
  './archive/**/*.{md,html,js,css}',
  '!./package-lock.json',
], { query: '?raw', import: 'default' });
// 文档图片可位于 docs/ 下任意层级；实验档案的 Obsidian 副本（![[...]] 引用）不打包。
const documentImages = import.meta.glob([
  './docs/**/*.{png,jpg,jpeg,webp,gif,svg}',
  '!./docs/procedural-mini-world/04-experiments/EXP-Procedural-Mini-World/Screenshots/**',
], {
  eager: true,
  query: '?url',
  import: 'default',
});
const content = document.querySelector('#content');
const title = document.querySelector('#sectionTitle');
const openPage = document.querySelector('#openPage');
const pageBar = document.querySelector('.page-bar');
const backButton = document.querySelector('#backButton');
let activeSection;
let activeFragment;
let fileRequest = 0;

// Each history entry this site creates carries its depth, so Back knows whether a previous in-site page exists.
// Opened directly (depth 0), Back falls back to the page's parent instead of leaving the site.
let historyDepth = -1;
function readHistoryDepth() {
  if (!Number.isInteger(history.state?.depth)) history.replaceState({ ...history.state, depth: historyDepth + 1 }, '');
  historyDepth = history.state.depth;
}
const fallbackFor = key => (['play', 'film', 'archive'].includes(key) ? '#home' : '#archive');
backButton.addEventListener('click', () => {
  if (historyDepth > 0) history.back();
  else location.hash = fallbackFor(activeSection);
});

function relatedProjects(key) {
  const root = sections[key].parent || key;
  const children = Object.keys(sections).filter(candidate => sections[candidate].parent === root);
  return children.length ? [root, ...children] : [];
}

function showProject(key, section, query = '') {
  const project = document.createElement('section');
  project.className = 'project-view';
  const related = relatedProjects(key);
  if (related.length) {
    const switcher = document.createElement('nav');
    switcher.className = 'experiment-switcher';
    switcher.setAttribute('aria-label', `${sections[section.parent || key].title} experiments`);
    for (const relatedKey of related) {
      const link = document.createElement('a');
      link.href = `#${relatedKey}`;
      link.textContent = sections[relatedKey].navLabel || sections[relatedKey].title;
      if (relatedKey === key) link.setAttribute('aria-current', 'page');
      switcher.append(link);
    }
    project.append(switcher);
  }
  const frame = document.createElement('iframe');
  frame.src = section.filmLink && query ? `${section.page}?${query}` : section.page;
  frame.title = section.title;
  frame.className = 'project-frame';
  if (key === 'play') frame.allow = 'fullscreen';
  project.append(frame);
  content.append(project);
}

const authButton = document.querySelector('#authButton');
const authStatus = document.querySelector('#authStatus');
const userPhoto = document.querySelector('#userPhoto');

// Sign-in only serves the archived terrain saves: Firebase loads when an archive lab first opens, not on the main pages.
let authLoaded = false;
async function startAuth() {
  if (authLoaded) return;
  authLoaded = true;
  const [{ onAuthStateChanged }, { auth }] = await Promise.all([import('firebase/auth'), import('./src/firebase.js')]);
  onAuthStateChanged(auth, user => {
    authButton.disabled = false;
    if (user) {
      authStatus.textContent = user.displayName || user.email || 'Signed in';
      authButton.textContent = 'Sign out';
      if (user.photoURL) {
        userPhoto.src = user.photoURL;
        userPhoto.alt = `${user.displayName || 'Signed-in user'} profile photo`;
        userPhoto.hidden = false;
      } else {
        userPhoto.hidden = true;
        userPhoto.removeAttribute('src');
      }
    } else {
      authStatus.textContent = '';
      authButton.textContent = 'Sign in with Google';
      userPhoto.hidden = true;
      userPhoto.removeAttribute('src');
    }
  });
}

authButton.addEventListener('click', async () => {
  authButton.disabled = true;
  try {
    const [{ signInWithPopup, signOut }, { auth, googleProvider }] = await Promise.all([import('firebase/auth'), import('./src/firebase.js')]);
    if (auth.currentUser) await signOut(auth);
    else await signInWithPopup(auth, googleProvider);
  } catch (error) {
    console.error('Firebase Authentication failed:', error);
    authStatus.textContent = 'Login failed — try again';
  } finally {
    authButton.disabled = false;
  }
});

function fileLabel(path) {
  return path.split('/').pop().replace(/\.md$/i, '').replace(/[-_]+/g, ' ');
}

// One centred reading sheet. The file picker, Source view and download fold into "All project files".
function showFiles(initialPath = './docs/README.md') {
  const library = document.createElement('section');
  library.className = 'library';
  library.innerHTML = `<details class="doc-tools"><summary>All project files</summary>
    <div class="doc-tools-body"><select id="fileSelect" aria-label="Project file"></select>
    <div class="view-controls" role="group" aria-label="Document view">
    <button id="renderedView" type="button">Rendered</button><button id="sourceView" type="button">Source</button></div>
    <a id="downloadFile">Download</a></div></details>
    <article class="doc-sheet"><div id="fileRendered" class="markdown-body"></div><pre id="fileText" hidden></pre></article>`;
  const select = library.querySelector('select');
  const markdownGroups = [
    ['Start here', path => path === './README.md' || path === './SUBMISSION_LINKS.md' || path === './ATTRIBUTIONS.md' || path === './docs/README.md' || path === './docs/ASSIGNMENT-1-CHECKLIST.md' || path.startsWith('./docs/_meta/')],
    ['A City of Cities', path => path.startsWith('./docs/procedural-mini-world/')],
    ['Exploration maps', path => path === './docs/EXPLORATION-MAP.md'],
    ['Playable projects', path => path === './docs/projects/README.md' || path.startsWith('./docs/projects/starlight-run/') || path.startsWith('./docs/projects/flavor-clash/')],
    ['Open-source references', path => path === './docs/OPEN_SOURCE_SOURCES.md'],
    ['Procedural generation experiments', path => path.startsWith('./docs/projects/cellular-noise/') || path.startsWith('./docs/projects/voxel-terrain/') || path.startsWith('./docs/learning/pcg-terrain/') || path.startsWith('./experiments/')],
    ['3D learning', path => path === './docs/learning/README.md' || path.startsWith('./docs/learning/react-three-fiber/') || path.startsWith('./docs/learning/shaders/')],
    ['Tutorials', path => path.startsWith('./docs/learning/prompting-and-debugging/')],
    ['Website & Firebase', path => path.startsWith('./docs/infrastructure/')],
    ['Standards', path => path.startsWith('./docs/standards/')],
    ['Development logs', path => path.startsWith('./docs/logs/')],
  ];
  // Notes that match no group go to a fallback group, so new documents never vanish from the list.
  const knownGroups = markdownGroups.slice();
  markdownGroups.push(['Other notes', path => !knownGroups.some(([, matches]) => matches(path))]);
  const pinnedFirst = new Set(['./docs/procedural-mini-world/README.md']);
  const sortedPaths = Object.keys(files).sort();
  const addGroup = (label, paths) => {
    const group = document.createElement('optgroup');
    group.label = label;
    for (const path of paths) group.append(new Option(path.slice(2), path));
    select.append(group);
  };
  for (const [label, matches] of markdownGroups) {
    const matchingPaths = sortedPaths.filter(path => path.endsWith('.md') && matches(path))
      .sort((a, b) => Number(pinnedFirst.has(b)) - Number(pinnedFirst.has(a)));
    if (matchingPaths.length) addGroup(label, matchingPaths);
  }
  addGroup('Source code', sortedPaths.filter(path => !path.endsWith('.md')));
  content.append(library);

  const rendered = library.querySelector('#fileRendered');
  const text = library.querySelector('#fileText');
  const renderedButton = library.querySelector('#renderedView');
  const sourceButton = library.querySelector('#sourceView');
  let downloadURL;
  let preferredView = 'rendered';
  let currentIsMarkdown = true;

  function setView(requestedView, remember = true) {
    const view = requestedView === 'rendered' && !currentIsMarkdown ? 'source' : requestedView;
    if (remember && currentIsMarkdown) preferredView = view;
    rendered.hidden = view !== 'rendered';
    text.hidden = view !== 'source';
    renderedButton.setAttribute('aria-pressed', String(view === 'rendered'));
    sourceButton.setAttribute('aria-pressed', String(view === 'source'));
    renderedButton.disabled = !currentIsMarkdown;
  }

  renderedButton.addEventListener('click', () => setView('rendered'));
  sourceButton.addEventListener('click', () => setView('source'));
  // Links between notes become real hash navigations, so Back returns to the previous note.
  rendered.addEventListener('click', event => {
    const link = event.target.closest('a[data-note-path]');
    if (!link || !Object.hasOwn(files, link.dataset.notePath)) return;
    event.preventDefault();
    location.hash = `files?file=${link.dataset.notePath}`;
  });
  select.addEventListener('change', () => { location.hash = `files?file=${select.value}`; });

  async function readFile(path) {
    const request = ++fileRequest;
    select.value = path;
    currentIsMarkdown = path.endsWith('.md');
    title.textContent = fileLabel(path);
    text.textContent = 'Loading…';
    rendered.textContent = '';
    setView(currentIsMarkdown ? preferredView : 'source', false);
    try {
      const source = await files[path]();
      // When files switch quickly, ignore the older request so the wrong file never shows.
      if (request !== fileRequest || activeSection !== 'files') return;
      text.textContent = source;
      if (downloadURL) URL.revokeObjectURL(downloadURL);
      downloadURL = URL.createObjectURL(new Blob([source], { type: 'text/plain;charset=utf-8' }));
      const download = library.querySelector('#downloadFile');
      download.href = downloadURL;
      download.download = path.split('/').pop();

      if (currentIsMarkdown) {
        const draft = document.createElement('div');
        await renderMarkdown(source, draft, {
          sourcePath: path,
          resolveAsset: assetPath => documentImages[assetPath] || assetPath,
        });
        if (request !== fileRequest || activeSection !== 'files') return;
        rendered.replaceChildren(...draft.childNodes);
        const heading = rendered.querySelector('h1')?.textContent.trim();
        if (heading) {
          title.textContent = heading;
          document.title = `${heading} — A City of Cities`;
        }
      }
    } catch (error) {
      console.error('Could not display project file:', error);
      if (request === fileRequest) {
        text.textContent = 'Could not load this file. Refresh and try again.';
        rendered.textContent = 'Could not render this file. Open All project files → Source, or refresh.';
      }
    }
  }

  readFile(Object.hasOwn(files, initialPath) ? initialPath : './docs/README.md');
  return {
    // A new ?file= on the same page swaps the document without rebuilding the reader.
    open: path => readFile(Object.hasOwn(files, path) ? path : './docs/README.md'),
    dispose: () => { if (downloadURL) URL.revokeObjectURL(downloadURL); },
  };
}

// Every view enters with a short fade and rise; prefers-reduced-motion turns it off in CSS.
function playEntrance() {
  content.classList.remove('entering');
  void content.offsetWidth;
  content.classList.add('entering');
}

let cleanup;
let fileReader;
function navigate() {
  readHistoryDepth();
  const fragment = location.hash.slice(1);
  const queryStart = fragment.indexOf('?');
  const requested = (queryStart === -1 ? fragment : fragment.slice(0, queryStart)) || 'home';
  const query = new URLSearchParams(queryStart === -1 ? '' : fragment.slice(queryStart + 1));
  // Links from before the landing page pointed #home?stage=… or #home?city=… at the WEB-01 film; send them to #tour.
  if (requested === 'home' && queryStart !== -1) { location.replace('#tour' + fragment.slice(queryStart)); return; }
  const key = Object.hasOwn(sections, requested) ? requested : 'home';
  if (fragment === activeFragment && key === activeSection) return;
  activeFragment = fragment;
  window.scrollTo(0, 0);
  if (key === 'files' && activeSection === 'files' && fileReader) {
    fileReader.open(query.get('file') || './docs/README.md');
    playEntrance();
    return;
  }
  cleanup?.();
  cleanup = null;
  fileReader = null;
  ++fileRequest;
  activeSection = key;
  const section = sections[key];
  // Removing the old iframe unloads its page and stops its animation loop.
  content.replaceChildren();
  title.textContent = section.title;
  document.title = key === 'home' ? 'A City of Cities' : `${section.title} — A City of Cities`;
  document.body.dataset.section = key;
  document.body.dataset.frame = section.page ? 'on' : 'off';
  pageBar.hidden = key === 'home';
  document.querySelector('.auth-panel').hidden = Boolean(section.main);
  if (!section.main) startAuth();
  const navKey = section.nav ?? 'archive';
  document.querySelectorAll('.site-header nav a').forEach(link => {
    if (link.hash === '#' + navKey) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  openPage.hidden = !section.page;
  if (section.page) {
    openPage.href = section.page;
    showProject(key, section, queryStart === -1 ? '' : fragment.slice(queryStart + 1));
  } else if (key === 'home') showHome(content, documentImages);
  else if (key === 'film') cleanup = showFilm(content, documentImages);
  else if (key === 'process') showProcess(content, documentImages);
  else if (key === 'cities') showCities(content, documentImages);
  else if (key === 'research') showResearch(content, documentImages);
  else if (key === 'archive') showArchive(content, sections);
  else {
    fileReader = showFiles(query.get('file') || './docs/README.md');
    cleanup = fileReader.dispose;
  }
  playEntrance();
}
window.addEventListener('hashchange', navigate);
navigate();
