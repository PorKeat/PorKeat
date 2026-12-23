#!/usr/bin/env node
/**
 * gen-cards.mjs — SIGNAL / PAPER cards generator (CARDS agent)
 *
 * Renders the terminal card, selected-work poster and signal board for the
 * PorKeat GitHub profile README in both light (paper) and dark (ink) themes.
 *
 *   NODE_PATH=/Users/alexkgm/portfoliio/node_modules node tools/gen-cards.mjs
 *
 * Output: assets/{terminal,work,signal}-{light,dark}.png at 2x (logical 1600 wide).
 * Each asset is drawn on a <canvas> inside headless Chrome (Playwright), with
 * the three OFL fonts embedded as base64 data URIs, then compressed through
 * sharp at maximum PNG effort (flat colors keep every file far below 450 KB).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const FONTS = path.join(__dirname, 'fonts');

const require = createRequire(import.meta.url);
function loadPkg(name) {
  const candidates = [name, `/Users/alexkgm/portfoliio/node_modules/${name}`];
  for (const c of candidates) {
    try { return require(c); } catch { /* try next */ }
  }
  throw new Error(`Cannot resolve "${name}". Run with NODE_PATH=/Users/alexkgm/portfoliio/node_modules`);
}
const { chromium } = loadPkg('playwright-core');
const sharp = loadPkg('sharp');

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SCALE = 2;

// ---------------------------------------------------------------------------
// Fonts → @font-face CSS (base64 data URIs so file:// never blocks fonts)
// ---------------------------------------------------------------------------
function fontDataUri(file) {
  return 'data:font/ttf;base64,' + fs.readFileSync(path.join(FONTS, file)).toString('base64');
}
const FONT_CSS = `
@font-face { font-family: "Anton"; src: url(${fontDataUri('Anton-Regular.ttf')}) format("truetype"); font-weight: 400; font-style: normal; }
@font-face { font-family: "Geist"; src: url(${fontDataUri('Geist.ttf')}) format("truetype"); font-weight: 100 900; font-style: normal; }
@font-face { font-family: "JetBrains Mono"; src: url(${fontDataUri('JetBrainsMono.ttf')}) format("truetype"); font-weight: 100 800; font-style: normal; }
`;

// ---------------------------------------------------------------------------
// Browser-side drawing code (runs inside Chrome; no template literals used)
// ---------------------------------------------------------------------------
const BROWSER_JS = String.raw`
'use strict';
const S = 2;

const F = { display: 'Anton', body: 'Geist', mono: 'JetBrains Mono' };

const PAL = {
  light: {
    bg: '#f2f0eb', panel: '#e7e3da', ink: '#0d0e11', sec: '#5d5a53',
    hair: 'rgba(13,14,17,0.14)', hairSoft: 'rgba(13,14,17,0.09)', hairStrong: 'rgba(13,14,17,0.36)',
    accent: '#ff4a1c', rgb: '13,14,17'
  },
  dark: {
    bg: '#0d0e11', panel: '#16171b', ink: '#f2f0eb', sec: '#9c9992',
    hair: 'rgba(242,240,235,0.14)', hairSoft: 'rgba(242,240,235,0.09)', hairStrong: 'rgba(242,240,235,0.36)',
    accent: '#ff4a1c', rgb: '242,240,235'
  }
};

// ---------------------------------------------------------------------------
// Typography + shape helpers
// ---------------------------------------------------------------------------
function setType(ctx, o) {
  ctx.font = (o.weight == null ? 400 : o.weight) + ' ' + o.size + 'px "' + (o.family || F.body) + '"';
  ctx.letterSpacing = (o.spacing == null ? 0 : o.spacing) + 'px';
}
function T(ctx, str, x, y, o) {
  ctx.save();
  setType(ctx, o);
  ctx.fillStyle = o.color || '#000';
  ctx.textAlign = o.align || 'left';
  ctx.textBaseline = 'alphabetic';
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  ctx.fillText(str, x, y);
  ctx.restore();
}
function measure(ctx, str, o) {
  ctx.save();
  setType(ctx, o);
  const w = ctx.measureText(str).width;
  ctx.restore();
  return w;
}
function monoAdv(ctx, size, weight) {
  return measure(ctx, '0000000000', { family: F.mono, size: size, weight: weight || 500 }) / 10;
}
function rr(ctx, x, y, w, h, r) {
  const tl = Array.isArray(r) ? r[0] : r, tr = Array.isArray(r) ? r[1] : r;
  const br = Array.isArray(r) ? r[2] : r, bl = Array.isArray(r) ? r[3] : r;
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y); ctx.arcTo(x + w, y, x + w, y + tr, tr);
  ctx.lineTo(x + w, y + h - br); ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
  ctx.lineTo(x + bl, y + h); ctx.arcTo(x, y + h, x, y + h - bl, bl);
  ctx.lineTo(x, y + tl); ctx.arcTo(x, y, x + tl, y, tl);
  ctx.closePath();
}

// Engineering dot-grid with an editorial falloff (stronger toward the right/top).
function dotGrid(ctx, W, H, th, o) {
  o = o || {};
  const spacing = o.spacing || 24, r = o.r || 1.05;
  const a0 = o.a0 == null ? 0.03 : o.a0, a1 = o.a1 == null ? 0.16 : o.a1;
  const x0 = o.x0 == null ? 0 : o.x0, x1 = o.x1 == null ? 1 : o.x1;
  const rgb = PAL[th].rgb;
  for (let y = 12; y < H - 4; y += spacing) {
    for (let x = 12; x < W - 4; x += spacing) {
      let t = (x / W - x0) / (x1 - x0);
      t = Math.max(0, Math.min(1, t));
      t = t * t * (3 - 2 * t);
      const ty = 1 - y / H;
      const a = a0 + (a1 - a0) * t * (0.78 + 0.22 * ty);
      if (a <= 0.002) continue;
      ctx.fillStyle = 'rgba(' + rgb + ',' + a.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Printer registration marks in the four corners.
function regMarks(ctx, W, H, th, inset) {
  inset = inset || 28;
  const P = PAL[th];
  ctx.save();
  ctx.strokeStyle = P.hairStrong;
  ctx.lineWidth = 1.1;
  const pts = [[inset, inset], [W - inset, inset], [inset, H - inset], [W - inset, H - inset]];
  for (const p of pts) {
    const x = p[0], y = p[1];
    ctx.beginPath(); ctx.arc(x, y, 4.4, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 11, y); ctx.lineTo(x - 6.6, y);
    ctx.moveTo(x + 6.6, y); ctx.lineTo(x + 11, y);
    ctx.moveTo(x, y - 11); ctx.lineTo(x, y - 6.6);
    ctx.moveTo(x, y + 6.6); ctx.lineTo(x, y + 11);
    ctx.stroke();
  }
  ctx.restore();
}

// Vector north-east arrow (tip at top-right corner tx, ty).
function arrowNE(ctx, tx, ty, size, color, lw) {
  const h = size * 0.74;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(tx - size, ty + size);
  ctx.lineTo(tx - lw * 0.35, ty + lw * 0.35);
  ctx.moveTo(tx - h, ty + lw * 0.35);
  ctx.lineTo(tx - lw * 0.35, ty + lw * 0.35);
  ctx.lineTo(tx - lw * 0.35, ty + h);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 1) TERMINAL CARD — 1600 × 520
// ---------------------------------------------------------------------------
function drawTerminal(ctx, th, W, H) {
  const P = PAL[th];
  ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H);
  dotGrid(ctx, W, H, th, { spacing: 26, r: 1.1, a0: 0.03, a1: 0.16, x0: 0.15, x1: 1.0 });
  regMarks(ctx, W, H, th);

  const X = 64, Y = 56, CW = 1128, CH = 408, RAD = 20;
  const surface = th === 'light' ? '#111216' : '#16171b';
  const chrome = th === 'light' ? '#18191e' : '#1d1e23';

  // card + soft shadow
  ctx.save();
  if (th === 'light') {
    ctx.shadowColor = 'rgba(13,14,17,0.22)';
    ctx.shadowBlur = 46; ctx.shadowOffsetY = 22;
  } else {
    ctx.shadowColor = 'rgba(0,0,0,0.62)';
    ctx.shadowBlur = 52; ctx.shadowOffsetY = 24;
  }
  rr(ctx, X, Y, CW, CH, RAD);
  ctx.fillStyle = surface;
  ctx.fill();
  ctx.restore();

  // chrome bar (clipped to card)
  ctx.save();
  rr(ctx, X, Y, CW, CH, RAD);
  ctx.clip();
  ctx.fillStyle = chrome;
  ctx.fillRect(X, Y, CW, 46);
  ctx.fillStyle = 'rgba(242,240,235,0.085)';
  ctx.fillRect(X, Y + 46, CW, 1);
  ctx.restore();

  // hairline border
  ctx.save();
  rr(ctx, X + 0.7, Y + 0.7, CW - 1.4, CH - 1.4, RAD - 0.7);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = th === 'light' ? 'rgba(255,255,255,0.085)' : 'rgba(242,240,235,0.17)';
  ctx.stroke();
  ctx.restore();

  // window dots
  const dy = Y + 23.5;
  const dots = [
    [X + 31, '#ff4a1c', 5.6],
    [X + 53, 'rgba(242,240,235,0.34)', 5.2],
    [X + 75, 'rgba(242,240,235,0.17)', 5.2]
  ];
  for (const d of dots) {
    ctx.beginPath(); ctx.arc(d[0], dy, d[2], 0, Math.PI * 2);
    ctx.fillStyle = d[1]; ctx.fill();
  }
  T(ctx, 'sengporkeat — zsh — 80×24', X + CW / 2, Y + 28.7, {
    family: F.mono, size: 14.5, weight: 500, color: 'rgba(242,240,235,0.62)', align: 'center', spacing: 0.2
  });
  T(ctx, '2026', X + CW - 34, Y + 28.2, {
    family: F.mono, size: 12.5, weight: 500, color: 'rgba(242,240,235,0.34)', align: 'right', spacing: 1.4
  });

  // terminal body
  const FS = 22;
  const adv = monoAdv(ctx, FS, 500);
  const tx = X + 38;
  const y0 = Y + 46 + 23 + 17.4;
  const LH = 30, GAP = 12, STEP = 2 * LH + GAP;
  const items = [
    { cmd: 'whoami', resp: 'seng porkeat, devops & cloud engineer' },
    { cmd: 'kubectl get focus', resp: 'cloud-native   developer-tools   secure-delivery' },
    { cmd: 'cat now.txt', resp: 'building KubeView, Inko & Nexora' },
    { cmd: 'curl status', resp: 'open to new opportunities', accent: true }
  ];
  function prompt(baseY, cmd) {
    T(ctx, '→', tx, baseY, { family: F.mono, size: FS, weight: 700, color: '#ff4a1c' });
    T(ctx, '~', tx + 2 * adv, baseY, { family: F.mono, size: FS, weight: 600, color: 'rgba(255,74,28,0.88)' });
    T(ctx, '$', tx + 4 * adv, baseY, { family: F.mono, size: FS, weight: 500, color: 'rgba(242,240,235,0.40)' });
    if (cmd) T(ctx, cmd, tx + 6 * adv, baseY, { family: F.mono, size: FS, weight: 450, color: 'rgba(242,240,235,0.74)' });
  }
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const b = y0 + i * STEP;
    prompt(b, it.cmd);
    T(ctx, it.resp, tx + 2 * adv, b + LH, {
      family: F.mono, size: FS, weight: it.accent ? 600 : 470,
      color: it.accent ? '#ff4a1c' : 'rgba(242,240,235,0.94)'
    });
  }
  const lastB = y0 + items.length * STEP;
  prompt(lastB, '');
  // solid vermilion block cursor
  rr(ctx, tx + 4 * adv + 0.5, lastB - 18.2, adv - 1.2, 25, 2.2);
  ctx.fillStyle = '#ff4a1c'; ctx.fill();

  // -------------------------------------------------------------------------
  // editorial gutter (right)
  // -------------------------------------------------------------------------
  const gx = 1252, gr = 1536, gTop = 56, gBot = 464;
  const gMid = (gx + gr) / 2;
  ctx.fillStyle = P.hair;
  ctx.fillRect(1224, gTop, 1, gBot - gTop);

  // gutter header
  ctx.beginPath(); ctx.arc(gx + 4.6, 67, 4.6, 0, Math.PI * 2);
  ctx.fillStyle = P.accent; ctx.fill();
  // (hero = FIG. 01, footer = FIG. 02 → terminal card is FIG. 03)
  T(ctx, 'FIG. 03 — WHOAMI', gx + 20, 71.8, {
    family: F.mono, size: 13.5, weight: 600, color: P.ink, spacing: 1.5
  });
  ctx.fillStyle = P.hair; ctx.fillRect(gx, 88, gr - gx, 1);

  // annotation rows
  const rows = [
    ['UPTIME', '99.99%'],
    ['EXIT CODE', 'exit 0'],
    ['REGION', 'Phnom Penh, KH']
  ];
  const rowH = 48, rTop = 88;
  for (let i = 0; i < rows.length; i++) {
    const top = rTop + i * rowH;
    if (i > 0) { ctx.fillStyle = P.hair; ctx.fillRect(gx, top, gr - gx, 1); }
    T(ctx, rows[i][0], gx, top + 29.2, {
      family: F.mono, size: 13, weight: 600, color: P.sec, spacing: 1.5
    });
    T(ctx, rows[i][1], gr, top + 30.3, {
      family: F.mono, size: 16, weight: 500, color: P.ink, align: 'right'
    });
  }
  ctx.fillStyle = P.hair; ctx.fillRect(gx, rTop + rows.length * rowH, gr - gx, 1);

  // orbit mark
  const oc = { x: gMid, y: 324, r: 64 };
  ctx.save();
  ctx.strokeStyle = P.hairStrong; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(oc.x, oc.y, oc.r, 0, Math.PI * 2); ctx.stroke();
  // centre ticks
  ctx.strokeStyle = P.hair; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(oc.x - 7, oc.y); ctx.lineTo(oc.x + 7, oc.y);
  ctx.moveTo(oc.x, oc.y - 7); ctx.lineTo(oc.x, oc.y + 7);
  ctx.stroke();
  // vermilion arc + dot
  const aDot = -0.42;
  ctx.strokeStyle = P.accent; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(oc.x, oc.y, oc.r, aDot - 1.75, aDot); ctx.stroke();
  ctx.beginPath();
  ctx.arc(oc.x + Math.cos(aDot) * oc.r, oc.y + Math.sin(aDot) * oc.r, 5, 0, Math.PI * 2);
  ctx.fillStyle = P.accent; ctx.fill();
  // counterweight dot
  const a2 = Math.PI - 0.55;
  ctx.beginPath();
  ctx.arc(oc.x + Math.cos(a2) * oc.r, oc.y + Math.sin(a2) * oc.r, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = P.ink; ctx.globalAlpha = 0.55; ctx.fill();
  ctx.restore();

  T(ctx, '11.5564° N, 104.9282° E', gMid, 420.5, {
    family: F.mono, size: 11.5, weight: 500, color: P.sec, align: 'center', spacing: 0.8
  });

  T(ctx, 'SIGNAL #FF4A1C', gx, 452.5, {
    family: F.mono, size: 11.5, weight: 600, color: P.ink, spacing: 1.4, alpha: 0.82
  });
  T(ctx, '1600 × 520', gr, 452.5, {
    family: F.mono, size: 11.5, weight: 500, color: P.sec, align: 'right', spacing: 1.1
  });
}

// ---------------------------------------------------------------------------
// 2) SELECTED WORK — 1600 × 800
// ---------------------------------------------------------------------------
const WORK = [
  { idx: '01', name: 'KubeView', tag: 'Kubernetes, in full view.', kind: 'Desktop IDE & operations platform', stack: 'Next.js · Tauri 2 · Rust · Go' },
  { idx: '02', name: 'Inko', tag: 'Ideas, drawn in ink.', kind: 'Local-first whiteboard with live rooms', stack: 'Next.js · React 19 · TypeScript · Excalidraw' },
  { idx: '03', name: 'Nexora', tag: 'Create once. Synchronize everywhere.', kind: 'Secrets & environment config platform', stack: 'Spring Boot 4 · Java 25 · PostgreSQL · Go' },
  { idx: '04', name: 'Orbitask', tag: 'Team boards that move with you.', kind: 'Realtime kanban, sprints & files', stack: 'Next.js 16 · Prisma 6 · PostgreSQL · Keycloak' }
];

function drawWork(ctx, th, W, H) {
  const P = PAL[th];
  ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H);
  dotGrid(ctx, W, H, th, { spacing: 24, r: 1.05, a0: 0, a1: 0.15, x0: 0.4, x1: 1.0 });
  regMarks(ctx, W, H, th);

  const L = 64, R = 1536;

  // header strip
  ctx.beginPath(); ctx.arc(L + 5, 67.5, 5, 0, Math.PI * 2);
  ctx.fillStyle = P.accent; ctx.fill();
  T(ctx, 'SELECTED WORK', L + 22, 72.5, {
    family: F.mono, size: 14.5, weight: 600, color: P.ink, spacing: 2.4
  });
  T(ctx, 'FOUR PROJECTS · 2026', R, 72, {
    family: F.mono, size: 13, weight: 500, color: P.sec, spacing: 1.6, align: 'right'
  });
  ctx.fillStyle = P.ink; ctx.fillRect(L, 88, R - L, 1.5);

  // rows
  const TOP = 88, ROWH = 154, N = WORK.length;
  const NAME_SIZE = 88, NAME_X = 168, META_X = 912;
  for (let i = 0; i < N; i++) {
    const p = WORK[i];
    const ry = TOP + i * ROWH;
    if (i > 0) { ctx.fillStyle = P.hair; ctx.fillRect(L, ry, R - L, 1); }

    // index
    T(ctx, p.idx, L - 1, ry + 85, { family: F.display, size: 56, weight: 400, color: P.accent, spacing: 0.4 });
    // project name
    T(ctx, p.name.toUpperCase(), NAME_X, ry + 85, { family: F.display, size: NAME_SIZE, weight: 400, color: P.ink, spacing: 0.4 });
    // tagline
    T(ctx, p.tag, NAME_X + 2, ry + 126.5, { family: F.body, size: 24, weight: 600, color: P.ink, spacing: -0.1 });
    // kind + stack
    T(ctx, p.kind, META_X, ry + 85, { family: F.body, size: 21.5, weight: 500, color: P.sec, spacing: 0 });
    T(ctx, p.stack, META_X, ry + 126.5, { family: F.mono, size: 15, weight: 450, color: P.sec, spacing: 0.05 });
    // arrow + year cluster
    arrowNE(ctx, R - 3, ry + 40, 25, P.accent, 3.2);
    T(ctx, '2026', R, ry + 100, { family: F.mono, size: 12.5, weight: 500, color: P.sec, align: 'right', spacing: 1.2 });
  }
  const endY = TOP + N * ROWH;
  ctx.fillStyle = P.ink; ctx.fillRect(L, endY, R - L, 1.5);

  // footer micro labels
  T(ctx, 'GITHUB.COM/PORKEAT', L, 741, {
    family: F.mono, size: 12, weight: 500, color: P.sec, spacing: 1.5
  });
  T(ctx, 'SIGNAL #FF4A1C · 1600 × 800', R, 741, {
    family: F.mono, size: 12, weight: 500, color: P.sec, spacing: 1.5, align: 'right'
  });
}

// ---------------------------------------------------------------------------
// 3) SIGNAL BOARD — 1600 × 400
// ---------------------------------------------------------------------------
const LANGS = [
  { name: 'Python', pct: 33 },
  { name: 'TypeScript', pct: 17.2 },
  { name: 'JavaScript', pct: 13 },
  { name: 'Jinja', pct: 12.6 },
  { name: 'HTML', pct: 8.7 },
  { name: 'Go', pct: 5.3 },
  { name: 'Java', pct: 3.3 },
  { name: 'HCL', pct: 1.7 },
  { name: 'CSS', pct: 1.7 },
  { name: 'Shell', pct: 0.8 },
  { name: 'Other', pct: 4.6 }
];
const LANG_COLORS = {
  light: {
    Python: '#ff4a1c', TypeScript: '#0d0e11', JavaScript: '#34363d', Jinja: '#57544e',
    HTML: '#76726b', Go: '#938e85', Java: '#aba69c', HCL: '#bcb7ac',
    CSS: '#c8c2b6', Shell: '#d2ccbf'
  },
  dark: {
    Python: '#ff4a1c', TypeScript: '#f2f0eb', JavaScript: '#c4c1b9', Jinja: '#9a978f',
    HTML: '#7a776f', Go: '#65635d', Java: '#55534e', HCL: '#494843',
    CSS: '#41403b', Shell: '#393833'
  }
};

function drawSignal(ctx, th, W, H) {
  const P = PAL[th];
  const LC = LANG_COLORS[th];
  ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H);
  dotGrid(ctx, W, H, th, { spacing: 24, r: 1.05, a0: 0, a1: 0.15, x0: 0.42, x1: 1.0 });
  regMarks(ctx, W, H, th);

  const L = 64, R = 1536;

  // top micro row
  ctx.beginPath(); ctx.arc(L + 5, 66, 4.6, 0, Math.PI * 2);
  ctx.fillStyle = P.accent; ctx.fill();
  T(ctx, 'SIGNAL', L + 19, 71, { family: F.mono, size: 14, weight: 600, color: P.ink, spacing: 2.4 });
  T(ctx, 'GITHUB SNAPSHOT — 2026', R, 70.5, {
    family: F.mono, size: 13, weight: 500, color: P.sec, spacing: 1.6, align: 'right'
  });

  // ---- stats -------------------------------------------------------------
  const stats = [
    ['138', 'PUBLIC REPOSITORIES'],
    ['5', 'GITHUB STARS'],
    ['9', 'FOLLOWERS']
  ];
  const statX = [64, 448, 832];
  for (let i = 0; i < stats.length; i++) {
    if (i > 0) {
      ctx.fillStyle = P.hair;
      ctx.fillRect(statX[i] - 48, 94, 1, 120);
    }
    T(ctx, stats[i][0], statX[i] - 2, 184, { family: F.display, size: 106, weight: 400, color: P.ink, spacing: 0.5 });
    T(ctx, stats[i][1], statX[i], 210, { family: F.mono, size: 14, weight: 600, color: P.sec, spacing: 1.8 });
  }

  // right lockup
  {
    const dispOpts = { family: F.display, size: 50, weight: 400, color: P.ink, spacing: 0.6 };
    const wMain = measure(ctx, 'ALWAYS ON', dispOpts);
    const wDot = measure(ctx, '.', dispOpts);
    const anchor = R - wDot - 0.5;
    T(ctx, 'ALWAYS ON', anchor - wMain, 152, dispOpts);
    T(ctx, '.', anchor, 152, { family: F.display, size: 50, weight: 400, color: P.accent, spacing: 0.6 });
    T(ctx, 'Open-source work, counted in public.', R, 186, {
      family: F.body, size: 15.5, weight: 450, color: P.sec, align: 'right', spacing: 0
    });
    T(ctx, 'Repositories, stars and followers on GitHub.', R, 210, {
      family: F.body, size: 15.5, weight: 450, color: P.sec, align: 'right', spacing: 0
    });
  }

  // ---- language signal ---------------------------------------------------
  const RULE_Y = 228;
  ctx.fillStyle = P.hair; ctx.fillRect(L, RULE_Y, R - L, 1.2);

  const BAR_Y = 256, BAR_H = 36, GAP = 2.5;
  const barW = R - L;
  const total = LANGS.reduce(function (s, l) { return s + l.pct; }, 0);
  const bounds = [L];
  for (let i = 0; i < LANGS.length; i++) bounds.push(bounds[i] + barW * LANGS[i].pct / total);
  bounds[bounds.length - 1] = R;

  // top labels (first 4)
  const LABEL_BASE = 248;
  for (let i = 0; i < 4; i++) {
    const l = LANGS[i];
    const x = bounds[i] + 2;
    const pctStr = (Math.round(l.pct * 10) / 10) + '%';
    const oName = { family: F.mono, size: 13.5, weight: 600, color: P.ink, spacing: 1.25 };
    T(ctx, l.name.toUpperCase(), x, LABEL_BASE, oName);
    const wn = measure(ctx, l.name.toUpperCase(), oName);
    T(ctx, pctStr, x + wn + 9, LABEL_BASE, { family: F.mono, size: 13.5, weight: 500, color: P.sec, spacing: 0.3 });
  }
  T(ctx, 'LANGUAGE SIGNAL — SHARE OF CODE', R, LABEL_BASE, {
    family: F.mono, size: 12.5, weight: 600, color: P.sec, align: 'right', spacing: 1.7
  });

  // bar (clipped for subtle rounded outer ends)
  ctx.save();
  rr(ctx, L, BAR_Y, barW, BAR_H, 4); ctx.clip();
  for (let i = 0; i < LANGS.length; i++) {
    const l = LANGS[i];
    const x0 = bounds[i] + (i === 0 ? 0 : GAP / 2);
    const x1 = bounds[i + 1] - (i === LANGS.length - 1 ? 0 : GAP / 2);
    if (l.name === 'Other') {
      // hatched neutral cell
      ctx.fillStyle = P.bg;
      ctx.fillRect(x0, BAR_Y, x1 - x0, BAR_H);
      ctx.save();
      ctx.beginPath(); ctx.rect(x0, BAR_Y, x1 - x0, BAR_H); ctx.clip();
      ctx.strokeStyle = 'rgba(' + P.rgb + ',0.42)';
      ctx.lineWidth = 1.1;
      for (let k = -BAR_H; k < (x1 - x0) + BAR_H; k += 7) {
        ctx.beginPath();
        ctx.moveTo(x0 + k, BAR_Y + BAR_H);
        ctx.lineTo(x0 + k + BAR_H, BAR_Y);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      ctx.fillStyle = LC[l.name];
      ctx.fillRect(x0, BAR_Y, x1 - x0, BAR_H);
    }
  }
  ctx.restore();
  // hairline frame for other cell edge definition
  {
    const x0 = bounds[LANGS.length - 2] + GAP / 2;
    ctx.save();
    ctx.strokeStyle = P.hairStrong; ctx.lineWidth = 1;
    ctx.strokeRect(x0 + 0.5, BAR_Y + 0.5, R - x0 - 1, BAR_H - 1);
    ctx.restore();
  }

  // legend
  const LEG_BASE = 317.5;
  const SW = 9.5;
  const items = LANGS.map(function (l) {
    const pctStr = (Math.round(l.pct * 10) / 10) + '%';
    const oName = { family: F.mono, size: 13, weight: 550, color: P.ink, spacing: 0 };
    const oPct = { family: F.mono, size: 13, weight: 450, color: P.sec, spacing: 0 };
    const wn = measure(ctx, l.name, oName);
    const wp = measure(ctx, ' ' + pctStr, oPct);
    return { l: l, pctStr: pctStr, wn: wn, wp: wp, w: SW + 6 + wn + wp };
  });
  const totalW = items.reduce(function (s, it) { return s + it.w; }, 0);
  const gap = (barW - totalW) / (items.length - 1);
  let cx = L;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.l.name === 'Other') {
      ctx.fillStyle = P.bg;
      ctx.fillRect(cx, LEG_BASE - 10.4, SW, SW);
      ctx.strokeStyle = P.hairStrong;
      ctx.lineWidth = 1;
      ctx.strokeRect(cx + 0.5, LEG_BASE - 9.9, SW - 1, SW - 1);
    } else {
      ctx.fillStyle = LC[it.l.name];
      ctx.fillRect(cx, LEG_BASE - 10.4, SW, SW);
    }
    T(ctx, it.l.name, cx + SW + 6, LEG_BASE, { family: F.mono, size: 13, weight: 550, color: P.ink });
    T(ctx, ' ' + it.pctStr, cx + SW + 6 + it.wn, LEG_BASE, { family: F.mono, size: 13, weight: 450, color: P.sec });
    cx += it.w + gap;
  }

  // footer
  T(ctx, 'SOURCE — GITHUB.COM/PORKEAT · SNAPSHOT 2026', L, 341, {
    family: F.mono, size: 12, weight: 500, color: P.sec, spacing: 1.45
  });
  T(ctx, 'SIGNAL #FF4A1C · 1600 × 400', R, 341, {
    family: F.mono, size: 12, weight: 500, color: P.sec, spacing: 1.45, align: 'right'
  });
}

// ---------------------------------------------------------------------------
// Public render entry
// ---------------------------------------------------------------------------
window.__fontsReady = async function () {
  const loads = [
    '400 40px "Anton"',
    '400 30px "Geist"', '450 30px "Geist"', '500 30px "Geist"', '600 30px "Geist"', '700 30px "Geist"',
    '450 30px "JetBrains Mono"', '500 30px "JetBrains Mono"', '600 30px "JetBrains Mono"', '700 30px "JetBrains Mono"'
  ];
  for (const f of loads) await document.fonts.load(f, 'KubeView 138 DevOps 01 → ~ $ · — × %');
  await document.fonts.ready;
  return {
    anton: document.fonts.check('400 40px "Anton"'),
    geist: document.fonts.check('600 30px "Geist"'),
    mono: document.fonts.check('500 30px "JetBrains Mono"')
  };
};

window.renderCard = function (kind, theme) {
  const map = {
    terminal: [1600, 520, drawTerminal],
    work: [1600, 800, drawWork],
    signal: [1600, 400, drawSignal]
  };
  const m = map[kind];
  const W = m[0], H = m[1], fn = m[2];
  const canvas = document.getElementById('c');
  canvas.width = W * S;
  canvas.height = H * S;
  const ctx = canvas.getContext('2d');
  ctx.scale(S, S);
  fn(ctx, theme, W, H);
  return canvas.toDataURL('image/png');
};
`;

// ---------------------------------------------------------------------------
// Node orchestration
// ---------------------------------------------------------------------------
const CARDS = [
  { kind: 'terminal', W: 1600, H: 520 },
  { kind: 'work', W: 1600, H: 800 },
  { kind: 'signal', W: 1600, H: 400 }
];
const THEMES = ['light', 'dark'];

const HTML = `<!doctype html>
<html><head><meta charset="utf-8"><title>gen-cards</title>
<style>
${FONT_CSS}
html, body { margin: 0; padding: 0; background: #111; }
canvas { display: block; width: 800px; height: auto; }
</style></head>
<body>
<canvas id="c"></canvas>
<script>${BROWSER_JS}</script>
</body></html>`;

async function main() {
  fs.mkdirSync(ASSETS, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--force-color-profile=srgb', '--font-render-hinting=none'] });
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.error('[browser]', m.text()); });
  page.on('pageerror', (e) => console.error('[pageerror]', e.message));
  await page.setContent(HTML, { waitUntil: 'load' });
  const fontState = await page.evaluate(() => window.__fontsReady());
  console.log('fonts loaded:', JSON.stringify(fontState));
  const missing = Object.entries(fontState).filter(([, ok]) => !ok).map(([k]) => k);
  if (missing.length) throw new Error('Fonts failed to load: ' + missing.join(', '));

  const results = [];
  for (const card of CARDS) {
    for (const theme of THEMES) {
      const dataUrl = await page.evaluate(([k, t]) => window.renderCard(k, t), [card.kind, theme]);
      const raw = Buffer.from(dataUrl.split(',')[1], 'base64');
      const outPath = path.join(ASSETS, `${card.kind}-${theme}.png`);
      const png = await sharp(raw)
        .png({ compressionLevel: 9, adaptiveFiltering: true, palette: true, colours: 256, quality: 100, effort: 10, dither: 0 })
        .toBuffer();
      fs.writeFileSync(outPath, png);
      const meta = await sharp(png).metadata();
      results.push({ file: path.basename(outPath), bytes: png.length, dims: `${meta.width}×${meta.height}`, channels: meta.channels, palette: !!meta.palette });
    }
  }
  await browser.close();
  for (const r of results) {
    console.log(`${r.file.padEnd(22)} ${String(r.dims).padEnd(11)} ${(r.bytes / 1024).toFixed(1).padStart(7)} KB  (${r.bytes} bytes)`);
  }
  const tooBig = results.filter((r) => r.bytes > 450 * 1024);
  if (tooBig.length) console.warn('WARN over 450 KB:', tooBig.map((r) => r.file).join(', '));
}

main().catch((err) => { console.error(err); process.exit(1); });
