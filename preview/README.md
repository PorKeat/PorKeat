# Profile Preview

A local, runnable preview of the GitHub profile README **exactly as GitHub renders it**, in light and dark themes — styled like a modern GitHub profile page using the portfolio's "Signal / Paper" palette (`#f2f0eb` / `#0d0e11` / `#ff4a1c`, Anton + Geist + JetBrains Mono).

## Run

```bash
node preview/serve.mjs
# → http://localhost:4173/preview/
```

- Zero dependencies — plain Node 18+ and the [GitHub CLI](https://cli.github.com) (`gh`, authenticated as the `PorKeat` account).
- Custom port: `PORT=5000 node preview/serve.mjs`.
- Stop with `Ctrl+C`.

## What you get

- **Top bar** — oni mark, `SENG PORKEAT — PROFILE PREVIEW`, a live "edited README.md" note, a **refresh** button (`?fresh=1`, re-renders through GitHub) and an **Auto / Light / Dark** segmented control. `Auto` follows the OS `prefers-color-scheme`; the manual choice is remembered in `localStorage`. Keyboard: arrows / Home / End inside the control.
- **GitHub-profile header** — avatar (downloaded from `github.com/PorKeat.png`), display name, handle, bio, follower/repo/star counts, cosmetic Follow button, Phnom Penh clock and the active `Overview` tab.
- **README card** — `README.md` is sent to GitHub's markdown API (`mode: "gfm"`, `context: "PorKeat/PorKeat"`) via `gh api markdown`, cached in memory and injected into a GitHub-flavoured content column (`max-width: 1012px`). Relative asset paths (`assets/hero-light.png`) are rewritten to `/assets/hero-light.png` so local files resolve.
- **Theme-aware `<picture>`s** — every `<picture>` is parsed after rendering; the dark variant comes from `source[media*="prefers-color-scheme: dark"]` and the light variant from the fallback `<img>`. Switching Auto / Light / Dark swaps the `<img>` `src` (even when the OS prefers the other scheme), keeping `alt` and `width`.
- **Missing assets** — if a variant 404s (assets generated in parallel), the other variant is used when available; otherwise a subtle hatched placeholder shows the filename. Click a placeholder to retry loading it.
- **Canvas layer** — a fixed, low-opacity drafting dot-grid with registration crosses, a slow vermilion orbit with a drifting dot, and a soft vignette. It pauses when the tab is hidden, and renders a single static frame when `prefers-reduced-motion: reduce` is set. Theme changes cross-fade in ~200 ms.
- **Failure state** — if `gh` is missing, unauthenticated or offline, `/api/readme` returns a JSON error and the page shows a readable "Could not render README.md through GitHub" panel with the error, a hint and a **Retry render** button.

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
| `preview/index.html` | Page shell: top bar, profile header, README card (with inline theme bootstrap to avoid flash) |
| `preview/preview.css` | Design tokens, themes, GitHub-flavoured markdown styles, responsive layout |
| `preview/preview.js` | README fetch/inject, asset rewriting, `<picture>` theme swapping, missing-asset placeholders, canvas background, controls |
| `preview/avatar.png` | Local copy of the GitHub avatar (`github.com/PorKeat.png`, 320×320) |
| `preview/shots/` | Verification screenshots at 1440×1000 and 390×844 (light + dark) |

## Notes

- The preview never edits `README.md`; refresh (or reload) after the README changes. Because the cache key is the README's content hash, an edited file re-renders automatically on the next request.
- External images (shields.io badges, komarev counter) come through GitHub's camo proxy exactly as they do on github.com. If a remote image can't load, it becomes a compact inline placeholder too.
- `preview/` is self-contained — delete the folder and nothing else in the repository is affected.
