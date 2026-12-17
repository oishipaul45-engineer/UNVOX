# UNVOX — Phase 4 release checks

## Offline and PWA
- Open UNVOX online once and wait until the offline toolkit reports downloaded. Install from the browser menu (availability depends on HTTPS/localhost and browser).
- Open the offline toolkit, then disable network and reload the main app. The offline fallback should load. Test phrase buttons, copying, local voice if installed, text size, spacing, contrast, paragraph highlighting and clear. Test reconnect and return to the full app.
- The worker caches only a generic public offline toolkit, icons and manifest. It never caches authenticated pages, user data or API responses, and does not queue emergency/AI requests. Text is page-session only. Offline speech is device-dependent. The full eight modules are not offline.
- An existing unrelated service worker is not replaced. The icon is a simple provisional UNVOX monogram.

## Local preflight
From the project root run `python scripts/check_phase4.py --build`. This checks tracked .env filenames, ignore rules, sensitive-looking VITE_ variable names in selected env files, asset presence, local backend health, and production build. It never prints environment values. It does not prove secrets have never been committed; inspect history and rotate any exposed keys.

## Release gates (manual)
- Real device microphone/camera: test permissions, denied permission, recognition, cleanup, no SENSE conflict.
- Keyboard and screen reader: navigate all eight modules and SENSE/SOS, dismiss overlays, focus, labels, contrast and text zoom; test mobile.
- Verify live Gemini and Geniffy profile save/recall across login and logout using test accounts; confirm deletion and isolation. Verify actual emergency delivery only with a consenting test recipient and clearly labelled test, never a real emergency call.
- Test PWA install, offline fallback and network reconnection on intended devices. Validate no authenticated requests appear in service worker Cache Storage. No automatic retry of emergency requests.
- Deployment: serve frontend via HTTPS with root-level worker and manifest served as files (not SPA HTML); route /api to the authenticated backend. Keep Gemini/Geniffy/SMS credentials server-side, restrict CORS, disable debug, set rate limits, configure persistent database storage and backups, and validate privacy/retention. Verify secure origin and production provider access; do not expose backend secrets through VITE_ variables.
- Run existing frontend/backend tests and review UNVOX_FUNCTIONAL_AUDIT.md. Review git diff and exclude test captures with private data before committing. No deployment or push is performed by this installer.
