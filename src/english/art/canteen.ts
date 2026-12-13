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
  rect,
  rng,
  text,
  vignette,
  wobble,
  type Pt,
} from '../../game/art/toon';

/**
 * Hilltop School's canteen at twenty to nine: the Breakfast Club. Pale green
 * tiles, orange trays, warm yellow lamps. Left to right: the glass front onto
 * the schoolyard with its door, the serving counter with two steaming pots of
 * beans and a wobbly tower of bean tins, the school rules, the long tables
 * under a hand-painted banner (a group of children at the far table, the new
 * girl alone at the near one), a water jug on a side table, the noticeboard,
 * the lost-property box, the clock, and the door to the classroom with a
 * bench in front of it.
 *
 * The schoolyard behind the glass is its own layer under the backdrop (Mum's
 * bus drives off in it). What moves or changes is a small layer of its own:
 * the tin tower, the steam, the near table (an occluder), the juice box, the
 * fifth rule, a child's head, a paper on the noticeboard, the clock's second
 * hand. All functions draw in room coordinates (960×450) unless they say so.
 */

export const CT = {
  w: 960,
  h: 450,
  /** Where the back wall meets the floor. */
  base: 340,
  ceil: 24,
  /** The glass front onto the schoolyard and its door leaf. */
  glass: { x0: 0, x1: 128, top: 30 },
  yardDoor: { x: 16, y: 160, w: 94 },
  counter: { x0: 120, x1: 382, top: 286, front: 296, foot: 352 },
  pots: [150, 202],
  tins: { x: 290, y: 170, w: 112, h: 186 },
  menu: { x: 150, y: 74, w: 190, h: 94 },
  rules: { x: 382, y: 92, w: 90, h: 160 },
  banner: { x0: 484, x1: 724, y: 48 },
  farTable: { x0: 604, x1: 704, top: 298 },
  /** The painted children at the far table (smaller: they are further back),
   *  well away from Wanda, who sits alone at the left end of the long table. */
  kids: { x0: 606, x1: 698, xs: [622, 652, 682], scale: 0.8 },
  table: { x0: 400, x1: 700, back: 330, front: 356, feet: 405 },
  wanda: { x: 474, y: 368 },
  /** Her juice box stands on the table in front of her (she faces left). */
  juice: { x: 424, y: 350 },
  sideTable: { x0: 698, x1: 746, top: 296 },
  board: { x: 752, y: 116, w: 84, h: 98 },
  lost: { x: 758, y: 306, w: 62, h: 46 },
  clock: { x: 794, y: 70, r: 24 },
  door: { x: 864, y: 160, w: 82 },
  bench: { x0: 820, x1: 942, seat: 370, feet: 398 },
};

const n1 = (v: number) => Math.round(v * 10) / 10;

// ---- palette ------------------------------------------------------------------------

const TILE = '#cfe8d5';
const TILE_LOW = '#b9dcc3';
const GROUT = '#9fc4aa';
const STEEL = '#cdd3db';
const STEEL_DARK = '#8e97a3';
const STEEL_LIGHT = '#eef2f6';
const ORANGE = '#f08a2c';
const ORANGE_DARK = '#c4601a';
const WOOD = '#d9a35e';
const WOOD_DARK = '#a8703a';
const WOOD_LIGHT = '#f0c888';
const NAVY = '#2b3a67';
const NAVY_DARK = '#1c2748';
const BEAN = '#e0682a';
const LAMP = '#ffcf4a';
const PAPER = '#fbf6e6';
/** Handwriting on notes (SVG-as-image can't load web fonts: never fall back to a serif). */
const HAND = "'Comic Sans MS', 'Trebuchet MS', sans-serif";

/** The glass panes of the front: the schoolyard layer shows through them. */
const PANES: Array<[number, number, number, number]> = [
  [9, 38, 54, 108],
  [67, 38, 52, 108],
  [27, 172, 72, 150],
];
const SEE_THROUGH = PANES.map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h${-w}z`).join('');

// ---- the schoolyard behind the glass ---------------------------------------------------

/** Sky, the school's far wing, a tree, the road with the bus stop (seen
 *  through the two high windows: Mum's bus waits there in the intro), the
 *  railings and the tarmac with a hopscotch (seen through the door). Only
 *  the strip behind the glass is ever seen. */
export function yardView(): string {
  const s: string[] = [];
  s.push(defs(linear('ctSky', 0, 0, 0, 110, [[0, '#7cc4f0'], [0.7, '#c4e8fa'], [1, '#eaf7fd']])));
  s.push(rect(0, 0, 140, 340, { fill: 'url(#ctSky)' }));
  s.push(path(puff(40, 50, 26, 9, 6, 3), { fill: '#ffffff', opacity: 0.9 }));
  s.push(path(puff(110, 44, 18, 7, 5, 8), { fill: '#ffffff', opacity: 0.8 }));
  // The school's far wing: red brick, white windows, a slate roof.
  s.push(inked(poly([[-10, 66], [150, 62], [150, 106], [-10, 106]]), '#c8543a', 2));
  s.push(inked(poly([[-10, 66], [150, 62], [150, 54], [-10, 58]]), '#5a5a6a', 2));
  const r = rng(12);
  for (let by = 70; by < 104; by += 6) {
    for (let bx = -8 + ((by / 6) % 2) * 6; bx < 150; bx += 12) {
      s.push(path(`M${bx} ${by}h10`, { stroke: '#a83e2a', sw: 0.8, opacity: 0.4 + r() * 0.3 }));
    }
  }
  for (const wx of [4, 46, 88]) {
    s.push(rect(wx, 72, 24, 20, { fill: '#cfe6f2', stroke: '#f4f4f0', sw: 2.4 }));
    s.push(path(`M${wx + 12} 72v20M${wx} 82h24`, { stroke: '#f4f4f0', sw: 1.6 }));
  }
  // A tree in front of it.
  s.push(inked('M118 108v-28q2 -5 5 0v28z', '#7a4a2a', 1.6));
  s.push(inked(puff(121, 70, 22, 18, 7, 21), '#5aa83a', 2));
  s.push(path(puff(115, 64, 13, 10, 6, 22), { fill: '#7cc456', opacity: 0.9 }));
  // The road where the buses go, and the kerb.
  s.push(rect(-10, 104, 160, 20, { fill: '#6f6a78' }));
  s.push(path('M-10 114h160', { stroke: '#f4f0e0', sw: 1.4, extra: 'stroke-dasharray="10 8"' }));
  s.push(rect(-10, 124, 160, 6, { fill: '#c8c4cc', stroke: '#8a8592', sw: 1 }));
  // The bus stop: a pole with its red roundel.
  s.push(path('M14 126V78', { stroke: INK, sw: 3.4 }) + path('M14 126V78', { stroke: '#c8ccd4', sw: 1.8 }));
  s.push(circle(14, 76, 7, { fill: '#ffffff', stroke: '#d8322a', sw: 2.6 }) + circle(14, 76, 8.6, { stroke: INK, sw: 1 }));
  s.push(rect(5, 74, 18, 4.4, { fill: '#2b3a67' }) + text(14, 77.4, 'BUS', { size: 3.6, fill: '#ffffff', weight: 900 }));
  // The railings.
  s.push(path('M-10 134h160M-10 146h160', { stroke: INK, sw: 3 }));
  s.push(path('M-10 134h160M-10 146h160', { stroke: '#3a7a52', sw: 1.6 }));
  for (let x = -6; x < 150; x += 9) s.push(path(`M${x} 152V130l2 -4l2 4`, { stroke: '#3a7a52', sw: 1.8 }));
  // Tarmac with a chalk sun, a painted hopscotch and a forgotten football.
  s.push(rect(-10, 152, 160, 200, { fill: '#9a95a0' }));
  s.push(path('M-10 152h160', { stroke: '#6f6a78', sw: 2 }));
  s.push(circle(46, 214, 8, { stroke: '#fff3a0', sw: 1.6 }));
  s.push(path('M46 202v-4M46 230v-4M34 214h-4M62 214h-4M37 205l-3 -3M55 205l3 -3M37 223l-3 3M55 223l3 3', { stroke: '#fff3a0', sw: 1.4 }));
  s.push(ellipse(84, 236, 12, 4, { fill: '#b8d8ec', opacity: 0.7 }));
  const hop: Array<[number, number, string]> = [[24, 262, '1'], [44, 262, '2'], [34, 282, '3'], [24, 304, '4'], [44, 304, '5']];
  for (const [hx, hy, num] of hop) {
    s.push(rect(hx, hy, 20, 20, { stroke: '#fff3a0', sw: 2 }));
    s.push(text(hx + 10, hy + 15, num, { size: 12, fill: '#fff3a0', weight: 700 }));
  }
  s.push(circle(92, 300, 9, { fill: '#f4f4f0', stroke: INK, sw: 1.6 }));
  s.push(path('M88 296l4 3l4 -3l-1 5h-6z', { fill: INK }));
  // Morning sun on the yard.
  s.push(glow('ctYardSun', 30, 120, 140, '#fff6c8', 0.5, 120));
  return s.join('');
}

/** Mum's bus 30 at the stop across the road, seen through the high windows
 *  (layer coordinates; drawn 120×58, shown at three quarters). Mum is the
 *  driver: a cap, Kit's orange curls, and a hand waving out of the window. */
export const BUS = { x: 22, y: 78, w: 90, h: 44 };
export function bus(): string {
  const s: string[] = [];
  s.push(ellipse(60, 54, 56, 3, { fill: '#000000', opacity: 0.25 }));
  s.push(inked(wobble([[6, 50], [6, 10], [12, 4], [114, 4], [116, 50]], { seed: 9, wobble: 0.8 }), '#d8322a', 2.2));
  s.push(path('M8 26H115', { stroke: '#f4e8c8', sw: 3 }));
  // Upper and lower deck windows, with a passenger or two.
  for (let k = 0; k < 6; k++) s.push(rect(26 + k * 14.5, 9, 11, 12, { fill: '#bfe0f0', stroke: INK, sw: 1 }, 2));
  for (let k = 0; k < 5; k++) s.push(rect(34 + k * 15.5, 30, 12, 12, { fill: '#bfe0f0', stroke: INK, sw: 1 }, 2));
  s.push(circle(46, 17, 3.4, { fill: '#8a5a3c' }) + circle(90, 16, 3.4, { fill: '#e8c860' }) + circle(56, 39, 3.4, { fill: '#3a2a20' }));
  // The driver's window at the front (left): Mum, waving.
  s.push(rect(8, 28, 22, 16, { fill: '#bfe0f0', stroke: INK, sw: 1.2 }, 2));
  s.push(path(puff(19, 36, 7, 6, 6, 4), { fill: ORANGE, stroke: INK, sw: 0.9 }));
  s.push(circle(19, 37.4, 3.6, { fill: '#f6cba2', stroke: INK, sw: 0.6 }));
  s.push(circle(17.8, 37, 0.6, { fill: INK }) + circle(20.4, 37, 0.6, { fill: INK }) + path('M18 39q1.2 1 2.4 0', { stroke: INK, sw: 0.6 }));
  s.push(path('M13.4 32.4h11l-1.4 -3.4h-8.4z', { fill: NAVY, stroke: INK, sw: 0.6 }));
  s.push(path('M9 38l-6 -10', { stroke: INK, sw: 4 }) + path('M9 38l-6 -10', { stroke: NAVY, sw: 2.4 }));
  s.push(circle(2.4, 26, 2.8, { fill: '#f6cba2', stroke: INK, sw: 0.8 }));
  s.push(path('M-2 22l-2 -2M1 20l-0.6 -3M6 21l1.4 -2.6', { stroke: INK, sw: 0.8 }));
  // The number, big on the front.
  s.push(rect(9, 7, 16, 14, { fill: '#1e1424', stroke: INK, sw: 1 }, 2));
  s.push(text(17, 18, '30', { size: 10, fill: '#ffd34a' }));
  // Wheels.
  for (const wx of [26, 96]) s.push(circle(wx, 50, 6, { fill: '#2a2430', stroke: INK, sw: 1.4 }) + circle(wx, 50, 2.4, { fill: '#c8ccd4' }));
  return group(s.join(''), 'translate(3 0) scale(0.75)');
}

// ---- the canteen ------------------------------------------------------------------------

/** The tiled back wall, the ceiling and its edge. */
function wall(): string {
  const s: string[] = [];
  const B = CT.base;
  s.push(rect(0, 0, 960, B + 4, { fill: 'url(#ctWall)' }));
  // Lower tiles a shade deeper, under a band of orange and green.
  s.push(rect(0, 236, 960, B - 236, { fill: TILE_LOW, opacity: 0.55 }));
  const r = rng(3);
  // A few tiles a touch lighter or darker: hand-laid, not printed.
  for (let k = 0; k < 140; k++) {
    const tx = Math.floor(r() * 40) * 24;
    const ty = 24 + Math.floor(r() * 13) * 24;
    s.push(rect(tx, ty, 24, 24, { fill: r() < 0.5 ? '#e6f4e9' : '#a9d0b4', opacity: 0.35 }));
  }
  let grout = '';
  for (let y = 48; y < B; y += 24) grout += `M0 ${y}H960`;
  for (let x = 24; x < 960; x += 24) grout += `M${x} ${CT.ceil}V${B}`;
  s.push(path(grout, { stroke: GROUT, sw: 1.1, opacity: 0.8 }));
  // A soft highlight on each tile's top edge, under the lamps mostly.
  let hi = '';
  for (let y = 49.5; y < B; y += 24) hi += `M0 ${y}H960`;
  s.push(path(hi, { stroke: '#f2fbf4', sw: 1, opacity: 0.5 }));
  // The band: orange and green tiles at hip height.
  for (let x = 0; x < 960; x += 24) {
    s.push(rect(x, 228, 24, 10, { fill: (x / 24) % 2 ? ORANGE : '#5fae7c', stroke: GROUT, sw: 0.8 }));
  }
  s.push(path('M0 228H960M0 238H960', { stroke: '#4a8a62', sw: 1.2 }));
  // Two chipped tiles and a crack.
  s.push(path('M342 108l6 -3l3 5l-5 4z', { fill: '#f4faf5', stroke: GROUT, sw: 0.8 }));
  s.push(path('M650 196l8 6l-2 8l7 6', { stroke: '#7aa888', sw: 1 }));
  // The skirting: dark green.
  s.push(rect(0, B - 10, 960, 10, { fill: '#3f7a56', stroke: INK, sw: 1.6 }));
  s.push(path(`M0 ${B - 8}H960`, { stroke: '#6aa882', sw: 1.2, opacity: 0.8 }));
  // The ceiling and its cornice.
  s.push(inked(poly([[-10, -10], [970, -10], [970, CT.ceil], [-10, CT.ceil]]), '#f4ecd4', 2.4));
  s.push(path(`M-10 ${CT.ceil + 4}H970`, { stroke: '#7a9a82', sw: 6, opacity: 0.3 }));
  for (let x = 40; x < 960; x += 120) s.push(path(`M${x} 6h60`, { stroke: '#e0d6b8', sw: 2, opacity: 0.8 }));
  return s.join('');
}

/** The glass front onto the schoolyard: two big panes and the door. */
function glassFront(): string {
  const s: string[] = [];
  const { x0, x1, top } = CT.glass;
  const B = CT.base;
  const d = CT.yardDoor;
  // Frame: aluminium, with the panes cut out.
  s.push(path(`M${x0} ${top}H${x1}V${B}H${x0}Z ${SEE_THROUGH}`, { fill: '#c9ced6', stroke: INK, sw: 2.6, extra: 'fill-rule="evenodd"' }));
  s.push(path(`M${x1 - 3} ${top + 2}V${B}`, { stroke: '#8e97a3', sw: 3 }));
  s.push(path(`M${x0 + 2} ${top + 3}H${x1 - 4}`, { stroke: '#f2f5f8', sw: 1.6, opacity: 0.8 }));
  // The door leaf (its own frame inside the front).
  s.push(path(`M${d.x} ${d.y}h${d.w}v${B - d.y}h${-d.w}z M27 172h72v150h-72z`, { fill: '#b4bcc6', stroke: INK, sw: 2.2, extra: 'fill-rule="evenodd"' }));
  // Glass: a cool tint and two reflections each.
  for (const [x, y, w, h] of PANES) {
    s.push(rect(x, y, w, h, { fill: '#cfeaf7', opacity: 0.16 }));
    s.push(path(`M${x + 6} ${y + h * 0.55}l${w * 0.45} ${-h * 0.4}M${x + 12} ${y + h * 0.72}l${w * 0.5} ${-h * 0.45}`, { stroke: '#ffffff', sw: 3, opacity: 0.32 }));
    s.push(rect(x, y, w, h, { stroke: INK, sw: 1.6 }));
  }
  // The push bar, the kick plate, a sticker on the glass.
  s.push(inked('M30 252h66v7h-66z', '#e4e8ee', 1.8));
  s.push(path('M33 254h60', { stroke: '#ffffff', sw: 1.2, opacity: 0.8 }));
  s.push(inked('M24 254h6v4h-6zM96 254h6v4h-6z', '#8e97a3', 1.2));
  s.push(rect(d.x + 2, B - 16, d.w - 4, 14, { fill: '#9aa3ae', stroke: INK, sw: 1.4 }));
  s.push(group([
    circle(0, 0, 13, { fill: '#d8322a', stroke: '#f4f0e0', sw: 2 }),
    circle(0, -2, 5, { fill: '#ffd34a' }),
    path('M0 -10v2M7 -2h-2M-7 -2h2M5 -7l-1.4 1.4M-5 -7l1.4 1.4', { stroke: '#ffd34a', sw: 1.2 }),
    text(0, 8, 'HILLTOP', { size: 4.4, fill: '#ffffff', weight: 900 }),
  ], 'translate(63 200)'));
  // A green sign over the door: the way out to the yard.
  s.push(inked('M36 150h54v10h-54z', '#2f9a5a', 1.4));
  s.push(text(63, 158, 'YARD', { size: 7.5, fill: '#ffffff' }));
  s.push(path('M80 155h6l-2 -2M86 155l-2 2', { stroke: '#ffffff', sw: 1 }));
  return s.join('');
}

/** The floor: big cream and orange tiles running away to the wall. */
function floor(): string {
  const s: string[] = [];
  const B = CT.base;
  const VX = 480;
  const VY = 120;
  const xAt = (x: number, y: number) => VX + ((x - VX) * (y - VY)) / (450 - VY);
  const rows = [B, 348, 358, 370, 385, 403, 425, 452];
  const cols: number[] = [];
  for (let x = -420; x <= 1400; x += 84) cols.push(x);
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < cols.length - 1; j++) {
      const q: Pt[] = [
        [xAt(cols[j], rows[i]), rows[i]],
        [xAt(cols[j + 1], rows[i]), rows[i]],
        [xAt(cols[j + 1], rows[i + 1]), rows[i + 1]],
        [xAt(cols[j], rows[i + 1]), rows[i + 1]],
      ];
      s.push(path(poly(q), { fill: (i + j) % 2 ? '#e3a974' : '#f1e0b8' }));
    }
  }
  let lines = '';
  for (const y of rows) lines += `M-10 ${y}H970`;
  for (const x of cols) lines += `M${n1(xAt(x, B))} ${B}L${n1(xAt(x, 452))} 452`;
  s.push(path(lines, { stroke: '#a8743e', sw: 1, opacity: 0.45 }));
  s.push(rect(-10, B, 980, 120, { fill: 'url(#ctFloorShade)' }));
  // Polish: the lamps and the morning sun on the floor.
  s.push(path('M8 342L120 342L330 452L60 452Z', { fill: '#fff4c8', opacity: 0.22 }));
  s.push(path('M130 342L300 342L520 452L300 452Z', { fill: '#fff4c8', opacity: 0.1 }));
  // The doormat by the yard door.
  s.push(inked(poly([[22, 398], [110, 398], [118, 424], [14, 424]]), '#b88a4a', 1.8));
  s.push(path(poly([[28, 402], [104, 402], [110, 420], [22, 420]]), { stroke: '#8a5e2a', sw: 1.2 }));
  s.push(text(66, 416, 'WELCOME', { size: 8, fill: '#7a4e1e', weight: 900, spacing: 1 }));
  // A dropped bean, a crumb or two, a squashed pea of a bean under the bench.
  for (const [bx, by] of [[268, 388], [610, 432], [742, 372], [176, 420], [884, 432]] as Pt[]) {
    s.push(ellipse(bx, by, 3, 1.8, { fill: BEAN, stroke: INK, sw: 0.8 }));
  }
  return s.join('');
}

/** Warm yellow pendant lamps, their light on the wall. */
function lamps(): string {
  const s: string[] = [];
  for (const [k, lx] of [250, 600, 905].entries()) {
    s.push(glow(`ctLampWall${k}`, lx, 70, 170, '#ffeaa0', 0.32, 120));
    s.push(path(`M${lx} ${CT.ceil}V${CT.ceil + 6}`, { stroke: INK, sw: 2 }));
    s.push(inked(`M${lx - 7} ${CT.ceil + 6}h14v5h-14z`, '#8a6a4a', 1.2));
    s.push(inked(`M${lx - 26} 50Q${lx - 24} ${CT.ceil + 10} ${lx} ${CT.ceil + 10}Q${lx + 24} ${CT.ceil + 10} ${lx + 26} 50Z`, LAMP, 2.4));
    s.push(path(`M${lx - 16} 44Q${lx - 14} ${CT.ceil + 16} ${lx - 2} ${CT.ceil + 14}`, { stroke: '#fff2b0', sw: 3, opacity: 0.8 }));
    s.push(path(`M${lx + 8} ${CT.ceil + 14}Q${lx + 20} ${CT.ceil + 18} ${lx + 22} 46`, { stroke: '#d89a1a', sw: 3, opacity: 0.6 }));
    s.push(ellipse(lx, 50, 26, 4, { fill: '#fff6c8', stroke: INK, sw: 1.8 }));
    s.push(circle(lx, 52, 5, { fill: '#fffbe6', stroke: INK, sw: 1 }));
  }
  return s.join('');
}

/** The menu board over the counter: chalk on a blackboard. */
function menuBoard(): string {
  const { x, y, w, h } = CT.menu;
  const s: string[] = [];
  s.push(path(`M${x + 30} ${y}L${x + w / 2} ${y - 22}L${x + w - 30} ${y}`, { stroke: '#5a4a3a', sw: 1.4 }));
  s.push(circle(x + w / 2, y - 22, 2.4, { fill: '#8a8a94', stroke: INK, sw: 1 }));
  s.push(inked(wobble([[x - 6, y - 6], [x + w + 6, y - 6], [x + w + 6, y + h + 6], [x - 6, y + h + 6]], { seed: 31, wobble: 1 }), WOOD_DARK, 2.4));
  s.push(rect(x, y, w, h, { fill: '#2f3a36', stroke: INK, sw: 1.6 }));
  s.push(path(`M${x + 6} ${y + h - 10}q40 -6 80 2t96 -4`, { stroke: '#ffffff', sw: 6, opacity: 0.05 }));
  const chalk = '#f4f2ea';
  s.push(text(x + w / 2, y + 20, 'MENU', { size: 16, fill: '#ffe066', family: HAND, weight: 700, spacing: 2 }));
  s.push(path(`M${x + 64} ${y + 25}h62`, { stroke: '#ffe066', sw: 1.4, opacity: 0.8 }));
  const rows: Array<[string, string]> = [['MONDAY', 'BEANS'], ['TUESDAY', 'BEANS'], ['WEDNESDAY', 'BEANS +']];
  rows.forEach(([day, food], i) => {
    s.push(text(x + 12, y + 42 + i * 17, day, { size: 10, fill: chalk, anchor: 'start', family: HAND, weight: 700 }));
    s.push(text(x + w - 12, y + 42 + i * 17, food, { size: 10, fill: '#ffb36b', anchor: 'end', family: HAND, weight: 700 }));
  });
  s.push(text(x + w - 12, y + 86, 'MORE BEANS!', { size: 9, fill: '#ffb36b', anchor: 'end', family: HAND, weight: 700 }));
  // Doodles: a bean with a face, a steaming bowl.
  s.push(ellipse(x + 26, y + 82, 9, 5, { stroke: chalk, sw: 1.2 }));
  s.push(circle(x + 23, y + 81, 0.9, { fill: chalk }) + circle(x + 29, y + 81, 0.9, { fill: chalk }));
  s.push(path(`M${x + 23} ${y + 84}q3 2 6 0`, { stroke: chalk, sw: 0.9 }));
  s.push(path(`M${x + 14} ${y + 12}q2 -4 0 -7M${x + 20} ${y + 12}q2 -4 0 -7`, { stroke: chalk, sw: 1, opacity: 0.8 }));
  s.push(path(`M${x + 10} ${y + 13}h14q-1 6 -7 6t-7 -6z`, { stroke: chalk, sw: 1.1 }));
  // A little chalk ledge with a stub.
  s.push(rect(x + 10, y + h + 4, w - 20, 3, { fill: WOOD_LIGHT, stroke: INK, sw: 0.8 }));
  s.push(rect(x + 120, y + h + 1, 8, 3, { fill: '#ffffff', stroke: INK, sw: 0.6 }));
  return s.join('');
}

/** A rail of hanging kitchen tools behind the counter. */
function utensils(): string {
  const s: string[] = [];
  s.push(path('M132 198H286', { stroke: INK, sw: 4 }) + path('M132 198H286', { stroke: STEEL_LIGHT, sw: 2 }));
  s.push(circle(132, 198, 3, { fill: STEEL_DARK, stroke: INK, sw: 1 }) + circle(286, 198, 3, { fill: STEEL_DARK, stroke: INK, sw: 1 }));
  const hook = (x: number) => path(`M${x} 198v4q0 3 -3 3`, { stroke: INK, sw: 1.4 });
  // A ladle, a spatula, a whisk, a sieve, a big spoon, a fish slice.
  s.push(hook(146) + path('M146 205v24', { stroke: INK, sw: 3 }) + path('M146 205v24', { stroke: STEEL, sw: 1.4 }) + inked('M138 229q8 12 16 0z', STEEL, 1.6));
  s.push(hook(170) + path('M170 205v18', { stroke: '#6a3a1e', sw: 3.4 }) + inked('M164 223h12v14h-12z', '#e86a3a', 1.4));
  s.push(hook(194) + path('M194 205v12', { stroke: INK, sw: 3 }) + inked(blob([[194, 216], [201, 226], [194, 240], [187, 226]]), 'none', 1.4) + path('M194 216v24M190 220q4 10 0 18M198 220q-4 10 0 18', { stroke: STEEL_DARK, sw: 1 }));
  s.push(hook(222) + path('M222 205v10', { stroke: INK, sw: 3 }) + circle(222, 224, 10, { fill: '#d8dce4', stroke: INK, sw: 1.6 }) + path('M215 220h14M214 225h16M216 230h12M218 216v16M222 214v20M226 216v16', { stroke: STEEL_DARK, sw: 0.7 }));
  s.push(hook(248) + path('M248 205v18', { stroke: INK, sw: 3 }) + path('M248 205v18', { stroke: STEEL, sw: 1.4 }) + inked('M243 223q5 -2 10 0q0 10 -5 12q-5 -2 -5 -12z', STEEL, 1.4));
  s.push(hook(272) + path('M272 205v14', { stroke: '#6a3a1e', sw: 3.4 }) + inked('M265 219h14l-2 16h-10z', STEEL, 1.4) + path('M268 223v9M272 223v9M276 223v9', { stroke: STEEL_DARK, sw: 0.8 }));
  return s.join('');
}

/** The serving counter: stainless steel, a tray rail, a sneeze guard, two
 *  big pots of beans, orange trays, a basket of apples. */
function counter(): string {
  const s: string[] = [];
  const { x0, x1, top, front, foot } = CT.counter;
  s.push(ellipse((x0 + x1) / 2, foot + 2, (x1 - x0) / 2 + 8, 5, { fill: '#2a3a30', opacity: 0.3 }));
  // Front, brushed steel panels.
  s.push(inked(`M${x0} ${front}H${x1}V${foot}H${x0}Z`, 'url(#ctSteel)', 2.6));
  for (let px = x0 + 52; px < x1; px += 52) s.push(path(`M${px} ${front + 2}V${foot - 10}`, { stroke: STEEL_DARK, sw: 1.4 }));
  const r = rng(41);
  for (let k = 0; k < 40; k++) {
    const bx = x0 + 4 + r() * (x1 - x0 - 8);
    s.push(path(`M${n1(bx)} ${front + 6}v${n1(20 + r() * 20)}`, { stroke: '#ffffff', sw: 0.6, opacity: 0.35 }));
  }
  s.push(rect(x0, foot - 10, x1 - x0, 10, { fill: '#5b6270', stroke: INK, sw: 1.4 }));
  // The tray rail: two tubes on brackets.
  for (let bx = x0 + 14; bx < x1; bx += 62) s.push(inked(`M${bx} ${front + 6}h5l3 14h-5z`, STEEL_DARK, 1));
  for (const ty of [front + 14, front + 21]) s.push(path(`M${x0 - 4} ${ty}H${x1 + 4}`, { stroke: INK, sw: 4.4 }) + path(`M${x0 - 4} ${ty}H${x1 + 4}`, { stroke: STEEL_LIGHT, sw: 2.2 }));
  // The worktop.
  s.push(inked(`M${x0 - 6} ${top}H${x1 + 6}V${front}H${x0 - 6}Z`, '#e3e8ee', 2.4));
  s.push(path(`M${x0 - 4} ${top + 3}H${x1 + 4}`, { stroke: '#ffffff', sw: 1.6, opacity: 0.9 }));
  // A stack of orange trays and a basket of apples, between the pots and
  // the tower of tins.
  const tx = 238;
  for (let k = 0; k < 6; k++) s.push(inked(`M${tx - k * 0.6} ${top - k * 3}h${50 + k * 0.4}l-3 -3h${-44 - k * 0.4}z`, k === 5 ? '#ffa04a' : ORANGE, 1.2));
  s.push(path(`M${tx + 4} ${top - 17}h42`, { stroke: '#ffd09a', sw: 1.2, opacity: 0.8 }));
  s.push(inked(`M${tx + 10} ${top - 18}h30l-4 -12h-22z`, '#c8964a', 1.4));
  for (const [ax, ay] of [[tx + 16, top - 32], [tx + 26, top - 34], [tx + 34, top - 31], [tx + 21, top - 38]] as Pt[]) {
    s.push(circle(ax, ay, 5, { fill: '#d8322a', stroke: INK, sw: 1.2 }) + path(`M${ax - 2} ${ay - 2}q1 -1 3 0`, { stroke: '#ff9a8a', sw: 1 }) + path(`M${ax} ${ay - 5}v-2`, { stroke: '#5a3a1e', sw: 1 }));
  }
  s.push(path(`M${tx + 10} ${top - 24}q15 -8 30 0`, { stroke: '#8a5e2a', sw: 1.4 }));
  // The sneeze guard: a slanted pane on three posts.
  for (const px of [232, 300, 372]) s.push(path(`M${px} ${top}V${top - 28}`, { stroke: INK, sw: 3.4 }) + path(`M${px} ${top}V${top - 28}`, { stroke: STEEL_LIGHT, sw: 1.6 }));
  s.push(path(`M226 ${top - 50}L378 ${top - 50}L376 ${top - 28}L230 ${top - 28}Z`, { fill: '#dff4ff', opacity: 0.28, stroke: INK, sw: 1.6 }));
  s.push(path(`M240 ${top - 34}l20 -12M300 ${top - 34}l14 -10`, { stroke: '#ffffff', sw: 2, opacity: 0.6 }));
  // Two big pots of beans.
  for (const [k, cx] of CT.pots.entries()) {
    const pw = 24;
    const pt = top - 40;
    s.push(ellipse(cx, top - 1, pw + 2, 3, { fill: '#000000', opacity: 0.25 }));
    s.push(inked(`M${cx - pw} ${pt}V${top - 4}Q${cx} ${top + 2} ${cx + pw} ${top - 4}V${pt}Z`, 'url(#ctPot)', 2.4));
    s.push(path(`M${cx - pw + 6} ${pt + 4}V${top - 8}`, { stroke: '#ffffff', sw: 3, opacity: 0.55 }));
    for (const hx of [cx - pw - 6, cx + pw]) s.push(inked(`M${hx} ${pt + 8}h6v5h-6z`, STEEL_DARK, 1.2));
    s.push(ellipse(cx, pt, pw, 5, { fill: '#9aa3ae', stroke: INK, sw: 2 }));
    s.push(ellipse(cx, pt + 1, pw - 3, 3.6, { fill: BEAN }));
    const br = rng(50 + k);
    for (let b = 0; b < 14; b++) {
      const bx = cx - pw + 6 + br() * (pw * 2 - 12);
      const by = pt - 1 + br() * 3.4;
      s.push(ellipse(bx, by, 2, 1.2, { fill: br() < 0.5 ? '#f08a4a' : '#c4501a' }));
    }
    s.push(path(`M${cx - 10} ${pt}q8 -2 16 1`, { stroke: '#ffb070', sw: 1.4, opacity: 0.8 }));
  }
  // The ladle in the second pot.
  s.push(path(`M210 ${top - 42}L236 ${top - 72}`, { stroke: INK, sw: 4 }) + path(`M210 ${top - 42}L236 ${top - 72}`, { stroke: STEEL, sw: 2 }));
  return s.join('');
}

/** SCHOOL RULES: four of them, with pictures (the fifth is a layer). */
function rulesPoster(): string {
  const { x, y, w, h } = CT.rules;
  const s: string[] = [];
  s.push(rect(x + 3, y + 4, w, h, { fill: '#2a4a36', opacity: 0.2 }));
  s.push(inked(wobble([[x, y], [x + w, y + 1], [x + w - 1, y + h], [x + 1, y + h - 1]], { seed: 44, wobble: 0.8 }), PAPER, 2));
  s.push(inked(`M${x + 4} ${y + 5}h${w - 8}v20h${-(w - 8)}z`, '#d8322a', 1.4));
  s.push(text(x + w / 2, y + 15, 'SCHOOL', { size: 8, fill: '#ffffff' }));
  s.push(text(x + w / 2, y + 23, 'RULES', { size: 8, fill: '#ffe066' }));
  const rows: Array<[string, string]> = [['DON\'T RUN', 'run'], ['DON\'T SHOUT', 'shout'], ['NO ANIMALS', 'dog'], ['DON\'T BE LATE', 'clock']];
  rows.forEach(([label, pic], i) => {
    const ry = y + 42 + i * 26;
    s.push(circle(x + 9, ry - 3, 5, { fill: '#2b3a67', stroke: INK, sw: 1 }));
    s.push(text(x + 9, ry, String(i + 1), { size: 7, fill: '#ffffff' }));
    const px = x + 23;
    const py = ry - 4;
    if (pic === 'run') {
      s.push(circle(px + 2, py - 6, 2, { fill: INK }) + path(`M${px + 1} ${py - 4}l-2 6l-3 4M${px - 1} ${py + 2}l4 4M${px + 1} ${py - 2}l4 2M${px} ${py - 2}l-4 1`, { stroke: INK, sw: 1.4 }));
    } else if (pic === 'shout') {
      s.push(ellipse(px, py, 5, 4, { fill: '#d8322a', stroke: INK, sw: 1.2 }) + path(`M${px + 6} ${py - 3}l3 -2M${px + 7} ${py}h3M${px + 6} ${py + 3}l3 2`, { stroke: INK, sw: 1 }));
    } else if (pic === 'dog') {
      s.push(inked(`M${px - 6} ${py + 3}q0 -6 6 -6h3l2 -3l2 3q2 2 0 4h-2v5h-2v-3h-5v3h-2z`, '#c8964a', 1));
    } else {
      s.push(circle(px, py, 5.5, { fill: '#ffffff', stroke: INK, sw: 1.2 }) + path(`M${px} ${py}v-4M${px} ${py}h3`, { stroke: INK, sw: 1.1 }));
    }
    if (pic !== 'clock') s.push(path(`M${px - 7} ${py - 7}l14 14`, { stroke: '#d8322a', sw: 1.8, opacity: 0.85 }));
    s.push(text(x + 33, ry, label, { size: 6.4, fill: '#2a2030', anchor: 'start' }));
  });
  for (const [px, py, col] of [[x + 5, y + 3, '#3a8ad8'], [x + w - 5, y + 3, '#ffd34a'], [x + 5, y + h - 4, '#5aa83a'], [x + w - 5, y + h - 4, '#e85a9a']] as Array<[number, number, string]>) {
    s.push(circle(px, py, 2.6, { fill: col, stroke: INK, sw: 1 }));
  }
  return s.join('');
}

/** The hand-painted banner over the long tables. */
function banner(): string {
  const { x0, x1, y } = CT.banner;
  const s: string[] = [];
  s.push(circle(x0, y - 6, 2.4, { fill: '#8a8a94', stroke: INK, sw: 1 }) + circle(x1, y - 6, 2.4, { fill: '#8a8a94', stroke: INK, sw: 1 }));
  s.push(path(`M${x0} ${y - 6}L${x0 + 10} ${y}M${x1} ${y - 6}L${x1 - 10} ${y}`, { stroke: '#5a4a3a', sw: 1.4 }));
  const bottom = (x: number) => y + 40 + Math.sin(((x - x0) / (x1 - x0)) * Math.PI) * 4;
  let d = `M${x0 + 8} ${y}Q${(x0 + x1) / 2} ${y + 6} ${x1 - 8} ${y}`;
  d += `L${x1 - 6} ${n1(bottom(x1 - 6))}`;
  for (let x = x1 - 6; x > x0 + 8; x -= 20) d += `Q${x - 10} ${n1(bottom(x - 10) + 4)} ${x - 20} ${n1(bottom(x - 20))}`;
  d += 'Z';
  s.push(inked(d, '#fff4d6', 2.2));
  s.push(path(`M${x0 + 14} ${y + 4}Q${(x0 + x1) / 2} ${y + 10} ${x1 - 14} ${y + 4}`, { stroke: '#e8d6a8', sw: 2 }));
  const word = 'BREAKFAST CLUB';
  const cols = ['#d8322a', ORANGE, '#3a8ad8', '#3a9a5a', '#8a4ad8', '#e85a9a'];
  [...word].forEach((ch, i) => {
    if (ch === ' ') return;
    const cx = x0 + 22 + i * 15.6;
    const cy = y + 30 + (i % 3 === 1 ? -1.5 : i % 3 === 2 ? 1 : 0);
    s.push(text(cx, cy, ch, { size: 19, fill: cols[i % cols.length], stroke: INK, sw: 1.6, rotate: i % 2 ? 5 : -5 }));
  });
  // Painted suns and a slice of toast at the ends, a hand print, drips.
  s.push(circle(x0 + 14, y + 34, 4, { fill: '#ffd34a', stroke: INK, sw: 1 }));
  s.push(inked(`M${x1 - 20} ${y + 36}v-8q0 -4 4 -4h4q4 0 4 4v8z`, '#e8b860', 1.2));
  s.push(path(`M${x0 + 70} ${y + 36}v6M${x0 + 150} ${y + 37}v4`, { stroke: '#3a8ad8', sw: 1.6 }));
  return s.join('');
}

/** Children's paintings taped to the tiles under the banner. */
function paintings(): string {
  const s: string[] = [];
  const tape = (x: number, y: number) => rect(x - 5, y - 2, 10, 4, { fill: '#f4ecc8', opacity: 0.85 });
  const frame = (x: number, y: number, w: number, h: number, rot: number, inner: string) =>
    group([inked(`M0 0h${w}v${h}h${-w}z`, '#ffffff', 1.4), inner, tape(w / 2, 0)], `translate(${x} ${y}) rotate(${rot})`);
  s.push(frame(492, 112, 40, 32, -4, circle(20, 16, 7, { fill: '#ffd34a', stroke: '#f08a2c', sw: 1.4 }) + path('M20 4v4M20 24v4M8 16h4M28 16h4M12 8l3 3M28 8l-3 3M12 24l3 -3M28 24l-3 -3', { stroke: '#f08a2c', sw: 1.4 })));
  s.push(frame(542, 108, 38, 34, 3, inked('M12 28v-16h14v16z', '#e0552c', 1) + rect(12, 16, 14, 7, { fill: '#ffffff' }) + text(19, 22, 'BEANS', { size: 3.4, fill: '#e0552c' }) + ellipse(19, 12, 7, 2, { fill: '#c8ced6', stroke: INK, sw: 0.8 })));
  s.push(frame(590, 114, 40, 30, -2, path('M6 22q14 -22 28 0', { stroke: '#d8322a', sw: 2.4 }) + path('M9 22q11 -16 22 0', { stroke: '#ffd34a', sw: 2.4 }) + path('M12 22q8 -10 16 0', { stroke: '#3a8ad8', sw: 2.4 })));
  s.push(frame(640, 106, 42, 36, 5, elephantPainting()));
  return s.join('');
}

/** A child's painting of an elephant: big ear, trunk up, four stumpy legs
 *  (frame coordinates 42×36). */
function elephantPainting(): string {
  const G = '#8e98a6';
  const s: string[] = [];
  s.push(path('M3 31h36', { stroke: '#5aa83a', sw: 2 }));
  // Four stumpy legs, the body, a little tail.
  for (const lx of [16, 21, 28, 33]) s.push(inked(`M${lx} 23h4v8h-4z`, G, 0.8));
  s.push(inked('M13 21q0 -10 12 -10q12 0 12 9q0 6 -8 6h-11q-5 0 -5 -5z', G, 1));
  s.push(path('M37 18q4 1 3 5', { stroke: INK, sw: 1 }));
  // The head and the trunk, curling up (it's happy).
  s.push(inked('M7 17q0 -8 7 -8q6 0 6 7q0 6 -6 6q-3 0 -4 2q-2 4 -5 2q-3 -3 -1 -7q1 -2 3 -2z', G, 1));
  s.push(path('M5 19q-4 -1 -3 -6q1 -3 3 -2', { stroke: INK, sw: 3.2 }) + path('M5 19q-4 -1 -3 -6q1 -3 3 -2', { stroke: G, sw: 1.8 }));
  // The big ear (pink inside), the eye, a tusk.
  s.push(inked('M13 10q9 -4 11 4q1 8 -7 9q-5 0 -4 -6z', G, 1));
  s.push(path('M15 12q6 -2 7 3q0 5 -5 5q-3 -1 -2 -8z', { fill: '#f4a6b8' }));
  s.push(circle(10.4, 14.4, 1.1, { fill: INK }));
  s.push(path('M8.6 20.4q1 2.4 3.4 2', { stroke: '#ffffff', sw: 1.4 }));
  return s.join('');
}

/** The far table by the wall: a row of children with their backs to us. */
function farTable(): string {
  const s: string[] = [];
  const { x0, x1, top } = CT.farTable;
  s.push(inked(`M${x0} ${top}H${x1}l3 6H${x0 - 3}z`, WOOD, 1.8));
  s.push(rect(x0 - 3, top + 6, x1 - x0 + 6, 5, { fill: WOOD_DARK, stroke: INK, sw: 1.2 }));
  // Bowls and a cup on it, peeking past the children.
  for (const bx of [618, 646, 674]) s.push(inked(`M${bx - 7} ${top - 1}q7 7 14 0z`, '#ffffff', 1) + ellipse(bx, top - 1, 7, 1.6, { fill: BEAN }));
  s.push(inked(`M${x1 - 10} ${top}v-8h7v8z`, '#3a8ad8', 1));
  // The children: navy blazers, and only the backs of their heads (drawn at
  // full size about their seat, then shrunk: they sit further back).
  const { xs, scale } = CT.kids;
  const kids: Array<[string, string]> = [['#6a3a1e', 'bob'], ['#1e1424', 'puffs'], ['#d8762a', 'tail']];
  xs.forEach((kx, i) => {
    const [hair, style] = kids[i];
    const k: string[] = [];
    // The last one eats: an elbow and a fork in the air.
    if (i === 2) k.push(path(`M${kx - 8} 300l-6 -14`, { stroke: NAVY, sw: 6 }) + path(`M${kx - 14} 286l-2 -10M${kx - 16} 276l-2 -4M${kx - 14} 275l0 -4M${kx - 12} 276l2 -4`, { stroke: STEEL_DARK, sw: 1.4 }));
    k.push(inked(`M${kx - 17} 334V306q0 -14 17 -14q17 0 17 14V334Z`, NAVY, 2));
    k.push(path(`M${kx + 8} 296q8 4 8 14V334`, { stroke: NAVY_DARK, sw: 5, opacity: 0.6 }));
    k.push(path(`M${kx - 6} 294q6 3 12 0`, { stroke: '#f4f4f0', sw: 2.4 }));
    if (i !== 1) k.push(childHead(kx, 280, hair, style)); // (the middle one's head bobs: a layer)
    s.push(group(k, `translate(${kx} 334) scale(${scale}) translate(${-kx} -334)`));
  });
  return s.join('');
}

/** The back of a child's head (shared with the bobbing-head layer). */
function childHead(x: number, y: number, hair: string, style: string): string {
  const s: string[] = [];
  s.push(circle(x - 11, y + 2, 3, { fill: '#e8b08a', stroke: INK, sw: 1 }) + circle(x + 11, y + 2, 3, { fill: '#e8b08a', stroke: INK, sw: 1 }));
  if (style === 'puffs') {
    s.push(inked(puff(x - 9, y - 9, 6, 6, 5, x), hair, 1.4) + inked(puff(x + 9, y - 9, 6, 6, 5, x + 1), hair, 1.4));
  }
  s.push(circle(x, y, 11, { fill: hair, stroke: INK, sw: 1.8 }));
  if (style === 'bob') s.push(path(`M${x - 11} ${y + 2}q11 8 22 0`, { stroke: INK, sw: 1.4 }) + path(`M${x - 5} ${y - 8}q4 -2 8 0`, { stroke: '#a86a3a', sw: 1.4 }));
  if (style === 'tail') s.push(inked(`M${x - 2} ${y + 6}q4 10 -2 18q8 -4 8 -16z`, hair, 1.2) + circle(x, y + 7, 2.4, { fill: '#3a8ad8', stroke: INK, sw: 0.8 }));
  if (style === 'puffs') s.push(path(`M${x - 6} ${y - 4}q6 -4 12 0`, { stroke: '#5a3a5a', sw: 1.2 }));
  return s.join('');
}

/** The middle child's head, bobbing to some song only she can hear (layer
 *  coordinates: 40×44, the head's centre at 20,28, shrunk like her body). */
const KID_HEAD_Y = 334 - (334 - 280) * CT.kids.scale;
export const KID_HEAD = { x: CT.kids.xs[1] - 20, y: Math.round(KID_HEAD_Y - 28), w: 40, h: 44 };
export function kidHead(): string {
  const dy = n1(KID_HEAD_Y - 28 - KID_HEAD.y);
  return group(childHead(20, 28, '#1e1424', 'puffs'), `translate(0 ${dy}) translate(20 28) scale(${CT.kids.scale}) translate(-20 -28)`);
}

/** The water jug and paper cups on their side table. */
function sideTable(): string {
  const s: string[] = [];
  const { x0, x1, top } = CT.sideTable;
  const cx = (x0 + x1) / 2;
  s.push(ellipse(cx, 345, 22, 3, { fill: '#2a3a30', opacity: 0.3 }));
  s.push(path(`M${cx} ${top + 4}V342`, { stroke: INK, sw: 5 }) + path(`M${cx} ${top + 4}V342`, { stroke: WOOD_DARK, sw: 3 }));
  s.push(inked(`M${cx - 14} 344q14 -6 28 0z`, WOOD_DARK, 1.6));
  s.push(ellipse(cx, top, (x1 - x0) / 2, 6, { fill: WOOD, stroke: INK, sw: 2 }));
  s.push(path(`M${x0 + 6} ${top - 1}q16 -4 34 0`, { stroke: WOOD_LIGHT, sw: 1.6 }));
  // The jug: glass, water, a lemon slice, a highlight.
  const jx = 718;
  s.push(inked(`M${jx - 12} ${top - 2}q-3 -14 0 -30l-3 -6h22l-2 6q4 16 0 30z`, '#e8f6fc', 2));
  s.push(path(`M${jx - 12} ${top - 3}q-2.4 -12 0 -22h21q3 11 0 22z`, { fill: '#8fd0ef', opacity: 0.8 }));
  s.push(path(`M${jx - 12} ${top - 25}h21`, { stroke: '#e8f8ff', sw: 1.4 }));
  s.push(circle(jx - 1, top - 17, 4, { fill: '#fff07a', stroke: '#c8b02a', sw: 1 }) + path(`M${jx - 1} ${top - 21}v8M${jx - 5} ${top - 17}h8`, { stroke: '#c8b02a', sw: 0.6 }));
  s.push(path(`M${jx + 10} ${top - 26}q8 2 6 10q-2 6 -6 6`, { stroke: INK, sw: 3.4 }) + path(`M${jx + 10} ${top - 26}q8 2 6 10q-2 6 -6 6`, { stroke: '#e8f6fc', sw: 1.6 }));
  s.push(path(`M${jx - 8} ${top - 6}q-2 -10 0 -22`, { stroke: '#ffffff', sw: 2.2, opacity: 0.8 }));
  // A stack of paper cups.
  for (let k = 0; k < 4; k++) s.push(inked(`M736 ${top - 1 - k * 4}l1.5 -6h9l1.5 6z`, '#ffffff', 1));
  return s.join('');
}

/** The noticeboard: CLUBS (the animal club's paper flutters: a layer). */
function noticeboard(): string {
  const { x, y, w, h } = CT.board;
  const s: string[] = [];
  s.push(rect(x + 3, y + 4, w, h, { fill: '#2a4a36', opacity: 0.2 }));
  s.push(inked(`M${x - 4} ${y - 4}h${w + 8}v${h + 8}h${-(w + 8)}z`, WOOD_DARK, 2.2));
  s.push(rect(x, y, w, h, { fill: '#c9955a', stroke: INK, sw: 1.4 }));
  const r = rng(61);
  for (let k = 0; k < 70; k++) s.push(circle(x + r() * w, y + r() * h, 0.6 + r() * 0.6, { fill: r() < 0.5 ? '#a8743e' : '#e0b07a', opacity: 0.7 }));
  s.push(inked(`M${x + 22} ${y - 10}h40v12h-40z`, '#2b3a67', 1.4));
  s.push(text(x + 42, y - 1, 'CLUBS', { size: 8.5, fill: '#ffe066', spacing: 1 }));
  // Football: Monday.
  s.push(group([
    inked('M0 0h34v40h-34z', '#ffffff', 1.2),
    text(17, 9, 'FOOTBALL', { size: 5.2, fill: '#2a6a3a' }),
    circle(17, 21, 7, { fill: '#ffffff', stroke: INK, sw: 1.2 }),
    path('M14 18l3 -2l3 2l-1 3h-4z', { fill: INK }),
    text(17, 37, 'MONDAY', { size: 5, fill: '#2a2030' }),
    circle(17, 2, 1.6, { fill: '#d8322a', stroke: INK, sw: 0.6 }),
  ], `translate(${x + 4} ${y + 6}) rotate(-3)`));
  // In-line skating: Tuesday, with Grandma Plum (a tiny photo of her).
  s.push(group([
    inked('M0 0h38v48h-38z', '#ffd6e6', 1.2),
    text(19, 8, 'IN-LINE', { size: 5.2, fill: '#c43a7a' }),
    text(19, 14, 'SKATING', { size: 5.2, fill: '#c43a7a' }),
    rect(4, 17, 16, 16, { fill: '#bfe0f0', stroke: INK, sw: 0.8 }),
    circle(12, 23, 6, { fill: '#f2f2f2', stroke: INK, sw: 0.6 }),
    circle(12, 27, 3.6, { fill: '#f6cba2', stroke: INK, sw: 0.6 }),
    circle(10, 21, 1.6, { stroke: '#d8322a', sw: 0.8 }) + circle(14, 21, 1.6, { stroke: '#d8322a', sw: 0.8 }),
    inked('M24 30h10v-5q-4 0 -5 -6h-5z', '#f28bb8', 0.8),
    circle(25, 32, 1.2, { fill: INK }) + circle(29, 32, 1.2, { fill: INK }) + circle(33, 32, 1.2, { fill: INK }),
    text(19, 41, 'TUESDAY', { size: 5, fill: '#2a2030' }),
    circle(19, 2, 1.6, { fill: '#3a8ad8', stroke: INK, sw: 0.6 }),
  ], `translate(${x + 42} ${y + 4}) rotate(4)`));
  return s.join('');
}

/** The animal club's paper, fluttering on its pin (layer coordinates 44×48,
 *  pinned at 22,2). */
export const PAPER_FLAP = { x: 768, y: 162, w: 44, h: 48 };
export function animalPaper(): string {
  return [
    inked('M4 2h36v42h-36z', '#fff3a0', 1.2),
    path('M40 34l-6 10h6z', { fill: '#e8d870', stroke: INK, sw: 0.8 }),
    text(22, 11, 'ANIMAL', { size: 5.6, fill: '#a8601a' }),
    text(22, 17, 'CLUB', { size: 5.6, fill: '#a8601a' }),
    ellipse(22, 27, 4.2, 3.4, { fill: '#8a5a3c' }),
    ...([[16, 21], [20, 19], [25, 19], [29, 21]] as Pt[]).map(([px, py]) => circle(px, py, 1.7, { fill: '#8a5a3c' })),
    text(22, 39, 'WEDNESDAY', { size: 4.6, fill: '#2a2030' }),
    circle(22, 3, 1.8, { fill: '#5aa83a', stroke: INK, sw: 0.6 }),
  ].join('');
}

/** The lost-property box: one shoe, three scarves and a ruler. */
function lostProperty(): string {
  const { x, y, w, h } = CT.lost;
  const s: string[] = [];
  s.push(ellipse(x + w / 2, y + h + 1, w / 2 + 4, 3, { fill: '#2a3a30', opacity: 0.3 }));
  // Things sticking out, behind the front.
  s.push(inked(`M${x + 40} ${y + 4}l20 -18l4 3l-19 18z`, '#ffd34a', 1.2));
  for (let k = 0; k < 6; k++) s.push(path(`M${x + 44 + k * 3} ${y + 1 - k * 2.7}l2 2`, { stroke: INK, sw: 0.7 }));
  s.push(inked(`M${x + 8} ${y + 6}q2 -12 14 -12q10 0 12 8l-4 4z`, '#f4f4f0', 1.4));
  s.push(path(`M${x + 10} ${y + 2}q10 -4 22 -2`, { stroke: '#d8322a', sw: 2.4 }));
  s.push(path(`M${x + 14} ${y - 2}l3 2M${x + 19} ${y - 3}l3 2`, { stroke: INK, sw: 0.8 }));
  // The box: cardboard, flaps open.
  s.push(inked(`M${x} ${y}h${w}v${h}h${-w}z`, '#c9a06a', 2));
  s.push(inked(`M${x} ${y}l-8 -8l6 -2l6 10z`, '#b88a52', 1.4));
  s.push(inked(`M${x + w} ${y}l10 -6l-2 6l-6 4z`, '#b88a52', 1.4));
  s.push(path(`M${x + 4} ${y + 6}h${w - 8}`, { stroke: '#a87a42', sw: 1 }));
  // Three scarves over the edge.
  const sc: Array<[number, string, string]> = [[x + 6, '#3a8ad8', '#ffffff'], [x + 22, '#5aa83a', '#2a6a3a'], [x + 50, '#8a4ad8', '#ffd34a']];
  for (const [sx, a, b] of sc) {
    s.push(inked(`M${sx} ${y - 2}h8v${18 + (sx % 7)}h-8z`, a, 1.2));
    for (let yy = y + 2; yy < y + 16 + (sx % 7); yy += 5) s.push(rect(sx, yy, 8, 2, { fill: b }));
    s.push(path(`M${sx} ${y + 18 + (sx % 7)}v3M${sx + 4} ${y + 18 + (sx % 7)}v3M${sx + 8} ${y + 18 + (sx % 7)}v3`, { stroke: a, sw: 1.2 }));
  }
  s.push(group(inked('M-17 -7h34v14h-34z', '#ffffff', 1), `translate(${x + 31} ${y + 34}) rotate(-3)`));
  s.push(text(x + 31, y + 33, 'LOST', { size: 6, fill: '#2a2030', family: HAND, weight: 700, rotate: -3 }));
  s.push(text(x + 31, y + 39.5, 'PROPERTY', { size: 5, fill: '#2a2030', family: HAND, weight: 700, rotate: -3 }));
  return s.join('');
}

/** The clock's face, at twenty to nine (the second hand is a layer). */
function clockFace(): string {
  const { x, y, r } = CT.clock;
  const s: string[] = [];
  s.push(circle(x + 2, y + 3, r + 3, { fill: '#2a4a36', opacity: 0.22 }));
  s.push(circle(x, y, r + 3, { fill: '#3a3a44', stroke: INK, sw: 2.4 }));
  s.push(circle(x, y, r, { fill: '#fffdf4', stroke: INK, sw: 1.4 }));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const r0 = k % 3 === 0 ? r - 7 : r - 4;
    s.push(line([x + Math.sin(a) * r0, y - Math.cos(a) * r0], [x + Math.sin(a) * (r - 1.6), y - Math.cos(a) * (r - 1.6)], INK, k % 3 === 0 ? 2.2 : 1.2));
  }
  s.push(text(x, y - 9, '12', { size: 6, fill: INK, weight: 700 }));
  s.push(text(x, y + 14, '6', { size: 6, fill: INK, weight: 700 }));
  const hand = (deg: number, len: number, sw: number) => {
    const a = (deg * Math.PI) / 180;
    return line([x, y], [x + Math.sin(a) * len, y - Math.cos(a) * len], INK, sw);
  };
  s.push(hand(260, r - 11, 3.4));
  s.push(hand(240, r - 4, 2.4));
  s.push(path(`M${x - r + 6} ${y - 8}a${r - 4} ${r - 4} 0 0 1 10 -10`, { stroke: '#ffffff', sw: 2, opacity: 0.8 }));
  return s.join('');
}

/** The red second hand (layer coordinates 52×52, centre 26,26). */
export const SECOND_HAND = { x: CT.clock.x - 26, y: CT.clock.y - 26, w: 52, h: 52 };
export function secondHand(): string {
  return line([26, 31], [26, 6], '#d8322a', 1.4) + circle(26, 26, 2.2, { fill: '#d8322a', stroke: INK, sw: 0.8 });
}

/** The door to the classroom: wood, a wired-glass window, Mrs Twigg's
 *  name; the school's badge above it. */
function classroomDoor(): string {
  const { x, y, w } = CT.door;
  const B = CT.base;
  const s: string[] = [];
  s.push(inked(`M${x - 8} ${B}V${y - 8}H${x + w + 8}V${B}H${x + w}V${y}H${x}V${B}Z`, '#5f9e7a', 2.4));
  s.push(path(`M${x - 5} ${B}V${y - 5}H${x + w + 5}`, { stroke: '#8ac8a2', sw: 1.6, opacity: 0.8 }));
  s.push(inked(`M${x} ${B}V${y}H${x + w}V${B}Z`, '#b97a42', 2.6));
  const r = rng(77);
  for (let k = 0; k < 8; k++) {
    const gx = x + 6 + r() * (w - 12);
    s.push(path(`M${n1(gx)} ${y + 4}q${n1((r() - 0.5) * 6)} ${(B - y) / 2} 0 ${B - y - 8}`, { stroke: '#9a5e2a', sw: 1, opacity: 0.6 }));
  }
  // The window: wired glass.
  s.push(rect(x + 24, y + 14, 34, 52, { fill: '#bcdcea', stroke: INK, sw: 2 }));
  let wire = '';
  for (let k = -52; k < 34; k += 8) wire += `M${x + 24 + Math.max(0, k)} ${y + 14 + Math.max(0, -k)}l${Math.min(34 - Math.max(0, k), 52 - Math.max(0, -k))} ${Math.min(34 - Math.max(0, k), 52 - Math.max(0, -k))}`;
  s.push(path(wire, { stroke: '#7a9aaa', sw: 0.6, opacity: 0.8 }));
  s.push(path(`M${x + 28} ${y + 52}l18 -30`, { stroke: '#ffffff', sw: 2.4, opacity: 0.5 }));
  // The panel below, the name plate, the handle, the kick plate.
  s.push(rect(x + 10, y + 96, w - 20, 70, { stroke: '#9a5e2a', sw: 2 }, 3));
  s.push(inked(`M${x + 14} ${y + 74}h${w - 28}v16h${-(w - 28)}z`, '#e8c860', 1.4));
  s.push(text(x + w / 2, y + 81.5, 'MRS TWIGG', { size: 6, fill: '#3a2a10' }));
  s.push(text(x + w / 2, y + 88, 'ENGLISH', { size: 4.6, fill: '#3a2a10', weight: 700 }));
  s.push(inked(`M${x + 6} ${y + 102}h5v14h-5z`, '#c8ccd4', 1.2));
  s.push(path(`M${x + 8} ${y + 106}h12`, { stroke: INK, sw: 4 }) + path(`M${x + 8} ${y + 106}h12`, { stroke: '#e8c860', sw: 2 }));
  s.push(rect(x + 2, B - 14, w - 4, 12, { fill: '#c8ccd4', stroke: INK, sw: 1.2 }));
  // The school's badge: a yellow sun on a red shield.
  const bx = x + w / 2;
  const by = y - 30;
  s.push(inked(`M${bx - 13} ${by - 14}h26v12q0 12 -13 18q-13 -6 -13 -18z`, '#d8322a', 2));
  s.push(circle(bx, by - 2, 5, { fill: '#ffd34a', stroke: INK, sw: 1 }));
  s.push(path(`M${bx} ${by - 11}v3M${bx} ${by + 4}v3M${bx - 9} ${by - 2}h3M${bx + 6} ${by - 2}h3M${bx - 6} ${by - 8}l2 2M${bx + 6} ${by - 8}l-2 2M${bx - 6} ${by + 4}l2 -2M${bx + 6} ${by + 4}l-2 -2`, { stroke: '#ffd34a', sw: 1.4 }));
  return s.join('');
}

/** The classroom door standing open for a moment: the leaf swung in, a
 *  glimpse of Mrs Twigg's classroom behind (layer coordinates from 860,156). */
export const DOOR_OPEN = { x: CT.door.x - 4, y: CT.door.y - 4, w: CT.door.w + 8, h: CT.base - CT.door.y + 6 };
export function doorOpenArt(): string {
  const { w } = CT.door;
  const ox = 4;
  const oy = 4;
  const H = CT.base - CT.door.y;
  const s: string[] = [];
  // The classroom: a warm wall, the corner of a blackboard, a window's light, the floor.
  s.push(rect(ox, oy, w, H, { fill: '#efdcaa', stroke: INK, sw: 2 }));
  s.push(path(`M${ox + 30} ${oy + 22}h${w - 30}v44h${-(w - 30)}z`, { fill: '#2f5a44', stroke: INK, sw: 1.6 }));
  s.push(path(`M${ox + 36} ${oy + 40}q8 -6 16 0t16 -2M${ox + 40} ${oy + 54}h22`, { stroke: '#e8f0e0', sw: 1.4, opacity: 0.8 }));
  s.push(rect(ox + 30, oy + 66, w - 30, 3, { fill: WOOD, stroke: INK, sw: 0.8 }));
  s.push(path(`M${ox + 20} ${oy}l40 ${H - 40}h${w - 60}V${oy}z`, { fill: '#fff6d0', opacity: 0.35 }));
  s.push(path(`M${ox} ${oy + H - 36}H${ox + w}V${oy + H}H${ox}Z`, { fill: '#c99a62' }));
  s.push(path(`M${ox} ${oy + H - 36}H${ox + w}`, { stroke: INK, sw: 1.4 }));
  s.push(path(`M${ox + 30} ${oy + H - 36}l-14 36M${ox + 60} ${oy + H - 36}l4 36`, { stroke: '#a8743e', sw: 1, opacity: 0.6 }));
  // A desk and a chair in there.
  s.push(inked(`M${ox + 44} ${oy + H - 62}h34v6h-34z`, WOOD, 1.4));
  s.push(path(`M${ox + 48} ${oy + H - 56}v22M${ox + 74} ${oy + H - 56}v22`, { stroke: INK, sw: 2.4 }));
  // Shade in the doorway's edges.
  s.push(path(`M${ox} ${oy}h${w}v10h${-w}z`, { fill: '#2a2030', opacity: 0.35 }));
  s.push(path(`M${ox + w - 8} ${oy}h8v${H}h-8z`, { fill: '#2a2030', opacity: 0.25 }));
  // The door leaf, swung in on its hinges (left).
  s.push(inked(`M${ox} ${oy}L${ox + 22} ${oy + 12}V${oy + H - 8}L${ox} ${oy + H}Z`, '#b97a42', 2.2));
  s.push(path(`M${ox + 6} ${oy + 20}L${ox + 16} ${oy + 24}V${oy + 60}L${ox + 6} ${oy + 58}Z`, { fill: '#bcdcea', stroke: INK, sw: 1.2 }));
  s.push(path(`M${ox + 18} ${oy + 104}v8`, { stroke: '#e8c860', sw: 2.4 }));
  return s.join('');
}

/** The bench in front of the classroom door (Mrs Dollop's refuge). */
function bench(): string {
  const { x0, x1, seat, feet } = CT.bench;
  const s: string[] = [];
  s.push(ellipse((x0 + x1) / 2, feet + 1, (x1 - x0) / 2 + 4, 4, { fill: '#2a2030', opacity: 0.3 }));
  // Back legs, then the seat, then the front legs.
  for (const lx of [x0 + 16, x1 - 18]) s.push(inked(`M${lx} ${seat}h6v${feet - seat - 12}h-6z`, WOOD_DARK, 1.4));
  s.push(inked(`M${x0 + 4} ${seat - 8}H${x1 - 4}L${x1} ${seat}H${x0}Z`, WOOD, 2));
  s.push(path(`M${x0 + 8} ${seat - 5}H${x1 - 8}`, { stroke: WOOD_LIGHT, sw: 1.4 }));
  s.push(inked(`M${x0} ${seat}H${x1}V${seat + 7}H${x0}Z`, WOOD_DARK, 2));
  for (const lx of [x0 + 6, x1 - 14]) s.push(inked(`M${lx} ${seat + 7}h8v${feet - seat - 7}h-8z`, WOOD_DARK, 1.6));
  s.push(path(`M${x0 + 6} ${seat + 14}H${x1 - 6}`, { stroke: INK, sw: 3 }) + path(`M${x0 + 6} ${seat + 14}H${x1 - 6}`, { stroke: WOOD_DARK, sw: 1.4 }));
  return s.join('');
}

/** Under the long table, behind it: Wanda's stool (hidden by the table but
 *  for its feet). */
function stools(): string {
  const s: string[] = [];
  for (const sx of [CT.wanda.x, 572, 650]) {
    s.push(path(`M${sx - 9} 374l2 -26M${sx + 9} 374l-2 -26`, { stroke: INK, sw: 3 }) + path(`M${sx - 9} 374l2 -26M${sx + 9} 374l-2 -26`, { stroke: STEEL_DARK, sw: 1.6 }));
    s.push(inked(`M${sx - 12} 348h24v-4h-24z`, ORANGE, 1.4));
  }
  return s.join('');
}

export function canteenBg(): string {
  return [
    defs(
      grainDefs(91),
      linear('ctWall', 0, CT.ceil, 0, CT.base, [[0, '#b8d8c0'], [0.25, TILE], [0.7, '#d8eedd'], [1, '#c4e0ca']]),
      linear('ctFloorShade', 0, CT.base, 0, 460, [[0, '#3a2a1a', 0.32], [0.18, '#3a2a1a', 0.06], [0.7, '#3a2a1a', 0], [1, '#2a1a10', 0.2]]),
      linear('ctSteel', 0, CT.counter.front, 0, CT.counter.foot, [[0, STEEL_LIGHT], [0.4, STEEL], [1, '#a4adb8']]),
      linear('ctPot', 0, 0, 1, 0, [[0, '#8e97a3'], [0.3, '#e6eaf0'], [0.6, '#b8c0ca'], [1, '#7c8592']]),
      `<clipPath id="ctOpaque"><path clip-rule="evenodd" d="M0 0H960V450H0Z ${SEE_THROUGH}"/></clipPath>`
    ),
    group([wall(), floor()], undefined, 'clip-path="url(#ctOpaque)"'),
    lamps(),
    glassFront(),
    menuBoard(),
    utensils(),
    counter(),
    rulesPoster(),
    banner(),
    paintings(),
    farTable(),
    stools(),
    sideTable(),
    noticeboard(),
    lostProperty(),
    clockFace(),
    classroomDoor(),
    bench(),
    // The lamps' light on the floor.
    glow('ctFloorPool1', 250, 372, 170, '#fff2c0', 0.2, 30),
    glow('ctFloorPool2', 600, 420, 200, '#fff2c0', 0.16, 34),
    glow('ctFloorPool3', 905, 384, 120, '#fff2c0', 0.18, 26),
    group([vignette('ctVig', CT.w, CT.h, 0.32, '#1e2a24'), grainOverlay(CT.w, CT.h, 0.3, 0.22)], undefined, 'clip-path="url(#ctOpaque)"'),
  ].join('');
}

// ---- layers ------------------------------------------------------------------------------

/** The tower of bean tins, taller than Mrs Dollop (layer coordinates: its
 *  feet at the bottom centre, so an ambient can sway it about them). */
export function tinTower(): string {
  const { w, h } = CT.tins;
  const s: string[] = [];
  const cx = w / 2;
  const tw = 22;
  const th = 24;
  const rows = [4, 4, 3, 3, 2, 2, 1];
  const r = rng(17);
  s.push(ellipse(cx, h - 3, 50, 4, { fill: '#2a3a30', opacity: 0.32 }));
  let lean = 0;
  rows.forEach((count, row) => {
    lean += (r() - 0.45) * 3;
    const y = h - 4 - (row + 1) * th;
    const x0 = cx - (count * tw) / 2 + lean;
    for (let k = 0; k < count; k++) {
      const x = x0 + k * tw + (r() - 0.5) * 1.6;
      const rot = row === rows.length - 1 ? 9 : (r() - 0.5) * 4;
      s.push(group(tin(tw, th, r() < 0.2), `translate(${n1(x)} ${n1(y)}) rotate(${n1(rot)} ${tw / 2} ${th})`));
    }
  });
  return s.join('');
}

/** One tin of beans, tw×th, top-left at 0,0. */
function tin(tw: number, th: number, turned: boolean): string {
  return [
    inked(`M0 3V${th - 2}Q${tw / 2} ${th + 1} ${tw} ${th - 2}V3Z`, '#c8ced6', 1.6),
    path(`M0 7H${tw}V${th - 6}Q${tw / 2} ${th - 3} 0 ${th - 6}Z`, { fill: turned ? '#3a8ad8' : '#e0552c' }),
    path(`M0 7H${tw}M0 ${th - 6}Q${tw / 2} ${th - 3} ${tw} ${th - 6}`, { stroke: INK, sw: 0.8 }),
    turned ? '' : ellipse(tw / 2, 13.4, 5.4, 2.6, { fill: '#ffffff' }),
    turned ? '' : text(tw / 2, 15, 'BEANS', { size: 3.6, fill: '#e0552c', weight: 900 }),
    turned ? text(tw / 2, 15.6, '★', { size: 6, fill: '#ffd34a' }) : '',
    path(`M3 9V${th - 7}`, { stroke: '#ffffff', sw: 1.6, opacity: 0.45 }),
    ellipse(tw / 2, 3, tw / 2, 2.6, { fill: '#e8ecf0', stroke: INK, sw: 1.4 }),
    ellipse(tw / 2, 3, tw / 2 - 3, 1.4, { stroke: '#a8b0ba', sw: 0.8 }),
  ].join('');
}

/** Steam curling up from the two pots (layer coordinates 120×70; the pots'
 *  rims are at the bottom). */
export const STEAM = { x: 116, y: 178, w: 120, h: 70 };
export function steam(): string {
  const s: string[] = [];
  for (const cx of CT.pots) {
    const x = cx - STEAM.x;
    for (let k = -1; k <= 1; k++) {
      s.push(path(`M${x + k * 9} 66q-6 -10 0 -20t0 -20t0 -18`, { stroke: '#ffffff', sw: 3.4, opacity: 0.55 }));
    }
  }
  return group(s);
}

/** The long table in front: the occluder (layer coordinates from 392,320). */
export const TABLE_LAYER = { x: 392, y: 320, w: 318, h: 90 };
export function nearTable(): string {
  const { x0, x1, back, front, feet } = CT.table;
  const s: string[] = [];
  // Back legs, half hidden.
  for (const lx of [x0 + 18, x1 - 24]) s.push(inked(`M${lx} ${front}h6v${feet - 30 - front}h-6z`, STEEL_DARK, 1.2));
  // The top: warm wood, grain, a rim.
  s.push(inked(`M${x0} ${back}H${x1}L${x1 + 4} ${front}H${x0 - 4}Z`, WOOD, 2.4));
  const r = rng(88);
  for (let k = 0; k < 12; k++) {
    const gy = back + 3 + r() * (front - back - 6);
    const gx = x0 + r() * (x1 - x0 - 80);
    s.push(path(`M${n1(gx)} ${n1(gy)}q30 ${n1((r() - 0.5) * 3)} ${n1(40 + r() * 50)} 0`, { stroke: WOOD_DARK, sw: 0.9, opacity: 0.5 }));
  }
  s.push(path(`M${x0 + 4} ${back + 3}H${x1 - 4}`, { stroke: WOOD_LIGHT, sw: 1.6, opacity: 0.9 }));
  s.push(inked(`M${x0 - 4} ${front}H${x1 + 4}V${front + 8}H${x0 - 4}Z`, WOOD_DARK, 2));
  // Front legs.
  for (const lx of [x0 + 2, x1 - 10]) {
    s.push(inked(`M${lx} ${front + 8}h8v${feet - front - 10}h-8z`, STEEL, 1.8));
    s.push(path(`M${lx + 2} ${front + 10}v${feet - front - 14}`, { stroke: '#ffffff', sw: 1.2, opacity: 0.6 }));
    s.push(inked(`M${lx - 2} ${feet - 3}h12v3h-12z`, '#5b6270', 1));
  }
  // Abandoned trays on the left: plates of beans, a cup, cutlery.
  for (const [k, tx] of [536, 594].entries()) {
    s.push(inked(`M${tx} ${back + 6}h48l3 16h-54z`, ORANGE, 1.6));
    s.push(path(`M${tx + 2} ${back + 8}h44`, { stroke: '#ffc080', sw: 1, opacity: 0.8 }));
    s.push(ellipse(tx + 18, back + 14, 12, 4.6, { fill: '#ffffff', stroke: INK, sw: 1.2 }));
    s.push(ellipse(tx + 18, back + 13.6, 7, 2.4, { fill: k ? BEAN : '#f2d8a8' }));
    s.push(inked(`M${tx + 36} ${back + 18}v-10h8v10z`, k ? '#3a8ad8' : '#5aa83a', 1.1));
    s.push(path(`M${tx + 8} ${back + 20}l14 -2`, { stroke: STEEL_DARK, sw: 1.4 }));
  }
  // Wanda's plate, in front of her: beans, not touched.
  const wp = CT.wanda.x - 20;
  s.push(ellipse(wp, back + 15, 13, 4.8, { fill: '#ffffff', stroke: INK, sw: 1.2 }));
  s.push(ellipse(wp, back + 14.4, 8, 2.6, { fill: BEAN }));
  s.push(path(`M${wp + 12} ${back + 21}l10 -1`, { stroke: STEEL_DARK, sw: 1.4 }));
  // Salt and pepper, and some crumbs.
  s.push(inked(`M650 ${back + 14}v-8q2 -3 4 0v8z`, '#ffffff', 1) + inked(`M658 ${back + 14}v-8q2 -3 4 0v8z`, '#5a5a62', 1));
  for (const [cx, cy] of [[530, back + 18], [536, back + 21], [628, back + 22], [672, back + 20]] as Pt[]) s.push(circle(cx, cy, 0.9, { fill: '#c4501a' }));
  return group(s, `translate(${-TABLE_LAYER.x} ${-TABLE_LAYER.y})`);
}

/** Wanda's juice box, with or without its straw (layer coordinates 30×44,
 *  the box's foot at 14,40). */
export const JUICE = { x: CT.juice.x - 14, y: CT.juice.y - 40, w: 30, h: 44 };
export function juiceBox(withStraw: boolean): string {
  const s: string[] = [];
  s.push(ellipse(14, 40, 9, 2, { fill: '#000000', opacity: 0.25 }));
  if (withStraw) {
    s.push(path('M17 22V10l6 -6', { stroke: INK, sw: 3.6 }));
    s.push(path('M17 22V10l6 -6', { stroke: '#ffffff', sw: 2 }));
    s.push(path('M17 20v-2M17 15v-2M19 8l1.4 -1.4', { stroke: '#e85a9a', sw: 2 }));
  }
  s.push(inked('M6 40V22l3 -4h10l3 4v18z', '#ffffff', 1.6));
  s.push(path('M6 22h16', { stroke: INK, sw: 1 }));
  s.push(path('M6 26h16v10h-16z', { fill: ORANGE }));
  s.push(circle(14, 31, 3.4, { fill: '#ffb030', stroke: ORANGE_DARK, sw: 0.8 }));
  s.push(path('M14 27.6v-1.6', { stroke: '#3a8a3a', sw: 1.2 }));
  s.push(path('M8 24v14', { stroke: '#ffffff', sw: 1.4, opacity: 0.6 }));
  return s.join('');
}

/** Rule number five, in fresh red paint, too long for the poster
 *  (layer coordinates from 368,208). */
export const RULE5 = { x: 368, y: 208, w: 124, h: 80 };
export function rule5(): string {
  const s: string[] = [];
  const red = '#d8241a';
  const brush = { fill: red, family: HAND, weight: 700, stroke: '#8a1410', sw: 0.6 };
  s.push(text(62, 16, '5. DON\'T BRING', { size: 11, ...brush, rotate: -2 }));
  s.push(text(60, 30, 'MICE TO THE', { size: 11, ...brush, rotate: 1 }));
  s.push(text(58, 45, 'CANTEEN!', { size: 13, ...brush, rotate: -3 }));
  // Drips, hanging from the letters' feet (never across a word below) and
  // running down over the poster's edge onto the tiles.
  for (const [dx, dy, len] of [[34, 48, 12], [50, 48, 26], [66, 48, 16], [82, 48, 8]] as Array<[number, number, number]>) {
    s.push(path(`M${dx} ${dy}v${len}`, { stroke: red, sw: 2 }));
    s.push(circle(dx, dy + len + 1.4, 2, { fill: red }));
  }
  // A mouse, painted and crossed out, after the last word.
  s.push(ellipse(110, 52, 6, 4, { stroke: red, sw: 1.6 }));
  s.push(circle(105, 48, 2.4, { stroke: red, sw: 1.4 }) + circle(109, 47, 2.4, { stroke: red, sw: 1.4 }));
  s.push(path('M116 53q5 2 3 8', { stroke: red, sw: 1.2 }));
  s.push(path('M102 44l16 16M118 44l-16 16', { stroke: red, sw: 2 }));
  return s.join('');
}

/** What comes out of the pencil case to make room for Peanut: pen, rubber,
 *  ruler, pencil sharpener, felt tips, glue and scissors (layer coordinates
 *  180×60, shown above Kit's head). */
export const THINGS = { w: 180, h: 60 };
export function pencilThings(): string {
  const s: string[] = [];
  const at = (x: number, y: number, rot: number, art: string) => group(art, `translate(${x} ${y}) rotate(${rot})`);
  s.push(at(14, 38, -30, inked('M-2 -16h4v28l-2 4l-2 -4z', '#3a8ad8', 1.2) + rect(-2, -16, 4, 4, { fill: '#1e1424' })));
  s.push(at(38, 24, -12, inked('M-9 -5h18v10h-18z', '#f4a6b8', 1.2) + rect(-9, -5, 7, 10, { fill: '#3a8ad8', stroke: INK, sw: 1 })));
  s.push(at(66, 16, 8, inked('M-20 -4h40v8h-40z', '#ffd34a', 1.2) + path('M-16 -4v3M-12 -4v2M-8 -4v3M-4 -4v2M0 -4v3M4 -4v2M8 -4v3M12 -4v2M16 -4v3', { stroke: INK, sw: 0.7 })));
  s.push(at(94, 26, -6, inked('M-6 -6h10v12h-10z', '#d8322a', 1.2) + circle(-1, 0, 2.4, { fill: '#c8ccd4', stroke: INK, sw: 0.8 })));
  s.push(at(118, 18, 14, inked('M-3 -14h6v22h-6z', '#5aa83a', 1.1) + inked('M3 -12h6v22h-6z', '#e85a9a', 1.1) + inked('M-9 -10h6v22h-6z', ORANGE, 1.1)));
  s.push(at(144, 30, -10, inked('M-7 -8h14v16h-14z', '#ffffff', 1.2) + inked('M-4 -14h8v6h-8z', '#d8322a', 1) + text(0, 3, 'GLUE', { size: 4.4, fill: '#3a8ad8' })));
  s.push(at(166, 40, 24, path('M-2 -10l8 18M2 -10l-8 18', { stroke: INK, sw: 2.6 }) + path('M-2 -10l8 18M2 -10l-8 18', { stroke: '#e8ecf0', sw: 1.4 }) + circle(-6, 10, 3.4, { stroke: '#d8322a', sw: 2 }) + circle(6, 10, 3.4, { stroke: '#d8322a', sw: 2 })));
  // Little motion marks.
  s.push(path('M24 50q4 -6 2 -12M80 34q4 -4 2 -10M150 52q4 -6 0 -10', { stroke: '#ffffff', sw: 1.6, opacity: 0.8 }));
  return s.join('');
}

/** The warm light of the room's lamps, on everybody (FRONT). */
export function warmLight(): string {
  return `<rect width="${CT.w}" height="${CT.h}" fill="#ffe6a0"/>`;
}

// ---- inventory icons ----------------------------------------------------------------------

const shadow = (cx: number, rx: number) => ellipse(cx, 42, rx, 3.2, { fill: '#000000', opacity: 0.28 });

/** Kit's elephant pencil case: a grey zipped pouch that is an elephant —
 *  a big floppy ear, a tusk, and a trunk the zip runs down, its pull for
 *  the tip. Closed, two pencils peek out at the back; with Peanut in it, the
 *  zip is open and his head pops out (pink ears, big shiny eyes, a tuft). */
function pencilCaseArt(withPeanut: boolean): string {
  const s: string[] = [];
  const G = '#a4acb8';
  const GD = '#7c8592';
  const GL = '#cfd5dd';
  s.push(shadow(32, 26));
  // Two pencils peeking out of the zip at the back (closed case only).
  if (!withPeanut) {
    s.push(group(inked('M-2 0h4v-14h-4z', '#ffd34a', 1) + path('M-2 -14l2 -5l2 5z', { fill: '#f2d0a0', stroke: INK, sw: 0.8 }) + circle(0, -18, 0.8, { fill: INK }), 'translate(15 20) rotate(-24)'));
    s.push(group(inked('M-2 0h4v-12h-4z', '#5aa83a', 1) + path('M-2 -12l2 -3l2 3z', { fill: '#2a6a3a', stroke: INK, sw: 0.8 }), 'translate(21 19) rotate(-8)'));
  }
  // The pouch body and the head, one soft shape.
  s.push(inked('M6 24q0 -9 9 -9h22q6 -7 14 -6q10 1 10 11q0 8 -6 11q-3 5 -9 7q-4 2 -10 2h-21q-9 0 -9 -9z', G, 2.2));
  s.push(path('M9 35q14 5 30 2q8 -2 12 -6', { stroke: GD, sw: 3, opacity: 0.6 }));
  s.push(path('M12 19q10 -2 24 -1', { stroke: GL, sw: 2, opacity: 0.9 }));
  // Stitching along the bottom seam.
  s.push(path('M10 37q14 4 30 1', { stroke: '#eef2f6', sw: 0.9, extra: 'stroke-dasharray="1.6 1.8"' }));
  // The big floppy ear, hanging beside the head, pink inside.
  s.push(inked('M44 12q-11 -3 -14 6q-2 9 4 15q4 3 8 1q-1 -5 1 -9q2 -6 1 -13z', GD, 1.8));
  s.push(path('M41 15q-7 -1 -8 5q-1 6 3 10q2 1 4 0q-1 -4 0 -7q1 -4 1 -8z', { fill: '#f4a6b8' }));
  // The eye (friendly, with a lash) and a white tusk.
  s.push(ellipse(51, 18.6, 2.6, 3, { fill: '#ffffff', stroke: INK, sw: 1 }));
  s.push(circle(51.6, 19.2, 1.6, { fill: INK }) + circle(52.2, 18.4, 0.6, { fill: '#ffffff' }));
  s.push(path('M49 15.4l-1.4 -1.6M51 15l-0.4 -1.8', { stroke: INK, sw: 0.8 }));
  s.push(inked('M53 28q1 5 5 5q-2 -2 -2 -5z', '#fffbf0', 1));
  // The trunk, curling at the tip; the zip runs along the top and down it.
  const trunk = 'M57 21q5 3 5 10q0 6 -3 8q-3 1 -3 -2';
  s.push(path(trunk, { stroke: INK, sw: 8.4 }));
  s.push(path(trunk, { stroke: G, sw: 6 }));
  s.push(path('M58.6 24q2 1 2 3M59.4 30h1.6', { stroke: GD, sw: 0.9 }));
  const zipBack = withPeanut ? 'M9 17q2 -2 6 -2h1M35 15h2q5 -6 12 -6q8 1 9 7q4 3 4 10q0 8 -3 11' : 'M9 17q2 -2 6 -2h22q5 -6 12 -6q8 1 9 7q4 3 4 10q0 8 -3 11';
  s.push(path(zipBack, { stroke: INK, sw: 2.4 }));
  s.push(path(zipBack, { stroke: '#e8ecf0', sw: 1, extra: 'stroke-dasharray="1.2 1.2"' }));
  // The zip pull at the trunk's tip.
  s.push(circle(57.4, 37.6, 1.6, { fill: '#c8ccd4', stroke: INK, sw: 0.8 }));
  s.push(inked('M56 39l-1 5h4l-0.6 -5z', '#d8322a', 1));
  if (withPeanut) {
    // The zip open: the red lining, and Peanut popping out of it.
    s.push(inked('M15 16q10 -5 21 0q-10 4 -21 0z', '#8a1e2a', 1.4));
    // His big pink ears, flapping.
    s.push(inked('M18 9q-9 -4 -10 3q0 6 8 5z', '#9aa3ad', 1.4) + path('M16.4 10.4q-5 -2 -6 1.6q0 3 5 3z', { fill: '#f4a6b8' }));
    s.push(inked('M33 9q9 -4 10 3q0 6 -8 5z', '#9aa3ad', 1.4) + path('M34.6 10.4q5 -2 6 1.6q0 3 -5 3z', { fill: '#f4a6b8' }));
    // His head, the tuft, the big shiny eyes, a short trunk over the edge.
    s.push(inked('M17 15q-1 -11 8.5 -11q9.5 0 8.5 11q-4 2 -8.5 2q-4.5 0 -8.5 -2z', '#9aa3ad', 1.6));
    s.push(path('M24 4.4q0 -3 2 -3.4q-1 2 1 3', { stroke: '#3a3142', sw: 1.4 }));
    s.push(circle(22, 10, 2.4, { fill: '#1a1321' }) + circle(29, 10, 2.4, { fill: '#1a1321' }));
    s.push(circle(22.8, 9.2, 0.9, { fill: '#ffffff' }) + circle(29.8, 9.2, 0.9, { fill: '#ffffff' }));
    s.push(circle(19.6, 13, 1.2, { fill: '#f58ea5', opacity: 0.8 }) + circle(31.4, 13, 1.2, { fill: '#f58ea5', opacity: 0.8 }));
    s.push(path('M25.5 12.4q0 4 -1 6q-0.6 2 1.4 2', { stroke: INK, sw: 3.4 }) + path('M25.5 12.4q0 4 -1 6q-0.6 2 1.4 2', { stroke: '#9aa3ad', sw: 1.8 }));
  }
  // (Drawn a little to the right: the curled trunk needs the room.)
  return group(s, 'translate(-3 0)');
}

function strawArt(withWater: boolean): string {
  const s: string[] = [];
  s.push(shadow(32, 20));
  const d = 'M14 38L40 14l2 -6l8 -4';
  s.push(path(d, { stroke: INK, sw: 6.4 }));
  s.push(path(d, { stroke: '#ffffff', sw: 4 }));
  s.push(path(d, { stroke: '#e85a9a', sw: 4, extra: 'stroke-dasharray="3 4"' }));
  s.push(path('M38 16l4 -2', { stroke: INK, sw: 1, opacity: 0.6 }));
  if (withWater) {
    // Water inside the lower part, a drop at the end, a finger on top.
    s.push(path('M16 36L30 23', { stroke: '#7cc4ec', sw: 2.4, opacity: 0.9 }));
    s.push(path('M11 41q-2 4 0 6q2 1 3 -1q0 -2 -3 -5z', { fill: '#7cc4ec', stroke: INK, sw: 1 }));
    s.push(inked('M46 2q6 -2 10 2q2 4 -2 6l-8 2q-3 -4 0 -10z', '#f6cba2', 1.4));
    s.push(path('M50 4q2 2 2 4', { stroke: '#d99a72', sw: 1.2 }));
  }
  return s.join('');
}

export const CANTEEN_ICONS: SvgImageAsset[] = [
  { key: 'icon-pencilcase', width: 64, height: 48, svg: pencilCaseArt(false) },
  { key: 'icon-peanutcase', width: 64, height: 48, svg: pencilCaseArt(true) },
  { key: 'icon-straw', width: 64, height: 48, svg: strawArt(false) },
  { key: 'icon-strawwater', width: 64, height: 48, svg: strawArt(true) },
];

