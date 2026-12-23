/**
 * Mouse Town (chapter4-spec.md §2.5): a cross-section at mouse scale under
 * the attic floorboards and inside the bedroom wall, 1440×450, scrolling.
 * Everything is built from things people lose: matchbox houses, a sock
 * hammock, a cotton-reel table, a stadium of books with a felt pitch, hair
 * clip goals with tea-strainer nets, a lolly-stick fence, pencil floodlights.
 *
 * The room's state lives in small layers over one static backdrop (`bg`):
 * the scoreboard, the gate, the match (`scrum` / `lineup` / `party`), the
 * purple sausage (`ball`), the marble (`marble4`), Kit's feet in a crack,
 * and the close-up `penaltycam` (screen-space layers, from behind Seven).
 * The mice are the cast's own drawings (`art/cast/mouse.ts`), recoloured
 * into the two teams; Steve is the coach's drawing painted silver.
 */
import type { SvgActorAsset, SvgImageAsset } from '../../engine/types';
import { INK, circle, defs, ellipse, glow, grainDefs, grainOverlay, group, inked, line, linear, path, poly, puff, radial, rect, rng, vignette, wobble } from '../../game/art/toon';
import { MOUSE_COACH, MOUSE_KEEPER, SEVEN_BIG_ACTOR } from './cast/mouse';

type Pt = [number, number];

export const MT_W = 1440;
export const MT_H = 450;

/** A layer's box: room coordinates (or screen coordinates for the close-up). */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const B = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });
/** Markup drawn in room coordinates, moved into a layer's box. */
const boxed = (b: Box, body: string | string[]) => group(body, `translate(${-b.x} ${-b.y})`);
const n1 = (v: number): string => String(Math.round(v * 10) / 10);

const HAND = "'Comic Sans MS', 'Chalkboard SE', 'Trebuchet MS', sans-serif";
const PRINT = "'Arial Black', 'Trebuchet MS', Verdana, sans-serif";

/** Felt-tip lettering, squeezed into `width` when given. */
function marker(x: number, y: number, str: string, size: number, fill = '#2a2030', width?: number, rot = 0): string {
  const esc = str.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const fit = width ? ` textLength="${width}" lengthAdjust="spacingAndGlyphs"` : '';
  const tr = rot ? ` transform="rotate(${rot} ${x} ${y})"` : '';
  return `<text x="${x}" y="${y}" font-family="${HAND}" font-size="${size}" font-weight="700" fill="${fill}" text-anchor="middle"${fit}${tr}>${esc}</text>`;
}

/** Bold print lettering, squeezed into `width` when given. */
function print(x: number, y: number, str: string, size: number, fill: string, width?: number, rot = 0): string {
  const esc = str.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const fit = width ? ` textLength="${width}" lengthAdjust="spacingAndGlyphs"` : '';
  const tr = rot ? ` transform="rotate(${rot} ${x} ${y})"` : '';
  return `<text x="${x}" y="${y}" font-family="${PRINT}" font-size="${size}" font-weight="900" fill="${fill}" text-anchor="middle"${fit}${tr}>${esc}</text>`;
}

const shadow = (cx: number, cy: number, rx: number, ry = 3, o = 0.3) => ellipse(cx, cy, rx, ry, { fill: '#1c0c08', opacity: o });

// ---- palette ----------------------------------------------------------------------------

const WOOD = '#8a5a36';
const WOOD_DARK = '#5a3620';
const BOARD_UNDER = '#4e2e1c';
const MORTAR = '#d9b48c';
const PLASTER = '#d8c3a0';
const LATH = '#a77447';
const FELT = '#4f9a4a';
const FELT_DARK = '#3b7a38';
const CHALK = '#eef3e0';
const STICK = '#ecd2a0';
const STICK_SHADE = '#c9a66a';
const MATCH_HEAD = '#d8342a';
const DAY = '#fff4c8';
const PURPLE = '#9a5ad8';
const PURPLE_DARK = '#6a3aa0';
const PURPLE_LIGHT = '#c69af0';
const MARBLE = '#3d7fe0';
const MARBLE_DARK = '#1f4e9e';
const MARBLE_LIGHT = '#a8d0ff';

// ---- the cast's drawings, placed ----------------------------------------------------------

const GY: Record<string, number> = { 'seven-big': 86, 'mouse-guard': 98, 'mouse-coach': 90, 'mouse-keeper': 78 };

/**
 * A cast drawing with its feet at (x, y), scaled `k`, mirrored with `flip`
 * (the side view faces right), its colours swapped by `swap`.
 */
function figure(set: SvgActorAsset, view: 'front' | 'side' | 'back', pose: string, f: number, x: number, y: number, k = 1, flip = false, swap?: Record<string, string>): string {
  let m = set.draw(view, pose, f);
  if (swap) {
    // Two passes through placeholders, so a swap never feeds another.
    const keys = Object.keys(swap);
    keys.forEach((c, i) => (m = m.split(c).join(`@@${i}@@`)));
    keys.forEach((c, i) => (m = m.split(`@@${i}@@`).join(swap[c])));
  }
  return group(m, `translate(${n1(x)} ${n1(y)}) scale(${flip ? -k : k} ${k}) translate(${-set.width / 2} ${-(GY[set.key] ?? set.height)})`);
}

/** The coach's colours: his fur, his blue-sock tracksuit, the bead whistle. */
const COACH_FUR = ['#d4a462', '#ac7f40', '#ecc382', '#f3e0b8'];
const SOCK_BLUE = ['#3f6fc8', '#2b4f9a', '#22386c'];
const BEAD = ['#f2c84b', '#c99124', '#e8402e'];
const FURS: string[][] = [
  ['#9a9aa6', '#74748a', '#bcbcc8', '#e2e2ea'],
  ['#8a5a3c', '#66402a', '#a87250', '#d9b28c'],
  ['#eee8de', '#c7bcad', '#fffdf8', '#fff8ee'],
  COACH_FUR,
  ['#6a5860', '#4a3c44', '#8a7880', '#cbbcc2'],
];
const SOCK_RED = ['#d8473a', '#a52f26', '#6e1c16'];

/** A team player's swap: fur `k` of `FURS`, the team's sock, no whistle (a button). */
function kit(team: 'united' | 'city', k: number): Record<string, string> {
  const out: Record<string, string> = {};
  const fur = FURS[k % FURS.length];
  COACH_FUR.forEach((c, i) => (out[c] = fur[i]));
  const sock = team === 'united' ? SOCK_BLUE : SOCK_RED;
  SOCK_BLUE.forEach((c, i) => (out[c] = sock[i]));
  out[BEAD[0]] = '#f4f1e8';
  out[BEAD[1]] = '#cfc8b4';
  out[BEAD[2]] = sock[1];
  return out;
}

/** Steve: the coach's drawing painted silver from ears to toes (and very still). */
const SILVER_SWAP: Record<string, string> = {
  [COACH_FUR[0]]: '#c6ccd6',
  [COACH_FUR[1]]: '#8f97a6',
  [COACH_FUR[2]]: '#eef2f8',
  [COACH_FUR[3]]: '#dfe4ec',
  [SOCK_BLUE[0]]: '#b4bcc8',
  [SOCK_BLUE[1]]: '#8a93a2',
  [SOCK_BLUE[2]]: '#6f7888',
  '#f4f1e8': '#e8ecf2',
  [BEAD[0]]: '#d6dbe4',
  [BEAD[1]]: '#9aa2b0',
  [BEAD[2]]: '#9aa2b0',
  '#f4a6b8': '#c9cfd9',
  '#d9809a': '#9aa2b0',
  '#ec7590': '#aab2c0',
  '#f2a7b3': '#c6ccd6',
  '#d07f8f': '#8f97a6',
  '#f58ea5': '#d6dbe4',
};

/** The XXL capsule as the mice's football: a purple sausage, a bit bent. */
function sausage(cx: number, cy: number, rot = 0, k = 1): string {
  const body = `M-13 -1C-13 -7 -8 -6 0 -6C8 -6 13 -7 13 -1C13 5 8 5 0 5C-8 5 -13 5 -13 -1Z`;
  return group(
    [
      shadow(0, 6, 13, 2.4),
      inked(body, PURPLE, 1.3),
      path('M0 -6C-1 -2 -1 2 0 5', { stroke: PURPLE_DARK, sw: 1.1 }),
      path('M1 -5.6C8 -5.6 12 -6 12 -1.4', { stroke: PURPLE_LIGHT, sw: 1.6, opacity: 0.8 }),
      path('M-11 -2.4C-11 -5 -8 -5 -5 -5', { stroke: '#e6ccff', sw: 1.2, opacity: 0.8 }),
    ],
    `translate(${n1(cx)} ${n1(cy)}) rotate(${rot}) scale(${k})`
  );
}

/** Peanut's blue marble (glass, a white swirl). */
function marble(cx: number, cy: number, r = 5, shade = true): string {
  return group([
    shade ? shadow(cx, cy + r * 0.9, r * 0.9, r * 0.25) : '',
    circle(cx, cy, r, { fill: MARBLE, stroke: INK, sw: Math.max(0.8, r * 0.16) }),
    path(`M${n1(cx - r * 0.6)} ${n1(cy + r * 0.2)}q${n1(r * 0.5)} ${n1(-r * 0.8)} ${n1(r * 1.1)} ${n1(-r * 0.2)}`, { stroke: '#ffffff', sw: r * 0.22, opacity: 0.75 }),
    path(`M${n1(cx - r * 0.3)} ${n1(cy + r * 0.6)}q${n1(r * 0.6)} ${n1(r * 0.1)} ${n1(r * 0.9)} ${n1(-r * 0.5)}`, { stroke: MARBLE_DARK, sw: r * 0.2, opacity: 0.7 }),
    circle(cx - r * 0.38, cy - r * 0.4, r * 0.26, { fill: MARBLE_LIGHT, opacity: 0.95 }),
  ]);
}

// ---- the backdrop ----------------------------------------------------------------------

/** The ceiling: the attic's floorboards from below, cracks of daylight, the joists. */
function ceiling(): string {
  const s: string[] = [];
  s.push(rect(0, 0, MT_W, 36, { fill: BOARD_UNDER }));
  const r = rng(11);
  // The boards' undersides, with daylight in the gaps between them.
  for (let x = 0; x < MT_W; ) {
    const w = 56 + Math.round(r() * 30);
    s.push(inked(wobble([[x + 1, 0], [x + w - 1, 0], [x + w - 1, 34], [x + 1, 34]], { seed: x + 3, wobble: 0.6 }), r() > 0.5 ? '#6a4128' : '#5e3a24', 1.2));
    s.push(path(`M${x + 6} ${12 + r() * 8}q${w / 2} ${-3 + r() * 6} ${w - 12} ${-2 + r() * 4}`, { stroke: '#7e5032', sw: 1, opacity: 0.6 }));
    x += w;
    if (x < MT_W) {
      s.push(rect(x - 1.4, 0, 2.8, 34, { fill: DAY, opacity: 0.95 }));
      // A faint ray of daylight down into the town.
      s.push(path(`M${x - 1} 34L${x - 14} 150L${x + 12} 150L${x + 1} 34Z`, { fill: DAY, opacity: 0.05 }));
    }
  }
  // The joists, end on: beams hanging down.
  for (const x of [230, 610, 1000, 1250]) {
    s.push(inked(wobble([[x, 30], [x + 30, 30], [x + 30, 60], [x, 60]], { seed: x, wobble: 0.8 }), WOOD, 1.6));
    s.push(path(`M${x + 6} 38q9 6 18 0M${x + 8} 46q7 4 14 0M${x + 11} 53q4 2 8 0`, { stroke: WOOD_DARK, sw: 0.9 }));
  }
  s.push(rect(0, 34, MT_W, 4, { fill: '#2e1a10', opacity: 0.55 }));
  return s.join('');
}

/** The wall shaft: old bricks, the Green Lift, the tunnel and the signs. */
function wallShaft(): string {
  const s: string[] = [];
  s.push(rect(0, 36, 300, 360, { fill: MORTAR }));
  const r = rng(21);
  for (let row = 0; row < 26; row++) {
    const y = 38 + row * 14;
    if (y > 394) break;
    const off = row % 2 ? -18 : 0;
    for (let x = off; x < 300; x += 36) {
      const c = ['#ad5a3e', '#a05035', '#b8664a', '#984a32'][Math.floor(r() * 4)];
      s.push(path(wobble([[x + 1.5, y + 1.5], [x + 34.5, y + 1.5], [x + 34.5, y + 12.5], [x + 1.5, y + 12.5]], { seed: row * 40 + x, wobble: 0.5 }), { fill: c }));
      if (r() < 0.3) s.push(path(`M${x + 6} ${y + 4}l6 1`, { stroke: '#7a3a26', sw: 0.8, opacity: 0.6 }));
    }
  }
  // The shaft's edge against Main Street: a wooden stud.
  s.push(inked(wobble([[292, 36], [306, 36], [306, 396], [292, 396]], { seed: 5, wobble: 0.8 }), WOOD, 1.8));
  // A soft shadow down the shaft and the warm light from the town.
  s.push(rect(0, 36, 300, 360, { fill: 'url(#mtShaft)' }));
  // The tunnel to Kit's room: a round hole with daylight.
  s.push(ellipse(40, 392, 50, 54, { fill: '#3a2016' }));
  s.push(ellipse(40, 394, 40, 44, { fill: 'url(#mtTunnel)' }));
  s.push(path('M-10 392a50 54 0 0 1 100 0', { stroke: INK, sw: 2.4 }));
  s.push(path('M4 360q20 -18 44 -6', { stroke: '#fffbe6', sw: 2, opacity: 0.6 }));
  // Its sign right above it: "↓ KIT'S ROOM", a scrap of a school timetable.
  s.push(group([inked(wobble([[6, 302], [86, 300], [88, 326], [8, 328]], { seed: 31, wobble: 0.8 }), '#f6efd8', 1.4), path('M14.5 308v11M10.5 315.4l4 4.4l4 -4.4', { stroke: '#2a3a8a', sw: 2.4 }), marker(53, 320, "KIT'S ROOM", 11.5, '#2a3a8a', 61)]));
  s.push(circle(46, 303, 2, { fill: '#d8342a', stroke: INK, sw: 0.6 }));
  // The DON'T RUN! sign: a stamp on a pin.
  s.push(group([inked(wobble([[246, 294], [296, 292], [298, 328], [248, 330]], { seed: 33, wobble: 0.6 }), '#fff6e0', 1.4), rect(250, 297, 44, 29, { fill: 'none', stroke: '#c8402e', sw: 1, extra: 'stroke-dasharray="2 2"' }), marker(272, 310, "DON'T", 11, '#c8402e', 36), marker(272, 323, 'RUN!', 11, '#c8402e', 30)]));
  s.push(circle(272, 295, 2, { fill: '#3a7ad8', stroke: INK, sw: 0.6 }));
  return s.join('');
}

/** The Green Lift: the plant's pale shoot from the ceiling down through the floor. */
function greenLift(): string {
  const s: string[] = [];
  s.push(ellipse(150, 34, 14, 5, { fill: '#1a0e08' }));
  s.push(path('M150 30C146 120 154 220 148 300C145 350 152 400 150 452', { stroke: '#4f8a3c', sw: 11 }));
  s.push(path('M150 30C146 120 154 220 148 300C145 350 152 400 150 452', { stroke: '#a8d98a', sw: 7 }));
  s.push(path('M152 40C149 120 156 220 150 300C147 350 154 400 152 452', { stroke: '#d8f2c0', sw: 1.6, opacity: 0.8 }));
  for (const [y, d] of [[96, 1], [168, -1], [236, 1], [310, -1]] as Pt[]) {
    const leaf = `M150 ${y}q${d * 16} -14 ${d * 30} -4q${-d * 12} 12 ${-d * 30} 4z`;
    s.push(inked(leaf, '#8ccd6a', 1.2));
    s.push(path(`M150 ${y}q${d * 14} -6 ${d * 26} -4`, { stroke: '#4f8a3c', sw: 0.8 }));
  }
  // The sign: "GREEN LIFT ↓ KITCHEN. HOLD ON TIGHT! (Down only.)"
  s.push(group([
    inked(wobble([[176, 134], [290, 130], [292, 206], [178, 210]], { seed: 41, wobble: 1 }), '#e8d0a0', 1.6),
    path('M182 140h102', { stroke: '#c9a66a', sw: 0.8 }),
    marker(234, 154, 'GREEN LIFT', 13, '#2f7a2a', 92),
    marker(234, 172, '↓ KITCHEN', 13, '#2f7a2a', 74),
    marker(234, 189, 'HOLD ON TIGHT!', 10.5, '#c8402e', 98),
    marker(234, 202, '(Down only.)', 9.5, '#5a4a3a', 66),
  ]));
  s.push(circle(233, 133, 2.2, { fill: '#e8c84a', stroke: INK, sw: 0.6 }));
  return s.join('');
}

/** The lift car: a matchbox tray hooked onto the shoot (its own layer: it rides). */
export const LIFTCAR_BOX = B(118, 340, 66, 58);
export function liftCar(): string {
  return boxed(LIFTCAR_BOX, [
    path('M150 342q-10 6 -20 16M150 342q10 6 20 16', { stroke: '#6a6a72', sw: 1.4 }),
    circle(150, 343, 3, { fill: 'none', stroke: '#6a6a72', sw: 1.4 }),
    inked(wobble([[124, 360], [176, 358], [178, 392], [122, 392]], { seed: 51, wobble: 0.7 }), '#e8c890', 1.6),
    rect(126, 362, 48, 8, { fill: '#2a62b8' }),
    rect(126, 380, 48, 6, { fill: '#2a62b8' }),
    marker(150, 380, 'LIFT', 9, '#c8402e', 26),
    path('M124 360l2 32', { stroke: '#b58c52', sw: 1 }),
  ]);
}

/** A matchbox house: label colour, a door, a window, a bottle-cap roof, a thimble chimney. */
function house(x: number, w: number, top: number, label: string, seed: number): string {
  const s: string[] = [];
  const base = 394;
  s.push(shadow(x + w / 2, base + 1, w / 2 + 4, 3, 0.35));
  // The box: card sides, the label on the front.
  s.push(inked(wobble([[x, top], [x + w, top], [x + w, base], [x, base]], { seed, wobble: 0.8 }), '#e9d6a8', 1.8));
  s.push(rect(x + 4, top + 6, w - 8, base - top - 12, { fill: label }));
  s.push(path(`M${x + 4} ${top + 14}h${w - 8}M${x + 4} ${base - 14}h${w - 8}`, { stroke: '#f6eed6', sw: 2, opacity: 0.8 }));
  // The striker strip down the side.
  s.push(rect(x + w - 5, top + 4, 4, base - top - 8, { fill: '#7a4a32' }));
  // A door (cut in, a cotton-thread knob) and a round window.
  const dx = x + w / 2 - 9;
  s.push(inked(`M${dx} ${base}v-26q9 -9 18 0v26z`, '#5a3220', 1.4));
  s.push(circle(dx + 13, base - 13, 1.6, { fill: '#e8c84a' }));
  s.push(circle(x + w / 2, top + 26, 8, { fill: '#ffe9a8', stroke: INK, sw: 1.4 }));
  s.push(path(`M${x + w / 2 - 8} ${top + 26}h16M${x + w / 2} ${top + 18}v16`, { stroke: '#7a4a32', sw: 1 }));
  s.push(glow(`mtHouse${seed}`, x + w / 2, top + 26, 18, '#ffd97a', 0.35));
  // The roof: a crimped bottle cap, flat on top.
  const rx = x - 5;
  const rw = w + 10;
  let crimp = `M${rx} ${top + 2}`;
  for (let k = 0; k <= 12; k++) crimp += `L${n1(rx + (rw * k) / 12)} ${top + (k % 2 ? -3 : 2)}`;
  crimp += `L${rx + rw} ${top - 8}L${rx} ${top - 8}Z`;
  s.push(inked(crimp, seed % 2 ? '#d8342a' : '#2f7ad8', 1.4));
  s.push(path(`M${rx + 4} ${top - 5}h${rw - 8}`, { stroke: '#ffffff', sw: 1.2, opacity: 0.5 }));
  // A thimble chimney with a wisp of smoke.
  const cx = x + w - 14;
  s.push(inked(`M${cx - 6} ${top - 8}l1 -14q5 -3 10 0l1 14z`, '#c9ccd4', 1.2));
  for (let k = 0; k < 3; k++) s.push(circle(cx - 3 + k * 3, top - 16, 0.8, { fill: '#8f97a6' }));
  s.push(path(`M${cx} ${top - 24}q-6 -8 0 -14q6 -6 0 -14`, { stroke: '#e8e2d6', sw: 3, opacity: 0.35 }));
  return s.join('');
}

/** Main Street: the lath-and-plaster wall, the houses, the hammock, the table, Steve, the bus stop. */
function mainStreet(): string {
  const s: string[] = [];
  // The wall behind: plaster squeezed through laths, studs, warm light.
  s.push(rect(300, 36, 350, 360, { fill: PLASTER }));
  for (let y = 44; y < 394; y += 16) {
    s.push(rect(300, y, 350, 9, { fill: LATH }));
    s.push(path(`M300 ${y + 9}h350`, { stroke: '#7a5030', sw: 1, opacity: 0.6 }));
  }
  const r = rng(61);
  for (let k = 0; k < 40; k++) s.push(ellipse(310 + r() * 330, 52 + Math.floor(r() * 21) * 16, 4 + r() * 6, 2.5, { fill: '#e9dcc0', opacity: 0.9 }));
  for (const x of [462]) s.push(inked(wobble([[x, 36], [x + 14, 36], [x + 14, 396], [x, 396]], { seed: x, wobble: 0.8 }), WOOD, 1.6));
  s.push(rect(300, 36, 350, 360, { fill: 'url(#mtStreetLight)' }));
  // Birthday-candle lamps on the studs.
  for (const [x, y, c] of [[312, 236, '#f28ab8'], [469, 236, '#7ac8f2']] as [number, number, string][]) {
    s.push(glow(`mtCandle${x}`, x, y - 22, 40, '#ffd27a', 0.4));
    s.push(inked(`M${x - 3} ${y}v-18h6v18z`, c, 1));
    s.push(path(`M${x - 3} ${y - 4}l6 -4M${x - 3} ${y - 10}l6 -4M${x - 3} ${y - 16}l6 -2`, { stroke: '#ffffff', sw: 1.2 }));
    s.push(path(`M${x} ${y - 18}v-3`, { stroke: INK, sw: 0.8 }));
    s.push(path(`M${x} ${y - 30}q-4 6 0 9q4 -3 0 -9z`, { fill: '#ffb347', stroke: '#e86a1a', sw: 0.6 }));
    s.push(inked(`M${x - 6} ${y + 2}h12l-2 3h-8z`, '#c9ccd4', 0.8));
  }
  // The sock hammock between two nails.
  s.push(circle(326, 212, 2.4, { fill: '#9aa2b0', stroke: INK, sw: 0.8 }), circle(472, 212, 2.4, { fill: '#9aa2b0', stroke: INK, sw: 0.8 }));
  s.push(path('M326 212L340 222M472 212L458 222', { stroke: '#e8e2d6', sw: 1.2 }));
  s.push(inked('M338 220Q399 262 460 220Q458 236 444 244Q399 258 354 244Q340 236 338 220Z', '#f2efe6', 1.6));
  for (let k = 0; k < 6; k++) s.push(path(`M${350 + k * 18} ${232 + (k > 0 && k < 5 ? 10 : 4)}q4 3 8 0`, { stroke: '#d8342a', sw: 3, opacity: 0.9 }));
  s.push(inked('M444 244q12 -2 16 -24q6 6 2 18q-6 8 -18 6z', '#d8342a', 1.2));
  // The cotton-reel table: a reel, a bottle-cap plate, one crumb.
  s.push(shadow(381, 395, 20, 3));
  s.push(inked('M366 366h30v4h-4v18h4v6h-30v-6h4v-18h-4z', '#e9cf9a', 1.4));
  s.push(rect(370, 370, 22, 18, { fill: '#3a7ad8' }));
  for (let k = 0; k < 5; k++) s.push(path(`M370 ${372 + k * 3.6}h22`, { stroke: '#7ab0f2', sw: 0.8 }));
  s.push(ellipse(375, 364, 7, 2.4, { fill: '#c9ccd4', stroke: INK, sw: 0.8 }), ellipse(389, 364, 6, 2.2, { fill: '#e8c84a', stroke: INK, sw: 0.8 }));
  s.push(inked('M373 362l3 -3l3 1l-1 3z', '#e0b060', 0.6));
  // The three houses.
  s.push(house(304, 54, 300, '#3f78d8', 1), house(404, 56, 292, '#d84a3a', 2), house(466, 52, 306, '#e8c23a', 3));
  // Steve: a silver mouse on an upturned bottle cap, very still; his hat in front of him.
  let cap = `M524 394`;
  for (let k = 0; k <= 10; k++) cap += `L${n1(524 + 3.4 * k)} ${k % 2 ? 386 : 388}`;
  cap += 'L558 394Z';
  s.push(shadow(541, 395, 18, 3));
  s.push(inked(cap, '#c9ccd4', 1.2));
  s.push(path('M526 390h30', { stroke: '#ffffff', sw: 1, opacity: 0.6 }));
  s.push(figure(MOUSE_COACH, 'front', 'idle', 0, STEVE.x, STEVE.y, 0.86, false, SILVER_SWAP));
  // The hat (upside down, for crumbs) with two crumbs in it.
  s.push(inked('M548 404q1 -7 10 -7q9 0 10 7z', '#2a2030', 1.2), ellipse(558, 404, 12, 2.6, { fill: '#3a3040', stroke: INK, sw: 1 }), circle(555, 400, 1.4, { fill: '#e0b060' }), circle(560, 399, 1.2, { fill: '#e0b060' }));
  // The bus stop: a lolly-stick post, its sign; the matchbox bus on button wheels.
  s.push(inked('M589 394v-144h6v144z', STICK, 1.2));
  s.push(group([inked(wobble([[560, 248], [626, 246], [628, 280], [562, 282]], { seed: 71, wobble: 0.7 }), '#f6efd8', 1.4), print(594, 262, 'BUS 13', 11, '#c8402e', 48), marker(594, 276, '→ STADIUM', 10, '#2a3a8a', 56)]));
  s.push(shadow(599, 393, 34, 3));
  s.push(inked(wobble([[568, 358], [630, 358], [630, 388], [568, 388]], { seed: 73, wobble: 0.6 }), '#e8c890', 1.6));
  s.push(rect(570, 364, 58, 8, { fill: '#e8c23a' }), rect(570, 376, 58, 5, { fill: '#2a62b8' }));
  for (const x of [578, 592, 606]) s.push(rect(x, 361, 9, 9, { fill: '#bfe2ff', stroke: INK, sw: 0.8 }));
  s.push(print(620, 371, '13', 8, '#c8402e'));
  for (const x of [580, 618]) {
    s.push(circle(x, 390, 7, { fill: ['#d8342a', '#3a7ad8'][x === 580 ? 0 : 1], stroke: INK, sw: 1.2 }));
    s.push(circle(x - 2, 388.5, 1, { fill: INK }), circle(x + 2, 388.5, 1, { fill: INK }), circle(x - 2, 391.5, 1, { fill: INK }), circle(x + 2, 391.5, 1, { fill: INK }));
  }
  return s.join('');
}

/** Steve's feet (on the bottle cap) and the spot of his eyes for the wink. */
export const STEVE = { x: 541, y: 387 };

/** A shelf of books on their sides (spines out), one tier of the stands. */
function bookTier(x0: number, x1: number, y: number, h: number, seed: number): string {
  const s: string[] = [];
  const r = rng(seed);
  const cols = ['#c8402e', '#2f6ac8', '#3e9a52', '#e8b23a', '#7a4aa8', '#d86a2a', '#2a8a9a', '#b0303a', '#5a6a8a'];
  let yy = y;
  while (yy < y + h - 4) {
    const bh = 7 + Math.floor(r() * 6);
    const inset = Math.round(r() * 6);
    const c = cols[Math.floor(r() * cols.length)];
    s.push(path(wobble([[x0 + inset, yy], [x1 - inset, yy], [x1 - inset, yy + bh], [x0 + inset, yy + bh]], { seed: seed + yy, wobble: 0.4 }), { fill: c, stroke: INK, sw: 1 }));
    // Title bands along the spine.
    s.push(path(`M${x0 + inset + 10} ${yy + bh / 2}h${(x1 - x0) * 0.2}M${x1 - inset - 40} ${yy + bh / 2}h24`, { stroke: '#f6e8c0', sw: 1.4, opacity: 0.7 }));
    yy += bh;
  }
  // Cotton reels along the front edge: the seats.
  for (let x = x0 + 14; x < x1 - 8; x += 26) {
    const c = cols[Math.floor(r() * cols.length)];
    s.push(rect(x - 6, y - 10, 12, 10, { fill: c, stroke: INK, sw: 0.8 }));
    s.push(rect(x - 8, y - 12, 16, 3, { fill: '#e9cf9a', stroke: INK, sw: 0.8 }));
    s.push(rect(x - 8, y - 1, 16, 2.4, { fill: '#e9cf9a', stroke: INK, sw: 0.6 }));
  }
  return s.join('');
}

/** A pencil floodlight with a thimble lamp. */
function floodlight(x: number): string {
  return [
    glow(`mtFlood${x}`, x, 116, 70, '#fff2c0', 0.4),
    inked(`M${x - 5} 302v-170h10v170z`, '#e8b23a', 1.4),
    path(`M${x - 1.6} 300v-166`, { stroke: '#f6d27a', sw: 1.4 }),
    inked(`M${x - 5} 132l5 -10l5 10z`, '#e9cf9a', 1),
    inked(`M${x - 10} 124q0 -16 10 -16q10 0 10 16z`, '#c9ccd4', 1.4),
    ...[0, 1, 2, 3].map((k) => circle(x - 5 + k * 3.4, 114, 0.9, { fill: '#8f97a6' })),
    ellipse(x, 125, 9, 3, { fill: '#fff8d6', stroke: INK, sw: 1 }),
  ].join('');
}

/** A felt banner on a string. */
function banner(x: number, w: number, y: number, fill: string, label: string, seed: number): string {
  return [
    path(`M${x - 6} ${y - 6}q${w / 2 + 6} 8 ${w + 12} 0`, { stroke: '#e8e2d6', sw: 1 }),
    inked(wobble([[x, y], [x + w, y], [x + w - 4, y + 22], [x + 4, y + 24]], { seed, wobble: 1.2 }), fill, 1.6),
    marker(x + w / 2, y + 17, label, 15, '#fff8e8', w - 30),
  ].join('');
}

/** The goal frame (hair clips) and its tea-strainer net, on the pitch's end line. */
function goal(front: Pt, back: Pt, out: number): string {
  const s: string[] = [];
  const hh = 40;
  const [fx, fy] = front;
  const [bx, by] = back;
  // The net: a tea strainer seen from the side, bulging outwards.
  const net = `M${fx} ${fy - hh}Q${fx + out * 1.4} ${fy - hh - 4} ${fx + out * 1.2} ${(fy + by) / 2 - 6}Q${bx + out} ${by - hh + 6} ${bx} ${by - hh}L${bx} ${by}Q${fx + out} ${(fy + by) / 2 + 6} ${fx} ${fy}Z`;
  s.push(path(net, { fill: '#c9ccd4', opacity: 0.45 }));
  const mesh: string[] = [];
  for (let k = 1; k < 6; k++) {
    const t = k / 6;
    mesh.push(`M${n1(fx + (bx - fx) * t)} ${n1(fy - hh + (by - fy) * t)}q${out * 1.2} ${hh / 2} 0 ${hh}`);
  }
  for (let k = 1; k < 4; k++) mesh.push(`M${fx} ${fy - (hh * k) / 4}Q${fx + out * 1.2} ${(fy + by) / 2 - (hh * k) / 4} ${bx} ${by - (hh * k) / 4}`);
  s.push(path(mesh.join(''), { stroke: '#7a828e', sw: 0.6, opacity: 0.8 }));
  s.push(path(net, { stroke: '#6a6a72', sw: 1.2 }));
  // The handle of the strainer sticks out behind.
  s.push(path(`M${bx} ${by - hh / 2}l${out * 0.9} -14`, { stroke: '#6a6a72', sw: 2.4 }));
  // The hair clips: two posts and the crossbar, dark wire with a wavy edge.
  const clip = (x0: number, y0: number, x1: number, y1: number) => path(`M${x0} ${y0}L${x1} ${y1}`, { stroke: '#2a2030', sw: 3 });
  s.push(clip(bx, by, bx, by - hh), clip(fx, fy, fx, fy - hh), clip(fx, fy - hh, bx, by - hh));
  s.push(path(`M${fx + 1.6} ${fy}v${-hh}`, { stroke: '#6a6a7a', sw: 1, opacity: 0.8 }));
  for (const [x, y] of [[fx, fy], [bx, by]] as Pt[]) s.push(circle(x, y, 2, { fill: '#2a2030' }));
  return s.join('');
}

/** The stadium: the stands, banners, floodlights, the felt pitch with its chalk and goals. */
function stadium(): string {
  const s: string[] = [];
  // The cavity behind: dark wood, warm light.
  s.push(rect(650, 36, 610, 360, { fill: '#6a4228' }));
  for (let x = 650; x < 1260; x += 44) s.push(path(`M${x} 36v360`, { stroke: '#4e2e1c', sw: 1.2, opacity: 0.6 }));
  s.push(rect(650, 36, 610, 360, { fill: 'url(#mtStadiumLight)' }));
  // Three tiers of book stands.
  s.push(bookTier(664, 1236, 188, 36, 81), bookTier(656, 1244, 226, 36, 82), bookTier(650, 1250, 262, 40, 83));
  s.push(banner(690, 170, 146, '#2f6ac8', 'MICE UNITED', 91), banner(1040, 170, 146, '#d8473a', 'MICE CITY', 92));
  s.push(floodlight(652), floodlight(1248));
  // The pitch: green felt with chalk lines.
  const felt = wobble([[692, 300], [1208, 300], [1240, 394], [660, 394]], { seed: 95, wobble: 0.8 });
  s.push(path(felt, { fill: FELT, stroke: INK, sw: 1.8 }));
  for (let k = 0; k < 7; k++) s.push(path(`M${700 - k * 4} ${304 + k * 13}H${1200 + k * 4}`, { stroke: FELT_DARK, sw: 6, opacity: 0.25 }));
  const ch = { stroke: CHALK, sw: 1.6, opacity: 0.9 };
  s.push(path(poly([[700, 305], [1200, 305], [1230, 388], [670, 388]]), ch));
  s.push(path('M950 305L950 388', ch));
  s.push(ellipse(950, 346, 46, 15, { fill: 'none', ...ch }));
  s.push(path(poly([[1171, 318], [1205, 318], [1218, 372], [1180, 372]], false), ch), path(poly([[729, 318], [695, 318], [682, 372], [720, 372]], false), ch));
  s.push(circle(1150, 352, 1.8, { fill: CHALK }), circle(750, 352, 1.8, { fill: CHALK }), circle(950, 346, 1.8, { fill: CHALK }));
  // The goals.
  s.push(goal([672, 368], [686, 326], -24), goal([1228, 368], [1214, 326], 24));
  return s.join('');
}

/** The Attic Stairs: a flight of matchsticks and a matchstick ladder up to the hole. */
function atticStairs(): string {
  const s: string[] = [];
  s.push(rect(1260, 36, 180, 360, { fill: '#5e3a24' }));
  for (let y = 50; y < 394; y += 28) s.push(path(`M1260 ${y}h180`, { stroke: '#4a2c1a', sw: 1, opacity: 0.6 }));
  s.push(inked(wobble([[1260, 36], [1272, 36], [1272, 396], [1260, 396]], { seed: 7, wobble: 0.6 }), WOOD, 1.6));
  // The hole in the floorboards: daylight from the attic.
  s.push(path('M1366 0h56v36h-56z', { fill: '#fff6d0' }));
  s.push(glow('mtHole', 1394, 34, 70, '#fff2c0', 0.55));
  s.push(path('M1366 0v36M1422 0v36', { stroke: INK, sw: 2 }));
  s.push(path('M1370 6h48M1370 14h48', { stroke: '#e8c890', sw: 1, opacity: 0.5 }));
  // The ladder: two matchstick rails, matchstick rungs.
  const match = (x0: number, y0: number, x1: number, y1: number, head = true) =>
    [line([x0, y0], [x1, y1], INK, 4.6), line([x0, y0], [x1, y1], STICK, 2.8), head ? ellipse(x1, y1, 3.2, 2.4, { fill: MATCH_HEAD, stroke: INK, sw: 0.8 }) : ''].join('');
  s.push(match(1378, 30, 1378, 238, false), match(1412, 30, 1412, 238, false));
  for (let y = 46; y < 236; y += 16) s.push(match(1376, y, 1414, y));
  // The flight: steps of stacked matchsticks from the street up to the ladder's foot.
  const steps: string[] = [];
  for (let k = 0; k < 13; k++) {
    const x = 1292 + k * 10;
    const y = 394 - k * 12;
    steps.push(match(x - 2, y, 1438, y));
    steps.push(path(`M${x} ${y + 1}h${1438 - x}v${12}h${-(1438 - x) + 10}z`, { fill: '#c9a66a', opacity: 0.35 }));
  }
  s.push(...steps);
  s.push(path('M1290 396L1440 236', { stroke: STICK_SHADE, sw: 3, opacity: 0.6 }));
  // A tiny sign: "ATTIC ↑".
  s.push(group([inked(wobble([[1282, 300], [1334, 298], [1336, 318], [1284, 320]], { seed: 9, wobble: 0.6 }), '#f6efd8', 1.2), marker(1309, 314, 'ATTIC ↑', 10.5, '#2a3a8a', 40)]));
  return s.join('');
}

/** The ground: the top of the bedroom's ceiling joist, where the mice walk. */
function street(): string {
  const s: string[] = [];
  s.push(rect(0, 394, MT_W, 56, { fill: '#a06c40' }));
  s.push(rect(0, 394, MT_W, 5, { fill: '#c08a52' }));
  s.push(path('M0 394H1440', { stroke: INK, sw: 2 }));
  const r = rng(101);
  for (let k = 0; k < 14; k++) {
    const y = 404 + r() * 42;
    const x = r() * MT_W;
    s.push(path(`M${n1(x)} ${n1(y)}q${40 + r() * 60} ${-2 + r() * 4} ${90 + r() * 120} ${-1 + r() * 2}`, { stroke: '#7a4a2a', sw: 1, opacity: 0.6 }));
  }
  for (let k = 0; k < 6; k++) s.push(circle(120 + k * 240 + r() * 60, 430 + r() * 12, 2.2, { fill: '#9aa2b0', stroke: INK, sw: 0.6 }));
  // The hole the shoot goes down by, towards the kitchen.
  s.push(ellipse(150, 448, 16, 6, { fill: '#1a0e08' }));
  // Crumbs, a lost button, a sequin.
  s.push(circle(700, 418, 1.6, { fill: '#e0b060' }), circle(1010, 436, 1.4, { fill: '#e0b060' }), circle(860, 444, 4, { fill: '#e84a8a', stroke: INK, sw: 0.8 }), circle(1180, 430, 2, { fill: '#9ae0ff', opacity: 0.9 }));
  return s.join('');
}

/** The whole static backdrop (`bg`, BEHIND). */
export function mouseTownBg(): string {
  return [
    defs(
      grainDefs(17),
      linear('mtShaft', 0, 0, 300, 0, [[0, '#1a0c06', 0.35], [0.6, '#1a0c06', 0.05], [1, '#ffcf7a', 0.1]]),
      radial('mtTunnel', 40, 394, 44, [[0, '#fff8dc'], [0.55, '#f2d9a0'], [1, '#8a6a4a']]),
      radial('mtStreetLight', 470, 260, 260, [[0, '#ffcf7a', 0.25], [1, '#2a140a', 0.25]]),
      radial('mtStadiumLight', 950, 220, 420, [[0, '#ffe8a8', 0.28], [1, '#1a0c06', 0.3]])
    ),
    wallShaft(),
    mainStreet(),
    stadium(),
    atticStairs(),
    greenLift(),
    ceiling(),
    street(),
    grainOverlay(MT_W, MT_H, 0.3, 0.22),
    vignette('mtVig', MT_W, MT_H, 0.3),
  ].join('');
}

// ---- state layers ------------------------------------------------------------------------

/**
 * Kit's shoes over a crack in the floorboards (`feet`, while Kit is in the
 * attic), and Wanda's trainers beside them when she is up there too: the
 * soles' shadows, Kit's plain with a heel, Wanda's with a zigzag tread.
 */
export const FEET_BOX = B(1250, 0, 104, 84);
export function feet(wanda: boolean): string {
  const sole = (x: number, rx: number) => ellipse(x, 17, rx, 6, { fill: '#2a1a24', opacity: 0.85 });
  const s = [rect(1266, 0, 72, 34, { fill: DAY }), glow('mtFeet', 1302, 30, 50, '#fff2c0', 0.4)];
  if (!wanda) s.push(sole(1290, 13), sole(1316, 13));
  else {
    // Kit's shoes on the left, a little smaller to make room.
    s.push(sole(1278, 9.5), sole(1297, 9.5), ellipse(1272, 17, 2.6, 4.4, { fill: '#160c14', opacity: 0.7 }), ellipse(1291, 17, 2.6, 4.4, { fill: '#160c14', opacity: 0.7 }));
    // Wanda's trainers: a wide, rounded sole, the tread showing as light zigzags.
    for (const x of [1314, 1331]) {
      s.push(path(`M${x - 8} 17c0 -6 3 -7 8 -7s8 1 8 7s-3 7 -8 7s-8 -1 -8 -7z`, { fill: '#2a1a24', opacity: 0.85 }));
      s.push(path(`M${x - 5} 14l2 2l2 -2l2 2l2 -2l2 2M${x - 5} 19l2 2l2 -2l2 2l2 -2l2 2`, { stroke: '#8a7060', sw: 0.9, opacity: 0.8 }));
    }
  }
  s.push(path('M1266 0v34M1338 0v34', { stroke: INK, sw: 1.6 }));
  return boxed(FEET_BOX, s);
}

/** The scoreboard: a calendar page on a nail, 7 : 7 (8 : 7 after the goal). */
export const SCORE_BOX = B(890, 64, 120, 88);
export function scoreboard(goal: boolean): string {
  return boxed(SCORE_BOX, [
    path('M950 68l-1 6', { stroke: '#6a6a72', sw: 2 }),
    circle(950, 68, 2.4, { fill: '#9aa2b0', stroke: INK, sw: 0.8 }),
    inked(wobble([[898, 76], [1002, 74], [1004, 146], [900, 148]], { seed: 111, wobble: 0.8 }), '#fbf6ea', 1.6),
    rect(900, 76, 102, 14, { fill: '#d8342a' }),
    ...[0, 1, 2, 3, 4, 5].map((k) => circle(910 + k * 16, 80, 1.8, { fill: '#fbf6ea', stroke: INK, sw: 0.5 })),
    print(951, 101, 'MICE UNITED', 9, '#2f6ac8', 80),
    print(951, 128, goal ? '8 : 7' : '7 : 7', 24, '#2a2030'),
    print(951, 142, 'MICE CITY', 9, '#d8473a', 66),
    goal ? path('M922 116l8 -6', { stroke: '#e8402e', sw: 1.4 }) : '',
  ]);
}

/** The fans in the stands (`fans`, 4 frames): blue scarves left, red right. */
export const FANS_BOX = B(650, 150, 600, 150);
const FAN_SPOTS: Array<[number, number, 'united' | 'city']> = [
  [690, 228, 'united'], [742, 264, 'united'], [790, 226, 'united'], [838, 262, 'united'], [884, 228, 'united'],
  [1012, 228, 'city'], [1060, 262, 'city'], [1108, 226, 'city'], [1156, 264, 'city'], [1206, 228, 'city'], [940, 264, 'united'],
];
function fansFrame(f: number): string {
  const s: string[] = [];
  FAN_SPOTS.forEach(([x, y, team], i) => {
    const fr = (f + i) % 4;
    const fur = FURS[(i * 3) % FURS.length];
    const swap: Record<string, string> = { '#8a5a3c': fur[0], '#66402a': fur[1], '#a87250': fur[2], '#d9b28c': fur[3] };
    const hop = [0, -3, -1, -4][(f + i) % 4];
    s.push(figure(SEVEN_BIG_ACTOR, 'front', 'cheer', fr, x, y + hop, 0.5, i % 2 === 1, swap));
    // The scarf, round the neck.
    const c = team === 'united' ? ['#2f6ac8', '#f4f1e8'] : ['#d8473a', '#f4f1e8'];
    s.push(path(`M${x - 7} ${y + hop - 21}q7 4 14 0`, { stroke: c[0], sw: 4 }));
    s.push(path(`M${x - 5} ${y + hop - 20}l-1 9`, { stroke: c[0], sw: 3 }), path(`M${x - 5.6} ${y + hop - 15}l1.6 0`, { stroke: c[1], sw: 1.4 }));
  });
  // Waving paper flags.
  for (const [x, y, c] of [[716, 200, '#2f6ac8'], [864, 204, '#2f6ac8'], [1036, 202, '#d8473a'], [1182, 200, '#d8473a']] as [number, number, string][]) {
    const w = f % 2 ? 2 : -2;
    s.push(path(`M${x} ${y + 34}V${y}`, { stroke: '#e8c890', sw: 1.4 }), inked(`M${x} ${y}q8 ${w} 16 0v10q-8 ${-w} -16 0z`, c, 1));
  }
  return boxed(FANS_BOX, s);
}
export const FANS_FRAMES: SvgImageAsset[] = [0, 1, 2, 3].map((f) => ({ key: `mt-fans-${f}`, width: FANS_BOX.w, height: FANS_BOX.h, svg: fansFrame(f) }));

/** A rolling dust cloud of footballers: tails, feet, socks, and the ball popping out. */
export const SCRUM_BOX = B(860, 282, 180, 104);
function scrumFrame(f: number, ball: 'sausage' | 'marble'): string {
  const s: string[] = [];
  const r = rng(200 + f * 13);
  const cx = 950 + [0, 4, -2, 3][f];
  const cy = 338;
  // Tails and feet sticking out (behind the cloud first).
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + f * 0.7;
    const x = cx + Math.cos(a) * 52;
    const y = cy + Math.sin(a) * 24;
    s.push(path(`M${n1(cx + Math.cos(a) * 30)} ${n1(cy + Math.sin(a) * 14)}Q${n1(x + 8)} ${n1(y - 12)} ${n1(x)} ${n1(y)}`, { stroke: INK, sw: 4 }), path(`M${n1(cx + Math.cos(a) * 30)} ${n1(cy + Math.sin(a) * 14)}Q${n1(x + 8)} ${n1(y - 12)} ${n1(x)} ${n1(y)}`, { stroke: '#f2a7b3', sw: 2.2 }));
  }
  s.push(ellipse(cx, 380, 60, 5, { fill: '#1c0c08', opacity: 0.25 }));
  s.push(inked(puff(cx, cy, 52, 32, 11, 300 + f, 0.3), '#e8dcc4', 2));
  s.push(path(puff(cx + 6, cy + 6, 36, 20, 8, 310 + f, 0.3), { fill: '#d4c4a6', opacity: 0.7 }));
  // Bits of the players: socks, a fist, ears, an eye.
  const bits = [
    ['M-6 0q6 -8 12 0l-2 10h-8z', '#3f6fc8'],
    ['M-6 0q6 -8 12 0l-2 10h-8z', '#d8473a'],
    ['M-5 0a5 5 0 1 1 10 0a5 5 0 1 1 -10 0z', '#f4a6b8'],
    ['M-6 -2h12v6h-12z', '#d8473a'],
  ];
  bits.forEach(([d, c], k) => {
    const x = cx - 30 + k * 20 + r() * 8;
    const y = cy - 14 + r() * 24;
    s.push(group(inked(d, c, 1.2), `translate(${n1(x)} ${n1(y)}) rotate(${Math.round(r() * 360)})`));
  });
  // Feet kicking out below.
  for (let k = 0; k < 4; k++) s.push(ellipse(cx - 36 + k * 24 + (f % 2) * 6, 366 + (k % 2) * 4, 6, 3, { fill: '#f2a7b3', stroke: INK, sw: 1 }));
  // An eye or two in the dust, and stars.
  s.push(circle(cx - 14 + f * 4, cy - 6, 3, { fill: '#ffffff', stroke: INK, sw: 1 }), circle(cx - 13 + f * 4, cy - 6, 1.4, { fill: INK }));
  for (let k = 0; k < 3; k++) {
    const x = cx - 40 + r() * 80;
    const y = cy - 40 + r() * 10;
    s.push(path(`M${n1(x)} ${n1(y - 5)}l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z`, { fill: '#fff2a8', stroke: INK, sw: 0.8 }));
  }
  // The ball, popping out somewhere new each frame.
  const [bx, by, rot] = ([[cx + 44, cy - 20, -30], [cx - 48, cy + 4, 20], [cx + 10, cy - 34, 60], [cx + 40, cy + 18, -10]] as [number, number, number][])[f];
  s.push(ball === 'sausage' ? sausage(bx, by, rot) : marble(bx, by, 6, false));
  return boxed(SCRUM_BOX, s);
}
export const SCRUM_FRAMES: SvgImageAsset[] = [0, 1, 2, 3].map((f) => ({ key: `mt-scrum-${f}`, width: SCRUM_BOX.w, height: SCRUM_BOX.h, svg: scrumFrame(f, 'sausage') }));
export const MATCH_FRAMES: SvgImageAsset[] = [0, 1, 2, 3].map((f) => ({ key: `mt-match-${f}`, width: SCRUM_BOX.w, height: SCRUM_BOX.h, svg: scrumFrame(f, 'marble') }));

/** The ten players in a row, all looking left (towards the toot): `lineup`. */
export const LINEUP_BOX = B(700, 250, 500, 110);
const LINEUP_X = [742, 786, 830, 874, 918, 1032, 1076, 1120, 1158, 962];
export function lineup(): string {
  const s: string[] = [];
  LINEUP_X.forEach((x, i) => {
    const team = i % 2 ? 'city' : 'united';
    s.push(shadow(x, 349, 12, 2.4, 0.3));
    s.push(figure(MOUSE_COACH, 'side', 'idle', (i * 3) % 8, x, 348, 0.78, true, kit(team, i)));
  });
  return boxed(LINEUP_BOX, s);
}

/** The players dancing after the goal (`party`, 4 frames). */
export const PARTY_BOX = LINEUP_BOX;
function partyFrame(f: number): string {
  const s: string[] = [];
  LINEUP_X.forEach((x, i) => {
    const team = i % 2 ? 'city' : 'united';
    const hop = [0, -6, -2, -8][(f + i) % 4];
    s.push(shadow(x, 349, 12 - Math.abs(hop) / 2, 2.4, 0.3));
    const view = (f + i) % 3 === 0 ? 'side' : 'front';
    s.push(figure(MOUSE_COACH, view, 'talk', (f + i) % 4, x + ((f + i) % 2 ? 2 : -2), 348 + hop, 0.78, (i + f) % 2 === 0, kit(team, i)));
  });
  // Confetti (paper punch dots).
  const r = rng(400 + f);
  for (let k = 0; k < 26; k++) s.push(circle(710 + r() * 480, 256 + r() * 70, 1.6, { fill: ['#e84a8a', '#3a7ad8', '#e8c23a', '#3e9a52', '#ffffff'][k % 5] }));
  return boxed(PARTY_BOX, s);
}
export const PARTY_FRAMES: SvgImageAsset[] = [0, 1, 2, 3].map((f) => ({ key: `mt-party-${f}`, width: PARTY_BOX.w, height: PARTY_BOX.h, svg: partyFrame(f) }));

/** Where the purple sausage lies: at the coach's feet. */
export const BALL_AT = { x: 958, y: 372 };
export const BALL_BOX = B(BALL_AT.x - 18, BALL_AT.y - 12, 36, 24);
export function ballArt(): string {
  return boxed(BALL_BOX, sausage(BALL_AT.x, BALL_AT.y - 1, -8));
}

/**
 * Where the marble lies, by state (the point it touches the felt): at the
 * coach's feet, on the penalty spot, in the net. On the pitch it lies just
 * above the fence's sticks, so the fence never hides it.
 */
export const MARBLE_AT = { feet: { x: 976, y: 373 }, spot: { x: 1146, y: 372 }, net: { x: 1236, y: 340 } };
/** The marble's radius in the side view (Peanut's ball, big enough to spot). */
export const MARBLE4_R = 7;
export const MARBLE4_BOX = B(960, 320, 300, 72);
export function marble4(where: 'feet' | 'spot' | 'net'): string {
  const p = MARBLE_AT[where];
  const r = MARBLE4_R;
  const cy = p.y - r;
  return boxed(MARBLE4_BOX, [
    // A thicker ink ring, the marble, and a bright white glint.
    circle(p.x, cy, r + 0.9, { fill: INK }),
    marble(p.x, cy, r, where !== 'net'),
    circle(p.x - r * 0.42, cy - r * 0.46, 1.5, { fill: '#ffffff' }),
  ]);
}

/** The lolly-stick fence along the front of the pitch, with the gate's gap. */
export const GATE_GAP = { x0: 858, x1: 906 };
export const FENCE_BOX = B(640, 338, 620, 60);
export function fence(): string {
  const s: string[] = [];
  const stick = (x: number) => inked(`M${x} 396v-19q3.5 -4 7 0v19z`, STICK, 1.1) + path(`M${x + 5} 394v-16`, { stroke: STICK_SHADE, sw: 1 });
  for (let x = 650; x < 1250; x += 13) {
    if (x + 7 > GATE_GAP.x0 && x < GATE_GAP.x1) continue;
    s.push(stick(x));
  }
  s.push(inked(`M648 382h${GATE_GAP.x0 - 648}v4h${-(GATE_GAP.x0 - 648)}z`, STICK, 1), inked(`M${GATE_GAP.x1} 382h${1252 - GATE_GAP.x1}v4h${-(1252 - GATE_GAP.x1)}z`, STICK, 1));
  // The gate posts: two pencils, a ribbon arch with tiny flags.
  for (const x of [GATE_GAP.x0 - 6, GATE_GAP.x1]) {
    s.push(inked(`M${x} 396v-48h6v48z`, x < 880 ? '#3e9a52' : '#d8342a', 1.2));
    s.push(inked(`M${x} 348l3 -7l3 7z`, '#e9cf9a', 0.8));
  }
  return boxed(FENCE_BOX, s);
}

/** The gate: a matchbox drawer across the gap (closed) or slid aside to the left, in front of the fence (open). */
export const GATE_BOX = B(794, 330, 120, 68);
export function gateArt(open: boolean): string {
  const x = open ? GATE_GAP.x0 - 58 : GATE_GAP.x0;
  return boxed(GATE_BOX, [
    path(`M${GATE_GAP.x0 - 3} 344Q882 330 ${GATE_GAP.x1 + 3} 344`, { stroke: '#e8e2d6', sw: 1.2 }),
    ...[866, 876, 888, 898].map((fx, k) => inked(`M${fx} ${338 + (k === 1 || k === 2 ? -1 : 2)}l4 6l-8 0z`, ['#2f6ac8', '#d8473a', '#e8c23a', '#3e9a52'][k], 0.6)),
    inked(wobble([[x, 370], [x + 48, 370], [x + 48, 396], [x, 396]], { seed: 121, wobble: 0.5 }), '#e8c890', 1.6),
    rect(x + 3, 374, 42, 6, { fill: '#2a62b8' }),
    rect(x + 3, 386, 42, 5, { fill: '#2a62b8' }),
    open ? '' : marker(x + 24, 385, 'MICE ONLY', 7.5, '#c8402e', 40),
    path(`M${x + 2} 372v22`, { stroke: '#b58c52', sw: 1 }),
  ]);
}

/** The running mice past the DON'T RUN! sign (`runners`, an ambient moves them). */
export const RUNNERS_BOX = B(-12, 340, 138, 70);
export function runners(): string {
  const swap1: Record<string, string> = { '#8a5a3c': '#9a9aa6', '#66402a': '#74748a', '#a87250': '#bcbcc8', '#d9b28c': '#e2e2ea' };
  return boxed(RUNNERS_BOX, [
    figure(SEVEN_BIG_ACTOR, 'side', 'walk', 1, 36, 402, 0.8, false, swap1),
    figure(SEVEN_BIG_ACTOR, 'side', 'walk', 3, 88, 404, 0.75),
    path('M4 392h12M0 384h10', { stroke: '#e8dcc4', sw: 2, opacity: 0.7 }),
  ]);
}

/** A MICE CITY player sitting on Seven in the match (`pile`, staging). */
export const PILE_BOX = B(0, 0, 90, 90);
export function pile(): string {
  return group([figure(MOUSE_COACH, 'front', 'talk', 1, 45, 70, 0.7, false, kit('city', 4)), path('M18 20l4 6M70 18l-3 7M45 8v7', { stroke: '#fff2a8', sw: 2 })]);
}

/**
 * The players who carry Seven after the goal (`carriers`, staging): three of
 * them in a huddle, paws up, in the teams' kits. Drawn round a local point
 * (`CARRY_FEET`): Seven's feet before they lift him.
 */
export const CARRY_BOX = B(0, 0, 110, 84);
export const CARRY_FEET = { x: 55, y: 74 };
export function carriers(): string {
  const s: string[] = [];
  // Feet 4 px in front of Seven's (so they stand on the pitch just before him).
  const spots: Array<[number, number, 'united' | 'city', number]> = [
    [28, 78, 'city', 1],
    [82, 78, 'united', 2],
    [55, 80, 'united', 0],
  ];
  spots.forEach(([x, y, team, k], i) => {
    const fur = FURS[(k * 2 + 1) % FURS.length];
    const swap: Record<string, string> = { '#8a5a3c': fur[0], '#66402a': fur[1], '#a87250': fur[2], '#d9b28c': fur[3] };
    s.push(shadow(x, y - 1, 14, 2.6, 0.3));
    s.push(figure(SEVEN_BIG_ACTOR, 'front', 'cheer', (i * 2) % 4, x, y, 0.72, i === 1, swap));
    const c = team === 'united' ? '#2f6ac8' : '#d8473a';
    s.push(path(`M${x - 10} ${y - 30}q10 5 20 0`, { stroke: c, sw: 5 }));
  });
  return s.join('');
}

/** The BIGGEST crumb in Mouse Town (`crumb`, staging, D7): a lump of bread with holes. */
export const CRUMB_BOX = B(0, 0, 32, 26);
export function crumb(): string {
  return group([
    inked(puff(16, 13, 12, 9, 7, 77, 0.28), '#e8b866', 1.6),
    path(puff(18, 15, 8, 5, 6, 78, 0.3), { fill: '#f6d898', opacity: 0.9 }),
    path('M8 9q3 -3 7 -2', { stroke: '#b8823a', sw: 1.4 }),
    ellipse(13, 13, 1.6, 1.2, { fill: '#b8823a' }),
    ellipse(20, 11, 1.3, 1, { fill: '#b8823a' }),
    ellipse(19, 17, 1.4, 1.1, { fill: '#b8823a' }),
  ]);
}

/** Steve's wink: one silver eyelid over his left eye (`stevewink`, staging). */
const WINK_EYE = { x: STEVE.x + 5.3, y: STEVE.y - 36 };
export const WINK_BOX = B(WINK_EYE.x - 8, WINK_EYE.y - 8, 16, 16);
export function steveWink(): string {
  return boxed(WINK_BOX, [ellipse(WINK_EYE.x, WINK_EYE.y, 3.4, 3.4, { fill: '#c6ccd6' }), path(`M${n1(WINK_EYE.x - 3.4)} ${WINK_EYE.y}q3.4 2.6 6.8 0`, { stroke: INK, sw: 1.1 })]);
}

// ---- the close-up `penaltycam` (screen space, 960×450, from behind Seven) ---------------------

export const PC_BOX = B(0, 0, 960, 450);
/** Where Brian stands in the close-up (his feet), the goal's middle. */
export const PC_KEEPER = { x: 500, y: 344 };
export const PC_KEEPER_K = 2.5;
/** Seven seen from behind (his feet, below the frame's edge). */
export const PC_SEVEN = { x: 660, y: 486 };
export const PC_SEVEN_K = 2.1;
/** The marble on the penalty spot, and where it ends. */
export const PC_SPOT = { x: 560, y: 410 };
export const PC_LEFT = { x: 326, y: 256 };
export const PC_RIGHT = { x: 708, y: 214 };
/** The coach peeking in at the right edge. */
export const PC_COACH = { x: 890, y: 470 };

export function pcBack(): string {
  const s: string[] = [];
  s.push(defs(linear('pcFelt', 0, 250, 0, 450, [[0, '#3b7a38'], [1, '#5cae56']]), radial('pcLight', 500, 180, 520, [[0, '#ffe8a8', 0.35], [1, '#1a0c06', 0.2]]), grainDefs(23)));
  // The stands far behind, out of focus: books and fans as soft shapes.
  s.push(rect(0, 0, 960, 260, { fill: '#6a4228' }));
  const r = rng(601);
  for (let k = 0; k < 9; k++) s.push(rect(0, 40 + k * 26, 960, 24, { fill: ['#c8402e', '#2f6ac8', '#3e9a52', '#e8b23a', '#7a4aa8'][k % 5], opacity: 0.35 }));
  for (let k = 0; k < 26; k++) {
    const x = 20 + k * 37 + r() * 10;
    const y = 120 + (k % 3) * 40 + r() * 10;
    s.push(ellipse(x, y, 12, 14, { fill: '#8a7a72', opacity: 0.5 }), circle(x - 8, y - 12, 6, { fill: '#c99aa6', opacity: 0.5 }), circle(x + 8, y - 12, 6, { fill: '#c99aa6', opacity: 0.5 }));
    s.push(path(`M${n1(x - 10)} ${n1(y + 4)}h20`, { stroke: x < 480 ? '#2f6ac8' : '#d8473a', sw: 5, opacity: 0.6 }));
  }
  // The felt, in perspective, with the chalk box and the spot.
  s.push(path('M0 250H960V450H0Z', { fill: 'url(#pcFelt)' }));
  s.push(path('M120 344H880M220 344L150 450M780 344L850 450M300 344L270 392H730L700 344', { stroke: CHALK, sw: 3, opacity: 0.85 }));
  s.push(ellipse(PC_SPOT.x, PC_SPOT.y + 4, 9, 3.5, { fill: CHALK }));
  // The goal: hair-clip posts and crossbar, the tea-strainer net behind.
  s.push(path('M268 344V118H732V344', { fill: '#c9ccd4', opacity: 0.25 }));
  const mesh: string[] = [];
  for (let x = 284; x < 732; x += 22) mesh.push(`M${x} 122V340`);
  for (let y = 134; y < 344; y += 22) mesh.push(`M272 ${y}H728`);
  s.push(path(mesh.join(''), { stroke: '#8a929e', sw: 1.2, opacity: 0.6 }));
  s.push(path('M268 346V116H732V346', { stroke: '#1e1424', sw: 12 }));
  s.push(path('M268 346V116H732V346', { stroke: '#3a3446', sw: 7 }));
  s.push(path('M264 140h8M264 180h8M264 220h8M264 260h8M264 300h8M728 140h8M728 180h8M728 220h8M728 260h8M728 300h8', { stroke: '#6a6478', sw: 2 }));
  s.push(path('M270 120V342', { stroke: '#8a849a', sw: 1.6, opacity: 0.7 }));
  s.push(rect(0, 0, 960, 450, { fill: 'url(#pcLight)' }));
  s.push(grainOverlay(960, 450, 0.25, 0.15));
  // The close-up's frame: a dark iris round the edges.
  s.push(defs(radial('pcIris', 480, 230, 560, [[0, '#000000', 0], [0.72, '#000000', 0], [0.86, '#140a1c', 0.55], [1, '#140a1c', 0.9]], 330)));
  s.push(rect(0, 0, 960, 450, { fill: 'url(#pcIris)' }));
  s.push(rect(6, 6, 948, 438, { fill: 'none', stroke: '#140a1c', sw: 12 }, 26));
  return s.join('');
}

/** Brian in the close-up: idle (the middle), his dive to the screen's left, the sandwich. */
export function pcKeeper(pose: 'idle' | 'dive1' | 'dive2' | 'crouch'): string {
  const { x, y } = PC_KEEPER;
  const k = PC_KEEPER_K;
  if (pose === 'idle') return group([shadow(x, y + 2, 44, 7, 0.35), figure(MOUSE_KEEPER, 'front', 'idle', 0, x, y, k)]);
  if (pose === 'crouch') return group([shadow(x, y + 2, 44, 7, 0.35), figure(MOUSE_KEEPER, 'front', 'jumpleft', 0, x, y, k)]);
  if (pose === 'dive1') return group([shadow(x - 110, y + 2, 50, 7, 0.25), figure(MOUSE_KEEPER, 'front', 'jumpleft', 1, x - 110, y - 40, k)]);
  return group([shadow(x - 150, y + 2, 70, 8, 0.35), figure(MOUSE_KEEPER, 'front', 'jumpleft', 2, x - 120, y, k)]);
}
/**
 * The crumb sandwich Brian bites (MIDDLE): resting on his right glove (the
 * screen's right) by his cheek, tilted to his mouth, a bite out of its near end.
 */
export const PC_SANDWICH = { x: PC_KEEPER.x + 39, y: PC_KEEPER.y - 62 };
export function pcSandwich(): string {
  const { x, y } = PC_SANDWICH;
  return group(
    [
      inked('M-19 4h38l-3 9h-32z', '#e8c07a', 2),
      inked('M-19 -2h38v6h-38z', '#6ab04a', 1.6),
      inked('M-19 -12q19 -10 38 0v10h-38z', '#f0d08a', 2),
      // The bite: a round notch out of the end nearest his mouth.
      path('M-20 -9a6 6 0 0 0 0 13', { fill: '#6a4228', stroke: INK, sw: 1.6 }),
      ...[0, 1, 2].map((kk) => circle(-7 + kk * 9, -8, 1.5, { fill: '#c99a4a' })),
    ],
    `translate(${x} ${y}) rotate(-14)`
  );
}
/** The coach peeking in at the right edge. */
export function pcCoach(): string {
  return figure(MOUSE_COACH, 'front', 'talk', 1, PC_COACH.x, PC_COACH.y, 2.2, true);
}
/** The open mouths of the close-up (the game shows them by turns with the
 *  drawn smiles while a line is up): where each big face's mouth is, its size
 *  and how its head lies. */
const mouthAt = (x: number, y: number, r: number, deg = 0) => ({ x, y, r, deg, box: B(x - 24, y - 24, 48, 48) });
export const PC_MOUTHS = {
  pckeeper: mouthAt(500, 287, 7),
  pcdive2: mouthAt(292, 296, 7, -94),
  pccoach: mouthAt(PC_COACH.x, 408, 10),
};
export function pcMouth(of: keyof typeof PC_MOUTHS): string {
  const { x, y, r, deg, box } = PC_MOUTHS[of];
  return boxed(box, group([
    ellipse(0, r * 0.7, r, r * 1.1, { fill: '#5a1f2a', stroke: INK, sw: 2.6 }),
    ellipse(0, r * 1.35, r * 0.55, r * 0.32, { fill: '#e8687e' }),
    path(`M${n1(-r * 0.5)} ${n1(-r * 0.2)}h${n1(r)}v${n1(r * 0.75)}h${n1(-r)}Z`, { fill: '#fffdf4', stroke: INK, sw: 1.2 }),
    path(`M0 ${n1(-r * 0.2)}v${n1(r * 0.75)}`, { stroke: INK, sw: 1 }),
  ], `translate(${x} ${y}) rotate(${deg})`));
}
/** Seven from behind: ready, and kicking. */
export function pcSeven(kick: boolean): string {
  return kick ? figure(SEVEN_BIG_ACTOR, 'back', 'kick', 2, PC_SEVEN.x, PC_SEVEN.y - 20, PC_SEVEN_K) : figure(SEVEN_BIG_ACTOR, 'back', 'idle', 0, PC_SEVEN.x, PC_SEVEN.y, PC_SEVEN_K);
}
/** The marble in the close-up (its own layer, so it can roll and fly). */
export const PC_MARBLE_BOX = B(PC_SPOT.x - 16, PC_SPOT.y - 16, 32, 32);
export function pcMarble(): string {
  return boxed(PC_MARBLE_BOX, marble(PC_SPOT.x, PC_SPOT.y, 12));
}
