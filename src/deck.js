// The "now playing" deck: a sleeve, a translucent record lying across its
// edge, and a tonearm on a glass plate. Moving parts are separate layers driven
// by CSS transforms, so the browser composites them instead of repainting.

import { hexToRgb, luminance, tones } from './color.js';
import { paintVinyl } from './vinyl.js';

const RAD = Math.PI / 180;

// Geometry in units of the record diameter, record centre at the origin.
export const G = {
  R: 0.5,
  labelR: 0.232,
  grooveOut: 0.472, // a side starts here…
  grooveIn: 0.268, // …and ends here
  pivot: { x: 0.491, y: -0.383 },
  stylus: { x: -0.014, y: 0.762 }, // relative to the pivot with the arm hanging straight down
  rest: 0,
};

const SLEEVE_TILT = -4;

// A true 33⅓ RPM looks frantic on screen; spin the record at a calmer
// fraction of real speed.
const SPIN_SCALE = 0.4;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const calm = () => document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;

function stylusAt(theta) {
  const a = theta * RAD;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return {
    x: G.pivot.x + G.stylus.x * c - G.stylus.y * s,
    y: G.pivot.y + G.stylus.x * s + G.stylus.y * c,
  };
}

export function radiusAt(theta) {
  const p = stylusAt(theta);
  return Math.hypot(p.x, p.y);
}

// radiusAt() falls monotonically over [0°, 48°], so bisect.
function angleAtRadius(r) {
  let lo = 0;
  let hi = 48;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (radiusAt(mid) > r) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

const STEPS = 200;
const TABLE = Array.from({ length: STEPS + 1 }, (_, i) => angleAtRadius(G.grooveOut - (i / STEPS) * (G.grooveOut - G.grooveIn)));

export function angleForProgress(p) {
  const x = clamp(p || 0, 0, 1) * STEPS;
  const i = Math.floor(x);
  if (i >= STEPS) return TABLE[STEPS];
  const f = x - i;
  return TABLE[i] * (1 - f) + TABLE[i + 1] * f;
}

// null when the stylus is off the record.
export function progressForAngle(theta) {
  const r = radiusAt(theta);
  if (r > G.R - 0.004) return null;
  return clamp((G.grooveOut - r) / (G.grooveOut - G.grooveIn), 0, 1);
}

const MAX_ANGLE = angleForProgress(1) + 1.5;

/* ------------------------------------------------------------------ tonearm */

// Arm layers share a box around the pivot, in thousandths of the diameter.
const ARM_BOX = { x: -150, y: -150, w: 300, h: 1000 };
const ARM_VB = `viewBox="${ARM_BOX.x} ${ARM_BOX.y} ${ARM_BOX.w} ${ARM_BOX.h}"`;

const ARM_SILHOUETTE = `
  <rect x="-56" y="-66" width="70" height="40" rx="5"/>
  <rect x="-64" y="-42" width="96" height="86" rx="6"/>
  <rect x="20" y="-44" width="47" height="92" rx="6"/>
  <rect x="27" y="40" width="33" height="60" rx="4"/>
  <rect x="31.5" y="90" width="24" height="530" rx="4"/>
  <rect x="27" y="606" width="33" height="32" rx="4"/>
  <rect x="23" y="632" width="41" height="38" rx="6"/>
  <g transform="translate(43 652) rotate(31)"><rect x="-31" y="0" width="62" height="124" rx="9"/></g>
  <path d="M30 744 L66 782" stroke="#000" stroke-width="11" stroke-linecap="round"/>`;

const ARM_ART = `
  <defs>
    <linearGradient id="dk-tube" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#57595c"/><stop offset=".14" stop-color="#8d9093"/><stop offset=".34" stop-color="#e9eaec"/>
      <stop offset=".46" stop-color="#fff"/><stop offset=".62" stop-color="#b4b6b9"/><stop offset=".86" stop-color="#77797d"/><stop offset="1" stop-color="#4d4f52"/>
    </linearGradient>
    <linearGradient id="dk-round" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#0e0e0f"/><stop offset=".32" stop-color="#3b3b3e"/><stop offset=".55" stop-color="#232325"/><stop offset="1" stop-color="#0b0b0c"/>
    </linearGradient>
    <linearGradient id="dk-block" x1="0" x2=".25" y1="0" y2="1">
      <stop offset="0" stop-color="#3a3a3d"/><stop offset=".1" stop-color="#29292b"/><stop offset="1" stop-color="#171718"/>
    </linearGradient>
    <linearGradient id="dk-shell" x1="0" x2="1" y1="0" y2=".3">
      <stop offset="0" stop-color="#343437"/><stop offset=".45" stop-color="#222224"/><stop offset="1" stop-color="#121213"/>
    </linearGradient>
  </defs>
  <rect x="31.5" y="90" width="24" height="530" fill="url(#dk-tube)"/>
  <rect x="31.5" y="96" width="24" height="16" fill="#000" opacity=".35"/>
  <rect x="31.5" y="592" width="24" height="15" fill="#000" opacity=".3"/>

  <g stroke="#fff" stroke-opacity=".09" stroke-width="1.2">
    <rect x="-56" y="-66" width="70" height="40" rx="5" fill="url(#dk-round)"/>
    <rect x="-64" y="-42" width="96" height="86" rx="6" fill="url(#dk-block)"/>
    <rect x="20" y="-44" width="47" height="92" rx="6" fill="url(#dk-block)"/>
  </g>
  <path d="M-60 -38 H16" stroke="#fff" stroke-opacity=".2" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M25 -40 H62" stroke="#fff" stroke-opacity=".24" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M20 -38 V42" stroke="#000" stroke-opacity=".5" stroke-width="2"/>
  <path d="M-64 24 H20" stroke="#000" stroke-opacity=".35" stroke-width="2"/>
  <g fill="#000" fill-opacity=".45"><rect x="-44" y="-62" width="3" height="18"/><rect x="-32" y="-62" width="3" height="18"/><rect x="-20" y="-62" width="3" height="18"/><rect x="-8" y="-62" width="3" height="18"/></g>
  <circle cx="43.5" cy="2" r="9" fill="#101011" stroke="#fff" stroke-opacity=".16" stroke-width="1.5"/>
  <path d="M38 -3.5 L49 7.5" stroke="#fff" stroke-opacity=".22" stroke-width="2"/>
  <rect x="27" y="40" width="33" height="60" rx="4" fill="url(#dk-round)"/>
  <path d="M27 84 H60 M27 91 H60" stroke="#000" stroke-opacity=".55" stroke-width="2"/>

  <path d="M30 744 L66 782" stroke="#0c0c0d" stroke-width="11" stroke-linecap="round"/>
  <path d="M33 744 L65 778" stroke="#fff" stroke-opacity=".16" stroke-width="2.5" stroke-linecap="round"/>
  <g transform="translate(43 652) rotate(31)">
    <rect x="-31" y="0" width="62" height="124" rx="9" fill="url(#dk-shell)" stroke="#fff" stroke-opacity=".1" stroke-width="1.2"/>
    <path d="M-27 10 V114" stroke="#fff" stroke-opacity=".17" stroke-width="2" stroke-linecap="round"/>
    <path d="M-31 92 H31" stroke="#000" stroke-opacity=".5" stroke-width="2"/>
    <g fill="#09090a"><rect x="-17" y="26" width="7" height="42" rx="3.5"/><rect x="10" y="26" width="7" height="42" rx="3.5"/></g>
    <rect x="-7" y="118" width="14" height="9" rx="2" fill="#070708"/>
  </g>
  <rect x="27" y="606" width="33" height="32" rx="4" fill="url(#dk-round)"/>
  <rect x="23" y="632" width="41" height="38" rx="6" fill="url(#dk-round)"/>
  <path d="M27 636 H60" stroke="#000" stroke-opacity=".6" stroke-width="2"/>`;

const ARM_MARKUP = `
<div class="arm-plate"><div class="arm-disc"></div></div>
<svg class="arm-shadow" ${ARM_VB} aria-hidden="true">
  <defs><filter id="dk-armBlur" x="-60%" y="-10%" width="220%" height="120%"><feGaussianBlur stdDeviation="8"/></filter></defs>
  <g filter="url(#dk-armBlur)">${ARM_SILHOUETTE}</g>
</svg>
<svg class="arm" ${ARM_VB}>
  ${ARM_ART}
  <rect class="arm-hit" x="-76" y="-80" width="200" height="880" rx="60" fill="transparent"/>
</svg>`;

/* ------------------------------------------------------------------ label */

let measureCtx;
function measure(text, weight, size) {
  measureCtx ||= document.createElement('canvas').getContext('2d');
  measureCtx.font = `${weight} ${size}px Inter, system-ui, sans-serif`;
  return measureCtx.measureText(text).width;
}

function wrap(text, weight, size, maxW) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && measure(next, weight, size) > maxW) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

// Largest size at which `text` fits in maxLines lines of maxW.
function fit(text, { weight, size, min, maxW, maxLines }) {
  for (let s = size; s >= min; s -= 2) {
    const lines = wrap(text, weight, s, maxW);
    if (lines.length <= maxLines && lines.every((l) => measure(l, weight, s) <= maxW)) return { size: s, lines };
  }
  const lines = wrap(text, weight, min, maxW).slice(0, maxLines);
  const last = lines.length - 1;
  let cut = lines[last];
  while (cut.length > 1 && measure(`${cut}…`, weight, min) > maxW) cut = cut.slice(0, -1);
  if (cut !== lines[last] || wrap(text, weight, min, maxW).length > maxLines) lines[last] = `${cut.trimEnd()}…`;
  return { size: min, lines };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function hash(str = '') {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

function textLines({ lines, size }, weight, cy, extra = '') {
  const lh = size * 1.1;
  const top = cy - ((lines.length - 1) * lh) / 2;
  return lines
    .map((l, i) => `<text x="0" y="${(top + i * lh).toFixed(1)}" font-size="${size}" font-weight="${weight}" ${extra}>${esc(l)}</text>`)
    .join('');
}

function barcode(seed) {
  let x = -34;
  let s = seed % 2147483646 || 1;
  let bars = '';
  while (x < 34) {
    s = (s * 16807) % 2147483647;
    const w = 1 + (s % 3);
    bars += `<rect x="${x}" y="0" width="${w}" height="20"/>`;
    x += w + 1 + ((s >> 3) % 3);
  }
  return bars;
}

function labelMarkup(track, opts, seed, tone) {
  const R = G.labelR * 1000;
  const lightDisc = luminance(tone.disc) > 0.42;
  const ink = lightDisc ? '#141414' : '#ffffff';
  const useArt = opts.label === 'art' && track?.coverUrl;
  const layout = opts.label === 'h' || opts.label === 'v' ? opts.label : seed % 2 ? 'v' : 'h';
  const rpm = opts.rpm === 45 ? '45 RPM' : '33⅓ RPM';

  const defs = `
  <defs>
    <path id="dk-arc" d="M -203 0 A 203 203 0 0 1 203 0"/>
    <clipPath id="dk-artClip"><circle r="${R}"/></clipPath>
    <radialGradient id="dk-paper" r="${R}" cx="0" cy="0" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#fff" stop-opacity=".07"/><stop offset=".8" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".1"/>
    </radialGradient>
    <radialGradient id="dk-spindle" cx=".36" cy=".3" r=".8">
      <stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#d9dbde"/><stop offset=".7" stop-color="#8f9398"/><stop offset="1" stop-color="#3f4246"/>
    </radialGradient>
  </defs>`;
  const hub = `
    <circle r="38" fill="${useArt ? '#fff' : ink}" opacity="${useArt ? 0.16 : 0.045}"/>
    <circle r="38" fill="none" stroke="${useArt ? '#fff' : ink}" stroke-opacity=".08"/>
    <circle r="17" cy="1.5" fill="#000" opacity=".35"/>
    <circle r="14.5" fill="url(#dk-spindle)"/>`;

  if (useArt) {
    return `${defs}
    <image href="${esc(track.coverUrl)}" x="${-R}" y="${-R}" width="${R * 2}" height="${R * 2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#dk-artClip)"/>
    <circle r="${R}" fill="url(#dk-paper)"/>${hub}`;
  }

  const title = track?.title || 'weXY';
  const artist = track?.artist || (track ? 'Unknown artist' : 'Put a record on');
  const across = layout === 'h';
  const t = fit(title, { weight: 800, size: across ? 46 : 50, min: 26, maxW: 320, maxLines: 2 });
  const a = fit(artist, { weight: across ? 600 : 500, size: across ? 28 : 31, min: 20, maxW: 290, maxLines: 1 });
  const titleY = across ? -90 : t.lines.length > 1 ? -92 : -78;
  const main = `<g ${across ? '' : 'transform="rotate(-90)"'} text-anchor="middle" dominant-baseline="central">
      ${textLines(t, 800, titleY, 'letter-spacing="-.8"')}
      ${textLines(a, across ? 600 : 500, across ? 72 : 76, 'opacity=".82" letter-spacing="-.2"')}
      <text y="149" font-size="9.5" font-weight="600" letter-spacing="2" opacity=".6">• weXY •</text>
      <g transform="translate(0 161) scale(.9)" opacity=".85">${barcode(seed)}</g>
    </g>`;

  // Keep the small print clear of the barcode, which sits at 6 or 3 o'clock.
  const turn = across ? 0 : -90;
  const arcs = [
    [-128, `© weXY Studio ${new Date().getFullYear()}`],
    [-52, 'Pressed with care'],
    [52, `Side A · ${rpm} · Stereo`],
    [128, 'Made for slow evenings'],
  ]
    .map(
      ([rot, s]) =>
        `<g transform="rotate(${rot + turn})"><text font-size="11.5" font-weight="500" letter-spacing=".3" opacity=".75"><textPath href="#dk-arc" startOffset="50%" text-anchor="middle">${esc(s)}</textPath></text></g>`,
    )
    .join('');

  return `${defs}
  <g fill="${ink}">
    <circle r="${R}" fill="${tone.disc}"/>
    <circle r="${R}" fill="url(#dk-paper)"/>
    ${lightDisc ? `<circle r="${R - 3}" fill="none" stroke="#131313" stroke-width="6"/>` : `<circle r="${R - 1}" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="2"/>`}
    ${arcs}${main}${hub}
  </g>`;
}

// "Auto" gives each record its own pressing, but keeps the same one every time.
function pressingFor(track, opts, seed, tone) {
  if (opts.vinyl !== 'cover') return opts.vinyl;
  if (!track || tone.light) return 'clear';
  return ['swirl', 'splatter', 'swirl', 'color'][seed % 4];
}

function sleeveMarkup(track) {
  if (track?.coverUrl) return `<img class="sleeve-img" src="${esc(track.coverUrl)}" alt="" draggable="false" />`;
  const title = track ? track.album || track.title : 'weXY';
  const sub = track ? track.artist || '' : 'Put a record on';
  return `<div class="sleeve-gen" style="--c:${track ? tones(track).body : '#8b8783'}">
    <span class="sleeve-gen-title">${esc(title)}</span>
    <span class="sleeve-gen-sub">${esc(sub)}</span>
  </div>`;
}

/* ------------------------------------------------------------------ class */

export class Deck {
  constructor(root, callbacks = {}) {
    this.root = root;
    this.cb = callbacks;
    root.innerHTML = `
      <div class="sleeve-slot"><div class="sleeve"></div></div>
      <div class="record-slot">
        <div class="rec-shadow"></div>
        <div class="rec-glass"></div>
        <div class="rec-body">
          <div class="rec-spin" role="img" aria-label="Record">
            <canvas></canvas>
            <svg viewBox="-500 -500 1000 1000"></svg>
          </div>
          <div class="rec-sheen"></div>
        </div>
      </div>
      ${ARM_MARKUP}`;

    const q = (s) => root.querySelector(s);
    this.recordSlot = q('.record-slot');
    this.spinEl = q('.rec-spin');
    this.vinyl = q('.rec-spin canvas');
    this.label = q('.rec-spin svg');
    this.clipped = [q('.rec-shadow'), q('.rec-glass'), q('.rec-body')];
    this.sleeveSlot = q('.sleeve-slot');
    this.sleeve = q('.sleeve');
    this.plate = q('.arm-plate');
    this.arm = q('.arm');
    this.armShadow = q('.arm-shadow');

    this.progress = () => 0;
    this.onFrame = null;
    this.opts = { vinyl: 'cover', label: 'auto', rpm: 33 };
    this.track = null;

    this.rot = 0;
    this.rpm = 33;
    this.rpmNow = 0;
    this.spinning = false;

    this.armAngle = G.rest;
    this.armFrom = G.rest;
    this.armTarget = G.rest;
    this.armTime = 0;
    this.armMode = 'hold'; // hold | move | follow | drag
    this.lift = 0;
    this.liftTarget = 0;
    this.pending = { arrive: null, lower: null };

    this.#bind();
    this.layout();
    this.setTrack(null);
    new ResizeObserver(() => this.layout()).observe(root);

    this.last = performance.now();
    requestAnimationFrame(this.#tick);
  }

  /* --- layout --- */

  layout() {
    const vw = this.root.clientWidth || innerWidth;
    const vh = this.root.clientHeight || innerHeight;
    const dock = 104;
    let D;
    let rx;
    let ry;
    let S;
    let sx;
    let sy;
    if (vw / vh >= 1.05) {
      // Leaves the arm's plate just clear of the settings button above it.
      D = Math.min((vh - dock - 44) * 0.93, vw * 0.53);
      S = 0.99 * D;
      // Centre the sleeve–record–arm group, letting the sleeve run off the left
      // edge when the window isn't wide enough for all of it.
      const span = 0.82 * D + S / 2 + 0.62 * D;
      rx = Math.max((vw - span) / 2 + S / 2 + 0.82 * D, vw * 0.6);
      rx = Math.min(rx, vw - 0.61 * D - 14);
      ry = (vh - dock) / 2 + 24;
      sx = rx - 0.82 * D;
      sy = ry - 0.005 * D;
    } else {
      // Sleeve above, record below; centre the pair between the top buttons
      // and the dock.
      const top = 64;
      const bottom = vh - dock - 64;
      D = Math.min(vw * 0.86, (bottom - top) / 1.5);
      S = 0.8 * D;
      rx = vw * 0.43;
      ry = top + (bottom - top - 1.5 * D) / 2 + D;
      sx = rx - 0.2 * D;
      sy = ry - 0.58 * D;
    }
    this.D = D;
    this.geo = { rx, ry, sx, sy, S };
    const px = (v) => `${v.toFixed(1)}px`;
    const set = (el, x, y, w, h) => Object.assign(el.style, { left: px(x), top: px(y), width: px(w), height: px(h) });

    set(this.recordSlot, rx - D / 2, ry - D / 2, D, D);
    set(this.sleeveSlot, sx - S / 2, sy - S / 2, S, S);
    this.root.style.setProperty('--D', px(D));

    const pX = rx + G.pivot.x * D;
    const pY = ry + G.pivot.y * D;
    const u = D / 1000;
    for (const el of [this.arm, this.armShadow]) {
      set(el, pX + ARM_BOX.x * u, pY + ARM_BOX.y * u, ARM_BOX.w * u, ARM_BOX.h * u);
      el.style.transformOrigin = `${px(-ARM_BOX.x * u)} ${px(-ARM_BOX.y * u)}`;
    }
    set(this.plate, pX - 0.109 * D, pY - 0.109 * D, 0.218 * D, 0.325 * D);
  }

  /* --- content --- */

  setOptions(opts) {
    Object.assign(this.opts, opts);
    this.setRpm(this.opts.rpm);
    this.#paintRecord();
  }

  setTrack(track) {
    this.track = track;
    this.sleeve.innerHTML = sleeveMarkup(track);
    this.#paintRecord();
  }

  #paintRecord() {
    const seed = hash(this.track?.id || 'blank');
    const tone = tones(this.track);
    const style = pressingFor(this.track, this.opts, seed, tone);
    const colors =
      style === 'clear'
        ? { body: [240, 239, 237], second: [30, 29, 31], pale: [255, 255, 255] }
        : { body: hexToRgb(tone.body), second: hexToRgb(tone.second), pale: hexToRgb(tone.pale) };
    // Repainting the surface is only needed when its look actually changes.
    const key = `${style}|${seed}|${colors.body}|${colors.second}`;
    if (key !== this.vinylKey) {
      this.vinylKey = key;
      paintVinyl(this.vinyl, { style, colors, seed });
    }
    this.root.dataset.pressing = style;
    this.label.innerHTML = labelMarkup(this.track, this.opts, seed, tone);
  }

  /* --- motion API --- */

  setSpinning(on) {
    this.spinning = on;
  }

  setRpm(rpm) {
    this.rpm = rpm === 45 ? 45 : 33;
  }

  angleFor(p) {
    return angleForProgress(p);
  }

  armOnRecord() {
    return progressForAngle(this.armAngle) !== null;
  }

  atRest() {
    return Math.abs(this.armAngle - G.rest) < 0.1 && this.liftTarget === 0 && this.armMode !== 'drag';
  }

  isLifted() {
    return this.liftTarget > 0.5;
  }

  // Lift, swing to `angle` and hover there. Resolves true on arrival, false
  // if something else took the arm first.
  moveArm(angle) {
    this.#settle('arrive', false);
    this.#settle('lower', false);
    this.liftTarget = 1;
    this.armTarget = angle;
    this.armFrom = this.armAngle;
    this.armTime = 0;
    this.armMode = 'move';
    if (document.hidden) {
      this.armAngle = angle;
      this.lift = 1;
      this.armMode = 'hold';
      return Promise.resolve(true);
    }
    return new Promise((res) => (this.pending.arrive = res));
  }

  lower() {
    this.#settle('lower', false);
    this.liftTarget = 0;
    if (document.hidden) {
      this.lift = 0;
      return Promise.resolve(true);
    }
    return new Promise((res) => (this.pending.lower = res));
  }

  // Not called lift(): this.lift is the arm's current height.
  raise() {
    this.#settle('lower', false);
    this.liftTarget = 1;
  }

  async toRest() {
    if (this.atRest()) return true;
    if (!(await this.moveArm(G.rest))) return false;
    return this.lower();
  }

  follow() {
    this.#settle('arrive', false);
    this.armMode = 'follow';
  }

  // The record is drawn above the sleeve, so sliding "into" it is a clip whose
  // edge stays pinned to the sleeve's (tilted) opening while the disc moves.
  #sheathFrames() {
    const { rx, ry, sx, sy, S } = this.geo;
    const D = this.D;
    const portrait = Math.abs(sy - ry) > Math.abs(sx - rx);
    const slope = Math.tan(-SLEEVE_TILT * RAD) * D * 0.9;
    const clip = (tx, ty, open) => {
      if (portrait) {
        // The opening is the sleeve's bottom edge.
        const y = open ? -0.4 * D : sy + S / 2 - (ry - D / 2 + ty);
        return `polygon(-40% ${(y + slope).toFixed(1)}px, 140% ${(y - slope).toFixed(1)}px, 140% 140%, -40% 140%)`;
      }
      const x = open ? -0.4 * D : sx + S / 2 - (rx - D / 2 + tx);
      return `polygon(${(x - slope).toFixed(1)}px -40%, 140% -40%, 140% 140%, ${(x + slope).toFixed(1)}px 140%)`;
    };
    const pull = 0.05 * D;
    const steps = [
      { tx: 0, ty: 0, offset: 0, open: true, easing: 'cubic-bezier(.3,0,.3,1)' },
      { tx: portrait ? 0 : pull, ty: portrait ? pull : 0, offset: 0.28, easing: 'cubic-bezier(.5,0,.2,1)' },
      { tx: sx - rx, ty: sy - ry, offset: 1 },
    ];
    return {
      move: steps.map(({ tx, ty, offset, easing = 'linear' }) => ({ transform: `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px)`, offset, easing })),
      clip: steps.map(({ tx, ty, offset, open, easing = 'linear' }) => ({ clipPath: clip(tx, ty, open), offset, easing })),
    };
  }

  async #sheath(reverse, duration) {
    const f = this.#sheathFrames();
    const opts = { duration, fill: 'both', direction: reverse ? 'reverse' : 'normal' };
    const anims = [this.recordSlot.animate(f.move, opts), ...this.clipped.map((el) => el.animate(f.clip, opts))];
    await Promise.all(anims.map((a) => a.finished)).catch(() => {});
    return anims;
  }

  // Record slides back into its sleeve, then the pair leaves to the left.
  async swapOut() {
    if (this.away) return;
    this.away = true;
    if (!calm()) {
      const anims = await this.#sheath(false, 660);
      this.recordSlot.style.visibility = 'hidden';
      for (const a of anims) a.cancel();
      const off = -(this.geo.sx + this.geo.S * 0.75 + 40);
      await this.sleeveSlot
        .animate([{ transform: 'none' }, { transform: `translateX(${off}px) rotate(-7deg)` }], { duration: 380, easing: 'cubic-bezier(.55,0,.9,.45)' })
        .finished.catch(() => {});
    }
    this.recordSlot.style.visibility = this.sleeveSlot.style.visibility = 'hidden';
  }

  async swapIn() {
    if (!this.away) return;
    this.away = false;
    if (!calm()) {
      const img = this.sleeve.querySelector('img');
      if (img) await Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 500))]);
      this.sleeveSlot.style.visibility = '';
      const off = -(this.geo.sx + this.geo.S * 0.75 + 40);
      await this.sleeveSlot
        .animate([{ transform: `translateX(${off}px) rotate(-9deg)` }, { transform: 'translateX(1.2%) rotate(.5deg)', offset: 0.78 }, { transform: 'none' }], {
          duration: 620,
          easing: 'cubic-bezier(.2,.75,.25,1)',
        })
        .finished.catch(() => {});
      if (this.away) return; // another swap started meanwhile
      this.recordSlot.style.visibility = '';
      for (const a of await this.#sheath(true, 800)) a.cancel();
      if (this.away) return;
    }
    this.recordSlot.style.visibility = this.sleeveSlot.style.visibility = '';
  }

  /* --- internals --- */

  #settle(kind, value) {
    const r = this.pending[kind];
    this.pending[kind] = null;
    r?.(value);
  }

  // Angle of the pointer around the pivot, 0 = straight down.
  #pointerAngle(e) {
    const r = this.root.getBoundingClientRect();
    const x = (e.clientX - r.left - this.geo.rx) / this.D - G.pivot.x;
    const y = (e.clientY - r.top - this.geo.ry) / this.D - G.pivot.y;
    return Math.atan2(-x, y) / RAD;
  }

  #bind() {
    const hit = this.root.querySelector('.arm-hit');

    hit.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      hit.setPointerCapture(e.pointerId);
      this.#settle('arrive', false);
      this.#settle('lower', false);
      this.armMode = 'drag';
      this.liftTarget = 1;
      // Move the arm by how far the pointer swings, so it doesn't jump.
      this.armTarget = this.armAngle;
      this.grab = this.armAngle - this.#pointerAngle(e);
      document.body.classList.add('arm-dragging');
      this.cb.onLift?.();
    });

    hit.addEventListener('pointermove', (e) => {
      if (this.armMode !== 'drag') return;
      this.armTarget = clamp(this.#pointerAngle(e) + this.grab, G.rest, MAX_ANGLE);
    });

    const release = () => {
      if (this.armMode !== 'drag') return;
      this.armMode = 'hold';
      document.body.classList.remove('arm-dragging');
      this.armAngle = this.armTarget;
      this.cb.onDrop?.(progressForAngle(this.armAngle));
    };
    hit.addEventListener('pointerup', release);
    hit.addEventListener('pointercancel', release);

    // Tap the record to play/pause, tap the sleeve to open its album.
    const tap = (el, fn) => {
      let start = null;
      el.addEventListener('pointerdown', (e) => (start = { x: e.clientX, y: e.clientY, t: performance.now() }));
      el.addEventListener('pointerup', (e) => {
        if (!start) return;
        const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
        if (moved < 6 && performance.now() - start.t < 500) fn();
        start = null;
      });
    };
    tap(this.spinEl, () => this.cb.onRecordTap?.());
    tap(this.sleeveSlot, () => this.cb.onSleeveTap?.());

    // rAF stops in background tabs; finish in-flight motion so awaiting code
    // (e.g. auto-advancing to the next track) doesn't stall.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      for (const a of [this.recordSlot, this.sleeveSlot, ...this.clipped].flatMap((el) => el.getAnimations())) a.finish();
      if (this.armMode === 'move') {
        this.armAngle = this.armTarget;
        this.armMode = 'hold';
      }
      this.lift = this.liftTarget;
      this.#settle('arrive', true);
      if (this.liftTarget === 0) this.#settle('lower', true);
    });
  }

  #tick = (now) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;

    const target = this.spinning ? this.rpm : 0;
    const k = this.spinning ? 2.4 : 1.3;
    this.rpmNow += (target - this.rpmNow) * (1 - Math.exp(-dt * k));
    if (!this.spinning && this.rpmNow < 0.05) this.rpmNow = 0;
    this.rot = (this.rot + this.rpmNow * 6 * SPIN_SCALE * dt) % 360;

    if (this.armMode === 'follow') {
      const t = angleForProgress(this.progress());
      this.armAngle += (t - this.armAngle) * (1 - Math.exp(-dt * 10));
    } else if (this.armMode === 'drag') {
      // A touch of weight behind the hand.
      this.armAngle += (this.armTarget - this.armAngle) * (1 - Math.exp(-dt * 28));
    } else if (this.armMode === 'move') {
      const span = Math.abs(this.armTarget - this.armFrom);
      if (this.lift > 0.6 || span < 0.2) {
        this.armTime += dt / clamp(0.42 + span * 0.022, 0.42, 1.25);
        const p = span < 0.05 ? 1 : Math.min(1, this.armTime);
        const e = p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;
        this.armAngle = this.armFrom + (this.armTarget - this.armFrom) * e;
        if (p >= 1) {
          this.armMode = 'hold';
          this.#settle('arrive', true);
        }
      }
    }

    const lk = this.liftTarget > this.lift ? 14 : 7;
    this.lift += (this.liftTarget - this.lift) * (1 - Math.exp(-dt * lk));
    if (this.liftTarget === 0 && this.lift < 0.03) {
      this.lift = 0;
      this.#settle('lower', true);
    }

    this.spinEl.style.transform = `rotate(${this.rot.toFixed(2)}deg)`;
    const a = this.armAngle.toFixed(3);
    this.arm.style.transform = `rotate(${a}deg) scale(${(1 + this.lift * 0.012).toFixed(4)})`;
    const o = (0.009 + this.lift * 0.02) * this.D;
    this.armShadow.style.transform = `translate(${(o * 0.55).toFixed(1)}px, ${(o * 1.4).toFixed(1)}px) rotate(${a}deg)`;
    this.armShadow.style.opacity = (0.4 - this.lift * 0.16).toFixed(3);

    this.onFrame?.(dt);
    requestAnimationFrame(this.#tick);
  };
}
