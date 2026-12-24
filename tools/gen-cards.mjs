#!/usr/bin/env node
/**
 * gen-cards.mjs — SIGNAL / PAPER generator, "ONE FIELD" seamless slices (pure SVG)
 *
 *   node tools/gen-cards.mjs
 *
 * Zero browser/canvas/PNG dependencies. Uses the shared text-to-path engine
 * (tools/lib/svg-text.mjs → tools/node_modules/opentype.js), the Ember Field
 * ambient engine (tools/lib/svg-fx.mjs) and tools/lib/stack-icons.json.
 * Works from any cwd.
 *
 * Outputs (overwritten in assets/):
 *   bio-light.svg, bio-dark.svg             1600×340   (profile prose)
 *   facts-light.svg, facts-dark.svg         1600×360   (At a glance spec sheet)
 *   terminal-light.svg, terminal-dark.svg   1600×520
 *   stack-light.svg, stack-dark.svg         1600×720
 *   work-light.svg, work-dark.svg           1600×1108  (six projects)
 *   signal-light.svg, signal-dark.svg       1600×400
 *   chips/{portfolio,email,telegram,linkedin,facebook,instagram,github,
 *          kubeview,inko,nexora,orbitask,orbitask-live,shachi,lynxci,
 *          case-studies,cv}.svg              height 44  (theme-neutral ink pills)
 *
 * ONE FIELD: every board is a transparent SVG slice (no opaque base, no
 * vignette, no corner ticks) with the ambient feathered to transparent top +
 * bottom (56px) and a soft paper tint on light theme, so slides stack
 * seamlessly on GitHub's white / #0d1117 page canvas.
 *
 * Size strategy: every glyph is outlined; within each file, glyphs are emitted
 * once in <defs> (per font+size) and placed with <use x="…"/>, serialized as
 * compact relative path data at 1-decimal precision. Brand icon paths are
 * rounded to 1 decimal in 24-unit space.
 *
 * Motion: CSS-only (ambient blooms/contours/sweep/particles, cursor blink,
 * status pulse + ping, stacked-bar growth, waveform drift, arrow nudge, scan
 * line). Every natural / resting state is the complete frame; all motion is
 * disabled under prefers-reduced-motion. No JS, no external refs, no
 * <foreignObject>.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { measure, loadFont } from './lib/svg-text.mjs';
import { ambient } from './lib/svg-fx.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const CHIPS = path.join(ASSETS, 'chips');
const ICONS = JSON.parse(fs.readFileSync(path.join(__dirname, 'lib', 'stack-icons.json'), 'utf8'));

// ---------------------------------------------------------------------------
// Palette + formatting helpers
// ---------------------------------------------------------------------------
const PAPER = '#f2f0eb';
const INK = '#0d0e11';
const ACC = '#ff4a1c';

const THEMES = {
  light: { name: 'light', dark: false, bg: '#f2f0eb', panel: '#e7e3da', ink: '#0d0e11', sec: '#5d5a53', accent: ACC },
  dark: { name: 'dark', dark: true, bg: '#0d0e11', panel: '#16171b', ink: '#f2f0eb', sec: '#9c9992', accent: ACC }
};
// Hairline opacities (colour = theme ink)
const HAIR = 0.14, HAIR_SOFT = 0.09, HAIR_STRONG = 0.36;
// Measured outlines: Geist cap height = 0.71em
const GEIST_CAP = 0.71;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (v) => { const r = Math.round(v * 100) / 100; return String(Object.is(r, -0) ? 0 : r); };
const n1 = (v) => { const r = Math.round(v * 10) / 10; return String(Object.is(r, -0) ? 0 : r); };

// ---------------------------------------------------------------------------
// Compact path serialization (integer tenths of a px, relative commands, T shorthand)
// ---------------------------------------------------------------------------
function fmtT(q) {
  if (q === 0) return '0';
  const neg = q < 0;
  if (neg) q = -q;
  const ip = Math.floor(q / 10), fp = q % 10;
  const s = ip === 0 ? '.' + fp : (fp ? ip + '.' + fp : String(ip));
  return neg ? '-' + s : s;
}
function joinNums(arr) {
  let o = '';
  for (let i = 0; i < arr.length; i++) {
    const s = arr[i];
    if (i && s.charCodeAt(0) !== 45) o += ' ';
    o += s;
  }
  return o;
}
/** opentype path commands → compact relative SVG path data (1 decimal px) with optional offset. */
function serializeCommands(cmds, ox = 0, oy = 0) {
  const R = (v) => Math.round(v * 10);
  const OX = R(ox), OY = R(oy);
  let out = '', first = true, cx = 0, cy = 0, sx = 0, sy = 0, prev = '', pqx = 0, pqy = 0;
  for (const c of cmds) {
    if (c.type === 'M') {
      const x = R(c.x) + OX, y = R(c.y) + OY;
      if (first) { out += 'M' + joinNums([fmtT(x), fmtT(y)]); first = false; }
      else if (x !== cx || y !== cy) out += 'm' + joinNums([fmtT(x - cx), fmtT(y - cy)]);
      cx = x; cy = y; sx = x; sy = y; prev = 'M';
    } else if (c.type === 'L') {
      const x = R(c.x) + OX, y = R(c.y) + OY;
      if (x === cx && y === cy) continue; // drop zero-length segments
      out += 'l' + joinNums([fmtT(x - cx), fmtT(y - cy)]);
      cx = x; cy = y; prev = 'L';
    } else if (c.type === 'Q') {
      const x1 = R(c.x1) + OX, y1 = R(c.y1) + OY, x = R(c.x) + OX, y = R(c.y) + OY;
      if ((prev === 'Q' || prev === 'T') && Math.abs(2 * cx - pqx - x1) <= 1 && Math.abs(2 * cy - pqy - y1) <= 1) {
        out += 't' + joinNums([fmtT(x - cx), fmtT(y - cy)]);
      } else {
        out += 'q' + joinNums([fmtT(x1 - cx), fmtT(y1 - cy), fmtT(x - cx), fmtT(y - cy)]);
      }
      pqx = x1; pqy = y1; cx = x; cy = y; prev = 'T';
    } else if (c.type === 'C') {
      const x1 = R(c.x1) + OX, y1 = R(c.y1) + OY, x2 = R(c.x2) + OX, y2 = R(c.y2) + OY, x = R(c.x) + OX, y = R(c.y) + OY;
      out += 'c' + joinNums([fmtT(x1 - cx), fmtT(y1 - cy), fmtT(x2 - cx), fmtT(y2 - cy), fmtT(x - cx), fmtT(y - cy)]);
      cx = x; cy = y; prev = 'C';
    } else if (c.type === 'Z') {
      if (first) continue;
      out += 'z'; cx = sx; cy = sy; prev = 'Z';
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// TypeEngine — outlined text runs with per-file glyph reuse (<defs> + <use>)
// ---------------------------------------------------------------------------
const ID_ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const ID_ALNUM = ID_ALPHA + '0123456789';
function glyphId(i) {
  if (i < ID_ALPHA.length) return ID_ALPHA[i];
  const j = i - ID_ALPHA.length;
  return ID_ALPHA[Math.floor(j / ID_ALNUM.length)] + ID_ALNUM[j % ID_ALNUM.length];
}

class TypeEngine {
  constructor() { this.runs = []; }

  /** Register a text run; returns a placeholder replaced in finalize(). */
  add(str, font, size, x, y, fill, o = {}) {
    const anchor = o.anchor || 'start';
    const tracking = o.tracking || 0;
    const width = measure(str, { font, size, tracking });
    const start = x - (anchor === 'middle' ? width / 2 : anchor === 'end' ? width : 0);
    const f = loadFont(font);
    const opts = tracking ? { kerning: false, letterSpacing: tracking / size } : {};
    const glyphs = [];
    f.forEachGlyph(str, start, 0, size, opts, (glyph, gx) => {
      if (!glyph) return;
      if (!glyph.index) throw new Error(`Missing glyph "${String.fromCodePoint(...(glyph.unicodes || [63]))}" in ${font} (run: ${str})`);
      if (glyph.path && glyph.path.commands && glyph.path.commands.length) glyphs.push({ font, size, glyph, gx });
    });
    const idx = this.runs.length;
    this.runs.push({ glyphs, y, fill, fo: o.fo, stroke: o.stroke, attrs: o.attrs, cls: o.cls });
    return '\uE000' + idx + '\uE001';
  }

  /** Emit glyph <defs> + replace run placeholders in body. Returns { defs, body }. */
  finalize(body) {
    const counts = new Map();
    for (const r of this.runs) for (const g of r.glyphs) {
      const k = g.font + '|' + g.size + '|' + g.glyph.index;
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    const ids = new Map();
    const dCache = new Map();
    const dFor = (g) => {
      const k = g.font + '|' + g.size + '|' + g.glyph.index;
      if (!dCache.has(k)) dCache.set(k, serializeCommands(g.glyph.getPath(0, 0, g.size).commands, 0, 0));
      return dCache.get(k);
    };
    let seq = 0, defs = '';
    for (const r of this.runs) for (const g of r.glyphs) {
      const k = g.font + '|' + g.size + '|' + g.glyph.index;
      if (ids.has(k)) continue;
      if (counts.get(k) >= 2) {
        const id = glyphId(seq++);
        ids.set(k, id);
        defs += `<path id="${id}" d="${dFor(g)}"/>`;
      }
    }

    const rendered = this.runs.map((r) => {
      if (!r.glyphs.length) return '';
      let inner = '';
      for (const g of r.glyphs) {
        const k = g.font + '|' + g.size + '|' + g.glyph.index;
        const id = ids.get(k);
        if (id) inner += `<use href="#${id}" x="${fmtT(Math.round(g.gx * 10))}"/>`;
        else inner += `<path d="${serializeCommands(g.glyph.getPath(0, 0, g.size).commands, g.gx, 0)}"/>`;
      }
      const paint = r.stroke != null
        ? `fill="none" stroke="${r.fill}" stroke-width="${r.stroke}"`
        : `fill="${r.fill}"${r.fo != null ? ` fill-opacity="${r.fo}"` : ''}`;
      return `<g${r.cls ? ` class="${r.cls}"` : ''} ${paint}${r.attrs ? ' ' + r.attrs : ''}${r.y ? ` transform="translate(0 ${n(r.y)})"` : ''}>${inner}</g>`;
    });

    body = body.replace(/\uE000(\d+)\uE001/g, (_, i) => rendered[+i]);
    return { defs, body };
  }
}

function svgDoc(w, h, title, body, opts = {}) {
  const styleTag = opts.style ? `<style>${opts.style}</style>` : '';
  const defsTag = opts.defs ? `<defs>${opts.defs}</defs>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title>${styleTag}${defsTag}${body}</svg>\n`;
}

// ---------------------------------------------------------------------------
// Shared motifs + Ember Field ambient + motion helpers
// ---------------------------------------------------------------------------
const tw = (str, font, size, tracking = 0) => measure(str, { font, size, tracking });

const TINT_LIGHT = { color: '#f2f0eb', opacity: 0.5 };
/**
 * ONE FIELD ambient slice: transparent (page shows through), feathered top + bottom,
 * no vignette; light theme gets a soft paper tint for white GitHub backgrounds.
 */
function fx(th, w, h, prefix, o = {}) {
  const id = prefix + (th === 'light' ? 'L' : 'D');
  const raw = ambient({
    theme: th, w, h, id,
    transparent: true, vignette: false, feather: 56,
    tint: th === 'light' ? TINT_LIGHT : undefined,
    ...o
  });
  // extra left/right edge fade (engine feathers top/bottom; this fades all four edges)
  const fw = 44, f = (v) => +v.toFixed(4);
  const side =
    `<linearGradient id="${id}-hfg" x1="0" y1="0" x2="1" y2="0">` +
      `<stop offset="0" stop-color="#fff" stop-opacity="0"/>` +
      `<stop offset="${f(fw / w)}" stop-color="#fff" stop-opacity="1"/>` +
      `<stop offset="${f(1 - fw / w)}" stop-color="#fff" stop-opacity="1"/>` +
      `<stop offset="1" stop-color="#fff" stop-opacity="0"/>` +
    `</linearGradient>` +
    `<mask id="${id}-hfm"><rect width="${w}" height="${h}" fill="url(#${id}-hfg)"/></mask>`;
  return side + `<g mask="url(#${id}-hfm)">${raw}</g>`;
}
/** Mask reference for the ambient feather gradient (`feather` > 0). */
function fgm(prefix, th) {
  return `url(#${prefix}${th === 'light' ? 'L' : 'D'}-fgm)`;
}

const CAP_CACHE = new Map();
/** Cap height in px of a font at a size (bbox probe on "H"). */
function capH(fontKey, size) {
  let r = CAP_CACHE.get(fontKey);
  if (r == null) {
    const b = loadFont(fontKey).getPath('H', 0, 0, 100).getBoundingBox();
    r = -b.y1 / 100;
    CAP_CACHE.set(fontKey, r);
  }
  return r * size;
}

/** Smooth periodic waveform hairline path (phase-shift safe for seamless CSS loops). */
function waveD(x0, x1, step, cy, amp, period, phase) {
  const pts = [];
  for (let x = x0; x <= x1 + 1e-6; x += step) {
    pts.push([x, cy + amp * Math.sin((2 * Math.PI * (x - x0)) / period + phase)]);
  }
  let d = `M${n(pts[0][0])} ${n(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += `Q${n(pts[i][0])} ${n(pts[i][1])} ${n(mx)} ${n(my)}`;
  }
  const last = pts[pts.length - 1];
  return d + `L${n(last[0])} ${n(last[1])}`;
}

/** Vector north-east arrow; tip corner at (tx, ty). */
function arrowNE(tx, ty, size, color, lw) {
  const h = size * 0.74;
  const x = tx - lw * 0.35, y = ty + lw * 0.35;
  const d = `M${n(x - size)} ${n(y + size)}L${n(x)} ${n(y)}M${n(x - h)} ${n(y)}H${n(x)}V${n(y + h)}`;
  return `<path d="${d}" stroke="${color}" stroke-width="${lw}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function hairRect(x, y, w, h, th, op = HAIR) {
  return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${th === 'dark' ? PAPER : INK}" fill-opacity="${op}"/>`;
}

// ---------------------------------------------------------------------------
// Icons / custom glyphs (24×24)
// ---------------------------------------------------------------------------
/**
 * Round + compact a brand-icon path (1 decimal in 24-unit space).
 * Real scanner: arc flags are single digits and may be written without
 * separators (`a.18.18 0 00.18-.18`), so they are read one char at a time.
 */
function optPath(d) {
  let i = 0, out = '', prevNum = false;
  const len = d.length;
  const skipSep = () => { while (i < len && /[\s,]/.test(d[i])) i++; };
  const readNumber = () => {
    skipSep();
    const m = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(d.slice(i));
    if (!m) throw new Error('Bad icon path number at ' + i + ': ' + d.slice(i, i + 24));
    i += m[0].length;
    return parseFloat(m[0]);
  };
  const readFlag = () => {
    skipSep();
    const c = d[i];
    if (c !== '0' && c !== '1') throw new Error('Bad arc flag at ' + i + ': ' + d.slice(i, i + 24));
    i++;
    return c;
  };
  const fmt = (v) => {
    const r = Math.round(v * 10) / 10;
    if (Object.is(r, -0) || r === 0) return '0';
    let s = String(r);
    if (s.startsWith('0.')) s = s.slice(1);
    else if (s.startsWith('-0.')) s = '-' + s.slice(2);
    return s;
  };
  const emitNum = (raw) => {
    const s = fmt(raw);
    if (prevNum && s[0] !== '-') out += ' ';
    out += s;
    prevNum = true;
  };
  const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7 };
  while (true) {
    skipSep();
    if (i >= len) break;
    const c = d[i];
    if (!/[a-zA-Z]/.test(c)) throw new Error('Expected icon path command at ' + i + ': ' + d.slice(i, i + 24));
    out += c;
    prevNum = false;
    i++;
    if (c === 'Z' || c === 'z') continue;
    const upper = c.toUpperCase();
    if (!ARGS[upper]) throw new Error('Unsupported icon path command ' + c);
    while (true) {
      skipSep();
      if (i >= len || /[a-zA-Z]/.test(d[i])) break;
      if (upper === 'A') {
        emitNum(readNumber()); // rx
        emitNum(readNumber()); // ry
        emitNum(readNumber()); // x-axis rotation
        out += ' ' + readFlag() + ' ' + readFlag();
        emitNum(readNumber()); // x
        emitNum(readNumber()); // y
      } else {
        for (let k = 0; k < ARGS[upper]; k++) emitNum(readNumber());
      }
    }
  }
  return out;
}
const ICON_CACHE = new Map();
function iconD(key) {
  if (!ICON_CACHE.has(key)) {
    if (!ICONS[key]) throw new Error(`Missing icon "${key}" in stack-icons.json`);
    ICON_CACHE.set(key, optPath(ICONS[key].path));
  }
  return ICON_CACHE.get(key);
}

/** Text fitted + optically centred inside a small tile (knock-out labels). */
function centeredText(str, fontKey, size, cx, cy, fill) {
  const f = loadFont(fontKey);
  const p = f.getPath(str, 0, 0, size);
  const bb = p.getBoundingBox();
  const d = serializeCommands(p.commands, cx - (bb.x1 + bb.x2) / 2, cy - (bb.y1 + bb.y2) / 2);
  return `<path d="${d}" fill="${fill}"/>`;
}

/** Custom monochrome 24×24 glyphs for items without a brand icon. */
function glyphSVG(kind, accent, bg) {
  switch (kind) {
    case 'windows':
      return `<g fill="${accent}"><rect x="2.4" y="2.4" width="8.6" height="8.6" rx="1.2"/><rect x="13" y="2.4" width="8.6" height="8.6" rx="1.2"/><rect x="2.4" y="13" width="8.6" height="8.6" rx="1.2"/><rect x="13" y="13" width="8.6" height="8.6" rx="1.2"/></g>`;
    case 'pipeline': // Woodpecker / LynxCI — pipeline fast-forward
      return `<path d="M3.2 5.6 10.2 12l-7 6.4M12.2 5.6 19.2 12l-7 6.4" stroke="${accent}" stroke-width="2.9" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'gitops': { // sync loop — arc + tangent arrowhead
      const cx = 12, cy = 12, r = 7.1, a0 = 0.88, a1 = 5.12;
      const p0 = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)];
      const p1 = [cx + r * Math.cos(a1), cy + r * Math.sin(a1)];
      const t = [-Math.sin(a1), Math.cos(a1)];
      const rad = [Math.cos(a1), Math.sin(a1)];
      const tip = [p1[0] + t[0] * 5.3, p1[1] + t[1] * 5.3];
      const base = [p1[0] - t[0] * 0.4, p1[1] - t[1] * 0.4];
      const b1 = [base[0] + rad[0] * 3.9, base[1] + rad[1] * 3.9];
      const b2 = [base[0] - rad[0] * 3.9, base[1] - rad[1] * 3.9];
      return `<path d="M${n(p0[0])} ${n(p0[1])}A${r} ${r} 0 1 1 ${n(p1[0])} ${n(p1[1])}" stroke="${accent}" stroke-width="2.6" stroke-linecap="round"/><path d="M${n(tip[0])} ${n(tip[1])}L${n(b1[0])} ${n(b1[1])}L${n(b2[0])} ${n(b2[1])}Z" fill="${accent}"/>`;
    }
    case 'csharp':
      return `<rect width="24" height="24" rx="5" fill="${accent}"/>` + centeredText('C#', 'geist-700', 13, 12, 12.1, bg);
    case 'cplusplus':
      return `<rect width="24" height="24" rx="5" fill="${accent}"/>` + centeredText('C++', 'geist-700', 10.9, 12, 12.1, bg);
    case 'shield': // WAF policies
      return `<path d="M12 2.3 19.8 5.3v5.9c0 4.9-3.3 8.6-7.8 10.3-4.5-1.7-7.8-5.4-7.8-10.3V5.3z" fill="${accent}"/><path d="M8.1 11.9l2.6 2.6 5.2-5.4" stroke="${bg}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'prompt': // ethical hacking — shell prompt >_
      return `<path d="M4.4 6.6 11 12l-6.6 5.4M13.4 17.4h6.2" stroke="${accent}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  throw new Error('Unknown glyph ' + kind);
}

// ---------------------------------------------------------------------------
// 1) TERMINAL CARD — 1600 × 520
// ---------------------------------------------------------------------------
function terminalSVG(th) {
  const P = THEMES[th];
  const E = new TypeEngine();
  const W = 1600, H = 520;
  const X = 64, Y = 56, CW = 1128, CH = 408, RAD = 20;
  const surface = th === 'light' ? '#111216' : '#16171b';
  const chrome = th === 'light' ? '#18191e' : '#1d1e23';

  const light = th === 'light';
  const style =
    `.cursor{animation:blink 1.12s steps(1,end) infinite}@keyframes blink{0%,55%{opacity:1}56%,100%{opacity:0}}` +
    `.live{animation:pulse 3s ease-in-out infinite}@keyframes pulse{50%{opacity:.5}}` +
    `.tglow{animation:tglow 9s ease-in-out infinite alternate}@keyframes tglow{from{opacity:.55}to{opacity:1}}` +
    `.tscan{animation:tscan 11s linear infinite}@keyframes tscan{from{transform:translateY(-44px)}to{transform:translateY(564px)}}` +
    `@media (prefers-reduced-motion:reduce){.cursor,.live,.tglow,.tscan{animation:none}}`;
  const extraDefs =
    `<filter id="shadow" filterUnits="userSpaceOnUse" x="0" y="0" width="1310" height="560" color-interpolation-filters="sRGB"><feDropShadow dx="0" dy="${light ? 22 : 24}" stdDeviation="${light ? 23 : 26}" flood-color="${light ? '#0d0e11' : '#000000'}" flood-opacity="${light ? 0.22 : 0.62}"/></filter>` +
    `<clipPath id="cardClip"><rect x="${X}" y="${Y}" width="${CW}" height="${CH}" rx="${RAD}"/></clipPath>` +
    `<radialGradient id="tEmber" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff4a1c" stop-opacity="${light ? 0.3 : 0.46}"/><stop offset=".55" stop-color="#ff4a1c" stop-opacity="${light ? 0.1 : 0.16}"/><stop offset="1" stop-color="#ff4a1c" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="tScan" x1="0" y1="0" x2="0" y2="1"><stop offset=".35" stop-color="#ff4a1c" stop-opacity="0"/><stop offset="1" stop-color="#ff4a1c" stop-opacity="${light ? 0.13 : 0.2}"/></linearGradient>` +
    `<linearGradient id="tScanLine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff4a1c" stop-opacity="0"/><stop offset=".22" stop-color="#ff4a1c" stop-opacity="${light ? 0.4 : 0.62}"/><stop offset=".78" stop-color="#ff4a1c" stop-opacity="${light ? 0.4 : 0.62}"/><stop offset="1" stop-color="#ff4a1c" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="tScanH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".16" stop-color="#fff" stop-opacity="1"/><stop offset=".84" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<mask id="tScanM"><rect width="${W}" height="${H}" fill="url(#tScanH)"/></mask>`;

  // ONE FIELD ambient — rich on white (tint + boosted blooms), calm on dark
  let s = fx(th, W, H, 'term', {
    seed: 11, intensity: light ? 1.3 : 1.05, particles: 26,
    blooms: [
      { x: 0.9, y: 0.34, r: 0.5, color: '#ff4a1c', op: light ? 0.22 : 0.26 },
      { x: 0.06, y: 0.92, r: 0.42, color: '#f08a42', op: light ? 0.17 : 0.15 },
      { x: 0.5, y: 0.02, r: 0.36, color: '#ff4a1c', op: light ? 0.12 : 0.13 },
      { x: 0.74, y: 0.98, r: 0.4, color: '#c9320b', op: light ? 0.11 : 0.13 }
    ]
  });
  // vermilion ember glow seeping from behind the card + slow scanline behind the card (both feathered)
  s += `<g mask="${fgm('term', th)}"><ellipse class="tglow" cx="1010" cy="436" rx="560" ry="260" fill="url(#tEmber)"/></g>`;
  s += `<g mask="${fgm('term', th)}"><g mask="url(#tScanM)"><g class="tscan" transform="translate(0 -44)"><rect x="0" y="0" width="${W}" height="40" fill="url(#tScan)"/><rect x="0" y="40" width="${W}" height="1.4" fill="url(#tScanLine)"/></g></g></g>`;

  // card + shadow + chrome + border
  s += `<rect x="${X}" y="${Y}" width="${CW}" height="${CH}" rx="${RAD}" fill="${surface}" filter="url(#shadow)"/>`;
  s += `<g clip-path="url(#cardClip)"><rect x="${X}" y="${Y}" width="${CW}" height="46" fill="${chrome}"/><rect x="${X}" y="102" width="${CW}" height="1" fill="${PAPER}" fill-opacity="0.085"/></g>`;
  s += `<rect x="64.7" y="56.7" width="1126.6" height="406.6" rx="19.3" stroke="${th === 'light' ? '#ffffff' : PAPER}" stroke-opacity="${th === 'light' ? 0.085 : 0.17}" stroke-width="1.4"/>`;

  // chrome
  s += `<circle class="live" cx="95" cy="79.5" r="5.6" fill="${ACC}"/>`;
  s += `<circle cx="117" cy="79.5" r="5.2" fill="${PAPER}" fill-opacity="0.34"/>`;
  s += `<circle cx="139" cy="79.5" r="5.2" fill="${PAPER}" fill-opacity="0.17"/>`;
  s += E.add('sengporkeat — zsh — 80×24', 'mono-500', 14.5, X + CW / 2, Y + 28.7, PAPER, { anchor: 'middle', tracking: 0.2, fo: 0.62 });
  s += E.add('2026', 'mono-500', 12.5, X + CW - 34, Y + 28.2, PAPER, { anchor: 'end', tracking: 1.4, fo: 0.34 });

  // terminal body
  const FS = 22;
  const ADV = tw('0', 'mono-500', FS);
  const tx = 102, y0 = 142.4, LH = 30, STEP = 72;
  const items = [
    { cmd: 'whoami', resp: 'seng porkeat, devops & cloud engineer' },
    { cmd: 'kubectl get focus', resp: 'cloud-native   developer-tools   secure-delivery' },
    { cmd: 'cat now.txt', resp: 'building KubeView, Inko & Nexora' },
    { cmd: 'curl status', resp: 'open to new opportunities', accent: true }
  ];
  const prompt = (b, cmd) => {
    let o = '';
    o += E.add('→', 'mono-700', FS, tx, b, ACC);
    o += E.add('~', 'mono-500', FS, tx + 2 * ADV, b, ACC, { fo: 0.88 });
    o += E.add('$', 'mono-500', FS, tx + 4 * ADV, b, PAPER, { fo: 0.4 });
    if (cmd) o += E.add(cmd, 'mono-400', FS, tx + 6 * ADV, b, PAPER, { fo: 0.78 });
    return o;
  };
  items.forEach((it, i) => {
    const b = y0 + i * STEP;
    s += prompt(b, it.cmd);
    s += it.accent
      ? E.add(it.resp, 'mono-700', FS, tx + 2 * ADV, b + LH, ACC)
      : E.add(it.resp, 'mono-500', FS, tx + 2 * ADV, b + LH, PAPER, { fo: 0.94 });
  });
  const lastB = y0 + items.length * STEP;
  s += prompt(lastB, '');
  s += `<rect class="cursor" x="${n(tx + 4 * ADV + 0.5)}" y="${n(lastB - 18.2)}" width="${n(ADV - 1.2)}" height="25" rx="2.2" fill="${ACC}"/>`;

  // editorial gutter
  const gx = 1252, gr = 1536, gMid = 1394;
  s += hairRect(1224, 56, 1, 408, th);
  s += `<circle cx="1256.6" cy="67" r="4.6" fill="${ACC}"/>`;
  s += E.add('FIG. 03 — WHOAMI', 'mono-700', 13.5, 1272, 71.8, P.ink, { tracking: 1.5 });
  s += hairRect(gx, 88, gr - gx, 1, th);
  const rows = [['UPTIME', '99.99%'], ['EXIT CODE', 'exit 0'], ['REGION', 'Phnom Penh, KH']];
  rows.forEach((r, i) => {
    const top = 88 + i * 48;
    if (i > 0) s += hairRect(gx, top, gr - gx, 1, th);
    s += E.add(r[0], 'mono-700', 13, gx, top + 29.2, P.sec, { tracking: 1.5 });
    s += E.add(r[1], 'mono-500', 16, gr, top + 30.3, P.ink, { anchor: 'end' });
  });
  s += hairRect(gx, 88 + rows.length * 48, gr - gx, 1, th);

  // orbital mark
  const oc = { x: gMid, y: 324, r: 64 };
  const aDot = -0.42, aStart = aDot - 1.75;
  const arcS = [oc.x + Math.cos(aStart) * oc.r, oc.y + Math.sin(aStart) * oc.r];
  const arcE = [oc.x + Math.cos(aDot) * oc.r, oc.y + Math.sin(aDot) * oc.r];
  const a2 = Math.PI - 0.55;
  s += `<circle cx="${oc.x}" cy="${oc.y}" r="${oc.r}" stroke="${P.ink}" stroke-opacity="${HAIR_STRONG}" stroke-width="1.2"/>`;
  s += `<path d="M${oc.x - 7} ${oc.y}h14M${oc.x} ${oc.y - 7}v14" stroke="${P.ink}" stroke-opacity="${HAIR}" stroke-width="1"/>`;
  s += `<path d="M${n(arcS[0])} ${n(arcS[1])}A${oc.r} ${oc.r} 0 0 1 ${n(arcE[0])} ${n(arcE[1])}" stroke="${ACC}" stroke-width="2" stroke-linecap="round"/>`;
  s += `<circle cx="${n(arcE[0])}" cy="${n(arcE[1])}" r="5" fill="${ACC}"/>`;
  s += `<circle cx="${n(oc.x + Math.cos(a2) * oc.r)}" cy="${n(oc.y + Math.sin(a2) * oc.r)}" r="2.6" fill="${P.ink}" fill-opacity="0.55"/>`;
  s += E.add('11.5564° N, 104.9282° E', 'mono-500', 11.5, gMid, 420.5, P.sec, { anchor: 'middle', tracking: 0.8 });
  s += E.add('SIGNAL #FF4A1C', 'mono-700', 11.5, gx, 452.5, P.ink, { tracking: 1.4, fo: 0.82 });
  s += E.add('1600 × 520', 'mono-500', 11.5, gr, 452.5, P.sec, { anchor: 'end', tracking: 1.1 });

  const out = E.finalize(s);
  return svgDoc(W, H, 'Seng Porkeat — operator session terminal', out.body, { defs: extraDefs + out.defs, style });
}

// ---------------------------------------------------------------------------
// 2) SELECTED WORK — 1600 × 800
// ---------------------------------------------------------------------------
const WORK = [
  { idx: '01', name: 'KubeView', tag: 'Kubernetes, in full view.', kind: 'Desktop IDE & operations platform', stack: 'Next.js · Tauri 2 · Rust · Go' },
  { idx: '02', name: 'Inko', tag: 'Ideas, drawn in ink.', kind: 'Local-first whiteboard with live rooms', stack: 'Next.js · React 19 · TypeScript · Excalidraw' },
  { idx: '03', name: 'Nexora', tag: 'Create once. Synchronize everywhere.', kind: 'Secrets & environment config platform', stack: 'Spring Boot 4 · Java 25 · PostgreSQL · Go' },
  { idx: '04', name: 'Orbitask', tag: 'Team boards that move with you.', kind: 'Realtime kanban, sprints & files', stack: 'Next.js 16 · Prisma 6 · PostgreSQL · Keycloak' },
  { idx: '05', name: 'Shachi', tag: 'The command deck for remote Linux.', kind: 'SSH, files, databases & clusters', stack: 'Next.js · Tauri · Rust · TypeScript' },
  { idx: '06', name: 'LynxCI', tag: 'Ship on your own terms.', kind: 'Self-hosted CI/CD engine', stack: 'Go · Vue 3 · TypeScript · SQLite' }
];

function workSVG(th) {
  const P = THEMES[th];
  const E = new TypeEngine();
  const W = 1600, H = 1108;
  const L = 64, R = 1536;
  const light = th === 'light';
  const style = `.arr{animation:nudge 5.6s ease-in-out infinite}@keyframes nudge{0%,64%,100%{transform:translate(0,0)}76%{transform:translate(3px,-3px)}}@media (prefers-reduced-motion:reduce){.arr{animation:none}}`;
  const extraDefs =
    `<linearGradient id="wSpine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff4a1c" stop-opacity="0"/><stop offset=".46" stop-color="#ff4a1c" stop-opacity="${light ? 0.15 : 0.2}"/><stop offset="1" stop-color="#ff4a1c" stop-opacity="0"/></linearGradient>`;

  // ONE FIELD ambient + soft ember wash inset from the left edge (feathered with the field)
  let s = fx(th, W, H, 'work', {
    seed: 23, intensity: light ? 1.3 : 1.05, particles: 34,
    blooms: [
      { x: 0.04, y: 0.3, r: 0.5, color: '#ff4a1c', op: light ? 0.17 : 0.2 },
      { x: 0.88, y: 0.14, r: 0.5, color: '#ff4a1c', op: light ? 0.17 : 0.23 },
      { x: 0.2, y: 0.92, r: 0.48, color: '#f08a42', op: light ? 0.15 : 0.15 },
      { x: 0.72, y: 0.72, r: 0.46, color: '#c9320b', op: light ? 0.09 : 0.12 }
    ]
  });
  s += `<g mask="${fgm('work', th)}"><rect x="0" y="0" width="380" height="${H}" fill="url(#wSpine)"/></g>`;
  // giant outlined watermark behind the lower index rows
  s += E.add('WORK', 'anton', 300, R + 14, 1046, P.ink, {
    anchor: 'end', stroke: 1.7, attrs: `stroke-opacity="${light ? 0.09 : 0.14}" stroke-linejoin="round"`
  });

  // header
  s += `<circle cx="69" cy="67.5" r="5" fill="${ACC}"/>`;
  s += E.add('SELECTED WORK', 'mono-700', 14.5, 86, 72.5, P.ink, { tracking: 2.4 });
  s += E.add('SIX PROJECTS · 2026', 'mono-500', 13, R, 72, P.sec, { anchor: 'end', tracking: 1.6 });
  s += `<rect x="${L}" y="88" width="${R - L}" height="1.5" fill="${P.ink}"/>`;

  const TOP = 88, ROWH = 154;
  for (let i = 0; i < WORK.length; i++) {
    const p = WORK[i];
    const ry = TOP + i * ROWH;
    if (i > 0) s += hairRect(L, ry, R - L, 1, th);
    s += E.add(p.idx, 'anton', 56, L - 1, ry + 85, ACC);
    s += E.add(p.name.toUpperCase(), 'anton', 88, 168, ry + 85, P.ink);
    s += E.add(p.tag, 'geist-600', 24, 170, ry + 126.5, P.ink);
    s += E.add(p.kind, 'geist-500', 21.5, 912, ry + 85, P.sec);
    s += E.add(p.stack, 'mono-500', 15, 912, ry + 126.5, P.sec);
    s += `<g class="arr"${i ? ` style="animation-delay:${i * 0.35}s"` : ''}>${arrowNE(R - 3, ry + 40, 25, ACC, 3.2)}</g>`;
    s += E.add('2026', 'mono-500', 12.5, R, ry + 100, P.sec, { anchor: 'end', tracking: 1.2 });
  }
  const endY = TOP + WORK.length * ROWH; // 1012
  s += `<rect x="${L}" y="${endY}" width="${R - L}" height="1.5" fill="${P.ink}"/>`;

  // footer micro row
  s += E.add('CASE STUDIES — SENGPORKAT.COM/#WORK', 'mono-500', 12, L, endY + 37, P.sec, { tracking: 1.5 });
  s += E.add(`SIGNAL #FF4A1C · 1600 × ${H}`, 'mono-500', 12, R, endY + 37, P.sec, { anchor: 'end', tracking: 1.5 });

  const out = E.finalize(s);
  return svgDoc(W, H, 'Selected work 2026 — six projects: KubeView, Inko, Nexora, Orbitask, Shachi, LynxCI', out.body, { defs: extraDefs + out.defs, style });
}

// ---------------------------------------------------------------------------
// 3) SIGNAL BOARD — 1600 × 400
// ---------------------------------------------------------------------------
const LANGS = [
  { name: 'Python', pct: 33 }, { name: 'TypeScript', pct: 17.2 }, { name: 'JavaScript', pct: 13 },
  { name: 'Jinja', pct: 12.6 }, { name: 'HTML', pct: 8.7 }, { name: 'Go', pct: 5.3 }, { name: 'Java', pct: 3.3 },
  { name: 'HCL', pct: 1.7 }, { name: 'CSS', pct: 1.7 }, { name: 'Shell', pct: 0.8 }, { name: 'Other', pct: 4.6 }
];
const LANG_COLORS = {
  light: { Python: '#ff4a1c', TypeScript: '#0d0e11', JavaScript: '#34363d', Jinja: '#57544e', HTML: '#76726b', Go: '#938e85', Java: '#aba69c', HCL: '#bcb7ac', CSS: '#c8c2b6', Shell: '#d2ccbf' },
  dark: { Python: '#ff4a1c', TypeScript: '#f2f0eb', JavaScript: '#c4c1b9', Jinja: '#9a978f', HTML: '#7a776f', Go: '#65635d', Java: '#55534e', HCL: '#494843', CSS: '#41403b', Shell: '#393833' }
};
const fmtPct = (p) => `${Math.round(p * 10) / 10}%`;

function signalSVG(th) {
  const P = THEMES[th];
  const LC = LANG_COLORS[th];
  const E = new TypeEngine();
  const W = 1600, H = 400;
  const L = 64, R = 1536;
  const BAR_Y = 256, BAR_H = 36, GAP = 2.5, BAR_W = R - L;
  const clipId = 'barclip';

  const light = th === 'light';
  const style =
    `.seg{transform-box:fill-box;transform-origin:left center;animation:segGrow .78s cubic-bezier(.2,.75,.2,1) backwards}@keyframes segGrow{from{transform:scaleX(0)}}` +
    `.segO{animation:fadeIn .45s ease-out .5s backwards}@keyframes fadeIn{from{opacity:0}}` +
    `.live{animation:pulse 3s ease-in-out infinite}@keyframes pulse{50%{opacity:.5}}` +
    `.w1{animation:waveShift 18s linear infinite}.w2{animation:waveShift 11s linear infinite}@keyframes waveShift{to{transform:translateX(-120px)}}` +
    `@media (prefers-reduced-motion:reduce){.seg,.segO,.live,.w1,.w2{animation:none}}`;
  const extraDefs = `<clipPath id="${clipId}"><rect x="${L}" y="${BAR_Y}" width="${BAR_W}" height="${BAR_H}" rx="4"/></clipPath>` +
    `<linearGradient id="sWaveH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".07" stop-color="#fff" stop-opacity="1"/><stop offset=".93" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<mask id="sWaveM"><rect width="${W}" height="${H}" fill="url(#sWaveH)"/></mask>`;

  // ONE FIELD ambient
  let s = fx(th, W, H, 'sig', {
    seed: 31, intensity: light ? 1.25 : 1.0, particles: 24,
    blooms: [
      { x: 0.88, y: 0.26, r: 0.5, color: '#ff4a1c', op: light ? 0.19 : 0.25 },
      { x: 0.05, y: 0.92, r: 0.42, color: '#f08a42', op: light ? 0.16 : 0.15 },
      { x: 0.44, y: -0.06, r: 0.36, color: '#ff4a1c', op: light ? 0.1 : 0.12 },
      { x: 0.64, y: 0.9, r: 0.42, color: '#c9320b', op: light ? 0.1 : 0.11 }
    ]
  });
  // faint animated waveform hairlines behind the bar zone (one period = one loop shift),
  // feathered at the field edges and faded horizontally before the content margins
  s += `<g mask="${fgm('sig', th)}"><g mask="url(#sWaveM)">` +
    `<g class="w1"><path d="${waveD(-120, 1720, 10, 274, 30, 120, 0)}" stroke="${P.ink}" stroke-opacity="${light ? 0.16 : 0.18}" stroke-width="1.2" stroke-linecap="round"/></g>` +
    `<g class="w2"><path d="${waveD(-120, 1720, 10, 274, 20, 120, 2.1)}" stroke="${ACC}" stroke-opacity="${light ? 0.34 : 0.5}" stroke-width="1.2" stroke-linecap="round"/></g>` +
    `</g></g>`;

  // top micro row
  s += `<circle class="live" cx="69" cy="66" r="4.6" fill="${ACC}"/>`;
  s += E.add('SIGNAL', 'mono-700', 14, 83, 71, P.ink, { tracking: 2.4 });
  s += E.add('GITHUB SNAPSHOT — 2026', 'mono-500', 13, R, 70.5, P.sec, { anchor: 'end', tracking: 1.6 });

  // stats
  const stats = [['138', 'PUBLIC REPOSITORIES'], ['5', 'GITHUB STARS'], ['9', 'FOLLOWERS']];
  const statX = [64, 448, 832];
  for (let i = 0; i < stats.length; i++) {
    if (i > 0) s += hairRect(statX[i] - 48, 94, 1, 120, th);
    s += E.add(stats[i][0], 'anton', 106, statX[i] - 2, 184, P.ink);
    s += E.add(stats[i][1], 'mono-700', 14, statX[i], 210, P.sec, { tracking: 1.8 });
  }

  // ALWAYS ON. lockup
  {
    const wDot = tw('.', 'anton', 50);
    const anchor = R - wDot - 0.5;
    s += E.add('ALWAYS ON', 'anton', 50, anchor, 152, P.ink, { anchor: 'end' });
    s += E.add('.', 'anton', 50, anchor, 152, ACC);
    s += E.add('Open-source work, counted in public.', 'geist-500', 15.5, R, 186, P.sec, { anchor: 'end' });
    s += E.add('Repositories, stars and followers on GitHub.', 'geist-500', 15.5, R, 210, P.sec, { anchor: 'end' });
  }

  // language signal
  s += `<rect x="${L}" y="228" width="${BAR_W}" height="1.2" fill="${P.ink}" fill-opacity="${HAIR}"/>`;
  const total = LANGS.reduce((a, l) => a + l.pct, 0);
  const bounds = [L];
  for (const l of LANGS) bounds.push(bounds[bounds.length - 1] + (BAR_W * l.pct) / total);
  bounds[bounds.length - 1] = R;

  const LABEL_BASE = 248;
  for (let i = 0; i < 4; i++) {
    const l = LANGS[i];
    const x = bounds[i] + 2;
    const nameUp = l.name.toUpperCase();
    s += E.add(nameUp, 'mono-700', 13.5, x, LABEL_BASE, P.ink, { tracking: 1.25 });
    const wn = tw(nameUp, 'mono-700', 13.5, 1.25);
    s += E.add(fmtPct(l.pct), 'mono-500', 13.5, x + wn + 9, LABEL_BASE, P.sec, { tracking: 0.3 });
  }
  s += E.add('LANGUAGE SIGNAL — SHARE OF CODE', 'mono-700', 12.5, R, LABEL_BASE, P.sec, { anchor: 'end', tracking: 1.7 });

  // stacked bar
  let bar = '';
  for (let i = 0; i < LANGS.length; i++) {
    const l = LANGS[i];
    const x0 = bounds[i] + (i === 0 ? 0 : GAP / 2);
    const x1 = bounds[i + 1] - (i === LANGS.length - 1 ? 0 : GAP / 2);
    const w = x1 - x0;
    if (l.name === 'Other') {
      let hatch = '';
      for (let k = -BAR_H; k < w + BAR_H; k += 7) hatch += `M${n(x0 + k)} ${BAR_Y + BAR_H}L${n(x0 + k + BAR_H)} ${BAR_Y}`;
      bar += `<g class="segO">` +
        `<path d="${hatch}" stroke="${th === 'dark' ? PAPER : INK}" stroke-opacity="0.42" stroke-width="1.1"/>` +
        `<rect x="${n(x0 + 0.5)}" y="${BAR_Y + 0.5}" width="${n(w - 1)}" height="${BAR_H - 1}" stroke="${th === 'dark' ? PAPER : INK}" stroke-opacity="${HAIR_STRONG}" stroke-width="1"/>` +
        `</g>`;
    } else {
      const delay = (i * 0.055).toFixed(3).replace(/0+$/, '').replace(/\.$/, '') || '0';
      bar += `<rect class="seg" x="${n(x0)}" y="${BAR_Y}" width="${n(w)}" height="${BAR_H}" fill="${LC[l.name]}"${i ? ` style="animation-delay:${delay}s"` : ''}/>`;
    }
  }
  s += `<g clip-path="url(#${clipId})">${bar}</g>`;

  // legend
  const LEG_BASE = 317.5, SW = 9.5;
  const items = LANGS.map((l) => {
    const pctStr = fmtPct(l.pct);
    const wn = tw(l.name, 'mono-500', 13);
    const wp = tw(' ' + pctStr, 'mono-400', 13);
    return { ...l, pctStr, wn, w: SW + 6 + wn + wp };
  });
  const totalW = items.reduce((a, it) => a + it.w, 0);
  const legGap = (BAR_W - totalW) / (items.length - 1);
  let cx = L;
  const swTop = LEG_BASE - (13 * GEIST_CAP) / 2 - SW / 2;
  for (const it of items) {
    if (it.name === 'Other') {
      s += `<rect x="${n(cx + 0.5)}" y="${n(swTop + 0.5)}" width="${SW - 1}" height="${SW - 1}" stroke="${th === 'dark' ? PAPER : INK}" stroke-opacity="${HAIR_STRONG}" stroke-width="1"/>`;
    } else {
      s += `<rect x="${n(cx)}" y="${n(swTop)}" width="${SW}" height="${SW}" fill="${LC[it.name]}"/>`;
    }
    const lx = cx + SW + 6;
    s += E.add(it.name, 'mono-500', 13, lx, LEG_BASE, P.ink);
    s += E.add(' ' + it.pctStr, 'mono-400', 13, lx + it.wn, LEG_BASE, P.sec);
    cx += it.w + legGap;
  }

  // footer
  s += E.add('SOURCE — GITHUB.COM/PORKEAT · SNAPSHOT 2026', 'mono-500', 12, L, 341, P.sec, { tracking: 1.45 });
  s += E.add('SIGNAL #FF4A1C · 1600 × 400', 'mono-500', 12, R, 341, P.sec, { anchor: 'end', tracking: 1.45 });

  const out = E.finalize(s);
  return svgDoc(W, H, 'Signal — GitHub snapshot 2026: 138 public repositories, 5 stars, 9 followers', out.body, { defs: extraDefs + out.defs, style });
}

// ---------------------------------------------------------------------------
// 4) STACK BOARD — 1600 × 720 (new)
// ---------------------------------------------------------------------------
const ICON_MAP = {
  Kubernetes: { icon: 'kubernetes' }, Docker: { icon: 'docker' }, Helm: { icon: 'helm' }, Terraform: { icon: 'terraform' },
  Ansible: { icon: 'ansible' }, 'Argo CD': { icon: 'argo' }, Linux: { icon: 'linux' }, Windows: { glyph: 'windows' },
  'GitHub Actions': { icon: 'githubactions' }, Jenkins: { icon: 'jenkins' }, 'GitLab CI': { icon: 'gitlab' },
  'Woodpecker / LynxCI': { glyph: 'pipeline' }, GitOps: { glyph: 'gitops' }, Prometheus: { icon: 'prometheus' }, Grafana: { icon: 'grafana' },
  TypeScript: { icon: 'typescript' }, 'Next.js': { icon: 'nextdotjs' }, React: { icon: 'react' }, Go: { icon: 'go' },
  Java: { icon: 'openjdk' }, 'Spring Boot': { icon: 'springboot' }, Python: { icon: 'python' }, Rust: { icon: 'rust' },
  Tauri: { icon: 'tauri' }, 'C#': { glyph: 'csharp' }, 'C++': { glyph: 'cplusplus' },
  PostgreSQL: { icon: 'postgresql' }, MongoDB: { icon: 'mongodb' }, 'Keycloak / SSO': { icon: 'keycloak' },
  'HashiCorp Vault': { icon: 'vault' }, 'WAF policies': { glyph: 'shield' }, 'Ethical hacking fundamentals': { glyph: 'prompt' }
};

const STACK_GROUPS = [
  {
    idx: '01', title: 'CLOUD & ORCHESTRATION',
    blurb: ['Clusters, workloads and', 'infrastructure as code.'],
    rows: [
      ['Kubernetes', 'Docker', 'Helm', 'Terraform'],
      ['Ansible', 'Argo CD', 'Linux', 'Windows']
    ]
  },
  {
    idx: '02', title: 'CI/CD & RELIABILITY',
    blurb: ['Pipelines that build, test', 'and deploy on every push.'],
    rows: [
      ['GitHub Actions', 'Jenkins', 'GitLab CI', 'Woodpecker / LynxCI'],
      ['GitOps', 'Prometheus', 'Grafana']
    ]
  },
  {
    idx: '03', title: 'PRODUCT ENGINEERING',
    blurb: ['Typed front ends, services', 'and native shells.'],
    rows: [
      ['TypeScript', 'Next.js', 'React', 'Go', 'Java', 'Spring Boot'],
      ['Python', 'Rust', 'Tauri', 'C#', 'C++']
    ]
  },
  {
    idx: '04', title: 'DATA & SECURITY',
    blurb: ['Storage, identity and secrets', 'with an audit trail.'],
    rows: [
      ['PostgreSQL', 'MongoDB', 'Keycloak / SSO', 'HashiCorp Vault'],
      ['WAF policies', 'Ethical hacking fundamentals']
    ]
  }
];

const CHIP_H = 42, CHIP_R = 21, CHIP_PADL = 14, CHIP_PADR = 18, CHIP_ICON = 21, CHIP_GAP = 9, CHIP_FONT = 20.5;

function stackSVG(th) {
  const P = THEMES[th];
  const E = new TypeEngine();
  const W = 1600, H = 720;
  const L = 64, R = 1536, XR = 524, TOP = 100, ROWH = 131;
  const sc = th === 'dark' ? PAPER : INK;
  const light = th === 'light';

  // ONE FIELD ambient + faint outlined STACK watermark behind the chip rows
  let s = fx(th, W, H, 'stack', {
    seed: 43, intensity: light ? 1.3 : 1.05, particles: 32,
    blooms: [
      { x: 0.9, y: 0.24, r: 0.5, color: '#ff4a1c', op: light ? 0.19 : 0.25 },
      { x: 0.07, y: 0.88, r: 0.45, color: '#f08a42', op: light ? 0.16 : 0.15 },
      { x: 0.32, y: -0.06, r: 0.4, color: '#ff4a1c', op: light ? 0.1 : 0.12 },
      { x: 0.66, y: 0.84, r: 0.44, color: '#c9320b', op: light ? 0.09 : 0.11 }
    ]
  });
  s += E.add('STACK', 'anton', 280, R + 12, 622, P.ink, {
    anchor: 'end', stroke: 1.7, attrs: `stroke-opacity="${light ? 0.08 : 0.13}" stroke-linejoin="round"`
  });

  // header
  s += `<circle cx="69" cy="67.5" r="5" fill="${ACC}"/>`;
  s += E.add('STACK', 'mono-700', 14.5, 86, 72.5, P.ink, { tracking: 2.4 });
  s += E.add('TOOLBOX · 2026', 'mono-500', 13, R, 72, P.sec, { anchor: 'end', tracking: 1.6 });
  s += `<rect x="${L}" y="88" width="${R - L}" height="1.5" fill="${P.ink}"/>`;

  const captionBase = CHIP_H / 2 + (GEIST_CAP * CHIP_FONT) / 2;
  const iconOff = (CHIP_H - CHIP_ICON) / 2;

  for (let g = 0; g < STACK_GROUPS.length; g++) {
    const grp = STACK_GROUPS[g];
    const ry = TOP + g * ROWH;
    if (g > 0) s += hairRect(L, ry, R - L, 1, th);

    // left editorial block
    s += E.add(grp.idx, 'mono-700', 15, L, ry + 24, ACC, { tracking: 2.2 });
    s += E.add(grp.title, 'anton', 38, L, ry + 62.5, P.ink);
    s += E.add(grp.blurb[0], 'geist-500', 19.5, L, ry + 88.5, P.sec);
    s += E.add(grp.blurb[1], 'geist-500', 19.5, L, ry + 113.5, P.sec);

    // chip rows
    for (let r = 0; r < grp.rows.length; r++) {
      let x = XR;
      const y = ry + 19 + r * (CHIP_H + CHIP_GAP);
      for (const label of grp.rows[r]) {
        const spec = ICON_MAP[label];
        if (!spec) throw new Error('No icon mapping for ' + label);
        const w = Math.ceil(CHIP_PADL + CHIP_ICON + CHIP_GAP + tw(label, 'geist-600', CHIP_FONT) + CHIP_PADR);
        s += `<rect x="${n(x + 0.5)}" y="${n(y + 0.5)}" width="${w - 1}" height="${CHIP_H - 1}" rx="${CHIP_R - 0.5}" fill="${P.panel}" stroke="${sc}" stroke-opacity="0.16" stroke-width="1"/>`;
        const ix = x + CHIP_PADL, iy = y + iconOff;
        if (spec.icon) {
          s += `<path transform="translate(${n(ix)} ${n(iy)}) scale(.875)" fill="${ACC}" d="${iconD(spec.icon)}"/>`;
        } else {
          s += `<g transform="translate(${n(ix)} ${n(iy)}) scale(.875)">${glyphSVG(spec.glyph, ACC, P.panel)}</g>`;
        }
        s += E.add(label, 'geist-600', CHIP_FONT, x + CHIP_PADL + CHIP_ICON + CHIP_GAP, y + captionBase, P.ink);
        x += w + CHIP_GAP;
      }
    }
  }
  const endY = TOP + STACK_GROUPS.length * ROWH; // 624
  s += `<rect x="${L}" y="${endY}" width="${R - L}" height="1.5" fill="${P.ink}"/>`;

  // footer
  s += E.add('GITHUB.COM/PORKEAT', 'mono-500', 12, L, 661, P.sec, { tracking: 1.5 });
  s += E.add(`SIGNAL #FF4A1C · 1600 × ${H}`, 'mono-500', 12, R, 661, P.sec, { anchor: 'end', tracking: 1.5 });

  const out = E.finalize(s);
  return svgDoc(W, H, 'Stack — toolbox 2026: cloud, CI/CD, product engineering, data & security', out.body, { defs: out.defs });
}

// ---------------------------------------------------------------------------
// 5) BIO — profile prose typeset as vector (1600 × 340)
// ---------------------------------------------------------------------------
const BIO = {
  p1: [
    'I like the unglamorous parts of software: the pipeline that has to pass, the cluster that has to',
    'stay up, the secret that must never leak, and the interface that keeps it all calm to operate.'
  ],
  p2pre: "I'm ",
  p2bold: 'Seng Porkeat',
  p2post: ' (Alex KGM) — a DevOps & Cloud Engineer and full-stack developer in Phnom Penh.',
  p2l2: 'I build cloud-native platforms, developer tools and secure delivery pipelines.',
  p2l3: 'Currently an IT professional in DevOps at ISTAD and studying MIS at SETEC Institute · ISTAD.'
};

function bioSVG(th) {
  const P = THEMES[th];
  const E = new TypeEngine();
  const W = 1600, H = 340, L = 64;
  const light = th === 'light';

  // quiet ONE FIELD ambient
  let s = fx(th, W, H, 'bio', {
    seed: 71, intensity: light ? 1.2 : 1.0, particles: 16,
    blooms: [
      { x: 0.88, y: 0.2, r: 0.52, color: '#ff4a1c', op: light ? 0.17 : 0.28 },
      { x: 0.06, y: 0.9, r: 0.46, color: '#f08a42', op: light ? 0.14 : 0.15 },
      { x: 0.42, y: -0.04, r: 0.36, color: '#ff4a1c', op: light ? 0.08 : 0.12 },
      { x: 0.64, y: 0.86, r: 0.42, color: '#c9320b', op: light ? 0.07 : 0.11 }
    ]
  });

  // P1 — lead paragraph, slightly larger, 2 balanced lines
  const S1 = 34, y1 = 86, y2 = 134;
  if (tw(BIO.p1[0], 'geist-500', S1) > 1472 || tw(BIO.p1[1], 'geist-500', S1) > 1472) throw new Error('bio P1 line exceeds measure');
  s += E.add(BIO.p1[0], 'geist-500', S1, L, y1, P.ink);
  s += E.add(BIO.p1[1], 'geist-500', S1, L, y2, P.ink);

  // P2 — body copy, "Seng Porkeat" bold, one sentence per line
  const S2 = 30, ya = 190, yb = 232, yc = 274;
  let x = L;
  s += E.add(BIO.p2pre, 'geist-400', S2, x, ya, P.ink);
  x += tw(BIO.p2pre, 'geist-400', S2);
  s += E.add(BIO.p2bold, 'geist-700', S2, x, ya, P.ink);
  x += tw(BIO.p2bold, 'geist-700', S2);
  s += E.add(BIO.p2post, 'geist-400', S2, x, ya, P.ink);
  s += E.add(BIO.p2l2, 'geist-400', S2, L, yb, P.ink);
  s += E.add(BIO.p2l3, 'geist-400', S2, L, yc, P.ink);
  // vermilion end-mark square after the closing line
  const ex = L + tw(BIO.p2l3, 'geist-400', S2) + 14;
  s += `<rect x="${n(ex)}" y="${yc - 8.6}" width="8.6" height="8.6" fill="${ACC}"/>`;

  const out = E.finalize(s);
  const title = BIO.p1.join(' ') + ' ' + BIO.p2pre + BIO.p2bold + BIO.p2post + ' ' + BIO.p2l2 + ' ' + BIO.p2l3;
  return svgDoc(W, H, title, out.body, { defs: out.defs });
}

// ---------------------------------------------------------------------------
// 6) PROFILE FACTS — 1600 × 360 ("At a glance" spec sheet)
// ---------------------------------------------------------------------------
const FACTS = [
  { idx: '01', label: 'BASED IN', value: 'Phnom Penh, Cambodia', meta: '11.5564° N, 104.9282° E' },
  { idx: '02', label: 'STUDYING', value: 'MIS at SETEC Institute · ISTAD' },
  { idx: '03', label: 'FOCUS', value: 'Cloud-native infrastructure · developer tooling · secure delivery' },
  { idx: '04', label: 'STATUS', value: 'Open to new opportunities', meta: 'FULL-TIME · FREELANCE · OPEN SOURCE', status: true }
];

function factsSVG(th) {
  const P = THEMES[th];
  const E = new TypeEngine();
  const W = 1600, H = 360;
  const L = 64, R = 1536;
  const light = th === 'light';
  const style =
    `.live{animation:pulse 3s ease-in-out infinite}@keyframes pulse{50%{opacity:.5}}` +
    `.ping{transform-box:fill-box;transform-origin:center;animation:ping 3s cubic-bezier(.2,.6,.3,1) infinite}@keyframes ping{0%{transform:scale(.8);opacity:.55}70%,100%{transform:scale(2.4);opacity:0}}` +
    `@media (prefers-reduced-motion:reduce){.live,.ping{animation:none}}`;

  // ONE FIELD ambient
  let s = fx(th, W, H, 'facts', {
    seed: 57, intensity: light ? 1.3 : 1.05, particles: 20,
    blooms: [
      { x: 0.88, y: 0.28, r: 0.54, color: '#ff4a1c', op: light ? 0.2 : 0.27 },
      { x: 0.06, y: 0.9, r: 0.44, color: '#f08a42', op: light ? 0.17 : 0.15 },
      { x: 0.46, y: -0.06, r: 0.36, color: '#ff4a1c', op: light ? 0.1 : 0.13 },
      { x: 0.66, y: 0.86, r: 0.42, color: '#c9320b', op: light ? 0.1 : 0.12 }
    ]
  });

  // header strip
  s += `<circle cx="69" cy="67.5" r="5" fill="${ACC}"/>`;
  s += E.add('AT A GLANCE', 'mono-700', 14.5, 86, 72.5, P.ink, { tracking: 2.4 });
  s += E.add('FIG. 04 — FACTS', 'mono-500', 13, R, 72, P.sec, { anchor: 'end', tracking: 1.6 });
  s += `<rect x="${L}" y="88" width="${R - L}" height="1.5" fill="${P.ink}"/>`;

  // 4-row editorial spec sheet
  const TOP = 88, ROWH = 46;
  const capIdx = capH('anton', 28), capVal = capH('anton', 36), capMon = capH('mono-700', 19);
  FACTS.forEach((f, i) => {
    const ry = TOP + i * ROWH;
    const mid = ry + ROWH / 2;
    if (i > 0) s += hairRect(L, ry, R - L, 1, th);
    s += E.add(f.idx, 'anton', 28, L, mid + capIdx / 2, ACC);
    s += E.add(f.label, 'mono-700', 19, 136, mid + capMon / 2, P.sec, { tracking: 1.9 });
    if (f.status) {
      s += `<circle class="ping" cx="307" cy="${mid}" r="6.5" fill="none" stroke="${ACC}" stroke-width="1.4" opacity="0.4"/>`;
      s += `<circle class="live" cx="307" cy="${mid}" r="6.5" fill="${ACC}"/>`;
    }
    s += E.add(f.value.toUpperCase(), 'anton', 36, 330, mid + capVal / 2, P.ink);
    if (f.meta) s += E.add(f.meta, 'mono-500', 19, R, mid + capMon / 2, P.sec, { anchor: 'end', tracking: 0.8 });
  });
  const endY = TOP + FACTS.length * ROWH; // 272
  s += `<rect x="${L}" y="${endY}" width="${R - L}" height="1.5" fill="${P.ink}"/>`;

  // footer
  s += E.add('GITHUB.COM/PORKEAT', 'mono-500', 12, L, 305, P.sec, { tracking: 1.5 });
  s += E.add(`SIGNAL #FF4A1C · 1600 × ${H}`, 'mono-500', 12, R, 305, P.sec, { anchor: 'end', tracking: 1.45 });

  const out = E.finalize(s);
  return svgDoc(W, H, 'At a glance — based in Phnom Penh, Cambodia (11.5564° N, 104.9282° E); studying MIS at SETEC Institute · ISTAD; focus cloud-native infrastructure, developer tooling and secure delivery; open to new opportunities, full-time, freelance and open source.', out.body, { defs: out.defs, style });
}

// ---------------------------------------------------------------------------
// 7) LINK CHIPS — theme-neutral ink pills (44px tall) with sheen + ember glow
// ---------------------------------------------------------------------------
/** Simplified oni-mask mark adapted from the portfolio icon (24×24 space). */
function oniGlyph() {
  return `<g transform="translate(12 12) scale(.82) translate(-24 -24.6)">` +
    `<path d="M12.8 12.3H35.2L38 21L33.7 29.2L24 36.9L14.3 29.2L10 21Z" fill="${PAPER}"/>` +
    `<path d="M13.5 19.7 18.8 22.6 24 20.4 29.2 22.6 34.5 19.7" stroke="${ACC}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M24 23.9l2.8 2.8-2.8 2.8-2.8-2.8z" fill="${ACC}"/>` +
    `</g>`;
}

/** Custom 24×24 vermilion glyphs for the project / link chips. */
function chipGlyph(kind, paint) {
  const st = `stroke="${paint}" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
  switch (kind) {
    case 'kubeview': { // helm wheel — ring, 7 spokes, hub
      let spokes = '';
      for (let k = 0; k < 7; k++) {
        const a = -Math.PI / 2 + (k * 2 * Math.PI) / 7;
        spokes += `M${n(12 + Math.cos(a) * 3.4)} ${n(12 + Math.sin(a) * 3.4)}L${n(12 + Math.cos(a) * 8.3)} ${n(12 + Math.sin(a) * 8.3)}`;
      }
      return `<circle cx="12" cy="12" r="8.2" ${st} stroke-width="2"/><path d="${spokes}" ${st} stroke-width="1.8"/><circle cx="12" cy="12" r="2.4" fill="${paint}"/>`;
    }
    case 'inko': // ink drop with a soft gloss
      return `<path d="M12 2.6C8.5 7.2 5.4 10.8 5.4 14.3a6.6 6.6 0 0 0 13.2 0c0-3.5-3.1-7.1-6.6-11.7Z" fill="${paint}"/><path d="M9.1 14.6c.2 2 1.5 3.3 3.5 3.6" stroke="#ffb79f" stroke-opacity=".85" stroke-width="1.5" stroke-linecap="round" fill="none"/>`;
    case 'nexora': // hexagon + keyhole (secrets & env config)
      return `<path d="M12 2.5 20.2 7.25v9.5L12 21.5 3.8 16.75v-9.5Z" ${st} stroke-width="2.2"/><circle cx="12" cy="10.7" r="2" fill="${paint}"/><path d="M12 12.6v3.5" ${st} stroke-width="2.2"/>`;
    case 'orbitask': // orbit ring + centre + travelling dot
      return `<ellipse cx="12" cy="12" rx="8.6" ry="4.1" transform="rotate(-26 12 12)" ${st} stroke-width="2"/><circle cx="12" cy="12" r="2.1" fill="${paint}"/><circle cx="15.6" cy="6.9" r="2.3" fill="${paint}"/>`;
    case 'orbitask-live': { // broadcast arcs around a live dot
      const d = 'M8.4 8.4a5.1 5.1 0 0 0 0 7.2M15.6 8.4a5.1 5.1 0 0 1 0 7.2M5.6 5.6a9.1 9.1 0 0 0 0 12.8M18.4 5.6a9.1 9.1 0 0 1 0 12.8';
      return `<circle cx="12" cy="12" r="2.6" fill="${paint}"/><path d="${d}" ${st} stroke-width="2.1"/>`;
    }
    case 'shachi': // command deck terminal window
      return `<rect x="3.2" y="4.4" width="17.6" height="15.2" rx="3.6" ${st} stroke-width="2"/><path d="M7.6 9.3 10.5 11.9 7.6 14.5M12.8 14.8h3.9" ${st} stroke-width="1.9"/>`;
    case 'lynxci': // fast-forward chevrons
      return `<path d="M4.2 6.2 10.2 12l-6 5.8M12.4 6.2 18.4 12l-6 5.8" ${st} stroke-width="2.7"/>`;
    case 'case-studies': // north-east arrow
      return `<path d="M4.6 19.4 19.2 4.8M11 4.8h8.2v8.2" ${st} stroke-width="2.9"/>`;
    case 'cv': // document with text lines
      return `<rect x="5.4" y="2.6" width="13.2" height="18.8" rx="2.8" ${st} stroke-width="2"/><path d="M8.8 8.4h6.4M8.8 12h6.4M8.8 15.6h3.8" ${st} stroke-width="1.9"/>`;
  }
  throw new Error('Unknown chip glyph ' + kind);
}

const LINK_CHIPS = [
  { slug: 'portfolio', label: 'Portfolio', icon: 'oni' },
  { slug: 'email', label: 'Email', icon: 'gmail' },
  { slug: 'telegram', label: 'Telegram', icon: 'telegram' },
  { slug: 'linkedin', label: 'LinkedIn', icon: 'linkedin' },
  { slug: 'facebook', label: 'Facebook', icon: 'facebook' },
  { slug: 'instagram', label: 'Instagram', icon: 'instagram' },
  { slug: 'github', label: 'GitHub', icon: 'github' },
  { slug: 'kubeview', label: 'KubeView', glyph: 'kubeview' },
  { slug: 'inko', label: 'Inko', glyph: 'inko' },
  { slug: 'nexora', label: 'Nexora', glyph: 'nexora' },
  { slug: 'orbitask', label: 'Orbitask', glyph: 'orbitask' },
  { slug: 'orbitask-live', label: 'Orbitask Live', glyph: 'orbitask-live' },
  { slug: 'shachi', label: 'Shachi', glyph: 'shachi' },
  { slug: 'lynxci', label: 'LynxCI', glyph: 'lynxci' },
  { slug: 'case-studies', label: 'Case studies', glyph: 'case-studies' },
  { slug: 'cv', label: 'CV', glyph: 'cv' }
];

function chipSVG(chip) {
  const E = new TypeEngine();
  const H = 44;
  const padL = 15, padR = 18, iconBox = 20, gap = 9, fs = 20;
  const textW = tw(chip.label, 'geist-600', fs);
  const W = Math.ceil(padL + iconBox + gap + textW + padR);
  const ix = padL, iy = (H - iconBox) / 2;
  const ixScale = Math.round((iconBox / 24) * 1000) / 1000;
  const base = H / 2 + (GEIST_CAP * fs) / 2;
  const id = chip.slug;
  const R0 = H / 2 - 0.5;
  const linkedin = chip.icon === 'linkedin';
  const gradientIcon = !linkedin && chip.icon !== 'oni';

  let defs =
    `<linearGradient id="${id}-bg" x2="0" y2="1"><stop stop-color="#1e2026"/><stop offset="1" stop-color="#0b0c0e"/></linearGradient>` +
    `<linearGradient id="${id}-rim" x2="0" y2="1"><stop stop-color="#f2f0eb" stop-opacity=".38"/><stop offset=".5" stop-color="#f2f0eb" stop-opacity=".1"/><stop offset="1" stop-color="#ff4a1c" stop-opacity=".58"/></linearGradient>` +
    `<radialGradient id="${id}-glow"><stop stop-color="#ff4a1c" stop-opacity=".5"/><stop offset=".55" stop-color="#ff4a1c" stop-opacity=".14"/><stop offset="1" stop-color="#ff4a1c" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="${id}-tile" x2="0" y2="1"><stop stop-color="#ff4a1c" stop-opacity=".3"/><stop offset="1" stop-color="#ff4a1c" stop-opacity=".06"/></linearGradient>` +
    `<clipPath id="${id}-clip"><rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="${R0}"/></clipPath>`;
  if (linkedin) {
    defs += `<linearGradient id="${id}-acc" x2="0" y2="1"><stop stop-color="#ff7a48"/><stop offset=".55" stop-color="#ff4a1c"/><stop offset="1" stop-color="#d9360c"/></linearGradient>`;
  } else if (gradientIcon) {
    defs += `<linearGradient id="${id}-ico" x2="0" y2="1"><stop stop-color="#ff7a48"/><stop offset="1" stop-color="#f03c0e"/></linearGradient>`;
  }

  let icon;
  if (chip.icon === 'oni') icon = oniGlyph();
  else if (linkedin) {
    // richer ember tile, slightly enlarged inside the plate
    icon = `<rect width="24" height="24" rx="5.2" fill="url(#${id}-acc)"/>` +
      `<path d="M5.2 1.2H18.8" stroke="#ffffff" stroke-opacity=".32" stroke-linecap="round"/>` +
      centeredText('in', 'geist-700', 14.2, 12, 12.2, '#101114');
  } else if (chip.glyph) icon = chipGlyph(chip.glyph, `url(#${id}-ico)`);
  else icon = `<path fill="url(#${id}-ico)" d="${iconD(chip.icon)}"/>`;

  let s = '';
  // pill body: vertical gradient + inner ember glows + top sheen + gradient rim
  s += `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="${R0}" fill="url(#${id}-bg)"/>`;
  s += `<g clip-path="url(#${id}-clip)">` +
    `<ellipse cx="26" cy="48" rx="84" ry="36" fill="url(#${id}-glow)"/>` +
    `<ellipse cx="${W - 8}" cy="-6" rx="48" ry="22" fill="url(#${id}-glow)" opacity=".5"/>` +
    `<rect x="18" y="1.3" width="${W - 36}" height="1" rx=".5" fill="#ffffff" fill-opacity=".18"/>` +
    `</g>`;
  s += `<rect x=".5" y="0.5" width="${W - 1}" height="${H - 1}" rx="${R0}" fill="none" stroke="url(#${id}-rim)"/>`;
  // warm icon plate
  s += `<rect x="${ix - 3.5}" y="${iy - 3.5}" width="27" height="27" rx="8" fill="url(#${id}-tile)" stroke="#ff4a1c" stroke-opacity=".32"/>`;
  s += `<path d="M${ix + 4} ${iy - 2.3}H${ix + 16}" stroke="#ffffff" stroke-opacity=".26" stroke-linecap="round"/>`;
  // icon
  if (linkedin) s += `<g transform="translate(${ix - 1} ${iy - 1}) scale(${Math.round((22 / 24) * 1000) / 1000})">${icon}</g>`;
  else s += `<g transform="translate(${ix} ${iy}) scale(${ixScale})">${icon}</g>`;
  // label
  s += E.add(chip.label, 'geist-600', fs, ix + iconBox + gap, base, PAPER);

  const out = E.finalize(s);
  return svgDoc(W, H, chip.label, out.body, { defs: defs + out.defs });
}

// ---------------------------------------------------------------------------
// Write everything
// ---------------------------------------------------------------------------
function save(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  const bytes = Buffer.byteLength(content);
  console.log(`${path.relative(ROOT, file).padEnd(36)} ${String(bytes).padStart(7)} bytes  (${(bytes / 1024).toFixed(1)} KB)`);
  return bytes;
}

function main() {
  const sizes = {};
  for (const th of ['light', 'dark']) {
    sizes[`bio-${th}.svg`] = save(path.join(ASSETS, `bio-${th}.svg`), bioSVG(th));
    sizes[`terminal-${th}.svg`] = save(path.join(ASSETS, `terminal-${th}.svg`), terminalSVG(th));
    sizes[`work-${th}.svg`] = save(path.join(ASSETS, `work-${th}.svg`), workSVG(th));
    sizes[`signal-${th}.svg`] = save(path.join(ASSETS, `signal-${th}.svg`), signalSVG(th));
    sizes[`stack-${th}.svg`] = save(path.join(ASSETS, `stack-${th}.svg`), stackSVG(th));
    sizes[`facts-${th}.svg`] = save(path.join(ASSETS, `facts-${th}.svg`), factsSVG(th));
  }
  for (const chip of LINK_CHIPS) {
    sizes[`chips/${chip.slug}.svg`] = save(path.join(CHIPS, `${chip.slug}.svg`), chipSVG(chip));
  }
  console.log(`\nTotal: ${(Object.values(sizes).reduce((a, b) => a + b, 0) / 1024).toFixed(1)} KB across ${Object.keys(sizes).length} files.`);
}

main();
