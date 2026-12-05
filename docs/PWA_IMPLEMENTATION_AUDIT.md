# CareerForge AI PWA Implementation Audit

## Initial PWA audit

The Next.js 16 App Router application had no existing manifest, service worker, install button, or PWA provider. The public brand assets included an existing CareerForge AI logo and a brand-board image, but no complete install icon set.

## Manifest configuration

The application uses `src/app/manifest.ts` as the single web app manifest.

- Name: CareerForge AI – The Placement Tutor
- Short name: CareerForge AI
- Start URL: `/`
- Scope: `/`
- Display: `standalone`
- Orientation: `any`
- Theme/background: `#08111f`
- Categories: `education`, `productivity`

The root metadata adds Apple Web App capability, Apple touch icon metadata, favicon/shortcut icon references through PNG assets, and the viewport theme color.

## Application icon assets

Assets are generated in `public/pwa/` from the existing CareerForge AI brand mark:

- `icon-192x192.png`
- `icon-512x512.png`
- `maskable-icon-192x192.png`
- `maskable-icon-512x512.png`
- `icon-180x180.png`

The regular icons use controlled rounded/background treatment. The maskable versions keep the mark inside a safe inner region so the icon remains recognizable under circular or adaptive masks.

## Service worker implementation

`public/sw.js` is the only service worker. It is registered from the shared PWA provider at `/sw.js` with `/` scope and cache update bypass enabled.

The worker:

- Pre-caches only `/offline.html` and the 192px icon.
- Uses a named, versioned static cache (`careerforge-static-v3`).
- Deletes obsolete CareerForge caches during activation.
- Keeps an updated worker waiting until the user chooses Refresh; only the `SKIP_WAITING` message advances it.
- Uses `clients.claim()` after activation.

## Caching strategy

Caching is deliberately conservative:

- Cached: the offline page and base 192px icon are pre-cached; requested PWA icons and existing brand assets are cached on use.
- Offline fallback: navigation requests fall back to `offline.html` only.
- Never cached: `/api/*`, `/api/auth/*`, Neon/Auth routes, authenticated responses, dashboard responses, resume uploads/downloads, profile data, interview responses, or AI responses.
- Non-GET requests, authenticated headers, private API traffic, and user-specific routes are not handled by the static cache.

The service worker does not claim that private application data works offline.

## Browser installation integration

The PWA provider listens for `beforeinstallprompt`, prevents the browser default only in the event handler, and keeps the event until a user action. It invokes `prompt()` only from the install button.

The provider:

- Handles `appinstalled`.
- Detects standalone/fullscreen display and iOS standalone mode.
- Opens a focused, keyboard-dismissable install dialog.
- Stores a local dismissed timestamp when the browser prompt is dismissed.
- Does not open a prompt automatically or repeatedly.

## Website installation button

`PwaInstallButton` dispatches the shared install dialog event. It is not displayed in the primary public navbar or dashboard header. Public users can access it from the site footer, while signed-in users can access it under Account Settings. The install dialog uses the existing dark CareerForge visual system.

## Android instructions

For Android, the dialog recommends using Install app or Add to Home screen from the supported browser menu when the native prompt is not exposed.

## iOS instructions

For iPadOS/iOS in Safari, the dialog provides: Share → Add to Home Screen → confirm name → Add. The application does not attempt to call the unavailable Chromium install prompt API. Desktop-class iPadOS Safari can use a macOS-style user agent, so the provider also detects touch-capable `MacIntel` devices and shows the iOS instructions. See [WebKit's Safari 13 iPadOS notes](https://webkit.org/blog/9674/new-webkit-features-in-safari-13/).

## Windows and macOS support

Windows users are directed to Chrome or Edge browser-menu/address-bar installation. macOS users receive browser-specific guidance for supported install interfaces. Native installation availability remains browser-controlled.

## Installed application detection

The provider checks:

- `display-mode: standalone`
- `display-mode: fullscreen`
- iOS `navigator.standalone`
- the `appinstalled` browser event

When accepted or detected, it changes the install experience to an already-installed state.

## Update management

Service-worker updates are not forced through an active session. A professional Refresh notification appears when a waiting worker is available. The user chooses when to refresh, and a controller change reloads once after activation.

Important student workflows such as assessments and file submissions are not automatically interrupted or reloaded.

## Security considerations

No authentication tokens, cookies, student profile data, resume documents, or private API responses are included in PWA caches. The service worker excludes `/api/*` and Neon authentication routes and does not cache credentials or private navigation responses.

## Verification results

Production browser verification was run against a local Next.js 16.4.6 build on `http://127.0.0.1:3201`, using Microsoft Edge through Playwright. The local server received placeholder loopback Auth/database settings; no Neon service or credentials were used.

| Check | Result |
| --- | --- |
| Production build | Pass; TypeScript completed and 82 static pages generated. |
| Manifest | Pass; HTTP 200, standalone display, root scope/start URL, colors, and manifest link verified. |
| Icons | Pass; all four 192px/512px regular and maskable PNGs returned HTTP 200 with dimensions matching the manifest. |
| Service worker | Pass; `/sw.js` returned JavaScript, registered at `/` and reached `activated`/controlled page state. |
| Service worker update | Pass; a new worker remained `waiting` while the old worker controlled the page. The Refresh action advanced it, activated it, and reloaded the page. |
| Offline behavior | Pass; offline navigation displayed the dedicated fallback page. API and auth paths are not put in the worker cache. |
| Authentication navigation | Pass; unauthenticated `/dashboard` redirected to `/login` online. The offline test returned the offline page rather than private dashboard content. |
| Install guidance | Pass in desktop Edge and Android/iOS/macOS user-agent emulation; each showed its platform-specific instructions. |
| Desktop-class iPadOS guidance | Pass with a macOS-style Safari user agent plus iPad touch capability; the UI showed Add to Home Screen instructions. |
| Standalone detection | Pass for an emulated `display-mode: standalone` signal. This does not demonstrate a native installed app. |
| Real installation | Not verified on a physical Android/iOS device or through a native Windows/desktop install flow. Browser and device installation checks remain necessary. |

The production build passed after the service-worker update fix. The browser matrix used Edge on Windows; Android Chrome, iOS Safari, and macOS were user-agent/viewport simulations in Edge, not native browser/device runs. Native install eligibility and opening from an installed icon still require real browser/device verification over HTTPS (or localhost).

## Re-verification — 2026-12-03 (final application audit)

Re-checked against a fresh production build (`next start`, placeholder env, Edge via Playwright):

- `/manifest.webmanifest` → 200 `application/manifest+json` with all required fields; all five icon files (192/512 regular + maskable, 180 Apple) → 200 with correct pixel dimensions; `/sw.js` → 200 JavaScript and registered/`activated` at scope `/`.
- Offline navigation verified live: with the browser context offline, navigation to `/about` served the dedicated `offline.html` fallback.
- Cache-security source review re-confirmed: `/api/*`, `/neon-auth/*`, non-GET requests, cross-origin requests, and `Authorization`-bearing requests bypass the cache; only `/offline.html`, the 192px icon, and `/pwa/`+`/brand/` statics are cached.
- Update flow re-confirmed by source: waiting worker only advances on user-initiated Refresh (`SKIP_WAITING` → `controllerchange` reload); no automatic session interruption.
- New minor finding: `/favicon.ico` returns 404 (PNG icons are declared via `metadata.icons` and `/icon.svg` resolves). Recorded as Low defect D-03 in `docs/FINAL_APPLICATION_VERIFICATION_REPORT.md`.
- Native installation on physical devices remains **unverified**.

## Remaining browser-specific limitations

- Chromium decides whether `beforeinstallprompt` is eligible and can expose address-bar installation.
- Safari on iOS/iPadOS uses Add to Home Screen rather than `beforeinstallprompt`.
- Firefox and other browsers may not support native install prompts.
- A browser install icon is not guaranteed on every browser or after repeated user dismissal.
- First-run HTTPS and browser engagement/installability heuristics are controlled by the browser.
