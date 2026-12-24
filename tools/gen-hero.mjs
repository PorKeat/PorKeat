#!/usr/bin/env node
/**
 * gen-hero.mjs — SIGNAL / PAPER hero + footer generator (pure vector SVG, no PNG).
 *
 *   node tools/gen-hero.mjs        (from any cwd; paths resolve via import.meta.url)
 *
 * Outputs (in assets/, overwriting existing files of the same name):
 *   hero-light.svg, hero-dark.svg              viewBox 0 0 1600 560  (width 1600 height 560)
 *   footer-light.svg, footer-dark.svg          viewBox 0 0 1600 140  (width 1600 height 140)
 *   chapter-{profile,stack,work,signal}-{light,dark}.svg  viewBox 0 0 1600 130
 *
 * - Every glyph is converted to outlined <path> via ./lib/svg-text.mjs (opentype.js),
 *   so the SVGs render identically inside GitHub's <img> sandbox (zero font deps).
 * - Every board is wrapped in the shared "Ember Field" ambient engine
 *   (./lib/svg-fx.mjs): drifting ember blooms, fine drafting grid, rotating dashed
 *   contour orbits, diagonal light sweep, twinkling particles, speckle, vignette.
 * - Light and dark variants share identical content geometry; only palette differs.
 * - Motion is pure CSS keyframes + transforms inside the SVG (no JS, no SMIL), so
 *   `@media (prefers-reduced-motion: reduce)` freezes every animation cleanly.
 * - The old PNGs are left untouched (another agent cleans them up after verify).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { textPath, measure, loadFont } from "./lib/svg-text.mjs";
import { ambient } from "./lib/svg-fx.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ASSETS_DIR = path.join(ROOT, "assets");
const REFS_DIR = path.join(__dirname, "refs");
fs.mkdirSync(ASSETS_DIR, { recursive: true });

const W = 1600;

/* ------------------------------------------------------------------ */
/*  Small math / markup helpers                                        */
/* ------------------------------------------------------------------ */
const r2 = (n) => {
  const v = Math.round(n * 100) / 100;
  return Object.is(v, -0) ? 0 : v;
};
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const polar = (cx, cy, r, deg) => {
  const a = (deg * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
};
const op = (v) => (v != null && v < 1 ? ` opacity="${r2(v)}"` : "");

/* ------------------------------------------------------------------ */
/*  Palettes (Signal / Paper)                                          */
/* ------------------------------------------------------------------ */
const THEMES = {
  light: {
    key: "light",
    label: "light",
    bg: "#f2f0eb",
    text: "#0d0e11",
    sub: "#5d5a53",
    accent: "#ff4a1c",
    hairRgb: "13,14,17",
    gridAlpha: { hero: 0.17, footer: 0.13 },
    bloomPeak: 0.055,
    satPeak: 0.3,
    satMid: 0.11,
    secondaryArc: 0.3,
    tickCardinal: 0.42,
    tickMinor: 0.22,
    statusRing: 0.38,
  },
  dark: {
    key: "dark",
    label: "dark",
    bg: "#0d0e11",
    text: "#f2f0eb",
    sub: "#9c9992",
    accent: "#ff4a1c",
    hairRgb: "242,240,235",
    gridAlpha: { hero: 0.15, footer: 0.12 },
    bloomPeak: 0.075,
    satPeak: 0.42,
    satMid: 0.16,
    secondaryArc: 0.34,
    tickCardinal: 0.46,
    tickMinor: 0.24,
    statusRing: 0.44,
  },
};

/* ------------------------------------------------------------------ */
/*  Text → path wrappers (svg-text.mjs)                                */
/* ------------------------------------------------------------------ */
const T = (text, opts) => textPath(text, opts);
const M = (text, font, size, tracking = 0) => measure(text, { font, size, tracking });

/** Mono weight mapping: Phase-1 variable weights 600 sit between static 500/700. */
const MONO = {
  label: "mono-500", // frame labels, secondary micro copy
  medium: "mono-500",
  bold: "mono-700", // wordmark, commands, links, status emphasis
};

/* ------------------------------------------------------------------ */
/*  Oni tile mark (embedded from tools/refs/portfolio-icon.svg)        */
/* ------------------------------------------------------------------ */
const iconRaw = fs.readFileSync(path.join(REFS_DIR, "portfolio-icon.svg"), "utf8");
const oniInner = iconRaw
  .replace(/^[\s\S]*?<svg[^>]*>/, "")
  .replace(/<\/svg>\s*$/, "")
  .replace(/id="([^"]+)"/g, 'id="oni-$1"')
  .replace(/url\(#([^)]+)\)/g, "url(#oni-$1)")
  .trim();

/** Place the icon so that its visible 44/48 tile occupies visualX..visualX+size. */
function oni(visualX, visualY, size) {
  const s = size / 44;
  const tx = visualX - 2 * s;
  const ty = visualY - 2 * s;
  return `<g transform="translate(${r2(tx)} ${r2(ty)}) scale(${Number(s.toFixed(6))})">${oniInner}</g>`;
}

/* ------------------------------------------------------------------ */
/*  Vector primitives                                                  */
/* ------------------------------------------------------------------ */
function arrowNE(x, y, size, color, lw) {
  const h = size / 2;
  const e = lw * 0.2;
  const d =
    `M${r2(x - h + e)} ${r2(y + h - e)}L${r2(x + h - e)} ${r2(y - h + e)}` +
    `M${r2(x + h - size * 0.62)} ${r2(y - h + e)}L${r2(x + h - e)} ${r2(y - h + e)}L${r2(x + h - e)} ${r2(y - h + size * 0.62)}`;
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${lw}" stroke-linecap="square" stroke-linejoin="miter"/>`;
}

function plusMark(x, y, r, color, lw, opacity) {
  return `<path d="M${r2(x - r)} ${r2(y)}H${r2(x + r)}M${r2(x)} ${r2(y - r)}V${r2(y + r)}" fill="none" stroke="${color}" stroke-width="${lw}"${op(opacity)}/>`;
}

function arcPath(cx, cy, r, a0, a1) {
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  const sweep = a1 > a0 ? 1 : 0;
  return `M${r2(x0)} ${r2(y0)}A${r2(r)} ${r2(r)} 0 ${large} ${sweep} ${r2(x1)} ${r2(y1)}`;
}

/**
 * Seamless periodic "hairline wave" path (alternating cubic sine bumps).
 * Starts before the canvas and overshoots one wavelength so a translateX(-lambda)
 * loop is seamless inside a faded mask.
 */
function wavePath(y, amp, lambda, phase = 0, x0 = -480, x1 = 1600) {
  const half = lambda / 2;
  const k = (4 / 3) * amp;
  let x = x0 - phase;
  let dir = 1;
  let d = `M${r2(x)} ${r2(y)}`;
  while (x < x1 + lambda) {
    const nx = x + half;
    d += `C${r2(x + half / 4)} ${r2(y + dir * k)} ${r2(x + (3 * half) / 4)} ${r2(y + dir * k)} ${r2(nx)} ${r2(y)}`;
    x = nx;
    dir = -dir;
  }
  return d;
}

/** 0→1 smoothstep grayscale stops (black → white), used inside <mask>s. */
function fadeToWhiteStops() {
  return [
    [0, 0],
    [0.2, 0.104],
    [0.4, 0.352],
    [0.6, 0.648],
    [0.8, 0.896],
    [1, 1],
  ]
    .map(([o, v]) => {
      const g = Math.round(255 * v);
      return `<stop offset="${o}" stop-color="rgb(${g},${g},${g})"/>`;
    })
    .join("");
}

function cornerTicks(x0, y0, x1, y1, ext) {
  const d = [
    [x0, y0],
    [x1, y0],
    [x0, y1],
    [x1, y1],
  ]
    .map(([x, y]) => `M${r2(x - ext)} ${y}H${r2(x + ext)}M${x} ${r2(y - ext)}V${r2(y + ext)}`)
    .join("");
  return d;
}

/* ------------------------------------------------------------------ */
/*  Engineering dot-grid (pattern + elliptical luminance mask)         */
/* ------------------------------------------------------------------ */
function gridDefs(id, { H, cx, cy, rx, ry, color, edge0, edge1 }) {
  const stops = [`<stop offset="0" stop-color="#fff"/>`];
  if (edge0 > 0) stops.push(`<stop offset="${edge0}" stop-color="#fff"/>`);
  const N = 8;
  for (let i = 1; i < N; i++) {
    const u = i / N;
    const off = edge0 + (edge1 - edge0) * u;
    const v = 1 - (u * u * (3 - 2 * u));
    const g = Math.round(255 * v);
    stops.push(`<stop offset="${r2(off)}" stop-color="rgb(${g},${g},${g})"/>`);
  }
  stops.push(`<stop offset="${edge1}" stop-color="#000"/>`);
  if (edge1 < 1) stops.push(`<stop offset="1" stop-color="#000"/>`);
  return {
    defs:
      `<radialGradient id="${id}-fade" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(${cx} ${cy}) scale(${rx} ${ry})">${stops.join("")}</radialGradient>` +
      `<mask id="${id}-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="url(#${id}-fade)"/></mask>` +
      `<pattern id="${id}-dots" width="32" height="32" patternUnits="userSpaceOnUse" x="10" y="10"><circle cx="16" cy="16" r="1" fill="${color}"/></pattern>`,
    rect: (alpha) => `<rect width="${W}" height="${H}" fill="url(#${id}-dots)"${op(alpha)} mask="url(#${id}-mask)"/>`,
  };
}

function frameLabel(t, text, x, y, align) {
  const tr = 1.7;
  const size = 10;
  return T(text, {
    font: MONO.label,
    size,
    x,
    y: r2(y + 3.55),
    fill: t.sub,
    anchor: align === "left" ? "start" : "end",
    tracking: tr,
    opacity: 0.82,
  });
}

/** Luminance mask that cuts clean gaps into a frame line behind its labels. */
function frameGapMask(id, W, H, labels) {
  const holes = labels
    .map((l) => {
      const w = M(l.text, MONO.label, 10, 1.7);
      const gx = l.align === "left" ? l.x - 10 : l.x - w - 10;
      return `<rect x="${r2(gx)}" y="${r2(l.y - 6.5)}" width="${r2(w + 20)}" height="13" fill="#000"/>`;
    })
    .join("");
  return (
    `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}">` +
    `<rect width="${W}" height="${H}" fill="#fff"/>${holes}</mask>`
  );
}

/* ------------------------------------------------------------------ */
/*  HERO — 1600 × 560  (geometry mirrors Phase 1 canvas version)       */
/* ------------------------------------------------------------------ */
const DISPLAY_SIZE = 184;
const anton = loadFont("anton");
const bbS = anton.getPath("SENG", 0, 0, DISPLAY_SIZE).getBoundingBox();
const bbP = anton.getPath("PORKEAT", 0, 0, DISPLAY_SIZE).getBoundingBox();
const HERO_NAME = (() => {
  const capTop = Math.max(-bbS.y1, -bbP.y1);
  const baseline1 = 104 + capTop; // ink top of line 1 at y = 104
  const baseline2 = baseline1 + 0.862 * DISPLAY_SIZE; // portfolio-tight leading
  const xS = 64 - bbS.x1; // ink left edges flush to x = 64
  const xP = 64 - bbP.x1;
  const inkRight = xP + bbP.x2;
  return { baseline1, baseline2, xS, xP, inkRight };
})();

function heroCss(dotX) {
  return `<style><![CDATA[
.sat-orbit,.dial,.dots-orbit,.halo-scan{transform-box:view-box;transform-origin:1368px 264px}
.sat-orbit{animation:pk-orbit 40s linear infinite}
.sat-glow{animation:pk-breathe 5s ease-in-out infinite alternate}
.dial{animation:pk-dial 200s linear infinite}
.dots-orbit{animation:pk-precess 260s linear infinite}
.star{animation:pk-twinkle 4.6s ease-in-out infinite alternate}
.halo{animation:pk-halo 7.5s ease-in-out infinite alternate}
.halo-scan{animation:pk-haloscan 26s linear infinite}
.wave-320{animation:pk-wave320 34s linear infinite}
.wave-240{animation:pk-wave240 26s linear infinite}
.wave-320.rev,.wave-240.rev{animation-direction:reverse}
.pulse{opacity:0;transform-box:view-box;transform-origin:${r2(dotX)}px 60px;animation:pk-pulse 3s cubic-bezier(.2,.6,.3,1) infinite}
.pulse.p2{animation-delay:1.5s}
.cursor{animation:pk-blink 1.1s steps(1,end) infinite}
.scan{transform:translateX(-240px);animation:pk-scan 10s linear infinite}
@keyframes pk-orbit{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
@keyframes pk-dial{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
@keyframes pk-precess{from{transform:rotate(0deg)}to{transform:rotate(-360deg)}}
@keyframes pk-breathe{from{opacity:.72}to{opacity:1}}
@keyframes pk-twinkle{from{opacity:.4}to{opacity:1}}
@keyframes pk-halo{from{opacity:.55}to{opacity:1}}
@keyframes pk-haloscan{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
@keyframes pk-wave320{from{transform:translateX(0)}to{transform:translateX(-320px)}}
@keyframes pk-wave240{from{transform:translateX(0)}to{transform:translateX(-240px)}}
@keyframes pk-pulse{0%{transform:scale(1);opacity:.55}70%{opacity:.08}100%{transform:scale(2.25);opacity:0}}
@keyframes pk-blink{0%,54%{opacity:1}55%,100%{opacity:0}}
@keyframes pk-scan{from{transform:translateX(-240px)}to{transform:translateX(1580px)}}
@media (prefers-reduced-motion:reduce){.sat-orbit,.sat-glow,.dial,.dots-orbit,.star,.halo,.halo-scan,.wave-320,.wave-240,.pulse,.cursor,.scan{animation:none!important}}
]]></style>`;
}

function buildHero(themeName) {
  const t = THEMES[themeName];
  const H = 560;
  const accent = t.accent;
  const hair = `rgb(${t.hairRgb})`;

  /* ---------- orbit geometry ---------- */
  const OCX = 1368;
  const OCY = 264;
  const OR = 158;
  const sat = polar(OCX, OCY, OR, -33);
  const oR = OR * 1.082;
  const sR = OR * 1.075;
  const ringEnd = polar(OCX, OCY, OR, 438);
  const ringStart = polar(OCX, OCY, OR, 113);
  const outerA = polar(OCX, OCY, oR, 203);
  const outerB = polar(OCX, OCY, oR, 265);
  const ringFadeR = r2(OR * ((325 * Math.PI) / 180) * 0.075); // 7.5% of arc length
  const outerFadeR = r2(oR * ((62 * Math.PI) / 180) * 0.2); // 20% of arc length

  const fadeDefs =
    `<radialGradient id="pkFade">${fadeToWhiteStops()}</radialGradient>` +
    `<mask id="pkRingMask" maskUnits="userSpaceOnUse" x="1180" y="80" width="380" height="380">` +
    `<rect x="1180" y="80" width="380" height="380" fill="#fff"/>` +
    `<circle cx="${r2(ringStart[0])}" cy="${r2(ringStart[1])}" r="${ringFadeR}" fill="url(#pkFade)"/>` +
    `<circle cx="${r2(ringEnd[0])}" cy="${r2(ringEnd[1])}" r="${ringFadeR}" fill="url(#pkFade)"/>` +
    `</mask>` +
    `<mask id="pkOuterMask" maskUnits="userSpaceOnUse" x="1180" y="80" width="380" height="380">` +
    `<rect x="1180" y="80" width="380" height="380" fill="#fff"/>` +
    `<circle cx="${r2(outerA[0])}" cy="${r2(outerA[1])}" r="${outerFadeR}" fill="url(#pkFade)"/>` +
    `<circle cx="${r2(outerB[0])}" cy="${r2(outerB[1])}" r="${outerFadeR}" fill="url(#pkFade)"/>` +
    `</mask>`;

  const bloomR = r2(OR * 1.28);
  const bloomDefs =
    `<radialGradient id="pkBloom" gradientUnits="userSpaceOnUse" cx="${OCX}" cy="${OCY}" r="${bloomR}">` +
    `<stop offset="0" stop-color="${accent}" stop-opacity="${t.bloomPeak}"/>` +
    `<stop offset="0.117" stop-color="${accent}" stop-opacity="${t.bloomPeak}"/>` +
    `<stop offset="0.665" stop-color="${accent}" stop-opacity="${r2(t.bloomPeak * 0.42)}"/>` +
    `<stop offset="1" stop-color="${accent}" stop-opacity="0"/>` +
    `</radialGradient>`;

  const satDefs =
    `<radialGradient id="pkSatGlow" gradientUnits="userSpaceOnUse" cx="${r2(sat[0])}" cy="${r2(sat[1])}" r="30">` +
    `<stop offset="0" stop-color="${accent}" stop-opacity="${t.satPeak}"/>` +
    `<stop offset="0.07" stop-color="${accent}" stop-opacity="${t.satPeak}"/>` +
    `<stop offset="0.49" stop-color="${accent}" stop-opacity="${t.satMid}"/>` +
    `<stop offset="1" stop-color="${accent}" stop-opacity="0"/>` +
    `</radialGradient>`;

  const scanDefs =
    `<clipPath id="pkScanClip"><rect x="64" y="477" width="1472" height="2"/></clipPath>` + // rule sits at y = 478
    `<linearGradient id="pkScan" x1="0" y1="0" x2="1" y2="0">` +
    `<stop offset="0" stop-color="${accent}" stop-opacity="0"/>` +
    `<stop offset="0.5" stop-color="${accent}" stop-opacity="0.9"/>` +
    `<stop offset="1" stop-color="${accent}" stop-opacity="0"/>` +
    `</linearGradient>`;

  /* ---------- ticks / dotted orbit ---------- */
  let tickCardinalD = "";
  let tickMinorD = "";
  for (let deg = 0; deg < 360; deg += 15) {
    if (deg > 86 && deg < 130) continue; // quiet gap at the bottom (matches Phase 1)
    const rad = (deg * Math.PI) / 180;
    const cardinal = deg % 90 === 0;
    const r0 = OR + 6;
    const r1 = OR + (cardinal ? 13 : 9.5);
    const seg = `M${r2(OCX + Math.cos(rad) * r0)} ${r2(OCY + Math.sin(rad) * r0)}L${r2(OCX + Math.cos(rad) * r1)} ${r2(OCY + Math.sin(rad) * r1)}`;
    if (cardinal) tickCardinalD += seg;
    else tickMinorD += seg;
  }

  const dotR = OR * 0.845;
  const starDelays = [-0.3, -1.1, -1.9, -2.7, -3.5, -4.3];
  let starIdx = 0;
  const orbitStars = [];
  let orbitDotD = "";
  for (let i = 0; i < 58; i++) {
    const a = (i / 58) * Math.PI * 2 + 0.19;
    const x = r2(OCX + Math.cos(a) * dotR);
    const y = r2(OCY + Math.sin(a) * dotR);
    if (i % 9 === 4) {
      orbitStars.push(
        `<circle class="star" cx="${x}" cy="${y}" r="1.7" fill="${accent}" opacity="0.78" style="animation-delay:${starDelays[starIdx % starDelays.length]}s"/>`
      );
      starIdx++;
    } else {
      // zero-length round-cap segment = 2px dot, far leaner than a <circle>
      orbitDotD += `M${x} ${y}h.01`;
    }
  }

  /* ---------- top bar layout (computed early: pulse CSS needs dotX) ---------- */
  const TOP_C = 60;
  const wmX = 64 + 34 + 13; // 111
  const wmY = TOP_C + 4.85;
  const wmBoldW = M("PORKEAT", MONO.bold, 13.5, 1.55);
  const statusY = TOP_C + 4.55;
  const sysW = M("SYS. ONLINE", MONO.label, 12, 1.55);
  const openW = M("OPEN TO WORK", MONO.bold, 12.5, 1.65);
  const openRight = 1536 - sysW - 27;
  const openStart = openRight - openW;
  const dotX = openStart - 14.5;
  const divX = 1536 - sysW - 13.5;

  /* ---------- name / role layout ---------- */
  const nameBottom = HERO_NAME.baseline2;
  const sq = 18;
  const sqX = HERO_NAME.inkRight + 15;
  const sqY = nameBottom - sq;
  const roleBase = nameBottom + 34;
  const roleText = "DevOps & Cloud Engineer";
  const roleW = M(roleText, "geist-600", 22);
  const div1X = 64 + roleW + 17;
  const monoSize = 14;
  const monoBase = roleBase - 1.6;
  const coordTr = 0.2;
  const coordText = "11.5564° N, 104.9282° E";
  const sepText = "  ·  ";
  const siteText = "sengporkeat.com";
  const coordW = M(coordText, MONO.medium, monoSize, coordTr);
  const sepW = M(sepText, MONO.medium, monoSize, coordTr);
  const siteW = M(siteText, MONO.bold, monoSize, coordTr);
  const arrowS = 11.5;
  const arrowGap = 6;
  const groupW = coordW + sepW + siteW + arrowGap + arrowS;
  const gx = 1536 - groupW;
  const ux = gx + coordW + sepW;

  /* ---------- ticker layout ---------- */
  const ruleY = 478;
  const tickBase = 510;
  const tickTr = 0.12;
  const tickSize = 15;
  function ticker(x, y, cmd, resp, align) {
    const segs = [
      { t: "~ $", font: MONO.bold, fill: accent },
      { t: " " + cmd, font: MONO.bold, fill: t.text },
      { t: "  →  ", font: MONO.medium, fill: t.sub, opacity: 0.72 },
      { t: resp, font: MONO.medium, fill: t.sub },
    ];
    let total = 0;
    for (const s of segs) {
      s.w = M(s.t, s.font, tickSize, tickTr);
      total += s.w;
    }
    let cx = align === "right" ? x - total : x;
    const out = [];
    for (const s of segs) {
      out.push(
        T(s.t, { font: s.font, size: tickSize, x: r2(cx), y, fill: s.fill, tracking: tickTr, opacity: s.opacity })
      );
      cx += s.w;
    }
    return { svg: out.join(""), x0: align === "right" ? x - total : x, x1: cx };
  }
  const tickL = ticker(64, tickBase, "whoami", "seng porkeat, devops & cloud engineer", "left");
  const tickR = ticker(1536, tickBase, "kubectl get focus", "cloud-native / developer-tools / secure-delivery", "right");

  /* ---------- defs ---------- */
  const grid = gridDefs("pkGrid", {
    H,
    cx: 800,
    cy: 280,
    rx: 900,
    ry: 368,
    color: t.text,
    edge0: 0.36,
    edge1: 0.98,
  });

  const defs = [grid.defs, bloomDefs, satDefs, fadeDefs, scanDefs].join("");

  /* ---------- Ember Field ambient backdrop + bespoke hero layers ---------- */
  const isLight = themeName === "light";
  const fx = ambient({
    theme: themeName,
    w: W,
    h: H,
    id: isLight ? "heroL" : "heroD",
    seed: 7,
    intensity: isLight ? 0.88 : 0.98,
    particles: 20,
    grid: true,
    contours: false, // the bespoke orbital ring system is the hero's contour layer
    sweep: true,
    vignette: true,
    speckle: true,
  });

  // radial veil keeps the big name crisp over the atmosphere
  const veilDefs =
    `<radialGradient id="pkVeil" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(430 270) scale(620 320)">` +
    `<stop offset="0" stop-color="${t.bg}" stop-opacity="${isLight ? 0.6 : 0.62}"/>` +
    `<stop offset="0.6" stop-color="${t.bg}" stop-opacity="${isLight ? 0.3 : 0.34}"/>` +
    `<stop offset="1" stop-color="${t.bg}" stop-opacity="0"/>` +
    `</radialGradient>`;

  // pulsing ember halo behind the orbital ring
  const haloDefs =
    `<radialGradient id="pkEmberHalo" gradientUnits="userSpaceOnUse" cx="${OCX}" cy="${OCY}" r="252">` +
    `<stop offset="0" stop-color="${accent}" stop-opacity="${isLight ? 0.09 : 0.17}"/>` +
    `<stop offset="0.55" stop-color="${accent}" stop-opacity="${isLight ? 0.036 : 0.075}"/>` +
    `<stop offset="1" stop-color="${accent}" stop-opacity="0"/>` +
    `</radialGradient>`;

  // halo scanner arcs (rotating comet around the ring, just outside the dial)
  const scanArcs = [
    { r: 179, a0: -150, a1: -86, w: 10, o: isLight ? 0.04 : 0.055 },
    { r: 178.4, a0: -138, a1: -90, w: 3.6, o: isLight ? 0.075 : 0.1 },
    { r: 178, a0: -116, a1: -94, w: 1.4, o: isLight ? 0.42 : 0.55 },
  ]
    .map(
      (s) =>
        `<path d="${arcPath(OCX, OCY, s.r, s.a0, s.a1)}" fill="none" stroke="${accent}" stroke-width="${s.w}" stroke-linecap="round" opacity="${s.o}"/>`
    )
    .join("");

  // flowing wave hairlines above / below the terminal ticker
  const waveDefs =
    `<linearGradient id="pkWaveFade" gradientUnits="userSpaceOnUse" x1="64" y1="0" x2="1536" y2="0">` +
    `<stop offset="0" stop-color="#fff" stop-opacity="0"/>` +
    `<stop offset="0.09" stop-color="#fff" stop-opacity="1"/>` +
    `<stop offset="0.91" stop-color="#fff" stop-opacity="1"/>` +
    `<stop offset="1" stop-color="#fff" stop-opacity="0"/>` +
    `</linearGradient>` +
    `<mask id="pkWaveMask" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="url(#pkWaveFade)"/></mask>`;
  const waveStyles = isLight
    ? { wa: 0.24, wb: 0.12, wc: 0.17, wd: 0.09 }
    : { wa: 0.32, wb: 0.15, wc: 0.23, wd: 0.11 };

  /* ---------- compose body ---------- */
  const out = [];
  out.push(fx);
  out.push(`<ellipse cx="430" cy="270" rx="620" ry="320" fill="url(#pkVeil)"/>`);
  out.push(grid.rect(t.gridAlpha.hero));
  out.push(`<circle class="halo" cx="${OCX}" cy="${OCY}" r="252" fill="url(#pkEmberHalo)"/>`);
  out.push(`<g class="halo-scan">${scanArcs}</g>`);

  /* ===== orbit motif ===== */
  out.push(`<g id="orbit">`);
  out.push(`<circle cx="${OCX}" cy="${OCY}" r="${bloomR}" fill="url(#pkBloom)"/>`);
  // main tapered sweep
  out.push(
    `<path d="${arcPath(OCX, OCY, OR, 113, 438)}" fill="none" stroke="${accent}" stroke-width="2.3" opacity="0.94" mask="url(#pkRingMask)"/>`
  );
  // outer accent arc (upper-left shoulder)
  out.push(
    `<path d="${arcPath(OCX, OCY, oR, 203, 265)}" fill="none" stroke="${accent}" stroke-width="1.25" opacity="0.62" mask="url(#pkOuterMask)"/>`
  );
  // secondary hairline arc (lower-right)
  out.push(
    `<path d="${arcPath(OCX, OCY, sR, 34, 74)}" fill="none" stroke="${accent}" stroke-width="1" stroke-linecap="round" opacity="${t.secondaryArc}"/>`
  );
  // rotating degree-tick dial
  out.push(
    `<g class="dial" fill="none" stroke="${t.text}" stroke-width="1">` +
      `<path d="${tickCardinalD}" opacity="${t.tickCardinal}"/>` +
      `<path d="${tickMinorD}" opacity="${t.tickMinor}"/>` +
      `</g>`
  );
  // precessing inner dotted orbit with twinkling stars
  out.push(
    `<g class="dots-orbit">` +
      `<path d="${orbitDotD}" fill="none" stroke="${accent}" stroke-width="2" stroke-linecap="round" opacity="0.32"/>` +
      orbitStars.join("") +
      `</g>`
  );
  // inked inner satellite (static, portfolio echo)
  out.push(
    `<circle cx="${r2(OCX - OR * 0.365)}" cy="${r2(OCY + OR * 0.345)}" r="2.7" fill="${t.text}"/>`
  );
  // micro plus marks
  out.push(plusMark(OCX - OR * 0.86, OCY - OR * 0.56, 4.2, accent, 1.1, 0.72));
  out.push(plusMark(OCX + OR * 0.78, OCY + OR * 0.58, 3.6, t.text, 1.0));
  // orbiting satellite + glow
  out.push(
    `<g class="sat-orbit">` +
      `<circle class="sat-glow" cx="${r2(sat[0])}" cy="${r2(sat[1])}" r="30" fill="url(#pkSatGlow)"/>` +
      `<circle cx="${r2(sat[0])}" cy="${r2(sat[1])}" r="7.6" fill="${accent}"/>` +
      `</g>`
  );
  // centre lockup
  out.push(`<rect x="${r2(OCX - 2.4)}" y="${OCY - 25}" width="4.8" height="4.8" fill="${accent}"/>`);
  out.push(T("SIGNAL", { font: MONO.bold, size: 10.5, x: OCX, y: OCY - 2.5, fill: t.text, anchor: "middle", tracking: 2.6, opacity: 0.86 }));
  out.push(`<path d="M${OCX - 14} ${OCY + 5.5}H${OCX + 14}" fill="none" stroke="${hair}" stroke-width="1" opacity="0.34"/>`);
  out.push(T("#FF4A1C", { font: MONO.medium, size: 9.5, x: OCX, y: OCY + 20, fill: t.sub, anchor: "middle", tracking: 1.9 }));
  out.push(`</g>`);

  /* ===== ember wave hairlines (ticker zone) ===== */
  out.push(
    `<g mask="url(#pkWaveMask)" fill="none" stroke-linecap="round">` +
      `<g class="wave-320"><path d="${wavePath(489.4, 2.6, 320, 0)}" stroke="${accent}" stroke-width="1" opacity="${waveStyles.wa}"/></g>` +
      `<g class="wave-240"><path d="${wavePath(493.6, 1.9, 240, 60)}" stroke="${t.text}" stroke-width="1" opacity="${waveStyles.wb}"/></g>` +
      `<g class="wave-320 rev"><path d="${wavePath(523.2, 2.4, 320, 140)}" stroke="${accent}" stroke-width="1" opacity="${waveStyles.wc}"/></g>` +
      `<g class="wave-240 rev"><path d="${wavePath(526.8, 1.7, 240, 20)}" stroke="${t.text}" stroke-width="1" opacity="${waveStyles.wd}"/></g>` +
      `</g>`
  );

  /* ===== inset frame + labels (frame line masked around the labels) ===== */
  const heroLabels = [
    { text: "FIG. 01 — PROFILE", x: 48, y: 26, align: "left" },
    { text: "CANVAS 1600×560", x: W - 48, y: 26, align: "right" },
    { text: "SIGNAL #FF4A1C", x: 48, y: H - 26, align: "left" },
    { text: "© 2026 SENG PORKEAT", x: W - 48, y: H - 26, align: "right" },
  ];
  out.push(
    `<g id="frame">` +
      `<rect x="26" y="26" width="1548" height="508" fill="none" stroke="${hair}" stroke-width="1" opacity="0.14" mask="url(#pkFrameMask)"/>` +
      `<path d="${cornerTicks(26, 26, 1574, 534, 11)}" fill="none" stroke="${hair}" stroke-width="1" opacity="0.34"/>` +
      heroLabels.map((l) => frameLabel(t, l.text, l.x, l.y, l.align)).join("") +
      `</g>`
  );

  /* ===== top bar ===== */
  out.push(`<g id="topbar">`);
  out.push(oni(64, TOP_C - 17, 34));
  out.push(T("PORKEAT", { font: MONO.bold, size: 13.5, x: wmX, y: r2(wmY), fill: t.text, tracking: 1.55 }));
  out.push(T(" / PROFILE", { font: MONO.medium, size: 13.5, x: r2(wmX + wmBoldW), y: r2(wmY), fill: t.sub, tracking: 1.55 }));
  // status cluster (right)
  out.push(
    `<circle cx="${r2(dotX)}" cy="${TOP_C}" r="7.4" fill="none" stroke="${accent}" stroke-width="1" opacity="${t.statusRing}"/>` +
      `<circle class="pulse" cx="${r2(dotX)}" cy="${TOP_C}" r="7.4" fill="none" stroke="${accent}" stroke-width="1"/>` +
      `<circle class="pulse p2" cx="${r2(dotX)}" cy="${TOP_C}" r="7.4" fill="none" stroke="${accent}" stroke-width="1"/>` +
      `<circle cx="${r2(dotX)}" cy="${TOP_C}" r="4.2" fill="${accent}"/>`
  );
  out.push(T("OPEN TO WORK", { font: MONO.bold, size: 12.5, x: r2(openStart), y: r2(statusY), fill: t.text, tracking: 1.65 }));
  out.push(`<path d="M${r2(divX)} ${TOP_C - 6}V${TOP_C + 6}" fill="none" stroke="${hair}" stroke-width="1" opacity="0.14"/>`);
  out.push(T("SYS. ONLINE", { font: MONO.medium, size: 12, x: 1536, y: r2(statusY), fill: t.sub, anchor: "end", tracking: 1.55, opacity: 0.9 }));
  out.push(`</g>`);

  // rule under top bar
  out.push(`<rect x="64" y="88" width="1472" height="1" fill="${hair}" opacity="0.14"/>`);

  /* ===== display name ===== */
  out.push(`<g id="name">`);
  out.push(T("SENG", { font: "anton", size: DISPLAY_SIZE, x: r2(HERO_NAME.xS), y: r2(HERO_NAME.baseline1), fill: t.text }));
  out.push(T("PORKEAT", { font: "anton", size: DISPLAY_SIZE, x: r2(HERO_NAME.xP), y: r2(HERO_NAME.baseline2), fill: t.text }));
  out.push(`<rect x="${r2(sqX)}" y="${r2(sqY)}" width="${sq}" height="${sq}" fill="${accent}"/>`);
  out.push(`</g>`);

  /* ===== role / location row ===== */
  out.push(`<g id="role">`);
  out.push(T(roleText, { font: "geist-600", size: 22, x: 64, y: r2(roleBase), fill: t.text }));
  out.push(`<rect x="${r2(div1X)}" y="${r2(roleBase - 16)}" width="1" height="18" fill="${hair}" opacity="0.34"/>`);
  out.push(T("Phnom Penh, Cambodia", { font: "geist-500", size: 22, x: r2(div1X + 17), y: r2(roleBase), fill: t.sub }));
  // right meta (mono)
  out.push(T(coordText, { font: MONO.medium, size: monoSize, x: r2(gx), y: r2(monoBase), fill: t.sub, tracking: coordTr }));
  out.push(T(sepText, { font: MONO.medium, size: monoSize, x: r2(gx + coordW), y: r2(monoBase), fill: t.sub, tracking: coordTr }));
  out.push(T(siteText, { font: MONO.bold, size: monoSize, x: r2(ux), y: r2(monoBase), fill: t.text, tracking: coordTr }));
  out.push(`<rect x="${r2(ux)}" y="${r2(monoBase + 5.2)}" width="${r2(siteW - 2)}" height="1" fill="${hair}" opacity="0.34"/>`);
  out.push(arrowNE(ux + siteW + arrowGap + arrowS / 2, monoBase - 4.9, arrowS, t.text, 1.6));
  out.push(`</g>`);

  /* ===== bottom terminal ticker ===== */
  out.push(`<g id="ticker">`);
  out.push(`<rect x="64" y="${ruleY}" width="1472" height="1" fill="${hair}" opacity="0.14"/>`);
  out.push(
    `<g clip-path="url(#pkScanClip)"><rect class="scan" x="0" y="${r2(ruleY - 0.5)}" width="200" height="1" fill="url(#pkScan)"/></g>`
  );
  out.push(tickL.svg);
  out.push(`<rect class="cursor" x="${r2(tickL.x1 + 5)}" y="${r2(tickBase - 12.1)}" width="8.2" height="14.6" fill="${accent}"/>`);
  out.push(tickR.svg);
  out.push(`</g>`);

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="pkHeroTitle pkHeroDesc">` +
    `<title id="pkHeroTitle">Seng Porkeat — DevOps &amp; Cloud Engineer — Signal / Paper hero (${t.label})</title>` +
    `<desc id="pkHeroDesc">Editorial poster hero: dot-grid paper, inset drafting frame, giant Anton name SENG PORKEAT with a vermilion square stop, animated orbital ring with SIGNAL #FF4A1C lockup, role and location line, and a terminal ticker strip.</desc>` +
    heroCss(dotX) +
    `<defs>${defs}${veilDefs}${haloDefs}${waveDefs}${frameGapMask("pkFrameMask", W, H, heroLabels)}</defs>` +
    out.join("") +
    `</svg>\n`;
  return svg;
}

/* ------------------------------------------------------------------ */
/*  FOOTER — 1600 × 140                                                */
/* ------------------------------------------------------------------ */
function footerCss() {
  return `<style><![CDATA[
.live{animation:pk-live 3.4s ease-in-out infinite}
@keyframes pk-live{0%,100%{opacity:1}50%{opacity:.35}}
@media (prefers-reduced-motion:reduce){.live{animation:none!important}}
]]></style>`;
}

function buildFooter(themeName) {
  const t = THEMES[themeName];
  const H = 140;
  const accent = t.accent;
  const hair = `rgb(${t.hairRgb})`;

  const topY = 22;
  const botY = 104;
  const midY = 63;

  /* ---------- main row layout ---------- */
  const nameX = 64 + 30 + 13; // 107
  const nameW = M("SENG PORKEAT", "geist-600", 18.5);
  const dX = nameX + nameW + 16;
  const roleLabel = "DEVOPS & CLOUD ENGINEER";
  const roleTr = 1.8;

  const metaSize = 13.5;
  const metaBase = midY + 4.92;
  const metaTr = 0.2;
  const siteT = "sengporkeat.com";
  const ghT = "github.com/PorKeat";
  const coordsT = "11.5564° N · 104.9282° E";
  const siteW = M(siteT, MONO.bold, metaSize, metaTr);
  const ghW = M(ghT, MONO.bold, metaSize, metaTr);
  const coordsW = M(coordsT, MONO.medium, metaSize, metaTr);

  const sqSize = 5.6;
  const markerGap = 8;
  const arrowS = 10;
  const arrowGap = 5.5;
  const itemGap = 26;

  const wSite = sqSize + markerGap + siteW + arrowGap + arrowS;
  const wGh = sqSize + markerGap + ghW + arrowGap + arrowS;
  const wCoords = 7.4 + markerGap + coordsW;
  const totalMeta = wSite + itemGap + wGh + itemGap + wCoords;
  let mx = 1536 - totalMeta;

  /* ---------- bottom micro row ---------- */
  const microBase = 125.6;
  const oppT = "OPEN TO NEW OPPORTUNITIES";
  const oppW = M(oppT, MONO.bold, 10, 1.7);
  const oppStart = 1536 - oppW;

  /* ---------- grid ---------- */
  const grid = gridDefs("pkFootGrid", {
    H,
    cx: 800,
    cy: 70,
    rx: 880,
    ry: 150,
    color: t.text,
    edge0: 0.55,
    edge1: 1.0,
  });

  const isLight = themeName === "light";
  const fx = ambient({
    theme: themeName,
    w: W,
    h: H,
    id: isLight ? "footL" : "footD",
    seed: 4,
    intensity: isLight ? 0.85 : 0.92,
    particles: 12,
    grid: false,
    contours: false,
    sweep: true,
    vignette: true,
    speckle: true,
  });

  const out = [];
  out.push(fx);
  out.push(grid.rect(t.gridAlpha.footer));

  /* ---------- hairlines + end ticks ---------- */
  out.push(`<g id="rules">`);
  out.push(`<rect x="64" y="${topY}" width="1472" height="1" fill="${hair}" opacity="0.14"/>`);
  out.push(`<rect x="64" y="${botY}" width="1472" height="1" fill="${hair}" opacity="0.14"/>`);
  out.push(
    `<path d="M64 ${topY}V${topY + 6}M1536 ${topY}V${topY + 6}M64 ${botY - 6}V${botY}M1536 ${botY - 6}V${botY}" fill="none" stroke="${hair}" stroke-width="1" opacity="0.34"/>`
  );
  out.push(`</g>`);

  /* ---------- main row ---------- */
  out.push(`<g id="main">`);
  out.push(oni(64, midY - 15, 30));
  out.push(T("SENG PORKEAT", { font: "geist-600", size: 18.5, x: nameX, y: r2(midY + 6.75), fill: t.text }));
  out.push(`<rect x="${r2(dX)}" y="${midY - 9}" width="1" height="18" fill="${hair}" opacity="0.34"/>`);
  out.push(T(roleLabel, { font: MONO.label, size: 12.5, x: r2(dX + 16), y: r2(midY + 4.55), fill: t.sub, tracking: roleTr }));

  // item 1 — site (vermilion square register)
  out.push(`<rect x="${r2(mx)}" y="${r2(midY - sqSize / 2)}" width="${sqSize}" height="${sqSize}" fill="${accent}"/>`);
  out.push(T(siteT, { font: MONO.bold, size: metaSize, x: r2(mx + sqSize + markerGap), y: r2(metaBase), fill: t.text, tracking: metaTr }));
  out.push(arrowNE(mx + sqSize + markerGap + siteW + arrowGap + arrowS / 2, metaBase - 4.7, arrowS, t.text, 1.5));
  out.push(
    `<rect x="${r2(mx + sqSize + markerGap)}" y="${r2(metaBase + 5.4)}" width="${r2(siteW + arrowGap + arrowS - 1)}" height="1" fill="${hair}" opacity="0.34"/>`
  );
  mx += wSite + itemGap;

  // item 2 — github (ink square register)
  out.push(`<rect x="${r2(mx)}" y="${r2(midY - sqSize / 2)}" width="${sqSize}" height="${sqSize}" fill="${t.text}"/>`);
  out.push(T(ghT, { font: MONO.bold, size: metaSize, x: r2(mx + sqSize + markerGap), y: r2(metaBase), fill: t.text, tracking: metaTr }));
  out.push(arrowNE(mx + sqSize + markerGap + ghW + arrowGap + arrowS / 2, metaBase - 4.7, arrowS, t.text, 1.5));
  out.push(
    `<rect x="${r2(mx + sqSize + markerGap)}" y="${r2(metaBase + 5.4)}" width="${r2(ghW + arrowGap + arrowS - 1)}" height="1" fill="${hair}" opacity="0.34"/>`
  );
  mx += wGh + itemGap;

  // item 3 — coordinates (hollow circle register)
  out.push(`<circle cx="${r2(mx + 3.7)}" cy="${midY}" r="3.7" fill="none" stroke="${t.sub}" stroke-width="1.25"/>`);
  out.push(T(coordsT, { font: MONO.medium, size: metaSize, x: r2(mx + 7.4 + markerGap), y: r2(metaBase), fill: t.sub, tracking: metaTr }));
  out.push(`</g>`);

  /* ---------- bottom micro row ---------- */
  out.push(`<g id="micro">`);
  out.push(T("© 2026 SENG PORKEAT", { font: MONO.label, size: 10, x: 64, y: microBase, fill: t.sub, tracking: 1.65, opacity: 0.85 }));
  out.push(T("FIG. 02 — FOOTER", { font: MONO.label, size: 10, x: 800, y: microBase, fill: t.sub, anchor: "middle", tracking: 1.65, opacity: 0.85 }));
  out.push(T(oppT, { font: MONO.bold, size: 10, x: 1536, y: microBase, fill: t.text, anchor: "end", tracking: 1.7 }));
  out.push(`<rect class="live" x="${r2(oppStart - 12.5)}" y="${r2(microBase - 5.5)}" width="5.2" height="5.2" fill="${accent}"/>`);
  out.push(`</g>`);

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="pkFootTitle pkFootDesc">` +
    `<title id="pkFootTitle">Seng Porkeat — DevOps &amp; Cloud Engineer — footer colophon (${t.label})</title>` +
    `<desc id="pkFootDesc">Footer strip: oni mask mark with SENG PORKEAT and role label, mono links to sengporkeat.com and github.com/PorKeat, coordinates, and an availability register.</desc>` +
    footerCss() +
    `<defs>${grid.defs}</defs>` +
    out.join("") +
    `</svg>\n`
  );
}

/* ------------------------------------------------------------------ */
/*  CHAPTER HEADERS — 1600 × 130                                       */
/* ------------------------------------------------------------------ */
const CHAPTERS = [
  { key: "profile", num: "01", title: "PROFILE", sub: "WHO / WHERE / NOW", status: "OPEN TO WORK", seed: 21 },
  { key: "stack", num: "02", title: "STACK", sub: "TOOLBOX / FOUR LAYERS", status: "IN PRODUCTION", seed: 22 },
  { key: "work", num: "03", title: "SELECTED WORK", sub: "FOUR PROJECTS / 2026", status: "SHIPPED 2026", seed: 23 },
  { key: "signal", num: "04", title: "SIGNAL", sub: "ACTIVITY / LANGUAGE MIX", status: "GITHUB SNAPSHOT", seed: 24 },
];
const CH_H = 130;
const CH_TITLE = 68;
const CH_META = "SIGNAL #FF4A1C · 2026";

function chapterCss(dotX, dotY) {
  return `<style><![CDATA[
.pulse{opacity:0;transform-box:view-box;transform-origin:${r2(dotX)}px ${r2(dotY)}px;animation:pkch-pulse 3s cubic-bezier(.2,.6,.3,1) infinite}
.pulse.p2{animation-delay:1.5s}
@keyframes pkch-pulse{0%{transform:scale(1);opacity:.55}70%{opacity:.08}100%{transform:scale(2.1);opacity:0}}
@media (prefers-reduced-motion:reduce){.pulse{animation:none!important}}
]]></style>`;
}

function buildChapter(themeName, ch) {
  const t = THEMES[themeName];
  const isLight = themeName === "light";
  const H = CH_H;
  const accent = t.accent;
  const hair = `rgb(${t.hairRgb})`;
  const fxId = `ch${ch.num}${isLight ? "L" : "D"}`;

  /* ---------- ambient "Ember Field" strip ---------- */
  const fx = ambient({
    theme: themeName,
    w: W,
    h: H,
    id: fxId,
    seed: ch.seed,
    intensity: isLight ? 0.9 : 1.0,
    particles: 14,
    grid: true,
    gridStep: 40,
    contours: true,
    sweep: true,
    vignette: false,
    speckle: true,
  });

  /* ---------- display lockup (Anton ink-aligned to x=64) ---------- */
  const anton = loadFont("anton");
  const bbIdx = anton.getPath(ch.num, 0, 0, CH_TITLE).getBoundingBox();
  const bbTitle = anton.getPath(ch.title, 0, 0, CH_TITLE).getBoundingBox();
  const capH = Math.max(-bbIdx.y1, -bbTitle.y1);
  const baseline = 65 + capH / 2;
  const idxW = bbIdx.x2 - bbIdx.x1;
  const xIdx = 64 - bbIdx.x1;
  const titleLeft = 64 + idxW + 16;
  const xTitle = titleLeft - bbTitle.x1;
  const titleRight = titleLeft + (bbTitle.x2 - bbTitle.x1);
  const ruleX = titleRight + 26;
  const subX = ruleX + 26;
  const subSize = 12;
  const subTr = 1.9;
  const subBase = 65 + 4.38; // mono cap-centre on y = 65

  /* ---------- right meta lockup ---------- */
  const metaSize = 11.5;
  const metaTr = 1.6;
  const metaBase = 58;
  const statusSize = 12.5;
  const statusTr = 1.65;
  const statusBase = 80;
  const statusW = M(ch.status, MONO.bold, statusSize, statusTr);
  const dotX = 1536 - statusW - 14;
  const dotY = statusBase - 4.56;

  const defs =
    `<radialGradient id="pkchVeil" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(350 65) scale(520 92)">` +
    `<stop offset="0" stop-color="${t.bg}" stop-opacity="${isLight ? 0.55 : 0.58}"/>` +
    `<stop offset="0.62" stop-color="${t.bg}" stop-opacity="${isLight ? 0.28 : 0.32}"/>` +
    `<stop offset="1" stop-color="${t.bg}" stop-opacity="0"/>` +
    `</radialGradient>`;

  const out = [];
  out.push(fx);
  out.push(`<ellipse cx="350" cy="65" rx="520" ry="92" fill="url(#pkchVeil)"/>`);

  /* ---------- mini drafting frame + labels (gaps cut into frame line) ---------- */
  const chLabels = [
    { text: `CH. ${ch.num} — ${ch.title}`, x: 36, y: 14, align: "left" },
    { text: "CANVAS 1600×130", x: 1564, y: 14, align: "right" },
    { text: "11.5564° N · 104.9282° E", x: 36, y: 116, align: "left" },
    { text: `SHEET ${ch.num} / 04`, x: 1564, y: 116, align: "right" },
  ];
  out.push(
    `<g id="ch-frame">` +
      `<rect x="14" y="14" width="1572" height="102" fill="none" stroke="${hair}" stroke-width="1" opacity="0.13" mask="url(#pkchFrameMask)"/>` +
      `<path d="${cornerTicks(14, 14, 1586, 116, 8)}" fill="none" stroke="${hair}" stroke-width="1" opacity="0.32"/>` +
      chLabels.map((l) => frameLabel(t, l.text, l.x, l.y, l.align)).join("") +
      `</g>`
  );

  /* ---------- left: index + title + rule + sub-label ---------- */
  out.push(
    `<g id="ch-title">` +
      T(ch.num, { font: "anton", size: CH_TITLE, x: r2(xIdx), y: r2(baseline), fill: accent }) +
      T(ch.title, { font: "anton", size: CH_TITLE, x: r2(xTitle), y: r2(baseline), fill: t.text }) +
      `<rect x="${r2(ruleX)}" y="46" width="1" height="38" fill="${hair}" opacity="0.34"/>` +
      T(ch.sub, { font: MONO.label, size: subSize, x: r2(subX), y: r2(subBase), fill: t.sub, tracking: subTr }) +
      `</g>`
  );

  /* ---------- right: meta + pulsing status ---------- */
  out.push(
    `<g id="ch-meta">` +
      T(CH_META, { font: MONO.medium, size: metaSize, x: 1536, y: metaBase, fill: t.sub, anchor: "end", tracking: metaTr, opacity: 0.9 }) +
      `<circle cx="${r2(dotX)}" cy="${r2(dotY)}" r="6.4" fill="none" stroke="${accent}" stroke-width="1" opacity="${t.statusRing}"/>` +
      `<circle class="pulse" cx="${r2(dotX)}" cy="${r2(dotY)}" r="6.4" fill="none" stroke="${accent}" stroke-width="1"/>` +
      `<circle class="pulse p2" cx="${r2(dotX)}" cy="${r2(dotY)}" r="6.4" fill="none" stroke="${accent}" stroke-width="1"/>` +
      `<circle cx="${r2(dotX)}" cy="${r2(dotY)}" r="3.6" fill="${accent}"/>` +
      T(ch.status, { font: MONO.bold, size: statusSize, x: 1536, y: statusBase, fill: t.text, anchor: "end", tracking: statusTr }) +
      `</g>`
  );

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="pkchTitle pkchDesc">` +
    `<title id="pkchTitle">Chapter ${ch.num} — ${ch.title} (${t.label})</title>` +
    `<desc id="pkchDesc">Chapter opener strip: vermilion index ${ch.num} and Anton title ${ch.title}, sub-label ${ch.sub}, and right meta ${CH_META} with ${ch.status} status dot.</desc>` +
    chapterCss(dotX, dotY) +
    `<defs>${defs}${frameGapMask("pkchFrameMask", W, H, chLabels)}</defs>` +
    out.join("") +
    `</svg>\n`
  );
}

/* ------------------------------------------------------------------ */
/*  Write outputs                                                      */
/* ------------------------------------------------------------------ */
const jobs = [
  { file: "hero-light.svg", svg: buildHero("light") },
  { file: "hero-dark.svg", svg: buildHero("dark") },
  { file: "footer-light.svg", svg: buildFooter("light") },
  { file: "footer-dark.svg", svg: buildFooter("dark") },
];
for (const ch of CHAPTERS) {
  jobs.push({ file: `chapter-${ch.key}-light.svg`, svg: buildChapter("light", ch) });
  jobs.push({ file: `chapter-${ch.key}-dark.svg`, svg: buildChapter("dark", ch) });
}

for (const { file, svg } of jobs) {
  const outPath = path.join(ASSETS_DIR, file);
  fs.writeFileSync(outPath, svg);
  const bytes = Buffer.byteLength(svg);
  console.log(`${file.padEnd(18)} ${(bytes / 1024).toFixed(1)} KB  (${bytes} bytes)`);
}
