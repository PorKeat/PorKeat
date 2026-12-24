# Profile Preview

A local, runnable preview of the GitHub profile README **exactly as GitHub renders it**, in light and dark themes — styled as a modern GitHub profile page on the portfolio's "Signal / Paper" system, now on GitHub's own page colours (`#ffffff` light / `#0d1117` dark) with a continuous animated **Ember Field** behind every transparent SVG slice.

## Run

```bash
node preview/serve.mjs
# → http://localhost:4173/preview/
```

- Zero dependencies — plain Node 18+ and the [GitHub CLI](https://cli.github.com) (`gh`, authenticated as the `PorKeat` account).
- Custom port: `PORT=5000 node preview/serve.mjs`. Stop with `Ctrl+C`.

## What you get

- **One Field** — every artwork slice in `README.md` is transparent SVG with feathered edges, so the page base (`#ffffff` / `#0d1117`) and the animated canvas field run edge to edge behind the profile header and the README. There is **no card, panel or background around the article**: only a slim glass `README.md` header bar with a gradient hairline, corner registration ticks, and a slim footer hairline. Slices stack edge-to-edge with exactly GitHub's ~5px gap (the feathered edges hide the seam).
- **Ember Field canvas** (`preview.js`) — the page-wide ambient field:
  - pre-rendered static layers per theme: fine drafting grid with registration crosses, speckle grain, vignette;
  - live layers: drifting ember blooms (warm washes on white; additive ember aurora on `#0d1117`), three rotating orbital rings/arcs with ember dots, a slow diagonal light sweep, and 58 twinkling particles (some vermilion);
  - a pointer-reactive ember glow that eases after the cursor on fine-pointer desktops (ignored on touch);
  - perf: DPR capped at 1.75, offscreen static layers + dithered bloom sprites cached, `rAF` paused when the tab is hidden, smooth ~240 ms light/dark cross-fade of the whole field;
  - `prefers-reduced-motion: reduce` draws one composed static frame (no loop; theme changes snap the frame).
- **Top bar** — oni mark, `SENG PORKEAT — PROFILE PREVIEW`, an `ALL-VECTOR · SVG` status chip, a live "edited README.md" note, a glass refresh button (`?fresh=1`) and the **Auto / Light / Dark** segmented control. `Auto` follows the OS `prefers-color-scheme`; the manual choice is remembered in `localStorage`. A slim scroll-progress hairline runs along the bottom of the bar. Keyboard: arrows / Home / End inside the control.
- **GitHub-profile header** — avatar (`preview/avatar.png`, from `github.com/PorKeat.png`), **Seng Porkeat** in Anton with a vermilion square stop, `PorKeat` pill, bio, follower/repo/star counts, cosmetic Follow button, `OPEN TO NEW OPPORTUNITIES` pulse label, Phnom Penh clock and the active `Overview` tab.
- **README card-less feed** — `README.md` is rendered through GitHub's markdown API (`gh api markdown`, `mode: "gfm"`, `context: "PorKeat/PorKeat"`), cached in memory by content hash and re-rendered automatically when the file changes (`?fresh=1` forces it). Relative asset paths (`assets/hero-light.svg`, `assets/chips/portfolio.svg`, `profile-3d-contrib/…`) are rewritten to repo-root URLs.
- **Theme-aware `<picture>`s** — every `<source media="(prefers-color-scheme: dark)">` / light fallback pair is captured after rendering and the `<source>` elements are removed, so Auto / Light / Dark swaps the `<img>` variant in both directions even when the OS prefers the other scheme, keeping `alt` and `width`.
- **Missing assets** — if a variant 404s, the other variant is used when available; otherwise a subtle hatched dashed placeholder shows the filename. Click a placeholder to retry loading it.
- **De-native chrome** — custom scrollbars (WebKit + Firefox), vermilion `::selection`, custom accent focus rings, `appearance: none` controls with a custom checkbox/summary/disclosure marker, `caret-color`, all text in Anton / Geist / JetBrains Mono. No default OS/browser widgets.
- **Failure state** — if `gh` is missing, unauthenticated or offline, `/api/readme` returns a JSON error and the page shows a readable "Could not render README.md through GitHub" panel with the message, a hint and a **Retry render** button.
- Responsive from 1920 down to 320 px with no horizontal overflow.

## Endpoints (served by `preview/serve.mjs`)

| Route | Purpose |
| --- | --- |
| `/preview/` | The preview page (`/` redirects here) |
| `/api/readme` | `{ ok, html, cached, renderedAt, durationMs, context, mode, source }` — cached by README content hash |
| `/api/readme?fresh=1` | Bypass the cache and re-render through GitHub |
| `/api/health` | `{ ok, port, root }` |
| `/*` | Static files from the repository root (`/assets/*`, `/tools/fonts/*`, `/preview/*`); dotfiles are blocked |

## Files

| File | Role |
| --- | --- |
| `preview/serve.mjs` | Zero-dependency Node HTTP server (port `4173`, `PORT` env override) + README API |
| `preview/index.html` | Page shell: Ember Field canvas, top bar (chip, progress hairline, segmented control), profile header, glass README bar + corner ticks, feed mount |
| `preview/preview.css` | GitHub-base tokens (`#ffffff` / `#0d1117`), themes, de-native widget styling, transparent slice feed (5px seams), markdown fallback styles, error/placeholder states, responsive rules |
| `preview/preview.js` | `EmberField` canvas engine, README fetch/inject, asset rewriting, `<picture>` variant swapping, placeholders + retry, theme control, pointer glow, scroll progress, follow/clock |
| `preview/avatar.png` | Local copy of the GitHub avatar (320×320 PNG) |
| `preview/shots/` | Verification screenshots (light/dark desktop + mobile, seams, reduced motion, placeholders, error state) |

## Notes

- The preview never edits `README.md`; because the cache key is the README's content hash, an edited file re-renders automatically on the next request (or hit refresh).
- The 3D contribution board (`profile-3d-contrib/profile-signal-*.svg`) has its own opaque `#ffffff` / `#0d1117` background matching the page base, so it covers the canvas underneath and still reads as part of the same page.
- Purely local drawings; no third-party scripts, fonts or assets are loaded by the preview chrome itself.
