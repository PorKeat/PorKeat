/**
 * SVG text → vector path helper (for GitHub-safe, font-independent SVG art).
 *
 * GitHub renders README SVG files in an <img> context: external fonts are blocked
 * and inline <text> would fall back to random system fonts. This module converts
 * text runs into outlined <path> data with the exact Signal / Paper typefaces.
 *
 * Usage:
 *   import { textPath, measure, loadFont } from "./lib/svg-text.mjs";
 *   const svg = `<svg ...>${textPath("SENG", { font: "anton", size: 184, x: 64, y: 305, fill: "#0d0e11" })}</svg>`;
 *
 * Font keys: anton | geist-400 | geist-500 | geist-600 | geist-700 | mono-400 | mono-500 | mono-700
 * Coordinates: x = anchor point, y = text baseline (SVG, y grows downward).
 * Glyph notes: anton lacks ↗ ● ○ ; geist lacks ■ □ ; mono lacks ○ — draw those as shapes
 * (<circle>, <rect>, vector arrows) instead of text. Geist + mono include ↗ → · — ° © × •.
 */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const opentype = require("opentype.js");

const HERE = dirname(fileURLToPath(import.meta.url));
const FONT_DIR = join(HERE, "..", "fonts");

const FILES = {
  anton: "Anton-Regular.ttf",
  "geist-400": "Geist-400.ttf",
  "geist-500": "Geist-500.ttf",
  "geist-600": "Geist-600.ttf",
  "geist-700": "Geist-700.ttf",
  "mono-400": "JetBrainsMono-400.ttf",
  "mono-500": "JetBrainsMono-500.ttf",
  "mono-700": "JetBrainsMono-700.ttf",
};

const cache = new Map();

export function loadFont(key) {
  const file = FILES[key];
  if (!file) throw new Error(`Unknown font "${key}". Use: ${Object.keys(FILES).join(", ")}`);
  if (!cache.has(key)) {
    const buf = readFileSync(join(FONT_DIR, file));
    cache.set(key, opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)));
  }
  return cache.get(key);
}

function glyphs(text, font) {
  return Array.from(text);
}

/** Width in px of a text run (kerning-aware when tracking = 0). */
export function measure(text, { font, size, tracking = 0 }) {
  const f = loadFont(font);
  if (!tracking) return f.getAdvanceWidth(text, size);
  let w = 0;
  const chars = glyphs(text, f);
  for (const ch of chars) {
    if (ch === " ") { w += (f.getAdvanceWidth(" ", size)); continue; }
    if (f.charToGlyphIndex(ch) === 0) throw new Error(`Missing glyph "${ch}" in font ${font}`);
    w += f.getAdvanceWidth(ch, size) + tracking;
  }
  return w - tracking;
}

/**
 * Outlined text as an SVG <path> element.
 * @returns {string} `<path ... />`
 */
export function textPath(text, opts) {
  const {
    font,
    size,
    x = 0,
    y = 0,
    fill = "currentColor",
    anchor = "start",
    tracking = 0,
    opacity,
    attrs = "",
  } = opts;
  const f = loadFont(font);
  const width = measure(text, { font, size, tracking });
  const dx = anchor === "middle" ? -width / 2 : anchor === "end" ? -width : 0;

  let d;
  if (!tracking) {
    d = f.getPath(text, 0, 0, size).toPathData(2);
  } else {
    // per-glyph placement for letter-spaced labels
    const parts = [];
    let cursor = 0;
    for (const ch of glyphs(text, f)) {
      if (ch === " ") { cursor += f.getAdvanceWidth(" ", size) + tracking; continue; }
      if (f.charToGlyphIndex(ch) === 0) throw new Error(`Missing glyph "${ch}" in font ${font}`);
      const p = f.getPath(ch, cursor, 0, size).toPathData(2);
      if (p) parts.push(p);
      cursor += f.getAdvanceWidth(ch, size) + tracking;
    }
    d = parts.join(" ");
  }

  const tx = +(x + dx).toFixed(2);
  const ty = +y.toFixed(2);
  const opacityAttr = opacity != null && opacity < 1 ? ` opacity="${opacity}"` : "";
  const extra = attrs ? ` ${attrs}` : "";
  return `<path d="${d}" fill="${fill}" transform="translate(${tx} ${ty})"${opacityAttr}${extra}/>`;
}

/** Convenience: list of available keys. */
export const FONT_KEYS = Object.keys(FILES);
