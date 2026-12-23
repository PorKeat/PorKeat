#!/usr/bin/env node
/**
 * gen-hero.mjs — SIGNAL / PAPER hero + footer generator for PorKeat profile README.
 *
 * Reproducible render: Node + Playwright (Chrome) + HTML canvas + embedded TTFs,
 * exported at 2x and compressed with sharp.
 *
 *   NODE_PATH=/Users/alexkgm/portfoliio/node_modules node tools/gen-hero.mjs
 *
 * Outputs (in assets/):
 *   hero-light.png, hero-dark.png     logical 1600x560  (exported 3200x1120)
 *   footer-light.png, footer-dark.png logical 1600x140  (exported 3200x280)
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const FONT_DIR = path.join(__dirname, "fonts");
const REFS_DIR = path.join(__dirname, "refs");
const ASSETS_DIR = path.join(ROOT, "assets");
const NODE_MODULES = process.env.PORTFOLIO_NODE_MODULES || "/Users/alexkgm/portfoliio/node_modules";
const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const require = createRequire(NODE_MODULES + "/");
const { chromium } = require("playwright-core");
const sharp = require("sharp");

fs.mkdirSync(ASSETS_DIR, { recursive: true });

const fontB64 = (file) => fs.readFileSync(path.join(FONT_DIR, file)).toString("base64");
const iconSvg = fs.readFileSync(path.join(REFS_DIR, "portfolio-icon.svg"));
const iconUri = "data:image/svg+xml;base64," + iconSvg.toString("base64");

const fontCss = `
@font-face{font-family:"Anton";src:url(data:font/ttf;base64,${fontB64("Anton-Regular.ttf")}) format("truetype");font-weight:400;font-style:normal;}
@font-face{font-family:"Geist";src:url(data:font/ttf;base64,${fontB64("Geist.ttf")}) format("truetype");font-weight:100 900;font-style:normal;}
@font-face{font-family:"JBMono";src:url(data:font/ttf;base64,${fontB64("JetBrainsMono.ttf")}) format("truetype");font-weight:100 800;font-style:normal;}
`;

const html = `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
html,body{margin:0;background:#888;}canvas{display:block;}
</style></head><body><canvas id="c"></canvas></body></html>`;

/* ------------------------------------------------------------------ */
/*  In-page drawing code (runs in Chrome, logical coordinates at 1x).  */
/* ------------------------------------------------------------------ */
function pageMain() {
  const W = 1600;
  const FONT_DISPLAY = "Anton";
  const FONT_SANS = "Geist";
  const FONT_MONO = "JBMono";

  const THEMES = {
    light: {
      name: "light",
      bg: "#f2f0eb",
      text: "#0d0e11",
      sub: "#5d5a53",
      accent: "#ff4a1c",
      hair: "rgba(13,14,17,0.14)",
      hairStrong: "rgba(13,14,17,0.34)",
      dotRgb: "13,14,17",
      paper: "#f2f0eb",
    },
    dark: {
      name: "dark",
      bg: "#0d0e11",
      text: "#f2f0eb",
      sub: "#9c9992",
      accent: "#ff4a1c",
      hair: "rgba(242,240,235,0.14)",
      hairStrong: "rgba(242,240,235,0.34)",
      dotRgb: "242,240,235",
      paper: "#f2f0eb",
    },
  };

  /* ---------- helpers ---------- */
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  };
  const rgba = (r, g, b, a) => `rgba(${r},${g},${b},${clamp(a).toFixed(4)})`;

  function setFont(ctx, weight, size, family, style = "") {
    ctx.font = `${style ? style + " " : ""}${weight} ${size}px "${family}"`.trim();
  }

  /** Draw letter-spaced text, returning its width. align: left | right | center */
  function tracked(ctx, text, x, y, tr, align = "left") {
    const chars = Array.from(text);
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const width = widths.reduce((a, b) => a + b, 0) + tr * Math.max(0, chars.length - 1);
    let cx = x;
    if (align === "right") cx = x - width;
    else if (align === "center") cx = x - width / 2;
    const start = cx;
    for (let i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], cx, y);
      cx += widths[i] + tr;
    }
    return { x: start, width, right: start + width };
  }

  function measureTracked(ctx, text, tr) {
    const chars = Array.from(text);
    return chars.reduce((a, ch) => a + ctx.measureText(ch).width, 0) + tr * Math.max(0, chars.length - 1);
  }

  /** Crisp diagonal arrow (NE) drawn as vector strokes. x,y = centre. */
  function arrowNE(ctx, x, y, size, color, lw = 1.5) {
    const h = size / 2;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = "square";
    ctx.lineJoin = "miter";
    ctx.beginPath();
    ctx.moveTo(x - h + lw * 0.2, y + h - lw * 0.2);
    ctx.lineTo(x + h - lw * 0.2, y - h + lw * 0.2);
    ctx.moveTo(x + h - size * 0.62, y - h + lw * 0.2);
    ctx.lineTo(x + h - lw * 0.2, y - h + lw * 0.2);
    ctx.lineTo(x + h - lw * 0.2, y - h + size * 0.62);
    ctx.stroke();
    ctx.restore();
  }

  function arrowRight(ctx, x, y, size, color, lw = 1.5) {
    const h = size / 2;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = "square";
    ctx.lineJoin = "miter";
    ctx.beginPath();
    ctx.moveTo(x - h, y);
    ctx.lineTo(x + h, y);
    ctx.moveTo(x + h - size * 0.42, y - size * 0.42);
    ctx.lineTo(x + h, y);
    ctx.lineTo(x + h - size * 0.42, y + size * 0.42);
    ctx.stroke();
    ctx.restore();
  }

  /** Engineering dot-grid with elliptical falloff toward the edges. */
  function drawDotGrid(ctx, W, H, t, opts) {
    const { gap = 32, originX = 26, originY = 26, cx, cy, rx, ry, alpha, radius = 1.0, edge0 = 0.42, edge1 = 1.0 } = opts;
    ctx.save();
    ctx.fillStyle = `rgb(${t.dotRgb})`;
    const steps = 8; // quantised alpha keeps the palette tight for PNG compression
    for (let gy = originY; gy <= H - 4; gy += gap) {
      for (let gx = originX; gx <= W - 4; gx += gap) {
        const d = Math.hypot((gx - cx) / rx, (gy - cy) / ry);
        const fade = 1 - smooth(edge0, edge1, d);
        if (fade <= 0.02) continue;
        const a = Math.round((alpha * fade) * steps) / steps;
        if (a <= 0) continue;
        ctx.fillStyle = rgba(...t.dotRgb.split(",").map(Number), a);
        ctx.beginPath();
        ctx.arc(gx, gy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** Oni tile mark drawn from the portfolio SVG (transparent padding accounted for). */
  function drawMark(ctx, img, visualX, visualY, visualSize) {
    // The SVG tile spans 44/48 of its viewBox (2px inset on each side).
    const scale = 48 / 44;
    const s = visualSize * scale;
    const off = (2 / 48) * s;
    ctx.drawImage(img, visualX - off, visualY - off, s, s);
  }

  /** Small "+" registration mark. */
  function plusMark(ctx, x, y, r, color, lw = 1) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.lineTo(x + r, y);
    ctx.moveTo(x, y - r);
    ctx.lineTo(x, y + r);
    ctx.stroke();
    ctx.restore();
  }

  /* ---------- shared chrome pieces ---------- */
  function drawFrame(ctx, t, h = 560) {
    // Inset frame (drafting border).
    const x0 = 26, x1 = W - 26, y0 = 26, y1 = h - 26;
    ctx.save();
    ctx.strokeStyle = t.hair;
    ctx.lineWidth = 1;
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    ctx.restore();
    // Corner registration ticks (extend both ways like crop marks).
    const ext = 11;
    ctx.save();
    ctx.strokeStyle = t.hairStrong;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
      ctx.moveTo(x - ext, y);
      ctx.lineTo(x + ext, y);
      ctx.moveTo(x, y - ext);
      ctx.lineTo(x, y + ext);
    }
    ctx.stroke();
    ctx.restore();
  }

  function frameLabel(ctx, t, text, x, y, align, pad = 9) {
    setFont(ctx, 600, 10, FONT_MONO);
    ctx.fillStyle = t.sub;
    ctx.globalAlpha = 0.82;
    const tr = 1.7;
    const w = measureTracked(ctx, text, tr);
    // Knock the frame line out behind the label.
    const bx = align === "left" ? x - pad : x - w - pad;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = t.bg;
    ctx.fillRect(bx, y - 6.5, w + pad * 2, 13);
    ctx.restore();
    ctx.globalAlpha = 0.82;
    tracked(ctx, text, x, y + 3.55, tr, align);
    ctx.globalAlpha = 1;
    return w;
  }

  /* ---------- ORBIT motif ---------- */
  function drawOrbit(ctx, t, { cx, cy, R }) {
    const accent = t.accent;
    const [ar, ag, ab] = [255, 74, 28];

    // Very soft warm bloom behind the orbit (kept restrained, flat-friendly).
    const bloomR = R * 1.28;
    const bloom = ctx.createRadialGradient(cx, cy, R * 0.15, cx, cy, bloomR);
    const bloomPeak = t.name === "light" ? 0.055 : 0.075;
    bloom.addColorStop(0, rgba(ar, ag, ab, bloomPeak));
    bloom.addColorStop(0.62, rgba(ar, ag, ab, bloomPeak * 0.42));
    bloom.addColorStop(1, rgba(ar, ag, ab, 0));
    ctx.save();
    ctx.fillStyle = bloom;
    ctx.beginPath();
    ctx.arc(cx, cy, bloomR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Main orbital ring: tapered vermilion sweep with a quiet gap at the bottom.
    const a0 = 113;
    const a1 = 438;
    const steps = 220;
    ctx.save();
    ctx.lineCap = "butt";
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const tm = (t0 + t1) / 2;
      const env = smooth(0, 0.075, tm) * (1 - smooth(0.925, 1, tm));
      const alpha = 0.94 * env;
      if (alpha < 0.012) continue;
      const s = ((a0 + (a1 - a0) * t0) * Math.PI) / 180;
      const e = ((a0 + (a1 - a0) * t1 + 0.35) * Math.PI) / 180;
      ctx.strokeStyle = rgba(ar, ag, ab, alpha);
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.arc(cx, cy, R, s, e);
      ctx.stroke();
    }
    ctx.restore();

    // Fine outer accent arc over the upper-left shoulder.
    ctx.save();
    const oR = R * 1.082;
    const oSteps = 46;
    for (let i = 0; i < oSteps; i++) {
      const t0 = i / oSteps;
      const t1 = (i + 1) / oSteps;
      const tm = (t0 + t1) / 2;
      const env = smooth(0, 0.2, tm) * (1 - smooth(0.78, 1, tm));
      const alpha = 0.62 * env;
      if (alpha < 0.012) continue;
      const s = ((203 + 62 * t0) * Math.PI) / 180;
      const e = ((203 + 62 * t1 + 0.6) * Math.PI) / 180;
      ctx.strokeStyle = rgba(ar, ag, ab, alpha);
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(cx, cy, oR, s, e);
      ctx.stroke();
    }
    ctx.restore();

    // Secondary hairline arc lower-right, very quiet.
    ctx.save();
    ctx.strokeStyle = rgba(ar, ag, ab, t.name === "light" ? 0.3 : 0.34);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.075, (34 * Math.PI) / 180, (74 * Math.PI) / 180);
    ctx.stroke();
    ctx.restore();

    // Degree ticks around the dial (outside the ring).
    const tickColor = t.name === "light" ? "rgba(13,14,17," : "rgba(242,240,235,";
    ctx.save();
    ctx.lineWidth = 1;
    for (let deg = 0; deg < 360; deg += 15) {
      // skip ticks inside the bottom gap
      if (deg > 86 && deg < 130) continue;
      const rad = (deg * Math.PI) / 180;
      const cardinal = deg % 90 === 0;
      const r0 = R + 6;
      const r1 = R + (cardinal ? 13 : 9.5);
      ctx.strokeStyle = tickColor + (cardinal ? (t.name === "light" ? "0.42" : "0.46") : t.name === "light" ? "0.22" : "0.24") + ")";
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * r0, cy + Math.sin(rad) * r0);
      ctx.lineTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
      ctx.stroke();
    }
    ctx.restore();

    // Inner dotted orbit (with a few "brighter stars").
    const dotR = R * 0.845;
    const n = 58;
    ctx.save();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.19;
      const star = i % 9 === 4;
      ctx.fillStyle = rgba(ar, ag, ab, star ? 0.78 : 0.32);
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * dotR, cy + Math.sin(a) * dotR, star ? 1.7 : 1.0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Solid vermilion satellite on the ring (upper-right).
    const satA = (-33 * Math.PI) / 180;
    const sx = cx + Math.cos(satA) * R;
    const sy = cy + Math.sin(satA) * R;
    const glow = ctx.createRadialGradient(sx, sy, 2, sx, sy, 30);
    glow.addColorStop(0, rgba(ar, ag, ab, t.name === "light" ? 0.3 : 0.42));
    glow.addColorStop(0.45, rgba(ar, ag, ab, t.name === "light" ? 0.11 : 0.16));
    glow.addColorStop(1, rgba(ar, ag, ab, 0));
    ctx.save();
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(sx, sy, 7.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Small ink satellite inside the ring, lower-left (portfolio echo).
    const ix = cx - R * 0.365;
    const iy = cy + R * 0.345;
    ctx.save();
    ctx.fillStyle = t.text;
    ctx.beginPath();
    ctx.arc(ix, iy, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Micro plus marks.
    plusMark(ctx, cx - R * 0.86, cy - R * 0.56, 4.2, rgba(ar, ag, ab, 0.72), 1.1);
    plusMark(ctx, cx + R * 0.78, cy + R * 0.58, 3.6, t.text, 1.0);

    // Centre label lockup: small signal square, label, hairline, hex value.
    {
      ctx.save();
      // tiny vermilion register square
      ctx.fillStyle = accent;
      ctx.fillRect(cx - 2.4, cy - 25, 4.8, 4.8);
      setFont(ctx, 700, 10.5, FONT_MONO);
      ctx.fillStyle = t.text;
      ctx.globalAlpha = 0.86;
      tracked(ctx, "SIGNAL", cx, cy - 2.5, 2.6, "center");
      ctx.globalAlpha = 1;
      ctx.strokeStyle = t.hairStrong;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 14, cy + 5.5);
      ctx.lineTo(cx + 14, cy + 5.5);
      ctx.stroke();
      setFont(ctx, 500, 9.5, FONT_MONO);
      ctx.fillStyle = t.sub;
      tracked(ctx, "#FF4A1C", cx, cy + 20, 1.9, "center");
      ctx.restore();
    }
  }

  /* ================================================================ */
  /*  HERO — 1600 x 560                                                */
  /* ================================================================ */
  function renderHero(themeName, img) {
    const t = THEMES[themeName];
    const H = 560;
    const canvas = document.getElementById("c");
    canvas.width = W * 2;
    canvas.height = H * 2;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";

    // background
    ctx.fillStyle = t.bg;
    ctx.fillRect(0, 0, W, H);

    // engineering dot-grid
    drawDotGrid(ctx, W, H, t, { cx: 800, cy: 280, rx: 900, ry: 368, alpha: themeName === "light" ? 0.17 : 0.15, radius: 1.0, edge0: 0.36, edge1: 0.98 });

    // inset frame with corner registration ticks + labels
    drawFrame(ctx, t, H);
    frameLabel(ctx, t, "FIG. 01 — PROFILE", 48, 26, "left");
    frameLabel(ctx, t, "CANVAS 1600×560", W - 48, 26, "right");
    frameLabel(ctx, t, "SIGNAL #FF4A1C", 48, H - 26, "left");
    frameLabel(ctx, t, "© 2026 SENG PORKEAT", W - 48, H - 26, "right");

    /* ---------- orbit (right) ---------- */
    drawOrbit(ctx, t, { cx: 1368, cy: 264, R: 158 });

    /* ---------- top bar ---------- */
    const TOP_C = 60;
    drawMark(ctx, img, 64, TOP_C - 17, 34);

    // wordmark
    const wmX = 64 + 34 + 13;
    const wmY = TOP_C + 4.85;
    setFont(ctx, 700, 13.5, FONT_MONO);
    ctx.fillStyle = t.text;
    let p = tracked(ctx, "PORKEAT", wmX, wmY, 1.55);
    setFont(ctx, 500, 13.5, FONT_MONO);
    ctx.fillStyle = t.sub;
    p = tracked(ctx, " / PROFILE", p.right, wmY, 1.55);

    // status (right aligned)
    const statusY = TOP_C + 4.55;
    setFont(ctx, 600, 12, FONT_MONO);
    const sysW = measureTracked(ctx, "SYS. ONLINE", 1.55);
    ctx.fillStyle = t.sub;
    ctx.globalAlpha = 0.9;
    tracked(ctx, "SYS. ONLINE", 1536, statusY, 1.55, "right");
    ctx.globalAlpha = 1;

    setFont(ctx, 700, 12.5, FONT_MONO);
    const openW = measureTracked(ctx, "OPEN TO WORK", 1.65);
    const dotR = 4.2;
    const openRight = 1536 - sysW - 27;
    const openStart = openRight - openW;
    const dotX = openStart - 14.5;
    // status dot with a quiet ring
    ctx.save();
    ctx.strokeStyle = rgba(255, 74, 28, themeName === "light" ? 0.38 : 0.44);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(dotX, TOP_C, 7.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = t.accent;
    ctx.beginPath();
    ctx.arc(dotX, TOP_C, dotR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = t.text;
    tracked(ctx, "OPEN TO WORK", openStart, statusY, 1.65);
    // thin divider between statuses
    ctx.save();
    ctx.strokeStyle = t.hair;
    ctx.lineWidth = 1;
    const divX = 1536 - sysW - 13.5;
    ctx.beginPath();
    ctx.moveTo(divX, TOP_C - 6);
    ctx.lineTo(divX, TOP_C + 6);
    ctx.stroke();
    ctx.restore();

    // rule under top bar
    ctx.save();
    ctx.fillStyle = t.hair;
    ctx.fillRect(64, 88, 1536 - 64, 1);
    ctx.restore();

    /* ---------- display name ---------- */
    const NAME_TOP = 104;
    const NAME_SIZE = 184;
    const LEAD = 0.862;
    setFont(ctx, 400, NAME_SIZE, FONT_DISPLAY);
    const mS = ctx.measureText("SENG");
    const mP = ctx.measureText("PORKEAT");
    const capTopAscent = Math.max(mS.actualBoundingBoxAscent, mP.actualBoundingBoxAscent);
    const baseline1 = NAME_TOP + capTopAscent;
    const baseline2 = baseline1 + LEAD * NAME_SIZE;

    // Align the ink edges (not the anchor points) flush to x = 64.
    const xS = 64 + mS.actualBoundingBoxLeft;
    const xP = 64 + mP.actualBoundingBoxLeft;
    ctx.fillStyle = t.text;
    ctx.fillText("SENG", xS, baseline1);
    ctx.fillText("PORKEAT", xP, baseline2);

    const pInkLeft = xP - mP.actualBoundingBoxLeft;
    const pInkRight = xP + mP.actualBoundingBoxRight;
    const nameBottom = baseline2;

    // vermilion full-stop square after PORKEAT
    const sq = 18;
    const sqX = pInkRight + 15;
    const sqY = baseline2 - sq;
    ctx.save();
    ctx.fillStyle = t.accent;
    ctx.fillRect(sqX, sqY, sq, sq);
    ctx.restore();

    /* ---------- role / location row ---------- */
    const roleBase = nameBottom + 34;
    setFont(ctx, 600, 22, FONT_SANS);
    ctx.fillStyle = t.text;
    const roleText = "DevOps & Cloud Engineer";
    ctx.fillText(roleText, 64, roleBase);
    const roleW = ctx.measureText(roleText).width;

    // vertical divider
    const div1X = 64 + roleW + 17;
    ctx.save();
    ctx.fillStyle = t.hairStrong;
    ctx.fillRect(div1X, roleBase - 16, 1, 18);
    ctx.restore();

    setFont(ctx, 500, 22, FONT_SANS);
    ctx.fillStyle = t.sub;
    ctx.fillText("Phnom Penh, Cambodia", div1X + 17, roleBase);

    // right: coordinates + site link (mono, right aligned)
    const monoSize = 14;
    const monoBase = roleBase - 1.6;
    setFont(ctx, 500, monoSize, FONT_MONO);
    ctx.fillStyle = t.sub;
    const coordText = "11.5564° N, 104.9282° E";
    const coordTr = 0.2;
    const coordW = measureTracked(ctx, coordText, coordTr);
    const sepText = "  ·  ";
    const sepW = measureTracked(ctx, sepText, coordTr);
    const siteText = "sengporkeat.com";
    setFont(ctx, 600, monoSize, FONT_MONO);
    const siteW = measureTracked(ctx, siteText, coordTr);
    const arrowS = 11.5;
    const arrowGap = 6;
    const groupW = coordW + sepW + siteW + arrowGap + arrowS;
    const gx = 1536 - groupW;
    setFont(ctx, 500, monoSize, FONT_MONO);
    ctx.fillStyle = t.sub;
    tracked(ctx, coordText, gx, monoBase, coordTr);
    tracked(ctx, sepText, gx + coordW, monoBase, coordTr);
    setFont(ctx, 600, monoSize, FONT_MONO);
    ctx.fillStyle = t.text;
    tracked(ctx, siteText, gx + coordW + sepW, monoBase, coordTr);
    // underline under site link
    ctx.save();
    ctx.fillStyle = t.hairStrong;
    const ux = gx + coordW + sepW;
    ctx.fillRect(ux, monoBase + 5.2, siteW - 2, 1);
    ctx.restore();
    arrowNE(ctx, ux + siteW + arrowGap + arrowS / 2, monoBase - 4.9, arrowS, t.text, 1.6);

    /* ---------- bottom terminal ticker ---------- */
    const ruleY = 478;
    const tickBase = 510;
    ctx.save();
    ctx.fillStyle = t.hair;
    ctx.fillRect(64, ruleY, 1536 - 64, 1);
    ctx.restore();

    const tickSize = 15;
    function tickerPair(x, y, cmd, resp, align = "left") {
      const tr = 0.12;
      const segs = [
        { t: "~ $", w: 700, c: t.accent },
        { t: " " + cmd, w: 700, c: t.text },
        { t: "  →  ", w: 500, c: t.sub, dim: true },
        { t: resp, w: 500, c: t.sub },
      ];
      // measure
      let total = 0;
      for (const s of segs) {
        setFont(ctx, s.w, tickSize, FONT_MONO);
        s.wd = measureTracked(ctx, s.t, tr);
        total += s.wd;
      }
      let cx = align === "right" ? x - total : x;
      for (const s of segs) {
        setFont(ctx, s.w, tickSize, FONT_MONO);
        ctx.fillStyle = s.c;
        ctx.globalAlpha = s.dim ? 0.72 : 1;
        tracked(ctx, s.t, cx, y, tr);
        ctx.globalAlpha = 1;
        cx += s.wd;
      }
      return { x0: align === "right" ? x - total : x, x1: cx, width: total };
    }

    const l = tickerPair(64, tickBase, "whoami", "seng porkeat, devops & cloud engineer");
    // cursor block after left response
    ctx.save();
    ctx.fillStyle = t.accent;
    ctx.fillRect(l.x1 + 5, tickBase - 12.1, 8.2, 14.6);
    ctx.restore();

    tickerPair(1536, tickBase, "kubectl get focus", "cloud-native / developer-tools / secure-delivery", "right");

    return canvas.toDataURL("image/png");
  }

  /* ================================================================ */
  /*  FOOTER — 1600 x 140                                              */
  /* ================================================================ */
  function renderFooter(themeName, img) {
    const t = THEMES[themeName];
    const H = 140;
    const canvas = document.getElementById("c");
    canvas.width = W * 2;
    canvas.height = H * 2;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";

    ctx.fillStyle = t.bg;
    ctx.fillRect(0, 0, W, H);

    drawDotGrid(ctx, W, H, t, { cx: 800, cy: 70, rx: 880, ry: 150, alpha: themeName === "light" ? 0.13 : 0.12, radius: 1.0, edge0: 0.55, edge1: 1.0 });

    const topY = 22;
    const botY = 104;
    const midY = 63;

    // hairlines
    ctx.save();
    ctx.fillStyle = t.hair;
    ctx.fillRect(64, topY, 1536 - 64, 1);
    ctx.fillRect(64, botY, 1536 - 64, 1);
    ctx.restore();
    // small end ticks (drafting echo)
    ctx.save();
    ctx.fillStyle = t.hairStrong;
    for (const x of [64, 1536]) {
      ctx.fillRect(x, topY, 1, 6);
      ctx.fillRect(x, botY - 6, 1, 6);
    }
    ctx.restore();

    /* ---------- main row ---------- */
    drawMark(ctx, img, 64, midY - 15, 30);

    // name
    setFont(ctx, 600, 18.5, FONT_SANS);
    ctx.fillStyle = t.text;
    const nameX = 64 + 30 + 13;
    ctx.fillText("SENG PORKEAT", nameX, midY + 6.75);
    const nameW = ctx.measureText("SENG PORKEAT").width;

    // divider + role
    const dX = nameX + nameW + 16;
    ctx.save();
    ctx.fillStyle = t.hairStrong;
    ctx.fillRect(dX, midY - 9, 1, 18);
    ctx.restore();

    setFont(ctx, 600, 12.5, FONT_MONO);
    ctx.fillStyle = t.sub;
    const roleLabel = "DEVOPS & CLOUD ENGINEER";
    const roleTr = 1.8;
    tracked(ctx, roleLabel, dX + 16, midY + 4.55, roleTr);

    // right meta group
    const metaSize = 13.5;
    const metaBase = midY + 4.92;
    const metaTr = 0.2;
    setFont(ctx, 600, metaSize, FONT_MONO);
    const siteT = "sengporkeat.com";
    const ghT = "github.com/PorKeat";
    setFont(ctx, 500, metaSize, FONT_MONO);
    const coordsT = "11.5564° N · 104.9282° E";
    setFont(ctx, 600, metaSize, FONT_MONO);
    const siteW = measureTracked(ctx, siteT, metaTr);
    const ghW = measureTracked(ctx, ghT, metaTr);
    setFont(ctx, 500, metaSize, FONT_MONO);
    const coordsW = measureTracked(ctx, coordsT, metaTr);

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

    // item 1: site (vermilion square register)
    ctx.save();
    ctx.fillStyle = t.accent;
    ctx.fillRect(mx, midY - sqSize / 2, sqSize, sqSize);
    ctx.restore();
    setFont(ctx, 600, metaSize, FONT_MONO);
    ctx.fillStyle = t.text;
    tracked(ctx, siteT, mx + sqSize + markerGap, metaBase, metaTr);
    arrowNE(ctx, mx + sqSize + markerGap + siteW + arrowGap + arrowS / 2, metaBase - 4.7, arrowS, t.text, 1.5);
    ctx.save();
    ctx.fillStyle = t.hairStrong;
    ctx.fillRect(mx + sqSize + markerGap, metaBase + 5.4, siteW + arrowGap + arrowS - 1, 1);
    ctx.restore();
    mx += wSite + itemGap;

    // item 2: github (ink square register)
    ctx.save();
    ctx.fillStyle = t.text;
    ctx.fillRect(mx, midY - sqSize / 2, sqSize, sqSize);
    ctx.restore();
    setFont(ctx, 600, metaSize, FONT_MONO);
    ctx.fillStyle = t.text;
    tracked(ctx, ghT, mx + sqSize + markerGap, metaBase, metaTr);
    arrowNE(ctx, mx + sqSize + markerGap + ghW + arrowGap + arrowS / 2, metaBase - 4.7, arrowS, t.text, 1.5);
    ctx.save();
    ctx.fillStyle = t.hairStrong;
    ctx.fillRect(mx + sqSize + markerGap, metaBase + 5.4, ghW + arrowGap + arrowS - 1, 1);
    ctx.restore();
    mx += wGh + itemGap;

    // item 3: coordinates (hollow circle register)
    ctx.save();
    ctx.strokeStyle = t.sub;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(mx + 3.7, midY, 3.7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    setFont(ctx, 500, metaSize, FONT_MONO);
    ctx.fillStyle = t.sub;
    tracked(ctx, coordsT, mx + 7.4 + markerGap, metaBase, metaTr);

    /* ---------- bottom micro row ---------- */
    const microBase = 125.6;
    setFont(ctx, 600, 10, FONT_MONO);
    ctx.fillStyle = t.sub;
    ctx.globalAlpha = 0.85;
    tracked(ctx, "© 2026 SENG PORKEAT", 64, microBase, 1.65);
    tracked(ctx, "FIG. 02 — FOOTER", 800, microBase, 1.65, "center");
    ctx.globalAlpha = 1;

    // right: open to new opportunities with vermilion register
    setFont(ctx, 700, 10, FONT_MONO);
    const oppT = "OPEN TO NEW OPPORTUNITIES";
    const oppW = measureTracked(ctx, oppT, 1.7);
    const oppRight = 1536;
    const oppStart = oppRight - oppW;
    ctx.fillStyle = t.text;
    tracked(ctx, oppT, oppStart, microBase, 1.7);
    ctx.save();
    ctx.fillStyle = t.accent;
    const dot = 5.2;
    ctx.fillRect(oppStart - 12.5, microBase - 5.5, dot, dot);
    ctx.restore();

    return canvas.toDataURL("image/png");
  }

  return { renderHero, renderFooter };
}

/* ------------------------------------------------------------------ */
/*  Node orchestration                                                */
/* ------------------------------------------------------------------ */
/**
 * Re-encode the canvas PNG with sharp (lossless truecolor RGB, no palette
 * quantisation). The clean flat palette + low-noise dot-grid keep files small:
 * heroes ~210–240 KB, footers ~36 KB — comfortably inside the 450 / 150 KB budget.
 */
async function optimizePng(pngBuffer) {
  const full = await sharp(pngBuffer)
    .flatten({ background: "#000000" })
    .removeAlpha()
    .png({ compressionLevel: 9, effort: 10, palette: false, adaptiveFiltering: false })
    .toBuffer();
  return { buffer: full, size: full.length };
}

async function main() {
  const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1 });
  page.on("console", (m) => console.log("[page]", m.text()));
  page.on("pageerror", (e) => console.error("[pageerror]", e.message));
  await page.setContent(html, { waitUntil: "load" });

  await page.evaluate(async ({ iconUri, pageMainSrc }) => {
    // Load every face/weight we draw with, then wait for fonts + icon image.
    const loads = [
      "400 184px Anton",
      "400 100px Anton",
      "500 22px Geist",
      "600 18.5px Geist",
      "600 22px Geist",
      "500 13.5px JBMono",
      "500 14px JBMono",
      "500 15px JBMono",
      "600 10px JBMono",
      "600 12px JBMono",
      "600 12.5px JBMono",
      "600 14px JBMono",
      "600 15px JBMono",
      "700 10px JBMono",
      "700 12.5px JBMono",
      "700 13.5px JBMono",
      "700 15px JBMono",
    ];
    await Promise.all(loads.map((f) => document.fonts.load(f)));
    await document.fonts.ready;
    const img = new Image();
    img.src = iconUri;
    await img.decode();
    window.__oniImg = img;
    const factory = (0, eval)("(" + pageMainSrc + ")");
    window.__draw = factory();
  }, { iconUri, pageMainSrc: pageMain.toString() });

  const jobs = [
    { name: "hero-light.png", fn: "renderHero", theme: "light" },
    { name: "hero-dark.png", fn: "renderHero", theme: "dark" },
    { name: "footer-light.png", fn: "renderFooter", theme: "light" },
    { name: "footer-dark.png", fn: "renderFooter", theme: "dark" },
  ];

  for (const job of jobs) {
    const dataUrl = await page.evaluate(({ fn, theme }) => {
      return window.__draw[fn](theme, window.__oniImg);
    }, job);
    const raw = Buffer.from(dataUrl.split(",")[1], "base64");
    const { buffer } = await optimizePng(raw);
    const outPath = path.join(ASSETS_DIR, job.name);
    fs.writeFileSync(outPath, buffer);
    const meta = await sharp(buffer).metadata();
    console.log(
      `${job.name.padEnd(18)} ${meta.width}x${meta.height}  raw=${(raw.length / 1024).toFixed(0)}KB  final=${(buffer.length / 1024).toFixed(1)}KB  (${buffer.length} bytes)`
    );
  }

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
