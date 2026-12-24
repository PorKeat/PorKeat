<!--
  Signal / Paper — ONE FIELD. The whole profile is a single continuous vector
  scroll: no native markdown prose, no headings or tables, no raster images,
  no third-party badge or stats services.

  Every slice is transparent with feathered ambient edges, so it melts into the
  GitHub page canvas (#ffffff light / #0d1117 dark) and consecutive slices join
  seamlessly (the feathered edges cover GitHub's tiny inline gap). Link chips
  sit in calm gutters between slices; every link is a real <a> around an SVG chip.

  Regenerate (plain Node, all glyphs outlined as paths):
    node tools/gen-hero.mjs    → hero, footer, chapter-{profile,stack,work,signal}.svg
    node tools/gen-cards.mjs   → bio, facts, terminal, stack, work, signal, assets/chips/*.svg
  Shared engines: tools/lib/svg-fx.mjs (Ember Field ambient backdrop) and
  tools/lib/svg-text.mjs (text → vector paths).

  The 3D contribution graph in profile-3d-contrib/ is rebuilt daily by
  .github/workflows/profile-3d.yml (theme-signal.json + tools/retheme-3d.mjs).
  Figures mirror the sengporkeat.com GitHub snapshot (138 repos · 5 stars · 9 followers)
  — refresh the portfolio data and these boards together.
-->

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/hero-dark.svg">
  <img src="assets/hero-light.svg" alt="Hero poster: Seng Porkeat — DevOps & Cloud Engineer, Phnom Penh, Cambodia. Orbital signal mark, open to work, sengporkeat.com." width="100%">
</picture>

<div align="center">
  <br>
  <a href="https://sengporkeat.com"><img src="assets/chips/portfolio.svg" alt="Portfolio — sengporkeat.com"></a>&nbsp;
  <a href="mailto:alexkgm2412@gmail.com"><img src="assets/chips/email.svg" alt="Email — alexkgm2412@gmail.com"></a>&nbsp;
  <a href="https://t.me/porkeat"><img src="assets/chips/telegram.svg" alt="Telegram — @porkeat"></a>&nbsp;
  <a href="https://www.linkedin.com/in/por-keat-06202134b"><img src="assets/chips/linkedin.svg" alt="LinkedIn — Seng Porkeat"></a>
  <br><br>
</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/chapter-profile-dark.svg">
  <img src="assets/chapter-profile-light.svg" alt="01 / Profile" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/bio-dark.svg">
  <img src="assets/bio-light.svg" alt="I like the unglamorous parts of software: the pipeline that has to pass, the cluster that has to stay up, the secret that must never leak, and the interface that keeps it all calm to operate. I'm Seng Porkeat (Alex KGM) — a DevOps & Cloud Engineer and full-stack developer in Phnom Penh. I build cloud-native platforms, developer tools and secure delivery pipelines. Currently an IT professional in DevOps at ISTAD and studying MIS at SETEC Institute · ISTAD." width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/facts-dark.svg">
  <img src="assets/facts-light.svg" alt="At a glance — 01 Based in: Phnom Penh, Cambodia · 11.5564° N, 104.9282° E. 02 Studying: MIS at SETEC Institute · ISTAD. 03 Focus: cloud-native infrastructure · developer tooling · secure delivery. 04 Status: open to new opportunities — full-time, freelance, open source." width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/terminal-dark.svg">
  <img src="assets/terminal-light.svg" alt="Terminal card: whoami → seng porkeat, devops & cloud engineer; kubectl get focus → cloud-native, developer-tools, secure-delivery; cat now.txt → building KubeView, Inko & Nexora; curl status → open to new opportunities. Side panel: uptime 99.99%, exit code 0, region Phnom Penh, KH." width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/chapter-stack-dark.svg">
  <img src="assets/chapter-stack-light.svg" alt="02 / Stack" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/stack-dark.svg">
  <img src="assets/stack-light.svg" alt="Tech stack — Cloud & orchestration: Kubernetes, Docker, Helm, Terraform, Ansible, Argo CD, Linux, Windows. CI/CD & reliability: GitHub Actions, Jenkins, GitLab CI, Woodpecker / LynxCI, GitOps, Prometheus, Grafana. Product engineering: TypeScript, Next.js, React, Go, Java, Spring Boot, Python, Rust, Tauri, C#, C++. Data & security: PostgreSQL, MongoDB, Keycloak / SSO, HashiCorp Vault, WAF policies, Ethical hacking fundamentals." width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/chapter-work-dark.svg">
  <img src="assets/chapter-work-light.svg" alt="03 / Selected Work" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/work-dark.svg">
  <img src="assets/work-light.svg" alt="Selected work, six projects from 2026 — 01 KubeView: Kubernetes, in full view. Desktop IDE & operations platform. Next.js · Tauri 2 · Rust · Go. 02 Inko: Ideas, drawn in ink. Local-first whiteboard with live rooms. Next.js · React 19 · TypeScript · Excalidraw. 03 Nexora: Create once. Synchronize everywhere. Secrets & environment config platform. Spring Boot 4 · Java 25 · PostgreSQL · Go. 04 Orbitask: Team boards that move with you. Realtime kanban, sprints & files. Next.js 16 · Prisma 6 · PostgreSQL · Keycloak. 05 Shachi: The command deck for remote Linux. SSH, files, databases & clusters. Next.js · Tauri · Rust · TypeScript. 06 LynxCI: Ship on your own terms. Self-hosted CI/CD engine. Go · Vue 3 · TypeScript · SQLite." width="100%">
</picture>

<div align="center">
  <br>
  <a href="https://github.com/PorKeat/KubeView"><img src="assets/chips/kubeview.svg" alt="KubeView repository"></a>&nbsp;
  <a href="https://github.com/PorKeat/Inko"><img src="assets/chips/inko.svg" alt="Inko repository"></a>&nbsp;
  <a href="https://github.com/PorKeat/nexora"><img src="assets/chips/nexora.svg" alt="Nexora repository"></a>&nbsp;
  <a href="https://github.com/PorKeat/orbitask"><img src="assets/chips/orbitask.svg" alt="Orbitask repository"></a>&nbsp;
  <a href="https://orbitask.unity-workspace.com"><img src="assets/chips/orbitask-live.svg" alt="Orbitask live app"></a>
  <br>
  <a href="https://github.com/PorKeat/Shachi"><img src="assets/chips/shachi.svg" alt="Shachi repository"></a>&nbsp;
  <a href="https://github.com/PorKeat/LynxCI"><img src="assets/chips/lynxci.svg" alt="LynxCI repository"></a>&nbsp;
  <a href="https://sengporkeat.com/#work"><img src="assets/chips/case-studies.svg" alt="Case studies — sengporkeat.com/#work"></a>
  <br><br>
</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/chapter-signal-dark.svg">
  <img src="assets/chapter-signal-light.svg" alt="04 / Signal" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/signal-dark.svg">
  <img src="assets/signal-light.svg" alt="GitHub snapshot, 2026: 138 public repositories, 5 stars, 9 followers. Language share: Python 33%, TypeScript 17.2%, JavaScript 13%, Jinja 12.6%, HTML 8.7%, Go 5.3%, Java 3.3%, HCL 1.7%, CSS 1.7%, Shell 0.8%, other 4.6%." width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="profile-3d-contrib/profile-signal-dark.svg">
  <img src="profile-3d-contrib/profile-signal-light.svg" alt="3D contribution calendar for PorKeat: contributions across the year, activity radar for commits, repositories, issues, reviews and pull requests, plus the language mix. Refreshed daily by GitHub Actions." width="100%">
</picture>

<div align="center">
  <br>
  <a href="https://www.linkedin.com/in/por-keat-06202134b"><img src="assets/chips/linkedin.svg" alt="LinkedIn — Seng Porkeat"></a>&nbsp;
  <a href="https://t.me/porkeat"><img src="assets/chips/telegram.svg" alt="Telegram — @porkeat"></a>&nbsp;
  <a href="https://www.facebook.com/share/1APiD3X11b/"><img src="assets/chips/facebook.svg" alt="Facebook — Seng Porkeat"></a>&nbsp;
  <a href="https://www.instagram.com/alex_.kgm"><img src="assets/chips/instagram.svg" alt="Instagram — alex_.kgm"></a>
  <br>
  <a href="https://github.com/PorKeat"><img src="assets/chips/github.svg" alt="GitHub — PorKeat"></a>&nbsp;
  <a href="mailto:alexkgm2412@gmail.com"><img src="assets/chips/email.svg" alt="Email — alexkgm2412@gmail.com"></a>&nbsp;
  <a href="https://sengporkeat.com"><img src="assets/chips/portfolio.svg" alt="Portfolio — sengporkeat.com"></a>&nbsp;
  <a href="https://sengporkeat.com/seng-porkeat-cv.pdf"><img src="assets/chips/cv.svg" alt="CV — seng-porkeat-cv.pdf"></a>
  <br><br>
</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/footer-dark.svg">
  <img src="assets/footer-light.svg" alt="Footer: Seng Porkeat — DevOps & Cloud Engineer. sengporkeat.com, github.com/PorKeat, 11.5564° N, 104.9282° E. Open to new opportunities." width="100%">
</picture>
