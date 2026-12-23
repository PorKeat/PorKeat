# PorKeat GitHub Profile — Redesign Brief ("SIGNAL / PAPER")

> **Phase 2 (current):** all artwork is now **pure vector SVG + HTML** — the PNG contract
> below is historical. Generators output `assets/*.svg`, `assets/chips/*.svg`, and
> `profile-3d-contrib/profile-signal-*.svg`; text is outlined via `tools/lib/svg-text.mjs`.

Redesigning `PorKeat/PorKeat` (Seng Porkeat's GitHub profile README + assets) to match his
editorial portfolio at **sengporkeat.com** (source: `/Users/alexkgm/portfoliio`).

## Repo / working dir

- GitHub profile repo clone: `/Users/alexkgm/Desktop/PorKeat`
- Reference screenshots (portfolio): `tools/refs/portfolio-hero.png`, `tools/refs/portfolio-work.png`,
  `tools/refs/portfolio-toolbox.png`
- Portfolio logo/oni mark: `tools/refs/portfolio-icon.svg`
- Fonts (TTF, OFL): `tools/fonts/Anton-Regular.ttf`, `tools/fonts/Geist.ttf` (variable, wght),
  `tools/fonts/JetBrainsMono.ttf` (variable, wght)
- Do NOT commit or push. Do NOT edit `README.md` unless you are the README agent. Only touch your
  assigned files.

## Concept

A restrained editorial "ops poster" on a drafting canvas: bone paper / near-black ink, one signal
vermilion, massive Anton display type, Geist body, JetBrains Mono labels + terminal, engineering
dot-grid + registration marks + thin hairlines, an orbital vermilion ring with a dot (from the
portfolio hero), the oni-mask mark (from `tools/refs/portfolio-icon.svg`), generous negative space.
Every asset must exist in a **light** and **dark** variant (same layout, theme-appropriate colors)
so the README can use `<picture>` + `prefers-color-scheme`.

### Palette

| Token | Light | Dark |
|---|---|---|
| canvas bg | `#f2f0eb` (paper) | `#0d0e11` (ink) |
| panel / raised | `#e7e3da` (paper-deep) | `#16171b` |
| primary text | `#0d0e11` | `#f2f0eb` |
| secondary text | `#5d5a53` | `#9c9992` |
| hairline | `rgba(13,14,17,0.14)` | `rgba(242,240,235,0.14)` |
| accent (signal) | `#ff4a1c` | `#ff4a1c` |
| accent deep | `#c9320b` | `#c9320b` |

Use `#ff4a1c` sparingly (signal dots, arrows, index accents, cursor, orbit dot).

### Type

- Display: **Anton** — uppercase, very large, tight leading; the portfolio's signature.
- Body / UI: **Geist** (weights 400–700).
- Mono / labels: **JetBrains Mono** (weights 400–700), uppercase with wide letter-spacing for
  small labels, sentence case for terminal/code.

### Motifs

- Engineering dot-grid / hairline grid fading out; inset frame with corner registration ticks.
- Tiny mono technical labels: `FIG. 01`, `CANVAS 1600×560`, `SIGNAL #FF4A1C`, coordinates.
- Thin orbital ellipse/arc ring with one vermilion dot (portfolio hero).
- Arrows `↗`, index numbers `01 — 04`, hairline separators, small square markers.
- Keep grain minimal (PNG size) — prefer clean flat color, maybe very subtle sparse speckle.
- No emoji. No stock photography. No generic gradient blobs / AI-slop glow.

## Content facts (single source of truth)

- Name: **Seng Porkeat** (alias Alex KGM). Handle: **PorKeat**.
- Role: **DevOps & Cloud Engineer** · Full-stack developer.
- Location: Phnom Penh, Cambodia · `11.5564° N, 104.9282° E`
- Studying: MIS at SETEC Institute · ISTAD.
- Email: `alexkgm2412@gmail.com` · Site: `sengporkeat.com`
- GitHub: `github.com/PorKeat` · LinkedIn: `https://www.linkedin.com/in/por-keat-06202134b`
- Telegram: `t.me/porkeat` · Facebook: `https://www.facebook.com/share/1APiD3X11b/` ·
  Instagram: `https://www.instagram.com/alex_.kgm`
- Status: **Open to new opportunities** (full-time, freelance, open source).
- About line (portfolio): "I like the unglamorous parts of software: the pipeline that has to pass,
  the cluster that has to stay up, the secret that must never leak, and the interface that keeps it
  all calm to operate."
- Portfolio hero stats (keep these exact numbers to stay in sync with the live site):
  **138** public repositories · **5** GitHub stars · **9** followers.
- Language mix (portfolio github snapshot): Python 33% · TypeScript 17.2% · JavaScript 13% ·
  Jinja 12.6% · HTML 8.7% · Go 5.3% · Java 3.3% · HCL 1.7% · CSS 1.7% · Shell 0.8% · rest 4.6%.
- Terminal lines (portfolio):
  - `~ $ whoami` → `seng porkeat, devops & cloud engineer`
  - `~ $ kubectl get focus` → `cloud-native   developer-tools   secure-delivery`
  - `~ $ cat now.txt` → `building KubeView, Inko & Nexora`
  - `~ $ curl status` → `open to new opportunities` (vermilion)
- Selected work (portfolio order, all 2026):
  1. **KubeView** — "Kubernetes, in full view." — Desktop IDE & operations platform — Next.js, Tauri 2, Rust, Go
  2. **Inko** — "Ideas, drawn in ink." — Local-first whiteboard with live rooms — Next.js, React 19, TypeScript, Excalidraw
  3. **Nexora** — "Create once. Synchronize everywhere." — Secrets & environment config platform — Spring Boot 4, Java 25, PostgreSQL, Go
  4. **Orbitask** — "Team boards that move with you." — Realtime kanban, sprints & files — Next.js 16, Prisma 6, PostgreSQL, Keycloak
  (More: Shachi, LynxCI. Repos: github.com/PorKeat/<Name>; orbitask live at orbitask.unity-workspace.com.)
- Stack groups (for README badges / posters):
  - Cloud & orchestration: Kubernetes, Docker, Helm, Terraform, Ansible, Argo CD, Linux
  - CI/CD & reliability: GitHub Actions, Jenkins, GitLab CI, Prometheus, Grafana, Woodpecker
  - Product engineering: TypeScript, Next.js, React, Go, Java, Spring Boot, Python, Rust, Tauri
  - Data & security: PostgreSQL, MongoDB, Keycloak, HashiCorp Vault, AWS, Google Cloud, DigitalOcean

## Asset contract (final files in `assets/`)

All PNG, 2× resolution exports (draw at logical size, export at 2×), optimized (target ≤ ~450 KB
each — use sharp compression; keep flat colors, avoid noisy per-pixel grain). Exact names:

| File | Logical size | Owner agent |
|---|---|---|
| `assets/hero-light.png`, `assets/hero-dark.png` | 1600×560 | hero |
| `assets/footer-light.png`, `assets/footer-dark.png` | 1600×140 | hero |
| `assets/terminal-light.png`, `assets/terminal-dark.png` | 1600×520 | cards |
| `assets/work-light.png`, `assets/work-dark.png` | 1600×800 | cards |
| `assets/signal-light.png`, `assets/signal-dark.png` | 1600×400 | cards |

Light = paper canvas with ink type; dark = ink canvas with paper type. Same composition per pair.
Leave ~56–72 px safe margins (GitHub renders at ~860 px wide; text must stay legible when scaled).

### Tooling notes

- Playwright: `NODE_PATH=/Users/alexkgm/portfoliio/node_modules node script.mjs`, `import { chromium }
  from "playwright-core"` (or createRequire). Chrome: `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`.
- sharp is in the same node_modules for resizing/compressing.
- Easiest render path: an HTML page with `<canvas>` (draw with 2D context, `ctx.scale(2,2)`),
  fonts embedded as base64 `@font-face` data URIs (read the TTFs in Node, inject) so Playwright
  `file://` never blocks font loads; wait `document.fonts.ready`; export PNG via
  `canvas.toDataURL("image/png")` or screenshot the canvas element, then compress with sharp.
- Generators live in `tools/` (e.g. `tools/gen-hero.mjs`, `tools/gen-cards.mjs`) so assets are
  reproducible. Do not delete tool scripts.
