import { INK, circle, ellipse, group, inked, line, linear, defs, path, puff, rect, text, type Pt } from '../../game/art/toon';
import { CL } from './classroom';
import { FLOWERS, flowerArt, vine, vineLeaf } from './flower';

/**
 * Mrs Twigg's classroom in chapter 5: a sleeping flower hangs over the board,
 * its vines are in the room, Big Ben is green in the window. On the board the
 * exercise a trunk writes, on its ledge the chalk and the rubbers; the locked
 * drawer with its four number wheels; the ticket in close-up. On the next
 * Monday: rule number eight. Room coordinates; `…_BOX` is the layer's box.
 */

const HAND = "'Comic Sans MS', 'Chalkboard SE', 'Trebuchet MS', sans-serif";
const CHALK = '#f6f3e8';
const WOOD = '#d69a52';
const WOOD_DARK = '#a8692c';
const RED = '#d8352a';

// ---- the board ------------------------------------------------------------------------------

export const BOARD5_BOX = CL.board;
const chalk = (x: number, y: number, s: string, size: number, rotate = 0): string => text(x, y, s, { size, fill: CHALK, anchor: 'start', family: HAND, weight: 700, rotate });

/** Tuesday's heading, right of the flower. */
export function boardTuesday(): string {
  return chalk(438, 86, 'Tuesday – English', 16) + path('M438 92h152', { stroke: CHALK, sw: 1.6, opacity: 0.8 }) + chalk(438, 112, 'Open your books at page 7.', 12);
}
export function boardMonday(): string {
  return chalk(270, 84, 'Monday – English', 16) + path('M270 90h150', { stroke: CHALK, sw: 1.6, opacity: 0.8 });
}

/** The exercise: four sums, each its own layer (a trunk writes them one by one), a bit crooked. */
export const SUMS = [
  { str: '5 + 2 =', x: 440, y: 152 },
  { str: '10 – 3 =', x: 542, y: 150 },
  { str: '14 : 2 =', x: 440, y: 194 },
  { str: '3 + 4 =', x: 542, y: 196 },
];
export const SUM_BOX = (k: number) => ({ x: SUMS[k].x - 6, y: SUMS[k].y - 28, w: 100, h: 38 });
export const sum = (k: number): string => chalk(SUMS[k].x, SUMS[k].y, SUMS[k].str, 22, [-3, 2, 2, -2][k]);

/** The next Monday: rule number eight, in two strokes of the chalk. */
export const RULE8_BOX = { x: 262, y: 96, w: 376, h: 118 };
export const rule8 = (k: number): string =>
  k ? chalk(300, 180, 'BRING YOUR FRIENDS.', 25, -1) + path('M302 192q80 -7 160 -3t140 -5', { stroke: CHALK, sw: 2.6 }) + path('M604 172l-7 -7a4.4 4.4 0 0 1 7 -5a4.4 4.4 0 0 1 7 5z', { stroke: CHALK, sw: 2 }) : chalk(272, 132, 'Rule 8:', 25, -2);

/** On her desk, the next Monday: one peanut on a napkin. */
export const DESKNUT_BOX = { x: 156, y: 302, w: 40, h: 24 };
export function deskNut(): string {
  const { x, y } = DESKNUT_BOX;
  return inked(`M${x + 3} ${y + 18}l8 -8h22l4 8z`, '#ffffff', 1.4) + group(inked('M-11 0q0 -6 6 -6q4 0 5 2q2 -3 6 -2q6 0 6 6q0 5 -6 5q-4 0 -6 -2q-2 2 -5 2q-6 0 -6 -5z', '#e0a850', 1.8) + path('M-7 -2v4M-3 -2v4M4 -2v4M8 -2v3', { stroke: '#a8702a', sw: 1 }), `translate(${x + 20} ${y + 9}) rotate(-8)`);
}

// ---- on the ledge -----------------------------------------------------------------------------

/** An open box of chalk. */
export const CHALK_BOX = { x: 284, y: 206, w: 54, h: 34 };
export function chalkBox(): string {
  const { x, y } = CHALK_BOX;
  const s = [ellipse(x + 27, y + 30, 25, 2.6, { fill: '#3a2414', opacity: 0.35 })];
  [['#ffffff', 10, -8], ['#ffd34a', 18, 4], ['#ff9acb', 26, -4], ['#ffffff', 34, 6], ['#8ad0ff', 41, 10]].forEach(([c, dx, r]) => s.push(group(inked('M-3 0V-17q3 -3 6 0V0z', c as string, 1.4), `translate(${x + (dx as number)} ${y + 18}) rotate(${r})`)));
  s.push(inked(`M${x + 3} ${y + 14}h48l-2 16h-44z`, '#4a8ad8', 1.8), path(`M${x + 6} ${y + 17}h42`, { stroke: '#9ac8ff', sw: 1.6 }), text(x + 27, y + 27, 'CHALK', { size: 8.5, fill: '#ffffff' }));
  return s.join('');
}

/** Two board rubbers side by side, white with dust. */
export const RUBBERS_BOX = { x: 340, y: 210, w: 74, h: 32 };
function rubberShape(x: number, y: number, w = 32): string {
  return (
    inked(`M${x} ${y + 8}h${w}v11h-${w}z`, '#5a6a8a', 1.6) +
    path(`M${x + 2} ${y + 17}q${w / 2} 4 ${w - 4} 0`, { stroke: '#ffffff', sw: 3.4, opacity: 0.95 }) +
    inked(`M${x - 1} ${y}h${w + 2}v9h-${w + 2}z`, WOOD, 1.6) +
    path(`M${x + 2} ${y + 3}h${w - 6}`, { stroke: '#f2c488', sw: 1.6 })
  );
}
export function rubbersOnLedge(): string {
  const { x, y } = RUBBERS_BOX;
  return ellipse(x + 37, y + 28, 35, 2.8, { fill: '#3a2414', opacity: 0.35 }) + rubberShape(x + 3, y + 7) + group(rubberShape(0, 0), `translate(${x + 39} ${y + 7}) rotate(-3)`) + path(puff(x + 37, y + 28, 10, 3, 4, 2), { fill: '#ffffff', opacity: 0.8 });
}

/** The rubbers in Kit's hands: 0 apart, 1 together. Her raised hand holds the
 *  left one, the other arm (sleeve and hand) comes with the right one. The
 *  grip — her raised hand — is in the middle, 44 px down; frame 110×104. */
export const CLAP = { w: 110, h: 104, grip: { x: 55, y: 44 } };
export function clap(f: number): string {
  const { x, y } = CLAP.grip;
  const apart = f ? 0 : 17;
  const one = (m: number) => group(inked('M-4 -15h7v30h-7z', WOOD, 1.6) + inked('M3 -14h8v28h-8z', '#5a6a8a', 1.5) + path('M10.6 -11v22', { stroke: '#ffffff', sw: 3 }), `scale(${m} 1)`);
  const hx = x + 21 + apart;
  const hy = y - 9 + (f ? 0 : 3);
  const shoulder = `M${x + 2} ${y + 50}Q${hx + 6} ${y + 42} ${hx + 3} ${hy + 14}`;
  return [
    path(shoulder, { stroke: INK, sw: 12 }), path(shoulder, { stroke: '#2b3a67', sw: 8.6 }), path(shoulder, { stroke: '#3e5089', sw: 2 }),
    group(one(1), `translate(${x} ${y - 9}) rotate(${f ? 0 : -14})`),
    group(one(-1), `translate(${hx} ${hy}) rotate(${f ? 0 : 14})`),
    inked(`M${hx - 4} ${hy + 2}q7 -5 10 1q1 8 -5 10q-7 0 -8 -5z`, '#f6cba2', 1.6),
    f ? path(`M${x + 10} ${y - 30}v-7M${x} ${y - 27}l-5 -5M${x + 21} ${y - 27}l5 -5`, { stroke: '#ffffff', sw: 3 }) : '',
  ].join('');
}

/** The white cloud of chalk dust, growing (0–2). Frame 210×180, its foot in the middle of the lower edge. */
export const CLOUD = { w: 210, h: 180 };
/** Round billows with one outline round them all (as the flower's gold dust). */
function billows(x: number, y: number, rx: number, ry: number, seed: number): string {
  const n = Math.max(7, Math.round(rx / 4.4));
  const b = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + seed;
    return [x + Math.cos(a) * rx * 0.72, y + Math.sin(a) * ry * 0.7, Math.min(rx, ry) * (0.36 + 0.1 * Math.sin(seed * 7 + i * 2.3))] as const;
  });
  const all = (d: number, dx: number, dy: number, fill: string, core: number) => ellipse(x + dx, y + dy, rx * core, ry * core, { fill }) + b.map(([bx, by, r]) => circle(bx + dx, by + dy, Math.max(1, r + d), { fill })).join('');
  return all(2, 0, 0, '#8f8a80', 0.8) + all(0, 0, 0, '#dcd8ce', 0.78) + all(-1.6, -rx * 0.04, -ry * 0.08, '#ffffff', 0.74);
}
export function chalkCloud(f: number): string {
  const k = [0.5, 0.8, 1][f];
  const c = (x: number, y: number, rx: number, ry: number, seed: number) => billows(105 + x * k, 172 - y * k, rx * k, ry * k, seed);
  const s = [c(-46, 48, 42, 28, 0.3), c(48, 50, 42, 28, 1.1), c(-18, 104, 48, 34, 2.2), c(32, 122, 40, 30, 3.4), c(0, 58, 46, 30, 4.1)];
  // Loose specks round it.
  for (const [x, y, r] of [[-88, 88, 3], [-74, 122, 4], [84, 98, 4], [90, 70, 2.6], [-40, 150, 3], [66, 152, 3.4]]) s.push(circle(105 + x * k, 172 - y * k, r, { fill: '#ffffff', stroke: '#8f8a80', sw: 1 }));
  return group(s.join(''), undefined, 'opacity="0.95"');
}

// ---- the drawer --------------------------------------------------------------------------------

/** On the front of the desk, right of the name plate: a drawer with four number wheels. */
export const DRAWER_BOX = { x: 252, y: 316, w: 82, h: 68 };
export type DrawerState = 'locked' | 'open' | 'empty' | 'photo';
/** `code`: what the four wheels show (by default nothing yet, or the right number). */
export function drawer(state: DrawerState, code = state === 'locked' ? '0000' : '7777'): string {
  const { x } = DRAWER_BOX;
  const y = DRAWER_BOX.y + 10; // (the ticket and the photo stick out of it)
  const s: string[] = [];
  const out = state === 'locked' ? 0 : 1;
  const fx = x + 6 - out * 4;
  const fy = y + 10 + out * 14;
  const fw = 66 + out * 8;
  const fh = 30;
  if (out) {
    s.push(inked(`M${x + 6} ${y + 9}h66l4 17h-74z`, '#4a2a14', 2));
    s.push(path(`M${x + 9} ${y + 12}h60`, { stroke: '#2a1608', sw: 3, opacity: 0.7 }));
    s.push(inked(`M${x + 14} ${y + 24}l3 -9h12l1 9z`, '#fffdf2', 1.2));
    if (state === 'open') s.push(group(inked('M0 0h38v20h-38z', '#ffe066', 1.6) + text(19, 9, 'BIG BEN', { size: 6.4, fill: RED }) + path('M5 14h28', { stroke: '#8a6a10', sw: 1.2 }), `translate(${x + 28} ${y + 1}) rotate(7)`));
    if (state === 'photo') s.push(group(inked('M0 0h26v22h-26z', '#fffdf2', 1.4) + rect(2.5, 2.5, 21, 13, { fill: '#8ad0ff' }) + inked('M5 9a4 4 0 0 1 4 -5a4 4 0 0 1 4 5zM17 9a4 4 0 0 0 4 -5a4 4 0 0 0 -4 5z', '#ff9acb', 0.8) + circle(13, 8.5, 5, { fill: '#a4a8b8', stroke: INK, sw: 1 }) + path('M13 9q1 4 -1 6', { stroke: '#a4a8b8', sw: 2.4 }) + circle(11, 7.6, 0.8, { fill: INK }) + circle(15, 7.6, 0.8, { fill: INK }), `translate(${x + 32} ${y - 1}) rotate(-6)`));
    s.push(ellipse(fx + fw / 2, fy + fh + 3, fw / 2, 3, { fill: '#3a1e0a', opacity: 0.3 }));
  }
  s.push(inked(`M${fx} ${fy}h${fw}v${fh}h-${fw}z`, WOOD, 2.2), rect(fx + 4, fy + 4, fw - 8, fh - 8, { stroke: WOOD_DARK, sw: 1.4 }, 2), path(`M${fx + 4} ${fy + 2.6}h${fw - 10}`, { stroke: '#f2c488', sw: 1.6 }));
  // The lock: a brass plate, four wheels.
  const lx = fx + fw / 2 - 25;
  s.push(inked(`M${lx} ${fy + 6}h50q3 0 3 3v11q0 3 -3 3h-50q-3 0 -3 -3v-11q0 -3 3 -3z`, '#e8c050', 1.6), path(`M${lx + 1} ${fy + 8.4}h44`, { stroke: '#fff2b0', sw: 1.4 }));
  for (let k = 0; k < 4; k++) s.push(rect(lx + 2 + k * 12, fy + 8.6, 10, 12, { fill: '#fffdf2', stroke: INK, sw: 1.2 }, 2), text(lx + 7 + k * 12, fy + 18, code[k], { size: 10, fill: INK }));
  return s.join('');
}

/** Mrs Twigg's pointer: it pokes out from under the front of her desk. */
export const POINTER5_BOX = { x: 144, y: 372, w: 104, h: 36 };
export function pointer5(): string {
  return [
    path('M152 386L228 401', { stroke: '#3a2414', sw: 4, opacity: 0.25 }),
    path('M150 381L226 396', { stroke: INK, sw: 6.4 }),
    path('M150 381L226 396', { stroke: '#d8a05c', sw: 3.8 }),
    path('M154 381L220 394', { stroke: '#f4cf98', sw: 1.2 }),
    group(inked('M0 -4h9q5 0 5 4q0 4 -5 4h-9z', RED, 1.6), 'translate(225 396) rotate(11)'),
  ].join('');
}

// ---- the ticket, very big ------------------------------------------------------------------------

export const BIGTICKET_BOX = { x: 400, y: 48, w: 270, h: 178 };
/** 0 blank, 1 half a foot, 2 the foot, 3 her name over it, 4 her name and one toe. */
export function bigTicket(k: number): string {
  const s: string[] = [];
  s.push(path('M12 14h250v154h-250z', { fill: '#1a1020', opacity: 0.35 }));
  s.push(inked('M6 8h250v36a10 10 0 0 0 0 20v18a10 10 0 0 0 0 20v18a10 10 0 0 0 0 20v20h-250v-20a10 10 0 0 0 0 -20v-18a10 10 0 0 0 0 -20v-18a10 10 0 0 0 0 -20z', '#ffe066', 2.8));
  s.push(rect(20, 18, 222, 132, { stroke: '#c8922a', sw: 1.8 }, 4));
  // Big Ben, small, at the left.
  s.push(inked('M36 142V62l12 -22l12 22v80z', '#d8a868', 2), inked('M34 62h28v-4h-28z', '#a8763a', 1.4), circle(48, 78, 9, { fill: '#ffffff', stroke: INK, sw: 1.6 }), path('M48 78v-6M48 78l4 2M42 96v36M48 96v36M54 96v36', { stroke: INK, sw: 1.4 }));
  s.push(text(152, 46, 'BIG BEN', { size: 26, fill: RED, stroke: '#ffffff', sw: 3 }), text(152, 64, 'One class', { size: 13, fill: INK, family: HAND, weight: 700 }));
  s.push(text(74, 134, 'Teacher:', { size: 10.5, fill: INK, anchor: 'start', family: HAND, weight: 700 }), path('M126 138h106', { stroke: INK, sw: 1.8 }));
  const pen = { stroke: '#2a4ac8', sw: 3.2 };
  const toes: Array<[number, number, number]> = [[158, 84, 7], [173, 79, 6], [187, 80, 5.4], [199, 86, 5], [208, 94, 4.4]];
  if (k === 1) s.push(path('M160 96q-4 20 8 26q-2 14 14 14', pen));
  if (k === 2 || k === 3) s.push(group(path('M154 98q-4 16 9 24q0 14 18 14q18 0 16 -16q12 -8 10 -20q-24 -14 -53 -2z', { ...pen, fill: '#bcd0ff' }) + toes.map(([x, y, r]) => circle(x, y, r, { ...pen, fill: '#bcd0ff' })).join(''), undefined, k === 3 ? 'opacity="0.45"' : ''));
  if (k === 4) s.push(circle(toes[0][0], toes[0][1], toes[0][2], { ...pen, fill: '#bcd0ff' }), path('M186 92q12 -4 20 4M180 100q14 -4 30 2', { stroke: '#d8b030', sw: 3, opacity: 0.45 }));
  if (k >= 3) s.push(path('M128 130c4 -14 10 -20 14 -16s-6 20 -4 20s8 -12 12 -12s-2 12 2 12s6 -10 9 -10s-1 10 3 10s4 -20 8 -22s0 20 3 20s6 -10 10 -10s0 9 4 9s8 -14 13 -14', { stroke: '#1a3a2a', sw: 2.6 }), path('M130 143q50 -8 98 -3', { stroke: '#1a3a2a', sw: 2 }));
  return s.join('');
}

/** A green sleeve, a hand and a pen: its tip at (6, 62). Frame 98×72. */
export const PENHAND = { w: 98, h: 72, tip: { x: 6, y: 62 } };
export function penHand(): string {
  return [
    inked('M44 34l30 -30l20 16v14l-34 24z', '#3f8a4a', 2),
    path('M52 40l24 -22', { stroke: '#2f6a3a', sw: 3 }),
    path('M6 62L48 22', { stroke: INK, sw: 8 }), path('M10 58L48 22', { stroke: '#2a4ac8', sw: 4.6 }), path('M6 62l7 -6', { stroke: '#f2e4c0', sw: 3.4 }),
    inked('M30 40q-6 -10 6 -14q14 -4 24 8q6 10 -2 16q-12 6 -22 0q-6 -4 -6 -10z', '#f2d0b0', 2),
    path('M31 38q8 -2 13 3M34 46q7 -2 11 2', { stroke: INK, sw: 1.5 }),
  ].join('');
}

// ---- the plant in the room and at Big Ben ---------------------------------------------------------

export const VINES5C_BOX = { x: 0, y: 0, w: 960, h: 305 };
export function classVines(): string {
  const s: string[] = [];
  s.push(vine([[-10, 24], [70, 8], [160, 40], [236, 34], [300, 44], [420, 36], [520, 50], [640, 38], [690, 58]], { w: 13, wEnd: 8, leaf: 27, every: 56, seed: 61, open: 'start' }));
  // Down beside the board, and round the door.
  s.push(vine([[652, 44], [662, 96], [650, 150], [664, 204], [654, 236]], { w: 10, wEnd: 5, leaf: 22, every: 40, seed: 66, open: 'start' }));
  s.push(vine([[104, 22], [116, 80], [106, 140], [118, 196], [110, 236]], { w: 10, wEnd: 5, leaf: 22, every: 42, seed: 68, open: 'start' }));
  // In through the window, over the shelf.
  s.push(vine([[974, 30], [900, 46], [838, 40], [812, 70], [818, 130], [806, 186], [814, 214]], { w: 12, wEnd: 6, leaf: 26, every: 46, seed: 71, open: 'start' }));
  s.push(vine([[966, 240], [944, 222], [952, 180], [940, 150]], { w: 9, wEnd: 5, leaf: 20, every: 34, seed: 74, open: 'start' }));
  s.push(vineLeaf(690, 42, 20, 160), vineLeaf(722, 40, 18, 10));
  return s.join('');
}

/** In the window's upper panes, over the roofs: Big Ben, green, and the giant flower on it. */
export const FAR_BOX = { x: 828, y: 70, w: 116, h: 80 };
export function farBigBen(): string {
  const { x, y, w, h } = FAR_BOX;
  const c = x + 66;
  const k = 0.3;
  const B = FLOWERS.wall;
  return [
    defs(linear('c5far', 0, y, 0, y + h, [[0, '#7cc4ee'], [1, '#d4ecf6']])),
    `<clipPath id="c5farclip"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath>`,
    group(
      [
        rect(x, y, w, h, { fill: 'url(#c5far)' }),
        path(puff(x + 22, y + 20, 16, 6, 5, 3), { fill: '#ffffff', opacity: 0.9 }),
        inked(`M${x - 4} ${y + h + 4}v-14l18 -10l18 10v14z`, '#b8654a', 1.6),
        inked(`M${x + 90} ${y + h + 4}v-18l18 -8l18 8v18z`, '#a8553a', 1.6),
        inked(`M${c - 12} ${y + h + 6}V${y + 36}h24V${y + h + 6}z`, '#d8b070', 1.8),
        circle(c, y + 48, 7.6, { fill: '#ffffff', stroke: INK, sw: 1.4 }), path(`M${c} ${y + 48}v-5M${c} ${y + 48}l-3 1`, { stroke: INK, sw: 1.2 }),
        vine([[c - 18, y + h + 8], [c + 13, y + 72], [c - 13, y + 64], [c - 12, y + 44], [c, y + 30]] as Pt[], { w: 5, leaf: 10, every: 15, curls: false, seed: 77, open: 'both' }),
        group(flowerArt('wall', 'asleep', { z: false }), `translate(${c - B.cx * k} ${y + 22 - B.cy * k}) scale(${k})`),
        path(`M${x + 8} ${y + 64}l30 -58M${x + 20} ${y + 68}l16 -30`, { stroke: '#ffffff', sw: 4, opacity: 0.35 }),
      ],
      undefined,
      'clip-path="url(#c5farclip)"'
    ),
  ].join('');
}

// ---- water ------------------------------------------------------------------------------------------

/** Splashes over the fish tank (2 frames), Fish and Chips' surprise included. */
export const SPLASH5_BOX = { x: 752, y: 156, w: 140, h: 84 };
export function splash5(f: number): string {
  const { x, y } = SPLASH5_BOX;
  const s: string[] = [];
  const drops: Array<[number, number, number, number]> = f
    ? [[24, 52, 6, -20], [44, 26, 8, -10], [68, 12, 7, 4], [94, 30, 8, 14], [118, 48, 6, 26], [58, 44, 5, 0], [84, 52, 5, 8]]
    : [[34, 58, 6, -24], [54, 40, 8, -8], [76, 28, 7, 6], [100, 46, 7, 20], [66, 58, 5, 0]];
  s.push(inked(`M${x + 28} ${y + 80}q8 -22 16 -6q6 -26 18 -4q10 -24 18 2q12 -18 18 8z`, '#8fd8ee', 2), path(`M${x + 40} ${y + 72}q4 -8 8 0M${x + 70} ${y + 70}q5 -9 9 0`, { stroke: '#ffffff', sw: 2.4 }));
  for (const [dx, dy, r, a] of drops) s.push(group(inked(`M0 ${-r * 1.5}C${r} ${-r * 0.2} ${r} ${r} 0 ${r}C${-r} ${r} ${-r} ${-r * 0.2} 0 ${-r * 1.5}Z`, '#8fd8ee', 1.6) + path(`M${-r * 0.4} ${r * 0.1}q0 ${r * 0.4} ${r * 0.3} ${r * 0.5}`, { stroke: '#ffffff', sw: 1.4 }), `translate(${x + dx} ${y + dy}) rotate(${a})`));
  return s.join('');
}

/** What the water left on the floor by the tank. */
export const PUDDLE5_BOX = { x: 742, y: 352, w: 132, h: 26 };
export function puddle5(): string {
  const { x, y } = PUDDLE5_BOX;
  return path(puff(x + 60, y + 14, 50, 7, 9, 4), { fill: '#a8dcec', stroke: '#4a8aa0', sw: 1.4, opacity: 0.8 }) + line([x + 32, y + 11], [x + 58, y + 9], '#ffffff', 2.4);
}
