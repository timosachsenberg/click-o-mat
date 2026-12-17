import type { SvgImageAsset } from '../../engine/types';
import {
  INK,
  blob,
  circle,
  curve,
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
  radial,
  rect,
  rng,
  text,
  vignette,
  type Pt,
} from '../../game/art/toon';
import { BELLOWS_ACTOR } from './cast/bellows';

/**
 * Crumpet Street Market on a sunny Monday morning, 8:20 — a London high
 * street, wider than a screen (1600×450), so it scrolls. Left to right: the
 * Plums' pink house, number 21, with a red phone box and a green street
 * clock; Mr Bellows' fruit stall under a green-and-white awning (peanut bags
 * "20", "50" and "100" on its counter); buckets of flowers; the toy shop with
 * a big toy elephant in the window, the silver man on his box and a crowd
 * around him; a gap in the houses where the canal runs, with a humped brick
 * bridge, a narrowboat and ducks, and the Underground station behind; the
 * bus stop in front of the newsagent, its road in the foreground.
 *
 * Layers, back to front: `far` (sky, clouds, the canal scene beyond the gap),
 * the bridge people, the boat and the ducks, then `street` (all the houses,
 * with the canal gap left open, and the pavement) and the small overlays.
 * Everything is drawn in room coordinates; `cut()` moves a piece into a
 * layer of its own.
 */

export const MK = {
  w: 1600,
  h: 450,
  /** Where the houses meet the pavement. */
  pave: 338,
  door: { x: 112, y: 190, w: 64, h: 126 },
  phone: { x: 198, y: 188, w: 54 },
  clock: { x: 279, y: 150 },
  stall: { x0: 296, x1: 724, top: 148, valance: 198, counter: 296, front: 347 },
  bananas: { x: 312, y: 246, w: 88, h: 52 },
  apples: { x: 404, y: 252, w: 76, h: 46 },
  /** The three paper bags on the counter (centre x, width, height). */
  bags: {
    b20: { x: 598, w: 40, h: 46 },
    b50: { x: 644, w: 44, h: 56 },
    b100: { x: 694, w: 50, h: 66 },
  },
  sign: { x: 586, y: 182, w: 132, h: 34 },
  flowers: { x0: 726, x1: 770 },
  toyshop: { x0: 770, x1: 1100, window: { x: 790, y: 160, w: 252, h: 140 } },
  statue: { x: 930, box: 300 },
  crowd: { x0: 786, x1: 1104, mid: 944 },
  gap: { x0: 1100, x1: 1352 },
  water: { top: 286, near: 326 },
  bridge: { x0: 1104, x1: 1348, end: 274, crown: 250, archL: 1168, archR: 1284, archTop: 288 },
  station: { x: 1196, y: 172, w: 150, h: 104 },
  stop: { pole: 1366, shelter: { x: 1440, w: 144 } },
  /** The kerb of the road at the bus stop (it bends down out of the picture on the left). */
  kerb: 396,
  /** The bus at the stop: layer position, size. */
  bus: { x: 1384, y: 186, w: 316, h: 262 },
};

const W = MK.w;

// ---- palette ----------------------------------------------------------------------

const SKY_TOP = '#4aa6ea';
const SKY_LOW = '#bfe6ff';
const BRICK_PINK = '#e8928e';
const BRICK_PINK_SH = '#c46a6c';
const STOCK = '#d9b47c';
const STOCK_SH = '#b08a54';
const RED_BRICK = '#c4584a';
const RED_BRICK_SH = '#9a3c34';
const TRIM = '#f6f1e6';
const GREEN = '#2f8f4e';
const GREEN_SH = '#1f6a38';
const GOLD = '#e8b84a';
const RED = '#d8322a';
const RED_SH = '#a8221c';
const BLUE = '#2a62b8';
const GLASS = '#5a7ea8';
const GLASS_DK = '#34507a';
const COBBLE = '#c4b6a0';
const HAND = "'Comic Sans MS', 'Trebuchet MS', sans-serif";

const n1 = (v: number) => Math.round(v * 10) / 10;

/** Move room-coordinate art into a layer at (x, y). */
export function cut(x: number, y: number, art: string): string {
  return group(art, `translate(${-x} ${-y})`);
}

/** Scale art drawn in room coordinates by `k` about the point (x, y) (a
 *  figure's feet). */
function scaledAt(x: number, y: number, k: number, art: string): string {
  return group(art, `translate(${x} ${y}) scale(${k}) translate(${-x} ${-y})`);
}

/** A soft cast shadow on the pavement (the sun is up on the left: shadows fall right). */
function shadow(x: number, y: number, rx: number, ry = 5, o = 0.22): string {
  return ellipse(x + rx * 0.25, y, rx, ry, { fill: '#2a1c30', opacity: o });
}

/** A sash window with white frame, glass, reflection and sill. */
function sash(x: number, y: number, w: number, h: number, o: { box?: boolean; curtain?: string; seed?: number } = {}): string {
  const s: string[] = [];
  s.push(rect(x - 4, y - 4, w + 8, h + 8, { fill: TRIM, stroke: INK, sw: 2 }, 2));
  s.push(rect(x, y, w, h, { fill: GLASS, stroke: INK, sw: 1.6 }));
  s.push(path(poly([[x, y], [x + w, y], [x + w, y + h * 0.35], [x, y + h * 0.7]]), { fill: '#8ab4dc', opacity: 0.55 }));
  if (o.curtain) {
    s.push(path(`M${x + 1} ${y + 1}h${w * 0.3}q-4 ${h * 0.5} -${w * 0.3 - 3} ${h - 2}z`, { fill: o.curtain, stroke: INK, sw: 1 }));
    s.push(path(`M${x + w - 1} ${y + 1}h-${w * 0.3}q4 ${h * 0.5} ${w * 0.3 - 3} ${h - 2}z`, { fill: o.curtain, stroke: INK, sw: 1 }));
  }
  s.push(path(`M${x} ${y + h / 2}H${x + w}M${x + w / 2} ${y}V${y + h}`, { stroke: TRIM, sw: 3 }));
  s.push(path(`M${x} ${y + h / 2}H${x + w}`, { stroke: INK, sw: 0.8 }));
  s.push(path(`M${x + 4} ${y + h * 0.15}l${w * 0.18} -${h * 0.08}M${x + 4} ${y + h * 0.28}l${w * 0.3} -${h * 0.14}`, { stroke: '#ffffff', sw: 2, opacity: 0.6 }));
  s.push(rect(x - 7, y + h + 3, w + 14, 5, { fill: TRIM, stroke: INK, sw: 1.6 }));
  if (o.box) {
    const r = rng(o.seed ?? 3);
    s.push(inked(`M${x - 4} ${y + h + 8}h${w + 8}l-3 12h-${w + 2}z`, '#8a5a3a', 1.6));
    for (let k = 0; k < Math.floor(w / 9); k++) {
      const fx = x + 2 + k * 9 + r() * 3;
      s.push(path(`M${fx - 4} ${y + h + 9}q4 -10 8 0`, { fill: '#4a9a3a', stroke: INK, sw: 0.8 }));
      s.push(circle(fx, y + h + 3 - r() * 3, 3, { fill: r() < 0.6 ? '#e8323a' : '#ff8ab8', stroke: INK, sw: 0.8 }));
    }
  }
  return s.join('');
}

/** A brick-course pattern (id) for walls. */
function bricks(id: string, base: string, mortar: string, dark: string): string {
  return (
    `<pattern id="${id}" width="28" height="14" patternUnits="userSpaceOnUse">` +
    rect(0, 0, 28, 14, { fill: base }) +
    path('M0 0.6H28M0 7.6H28M0 0V7M14 7V14M28 0V7', { stroke: mortar, sw: 1.3 }) +
    rect(1, 1.4, 12, 5.6, { fill: dark, opacity: 0.18 }) +
    rect(15, 8.4, 6, 5, { fill: '#ffffff', opacity: 0.08 }) +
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

// ---- the far layer: sky, clouds, the canal scene through the gap -----------------------

function cloud(cx: number, cy: number, rx: number, ry: number, seed: number): string {
  const r = rng(seed);
  const n = 4 + (seed % 2);
  const base = cy + ry * 0.55;
  const x0 = cx - rx;
  // Bump widths along the flat bottom; the middle ones are the biggest.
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

function sky(): string {
  const s: string[] = [];
  s.push(rect(0, 0, W, MK.pave, { fill: 'url(#mkSky)' }));
  s.push(glow('mkSun', 90, 10, 300, '#fff6c8', 0.7, 200));
  // The sun itself, peeking in at the top left.
  s.push(circle(70, -6, 46, { fill: '#ffe680', stroke: INK, sw: 2.4 }));
  s.push(circle(62, -14, 30, { fill: '#fff4b8', opacity: 0.8 }));
  for (let k = 0; k < 7; k++) {
    const a = (Math.PI * (0.12 + k * 0.13));
    s.push(path(`M${n1(70 + Math.cos(a) * 56)} ${n1(-6 + Math.sin(a) * 56)}L${n1(70 + Math.cos(a) * 74)} ${n1(-6 + Math.sin(a) * 74)}`, { stroke: '#ffd84a', sw: 4, opacity: 0.8 }));
  }
  s.push(cloud(380, 22, 62, 16, 4));
  s.push(cloud(860, 18, 90, 22, 7));
  s.push(cloud(1230, 70, 66, 20, 11));
  s.push(cloud(1500, 26, 80, 20, 5));
  s.push(cloud(1170, 132, 40, 12, 9));
  return s.join('');
}

/** Far away through the gap: a big wheel and a dome over the roofs of London. */
function skyline(): string {
  const s: string[] = [];
  const far = '#9ec6e4';
  const farSh = '#86b2d6';
  // Roofs far away.
  s.push(path(`M1090 236V196h18v-12h22v20h26v-30h14v30h30v-16h20v16h24v-40h10v-10h6v10h10v40h30v-22h28v26h20V236Z`, { fill: farSh }));
  // The big wheel.
  const cx = 1150;
  const cy = 170;
  const r = 48;
  s.push(circle(cx, cy, r, { stroke: far, sw: 3.4 }));
  s.push(circle(cx, cy, r * 0.94, { stroke: far, sw: 1.2 }));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    s.push(line([cx, cy], [cx + Math.cos(a) * r, cy + Math.sin(a) * r], far, 1.1));
    s.push(rect(cx + Math.cos(a) * r - 3, cy + Math.sin(a) * r - 2, 6, 5, { fill: far }, 1.5));
  }
  s.push(path(`M${cx - 26} 236L${cx} ${cy}L${cx + 26} 236`, { stroke: far, sw: 3 }));
  // A dome with a little lantern.
  s.push(path('M1268 200q0 -38 34 -38q34 0 34 38z', { fill: far }));
  s.push(rect(1262, 198, 80, 30, { fill: far }));
  s.push(rect(1297, 146, 10, 18, { fill: far }));
  s.push(circle(1302, 142, 5, { fill: far }));
  s.push(path('M1276 196q0 -26 26 -30', { stroke: '#c4e0f2', sw: 2.4 }));
  return s.join('');
}

/** The Underground station behind the canal: white and blue tiles, closed today. */
function station(): string {
  const s: string[] = [];
  const { x, y, w, h } = MK.station;
  s.push(inked(poly([[x, y + h], [x, y + 8], [x + w, y + 8], [x + w, y + h]]), '#f4f6fa', 2.2));
  // Tiles.
  for (let ty = y + 34; ty < y + h; ty += 8) s.push(line([x + 1, ty], [x + w - 1, ty], '#c8d4e4', 0.8));
  for (let ty = y + 34, row = 0; ty < y + h; ty += 8, row++) {
    for (let tx = x + (row % 2 ? 4 : 0); tx < x + w; tx += 8) s.push(line([tx, ty], [tx, ty + 8], '#c8d4e4', 0.8));
  }
  s.push(rect(x, y + 100, w, 4, { fill: BLUE }));
  s.push(rect(x + 2, y + 60, w - 4, 5, { fill: BLUE, opacity: 0.85 }));
  s.push(stationTop());
  // The entrance, a folding gate, and the paper sign.
  const ex = x + 38;
  const ew = 74;
  s.push(inked(`M${ex} ${y + h}V${y + 44}h${ew}V${y + h}z`, '#2a3448', 2));
  for (let k = 0; k < 9; k++) {
    const gx = ex + 4 + k * 8.4;
    s.push(path(`M${gx} ${y + 46}l8 12l-8 12l8 12l-8 12l8 12`, { stroke: '#9aa4b4', sw: 1.4 }));
  }
  s.push(path(`M${ex} ${y + 46}h${ew}`, { stroke: '#c4ccd8', sw: 3 }));
  s.push(group([
    inked('M-36 -15h72v30h-72z', '#fffdf2', 1.4),
    rect(-6, -18, 12, 5, { fill: '#e8e0b0', opacity: 0.9 }),
    text(0, -3, 'CLOSED TODAY.', { size: 7.4, fill: '#d8322a', family: HAND, weight: 700 }),
    text(0, 10, 'SORRY!', { size: 9.5, fill: '#2a2030', family: HAND, weight: 700 }),
  ], `translate(${ex + ew / 2 + 4} ${y + 60}) rotate(-4)`));
  // Little round lamps either side.
  for (const lx of [x + 22, x + w - 22]) {
    s.push(path(`M${lx} ${y + h}V${y + 50}`, { stroke: INK, sw: 3 }));
    s.push(circle(lx, y + 46, 6, { fill: '#ffe8a0', stroke: INK, sw: 1.6 }));
  }
  return s.join('');
}

/** The station's top: the blue band, the roof cornice and the UNDERGROUND
 *  sign (chapter 2 draws it again over the giant behind the station). */
function stationTop(): string {
  const { x, y, w } = MK.station;
  return (
    rect(x, y + 8, w, 26, { fill: BLUE, stroke: INK, sw: 2 }) +
    inked(`M${x - 4} ${y + 10}h${w + 8}v-8h-${w + 8}z`, '#e8ecf2', 1.8) +
    // The sign: a plain blue bar with white letters.
    rect(x + 10, y + 13, w - 20, 17, { fill: '#ffffff', stroke: INK, sw: 1.4 }, 8) +
    rect(x + 13, y + 15.5, w - 26, 12, { fill: BLUE }, 6) +
    text(x + w / 2, y + 25.6, 'UNDERGROUND', { size: 10.5, fill: '#ffffff', spacing: 0.6 })
  );
}

/** The humped brick bridge, side-on, over the canal. */
function bridgePath(): { deck: (x: number) => number } {
  const b = MK.bridge;
  const mid = (b.x0 + b.x1) / 2;
  return { deck: (x: number) => b.crown + (b.end - b.crown) * ((x - mid) / ((b.x1 - b.x0) / 2)) ** 2 };
}

/** The top edge of the bridge parapet as a path, from x0 to x1. */
function parapetTop(x0: number, x1: number, dy = 0): Pt[] {
  const { deck } = bridgePath();
  const pts: Pt[] = [];
  for (let i = 0; i <= 12; i++) {
    const x = x0 + ((x1 - x0) * i) / 12;
    pts.push([x, deck(x) + dy]);
  }
  return pts;
}

/** The parapet's face (bricks, coping) between x0 and x1 — also redrawn in
 *  front of the people leaning over it. */
export function parapet(x0: number, x1: number): string {
  const top = parapetTop(x0, x1);
  const low = parapetTop(x0, x1, 16);
  const d = 'M' + top.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L') + 'L' + [...low].reverse().map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L') + 'Z';
  return (
    path(d, { fill: 'url(#mkBridgeBrick)' }) +
    path(d, { stroke: INK, sw: 2 }) +
    path(curve(top.map(([x, y]) => [x, y + 1] as Pt)), { stroke: '#e8dccc', sw: 5 }) +
    path(curve(top), { stroke: INK, sw: 1.6 })
  );
}

function bridge(): string {
  const b = MK.bridge;
  const s: string[] = [];
  const { deck } = bridgePath();
  const wl = MK.water.top + 30; // where the arch meets the water
  // The body: from the parapet down to the water, with the arch cut out.
  const top = parapetTop(b.x0, b.x1, 14);
  const body =
    'M' + top.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L') +
    `L${b.x1} ${wl}L${b.archR} ${wl}` +
    `C${b.archR} ${b.archTop - 4} ${b.archL} ${b.archTop - 4} ${b.archL} ${wl}` +
    `L${b.x0} ${wl}Z`;
  s.push(path(body, { fill: 'url(#mkBridgeBrick)' }));
  // Shade under the deck and inside the arch.
  s.push(path(`M${b.archL - 10} ${wl}C${b.archL - 10} ${b.archTop - 16} ${b.archR + 10} ${b.archTop - 16} ${b.archR + 10} ${wl}L${b.archR} ${wl}C${b.archR} ${b.archTop - 4} ${b.archL} ${b.archTop - 4} ${b.archL} ${wl}Z`, { fill: '#e2b8a0' }));
  s.push(path(body, { stroke: INK, sw: 2.4 }));
  // The voussoirs round the arch.
  for (let k = 0; k <= 12; k++) {
    const t = k / 12;
    const a = Math.PI * (1 - t);
    const rx = (b.archR - b.archL) / 2 + 2;
    const ry = wl - b.archTop + 2;
    const cx = (b.archL + b.archR) / 2;
    const x0 = cx + Math.cos(a) * rx;
    const y0 = wl - Math.sin(a) * ry;
    const x1 = cx + Math.cos(a) * (rx + 10);
    const y1 = wl - Math.sin(a) * (ry + 10);
    s.push(line([x0, y0], [x1, y1], '#7a3426', 1.2));
  }
  s.push(path(`M${b.archL - 10} ${wl}C${b.archL - 10} ${b.archTop - 18} ${b.archR + 10} ${b.archTop - 18} ${b.archR + 10} ${wl}`, { stroke: INK, sw: 1.6 }));
  s.push(parapet(b.x0, b.x1));
  // Light on the left, shade on the right.
  s.push(path(`M${b.x0} ${deck(b.x0) + 16}L${b.x0 + 14} ${deck(b.x0 + 14) + 16}V${wl}H${b.x0}Z`, { fill: '#ffd8a0', opacity: 0.3 }));
  s.push(path(`M${b.x1 - 40} ${deck(b.x1 - 40) + 16}L${b.x1} ${deck(b.x1) + 16}V${wl}H${b.x1 - 40}Z`, { fill: '#3a1c30', opacity: 0.18 }));
  return s.join('');
}

function canal(): string {
  const s: string[] = [];
  const { x0, x1 } = MK.gap;
  // The far bank: a towpath and its stone edge.
  s.push(rect(x0 - 10, 262, x1 - x0 + 20, 26, { fill: '#9a9a8a' }));
  s.push(rect(x0 - 10, 276, x1 - x0 + 20, 10, { fill: '#7a7468', stroke: INK, sw: 1.4 }));
  for (let x = x0 - 6; x < x1 + 10; x += 16) s.push(line([x, 276], [x, 286], '#5a564e', 1));
  // Water.
  s.push(rect(x0 - 10, MK.water.top, x1 - x0 + 20, 60, { fill: 'url(#mkWater)' }));
  const r = rng(61);
  for (let k = 0; k < 26; k++) {
    const x = x0 + r() * (x1 - x0);
    const y = MK.water.top + 6 + r() * 34;
    const w = 6 + r() * 16;
    s.push(path(`M${n1(x)} ${n1(y)}q${n1(w / 2)} -2 ${n1(w)} 0`, { stroke: '#d8f0ff', sw: 1.6, opacity: 0.55 + r() * 0.3 }));
  }
  // The sky's reflection, a reflection of the arch.
  s.push(ellipse(1226, MK.water.top + 34, 70, 6, { fill: '#2a4a6a', opacity: 0.35 }));
  return s.join('');
}

export function farLayer(): string {
  return [
    defs(
      linear('mkSky', 0, 0, 0, 300, [[0, SKY_TOP], [0.65, '#8ccdf6'], [1, SKY_LOW]]),
      linear('mkWater', 0, MK.water.top, 0, MK.water.top + 50, [[0, '#4a9ab8'], [1, '#2a6a8a']]),
      bricks('mkBridgeBrick', '#c06a4c', '#e2a888', '#7a2a1c')
    ),
    sky(),
    skyline(),
    station(),
    canal(),
    bridge(),
  ].join('');
}

// ---- the street: houses, shops, the pavement -------------------------------------------

/** Number 21: pink brick, white steps, a green front door. */
function house21(): string {
  const s: string[] = [];
  const top = 34;
  const x1 = 262;
  // Chimney stack with pots.
  s.push(inked(`M150 ${top}V2h62v${top - 2}z`, BRICK_PINK, 2.4));
  s.push(rect(150, 2, 62, 32, { fill: 'url(#mkPinkBrick)', stroke: INK, sw: 2.4 }));
  s.push(inked('M146 8h70v-8h-70z', TRIM, 2));
  for (const px of [160, 180, 200]) s.push(inked(`M${px - 6} 0l1 -14h10l1 14z`, '#d8743a', 1.6));
  // The wall.
  s.push(rect(-4, top, x1 + 4, MK.pave - top, { fill: 'url(#mkPinkBrick)' }));
  s.push(brickNoise(0, top, x1, MK.pave, 21, BRICK_PINK_SH, '#f6b8b0'));
  s.push(path(poly([[x1 - 40, top], [x1, top], [x1, MK.pave], [x1 - 40, MK.pave]]), { fill: '#5a2a40', opacity: 0.14 }));
  s.push(rect(-4, top, x1 + 4, MK.pave - top, { stroke: INK, sw: 2.6 }));
  // Cornice and a white band between the floors.
  s.push(inked(`M-6 ${top + 10}h${x1 + 12}v-14h-${x1 + 12}z`, TRIM, 2.2));
  s.push(path(`M-6 ${top + 4}h${x1 + 12}`, { stroke: '#d8d0c0', sw: 2 }));
  s.push(inked(`M-4 172h${x1 + 6}v8h-${x1 + 6}z`, TRIM, 1.8));
  // Upper windows, with window boxes of geraniums.
  s.push(sash(26, 62, 50, 70, { box: true, seed: 3, curtain: '#f4c8d8' }));
  s.push(sash(122, 62, 50, 70, { box: true, seed: 5 }));
  s.push(sash(200, 70, 40, 62, { curtain: '#ffe6a0' }));
  // A cat in the middle window.
  s.push(path('M134 132q-2 -16 6 -18l2 -7l4 6l4 -6l2 7q8 2 6 18z', { fill: '#f08a2c', stroke: INK, sw: 1.4 }));
  s.push(circle(141, 119, 1.3, { fill: INK }) + circle(149, 119, 1.3, { fill: INK }));
  s.push(path('M154 132q10 -2 8 -12', { stroke: INK, sw: 2.6 }) + path('M154 132q10 -2 8 -12', { stroke: '#f08a2c', sw: 1.4 }));
  // The ground-floor bay window.
  s.push(inked('M8 316V200h88v116z', TRIM, 2.4));
  s.push(rect(14, 206, 24, 84, { fill: GLASS, stroke: INK, sw: 1.4 }));
  s.push(rect(40, 206, 24, 84, { fill: GLASS, stroke: INK, sw: 1.4 }));
  s.push(rect(66, 206, 24, 84, { fill: GLASS, stroke: INK, sw: 1.4 }));
  for (const wx of [14, 40, 66]) s.push(path(poly([[wx, 206], [wx + 24, 206], [wx + 24, 230], [wx, 262]]), { fill: '#9cc4e4', opacity: 0.5 }));
  s.push(path('M14 236h76', { stroke: TRIM, sw: 3 }));
  s.push(inked('M2 200h100l-6 -10h-88z', TRIM, 2));
  s.push(inked('M4 316h96v8h-96z', '#d8d0c0', 1.6));
  // A lamp and a plant inside.
  s.push(path('M28 290v-30', { stroke: '#8a6a3a', sw: 2 }) + inked('M20 262l8 -12l8 12z', '#ffd86a', 1.2));
  s.push(path('M76 290q-8 -20 -2 -34q4 14 8 4q2 18 -6 30z', { fill: '#4a9a3a', stroke: INK, sw: 1 }));
  // The portico and fanlight over the door.
  const d = MK.door;
  s.push(inked(`M${d.x - 14} ${d.y - 22}h${d.w + 28}v10h-${d.w + 28}z`, TRIM, 2));
  s.push(inked(`M${d.x - 10} ${MK.pave - 22}V${d.y - 12}h10V${MK.pave - 22}z`, TRIM, 1.8));
  s.push(inked(`M${d.x + d.w} ${MK.pave - 22}V${d.y - 12}h10V${MK.pave - 22}z`, TRIM, 1.8));
  s.push(inked(`M${d.x} ${d.y}q${d.w / 2} -18 ${d.w} 0z`, GLASS, 1.6));
  for (let k = 1; k < 5; k++) s.push(line([d.x + d.w / 2, d.y], [d.x + (d.w * k) / 5, d.y - Math.sin((k / 5) * Math.PI) * 14], TRIM, 1.4));
  // The green door with its panels, letterbox, knocker and number.
  s.push(inked(`M${d.x} ${d.y + d.h}V${d.y}h${d.w}v${d.h}z`, GREEN, 2.6));
  s.push(path(poly([[d.x + d.w - 14, d.y], [d.x + d.w, d.y], [d.x + d.w, d.y + d.h], [d.x + d.w - 14, d.y + d.h]]), { fill: GREEN_SH }));
  s.push(path(`M${d.x + 3} ${d.y + 4}V${d.y + d.h - 4}`, { stroke: '#5ac07a', sw: 2, opacity: 0.7 }));
  for (const [py, ph] of [[d.y + 10, 40], [d.y + 62, 54]] as Array<[number, number]>) {
    s.push(rect(d.x + 9, py, d.w / 2 - 13, ph, { stroke: GREEN_SH, sw: 2.4 }, 2));
    s.push(rect(d.x + d.w / 2 + 4, py, d.w / 2 - 13, ph, { stroke: GREEN_SH, sw: 2.4 }, 2));
  }
  s.push(inked(`M${d.x + 18} ${d.y + 56}h28v6h-28z`, GOLD, 1.2));
  s.push(circle(d.x + d.w / 2, d.y + 34, 5, { stroke: GOLD, sw: 2.2 }));
  s.push(circle(d.x + d.w - 10, d.y + 74, 3, { fill: GOLD, stroke: INK, sw: 1 }));
  s.push(text(d.x + d.w / 2, d.y + 28, '21', { size: 15, fill: GOLD, stroke: INK, sw: 2.6 }));
  // White steps.
  for (let k = 0; k < 3; k++) {
    const sy = d.y + d.h + k * 7.4;
    s.push(inked(`M${d.x - 16 - k * 6} ${sy + 7.4}V${sy}h${d.w + 32 + k * 12}v7.4z`, k % 2 ? '#ece6da' : '#f8f4ec', 1.8));
  }
  // A milk bottle and a doormat.
  s.push(inked(`M${d.x + d.w + 6} ${d.y + d.h}v-12q0 -4 3 -6v-4h4v4q3 2 3 6v12z`, '#ffffff', 1.2));
  s.push(rect(d.x + d.w + 7, d.y + d.h - 15, 8, 3, { fill: '#3a8ad8' }));
  // Black railings in front of the bay.
  s.push(path(`M0 ${MK.pave - 30}H${d.x - 18}`, { stroke: INK, sw: 3 }));
  s.push(path(`M0 ${MK.pave - 4}H${d.x - 18}`, { stroke: INK, sw: 3 }));
  for (let x = 4; x < d.x - 18; x += 8) {
    s.push(path(`M${x} ${MK.pave}V${MK.pave - 34}`, { stroke: INK, sw: 2 }));
    s.push(path(`M${x - 2} ${MK.pave - 33}l2 -5l2 5z`, { fill: INK }));
  }
  return s.join('');
}

/** The red phone box (doors on the front, little windows, TELEPHONE on top). */
function phoneBox(): string {
  const s: string[] = [];
  const { x, y, w } = MK.phone;
  const b = MK.pave;
  s.push(shadow(x + w / 2 + 10, b + 2, 36, 5, 0.25));
  s.push(inked(`M${x} ${b}V${y + 18}q0 -14 ${w / 2} -18q${w / 2} 4 ${w / 2} 18V${b}z`, RED, 2.6));
  s.push(path(`M${x + w - 10} ${y + 14}V${b}H${x + w}V${y + 18}z`, { fill: RED_SH }));
  s.push(path(`M${x + 4} ${y + 22}V${b - 4}`, { stroke: '#ff7a6a', sw: 2, opacity: 0.8 }));
  s.push(inked(`M${x + 6} ${y + 14}h${w - 12}v10h-${w - 12}z`, '#1e1a22', 1.4));
  s.push(text(x + w / 2, y + 22, 'TELEPHONE', { size: 6.2, fill: '#ffffff', weight: 700 }));
  s.push(inked(`M${x + w / 2 - 5} ${y - 2}h10l-2 -6h-6z`, GOLD, 1.2));
  // Window grid on the door.
  s.push(rect(x + 8, y + 32, w - 16, 96, { fill: '#e8f0f6', stroke: INK, sw: 1.8 }));
  s.push(path(poly([[x + 8, y + 32], [x + w - 8, y + 32], [x + w - 8, y + 50], [x + 8, y + 90]]), { fill: '#ffffff', opacity: 0.6 }));
  for (let k = 1; k < 8; k++) s.push(line([x + 8, y + 32 + k * 12], [x + w - 8, y + 32 + k * 12], RED, 2.4));
  for (let k = 1; k < 3; k++) s.push(line([x + 8 + (k * (w - 16)) / 3, y + 32], [x + 8 + (k * (w - 16)) / 3, y + 128], RED, 2.4));
  // The phone inside (a dark shape behind the glass).
  s.push(rect(x + 20, y + 66, 14, 18, { fill: '#2a2a34', opacity: 0.7 }, 2));
  s.push(rect(x + 8, b - 18, w - 16, 10, { fill: RED_SH, stroke: INK, sw: 1.4 }));
  s.push(path(`M${x + w - 12} ${y + 70}v14`, { stroke: GOLD, sw: 3 }));
  return s.join('');
}

/** A green Victorian street clock on its post: 8:20. */
function streetClock(): string {
  const s: string[] = [];
  const { x, y } = MK.clock;
  s.push(shadow(x + 8, MK.pave + 2, 14, 4, 0.22));
  s.push(inked(`M${x - 4} ${MK.pave}V${y + 26}h8V${MK.pave}z`, '#2f6a4a', 2));
  s.push(inked(`M${x - 9} ${MK.pave}v-14h18v14z`, '#2f6a4a', 2));
  s.push(path(`M${x - 2} ${y + 30}V${MK.pave - 16}`, { stroke: '#5aa07a', sw: 1.6 }));
  s.push(inked(`M${x - 7} ${y + 28}h14l-3 -6h-8z`, GOLD, 1.4));
  s.push(circle(x, y, 24, { fill: '#2f6a4a', stroke: INK, sw: 2.4 }));
  s.push(circle(x, y, 19, { fill: '#fffbec', stroke: GOLD, sw: 2.4 }));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    s.push(line([x + Math.sin(a) * 15, y - Math.cos(a) * 15], [x + Math.sin(a) * 17.5, y - Math.cos(a) * 17.5], INK, k % 3 ? 1 : 2));
  }
  // 8:20 — the hour hand a third of the way from 8 to 9, the minute hand on 4.
  const ha = ((8 + 20 / 60) / 12) * Math.PI * 2;
  const ma = (20 / 60) * Math.PI * 2;
  s.push(line([x, y], [x + Math.sin(ha) * 9.5, y - Math.cos(ha) * 9.5], INK, 3));
  s.push(line([x, y], [x + Math.sin(ma) * 15, y - Math.cos(ma) * 15], INK, 2));
  s.push(circle(x, y, 2, { fill: GOLD, stroke: INK, sw: 1 }));
  s.push(path(`M${x - 13} ${y - 10}q6 -8 16 -9`, { stroke: '#ffffff', sw: 2, opacity: 0.8 }));
  s.push(inked(`M${x - 6} ${y - 24}q6 -12 12 0z`, '#2f6a4a', 1.6));
  s.push(circle(x, y - 31, 3, { fill: GOLD, stroke: INK, sw: 1 }));
  return s.join('');
}

/** The building behind the stall: yellow stock brick, a tea room downstairs. */
function bakery(): string {
  const s: string[] = [];
  const x0 = 262;
  const x1 = 770;
  const top = 64;
  s.push(rect(x0, top, x1 - x0, MK.pave - top, { fill: 'url(#mkStockBrick)' }));
  s.push(brickNoise(x0, top, x1, MK.pave, 33, STOCK_SH, '#f0d8a8'));
  s.push(path(poly([[x0, top], [x0 + 26, top], [x0 + 26, MK.pave], [x0, MK.pave]]), { fill: '#3a1c30', opacity: 0.16 }));
  s.push(rect(x0, top, x1 - x0, MK.pave - top, { stroke: INK, sw: 2.6 }));
  // Parapet with a pediment and the name of the street.
  s.push(inked(`M${x0 - 4} ${top + 8}h${x1 - x0 + 8}v-12h-${x1 - x0 + 8}z`, TRIM, 2.2));
  s.push(inked(`M${(x0 + x1) / 2 - 80} ${top - 4}l80 -26l80 26z`, TRIM, 2.2));
  s.push(text((x0 + x1) / 2, top - 8, 'CRUMPET ST.', { size: 9, fill: '#8a7a5a', spacing: 1 }));
  for (const cx of [300, 392, 640, 732]) {
    s.push(inked(`M${cx - 10} ${top - 4}V${top - 22}h20v18z`, STOCK, 1.8));
    s.push(rect(cx - 10, top - 22, 20, 18, { fill: 'url(#mkStockBrick)', stroke: INK, sw: 1.8 }));
    for (const px of [cx - 5, cx + 5]) s.push(inked(`M${px - 3} ${top - 22}l1 -9h4l1 9z`, '#c8643a', 1.2));
  }
  // Two rows of windows.
  for (let k = 0; k < 5; k++) {
    const wx = 290 + k * 96;
    s.push(sash(wx, 92, 42, 54, { curtain: k === 1 ? '#a8d8f0' : k === 3 ? '#f4c8d8' : undefined }));
  }
  // A lady watering her plants up there.
  s.push(inked('M398 148h24l-2 12h-20z', '#c86a3a', 1.4));
  s.push(path('M402 148q4 -12 8 0M412 148q4 -10 6 0', { fill: '#4a9a3a', stroke: INK, sw: 1 }));
  s.push(circle(406, 142, 3, { fill: '#ff5a8a', stroke: INK, sw: 0.8 }) + circle(416, 143, 3, { fill: '#ffd84a', stroke: INK, sw: 0.8 }));
  // The shop band (most of the shop hides behind the stall).
  s.push(inked(`M${x0} 172h${x1 - x0}v24h-${x1 - x0}z`, '#2f5a4a', 2.2));
  s.push(path(`M${x0} 174h${x1 - x0}`, { stroke: GOLD, sw: 1.6 }));
  s.push(path(`M${x0} 194h${x1 - x0}`, { stroke: GOLD, sw: 1.6 }));
  s.push(text(510, 190, 'CRUMPETS  ·  TEA  ·  CAKES', { size: 13, fill: GOLD, spacing: 1.5 }));
  // Behind the stall: the bakery's window, dim behind the glass — shelves of
  // crumpets, cakes on stands, teapots, a warm lamp.
  const wx0 = x0 + 10;
  const wx1 = x1 - 10;
  s.push(rect(wx0, 198, wx1 - wx0, MK.pave - 198, { fill: '#6a4e58' }));
  s.push(glow('mkBakeryLamp', 470, 206, 230, '#ffcf8a', 0.4, 70));
  s.push(rect(wx0, 198, wx1 - wx0, 10, { fill: '#3a2430', opacity: 0.4 }));
  const r = rng(61);
  for (const sy of [236, 274]) {
    s.push(rect(wx0, sy, wx1 - wx0, 5, { fill: '#9a6a44', stroke: '#3a2430', sw: 1 }));
    s.push(rect(wx0, sy + 5, wx1 - wx0, 3, { fill: '#2a1824', opacity: 0.35 }));
    for (let x = wx0 + 14; x < wx1 - 20; x += 34 + Math.round(r() * 10)) {
      const kind = Math.floor(r() * 3);
      if (kind === 0) {
        // A stack of crumpets.
        for (let k = 0; k < 4; k++) s.push(ellipse(x + 8, sy - 3 - k * 5, 11, 3.4, { fill: k % 2 ? '#d8a868' : '#c89458', stroke: '#3a2430', sw: 1 }));
      } else if (kind === 1) {
        // A cake on a stand.
        s.push(path(`M${x + 2} ${sy}h14l-5 -3v-6h-4v6z`, { fill: '#e8e0d8', stroke: '#3a2430', sw: 1 }));
        s.push(path(`M${x - 2} ${sy - 9}v-12q11 -5 22 0v12z`, { fill: r() < 0.5 ? '#f4b8c8' : '#f0d898', stroke: '#3a2430', sw: 1 }));
        s.push(path(`M${x - 2} ${sy - 17}q11 4 22 0`, { stroke: '#ffffff', sw: 2, opacity: 0.7 }));
        s.push(circle(x + 9, sy - 25, 2.4, { fill: '#e8323a', stroke: '#3a2430', sw: 0.8 }));
      } else {
        // A round teapot.
        s.push(ellipse(x + 9, sy - 8, 10, 8, { fill: r() < 0.5 ? '#6a9ad0' : '#e8e0d0', stroke: '#3a2430', sw: 1 }));
        s.push(path(`M${x + 18} ${sy - 10}l7 -5M${x} ${sy - 12}q-6 2 -2 8`, { stroke: '#3a2430', sw: 1.6 }));
        s.push(circle(x + 9, sy - 17, 2, { fill: '#3a2430' }));
      }
    }
  }
  s.push(rect(wx0, 198, wx1 - wx0, MK.pave - 198, { fill: GLASS_DK, opacity: 0.32, stroke: INK, sw: 1.6 }));
  s.push(path(`M${wx0} 198L${wx0 + 80} 198L${wx0} 270Z`, { fill: '#ffffff', opacity: 0.14 }));
  s.push(path(`M${wx0 + 120} 198l40 0l-70 80l-20 0z`, { fill: '#ffffff', opacity: 0.07 }));
  return s.join('');
}

/** Mr Bellows' stall, the part behind him: posts, awning, the crates of fruit. */
function stallBack(): string {
  const s: string[] = [];
  const st = MK.stall;
  // Back posts.
  for (const px of [st.x0 + 8, st.x1 - 8]) s.push(inked(`M${px - 4} ${st.front}V${st.valance}h8V${st.front}z`, '#a8743c', 2));
  // The awning: green and white stripes, a scalloped edge.
  const n = 14;
  const sw = (st.x1 - st.x0 + 24) / n;
  for (let k = 0; k < n; k++) {
    const a = st.x0 - 12 + k * sw;
    const b = a + sw;
    const fill = k % 2 ? '#f4f0e4' : GREEN;
    s.push(path(poly([[a + 8, st.top], [b + 8, st.top], [b, st.valance - 14], [a, st.valance - 14]]), { fill }));
    s.push(path(`M${a} ${st.valance - 14}H${b}V${st.valance - 6}Q${(a + b) / 2} ${st.valance + 6} ${a} ${st.valance - 6}Z`, { fill, stroke: INK, sw: 1.6 }));
  }
  s.push(path(poly([[st.x0 - 4, st.top], [st.x1 + 20, st.top], [st.x1 + 12, st.valance - 14], [st.x0 - 12, st.valance - 14]]), { stroke: INK, sw: 2.4 }));
  s.push(path(poly([[st.x0 - 4, st.top], [st.x1 + 20, st.top], [st.x1 + 16, st.top + 14], [st.x0, st.top + 14]]), { fill: '#ffffff', opacity: 0.25 }));
  s.push(path(`M${st.x0 - 12} ${st.valance - 14}H${st.x1 + 12}`, { stroke: INK, sw: 1.6 }));
  // Under the awning: cool shade.
  s.push(rect(st.x0, st.valance - 2, st.x1 - st.x0, 26, { fill: '#2a3a2a', opacity: 0.2 }));
  // A hanging light bulb, a bunch of bananas on a hook.
  s.push(path(`M${st.x0 + 160} ${st.valance}v14`, { stroke: INK, sw: 1.4 }) + circle(st.x0 + 160, st.valance + 18, 5, { fill: '#fff4c0', stroke: INK, sw: 1.4 }));
  // The crates on the counter, tilted towards the customer.
  const crate = (x: number, y: number, w: number, h: number) =>
    inked(poly([[x, y + h], [x + 4, y + 8], [x + w - 4, y + 8], [x + w, y + h]]), '#c89458', 2) +
    path(`M${x + 2} ${y + h - 10}H${x + w - 2}`, { stroke: '#8a5a2a', sw: 1.4 });
  const b = MK.bananas;
  s.push(crate(b.x, b.y, b.w, b.h));
  for (let k = 0; k < 4; k++) {
    const bx = b.x + 10 + k * 19;
    const by = b.y + 14 + (k % 2) * 3;
    for (let j = 3; j >= 0; j--) {
      const x0 = bx + j * 3;
      const len = 26 - j;
      const bend = 13 + j * 1.5;
      s.push(path(`M${x0} ${by}Q${x0 + 1} ${by + len * 0.8} ${x0 + bend} ${by + len}Q${x0 + bend * 0.3} ${by + len * 0.55} ${x0 + 5} ${by + 1}Z`, { fill: j % 2 ? '#f2c832' : '#ffe066', stroke: INK, sw: 1.4 }));
      s.push(path(`M${x0 + 2} ${by + 6}Q${x0 + 3} ${by + len * 0.7} ${x0 + bend - 4} ${by + len - 2}`, { stroke: '#fff4a8', sw: 1.2, opacity: 0.8 }));
      s.push(circle(x0 + bend, by + len, 1.6, { fill: '#5a3a1a' }));
    }
    s.push(path(`M${bx + 2} ${by + 1}l3 -7`, { stroke: '#5a3a1a', sw: 3 }));
  }
  const a = MK.apples;
  s.push(crate(a.x, a.y, a.w, a.h));
  const r = rng(17);
  for (let row = 0; row < 3; row++) {
    for (let c = 0; c < 5 - (row === 0 ? 1 : 0); c++) {
      const ax = a.x + 10 + c * 14 + (row % 2) * 7 + (r() - 0.5) * 2;
      const ay = a.y + 16 + row * 10 + (r() - 0.5) * 2;
      s.push(circle(ax, ay, 7.4, { fill: RED, stroke: INK, sw: 1.4 }));
      s.push(circle(ax - 2.4, ay - 2.4, 2.2, { fill: '#ff9a8a', opacity: 0.9 }));
      s.push(path(`M${ax} ${ay - 6}l1 -4`, { stroke: '#5a3a1a', sw: 1.4 }));
    }
  }
  // More crates behind: oranges, pears, a cabbage pile; the brass scale.
  s.push(crate(486, 262, 64, 36));
  for (let c = 0; c < 4; c++) s.push(circle(498 + c * 14, 278 - (c % 2) * 3, 6.6, { fill: '#f28a2a', stroke: INK, sw: 1.2 }) + circle(496 + c * 14, 276, 1.6, { fill: '#ffd0a0' }));
  s.push(inked('M548 296v-12h44v12z', '#c8a040', 1.8));
  s.push(path('M556 284v-14M584 284v-14M552 270h36', { stroke: INK, sw: 2 }));
  s.push(ellipse(570, 266, 18, 4, { fill: '#e8c060', stroke: INK, sw: 1.6 }));
  s.push(circle(570, 290, 3, { fill: '#ffffff', stroke: INK, sw: 1 }));
  // Price tags stuck in the fruit.
  const tag = (x: number, y: number, t: string) =>
    path(`M${x} ${y + 10}v10`, { stroke: '#8a6a3a', sw: 1.4 }) + inked(`M${x - 13} ${y}h26v12h-26z`, '#fffbe8', 1.2) + text(x, y + 9.4, t, { size: 8, fill: INK, family: HAND, weight: 700 });
  s.push(tag(b.x + b.w / 2, b.y - 8, '20p'));
  s.push(tag(a.x + a.w / 2, a.y - 6, '50p'));
  return s.join('');
}

/** The chalkboard hanging under the awning: the peanut prices. */
function chalkSign(): string {
  const { x, y, w, h } = MK.sign;
  const s: string[] = [];
  s.push(path(`M${x + 20} ${MK.stall.top + 16}L${x + 22} ${y}M${x + w - 20} ${MK.stall.top + 16}L${x + w - 22} ${y}`, { stroke: INK, sw: 1.4 }) + circle(x + 20, MK.stall.top + 16, 2, { fill: GOLD, stroke: INK, sw: 1 }) + circle(x + w - 20, MK.stall.top + 16, 2, { fill: GOLD, stroke: INK, sw: 1 }));
  s.push(shadow(x + w / 2 + 4, y + h + 6, w / 2 - 6, 3, 0.18));
  s.push(inked(`M${x} ${y}h${w}v${h}h-${w}z`, '#a8743c', 2));
  s.push(rect(x + 4, y + 4, w - 8, h - 8, { fill: '#2e3a36' }));
  s.push(path(`M${x + 8} ${y + 26}q20 -3 30 0`, { stroke: '#ffffff', sw: 1, opacity: 0.15 }));
  s.push(text(x + w / 2, y + 16, 'PEANUTS', { size: 11, fill: '#f8f6ee', family: HAND, weight: 700, spacing: 1 }));
  s.push(text(x + w / 2, y + 28.5, '20p · 50p · £1', { size: 10.5, fill: '#ffe680', family: HAND, weight: 700 }));
  return s.join('');
}

/** Zinc buckets of flowers on the pavement. */
function flowers(): string {
  const s: string[] = [];
  const r = rng(44);
  const buckets: Array<[number, number, string[]]> = [
    [736, 0, ['#e8323a', '#ff5a6a']],
    [756, 8, ['#ffd84a', '#f8b020']],
    [746, 11, ['#ff8ab8', '#ffffff']],
  ];
  for (const [bx, dy, cols] of buckets) {
    const by = MK.pave + dy;
    s.push(shadow(bx + 6, by + 1, 16, 4, 0.22));
    // Stems and blooms.
    for (let k = 0; k < 7; k++) {
      const fx = bx - 9 + k * 3 + (r() - 0.5) * 3;
      const fy = by - 40 - r() * 22;
      s.push(path(`M${fx} ${by - 22}Q${fx + (r() - 0.5) * 6} ${(fy + by) / 2} ${fx} ${fy}`, { stroke: '#3a7a2a', sw: 1.6 }));
      if (r() < 0.4) s.push(path(`M${fx} ${fy + 14}q-7 -2 -8 -8q6 0 8 6`, { fill: '#5aa83a', stroke: INK, sw: 0.8 }));
      const c = cols[k % cols.length];
      if (cols[0] === '#ffd84a') {
        s.push(circle(fx, fy, 6, { fill: c, stroke: INK, sw: 1 }) + circle(fx, fy, 2.6, { fill: '#7a4a1a' }));
      } else {
        s.push(path(`M${fx - 4} ${fy + 2}q-1 -8 4 -9q5 1 4 9q-4 3 -8 0z`, { fill: c, stroke: INK, sw: 1 }));
      }
    }
    s.push(inked(`M${bx - 13} ${by - 26}h26l-3 26h-20z`, '#a8b4c0', 2));
    s.push(path(`M${bx - 12} ${by - 18}h24`, { stroke: '#7a8694', sw: 1.6 }));
    s.push(path(`M${bx - 9} ${by - 24}v20`, { stroke: '#e0e8f0', sw: 2, opacity: 0.8 }));
  }
  return s.join('');
}

/** The toy shop: mint stucco, a big window, TOYS in rainbow letters. */
function toyShop(): string {
  const s: string[] = [];
  const { x0, x1, window: w } = MK.toyshop;
  const top = 26;
  s.push(inked(poly([[x0, MK.pave], [x0, top], [x1, top], [x1, MK.pave]]), '#a8dcc4', 2.6));
  s.push(path(poly([[x1 - 30, top], [x1, top], [x1, MK.pave], [x1 - 30, MK.pave]]), { fill: '#2a4a5a', opacity: 0.2 }));
  // A curly gable with a star on top.
  s.push(inked(`M${x0 + 60} ${top + 2}q0 -20 30 -22q20 -22 ${(x1 - x0) / 2 - 90} -24q${(x1 - x0) / 2 - 90} 2 ${(x1 - x0) / 2 - 90} 24q30 2 30 22z`, '#a8dcc4', 2.4));
  s.push(path(`M${x0 - 4} ${top + 6}h${x1 - x0 + 8}`, { stroke: TRIM, sw: 8 }));
  s.push(path(`M${x0 - 4} ${top + 6}h${x1 - x0 + 8}`, { stroke: INK, sw: 1 }));
  const sx = (x0 + x1) / 2;
  s.push(path(`M${sx} ${top - 50}l5 10l11 1l-8 8l2 11l-10 -5l-10 5l2 -11l-8 -8l11 -1z`, { fill: '#ffd84a', stroke: INK, sw: 1.8 }));
  // Upper windows with striped awnings.
  for (let k = 0; k < 3; k++) {
    const wx = 806 + k * 100;
    s.push(sash(wx, 46, 52, 44, { curtain: ['#ffb0c8', '#b0d8ff', '#ffe080'][k] }));
  }
  // The sign: TOYS in coloured letters.
  s.push(inked(`M${x0 + 14} 104h${x1 - x0 - 28}v44h-${x1 - x0 - 28}z`, '#6a3aa0', 2.4));
  s.push(path(`M${x0 + 18} 108h${x1 - x0 - 36}`, { stroke: '#9a6ad0', sw: 2 }));
  const letters: Array<[string, string]> = [['T', '#ff5a5a'], ['O', '#ffd84a'], ['Y', '#5ad87a'], ['S', '#5ab4ff']];
  letters.forEach(([ch, col], i) => s.push(text(sx - 66 + i * 44, 142, ch, { size: 36, fill: col, stroke: INK, sw: 4, rotate: i % 2 ? 5 : -5 })));
  for (const bx of [x0 + 34, x1 - 34]) s.push(circle(bx, 126, 8, { fill: '#ffd84a', stroke: INK, sw: 1.6 }) + circle(bx, 126, 3, { fill: '#ff5a5a' }));
  // The display window.
  s.push(toyWindow(false));
  s.push(rect(w.x - 6, w.y + w.h + 14, w.w + 12, MK.pave - w.y - w.h - 14, { fill: '#6a3aa0', stroke: INK, sw: 2 }));
  // The shop door with a bell and an OPEN sign.
  s.push(inked(`M1052 ${MK.pave}V188h42v${MK.pave - 188}z`, '#6a3aa0', 2.4));
  s.push(rect(1058, 196, 30, 66, { fill: '#fff4dc', stroke: INK, sw: 1.6 }));
  s.push(inked('M1062 214h22v12h-22z', '#ffffff', 1) + text(1073, 223, 'OPEN', { size: 6.5, fill: '#2f8f4e' }));
  s.push(circle(1086, 300, 2.6, { fill: GOLD, stroke: INK, sw: 1 }));
  s.push(path('M1073 188v-8', { stroke: INK, sw: 1.2 }) + path('M1067 186q6 -10 12 0z', { fill: GOLD, stroke: INK, sw: 1.2 }));
  return s.join('');
}

/** The toy shop's display window with its frame and sill; `empty`: the big
 *  toy elephant is gone (chapter 2), only his cushion is left. */
function toyWindow(empty: boolean): string {
  const s: string[] = [];
  const w = MK.toyshop.window;
  s.push(inked(`M${w.x - 6} ${w.y + w.h + 8}V${w.y - 6}h${w.w + 12}v${w.h + 14}z`, '#6a3aa0', 2.4));
  s.push(rect(w.x, w.y, w.w, w.h, { fill: '#fff4dc', stroke: INK, sw: 1.8 }));
  s.push(glow('mkToyGlow', w.x + w.w / 2, w.y + w.h / 2, 150, '#fff0b0', 0.6, 70));
  // Shelves of toys at the back.
  s.push(path(`M${w.x} ${w.y + 40}h${w.w}M${w.x} ${w.y + 86}h${w.w}`, { stroke: '#c89458', sw: 4 }));
  const r = rng(71);
  for (let k = 0; k < 11; k++) {
    const tx = w.x + 8 + k * 22 + r() * 4;
    const ty = k % 2 ? w.y + 86 : w.y + 40;
    const col = ['#ff5a5a', '#5ab4ff', '#ffd84a', '#5ad87a', '#ff8ad0'][k % 5];
    if (k % 3 === 0) s.push(circle(tx + 6, ty - 8, 8, { fill: col, stroke: INK, sw: 1.2 }) + path(`M${tx - 1} ${ty - 10}q7 -5 14 0`, { stroke: '#ffffff', sw: 1.6 }));
    else if (k % 3 === 1) s.push(inked(`M${tx} ${ty}v-16h12v16z`, col, 1.2) + path(`M${tx + 6} ${ty - 16}v-4`, { stroke: INK, sw: 1.4 }));
    else s.push(inked(`M${tx} ${ty}l6 -18l6 18z`, col, 1.2));
  }
  // A teddy bear on the left.
  const tb = (x: number, y: number) =>
    circle(x - 9, y - 30, 6, { fill: '#b8783a', stroke: INK, sw: 1.4 }) +
    circle(x + 9, y - 30, 6, { fill: '#b8783a', stroke: INK, sw: 1.4 }) +
    ellipse(x, y - 8, 14, 13, { fill: '#c8884a', stroke: INK, sw: 1.6 }) +
    circle(x, y - 24, 11, { fill: '#c8884a', stroke: INK, sw: 1.6 }) +
    ellipse(x, y - 20, 5, 4, { fill: '#f0c890' }) +
    circle(x - 4, y - 27, 1.4, { fill: INK }) + circle(x + 4, y - 27, 1.4, { fill: INK }) + circle(x, y - 21, 1.6, { fill: INK }) +
    path(`M${x - 6} ${y - 14}l6 3l6 -3`, { fill: RED, stroke: INK, sw: 1 });
  s.push(tb(w.x + 186, w.y + w.h - 4));
  // The big toy elephant: blue, a red saddle cloth, a yellow crown (in
  // chapter 2 only his cushion is left).
  s.push(empty ? emptyCushion(w.x + 98, w.y + w.h - 6) : toyElephant(w.x + 98, w.y + w.h - 6));
  // A toy bus and a rocket.
  s.push(inked(`M${w.x + 6} ${w.y + w.h - 4}v-22q0 -4 4 -4h30q4 0 4 4v22z`, RED, 1.6));
  s.push(rect(w.x + 10, w.y + w.h - 22, 9, 7, { fill: '#cfe8ff', stroke: INK, sw: 0.8 }) + rect(w.x + 23, w.y + w.h - 22, 9, 7, { fill: '#cfe8ff', stroke: INK, sw: 0.8 }));
  s.push(circle(w.x + 14, w.y + w.h - 3, 4, { fill: INK }) + circle(w.x + 36, w.y + w.h - 3, 4, { fill: INK }));
  s.push(inked(`M${w.x + 232} ${w.y + w.h - 4}v-40q6 -14 12 0v40z`, '#f4f0e4', 1.6));
  s.push(path(`M${w.x + 232} ${w.y + w.h - 12}l-6 8h6M${w.x + 244} ${w.y + w.h - 12}l6 8h-6`, { fill: RED, stroke: INK, sw: 1.2 }));
  s.push(circle(w.x + 238, w.y + w.h - 30, 3, { fill: '#5ab4ff', stroke: INK, sw: 0.8 }));
  // Glass shine and the frame.
  s.push(path(`M${w.x + 4} ${w.y + 4}L${w.x + 60} ${w.y + 4}L${w.x + 4} ${w.y + 70}Z`, { fill: '#ffffff', opacity: 0.35 }));
  s.push(path(`M${w.x + 120} ${w.y + 4}L${w.x + 150} ${w.y + 4}L${w.x + 96} ${w.y + w.h - 4}L${w.x + 66} ${w.y + w.h - 4}Z`, { fill: '#ffffff', opacity: 0.18 }));
  s.push(rect(w.x, w.y, w.w, w.h, { stroke: INK, sw: 1.8 }));
  s.push(inked(`M${w.x - 8} ${w.y + w.h + 6}h${w.w + 16}v8h-${w.w + 16}z`, TRIM, 1.6));
  return s.join('');
}

/** The toy elephant (feet at x, y): a plush blue elephant with a crown. */
function toyElephant(x: number, y: number): string {
  const s: string[] = [];
  s.push(ellipse(x, y - 34, 40, 30, { fill: '#7ab0e8', stroke: INK, sw: 2.2 }));
  s.push(path(`M${x + 6} ${y - 62}q30 2 34 28q-10 18 -34 26z`, { fill: '#5a90d0' }));
  for (const lx of [x - 26, x - 8, x + 12, x + 28]) s.push(inked(`M${lx - 7} ${y}v-18h14v18z`, '#7ab0e8', 1.8) + path(`M${lx - 5} ${y - 2}h10`, { stroke: '#f4f0e4', sw: 2 }));
  s.push(inked(`M${x - 24} ${y - 50}h40l4 22h-48z`, RED, 1.6));
  s.push(path(`M${x - 22} ${y - 30}h40`, { stroke: GOLD, sw: 3 }));
  // Head, big ear, trunk curling up.
  s.push(circle(x - 40, y - 52, 22, { fill: '#7ab0e8', stroke: INK, sw: 2.2 }));
  s.push(path(`M${x - 34} ${y - 70}q22 -6 22 18q-6 14 -22 8z`, { fill: '#9cc8f4', stroke: INK, sw: 1.8 }));
  s.push(path(`M${x - 30} ${y - 66}q14 -2 14 12`, { fill: 'none', stroke: '#f4a6b8', sw: 4 }));
  s.push(path(`M${x - 54} ${y - 44}q-18 4 -16 -16q2 -10 10 -8`, { stroke: INK, sw: 9 }));
  s.push(path(`M${x - 54} ${y - 44}q-18 4 -16 -16q2 -10 10 -8`, { stroke: '#7ab0e8', sw: 6 }));
  s.push(circle(x - 46, y - 58, 3.4, { fill: INK }) + circle(x - 47, y - 59.5, 1.1, { fill: '#ffffff' }));
  s.push(path(`M${x - 50} ${y - 46}q4 4 8 0`, { stroke: INK, sw: 1.4 }));
  s.push(circle(x - 33, y - 47, 3, { fill: '#ff8ab8', opacity: 0.7 }));
  s.push(inked(`M${x - 52} ${y - 72}l2 -12l6 6l4 -8l4 8l6 -6l2 12z`, '#ffd84a', 1.4));
  s.push(path(`M${x + 38} ${y - 40}q8 2 6 10`, { stroke: INK, sw: 2 }));
  return s.join('');
}

/** The newsagent behind the bus stop: red brick, a blue shopfront. */
function newsagent(): string {
  const s: string[] = [];
  const x0 = MK.gap.x1;
  const x1 = W + 4;
  const top = 50;
  s.push(rect(x0, top, x1 - x0, MK.pave - top, { fill: 'url(#mkRedBrick)' }));
  s.push(brickNoise(x0, top, x1, MK.pave, 55, RED_BRICK_SH, '#e08070'));
  s.push(path(poly([[x0, top], [x0 + 24, top], [x0 + 24, MK.pave], [x0, MK.pave]]), { fill: '#ffd8a0', opacity: 0.2 }));
  s.push(rect(x0, top, x1 - x0, MK.pave - top, { stroke: INK, sw: 2.6 }));
  s.push(inked(`M${x0 - 4} ${top + 8}h${x1 - x0 + 8}v-12h-${x1 - x0 + 8}z`, TRIM, 2.2));
  // Chimneys.
  for (const cx of [1420, 1540]) {
    s.push(rect(cx - 14, top - 30, 28, 30, { fill: 'url(#mkRedBrick)', stroke: INK, sw: 2 }));
    for (const px of [cx - 6, cx + 6]) s.push(inked(`M${px - 3} ${top - 30}l1 -10h4l1 10z`, '#d8743a', 1.2));
  }
  // Windows upstairs: a washing line between two of them.
  for (let k = 0; k < 3; k++) s.push(sash(1378 + k * 78, 76, 42, 56, { curtain: k === 2 ? '#fff0a0' : undefined, box: k === 0, seed: 9 }));
  s.push(path('M1420 120q20 10 36 0', { stroke: '#e8e2d8', sw: 1 }));
  s.push(inked('M1428 122h8v12h-8z', '#5ab4ff', 0.9) + inked('M1440 124h9v10h-9z', '#ffd84a', 0.9));
  // Shop fascia and striped awning.
  s.push(inked(`M${x0} 160h${x1 - x0}v26h-${x1 - x0}z`, BLUE, 2.2));
  s.push(text(1478, 179, 'NEWS  &  SWEETS', { size: 14, fill: '#ffffff', spacing: 1.2 }));
  const aw = (x1 - x0) / 12;
  for (let k = 0; k < 12; k++) {
    const a = x0 + k * aw;
    s.push(path(poly([[a, 186], [a + aw, 186], [a + aw + 3, 210], [a + 3, 210]]), { fill: k % 2 ? '#ffffff' : BLUE, stroke: INK, sw: 1.2 }));
  }
  // The window (behind the shelter): sweet jars, comics and magazines, the
  // newspapers in their rack.
  const wx0 = x0 + 10;
  const wx1 = x1 - 10;
  s.push(rect(wx0, 212, wx1 - wx0, MK.pave - 212, { fill: '#4a5a7a' }));
  s.push(glow('mkNewsLamp', 1470, 224, 170, '#fff0c0', 0.3, 50));
  const jarCols = ['#ff5a8a', '#ffd84a', '#5ad87a', '#ff9a3a', '#b88aff'];
  for (let k = 0; k < 9; k++) {
    const jx = 1372 + k * 26;
    s.push(inked(`M${jx} 248v-18h14v18z`, '#e8f4ff', 1.2));
    for (let b = 0; b < 3; b++) s.push(circle(jx + 4 + (b % 2) * 6, 244 - b * 4, 2.6, { fill: jarCols[(k + b) % jarCols.length] }));
    s.push(rect(jx - 1, 227, 16, 4, { fill: '#c8323a', stroke: INK, sw: 0.8 }, 1));
  }
  s.push(path(`M${wx0} 252h${wx1 - wx0}`, { stroke: '#c89458', sw: 3 }));
  // Comics and magazines, leaning on a second shelf.
  const r = rng(73);
  const mags = ['#ff6a5a', '#5ab4ff', '#ffd84a', '#7ad87a', '#ff8ac8', '#f4f0e4'];
  for (let k = 0, x = wx0 + 6; x < wx1 - 24; k++) {
    const w = 18 + Math.round(r() * 6);
    const tilt = (r() - 0.5) * 6;
    s.push(group([
      inked(`M0 0v-26h${w}v26z`, mags[k % mags.length], 1.2),
      rect(3, -23, w - 6, 5, { fill: '#ffffff', opacity: 0.7 }),
      circle(w / 2, -10, 4, { fill: mags[(k + 2) % mags.length], stroke: INK, sw: 0.8 }),
    ], `translate(${x} 288) rotate(${n1(tilt)})`));
    x += w + 3;
  }
  s.push(path(`M${wx0} 289h${wx1 - wx0}`, { stroke: '#c89458', sw: 3 }));
  // The newspaper rack at the bottom.
  for (let k = 0; k < 6; k++) {
    const nx = wx0 + 8 + k * 38;
    s.push(inked(`M${nx} 334v-34h30v34z`, '#f4f0e4', 1.2));
    s.push(rect(nx + 3, 303, 24, 5, { fill: k % 2 ? '#2a2a3a' : '#c8323a' }));
    for (let l = 0; l < 4; l++) s.push(line([nx + 4, 313 + l * 5], [nx + 26, 313 + l * 5], '#9a9aa8', 1));
  }
  s.push(rect(wx0, 212, wx1 - wx0, MK.pave - 212, { fill: GLASS_DK, opacity: 0.22, stroke: INK, sw: 1.8 }));
  s.push(path(`M${wx0} 212l50 0l-50 60z`, { fill: '#ffffff', opacity: 0.12 }));
  return s.join('');
}

/** The bus stop: the pole with its sign, the shelter with the route board. */
function busStop(): string {
  const s: string[] = [];
  const px = MK.stop.pole;
  const b = MK.pave;
  s.push(shadow(px + 10, b + 3, 14, 4, 0.25));
  s.push(inked(`M${px - 3} ${b}V196h6V${b}z`, '#e8e8ec', 2));
  s.push(path(`M${px - 1} 200V${b - 2}`, { stroke: '#ffffff', sw: 1.4 }));
  s.push(inked(`M${px - 22} 196h44v-32h-44z`, RED, 2.4));
  s.push(rect(px - 18, 168, 36, 24, { fill: '#ffffff', stroke: INK, sw: 1.4 }, 3));
  s.push(text(px, 179, 'BUS', { size: 10, fill: RED }));
  s.push(text(px, 189, 'STOP', { size: 8, fill: RED }));
  // The shelter: red frame, glass, a bench.
  const sh = MK.stop.shelter;
  s.push(shadow(sh.x + sh.w / 2 + 12, b + 4, sh.w / 2 + 8, 6, 0.2));
  s.push(rect(sh.x, 252, sh.w, b - 252, { fill: '#cfe6f4', opacity: 0.45 }));
  s.push(path(poly([[sh.x + 6, 256], [sh.x + 40, 256], [sh.x + 6, 300]]), { fill: '#ffffff', opacity: 0.5 }));
  s.push(inked(`M${sh.x + 18} ${b - 18}h${sh.w - 36}v6h-${sh.w - 36}z`, '#8a5a3a', 1.6));
  s.push(path(`M${sh.x + 26} ${b - 12}v12M${sh.x + sh.w - 26} ${b - 12}v12`, { stroke: INK, sw: 2.4 }));
  for (const fx of [sh.x, sh.x + sh.w / 2, sh.x + sh.w]) s.push(inked(`M${fx - 3} ${b}V250h6V${b}z`, RED, 1.6));
  // The route board on the roof: 13 -> ZOO, 30 -> HILLTOP SCHOOL.
  s.push(inked(`M${sh.x - 6} 252h${sh.w + 12}v-52h-${sh.w + 12}z`, RED, 2.4));
  s.push(rect(sh.x, 204, sh.w, 44, { fill: '#fffbf0', stroke: INK, sw: 1.4 }, 2));
  const row = (y: number, num: string, dest: string, size: number) =>
    rect(sh.x + 6, y - 15, 30, 19, { fill: RED, stroke: INK, sw: 1.2 }, 3) +
    text(sh.x + 21, y, num, { size: 15, fill: '#ffffff' }) +
    path(`M${sh.x + 41} ${y - 6}h12M${sh.x + 49} ${y - 10}l4 4l-4 4`, { stroke: INK, sw: 2 }) +
    text(sh.x + 58, y - 1, dest, { size, fill: INK, anchor: 'start' });
  s.push(row(225, '13', 'ZOO', 12));
  s.push(row(245, '30', 'HILLTOP SCHOOL', 8.4));
  s.push(path(`M${sh.x + 2} 228h${sh.w - 4}`, { stroke: '#e8c8b8', sw: 1 }));
  return s.join('');
}

/** The pavement: cobbles in rows, getting bigger towards us, warm in the sun. */
function pavement(): string {
  const s: string[] = [];
  s.push(rect(-4, MK.pave, W + 8, MK.h - MK.pave + 4, { fill: 'url(#mkPave)' }));
  s.push(path(`M-4 ${MK.pave}H${W + 4}`, { stroke: INK, sw: 2.4 }));
  s.push(rect(-4, MK.pave, W + 8, 6, { fill: '#8a7a6a', opacity: 0.45 }));
  const r = rng(91);
  for (let row = 0, y = MK.pave + 8; y < MK.h + 6; row++) {
    const h = 7 + row * 0.9;
    const w = 15 + row * 1.6;
    for (let x = -w + (row % 2) * (w / 2); x < W + w; x += w) {
      const j = (r() - 0.5) * 1.6;
      s.push(path(`M${n1(x + 1.5)} ${n1(y + h - 1)}q${n1(-1)} ${n1(-h * 0.8)} ${n1(w / 2 - 1)} ${n1(-h + 1.5 + j)}q${n1(w / 2)} ${n1(0.4)} ${n1(w / 2 - 2)} ${n1(h - 1.5)}`, { stroke: '#8a7a68', sw: 1.1, opacity: 0.55 }));
      if (r() < 0.12) s.push(ellipse(x + w / 2, y + h / 2, w * 0.36, h * 0.3, { fill: r() < 0.5 ? '#a89880' : '#d8ccb6', opacity: 0.6 }));
    }
    y += h;
  }
  // Sunlight on the stones, and a puddle-free, happy Monday.
  s.push(glow('mkPaveSun', 400, 420, 520, '#fff2c0', 0.35, 70));
  s.push(glow('mkPaveSun2', 1200, 410, 420, '#fff2c0', 0.25, 60));
  return s.join('');
}

/** The canal side of the pavement: the near wall and black railings. */
function canalRailing(): string {
  const s: string[] = [];
  const { x0, x1 } = MK.gap;
  s.push(rect(x0, MK.water.near, x1 - x0, MK.pave - MK.water.near, { fill: '#b8ac98', stroke: INK, sw: 2 }));
  s.push(rect(x0, MK.water.near, x1 - x0, 4, { fill: '#e8dcc8' }));
  s.push(path(`M${x0} ${MK.pave - 30}H${x1}`, { stroke: INK, sw: 3.4 }));
  s.push(path(`M${x0} ${MK.pave - 6}H${x1}`, { stroke: INK, sw: 2.4 }));
  for (let x = x0 + 4; x < x1; x += 9) {
    s.push(path(`M${x} ${MK.pave}V${MK.pave - 36}`, { stroke: INK, sw: 2 }));
    s.push(path(`M${x - 2} ${MK.pave - 35}l2 -6l2 6z`, { fill: INK }));
  }
  // A lifebuoy on a post.
  s.push(path(`M${x1 - 30} ${MK.pave}V${MK.pave - 64}`, { stroke: INK, sw: 4 }) + path(`M${x1 - 30} ${MK.pave}V${MK.pave - 64}`, { stroke: '#8a6a4a', sw: 2 }));
  s.push(circle(x1 - 30, MK.pave - 52, 12, { stroke: INK, sw: 9 }) + circle(x1 - 30, MK.pave - 52, 12, { stroke: '#ff6a2a', sw: 6 }));
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    s.push(line([x1 - 30 + Math.cos(a) * 9, MK.pave - 52 + Math.sin(a) * 9], [x1 - 30 + Math.cos(a) * 15, MK.pave - 52 + Math.sin(a) * 15], '#ffffff', 3));
  }
  return s.join('');
}

/** The road at the bus stop: kerb, asphalt, BUS STOP painted on it; on the
 *  left it bends away, down out of the picture. */
function road(): string {
  const s: string[] = [];
  const k = MK.kerb;
  const edge = `M${W + 6} ${k}H1192C1150 ${k} 1132 ${k + 22} 1118 ${MK.h + 6}H${W + 6}Z`;
  s.push(path(edge, { fill: 'url(#mkRoad)' }));
  s.push(path(`M${W + 6} ${k}H1192C1150 ${k} 1132 ${k + 22} 1118 ${MK.h + 6}`, { stroke: '#e8e0d0', sw: 8 }));
  s.push(path(`M${W + 6} ${k + 4}H1192C1152 ${k + 4} 1136 ${k + 26} 1124 ${MK.h + 6}`, { stroke: '#8a8478', sw: 2 }));
  s.push(path(`M${W + 6} ${k - 4}H1192C1148 ${k - 4} 1128 ${k + 18} 1112 ${MK.h + 6}`, { stroke: INK, sw: 2 }));
  // Yellow markings: a bus stop box and the words.
  s.push(path(`M1376 ${k + 14}H${W + 6}M1376 ${k + 14}V${MK.h + 6}`, { stroke: '#f2c230', sw: 3, opacity: 0.9 }));
  s.push(text(1500, 444, 'BUS  STOP', { size: 20, fill: '#f2c230', spacing: 3 }));
  // Tyre marks and a drain.
  s.push(rect(1290, k + 10, 22, 8, { fill: '#3a3a44', stroke: INK, sw: 1.2 }, 1));
  for (let x = 1293; x < 1310; x += 4) s.push(line([x, k + 11], [x, k + 17], '#6a6a74', 1));
  return s.join('');
}

export function streetLayer(): string {
  return [
    defs(
      grainDefs(29),
      bricks('mkPinkBrick', BRICK_PINK, '#f8c0b8', BRICK_PINK_SH),
      bricks('mkStockBrick', STOCK, '#f0dcb4', STOCK_SH),
      bricks('mkRedBrick', RED_BRICK, '#e8a090', RED_BRICK_SH),
      linear('mkPave', 0, MK.pave, 0, MK.h, [[0, '#b8a890'], [0.3, COBBLE], [1, '#d6c8b0']]),
      linear('mkRoad', 0, MK.kerb, 0, MK.h, [[0, '#55525e'], [1, '#6a6672']]),
      `<clipPath id="mkSolid"><path clip-rule="evenodd" d="M0 0H${W}V${MK.h}H0Z M${MK.gap.x0} 0V${MK.water.near}H${MK.gap.x1}V0Z"/></clipPath>`
    ),
    house21(),
    bakery(),
    toyShop(),
    newsagent(),
    pavement(),
    canalRailing(),
    road(),
    streetClock(),
    phoneBox(),
    stallBack(),
    chalkSign(),
    flowers(),
    busStop(),
    // Gaps between the houses: a shadow where one meets the next.
    rect(262, 64, 6, MK.pave - 64, { fill: '#3a1c30', opacity: 0.25 }),
    rect(770, 26, 5, MK.pave - 26, { fill: '#3a1c30', opacity: 0.22 }),
    group([vignette('mkVig', W, MK.h, 0.28, '#1e1a3a'), grainOverlay(W, MK.h, 0.3, 0.2)], undefined, 'clip-path="url(#mkSolid)"'),
  ].join('');
}

// ---- small layers ----------------------------------------------------------------------

/** The counter's front (an occluder in front of Mr Bellows): planks, a
 *  fringe of green grass mat, the little bags shelf with "20" and "100". */
export const COUNTER = { x: 290, y: 236, w: 470, h: 116 };
export function counterArt(withBags = true): string {
  const s: string[] = [];
  const st = MK.stall;
  const top = st.counter;
  s.push(inked(`M${st.x0} ${st.front}V${top}h${st.x1 - st.x0}V${st.front}z`, '#b8844a', 2.4));
  for (let y = top + 12; y < st.front; y += 12) s.push(line([st.x0 + 2, y], [st.x1 - 2, y], '#8a5a2a', 1.4));
  s.push(path(poly([[st.x1 - 40, top], [st.x1, top], [st.x1, st.front], [st.x1 - 40, st.front]]), { fill: '#5a3018', opacity: 0.22 }));
  // The green grass-mat fringe over the edge.
  let d = `M${st.x0 - 4} ${top - 2}H${st.x1 + 4}V${top + 8}`;
  for (let x = st.x1 + 4; x > st.x0 - 4; x -= 8) d += `L${x - 4} ${top + 16}L${x - 8} ${top + 8}`;
  s.push(path(d + 'Z', { fill: '#4aa84a', stroke: INK, sw: 1.6 }));
  s.push(path(`M${st.x0 - 4} ${top + 2}H${st.x1 + 4}`, { stroke: '#7ad87a', sw: 2 }));
  // Front posts and wheels.
  for (const px of [st.x0 + 8, st.x1 - 8]) s.push(inked(`M${px - 5} ${st.front + 2}V${top - 2}h10V${st.front + 2}z`, '#a8743c', 2));
  for (const wx of [st.x0 + 30, st.x1 - 30]) s.push(circle(wx, st.front - 4, 7, { fill: '#3a3a44', stroke: INK, sw: 1.6 }) + circle(wx, st.front - 4, 2.4, { fill: '#a8a8b0' }));
  s.push(text((st.x0 + st.x1) / 2 - 40, top + 38, 'BELLOWS  ·  FRUIT & NUTS', { size: 11, fill: '#fff4dc', stroke: '#5a3018', sw: 2.4, spacing: 1 }));
  // The little bags shelf.
  s.push(inked(`M572 ${top - 2}v-6h152v6z`, '#c89458', 1.6));
  if (withBags) {
    s.push(bag(MK.bags.b20.x, top - 8, MK.bags.b20.w, MK.bags.b20.h, '20', 0));
    s.push(bag(MK.bags.b100.x, top - 8, MK.bags.b100.w, MK.bags.b100.h, '100', 0));
  }
  s.push(shadow(520, st.front + 4, 240, 6, 0.24));
  return s.join('');
}

/** A brown paper bag of peanuts (bottom centre at x, y), number on the front;
 *  `wiggle` (-1..1) tilts and squashes it. */
export function bag(x: number, y: number, w: number, h: number, num: string, wiggle: number): string {
  const s: string[] = [];
  const tilt = wiggle * 7;
  const sq = 1 - Math.abs(wiggle) * 0.06;
  const hh = h * sq;
  const inner: string[] = [];
  inner.push(inked(`M${-w / 2} 0L${-w / 2 + 2} ${-hh + 8}L${-w / 2 + 6} ${-hh}L${w / 2 - 6} ${-hh}L${w / 2 - 2} ${-hh + 8}L${w / 2} 0Z`, '#d9a868', 2));
  inner.push(path(`M${w / 2 - 12} ${-hh}L${w / 2 - 2} ${-hh + 8}L${w / 2} 0H${w / 2 - 10}Z`, { fill: '#a87838', opacity: 0.5 }));
  // Rolled-open top with peanuts peeking out.
  inner.push(ellipse(0, -hh, w / 2 - 6, 4, { fill: '#5a3a1a', stroke: INK, sw: 1.4 }));
  for (let k = 0; k < 3; k++) inner.push(ellipse(-w / 4 + k * (w / 4), -hh - 1, 4.4, 3, { fill: '#e8c088', stroke: INK, sw: 0.9 }));
  inner.push(path(`M${-w / 2 + 3} ${-hh + 10}H${w / 2 - 3}`, { stroke: '#a87838', sw: 1.2 }));
  inner.push(text(0, -hh / 2 + (num.length > 2 ? 7 : 9), num, { size: num.length > 2 ? 18 : 22, fill: INK }));
  inner.push(path(`M${-w / 2 + 4} ${-hh + 14}V-4`, { stroke: '#f0d098', sw: 2, opacity: 0.7 }));
  s.push(group(inner, `translate(${x} ${y}) rotate(${n1(tilt)}) scale(${n1(1 + Math.abs(wiggle) * 0.04)} 1)`));
  return s.join('');
}

/** The "50" bag alone (in its own layer: it wiggles, and it goes). */
export const BAG50 = { x: 610, y: 216, w: 70, h: 80 };
export function bag50Art(wiggle: number): string {
  const top = MK.stall.counter - 8;
  return bag(MK.bags.b50.x, top, MK.bags.b50.w, MK.bags.b50.h, '50', wiggle);
}
export const BAG50_FRAMES: SvgImageAsset[] = [0, 0.8, 0, -0.8].map((wg, f) => ({
  key: `market-bag50-${f}`,
  width: BAG50.w,
  height: BAG50.h,
  svg: cut(BAG50.x, BAG50.y, bag50Art(wg) + (f % 2 ? path(`M${MK.bags.b50.x + (f === 1 ? 24 : -24)} 240l${f === 1 ? 6 : -6} -4M${MK.bags.b50.x + (f === 1 ? 25 : -25)} 250l${f === 1 ? 7 : -7} 0`, { stroke: INK, sw: 1.6 }) : '')),
}));

// ---- the silver man -----------------------------------------------------------------

const SILVER = '#c9ced6';
const SILVER_SH = '#8e96a4';
const SILVER_HI = '#f4f6fa';

/** Steve's size in the drawing: a grown-up about 1.25 times as tall as Kit
 *  at the back of the pavement (where the room scales her to 0.9). */
const STEVE_K = 0.8;

/** Steve's wooden box (a layer of its own: it stays put when he falls off). */
export const STATUE_BOX = { x: 896, y: 294, w: 90, h: 56 };
export function statueBox(): string {
  const x = MK.statue.x;
  const b = MK.statue.box;
  return (
    shadow(x + 10, MK.pave + 2, 36, 5, 0.3) +
    inked(`M${x - 27} ${MK.pave}V${b}h54V${MK.pave}z`, '#c48a4a', 2.2) +
    path(`M${x - 27} ${b + 12}h54M${x - 27} ${b + 26}h54`, { stroke: '#8a5a2a', sw: 1.4 }) +
    path(`M${x + 12} ${b}V${MK.pave}H${x + 27}V${b}z`, { fill: '#5a3018', opacity: 0.25 })
  );
}

/** Steve standing very straight on his box, top hat, cane, coins hat. */
export const STATUE = { x: 880, y: 150, w: 100, h: 196 };
export function statueStanding(): string {
  const s: string[] = [];
  const x = MK.statue.x;
  const b = MK.statue.box;
  s.push(coinsHat(x - 44, MK.pave + 6));
  s.push(scaledAt(x, b, STEVE_K, silverMan(x, b, false)));
  return s.join('');
}

/** The silver man's figure, feet at (x, y). Sitting: legs out on the pavement.
 *  `shop` (standing, chapter 2): the shopkeeper at Mr Bellows' stall, his
 *  left fist on his hip, his right hand on an apple, his chin up. */
function silverMan(x: number, y: number, sitting: boolean, shop = false): string {
  const s: string[] = [];
  const st = { fill: SILVER, stroke: INK, sw: 2 } as const;
  if (!sitting) {
    // Legs and shoes.
    s.push(inked(`M${x - 13} ${y - 2}V${y - 54}h11V${y - 2}z`, SILVER, 2));
    s.push(inked(`M${x + 2} ${y - 2}V${y - 54}h11V${y - 2}z`, SILVER_SH, 2));
    s.push(inked(`M${x - 17} ${y}v-6h15v6z`, SILVER_SH, 1.6) + inked(`M${x + 2} ${y}v-6h15v6z`, SILVER_SH, 1.6));
    // Long coat.
    s.push(inked(`M${x - 20} ${y - 46}L${x - 16} ${y - 104}H${x + 16}L${x + 20} ${y - 46}Z`, SILVER, 2.2));
    s.push(path(`M${x + 4} ${y - 104}H${x + 16}L${x + 20} ${y - 46}H${x + 6}Z`, { fill: SILVER_SH, opacity: 0.6 }));
    s.push(path(`M${x} ${y - 104}V${y - 50}`, { stroke: INK, sw: 1.2 }));
    for (const by of [y - 92, y - 78, y - 64]) s.push(circle(x - 4, by, 1.6, { fill: SILVER_HI, stroke: INK, sw: 0.8 }));
    s.push(path(`M${x - 12} ${y - 100}l${-2} 40`, { stroke: SILVER_HI, sw: 2, opacity: 0.8 }));
    if (shop) {
      // Arms: the left fist on his hip, the right hand on an apple in front of him.
      s.push(inked(`M${x - 13} ${y - 102}L${x - 33} ${y - 80}L${x - 21} ${y - 58}l8 -2L${x - 23} ${y - 80}L${x - 8} ${y - 94}z`, SILVER, 1.8));
      s.push(circle(x - 18, y - 61, 4.6, st));
      s.push(path(`M${x - 29} ${y - 82}l8 -8`, { stroke: SILVER_HI, sw: 2, opacity: 0.8 }));
      s.push(inked(`M${x + 11} ${y - 102}q14 4 16 20l-9 5q-2 -10 -9 -15z`, SILVER, 1.8));
      s.push(ellipse(x + 20, y - 84, 8, 6, { fill: SILVER_SH, stroke: INK, sw: 1.6 }));
      s.push(circle(x + 19, y - 77, 8.4, { fill: RED, stroke: INK, sw: 1.6 }) + circle(x + 16, y - 80, 2.6, { fill: '#ff9a8a', opacity: 0.9 }) + path(`M${x + 25} ${y - 84}q4 -2 5 -6q-4 0 -5 6z`, { fill: '#5aa83a', stroke: INK, sw: 1 }));
      s.push(inked(`M${x + 13} ${y - 86}q6 -6 12 0q1 4 -2 5h-8q-3 -1 -2 -5z`, SILVER, 1.6));
      s.push(path(`M${x + 16} ${y - 85}v3M${x + 19} ${y - 86}v3M${x + 22} ${y - 85}v3`, { stroke: INK, sw: 0.9 }));
    } else {
      // Arms: right hand on the cane, left one on his chest.
      s.push(inked(`M${x + 14} ${y - 100}q14 18 12 40h-7q0 -18 -10 -30z`, SILVER, 1.8));
      s.push(path(`M${x + 24} ${y - 58}V${y - 2}`, { stroke: INK, sw: 4.4 }) + path(`M${x + 24} ${y - 58}V${y - 2}`, { stroke: SILVER_HI, sw: 2.2 }));
      s.push(circle(x + 23, y - 60, 4.4, st));
      s.push(inked(`M${x - 14} ${y - 100}q-10 16 4 26l6 -6q-8 -6 -2 -14z`, SILVER, 1.8));
    }
    // Head, top hat (the shopkeeper lifts his chin: the whole head tilts back).
    const head: string[] = [];
    s.push(inked(`M${x - 5} ${y - 104}v-8h10v8z`, SILVER_SH, 1.4));
    head.push(ellipse(x, y - 122, 12, 14, st));
    head.push(path(`M${x + 4} ${y - 134}q8 8 4 22`, { stroke: SILVER_SH, sw: 4, opacity: 0.6 }));
    if (shop) {
      // Eyes shut, very pleased with himself.
      head.push(path(`M${x - 8} ${y - 123}q3 -3.4 6 0M${x + 1} ${y - 123}q3 -3.4 6 0`, { stroke: INK, sw: 1.5 }));
      head.push(path(`M${x - 8} ${y - 130}l6 -1M${x + 2} ${y - 131}l6 1`, { stroke: INK, sw: 1.2 }));
      head.push(path(`M${x - 5} ${y - 116}q5 4 10 -1`, { stroke: INK, sw: 1.4 }));
    } else {
      head.push(circle(x - 5, y - 124, 1.5, { fill: INK }) + circle(x + 4, y - 124, 1.5, { fill: INK }));
      head.push(path(`M${x - 8} ${y - 129}h6M${x + 2} ${y - 129}h6`, { stroke: INK, sw: 1.2 }));
      head.push(path(`M${x - 4} ${y - 115}h8`, { stroke: INK, sw: 1.4 }));
    }
    head.push(path(`M${x + 1} ${y - 125}q4 5 -1 7`, { stroke: INK, sw: 1.3 }));
    s.push(path(`M${x - 6} ${y - 104}l6 14l6 -14`, { stroke: INK, sw: 1.3 }));
    s.push(inked(`M${x} ${y - 103}l-7 -4v8zM${x} ${y - 103}l7 -4v8z`, SILVER_SH, 1.2));
    head.push(path(`M${x - 8} ${y - 126}q-2 6 1 10`, { stroke: SILVER_HI, sw: 2 }));
    head.push(inked(`M${x - 20} ${y - 134}h40v-5h-40z`, SILVER_SH, 1.8));
    head.push(inked(`M${x - 13} ${y - 138}V${y - 164}h26V${y - 138}z`, SILVER, 2));
    head.push(rect(x - 13, y - 145, 26, 5, { fill: SILVER_SH }));
    head.push(path(`M${x - 9} ${y - 160}v18`, { stroke: SILVER_HI, sw: 2.4 }));
    s.push(shop ? group(head, `rotate(-9 ${x} ${y - 108})`) : head.join(''));
    // Sparkles on the silver.
    for (const [sx, sy] of [[x - 22, y - 150], [x + 26, y - 110], [x - 26, y - 70]] as Pt[]) s.push(path(`M${sx} ${sy - 5}v10M${sx - 5} ${sy}h10`, { stroke: '#ffffff', sw: 1.6 }));
  } else {
    // Sitting on the pavement against his box, legs out, arms folded.
    s.push(shadow(x + 22, y + 1, 50, 5, 0.3));
    // Legs: one flat, one knee up; big silver shoes.
    s.push(inked(`M${x - 6} ${y - 1}L${x + 42} ${y - 3}L${x + 42} ${y - 13}L${x - 4} ${y - 15}Z`, SILVER_SH, 1.8));
    s.push(inked(`M${x - 2} ${y - 6}L${x + 22} ${y - 30}L${x + 32} ${y - 22}L${x + 40} ${y - 6}L${x + 30} ${y - 4}L${x + 22} ${y - 16}L${x + 4} ${y - 2}Z`, SILVER, 1.8));
    s.push(path(`M${x + 20} ${y - 27}l8 8`, { stroke: SILVER_HI, sw: 2 }));
    s.push(inked(`M${x + 40} ${y - 1}q12 1 12 -6q-2 -6 -12 -6z`, SILVER_SH, 1.4));
    s.push(inked(`M${x + 38} ${y - 4}q12 1 12 -6q-2 -6 -12 -6z`, SILVER, 1.4));
    // The coat, leaning back against the box.
    s.push(inked(`M${x - 18} ${y - 4}L${x - 14} ${y - 62}H${x + 12}L${x + 18} ${y - 4}Z`, SILVER, 2.2));
    s.push(path(`M${x + 2} ${y - 62}H${x + 12}L${x + 18} ${y - 4}H${x + 4}Z`, { fill: SILVER_SH, opacity: 0.6 }));
    s.push(path(`M${x - 6} ${y - 62}l6 12l6 -12`, { stroke: INK, sw: 1.3 }));
    s.push(inked(`M${x} ${y - 61}l-6 -3v6zM${x} ${y - 61}l6 -3v6z`, SILVER_SH, 1.1));
    // Arms folded on his chest.
    s.push(inked(`M${x - 18} ${y - 56}q-6 14 2 20h30q6 -6 2 -20q-4 10 -16 10q-12 0 -18 -10z`, SILVER, 1.6));
    s.push(path(`M${x - 10} ${y - 40}h20`, { stroke: INK, sw: 1.2 }));
    s.push(circle(x - 12, y - 40, 3.4, st) + circle(x + 12, y - 42, 3.4, st));
    // Head (no hat now: hair painted silver too), a fed-up little smile.
    s.push(inked(`M${x - 5} ${y - 62}v-6h10v6z`, SILVER_SH, 1.4));
    s.push(ellipse(x, y - 80, 12, 14, st));
    s.push(path(`M${x - 11} ${y - 86}q2 -10 11 -9q9 -1 11 9q-4 -5 -11 -5q-7 0 -11 5z`, { fill: SILVER_SH, stroke: INK, sw: 1.2 }));
    s.push(circle(x - 5, y - 82, 1.5, { fill: INK }) + circle(x + 4, y - 82, 1.5, { fill: INK }));
    s.push(path(`M${x - 8} ${y - 87}l6 2M${x + 8} ${y - 87}l-6 2`, { stroke: INK, sw: 1.2 }));
    s.push(path(`M${x + 1} ${y - 83}q4 5 -1 7`, { stroke: INK, sw: 1.2 }));
    s.push(path(`M${x - 5} ${y - 72}q5 3 10 -1`, { stroke: INK, sw: 1.4 }));
    s.push(path(`M${x - 8} ${y - 84}q-2 6 1 10`, { stroke: SILVER_HI, sw: 2 }));
    // His top hat and cane beside his shoes.
    s.push(inked(`M${x + 58} ${y - 1}h30v-4h-30z`, SILVER_SH, 1.4) + inked(`M${x + 62} ${y - 5}v-22h22v22z`, SILVER, 1.8));
    s.push(rect(x + 62, y - 12, 22, 4, { fill: SILVER_SH }));
    s.push(path(`M${x + 54} ${y - 2}L${x + 96} ${y - 30}`, { stroke: INK, sw: 4.4 }) + path(`M${x + 54} ${y - 2}L${x + 96} ${y - 30}`, { stroke: SILVER_HI, sw: 2.2 }));
  }
  return s.join('');
}

/** Where Steve sits after M2: his feet, in front of the box. */
export const SIT_FEET = { x: MK.statue.x - 4, y: MK.pave + 16 };
export const STATUE_SIT = { x: 836, y: 240, w: 200, h: 120 };
export function statueSitting(): string {
  const x = MK.statue.x;
  const { x: fx, y: fy } = SIT_FEET;
  const s: string[] = [];
  // His coin hat on the empty box behind him.
  s.push(coinsHat(x + 14, MK.statue.box));
  s.push(scaledAt(fx, fy, STEVE_K, silverMan(fx, fy, true)));
  // The cardboard sign, leaning on the box at his side (full size: it must be read).
  s.push(group([
    inked('M-34 -36h68v36h-68z', '#c8a068', 1.8),
    path('M-30 -4l14 -2M18 -32l12 2', { stroke: '#a88048', sw: 1 }),
    text(0, -22, 'BACK IN', { size: 9.5, fill: INK, family: HAND, weight: 700 }),
    text(0, -9, 'FIVE MINUTES', { size: 8.4, fill: INK, family: HAND, weight: 700 }),
  ], `translate(${fx - 48} ${fy - 2}) rotate(-7)`));
  return s.join('');
}

/** His eyelids, for a blink (a tiny layer of its own over his eyes, which sit
 *  at (-5, -e) and (+4, -e) from his feet in the unscaled figure). */
const blinkBox = (fx: number, fy: number, e: number) => ({
  x: n1(fx - 10.5 * STEVE_K),
  y: n1(fy - (e + 4) * STEVE_K),
  w: Math.ceil(20 * STEVE_K),
  h: Math.ceil(8 * STEVE_K),
});
export const BLINK = blinkBox(MK.statue.x, MK.statue.box, 124);
export const BLINK_SIT = blinkBox(SIT_FEET.x, SIT_FEET.y, 82);
export function blinkArt(): string {
  return group(path('M2 4h7M11 4h7', { stroke: INK, sw: 2 }) + path('M1.4 2.4q3.6 -2 7.2 0v2.4h-7.2zM11.4 2.4q3.6 -2 7.2 0v2.4h-7.2z', { fill: SILVER_SH }), `scale(${STEVE_K})`);
}

/** The coins hat at his feet (in front of the box, on the pavement). */
function coinsHat(x: number, y: number): string {
  return (
    shadow(x + 4, y + 1, 14, 3, 0.25) +
    inked(`M${x - 14} ${y}q14 6 28 0l-4 -4h-20z`, '#3a3a44', 1.6) +
    inked(`M${x - 9} ${y - 4}q0 -10 9 -10q9 0 9 10z`, '#4a4a56', 1.6) +
    circle(x - 3, y - 6, 2.4, { fill: GOLD, stroke: INK, sw: 0.8 }) +
    circle(x + 3, y - 7, 2.4, { fill: '#d8dce4', stroke: INK, sw: 0.8 })
  );
}

// ---- the crowd -------------------------------------------------------------------------

type Person = {
  x: number;
  y: number;
  h: number;
  coat: string;
  legs: string;
  hair: string;
  hat?: 'cap' | 'bobble' | 'flower' | 'bowler';
  bag?: string;
  clap?: boolean;
  wide?: number;
  child?: boolean;
  /** Chapter 2: holds a phone, a camera or a tablet up high (its screen to
   *  us, showing a tiny grey elephant); `flash`: the camera flashes in frame 1. */
  phone?: 'phone' | 'camera' | 'tablet';
  flash?: boolean;
};

const SKIN = ['#f2c8a0', '#c88a5a', '#e8b088', '#8a5a3a'];

/** One grown-up seen from behind, feet at (x, y), `h` tall. Clapping hands up (frame 1) or down. */
function backView(p: Person, f: number, k: number): string {
  const s: string[] = [];
  const { x, y, h } = p;
  const w = (p.wide ?? 1) * h * 0.22;
  const head = h * 0.1;
  const shoulder = y - h * 0.8;
  const hip = y - h * 0.42;
  s.push(ellipse(x + 6, y, w * 0.9, 4, { fill: '#2a1c30', opacity: 0.2 }));
  // Legs, shoes.
  s.push(inked(`M${x - w * 0.42} ${y - 3}V${hip + 4}h${w * 0.38}V${y - 3}z`, p.legs, 1.8));
  s.push(inked(`M${x + w * 0.04} ${y - 3}V${hip + 4}h${w * 0.38}V${y - 3}z`, p.legs, 1.8));
  s.push(inked(`M${x - w * 0.48} ${y}v-5h${w * 0.48}v5z`, '#3a2a2a', 1.4) + inked(`M${x} ${y}v-5h${w * 0.48}v5z`, '#3a2a2a', 1.4));
  // Coat.
  s.push(inked(`M${x - w * 0.6} ${hip + 10}L${x - w * 0.5} ${shoulder}Q${x} ${shoulder - h * 0.04} ${x + w * 0.5} ${shoulder}L${x + w * 0.6} ${hip + 10}Z`, p.coat, 2));
  s.push(path(`M${x + w * 0.15} ${shoulder}Q${x + w * 0.5} ${shoulder} ${x + w * 0.5} ${shoulder}L${x + w * 0.6} ${hip + 10}H${x + w * 0.2}Z`, { fill: '#1e1424', opacity: 0.18 }));
  s.push(path(`M${x} ${hip + 10}V${hip - h * 0.1}`, { stroke: INK, sw: 1, opacity: 0.6 }));
  s.push(path(`M${x - w * 0.42} ${shoulder + 6}q-2 ${h * 0.2} 0 ${h * 0.3}`, { stroke: '#ffffff', sw: 1.6, opacity: 0.3 }));
  // Arms: down, or up clapping above the head.
  const skin = SKIN[k % SKIN.length];
  if (p.phone) {
    s.push(holdUp(p, f, w, shoulder, skin));
  } else if (p.clap && f === 1) {
    s.push(inked(`M${x - w * 0.46} ${shoulder + 4}L${x - w * 0.3} ${shoulder - h * 0.24}l7 2L${x - w * 0.24} ${shoulder + 8}z`, p.coat, 1.6));
    s.push(inked(`M${x + w * 0.46} ${shoulder + 4}L${x + w * 0.3} ${shoulder - h * 0.24}l-7 2L${x + w * 0.24} ${shoulder + 8}z`, p.coat, 1.6));
    s.push(ellipse(x - 3, shoulder - h * 0.27, 4, 6, { fill: skin, stroke: INK, sw: 1.2 }) + ellipse(x + 3, shoulder - h * 0.27, 4, 6, { fill: skin, stroke: INK, sw: 1.2 }));
    s.push(path(`M${x - 10} ${shoulder - h * 0.34}l-4 -4M${x + 10} ${shoulder - h * 0.34}l4 -4M${x} ${shoulder - h * 0.37}v-5`, { stroke: INK, sw: 1.4 }));
  } else {
    s.push(inked(`M${x - w * 0.5} ${shoulder + 2}L${x - w * 0.66} ${hip}l7 1L${x - w * 0.34} ${shoulder + 8}z`, p.coat, 1.6));
    s.push(inked(`M${x + w * 0.5} ${shoulder + 2}L${x + w * 0.66} ${hip}l-7 1L${x + w * 0.34} ${shoulder + 8}z`, p.coat, 1.6));
    s.push(circle(x - w * 0.62, hip + 2, 3.4, { fill: skin, stroke: INK, sw: 1 }) + circle(x + w * 0.62, hip + 2, 3.4, { fill: skin, stroke: INK, sw: 1 }));
    if (p.bag) {
      s.push(path(`M${x + w * 0.62} ${hip + 2}l-4 10M${x + w * 0.62} ${hip + 2}l6 10`, { stroke: INK, sw: 1.2 }));
      s.push(inked(`M${x + w * 0.62 - 10} ${hip + 32}l2 -20h18l2 20z`, p.bag, 1.6));
      s.push(path(`M${x + w * 0.62 - 6} ${hip + 12}q2 -6 6 -6`, { stroke: '#5aa83a', sw: 2 }));
    }
  }
  // Neck, head from behind (hair), ears.
  s.push(rect(x - 4, shoulder - 6, 8, 7, { fill: skin, stroke: INK, sw: 1 }));
  s.push(circle(x - head * 0.95, shoulder - head * 1.05, head * 0.28, { fill: skin, stroke: INK, sw: 1 }) + circle(x + head * 0.95, shoulder - head * 1.05, head * 0.28, { fill: skin, stroke: INK, sw: 1 }));
  s.push(ellipse(x, shoulder - head * 1.1, head, head * 1.12, { fill: p.hair, stroke: INK, sw: 1.8 }));
  s.push(path(`M${x - head * 0.5} ${shoulder - head * 1.8}q${head * 0.4} -${head * 0.3} ${head * 0.8} 0`, { stroke: '#ffffff', sw: 1.4, opacity: 0.35 }));
  const ht = shoulder - head * 1.9;
  if (p.hat === 'cap') s.push(inked(`M${x - head * 1.1} ${ht + 6}q${head * 1.1} -${head * 1.2} ${head * 2.2} 0z`, '#6a5a4a', 1.6));
  if (p.hat === 'bobble') s.push(inked(`M${x - head} ${ht + 7}q${head} -${head * 1.6} ${head * 2} 0z`, '#d8322a', 1.6) + circle(x, ht - head * 0.6, 4, { fill: '#f4f0e4', stroke: INK, sw: 1.2 }) + path(`M${x - head} ${ht + 5}h${head * 2}`, { stroke: '#f4f0e4', sw: 3 }));
  if (p.hat === 'bowler') s.push(inked(`M${x - head * 1.3} ${ht + 7}h${head * 2.6}v-3h-${head * 2.6}z`, '#2a2a30', 1.4) + inked(`M${x - head * 0.8} ${ht + 4}q${head * 0.8} -${head * 1.5} ${head * 1.6} 0z`, '#2a2a30', 1.6));
  if (p.hat === 'flower') {
    s.push(inked(`M${x - head * 1.7} ${ht + 8}q${head * 1.7} -8 ${head * 3.4} 0q-${head * 1.7} 5 -${head * 3.4} 0z`, '#f2c8d8', 1.6));
    s.push(inked(`M${x - head * 0.9} ${ht + 5}q${head * 0.9} -${head * 1.4} ${head * 1.8} 0z`, '#f2c8d8', 1.6));
    s.push(circle(x - 4, ht + 1, 3.4, { fill: '#ff5a8a', stroke: INK, sw: 0.8 }) + circle(x + 4, ht + 2, 3, { fill: '#ffd84a', stroke: INK, sw: 0.8 }) + circle(x + 9, ht + 4, 2.6, { fill: '#5ab4ff', stroke: INK, sw: 0.8 }));
  }
  return s.join('');
}

/** A dad with a toddler on his shoulders (the toddler claps, of course). */
function dadAndToddler(x: number, y: number, f: number): string {
  const s: string[] = [];
  const k = adultH(y) / 134;
  s.push(backView({ x, y, h: 134, coat: '#3a7a5a', legs: '#3a4a6a', hair: '#3a2a1a' }, 0, 1));
  const sy = y - 134 * 0.8 - 26;
  s.push(inked(`M${x - 10} ${sy + 18}q10 -26 20 0z`, '#ffd84a', 1.6));
  s.push(path(`M${x - 8} ${sy + 18}l-14 10M${x + 8} ${sy + 18}l14 10`, { stroke: INK, sw: 5 }) + path(`M${x - 8} ${sy + 18}l-14 10M${x + 8} ${sy + 18}l14 10`, { stroke: '#5ab4ff', sw: 3 }));
  s.push(circle(x, sy - 4, 9, { fill: '#f0b878', stroke: INK, sw: 1.6 }));
  s.push(path(`M${x - 6} ${sy - 10}q6 -6 12 0`, { stroke: '#c87a2a', sw: 3 }));
  const hy = f ? sy - 24 : sy - 14;
  s.push(path(`M${x - 8} ${sy + 4}L${x - (f ? 3 : 14)} ${hy}M${x + 8} ${sy + 4}L${x + (f ? 3 : 14)} ${hy}`, { stroke: INK, sw: 4.6 }) + path(`M${x - 8} ${sy + 4}L${x - (f ? 3 : 14)} ${hy}M${x + 8} ${sy + 4}L${x + (f ? 3 : 14)} ${hy}`, { stroke: '#ffd84a', sw: 2.6 }));
  if (f) s.push(path(`M${x - 8} ${hy - 6}l-3 -4M${x + 8} ${hy - 6}l3 -4M${x} ${hy - 8}v-5`, { stroke: INK, sw: 1.4 }));
  return scaledAt(x, y, k, s.join(''));
}

/** How the room scales a figure standing at y (the scaling band: 0.9 at the
 *  back of the pavement, 1.1 at the front). */
const persp = (y: number): number => 0.9 + 0.2 * Math.min(1, Math.max(0, (y - 350) / 95));
/** A grown-up's height at y: about 1.25 times Kit's (her figure is ~94 px at
 *  scale 1), times their own size. */
const adultH = (y: number, size = 1): number => Math.round(117 * persp(y) * size);

const CROWD: Person[] = (
  [
    { x: 952, y: 372, size: 0.95, coat: '#7a6a9a', legs: '#3a3a4a', hair: '#c8c8d0', hat: 'flower', clap: true },
    { x: 1004, y: 376, size: 1.0, coat: '#c86a3a', legs: '#4a3a2a', hair: '#2a1a12', clap: true },
    { x: 860, y: 380, size: 1.04, coat: '#3a5a8a', legs: '#2a2a3a', hair: '#8a5a2a', hat: 'bowler' },
    { x: 1060, y: 386, size: 0.96, coat: '#d8c89a', legs: '#5a4a3a', hair: '#e8c060', bag: '#ffffff', clap: true },
    { x: 902, y: 396, size: 1.02, coat: '#a83a3a', legs: '#2a2a2a', hair: '#1a1a1a', hat: 'cap', clap: true },
    { x: 1090, y: 404, size: 1.0, coat: '#5a7ab8', legs: '#2a2a3a', hair: '#3a2a1a', hat: 'cap' },
    { x: 818, y: 408, size: 0.94, coat: '#5a8a5a', legs: '#3a3a3a', hair: '#d8a060', hat: 'bobble', bag: '#ffd84a' },
    { x: 1030, y: 418, size: 1.03, coat: '#2a3a5a', legs: '#2a2a2a', hair: '#5a3a2a', wide: 1.15 },
    { x: 884, y: 426, size: 0.93, coat: '#e8a03a', legs: '#3a3a4a', hair: '#6a4a2a', clap: true },
    { x: 958, y: 432, size: 0.98, coat: '#e8d8b8', legs: '#4a4a5a', hair: '#a85a2a', bag: '#d8322a', clap: true },
    { x: 848, y: 440, size: 0.92, coat: '#c87ab0', legs: '#3a3a4a', hair: '#2a1a12', clap: true },
  ] as Array<Omit<Person, 'h'> & { size: number }>
).map(({ size, ...p }) => ({ ...p, h: adultH(p.y, size) }));

/** The crowd, left or right half (one painted group around the silver man). */
export const CROWD_L = { x: 770, y: 210, w: 186, h: 240 };
export const CROWD_R = { x: 916, y: 210, w: 200, h: 240 };
export function crowdArt(half: 'L' | 'R', f: number): string {
  const s: string[] = [];
  const mid = MK.crowd.mid;
  const people = CROWD.filter((p) => (half === 'L' ? p.x < mid : p.x >= mid)).sort((a, b) => a.y - b.y);
  people.forEach((p, i) => {
    const k = CROWD.indexOf(p);
    if (half === 'R' && i === 3) s.push(dadAndToddler(978, 400, f));
    s.push(backView(p, p.clap ? f : 0, k));
  });
  return s.join('');
}
export const crowdFrames = (half: 'L' | 'R'): SvgImageAsset[] =>
  [0, 1].map((f) => {
    const r = half === 'L' ? CROWD_L : CROWD_R;
    return { key: `market-crowd${half}-${f}`, width: r.w, height: r.h, svg: cut(r.x, r.y, crowdArt(half, f)) };
  });

/** The same people later, on the bridge, leaning over the parapet and pointing at the water. */
export const BRIDGE_PEOPLE = { x: 1096, y: 190, w: 260, h: 100 };
export function crowdBridgeArt(): string {
  const s: string[] = [];
  const { deck } = bridgePath();
  const people: Array<[number, string, string, string?]> = [
    [1118, '#3a5a8a', '#8a5a2a', 'bowler'],
    [1140, '#7a6a9a', '#c8c8d0', 'flower'],
    [1162, '#a83a3a', '#1a1a1a', 'cap'],
    [1184, '#c86a3a', '#2a1a12'],
    [1206, '#5a8a5a', '#d8a060', 'bobble'],
    [1226, '#d8c89a', '#e8c060'],
    [1316, '#2a3a5a', '#5a3a2a'],
    [1336, '#c87ab0', '#2a1a12'],
  ];
  people.forEach(([x, coat, hair, hat], k) => {
    const top = deck(x);
    const lean = k % 2 ? 4 : -2;
    const sy = top - 14;
    // Body leaning forward over the parapet, an arm pointing down at the water.
    s.push(inked(`M${x - 9} ${top + 4}L${x - 8 + lean} ${sy}Q${x + lean} ${sy - 4} ${x + 8 + lean} ${sy}L${x + 9} ${top + 4}Z`, coat, 1.6));
    const skin = SKIN[k % SKIN.length];
    const px = x + (k % 3 === 0 ? -14 : 12);
    s.push(path(`M${x + lean} ${sy + 4}L${px} ${top + 14}`, { stroke: INK, sw: 4.2 }) + path(`M${x + lean} ${sy + 4}L${px} ${top + 14}`, { stroke: coat, sw: 2.4 }));
    s.push(circle(px, top + 15, 2.2, { fill: skin, stroke: INK, sw: 0.8 }));
    s.push(circle(x + lean * 1.4, sy - 7, 6.4, { fill: skin, stroke: INK, sw: 1.4 }));
    s.push(path(`M${x + lean * 1.4 - 6} ${sy - 9}q6 -8 12 0`, { fill: hair, stroke: INK, sw: 1 }));
    s.push(circle(x + lean * 1.4 + 2, sy - 6, 0.9, { fill: INK }));
    s.push(path(`M${x + lean * 1.4 - 1} ${sy - 3}q2 2 4 0`, { stroke: INK, sw: 0.9 }));
    if (hat === 'bowler') s.push(inked(`M${x + lean * 1.4 - 8} ${sy - 12}h16v-2h-16zM${x + lean * 1.4 - 5} ${sy - 13}q5 -9 10 0z`, '#2a2a30', 1));
    if (hat === 'bobble') s.push(inked(`M${x + lean * 1.4 - 6} ${sy - 11}q6 -10 12 0z`, RED, 1) + circle(x + lean * 1.4, sy - 18, 2.4, { fill: '#ffffff', stroke: INK, sw: 0.8 }));
    if (hat === 'cap') s.push(inked(`M${x + lean * 1.4 - 7} ${sy - 10}q7 -7 14 0z`, '#6a5a4a', 1));
    if (hat === 'flower') s.push(inked(`M${x + lean * 1.4 - 10} ${sy - 11}q10 -5 20 0q-10 3 -20 0z`, '#f2c8d8', 1) + circle(x + lean * 1.4, sy - 14, 2.4, { fill: '#ff5a8a', stroke: INK, sw: 0.6 }));
  });
  // The parapet again, in front of their legs.
  s.push(parapet(MK.bridge.x0 + 6, MK.bridge.x1 - 6));
  return defs(bricks('mkBridgeBrick', '#c06a4c', '#e2a888', '#7a2a1c')) + s.join('');
}

// ---- the canal: boat and ducks ---------------------------------------------------------

/** The narrowboat (local coordinates, 210×64; waterline at y 56). */
export const BOAT = { w: 210, h: 66, y: 266 };
export function boatArt(): string {
  const s: string[] = [];
  const wl = 56;
  // Hull: long and low, red with a green band.
  s.push(inked(`M8 ${wl - 14}H196Q206 ${wl - 14} 204 ${wl - 4}L198 ${wl + 6}H14L4 ${wl - 6}Z`, '#1e2430', 2.2));
  s.push(inked(`M8 ${wl - 20}H198L196 ${wl - 12}H10Z`, RED, 1.8));
  s.push(path(`M12 ${wl - 17}H194`, { stroke: GOLD, sw: 1.6 }));
  // The cabin: green, with round portholes and a door.
  s.push(inked(`M30 ${wl - 20}V${wl - 40}H170V${wl - 20}Z`, '#2f7a4a', 2));
  s.push(path(`M30 ${wl - 40}H170V${wl - 36}H30Z`, { fill: '#e8c060', stroke: INK, sw: 1.2 }));
  for (let k = 0; k < 6; k++) s.push(circle(48 + k * 20, wl - 29, 4.6, { fill: '#cfe8f8', stroke: GOLD, sw: 1.8 }));
  s.push(inked(`M156 ${wl - 20}v-16h10v16z`, RED, 1.4));
  s.push(path(`M40 ${wl - 22}H150`, { stroke: '#1f5a34', sw: 1.4 }));
  // Roof: a chimney with a wisp, flower pots, the sleeping dog.
  s.push(inked(`M44 ${wl - 40}v-12h6v12z`, '#2a2a30', 1.2));
  s.push(path(`M47 ${wl - 54}q-4 -6 2 -10t0 -10`, { stroke: '#ffffff', sw: 2.4, opacity: 0.7 }));
  for (const [px, col] of [[70, '#e8323a'], [84, '#ffd84a'], [146, '#ff8ab8']] as Array<[number, string]>) {
    s.push(inked(`M${px - 5} ${wl - 40}l1 -7h8l1 7z`, '#c86a3a', 1.1));
    s.push(circle(px - 2, wl - 50, 3, { fill: col, stroke: INK, sw: 0.8 }) + circle(px + 3, wl - 51, 3, { fill: col, stroke: INK, sw: 0.8 }));
  }
  // The dog: brown and white, curled up, asleep.
  s.push(ellipse(116, wl - 47, 17, 8, { fill: '#a86a3a', stroke: INK, sw: 1.6 }));
  s.push(ellipse(104, wl - 47, 8, 6.4, { fill: '#c8884a', stroke: INK, sw: 1.4 }));
  s.push(path(`M98 ${wl - 52}q-4 6 2 10`, { fill: '#6a3a1a', stroke: INK, sw: 1.2 }));
  s.push(path(`M101 ${wl - 47}q2 1.4 4 0`, { stroke: INK, sw: 1.2 }));
  s.push(ellipse(97, wl - 45, 2, 1.6, { fill: INK }));
  s.push(ellipse(122, wl - 50, 6, 3.4, { fill: '#f4f0e4' }));
  s.push(path(`M131 ${wl - 44}q8 0 6 -8`, { stroke: INK, sw: 3 }) + path(`M131 ${wl - 44}q8 0 6 -8`, { stroke: '#a86a3a', sw: 1.6 }));
  s.push(text(110, wl - 60, 'z', { size: 8, fill: '#ffffff', stroke: INK, sw: 2 }) + text(118, wl - 68, 'Z', { size: 10, fill: '#ffffff', stroke: INK, sw: 2 }));
  // Tiller at the back (left), rope fenders.
  s.push(path(`M10 ${wl - 20}L-0 ${wl - 34}`, { stroke: INK, sw: 3 }) + path(`M10 ${wl - 20}L-0 ${wl - 34}`, { stroke: '#c89458', sw: 1.6 }));
  for (const fx of [60, 120, 180]) s.push(ellipse(fx, wl - 6, 5, 4, { fill: '#c8a060', stroke: INK, sw: 1 }));
  s.push(text(100, wl - 2, 'DAISY', { size: 8, fill: GOLD, spacing: 1 }));
  // Ripples.
  s.push(path(`M-4 ${wl + 8}q10 -3 20 0t20 0M170 ${wl + 8}q10 -3 20 0t20 0`, { stroke: '#d8f0ff', sw: 1.6, opacity: 0.8 }));
  return s.join('');
}

/** Three ducks (local 120×30), bobbing on the canal. */
export const DUCKS = { x: 1176, y: 296, w: 124, h: 30 };
export function ducksArt(): string {
  const s: string[] = [];
  const duck = (x: number, y: number, k: number, flip: boolean) => {
    const d: string[] = [];
    d.push(path(`M-14 4q2 -12 16 -10q10 0 12 8q-2 8 -14 8q-12 0 -14 -6z`, { fill: k === 1 ? '#c8a070' : '#a87a4a', stroke: INK, sw: 1.4 }));
    d.push(path('M-6 -2q6 -4 12 0', { stroke: '#f4f0e4', sw: 1.4 }));
    d.push(circle(10, -8, 6, { fill: k === 1 ? '#c8a070' : '#2f8a4a', stroke: INK, sw: 1.4 }));
    d.push(path('M15 -8l7 2l-7 2z', { fill: '#ff9a2a', stroke: INK, sw: 1 }));
    d.push(circle(11, -10, 1.2, { fill: INK }));
    if (k !== 1) d.push(path('M5 -3h10', { stroke: '#ffffff', sw: 1.4 }));
    d.push(path('M-16 10q8 -3 16 0t16 0', { stroke: '#d8f0ff', sw: 1.2, opacity: 0.8 }));
    return group(d, `translate(${x} ${y})${flip ? ' scale(-1 1)' : ''}`);
  };
  s.push(duck(20, 18, 0, false));
  s.push(duck(52, 21, 1, false));
  s.push(duck(98, 16, 2, true));
  // A duckling.
  s.push(group([ellipse(0, 0, 5, 3.4, { fill: '#ffd84a', stroke: INK, sw: 1 }), circle(4, -3, 2.6, { fill: '#ffd84a', stroke: INK, sw: 1 }), path('M6 -3l2.4 0.8l-2.4 0.8z', { fill: '#ff9a2a' })], 'translate(72 24)'));
  return s.join('');
}

// ---- bunting, pigeons, the bus ----------------------------------------------------------

const BUNTING_SPANS: Array<[Pt, Pt, number]> = [
  [[-10, 50], [268, 70], 26],
  [[268, 74], [776, 54], 36],
  [[776, 58], [1100, 74], 30],
  [[1100, 74], [1356, 62], 44],
  [[1356, 62], [1610, 70], 26],
];

/** The flags across the street; frame 0/1 sway the other way. */
export function buntingArt(f: number): string {
  const s: string[] = [];
  const cols = [RED, '#f4f0e4', BLUE];
  BUNTING_SPANS.forEach(([a, b, sag], si) => {
    const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + sag];
    const at = (t: number): Pt => [
      (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * mid[0] + t * t * b[0],
      (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * (mid[1] + sag * 0.0) + t * t * b[1],
    ];
    s.push(path(`M${a[0]} ${a[1]}Q${mid[0]} ${mid[1] + sag * 0.9} ${b[0]} ${b[1]}`, { stroke: '#4a3a3a', sw: 1.4 }));
    const count = Math.floor((b[0] - a[0]) / 19);
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count;
      const p = at(t);
      // A little sway: alternate flags swing left and right each frame.
      const sway = ((k + si + f) % 2 ? 1 : -1) * 2.4;
      s.push(inked(`M${n1(p[0] - 7)} ${n1(p[1])}L${n1(p[0] + 7)} ${n1(p[1])}L${n1(p[0] + sway)} ${n1(p[1] + 17)}Z`, cols[(k + si) % 3], 1.3));
      if (cols[(k + si) % 3] !== '#f4f0e4') s.push(path(`M${n1(p[0] - 4)} ${n1(p[1] + 2)}L${n1(p[0] + sway * 0.5 - 1)} ${n1(p[1] + 10)}`, { stroke: '#ffffff', sw: 1.2, opacity: 0.35 }));
    }
  });
  return s.join('');
}
export const BUNTING = { x: 0, y: 40, w: W, h: 100 };
export const BUNTING_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `market-bunting-${f}`, width: BUNTING.w, height: BUNTING.h, svg: cut(BUNTING.x, BUNTING.y, buntingArt(f)) }));

/** A pigeon pecking (frame 0: head up, 1: head down), local 30×24, feet at (15, 22). */
export const PIGEON = { w: 30, h: 24 };
function pigeon(f: number, fly = false): string {
  const s: string[] = [];
  if (fly) {
    s.push(path('M6 12q-6 -10 -4 -12q6 2 10 10M24 12q6 -10 4 -12q-6 2 -10 10', { fill: '#8a90a8', stroke: INK, sw: 1.2 }));
    s.push(ellipse(15, 13, 9, 5, { fill: '#9aa0b8', stroke: INK, sw: 1.4 }));
    s.push(circle(23, 10, 4, { fill: '#7a80a0', stroke: INK, sw: 1.2 }) + path('M26.4 10l3 1l-3 1z', { fill: '#e8a040' }));
    return s.join('');
  }
  s.push(ellipse(16, 22, 9, 2, { fill: '#2a1c30', opacity: 0.25 }));
  s.push(path('M12 21v-4M18 21v-4', { stroke: '#e86a5a', sw: 1.6 }));
  s.push(path('M4 14q2 -8 12 -8q8 0 9 6q-1 7 -10 7q-8 0 -11 -5z', { fill: '#9aa0b8', stroke: INK, sw: 1.4 }));
  s.push(path('M3 14l-3 -2l2 4z', { fill: '#7a80a0', stroke: INK, sw: 1 }));
  s.push(path('M8 12q4 -3 9 0', { stroke: '#6a7090', sw: 1.4 }));
  const hx = f ? 25 : 22;
  const hy = f ? 15 : 5;
  s.push(path(`M18 10Q${hx - 4} ${hy + 4} ${hx} ${hy}`, { stroke: INK, sw: 6 }) + path(`M18 10Q${hx - 4} ${hy + 4} ${hx} ${hy}`, { stroke: '#6a9a8a', sw: 4 }));
  s.push(circle(hx, hy, 3.6, { fill: '#7a80a0', stroke: INK, sw: 1.2 }));
  s.push(path(`M${hx + 3} ${hy}l3 ${f ? 2 : 0.6}l-3 1z`, { fill: '#e8a040', stroke: INK, sw: 0.6 }));
  s.push(circle(hx + 1, hy - 1, 0.9, { fill: '#ff6a3a' }));
  return s.join('');
}
export const PIGEON_FRAMES: SvgImageAsset[] = [
  { key: 'market-pigeon-0', width: PIGEON.w, height: PIGEON.h, svg: pigeon(0) },
  { key: 'market-pigeon-1', width: PIGEON.w, height: PIGEON.h, svg: pigeon(1) },
  { key: 'market-pigeon-fly-0', width: PIGEON.w, height: PIGEON.h, svg: pigeon(0, true) },
  { key: 'market-pigeon-fly-1', width: PIGEON.w, height: PIGEON.h, svg: pigeon(1, true).replace('M6 12q-6 -10', 'M6 12q-8 4').replace('M24 12q6 -10', 'M24 12q8 4') },
];

/**
 * A red double-decker in three-quarter view (local coordinates, 316×262; the
 * body ends at x 302, with its rear end drawn — it shows when the bus pulls
 * out), its front on the left: the number huge on the front, the driver in
 * the windscreen — Mum (cap, orange curls) on the 30, a man with a grey
 * moustache on the 13.
 */
export function busArt(num: 13 | 30): string {
  const s: string[] = [];
  const fx0 = 6;
  const fx1 = 88;
  const rx = 302;
  const bot = 236;
  const top = 8;
  s.push(ellipse(156, bot + 20, 152, 9, { fill: '#1e1424', opacity: 0.3 }));
  // Side: from the front corner back to the rounded rear corner.
  s.push(inked(`M${fx1} ${bot}V${top + 6}H${rx - 12}Q${rx} ${top + 6} ${rx} ${top + 20}V${bot}Z`, RED, 2.6));
  s.push(path(`M${fx1} ${top + 6}H${rx - 12}Q${rx - 2} ${top + 6} ${rx - 2} ${top + 20}H${fx1}Z`, { fill: '#ff6a5a', opacity: 0.45 }));
  // The rear: a shaded strip, lights, the bumper.
  s.push(path(`M${rx - 10} ${top + 10}Q${rx} ${top + 10} ${rx} ${top + 22}V${bot}H${rx - 10}Z`, { fill: RED_SH, opacity: 0.55 }));
  s.push(rect(rx - 7, 196, 7, 16, { fill: '#ff3a2a', stroke: INK, sw: 1.4 }, 2) + rect(rx - 6, 198, 3, 5, { fill: '#ffd0c0', opacity: 0.8 }));
  s.push(rect(rx - 7, 160, 7, 10, { fill: '#ffb02a', stroke: INK, sw: 1.2 }, 2));
  s.push(rect(rx - 24, 226, 28, 10, { fill: '#2a2a30', stroke: INK, sw: 1.6 }, 3));
  // Cream band between the decks.
  s.push(rect(fx1, 118, rx - fx1, 12, { fill: '#f4ecd8', stroke: INK, sw: 1.6 }));
  // Upper deck windows (passengers' heads), lower deck windows.
  for (let k = 0; k < 4; k++) {
    const wx = fx1 + 12 + k * 50;
    s.push(rect(wx, 34, 42, 70, { fill: GLASS_DK, stroke: INK, sw: 2 }, 5));
    s.push(path(`M${wx + 4} ${38}h15l-13 40z`, { fill: '#ffffff', opacity: 0.2 }));
    if (k % 2 === 1) s.push(circle(wx + 24, 86, 9, { fill: '#2a2a44' }) + rect(wx + 12, 94, 24, 10, { fill: '#2a2a44' }));
    s.push(rect(wx, 146, 42, 52, { fill: GLASS_DK, stroke: INK, sw: 2 }, 5));
    s.push(path(`M${wx + 4} ${150}h13l-11 30z`, { fill: '#ffffff', opacity: 0.2 }));
  }
  // The door just behind the front: open, folded.
  s.push(rect(fx1 + 6, 138, 36, bot - 140, { fill: '#2a2a3a', stroke: INK, sw: 2 }));
  s.push(path(`M${fx1 + 6} 138l10 6V${bot - 6}l-10 4`, { fill: GLASS, stroke: INK, sw: 1.4 }));
  s.push(path(`M${fx1 + 42} 138l-10 6V${bot - 6}l10 4`, { fill: GLASS, stroke: INK, sw: 1.4 }));
  // An advert on the side.
  s.push(rect(fx1 + 58, 204, 120, 24, { fill: num === 13 ? '#ffd84a' : '#f4f0e4', stroke: INK, sw: 1.6 }, 3));
  s.push(text(fx1 + 118, 221, num === 13 ? 'VISIT THE ZOO!' : 'EAT CRUMPETS!', { size: 11, fill: num === 13 ? '#2a6a2a' : RED }));
  // Front face.
  s.push(inked(`M${fx0} ${bot}V${top + 16}Q${fx0} ${top} ${fx0 + 16} ${top}H${fx1}V${bot}Z`, RED, 2.6));
  s.push(path(`M${fx1 - 12} ${top}H${fx1}V${bot}H${fx1 - 12}Z`, { fill: RED_SH, opacity: 0.6 }));
  // Destination blind: the number HUGE.
  s.push(rect(fx0 + 6, top + 8, fx1 - fx0 - 12, 44, { fill: '#141418', stroke: INK, sw: 1.8 }, 3));
  s.push(text((fx0 + fx1) / 2, top + 40, String(num), { size: 32, fill: '#ffd84a' }));
  s.push(text((fx0 + fx1) / 2, top + 49, num === 13 ? 'ZOO' : 'HILLTOP SCHOOL', { size: num === 13 ? 8 : 6.4, fill: '#ffffff', weight: 700 }));
  // Upper front window, lower windscreen with the driver.
  s.push(rect(fx0 + 6, top + 58, fx1 - fx0 - 12, 44, { fill: GLASS_DK, stroke: INK, sw: 2 }, 5));
  s.push(path(`M${fx0 + 10} ${top + 62}h18l-16 34z`, { fill: '#ffffff', opacity: 0.22 }));
  s.push(rect(fx0 + 4, 136, fx1 - fx0 - 8, 62, { fill: '#8ab0d4', stroke: INK, sw: 2.2 }, 6));
  s.push(driver(fx0 + 44, 194, num));
  s.push(path(`M${fx0 + 8} 140h20l-18 40z`, { fill: '#ffffff', opacity: 0.3 }));
  s.push(path(`M${fx0 + 40} 198l16 -24`, { stroke: INK, sw: 2.4 }));
  // Grille, headlights, bumper.
  s.push(rect(fx0 + 22, 204, 40, 18, { fill: '#3a3a44', stroke: INK, sw: 1.6 }, 3));
  for (let k = 0; k < 4; k++) s.push(line([fx0 + 26, 208 + k * 4], [fx0 + 58, 208 + k * 4], '#8a8a96', 1.2));
  s.push(circle(fx0 + 12, 212, 6, { fill: '#fff6c0', stroke: INK, sw: 1.6 }) + circle(fx1 - 12, 212, 6, { fill: '#fff6c0', stroke: INK, sw: 1.6 }));
  s.push(rect(fx0 - 2, 226, fx1 - fx0 + 4, 10, { fill: '#2a2a30', stroke: INK, sw: 1.6 }, 3));
  s.push(rect(fx0 + 26, 227, 32, 7, { fill: '#ffd84a', stroke: INK, sw: 1 }, 1));
  // Wheels.
  for (const wx of [fx1 + 36, rx - 40]) {
    s.push(path(`M${wx - 26} ${bot}a26 22 0 0 1 52 0z`, { fill: '#2a1a1a' }));
    s.push(circle(wx, bot + 2, 20, { fill: '#1a1a1e', stroke: INK, sw: 2.4 }));
    s.push(circle(wx, bot + 2, 8, { fill: '#a8a8b4', stroke: INK, sw: 1.6 }));
    s.push(circle(wx - 2, bot, 3, { fill: '#e8e8f0' }));
  }
  s.push(circle(fx0 + 30, bot + 4, 18, { fill: '#1a1a1e', stroke: INK, sw: 2.4 }) + circle(fx0 + 30, bot + 4, 7, { fill: '#a8a8b4', stroke: INK, sw: 1.4 }));
  // A highlight down the front corner.
  s.push(path(`M${fx0 + 4} ${top + 20}V${bot - 10}`, { stroke: '#ff8a7a', sw: 2.4, opacity: 0.8 }));
  return s.join('');
}

/** The driver in the windscreen (waist at x, y): Mum or the 13 driver. */
function driver(x: number, y: number, num: 13 | 30): string {
  const s: string[] = [];
  const skin = num === 30 ? '#f6cba2' : '#d8a07a';
  s.push(inked(`M${x - 20} ${y}q2 -26 20 -28q18 2 20 28z`, '#2a3a6a', 1.8));
  s.push(path(`M${x - 4} ${y - 26}l4 8l4 -8`, { fill: '#ffffff', stroke: INK, sw: 1 }));
  if (num === 30) {
    // Kit's curls, in grown-up size, under the cap.
    s.push(puffHair(x, y - 40));
  }
  s.push(circle(x, y - 38, 11, { fill: skin, stroke: INK, sw: 1.6 }));
  s.push(circle(x - 4, y - 39, 1.4, { fill: INK }) + circle(x + 4, y - 39, 1.4, { fill: INK }));
  s.push(path(`M${x - 4} ${y - 32}q4 4 8 0`, { stroke: INK, sw: 1.4 }));
  if (num === 13) s.push(path(`M${x - 8} ${y - 34}q4 -4 8 -1q4 -3 8 1q-4 4 -8 1q-4 3 -8 -1z`, { fill: '#d8d8e0', stroke: INK, sw: 1 }));
  else s.push(circle(x - 6, y - 34, 2.6, { fill: '#ff8a8a', opacity: 0.6 }) + circle(x + 6, y - 34, 2.6, { fill: '#ff8a8a', opacity: 0.6 }));
  // The cap.
  s.push(inked(`M${x - 13} ${y - 46}q13 -14 26 0z`, '#2a3a6a', 1.6));
  s.push(inked(`M${x - 14} ${y - 46}h28v4h-28z`, '#1a1a2a', 1.2));
  s.push(circle(x, y - 52, 2, { fill: GOLD }));
  // Hands on the big steering wheel.
  s.push(ellipse(x + 2, y - 4, 16, 5, { stroke: INK, sw: 3 }));
  s.push(circle(x - 12, y - 6, 3.4, { fill: skin, stroke: INK, sw: 1 }) + circle(x + 15, y - 6, 3.4, { fill: skin, stroke: INK, sw: 1 }));
  return s.join('');
}

/** Orange curls round a head at (x, y): a ring of round locks. */
function puffHair(x: number, y: number): string {
  const locks: Pt[] = [];
  for (let k = 0; k < 9; k++) {
    const a = Math.PI * (0.9 + (k / 8) * 1.2);
    locks.push([x + Math.cos(a) * 15, y + 2 + Math.sin(a) * 12]);
  }
  locks.push([x - 15, y + 10], [x + 15, y + 10], [x - 13, y + 17], [x + 13, y + 17]);
  const outer = locks.map(([lx, ly]) => circle(lx, ly, 6, { fill: '#f08a2c', stroke: INK, sw: 1.4 })).join('');
  const inner = locks.map(([lx, ly]) => circle(lx, ly, 4.6, { fill: '#f08a2c' })).join('');
  const shine = locks.slice(2, 7).map(([lx, ly]) => path(`M${n1(lx - 3)} ${n1(ly - 1)}q2 -3 5 -2`, { stroke: '#ffc070', sw: 1.2 })).join('');
  return outer + inner + shine;
}

// ---- the inventory icon ----------------------------------------------------------------

/** The bag of peanuts, with "50" on it (64×48). */
export function iconPeanuts(): string {
  const s: string[] = [];
  s.push(ellipse(32, 43, 18, 3.2, { fill: '#000000', opacity: 0.28 }));
  s.push(group([
    inked('M-14 18L-12 -10L-8 -16H8L12 -10L14 18Z', '#d9a868', 2.2),
    path('M4 -16H8L12 -10L14 18H6Z', { fill: '#a87838', opacity: 0.5 }),
    ellipse(0, -16, 9, 3.2, { fill: '#5a3a1a', stroke: INK, sw: 1.4 }),
    text(0, 10, '50', { size: 15, fill: INK }),
    path('M-10 -6V14', { stroke: '#f0d098', sw: 2, opacity: 0.7 }),
  ], 'translate(26 22) rotate(-6)'));
  // Peanuts spilled beside it.
  const nut = (x: number, y: number, r: number) =>
    group([
      path('M-7 0q0 -5 4 -5q3 0 3 2q0 -2 3 -2q4 0 4 5q0 5 -4 5q-3 0 -3 -2q0 2 -3 2q-4 0 -4 -5z', { fill: '#e8c088', stroke: INK, sw: 1.3 }),
      path('M-4 -2l1 1M3 1l1 1M-1 2l1 1', { stroke: '#a87838', sw: 1 }),
    ], `translate(${x} ${y}) rotate(${r})`);
  s.push(nut(48, 34, -20));
  s.push(nut(52, 22, 30));
  s.push(nut(42, 40, 10));
  return s.join('');
}

export const MARKET_ICONS: SvgImageAsset[] = [{ key: 'icon-peanuts', width: 64, height: 48, svg: iconPeanuts() }];

// ---- the light -------------------------------------------------------------------------

export function lightArt(): string {
  return rect(0, 0, W, MK.h, { fill: '#fff3b0' });
}

// ---- chapter 2 (spec 2.4): the same market at 9:30, giant Peanut behind the station --------

/** The toy elephant's empty cushion (feet at x, y): red velvet, gold tassels,
 *  his little crown left behind on it, and a price tag "?". */
function emptyCushion(x: number, y: number): string {
  const s: string[] = [];
  s.push(ellipse(x - 6, y + 1, 52, 5, { fill: '#5a3a20', opacity: 0.18 }));
  s.push(inked(`M${x - 52} ${y - 2}q-4 -14 6 -18q40 -8 84 0q10 4 6 18q-48 8 -96 0z`, '#c8283a', 2));
  s.push(path(`M${x - 44} ${y - 16}q40 -6 80 0q-40 2 -80 0z`, { fill: '#ff6a7a', opacity: 0.7 }));
  s.push(path(`M${x - 50} ${y - 4}q46 6 92 0`, { stroke: '#8a1424', sw: 2, opacity: 0.6 }));
  s.push(path(`M${x - 4} ${y - 10}l2 -1M${x - 20} ${y - 8}l2 -1M${x + 14} ${y - 9}l2 -1`, { stroke: '#ffd0d8', sw: 1.6 }));
  for (const tx of [x - 54, x + 42]) {
    s.push(path(`M${tx} ${y - 6}l${tx < x ? -4 : 4} 8`, { stroke: GOLD, sw: 2 }) + path(puffAt(tx + (tx < x ? -5 : 5), y + 4), { fill: GOLD, stroke: INK, sw: 1 }));
  }
  // The crown, a bit crooked, where his head was.
  s.push(group(inked('M-11 0l2 -12l5 6l4 -9l4 9l5 -6l2 12z', '#ffd84a', 1.4) + circle(0, -4, 1.8, { fill: RED, stroke: INK, sw: 0.6 }) + path('M-8 -2h16', { stroke: '#c89430', sw: 1.4 }), `translate(${x - 20} ${y - 17}) rotate(-12)`));
  // The price tag on its string: "?".
  s.push(path(`M${x + 20} ${y - 15}q8 -8 16 -16`, { stroke: '#8a6a3a', sw: 1.2 }));
  s.push(group(inked('M0 0l8 -6h16v12h-16z', '#fffbe8', 1.4) + circle(5, 0, 1.4, { fill: INK }) + text(16, 4.6, '?', { size: 12, fill: RED, family: HAND, weight: 700 }), `translate(${x + 34} ${y - 32}) rotate(-24)`));
  return s.join('');
}
/** A little tassel tuft. */
function puffAt(x: number, y: number): string {
  return `M${x - 3} ${y - 3}q3 -3 6 0l1 6q-4 2 -8 0z`;
}

/** The toy shop's window without the toy elephant (a layer over the street). */
export const TOY_WINDOW = { x: MK.toyshop.window.x - 6, y: MK.toyshop.window.y - 6, w: MK.toyshop.window.w + 12, h: MK.toyshop.window.h + 14 };
export function toyEmptyArt(): string {
  return cut(TOY_WINDOW.x, TOY_WINDOW.y, toyWindow(true));
}

/** A raised arm-pair holding a phone, a camera or a tablet up high above the
 *  head, the screen towards us (on it: the giant, tiny). */
function holdUp(p: Person, f: number, w: number, shoulder: number, skin: string): string {
  const s: string[] = [];
  const { x, h } = p;
  const dev = p.phone ?? 'phone';
  const dw = dev === 'tablet' ? 24 : dev === 'camera' ? 18 : 11;
  const dh = dev === 'tablet' ? 17 : dev === 'camera' ? 13 : 16;
  const lean = (k: number) => n1(k * (f ? 1 : -1));
  const cx = x + w * 0.12 + lean(1.5);
  const cy = shoulder - h * 0.33 + (f ? -1 : 0);
  const hl: Pt = [cx - dw / 2 + 1, cy + dh / 2 - 1];
  const hr: Pt = [cx + dw / 2 - 1, cy + dh / 2 - 1];
  // Sleeves up from the shoulders to the hands.
  s.push(inked(`M${n1(x - w * 0.46)} ${n1(shoulder + 4)}L${n1(hl[0] - 3)} ${n1(hl[1] + 2)}l7 2L${n1(x - w * 0.18)} ${n1(shoulder + 8)}z`, p.coat, 1.6));
  s.push(inked(`M${n1(x + w * 0.46)} ${n1(shoulder + 4)}L${n1(hr[0] + 3)} ${n1(hr[1] + 2)}l-7 2L${n1(x + w * 0.18)} ${n1(shoulder + 8)}z`, p.coat, 1.6));
  // The device.
  const scr = (sx: number, sy: number, sw: number, sh: number) =>
    rect(sx, sy, sw, sh, { fill: '#bfe6ff', stroke: INK, sw: 0.8 }, 1) +
    // ... with the tiny grey giant and his fountain on it.
    ellipse(sx + sw / 2, sy + sh * 0.62, sw * 0.26, sh * 0.22, { fill: '#9aa3ad' }) +
    circle(sx + sw / 2 - sw * 0.22, sy + sh * 0.58, sw * 0.13, { fill: '#f4a6b8' }) +
    path(`M${n1(sx + sw * 0.62)} ${n1(sy + sh * 0.5)}q2 -4 0 -7`, { stroke: '#5ab4ff', sw: 1 });
  if (dev === 'camera') {
    s.push(rect(cx - dw / 2, cy - dh / 2, dw, dh, { fill: '#3a3a44', stroke: INK, sw: 1.4 }, 2));
    s.push(rect(cx - dw / 2 + 3, cy - dh / 2 - 3, 6, 3, { fill: '#2a2a30', stroke: INK, sw: 1 }));
    s.push(scr(cx - dw / 2 + 2.5, cy - dh / 2 + 2.5, dw - 7, dh - 5));
    s.push(circle(cx + dw / 2 - 2.4, cy - dh / 2 + 3, 1.2, { fill: '#ff5a5a' }));
    if (p.flash && f === 1) {
      // The flash goes off: a white star above it.
      const fx = cx + 2;
      const fy = cy - dh / 2 - 9;
      s.push(path(`M${fx} ${fy - 9}l2 6l7 -2l-5 5l5 5l-7 -2l-2 6l-2 -6l-7 2l5 -5l-5 -5l7 2z`, { fill: '#ffffff', stroke: '#ffe680', sw: 1.2 }));
    }
  } else {
    s.push(rect(cx - dw / 2, cy - dh / 2, dw, dh, { fill: '#2a2a34', stroke: INK, sw: 1.4 }, 2.4));
    s.push(scr(cx - dw / 2 + 1.6, cy - dh / 2 + 1.8, dw - 3.2, dh - 4.4));
  }
  // Hands on the lower corners.
  s.push(circle(hl[0], hl[1], 3.4, { fill: skin, stroke: INK, sw: 1 }) + circle(hr[0], hr[1], 3.4, { fill: skin, stroke: INK, sw: 1 }));
  return s.join('');
}

/** Giant Peanut far away, sitting in the canal behind the Underground
 *  station: a simplified front view (head, both ears, the tuft, the trunk up
 *  in a fountain), Mrs Twigg on his head under a red umbrella. Cut off at the
 *  station's roof, whose cornice and sign are drawn again over him. Frame 0:
 *  a small spurt, ears in; frame 1: a big spurt, ears flapping out. */
export const GIANT = { x: 1176, y: 14, w: 190, h: 190 };
const G_GREY = '#9aa3ad';
const G_SHADE = '#6f7882';
const G_LIGHT = '#bcc4cc';
const G_EAR = '#f4a6b8';
const G_EAR_SH = '#d9849a';
const WATER_HI = '#e6f8ff';
const WATER = '#8ad0f0';
export function giantArt(f: number): string {
  const s: string[] = [];
  const cx = 1270;
  const roof = MK.station.y + 6;
  const g: string[] = [];
  // The ears (behind the head): flapping out in frame 1.
  const ear = (side: 1 | -1) => {
    const m = (x: number) => cx + side * (x - cx);
    const pts: Pt[] = [[1228, 96], [1206, 80], [1186, 88], [1177, 114], [1182, 146], [1198, 168], [1220, 166], [1232, 140]].map(([x, y]) => [m(x), y] as Pt);
    const inner: Pt[] = [[1224, 104], [1208, 92], [1194, 98], [1188, 118], [1192, 144], [1204, 158], [1218, 156], [1226, 136]].map(([x, y]) => [m(x), y] as Pt);
    const rot = f ? -side * 22 : 0;
    return group(
      inked(blob(pts), G_GREY, 2.6) + path(blob(inner), { fill: G_EAR, stroke: INK, sw: 1 }) +
        path(`M${m(1212)} ${100}q-14 20 -10 50`, { stroke: G_EAR_SH, sw: 2.4, opacity: 0.7 }) +
        path(`M${m(1196)} ${96}q-8 6 -10 18`, { stroke: '#ffe0e8', sw: 2.4, opacity: 0.8 }),
      `rotate(${rot} ${m(1228)} 100)`
    );
  };
  g.push(ear(-1), ear(1));
  // The head.
  const head = blob([[1270, 68], [1302, 74], [1320, 96], [1326, 126], [1320, 160], [1306, 184], [1234, 184], [1220, 160], [1214, 126], [1220, 96], [1238, 74]]);
  g.push(inked(head, 'url(#gfHead)', 2.8));
  g.push(path('M1232 98q16 -22 46 -24', { stroke: '#e2e8ee', sw: 5, opacity: 0.6 }));
  g.push(path('M1316 104q8 30 -4 64', { stroke: G_SHADE, sw: 6, opacity: 0.35 }));
  // The tuft of dark hair on top.
  g.push(path('M1276 70q-4 -12 2 -20M1282 70q4 -12 12 -14M1270 71q-10 -6 -12 -16', { stroke: INK, sw: 2.6 }));
  // The face: happy eyes, pink cheeks.
  for (const ex of [1252, 1288]) {
    g.push(ellipse(ex, 116, 6, 8, { fill: '#1a1220', stroke: INK, sw: 1.4 }) + circle(ex + 2, 112, 2.4, { fill: '#ffffff' }));
  }
  g.push(path('M1244 102q8 -5 15 -1M1281 101q7 -4 15 1', { stroke: INK, sw: 2 }));
  g.push(ellipse(1238, 140, 8, 5, { fill: '#f08a9a', opacity: 0.5 }) + ellipse(1302, 140, 8, 5, { fill: '#f08a9a', opacity: 0.5 }));
  g.push(path('M1250 156q8 8 16 6', { stroke: INK, sw: 2 }));
  // The trunk: down from between his eyes, then up the right in a big curve.
  const trunk: Pt[] = [[1262, 128], [1258, 150], [1268, 172], [1292, 178], [1318, 160], [1334, 128], [1338, 92], [1334, 62], [1326, 50], [1312, 52], [1316, 70], [1320, 96], [1314, 128], [1300, 150], [1284, 156], [1276, 146], [1278, 128]];
  g.push(inked(blob(trunk), G_GREY, 2.6));
  g.push(path('M1330 70q6 30 -6 70', { stroke: G_LIGHT, sw: 3.4, opacity: 0.7 }));
  for (const [ax, ay, bx, by] of [[1264, 140, 1276, 138], [1262, 156, 1278, 150], [1284, 168, 1290, 156], [1306, 162, 1302, 150], [1322, 138, 1314, 134], [1330, 110, 1320, 110], [1332, 82, 1322, 84]]) {
    g.push(path(`M${ax} ${ay}Q${(ax + bx) / 2 + 1} ${(ay + by) / 2 + 2} ${bx} ${by}`, { stroke: INK, sw: 1.2, opacity: 0.5 }));
  }
  g.push(ellipse(1319, 52, 6, 3.4, { fill: '#3a3040', stroke: INK, sw: 1 }));
  // The fountain out of the tip.
  const top = f ? 16 : 32;
  const spread = f ? 26 : 14;
  g.push(path(`M1314 50Q1312 ${top + 6} 1319 ${top}Q1326 ${top + 6} 1324 50Z`, { fill: WATER, stroke: INK, sw: 1.4 }));
  g.push(path(`M1318 48Q1317 ${top + 10} 1319 ${top + 4}`, { stroke: WATER_HI, sw: 2 }));
  for (const side of [-1, 1]) {
    const ex = 1319 + side * spread;
    g.push(path(`M1319 ${top + 2}Q${1319 + side * spread * 0.6} ${top - 8} ${ex} ${top + 20 + spread}`, { stroke: INK, sw: 4.4 }) + path(`M1319 ${top + 2}Q${1319 + side * spread * 0.6} ${top - 8} ${ex} ${top + 20 + spread}`, { stroke: WATER, sw: 2.6 }));
    for (let d = 0; d < 3; d++) {
      const dx = ex + side * (4 + d * 5);
      const dy = top + 26 + spread + d * 9 - (f ? 0 : 4);
      g.push(path(`M${dx} ${dy - 4}q-3 4 0 6q3 -2 0 -6z`, { fill: WATER, stroke: INK, sw: 0.9 }));
    }
  }
  // Mrs Twigg on his head, under her red umbrella (flat colours, tiny).
  const tx = 1250;
  const ty = 74;
  g.push(path(`M${tx - 4} ${ty}l-2 9M${tx + 4} ${ty}l2 9`, { stroke: '#dcb39a', sw: 2.2 }) + path(`M${tx - 8} ${ty + 9}h4M${tx + 4} ${ty + 9}h4`, { stroke: '#7a4a2a', sw: 2.4 }));
  g.push(inked(`M${tx - 7} ${ty + 2}l2 -14h10l2 14z`, '#4f8a4a', 1.2));
  g.push(circle(tx, ty - 16, 4.6, { fill: '#f3d3bd', stroke: INK, sw: 1 }) + circle(tx + 1, ty - 21, 2.8, { fill: '#bfc3cc', stroke: INK, sw: 0.8 }));
  g.push(path(`M${tx - 3} ${ty - 16}h2.4M${tx + 1} ${ty - 16}h2.4`, { stroke: '#2fae5a', sw: 1.2 }));
  g.push(path(`M${tx + 5} ${ty - 6}L${tx + 3} ${ty - 34}`, { stroke: INK, sw: 1.4 }));
  g.push(inked(`M${tx - 18} ${ty - 30}Q${tx + 2} ${ty - 52} ${tx + 24} ${ty - 34}q-4 -3 -7 1q-4 -4 -7 1q-4 -4 -7 1q-4 -4 -7 1q-4 -4 -7 1q-3 -3 -7 -2z`, '#e2343a', 1.6));
  g.push(path(`M${tx - 10} ${ty - 36}Q${tx} ${ty - 46} ${tx + 12} ${ty - 42}`, { stroke: '#ff8a8a', sw: 2, opacity: 0.8 }));
  g.push(circle(tx + 3, ty - 45, 1.6, { fill: INK }));
  s.push(defs(radial('gfHead', 1258, 104, 90, [[0, '#c6ced6'], [0.6, G_GREY], [1, G_SHADE]]), `<clipPath id="gfRoof"><rect x="${GIANT.x - 10}" y="0" width="${GIANT.w + 20}" height="${roof}"/></clipPath>`));
  s.push(group(g, undefined, 'clip-path="url(#gfRoof)"'));
  // The station's roof and sign, drawn again over him.
  s.push(stationTop());
  return s.join('');
}
export const GIANT_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `market-giant-${f}`, width: GIANT.w, height: GIANT.h, svg: cut(GIANT.x, GIANT.y, giantArt(f)) }));

/** Huge round elephant footprints on the cobbles, from the stall to the steps. */
export const FOOTPRINTS = { x: 500, y: 350, w: 640, h: 90 };
export function footprintsArt(): string {
  const s: string[] = [];
  const prints: Pt[] = [[532, 380], [598, 406], [664, 382], [730, 408], [796, 384], [862, 410], [930, 388], [996, 408], [1056, 384], [1104, 364]];
  for (const [x, y] of prints) {
    const k = persp(y);
    const rx = 23 * k;
    const ry = 10.5 * k;
    s.push(ellipse(x, y, rx, ry, { fill: '#6a5848', opacity: 0.42 }));
    s.push(ellipse(x - rx * 0.12, y - ry * 0.1, rx * 0.72, ry * 0.62, { fill: '#5a4a3c', opacity: 0.3 }));
    // The toes: three bumps on the front edge (towards the steps).
    for (const a of [-0.75, 0, 0.75]) {
      const tx = x + Math.cos(a) * rx * 0.98;
      const ty = y + Math.sin(a) * ry * 0.98;
      s.push(ellipse(n1(tx), n1(ty), n1(4.6 * k), n1(3.4 * k), { fill: '#5a4a3c', opacity: 0.5 }));
    }
    s.push(path(`M${n1(x - rx * 0.86)} ${n1(y + ry * 0.2)}Q${n1(x)} ${n1(y + ry * 1.3)} ${n1(x + rx * 0.8)} ${n1(y + ry * 0.36)}`, { stroke: '#3a2c24', sw: 1.4, opacity: 0.35 }));
    s.push(path(`M${n1(x - rx * 0.6)} ${n1(y - ry * 0.55)}q${n1(rx * 0.4)} ${n1(-ry * 0.3)} ${n1(rx * 0.8)} 0`, { stroke: '#f2e6cc', sw: 1.2, opacity: 0.4 }));
  }
  return s.join('');
}

/** Sold out: the bags shelf empty, a crate on its side with a few shells, and
 *  a cardboard sign over the chalkboard. */
export const SOLDOUT = { x: 560, y: 172, w: 180, h: 130 };
export function soldoutArt(): string {
  const s: string[] = [];
  const shelf = MK.stall.counter - 8;
  // The crate on its side at the right of the shelf: its open side to us.
  s.push(group([
    inked('M0 0h56v-34h-56z', '#c89458', 2),
    rect(4, -30, 48, 26, { fill: '#5a3a20' }),
    path('M4 -22h48M4 -13h48', { stroke: '#3a2412', sw: 1.4 }),
    path('M0 -34l4 4M56 -34l-4 4M0 0l4 -4M56 0l-4 -4', { stroke: INK, sw: 1.2 }),
    path('M2 -32h52', { stroke: '#e8b878', sw: 1.6, opacity: 0.8 }),
  ], `translate(664 ${shelf}) rotate(-5)`));
  // Shells everywhere.
  const shell = (sx: number, sy: number, r: number) =>
    group([
      path('M-6 0q0 -4 3 -4q2 0 3 1.6q1 -1.6 3 -1.6q3 0 3 4q0 4 -3 4q-2 0 -3 -1.6q-1 1.6 -3 1.6q-3 0 -3 -4z', { fill: '#e8c088', stroke: INK, sw: 1 }),
      path('M-3 -1l1 1M2 0l1 1', { stroke: '#a87838', sw: 0.8 }),
    ], `translate(${sx} ${sy}) rotate(${r})`);
  for (const [sx, sy, r] of [[580, shelf - 3, 20], [596, shelf - 2, -30], [612, shelf - 3, 60], [700, shelf - 31, 10], [612, MK.stall.counter + 3, -15], [660, MK.stall.counter + 4, 35], [690, MK.stall.counter + 3, -50]] as Array<[number, number, number]>) {
    s.push(shell(sx, sy, r));
  }
  s.push(soldOutCard());
  return cut(SOLDOUT.x, SOLDOUT.y, s.join(''));
}

/** The cardboard sign "PEANUTS: SOLD OUT!", taped over the chalkboard (and
 *  `more` on it, in its own coordinates: the sign's centre is 0, 0). */
function soldOutCard(more = ''): string {
  const { x, y, w, h } = MK.sign;
  return group([
    path(`M${-w / 2 - 4} ${-h / 2 - 4}h${w + 8}l-2 ${h + 8}h${-w - 4}z`, { fill: '#a8804c', opacity: 0.35 }),
    inked(`M${-w / 2 - 5} ${-h / 2 - 5}h${w + 10}l-2 ${h + 8}h${-w - 6}z`, '#d8b07a', 2),
    path(`M${-w / 2 + 6} ${-h / 2 + 2}l22 -2M${w / 2 - 30} ${h / 2}l20 1`, { stroke: '#b8905a', sw: 1.2 }),
    rect(-w / 2 - 10, -h / 2 - 8, 16, 6, { fill: '#f4ecc8', opacity: 0.85 }, 1),
    rect(w / 2 - 6, -h / 2 - 8, 16, 6, { fill: '#f4ecc8', opacity: 0.85 }, 1),
    text(0, -3, 'PEANUTS:', { size: 11, fill: INK, family: HAND, weight: 700, spacing: 1 }),
    text(0, 13, 'SOLD OUT!', { size: 15, fill: '#d8322a', family: HAND, weight: 700, spacing: 0.6 }),
    more,
  ], `translate(${x + w / 2} ${y + h / 2}) rotate(-3)`);
}

/** The towpath steps at the left end of the railing (both chapters): a gap
 *  in the railing, a stone newel post with an enamel TOWPATH sign, and the
 *  top steps going down to the right behind the railing. */
export const STEPS = { x: 1096, y: 286, w: 64, h: 58 };
export function stepsArt(): string {
  const s: string[] = [];
  const pave = MK.pave;
  const x0 = MK.gap.x0 + 1;
  const x1 = 1139;
  const post = 1144;
  // The stairwell in the gap: its far wall, darkness, and the steps going
  // down (each one further right, darker, until they are gone).
  s.push(rect(x0, 298, x1 - x0, 12, { fill: '#c8bca8' }));
  s.push(path(`M${x0} 304H${x1}M${x0 + 12} 298V304M${x0 + 28} 298V304M${x0 + 6} 304V310M${x0 + 20} 304V310`, { stroke: '#8a7e6c', sw: 1 }));
  s.push(rect(x0, 310, x1 - x0, pave - 310, { fill: '#2e2a24' }));
  const steps: Array<[number, number, string, string]> = [
    [x0 + 13, 312, '#7a705e', '#5a5246'],
    [x0 + 6, 319, '#a89c88', '#7e7464'],
    [x0, 327, '#e0d4c0', '#b8ac98'],
  ];
  for (const [tx, ty, top, riser] of steps) {
    s.push(rect(tx, ty, x1 - tx, 4, { fill: top, stroke: INK, sw: 1.2 }));
    s.push(rect(tx, ty + 4, x1 - tx, ty === 327 ? pave - ty - 4 : 4, { fill: riser, stroke: INK, sw: 1.2 }));
  }
  s.push(path(`M${x0 + 2} 329h20`, { stroke: '#ffffff', sw: 1.4, opacity: 0.6 }));
  s.push(rect(x0 - 2, 295, x1 - x0 + 4, 4, { fill: '#e8dcc8', stroke: INK, sw: 1.4 }));
  s.push(path(`M${x0} 298V${pave}`, { stroke: INK, sw: 2 }));
  s.push(path(`M${x0} ${pave}H${x1}`, { stroke: INK, sw: 2.4 }));
  // The newel post: stone, with a cap and the enamel sign.
  s.push(shadow(post + 6, pave + 2, 10, 3, 0.25));
  s.push(inked(`M${post - 7} ${pave + 1}V${pave - 40}h14V${pave + 1}z`, '#d8ccb6', 2));
  s.push(path(`M${post + 2} ${pave - 40}V${pave + 1}H${post + 7}V${pave - 40}z`, { fill: '#8a7a68', opacity: 0.4 }));
  s.push(inked(`M${post - 10} ${pave - 40}h20v-6h-20z`, '#e8dcc8', 1.8));
  s.push(inked(`M${post - 6} ${pave - 46}q6 -8 12 0z`, '#e8dcc8', 1.6));
  // The sign: blue enamel, white letters, an arrow down the steps.
  s.push(group([
    inked('M-17 -8h34v16h-34z', '#2a62b8', 1.4),
    rect(-15.5, -6.5, 31, 13, { stroke: '#ffffff', sw: 0.8 }, 1),
    text(0, -0.6, 'TOWPATH', { size: 5.6, fill: '#ffffff', spacing: 0.3 }),
    path('M-4 1.4l6 4M2 5.4h-3.4M2 5.4l-0.6 -3', { stroke: '#ffffff', sw: 1 }),
  ], `translate(${post} ${pave - 26})`));
  return cut(STEPS.x, STEPS.y, s.join(''));
}

/** Eight people packed in the railing gap and on the top step, holding their
 *  phones and cameras up towards the giant (Wanda counts them). */
export const CROWD_STEPS = { x: 1040, y: 250, w: 180, h: 150 };
const STEP_PEOPLE: Person[] = (
  [
    { x: 1116, y: 346, size: 0.96, coat: '#7a5a9a', legs: '#3a3a4a', hair: '#e8c060', phone: 'phone' },
    { x: 1150, y: 352, size: 1.0, coat: '#3a8a8a', legs: '#2a2a3a', hair: '#2a1a12', hat: 'cap', phone: 'tablet' },
    { x: 1084, y: 360, size: 1.02, coat: '#c86a3a', legs: '#4a3a2a', hair: '#5a3a2a', phone: 'phone' },
    { x: 1186, y: 366, size: 0.98, coat: '#5a7ab8', legs: '#2a2a3a', hair: '#a85a2a', hat: 'bobble', phone: 'camera', flash: true },
    { x: 1128, y: 374, size: 1.04, coat: '#e8d8b8', legs: '#4a4a5a', hair: '#1a1a1a', hat: 'bowler', phone: 'phone' },
    { x: 1058, y: 382, size: 0.95, coat: '#5a8a5a', legs: '#3a3a3a', hair: '#d8a060', phone: 'camera' },
    { x: 1166, y: 388, size: 1.0, coat: '#d84a6a', legs: '#2a2a2a', hair: '#3a2a1a', hat: 'flower', phone: 'phone' },
    { x: 1096, y: 394, size: 1.03, coat: '#e8a03a', legs: '#3a3a4a', hair: '#6a4a2a', phone: 'phone', wide: 1.1 },
  ] as Array<Omit<Person, 'h'> & { size: number }>
).map(({ size, ...p }) => ({ ...p, h: adultH(p.y, size) }));
export function crowdStepsArt(f: number): string {
  const s: string[] = [];
  STEP_PEOPLE.forEach((p, i) => {
    const sway = i % 2 ? (f ? 1 : -1) : f ? -1 : 1;
    s.push(group(backView(p, f, i + 3), `translate(${sway} 0)`));
  });
  return s.join('');
}
export const CROWD_STEPS_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({
  key: `market-crowdsteps-${f}`,
  width: CROWD_STEPS.w,
  height: CROWD_STEPS.h,
  svg: cut(CROWD_STEPS.x, CROWD_STEPS.y, crowdStepsArt(f)),
}));

/** The street clock's face with its hands at h:m (a layer over the clock). */
export const CLOCK_FACE = { x: MK.clock.x - 22, y: MK.clock.y - 22, w: 44, h: 44 };
export function clockFaceArt(h: number, m: number): string {
  const s: string[] = [];
  const { x, y } = MK.clock;
  s.push(circle(x, y, 19, { fill: '#fffbec', stroke: GOLD, sw: 2.4 }));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    s.push(line([x + Math.sin(a) * 15, y - Math.cos(a) * 15], [x + Math.sin(a) * 17.5, y - Math.cos(a) * 17.5], INK, k % 3 ? 1 : 2));
  }
  const ha = ((h + m / 60) / 12) * Math.PI * 2;
  const ma = (m / 60) * Math.PI * 2;
  s.push(line([x, y], [n1(x + Math.sin(ha) * 9.5), n1(y - Math.cos(ha) * 9.5)], INK, 3));
  s.push(line([x, y], [n1(x + Math.sin(ma) * 15), n1(y - Math.cos(ma) * 15)], INK, 2));
  s.push(circle(x, y, 2, { fill: GOLD, stroke: INK, sw: 1 }));
  s.push(path(`M${x - 13} ${y - 10}q6 -8 16 -9`, { stroke: '#ffffff', sw: 2, opacity: 0.8 }));
  return cut(CLOCK_FACE.x, CLOCK_FACE.y, s.join(''));
}

/** Steve behind the counter, minding the stall: the shopkeeper pose, the
 *  standing statue's art at 0.9 (he stands further back, and his hat stays
 *  under the cardboard sign). */
export const STEVE_STALL = { x: 600, y: 196, w: 90, h: 152 };
/** His feet: on a box behind the counter (hidden by it), so he looks over it. */
export const STEVE_STALL_FEET = { x: 640, y: MK.stall.front - 11 };
export function steveStallArt(): string {
  const { x, y } = STEVE_STALL_FEET;
  return cut(STEVE_STALL.x, STEVE_STALL.y, scaledAt(x, y, STEVE_K * 0.9, silverMan(x, y, false, true)));
}

// ---- chapter 3 (chapter3-spec §2.6): Saturday, 9:30, the plant sings ----------------------

/** Steve's head on his box, in the room: the standing figure's head is at
 *  (x, y − 122) from his feet, its top at y − 136, times `STEVE_K`. */
export const STEVE_HEAD = { x: MK.statue.x, y: n1(MK.statue.box - 122 * STEVE_K), top: n1(MK.statue.box - 136 * STEVE_K) };

/** An arm as a fat inked tube (a stroke of `fill` over a wider ink stroke). */
function tube(d: string, fill: string, w: number): string {
  return path(d, { stroke: INK, sw: w + 3.4 }) + path(d, { stroke: fill, sw: w });
}

/** A silver jazz hand: the palm at (x, y), five fingers spread, turned by `rot`. */
function jazzHand(x: number, y: number, rot: number): string {
  const fingers = [-56, -28, 0, 28, 56]
    .map((a) => {
      const r = ((a - 90) * Math.PI) / 180;
      return `M${n1(Math.cos(r) * 3)} ${n1(Math.sin(r) * 3)}L${n1(Math.cos(r) * (a === 0 ? 10 : 8.6))} ${n1(Math.sin(r) * (a === 0 ? 10 : 8.6))}`;
    })
    .join('');
  return group([path(fingers, { stroke: INK, sw: 4.4 }), path(fingers, { stroke: SILVER, sw: 2.2 }), circle(0, 0, 5, { fill: SILVER, stroke: INK, sw: 1.6 }), circle(-1.6, -1.4, 1.4, { fill: SILVER_HI })], `translate(${x} ${y}) rotate(${rot})`);
}

/**
 * Steve dancing (chapter 3): no top hat (it lies upside down on the pavement
 * for the coins), his hair painted silver, jazz hands, one knee up, the coat
 * tails flying; worried eyebrows and an "o" of a mouth, sweat flying off. Feet
 * at (x, y) on the box, unscaled like `silverMan`. Frame 1 is the other way
 * round (the body mirrored; the face stays, so the blink still fits his eyes).
 */
function silverDancer(x: number, y: number, f: number): string {
  const s: string[] = [];
  const body: string[] = [];
  // The standing leg and its shoe.
  body.push(inked(`M${x - 15} ${y - 3}L${x - 12} ${y - 58}h11L${x - 4} ${y - 3}z`, SILVER, 2));
  body.push(path(`M${x - 11} ${y - 52}l-2 44`, { stroke: SILVER_HI, sw: 1.8, opacity: 0.8 }));
  body.push(inked(`M${x - 19} ${y}v-6h17v6z`, SILVER_SH, 1.6));
  // The other knee up and out, the shoe pointing down.
  body.push(inked(`M${x + 2} ${y - 60}L${x + 27} ${y - 53}L${x + 30} ${y - 42}L${x + 7} ${y - 46}z`, SILVER_SH, 2));
  body.push(inked(`M${x + 19} ${y - 47}L${x + 30} ${y - 45}L${x + 26} ${y - 20}L${x + 16} ${y - 21}z`, SILVER, 2));
  body.push(inked(`M${x + 13} ${y - 15}l1 -7h18l-1 7z`, SILVER_SH, 1.6));
  // Motion lines by the kicking foot.
  body.push(path(`M${x + 37} ${y - 31}q4 6 2 12M${x + 42} ${y - 38}q6 8 3 17`, { stroke: INK, sw: 1.4, opacity: 0.75 }));
  // The coat, its tails swinging out.
  body.push(inked(`M${x - 26} ${y - 42}L${x - 16} ${y - 104}H${x + 16}L${x + 28} ${y - 50}Q${x + 2} ${y - 37} ${x - 26} ${y - 42}Z`, SILVER, 2.2));
  body.push(path(`M${x + 4} ${y - 104}H${x + 16}L${x + 28} ${y - 50}Q${x + 17} ${y - 44} ${x + 6} ${y - 43}Z`, { fill: SILVER_SH, opacity: 0.6 }));
  body.push(path(`M${x} ${y - 104}V${y - 45}`, { stroke: INK, sw: 1.2 }));
  for (const by of [y - 92, y - 78, y - 64]) body.push(circle(x - 4, by, 1.6, { fill: SILVER_HI, stroke: INK, sw: 0.8 }));
  body.push(path(`M${x - 12} ${y - 100}l-6 46`, { stroke: SILVER_HI, sw: 2, opacity: 0.8 }));
  // Jazz hands: one arm up high, the other out to the side.
  body.push(tube(`M${x - 12} ${y - 98}L${x - 29} ${y - 118}L${x - 25} ${y - 142}`, SILVER, 6));
  body.push(tube(`M${x + 12} ${y - 98}L${x + 31} ${y - 96}L${x + 40} ${y - 112}`, SILVER, 6));
  body.push(path(`M${x - 27} ${y - 122}l2 -14`, { stroke: SILVER_HI, sw: 1.6, opacity: 0.9 }));
  body.push(jazzHand(x - 24, y - 149, -10));
  body.push(jazzHand(x + 42, y - 119, 34));
  // Sparkles on the silver.
  for (const [sx, sy] of [[x - 34, y - 96], [x + 30, y - 70]] as Pt[]) body.push(path(`M${sx} ${sy - 5}v10M${sx - 5} ${sy}h10`, { stroke: '#ffffff', sw: 1.6 }));
  s.push(f ? group(body, `translate(${2 * x} 0) scale(-1 1)`) : body.join(''));
  // Neck and bow tie.
  s.push(inked(`M${x - 5} ${y - 104}v-8h10v8z`, SILVER_SH, 1.4));
  s.push(path(`M${x - 6} ${y - 104}l6 14l6 -14`, { stroke: INK, sw: 1.3 }));
  s.push(inked(`M${x} ${y - 103}l-7 -4v8zM${x} ${y - 103}l7 -4v8z`, SILVER_SH, 1.2));
  // The head: silver-painted hair, worried brows, an "o" of a mouth.
  s.push(ellipse(x, y - 122, 12, 14, { fill: SILVER, stroke: INK, sw: 2 }));
  s.push(path(`M${x + 4} ${y - 134}q8 8 4 22`, { stroke: SILVER_SH, sw: 4, opacity: 0.6 }));
  s.push(path(`M${x - 11} ${y - 128}q2 -10 11 -9q9 -1 11 9q-4 -5 -11 -5q-7 0 -11 5z`, { fill: SILVER_SH, stroke: INK, sw: 1.2 }));
  s.push(path(`M${x - 9} ${y - 127}l6 -3M${x + 8} ${y - 127}l-6 -3`, { stroke: INK, sw: 1.4 }));
  s.push(circle(x - 5, y - 124, 1.6, { fill: INK }) + circle(x + 4, y - 124, 1.6, { fill: INK }));
  s.push(path(`M${x + 1} ${y - 125}q4 5 -1 7`, { stroke: INK, sw: 1.3 }));
  s.push(ellipse(x - 0.5, y - 113.6, 2.6, 3.2, { fill: '#4a3a54', stroke: INK, sw: 1.2 }));
  s.push(path(`M${x - 8} ${y - 126}q-2 6 1 10`, { stroke: SILVER_HI, sw: 2 }));
  // Sweat flying off.
  const drops: Pt[] = f ? [[x - 18, y - 136], [x + 20, y - 128]] : [[x + 18, y - 138], [x - 20, y - 126]];
  for (const [dx, dy] of drops) s.push(path(`M${dx} ${dy - 4}q3 4 0 6q-3 -2 0 -6z`, { fill: '#bfe6ff', stroke: INK, sw: 0.9 }));
  return s.join('');
}

/** Steve dancing on his box (the `statue` layer in chapter 3, and frame 1 on
 *  `statueB`), in the `STATUE` rect. */
export function statueDancing(f: number): string {
  const x = MK.statue.x;
  const b = MK.statue.box;
  return scaledAt(x, b, STEVE_K, silverDancer(x, b, f));
}

/** His top hat upside down on the pavement for the coins, and his cane
 *  leaning on the box (chapter 3: he dances without them). */
export const TOPHAT = { x: 860, y: 292, w: 124, h: 58 };
export function topHatArt(): string {
  const x = MK.statue.x - 44;
  const y = MK.pave + 6;
  const s: string[] = [];
  s.push(path(`M963 ${MK.pave + 6}L975 302q2 -7 -5 -7`, { stroke: INK, sw: 4.4 }) + path(`M963 ${MK.pave + 6}L975 302q2 -7 -5 -7`, { stroke: SILVER_HI, sw: 2.2 }));
  s.push(shadow(x + 3, y + 1, 17, 3.4, 0.25));
  s.push(inked(`M${x - 11} ${y - 2}L${x - 12} ${y - 20}h24L${x + 11} ${y - 2}q-11 4 -22 0z`, SILVER, 1.8));
  s.push(path(`M${x + 3} ${y - 20}h9L${x + 11} ${y - 2}q-4 1.6 -8 1.8z`, { fill: SILVER_SH, opacity: 0.6 }));
  s.push(rect(x - 12, y - 16, 24, 4, { fill: SILVER_SH }));
  s.push(path(`M${x - 8} ${y - 17}v12`, { stroke: SILVER_HI, sw: 2 }));
  s.push(ellipse(x, y - 21, 17, 4.4, { fill: SILVER_SH, stroke: INK, sw: 1.6 }));
  s.push(ellipse(x, y - 21.4, 11.6, 2.8, { fill: '#3a3a44', stroke: INK, sw: 1 }));
  s.push(circle(x - 4, y - 22.6, 2.4, { fill: GOLD, stroke: INK, sw: 0.8 }) + circle(x + 3, y - 23.4, 2.4, { fill: '#d8dce4', stroke: INK, sw: 0.8 }) + circle(x + 7.6, y - 21.6, 2, { fill: GOLD, stroke: INK, sw: 0.8 }));
  return cut(TOPHAT.x, TOPHAT.y, s.join(''));
}

/** Mr Bellows' brown flat cap (his cast's `capFront`), in his head's
 *  coordinates: its middle is near (0.8, −18.8), the peak's edge at y −10. */
const CAP = '#7a5232';
const CAP_SH = '#553820';
function flatCap(): string {
  return (
    path('M-13.4 -15.6Q-14 -24.4 -2 -26Q12 -27.4 14.6 -19Q15 -16.4 12.6 -15.2Q0 -13.4 -13.4 -15.6Z', { fill: CAP, stroke: INK, sw: 2.2 }) +
    path('M2 -25.4Q11 -25.6 13.6 -19.4Q12 -17 9.4 -16.4Q8.4 -21.4 2 -25.4Z', { fill: CAP_SH }) +
    path('M-9 -23.4Q-1 -26 8 -23.6', { stroke: '#9a6a44', sw: 1.1 }) +
    path('M-12.6 -15.8Q0 -13 13 -15.6Q12.6 -11 0 -10.2Q-12.2 -11 -12.6 -15.8Z', { fill: CAP_SH, stroke: INK, sw: 2.2 }) +
    circle(1, -25.6, 1.6, { fill: CAP_SH, stroke: INK, sw: 1 }) +
    [[-8, -20], [-2, -22], [5, -21], [9, -18.4], [-5, -17.6]].map(([x, y]) => circle(x, y, 0.5, { fill: '#a87a50' })).join('')
  );
}

/** Mr Bellows' size in the room behind his counter (0.9 × his 1.1). */
const BELLOWS_K = 0.99;
/** Where his frame's top left is behind the counter (feet at 520, 346; frame 108 × 130). */
const BELLOWS_FRAME = { x: n1(520 - 54 * BELLOWS_K), y: n1(346 - 130 * BELLOWS_K) };
/** His cap on his head in the room: its middle, and its tilt. */
export const CAP_ON_BELLOWS = { x: n1(520 + 0.8 * BELLOWS_K), y: n1(346 - (130 - 37 + 18.8) * BELLOWS_K), angle: 9 };
/** His cap on Steve's silver head (a size too big for him), its middle and tilt. */
export const CAP_ON_STEVE = { x: n1(STEVE_HEAD.x + 0.8 * BELLOWS_K), y: n1(STEVE_HEAD.top + 16.3 - 18.8 * BELLOWS_K), angle: -10 };

/** The cap on Steve (from the BOING on): over the `statue` layer. */
export const STEVE_CAP = { x: 906, y: 172, w: 50, h: 32 };
export function steveCapArt(): string {
  const c = CAP_ON_STEVE;
  return cut(STEVE_CAP.x, STEVE_CAP.y, group(flatCap(), `translate(${c.x} ${c.y}) rotate(${c.angle}) scale(${BELLOWS_K}) translate(-0.8 18.8)`));
}

/** The flying cap (staging): its middle is the layer's middle. */
export const CAP_FLY = { w: 40, h: 28 };
export function capFlyArt(): string {
  return group(flatCap(), `translate(${CAP_FLY.w / 2} ${CAP_FLY.h / 2}) scale(${BELLOWS_K}) translate(-0.8 18.8)`);
}

/** The TURBO HAIR capsule lying on a bald head (head coordinates). */
function capsuleOnHead(): string {
  return group([
    ellipse(0, 0, 8, 4, { fill: '#f2902a', stroke: INK, sw: 1.4 }),
    path('M0 -4v8', { stroke: '#b85a10', sw: 1 }),
    path('M0.6 -3.9a8 4 0 0 1 7.4 3.9a8 4 0 0 1 -7.4 3.9z', { fill: '#c86a18', opacity: 0.55 }),
    path('M-5.6 -1.4h3.6', { stroke: '#ffffff', sw: 1.2, opacity: 0.85 }),
  ], 'translate(-1 -22.6) rotate(-6)');
}

/**
 * Mr Bellows with his cap off (staging for TURBO HAIR, spec §6.12d): his
 * cast's talk frame with the open hand up (frame 1), the cap moved from his
 * head into that hand, and the orange capsule on his shiny bald head. Shown
 * over his actor (which is hidden meanwhile) for a moment.
 */
export const CAP_OFF = { x: 456, y: 196, w: 140, h: 152 };
export function capOffArt(withCapsule = true): string {
  let art = BELLOWS_ACTOR.draw('front', 'talk', 1);
  const m = /<g transform="rotate\(9 0 -16\)">[\s\S]*?<\/g>/.exec(art);
  let cap = '';
  if (m) {
    art = art.replace(m[0], withCapsule ? capsuleOnHead() : shine());
    cap = group(m[0], 'translate(86 52) rotate(-24) translate(0 12)');
  }
  return cut(CAP_OFF.x, CAP_OFF.y, group(art + cap, `translate(${BELLOWS_FRAME.x} ${BELLOWS_FRAME.y}) scale(${BELLOWS_K})`));
}

/** The shine on his bald head ("My head is SHINY", spec §6.12b): a white
 *  highlight and a four-pointed twinkle (frame coordinates, as the cap's). */
function shine(): string {
  const star = (x: number, y: number, r: number) =>
    path(`M${x} ${y - r}Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y}Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r}Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y}Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}z`, { fill: '#ffffff', stroke: INK, sw: 1 });
  return group([
    path('M-6 -22q4 -3.4 9 -3.4', { stroke: '#ffffff', sw: 2, opacity: 0.75 }),
    circle(6.4, -24.6, 1.1, { fill: '#ffffff', opacity: 0.75 }),
    star(10, -31, 7),
    star(-14, -27, 3.6),
  ]);
}

/**
 * Mr Bellows drinks the flask (staging, spec §6.12c): his forearm comes up
 * from behind the counter (over his hand on his hip), the red tartan flask
 * upside down at his mouth.
 */
export const FLASK_DRINK = { x: 500, y: 220, w: 76, h: 84 };
export function flaskDrinkArt(): string {
  const s: string[] = [];
  const SKIN_B = '#f4c09a';
  const SKIN_B_SH = '#d48f6a';
  // The forearm, the rolled-up sleeve at the counter.
  s.push(tube('M557 300L543 262', SKIN_B, 9));
  s.push(path('M553 296L543 266', { stroke: SKIN_B_SH, sw: 2.4, opacity: 0.6 }));
  s.push(inked('M548 302l2 -10q8 -2 13 2l-1 9z', '#f7f4ec', 1.6));
  // The flask, upside down, its cup off: the neck at his mouth.
  s.push(group([
    `<clipPath id="mkFlaskClip"><path d="M-9 -9q0 -2 2 -2h14q2 0 2 2v22q0 4 -4 4h-10q-4 0 -4 -4z"/></clipPath>`,
    path('M-9 -9q0 -2 2 -2h14q2 0 2 2v22q0 4 -4 4h-10q-4 0 -4 -4z', { fill: '#d8352a' }),
    group([
      path('M-12 -4h24M-12 8h24', { stroke: '#1e3a5a', sw: 3.4, opacity: 0.75 }),
      path('M-4 -14v32M5 -14v32', { stroke: '#1e3a5a', sw: 3.4, opacity: 0.6 }),
      path('M-12 1h24M-12 13h24M0 -14v32', { stroke: '#ffd34a', sw: 0.9, opacity: 0.85 }),
      path('M3 -12h8v32h-8z', { fill: '#7a1a14', opacity: 0.35 }),
    ], undefined, 'clip-path="url(#mkFlaskClip)"'),
    path('M-9 -9q0 -2 2 -2h14q2 0 2 2v22q0 4 -4 4h-10q-4 0 -4 -4z', { stroke: INK, sw: 1.8 }),
    inked('M-5 -11v-5h10v5z', '#c8ccd4', 1.4),
    path('M-6 -6v14', { stroke: '#ffffff', sw: 1.4, opacity: 0.45 }),
  ], 'translate(537 252) rotate(-148)'));
  // His fist round the flask.
  s.push(inked('M534 260q-2 -8 6 -9q7 0 7 7q0 6 -7 6q-5 0 -6 -4z', SKIN_B, 1.6));
  s.push(path('M536 254q4 -1 7 1M535 258q4 -1 8 1', { stroke: SKIN_B_SH, sw: 1 }));
  return cut(FLASK_DRINK.x, FLASK_DRINK.y, s.join(''));
}

/** Grandma's pink watering can, held up by its handle (staging for the one
 *  drop, spec §6.12e). The handle's grip is at `CAN_GRIP`, the spout's tip at
 *  `CAN_TIP` (layer coordinates). */
export const CAN = { w: 76, h: 54 };
export const CAN_GRIP = { x: 22, y: 12 };
export const CAN_TIP = { x: 72, y: 6 };
export function canArt(): string {
  const PINK = '#f27aa8';
  const PINK_SH = '#d0588a';
  const s: string[] = [];
  s.push(tube('M40 34L68 10', PINK, 4.6));
  s.push(inked('M64 9l7 -6l5 8l-7 4z', PINK_SH, 1.6));
  s.push(path('M71 4l3 6', { stroke: '#fbd0e0', sw: 1.2 }));
  s.push(tube('M10 22Q16 2 36 18', PINK, 4.4));
  s.push(inked('M6 22h32l3 24q0 4 -4 4h-30q-4 0 -4 -4z', PINK, 2.2));
  s.push(path('M28 22h10l3 24q0 4 -4 4h-7z', { fill: PINK_SH, opacity: 0.7 }));
  s.push(ellipse(21, 22, 15, 3, { fill: '#fbd0e0', stroke: INK, sw: 1.4 }));
  for (const [x, y] of [[12, 30], [20, 36], [29, 30], [13, 42], [23, 45], [32, 40]] as Pt[]) s.push(circle(x, y, 2.2, { fill: '#ffffff' }));
  s.push(path('M10 26v18', { stroke: '#ffffff', sw: 1.8, opacity: 0.5 }));
  return s.join('');
}

/** One drop of water (staging): its bottom at the layer's bottom middle. */
export const DROP = { w: 12, h: 16 };
export function dropArt(): string {
  return path('M6 2q6 8 4.6 11q-1.4 2.6 -4.6 2.6q-3.2 0 -4.6 -2.6q-1.4 -3 4.6 -11z', { fill: '#8ad0f0', stroke: INK, sw: 1.4 }) + path('M4.4 9q-0.8 2 0.4 3.4', { stroke: '#ffffff', sw: 1.2 });
}

/** The street clock at 9:30 (chapter 3). */
export function clockC3Art(): string {
  return clockFaceArt(9, 30);
}

/** A small slate with a price in chalk, stuck in the fruit. */
function slateTag(x: number, y: number, t: string): string {
  return path(`M${x} ${y + 12}v10`, { stroke: '#8a6a3a', sw: 1.4 }) + inked(`M${x - 13} ${y}h26v13h-26z`, '#a8743c', 1.2) + rect(x - 11, y + 2, 22, 9, { fill: '#2e3a36' }) + text(x, y + 9.6, t, { size: 8, fill: '#f8f6ee', family: HAND, weight: 700 });
}

/** A crate of oranges on the bags shelf (chapter 3, where the peanut bags
 *  stood), with a "75p" slate. */
export const ORANGES = { x: 570, y: 236, w: 90, h: 56 };
export function orangesArt(): string {
  const s: string[] = [];
  const x = 578;
  const w = 72;
  const bottom = 289;
  s.push(inked(`M${x} ${bottom}L${x + 4} ${bottom - 22}H${x + w - 4}L${x + w} ${bottom}Z`, '#c89458', 2));
  s.push(path(`M${x + 2} ${bottom - 9}H${x + w - 2}`, { stroke: '#8a5a2a', sw: 1.4 }));
  s.push(path(`M${x + w - 14} ${bottom - 22}H${x + w - 4}L${x + w} ${bottom}H${x + w - 12}Z`, { fill: '#5a3018', opacity: 0.2 }));
  const r = rng(75);
  for (let row = 0; row < 3; row++) {
    const n = 5 - row;
    for (let c = 0; c < n; c++) {
      const ox = x + 12 + c * 12 + row * 6 + (r() - 0.5) * 2;
      const oy = bottom - 24 - row * 8 + (r() - 0.5) * 2;
      s.push(circle(ox, oy, 6.6, { fill: '#f28a2a', stroke: INK, sw: 1.3 }));
      s.push(path(`M${ox + 2} ${oy - 5}a6 6 0 0 1 3 8`, { stroke: '#c8641a', sw: 1.6, opacity: 0.7 }));
      s.push(circle(ox - 2.2, oy - 2.2, 1.8, { fill: '#ffd0a0' }));
      s.push(circle(ox + 0.6, oy - 6, 0.9, { fill: '#5a7a2a' }));
    }
  }
  s.push(path(`M${x + 50} ${bottom - 46}q6 -6 12 -2q-6 4 -12 2z`, { fill: '#5aa83a', stroke: INK, sw: 1 }));
  s.push(slateTag(x + w / 2 + 2, bottom - 58, '75p'));
  return cut(ORANGES.x, ORANGES.y, s.join(''));
}

/** The A-frame price board on the pavement at the stall's left end, in front
 *  of the clock's post, in chalk; the chalk on its ledge until Kit has it.
 *  Big enough to read (and left of where Kit stands to talk to Mr Bellows):
 *  one line per fruit, the name on the left, the price on the right. */
export const CHALKBOARD = { x: 246, y: 284, w: 104, h: 70 };
export function chalkboardArt(withChalk: boolean): string {
  const s: string[] = [];
  const x0 = 254;
  const x1 = 344;
  const top = 290;
  const foot = MK.pave + 10;
  const cx = (x0 + x1) / 2;
  s.push(shadow(cx, foot, 46, 3.8, 0.25));
  // The back legs, then the front frame.
  const legs = `M${x0 + 10} ${top}L${x0 + 2} ${foot}M${x1 - 10} ${top}L${x1 - 2} ${foot}`;
  s.push(path(legs, { stroke: INK, sw: 4.6 }) + path(legs, { stroke: '#7a5232', sw: 2.6 }));
  s.push(inked(`M${x0} ${foot}L${x0 + 4} ${top}H${x1 - 4}L${x1} ${foot}h-5L${x1 - 7} ${top + 6}H${x0 + 7}L${x0 + 5} ${foot}z`, '#a8743c', 2));
  // The slate, with a light smear of old chalk and a shade on its right.
  s.push(inked(`M${x0 + 5} ${top + 3}H${x1 - 5}L${x1 - 4} ${top + 44}H${x0 + 4}z`, '#2e3a36', 1.8));
  s.push(path(`M${x1 - 16} ${top + 4}H${x1 - 6}L${x1 - 5} ${top + 43}H${x1 - 14}z`, { fill: '#000000', opacity: 0.16 }));
  s.push(path(`M${x0 + 12} ${top + 41}q22 -3 40 0`, { stroke: '#ffffff', sw: 1.2, opacity: 0.12 }));
  const chalk = { size: 9, fill: '#f8f6ee', family: HAND, weight: 700 } as const;
  const row = (y: number, name: string, price: string, fill: string = chalk.fill) =>
    text(x0 + 10, y, name, { ...chalk, fill, anchor: 'start' }) + text(x1 - 10, y, price, { ...chalk, fill, anchor: 'end' });
  s.push(row(top + 14, 'BANANAS', '20p'));
  s.push(row(top + 26, 'APPLES', '50p'));
  s.push(row(top + 38, 'ORANGES', '75p', '#ffe680'));
  // The ledge, and the chalk on it.
  s.push(inked(`M${x0 + 2} ${top + 44}h${x1 - x0 - 4}v4.4h-${x1 - x0 - 4}z`, '#c89458', 1.3));
  if (withChalk) s.push(group(inked('M0 0h13v-3.8h-13z', '#ffffff', 1.2) + path('M1.2 -2.6h8.4', { stroke: '#e0dccc', sw: 0.9 }), `translate(${x0 + 12} ${top + 44.6}) rotate(-4)`));
  return cut(CHALKBOARD.x, CHALKBOARD.y, s.join(''));
}

/** "SOLD OUT. STILL.": the chapter-2 cardboard sign over the chalkboard,
 *  and a strip of paper taped under it. */
export const SOLDOUT3 = { x: 572, y: 170, w: 160, h: 76 };
export function soldout3Art(): string {
  const strip = group([
    inked('M-26 -8h52l-1 16h-50z', '#fffbe8', 1.6),
    rect(-30, -11, 10, 5, { fill: '#f4ecc8', opacity: 0.85 }, 1),
    rect(20, -11, 10, 5, { fill: '#f4ecc8', opacity: 0.85 }, 1),
    text(0, 5, 'STILL.', { size: 12, fill: '#d8322a', family: HAND, weight: 700, spacing: 1 }),
  ], 'translate(42 30) rotate(7)');
  return cut(SOLDOUT3.x, SOLDOUT3.y, soldOutCard(strip));
}

/** A paper sign in the toy shop window: a child's drawing of a big blue
 *  elephant, "LOST: BIG BLUE ELEPHANT". */
export const TOY_SIGN = { x: 794, y: 164, w: 84, h: 82 };
export function toySignArt(): string {
  const crayon = (d: string, col: string, w = 1.8) => path(d, { stroke: col, sw: w });
  const s: string[] = [];
  s.push(path('M3 3h64l-1 66h-63z', { fill: '#5a3a20', opacity: 0.18 }));
  s.push(inked('M0 0h64l-1 66h-63z', '#ffffff', 1.6));
  s.push(rect(-4, -3, 14, 6, { fill: '#f4ecc8', opacity: 0.9 }, 1) + rect(54, -3, 14, 6, { fill: '#f4ecc8', opacity: 0.9 }, 1));
  s.push(text(32, 12, 'LOST:', { size: 10, fill: '#d8322a', family: HAND, weight: 700 }));
  // The elephant, in blue crayon: big body, trunk, ear, four legs, a smile.
  s.push(path('M14 44q-2 -16 16 -18q14 -1 18 8q4 -8 10 -2q-6 4 -8 10q2 6 -4 8h-30q-4 -2 -2 -6z', { fill: '#7ab4ff', opacity: 0.55 }));
  s.push(crayon('M14 44q-2 -16 16 -18q14 -1 18 8q2 6 -2 12h-30q-4 -2 -2 -2z', '#2a62b8'));
  s.push(crayon('M48 34q6 -8 10 -2q2 6 -4 12', '#2a62b8'));
  s.push(crayon('M30 30q-6 4 -2 10q6 2 6 -6', '#2a62b8', 1.4));
  s.push(crayon('M18 46v6M24 46v7M38 46v7M44 46v6', '#2a62b8', 2.2));
  s.push(circle(42, 34, 1.4, { fill: INK }) + crayon('M39 39q3 2 6 0', INK, 1));
  s.push(text(32, 62, 'BIG BLUE ELEPHANT', { size: 6, fill: '#d8322a', family: HAND, weight: 700 }));
  return cut(TOY_SIGN.x, TOY_SIGN.y, group(s, 'translate(800 170) rotate(-4)'));
}

/** Three people on the bridge (chapter 3), facing us, their hands on their
 *  ears; one wears a tea cosy as a hat. The parapet in front of their legs. */
export function earPeopleArt(): string {
  const s: string[] = [];
  const { deck } = bridgePath();
  const people: Array<[number, string, string, boolean]> = [
    [1136, '#3a5a8a', '#8a5a2a', false],
    [1170, '#c87ab0', '#e8e0d0', true],
    [1206, '#5a8a5a', '#2a1a12', false],
  ];
  people.forEach(([x, coat, hair, cosy], k) => {
    const top = deck(x);
    const skin = SKIN[(k + 1) % SKIN.length];
    const sy = top - 16;
    const hy = sy - 9;
    s.push(inked(`M${x - 10} ${top + 6}L${x - 9} ${sy}Q${x} ${sy - 4} ${x + 9} ${sy}L${x + 10} ${top + 6}Z`, coat, 1.6));
    // Elbows out, the hands on the ears.
    for (const sg of [-1, 1]) {
      const d = `M${x + sg * 8} ${sy + 3}L${x + sg * 16} ${sy - 4}L${x + sg * 8.4} ${hy}`;
      s.push(path(d, { stroke: INK, sw: 4.6 }) + path(d, { stroke: coat, sw: 2.6 }));
    }
    s.push(circle(x, hy, 7, { fill: skin, stroke: INK, sw: 1.4 }));
    for (const sg of [-1, 1]) s.push(circle(x + sg * 7.6, hy, 2.6, { fill: skin, stroke: INK, sw: 1 }));
    // Eyes squeezed shut, a wobbly grimace.
    s.push(path(`M${x - 4.4} ${hy - 1.6}l2.4 1l-2.4 1M${x + 4.4} ${hy - 1.6}l-2.4 1l2.4 1`, { stroke: INK, sw: 0.9 }));
    s.push(path(`M${x - 3} ${hy + 3.6}l1.5 -1l1.5 1l1.5 -1l1.5 1`, { stroke: INK, sw: 0.9 }));
    if (cosy) {
      // The tea cosy: knitted, striped, a pompom, and a hole for the spout.
      s.push(inked(`M${x - 9} ${hy - 3}q0 -12 9 -12q9 0 9 12z`, '#e8602a', 1.2));
      s.push(path(`M${x - 8} ${hy - 7}h16M${x - 6} ${hy - 11}h12`, { stroke: '#ffd84a', sw: 1.4 }));
      s.push(ellipse(x + 6, hy - 6, 1.6, 2, { fill: '#5a3a20', stroke: INK, sw: 0.6 }));
      s.push(circle(x, hy - 16, 2.6, { fill: '#ffd84a', stroke: INK, sw: 0.8 }));
    } else {
      s.push(path(`M${x - 7} ${hy - 2}q7 -10 14 0q-7 -3 -14 0z`, { fill: hair, stroke: INK, sw: 1 }));
    }
  });
  s.push(parapet(MK.bridge.x0 + 6, MK.bridge.x1 - 6));
  return defs(bricks('mkBridgeBrick3', '#c06a4c', '#e2a888', '#7a2a1c')) + s.join('');
}

/**
 * The flower seller behind her buckets (chapter 3), her hands pressed on her
 * ears, eyes shut: the plant's song is too much. On her head a tea cosy.
 * The buckets are drawn again in front of her.
 */
export const FLOWER_LADY = { x: 710, y: 214, w: 84, h: 140 };
export function flowerLadyArt(): string {
  const s: string[] = [];
  const x = 752;
  const y = MK.pave - 4;
  const skin = SKIN[0];
  const sh = y - 76;
  const hy = sh - 15;
  // Legs (mostly behind the buckets), skirt, cardigan, green apron.
  s.push(inked(`M${x - 8} ${y}V${y - 30}h7V${y}z`, '#5a4a5a', 1.4) + inked(`M${x + 1} ${y}V${y - 30}h7V${y}z`, '#5a4a5a', 1.4));
  s.push(inked(`M${x - 17} ${y - 26}L${x - 13} ${sh + 4}Q${x} ${sh - 4} ${x + 13} ${sh + 4}L${x + 17} ${y - 26}Q${x} ${y - 20} ${x - 17} ${y - 26}Z`, '#9a7ac8', 2));
  s.push(path(`M${x + 4} ${sh + 2}Q${x + 12} ${sh + 4} ${x + 13} ${sh + 6}L${x + 17} ${y - 26}Q${x + 10} ${y - 23} ${x + 6} ${y - 23}Z`, { fill: '#5a3a8a', opacity: 0.35 }));
  s.push(inked(`M${x - 10} ${sh + 22}h20l2 ${y - 30 - sh - 18}h-24z`, '#4aa84a', 1.6));
  s.push(path(`M${x - 10} ${sh + 22}l-4 -16M${x + 10} ${sh + 22}l4 -16`, { stroke: '#2f7a3a', sw: 1.6 }));
  s.push(inked(`M${x - 5} ${sh + 30}h10v7h-10z`, '#3a8a3a', 1));
  // Arms bent up, elbows out, hands on her ears.
  for (const sg of [-1, 1]) {
    const d = `M${x + sg * 11} ${sh + 6}L${x + sg * 22} ${sh - 6}L${x + sg * 11} ${hy - 1}`;
    s.push(path(d, { stroke: INK, sw: 8 }) + path(d, { stroke: '#9a7ac8', sw: 5 }));
    s.push(circle(x + sg * 10.6, hy - 1, 4, { fill: skin, stroke: INK, sw: 1.2 }));
  }
  // Head: eyes squeezed shut, a wobbly grimace, round cheeks.
  s.push(rect(x - 3, sh - 6, 6, 7, { fill: skin, stroke: INK, sw: 1 }));
  s.push(ellipse(x, hy, 9, 10, { fill: skin, stroke: INK, sw: 1.6 }));
  s.push(ellipse(x - 5, hy + 3, 2.6, 1.8, { fill: '#ea6a64', opacity: 0.6 }) + ellipse(x + 5, hy + 3, 2.6, 1.8, { fill: '#ea6a64', opacity: 0.6 }));
  s.push(path(`M${x - 6} ${hy - 2}l3 1.4l-3 1.4M${x + 6} ${hy - 2}l-3 1.4l3 1.4`, { stroke: INK, sw: 1.2 }));
  s.push(path(`M${x - 4} ${hy + 5.6}l2 -1.4l2 1.4l2 -1.4l2 1.4`, { stroke: INK, sw: 1.1 }));
  s.push(path(`M${x + 1} ${hy - 1}q3 3 -1 4`, { stroke: INK, sw: 1 }));
  // The tea cosy: knitted, striped, a pompom; a hole for the spout with a curl of hair.
  s.push(inked(`M${x - 11} ${hy - 4}q0 -16 11 -16q11 0 11 16q-11 3 -22 0z`, '#e8602a', 1.6));
  s.push(path(`M${x - 10} ${hy - 9}h20M${x - 8} ${hy - 14}h16`, { stroke: '#ffd84a', sw: 1.8 }));
  s.push(path(`M${x - 6} ${hy - 6}v-3M${x - 2} ${hy - 6}v-3M${x + 2} ${hy - 6}v-3`, { stroke: '#b8401a', sw: 0.8 }));
  s.push(ellipse(x + 7.6, hy - 9, 2.2, 2.8, { fill: '#5a3a20', stroke: INK, sw: 0.8 }));
  s.push(path(`M${x + 8} ${hy - 9}q4 -4 2 -7`, { stroke: '#6a4a2a', sw: 1.4 }));
  s.push(circle(x, hy - 21, 3.4, { fill: '#ffd84a', stroke: INK, sw: 1 }));
  // Her buckets again, in front of her.
  s.push(flowers());
  return cut(FLOWER_LADY.x, FLOWER_LADY.y, s.join(''));
}

/**
 * Chapter 3: a new paper sign taped over the station's "CLOSED TODAY." (spec
 * §2.6: the Underground is closed on Saturdays too).
 */
export const SAT_SIGN = { x: 1232, y: 206, w: 88, h: 54 };
export function saturdaySignArt(): string {
  const cx = MK.station.x + 38 + 74 / 2 + 4;
  const cy = MK.station.y + 60;
  return cut(SAT_SIGN.x, SAT_SIGN.y, group([
    shadow(2, 18, 36, 3, 0.18),
    inked('M-38 -18h76l-1 36h-74z', '#fffbe6', 1.4),
    rect(-31, -21, 11, 5, { fill: '#e8e0b0', opacity: 0.9 }),
    rect(20, -21, 11, 5, { fill: '#e8e0b0', opacity: 0.9 }),
    text(0, -6, 'CLOSED ON', { size: 7.6, fill: '#d8322a', family: HAND, weight: 700 }),
    text(0, 4, 'SATURDAYS.', { size: 7.6, fill: '#d8322a', family: HAND, weight: 700 }),
    text(0, 14.5, 'SORRY!', { size: 8.6, fill: '#2a2030', family: HAND, weight: 700 }),
  ], `translate(${cx} ${cy}) rotate(3)`));
}
