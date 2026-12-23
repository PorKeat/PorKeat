#!/usr/bin/env node
/**
 * Re-theme the GitHub language donut inside a github-profile-3d-contrib SVG
 * so its slices follow the "Signal / Paper" palette (vermilion → warm neutrals).
 *
 * Usage:
 *   node tools/retheme-3d.mjs profile-3d-contrib/profile-signal-light.svg light
 *   node tools/retheme-3d.mjs profile-3d-contrib/profile-signal-dark.svg dark
 *
 * The action regenerates the SVGs daily with GitHub's language colours; the
 * profile-3d workflow calls this script right after generation, and the
 * README's 3D contribution card stays on-palette.
 */
import { readFileSync, writeFileSync } from "node:fs";

const [, , file, theme = "light"] = process.argv;
if (!file) {
  console.error("usage: node tools/retheme-3d.mjs <svg> <light|dark>");
  process.exit(1);
}

/** Signal / Paper ramp: [signal, amber, sand, muted, deep, base] */
const RAMP = {
  light: ["#ff4a1c", "#f08a42", "#c9c2b4", "#8f8a7e", "#5d5a53", "#0d0e11"],
  dark: ["#ff4a1c", "#f08a42", "#e7e3da", "#9c9992", "#5d5a53", "#2e3038"],
};

let svg = readFileSync(file, "utf8");

// Language legend swatches are the only <rect> markers carrying fill=... + class="stroke-bg".
const swatches = [...svg.matchAll(/<rect[^>]*fill="(#[0-9a-fA-F]{6})"[^>]*class="stroke-bg"[^>]*>/g)].map((m) =>
  m[1].toLowerCase(),
);

if (swatches.length === 0) {
  console.error(`No language legend swatches found in ${file}`);
  process.exit(1);
}

const unique = [...new Set(swatches)].slice(0, RAMP[theme].length);
const map = new Map(unique.map((hex, i) => [hex, RAMP[theme][i]]));

for (const [from, to] of map) {
  svg = svg.replace(new RegExp(from, "gi"), to);
}

writeFileSync(file, svg);
console.log(`re-themed ${file} (${theme}): ${map.size} language colours → ${[...map.values()].join(" ")}`);
