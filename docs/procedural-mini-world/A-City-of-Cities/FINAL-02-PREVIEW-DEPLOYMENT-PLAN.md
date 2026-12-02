# FINAL-02 Preview Deployment Plan

- **Date:** 2026-11-16.
- **Status:** plan only. Nothing was deployed; no preview channel was created, updated or published; `firebase.json`, `.firebaserc` and `firestore.rules` are unchanged.
- **Readiness:** ready for an isolated preview channel once explicitly approved (QA: [FINAL-02-EXHIBITION-QA.md](./FINAL-02-EXHIBITION-QA.md), 6 of 6).

## 1. Target

| Item | Value |
| --- | --- |
| Firebase project | `gameeeee-zc626` (`.firebaserc`) |
| Output directory | `dist` (`firebase.json` hosting `public`) |
| Rewrite | `** → /index.html` (only when no file matches) |
| Build | `npm run build` (`vite build`, about 10 s) |
| Proposed channel | `exhibition-preview`, expires after 7 days |
| CLI checked | Firebase CLI 15.31.0 (`hosting:channel:deploy` available) |
| Upload size | `dist/` about 501 MB on the first upload (mostly legacy PNG and GLB); later uploads send only changed files |

A preview channel has its own URL (`https://gameeeee-zc626--exhibition-preview-<hash>.web.app`) and never changes the live site.

## 2. Exact Proposed Commands (not executed)

```
npm run build
npx firebase hosting:channel:deploy exhibition-preview --expires 7d --project gameeeee-zc626
```

Production (`npx firebase deploy --only hosting --project gameeeee-zc626`) is a separate later decision and is not part of this plan.

## 3. Verification on the Preview URL

Open, at 1920 × 1080 and 1440 × 900:

1. `/exhibition/index.html` and `/exhibition/`: exhibition opens, figures load as you scroll.
2. `/exhibition/index.html#compare`: opens at the comparison chapter.
3. `/experiments/hybrid-dual-mobility/index.html?from=exhibition&load=final`: F opens; buildings signature shown as `7B211C07`; reload gives the same.
4. `…?from=exhibition&present=1`: Presentation starts; stages switch without stalls.
5. Switch 2D / 3D, compare F with the procedural city (C2 added), use the Exhibition link back.
6. An unknown path shows the landing page.
7. Browser console: no errors; network panel: no GLB on routes 1–5.

The automated check can be repeated against the preview by pointing `scripts/verify-final-02.mjs` at the preview origin (it currently targets the local Firebase server).

## 4. Rollback and Expiry

- The channel expires automatically after 7 days.
- To remove it early: `npx firebase hosting:channel:delete exhibition-preview --project gameeeee-zc626`.
- A preview never touches the live release, so no production rollback is needed. For a later production deploy, the previous release can be restored from the Firebase console (Hosting → release history → Rollback).

## 5. Recommendations (proposals only, not applied)

- **Cache headers:** Vite file names in `dist/assets/` carry content hashes, so they could be cached long term, while HTML should revalidate. A possible `firebase.json` addition, for a later approved change:

  ```
  "headers": [
    { "source": "/assets/**", "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }] },
    { "source": "**/*.html", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] }
  ]
  ```

- **Firebase web API key:** public client identifier, not a secret; Firestore rules allow only the owner's `users/{uid}/terrainConfigs`. Optionally restrict the key to the hosting domains in the Google Cloud console.
- **Upload size:** acceptable as is; legacy assets are untouched. Reducing them would be a separate task with its own evidence.

## 6. Security Check of `dist/`

No private keys, service-account files or tokens found (scan for `-----BEGIN`, `private_key`). The only credential-like value is the public Firebase web configuration.
