// WEB-03 / WEB-05 / WEB-06 flow check for the redesigned main site, against `vite preview` (or any base URL).
// Walks Landing → Play → Back, Film (chapter jump) → Back, Archive → Learning Journey → Back, a direct-open fallback,
// note-to-note Back, the Submission Links doc and the auth button on an archive lab, at 1440 px and 390 px.
// Usage: node scripts/verify-web-03.mjs [baseUrl] [--capture]
import { access } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { chromium } from 'playwright-core';

const base = (process.argv.find(arg => /^https?:/.test(arg)) ?? 'http://localhost:4173').replace(/\/$/, '');
const capture = process.argv.includes('--capture');
const shots = path.resolve('docs/assets/screenshots/procedural-mini-world');
const exists = async file => { try { await access(file); return true; } catch { return false; } };
async function browserPath() {
  for (const candidate of [process.env.PLAYWRIGHT_CHROME_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].filter(Boolean)) if (await exists(candidate)) return candidate;
  throw new Error('Edge or Chrome was not found.');
}

const results = [];
const check = (name, pass, detail = '') => { results.push({ name, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
const browser = await chromium.launch({ executablePath: await browserPath(), headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

for (const [width, height] of [[1440, 900], [390, 844]]) {
  const tag = `${width}px`;
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const siteErrors = [];
  const frameErrors = [];
  page.on('console', message => {
    if (message.type() !== 'error') return;
    (message.page() && message.location().url.includes('/experiments/') ? frameErrors : siteErrors).push(message.text());
  });
  page.on('pageerror', error => siteErrors.push(error.message));
  const heroResponses = [];
  page.on('response', response => { if (/hero-loop[^/]*\.mp4/.test(response.url())) heroResponses.push(response.status()); });
  const hash = () => page.evaluate(() => location.hash);
  const back = async () => { await page.click('#backButton'); await page.waitForTimeout(500); };

  // 1. Landing → Play → Back
  await page.goto(`${base}/#home`, { waitUntil: 'networkidle' });
  const home = await page.evaluate(() => ({
    h1: document.querySelector('.home-intro h1')?.textContent,
    lead: document.querySelector('.home-intro .lead')?.textContent,
    primary: document.querySelectorAll('.button-primary').length,
    nav: [...document.querySelectorAll('.site-header nav a')].map(a => a.textContent.trim()),
    barHidden: document.querySelector('.page-bar').hidden,
    heroVideo: (() => { const v = document.querySelector('.hero-backdrop video.hero-video'); return v && { src: v.currentSrc || v.src, poster: v.poster, muted: v.muted, loop: v.loop, inline: v.playsInline, autoplay: v.autoplay, controls: v.controls }; })(),
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    leadTop: document.querySelector('.button-primary').getBoundingClientRect().bottom,
  }));
  check(`${tag} home: title, one sentence, one primary CTA above the fold`, home.h1 === 'A City of Cities' && home.lead && home.primary === 1 && home.leadTop < height, `CTA bottom ${Math.round(home.leadTop)} px`);
  check(`${tag} home: 3 nav tabs`, home.nav.join() === 'Play,Film,Archive', home.nav.join(' · '));
  check(`${tag} home: no page bar`, home.barHidden);
  // WEB-06: full-bleed immersive cover, quiet floating header, SVG brand mark with no text in the corner.
  const cover = await page.evaluate(() => {
    const r = e => document.querySelector(e).getBoundingClientRect(); const cs = e => getComputedStyle(document.querySelector(e));
    const v = r('.hero-video'), p = r('.home-page'), brand = document.querySelector('.site-header .brand');
    return { page: [p.top, p.width, p.height], video: [v.left, v.top, v.width, v.height], fit: cs('.hero-video').objectFit,
      scrim: cs('.hero-scrim').backgroundImage, bodyBg: cs('body').backgroundColor,
      header: { pos: cs('.site-header').position, bg: cs('.site-header').backgroundColor, border: cs('.site-header').borderBottomWidth, filter: cs('.site-header').backdropFilter, nav: cs('.site-header nav a').color },
      brand: { label: brand.getAttribute('aria-label'), svg: !!brand.querySelector('svg.brand-mark'), svgW: brand.querySelector('svg')?.getBoundingClientRect().width, text: brand.innerText.trim(), color: getComputedStyle(brand).color },
      titleColor: cs('.home-intro h1').color };
  });
  check(`${tag} cover: full-bleed, video covers the viewport edge to edge (object-fit cover)`, cover.page[0] === 0 && cover.page[1] >= width - 1 && cover.page[2] >= height && cover.video[0] <= 0 && cover.video[1] <= 0 && cover.video[0] + cover.video[2] >= width && cover.video[1] + cover.video[3] >= height && cover.fit === 'cover', `page ${cover.page.map(Math.round).join('x')}, video ${cover.video.map(Math.round).join('/')}`);
  check(`${tag} cover: dark scrim 0.35 → 0.72 over the video, dark body, white title`, cover.scrim.includes('rgba(11, 15, 20, 0.35)') && cover.scrim.includes('rgba(11, 15, 20, 0.72)') && cover.bodyBg === 'rgb(11, 15, 20)' && cover.titleColor === 'rgb(255, 255, 255)', cover.bodyBg);
  check(`${tag} cover: header floats (fixed, transparent, no border, no blur), nav muted white 0.68`, cover.header.pos === 'fixed' && cover.header.bg === 'rgba(0, 0, 0, 0)' && cover.header.border === '0px' && ['none', undefined].includes(cover.header.filter) && cover.header.nav === 'rgba(255, 255, 255, 0.68)', JSON.stringify(cover.header));
  check(`${tag} brand: SVG emblem, aria-label, no text in the corner on #home`, cover.brand.svg && cover.brand.label === 'A City of Cities' && cover.brand.text === '' && Math.round(cover.brand.svgW) === 24, JSON.stringify(cover.brand));
  // WEB-05: the hero is a muted, looping, inline video with a poster; metadata loads and the file is served (200 or ranged 206).
  const heroState = await page.waitForFunction(() => document.querySelector('.hero-video')?.readyState >= 1, null, { timeout: 20000 })
    .then(() => page.evaluate(() => { const v = document.querySelector('.hero-video'); return { readyState: v.readyState, duration: v.duration, w: v.videoWidth, h: v.videoHeight }; }), () => ({ readyState: 0 }));
  const hv = home.heroVideo;
  check(`${tag} hero: <video> muted loop playsinline + poster, autoplay unless reduced motion`, hv && /hero-loop[^/]*\.mp4/.test(hv.src) && /web-05-hero-poster/.test(hv.poster) && hv.muted && hv.loop && hv.inline && !hv.controls && hv.autoplay === !home.reducedMotion, hv ? hv.src.split('/').pop() : 'no video');
  check(`${tag} hero: video readyState >= 1`, heroState.readyState >= 1, `readyState ${heroState.readyState}, ${heroState.duration?.toFixed?.(2)} s, ${heroState.w}x${heroState.h}`);
  // WEB-07: the hero loop is true 4K
  check(`${tag} hero: video is 3840 x 2160`, heroState.w === 3840 && heroState.h === 2160, `${heroState.w}x${heroState.h}`);
  const heroFetch = await page.evaluate(async () => { const r = await fetch(document.querySelector('.hero-video').currentSrc || document.querySelector('.hero-video').src, { method: 'HEAD' }); return { status: r.status, type: r.headers.get('content-type'), size: r.headers.get('content-length') }; });
  check(`${tag} hero: hero-loop.mp4 returns HTTP 200`, heroFetch.status === 200 && heroResponses.every(code => code === 200 || code === 206), `HEAD ${heroFetch.status} ${heroFetch.type} ${heroFetch.size} B; media requests ${heroResponses.join('/') || 'none'}`);
  // Entrance animations settle, then the backdrop drifts gently with the pointer on desktop.
  await page.waitForTimeout(2000);
  if (width === 1440) {
    await page.mouse.move(width * .85, height * .3, { steps: 4 });
    await page.waitForTimeout(500);
    const drift = await page.evaluate(() => { const e = document.querySelector('.hero-backdrop'); return { cls: e.classList.contains('is-drifting'), dx: e.style.getPropertyValue('--dx') }; });
    check(`${tag} cover: backdrop drifts with the pointer`, drift.cls && parseFloat(drift.dx) < 0, `--dx ${drift.dx}`);
    await page.mouse.move(width / 2, height / 2, { steps: 4 });
    // brand brightens on hover
    const before = await page.evaluate(() => getComputedStyle(document.querySelector('.brand')).color);
    await page.hover('.brand'); await page.waitForTimeout(350);
    const after = await page.evaluate(() => getComputedStyle(document.querySelector('.brand')).color);
    check(`${tag} cover: quiet brand brightens on hover`, before !== after && after === 'rgb(255, 255, 255)', `${before} → ${after}`);
    await page.mouse.move(width / 2, height * .9);
    await page.waitForTimeout(900);
  }
  if (capture && width === 1440) await page.screenshot({ path: path.join(shots, 'web-06-immersive-hero-after.png') });
  await page.click('.button-primary');
  await page.waitForTimeout(800);
  const frame = page.frameLocator('iframe.project-frame');
  const canvas = await frame.locator('canvas').first().waitFor({ timeout: 30000 }).then(() => true, () => false);
  const playState = await page.evaluate(() => ({ src: document.querySelector('iframe.project-frame')?.getAttribute('src'), back: !document.querySelector('.page-bar').hidden, frameH: document.querySelector('iframe.project-frame')?.getBoundingClientRect().height }));
  check(`${tag} play: REBOOT-01 iframe with canvas and Back bar`, (await hash()) === '#play' && playState.src.includes('reboot-01') && canvas && playState.back, `iframe ${Math.round(playState.frameH)} px tall`);
  await back();
  check(`${tag} play → Back returns to #home`, ['#home', ''].includes(await hash()) && await page.locator('.home-intro h1').count() === 1, await hash());

  // 2. Film: chapter jump → Back
  await page.click('.site-header nav a[href="#film"]');
  await page.waitForTimeout(600);
  await page.waitForFunction(() => document.querySelector('.film-player')?.readyState >= 1, null, { timeout: 20000 }).catch(() => {});
  const duration = await page.evaluate(() => document.querySelector('.film-player')?.duration);
  await page.locator('.film-chapters .chip').nth(1).click();
  await page.waitForTimeout(800);
  const time = await page.evaluate(() => document.querySelector('.film-player').currentTime);
  check(`${tag} film: 3:30 video, chapter 2 jumps to 0:30`, Math.round(duration) >= 205 && time >= 29.5 && time < 40, `duration ${duration?.toFixed(1)} s, at ${time.toFixed(1)} s`);
  await back();
  check(`${tag} film → Back returns to #home`, ['#home', ''].includes(await hash()), await hash());

  // 3. Archive → Learning Journey → Back
  await page.click('.site-header nav a[href="#archive"]');
  await page.waitForTimeout(500);
  const archive = await page.evaluate(() => ({ docs: [...document.querySelectorAll('.note-list li strong')].map(n => n.textContent), foldClosed: !document.querySelector('details.fold').open }));
  check(`${tag} archive: 6 documents (Precedents & Methodology first), earlier work folded`, archive.docs.length === 6 && archive.docs[0] === 'Precedents & Methodology' && archive.foldClosed, archive.docs.join(' · '));
  const inner = await page.evaluate(() => { const h = getComputedStyle(document.querySelector('.site-header')); return { pos: h.position, bg: h.backgroundColor, body: getComputedStyle(document.body).backgroundColor, word: getComputedStyle(document.querySelector('.brand-word')).display, bar: !document.querySelector('.page-bar').hidden }; });
  check(`${tag} inner page: light surface, frosted sticky header, Back bar`, inner.pos === 'sticky' && inner.bg === 'rgba(250, 250, 250, 0.8)' && inner.body === 'rgb(250, 250, 250)' && inner.bar && (width === 1440 ? inner.word !== 'none' : inner.word === 'none'), JSON.stringify(inner));
  // DOC-FINAL: Archive → Precedents & Methodology → Mermaid, every image, sticky ← Back after scrolling, Back → #archive.
  await page.click('.note-list a:has-text("Precedents & Methodology")');
  await page.waitForFunction(() => document.querySelector('#fileRendered h1')?.textContent === 'Precedents and Methodology', null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelector('.mermaid-diagram svg') || document.querySelector('.mermaid-error'), null, { timeout: 20000 }).catch(() => {});
  for (const image of await page.locator('#fileRendered img').all()) await image.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.querySelectorAll('#fileRendered img')].every(img => img.complete), null, { timeout: 20000 }).catch(() => {});
  const prec = await page.evaluate(() => {
    scrollTo(0, 1600);
    return { svg: !!document.querySelector('.mermaid-diagram svg'), err: !!document.querySelector('.mermaid-error'), widths: [...document.querySelectorAll('#fileRendered img')].map(img => img.naturalWidth), tables: document.querySelectorAll('#fileRendered table').length };
  });
  await page.waitForTimeout(300);
  const precBar = await page.evaluate(() => { const bar = document.querySelector('.page-bar').getBoundingClientRect(); const hit = document.elementFromPoint(bar.left + 20, bar.top + bar.height / 2); return { scrollY, top: bar.top, onTop: !!hit?.closest('.page-bar') }; });
  check(`${tag} precedents: Mermaid SVG rendered, ${prec.tables} tables`, prec.svg && !prec.err && prec.tables >= 3);
  check(`${tag} precedents: all ${prec.widths.length} images naturalWidth > 0`, prec.widths.length >= 10 && prec.widths.every(w => w > 0), prec.widths.join('/'));
  check(`${tag} precedents: sticky ← Back bar pinned after scrolling`, precBar.scrollY >= 1000 && precBar.top >= 0 && precBar.top < 140 && precBar.onTop, `scrollY ${Math.round(precBar.scrollY)}, bar top ${precBar.top}`);
  if (capture && width === 1440) { await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(300); await page.screenshot({ path: path.join(shots, 'doc-final-precedents-after.png') }); }
  await back();
  check(`${tag} precedents → Back returns to #archive`, (await hash()) === '#archive' && await page.locator('.note-list').count() === 1, await hash());

  await page.click('.note-list a:has-text("Learning Journey")');
  await page.waitForFunction(() => document.querySelector('#fileRendered h1')?.textContent === 'Learning Journey', null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelector('.mermaid-diagram svg') || document.querySelector('.mermaid-error'), null, { timeout: 20000 }).catch(() => {});
  for (const image of await page.locator('#fileRendered img').all()) await image.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  const doc = await page.evaluate(() => {
    const body = document.querySelector('#fileRendered');
    const sheet = document.querySelector('.doc-sheet').getBoundingClientRect();
    const style = getComputedStyle(body);
    const svg = document.querySelector('.mermaid-diagram svg');
    const svgText = svg?.querySelector('text, tspan, .nodeLabel');
    return {
      sheetWidth: sheet.width, sheetLeft: sheet.left, fontSize: parseFloat(style.fontSize), lineHeight: parseFloat(style.lineHeight) / parseFloat(style.fontSize),
      color: style.color, sheetBg: getComputedStyle(document.querySelector('.doc-sheet')).backgroundColor,
      mermaid: Boolean(svg), mermaidError: Boolean(document.querySelector('.mermaid-error')),
      mermaidFont: svgText ? parseFloat(getComputedStyle(svgText).fontSize) * (svg.getBoundingClientRect().width / (svg.viewBox.baseVal?.width || svg.getBoundingClientRect().width)) : 0,
      images: [...body.querySelectorAll('img')].map(img => img.naturalWidth),
      captions: body.querySelectorAll('figcaption').length,
      toolsClosed: !document.querySelector('.doc-tools').open,
      title: document.querySelector('#sectionTitle').textContent,
      overflowX: document.documentElement.scrollWidth > innerWidth,
    };
  });
  check(`${tag} journey: centred white sheet ≤ 788 px, ${doc.fontSize}px text, line-height ${doc.lineHeight.toFixed(2)}`, doc.sheetWidth <= 788 && doc.sheetBg === 'rgb(255, 255, 255)' && doc.fontSize >= 16 && doc.lineHeight >= 1.7 && doc.color === 'rgb(31, 35, 40)' && !doc.overflowX, `sheet ${Math.round(doc.sheetWidth)} px`);
  check(`${tag} journey: Mermaid SVG rendered`, doc.mermaid && !doc.mermaidError, `effective label size ${doc.mermaidFont.toFixed(1)} px`);
  check(`${tag} journey: images loaded with captions`, doc.images.length >= 3 && doc.images.every(w => w > 0) && doc.captions === doc.images.length, `${doc.images.length} images, widths ${doc.images.join('/')}`);
  check(`${tag} journey: file tools folded, page bar names the doc`, doc.toolsClosed && doc.title === 'Learning Journey');
  if (capture && width === 1440) { await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(300); await page.screenshot({ path: path.join(shots, 'web-03-learning-journey-after.png') }); }

  // Note → note link, then Back to the first note.
  await page.click('#fileRendered a[data-note-path$="system-architecture.md"]');
  await page.waitForTimeout(1200);
  const second = await page.evaluate(() => location.hash);
  await back();
  await page.waitForTimeout(800);
  check(`${tag} journey → linked note → Back returns to Learning Journey`, second.includes('system-architecture') && (await page.locator('#fileRendered h1').textContent()) === 'Learning Journey');
  await back();
  check(`${tag} journey → Back returns to #archive`, (await hash()) === '#archive' && await page.locator('.note-list').count() === 1, await hash());

  // 4. Archive fold → Submission Links → Back
  await page.click('details.fold > summary');
  await page.click('.fold-list a:has-text("Submission Links")');
  await page.waitForFunction(() => document.querySelector('#fileRendered h1'), null, { timeout: 15000 });
  const submission = await page.evaluate(() => ({ h1: document.querySelector('#fileRendered h1').textContent, links: [...document.querySelectorAll('#fileRendered a[href^="http"]')].map(a => a.href) }));
  check(`${tag} submission links doc opens from the archive fold`, submission.links.length > 0, `${submission.h1}: ${submission.links.length} external links`);
  await back();
  check(`${tag} submission → Back returns to #archive`, (await hash()) === '#archive');

  // 5. Direct open (new tab) has no history: Back falls back to #archive.
  const direct = await context.newPage();
  await direct.goto(`${base}/#files?file=./docs/procedural-mini-world/LEARNING-JOURNEY.md`, { waitUntil: 'networkidle' });
  await direct.click('#backButton');
  await direct.waitForTimeout(500);
  check(`${tag} direct-open doc → Back falls back to #archive`, (await direct.evaluate(() => location.hash)) === '#archive' && direct.url().startsWith(base));
  // 5b. Sticky bars: after scrolling a long doc by 800 px, the header and the Back bar stay pinned at the top.
  await direct.goto(`${base}/#files?file=./docs/procedural-mini-world/REBOOT-01-TECHNICAL-ARCHITECTURE.md`, { waitUntil: 'networkidle' });
  await direct.waitForFunction(() => document.querySelector('#fileRendered h1'), null, { timeout: 15000 });
  await direct.evaluate(() => scrollTo(0, 800));
  await direct.waitForTimeout(300);
  const sticky = await direct.evaluate(() => {
    const bar = document.querySelector('.page-bar').getBoundingClientRect();
    const header = document.querySelector('.site-header').getBoundingClientRect();
    const hit = document.elementFromPoint(bar.left + 20, bar.top + bar.height / 2);
    return { scrollY, barTop: bar.top, headerTop: header.top, headerBottom: header.bottom, backOnTop: !!hit?.closest('.page-bar') };
  });
  check(`${tag} sticky: header and ← Back bar pinned after 800 px scroll`, sticky.scrollY >= 790 && sticky.headerTop === 0 && sticky.barTop >= 0 && sticky.barTop < 140 && Math.abs(sticky.barTop - sticky.headerBottom) < 1 && sticky.backOnTop,
    `scrollY ${Math.round(sticky.scrollY)}, header top ${sticky.headerTop}, bar top ${sticky.barTop}`);

  // 5c. Every screenshot in the core docs loads.
  for (const file of ['PRECEDENTS-AND-METHODOLOGY.md', 'REBOOT-01-TECHNICAL-ARCHITECTURE.md', 'LEARNING-JOURNEY.md', 'DEBUG-LAYERS.md']) {
    await direct.goto(`${base}/#files?file=./docs/procedural-mini-world/${file}`, { waitUntil: 'networkidle' });
    await direct.waitForFunction(() => document.querySelector('#fileRendered h1'), null, { timeout: 15000 });
    for (const image of await direct.locator('#fileRendered img').all()) await image.scrollIntoViewIfNeeded();
    await direct.waitForFunction(() => [...document.querySelectorAll('#fileRendered img')].every(img => img.complete), null, { timeout: 20000 }).catch(() => {});
    const widths = await direct.evaluate(() => [...document.querySelectorAll('#fileRendered img')].map(img => img.naturalWidth));
    check(`${tag} ${file}: all ${widths.length} screenshots load`, widths.length > 0 && widths.every(w => w > 0), `${widths.filter(w => w > 0).length}/${widths.length} loaded`);
  }

  // 6. Login: the auth button on an archive lab (Firebase) becomes ready, and Back falls back to #archive.
  const directErrors = [];
  direct.on('pageerror', error => directErrors.push(error.message));
  direct.on('console', message => { if (message.type() === 'error' && !message.location().url.includes('/experiments/')) directErrors.push(message.text()); });
  await direct.goto(`${base}/#miniWorld`);
  await direct.reload({ waitUntil: 'networkidle' });
  await direct.waitForFunction(() => !document.querySelector('#authButton').disabled, null, { timeout: 20000 }).catch(() => {});
  const auth = await direct.evaluate(() => ({ visible: !document.querySelector('.auth-panel').hidden, enabled: !document.querySelector('#authButton').disabled, text: document.querySelector('#authButton').textContent }));
  check(`${tag} login: auth button ready on #miniWorld, no site console errors`, auth.visible && auth.enabled && auth.text === 'Sign in with Google' && !directErrors.length, `${auth.text}${directErrors.length ? `; errors: ${directErrors.join(' | ')}` : ''}`);
  await direct.close();

  check(`${tag} main site: zero console errors`, !siteErrors.length, siteErrors.slice(0, 3).join(' | '));
  if (frameErrors.length) console.log(`  note: ${frameErrors.length} console errors inside iframes: ${frameErrors.slice(0, 2).join(' | ')}`);
  await context.close();
}
// Reduced motion: no autoplay, no drift, no entrance or cover animation; the poster stays.
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${base}/#home`, { waitUntil: 'networkidle' });
  await page.mouse.move(1200, 300, { steps: 4 });
  await page.waitForTimeout(400);
  const calm = await page.evaluate(() => { const v = document.querySelector('.hero-video'); return { autoplay: v.autoplay, paused: v.paused, drifting: document.querySelector('.hero-backdrop').classList.contains('is-drifting'), cover: getComputedStyle(v).animationName, h1: getComputedStyle(document.querySelector('.home-intro h1')).animationName }; });
  check('reduced motion: hero paused on poster, no drift, no animations', !calm.autoplay && calm.paused && !calm.drifting && calm.cover === 'none' && calm.h1 === 'none', JSON.stringify(calm));
  await context.close();
}
await browser.close();
const failed = results.filter(result => !result.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
process.exitCode = failed.length ? 1 : 0;
