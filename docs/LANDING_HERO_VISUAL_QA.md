# Landing hero visual QA

**Date:** 2026-12-02
**Result:** Visual QA complete across all requested viewports. One unrelated local Neon Auth request returns HTTP 503; the hero image and page render successfully.

## Implementation

- Image: `public/landing/career-student.jpg`
- Source: [Photo by X (@disruptxn) on Unsplash](https://unsplash.com/photos/woman-using-laptop-computer-beside-person-wearing-hat-BVr3XaBiWLU)
- License: [Unsplash License](https://unsplash.com/license). Commercial use is allowed without required attribution; a courtesy credit is retained in `public/landing/IMAGE-CREDITS.md`.
- Renderer: `Home` in `src/app/page.tsx`, using Next.js `Image` with `fill`, `priority`, responsive `sizes`, and `object-cover`.
- Layout: copy and image stack below 1024 px. At 1024 px and wider, copy and image sit in two columns. The frame stays close to 4:3 at every tested width. On phone widths below 640 px, the readiness card flows below the photo so the scene remains visible; at 640 px and wider it overlays the lower part of the image.
- Accessibility text: “A coding mentor guides a student through a programming project on a laptop.”

## Test environment

- Worktree: `D:\Mega Project\careerforge-ai-the-placement-tutor`, branch `main`
- Production build served at `http://127.0.0.1:3201`; the project development server on port 3000 was restored after the build.
- Browser: Microsoft Edge 158.0.4370.45, automated with installed `@playwright/test` 1.64.1. No browser or package was installed.
- Each screenshot captures the page header and complete hero at the listed CSS viewport width. On phone viewports, the screenshot is taller than the viewport so the full stacked hero is visible.

## Visual results

| Test | Result | Evidence |
| --- | --- | --- |
| Desktop layout | Pass: image is right of copy; both remain inside the viewport | [1366 × 768](qa/landing-hero-visual-qa/desktop-1366x768.png), [1440 × 900](qa/landing-hero-visual-qa/desktop-1440x900.png), [1920 × 1080](qa/landing-hero-visual-qa/desktop-1920x1080.png) |
| Mobile stacking | Pass: copy comes first, photo follows; no horizontal overflow | [320 × 720](qa/landing-hero-visual-qa/mobile-320x720.png), [375 × 812](qa/landing-hero-visual-qa/mobile-375x812.png), [430 × 932](qa/landing-hero-visual-qa/mobile-430x932.png) |
| Tablet transition | Pass: stacked at 768 px; two columns at 1024 px | [768 × 1024](qa/landing-hero-visual-qa/tablet-768x1024.png), [1024 × 768](qa/landing-hero-visual-qa/tablet-1024x768.png) |
| Image crop and alignment | Pass: centered 4:3 frame; mentor, student, laptop, and pointing gesture remain visible | All eight viewport screenshots |
| Image loading | Pass: optimized image returned HTTP 200 as WebP; one request on each fresh page load | `results.json` |
| Refresh and return | Pass: image decoded before/after a page refresh and after navigating away and back | `results.json` |
| Image layout shift | Pass: frame dimensions before and after image decode matched at all eight sizes | `results.json` |
| Browser errors | No page errors, hydration errors, or image errors. The only console error is the `/api/auth/me` 503 described below | `results.json` |
| Functional checks | Pass: mobile menu opens, navigates to Features, closes, and the image loads after returning home. Public nav and CTA routes return HTTP 200. Footer and creator credit render. | `results.json` |

Image measurements were approximately 1.33:1 at all viewports. The browser received Next.js optimized WebP variants rather than the JPEG source directly. `document.documentElement.scrollWidth` equalled the viewport width at each tested size.

## Defects and corrections

1. **Copy and image exceeded narrow viewports (320–430 px).** The grid items’ automatic minimum width forced the single grid track wider than the viewport. Added `min-w-0` to the hero copy and panel. Retest: both fit at all mobile widths, with no horizontal overflow.
2. **Image frame could become wider than its grid column near the desktop breakpoint.** The 390 px minimum height combined with the 4:3 aspect ratio demanded a 520 px frame, clipping the panel at 1024 px. Replaced it with responsive minimum heights sized for the available columns. Retest: the image and readiness card fit at 1024 px and remain 4:3.
3. **Readiness card obscured most of the photo on phones.** Moved the card into normal flow below the photo below the `sm` breakpoint; retained the overlay at larger sizes. Retest: the full photo and both participants are visible at 320, 375, and 430 px.
4. **Image candidate was larger than the displayed panel on wide screens.** Updated the responsive `sizes` hint so the optimizer serves a 640 px candidate for the 500 px desktop panel. Retest: all three desktop widths requested 640 px variants (previously 1080 px at 1920 px), and every tested image request returned HTTP 200 as WebP.

The source photograph uses an over-shoulder/profile view, so faces are not prominent in the original image; the viewport crops do not cut either participant out of the scene.

## Runtime and functional notes

- The optimized image loaded once on each fresh page load. It loaded again after the mobile navigation test returned to the home page, as expected for that new navigation.
- No image request failed. No browser page errors or hydration errors were observed.
- The page emits a console error and warning for `GET /api/auth/me` returning HTTP 503 because the configured Neon Auth upstream is unreachable in this environment. This did not prevent page, image, or navigation rendering and is unrelated to the hero changes.
- Login and registration pages returned HTTP 200, but no account flow was submitted. Dashboard navigation was not tested because no authenticated session was available.
- The mobile navigation and public page links were checked. Reduced-motion mode was used for stable screenshots; the hero entrance animation was separately confirmed as `landing-rise` with normal motion preference.

## Verification commands

| Command/check | Result |
| --- | --- |
| `npm.cmd run lint` | Exit 0 |
| `npx.cmd tsc --noEmit` | Exit 0 |
| `git diff --check` | Exit 0; Git printed an existing LF-to-CRLF warning for `.vscode/tasks.json` |
| `npm.cmd run build` | Exit 0; Prisma Client generation and Next.js 16.4.5 production build completed |
| Playwright viewport capture against `127.0.0.1:3201` | Exit 0; Edge 158.0.4370.45; all eight viewports captured; detailed measurements in `qa/landing-hero-visual-qa/results.json` |

The first standard build attempt was blocked while the project dev server had Prisma’s engine DLL loaded. The owning process was identified as this worktree’s Next.js dev server. It was stopped through its tracked session, the standard build passed, and the dev server was restarted on port 3000. Production browser QA ran on the isolated port 3201. Port 3100 was not used.

## Git status and scope

No commit, push, deployment, database migration, or database write was performed. The only source file changed for this QA refinement is `src/app/page.tsx`. This report, `qa/landing-hero-visual-qa/results.json`, and the eight PNG screenshots are new QA evidence. Pre-existing user changes in `.vscode/tasks.json`, `next-env.d.ts`, dashboard settings, layout, footer, PWA files, and scripts were preserved.
