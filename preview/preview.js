/* ==========================================================================
   PorKeat — Profile Preview
   - Fetches GitHub-rendered README HTML from /api/readme and injects it
   - Rewrites relative asset paths to repo-root URLs, swaps <picture> variants
     to follow the effective theme, shows tasteful placeholders for missing art
   - Drives the Auto / Light / Dark control, follows prefers-color-scheme,
     persists the choice, and paints the Ember Field ambient canvas layer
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
  /* Ember Field — layered ambient canvas behind the page                */
  /*   Pre-rendered static layers (per theme): fine drafting grid,       */
  /*   speckle grain, vignette. Live layers: drifting ember bloom         */
  /*   sprites, rotating orbital rings/arcs, twinkling particles, a slow  */
  /*   diagonal light sweep, and a pointer-reactive ember glow (fine      */
  /*   pointers only). DPR is capped at 1.75, offscreen layers are cached,*/
  /*   rAF stops when the tab is hidden, and prefers-reduced-motion draws */
  /*   one composed static frame with no loop.                            */
  /* ------------------------------------------------------------------ */
  const EmberField = (() => {
    const canvas = $('#bg-canvas');
    const noop = {
      init() {},
      setTheme() {},
      setReduced() {},
      debug: () => ({ reduced: mqReduce.matches, running: false, frames: 0, themeMix: 0, targetMix: 0, clock: 0, size: [0, 0], dpr: 1, particles: 0, pointer: false, pointerPresence: 0 }),
      sample: () => 0,
    };
    if (!canvas) return noop;
    const ctx = canvas.getContext('2d');
    if (!ctx) return noop;

    const TAU = Math.PI * 2;
    const ACCENT = [255, 74, 28];
    const DPR_CAP = 1.75;
    const MIX_DURATION = 0.24; // seconds — matches the CSS theme cross-fade
    const REDUCED_TIME = 18; // frozen composition used for reduced motion
    const PARTICLE_COUNT = 58;

    /* Theme-aware palette. Light = warm ember washes on GitHub white (#ffffff);
       dark = additive ember aurora on GitHub ink (#0d1117). */
    const PALETTES = {
      light: {
        grid: [13, 14, 17],
        cross: [13, 14, 17],
        grain: [13, 14, 17],
        vignette: [13, 14, 17],
        vignetteAlpha: 0.075,
        lineAlpha: 0.06,
        crossAlpha: 0.3,
        grainAlpha: 0.05,
        track: [13, 14, 17],
        dust: [13, 14, 17],
        accent: ACCENT,
        sweep: [[255, 150, 96], [255, 214, 178]],
        sweepAlpha: 0.16,
        bloomComposite: 'source-over',
        blooms: [
          { color: [255, 98, 48], alpha: 0.19, x: 0.84, y: 0.2, dx: 0.05, dy: 0.05, r: 0.56, sx: 0.05, sy: 0.041, ph: 0.0 },
          { color: [240, 138, 66], alpha: 0.2, x: 0.1, y: 0.62, dx: 0.05, dy: 0.05, r: 0.5, sx: 0.043, sy: 0.057, ph: 1.7 },
          { color: [255, 150, 96], alpha: 0.15, x: 0.36, y: 0.08, dx: 0.05, dy: 0.04, r: 0.46, sx: 0.037, sy: 0.052, ph: 3.1 },
          { color: [201, 50, 11], alpha: 0.08, x: 0.78, y: 0.84, dx: 0.05, dy: 0.04, r: 0.52, sx: 0.048, sy: 0.039, ph: 4.4 },
          { color: [255, 190, 132], alpha: 0.17, x: 0.52, y: 0.46, dx: 0.04, dy: 0.04, r: 0.6, sx: 0.033, sy: 0.047, ph: 2.2 },
        ],
      },
      dark: {
        grid: [240, 246, 252],
        cross: [240, 246, 252],
        grain: [240, 246, 252],
        vignette: [0, 0, 0],
        vignetteAlpha: 0.6,
        lineAlpha: 0.06,
        crossAlpha: 0.26,
        grainAlpha: 0.055,
        track: [242, 240, 235],
        dust: [242, 240, 235],
        accent: ACCENT,
        sweep: [[255, 124, 60], [255, 212, 172]],
        sweepAlpha: 0.14,
        bloomComposite: 'lighter',
        blooms: [
          { color: [255, 74, 28], alpha: 0.3, x: 0.84, y: 0.2, dx: 0.05, dy: 0.05, r: 0.58, sx: 0.05, sy: 0.041, ph: 0.0 },
          { color: [255, 112, 42], alpha: 0.22, x: 0.1, y: 0.62, dx: 0.05, dy: 0.05, r: 0.52, sx: 0.043, sy: 0.057, ph: 1.7 },
          { color: [255, 96, 36], alpha: 0.2, x: 0.36, y: 0.06, dx: 0.05, dy: 0.04, r: 0.48, sx: 0.037, sy: 0.052, ph: 3.1 },
          { color: [201, 50, 11], alpha: 0.24, x: 0.76, y: 0.84, dx: 0.05, dy: 0.04, r: 0.54, sx: 0.048, sy: 0.039, ph: 4.4 },
          { color: [255, 150, 66], alpha: 0.13, x: 0.5, y: 0.46, dx: 0.04, dy: 0.04, r: 0.5, sx: 0.033, sy: 0.047, ph: 2.2 },
        ],
      },
    };

    const lerp = (a, b, t) => a + (b - a) * t;
    const mix = (a, b, t) => [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)), Math.round(lerp(a[2], b[2], t))];
    const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

    function mulberry32(seed) {
      let s = seed >>> 0;
      return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), s | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    let W = 0;
    let H = 0;
    let DPR = 1;
    let layers = { light: null, dark: null };
    let sprites = { light: [], dark: [] };
    let pointerSprites = { light: null, dark: null };
    let particles = [];
    let reduced = mqReduce.matches;
    let themeMix = root.dataset.theme === 'dark' ? 1 : 0;
    let targetMix = themeMix;
    let running = false;
    let rafId = 0;
    let lastTs = 0;
    let clock = 0;
    let frames = 0;

    const pointer = { enabled: false, x: 0, y: 0, tx: 0, ty: 0, presence: 0, targetPresence: 0, lastMove: 0 };

    /* ---------- Offscreen caches ---------- */

    function makeBloomSprite(color, seed) {
      const S = 192;
      const c = document.createElement('canvas');
      c.width = c.height = S;
      const g = c.getContext('2d');
      if (!g) return c;
      const half = S / 2;
      const grad = g.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0, rgba(color, 1));
      grad.addColorStop(0.26, rgba(color, 0.6));
      grad.addColorStop(0.56, rgba(color, 0.2));
      grad.addColorStop(0.82, rgba(color, 0.04));
      grad.addColorStop(1, rgba(color, 0));
      g.fillStyle = grad;
      g.fillRect(0, 0, S, S);
      /* tiny alpha dither hides 8-bit banding when the sprite is scaled up */
      try {
        const img = g.getImageData(0, 0, S, S);
        const d = img.data;
        const rnd = mulberry32(seed);
        for (let i = 3; i < d.length; i += 4) {
          if (d[i] === 0) continue;
          d[i] = Math.max(0, Math.min(255, d[i] + Math.round((rnd() - 0.5) * 5)));
        }
        g.putImageData(img, 0, 0);
      } catch {
        /* getImageData can fail on exotic canvases; the plain gradient is fine */
      }
      return c;
    }

    function buildSprites() {
      ['light', 'dark'].forEach((theme) => {
        const pal = PALETTES[theme];
        sprites[theme] = pal.blooms.map((b, i) => makeBloomSprite(b.color, (0x9e3779b1 ^ Math.imul(i + 1, 7919) ^ (theme === 'dark' ? 0x55aa : 0x1234)) >>> 0));
        pointerSprites[theme] = makeBloomSprite(pal.accent, theme === 'dark' ? 0xabc123 : 0xdef456);
      });
    }

    function buildParticles() {
      const rnd = mulberry32(0x5eedc0de);
      particles = Array.from({ length: PARTICLE_COUNT }, () => {
        const accent = rnd() < 0.38;
        return {
          u: rnd(),
          v: rnd(),
          du: (rnd() - 0.5) * 0.011,
          dv: -(0.0035 + rnd() * 0.011),
          r: accent ? 1.05 + rnd() * 1.5 : 0.65 + rnd() * 1.15,
          base: accent ? 0.5 + rnd() * 0.42 : 0.26 + rnd() * 0.3,
          tw: 0.32 + rnd() * 1.25,
          ph: rnd() * TAU,
          accent,
        };
      });
    }

    function measure() {
      const rect = canvas.getBoundingClientRect();
      W = Math.max(1, Math.round(rect.width || window.innerWidth));
      H = Math.max(1, Math.round(rect.height || window.innerHeight));
      DPR = Math.min(window.devicePixelRatio || 1, DPR_CAP);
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

      const gap = W < 640 ? 22 : 28;
      const cols = Math.ceil(W / gap) + 1;
      const rows = Math.ceil(H / gap) + 1;
      const offX = (W - (cols - 1) * gap) / 2;
      const offY = (H - (rows - 1) * gap) / 2;

      /* fine drafting grid */
      g.lineWidth = 0.75;
      g.strokeStyle = rgba(pal.grid, pal.lineAlpha);
      g.beginPath();
      for (let i = 0; i < cols; i++) {
        const x = Math.round(offX + i * gap) + 0.5;
        g.moveTo(x, 0);
        g.lineTo(x, H);
      }
      for (let j = 0; j < rows; j++) {
        const y = Math.round(offY + j * gap) + 0.5;
        g.moveTo(0, y);
        g.lineTo(W, y);
      }
      g.stroke();

      /* major rules every 4 cells */
      g.strokeStyle = rgba(pal.grid, pal.lineAlpha * 1.85);
      g.beginPath();
      for (let i = 0; i < cols; i += 4) {
        const x = Math.round(offX + i * gap) + 0.5;
        g.moveTo(x, 0);
        g.lineTo(x, H);
      }
      for (let j = 0; j < rows; j += 4) {
        const y = Math.round(offY + j * gap) + 0.5;
        g.moveTo(0, y);
        g.lineTo(W, y);
      }
      g.stroke();

      /* registration crosses on major intersections */
      g.strokeStyle = rgba(pal.cross, pal.crossAlpha);
      g.lineWidth = 0.9;
      g.beginPath();
      for (let i = 0; i < cols; i += 4) {
        const x = offX + i * gap;
        for (let j = 0; j < rows; j += 4) {
          const y = offY + j * gap;
          g.moveTo(x - 4, y);
          g.lineTo(x + 4, y);
          g.moveTo(x, y - 4);
          g.lineTo(x, y + 4);
        }
      }
      g.stroke();

      /* speckle grain */
      const rnd = mulberry32(theme === 'dark' ? 0x1a2b3c4d : 0x4d5e6f70);
      const specks = Math.round((W * H) / 5200);
      g.fillStyle = rgba(pal.grain, pal.grainAlpha);
      for (let k = 0; k < specks; k++) {
        const x = rnd() * W;
        const y = rnd() * H;
        const s = rnd() < 0.82 ? 1 : 1.6;
        g.globalAlpha = 0.35 + rnd() * 0.65;
        g.fillRect(x, y, s, s);
      }
      g.globalAlpha = 1;

      /* radial mask: calmer toward the content column, stronger toward the gutters */
      g.globalCompositeOperation = 'destination-in';
      const maxDim = Math.max(W, H);
      const mask = g.createRadialGradient(W * 0.5, H * 0.42, Math.min(W, H) * 0.12, W * 0.5, H * 0.42, maxDim * 0.72);
      mask.addColorStop(0, 'rgba(0,0,0,0.36)');
      mask.addColorStop(0.55, 'rgba(0,0,0,0.8)');
      mask.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = mask;
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over';

      /* vignette */
      const vg = g.createRadialGradient(W * 0.5, H * 0.44, Math.min(W, H) * 0.26, W * 0.5, H * 0.48, Math.hypot(W, H) * 0.62);
      vg.addColorStop(0, rgba(pal.vignette, 0));
      vg.addColorStop(0.62, rgba(pal.vignette, pal.vignetteAlpha * 0.38));
      vg.addColorStop(1, rgba(pal.vignette, pal.vignetteAlpha));
      g.fillStyle = vg;
      g.fillRect(0, 0, W, H);
      return c;
    }

    function rebuildLayers() {
      layers.light = buildStaticLayer('light');
      layers.dark = buildStaticLayer('dark');
    }

    /* ---------- Live layers ---------- */

    function drawBlooms(t, mixT) {
      const maxDim = Math.max(W, H);
      ['light', 'dark'].forEach((theme) => {
        const weight = theme === 'light' ? 1 - mixT : mixT;
        if (weight <= 0.004) return;
        const pal = PALETTES[theme];
        const set = sprites[theme];
        if (!set || !set.length) return;
        ctx.globalCompositeOperation = pal.bloomComposite;
        for (let i = 0; i < pal.blooms.length; i++) {
          const b = pal.blooms[i];
          const sprite = set[i];
          if (!sprite) continue;
          const a = b.alpha * weight;
          if (a <= 0.003) continue;
          const x = (b.x + Math.sin(t * b.sx + b.ph) * b.dx) * W;
          const y = (b.y + Math.cos(t * b.sy + b.ph * 1.37) * b.dy) * H;
          const r = b.r * maxDim * (1 + 0.06 * Math.sin(t * b.sx * 0.7 + b.ph));
          ctx.globalAlpha = Math.min(1, a);
          ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
        }
      });
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    function ellipsePoint(o, ang) {
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const cr = Math.cos(o.rot);
      const sr = Math.sin(o.rot);
      return {
        x: o.cx + o.rx * ca * cr - o.ry * sa * sr,
        y: o.cy + o.rx * ca * sr + o.ry * sa * cr,
      };
    }

    function strokeArc(o, start, end, color, alpha, width, dash) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(o.cx, o.cy, o.rx, o.ry, o.rot, start, end);
      ctx.strokeStyle = rgba(color, alpha);
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      if (dash) ctx.setLineDash(dash);
      ctx.stroke();
      ctx.restore();
    }

    function dotWithHalo(p, radius, color, haloAlpha) {
      const hr = radius * 7.5;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, hr);
      g.addColorStop(0, rgba(color, haloAlpha));
      g.addColorStop(0.45, rgba(color, haloAlpha * 0.32));
      g.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, hr, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rgba(color, 0.96);
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, TAU);
      ctx.fill();
    }

    function drawRings(t, mixT) {
      const narrow = W < 700;
      const track = mix(PALETTES.light.track, PALETTES.dark.track, mixT);
      const accent = mix(PALETTES.light.accent, PALETTES.dark.accent, mixT);
      const focusX = W * 0.5;
      const focusY = narrow ? H * 0.3 : H * 0.34;
      const R = narrow ? Math.max(W * 0.6, 200) : Math.min(W * 0.42, H * 0.52, 600);

      ctx.save();

      /* Ring A — primary ember orbit with trailing arc + glowing dot */
      const A = { cx: focusX, cy: focusY, rx: R, ry: R * (narrow ? 0.98 : 0.9), rot: narrow ? -0.3 : -0.2 };
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(A.cx, A.cy, A.rx, A.ry, A.rot, 0, TAU);
      ctx.strokeStyle = rgba(track, narrow ? 0.1 : 0.12);
      ctx.stroke();
      const headA = (narrow ? 0.15 : -0.35) + t * 0.1;
      strokeArc(A, headA - 1.2, headA, accent, narrow ? 0.4 : 0.56, 1.6);
      dotWithHalo(ellipsePoint(A, headA), 3.2, accent, narrow ? 0.26 : 0.4);
      const compA = ellipsePoint(A, headA + Math.PI * 0.86);
      ctx.fillStyle = rgba(track, 0.5);
      ctx.beginPath();
      ctx.arc(compA.x, compA.y, 2.2, 0, TAU);
      ctx.fill();

      /* Ring B — dashed inner orbit drifting the other way */
      const B = { cx: focusX, cy: focusY, rx: R * 0.7, ry: R * (narrow ? 0.98 : 0.9) * 0.7, rot: A.rot };
      ctx.beginPath();
      ctx.ellipse(B.cx, B.cy, B.rx, B.ry, B.rot, 0, TAU);
      ctx.setLineDash([2, 9]);
      ctx.lineDashOffset = -t * 5;
      ctx.strokeStyle = rgba(track, 0.17);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
      const headB = 2.3 - t * 0.06;
      strokeArc(B, headB - 0.55, headB, accent, 0.36, 2, [1.5, 6]);
      const dotB = ellipsePoint(B, headB);
      ctx.fillStyle = rgba(accent, 0.86);
      ctx.beginPath();
      ctx.arc(dotB.x, dotB.y, 2.1, 0, TAU);
      ctx.fill();

      /* Ring C — wide tilted horizon ellipse with a slow tick arc */
      const C = { cx: focusX, cy: focusY + (narrow ? 10 : 6), rx: R * (narrow ? 1.35 : 1.42), ry: R * (narrow ? 0.55 : 0.46), rot: narrow ? -0.26 : -0.3 };
      ctx.beginPath();
      ctx.ellipse(C.cx, C.cy, C.rx, C.ry, C.rot, 0, TAU);
      ctx.strokeStyle = rgba(track, 0.085);
      ctx.lineWidth = 1;
      ctx.stroke();
      const headC = 1.05 + t * 0.036;
      strokeArc(C, headC - 0.8, headC, accent, 0.3, 1.25);
      dotWithHalo(ellipsePoint(C, headC), 2.2, accent, 0.2);

      ctx.restore();
    }

    function drawParticles(t, mixT) {
      const dust = mix(PALETTES.light.dust, PALETTES.dark.dust, mixT);
      const accent = mix(PALETTES.light.accent, PALETTES.dark.accent, mixT);
      const dustFade = mixT > 0.5 ? 0.72 : 0.55;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        let u = (p.u + t * p.du) % 1;
        if (u < 0) u += 1;
        let v = (p.v + t * p.dv) % 1;
        if (v < 0) v += 1;
        const x = u * W;
        const y = v * H;
        const tw = 0.5 + 0.5 * Math.sin(t * p.tw + p.ph);
        const a = p.base * (0.14 + 0.86 * tw * tw);
        if (a < 0.02) continue;
        if (p.accent) {
          if (p.r > 1.45) {
            ctx.fillStyle = rgba(accent, a * 0.16);
            ctx.beginPath();
            ctx.arc(x, y, p.r * 4.6, 0, TAU);
            ctx.fill();
          }
          ctx.fillStyle = rgba(accent, a);
        } else {
          ctx.fillStyle = rgba(dust, a * dustFade);
        }
        ctx.beginPath();
        ctx.arc(x, y, p.r, 0, TAU);
        ctx.fill();
      }
    }

    function drawSweep(t, mixT) {
      const period = 14;
      const u = ((((t + 3.5) % period) + period) % period) / period;
      const env = Math.sin(Math.PI * Math.min(1, Math.max(0, u)));
      if (env < 0.02) return;
      const a = mix(PALETTES.light.sweep[0], PALETTES.dark.sweep[0], mixT);
      const b = mix(PALETTES.light.sweep[1], PALETTES.dark.sweep[1], mixT);
      const alpha = lerp(PALETTES.light.sweepAlpha, PALETTES.dark.sweepAlpha, mixT) * env;
      if (alpha < 0.008) return;
      const diag = Math.hypot(W, H);
      const half = diag * 0.16;
      const pos = (u * 2 - 1) * diag * 1.05;
      ctx.save();
      ctx.translate(W * 0.5, H * 0.5);
      ctx.rotate(-0.42);
      ctx.globalCompositeOperation = 'screen';
      const g = ctx.createLinearGradient(pos - half, 0, pos + half, 0);
      g.addColorStop(0, rgba(a, 0));
      g.addColorStop(0.45, rgba(a, alpha * 0.85));
      g.addColorStop(0.56, rgba(b, alpha));
      g.addColorStop(1, rgba(a, 0));
      ctx.fillStyle = g;
      ctx.fillRect(pos - half, -diag, half * 2, diag * 2);
      ctx.restore();
    }

    function drawPointerGlow(mixT) {
      if (!pointer.enabled || reduced || pointer.presence < 0.01) return;
      const radius = Math.min(W, H) * 0.36 + 140;
      const wLight = 1 - mixT;
      const wDark = mixT;
      if (wLight > 0.01 && pointerSprites.light) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = Math.min(1, 0.2 * pointer.presence * wLight);
        ctx.drawImage(pointerSprites.light, pointer.x - radius, pointer.y - radius, radius * 2, radius * 2);
      }
      if (wDark > 0.01 && pointerSprites.dark) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, 0.3 * pointer.presence * wDark);
        ctx.drawImage(pointerSprites.dark, pointer.x - radius, pointer.y - radius, radius * 2, radius * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    /* ---------- Frame pipeline ---------- */

    function render() {
      const t = reduced ? REDUCED_TIME : clock;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, W, H);
      if (layers.light && layers.dark) {
        if (themeMix < 0.999) {
          ctx.globalAlpha = 1 - themeMix;
          ctx.drawImage(layers.light, 0, 0, W, H);
        }
        if (themeMix > 0.001) {
          ctx.globalAlpha = themeMix < 0.999 ? themeMix : 1;
          ctx.drawImage(layers.dark, 0, 0, W, H);
        }
        ctx.globalAlpha = 1;
      }
      drawBlooms(t, themeMix);
      drawRings(t, themeMix);
      drawParticles(t, themeMix);
      drawSweep(t, themeMix);
      drawPointerGlow(themeMix);
    }

    function onPointerMove(e) {
      if (e.pointerType === 'touch') return;
      pointer.tx = e.clientX;
      pointer.ty = e.clientY;
      if (pointer.lastMove === 0) {
        pointer.x = pointer.tx;
        pointer.y = pointer.ty;
      }
      pointer.lastMove = performance.now();
      pointer.targetPresence = 1;
    }

    function updatePointer(dt, ts) {
      if (!pointer.enabled || reduced) return;
      const k = 1 - Math.exp(-dt * 5.2);
      pointer.x += (pointer.tx - pointer.x) * k;
      pointer.y += (pointer.ty - pointer.y) * k;
      if (pointer.lastMove && ts - pointer.lastMove > 2400) pointer.targetPresence = 0;
      pointer.presence += (pointer.targetPresence - pointer.presence) * (1 - Math.exp(-dt * 4));
      if (pointer.presence < 0.002) pointer.presence = 0;
    }

    function frame(ts) {
      rafId = 0;
      if (!running) return;
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;
      clock += dt;
      frames++;
      if (themeMix !== targetMix) {
        const step = dt / MIX_DURATION;
        themeMix = themeMix < targetMix ? Math.min(targetMix, themeMix + step) : Math.max(targetMix, themeMix - step);
      }
      updatePointer(dt, ts);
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
      } else if (!running) {
        start();
      }
    }

    function setReduced(value) {
      reduced = !!value;
      if (reduced) {
        stop();
        themeMix = targetMix;
        pointer.presence = 0;
        pointer.targetPresence = 0;
        render();
      } else if (!running) {
        start();
      }
    }

    function sample() {
      if (!W || !H) return 0;
      try {
        const s = document.createElement('canvas');
        s.width = 48;
        s.height = 32;
        const g = s.getContext('2d', { willReadFrequently: true });
        g.drawImage(canvas, 0, 0, 48, 32);
        const d = g.getImageData(0, 0, 48, 32).data;
        let h1 = 2166136261;
        for (let i = 0; i < d.length; i += 4) {
          h1 ^= d[i] + d[i + 1] * 3 + d[i + 2] * 7 + d[i + 3] * 11;
          h1 = Math.imul(h1, 16777619);
        }
        return h1 >>> 0;
      } catch {
        return 0;
      }
    }

    function init() {
      measure();
      rebuildLayers();
      buildSprites();
      buildParticles();
      reduced = mqReduce.matches;
      themeMix = targetMix = root.dataset.theme === 'dark' ? 1 : 0;
      pointer.enabled = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
      if (pointer.enabled) {
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        document.documentElement.addEventListener('pointerleave', () => {
          pointer.targetPresence = 0;
        });
      }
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
        if (document.hidden) stop();
        else if (reduced) render();
        else start();
      });
    }

    return {
      init,
      setTheme,
      setReduced,
      debug: () => ({
        reduced,
        running,
        frames,
        themeMix: +themeMix.toFixed(3),
        targetMix,
        clock: +clock.toFixed(2),
        size: [W, H],
        dpr: DPR,
        particles: particles.length,
        pointer: pointer.enabled,
        pointerPresence: +pointer.presence.toFixed(2),
      }),
      sample,
    };
  })();

  /* ------------------------------------------------------------------ */
  /* Theme control (Auto / Light / Dark)                                 */
  /* ------------------------------------------------------------------ */
  let choice = CHOICES.includes(root.dataset.themeChoice) ? root.dataset.themeChoice : 'auto';
  let effective = root.dataset.theme === 'dark' ? 'dark' : 'light';

  function onEffectiveThemeChange(theme) {
    EmberField.setTheme(theme);
    applyPictures(theme);
  }

  function syncTheme() {
    const next = choice === 'auto' ? (mqDark.matches ? 'dark' : 'light') : choice;
    const changed = next !== effective;
    effective = next;

    root.dataset.theme = effective;
    root.dataset.themeChoice = choice;
    root.style.colorScheme = effective;
    if (metaTheme) metaTheme.setAttribute('content', effective === 'dark' ? '#0d1117' : '#ffffff');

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

  const onReduceChange = () => EmberField.setReduced(mqReduce.matches);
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
  /* Topbar scroll-progress hairline (rAF-throttled, no library)         */
  /* ------------------------------------------------------------------ */
  const progressEl = $('#scroll-progress');
  if (progressEl) {
    let pRaf = 0;
    const updateProgress = () => {
      pRaf = 0;
      const doc = document.documentElement;
      const max = Math.max(1, doc.scrollHeight - window.innerHeight);
      const p = Math.min(1, Math.max(0, window.scrollY / max));
      progressEl.style.setProperty('--progress', p.toFixed(4));
    };
    const onScroll = () => {
      if (!pRaf) pRaf = requestAnimationFrame(updateProgress);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    updateProgress();
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                                */
  /* ------------------------------------------------------------------ */
  EmberField.init();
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
      return EmberField.debug();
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
    sampleBg: () => EmberField.sample(),
    refresh: () => loadReadme({ fresh: true, reason: 'debug' }),
  };
})();
