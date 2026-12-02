# FINAL-01 Deployment Readiness

- **Date:** 2026-11-16.
- **Status:** not deployed. Production hosting configuration not changed.
- **Verdict:** the exhibition and the sandbox work from the **production build** (`vite preview` of `dist/`, QA Q1, Q3–Q7). Firebase Hosting is compatible without configuration changes. Deployment needs only an explicit decision (section 6).

## 1. Hosting Configuration (read only, unchanged)

| Item | Value |
| --- | --- |
| Firebase project (`.firebaserc`) | `gameeeee-zc626` |
| Hosting public directory (`firebase.json`) | `dist` |
| Rewrites | `"**" → /index.html` (applies only when no file matches; real files are served first) |
| Build | `npm run build` = `vite build` (multi-page; inputs in `vite.config.js`; new input `exhibition`) |
| Routes that exist as files in `dist/` | `/index.html`, `/exhibition/index.html`, `/experiments/hybrid-dual-mobility/index.html` (plus the existing experiment pages) |

**URL behaviour:** use the explicit `…/index.html` URLs (as the site's own links do). A bare `/exhibition/` should resolve to `/exhibition/index.html` on Firebase Hosting, but that path was **not** tested on Firebase; only `vite preview` was. Unknown paths fall back to the landing page through the rewrite.

## 2. Production Build Checks

| Check | Result |
| --- | --- |
| Build | passes (`vite build`, about 10 s) |
| Exhibition assets | hashed JS (`assets/exhibition-*.js`, about 44 kB) and CSS; 18 screenshots emitted as hashed assets; verified evidence JSON bundled into the exhibition JS |
| Sandbox assets | the generation worker, the consequences worker and the scenario files (`final-design-*.json`, `baseline-*.json`) are emitted and load from `dist/` (Q5) |
| Relative URLs | all exhibition figures and sandbox entry points resolve in `vite preview` (Q3–Q6); no absolute localhost or filesystem path is used |
| Browser errors on the tested routes | none (P1) |

## 3. Security and Data

- **Firebase web API key:** `src/firebase.js` contains the project's Firebase **web** configuration (`apiKey: AIza…`, project `gameeeee-zc626`), and it appears in two built chunks.
  - This is a public client identifier, meant to ship to browsers; it is not a secret.
  - Data access is controlled by `firestore.rules`: the only readable / writable path is `users/{userId}/terrainConfigs/{configId}`, and only for a signed-in user whose `uid` equals `userId`; everything else is denied by default.
  - The exhibition and the HYBRID sandbox do not use Firebase at all.
  - Recommended (not done): restrict the key to the hosting domains in the Google Cloud console.
- **No other credentials:** the scan of `dist/` for private keys (`-----BEGIN`, `private_key`) and service-account material found none. The word "secrets" appears only in bundled documentation text.

## 4. Build Size and Loading (audit, nothing changed)

- **Size:** `dist/` is 497 MB.
- **GLB models:** 11 legacy `.glb` models total 124 MB; the rest is mainly bundled research screenshots and documents of the existing site.
- **Loading** (audit of the final build's module graph):
  - **exhibition and sandbox:** neither `/exhibition/index.html` nor `/experiments/hybrid-dual-mobility/index.html` reaches any chunk that references a `.glb` (entry chunks and their imports checked). Visitors to these routes never download the models.
  - **landing page:** `main-Df7_-fWo.js` reaches the GLB scene only through a lazy import map (`() => import("./main-CywQSH5G.js")`, the terrain-seam experiment module), so the models load only when a visitor opens that view;
  - **`/experiments/terrain-seam/`:** references them directly (its own purpose);
  - **other matches:** Markdown text that merely mentions `*.glb` (bundled documents).

  Conclusion: no eager loading problem on the exhibition routes.
- No legacy asset was deleted, compressed or modified.

## 5. Blockers and Risks

| Item | Severity | Note |
| --- | --- | --- |
| No approval to deploy | blocking (by design) | deployment must be explicitly approved |
| Bare directory URLs on Firebase | low | not tested on Firebase; the site links to explicit `index.html` URLs |
| 497 MB upload | low / operational | first deploy uploads every file; later deploys only changed ones. Not a runtime cost for exhibition visitors (section 4) |
| Firebase web key not domain-restricted (if so) | low | recommended hardening |
| Software-WebGL-only test of 3D | low | 3D verified in headless software rendering; real GPU expected to be faster |
| Signature engine sensitivity | none for deployment | documentation only |

## 6. When Approved (not executed)

```
npm run build
npx firebase hosting:channel:deploy exhibition-preview --expires 7d    # isolated preview channel, not production
# verify the preview URL (exhibition, sandbox, ?load=final, ?present=1), then, only if approved:
npx firebase deploy --only hosting
```

**Rollback and expiry:**
- A preview channel expires automatically (`--expires`) and never touches the live site.
- After a production deploy, Firebase Hosting keeps the release history, and the previous release can be restored from the Firebase console (Hosting → release history → Rollback).
- The FINAL-02 preview plan should confirm the exact commands against the installed Firebase CLI.
