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
- Uses a named, versioned static cache.
- Deletes obsolete CareerForge caches during activation.
- Uses `skipWaiting` only after an update is available and the user chooses Refresh.
- Uses `clients.claim()` after activation.

## Caching strategy

Caching is deliberately conservative:

- Cached: Next.js versioned `_next/static` assets, PWA icons, and existing brand assets.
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

For iPadOS/iOS in Safari, the dialog provides: Share → Add to Home Screen → confirm name → Add. The application does not attempt to call the unavailable Chromium install prompt API.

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

Static implementation checks to be run:

- TypeScript
- ESLint
- `git diff --check`
- Next.js production build

Browser installation itself was not demonstrated in this implementation pass and remains browser-verification work. Native install eligibility can only be confirmed in a compatible browser over HTTPS (or localhost).

## Remaining browser-specific limitations

- Chromium decides whether `beforeinstallprompt` is eligible and can expose address-bar installation.
- Safari on iOS/iPadOS uses Add to Home Screen rather than `beforeinstallprompt`.
- Firefox and other browsers may not support native install prompts.
- A browser install icon is not guaranteed on every browser or after repeated user dismissal.
- First-run HTTPS and browser engagement/installability heuristics are controlled by the browser.
