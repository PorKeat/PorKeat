/**
 * Signal / Paper — "Ember Field" ambient backdrop engine (pure SVG).
 *
 * Generates the animated vector atmosphere that sits behind every board:
 * ember blooms (radial gradients), fine drafting grid with radial fade,
 * slow-drifting dashed contour orbits, a soft diagonal light sweep,
 * twinkling particles, micro speckle and a edge vignette.
 *
 * Everything is plain SVG + CSS keyframes, self-contained, works inside an
 * <img> on GitHub and respects prefers-reduced-motion (CSS animations only).
 *
 * Usage:
 *   import { ambient } from "./lib/svg-fx.mjs";
 *   const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="560" viewBox="0 0 1600 560">
 *     ${ambient({ theme: "dark", w: 1600, h: 560, id: "heroD", seed: 3 })}
 *     ...content...
 *   </svg>`;
 */

/** Deterministic PRNG (mulberry32). */
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PALETTE = {
  light: {
    bg: "#f2f0eb",
    line: "#0d0e11",
    star: "#0d0e11",
    sweepHi: "rgba(255,255,255,0.85)",
    sweepTint: "rgba(255,74,28,0.10)",
    vignette: "#0d0e11",
    vignetteOp: 0.1,
  },
  dark: {
    bg: "#0d0e11",
    line: "#f2f0eb",
    star: "#f2f0eb",
    sweepHi: "rgba(255,74,28,0.16)",
    sweepTint: "rgba(255,255,255,0.05)",
    vignette: "#000000",
    vignetteOp: 0.5,
  },
};

const DEFAULT_BLOOMS = {
  light: [
    { cx: 0.82, cy: 0.24, r: 0.62, color: "#ff4a1c", op: 0.21 },
    { cx: 0.12, cy: 0.92, r: 0.52, color: "#f08a42", op: 0.18 },
    { cx: 0.42, cy: -0.08, r: 0.46, color: "#ff4a1c", op: 0.11 },
    { cx: 0.62, cy: 0.72, r: 0.5, color: "#c9320b", op: 0.1 },
  ],
  dark: [
    { cx: 0.82, cy: 0.24, r: 0.64, color: "#ff4a1c", op: 0.3 },
    { cx: 0.1, cy: 0.95, r: 0.5, color: "#f08a42", op: 0.16 },
    { cx: 0.4, cy: -0.1, r: 0.46, color: "#ff4a1c", op: 0.15 },
    { cx: 0.58, cy: 0.7, r: 0.52, color: "#c9320b", op: 0.13 },
  ],
};

/**
 * @param {object} opts
 * @param {"light"|"dark"} opts.theme
 * @param {number} opts.w  viewBox width
 * @param {number} opts.h  viewBox height
 * @param {string} opts.id unique id prefix (letters/digits only)
 * @param {number} [opts.seed=1]
 * @param {Array<{x:number,y:number,r:number,color?:string,op?:number}>} [opts.blooms]
 *        optional positional overrides in normalized (0..1) coordinates
 * @param {number} [opts.intensity=1] global multiplier for glow/grid strength
 * @param {number} [opts.particles=28] particle count (0 disables)
 * @param {boolean} [opts.grid=true]
 * @param {boolean} [opts.contours=true]
 * @param {boolean} [opts.sweep=true]
 * @param {boolean} [opts.vignette=true]
 * @param {boolean} [opts.speckle=true]
 * @param {boolean} [opts.transparent=false] omit the opaque base rect (page bg shows through)
 * @param {number} [opts.feather=0] fade ambient layers to transparent over N px at top + bottom
 * @param {{color:string, opacity?:number}} [opts.tint] optional base wash when transparent
 * @returns {string} SVG fragment (style + defs + background group)
 */
export function ambient(opts) {
  const {
    theme = "dark",
    w,
    h,
    id,
    seed = 1,
    blooms: bloomOverride,
    intensity = 1,
    particles = 28,
    grid = true,
    gridStep,
    contours = true,
    sweep = true,
    vignette = true,
    speckle = true,
    transparent = false,
    feather = 0,
    featherTop,
    featherBottom,
    tint = null,
  } = opts;
  if (!w || !h || !id) throw new Error("ambient() needs w, h and id");
  const p = PALETTE[theme];
  const rand = rng(seed * 7919 + (theme === "dark" ? 17 : 3));
  const defs = [];
  const body = [];
  const css = [];
  const reduced = [];
  const f = (n) => +(+n).toFixed(2);

  /* ---------- blooms ---------- */
  const baseBlooms = bloomOverride
    ? bloomOverride.map((b) => ({ ...b, cx: b.x ?? b.cx ?? 0.5, cy: b.y ?? b.cy ?? 0.5, r: b.r ?? 0.5 }))
    : DEFAULT_BLOOMS[theme];
  const bloomKeys = [
    { dx: 46, dy: 26, dur: 30 },
    { dx: -38, dy: -22, dur: 36 },
    { dx: 30, dy: -30, dur: 42 },
    { dx: -24, dy: 24, dur: 33 },
  ];
  baseBlooms.forEach((b, i) => {
    const color = b.color ?? "#ff4a1c";
    const op = (b.op ?? 0.14) * intensity;
    const gid = `${id}-bg${i}`;
    defs.push(
      `<radialGradient id="${gid}" cx="0.5" cy="0.5" r="0.5">` +
        `<stop offset="0" stop-color="${color}" stop-opacity="${f(op)}"/>` +
        `<stop offset="0.45" stop-color="${color}" stop-opacity="${f(op * 0.46)}"/>` +
        `<stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`,
    );
    const rx = b.r * h;
    const isEllipse = Math.abs(w / h - 1) > 0.2;
    const ex = b.cx * w;
    const ey = b.cy * h;
    if (isEllipse) {
      // widen horizontally on wide boards so blooms read as washes, not circles
      body.push(
        `<ellipse class="fx-bloom fx-b${i % 4} fx-${id}-b${i}" cx="${f(ex)}" cy="${f(ey)}" rx="${f(rx * 1.45)}" ry="${f(rx * 0.9)}" fill="url(#${gid})"/>`,
      );
    } else {
      body.push(`<circle class="fx-bloom fx-bloom-${i % 4}" cx="${f(ex)}" cy="${f(ey)}" r="${f(rx)}" fill="url(#${gid})"/>`);
    }
    const k = bloomKeys[i % bloomKeys.length];
    css.push(
      `@keyframes ${id}-b${i}{0%{transform:translate(0,0)}100%{transform:translate(${f(k.dx)}px,${f(k.dy)}px)}}` +
        `.fx-${id}-b${i}{animation:${id}-b${i} ${k.dur}s ease-in-out infinite alternate}`,
    );
    reduced.push(`.fx-${id}-b${i}`);
  });

  /* ---------- grid ---------- */
  if (grid) {
    const cell = gridStep ?? (Math.round(Math.min(w, h) / 14 / 2) * 2 || 36);
    const step = gridStep ? gridStep : cell * 2; // default ~72-ish grid
    const gop = (theme === "dark" ? 0.09 : 0.075) * intensity;
    defs.push(
      `<pattern id="${id}-gp" width="${step}" height="${step}" patternUnits="userSpaceOnUse">` +
        `<path d="M${step} 0H0V${step}" fill="none" stroke="${p.line}" stroke-width="0.8" stroke-opacity="${f(gop)}"/></pattern>` +
        `<radialGradient id="${id}-gm" cx="0.5" cy="0.45" r="0.72">` +
        `<stop offset="0" stop-color="#fff" stop-opacity="${theme === "dark" ? 0.95 : 0.8}"/>` +
        `<stop offset="0.6" stop-color="#fff" stop-opacity="${theme === "dark" ? 0.55 : 0.45}"/>` +
        `<stop offset="1" stop-color="#fff" stop-opacity="0.12"/></radialGradient>` +
        `<mask id="${id}-gm-mask"><rect width="${w}" height="${h}" fill="url(#${id}-gm)"/></mask>`,
    );
    body.push(`<rect width="${w}" height="${h}" fill="url(#${id}-gp)" mask="url(#${id}-gm-mask)"/>`);
  }

  /* ---------- contour orbits (concentric dashed arcs, slow spin) ---------- */
  if (contours) {
    const spots = [
      { cx: w * (0.88 + rand() * 0.08), cy: h * (0.12 + rand() * 0.12), rings: 4, step: 78 + rand() * 16, dur: 150, dir: 1 },
      { cx: w * (0.02 + rand() * 0.08), cy: h * (0.94 + rand() * 0.1), rings: 3, step: 64 + rand() * 14, dur: 190, dir: -1 },
    ];
    spots.forEach((s, si) => {
      const baseR = (theme === "dark" ? 0.34 : 0.3) * Math.min(w, h) + 40;
      for (let r = 0; r < s.rings; r++) {
        const R = baseR + r * s.step;
        const stroke = r === 0 ? "#ff4a1c" : p.line;
        const sop = (r === 0 ? 0.3 : 0.17) * intensity;
        const dash = r === 0 ? "1 9" : "2 12";
        body.push(
          `<circle class="fx-${id}-c${si}" cx="${f(s.cx)}" cy="${f(s.cy)}" r="${f(R)}" fill="none" stroke="${stroke}" stroke-width="${r === 0 ? 1.1 : 0.9}" stroke-opacity="${f(sop)}" stroke-dasharray="${dash}" stroke-linecap="round" style="transform-origin:${f(s.cx)}px ${f(s.cy)}px"/>`,
        );
      }
      const to = s.dir > 0 ? 360 : -360;
      css.push(
        `@keyframes ${id}-c${si}{to{transform:rotate(${to}deg)}}` +
          `.fx-${id}-c${si}{animation:${id}-c${si} ${s.dur}s linear infinite}`,
      );
      reduced.push(`.fx-${id}-c${si}`);
    });
  }

  /* ---------- light sweep ---------- */
  if (sweep) {
    const swDur = 16 + (seed % 5) * 2;
    const bandW = w * 0.42;
    defs.push(
      `<linearGradient id="${id}-sw" x1="0" y1="0" x2="1" y2="0">` +
        `<stop offset="0" stop-color="#ff4a1c" stop-opacity="0"/>` +
        `<stop offset="0.35" stop-color="#ff4a1c" stop-opacity="${theme === "dark" ? 0.05 : 0.035}"/>` +
        `<stop offset="0.5" stop-color="${theme === "dark" ? "#ff4a1c" : "#ffffff"}" stop-opacity="${theme === "dark" ? 0.13 : 0.55}"/>` +
        `<stop offset="0.65" stop-color="#ff4a1c" stop-opacity="${theme === "dark" ? 0.04 : 0.03}"/>` +
        `<stop offset="1" stop-color="#ff4a1c" stop-opacity="0"/></linearGradient>` +
        `<clipPath id="${id}-clip"><rect width="${w}" height="${h}"/></clipPath>`,
    );
    const travel = w + bandW + 260;
    body.push(
      `<g clip-path="url(#${id}-clip)"><g transform="translate(${f(-bandW)} 0) skewX(-20)"><rect class="fx-${id}-sw" x="${f(-40)}" y="${f(-h * 0.4)}" width="${f(bandW)}" height="${f(h * 1.8)}" fill="url(#${id}-sw)"/></g></g>`,
    );
    css.push(
      `@keyframes ${id}-sw{0%{transform:translateX(0)}100%{transform:translateX(${f(travel)}px)}}` +
        `.fx-${id}-sw{animation:${id}-sw ${swDur}s linear infinite}`,
    );
    reduced.push(`.fx-${id}-sw`);
  }

  /* ---------- twinkling particles ---------- */
  if (particles > 0) {
    const pts = [];
    const starBase = theme === "dark" ? 0.5 : 0.22;
    for (let i = 0; i < particles; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rad = 0.7 + rand() * 1.5;
      const accent = rand() < 0.28;
      const color = accent ? "#ff4a1c" : p.star;
      const op = (accent ? starBase + 0.16 : starBase + rand() * 0.14) * intensity;
      const dur = (3 + rand() * 4.5).toFixed(1);
      const delay = -(rand() * 6).toFixed(1);
      const cls = `fx-${id}-t${i}`;
      css.push(`@keyframes ${cls}{0%{opacity:${f(op)}}100%{opacity:${f(op * (accent ? 0.55 : 0.2))}}}.${cls}{animation:${cls} ${dur}s ease-in-out ${delay}s infinite alternate}`);
      reduced.push(`.${cls}`);
      pts.push(`<circle class="${cls}" cx="${f(x)}" cy="${f(y)}" r="${f(rad)}" fill="${color}"/>`);
    }
    body.push(`<g>${pts.join("")}</g>`);
  }

  /* ---------- micro speckle texture ---------- */
  if (speckle) {
    const r2 = rng(seed * 31 + 5);
    const s = 180;
    let dots = "";
    for (let i = 0; i < 14; i++) {
      const x = (r2() * s).toFixed(1);
      const y = (r2() * s).toFixed(1);
      const rr = (0.35 + r2() * 0.55).toFixed(2);
      dots += `<circle cx="${x}" cy="${y}" r="${rr}"/>`;
    }
    const sop = theme === "dark" ? 0.22 : 0.1;
    defs.push(
      `<pattern id="${id}-sp" width="${s}" height="${s}" patternUnits="userSpaceOnUse"><g fill="${p.line}" opacity="${sop}">${dots}</g></pattern>`,
    );
    body.push(`<rect width="${w}" height="${h}" fill="url(#${id}-sp)"/>`);
  }

  /* ---------- vignette ---------- */
  if (vignette) {
    defs.push(
      `<radialGradient id="${id}-vg" cx="0.5" cy="0.46" r="0.75">` +
        `<stop offset="0.55" stop-color="${p.vignette}" stop-opacity="0"/>` +
        `<stop offset="1" stop-color="${p.vignette}" stop-opacity="${p.vignetteOp}"/></radialGradient>`,
    );
    body.push(`<rect width="${w}" height="${h}" fill="url(#${id}-vg)"/>`);
  }

  /* ---------- assemble ---------- */
  const reducedCss = reduced.length
    ? `@media (prefers-reduced-motion:reduce){${[...new Set(reduced)].map((s) => `${s}{animation:none!important}`).join("")}}`
    : "";

  /* ---------- base + seamless (transparent / feathered) assembly ---------- */
  // transparent: no opaque base — GitHub's page colour shows through, so slices
  // stack edge-to-edge as one continuous field. feather: ambient layers (and any
  // tint) fade to fully transparent at the top/bottom edges, hiding the 5px
  // inline baseline gap GitHub leaves between consecutive pictures.
  let base = `<rect width="${w}" height="${h}" fill="${p.bg}"/>`;
  if (transparent) {
    base = tint
      ? `<rect width="${w}" height="${h}" fill="${tint.color}" fill-opacity="${f(tint.opacity ?? 0.6)}"/>`
      : "";
  }
  let inner = `<g class="fx-bg">${base}${body.join("")}</g>`;
  const ft = featherTop ?? feather;
  const fb = featherBottom ?? feather;
  if (ft > 0 || fb > 0) {
    const t1 = ft > 0 ? Math.min(0.45, ft / h) : 0;
    const t2 = fb > 0 ? 1 - Math.min(0.45, fb / h) : 1;
    defs.push(
      `<linearGradient id="${id}-fg" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="0" stop-color="#fff" stop-opacity="${ft > 0 ? 0 : 1}"/>` +
        `<stop offset="${f(t1)}" stop-color="#fff" stop-opacity="1"/>` +
        `<stop offset="${f(t2)}" stop-color="#fff" stop-opacity="1"/>` +
        `<stop offset="1" stop-color="#fff" stop-opacity="${fb > 0 ? 0 : 1}"/></linearGradient>` +
        `<mask id="${id}-fgm"><rect width="${w}" height="${h}" fill="url(#${id}-fg)"/></mask>`,
    );
    inner = `<g mask="url(#${id}-fgm)">${inner}</g>`;
  }
  return `<style>${css.join("")}${reducedCss}</style><defs>${defs.join("")}</defs>${inner}`;
}

export { PALETTE as FX_PALETTE };
