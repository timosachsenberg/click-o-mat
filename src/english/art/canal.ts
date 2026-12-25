import type { SvgImageAsset } from '../../engine/types';
import {
  INK,
  blob,
  circle,
  defs,
  ellipse,
  glow,
  grainDefs,
  grainOverlay,
  group,
  inked,
  line,
  linear,
  path,
  poly,
  puff,
  radial,
  rect,
  rng,
  text,
  vignette,
  type Pt,
} from '../../game/art/toon';
import { BELLOWS_ACTOR } from './cast/bellows';
import { DOLLOP_CAST } from './cast/dollop';
import { GRANDMA_CAST } from './cast/grandma';
import { KIT_CAST, KIT_H, KIT_W } from './cast/kit';
import { PEANUT_ON_KIT } from './cast/peanut';
import { TWIGG_ACTOR, TWIGG_BARE_ACTOR } from './cast/twigg';
import { WANDA_MOUSE_CAST } from './cast/wanda';
import { CL, TWIGG_FLY, peanutGiant, tube, tubeRings } from './classroom';

/**
 * The canal lock behind the Underground station, sunny London at twelve
 * o'clock (chapter 2) — wider than a screen (1400×450), so it scrolls. Left
 * to right: the brick bridge with its dark arch, the steps down from the
 * market and the "DON'T SWIM" sign; the narrowboat BETTY with a dog asleep on
 * a red cushion, tied to an iron bollard; the lock between its two wooden
 * gates — and in it, giant Peanut, as big as a bus, Mrs Twigg on his head
 * under a red umbrella; the back of the station (white and green tiles, a
 * closed gate, a clock on a bracket) and seven fruit crates.
 *
 * Layers, back to front: `far` (sky, the houses across the canal), the bus
 * on the bridge (a transient layer between them), `bg` (everything else
 * that never changes), the class on the far towpath, the boat, the rope, the
 * giant, Mrs Twigg, his fountain, the water of the lock (in front of his
 * legs), the skating ring, Peanut on the crate and the transient staging
 * layers. Everything is drawn in room coordinates; `cut()` moves a piece
 * into a layer of its own.
 */

export const CN = {
  w: 1400,
  h: 450,
  water: { top: 282, bottom: 340 },
  /** The near towpath's coping along the water. */
  coping: 338,
  /** The back line of the walkable towpath. */
  path: 352,
  bridge: { x1: 262, parapet: 62, deck: 100, archL: 74, archR: 250, crown: 150 },
  /** The steps: from the bridge at the top left down to a landing. */
  steps: { x0: 6, y0: 100, x1: 128, y1: 330, n: 13 },
  landing: { x0: 96, x1: 214, y: 330, front: 352 },
  sign: { x: 188, y: 268, w: 54, h: 38, post: 215 },
  /** The far bank: the fence, the path, the wall's coping. */
  far: { fence: 206, path: 240, coping: 256 },
  boat: { x0: 240, x1: 500, wl: 330, gunwale: 300, roof: 252, moved: 56 },
  cushion: { x: 430, y: 236, w: 56, h: 20 },
  bollard: { x: 520, top: 350, base: 371 },
  gateL: { x: 560, w: 36, top: 214 },
  gateR: { x: 1022, w: 40, top: 214 },
  station: { x0: 1060, x1: 1400, roof: 58, tiles: 150, base: 346 },
  gate: { x: 1110, y: 170, w: 120, h: 160 },
  clock: { x: 1084, y: 116, r: 18 },
  /** Two columns of three crates against the wall… */
  crates: { x: 1310, y: 266, w: 40, h: 26 },
  /** …and one more, all alone: seven. */
  crate: { x: 1176, y: 318, w: 60, h: 38 },
};

const W = CN.w;
const H = CN.h;
const n1 = (v: number) => Math.round(v * 10) / 10;

// ---- palette ----------------------------------------------------------------------

const SKY_TOP = '#4aa6ea';
const SKY_LOW = '#c4e8ff';
const STOCK = '#d9b47c';
const STOCK_SH = '#b08a54';
const RED_BRICK = '#c4584a';
const RED_BRICK_SH = '#9a3c34';
const BRIDGE_BRICK = '#b8604a';
const STONE = '#d8cfbc';
const STONE_SH = '#a89c86';
const TRIM = '#f6f1e6';
const IVY = '#3f8a3a';
const IVY_DK = '#2a6430';
const IVY_LT = '#76b84e';
const TIMBER = '#5a3e2a';
const TIMBER_SH = '#3e2a1c';
const TILE = '#f2f4ee';
const TILE_GREEN = '#2f8a5a';
const TILE_GREEN_SH = '#1f6a42';
const RED = '#d8322a';
const RED_SH = '#a8221c';
const GOLD = '#e8b84a';
const BOAT_GREEN = '#2f7a4a';
const GREY = '#9aa3ad';
const GREY_SHADE = '#6f7882';
const GREY_LIGHT = '#bcc4cc';
const EAR = '#f4a6b8';
const EAR_SHADE = '#d9849a';
const TOY_BLUE = '#5a9ae8';
const HAND = "'Comic Sans MS', 'Trebuchet MS', sans-serif";

/** Move room-coordinate art into a layer at (x, y). */
export function cut(x: number, y: number, art: string): string {
  return group(art, `translate(${-x} ${-y})`);
}

/** A brick-course pattern (id) for walls. */
function bricks(id: string, base: string, mortar: string, dark: string, w = 28, h = 14): string {
  const hw = w / 2;
  const hh = h / 2;
  return (
    `<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse">` +
    rect(0, 0, w, h, { fill: base }) +
    path(`M0 0.6H${w}M0 ${hh + 0.6}H${w}M0 0V${hh}M${hw} ${hh}V${h}M${w} 0V${hh}`, { stroke: mortar, sw: 1.3 }) +
    rect(1, 1.4, hw - 2, hh - 1.4, { fill: dark, opacity: 0.18 }) +
    rect(hw + 1, hh + 1.4, hw * 0.45, hh - 2, { fill: '#ffffff', opacity: 0.08 }) +
    `</pattern>`
  );
}

/** A few odd bricks and soot stains over a pattern-filled wall, for life. */
function brickNoise(x0: number, y0: number, x1: number, y1: number, seed: number, dark: string, light: string): string {
  const r = rng(seed);
  const s: string[] = [];
  const count = Math.floor(((x1 - x0) * (y1 - y0)) / 1400);
  for (let k = 0; k < count; k++) {
    const row = Math.floor((y0 + r() * (y1 - y0)) / 7);
    const y = row * 7 + 1.4;
    const off = row % 2 ? 14 : 0;
    const col = Math.floor((x0 + r() * (x1 - x0) - off) / 14);
    const x = col * 14 + off + 1;
    if (x < x0 || x + 12 > x1 || y < y0 || y + 6 > y1) continue;
    s.push(rect(x, y, 12, 5.4, { fill: r() < 0.6 ? dark : light, opacity: 0.35 + r() * 0.3 }));
  }
  return s.join('');
}

function cloud(cx: number, cy: number, rx: number, ry: number, seed: number): string {
  const r = rng(seed);
  const n = 4 + (seed % 2);
  const base = cy + ry * 0.55;
  const x0 = cx - rx;
  const ws = Array.from({ length: n }, (_, i) => 0.7 + r() * 0.5 + (i > 0 && i < n - 1 ? 0.5 : 0));
  const sum = ws.reduce((a, b) => a + b, 0);
  let x = x0;
  let d = `M${n1(x0)} ${n1(base)}`;
  for (const w of ws) {
    const chord = (w / sum) * rx * 2;
    const rad = chord * (0.5 + r() * 0.08);
    x += chord;
    d += `A${n1(rad)} ${n1(Math.min(rad, ry * 1.5))} 0 0 1 ${n1(x)} ${n1(base)}`;
  }
  d += `Q${n1(cx)} ${n1(base + ry * 0.35)} ${n1(x0)} ${n1(base)}Z`;
  return (
    path(d, { fill: '#d6eaf8' }) +
    group([path(d, { fill: '#ffffff' })], `translate(${n1(cx * 0.06)} ${n1(-ry * 0.22 + base * 0.06)}) scale(0.94)`) +
    path(d, { stroke: INK, sw: 2.2 }) +
    path(`M${n1(cx - rx * 0.55)} ${n1(base - ry * 0.55)}q${n1(rx * 0.2)} -${n1(ry * 0.5)} ${n1(rx * 0.45)} -${n1(ry * 0.25)}`, { stroke: '#ffffff', sw: 3, opacity: 0.9 })
  );
}

/** A sash window: white frame, glass with a reflection, a sill. */
function sash(x: number, y: number, w: number, h: number, o: { curtain?: string; flowers?: boolean; seed?: number } = {}): string {
  const s: string[] = [];
  s.push(rect(x - 3, y - 3, w + 6, h + 6, { fill: TRIM, stroke: INK, sw: 1.6 }, 1.5));
  s.push(rect(x, y, w, h, { fill: '#5a7ea8', stroke: INK, sw: 1.2 }));
  s.push(path(poly([[x, y], [x + w, y], [x + w, y + h * 0.35], [x, y + h * 0.7]]), { fill: '#8ab4dc', opacity: 0.55 }));
  if (o.curtain) {
    s.push(path(`M${x + 1} ${y + 1}h${n1(w * 0.3)}q-3 ${n1(h * 0.5)} -${n1(w * 0.3 - 2)} ${h - 2}z`, { fill: o.curtain, stroke: INK, sw: 0.8 }));
    s.push(path(`M${x + w - 1} ${y + 1}h-${n1(w * 0.3)}q3 ${n1(h * 0.5)} ${n1(w * 0.3 - 2)} ${h - 2}z`, { fill: o.curtain, stroke: INK, sw: 0.8 }));
  }
  s.push(path(`M${x} ${n1(y + h / 2)}H${x + w}M${n1(x + w / 2)} ${y}V${y + h}`, { stroke: TRIM, sw: 2.4 }));
  s.push(rect(x - 5, y + h + 2, w + 10, 4, { fill: TRIM, stroke: INK, sw: 1.2 }));
  if (o.flowers) {
    const r = rng(o.seed ?? 5);
    s.push(inked(`M${x - 3} ${y + h + 6}h${w + 6}l-2 8h-${w + 2}z`, '#8a5a3a', 1.2));
    for (let k = 0; k < Math.floor(w / 7); k++) {
      const fx = x + 2 + k * 7 + r() * 2;
      s.push(path(`M${n1(fx - 3)} ${y + h + 7}q3 -7 6 0`, { fill: '#4a9a3a', stroke: INK, sw: 0.6 }));
      s.push(circle(fx, y + h + 3 - r() * 2, 2.2, { fill: r() < 0.6 ? '#e8323a' : '#ff8ab8', stroke: INK, sw: 0.6 }));
    }
  }
  return s.join('');
}

/** A soft cast shadow on the ground (the sun is high on the left). */
function shadow(x: number, y: number, rx: number, ry = 5, o = 0.22): string {
  return ellipse(x + rx * 0.2, y, rx, ry, { fill: '#2a1c30', opacity: o });
}

/** A drop of water. */
function drop(x: number, y: number, k = 1): string {
  return path(`M${n1(x)} ${n1(y - 7 * k)}q${n1(-5 * k)} ${n1(7 * k)} 0 ${n1(10 * k)}q${n1(5 * k)} ${n1(-3 * k)} 0 ${n1(-10 * k)}z`, { fill: '#9adcf4', stroke: INK, sw: 1.1 }) +
    path(`M${n1(x - 1.4 * k)} ${n1(y - 1 * k)}q0 ${n1(2 * k)} ${n1(1.4 * k)} ${n1(2.6 * k)}`, { stroke: '#ffffff', sw: 1.1 });
}

// ---- the far layer: sky, the big wheel, the houses across the canal ---------------------

function sky(): string {
  const s: string[] = [];
  s.push(rect(0, 0, W, H, { fill: 'url(#cnSky)' }));
  s.push(glow('cnSun', 70, 10, 320, '#fff6c8', 0.75, 220));
  s.push(circle(56, -10, 48, { fill: '#ffe680', stroke: INK, sw: 2.4 }));
  s.push(circle(48, -18, 32, { fill: '#fff4b8', opacity: 0.8 }));
  for (let k = 0; k < 7; k++) {
    const a = Math.PI * (0.1 + k * 0.13);
    s.push(path(`M${n1(56 + Math.cos(a) * 58)} ${n1(-10 + Math.sin(a) * 58)}L${n1(56 + Math.cos(a) * 78)} ${n1(-10 + Math.sin(a) * 78)}`, { stroke: '#ffd84a', sw: 4, opacity: 0.8 }));
  }
  s.push(cloud(400, 30, 64, 16, 4));
  s.push(cloud(660, 70, 40, 11, 9));
  s.push(cloud(1170, 24, 84, 20, 7));
  s.push(cloud(1340, 40, 52, 14, 11));
  return s.join('');
}

/** Far away, pale: the big wheel and a church spire over the roofs. */
function skyline(): string {
  const s: string[] = [];
  const far = '#a4cae6';
  const cx = 344;
  const cy = 104;
  const r = 52;
  s.push(circle(cx, cy, r, { stroke: far, sw: 3.4 }));
  s.push(circle(cx, cy, r * 0.94, { stroke: far, sw: 1.2 }));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    s.push(line([cx, cy], [cx + Math.cos(a) * r, cy + Math.sin(a) * r], far, 1.1));
    s.push(rect(cx + Math.cos(a) * r - 3, cy + Math.sin(a) * r - 2, 6, 5, { fill: far }, 1.5));
  }
  s.push(path(`M${cx - 28} 180L${cx} ${cy}L${cx + 28} 180`, { stroke: far, sw: 3 }));
  // A spire, a block of flats, a crane.
  s.push(path('M486 180V112l8 -10l8 10V180Z', { fill: far }));
  s.push(path('M494 102l0 -44', { stroke: far, sw: 3 }) + path('M486 112l8 -54l8 54z', { fill: far }));
  s.push(rect(630, 60, 46, 130, { fill: '#98c0de' }));
  for (let y = 70; y < 180; y += 12) s.push(line([634, y], [672, y], '#b4d4ec', 2));
  s.push(path('M720 190V40M690 44H820M720 40l-24 4M806 44v18', { stroke: far, sw: 3 }));
  return s.join('');
}

/** The backs of the terraced houses across the canal. */
function terrace(): string {
  const s: string[] = [];
  const houses: Array<{ x: number; w: number; top: number; brick: string; seed: number; curtain?: string }> = [
    { x: 236, w: 104, top: 96, brick: 'url(#cnStock)', seed: 3, curtain: '#f4c8d8' },
    { x: 340, w: 96, top: 120, brick: 'url(#cnRed)', seed: 5 },
    { x: 436, w: 112, top: 88, brick: 'url(#cnStock)', seed: 7, curtain: '#ffe6a0' },
    { x: 548, w: 100, top: 108, brick: 'url(#cnPink)', seed: 9 },
    { x: 648, w: 120, top: 92, brick: 'url(#cnStock)', seed: 11, curtain: '#c8e0ff' },
    { x: 768, w: 110, top: 112, brick: 'url(#cnRed)', seed: 13 },
    { x: 878, w: 100, top: 90, brick: 'url(#cnStock)', seed: 15 },
    { x: 978, w: 104, top: 104, brick: 'url(#cnPink)', seed: 17 },
  ];
  for (const h of houses) {
    const r = rng(h.seed);
    // Chimney stack with pots.
    const cx = h.x + 14 + r() * (h.w - 50);
    s.push(rect(cx, h.top - 28, 30, 30, { fill: h.brick, stroke: INK, sw: 1.8 }));
    s.push(inked(`M${n1(cx - 3)} ${h.top - 28}h36v-6h-36z`, TRIM, 1.4));
    for (const px of [cx + 5, cx + 15, cx + 25]) s.push(inked(`M${n1(px - 3.5)} ${h.top - 34}l1 -9h5l1 9z`, '#d8743a', 1.1));
    // Slate roof edge and wall.
    s.push(inked(`M${h.x - 2} ${h.top + 4}L${h.x + 6} ${h.top - 6}H${h.x + h.w - 6}L${h.x + h.w + 2} ${h.top + 4}Z`, '#5a6274', 1.6));
    s.push(rect(h.x, h.top + 4, h.w, 220 - h.top, { fill: h.brick, stroke: INK, sw: 1.8 }));
    s.push(inked(`M${h.x - 3} ${h.top + 10}h${h.w + 6}v-6h-${h.w + 6}z`, TRIM, 1.2));
    // Two rows of sash windows, a drainpipe.
    const ww = 22;
    const cols = Math.max(2, Math.floor((h.w - 12) / 40));
    const gap = (h.w - cols * ww) / (cols + 1);
    for (let c = 0; c < cols; c++) {
      const wx = n1(h.x + gap + c * (ww + gap));
      s.push(sash(wx, h.top + 24, ww, 30, { curtain: c === 0 ? h.curtain : undefined, flowers: c === cols - 1 && r() < 0.6, seed: h.seed }));
      if (h.top + 76 < 190) s.push(sash(wx, h.top + 72, ww, 30, { curtain: c === 1 ? h.curtain : undefined }));
    }
    s.push(path(`M${h.x + h.w - 5} ${h.top + 8}V220`, { stroke: INK, sw: 3.4 }) + path(`M${h.x + h.w - 5} ${h.top + 8}V220`, { stroke: '#4a5060', sw: 1.6 }));
    // Shade where the next house meets this one.
    s.push(rect(h.x + h.w - 10, h.top + 4, 10, 220 - h.top, { fill: '#3a1c30', opacity: 0.12 }));
  }
  // A ginger cat on a sill, a washing line with socks.
  s.push(path('M462 204q-2 -12 4 -14l2 -5l3 4l3 -4l2 5q6 2 4 14z', { fill: '#f08a2c', stroke: INK, sw: 1.2 }));
  s.push(circle(467, 194, 1, { fill: INK }) + circle(473, 194, 1, { fill: INK }));
  s.push(path('M244 150Q290 162 336 150', { stroke: INK, sw: 1 }));
  for (const [x, c] of [[262, '#ff8ab8'], [282, '#ffd84a'], [302, '#7ac8f0'], [318, '#ffffff']] as Array<[number, string]>) {
    s.push(inked(`M${x} 156v9l5 3l2 -3l-3 -2v-7z`, c, 1));
  }
  return s.join('');
}

/** The plane tree on the far bank, left of the lock. */
function planeTree(): string {
  const s: string[] = [];
  s.push(inked('M548 240C552 200 546 170 556 140L566 140C572 176 568 206 574 240Z', '#8a7a62', 2));
  s.push(path('M556 190q-14 -10 -24 -30M566 170q12 -12 20 -30', { stroke: INK, sw: 4 }) + path('M556 190q-14 -10 -24 -30M566 170q12 -12 20 -30', { stroke: '#8a7a62', sw: 2.2 }));
  s.push(path('M552 220q6 -4 12 0M556 180q4 -3 8 0', { stroke: '#c8b89a', sw: 2 }));
  const crown: Array<[number, number, number, number, number]> = [
    [520, 122, 50, 40, 31], [600, 112, 56, 44, 37], [560, 86, 60, 44, 41], [508, 162, 40, 30, 43], [612, 160, 46, 32, 47],
  ];
  for (const [x, y, rx, ry, seed] of crown) s.push(path(puff(x, y, rx, ry, 8, seed, 0.16), { fill: IVY, stroke: INK, sw: 2.2 }));
  for (const [x, y, rx, ry, seed] of crown) s.push(path(puff(x - rx * 0.22, y - ry * 0.25, rx * 0.6, ry * 0.5, 6, seed + 1, 0.18), { fill: IVY_LT, opacity: 0.7 }));
  for (const [x, y, rx, ry, seed] of crown) s.push(path(puff(x + rx * 0.28, y + ry * 0.3, rx * 0.5, ry * 0.4, 6, seed + 2, 0.18), { fill: IVY_DK, opacity: 0.5 }));
  return s.join('');
}

export function farArt(ownSky?: string): string {
  return [
    defs(
      linear('cnSky', 0, 0, 0, 300, [[0, SKY_TOP], [0.6, '#8ccdf6'], [1, SKY_LOW]]),
      bricks('cnStock', STOCK, '#f0dcb4', STOCK_SH, 20, 10),
      bricks('cnRed', RED_BRICK, '#e8a090', RED_BRICK_SH, 20, 10),
      bricks('cnPink', '#e8928e', '#f8c0b8', '#c46a6c', 20, 10),
      grainDefs(53)
    ),
    ownSky ?? sky(),
    skyline(),
    terrace(),
    planeTree(),
    group([grainOverlay(W, H, 0.28, 0.18)]),
  ].join('');
}

// ---- the backdrop: bridge, steps, the far bank, water, lock, station, towpath ---------------

/** The far bank: buddleia, an iron fence, the towpath, the wall down to the water. */
function farBank(): string {
  const s: string[] = [];
  const { fence, path: fp, coping } = CN.far;
  const x0 = CN.bridge.x1 - 4;
  const x1 = CN.gateR.x + 10;
  // Bushes behind the fence, with purple buddleia spikes.
  const r = rng(71);
  for (let x = x0 + 10; x < x1; x += 46 + r() * 20) {
    const y = 214 + r() * 10;
    s.push(path(puff(x, y, 34 + r() * 10, 22 + r() * 6, 7, Math.floor(x), 0.2), { fill: IVY, stroke: INK, sw: 1.8 }));
    s.push(path(puff(x - 8, y - 6, 18, 10, 5, Math.floor(x) + 1, 0.2), { fill: IVY_LT, opacity: 0.6 }));
    if (r() < 0.6) {
      for (let k = 0; k < 3; k++) {
        const bx = x - 16 + k * 14 + r() * 6;
        const by = y - 14 - r() * 10;
        s.push(path(`M${n1(bx)} ${n1(by + 14)}q-4 -10 2 -18q5 8 -2 18z`, { fill: '#a070d0', stroke: INK, sw: 1 }));
        s.push(path(`M${n1(bx)} ${n1(by + 10)}q-1 -6 1 -10`, { stroke: '#d0b0f0', sw: 1.2 }));
      }
    }
  }
  // The iron fence: rails and spear-topped bars.
  s.push(path(`M${x0} ${fence + 6}H${x1}M${x0} ${fp - 2}H${x1}`, { stroke: INK, sw: 2.6 }));
  for (let x = x0 + 4; x < x1; x += 9) {
    s.push(path(`M${x} ${fence + 2}V${fp}`, { stroke: INK, sw: 1.8 }));
    s.push(path(`M${x - 2} ${fence + 3}l2 -5l2 5z`, { fill: INK }));
  }
  // The far towpath: gravel, lit by the sun.
  s.push(rect(x0, fp, x1 - x0, coping - fp, { fill: '#c8bca4' }));
  s.push(rect(x0, fp, x1 - x0, 4, { fill: '#a89c84', opacity: 0.7 }));
  for (let k = 0; k < 60; k++) s.push(circle(x0 + r() * (x1 - x0), fp + 5 + r() * 9, 0.8 + r() * 0.8, { fill: '#8a7e68', opacity: 0.6 }));
  // Coping stones, then the brick wall down to the water.
  s.push(rect(x0, coping, x1 - x0, 7, { fill: STONE, stroke: INK, sw: 1.6 }));
  for (let x = x0 + 30; x < x1; x += 38) s.push(line([x, coping], [x, coping + 7], INK, 1));
  s.push(rect(x0, coping + 7, x1 - x0, CN.water.top - coping - 7, { fill: 'url(#cnStockBg)' }));
  s.push(rect(x0, CN.water.top - 9, x1 - x0, 9, { fill: '#3a6a3a', opacity: 0.45 }));
  s.push(path(`M${x0} ${coping + 7}H${x1}`, { stroke: INK, sw: 1.4 }));
  // Iron mooring rings in the wall.
  for (const x of [330, 470]) s.push(circle(x, coping + 15, 4, { stroke: INK, sw: 2.4 }) + circle(x, coping + 15, 4, { stroke: '#6a6a74', sw: 1 }));
  return s.join('');
}

/** The water of the canal, from under the bridge to the lock gate. */
function water(): string {
  const s: string[] = [];
  const { top, bottom } = CN.water;
  const x0 = 120;
  const x1 = CN.gateR.x + 6;
  s.push(rect(x0, top, x1 - x0, bottom - top + 8, { fill: 'url(#cnWater)' }));
  // The far wall's reflection, then glints of sky.
  s.push(rect(x0, top, x1 - x0, 7, { fill: '#2a5a4a', opacity: 0.45 }));
  const r = rng(91);
  for (let k = 0; k < 40; k++) {
    const x = x0 + r() * (x1 - x0);
    const y = top + 10 + r() * 44;
    const w = 6 + r() * 18;
    s.push(path(`M${n1(x)} ${n1(y)}q${n1(w / 2)} -2 ${n1(w)} 0`, { stroke: '#d8f4f0', sw: 1.5, opacity: 0.45 + r() * 0.35 }));
  }
  // Ducks' feathers? No — a crisp packet and a leaf, floating.
  s.push(path('M540 316q6 -6 12 0q-6 4 -12 0z', { fill: '#9ac85a', stroke: INK, sw: 1 }));
  return s.join('');
}

/** The dark arch under the bridge. */
function archShape(inset = 0): string {
  const b = CN.bridge;
  const cx = (b.archL + b.archR) / 2;
  const rx = (b.archR - b.archL) / 2 - inset;
  const ry = CN.water.top - b.crown - inset;
  return `M${n1(cx - rx)} ${CN.water.top + 8}V${CN.water.top}A${n1(rx)} ${n1(ry)} 0 0 1 ${n1(cx + rx)} ${CN.water.top}V${CN.water.top + 8}Z`;
}

function bridge(): string {
  const b = CN.bridge;
  const s: string[] = [];
  const cx = (b.archL + b.archR) / 2;
  // The face of the bridge: brick from the parapet down to the water.
  s.push(rect(-4, b.parapet, b.x1 + 4, CN.water.top + 8 - b.parapet, { fill: 'url(#cnBridge)' }));
  s.push(brickNoise(0, b.deck + 8, b.x1, CN.water.top, 23, '#7a2a1c', '#e8a888'));
  // The stone ring round the arch.
  const rx = (b.archR - b.archL) / 2;
  const ry = CN.water.top - b.crown;
  s.push(path(archShape(-14), { fill: STONE_SH }));
  s.push(path(archShape(-12), { fill: STONE }));
  // The arch: dark and cold inside, the far end a pale glimmer.
  s.push(path(archShape(), { fill: 'url(#cnArch)' }));
  s.push(path(`M${cx - 40} ${CN.water.top}A40 56 0 0 1 ${cx + 40} ${CN.water.top}Z`, { fill: '#3a5560', opacity: 0.6 }));
  s.push(path(`M${cx - 24} ${CN.water.top}A24 34 0 0 1 ${cx + 24} ${CN.water.top}Z`, { fill: '#a8d0c8', opacity: 0.5 }));
  // The water inside, darker, with the glimmer's reflection.
  s.push(path(`M${b.archL} ${CN.water.top}H${b.archR}V${CN.water.top + 12}H${b.archL}Z`, { fill: '#163032', opacity: 0.75 }));
  s.push(ellipse(cx, CN.water.top + 4, 26, 3, { fill: '#a8d0c8', opacity: 0.45 }));
  // Moss and drips inside the arch.
  s.push(path(archShape(4), { stroke: '#3a6a3a', sw: 6, opacity: 0.45 }));
  for (const [x, y] of [[130, 190], [196, 186], [228, 240], [104, 232]] as Pt[]) s.push(path(`M${x} ${y}v7`, { stroke: '#8ac8d8', sw: 1.6, opacity: 0.8 }) + circle(x, y + 12, 1.4, { fill: '#8ac8d8', opacity: 0.8 }));
  for (let k = 0; k <= 16; k++) {
    const a = Math.PI * (1 - k / 16);
    const x0 = cx + Math.cos(a) * rx;
    const y0 = CN.water.top - Math.sin(a) * ry;
    const x1 = cx + Math.cos(a) * (rx + 12);
    const y1 = CN.water.top - Math.sin(a) * (ry + 12);
    s.push(line([x0, y0], [x1, y1], INK, 1.1));
  }
  s.push(path(`M${cx - rx - 12} ${CN.water.top}A${rx + 12} ${ry + 12} 0 0 1 ${cx + rx + 12} ${CN.water.top}`, { stroke: INK, sw: 2 }));
  s.push(path(`M${cx - rx} ${CN.water.top}A${rx} ${ry} 0 0 1 ${cx + rx} ${CN.water.top}`, { stroke: INK, sw: 2.4 }));
  // The keystone.
  s.push(inked(`M${cx - 9} ${b.crown + 2}L${cx - 11} ${b.crown - 16}H${cx + 11}L${cx + 9} ${b.crown + 2}Z`, '#e8e0cc', 1.6));
  // The string course at the deck, the parapet with its coping.
  s.push(rect(-4, b.deck, b.x1 + 4, 8, { fill: STONE, stroke: INK, sw: 1.8 }));
  s.push(rect(36, b.parapet + 8, b.x1 - 36, b.deck - b.parapet - 8, { fill: 'url(#cnBridge)', stroke: INK, sw: 1.8 }));
  s.push(rect(32, b.parapet, b.x1 - 30, 9, { fill: STONE, stroke: INK, sw: 1.8 }, 1.5));
  s.push(path(`M34 ${b.parapet + 2}H${b.x1 - 2}`, { stroke: '#fbf6ea', sw: 2 }));
  for (let x = 70; x < b.x1; x += 44) s.push(line([x, b.parapet], [x, b.parapet + 9], INK, 1));
  // Ivy tumbling over the parapet; ferns in the joints.
  const r = rng(29);
  for (let k = 0; k < 9; k++) {
    const x = 150 + k * 12 + r() * 6;
    const len = 20 + r() * 50;
    s.push(path(`M${n1(x)} ${b.parapet + 6}q${n1(-6 + r() * 12)} ${n1(len / 2)} ${n1(-4 + r() * 8)} ${n1(len)}`, { stroke: IVY_DK, sw: 1.6 }));
    for (let j = 0; j < len; j += 9) {
      s.push(path(puff(x + (r() - 0.5) * 6, b.parapet + 8 + j, 4.4, 3.6, 3, k * 10 + j, 0.3), { fill: j % 18 ? IVY : IVY_LT, stroke: INK, sw: 0.8 }));
    }
  }
  const fern = (x: number, y: number, k: number, flip: number) => {
    const f: string[] = [];
    for (let i = 0; i < 4; i++) {
      const a = -1.4 + i * 0.5;
      const ex = Math.cos(a) * 22 * k * flip;
      const ey = Math.sin(a) * 18 * k;
      f.push(path(`M${x} ${y}q${n1(ex * 0.5)} ${n1(ey - 8)} ${n1(ex)} ${n1(ey)}`, { stroke: '#4a9a3a', sw: 2.2 }));
      for (let j = 1; j < 4; j++) f.push(ellipse(x + (ex * j) / 4, y + (ey * j) / 4 - 3, 3, 1.4, { fill: '#5aaa44', opacity: 0.9 }));
    }
    return f.join('');
  };
  s.push(fern(242, 210, 1, -1) + fern(84, 236, 0.9, 1) + fern(222, 120, 0.8, -1));
  // Light from the left on the bridge's face, shade under the deck.
  s.push(rect(36, b.deck + 8, b.x1 - 36, 10, { fill: '#3a1c30', opacity: 0.18 }));
  return s.join('');
}

/** The stone steps from the bridge down to the towpath, an iron railing along them. */
function steps(): string {
  const s: string[] = [];
  const { x0, y0, x1, y1, n } = CN.steps;
  const L = CN.landing;
  const dx = (x1 - x0) / n;
  const dy = (y1 - y0) / n;
  // The solid side of the steps (brick), down to the ground.
  let side = `M-4 ${y0}`;
  for (let i = 0; i < n; i++) side += `H${n1(x0 + (i + 1) * dx)}V${n1(y0 + (i + 1) * dy)}`;
  side += `H${L.x1}V${L.front}H${L.x1}V${CN.path + 30}H-4Z`;
  s.push(path(side, { fill: 'url(#cnRedBg)' }));
  s.push(`<clipPath id="cnStepSide"><path d="${side}"/></clipPath>`);
  s.push(group(brickNoise(0, y0 + 30, L.x1, CN.path, 33, RED_BRICK_SH, '#e8a090'), undefined, 'clip-path="url(#cnStepSide)"'));
  // A bit of shade on the wall under the steps; moss at the bottom.
  s.push(path(`M-4 ${y0 + 20}L${x1 - 20} ${y1 + 10}V${CN.path + 30}H-4Z`, { fill: '#3a1c30', opacity: 0.16 }));
  s.push(rect(-4, CN.path - 4, L.x0 + 10, 30, { fill: '#4a7a3a', opacity: 0.25 }));
  // The treads: stone nosings catching the sun.
  for (let i = 0; i < n; i++) {
    const tx = x0 + i * dx;
    const ty = y0 + (i + 1) * dy;
    s.push(rect(n1(tx - 2), n1(ty - 4), n1(dx + 6), 5, { fill: STONE, stroke: INK, sw: 1.3 }, 1));
    s.push(path(`M${n1(tx)} ${n1(ty - 3)}h${n1(dx)}`, { stroke: '#fbf6ea', sw: 1.4 }));
  }
  // The landing at the bottom: wide stone slabs, a front edge.
  s.push(inked(`M${L.x0} ${L.y}H${L.x1}V${L.front}H${L.x0}Z`, STONE, 1.8));
  s.push(rect(L.x0, L.y, L.x1 - L.x0, 4, { fill: '#fbf6ea', opacity: 0.8 }));
  s.push(rect(L.x0, L.front - 8, L.x1 - L.x0, 8, { fill: STONE_SH }));
  s.push(path(`M${L.x0} ${L.front - 8}H${L.x1}M140 ${L.y}V${L.front - 8}M180 ${L.y}V${L.front - 8}`, { stroke: INK, sw: 1.2 }));
  s.push(path(`M${L.x0} ${L.front}H${L.x1}`, { stroke: INK, sw: 2 }));
  // The railing: a handrail along the steps and posts with ball tops.
  const rail = (t: number): Pt => [x0 + 6 + t * (x1 - x0 + 10), y0 - 40 + t * (y1 - y0)];
  const [ax, ay] = rail(0);
  const [bx, by] = rail(1);
  s.push(path(`M${n1(ax)} ${n1(ay)}L${n1(bx)} ${n1(by)}L${n1(bx + 26)} ${n1(by)}`, { stroke: INK, sw: 5 }) +
    path(`M${n1(ax)} ${n1(ay)}L${n1(bx)} ${n1(by)}L${n1(bx + 26)} ${n1(by)}`, { stroke: '#3a3a48', sw: 2.6 }) +
    path(`M${n1(ax)} ${n1(ay - 1)}L${n1(bx)} ${n1(by - 1)}`, { stroke: '#8a8a9a', sw: 0.9 }));
  for (let i = 0; i <= 6; i++) {
    const [px, py] = rail(i / 6);
    s.push(path(`M${n1(px)} ${n1(py)}V${n1(py + 40)}`, { stroke: INK, sw: 3.4 }) + path(`M${n1(px)} ${n1(py)}V${n1(py + 40)}`, { stroke: '#3a3a48', sw: 1.6 }));
    s.push(circle(px, py - 3, 3.4, { fill: '#3a3a48', stroke: INK, sw: 1.2 }));
    if (i < 6) {
      const [qx, qy] = rail((i + 0.5) / 6);
      s.push(path(`M${n1(qx)} ${n1(qy)}V${n1(qy + 40)}`, { stroke: INK, sw: 1.8 }));
    }
  }
  s.push(path(`M${n1(bx + 26)} ${n1(by)}V${n1(by + 40)}`, { stroke: INK, sw: 3.4 }) + circle(bx + 26, by - 3, 3.4, { fill: '#3a3a48', stroke: INK, sw: 1.2 }));
  return s.join('');
}

/** The lock's two wooden gates (behind the giant) with their paddle gear. */
function gate(x: number, w: number, top: number, flip: boolean): string {
  const s: string[] = [];
  const bottom = CN.water.bottom + 4;
  s.push(inked(`M${x} ${top}H${x + w}V${bottom}H${x}Z`, TIMBER, 2.2));
  for (let k = 1; k < 4; k++) s.push(line([x + (w * k) / 4, top + 4], [x + (w * k) / 4, bottom], TIMBER_SH, 1.2));
  for (const y of [top + 30, top + 70]) s.push(rect(x - 1, y, w + 2, 5, { fill: '#3a3a48', stroke: INK, sw: 1 }));
  s.push(rect(flip ? x : x + w - 8, top + 4, 8, bottom - top - 4, { fill: '#1e1424', opacity: 0.25 }));
  s.push(rect(flip ? x + w - 6 : x + 2, top + 4, 4, bottom - top - 8, { fill: '#a87a5a', opacity: 0.5 }));
  // The walkway on top with a white handrail.
  s.push(rect(x - 4, top - 6, w + 8, 8, { fill: '#6a4a32', stroke: INK, sw: 1.6 }));
  s.push(path(`M${x} ${top - 6}V${top - 30}H${x + w}V${top - 6}`, { stroke: INK, sw: 3.6 }) + path(`M${x} ${top - 6}V${top - 30}H${x + w}V${top - 6}`, { stroke: TRIM, sw: 1.8 }));
  // The paddle gear: a black post with a little cog.
  const gx = x + w / 2;
  s.push(rect(gx - 4, top - 24, 8, 18, { fill: '#2a2a32', stroke: INK, sw: 1.2 }));
  s.push(circle(gx, top - 26, 6, { fill: '#3a3a44', stroke: INK, sw: 1.2 }) + circle(gx, top - 26, 2, { fill: GOLD }));
  // Wet and green at the waterline.
  s.push(rect(x, CN.water.top - 6, w, 8, { fill: '#2a5a3a', opacity: 0.5 }));
  return s.join('');
}

/** The back of the Underground station: tiles, a closed gate, the clock. */
function station(): string {
  const s: string[] = [];
  const { x0, x1, roof, tiles, base } = CN.station;
  // Upper storey: yellow stock brick with arched windows, a cornice, a parapet.
  s.push(rect(x0, roof, x1 - x0 + 4, tiles - roof, { fill: 'url(#cnStockBg)' }));
  s.push(brickNoise(x0, roof + 20, x1, tiles, 81, STOCK_SH, '#f0dcb4'));
  s.push(inked(`M${x0 - 4} ${roof + 14}H${x1 + 4}V${roof}H${x0 - 4}Z`, STONE, 2));
  s.push(path(`M${x0 - 2} ${roof + 3}H${x1 + 4}`, { stroke: '#fbf6ea', sw: 2 }));
  s.push(rect(x0 + 200, roof - 24, 34, 24, { fill: 'url(#cnStockBg)', stroke: INK, sw: 1.8 }));
  s.push(inked(`M${x0 + 197} ${roof - 24}h40v-5h-40z`, STONE, 1.4));
  for (const wx of [1262, 1326]) {
    s.push(inked(`M${wx} ${tiles - 14}V${roof + 46}A20 20 0 0 1 ${wx + 40} ${roof + 46}V${tiles - 14}Z`, TRIM, 2));
    s.push(inked(`M${wx + 4} ${tiles - 16}V${roof + 47}A16 16 0 0 1 ${wx + 36} ${roof + 47}V${tiles - 16}Z`, '#5a7ea8', 1.2));
    s.push(path(`M${wx + 4} ${roof + 70}L${wx + 36} ${roof + 52}V${roof + 62}L${wx + 4} ${roof + 82}Z`, { fill: '#8ab4dc', opacity: 0.55 }));
    s.push(path(`M${wx + 20} ${roof + 31}V${tiles - 16}M${wx + 4} ${roof + 64}H${wx + 36}`, { stroke: TRIM, sw: 2.2 }));
  }
  // The tiled wall: white tiles, a green band at the top, green tiles below.
  s.push(rect(x0, tiles, x1 - x0 + 4, base - tiles, { fill: 'url(#cnTiles)' }));
  s.push(rect(x0, tiles, x1 - x0 + 4, 12, { fill: TILE_GREEN, stroke: INK, sw: 1.8 }));
  s.push(path(`M${x0} ${tiles + 3}H${x1 + 4}`, { stroke: '#5ac08a', sw: 1.6 }));
  s.push(rect(x0, base - 46, x1 - x0 + 4, 46, { fill: 'url(#cnTilesGreen)' }));
  s.push(rect(x0, base - 50, x1 - x0 + 4, 5, { fill: TILE_GREEN_SH, stroke: INK, sw: 1.2 }));
  s.push(path(`M${x0} ${tiles}V${base}`, { stroke: INK, sw: 2.6 }));
  s.push(rect(x0, roof, 10, base - roof, { fill: '#3a1c30', opacity: 0.14 }));
  // The gate: a dark doorway with a folding steel grille, a chain, a paper sign.
  const g = CN.gate;
  s.push(inked(`M${g.x - 8} ${g.y + g.h}V${g.y - 4}H${g.x + g.w + 8}V${g.y + g.h}Z`, TILE_GREEN, 2));
  s.push(inked(`M${g.x} ${g.y + g.h}V${g.y + 6}H${g.x + g.w}V${g.y + g.h}Z`, '#232a3a', 2));
  for (let k = 0; k < 13; k++) {
    const gx = g.x + 3 + k * 9;
    s.push(path(`M${gx} ${g.y + 8}l9 14l-9 14l9 14l-9 14l9 14l-9 14l9 14l-9 14l9 14l-9 14`, { stroke: '#9aa4b4', sw: 1.4 }));
    s.push(path(`M${gx} ${g.y + 8}V${g.y + g.h}`, { stroke: '#c4ccd8', sw: 1.8 }));
  }
  s.push(path(`M${g.x} ${g.y + 8}H${g.x + g.w}`, { stroke: '#c4ccd8', sw: 3 }));
  // The chain, looped across, and a padlock.
  const chain: Pt[] = [];
  for (let k = 0; k <= 12; k++) {
    const t = k / 12;
    chain.push([g.x + 6 + t * (g.w - 12), g.y + 84 + Math.sin(t * Math.PI) * 14]);
  }
  for (const [cx, cy] of chain) s.push(ellipse(cx, cy, 4.4, 2.8, { stroke: INK, sw: 2.6 }) + ellipse(cx, cy, 4.4, 2.8, { stroke: '#b8b8c4', sw: 1.2 }));
  s.push(inked(`M${g.x + g.w / 2 - 8} ${g.y + 100}h16v14h-16z`, GOLD, 1.6) + path(`M${g.x + g.w / 2 - 5} ${g.y + 100}v-5a5 5 0 0 1 10 0v5`, { stroke: INK, sw: 2.4 }));
  s.push(circle(g.x + g.w / 2, g.y + 106, 1.8, { fill: INK }));
  s.push(group([
    inked('M-30 -18h60v36h-60z', '#fffdf2', 1.4),
    rect(-7, -21, 14, 6, { fill: '#e8e0b0', opacity: 0.9 }),
    text(0, -4, 'CLOSED TODAY.', { size: 7, fill: RED, family: HAND, weight: 700 }),
    text(0, 10, 'SORRY!', { size: 10, fill: '#2a2030', family: HAND, weight: 700 }),
  ], `translate(${g.x + g.w / 2 + 2} ${g.y + 44}) rotate(-4)`));
  // The blue sign over the gate.
  s.push(rect(g.x + 4, g.y - 24, g.w - 8, 16, { fill: '#ffffff', stroke: INK, sw: 1.4 }, 8));
  s.push(rect(g.x + 7, g.y - 21.5, g.w - 14, 11, { fill: '#2a62b8' }, 5.5));
  s.push(text(g.x + g.w / 2, g.y - 12.6, 'UNDERGROUND', { size: 9.4, fill: '#ffffff', spacing: 0.6 }));
  // A poster next to the gate, a green drainpipe.
  s.push(group([
    inked('M-18 -26h36v52h-36z', '#fff4c8', 1.4),
    rect(-14, -22, 28, 18, { fill: '#ffb84a' }),
    circle(-4, -13, 5, { fill: RED, stroke: INK, sw: 0.8 }) + circle(6, -12, 4, { fill: '#7ac84a', stroke: INK, sw: 0.8 }),
    text(0, 6, 'MARKET', { size: 6.4, fill: INK }),
    text(0, 15, 'MONDAYS', { size: 5.4, fill: RED }),
  ], `translate(1270 236) rotate(2)`));
  s.push(path(`M1296 ${roof + 14}V${base}`, { stroke: INK, sw: 5 }) + path(`M1296 ${roof + 14}V${base}`, { stroke: TILE_GREEN, sw: 3 }));
  s.push(rect(1291, 200, 10, 4, { fill: TILE_GREEN_SH, stroke: INK, sw: 1 }) + rect(1291, 290, 10, 4, { fill: TILE_GREEN_SH, stroke: INK, sw: 1 }));
  return s.join('');
}

/** The station clock on its iron bracket: twelve o'clock. */
function stationClock(): string {
  const { x, y, r } = CN.clock;
  const s: string[] = [];
  s.push(path(`M${x + r - 2} ${y}H${CN.station.x0 + 26}M${x + 6} ${y - r + 2}Q${x + 20} ${y - 30} ${CN.station.x0 + 26} ${y - 16}`, { stroke: INK, sw: 4.4 }));
  s.push(path(`M${x + r - 2} ${y}H${CN.station.x0 + 26}M${x + 6} ${y - r + 2}Q${x + 20} ${y - 30} ${CN.station.x0 + 26} ${y - 16}`, { stroke: '#3a3a48', sw: 2.2 }));
  s.push(path(`M${x + 26} ${y - 10}q6 -10 14 -4q-8 2 -6 10`, { stroke: INK, sw: 2 }));
  s.push(rect(CN.station.x0 + 24, y - 22, 8, 30, { fill: '#3a3a48', stroke: INK, sw: 1.4 }));
  s.push(circle(x, y, r + 3, { fill: '#2a2a32', stroke: INK, sw: 2 }));
  s.push(circle(x, y, r, { fill: '#fffdf4', stroke: INK, sw: 1.4 }));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    s.push(line([x + Math.sin(a) * (r - 2), y - Math.cos(a) * (r - 2)], [x + Math.sin(a) * (r - (k % 3 ? 4 : 6)), y - Math.cos(a) * (r - (k % 3 ? 4 : 6))], INK, k % 3 ? 1 : 1.8));
  }
  // Both hands up: twelve o'clock.
  s.push(path(`M${x} ${y}V${y - r + 7}`, { stroke: INK, sw: 2.8 }) + path(`M${x} ${y}V${y - r + 3}`, { stroke: INK, sw: 1.6 }));
  s.push(circle(x, y, 1.8, { fill: RED }));
  s.push(path(`M${x - r + 5} ${y - 7}a${r - 4} ${r - 4} 0 0 1 9 -8`, { stroke: '#ffffff', sw: 1.8, opacity: 0.8 }));
  return s.join('');
}

/** A fruit crate (front and top), "CRUMPET ST. MARKET" stencilled on. */
export function crate(x: number, y: number, w: number, h: number, seed: number): string {
  const s: string[] = [];
  const r = rng(seed);
  const d = Math.round(h * 0.18);
  s.push(inked(`M${x} ${y}L${x + d} ${y - d}H${x + w + d}L${x + w} ${y}Z`, '#e0b878', 1.4));
  s.push(path(`M${x + d * 0.6} ${y - d * 0.4}H${x + w + d * 0.4}`, { stroke: '#6a4a2a', sw: 1, opacity: 0.6 }));
  s.push(inked(`M${x + w} ${y}L${x + w + d} ${y - d}V${y + h - d}L${x + w} ${y + h}Z`, '#a87a48', 1.4));
  s.push(inked(`M${x} ${y}H${x + w}V${y + h}H${x}Z`, '#d6a868', 1.6));
  const slats = 3;
  for (let k = 1; k < slats; k++) s.push(line([x, y + (h * k) / slats], [x + w, y + (h * k) / slats], '#8a5a2a', 1.2));
  s.push(path(`M${x + 3} ${y}V${y + h}M${x + w - 3} ${y}V${y + h}`, { stroke: '#8a5a2a', sw: 1 }));
  s.push(rect(x + 1, y + 1, w - 2, 2.4, { fill: '#f6d8a0', opacity: 0.8 }));
  const k = w / 60;
  s.push(text(x + w / 2, y + h / 2 - 1 * k, 'CRUMPET ST.', { size: n1(7.4 * k), fill: '#7a2a1a', family: HAND, weight: 700, rotate: (r() - 0.5) * 4 }));
  s.push(text(x + w / 2, y + h / 2 + 8 * k, 'MARKET', { size: n1(7.4 * k), fill: '#7a2a1a', family: HAND, weight: 700, rotate: (r() - 0.5) * 4 }));
  return s.join('');
}

function crates(): string {
  const s: string[] = [];
  const c = CN.crates;
  s.push(shadow(c.x + c.w, c.y + 3 * c.h + 2, c.w + 12, 5, 0.25));
  for (let col = 0; col < 2; col++) {
    for (let row = 2; row >= 0; row--) {
      const x = c.x + col * (c.w + 1) + (row === 1 ? 2 : 0) - (row === 0 ? 1 : 0);
      s.push(crate(x, c.y + row * c.h, c.w, c.h, 3 + col * 3 + row));
    }
  }
  // The lone crate's shadow (the crate itself is a layer of its own: CRATE_BOX).
  const one = CN.crate;
  s.push(shadow(one.x + one.w / 2, one.y + one.h, one.w * 0.66, 5, 0.25));
  return s.join('');
}

/** The seventh crate, alone on the towpath in front of the gate: a layer of
 *  its own, so the skating ring passes behind it while Peanut stands on it
 *  (spec §2.8), and tiny Peanut can stand on it after the POPs. */
export const CRATE_BOX = { x: CN.crate.x - 4, y: CN.crate.y - 12, w: CN.crate.w + 16, h: CN.crate.h + 16 };
export function crateArt(): string {
  const one = CN.crate;
  return cut(CRATE_BOX.x, CRATE_BOX.y, crate(one.x, one.y, one.w, one.h, 19));
}

/** The near towpath: coping stones along the water, cobbles, weeds, puddles. */
function towpath(): string {
  const s: string[] = [];
  const top = CN.coping;
  const xw = CN.gateR.x + CN.gateR.w;
  // Cobbles all along, darker at the back.
  s.push(rect(-4, top, W + 8, H - top, { fill: 'url(#cnSetts)' }));
  s.push(rect(-4, top, W + 8, H - top, { fill: 'url(#cnGround)' }));
  // Coping stones along the water (from the steps to the lock gate).
  s.push(rect(CN.landing.x1 - 100, top - 2, xw - CN.landing.x1 + 100, 12, { fill: STONE, stroke: INK, sw: 1.8 }, 2));
  s.push(path(`M${CN.landing.x1 - 98} ${top}H${xw}`, { stroke: '#fbf6ea', sw: 2 }));
  for (let x = CN.landing.x1 - 60; x < xw; x += 46) s.push(line([x, top - 2], [x, top + 10], INK, 1.1));
  s.push(rect(CN.landing.x1 - 100, top + 10, xw - CN.landing.x1 + 100, 4, { fill: '#3a1c30', opacity: 0.18 }));
  // In front of the station: a kerb at the wall.
  s.push(rect(CN.station.x0, CN.station.base - 2, W - CN.station.x0 + 4, 8, { fill: STONE_SH, stroke: INK, sw: 1.4 }));
  // Weeds along the coping and the wall; little daisies.
  const r = rng(47);
  for (let k = 0; k < 38; k++) {
    const x = 120 + r() * (W - 140);
    const y = (x > CN.station.x0 ? CN.station.base + 6 : top + 12) + r() * 4;
    s.push(path(`M${n1(x - 5)} ${n1(y)}q2 -8 3 -10q1 6 2 10q2 -10 5 -12q-1 8 -2 12z`, { fill: r() < 0.5 ? IVY : IVY_LT, stroke: INK, sw: 0.8 }));
    if (r() < 0.25) s.push(circle(x + 3, y - 9, 2, { fill: '#ffffff', stroke: INK, sw: 0.6 }) + circle(x + 3, y - 9, 0.8, { fill: '#ffd84a' }));
  }
  // Puddles from Peanut's splashes, with sky in them.
  for (const [x, y, rx] of [[300, 424, 40], [662, 436, 52], [880, 392, 26], [1010, 420, 34]] as Array<[number, number, number]>) {
    s.push(ellipse(x, y, rx, rx * 0.2, { fill: '#7ac0e8', stroke: '#5a5a6a', sw: 1.4, opacity: 0.85 }));
    s.push(path(`M${x - rx * 0.5} ${y - 1}q${rx * 0.3} -2 ${rx * 0.6} 0`, { stroke: '#ffffff', sw: 1.6, opacity: 0.8 }));
  }
  // A drain grate.
  s.push(rect(1110, 432, 30, 12, { fill: '#3a3a44', stroke: INK, sw: 1.2 }, 1));
  for (let x = 1114; x < 1138; x += 5) s.push(line([x, 434], [x, 442], '#6a6a74', 1));
  // The bridge's shadow over the bottom of the steps.
  s.push(path(`M-4 ${top}H130L170 ${H}H-4Z`, { fill: '#2a1c30', opacity: 0.12 }));
  return s.join('');
}

/** The iron bollard the boat is tied to (Mrs Dollop's refuge). */
function bollard(): string {
  const { x, top, base } = CN.bollard;
  const s: string[] = [];
  s.push(shadow(x + 4, base, 16, 4, 0.3));
  s.push(inked(`M${x - 9} ${base}Q${x - 8} ${top + 10} ${x - 6} ${top + 6}H${x + 6}Q${x + 8} ${top + 10} ${x + 9} ${base}Z`, '#2a2a34', 1.8));
  s.push(inked(`M${x - 11} ${top + 7}Q${x} ${top - 3} ${x + 11} ${top + 7}Q${x} ${top + 12} ${x - 11} ${top + 7}Z`, '#3a3a46', 1.6));
  s.push(path(`M${x - 5} ${top + 12}Q${x - 6} ${base - 8} ${x - 5} ${base - 2}`, { stroke: '#8a8a9a', sw: 1.6, opacity: 0.8 }));
  s.push(ellipse(x - 3, top + 4, 4, 1.4, { fill: '#9a9aaa', opacity: 0.8 }));
  return s.join('');
}

/** "DON'T SWIM IN THE CANAL." — an enamel sign on a post (a layer of its
 *  own: it stands in front of the boat's stern). */
export const SIGN_BOX = { x: CN.sign.x - 6, y: CN.sign.y - 6, w: CN.sign.w + 18, h: CN.path + 12 - CN.sign.y };
export function signArt(): string {
  return cut(SIGN_BOX.x, SIGN_BOX.y, sign());
}
function sign(): string {
  const { x, y, w, h, post } = CN.sign;
  const s: string[] = [];
  s.push(shadow(post + 2, CN.path + 2, 10, 3, 0.3));
  s.push(path(`M${post} ${y + h}V${CN.path + 2}`, { stroke: INK, sw: 5 }) + path(`M${post} ${y + h}V${CN.path + 2}`, { stroke: '#3a3a48', sw: 2.8 }));
  s.push(group([
    rect(0, 0, w, h, { fill: '#fffdf4', stroke: INK, sw: 2 }, 3),
    rect(3, 3, w - 6, h - 6, { stroke: RED, sw: 2 }, 2),
    text(w / 2, 13, "DON'T SWIM", { size: 7.6, fill: RED }),
    text(w / 2, 22, 'IN THE', { size: 6.4, fill: INK }),
    text(w / 2, 31, 'CANAL.', { size: 7.6, fill: INK }),
    circle(4.5, 4.5, 1, { fill: '#8a8a9a' }) + circle(w - 4.5, 4.5, 1, { fill: '#8a8a9a' }),
  ], `translate(${x} ${y}) rotate(-3 ${w / 2} ${h / 2})`));
  return s.join('');
}

export function bgArt(): string {
  // Where this layer is solid (the far layer shows through above it): the
  // grain stays off the sky.
  const b = CN.bridge;
  const solid =
    `<clipPath id="cnSolid"><path d="M-4 ${b.parapet}H${b.x1 + 2}V${CN.far.fence - 30}H${CN.station.x0}V${CN.station.roof}H${W + 4}V${H + 4}H-4Z"/></clipPath>`;
  return [
    defs(
      grainDefs(59),
      bricks('cnStockBg', STOCK, '#f0dcb4', STOCK_SH),
      bricks('cnRedBg', RED_BRICK, '#e8a090', RED_BRICK_SH),
      bricks('cnBridge', BRIDGE_BRICK, '#e2a888', '#7a2a1c'),
      `<pattern id="cnTiles" width="14" height="8" patternUnits="userSpaceOnUse">` + rect(0, 0, 14, 8, { fill: TILE }) +
        path('M0 0.5H14M0 4.5H14M0.5 0V4M7.5 4V8', { stroke: '#c4d4c8', sw: 1 }) + rect(1.5, 1.2, 4, 1.2, { fill: '#ffffff', opacity: 0.9 }) + `</pattern>`,
      `<pattern id="cnTilesGreen" width="14" height="8" patternUnits="userSpaceOnUse">` + rect(0, 0, 14, 8, { fill: TILE_GREEN }) +
        path('M0 0.5H14M0 4.5H14M0.5 0V4M7.5 4V8', { stroke: TILE_GREEN_SH, sw: 1 }) + rect(1.5, 1.2, 4, 1.2, { fill: '#7ad0a0', opacity: 0.8 }) + `</pattern>`,
      `<pattern id="cnSetts" width="26" height="14" patternUnits="userSpaceOnUse">` + rect(0, 0, 26, 14, { fill: '#9a8e7c' }) +
        rect(1, 1, 11, 5.4, { fill: '#c8baa2' }, 2) + rect(14, 1, 11, 5.4, { fill: '#beb098' }, 2) +
        rect(-6, 8, 11, 5.4, { fill: '#c2b49c' }, 2) + rect(7, 8, 11, 5.4, { fill: '#ccbea6' }, 2) + rect(20, 8, 11, 5.4, { fill: '#c2b49c' }, 2) +
        path('M3 2.4h6M16 2.4h5M9 9.4h5', { stroke: '#e8dcc4', sw: 1 }) + `</pattern>`,
      linear('cnGround', 0, CN.coping, 0, H, [[0, '#3a2a30', 0.35], [0.25, '#3a2a30', 0.08], [0.7, '#fff3d0', 0.08], [1, '#fff3d0', 0.16]]),
      linear('cnWater', 0, CN.water.top, 0, CN.water.bottom + 8, [[0, '#62aea4'], [0.3, '#3f8e88'], [1, '#235c58']]),
      radial('cnArch', (b.archL + b.archR) / 2, CN.water.top - 40, 130, [[0, '#1a2a30'], [0.6, '#141c26'], [1, '#2a2430']], 160),
      solid
    ),
    farBank(),
    water(),
    bridge(),
    steps(),
    gate(CN.gateL.x, CN.gateL.w, CN.gateL.top, false),
    gate(CN.gateR.x, CN.gateR.w, CN.gateR.top, true),
    station(),
    stationClock(),
    towpath(),
    crates(),
    bollard(),
    group([vignette('cnVig', W, H, 0.26, '#1e1a3a'), grainOverlay(W, H, 0.3, 0.2)], undefined, 'clip-path="url(#cnSolid)"'),
  ].join('');
}

// ---- the narrowboat BETTY, the dog, the rope ---------------------------------------------

/** The boat's layer box (the boat unmoved; moved, it is `CN.boat.moved` px to the right). */
export const BOAT_BOX = { x: 220, y: 192, w: 296, h: 160 };

/** The red cushion with the brown-and-white dog curled up on it, asleep (or awake). */
export function cushionDog(cx: number, y: number, awake: boolean, asks = true): string {
  const s: string[] = [];
  const { w, h } = CN.cushion;
  const x = cx - w / 2;
  // The cushion: plump, red, with tassels and white dots.
  s.push(inked(`M${x + 4} ${y + 2}Q${cx} ${y - 3} ${x + w - 4} ${y + 2}Q${x + w + 2} ${y + h / 2} ${x + w - 4} ${y + h - 2}Q${cx} ${y + h + 3} ${x + 4} ${y + h - 2}Q${x - 2} ${y + h / 2} ${x + 4} ${y + 2}Z`, RED, 1.8));
  s.push(path(`M${x + 8} ${y + h - 5}Q${cx} ${y + h} ${x + w - 8} ${y + h - 5}`, { stroke: RED_SH, sw: 4, opacity: 0.7 }));
  s.push(path(`M${x + 10} ${y + 5}Q${cx} ${y + 2} ${x + w - 14} ${y + 5}`, { stroke: '#ff8a7a', sw: 2.4, opacity: 0.8 }));
  for (const [dx, dy] of [[12, 9], [28, 12], [44, 9], [20, 15], [36, 15]] as Pt[]) s.push(circle(x + dx, y + dy, 1.4, { fill: '#ffe8e0' }));
  for (const tx of [x + 2, x + w - 2]) s.push(path(`M${tx} ${y + h - 2}l${tx < cx ? -3 : 3} 6`, { stroke: GOLD, sw: 2.4 }));
  // The dog.
  const dy = y - 4;
  if (!awake) {
    s.push(ellipse(cx + 4, dy, 21, 9, { fill: '#a86a3a', stroke: INK, sw: 1.6 }));
    s.push(ellipse(cx + 10, dy - 3, 8, 4, { fill: '#f4f0e4' }));
    s.push(path(`M${cx + 24} ${dy + 3}q9 0 7 -9`, { stroke: INK, sw: 3.2 }) + path(`M${cx + 24} ${dy + 3}q9 0 7 -9`, { stroke: '#a86a3a', sw: 1.8 }));
    s.push(ellipse(cx - 11, dy + 1, 9, 7, { fill: '#c8884a', stroke: INK, sw: 1.4 }));
    s.push(path(`M${cx - 15} ${dy - 5}q-6 6 1 11`, { fill: '#6a3a1a', stroke: INK, sw: 1.2 }));
    s.push(path(`M${cx - 13} ${dy + 1}q2.4 1.6 4.6 0`, { stroke: INK, sw: 1.2 }));
    s.push(ellipse(cx - 19, dy + 3, 2.2, 1.7, { fill: INK }));
    s.push(path(`M${cx - 4} ${dy + 7}h10`, { stroke: '#f4f0e4', sw: 3 }));
  } else {
    // Sitting up, ears up, eyes wide: "Woof?"
    s.push(ellipse(cx + 6, dy + 1, 16, 9, { fill: '#a86a3a', stroke: INK, sw: 1.6 }));
    s.push(path(`M${cx + 20} ${dy}q8 -2 8 -12`, { stroke: INK, sw: 3.2 }) + path(`M${cx + 20} ${dy}q8 -2 8 -12`, { stroke: '#a86a3a', sw: 1.8 }));
    s.push(inked(`M${cx - 10} ${dy + 6}Q${cx - 14} ${dy - 10} ${cx - 4} ${dy - 14}Q${cx + 4} ${dy - 10} ${cx + 2} ${dy + 6}Z`, '#f4f0e4', 1.4));
    s.push(circle(cx - 7, dy - 22, 9, { fill: '#c8884a', stroke: INK, sw: 1.4 }));
    s.push(path(`M${cx - 15} ${dy - 28}l-4 -8l7 3z`, { fill: '#6a3a1a', stroke: INK, sw: 1.2 }) + path(`M${cx - 1} ${dy - 29}l3 -8l3 8z`, { fill: '#6a3a1a', stroke: INK, sw: 1.2 }));
    s.push(ellipse(cx - 13, dy - 19, 5, 4, { fill: '#f4f0e4', stroke: INK, sw: 1 }));
    s.push(ellipse(cx - 16, dy - 20, 2, 1.6, { fill: INK }));
    s.push(circle(cx - 9, dy - 25, 2.4, { fill: '#ffffff', stroke: INK, sw: 0.9 }) + circle(cx - 3, dy - 25, 2.4, { fill: '#ffffff', stroke: INK, sw: 0.9 }));
    s.push(circle(cx - 9.6, dy - 25, 1.1, { fill: INK }) + circle(cx - 3.6, dy - 25, 1.1, { fill: INK }));
    if (asks) s.push(text(cx + 14, dy - 30, '?', { size: 14, fill: '#ffffff', stroke: INK, sw: 2.6 }));
  }
  return s.join('');
}

/** BETTY (room coordinates). `awake`: the dog sits up on its cushion (the photo).
 *  `clear`: nothing on the roof but the chimney (chapter 5: somebody big sits there). */
export function boatArt(awake = false, clear = false): string {
  const s: string[] = [];
  const { x0, x1, wl, gunwale, roof } = CN.boat;
  const c = CN.cushion;
  // Its reflection on the water.
  s.push(path(`M${x0 + 2} ${wl + 2}H${x1 - 10}L${x1 - 18} ${wl + 16}H${x0 + 14}Z`, { fill: '#163a3a', opacity: 0.35 }));
  for (let x = x0 + 20; x < x1 - 20; x += 34) s.push(path(`M${x} ${wl + 9}h14`, { stroke: RED, sw: 2, opacity: 0.35 }));
  // The hull: long, black below, a red band, a gold line.
  s.push(inked(`M${x0 - 6} ${gunwale + 2}H${x1 - 14}Q${x1 + 6} ${gunwale + 1} ${x1 + 4} ${gunwale + 9}L${x1 - 8} ${wl + 4}H${x0 + 8}Q${x0 - 8} ${wl} ${x0 - 8} ${gunwale + 12}Z`, '#1e2430', 2.4));
  s.push(path(`M${x0} ${wl - 6}H${x1 - 12}`, { stroke: '#3a4458', sw: 2.4, opacity: 0.8 }));
  s.push(inked(`M${x0 - 6} ${gunwale - 2}H${x1 - 12}Q${x1 + 6} ${gunwale - 2} ${x1 + 5} ${gunwale + 5}L${x1 + 2} ${gunwale + 9}H${x0 - 8}Z`, RED, 1.8));
  s.push(path(`M${x0 - 4} ${gunwale + 4}H${x1}`, { stroke: GOLD, sw: 1.6 }));
  // Rope fenders.
  for (const fx of [x0 + 20, x0 + 130, x1 - 30]) {
    s.push(path(`M${fx} ${gunwale + 2}v6`, { stroke: '#8a6a3a', sw: 1.6 }) + ellipse(fx, gunwale + 15, 6, 7, { fill: '#c8a060', stroke: INK, sw: 1.2 }) + path(`M${fx - 5} ${gunwale + 13}h10M${fx - 5} ${gunwale + 17}h10`, { stroke: '#8a6a3a', sw: 1 }));
  }
  // A button fender on the bow.
  s.push(ellipse(x1 + 3, gunwale + 16, 6, 9, { fill: '#c8a060', stroke: INK, sw: 1.4 }));
  // The cabin.
  const cx0 = x0 + 22;
  const cx1 = x1 - 34;
  s.push(inked(`M${cx0} ${gunwale - 2}V${roof + 4}H${cx1}V${gunwale - 2}Z`, BOAT_GREEN, 2.2));
  s.push(path(`M${cx0 + 2} ${roof + 6}H${cx1 - 2}`, { stroke: '#5aa86a', sw: 2, opacity: 0.8 }));
  s.push(rect(cx1 - 14, roof + 6, 12, gunwale - roof - 10, { fill: '#1f5a34', opacity: 0.5 }));
  // The roof: a red-brown plate with a white edge.
  s.push(inked(`M${cx0 - 4} ${roof + 5}L${cx0 - 1} ${roof - 1}H${cx1 + 1}L${cx1 + 4} ${roof + 5}Z`, '#8a3a2a', 1.8));
  s.push(path(`M${cx0} ${roof}H${cx1}`, { stroke: '#c86a4a', sw: 1.4 }));
  // The name panel, roses and a castle.
  s.push(inked(`M${cx0 + 64} ${roof + 12}H${cx1 - 64}V${gunwale - 8}H${cx0 + 64}Z`, '#1f5a34', 1.4));
  s.push(rect(cx0 + 67, roof + 15, cx1 - cx0 - 134, gunwale - roof - 26, { stroke: GOLD, sw: 1.4 }));
  s.push(text((cx0 + cx1) / 2 + 1, (roof + gunwale) / 2 + 5.4, 'BETTY', { size: 15, fill: '#f6d060', stroke: '#7a3a1a', sw: 2.2, spacing: 1 }));
  const roses = (x: number, y: number) =>
    path(`M${x - 9} ${y + 2}q4 -6 9 -1q5 -5 9 1`, { stroke: '#2a6a2a', sw: 2 }) +
    circle(x - 5, y - 2, 4, { fill: RED, stroke: INK, sw: 0.8 }) + circle(x + 4, y - 3, 3.4, { fill: '#ffd84a', stroke: INK, sw: 0.8 }) + circle(x, y + 2, 3.4, { fill: '#ff8ab8', stroke: INK, sw: 0.8 });
  s.push(rect(cx0 + 30, roof + 14, 26, 24, { fill: '#f4e8c8', stroke: INK, sw: 1.2 }));
  s.push(path(`M${cx0 + 32} ${roof + 36}V${roof + 26}h4v-4h3v4h4v-6h3v6h4v-4h3v4h3V${roof + 36}Z`, { fill: '#c45a4a', stroke: INK, sw: 0.8 }));
  s.push(path(`M${cx0 + 30} ${roof + 30}q8 -4 26 2`, { stroke: '#4a9ad8', sw: 1.6 }));
  s.push(roses(cx1 - 44, roof + 28));
  // Brass portholes.
  for (const px of [cx0 + 14, cx1 - 18, cx1 - 2 - 66]) {
    if (px > cx0 + 60 && px < cx1 - 60) continue;
    s.push(circle(px, roof + 22, 6, { fill: '#cfe8f8', stroke: GOLD, sw: 2.2 }) + circle(px, roof + 22, 6, { stroke: INK, sw: 0.8 }));
    s.push(path(`M${px - 3} ${roof + 20}l3 -3`, { stroke: '#ffffff', sw: 1.4 }));
  }
  // The back door, the tiller, the swan neck.
  s.push(inked(`M${cx0 - 18} ${gunwale - 2}V${roof + 12}H${cx0}V${gunwale - 2}Z`, RED, 1.6));
  s.push(path(`M${cx0 - 18} ${roof + 22}H${cx0}`, { stroke: RED_SH, sw: 1.4 }) + circle(cx0 - 4, roof + 32, 1.6, { fill: GOLD }));
  s.push(path(`M${x0 - 2} ${gunwale - 2}Q${x0 - 16} ${gunwale - 14} ${x0 - 12} ${gunwale - 30}L${x0 + 18} ${gunwale - 50}`, { stroke: INK, sw: 4.4 }));
  s.push(path(`M${x0 - 2} ${gunwale - 2}Q${x0 - 16} ${gunwale - 14} ${x0 - 12} ${gunwale - 30}L${x0 + 18} ${gunwale - 50}`, { stroke: GOLD, sw: 2.4 }));
  s.push(path(`M${x0 + 14} ${gunwale - 47}l8 -5`, { stroke: INK, sw: 5 }) + path(`M${x0 + 14} ${gunwale - 47}l8 -5`, { stroke: '#f4f0e4', sw: 3 }));
  // The bow: a little well deck with a coil of rope and a T-stud.
  s.push(inked(`M${cx1} ${gunwale - 2}V${roof + 18}L${x1 - 6} ${gunwale - 2}Z`, '#e8c060', 1.4));
  s.push(path(`M${cx1 + 4} ${gunwale - 6}L${cx1 + 4} ${roof + 26}L${x1 - 14} ${gunwale - 6}`, { stroke: BOAT_GREEN, sw: 2.4 }));
  s.push(ellipse(x1 - 14, gunwale - 4, 8, 3, { stroke: '#c8a060', sw: 2.4 }) + ellipse(x1 - 14, gunwale - 4, 8, 3, { stroke: INK, sw: 0.8 }));
  s.push(rect(x1 - 4, gunwale - 6, 4, 6, { fill: '#3a3a44', stroke: INK, sw: 1 }));
  // On the roof: the chimney with a wisp, flower pots, a green watering can.
  const ch = cx0 + 24;
  s.push(inked(`M${ch - 5} ${roof}V${roof - 26}H${ch + 5}V${roof}Z`, '#2a2a30', 1.4));
  s.push(path(`M${ch - 5} ${roof - 20}H${ch + 5}M${ch - 5} ${roof - 8}H${ch + 5}`, { stroke: GOLD, sw: 1.8 }));
  s.push(path(`M${ch} ${roof - 30}q-6 -6 2 -12t-2 -12`, { stroke: '#ffffff', sw: 2.6, opacity: 0.7 }));
  if (!clear) for (const [px, col] of [[cx0 + 52, '#e8323a'], [cx0 + 70, '#ffd84a'], [cx0 + 112, '#ff8ab8']] as Array<[number, string]>) {
    s.push(inked(`M${px - 6} ${roof}l1.4 -10h9.2l1.4 10z`, '#c86a3a', 1.2));
    s.push(path(`M${px - 4} ${roof - 10}q-2 -8 2 -10M${px + 3} ${roof - 10}q3 -6 0 -10`, { stroke: '#3a8a3a', sw: 1.8 }));
    s.push(circle(px - 3, roof - 18, 3.6, { fill: col, stroke: INK, sw: 0.9 }) + circle(px + 3, roof - 20, 3.6, { fill: col, stroke: INK, sw: 0.9 }) + circle(px, roof - 14, 3, { fill: col, stroke: INK, sw: 0.9 }));
  }
  if (!clear) {
    const wc = cx0 + 142;
    s.push(inked(`M${wc - 9} ${roof}V${roof - 14}Q${wc} ${roof - 17} ${wc + 9} ${roof - 14}V${roof}Z`, '#3a9a4a', 1.4));
    s.push(path(`M${wc + 9} ${roof - 6}L${wc + 20} ${roof - 16}`, { stroke: INK, sw: 3.4 }) + path(`M${wc + 9} ${roof - 6}L${wc + 20} ${roof - 16}`, { stroke: '#3a9a4a', sw: 1.8 }));
    s.push(path(`M${wc - 6} ${roof - 16}q6 -10 12 0`, { stroke: INK, sw: 1.6 }));
    s.push(rect(wc + 17, roof - 19, 6, 4, { fill: '#5aba6a', stroke: INK, sw: 1 }, 1));
    // The cushion and the dog, asleep.
    s.push(cushionDog(c.x + c.w / 2, c.y, awake));
    if (!awake) s.push(text(c.x + 26, c.y - 22, 'z', { size: 8, fill: '#ffffff', stroke: INK, sw: 2 }) + text(c.x + 34, c.y - 30, 'Z', { size: 10, fill: '#ffffff', stroke: INK, sw: 2 }));
  }
  // Ripples along the waterline.
  s.push(path(`M${x0 - 10} ${wl + 6}q8 -3 16 0t16 0M${x1 - 20} ${wl + 6}q8 -3 16 0t16 0`, { stroke: '#d8f4f0', sw: 1.6, opacity: 0.8 }));
  return s.join('');
}

/** The dog awake on the cushion (boat moved): a transient layer over the sleeping one. */
export const DOGUP = { x: CN.cushion.x + CN.boat.moved - 6, y: 188, w: CN.cushion.w + 22, h: 74 };
export function dogUpArt(): string {
  return cut(DOGUP.x, DOGUP.y, cushionDog(CN.cushion.x + CN.boat.moved + CN.cushion.w / 2, CN.cushion.y, true));
}

/** The rope from the boat's bow to the bollard (room coordinates). */
export const ROPE_BOX = { x: 480, y: 288, w: 100, h: 80 };
export function ropeArt(moved: boolean): string {
  const bx = CN.boat.x1 - 2 + (moved ? CN.boat.moved : 0);
  const by = CN.boat.gunwale - 3;
  const { x, top } = CN.bollard;
  const ex = x;
  const ey = top + 5;
  const mx = (bx + ex) / 2 + 4;
  const my = (by + ey) / 2 + 10;
  const d = `M${bx} ${by}Q${n1(mx)} ${n1(my)} ${ex} ${ey}`;
  return cut(ROPE_BOX.x, ROPE_BOX.y,
    path(d, { stroke: INK, sw: 4.4 }) + path(d, { stroke: '#d8b878', sw: 2.4 }) + path(d, { stroke: '#a8884a', sw: 2.4, extra: 'stroke-dasharray="2 3"' }) +
    ellipse(ex, ey, 10, 3.4, { stroke: INK, sw: 4 }) + ellipse(ex, ey, 10, 3.4, { stroke: '#d8b878', sw: 2 }));
}
/** The rope as Kit pulls it: a straight length (ROPEPULL.w), rotated about the bollard by the scene. */
export const ROPEPULL = { w: 80, h: 8 };
export function ropePullArt(): string {
  const d = `M1 4H${ROPEPULL.w - 1}`;
  return path(d, { stroke: INK, sw: 4.4 }) + path(d, { stroke: '#d8b878', sw: 2.4 }) + path(d, { stroke: '#a8884a', sw: 2.4, extra: 'stroke-dasharray="2 3"' });
}
/** Where the rope starts (the bollard) and ends (the bow), before and after the pull. */
export const ROPE_ENDS = {
  at: { x: CN.bollard.x, y: CN.bollard.top + 5 },
  from: { x: CN.boat.x1 - 2, y: CN.boat.gunwale - 3 },
  to: { x: CN.boat.x1 - 2 + CN.boat.moved, y: CN.boat.gunwale - 3 },
};

// ---- giant Peanut in the lock --------------------------------------------------------------

/** The giant's layer box: chapter 1's classroom giant, mirrored (he faces the bridge). */
export const GIANT = { x: 554, y: 0, w: 536, h: 340 };
/** Classroom x → canal x for the mirrored giant. */
const mx = (x: number) => GIANT.x + GIANT.w - (x - 430);
/** The tip of his trunk (the fountain comes out of it). */
export const TRUNK_TIP = { x: mx(897), y: 118 };
/** Mrs Twigg's seat on his head. */
export const TWIGG_ON_HEAD = { x: mx(770), y: 126 };

/** The blue toy elephant from the toy shop (local, about 40×34, sitting; origin at its bottom centre). */
function toyElephant(): string {
  const s: string[] = [];
  s.push(inked('M-16 0Q-20 -16 -8 -22Q6 -26 14 -16Q18 -8 14 0Z', TOY_BLUE, 1.6));
  s.push(inked('M-14 0v-7h7v7zM6 0v-7h7v7z', '#4a86d4', 1.2));
  s.push(circle(-12, -26, 11, { fill: TOY_BLUE, stroke: INK, sw: 1.6 }));
  s.push(inked('M-4 -32q10 -6 12 6q-2 8 -10 6z', '#ffb0c8', 1.2));
  s.push(path('M-21 -24q-6 6 -2 14q3 2 4 -2', { stroke: INK, sw: 4.6 }) + path('M-21 -24q-6 6 -2 14q3 2 4 -2', { stroke: TOY_BLUE, sw: 2.6 }));
  s.push(circle(-14, -29, 1.8, { fill: INK }) + circle(-13.4, -29.6, 0.6, { fill: '#ffffff' }));
  s.push(path('M-10 -11l4 -4l4 4l-4 4z', { fill: '#ffd84a', stroke: INK, sw: 0.8 }));
  s.push(path('M-6 -20q6 -4 12 0', { stroke: '#a8d0ff', sw: 2, opacity: 0.8 }));
  return s.join('');
}

/** The red umbrella, open (local: the canopy's rim centre at 0,0; handle down). */
function umbrella(w = 76, shaft = 46): string {
  const r = w / 2;
  const s: string[] = [];
  if (shaft > 0) s.push(path(`M0 0V${shaft}q0 6 -5 6q-5 0 -5 -5`, { stroke: INK, sw: 3.8 }) + path(`M0 0V${shaft}q0 6 -5 6q-5 0 -5 -5`, { stroke: '#6a3a1a', sw: 1.8 }));
  s.push(path(`M${-r} 0Q${-r} ${n1(-r * 0.75)} 0 ${n1(-r * 0.78)}Q${r} ${n1(-r * 0.75)} ${r} 0Z`, { fill: RED, stroke: INK, sw: 2 }));
  // Panels: lighter on the left (the sun), ribs.
  s.push(path(`M${-r + 2} -1Q${-r + 2} ${n1(-r * 0.7)} 0 ${n1(-r * 0.76)}Q${n1(-r * 0.4)} ${n1(-r * 0.4)} ${n1(-r * 0.5)} -1Z`, { fill: '#ff7a6a', opacity: 0.7 }));
  for (const k of [-0.5, 0, 0.5]) s.push(path(`M0 ${n1(-r * 0.78)}Q${n1(k * r * 0.6)} ${n1(-r * 0.4)} ${n1(k * r)} 0`, { stroke: RED_SH, sw: 1.4 }));
  s.push(path(`M${-r} 0Q${-r * 0.75} -3 ${-r * 0.5} 0Q${-r * 0.25} -3 0 0Q${r * 0.25} -3 ${r * 0.5} 0Q${r * 0.75} -3 ${r} 0`, { fill: RED_SH, stroke: INK, sw: 1.6 }));
  s.push(path(`M0 ${n1(-r * 0.78)}v-6`, { stroke: INK, sw: 2.4 }));
  return s.join('');
}

/** Her umbrella on his head like a hat (room coordinates). */
function hat(): string {
  return group(umbrella(80, 0), 'translate(736 112) rotate(-12)');
}
/** The hat alone, for the moment she slides down (F2b) before the repaint. */
export const HAT = { x: 684, y: 54, w: 106, h: 76 };
export function hatArt(): string {
  return cut(HAT.x, HAT.y, hat());
}

/** Giant Peanut sitting in the lock (no Mrs Twigg: she has a layer of her own).
 *  Once she is down, her umbrella sits on his head like a hat. */
export function giantLockArt(twiggDown: boolean): string {
  const s: string[] = [];
  s.push(group(peanutGiant(false, false, { outdoor: true }), `translate(${GIANT.w} ${CL.giant.y}) scale(-1 1)`));
  const extra: string[] = [];
  // Wet: drops running down his side and his ear.
  for (const [x, y, k] of [[1002, 196, 0.9], [960, 252, 0.8], [700, 260, 0.8], [880, 300, 0.7], [1030, 120, 0.8]] as Array<[number, number, number]>) extra.push(drop(x, y, k));
  extra.push(path('M720 230q4 14 0 26M1010 150q3 10 0 20', { stroke: '#dff4ff', sw: 2.4, opacity: 0.6 }));
  // The toy elephant, tucked under his ear.
  extra.push(group(toyElephant(), 'translate(792 282) rotate(-8)'));
  extra.push(path('M776 262q-6 14 2 26', { stroke: GREY, sw: 6 }) + path('M772 262q-6 14 2 26', { stroke: INK, sw: 2 }));
  if (twiggDown) extra.push(hat());
  s.push(cut(GIANT.x, GIANT.y, extra.join('')));
  return s.join('');
}

/** Mrs Twigg on his head under her red umbrella (the umbrella's shaft hides
 *  her pointer: Kit has that). */
export const TWIGG_HEAD = { x: 650, y: 0, w: 140, h: 170 };
const RIDE_S = 0.95;
export function twiggHeadArt(): string {
  const { x, y } = TWIGG_ON_HEAD;
  const at = (fx: number, fy: number): Pt => [x + (fx - 48) * RIDE_S, y + (fy - 126) * RIDE_S];
  const s: string[] = [];
  s.push(group(TWIGG_ACTOR.draw('front', 'ride', 0), `translate(${n1(x - 48 * RIDE_S)} ${n1(y - 126 * RIDE_S)}) scale(${RIDE_S})`));
  // The umbrella's shaft runs along the pointer in her raised hand.
  const [gx, gy] = at(11, 70);
  const [tx, ty] = at(6.7, 19);
  const ang = (Math.atan2(tx - gx, -(ty - gy)) * 180) / Math.PI;
  s.push(group(umbrella(72, n1(Math.hypot(tx - gx, ty - gy) + 2)), `translate(${n1(tx)} ${n1(ty + 8)}) rotate(${n1(ang + 6)})`));
  return cut(TWIGG_HEAD.x, TWIGG_HEAD.y, s.join(''));
}

/** His fountain: up out of his trunk, off the top of the picture, and down
 *  again on his head like rain (2 frames). */
export const FOUNTAIN = { x: 590, y: 0, w: 260, h: 140 };
function fountain(f: number): string {
  const s: string[] = [];
  const { x, y } = TRUNK_TIP;
  const wob = f ? 3 : -3;
  const jet = `M${x - 6} ${y - 2}C${x - 10 + wob} ${y - 50} ${x + 10} ${y - 90} ${x + 30 - wob} ${-4}L${x + 44 + wob} ${-4}C${x + 22} ${y - 86} ${x + 8 - wob} ${y - 50} ${x + 6} ${y - 2}Z`;
  s.push(path(jet, { fill: '#9adcf4', stroke: INK, sw: 1.8, opacity: 0.92 }));
  s.push(path(`M${x - 2} ${y - 10}C${x - 4 + wob} ${y - 50} ${x + 12} ${y - 86} ${x + 34} ${-2}`, { stroke: '#ffffff', sw: 2.4, opacity: 0.85 }));
  const r = rng(7 + f);
  for (let k = 0; k < 7; k++) s.push(drop(x - 10 + r() * 50, y - 20 - r() * 80, 0.6 + r() * 0.3));
  // The shower falling back down over his head (and on the umbrella).
  for (let k = 0; k < 14; k++) {
    const dx = 680 + ((k * 37 + f * 19) % 150);
    const dy = 8 + ((k * 23 + f * 31) % 80);
    s.push(path(`M${dx} ${dy}l-2 8`, { stroke: '#d8f4ff', sw: 2.4, opacity: 0.9 }) + path(`M${dx} ${dy}l-2 8`, { stroke: '#5aa8d0', sw: 0.9 }));
  }
  return cut(FOUNTAIN.x, FOUNTAIN.y, s.join(''));
}
export const FOUNTAIN_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `canal-fountain-${f}`, width: FOUNTAIN.w, height: FOUNTAIN.h, svg: fountain(f) }));

/** The lock's water, in front of his legs (2 frames): see-through, ripples
 *  round him (`calm`: he is out, no rings), the near coping and the
 *  black-and-white balance beams. */
export const LOCKWATER = { x: 546, y: 274, w: 520, h: 80 };
function lockWater(f: number, calm = false): string {
  const s: string[] = [];
  const { top, bottom } = CN.water;
  const x0 = CN.gateL.x + CN.gateL.w;
  const x1 = CN.gateR.x;
  s.push(defs(linear('lwFill', 0, top, 0, bottom, [[0, '#4a9a94', 0.78], [0.4, '#357e78', 0.86], [1, '#235c58', 0.95]])));
  s.push(rect(x0, top, x1 - x0, bottom - top + 6, { fill: 'url(#lwFill)' }));
  s.push(rect(x0, top, x1 - x0, 3, { fill: '#cfeeea', opacity: 0.55 }));
  // Ripple rings round the trunk and round him.
  const ring = (cx: number, rx: number, k: number) =>
    ellipse(cx, top + 3 + k * 4, rx + k * 10, 3 + k * 1.6, { stroke: '#e0f6f2', sw: 1.8 - k * 0.4, opacity: 0.9 - k * 0.3 });
  if (!calm) {
    for (const [cx, rx] of [[mx(930), 22], [mx(886), 22], [840, 150], [975, 40]] as Pt[]) {
      s.push(ring(cx, rx, f ? 1 : 0) + ring(cx, rx, f ? 2 : 1));
    }
  }
  const r = rng(13 + f);
  for (let k = 0; k < 16; k++) {
    const x = x0 + r() * (x1 - x0);
    const y = top + 14 + r() * 40;
    s.push(path(`M${n1(x)} ${n1(y)}q6 -2 12 0`, { stroke: '#d8f4f0', sw: 1.4, opacity: 0.6 }));
  }
  // The near coping (the same as the backdrop's).
  s.push(rect(x0 - 40, CN.coping - 2, x1 - x0 + 80, 12, { fill: STONE, stroke: INK, sw: 1.8 }, 2));
  s.push(path(`M${x0 - 38} ${CN.coping}H${x1 + 40}`, { stroke: '#fbf6ea', sw: 2 }));
  for (let x = 574; x < x1 + 40; x += 46) s.push(line([x, CN.coping - 2], [x, CN.coping + 10], INK, 1.1));
  // The balance beams, one from each gate.
  const beam = (xa: number, xb: number, cap: number) => {
    const b: string[] = [];
    b.push(inked(`M${xa} ${CN.coping - 12}H${xb}V${CN.coping - 1}H${xa}Z`, '#f4f1e8', 1.8));
    for (let x = xa + 12; x < xb - 6; x += 24) b.push(rect(x, CN.coping - 12, 12, 11, { fill: '#2a2630' }));
    b.push(rect(cap, CN.coping - 13, 8, 13, { fill: '#2a2630', stroke: INK, sw: 1.4 }));
    b.push(path(`M${xa + 2} ${CN.coping - 10}H${xb - 2}`, { stroke: '#ffffff', sw: 1.2, opacity: 0.6 }));
    return b.join('');
  };
  s.push(beam(CN.gateL.x + 4, CN.gateL.x + 128, CN.gateL.x + 120));
  s.push(beam(CN.gateR.x - 108, CN.gateR.x + 12, CN.gateR.x - 108));
  return cut(LOCKWATER.x, LOCKWATER.y, s.join(''));
}
export const LOCKWATER_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `canal-lockwater-${f}`, width: LOCKWATER.w, height: LOCKWATER.h, svg: lockWater(f) }));
/** The same once he is out of the lock: no rings round him any more. */
export const LOCKCALM_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `canal-lockcalm-${f}`, width: LOCKWATER.w, height: LOCKWATER.h, svg: lockWater(f, true) }));

// ---- the class on skates ------------------------------------------------------------------

interface Kid {
  hair: string;
  style: 'short' | 'pony' | 'plaits' | 'afro' | 'bob';
  skin: string;
  helmet: string;
}
const SKINS = ['#f6cba2', '#e0a878', '#a86a42', '#f2c9a0', '#7a4a2c', '#eab48a'];
const KIDS: Kid[] = [
  { hair: '#5a3418', style: 'short', skin: SKINS[0], helmet: '#ff5a5a' },
  { hair: '#1e1424', style: 'afro', skin: SKINS[4], helmet: '#ffd84a' },
  { hair: '#f1d36b', style: 'pony', skin: SKINS[3], helmet: '#5ab0ff' },
  { hair: '#c45f14', style: 'bob', skin: SKINS[0], helmet: '#7ad06a' },
  { hair: '#2a1a14', style: 'plaits', skin: SKINS[2], helmet: '#ff8ad0' },
  { hair: '#8a5a2a', style: 'short', skin: SKINS[5], helmet: '#ffa03a' },
  { hair: '#3a2418', style: 'pony', skin: SKINS[1], helmet: '#b08aff' },
  { hair: '#e8c070', style: 'short', skin: SKINS[3], helmet: '#3ad0c0' },
  { hair: '#1e1424', style: 'plaits', skin: SKINS[1], helmet: '#ff5a5a' },
  { hair: '#6a3a1e', style: 'afro', skin: SKINS[2], helmet: '#5ab0ff' },
  { hair: '#b8642e', style: 'bob', skin: SKINS[0], helmet: '#ffd84a' },
  { hair: '#2a1a14', style: 'pony', skin: SKINS[5], helmet: '#7ad06a' },
];
const NAVY = '#2a3a6a';

/** A classmate on in-line skates with a helmet (local units: feet at 0, about
 *  90 tall). `arms`: both up waving, one up, or swinging while skating;
 *  `lean` tilts the body (skating: forward), `dir` mirrors. */
function skater(k: Kid, arms: 'up' | 'one' | 'swing0' | 'swing1', lean = 0, dir = 1): string {
  const s: string[] = [];
  const legs = arms === 'swing0' ? ['M-5 -30L-9 -6', 'M5 -30L10 -6'] : arms === 'swing1' ? ['M-5 -30L-11 -6', 'M5 -30L6 -6'] : ['M-6 -30L-7 -6', 'M6 -30L7 -6'];
  // Skates: a boot and a row of wheels under each foot.
  const skate = (x: number) =>
    inked(`M${x - 7} -6h11q3 0 3 3v1h-14z`, '#3a3a44', 1.2) + rect(x - 7, -8, 14, 3, { fill: k.helmet, stroke: INK, sw: 0.8 }) +
    [x - 5, x - 1, x + 3].map((wx) => circle(wx, -0.6, 2, { fill: '#ffd84a', stroke: INK, sw: 0.8 })).join('');
  const feet = arms === 'swing0' ? [-10, 11] : arms === 'swing1' ? [-12, 7] : [-8, 8];
  s.push(path(legs.join(''), { stroke: INK, sw: 7 }) + path(legs.join(''), { stroke: '#8a8f98', sw: 4.6 }));
  s.push(skate(feet[0]) + skate(feet[1]));
  const body: string[] = [];
  const arm = (d: string) => path(d, { stroke: INK, sw: 6.4 }) + path(d, { stroke: NAVY, sw: 4 });
  const hand = (x: number, y: number) => circle(x, y, 3.4, { fill: k.skin, stroke: INK, sw: 1.2 });
  if (arms === 'up') body.push(arm('M-12 -54l-12 -18M12 -54l12 -18') + hand(-25, -73) + hand(25, -73));
  if (arms === 'one') body.push(arm('M12 -54l14 -16') + hand(27, -71));
  if (arms === 'swing0') body.push(arm('M-12 -54l-12 12') + hand(-25, -41));
  if (arms === 'swing1') body.push(arm('M12 -54l12 12') + hand(25, -41));
  body.push(inked('M-13 -28Q-15 -52 -10 -58Q0 -62 10 -58Q15 -52 13 -28Z', NAVY, 1.6));
  body.push(path('M-4 -60l4 8l4 -8z', { fill: '#ffffff', stroke: INK, sw: 1 }) + path('M0 -54v14', { stroke: RED, sw: 2.6 }));
  body.push(path('M6 -58Q13 -52 12 -30H8Q9 -50 6 -58Z', { fill: '#1a2648', opacity: 0.8 }));
  if (arms === 'one') body.push(arm('M-12 -54l-6 18') + hand(-19, -35));
  if (arms === 'swing0') body.push(arm('M12 -54l10 16') + hand(23, -37));
  if (arms === 'swing1') body.push(arm('M-12 -54l-10 16') + hand(-23, -37));
  // Head, hair, helmet, a big grin.
  if (k.style === 'plaits') body.push(path('M-12 -70q-6 10 -4 18M12 -70q6 10 4 18', { stroke: INK, sw: 5 }) + path('M-12 -70q-6 10 -4 18M12 -70q6 10 4 18', { stroke: k.hair, sw: 3 }));
  if (k.style === 'pony') body.push(inked('M10 -78q10 2 9 16q-4 2 -7 -2z', k.hair, 1.2));
  if (k.style === 'bob') body.push(inked('M-13 -66Q-14 -78 0 -80Q14 -78 13 -66L10 -62H-10Z', k.hair, 1.2));
  if (k.style === 'afro') body.push(path(puff(0, -76, 15, 12, 8, 5, 0.14), { fill: k.hair, stroke: INK, sw: 1.4 }));
  body.push(circle(0, -70, 11, { fill: k.skin, stroke: INK, sw: 1.6 }));
  body.push(path('M-6 -73h1M5 -73h1', { stroke: INK, sw: 3 }));
  body.push(path('M-5 -66q5 5 10 0', { fill: '#ffffff', stroke: INK, sw: 1.2 }));
  body.push(circle(-7, -67, 1.8, { fill: '#f08a8a', opacity: 0.5 }) + circle(7, -67, 1.8, { fill: '#f08a8a', opacity: 0.5 }));
  body.push(inked('M-13 -76Q-13 -90 0 -91Q13 -90 13 -76Z', k.helmet, 1.6));
  body.push(path('M-6 -88q6 -3 12 0', { stroke: '#ffffff', sw: 2, opacity: 0.7 }) + path('M0 -91V-77', { stroke: INK, sw: 1, opacity: 0.5 }));
  body.push(path('M-12 -76l2 8M12 -76l-2 8', { stroke: INK, sw: 1 }));
  s.push(group(body, lean ? `rotate(${lean} 0 -30)` : undefined));
  return dir < 0 ? group(s, 'scale(-1 1)') : s.join('');
}

/** The class on the far towpath, waving (2 frames). */
export const CLASSFAR = { x: 244, y: 176, w: 380, h: 88 };
function classFar(f: number): string {
  const s: string[] = [];
  const back = CN.far.path + 8;
  const front = CN.far.path + 15;
  const spots: Array<[number, number, number]> = [];
  for (let k = 0; k < 12; k++) {
    const row = k % 2;
    spots.push([270 + k * 28 + (row ? 6 : 0), row ? back : front, row ? 0.54 : 0.6]);
  }
  spots.sort((a, b) => a[1] - b[1]);
  spots.forEach(([x, y, sc], i) => {
    const kid = KIDS[(i * 5) % KIDS.length];
    const pose = (i + f) % 3 === 0 ? 'up' : (i + f) % 3 === 1 ? 'one' : 'up';
    const bob = (i + f) % 2 ? -2 : 0;
    s.push(group(skater(kid, pose, ((i + f) % 2 ? 4 : -4), i % 2 ? 1 : -1), `translate(${x} ${y + bob}) scale(${sc})`));
  });
  return cut(CLASSFAR.x, CLASSFAR.y, s.join(''));
}
export const CLASSFAR_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `canal-classfar-${f}`, width: CLASSFAR.w, height: CLASSFAR.h, svg: classFar(f) }));

/** The far half of the skating ring round Peanut on the crate (4 frames):
 *  six classmates gliding left to right behind the crate. At the ends of the
 *  half ring (where the near half, not drawn, would bring them in front of
 *  the actors) a skater is left out, never drawn see-through. */
export const SKATERING = { x: 1068, y: 280, w: 320, h: 76 };
function skateRing(f: number): string {
  const s: string[] = [];
  const cx = 1232;
  const rx = 138;
  const kids: Array<{ x: number; y: number; i: number }> = [];
  for (let k = 0; k < 6; k++) {
    const th = (Math.PI * (k + f / 4 + 0.5)) / 6;
    if (Math.sin(th) > 0.35) kids.push({ x: cx - rx * Math.cos(th), y: 352 - 9 * Math.sin(th), i: k });
  }
  kids.sort((a, b) => a.y - b.y);
  for (const k of kids) {
    s.push(group(skater(KIDS[(k.i * 7 + 3) % KIDS.length], (k.i + f) % 2 ? 'swing0' : 'swing1', 10, 1), `translate(${n1(k.x)} ${n1(k.y)}) scale(0.55)`));
  }
  // Speed lines behind them.
  for (const k of kids) s.push(path(`M${n1(k.x - 22)} ${n1(k.y - 20)}h-10M${n1(k.x - 20)} ${n1(k.y - 12)}h-8`, { stroke: '#ffffff', sw: 2, opacity: 0.8 }));
  return cut(SKATERING.x, SKATERING.y, s.join(''));
}
export const SKATERING_FRAMES: SvgImageAsset[] = [0, 1, 2, 3].map((f) => ({ key: `canal-skatering-${f}`, width: SKATERING.w, height: SKATERING.h, svg: skateRing(f) }));

/** After the POPs (the finale): the ring has stopped, and the class stands
 *  on its skates round the empty crate and waves (2 frames) — between the
 *  crate and the station wall again, left and right of the crate. */
export const CLASSNEAR = { x: 1062, y: 258, w: 336, h: 98 };
function classNear(f: number): string {
  const s: string[] = [];
  const spots: Pt[] = [[1080, 350], [1106, 344], [1134, 350], [1158, 343], [1264, 343], [1292, 350], [1320, 344], [1348, 350], [1374, 343]];
  spots.sort((a, b) => a[1] - b[1]);
  spots.forEach(([x, y], i) => {
    const kid = KIDS[(i * 5 + 2) % KIDS.length];
    const up = (i + f) % 2 === 1;
    s.push(group(skater(kid, up ? 'up' : 'one', up ? 3 : -3, x < 1200 ? 1 : -1), `translate(${x} ${y - (up ? 2 : 0)}) scale(0.55)`));
  });
  return cut(CLASSNEAR.x, CLASSNEAR.y, s.join(''));
}
export const CLASSNEAR_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `canal-classnear-${f}`, width: CLASSNEAR.w, height: CLASSNEAR.h, svg: classNear(f) }));

// ---- giant Peanut on the crate ------------------------------------------------------------

/** A tapering leg from a top centre to a tiptoe foot (on the crate). */
function tiptoeLeg(top: Pt, tw: number, foot: Pt, fw: number, col: string): string {
  const [tx, ty] = top;
  const [fx, fy] = foot;
  const s: string[] = [];
  s.push(inked(`M${tx - tw / 2} ${ty}C${tx - tw / 2} ${ty + 40} ${fx - fw / 2 - 6} ${fy - 30} ${fx - fw / 2} ${fy - 6}Q${fx} ${fy + 2} ${fx + fw / 2} ${fy - 6}C${fx + fw / 2 + 6} ${fy - 30} ${tx + tw / 2} ${ty + 40} ${tx + tw / 2} ${ty}Z`, col, 2.6));
  s.push(path(`M${tx + tw / 2 - 8} ${ty + 6}C${tx + tw / 2 - 6} ${ty + 40} ${fx + fw / 2} ${fy - 30} ${fx + fw / 2 - 3} ${fy - 8}`, { stroke: GREY_SHADE, sw: 6, opacity: 0.45 }));
  // Toenails on tiptoe.
  for (const k of [-1, 0, 1]) s.push(path(`M${n1(fx + k * fw * 0.3 - 3)} ${fy - 1}q3 -6 6 0z`, { fill: '#f4ecd8', stroke: INK, sw: 1.1 }));
  const kn = ty + (fy - ty) * 0.45;
  const kx = tx + (fx - tx) * 0.45;
  s.push(path(`M${n1(kx - tw * 0.3)} ${n1(kn)}q${n1(tw * 0.3)} 5 ${n1(tw * 0.6)} 0`, { stroke: INK, sw: 1.6, opacity: 0.45 }));
  return s.join('');
}

/** Giant Peanut on tiptoe on the lone fruit crate, ears spread, trunk curled
 *  up, the toy elephant under his chin, the umbrella on his head, dripping —
 *  startled, not panicked. An occluder (in front of the skating ring). */
export const GIANTCRATE = { x: 1044, y: 0, w: 356, h: 360 };
export function giantCrateArt(): string {
  const s: string[] = [];
  const top = CN.crate.y;
  s.push(defs(
    linear('gcBody', 0, 40, 0, 300, [[0, GREY_LIGHT], [0.5, GREY], [1, GREY_SHADE]]),
    radial('gcHead', 1150, 120, 110, [[0, '#c6ced6'], [0.6, GREY], [1, GREY_SHADE]]),
    radial('gcEar', 1280, 130, 90, [[0, '#f9c0cc'], [0.75, EAR], [1, EAR_SHADE]])
  ));
  // Balancing: little wobble marks at his feet.
  s.push(path(`M1168 ${top - 14}q-6 4 -4 10M1160 ${top - 22}q-8 6 -5 14M1250 ${top - 14}q6 4 4 10M1258 ${top - 22}q8 6 5 14`, { stroke: INK, sw: 1.8 }));
  // The far legs, darker.
  s.push(tiptoeLeg([1182, 228], 46, [1200, top], 15, '#7d8690'));
  s.push(tiptoeLeg([1300, 236], 48, [1216, top], 15, '#7d8690'));
  // The tail with its tuft.
  s.push(path('M1376 170q22 -6 20 -30', { stroke: INK, sw: 8 }) + path('M1376 170q22 -6 20 -30', { stroke: GREY, sw: 4.4 }) +
    path(puff(1396, 134, 6, 8, 5, 3, 0.45), { fill: '#3a3040', stroke: INK, sw: 1.2 }));
  // The body.
  const body = blob([[1150, 140], [1168, 84], [1226, 52], [1300, 50], [1360, 84], [1386, 150], [1374, 222], [1330, 262], [1252, 272], [1186, 256], [1150, 210]]);
  s.push(inked(body, 'url(#gcBody)', 3.2));
  s.push(path('M1180 236Q1250 276 1330 256Q1366 230 1376 190', { stroke: GREY_SHADE, sw: 16, opacity: 0.35 }));
  s.push(path('M1196 92Q1240 60 1300 62', { stroke: '#e2e8ee', sw: 9, opacity: 0.45 }));
  s.push(path('M1340 200q-10 10 -24 12M1352 170q-8 10 -20 12', { stroke: INK, sw: 2, opacity: 0.4 }));
  // The near legs.
  s.push(tiptoeLeg([1312, 240], 54, [1228, top], 17, GREY));
  s.push(tiptoeLeg([1172, 232], 52, [1188, top], 17, GREY));
  // The far ear, spread out behind the head.
  s.push(inked(blob([[1112, 104], [1090, 70], [1066, 76], [1062, 120], [1070, 168], [1092, 196], [1110, 180]]), GREY, 2.8));
  s.push(path(blob([[1106, 112], [1090, 86], [1074, 92], [1072, 128], [1078, 166], [1096, 182], [1104, 164]]), { fill: 'url(#gcEar)', opacity: 0.85 }));
  // The head.
  const head = blob([[1096, 122], [1124, 84], [1174, 72], [1222, 88], [1244, 136], [1236, 192], [1204, 226], [1150, 234], [1106, 216], [1086, 176]]);
  s.push(inked(head, 'url(#gcHead)', 3.2));
  s.push(path('M1118 106Q1150 82 1196 86', { stroke: '#e6ecf0', sw: 6, opacity: 0.55 }));
  // The near ear, spread like a sail.
  const ear = blob([[1214, 100], [1250, 56], [1318, 46], [1356, 88], [1350, 166], [1310, 216], [1252, 214], [1226, 176]]);
  s.push(inked(ear, GREY, 3));
  s.push(path(blob([[1226, 108], [1256, 70], [1312, 62], [1340, 94], [1336, 160], [1304, 200], [1258, 198], [1236, 170]]), { fill: 'url(#gcEar)', stroke: INK, sw: 1.3 }));
  s.push(path('M1262 92q30 -12 56 4M1252 130q36 -10 70 6M1260 170q30 0 54 -10', { stroke: EAR_SHADE, sw: 3, opacity: 0.6 }));
  // The face: round worried eyes looking down to the left (at the mouse).
  for (const [ex, ey, r] of [[1132, 150, 15], [1184, 142, 17]] as Array<[number, number, number]>) {
    s.push(ellipse(ex, ey, r, r * 1.1, { fill: '#ffffff', stroke: INK, sw: 2.2 }));
    s.push(ellipse(ex - r * 0.35, ey + r * 0.4, r * 0.5, r * 0.55, { fill: '#1a1220' }));
    s.push(circle(ex - r * 0.25, ey + r * 0.2, r * 0.16, { fill: '#ffffff' }));
  }
  s.push(path('M1116 122q14 -12 30 -4M1170 112q16 -12 32 -2', { stroke: INK, sw: 3 }));
  s.push(drop(1210, 118, 0.7) + drop(1104, 128, 0.6));
  s.push(ellipse(1210, 176, 12, 7, { fill: '#f08a9a', opacity: 0.4 }));
  s.push(ellipse(1158, 206, 6, 7, { fill: '#5a2030', stroke: INK, sw: 1.8 }));
  // The toy elephant under his chin.
  s.push(group(toyElephant(), 'translate(1190 246) rotate(6) scale(1.05)'));
  // The trunk, curled up tight away from the mouse.
  const trunk: Array<[number, number, number]> = [[1128, 196, 34], [1104, 210, 30], [1080, 212, 27], [1064, 196, 23], [1064, 174, 20], [1078, 164, 17], [1090, 174, 14]];
  s.push(inked(tube(trunk), GREY, 3) + path('M1072 214Q1056 200 1060 180', { stroke: GREY_LIGHT, sw: 5, opacity: 0.6 }) + tubeRings(trunk));
  s.push(ellipse(1092, 178, 5, 4, { fill: '#3a3040', stroke: INK, sw: 1 }));
  // The umbrella on his head like a hat.
  s.push(group(umbrella(78, 0), 'translate(1170 92) rotate(-14)'));
  // Dripping.
  for (const [x, y, k] of [[1150, 262, 0.8], [1264, 286, 0.9], [1340, 236, 0.8], [1080, 232, 0.7], [1300, 226, 0.6], [1370, 196, 0.7]] as Array<[number, number, number]>) s.push(drop(x, y, k));
  return cut(GIANTCRATE.x, GIANTCRATE.y, s.join(''));
}

/** After the third POP: the umbrella and the toy elephant on the towpath by the crate. */
export const LEFTOVERS = { x: 1234, y: 300, w: 104, h: 80 };
export function leftoversArt(): string {
  const s: string[] = [];
  s.push(shadow(1290, 356, 34, 4, 0.25));
  s.push(group(umbrella(64, 28), 'translate(1300 346) rotate(160)'));
  s.push(group(toyElephant(), 'translate(1260 356) scale(0.9)'));
  return cut(LEFTOVERS.x, LEFTOVERS.y, s.join(''));
}

// ---- staging: a splash, a POP, the bus on the bridge, the photo -----------------------------

/** A burst of canal water (local, 140×80): drops flying up and out. */
export const SPLASH = { w: 140, h: 80 };
export function splashArt(): string {
  const s: string[] = [];
  s.push(path('M20 80Q30 40 44 56Q50 20 60 50Q70 16 76 56Q90 36 100 80Z', { fill: '#9adcf4', stroke: INK, sw: 2, opacity: 0.9 }));
  s.push(path('M36 74Q46 52 54 62M64 60Q70 40 76 62', { stroke: '#ffffff', sw: 2.2 }));
  const r = rng(5);
  for (let k = 0; k < 12; k++) {
    const a = Math.PI * (0.1 + r() * 0.8);
    const d = 20 + r() * 30;
    s.push(drop(60 - Math.cos(a) * d * 1.6, 50 - Math.sin(a) * d, 0.7 + r() * 0.5));
  }
  return group(s, 'translate(10 0)');
}

/** The capsule peanut in his trunk (local, 26×18): a peanut shell with Kit's red X. */
export const NUT = { w: 26, h: 18 };
export function nutArt(): string {
  return inked('M4 9Q2 2 9 3Q13 5 17 3Q24 2 22 9Q24 16 17 15Q13 13 9 15Q2 16 4 9Z', '#e8c98a', 1.6) +
    path('M7 7q2 -2 4 0M15 11q2 2 4 0', { stroke: '#b8925a', sw: 1.2 }) +
    path('M10 5l7 8M17 5l-7 8', { stroke: '#d02020', sw: 2.2 });
}

/** POP! — a white cloud with a yellow star (local, 150×120). */
export const PUFF = { w: 150, h: 120 };
export function puffArt(): string {
  const s: string[] = [];
  s.push(path(puff(75, 62, 58, 44, 9, 17, 0.22), { fill: '#ffffff', stroke: INK, sw: 3 }));
  s.push(path(puff(68, 56, 40, 28, 7, 18, 0.2), { fill: '#f4f0ff', opacity: 0.8 }));
  const star: Pt[] = [];
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const r = k % 2 ? 12 : 28;
    star.push([75 + Math.cos(a) * r, 60 + Math.sin(a) * r]);
  }
  s.push(path(poly(star), { fill: '#ffd84a', stroke: INK, sw: 2.4 }));
  s.push(text(75, 112, 'POP!', { size: 22, fill: '#ff5a8a', stroke: INK, sw: 3.4, rotate: -6 }));
  for (const [x, y] of [[10, 30], [138, 24], [130, 96], [14, 92]] as Pt[]) s.push(path(`M${x} ${y}l${x < 75 ? -8 : 8} ${y < 60 ? -6 : 6}`, { stroke: INK, sw: 2.4 }));
  return s.join('');
}

/** Bus 30 on the bridge (local, 184×58: its upper deck — the parapet hides the rest), going right. */
export const BUS = { w: 184, h: 58, y: 10 };
export function busBridgeArt(): string {
  const s: string[] = [];
  const x0 = 4;
  const x1 = 176;
  s.push(inked(`M${x0} 58V14Q${x0} 4 ${x0 + 12} 4H${x1 - 18}Q${x1} 4 ${x1} 20V58Z`, RED, 2.4));
  s.push(path(`M${x0 + 8} 8H${x1 - 18}`, { stroke: '#ff8a7a', sw: 2.4, opacity: 0.8 }));
  // Upper-deck windows with passengers (heads), the front window.
  for (let k = 0; k < 5; k++) {
    const wx = x0 + 10 + k * 28;
    s.push(rect(wx, 14, 22, 20, { fill: '#a8d0ec', stroke: INK, sw: 1.6 }, 2));
    if (k % 2 === 0) s.push(circle(wx + 11, 30, 6, { fill: SKINS[k % SKINS.length], stroke: INK, sw: 1 }) + path(`M${wx + 5} 26q6 -8 12 0`, { fill: '#5a3418', stroke: INK, sw: 0.8 }));
    s.push(path(`M${wx + 3} 18l8 -3`, { stroke: '#ffffff', sw: 1.6, opacity: 0.8 }));
  }
  s.push(path(`M${x1 - 24} 14H${x1 - 6}Q${x1 - 2} 16 ${x1 - 2} 22V34H${x1 - 24}Z`, { fill: '#a8d0ec', stroke: INK, sw: 1.6 }));
  // The destination blind over the front: "30 HILLTOP SCHOOL".
  s.push(rect(x1 - 64, 38, 62, 13, { fill: '#1e1424', stroke: INK, sw: 1.2 }, 2));
  s.push(text(x1 - 56, 48.4, '30', { size: 10, fill: '#ffd84a' }));
  s.push(text(x1 - 26, 47.6, 'HILLTOP SCHOOL', { size: 5.4, fill: '#ffd84a' }));
  s.push(rect(x0, 52, x1 - x0, 5, { fill: '#f4ecd8', stroke: INK, sw: 1 }));
  return s.join('');
}

/** The photo: everybody, and Peanut small again (a polaroid, 360×300, its tape 8 px above it). */
export const POLAROID = { w: 360, h: 308 };
export function polaroidArt(): string {
  const s: string[] = [];
  const ph = { x: 18, y: 18, w: 324, h: 220 };
  // The photo's own picture lines: the far bank's wall, the canal, the towpath.
  const wall = ph.y + 98;
  const wtop = ph.y + 120;
  const near = ph.y + 150;
  s.push(defs(
    linear('poSky', 0, ph.y, 0, wall, [[0, '#6ab8f0'], [1, '#d8f0ff']]),
    linear('poWater', 0, wtop, 0, near, [[0, '#62aea4'], [0.4, '#3f8e88'], [1, '#2a6a64']]),
    bricks('poBrick', STOCK, '#f0dcb4', STOCK_SH, 16, 8),
    `<clipPath id="poClip"><rect x="${ph.x}" y="${ph.y}" width="${ph.w}" height="${ph.h}"/></clipPath>`
  ));
  const inner: string[] = [];
  inner.push(rect(ph.x, ph.y, ph.w, ph.h, { fill: 'url(#poSky)' }));
  inner.push(circle(ph.x + 30, ph.y + 30, 16, { fill: '#ffe680', stroke: INK, sw: 1.6 }));
  inner.push(cloud(ph.x + 150, ph.y + 30, 34, 12, 3) + cloud(ph.x + 268, ph.y + 46, 28, 10, 4));
  // The far bank: bushes over a brick wall with its coping.
  for (let k = 0; k < 9; k++) {
    const bx = ph.x + 6 + k * 40;
    inner.push(path(puff(bx, wall - 6, 26, 15, 6, 31 + k, 0.2), { fill: k % 2 ? IVY : IVY_DK, stroke: INK, sw: 1.4 }));
    inner.push(path(puff(bx - 6, wall - 12, 12, 7, 5, 41 + k, 0.2), { fill: IVY_LT, opacity: 0.7 }));
  }
  inner.push(rect(ph.x, wall, ph.w, wtop - wall, { fill: 'url(#poBrick)', stroke: INK, sw: 1.2 }));
  inner.push(rect(ph.x - 2, wall - 3, ph.w + 4, 5, { fill: STONE, stroke: INK, sw: 1.2 }));
  // The canal, with ripples.
  inner.push(rect(ph.x, wtop, ph.w, near - wtop, { fill: 'url(#poWater)' }));
  const rw = rng(23);
  for (let k = 0; k < 10; k++) inner.push(path(`M${n1(ph.x + rw() * ph.w)} ${n1(wtop + 5 + rw() * 22)}q5 -2 10 0`, { stroke: '#d8f4f0', sw: 1.4, opacity: 0.7 }));
  // BETTY on the water at the back, the dog awake on its cushion on her roof.
  inner.push(group(boatArt(true), `translate(${ph.x + 72} ${n1(near - 6 - CN.boat.wl * 0.5)}) scale(0.5)`));
  // The near coping and the towpath the group stands on.
  inner.push(rect(ph.x, near, ph.w, ph.y + ph.h - near, { fill: '#c8baa2' }));
  inner.push(rect(ph.x - 2, near - 2, ph.w + 4, 6, { fill: STONE, stroke: INK, sw: 1.2 }));
  for (let k = 0; k < 14; k++) inner.push(rect(ph.x + ((k * 53) % ph.w), near + 12 + ((k * 7) % 40), 12, 5, { fill: '#b4a68e', opacity: 0.8 }, 2));
  // Classmates on skates waving at the back.
  for (let k = 0; k < 7; k++) inner.push(group(skater(KIDS[(k * 5 + 1) % KIDS.length], k % 2 ? 'up' : 'one', 0, 1), `translate(${ph.x + 22 + k * 48} ${ph.y + 172}) scale(0.62)`));
  const fig = (draw: string, fw: number, fh: number, x: number, base: number, k: number) =>
    group(draw, `translate(${n1(x - (fw * k) / 2)} ${n1(base - fh * k)}) scale(${k})`);
  const by = ph.y + ph.h + 12;
  inner.push(fig(BELLOWS_ACTOR.draw('front', 'talk', 1), BELLOWS_ACTOR.width, BELLOWS_ACTOR.height, ph.x + 46, by - 6, 0.95));
  const dollop = DOLLOP_CAST.find((a) => a.key === 'dollop')!;
  inner.push(fig(dollop.draw('front', 'talk', 1), dollop.width, dollop.height, ph.x + 122, by - 4, 0.95));
  inner.push(fig(TWIGG_ACTOR.draw('front', 'talk', 1), TWIGG_ACTOR.width, TWIGG_ACTOR.height, ph.x + 204, by - 8, 0.92));
  const gma = GRANDMA_CAST[0];
  inner.push(fig(gma.draw('front', 'talk', 1), gma.width, gma.height, ph.x + 284, by - 2, 0.92));
  const wanda = WANDA_MOUSE_CAST[0];
  inner.push(fig(wanda.draw('front', 'talk', 1), wanda.width, wanda.height, ph.x + 88, by + 10, 0.95));
  const kit = KIT_CAST.find((a) => a.key === 'kit-tie-scarf')!;
  inner.push(fig(kit.draw('front', 'talk', 1), KIT_W, KIT_H, ph.x + 168, by + 14, 1));
  inner.push(fig(PEANUT_ON_KIT.draw('front', 'idle', 0), PEANUT_ON_KIT.width, PEANUT_ON_KIT.height, ph.x + 168, by + 14, 1));
  s.push(group([
    rect(4, 6, POLAROID.w - 8, POLAROID.h - 16, { fill: '#000000', opacity: 0.25 }, 2),
    rect(0, 0, POLAROID.w - 6, POLAROID.h - 14, { fill: '#fffdf6', stroke: INK, sw: 2.4 }, 2),
    group(inner, undefined, 'clip-path="url(#poClip)"'),
    rect(ph.x, ph.y, ph.w, ph.h, { stroke: INK, sw: 1.6 }),
    text(POLAROID.w / 2, ph.y + ph.h + 38, 'MY FAVOURITE ANIMAL', { size: 20, fill: '#2a4ab8', family: HAND, weight: 700, rotate: -2 }),
    rect(POLAROID.w / 2 - 30, -10, 60, 18, { fill: '#f4ecb0', opacity: 0.85 }),
  ], `translate(3 11)`));
  return s.join('');
}

/** Mrs Twigg sliding down his trunk (the classroom's flying Twigg, mirrored:
 *  she goes left; her seat at SLIDE_SEAT in the box) — without her pointer:
 *  Kit has it. */
export const SLIDE = { w: TWIGG_FLY.w, h: TWIGG_FLY.h };
export const SLIDE_SEAT = { x: TWIGG_FLY.w - TWIGG_FLY.seat.x, y: TWIGG_FLY.seat.y };
export function slideArt(): string {
  const { x, y } = TWIGG_FLY.seat;
  const whoosh = path(`M${x - 20} ${y + 30}l-14 6M${x - 18} ${y + 14}l-16 2M${x - 16} ${y - 2}l-12 -2`, { stroke: '#fbf4dc', sw: 2.4, opacity: 0.9 });
  const fig = group(TWIGG_BARE_ACTOR.draw('front', 'ride', 0), `translate(${n1(x - 48 * RIDE_S)} ${n1(y - 126 * RIDE_S)}) scale(${RIDE_S})`);
  return group(whoosh + fig, `translate(${TWIGG_FLY.w} 0) scale(-1 1)`);
}

/** The sun on everything, actors included (a flat warm tint). */
export function lightArt(): string {
  return rect(0, 0, W, H, { fill: '#fff3b0' });
}

// ---- the inventory icon ----------------------------------------------------------------------

/** Number Seven, Wanda's brave little mouse (64×48). */
export function iconNumberSeven(): string {
  const s: string[] = [];
  s.push(ellipse(32, 44, 17, 3, { fill: '#000000', opacity: 0.28 }));
  s.push(path('M44 40q12 2 12 -8q0 -8 -6 -10', { stroke: INK, sw: 3.4 }) + path('M44 40q12 2 12 -8q0 -8 -6 -10', { stroke: '#e8a0b0', sw: 1.8 }));
  s.push(inked('M18 42Q14 26 24 20Q32 16 40 20Q50 26 46 42Z', '#9a6a46', 2.2));
  s.push(inked('M25 42Q22 30 32 28Q42 30 39 42Z', '#f2d7b6', 1.4));
  s.push(path('M40 24Q46 30 45 40', { stroke: '#6a4428', sw: 3, opacity: 0.5 }));
  for (const [ex, k] of [[20, -1], [44, 1]] as Pt[]) {
    s.push(circle(ex, 10, 9, { fill: '#9a6a46', stroke: INK, sw: 2 }));
    s.push(circle(ex + k * 0.5, 10.5, 5.6, { fill: '#f4a6b8' }));
  }
  s.push(circle(32, 18, 11, { fill: '#9a6a46', stroke: INK, sw: 2.2 }));
  s.push(ellipse(32, 23, 6.4, 4.6, { fill: '#f2d7b6' }));
  s.push(circle(27.4, 16, 2.4, { fill: INK }) + circle(36.6, 16, 2.4, { fill: INK }));
  s.push(circle(28, 15.2, 0.8, { fill: '#ffffff' }) + circle(37.2, 15.2, 0.8, { fill: '#ffffff' }));
  s.push(circle(32, 21, 2, { fill: '#e8607a', stroke: INK, sw: 0.8 }));
  s.push(path('M24 22l-8 -1M24 24l-8 2M40 22l8 -1M40 24l8 2', { stroke: INK, sw: 0.8 }));
  s.push(path('M29.4 25.6q2.6 2 5.2 0', { stroke: INK, sw: 1.1 }));
  s.push(circle(24, 37, 3, { fill: '#f2c0c8', stroke: INK, sw: 1 }) + circle(40, 37, 3, { fill: '#f2c0c8', stroke: INK, sw: 1 }));
  return s.join('');
}

export const CANAL_ICONS: SvgImageAsset[] = [{ key: 'icon-numberseven', width: 64, height: 48, svg: iconNumberSeven() }];

/** Every SVG frame the room's animated layers play. */
export const CANAL_FRAMES: SvgImageAsset[] = [...FOUNTAIN_FRAMES, ...LOCKWATER_FRAMES, ...LOCKCALM_FRAMES, ...CLASSFAR_FRAMES, ...SKATERING_FRAMES, ...CLASSNEAR_FRAMES];

// ---- chapter 3: Saturday, half past ten (spec §2.7) ----------------------------------------
//
// The towpath is quiet. New on the sign's post: a little blackboard, "RULES";
// the station clock at half past ten; the big blue toy elephant still lies
// by the lone crate with a pigeon on its head, and an upturned flower pot
// stands beside it (Mrs Twigg's drum stool, spec §6.16). Every piece is a
// layer of its own: the board's chalk changes with the flags, the elephant
// jumps when it is drummed on, the pigeon flies off at the first BOOM.

const SLATE = '#2e3b37';
const SLATE_LT = '#3f514b';
const CHALK = '#f4f4ec';
const FRAME_WOOD = '#9a6a3e';
const FRAME_WOOD_SH = '#6e4626';
const POT_C = '#d2733e';
const POT_C_SH = '#a4512a';
const POT_C_HI = '#eb9a64';

/** The blackboard under the "DON'T SWIM" sign (room coordinates). */
export const BOARD = { x: 188, y: 307, w: 56, h: 44 };
/** The board's layer box (the blackboard, its hooks and shadow). */
export const NOTICES = { x: 182, y: 300, w: 70, h: 56 };
const BOARD_TILT = `rotate(2 ${BOARD.x + BOARD.w / 2} ${BOARD.y + BOARD.h / 2})`;

/** What is chalked on the board: the rule that works, and the three wrong ones. */
export type ChalkText = 'rule' | 'stop' | 'run' | 'sing';
export const CHALK_TEXTS: ChalkText[] = ['rule', 'stop', 'run', 'sing'];

/** Wobbly chalk letters (room coordinates, inside the tilted board). */
function chalkLines(kind: ChalkText): string {
  const cx = BOARD.x + BOARD.w / 2;
  const y0 = BOARD.y;
  const s: string[] = [];
  const chalk = (x: number, y: number, str: string, size: number, rot: number) =>
    text(x, y, str, { size, fill: CHALK, family: HAND, weight: 700, rotate: rot }) +
    text(x + 0.5, y + 0.4, str, { size, fill: CHALK, family: HAND, weight: 700, rotate: rot }).replace('fill="#f4f4ec"', 'fill="#f4f4ec" opacity="0.35"');
  if (kind === 'rule') {
    s.push(chalk(cx - 1, y0 + 20.5, 'Rule number', 5.8, -2));
    s.push(chalk(cx - 2, y0 + 27, 'seven:', 5.8, 1.5));
    s.push(chalk(cx, y0 + 36, "DON'T RUN.", 7.2, -2.5));
    // A chalk underline.
    s.push(path(`M${cx - 19} ${y0 + 38.4}q10 1.4 19 0.2q9 -1.2 18 0.5`, { stroke: CHALK, sw: 1, opacity: 0.85 }));
  } else {
    const [a, b] = kind === 'stop' ? ['PLEASE', 'STOP!'] : kind === 'run' ? ['PLEASE', 'RUN!'] : ["DON'T", 'SING!'];
    s.push(chalk(cx - 1, y0 + 26, a, 7.6, -3));
    s.push(chalk(cx + 1, y0 + 37, b, 8.6, 2));
  }
  return group(s.join(''), BOARD_TILT);
}

function blackboard(): string {
  const { x, y, w, h } = BOARD;
  const s: string[] = [];
  // Two hooks on the post, and the board's shadow on it.
  s.push(rect(x + 6, y + 4, w - 6, h - 2, { fill: '#2a1c30', opacity: 0.18 }, 2));
  const board: string[] = [];
  board.push(rect(x, y, w, h, { fill: FRAME_WOOD, stroke: INK, sw: 2 }, 2.4));
  board.push(path(`M${x + 2} ${y + h - 2}H${x + w - 2}V${y + 2}`, { stroke: FRAME_WOOD_SH, sw: 2.2 }));
  board.push(path(`M${x + 2} ${y + h - 3}V${y + 2}H${x + w - 3}`, { stroke: '#c8925a', sw: 1.4 }));
  board.push(rect(x + 4, y + 4, w - 8, h - 8, { fill: SLATE, stroke: INK, sw: 1.2 }, 1));
  board.push(path(`M${x + 5} ${y + 5}h${w * 0.5}l-${w * 0.36} ${h * 0.5}z`, { fill: SLATE_LT, opacity: 0.6 }));
  // Old chalk smudges.
  const r = rng(731);
  for (let k = 0; k < 6; k++) board.push(ellipse(x + 9 + r() * (w - 18), y + 18 + r() * (h - 24), 3 + r() * 5, 1 + r() * 1.4, { fill: CHALK, opacity: 0.08 + r() * 0.06 }));
  // "RULES", painted in white at the top.
  board.push(text(x + w / 2, y + 12, 'RULES', { size: 7, fill: '#ffffff', stroke: INK, sw: 0.8, spacing: 1 }));
  board.push(path(`M${x + 11} ${y + 13.8}H${x + w - 11}`, { stroke: '#ffffff', sw: 0.9, opacity: 0.8 }));
  // The ledge with a chalk stub on it.
  board.push(rect(x + 2, y + h - 4, w - 4, 4, { fill: FRAME_WOOD_SH, stroke: INK, sw: 1 }, 1));
  board.push(rect(x + w - 16, y + h - 6, 6, 2.2, { fill: CHALK, stroke: INK, sw: 0.6 }, 1));
  s.push(group(board.join(''), BOARD_TILT));
  // The nails it hangs from.
  s.push(circle(CN.sign.post - 8, y + 2, 1.6, { fill: '#8a8a9a', stroke: INK, sw: 0.8 }) + circle(CN.sign.post + 8, y + 2.6, 1.6, { fill: '#8a8a9a', stroke: INK, sw: 0.8 }));
  return s.join('');
}

/** The board by state: empty, or rule number seven once it is written. */
export function noticesArt(written: boolean): string {
  return cut(NOTICES.x, NOTICES.y, blackboard() + (written ? chalkLines('rule') : ''));
}

/** The chalk alone (the staging layer `chalktext`: written, then wiped). */
export const CHALK_FRAMES: SvgImageAsset[] = CHALK_TEXTS.map((k) => ({
  key: `canal-chalk-${k}`,
  width: NOTICES.w,
  height: NOTICES.h,
  svg: cut(NOTICES.x, NOTICES.y, chalkLines(k)),
}));

/** The station clock at half past ten (an overlay on the twelve o'clock face). */
export const CLOCK3 = { x: CN.clock.x - 22, y: CN.clock.y - 22, w: 44, h: 44 };
export function clock3Art(): string {
  const { x, y, r } = CN.clock;
  const s: string[] = [];
  s.push(circle(x, y, r, { fill: '#fffdf4', stroke: INK, sw: 1.4 }));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    s.push(line([x + Math.sin(a) * (r - 2), y - Math.cos(a) * (r - 2)], [x + Math.sin(a) * (r - (k % 3 ? 4 : 6)), y - Math.cos(a) * (r - (k % 3 ? 4 : 6))], INK, k % 3 ? 1 : 1.8));
  }
  // Half past ten: the hour hand between ten and eleven, the minute hand down.
  const ha = (10.5 / 12) * Math.PI * 2;
  s.push(path(`M${x} ${y}L${n1(x + Math.sin(ha) * (r - 8))} ${n1(y - Math.cos(ha) * (r - 8))}`, { stroke: INK, sw: 2.8 }));
  s.push(path(`M${x} ${y}V${y + r - 3}`, { stroke: INK, sw: 1.6 }));
  s.push(circle(x, y, 1.8, { fill: RED }));
  s.push(path(`M${x - r + 5} ${y - 7}a${r - 4} ${r - 4} 0 0 1 9 -8`, { stroke: '#ffffff', sw: 1.8, opacity: 0.8 }));
  return cut(CLOCK3.x, CLOCK3.y, s.join(''));
}

/** Where the toy elephant sits (its bottom centre) and how big it is drawn. */
export const TOY_AT = { x: 1258, y: 358, k: 1.25 };
/** The toy elephant's layer box (it jumps inside it). */
export const TOYEL = { x: 1222, y: 300, w: 72, h: 64 };
export function toyElArt(): string {
  const s: string[] = [];
  s.push(shadow(TOY_AT.x, TOY_AT.y, 26, 4, 0.28));
  s.push(group(toyElephant(), `translate(${TOY_AT.x} ${TOY_AT.y}) scale(${TOY_AT.k})`));
  return cut(TOYEL.x, TOYEL.y, s.join(''));
}

/** Chapter 3's leftovers: the umbrella only (it lies by the crates now). */
export const UMBRELLA3 = { x: 1318, y: 296, w: 82, h: 66 };
export function umbrella3Art(): string {
  const s: string[] = [];
  s.push(shadow(1362, 356, 30, 3.6, 0.24));
  // Open, on its side against the crates, the handle up.
  s.push(group(umbrella(54, 30), 'translate(1366 330) rotate(-62)'));
  return cut(UMBRELLA3.x, UMBRELLA3.y, s.join(''));
}

/** The upturned terracotta flower pot by the elephant: Mrs Twigg sits on it
 *  to drum (spec §6.16). Drawn like the pot in her `twigg-sit` frames (cast
 *  twigg.ts `potArt`) at her seat there, so the pot does not jump when the
 *  layer gives way to her frame. */
export const POT_SEAT = { x: 1311, y: 372 };
const POT_K = 1 + 0.1 * ((POT_SEAT.y - 356) / 88);
export const POT3 = { x: 1294, y: 336, w: 42, h: 40 };
/** The upturned pot (local: the rim's bottom centre at 0, 0; the pot's
 *  bottom, with its drainage hole, 27 px up). */
function flowerPot(): string {
  const top = -27;
  return (
    path(`M-10 ${top}L10 ${top}L13.4 -6L-13.4 -6Z`, { fill: POT_C, stroke: INK, sw: 1.8 }) +
    path(`M5 ${top + 1}L8 -7`, { stroke: POT_C_SH, sw: 3 }) +
    path(`M-6 ${top + 2}L-8 -8`, { stroke: POT_C_HI, sw: 1.6 }) +
    path('M-15 -7H15V-0.6H-15Z', { fill: POT_C, stroke: INK, sw: 1.8 }) +
    path('M6 -6H14', { stroke: POT_C_SH, sw: 2.4 }) +
    ellipse(0, top, 10, 2, { fill: POT_C_SH, stroke: INK, sw: 1.2 })
  );
}
export function pot3Art(): string {
  // Her side-view pot stands 4 frame px to the right of her centre (she faces left there).
  const px = POT_SEAT.x + 4 * POT_K;
  const py = POT_SEAT.y - 2 * POT_K;
  const art = ellipse(px + 2, py - 1, 18, 3, { fill: '#2a1c30', opacity: 0.25 }) + group(flowerPot(), `translate(${n1(px)} ${n1(py)}) scale(${n1(POT_K * 1000) / 1000})`);
  return cut(POT3.x, POT3.y, art);
}

/** A pigeon (local 30×24, feet at (15, 22)): pecking (frame 0 head up, 1
 *  down) or flying (wings up, wings down). It faces right. */
export const PIGEON3 = { w: 30, h: 24 };
function pigeon3(f: number, fly = false): string {
  const s: string[] = [];
  if (fly) {
    const wing = f ? 'M8 12q-8 6 -6 10q6 -2 10 -8M22 12q8 6 6 10q-6 -2 -10 -8' : 'M8 12q-6 -10 -4 -12q6 2 9 10M22 12q6 -10 4 -12q-6 2 -9 10';
    s.push(path(wing, { fill: '#8a90a8', stroke: INK, sw: 1.2 }));
    s.push(ellipse(15, 13, 9, 5, { fill: '#9aa0b8', stroke: INK, sw: 1.4 }));
    s.push(path('M6 13l-5 -1l3 4z', { fill: '#7a80a0', stroke: INK, sw: 1 }));
    s.push(circle(23, 10, 4, { fill: '#7a80a0', stroke: INK, sw: 1.2 }) + path('M26.4 10l3 1l-3 1z', { fill: '#e8a040', stroke: INK, sw: 0.5 }));
    s.push(circle(24, 9, 0.9, { fill: '#ff6a3a' }));
    return s.join('');
  }
  s.push(path('M12 21v-4M18 21v-4', { stroke: '#e86a5a', sw: 1.6 }));
  s.push(path('M4 14q2 -8 12 -8q8 0 9 6q-1 7 -10 7q-8 0 -11 -5z', { fill: '#9aa0b8', stroke: INK, sw: 1.4 }));
  s.push(path('M3 14l-3 -2l2 4z', { fill: '#7a80a0', stroke: INK, sw: 1 }));
  s.push(path('M8 12q4 -3 9 0', { stroke: '#6a7090', sw: 1.4 }));
  s.push(path('M7 15q5 2 10 0', { stroke: '#c4c8d8', sw: 1.2, opacity: 0.8 }));
  const hx = f ? 25 : 22;
  const hy = f ? 15 : 5;
  s.push(path(`M18 10Q${hx - 4} ${hy + 4} ${hx} ${hy}`, { stroke: INK, sw: 6 }) + path(`M18 10Q${hx - 4} ${hy + 4} ${hx} ${hy}`, { stroke: '#6a9a8a', sw: 4 }));
  s.push(circle(hx, hy, 3.6, { fill: '#7a80a0', stroke: INK, sw: 1.2 }));
  s.push(path(`M${hx + 3} ${hy}l3 ${f ? 2 : 0.6}l-3 1z`, { fill: '#e8a040', stroke: INK, sw: 0.6 }));
  s.push(circle(hx + 1, hy - 1, 0.9, { fill: '#ff6a3a' }));
  return s.join('');
}
/** The pigeon on the elephant's head: its feet on the head's top. */
export const PIGEON_AT = { x: TOY_AT.x - 12 * TOY_AT.k - 15, y: TOY_AT.y - 37 * TOY_AT.k - 21 };
export const PIGEON3_FRAMES: SvgImageAsset[] = [
  { key: 'canal-pigeon-0', width: PIGEON3.w, height: PIGEON3.h, svg: pigeon3(0) },
  { key: 'canal-pigeon-1', width: PIGEON3.w, height: PIGEON3.h, svg: pigeon3(1) },
  { key: 'canal-pigeon-fly-0', width: PIGEON3.w, height: PIGEON3.h, svg: pigeon3(0, true) },
  { key: 'canal-pigeon-fly-1', width: PIGEON3.w, height: PIGEON3.h, svg: pigeon3(1, true) },
];

/** A dust puff where she skids to a stop (local 70×34, its ground line at the bottom). */
export const DUST = { w: 70, h: 34 };
export function dustArt(): string {
  const s: string[] = [];
  s.push(path(puff(22, 24, 16, 9, 6, 41, 0.25), { fill: '#e8dcc4', stroke: INK, sw: 1.6 }));
  s.push(path(puff(44, 22, 18, 11, 7, 42, 0.25), { fill: '#f4ead6', stroke: INK, sw: 1.6 }));
  s.push(path(puff(36, 27, 12, 6, 5, 43, 0.2), { fill: '#d8caa8', stroke: INK, sw: 1.2 }));
  s.push(path('M62 14l7 -3M64 22l6 0M60 28l7 3', { stroke: INK, sw: 1.6 }));
  return s.join('');
}

/** Impact marks round the elephant's back for each BOOM (local 80×50; the
 *  hit at (40, 34)). */
export const HIT = { w: 80, h: 50 };
export function hitArt(): string {
  const s: string[] = [];
  for (const [a, l] of [[-150, 14], [-120, 12], [-90, 16], [-60, 12], [-30, 14]] as Pt[]) {
    const r = (a * Math.PI) / 180;
    const x0 = 40 + Math.cos(r) * 12;
    const y0 = 34 + Math.sin(r) * 10;
    s.push(path(`M${n1(x0)} ${n1(y0)}l${n1(Math.cos(r) * l)} ${n1(Math.sin(r) * l)}`, { stroke: INK, sw: 4 }) + path(`M${n1(x0)} ${n1(y0)}l${n1(Math.cos(r) * l)} ${n1(Math.sin(r) * l)}`, { stroke: '#ffe27a', sw: 2 }));
  }
  return s.join('');
}

/** What she carries off (frame coordinates of her 96×164 puppet, facing
 *  left): the toy elephant under her arm and the flower pot on her bun like
 *  a hat. Scaled and placed with her sprite by the room. */
export const CARRY = { w: 96, h: 164 };
export function carryArt(): string {
  return group(toyElephant(), 'translate(26 108) scale(0.9)') + group(flowerPot(), 'translate(42 30) scale(0.9)');
}

/** The chapter-3 frames the room loads (`CANAL_FRAMES` stays chapter 2's). */
export const CANAL_C3_FRAMES: SvgImageAsset[] = [...CHALK_FRAMES, ...PIGEON3_FRAMES];
