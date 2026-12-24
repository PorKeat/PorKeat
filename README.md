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
  <img src="assets/hero-light.svg" alt="Seng Porkeat — DevOps & Cloud Engineer — hero poster" width="100%">
</picture>

<div align="center">
  <br>
  <a href="https://sengporkeat.com"><img src="assets/chips/portfolio.svg" alt="Portfolio"></a>&nbsp;
  <a href="mailto:alexkgm2412@gmail.com"><img src="assets/chips/email.svg" alt="Email"></a>&nbsp;
  <a href="https://t.me/porkeat"><img src="assets/chips/telegram.svg" alt="Telegram"></a>&nbsp;
  <a href="https://www.linkedin.com/in/por-keat-06202134b"><img src="assets/chips/linkedin.svg" alt="LinkedIn"></a>
  <br><br>
</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/chapter-profile-dark.svg">
  <img src="assets/chapter-profile-light.svg" alt="01 / Profile" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/bio-dark.svg">
  <img src="assets/bio-light.svg" alt="Profile bio" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/facts-dark.svg">
  <img src="assets/facts-light.svg" alt="Profile facts" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/terminal-dark.svg">
  <img src="assets/terminal-light.svg" alt="Terminal — whoami" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/chapter-stack-dark.svg">
  <img src="assets/chapter-stack-light.svg" alt="02 / Stack" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/stack-dark.svg">
  <img src="assets/stack-light.svg" alt="Tech stack — four groups" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/chapter-work-dark.svg">
  <img src="assets/chapter-work-light.svg" alt="03 / Selected Work" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/work-dark.svg">
  <img src="assets/work-light.svg" alt="Selected work — six projects" width="100%">
</picture>

<div align="center">
  <br>
  <a href="https://github.com/PorKeat/KubeView"><img src="assets/chips/kubeview.svg" alt="KubeView repo"></a>&nbsp;
  <a href="https://github.com/PorKeat/Inko"><img src="assets/chips/inko.svg" alt="Inko repo"></a>&nbsp;
  <a href="https://github.com/PorKeat/nexora"><img src="assets/chips/nexora.svg" alt="Nexora repo"></a>&nbsp;
  <a href="https://github.com/PorKeat/orbitask"><img src="assets/chips/orbitask.svg" alt="Orbitask repo"></a>&nbsp;
  <a href="https://orbitask.unity-workspace.com"><img src="assets/chips/orbitask-live.svg" alt="Orbitask live app"></a>
  <br>
  <a href="https://github.com/PorKeat/Shachi"><img src="assets/chips/shachi.svg" alt="Shachi repo"></a>&nbsp;
  <a href="https://github.com/PorKeat/LynxCI"><img src="assets/chips/lynxci.svg" alt="LynxCI repo"></a>&nbsp;
  <a href="https://sengporkeat.com/#work"><img src="assets/chips/case-studies.svg" alt="Case studies"></a>
  <br><br>
</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/chapter-signal-dark.svg">
  <img src="assets/chapter-signal-light.svg" alt="04 / Signal" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/signal-dark.svg">
  <img src="assets/signal-light.svg" alt="GitHub snapshot — 138 repos, 5 stars, 9 followers" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="profile-3d-contrib/profile-signal-dark.svg">
  <img src="profile-3d-contrib/profile-signal-light.svg" alt="3D contribution graph" width="100%">
</picture>

<div align="center">
  <br>
  <a href="https://www.linkedin.com/in/por-keat-06202134b"><img src="assets/chips/linkedin.svg" alt="LinkedIn"></a>&nbsp;
  <a href="https://t.me/porkeat"><img src="assets/chips/telegram.svg" alt="Telegram"></a>&nbsp;
  <a href="https://www.facebook.com/share/1APiD3X11b/"><img src="assets/chips/facebook.svg" alt="Facebook"></a>&nbsp;
  <a href="https://www.instagram.com/alex_.kgm"><img src="assets/chips/instagram.svg" alt="Instagram"></a>
  <br>
  <a href="https://github.com/PorKeat"><img src="assets/chips/github.svg" alt="GitHub"></a>&nbsp;
  <a href="mailto:alexkgm2412@gmail.com"><img src="assets/chips/email.svg" alt="Email"></a>&nbsp;
  <a href="https://sengporkeat.com"><img src="assets/chips/portfolio.svg" alt="Portfolio"></a>&nbsp;
  <a href="https://sengporkeat.com/seng-porkeat-cv.pdf"><img src="assets/chips/cv.svg" alt="CV"></a>
  <br><br>
</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/footer-dark.svg">
  <img src="assets/footer-light.svg" alt="Seng Porkeat — footer" width="100%">
</picture>
