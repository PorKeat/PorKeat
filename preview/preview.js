/* ==========================================================================
   PorKeat — Profile Preview
   - Fetches GitHub-rendered README HTML from /api/readme and injects it
   - Rewrites relative asset paths to repo-root URLs, swaps <picture> variants
     to follow the effective theme, shows tasteful placeholders for missing art
   - Drives the Auto / Light / Dark control, follows prefers-color-scheme,
     persists the choice, and paints the drafting-canvas background layer
   ========================================================================== */
(() => {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* Tiny helpers                                                        */
  /* ------------------------------------------------------------------ */
  const $ = (sel, scope = document) => scope.querySelector(sel);
  const $$ = (sel, scope = document) => Array.from(scope.querySelectorAll(sel));
  const root = document.documentElement;
  const mqDark = window.matchMedia('(prefers-color-scheme: dark)');
  const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const STORAGE_KEY = 'pk-preview-theme';
  const CHOICES = ['auto', 'light', 'dark'];

  const readmeEl = $('#readme');
  const metaEl = $('#render-meta');
  const refreshBtn = $('#refresh-btn');
  const editNote = $('#edit-note');
  const seg = $('#theme-control');
  const segBtns = seg ? $$('.segmented__btn', seg) : [];
  const metaTheme = $('#meta-theme-color');

  const state = {
    loaded: false,
    loading: false,
    pendingFresh: false,
    pictures: [],
  };

  /* ------------------------------------------------------------------ */
  /* Canvas background — drafting grid + slow orbit + vignette           */
  /* ------------------------------------------------------------------ */
  const CanvasBG = (() => {
    const canvas = $('#bg-canvas');
    const noop = { init() {}, setTheme() {}, setReduced() {}, debug: () => ({ reduced: mqReduce.matches, running: false }) };
    if (!canvas) return noop;
    const ctx = canvas.getContext('2d');
    if (!ctx) return noop;

    const PALETTES = {
      light: { grid: [13, 14, 17], track: [13, 14, 17], vignette: [13, 14, 17], vignetteAlpha: 0.075, dotAlpha: 0.2, crossAlpha: 0.32 },
      dark: { grid: [242, 240, 235], track: [242, 240, 235], vignette: [0, 0, 0], vignetteAlpha: 0.52, dotAlpha: 0.16, crossAlpha: 0.28 },
    };
    const ACCENT = [255, 74, 28];
    const ORBIT_SPEED = 0.1; // rad/s → one revolution ≈ 63 s
    const MIX_DURATION = 0.22; // seconds, matches CSS theme fade
    const STATIC_ANGLE = -0.35; // frozen orbit angle when reduced motion is on

    const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
    const lerp = (a, b, t) => a + (b - a) * t;
    const mix = (a, b, t) => [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)), Math.round(lerp(a[2], b[2], t))];

    let W = 0;
    let H = 0;
    let DPR = 1;
    let layers = { light: null, dark: null };
    let reduced = mqReduce.matches;
    let themeMix = root.dataset.theme === 'dark' ? 1 : 0;
    let targetMix = themeMix;
    let rafId = 0;
    let running = false;
    let lastTs = 0;
    let clock = 0; // accumulated seconds for the orbit

    function measure() {
      const rect = canvas.getBoundingClientRect();
      W = Math.max(1, Math.round(rect.width || window.innerWidth));
      H = Math.max(1, Math.round(rect.height || window.innerHeight));
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      const pw = Math.round(W * DPR);
      const ph = Math.round(H * DPR);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
    }

    function buildStaticLayer(theme) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(W * DPR));
      c.height = Math.max(1, Math.round(H * DPR));
      const g = c.getContext('2d');
      if (!g) return c;
      g.setTransform(DPR, 0, 0, DPR, 0, 0);
      const pal = PALETTES[theme];

      /* drafting dot-grid with registration crosses, calmer toward the content */
      const gap = W < 640 ? 22 : 26;
      const cols = Math.ceil(W / gap) + 1;
      const rows = Math.ceil(H / gap) + 1;
      const offX = (W - (cols - 1) * gap) / 2;
      const offY = (H - (rows - 1) * gap) / 2;
      const cx = W * 0.5;
      const cy = H * 0.44;
      const maxDim = Math.max(W, H);

      g.lineWidth = 0.8;
      for (let j = 0; j < rows; j++) {
        const y = offY + j * gap;
        for (let i = 0; i < cols; i++) {
          const x = offX + i * gap;
          const dist = Math.hypot(x - cx, y - cy) / maxDim;
          const fade = 0.3 + 0.7 * Math.min(1, Math.max(0, (dist - 0.1) / 0.48));
          if (i % 4 === 0 && j % 4 === 0) {
            g.strokeStyle = rgba(pal.grid, pal.crossAlpha * fade);
            g.beginPath();
            g.moveTo(x - 3.5, y);
            g.lineTo(x + 3.5, y);
            g.moveTo(x, y - 3.5);
            g.lineTo(x, y + 3.5);
            g.stroke();
          } else {
            g.fillStyle = rgba(pal.grid, pal.dotAlpha * fade);
            g.beginPath();
            g.arc(x, y, 0.95, 0, Math.PI * 2);
            g.fill();
          }
        }
      }

      /* vignette */
      const rOuter = Math.hypot(W, H) * 0.62;
      const vg = g.createRadialGradient(W * 0.5, H * 0.42, Math.min(W, H) * 0.24, W * 0.5, H * 0.46, rOuter);
      vg.addColorStop(0, rgba(pal.vignette, 0));
      vg.addColorStop(0.6, rgba(pal.vignette, pal.vignetteAlpha * 0.38));
      vg.addColorStop(1, rgba(pal.vignette, pal.vignetteAlpha));
      g.fillStyle = vg;
      g.fillRect(0, 0, W, H);
      return c;
    }

    function rebuildLayers() {
      layers.light = buildStaticLayer('light');
      layers.dark = buildStaticLayer('dark');
    }

    function orbitGeometry() {
      /* On phones there are no gutters, so push the orbit wider than the content
         column: only its arcs and the dot briefly cross the edges of the canvas. */
      if (W < 700) {
        const rx = Math.max(W * 0.56, 190);
        return { cx: W * 0.5, cy: H * 0.33, rx, ry: rx * 0.98, rot: -0.3, accentAlpha: 0.36 };
      }
      const rx = Math.min(W * 0.44, H * 0.52, 620);
      return { cx: W * 0.5, cy: H * 0.35, rx, ry: rx * 0.92, rot: -0.2, accentAlpha: 0.52 };
    }

    function pointOnOrbit(o, angle) {
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);
      return {
        x: o.cx + o.rx * ca * Math.cos(o.rot) - o.ry * sa * Math.sin(o.rot),
        y: o.cy + o.rx * ca * Math.sin(o.rot) + o.ry * sa * Math.cos(o.rot),
      };
    }

    function drawOrbit(mixT) {
      const track = mix(PALETTES.light.track, PALETTES.dark.track, mixT);
      const ink = mix(PALETTES.light.grid, PALETTES.dark.grid, mixT);
      const o = orbitGeometry();

      /* orbit track + inner dashed ring */
      const narrow = W < 700;
      ctx.beginPath();
      ctx.ellipse(o.cx, o.cy, o.rx, o.ry, o.rot, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(track, narrow ? 0.085 : 0.11);
      ctx.lineWidth = 1;
      ctx.setLineDash([]);
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(o.cx, o.cy, o.rx * 0.72, o.ry * 0.72, o.rot, 0, Math.PI * 2);
      ctx.setLineDash([2, 8]);
      ctx.strokeStyle = rgba(track, narrow ? 0.1 : 0.14);
      ctx.stroke();
      ctx.setLineDash([]);

      /* vermilion arc + drifting dot */
      const head = STATIC_ANGLE + (reduced ? 0 : clock * ORBIT_SPEED);
      const span = 1.16;
      ctx.beginPath();
      ctx.ellipse(o.cx, o.cy, o.rx, o.ry, o.rot, head - span, head);
      ctx.strokeStyle = rgba(ACCENT, o.accentAlpha);
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.stroke();

      const p = pointOnOrbit(o, head);
      const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 26);
      halo.addColorStop(0, rgba(ACCENT, narrow ? 0.2 : 0.34));
      halo.addColorStop(0.4, rgba(ACCENT, 0.1));
      halo.addColorStop(1, rgba(ACCENT, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rgba(ACCENT, 0.95);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
      ctx.fill();

      /* companion ink dot on the opposite side */
      const q = pointOnOrbit(o, head + Math.PI * 0.88);
      ctx.fillStyle = rgba(ink, 0.5);
      ctx.beginPath();
      ctx.arc(q.x, q.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    function render() {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (layers.light && layers.dark) {
        if (themeMix < 1) {
          ctx.globalAlpha = 1 - themeMix;
          ctx.drawImage(layers.light, 0, 0, W, H);
        }
        if (themeMix > 0) {
          ctx.globalAlpha = themeMix;
          ctx.drawImage(layers.dark, 0, 0, W, H);
        }
        ctx.globalAlpha = 1;
      }
      drawOrbit(themeMix);
    }

    function frame(ts) {
      rafId = 0;
      if (!running) return;
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0;
      lastTs = ts;
      clock += dt;
      if (themeMix !== targetMix) {
        const step = dt / MIX_DURATION;
        themeMix = themeMix < targetMix ? Math.min(targetMix, themeMix + step) : Math.max(targetMix, themeMix - step);
      }
      render();
      rafId = requestAnimationFrame(frame);
    }

    function start() {
      if (reduced || running || document.hidden) return;
      running = true;
      lastTs = 0;
      rafId = requestAnimationFrame(frame);
    }

    function stop() {
      running = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      lastTs = 0;
    }

    function setTheme(theme) {
      targetMix = theme === 'dark' ? 1 : 0;
      if (reduced) {
        themeMix = targetMix;
        render();
        return;
      }
      if (!running) start();
    }

    function setReduced(value) {
      reduced = !!value;
      if (reduced) {
        stop();
        themeMix = targetMix;
        render();
      } else {
        start();
      }
    }

    function init() {
      measure();
      rebuildLayers();
      reduced = mqReduce.matches;
      themeMix = targetMix = root.dataset.theme === 'dark' ? 1 : 0;
      render();
      if (!reduced) start();

      let resizeRaf = 0;
      const onResize = () => {
        if (resizeRaf) return;
        resizeRaf = requestAnimationFrame(() => {
          resizeRaf = 0;
          measure();
          rebuildLayers();
          if (!running) render();
        });
      };
      window.addEventListener('resize', onResize, { passive: true });
      window.addEventListener('orientationchange', onResize, { passive: true });

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          stop();
        } else if (reduced) {
          render();
        } else {
          start();
        }
      });
    }

    return {
      init,
      setTheme,
      setReduced,
      debug: () => ({ reduced, running, themeMix, targetMix, clock: +clock.toFixed(3), size: [W, H], dpr: DPR }),
    };
  })();

  /* ------------------------------------------------------------------ */
  /* Theme control (Auto / Light / Dark)                                 */
  /* ------------------------------------------------------------------ */
  let choice = CHOICES.includes(root.dataset.themeChoice) ? root.dataset.themeChoice : 'auto';
  let effective = root.dataset.theme === 'dark' ? 'dark' : 'light';

  function onEffectiveThemeChange(theme) {
    CanvasBG.setTheme(theme);
    applyPictures(theme);
  }

  function syncTheme() {
    const next = choice === 'auto' ? (mqDark.matches ? 'dark' : 'light') : choice;
    const changed = next !== effective;
    effective = next;

    root.dataset.theme = effective;
    root.dataset.themeChoice = choice;
    root.style.colorScheme = effective;
    if (metaTheme) metaTheme.setAttribute('content', effective === 'dark' ? '#0d0e11' : '#f2f0eb');

    if (seg) {
      seg.dataset.choice = choice;
      segBtns.forEach((btn) => {
        const on = btn.dataset.value === choice;
        btn.setAttribute('aria-checked', on ? 'true' : 'false');
        btn.tabIndex = on ? 0 : -1;
      });
    }

    if (changed) onEffectiveThemeChange(effective);
  }

  function setChoice(next, { persist = true } = {}) {
    if (!CHOICES.includes(next)) return;
    choice = next;
    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* private mode — ignore */
      }
    }
    syncTheme();
  }

  if (seg) {
    seg.addEventListener('click', (e) => {
      const btn = e.target.closest('.segmented__btn');
      if (btn && btn.dataset.value) setChoice(btn.dataset.value);
    });
    seg.addEventListener('keydown', (e) => {
      const idx = CHOICES.indexOf(choice);
      let nextIdx = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') nextIdx = (idx + 1) % CHOICES.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') nextIdx = (idx + CHOICES.length - 1) % CHOICES.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = CHOICES.length - 1;
      if (nextIdx === null) return;
      e.preventDefault();
      setChoice(CHOICES[nextIdx]);
      const btn = segBtns[nextIdx];
      if (btn) btn.focus();
    });
  }

  const onSystemThemeChange = () => {
    if (choice === 'auto') syncTheme();
  };
  if (mqDark.addEventListener) mqDark.addEventListener('change', onSystemThemeChange);
  else if (mqDark.addListener) mqDark.addListener(onSystemThemeChange);

  const onReduceChange = () => CanvasBG.setReduced(mqReduce.matches);
  if (mqReduce.addEventListener) mqReduce.addEventListener('change', onReduceChange);
  else if (mqReduce.addListener) mqReduce.addListener(onReduceChange);

  /* ------------------------------------------------------------------ */
  /* README: asset URL rewriting                                         */
  /* ------------------------------------------------------------------ */
  const ABSOLUTE_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

  /**
   * Relative README paths (assets/hero-light.png) are relative to the repo root.
   * In this preview the repo root is served at "/", so rewrite them to "/assets/…".
   */
  function toRepoUrl(raw) {
    if (raw == null) return raw;
    const value = String(raw).trim();
    if (!value) return raw;
    if (ABSOLUTE_RE.test(value) || value.startsWith('#') || value.startsWith('/')) return value;
    try {
      const u = new URL(value, 'http://repo.invalid/');
      return u.pathname + u.search + u.hash;
    } catch {
      return '/' + value.replace(/^\.\//, '');
    }
  }

  function rewriteSrcset(value) {
    if (!value) return value;
    const trimmed = value.trim();
    if (/^data:/i.test(trimmed)) return trimmed;
    return trimmed
      .split(',')
      .map((part) => {
        const item = part.trim();
        if (!item) return '';
        const m = item.match(/^(\S+)([\s\S]*)$/);
        if (!m) return item;
        return toRepoUrl(m[1]) + m[2];
      })
      .filter(Boolean)
      .join(', ');
  }

  function rewriteAssetUrls(container) {
    $$('img, source, video, audio, input[type="image"]', container).forEach((el) => {
      if (el.hasAttribute('src')) el.setAttribute('src', toRepoUrl(el.getAttribute('src')));
      if (el.hasAttribute('srcset')) el.setAttribute('srcset', rewriteSrcset(el.getAttribute('srcset')));
      if (el.hasAttribute('poster')) el.setAttribute('poster', toRepoUrl(el.getAttribute('poster')));
    });
  }

  /* ------------------------------------------------------------------ */
  /* README: <picture> theme variants                                    */
  /* ------------------------------------------------------------------ */
  function parseCandidates(value) {
    const raw = (value || '').trim();
    if (!raw) return { src: '', srcset: '', count: 0 };
    const candidates = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const first = candidates[0] ? candidates[0].split(/\s+/)[0] : '';
    return { src: first, srcset: raw, count: candidates.length };
  }

  /**
   * For each <picture>: capture the dark source (prefers-color-scheme: dark) and the
   * light fallback, then strip the <source> elements so JS fully owns which variant
   * the <img> shows. This makes manual Light/Dark overrides work even when the OS
   * prefers the other scheme.
   */
  function setupPictures(container) {
    const entries = [];
    $$('picture', container).forEach((picture) => {
      const img = $('img', picture);
      if (!img) return;

      let darkSource = null;
      let lightSource = null;
      $$('source', picture).forEach((source) => {
        const media = (source.getAttribute('media') || '').toLowerCase();
        if (media.includes('prefers-color-scheme') && media.includes('dark')) {
          if (!darkSource) darkSource = source;
        } else if (media.includes('prefers-color-scheme') && media.includes('light')) {
          if (!lightSource) lightSource = source;
        }
      });
      if (!darkSource) return; // single-image <picture> — nothing to swap

      const dark = parseCandidates(darkSource.getAttribute('srcset') || darkSource.getAttribute('src'));
      if (!dark.src) return;

      let light;
      if (lightSource) {
        light = parseCandidates(lightSource.getAttribute('srcset') || lightSource.getAttribute('src'));
      }
      if (!light || !light.src) {
        const imgSrcset = img.getAttribute('srcset');
        const imgSrc = img.getAttribute('src') || '';
        light = imgSrcset ? parseCandidates(imgSrcset) : parseCandidates(imgSrc);
      }
      if (!light.src) light = { ...dark };

      /* Remove all <source> children: the img now carries the chosen variant. */
      $$('source', picture).forEach((s) => s.remove());

      const entry = {
        img,
        picture,
        light: { theme: 'light', ...light },
        dark: { theme: 'dark', ...dark },
        token: 0,
        fellBack: false,
        activeTheme: null,
        activeUrl: null,
      };
      img._pictureEntry = entry;
      entries.push(entry);
      applyPictureVariant(entry, effective, { silent: true });
    });
    return entries;
  }

  function setImageVariant(entry, payload, token, { cacheBust = false } = {}) {
    const img = entry.img;
    clearFallback(img);
    img.hidden = false;
    img._loadToken = token;
    img.dataset.variant = payload.theme;
    img.classList.add('is-fading');
    let url = payload.src;
    if (cacheBust) url += (url.includes('?') ? '&' : '?') + '_retry=' + Date.now();
    img.src = url;
    if (payload.srcset && payload.count > 1) img.setAttribute('srcset', payload.srcset);
    else img.removeAttribute('srcset');
    entry.activeTheme = payload.theme;
    entry.activeUrl = payload.src;
  }

  function applyPictureVariant(entry, theme, { cacheBust = false, silent = false } = {}) {
    const token = ++entry.token;
    entry.fellBack = false;
    const target = theme === 'dark' ? entry.dark : entry.light;
    if (!silent) clearFallback(entry.img);
    setImageVariant(entry, target, token, { cacheBust });
  }

  function applyPictures(theme) {
    state.pictures.forEach((entry) => applyPictureVariant(entry, theme));
  }

  function probeImage(url) {
    return new Promise((resolve) => {
      const probe = new Image();
      probe.onload = () => resolve(true);
      probe.onerror = () => resolve(false);
      probe.src = url;
    });
  }

  /* ------------------------------------------------------------------ */
  /* README: missing asset placeholders                                  */
  /* ------------------------------------------------------------------ */
  const ASPECT_RULES = [
    [/footer/i, '1600 / 140'],
    [/hero/i, '1600 / 560'],
    [/terminal/i, '1600 / 520'],
    [/work|projects/i, '1600 / 800'],
    [/signal/i, '1600 / 400'],
    [/stats|graph|activity/i, '2 / 1'],
  ];

  function aspectFor(name) {
    for (const [re, aspect] of ASPECT_RULES) if (re.test(name)) return aspect;
    return '16 / 7';
  }

  function describeAsset(img, url) {
    const canonical = img.getAttribute('data-canonical-src');
    const raw = canonical || url || img.getAttribute('src') || '';
    if (raw.startsWith('/')) {
      const clean = raw.split(/[?#]/)[0].replace(/^\//, '');
      return { name: clean || 'asset', local: true, detail: raw };
    }
    let host = '';
    try {
      host = new URL(raw, location.origin).hostname.replace(/^www\./, '');
    } catch {
      host = '';
    }
    if (raw.startsWith(location.origin)) {
      // our own server path that somehow arrived absolute
      const p = raw.slice(location.origin.length).split(/[?#]/)[0].replace(/^\//, '');
      return { name: p || 'asset', local: true, detail: raw };
    }
    return { name: host || 'remote image', local: false, detail: raw };
  }

  function classifyImage(img) {
    const widthAttr = (img.getAttribute('width') || '').trim();
    const pct = widthAttr.endsWith('%');
    const numeric = /^\d+$/.test(widthAttr) ? parseInt(widthAttr, 10) : null;
    const picture = img.closest('picture');
    const inTextBlock = !!img.closest('p, li, td, th, h1, h2, h3, h4, h5, h6');
    const centered = !inTextBlock && !!img.closest('div[align="center"], p[align="center"]');
    if (picture || pct || (numeric && numeric >= 300) || centered) {
      return { block: true, width: numeric && !pct ? numeric : null };
    }
    return { block: false, width: null };
  }

  function fallbackHost(img) {
    const anchor = img.closest('a');
    if (anchor && readmeEl.contains(anchor)) return anchor;
    const themed = img.closest('themed-picture');
    if (themed && readmeEl.contains(themed)) return themed;
    const picture = img.closest('picture');
    if (picture && readmeEl.contains(picture)) return picture;
    return img;
  }

  function clearFallback(img) {
    if (img._fallbackEl) {
      img._fallbackEl.remove();
      img._fallbackEl = null;
    }
  }

  function showImageFallback(img, failedUrl) {
    img.classList.remove('is-fading');
    img.hidden = true;
    clearFallback(img);

    const info = describeAsset(img, failedUrl);
    const kind = classifyImage(img);
    const host = fallbackHost(img);

    const fb = document.createElement('button');
    fb.type = 'button';
    fb.className = 'asset-fallback' + (kind.block ? ' asset-fallback--block' : '');
    fb.title = `${info.local ? 'Asset missing' : 'Image unavailable'}: ${info.detail || info.name}\nClick to retry`;

    if (kind.block) {
      if (kind.width) fb.style.maxWidth = kind.width + 'px';
      fb.style.aspectRatio = info.local ? aspectFor(info.name) : '2 / 1';
      fb.setAttribute('aria-label', `Image unavailable: ${info.name}. Click to retry loading.`);

      const head = document.createElement('span');
      head.className = 'asset-fallback__head';
      const dot = document.createElement('span');
      dot.className = 'asset-fallback__dot';
      dot.setAttribute('aria-hidden', 'true');
      const name = document.createElement('span');
      name.className = 'asset-fallback__name';
      name.textContent = info.name;
      head.append(dot, name);

      const note = document.createElement('span');
      note.className = 'asset-fallback__note';
      note.textContent = info.local
        ? 'asset pending — not generated yet · click to retry'
        : 'remote image unavailable · click to retry';

      fb.append(head, note);
    } else {
      const alt = (img.getAttribute('alt') || '').trim();
      const label = info.local ? info.name : alt ? `${alt} · ${info.name}` : info.name;
      fb.setAttribute('aria-label', `Image unavailable: ${label}. Click to retry loading.`);
      const dot = document.createElement('span');
      dot.className = 'asset-fallback__dot';
      dot.setAttribute('aria-hidden', 'true');
      const name = document.createElement('span');
      name.className = 'asset-fallback__name';
      name.textContent = label;
      fb.append(dot, name);
    }

    fb.addEventListener('click', (e) => {
      e.preventDefault();
      retryImage(img);
    });

    host.insertAdjacentElement('afterend', fb);
    img._fallbackEl = fb;
  }

  function retryImage(img) {
    const entry = img._pictureEntry;
    if (entry) {
      applyPictureVariant(entry, effective, { cacheBust: true });
      return;
    }
    clearFallback(img);
    img.hidden = false;
    img.classList.add('is-fading');
    const src = img.getAttribute('src') || '';
    if (!src) return;
    const busted = src + (src.includes('?') ? '&' : '?') + '_retry=' + Date.now();
    img.setAttribute('src', busted);
  }

  function handleImageError(img) {
    img.classList.remove('is-fading');
    const entry = img._pictureEntry;
    if (entry) {
      const token = img._loadToken;
      if (token !== entry.token) return; // stale error from an earlier variant
      const requested = img.dataset.variant === 'dark' ? 'dark' : 'light';
      const primary = requested === 'dark' ? entry.dark : entry.light;
      const alternate = requested === 'dark' ? entry.light : entry.dark;

      if (!entry.fellBack && alternate.src && alternate.src !== primary.src) {
        /* If the active theme's variant is missing, fall back to the other variant
           when it exists (assets are generated in parallel) before giving up. */
        probeImage(alternate.src).then((ok) => {
          if (token !== entry.token) return;
          if (ok) {
            entry.fellBack = true;
            setImageVariant(entry, alternate, token);
          } else {
            showImageFallback(img, primary.src);
          }
        });
      } else {
        showImageFallback(img, primary.src);
      }
      return;
    }
    const url = img.currentSrc || img.getAttribute('src') || '';
    showImageFallback(img, url);
  }

  if (readmeEl) {
    /* Capture-phase listeners: load/error don't bubble, and images added later work too. */
    readmeEl.addEventListener(
      'load',
      (e) => {
        const img = e.target;
        if (!(img instanceof HTMLImageElement)) return;
        img.classList.remove('is-fading');
      },
      true
    );
    readmeEl.addEventListener(
      'error',
      (e) => {
        const img = e.target;
        if (!(img instanceof HTMLImageElement)) return;
        if (!readmeEl.contains(img)) return;
        handleImageError(img);
      },
      true
    );
  }

  /* ------------------------------------------------------------------ */
  /* README: fetch + render states                                       */
  /* ------------------------------------------------------------------ */
  const SKELETON_HTML = `
    <div class="skeleton" aria-hidden="true">
      <div class="skeleton__el skeleton__hero"></div>
      <div class="skeleton__el skeleton__line" style="width:46%"></div>
      <div class="skeleton__el skeleton__line" style="width:78%"></div>
      <div class="skeleton__el skeleton__line" style="width:64%"></div>
      <div class="skeleton__chips">
        ${'<span class="skeleton__el skeleton__chip"></span>'.repeat(9)}
      </div>
      <div class="skeleton__el skeleton__title"></div>
      <div class="skeleton__el skeleton__line" style="width:97%"></div>
      <div class="skeleton__el skeleton__line" style="width:90%"></div>
      <div class="skeleton__el skeleton__line" style="width:56%"></div>
    </div>
    <p class="skeleton__caption"><span class="edit-note__dot" aria-hidden="true"></span>Rendering README.md via GitHub GFM…</p>
  `;

  function renderSkeleton() {
    state.pictures = [];
    readmeEl.innerHTML = SKELETON_HTML;
    readmeEl.setAttribute('aria-busy', 'true');
  }

  function appendHintWithCode(el, text) {
    /* Renders `inline code` spans inside a hint sentence without using innerHTML. */
    String(text)
      .split(/(`[^`]+`)/g)
      .forEach((part) => {
        if (!part) return;
        if (part.length > 1 && part.startsWith('`') && part.endsWith('`')) {
          const code = document.createElement('code');
          code.textContent = part.slice(1, -1);
          el.appendChild(code);
        } else {
          el.appendChild(document.createTextNode(part));
        }
      });
  }

  function renderError(err) {
    state.pictures = [];
    const message = (err && err.message) || 'Unknown error';
    const hint = (err && err.hint) || 'Check the preview server terminal for details, then hit Retry.';

    const wrap = document.createElement('div');
    wrap.className = 'readme-error';
    wrap.setAttribute('role', 'alert');

    const tag = document.createElement('p');
    tag.className = 'readme-error__tag';
    const sq = document.createElement('span');
    sq.className = 'eyebrow__sq';
    sq.setAttribute('aria-hidden', 'true');
    tag.append(sq, document.createTextNode('Render failed'));

    const title = document.createElement('p');
    title.className = 'readme-error__title';
    title.textContent = 'Could not render README.md through GitHub.';

    const lede = document.createElement('p');
    lede.className = 'readme-error__lede';
    lede.textContent =
      'This preview asks GitHub’s markdown API for the rendered README, so the page matches github.com. That request did not succeed.';

    const detail = document.createElement('pre');
    detail.className = 'readme-error__detail';
    detail.textContent = message;

    const hintEl = document.createElement('p');
    hintEl.className = 'readme-error__hint';
    appendHintWithCode(hintEl, hint);

    const actions = document.createElement('div');
    actions.className = 'readme-error__actions';

    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn';
    retry.textContent = 'Retry render';
    retry.addEventListener('click', () => loadReadme({ fresh: true, reason: 'retry' }));

    const gh = document.createElement('a');
    gh.className = 'btn btn--ghost';
    gh.href = 'https://github.com/PorKeat/PorKeat';
    gh.target = '_blank';
    gh.rel = 'noopener';
    gh.textContent = 'Open on GitHub ↗';

    actions.append(retry, gh);
    wrap.append(tag, title, lede, detail, hintEl, actions);

    readmeEl.replaceChildren(wrap);
    readmeEl.setAttribute('aria-busy', 'false');
  }

  function updateMeta(data) {
    if (!data) return;
    const when = new Date(data.renderedAt);
    const timeStr = isNaN(when.getTime())
      ? ''
      : when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    if (metaEl) {
      const status = data.cached ? 'cached render' : `rendered via GitHub · ${data.durationMs} ms`;
      metaEl.textContent = timeStr ? `${status} · ${timeStr}` : status;
    }
    if (editNote) {
      const bits = [];
      if (data.source && data.source.mtime) {
        const m = new Date(data.source.mtime);
        if (!isNaN(m.getTime())) bits.push(`modified ${m.toLocaleString()}`);
      }
      if (!isNaN(when.getTime())) bits.push(`rendered ${when.toLocaleString()}`);
      editNote.title = `README.md${bits.length ? ' — ' + bits.join(' · ') : ''} (GitHub markdown API, context ${data.context || 'PorKeat/PorKeat'})`;
    }
  }

  function renderReadme(data) {
    const html = typeof data.html === 'string' ? data.html : '';
    if (!html.trim()) {
      state.pictures = [];
      const empty = document.createElement('div');
      empty.className = 'readme-error';
      const tag = document.createElement('p');
      tag.className = 'readme-error__tag';
      tag.textContent = 'Empty document';
      const title = document.createElement('p');
      title.className = 'readme-error__title';
      title.textContent = 'README.md is empty.';
      empty.append(tag, title);
      readmeEl.replaceChildren(empty);
      return;
    }

    /* Parse in an inert document so relative asset URLs never trigger 404s
       against /preview/ before they are rewritten to repo-root paths. */
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const body = doc.body;
    const nodes = Array.from(body.childNodes);

    rewriteAssetUrls(body);
    const entries = setupPictures(body); // removes <source> nodes, applies current theme silently

    const fragment = document.createDocumentFragment();
    nodes.forEach((node) => fragment.appendChild(document.adoptNode(node)));

    readmeEl.replaceChildren(fragment);
    state.pictures = entries;
    readmeEl.setAttribute('aria-busy', 'false');
  }

  async function loadReadme({ fresh = false, reason = 'initial' } = {}) {
    if (state.loading) {
      state.pendingFresh = state.pendingFresh || fresh;
      return;
    }
    state.loading = true;

    const showSkeleton = !state.loaded || reason === 'initial';
    if (showSkeleton) renderSkeleton();
    if (metaEl) metaEl.textContent = 'rendering via GitHub…';
    if (refreshBtn) {
      refreshBtn.classList.add('is-busy');
      refreshBtn.disabled = true;
    }

    try {
      const res = await fetch('/api/readme' + (fresh ? '?fresh=1' : ''), {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      let data = null;
      try {
        data = await res.json();
      } catch {
        /* non-JSON response */
      }
      if (!res.ok || !data || !data.ok) {
        const err = new Error((data && data.error) || `Preview server responded ${res.status} ${res.statusText}`.trim());
        err.hint = data && data.hint;
        throw err;
      }
      renderReadme(data);
      state.loaded = true;
      updateMeta(data);
    } catch (err) {
      if (!err.hint) {
        err.hint = /fetch|network|load failed/i.test(err.message || '')
          ? 'Is the preview server still running? Start it with `node preview/serve.mjs`, then hit Retry.'
          : 'Check the preview server terminal for details, then hit Retry.';
      }
      renderError(err);
      state.loaded = false;
      if (metaEl) metaEl.textContent = 'render failed';
    } finally {
      state.loading = false;
      if (refreshBtn) {
        refreshBtn.classList.remove('is-busy');
        refreshBtn.disabled = false;
      }
      if (state.pendingFresh) {
        state.pendingFresh = false;
        loadReadme({ fresh: true, reason: 'queued' });
      }
    }
  }

  if (refreshBtn) {
    refreshBtn.addEventListener('click', () => loadReadme({ fresh: true, reason: 'refresh' }));
  }

  /* ------------------------------------------------------------------ */
  /* Small chrome: Follow (cosmetic) + Phnom Penh clock                  */
  /* ------------------------------------------------------------------ */
  const followBtn = $('#follow-btn');
  if (followBtn) {
    followBtn.addEventListener('click', () => {
      const on = followBtn.getAttribute('aria-pressed') === 'true';
      followBtn.setAttribute('aria-pressed', on ? 'false' : 'true');
      const label = $('.follow-btn__label', followBtn);
      if (label) label.textContent = on ? 'Follow' : 'Following';
    });
  }

  const clockEl = $('#clock');
  if (clockEl) {
    let fmt;
    try {
      fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Phnom_Penh',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
    } catch {
      fmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    }
    const tick = () => {
      const now = new Date();
      clockEl.textContent = fmt.format(now);
      clockEl.setAttribute('datetime', now.toISOString());
    };
    tick();
    setInterval(tick, 1000);
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                                */
  /* ------------------------------------------------------------------ */
  CanvasBG.init();
  syncTheme();
  if (readmeEl) {
    let bootFresh = false;
    try {
      bootFresh = new URLSearchParams(location.search).get('fresh') === '1';
    } catch {
      /* ignore */
    }
    loadReadme({ fresh: bootFresh, reason: 'initial' });
  }

  /* Debug hook for automated checks (harmless in normal use). */
  window.__previewDebug = {
    get choice() {
      return choice;
    },
    get theme() {
      return effective;
    },
    get state() {
      return state;
    },
    get bg() {
      return CanvasBG.debug();
    },
    get pictures() {
      return state.pictures.map((p) => ({
        light: p.light.src,
        dark: p.dark.src,
        activeTheme: p.activeTheme,
        activeUrl: p.activeUrl,
        src: p.img.getAttribute('src'),
        currentSrc: p.img.currentSrc,
        alt: p.img.getAttribute('alt'),
        width: p.img.getAttribute('width'),
        hidden: p.img.hidden,
        fellBack: p.fellBack,
        naturalWidth: p.img.naturalWidth,
        visible: !p.img.hidden && p.img.getBoundingClientRect().width > 1,
        fallbackName: p.img._fallbackEl ? $('.asset-fallback__name', p.img._fallbackEl)?.textContent : null,
      }));
    },
    refresh: () => loadReadme({ fresh: true, reason: 'debug' }),
  };
})();
