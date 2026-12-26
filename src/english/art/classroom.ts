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
  wobble,
  type Pt,
} from '../../game/art/toon';
import type { SvgImageAsset } from '../../engine/types';
import { MOUSE_ACTOR } from './cast/mouse';
import { TWIGG_ACTOR } from './cast/twigg';
import { WANDA_CAST } from './cast/wanda';

/** Seated Wanda's sprite set, drawn into the room for `wandaInRoom`. */
const WANDA_SIT_ASSET = WANDA_CAST.find((a) => a.key === 'wanda-sit')!;

/**
 * Mrs Twigg's classroom at Hilltop School, 8:50 on a sunny Monday — seen from
 * behind the class, so the pupils show the backs of their heads. Left to
 * right: the door from the corridor, the "favourite animal" drawings, Mrs
 * Twigg's desk (elephant mug, vase, exercise books), the green board, the
 * class rules, the clock, and the big sash window onto London's rooftops
 * with the fish tank (Fish and Chips) on a low cupboard and a shelf of school
 * books under it. Three rows of desks fill the middle; Kit's desk is empty in
 * the front row, next to Wanda's.
 *
 * Everything that changes is its own layer: the board's chalk, the water and
 * the fish in the tank, the mug, the front-row desks (so tiny Peanut can
 * stand on Kit's desk), Wanda, Kit's school bag, the finale's giant Peanut,
 * the pushed desks and the elephant in the window view. All functions draw
 * in room coordinates (960×450); layers smaller than the room translate.
 */

export const CL = {
  w: 960,
  h: 450,
  /** Where the back wall meets the floor. */
  base: 300,
  door: { x: 18, y: 118, w: 80 },
  /** Mrs Twigg's desk: a grown-up's desk, about Kit's chest high. */
  tdesk: { x0: 116, x1: 334, top: 320, feet: 380 },
  mug: { x: 206, y: 322 },
  vase: { x: 148, y: 322 },
  board: { x: 252, y: 60, w: 396, h: 166 },
  rules: { x: 664, y: 86, w: 80, h: 120 },
  clock: { x: 704, y: 56, r: 19 },
  window: { x: 820, y: 62, w: 130, h: 188 },
  cupboard: { x0: 772, x1: 884, top: 298, feet: 352 },
  tank: { x: 780, y: 222, w: 96, h: 74 },
  shelf: { x0: 890, x1: 956, top: 262, feet: 352 },
  /** Front row (chair feet), the scale of its pupils, and the desks. */
  front: { y: 412, s: 0.8 },
  kitDesk: 560,
  wandaDesk: 660,
  otherDesk: 400,
  /** Kit's school bag on the floor by her desk. */
  bag: { x: 492, y: 416 },
  /** Tiny Peanut on Kit's desk (feet). */
  peanut: { x: 576, y: 371 },
  /** Where Kit stands at her desk. */
  kitSpot: { x: 458, y: 432 },
  /** The giant layer's box (he fills the right half). */
  giant: { x: 430, y: -10, w: 530, h: 460 },
};

const n1 = (v: number) => Math.round(v * 10) / 10;

/** Draw room-coordinate markup into a layer whose box starts at (x, y). */
export const local = (x: number, y: number, markup: string): string => group(markup, `translate(${-x} ${-y})`);

// ---- palette ------------------------------------------------------------------------

const WALL = '#f1dfb6';
const WALL_SHADE = '#dcc391';
const WOOD = '#d69a52';
const WOOD_DARK = '#a8692c';
const WOOD_LIGHT = '#ecba76';
const FLOOR = '#cf9150';
const SLATE = '#2f5c48';
const CHALK = '#f6f3e8';
const NAVY = '#3a5596';
const NAVY_SHADE = '#283d70';
const METAL = '#6f7f90';
const PAPER = '#fbf4dc';
const GREY = '#9aa3ad';
const GREY_SHADE = '#6f7882';
const GREY_LIGHT = '#bcc4cc';
const EAR = '#f4a6b8';
const EAR_SHADE = '#d9849a';
/** Chalk and handwriting (SVG-as-image can't load web fonts: never fall back to a serif). */
const HAND = "'Comic Sans MS', 'Chalkboard SE', 'Trebuchet MS', sans-serif";

// ---- the room ------------------------------------------------------------------------

function wall(): string {
  const s: string[] = [];
  s.push(rect(0, 0, 960, CL.base + 4, { fill: 'url(#clWall)' }));
  // Painted plaster: soft blotches and specks.
  const r = rng(31);
  for (let k = 0; k < 520; k++) {
    s.push(circle(r() * 960, 10 + r() * 230, 0.5 + r() * 1, { fill: r() < 0.5 ? '#fff4d8' : '#c9ac76', opacity: 0.35 }));
  }
  // The wainscot: honey-wood panels under a dado rail.
  s.push(rect(0, 246, 960, CL.base - 246, { fill: WOOD, stroke: INK, sw: 2 }));
  for (let x = 6; x < 960; x += 74) {
    s.push(rect(x, 256, 62, 34, { fill: WOOD_LIGHT, stroke: WOOD_DARK, sw: 1.6, opacity: 0.8 }, 3));
    s.push(path(`M${x + 4} 260h54`, { stroke: '#f8d49a', sw: 1.4, opacity: 0.7 }));
  }
  s.push(inked('M-4 241H964V249H-4Z', WOOD_LIGHT, 2));
  s.push(rect(0, CL.base - 6, 960, 7, { fill: WOOD_DARK, stroke: INK, sw: 1.6 }));
  // The cornice and the alphabet frieze under it.
  s.push(inked('M-4 -4H964V7H-4Z', '#e8d8b0', 2));
  const cols = ['#e8503a', '#f2b632', '#4aa0d8', '#5aae4a', '#e070a8', '#f08a2a', '#8a6ad8'];
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let k = 0; k < 26; k++) {
    const x = n1(110 + k * 26.4);
    const tilt = ((k * 7) % 5) - 2;
    s.push(
      group(
        inked('M-12 0H12V22H-12Z', '#fff8e6', 1.4) +
          rect(-10, 2, 20, 4, { fill: cols[k % cols.length] }) +
          text(-4, 19, letters[k], { size: 12, fill: cols[k % cols.length], stroke: INK, sw: 1.2 }) +
          text(5.5, 19, letters[k].toLowerCase(), { size: 9, fill: '#3a3040' }),
        `translate(${x} 11) rotate(${tilt})`
      )
    );
  }
  s.push(path('M100 12H960', { stroke: '#8a7050', sw: 1, opacity: 0.6 }));
  return s.join('');
}

/** Honey floorboards running away from us, a little worn in the aisle. */
function floor(): string {
  const s: string[] = [];
  const top = CL.base;
  s.push(rect(0, top, 960, 450 - top, { fill: FLOOR }));
  // Boards: lines fanning out towards the viewer.
  const vx = 480;
  const vy = -420;
  const at = (xb: number, y: number) => vx + ((xb - vx) * (y - vy)) / (top - vy);
  const r = rng(77);
  for (let xb = -260; xb < 1240; xb += 34) {
    const x0 = at(xb, top);
    const x1 = at(xb, 450);
    s.push(line([x0, top], [x1, 450], '#9a5e2a', 1.4, 0.7));
    // Shade every other board a touch, and its joints.
    const xb2 = xb + 34;
    if ((xb / 34) % 2 === 0) {
      s.push(path(poly([[x0, top], [at(xb2, top), top], [at(xb2, 450), 450], [x1, 450]]), { fill: '#b8783a', opacity: 0.22 }));
    }
    for (let j = 0; j < 2; j++) {
      const y = top + 12 + r() * 130;
      const xa = at(xb, y);
      const xc = at(xb2, y);
      s.push(line([xa, y], [xc, y], '#9a5e2a', 1, 0.6));
    }
    // Grain streaks.
    const gy = top + r() * 140;
    s.push(path(`M${n1(at(xb + 8, gy))} ${n1(gy)}l${n1(2 + r() * 3)} ${n1(10 + r() * 14)}`, { stroke: '#e8b070', sw: 1, opacity: 0.5 }));
  }
  s.push(rect(0, top, 960, 450 - top, { fill: 'url(#clFloorShade)' }));
  return s.join('');
}

/** The door from the corridor: a glass pane, the class sign, a brass handle. */
function door(): string {
  const { x, y, w } = CL.door;
  const b = CL.base;
  const s: string[] = [];
  s.push(inked(`M${x - 9} ${b}V${y - 9}H${x + w + 9}V${b}H${x + w}V${y}H${x}V${b}Z`, '#f4ecd8', 2.4));
  s.push(path(`M${x + w + 2} ${y - 4}V${b}`, { stroke: WALL_SHADE, sw: 3, opacity: 0.8 }));
  s.push(inked(wobble([[x, b], [x, y], [x + w, y], [x + w, b]], { seed: 9, wobble: 0.8 }), '#b9773c', 2.6));
  // The pane: the corridor beyond, pale green with a noticeboard.
  s.push(rect(x + 14, y + 14, w - 28, 62, { fill: '#cfe8d5', stroke: INK, sw: 2 }, 2));
  s.push(rect(x + 18, y + 40, 22, 16, { fill: '#c8863e', opacity: 0.6 }));
  s.push(path(`M${x + 16} ${y + 70}H${x + w - 16}`, { stroke: '#9ac0a6', sw: 3 }));
  s.push(path(`M${x + 22} ${y + 18}l18 50M${x + 34} ${y + 18}l10 28`, { stroke: '#ffffff', sw: 2.4, opacity: 0.6 }));
  // Panels and grain.
  s.push(rect(x + 12, y + 92, w - 24, 76, { stroke: WOOD_DARK, sw: 2 }, 3));
  const r = rng(4);
  for (let k = 0; k < 8; k++) {
    const gx = x + 6 + r() * (w - 12);
    s.push(path(`M${n1(gx)} ${y + 84}q${n1((r() - 0.5) * 6)} 40 0 ${b - y - 92}`, { stroke: '#94582a', sw: 1, opacity: 0.5 }));
  }
  // The sign: CLASS 5T, Mrs Twigg.
  s.push(inked(`M${x + 16} ${y + 80}h${w - 32}v14h${-(w - 32)}z`, '#fff8e6', 1.4));
  s.push(text(x + w / 2, y + 91, 'CLASS 5T', { size: 9, fill: '#2b3a67' }));
  // Handle (at a kid's chest height: Kit has to reach it) and the kick plate.
  s.push(inked(`M${x + w - 18} ${y + 130}h10v22h-10z`, '#e8c050', 1.4));
  s.push(inked(`M${x + w - 30} ${y + 138}h22v5h-22z`, '#f2d070', 1.4));
  s.push(rect(x + 6, b - 18, w - 12, 12, { fill: '#c8a050', stroke: INK, sw: 1.2, opacity: 0.85 }));
  // The light switch.
  s.push(inked('M108 229h10v15h-10z', '#fff8ec', 1.2) + rect(111, 232, 4, 8, { fill: '#d8d0c0', stroke: INK, sw: 0.8 }));
  return s.join('');
}

/** "My favourite animal": last week's drawings by the class, pinned up. */
function drawings(): string {
  const s: string[] = [];
  s.push(group(inked('M-62 -9H62V9H-62Z', '#fff8e6', 1.4) + text(0, 4.5, 'MY FAVOURITE ANIMAL', { size: 9, fill: '#d8322a' }), 'translate(176 54) rotate(-1.5)'));
  const pics: Array<[number, number, number, string, string]> = [
    [146, 98, -4, '#fffdf2', 'dog'],
    [210, 102, 3, '#eef6ff', 'cat'],
    [144, 160, 2, '#fff4f4', 'rabbit'],
    [208, 164, -3, '#f4fff0', 'horse'],
  ];
  for (const [cx, cy, rot, paper, kind] of pics) {
    const body: string[] = [inked('M-28 -26H28V26H-28Z', paper, 1.4)];
    if (kind === 'dog') {
      body.push(inked('M-16 8q0 -14 14 -14h10q8 0 8 10v8z', '#c8863e', 1.2));
      body.push(inked('M8 -12q4 -8 12 -4q2 8 -6 10z', '#c8863e', 1.2) + path('M14 -14l-2 -8l4 4', { stroke: INK, sw: 1.2, fill: '#8a5a2a' }));
      body.push(path('M-14 8v8M-6 8v8M4 8v8M12 8v8M-16 0l-6 -6', { stroke: INK, sw: 1.6 }));
      body.push(circle(16, -10, 1.2, { fill: INK }));
    } else if (kind === 'cat') {
      body.push(inked('M-12 14q-4 -18 10 -20q14 2 10 20z', '#f08a2a', 1.2));
      body.push(inked('M-8 -12q8 -8 16 0q0 10 -8 10q-8 0 -8 -10z', '#f08a2a', 1.2));
      body.push(path('M-8 -12l2 -8l4 6M8 -12l-2 -8l-4 6M8 12q12 0 12 -12', { stroke: INK, sw: 1.4, fill: '#f08a2a' }));
      body.push(circle(-3, -8, 1.2, { fill: INK }) + circle(3, -8, 1.2, { fill: INK }));
    } else if (kind === 'rabbit') {
      body.push(inked(blob([[-10, 14], [-12, 0], [0, -6], [12, 2], [10, 14]]), '#e8e2ee', 1.2));
      body.push(inked('M-4 -6q-6 -18 -2 -18q4 4 4 16zM4 -6q0 -18 4 -18q4 2 -2 18z', '#e8e2ee', 1.2));
      body.push(circle(-2, -2, 1.2, { fill: INK }) + circle(14, 10, 4, { fill: '#ffffff', stroke: INK, sw: 1 }));
    } else {
      body.push(inked('M-18 4q0 -12 14 -12h14l6 -10l6 4l-4 14v6h-36z', '#8a5a3a', 1.2));
      body.push(path('M-16 6v14M-8 6v14M8 6v14M16 6v14M-18 0l-6 8', { stroke: INK, sw: 1.6 }));
      body.push(path('M10 -16l6 -4', { stroke: '#3a2418', sw: 3 }));
    }
    body.push(path('M-24 22h48', { stroke: '#5aae4a', sw: 3, opacity: 0.8 }));
    body.push(circle(0, -24, 3, { fill: ['#e8503a', '#4aa0d8', '#f2b632', '#5aae4a'][pics.findIndex((p) => p[4] === kind)], stroke: INK, sw: 1 }));
    s.push(group(body, `translate(${cx} ${cy}) rotate(${rot})`));
  }
  return s.join('');
}

/** The green board in its wooden frame, the chalk ledge (the writing is a layer). */
function boardFrame(): string {
  const { x, y, w, h } = CL.board;
  const s: string[] = [];
  s.push(rect(x - 8, y - 8, w + 16, h + 16, { fill: '#000000', opacity: 0.12 }, 4));
  s.push(inked(`M${x - 9} ${y - 9}H${x + w + 9}V${y + h + 9}H${x - 9}Z`, WOOD, 2.6));
  s.push(path(`M${x - 6} ${y - 6}H${x + w + 6}`, { stroke: WOOD_LIGHT, sw: 2 }));
  s.push(rect(x, y, w, h, { fill: 'url(#clSlate)', stroke: INK, sw: 2 }));
  // Old smudges of wiped-off chalk.
  const r = rng(12);
  for (let k = 0; k < 9; k++) {
    s.push(ellipse(x + 30 + r() * (w - 60), y + 20 + r() * (h - 40), 30 + r() * 40, 6 + r() * 8, { fill: '#e8efe6', opacity: 0.05 + r() * 0.04 }));
  }
  s.push(path(`M${x + 6} ${y + 8}l60 0`, { stroke: '#ffffff', sw: 2, opacity: 0.1 }));
  // The ledge: chalk sticks and a sponge.
  s.push(inked(`M${x - 12} ${y + h + 6}H${x + w + 12}V${y + h + 14}H${x - 12}Z`, WOOD_LIGHT, 2));
  s.push(inked(`M${x + 40} ${y + h + 1}h14v5h-14z`, CHALK, 1));
  s.push(inked(`M${x + 62} ${y + h + 2}h9v4h-9z`, '#ffd34a', 1));
  s.push(inked(`M${x + 300} ${y + h + 1}h10v5h-10z`, '#f4a6b8', 1));
  s.push(inked(`M${x + 330} ${y + h - 6}h30v12h-30z`, '#3a6ad8', 1.4) + rect(x + 330, y + h + 2, 30, 4, { fill: '#e8e2d8', stroke: INK, sw: 1 }));
  return s.join('');
}

/** CLASS RULES, one to four, with little pictures. */
function rulesPoster(): string {
  const { x, y, w, h } = CL.rules;
  const s: string[] = [];
  s.push(inked(wobble([[x, y], [x + w, y + 2], [x + w - 1, y + h], [x + 1, y + h - 1]], { seed: 6, wobble: 0.8 }), PAPER, 2));
  s.push(circle(x + w / 2, y + 4, 3, { fill: '#e8503a', stroke: INK, sw: 1 }));
  s.push(text(x + w / 2, y + 20, 'CLASS RULES', { size: 10.5, fill: '#d8322a' }));
  const rows = ["Don't talk", "Don't eat", "Don't run", 'No animals'];
  rows.forEach((label, k) => {
    const ry = y + 34 + k * 22;
    s.push(text(x + 8, ry + 8, `${k + 1}.`, { size: 9, fill: '#2b3a67', anchor: 'start' }));
    // The picture with a red cross over it.
    const ix = x + 24;
    const pic = [
      inked(`M${ix} ${ry}h12v8h-6l-3 3v-3h-3z`, '#ffffff', 1),
      inked(`M${ix} ${ry + 4}q6 -6 12 0v4h-12z`, '#e8b060', 1),
      path(`M${ix + 8} ${ry - 1}a2 2 0 1 0 0.1 0M${ix + 7} ${ry + 3}l-3 6M${ix + 6} ${ry + 5}l5 1M${ix + 5} ${ry + 9}l-3 3M${ix + 5} ${ry + 9}l4 3`, { stroke: INK, sw: 1.2 }),
      inked(`M${ix} ${ry + 8}q0 -6 6 -6q2 -4 6 -2q-1 2 -2 3v5z`, GREY, 1),
    ][k];
    s.push(pic + path(`M${ix - 2} ${ry - 2}l16 14M${ix + 14} ${ry - 2}l-16 14`, { stroke: '#d8322a', sw: 1.6, opacity: 0.85 }));
    // (The long row squeezed into the poster, whatever font the computer has.)
    const fit = label.length > 9 ? ' textLength="33" lengthAdjust="spacingAndGlyphs"' : '';
    s.push(text(x + 42, ry + 8, label, { size: 7.5, fill: '#2a2030', anchor: 'start', family: HAND, weight: 700 }).replace('<text', `<text${fit}`));
  });
  return s.join('');
}

/** The school clock: ten to nine. */
function clockFace(): string {
  return clockDial(8, 50, true);
}

/** The clock's face at `hour`:`minute` (with its shadow on the wall, or
 *  without: chapter 2's `clock9` is drawn over the clock of the backdrop). */
function clockDial(hour: number, minute: number, shadow: boolean): string {
  const { x, y, r } = CL.clock;
  const s: string[] = [];
  if (shadow) s.push(circle(x + 2, y + 3, r + 3, { fill: '#000000', opacity: 0.12 }));
  s.push(circle(x, y, r + 3, { fill: '#2a2a34', stroke: INK, sw: 2 }));
  s.push(circle(x, y, r, { fill: '#fffdf4', stroke: INK, sw: 1.4 }));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    s.push(line([x + Math.sin(a) * (r - 2), y - Math.cos(a) * (r - 2)], [x + Math.sin(a) * (r - (k % 3 ? 4 : 6)), y - Math.cos(a) * (r - (k % 3 ? 4 : 6))], INK, k % 3 ? 1 : 1.8));
  }
  const hand = (frac: number, len: number, sw: number, col: string) => {
    const a = frac * Math.PI * 2;
    return line([x, y], [x + Math.sin(a) * len, y - Math.cos(a) * len], col, sw);
  };
  s.push(hand((hour + minute / 60) / 12, r * 0.5, 3, INK));
  s.push(hand(minute / 60, r * 0.8, 2, INK));
  s.push(circle(x, y, 2, { fill: '#d8322a' }));
  return s.join('');
}

/** London through the window: sky, rooftops, chimney pots, the high street
 *  down to the canal (where the giant elephant goes, later). */
function windowView(): string {
  const { x, y, w, h } = CL.window;
  const s: string[] = [];
  s.push(rect(x, y, w, h, { fill: 'url(#clSky)' }));
  s.push(path(puff(x + 40, y + 30, 26, 9, 5, 3), { fill: '#ffffff', opacity: 0.9 }));
  s.push(path(puff(x + 104, y + 52, 20, 7, 4, 8), { fill: '#ffffff', opacity: 0.8 }));
  // Far away: a dome and a spire.
  s.push(path(`M${x + 70} ${y + 108}q12 -26 24 0z`, { fill: '#a8b8cc' }) + rect(x + 81, y + 76, 2, 8, { fill: '#a8b8cc' }));
  s.push(path(`M${x + 18} ${y + 112}l6 -34l6 34z`, { fill: '#b4c2d2' }));
  // Rooftops: slate and red tiles, brick chimneys with orange pots.
  const roofs: Array<[number, number, number, string]> = [
    [x - 6, y + 104, 54, '#6a7488'],
    [x + 40, y + 116, 50, '#b85a3a'],
    [x + 84, y + 98, 52, '#5a6478'],
  ];
  for (const [rx, ry, rw, col] of roofs) {
    s.push(inked(poly([[rx, ry + 20], [rx + 10, ry], [rx + rw - 10, ry], [rx + rw, ry + 20], [rx + rw, y + h], [rx, y + h]]), col, 1.4));
    s.push(rect(rx, ry + 20, rw, y + h - ry - 20, { fill: '#c49a7a' }));
    for (let wx = rx + 6; wx < rx + rw - 10; wx += 14) s.push(rect(wx, ry + 28, 7, 10, { fill: '#5a6a8a', stroke: INK, sw: 0.8 }));
  }
  for (const [cx, cy] of [[x + 22, y + 92], [x + 62, y + 104], [x + 108, y + 86]] as Pt[]) {
    s.push(inked(`M${cx} ${cy + 14}v-14h12v14z`, '#a8503a', 1.2));
    s.push(inked(`M${cx + 1} ${cy}v-5h4v5zM${cx + 7} ${cy}v-6h4v6z`, '#e8843a', 1));
  }
  s.push(path(`M${x + 112} ${y + 86}v-14M${x + 106} ${y + 74}h12M${x + 108} ${y + 78}h8`, { stroke: INK, sw: 1 }));
  // The lower pane: the high street going down to the canal.
  s.push(path(poly([[x + 60, y + 146], [x + 92, y + 146], [x + w, y + 178], [x + w, y + h], [x + 70, y + h]]), { fill: '#b8b0a4' }));
  s.push(path(`M${x + 76} ${y + 150}L${x + w} ${y + 186}`, { stroke: '#f4efe4', sw: 1, opacity: 0.7 }));
  s.push(path(poly([[x + 96, y + h - 12], [x + w, y + h - 26], [x + w, y + h], [x + 90, y + h]]), { fill: '#4a8ac8', stroke: INK, sw: 1 }));
  s.push(path(`M${x + 104} ${y + h - 8}l10 -2M${x + 118} ${y + h - 12}l8 -2`, { stroke: '#cfe6ff', sw: 1 }));
  s.push(inked(`M${x + 66} ${y + 146}v-30h22v30z`, '#d8a070', 1.2) + rect(x + 70, y + 122, 6, 8, { fill: '#5a6a8a' }));
  return s.join('');
}

/** The sash window's frame, its deep sill and a plant. */
function windowFrame(): string {
  const { x, y, w, h } = CL.window;
  const s: string[] = [];
  // The reveal: the wall's thickness.
  s.push(path(`M${x - 10} ${y - 10}H${x + w + 10}L${x + w} ${y}H${x}Z`, { fill: WALL_SHADE, stroke: INK, sw: 1.6 }));
  s.push(path(`M${x - 10} ${y - 10}V${y + h + 6}L${x} ${y + h}V${y}Z`, { fill: '#e8d2a2', stroke: INK, sw: 1.6 }));
  // Frame and bars: two sashes of two panes.
  const fr = '#fbf8f0';
  s.push(path(`M${x} ${y}H${x + w}V${y + h}H${x}Z M${x + 6} ${y + 6}V${y + h - 6}H${x + w - 6}V${y + 6}Z`, { fill: fr, stroke: INK, sw: 2, extra: 'fill-rule="evenodd"' }));
  s.push(inked(`M${x + 4} ${y + 90}H${x + w - 4}V${y + 100}H${x + 4}Z`, fr, 1.6));
  s.push(inked(`M${x + w / 2 - 3} ${y + 6}V${y + h - 6}H${x + w / 2 + 3}V${y + 6}Z`, fr, 1.4));
  // Glass sheen.
  for (const [gx, gy] of [[x + 12, y + 14], [x + 74, y + 14], [x + 12, y + 108], [x + 74, y + 108]] as Pt[]) {
    s.push(path(`M${gx} ${gy + 40}l26 -34M${gx + 8} ${gy + 48}l18 -22`, { stroke: '#ffffff', sw: 3, opacity: 0.35 }));
  }
  // The sill.
  s.push(inked(`M${x - 14} ${y + h}H${x + w + 12}V${y + h + 9}H${x - 14}Z`, fr, 2));
  s.push(spiderPlant());
  return s.join('');
}

/** A spider plant on the sill's right end. */
function spiderPlant(): string {
  const { x, y, w, h } = CL.window;
  const s: string[] = [];
  const px = x + w - 10;
  s.push(inked(`M${px - 10} ${y + h}l2 -16h16l2 16z`, '#d8603a', 1.4));
  for (const [dx, dy] of [[-18, -30], [-8, -36], [4, -38], [14, -30], [20, -20], [-20, -18]] as Pt[]) {
    s.push(path(`M${px} ${y + h - 16}q${n1(dx * 0.4)} ${n1(dy * 0.8)} ${dx} ${dy}`, { stroke: '#3a8a3a', sw: 3 }));
    s.push(path(`M${px} ${y + h - 16}q${n1(dx * 0.4)} ${n1(dy * 0.8)} ${dx} ${dy}`, { stroke: '#7ac85a', sw: 1.2 }));
  }
  return s.join('');
}

/** Mrs Twigg's desk: big, old, very tidy — seen from the class, so it shows
 *  its panelled front (her chair and drawers are on her side). (The mug is a
 *  layer: it gets fish.) */
function teacherDesk(): string {
  const { x0, x1, top, feet } = CL.tdesk;
  const s: string[] = [];
  s.push(ellipse((x0 + x1) / 2, feet + 2, (x1 - x0) / 2 + 8, 6, { fill: '#3a2414', opacity: 0.3 }));
  // Behind it, just over the top: the back of her chair, pushed in.
  const cx = x0 + 72;
  const chair = (d: string, w: number) => path(d, { stroke: INK, sw: w + 2.4 }) + path(d, { stroke: '#8a3a2a', sw: w });
  s.push(chair(`M${cx - 20} ${top - 2}V${top - 30}M${cx + 20} ${top - 2}V${top - 30}`, 4.4));
  s.push(chair(`M${cx - 8} ${top - 2}V${top - 24}M${cx} ${top - 2}V${top - 24}M${cx + 8} ${top - 2}V${top - 24}`, 2.6));
  s.push(inked(`M${cx - 24} ${top - 26}q24 -10 48 0v-8q-24 -10 -48 0z`, '#8a3a2a', 1.6));
  s.push(path(`M${cx - 18} ${top - 32}q18 -7 36 0`, { stroke: '#c86a4a', sw: 1.6, opacity: 0.8 }));
  // Top (seen a little from above), then the edge band and the front panel.
  s.push(inked(poly([[x0 + 4, top - 8], [x1 - 4, top - 8], [x1 + 2, top + 2], [x0 - 2, top + 2]]), WOOD_LIGHT, 2.2));
  s.push(path(`M${x0 + 12} ${top - 4}H${x1 - 30}`, { stroke: '#fbe0a8', sw: 2, opacity: 0.8 }));
  s.push(inked(`M${x0 - 2} ${top + 2}H${x1 + 2}V${top + 10}H${x0 - 2}Z`, WOOD, 2));
  s.push(inked(`M${x0 + 2} ${top + 10}H${x1 - 2}V${feet}H${x0 + 2}Z`, WOOD, 2.4));
  // The edge band's shadow on the panel, and a dark plinth at the floor.
  s.push(path(`M${x0 + 4} ${top + 13}H${x1 - 4}`, { stroke: WOOD_DARK, sw: 3, opacity: 0.55 }));
  s.push(inked(`M${x0 + 2} ${feet - 6}H${x1 - 2}V${feet}H${x0 + 2}Z`, WOOD_DARK, 1.4));
  // Two sunk panels with a little grain, a brass name plate between them.
  const mid = (x0 + x1) / 2;
  const py = top + 18;
  const ph = feet - 12 - py;
  const r = rng(43);
  for (const [px0, px1] of [[x0 + 10, mid - 34], [mid + 34, x1 - 10]] as Pt[]) {
    s.push(rect(px0, py, px1 - px0, ph, { fill: '#c88a46', stroke: WOOD_DARK, sw: 1.6 }, 3));
    s.push(path(`M${px0 + 2} ${py + 2}H${px1 - 2}M${px0 + 2} ${py + 2}V${py + ph - 2}`, { stroke: '#8a5222', sw: 2, opacity: 0.6 }));
    s.push(path(`M${px0 + 3} ${py + ph - 1}H${px1 - 2}V${py + 3}`, { stroke: WOOD_LIGHT, sw: 1.6, opacity: 0.9 }));
    for (let k = 0; k < 3; k++) {
      const gy = py + 8 + k * 9 + r() * 3;
      s.push(path(`M${px0 + 6} ${n1(gy)}q${n1((px1 - px0) / 3)} ${n1(-3 + r() * 6)} ${px1 - px0 - 12} ${n1(-1 + r() * 2)}`, { stroke: WOOD_DARK, sw: 1, opacity: 0.35 }));
    }
  }
  s.push(inked(`M${mid - 27} ${py + ph / 2 - 8}h54v16h-54z`, '#e8c050', 1.4));
  s.push(path(`M${mid - 24} ${py + ph / 2 - 5}h48`, { stroke: '#fff2b0', sw: 1.4, opacity: 0.9 }));
  s.push(text(mid, py + ph / 2 + 3.5, 'MRS TWIGG', { size: 8, fill: '#5a3418' }));
  s.push(circle(mid - 23, py + ph / 2, 1.2, { fill: '#8a6a20' }) + circle(mid + 23, py + ph / 2, 1.2, { fill: '#8a6a20' }));
  // A pupil's gold-star sticker, a bit crooked, on the right panel.
  s.push(group(path('M0 -7l2 5h5l-4 3l2 6l-5 -4l-5 4l2 -6l-4 -3h5z', { fill: '#f2c230', stroke: INK, sw: 1 }), `translate(${x1 - 38} ${py + 12}) rotate(12)`));
  // Her tartan handbag, leaning on the front by the left corner.
  const hb = x0 + 10;
  s.push(inked(`M${hb} ${feet + 1}l3 -22h26l3 22z`, '#2e6a4a', 1.6));
  s.push(path(`M${hb + 4} ${feet - 13}h24M${hb + 3} ${feet - 5}h26M${hb + 11} ${feet - 19}v20M${hb + 21} ${feet - 19}v20`, { stroke: '#d8322a', sw: 1.4, opacity: 0.8 }));
  s.push(path(`M${hb + 8} ${feet - 21}q8 -12 16 0`, { stroke: INK, sw: 2.4 }) + path(`M${hb + 8} ${feet - 21}q8 -12 16 0`, { stroke: '#7a4a22', sw: 1.2 }));
  // A wire waste-paper basket beside the desk, a paper ball that missed.
  const wb = x1 + 22;
  s.push(ellipse(wb, feet + 4, 15, 3, { fill: '#3a2414', opacity: 0.3 }));
  s.push(path(`M${wb - 14} ${feet - 28}l4 31h20l4 -31z`, { fill: '#c8ccd4', opacity: 0.35, stroke: INK, sw: 1.8 }));
  for (let k = -10; k <= 10; k += 5) s.push(path(`M${wb + k * 1.3} ${feet - 28}L${wb + k} ${feet + 3}`, { stroke: METAL, sw: 1 }));
  s.push(path(puff(wb - 4, feet - 30, 6, 5, 5, 4, 0.3), { fill: '#fbf4dc', stroke: INK, sw: 1.1 }) + path(puff(wb + 6, feet - 28, 5, 4, 5, 9, 0.3), { fill: '#f6efd8', stroke: INK, sw: 1.1 }));
  s.push(inked(`M${wb - 14} ${feet - 30}h28v3h-28z`, METAL, 1.2));
  s.push(path(puff(wb + 22, feet + 1, 5, 4, 5, 12, 0.3), { fill: '#fbf4dc', stroke: INK, sw: 1.1 }));
  // On the desk: a vase of yellow flowers, a pile of exercise books, a pencil pot, an apple.
  const vx = CL.vase.x;
  const vy = CL.vase.y;
  const stems: Pt[] = [[-14, -58], [-4, -66], [8, -62], [16, -50], [-18, -44], [2, -50]];
  for (const [dx, dy] of stems) s.push(path(`M${vx} ${vy - 26}q${n1(dx * 0.3)} ${n1(dy * 0.5)} ${dx} ${dy}`, { stroke: '#3a8a3a', sw: 2 }));
  for (const [dx, dy] of stems) {
    s.push(path(puff(vx + dx, vy + dy, 7, 7, 6, Math.abs(dx * 13 + dy), 0.3), { fill: '#ffd23a', stroke: INK, sw: 1.2 }));
    s.push(circle(vx + dx, vy + dy, 2.6, { fill: '#e8843a', stroke: INK, sw: 0.8 }));
  }
  s.push(inked(`M${vx - 9} ${vy}q-5 -12 0 -22l1 -6h16l1 6q5 10 0 22z`, '#6ab8d8', 1.8));
  s.push(path(`M${vx - 5} ${vy - 22}q-3 9 0 18`, { stroke: '#e6f6ff', sw: 2, opacity: 0.8 }));
  s.push(rect(vx - 9, vy - 22, 18, 4, { fill: '#4a98c8', opacity: 0.6 }));
  // Exercise books, neatly squared.
  const bx = 236;
  ['#e8503a', '#4aa0d8', '#5aae4a', '#f2b632', '#e8503a', '#8a6ad8'].forEach((col, k) => {
    const by = top - 9 - k * 4.5;
    s.push(inked(`M${bx + (k % 2)} ${by}h44v-4h-44z`, col, 1.1));
    s.push(path(`M${bx + 3 + (k % 2)} ${by - 2}h38`, { stroke: '#fff8e6', sw: 0.8 }));
  });
  // Pencil pot (behind where Mrs Twigg stands) and an apple for the teacher.
  s.push(path(`M296 ${top - 26}l-4 -12M300 ${top - 26}l2 -14M304 ${top - 26}l6 -10`, { stroke: '#f2b632', sw: 2.6 }));
  s.push(inked(`M292 ${top - 7}v-20h16v20z`, '#d8603a', 1.4));
  s.push(inked(`M318 ${top - 8}q-9 -2 -7 -10q2 -6 8 -3q6 -3 8 3q2 8 -7 10z`, '#d8322a', 1.4));
  s.push(path(`M319 ${top - 20}l1 -5`, { stroke: '#5a3418', sw: 1.4 }));
  return s.join('');
}

/** The low cupboard and the fish tank's glass, gravel, castle and weed (the
 *  water and the fish are a layer: Peanut drinks it all in the finale). */
function cupboardAndTank(): string {
  const { x0, x1, top, feet } = CL.cupboard;
  const t = CL.tank;
  const s: string[] = [];
  s.push(ellipse((x0 + x1) / 2, feet + 2, (x1 - x0) / 2 + 6, 5, { fill: '#3a2414', opacity: 0.3 }));
  s.push(inked(`M${x0} ${top}H${x1}V${feet}H${x0}Z`, WOOD, 2.4));
  s.push(inked(`M${x0 - 4} ${top - 5}H${x1 + 4}V${top + 3}H${x0 - 4}Z`, WOOD_LIGHT, 2));
  const mid = (x0 + x1) / 2;
  s.push(rect(x0 + 6, top + 9, mid - x0 - 9, feet - top - 16, { fill: WOOD_LIGHT, stroke: WOOD_DARK, sw: 1.4 }, 2));
  s.push(rect(mid + 3, top + 9, x1 - mid - 9, feet - top - 16, { fill: WOOD_LIGHT, stroke: WOOD_DARK, sw: 1.4 }, 2));
  s.push(circle(mid - 6, top + 26, 2.6, { fill: '#e8c050', stroke: INK, sw: 1 }) + circle(mid + 6, top + 26, 2.6, { fill: '#e8c050', stroke: INK, sw: 1 }));
  // A label on the door: FISH FOOD — Monday!
  s.push(group(inked('M-14 -6H14V6H-14Z', '#fff8e6', 1) + text(0, 3, 'FISH FOOD', { size: 5.5, fill: '#2b3a67' }), `translate(${x0 + 28} ${top + 38}) rotate(-3)`));
  // The tank: a dark base and lid, glass with a cool tint.
  s.push(inked(`M${t.x - 3} ${t.y + t.h - 6}H${t.x + t.w + 3}V${t.y + t.h + 1}H${t.x - 3}Z`, '#2a2a34', 1.6));
  s.push(rect(t.x, t.y + 6, t.w, t.h - 12, { fill: '#e6f4f2', opacity: 0.55 }));
  // Gravel, a little castle, waterweed.
  const r = rng(21);
  s.push(path(`M${t.x} ${t.y + t.h - 6}V${t.y + t.h - 16}q${t.w / 4} -5 ${t.w / 2} 0t${t.w / 2} 0V${t.y + t.h - 6}Z`, { fill: '#d8b878' }));
  for (let k = 0; k < 40; k++) s.push(circle(t.x + 3 + r() * (t.w - 6), t.y + t.h - 8 - r() * 7, 1 + r() * 1.2, { fill: ['#e8503a', '#f2b632', '#4aa0d8', '#f4efe4', '#8a6ad8'][k % 5], opacity: 0.85 }));
  s.push(inked(`M${t.x + 58} ${t.y + t.h - 12}v-22h6v4h4v-4h6v4h4v-4h6v22z`, '#c8c0b4', 1.2));
  s.push(path(`M${t.x + 70} ${t.y + t.h - 12}v-8a4 4 0 0 1 8 0v8z`, { fill: '#3a3040' }));
  for (const wx of [t.x + 12, t.x + 22, t.x + 44]) {
    s.push(path(`M${wx} ${t.y + t.h - 12}q-6 -14 0 -26t0 -22`, { stroke: '#2e8a4a', sw: 3.4 }));
    s.push(path(`M${wx} ${t.y + t.h - 12}q-6 -14 0 -26t0 -22`, { stroke: '#6ac86a', sw: 1.2 }));
  }
  // Glass edges and the lid with its little lamp.
  s.push(path(`M${t.x} ${t.y + 4}V${t.y + t.h - 6}M${t.x + t.w} ${t.y + 4}V${t.y + t.h - 6}`, { stroke: INK, sw: 2 }));
  s.push(path(`M${t.x + 6} ${t.y + 14}l20 40M${t.x + 14} ${t.y + 12}l10 20`, { stroke: '#ffffff', sw: 2.4, opacity: 0.55 }));
  s.push(inked(`M${t.x - 3} ${t.y - 2}H${t.x + t.w + 3}V${t.y + 6}H${t.x - 3}Z`, '#2a2a34', 1.6));
  // The bubbler's tube.
  s.push(path(`M${t.x + t.w - 8} ${t.y + 6}V${t.y + t.h - 14}`, { stroke: '#cfe6e0', sw: 2 }));
  // A label: FISH & CHIPS.
  s.push(group(inked('M-20 -5H20V5H-20Z', '#fff8e6', 1) + text(0, 3, 'FISH & CHIPS', { size: 5.5, fill: '#d8322a' }), `translate(${t.x + t.w / 2} ${t.y + t.h + 9})`));
  return s.join('');
}

/** A low shelf of school books under the window. */
function bookShelf(): string {
  const { x0, x1, top, feet } = CL.shelf;
  const s: string[] = [];
  s.push(inked(`M${x0} ${top}H${x1}V${feet}H${x0}Z`, WOOD_DARK, 2.4));
  s.push(inked(`M${x0 - 3} ${top - 4}H${x1 + 3}V${top + 3}H${x0 - 3}Z`, WOOD_LIGHT, 1.8));
  const r = rng(17);
  const cols = ['#e8503a', '#4aa0d8', '#5aae4a', '#f2b632', '#8a6ad8', '#2b3a67', '#e070a8'];
  for (const sy of [top + 42, feet - 6]) {
    let bx = x0 + 5;
    while (bx < x1 - 9) {
      const bw = 6 + Math.floor(r() * 5);
      const bh = 26 + Math.floor(r() * 10);
      s.push(inked(`M${bx} ${sy}v${-bh}h${bw}v${bh}z`, cols[Math.floor(r() * cols.length)], 1.1));
      s.push(path(`M${bx + 1} ${sy - bh + 5}h${bw - 2}M${bx + 1} ${sy - 6}h${bw - 2}`, { stroke: '#fff8e6', sw: 0.8, opacity: 0.8 }));
      bx += bw + 1;
    }
    s.push(path(`M${x0 + 2} ${sy + 1}H${x1 - 2}`, { stroke: '#7a4818', sw: 3 }));
  }
  return s.join('');
}

// ---- pupils and desks ------------------------------------------------------------------

/** Hair colour, style and skin of a painted classmate (seen from behind). */
export interface PupilLook {
  hair: string;
  style: 'short' | 'curly' | 'pony' | 'plaits' | 'bob' | 'bun' | 'spiky' | 'long' | 'afro';
  skin: string;
}

const SKINS = ['#f6cba2', '#e0a878', '#a86a42', '#f2c9a0', '#7a4a2c', '#eab48a'];
const LOOKS: PupilLook[] = [
  { hair: '#5a3418', style: 'short', skin: SKINS[0] },
  { hair: '#1e1424', style: 'afro', skin: SKINS[4] },
  { hair: '#f1d36b', style: 'pony', skin: SKINS[3] },
  { hair: '#c45f14', style: 'bob', skin: SKINS[0] },
  { hair: '#2a1a14', style: 'plaits', skin: SKINS[2] },
  { hair: '#8a5a2a', style: 'spiky', skin: SKINS[5] },
  { hair: '#3a2418', style: 'bun', skin: SKINS[1] },
  { hair: '#e8c070', style: 'short', skin: SKINS[3] },
  { hair: '#1e1424', style: 'long', skin: SKINS[1] },
  { hair: '#6a3a1e', style: 'curly', skin: SKINS[2] },
  { hair: '#b8642e', style: 'spiky', skin: SKINS[0] },
  { hair: '#2a1a14', style: 'pony', skin: SKINS[5] },
];

/** A school desk (seen from behind its chair), in local units: origin on
 *  the floor under the chair's front, y up is negative. */
function desk(): string {
  return (
    path('M-40 -48V-16M40 -48V-16', { stroke: INK, sw: 5 }) +
    path('M-40 -48V-16M40 -48V-16', { stroke: METAL, sw: 2.6 }) +
    path('M-40 -24H40', { stroke: METAL, sw: 2 }) +
    inked('M-44 -68H44L48 -56H-48Z', WOOD_LIGHT, 2) +
    path('M-38 -64H30', { stroke: '#fbe0a8', sw: 2, opacity: 0.7 }) +
    inked('M-48 -56H48V-50H-48Z', WOOD, 1.8) +
    rect(-42, -50, 84, 6, { fill: '#3a2414', opacity: 0.5 })
  );
}

/** The chair in front of a desk (local units, like desk()). `seat` shows
 *  the empty seat as well. */
function chair(seat: boolean): string {
  return (
    path('M-18 -18L-20 0M18 -18L20 0M-16 -32V-18M16 -32V-18', { stroke: INK, sw: 4.6 }) +
    path('M-18 -18L-20 0M18 -18L20 0M-16 -32V-18M16 -32V-18', { stroke: METAL, sw: 2.4 }) +
    (seat ? inked('M-22 -26H22L24 -18H-24Z', '#c8863e', 1.8) : inked('M-23 -22H23V-17H-23Z', '#b8763a', 1.6)) +
    inked('M-20 -46Q0 -50 20 -46V-34Q0 -37 -20 -34Z', '#c8863e', 1.8) +
    path('M-16 -43Q0 -46 16 -43', { stroke: '#e8a868', sw: 1.6, opacity: 0.8 })
  );
}

/** A classmate's head from behind (local units). */
function pupilHead(look: PupilLook, seed: number): string {
  const { hair, style, skin } = look;
  const s: string[] = [];
  const hy = -84;
  if (style === 'long') s.push(inked('M-15 -88Q-18 -62 -20 -52H20Q18 -62 15 -88Z', hair, 1.8));
  if (style === 'plaits') {
    for (const sx of [-1, 1]) {
      s.push(inked(`M${sx * 10} -78q${sx * 6} 12 ${sx * 6} 30l${sx * -4} 4q${sx * -6} -16 ${sx * -8} -30z`, hair, 1.4));
      s.push(circle(sx * 14, -45, 2.4, { fill: '#e8503a', stroke: INK, sw: 1 }));
    }
  }
  s.push(rect(-6, hy + 8, 12, 12, { fill: skin, stroke: INK, sw: 1.6 }));
  s.push(path('M-6 -68l6 4l6 -4', { stroke: INK, sw: 1.2, fill: '#ffffff' }));
  s.push(circle(-13, hy + 2, 3.6, { fill: skin, stroke: INK, sw: 1.4 }) + circle(13, hy + 2, 3.6, { fill: skin, stroke: INK, sw: 1.4 }));
  s.push(circle(0, hy, 13, { fill: skin, stroke: INK, sw: 1.8 }));
  const r = rng(seed);
  switch (style) {
    case 'afro':
      s.push(path(puff(0, hy - 4, 18, 16, 9, seed, 0.14), { fill: hair, stroke: INK, sw: 1.8 }));
      break;
    case 'curly':
      s.push(path(puff(0, hy - 3, 15, 13, 8, seed, 0.2), { fill: hair, stroke: INK, sw: 1.6 }));
      break;
    case 'spiky':
      s.push(inked('M-13 -80l-3 -8l5 1l-1 -9l6 4l2 -9l5 6l4 -8l3 8l6 -4l-1 8l5 0l-3 9q0 6 -2 12h-24q-2 -6 -2 -10z', hair, 1.6));
      break;
    case 'bob':
      s.push(inked('M-15 -76Q-17 -98 0 -98Q17 -98 15 -76V-72H-15Z', hair, 1.6));
      break;
    case 'bun':
      s.push(inked('M-13 -78Q-14 -97 0 -97Q14 -97 13 -78Q8 -74 0 -74Q-8 -74 -13 -78Z', hair, 1.6));
      s.push(circle(0, -99, 7, { fill: hair, stroke: INK, sw: 1.6 }));
      break;
    case 'long':
      s.push(inked('M-14 -80Q-15 -98 0 -98Q15 -98 14 -80Q10 -70 0 -70Q-10 -70 -14 -80Z', hair, 1.6));
      break;
    default:
      s.push(inked('M-13 -80Q-14 -98 0 -98Q14 -98 13 -80Q8 -76 0 -77Q-8 -76 -13 -80Z', hair, 1.6));
  }
  if (style === 'pony') {
    s.push(inked('M-4 -86q-8 10 -4 28q4 4 8 0q4 -16 -4 -28z', hair, 1.4));
    s.push(rect(-4, -88, 8, 4, { fill: '#e070a8', stroke: INK, sw: 1 }, 2));
  }
  // A shine and a few strands.
  s.push(path(`M-6 -95q6 -3 11 1`, { stroke: '#ffffff', sw: 1.6, opacity: 0.35 }));
  s.push(path(`M${n1(-4 + r() * 3)} -92q2 6 0 12M${n1(4 + r() * 2)} -92q-2 6 0 10`, { stroke: INK, sw: 0.9, opacity: 0.4 }));
  return s.join('');
}

/** A classmate's shoulders in the navy blazer, elbows out on the desk. */
function pupilBody(): string {
  return (
    inked('M-30 -54q-2 -4 4 -6l6 2v6z', NAVY, 1.4) +
    inked('M30 -54q2 -4 -4 -6l-6 2v6z', NAVY, 1.4) +
    inked('M-22 -28Q-24 -54 -18 -62Q-10 -68 0 -68Q10 -68 18 -62Q24 -54 22 -28Z', NAVY, 1.8) +
    path('M8 -66Q20 -60 21 -30H12Q14 -56 8 -66Z', { fill: NAVY_SHADE, opacity: 0.8 }) +
    path('M0 -66V-30', { stroke: NAVY_SHADE, sw: 1.4 }) +
    path('M-16 -60Q-8 -64 0 -64', { stroke: '#7a96d0', sw: 1.6, opacity: 0.8 })
  );
}

/** One classmate at their desk: desk, then the pupil, then the chair in front. */
function pupilAtDesk(x: number, y: number, s: number, look: PupilLook, seed: number, opts: { head?: boolean } = {}): string {
  return group([desk(), pupilBody(), opts.head === false ? '' : pupilHead(look, seed), chair(false)], `translate(${n1(x)} ${n1(y)}) scale(${s})`);
}

const BACK = { y: 322, s: 0.62, xs: [404, 470, 536, 602, 668, 734] };
const MIDDLE = { y: 356, s: 0.7, xs: [388, 462, 536, 610, 684] };

/** The heads that bob now and then (own layers): [row, index]. */
export const BOBBING: Array<{ id: string; x: number; y: number; s: number; look: PupilLook; seed: number }> = [
  { id: 'head1', x: MIDDLE.xs[1], y: MIDDLE.y, s: MIDDLE.s, look: LOOKS[7], seed: 107 },
  { id: 'head2', x: MIDDLE.xs[4], y: MIDDLE.y, s: MIDDLE.s, look: LOOKS[10], seed: 110 },
  { id: 'head3', x: BACK.xs[5], y: BACK.y, s: BACK.s, look: LOOKS[5], seed: 105 },
];
const bobs = (x: number, y: number) => BOBBING.some((b) => b.x === x && b.y === y);

/** The back and middle rows of the class. */
export function rows(): string {
  const s: string[] = [];
  BACK.xs.forEach((x, k) => s.push(pupilAtDesk(x, BACK.y, BACK.s, LOOKS[k], 100 + k, { head: !bobs(x, BACK.y) })));
  MIDDLE.xs.forEach((x, k) => s.push(pupilAtDesk(x, MIDDLE.y, MIDDLE.s, LOOKS[(k + 6) % LOOKS.length], 106 + k, { head: !bobs(x, MIDDLE.y) })));
  return s.join('');
}

/** One bobbing head, in its own small layer box (x - 20, y - 80·s … ). */
export const HEAD_BOX = (b: (typeof BOBBING)[number]) => ({ x: Math.round(b.x - 20), y: Math.round(b.y - 106 * b.s), w: 40, h: Math.round(44 * b.s + 12) });
export function bobbingHead(b: (typeof BOBBING)[number]): string {
  const box = HEAD_BOX(b);
  return local(box.x, box.y, group(pupilHead(b.look, b.seed), `translate(${n1(b.x)} ${n1(b.y)}) scale(${b.s})`));
}

/** The class with both arms in the air (`f`: up, and a bit lower), over
 *  `rows()`: only the arms, so the heads stay their own layers. */
export const CHEER_BOX = { x: 350, y: 230, w: 430, h: 92 };
const cheerArms = (x: number, y: number, s: number, look: PupilLook, f: number, k: number): string => {
  const up = (f + k) % 2 ? 0 : 7;
  const arm = (m: number) =>
    path(`M${m * 18} -58L${m * 27} ${-84 + up}`, { stroke: INK, sw: 11 }) + path(`M${m * 18} -58L${m * 27} ${-84 + up}`, { stroke: NAVY, sw: 7.6 }) + circle(m * 29, -90 + up, 5, { fill: look.skin, stroke: INK, sw: 1.6 });
  return group(arm(-1) + arm(1), `translate(${n1(x)} ${n1(y)}) scale(${s})`);
};
export function classCheers(f: number): string {
  return [...BACK.xs.map((x, k) => cheerArms(x, BACK.y, BACK.s, LOOKS[k], f, k)), ...MIDDLE.xs.map((x, k) => cheerArms(x, MIDDLE.y, MIDDLE.s, LOOKS[(k + 6) % LOOKS.length], f, k + 1))].join('');
}
/** The same for the front desk's pupil. */
export const CHEER_FRONT_BOX = { x: CL.otherDesk - 34, y: 320, w: 68, h: 56 };
export const frontCheers = (f: number): string => cheerArms(CL.otherDesk, CL.front.y, CL.front.s, LOOKS[11], f, 0);

const F = CL.front;
/** The front row: the classmate at the left desk (complete). */
export function frontPupil(): string {
  return pupilAtDesk(CL.otherDesk, F.y, F.s, LOOKS[11], 120);
}
/** Kit's desk on its own (it sits lower in the depth order, so tiny Peanut
 *  can stand on it). */
export function kitDesk(): string {
  return group(desk(), `translate(${CL.kitDesk} ${F.y - 4}) scale(${F.s})`);
}
/** Kit's elephant pencil case lying open on her desk — the one in her
 *  inventory, with the zip open (its red lining). Tiny Peanut climbs out of
 *  it: the opening is at `PENCILCASE.mouth`. Drawn in room coordinates. */
export const PENCILCASE = { x: 519, y: 342, w: 46, h: 32, mouth: { x: 547, y: 371 } };
export function pencilCase(): string {
  const G = '#a4acb8';
  const GD = '#7c8592';
  const GL = '#cfd5dd';
  const k = 0.55;
  const s: string[] = [];
  // In the icon's units (64×48): the pouch from x 6 to 61, its bottom at y 40.
  s.push(ellipse(33, 41, 27, 3.4, { fill: '#2a1a10', opacity: 0.25 }));
  s.push(inked('M6 24q0 -9 9 -9h22q6 -7 14 -6q10 1 10 11q0 8 -6 11q-3 5 -9 7q-4 2 -10 2h-21q-9 0 -9 -9z', G, 2.6));
  s.push(path('M9 35q14 5 30 2q8 -2 12 -6', { stroke: GD, sw: 3, opacity: 0.6 }));
  s.push(path('M12 19q10 -2 24 -1', { stroke: GL, sw: 2, opacity: 0.9 }));
  s.push(inked('M44 12q-11 -3 -14 6q-2 9 4 15q4 3 8 1q-1 -5 1 -9q2 -6 1 -13z', GD, 2));
  s.push(path('M41 15q-7 -1 -8 5q-1 6 3 10q2 1 4 0q-1 -4 0 -7q1 -4 1 -8z', { fill: '#f4a6b8' }));
  s.push(ellipse(51, 18.6, 2.6, 3, { fill: '#ffffff', stroke: INK, sw: 1.2 }) + circle(51.6, 19.2, 1.6, { fill: INK }));
  const trunk = 'M57 21q5 3 5 10q0 6 -3 8q-3 1 -3 -2';
  s.push(path(trunk, { stroke: INK, sw: 8.6 }) + path(trunk, { stroke: G, sw: 6 }));
  // The zip, open along the top: the red lining.
  s.push(path('M9 17q2 -2 6 -2h1M35 15h2q5 -6 12 -6q8 1 9 7q4 3 4 10q0 8 -3 11', { stroke: INK, sw: 2.4 }));
  s.push(inked('M14 16q11 -6 23 0q-11 5 -23 0z', '#8a1e2a', 1.6));
  s.push(circle(57.4, 37.6, 1.8, { fill: '#c8ccd4', stroke: INK, sw: 1 }));
  // Mirrored: its elephant head on the left, so Peanut walks out of the
  // opening to the right without passing it.
  const m = PENCILCASE.mouth;
  return group(s, `translate(${n1(m.x + 25.5 * k)} ${n1(m.y - 1 - 40 * k)}) scale(${-k} ${k})`);
}

/** Wanda's desk (her calculator and a ruler on it). */
export function wandaDesk(): string {
  return group(
    desk() + inked('M18 -66h14l2 6h-14z', '#4a5a6a', 1.2) + path('M-36 -62l30 -2', { stroke: '#f2b632', sw: 2.4 }),
    `translate(${CL.wandaDesk} ${F.y - 4}) scale(${F.s})`
  );
}
/** The chairs in front of Kit's and Wanda's desks. Kit's is pulled out. */
export function frontChairs(): string {
  return group(chair(true), `translate(${CL.kitDesk - 14} ${F.y}) scale(${F.s})`) + group(chair(true), `translate(${CL.wandaDesk} ${F.y}) scale(${F.s})`);
}

/** Wanda at her desk, from behind — two long blond plaits, turned a little
 *  towards Kit (front row; between her desk and her chair in the depth order). */
export function wandaSeat(): string {
  const look: PupilLook = { hair: '#f1d36b', style: 'plaits', skin: '#f6d8bc' };
  const head = pupilHead(look, 140);
  // Her calculator on its string, swinging at her side.
  const calc = path('M10 -66q8 10 10 20', { stroke: INK, sw: 0.8 }) + inked('M16 -48h9v11h-9z', '#4a5a6a', 1) + rect(17.5, -46.5, 6, 3, { fill: '#cfe8c0' });
  return group([pupilBody(), group(head, 'rotate(8 0 -80)'), calc], `translate(${CL.wandaDesk} ${F.y}) scale(${F.s})`);
}

// ---- the classroom backdrop -------------------------------------------------------------

export function classroomBg(): string {
  const W = CL.window;
  return [
    defs(
      grainDefs(83),
      linear('clWall', 0, 0, 0, CL.base, [[0, '#e6cf9e'], [0.25, WALL], [1, '#f6e8c6']]),
      linear('clFloorShade', 0, CL.base, 0, 450, [[0, '#3a1e0a', 0.35], [0.25, '#3a1e0a', 0.08], [1, '#2a1406', 0.2]]),
      linear('clSlate', 0, CL.board.y, 0, CL.board.y + CL.board.h, [[0, '#356a52'], [1, SLATE]]),
      linear('clSky', 0, W.y, 0, W.y + W.h, [[0, '#6ab4ea'], [0.6, '#bfe2f6'], [1, '#f4f0dc']]),
      `<clipPath id="clPane"><rect x="${W.x}" y="${W.y}" width="${W.w}" height="${W.h}"/></clipPath>`
    ),
    wall(),
    group(windowView(), undefined, 'clip-path="url(#clPane)"'),
    windowFrame(),
    floor(),
    door(),
    drawings(),
    boardFrame(),
    rulesPoster(),
    clockFace(),
    // The sun through the window, warm on the wall beside it.
    glow('clWinWall', W.x + 20, W.y + 120, 200, '#fff2c0', 0.35, 170),
    teacherDesk(),
    cupboardAndTank(),
    bookShelf(),
    // Light pools: the window's on the floor, and the room's soft shade.
    glow('clFloorSun', 700, 400, 300, '#fff0b8', 0.28, 60),
    group([vignette('clVig', CL.w, CL.h, 0.32, '#2a1a10'), grainOverlay(CL.w, CL.h, 0.32, 0.22)]),
  ].join('');
}

// ---- state layers ------------------------------------------------------------------------

/** The board's chalk: the lesson, and Kit's talk fact by fact (0–7). */
export function boardChalk(facts: number): string {
  const { x, y, h } = CL.board;
  const s: string[] = [];
  const chalk = (cx: number, cy: number, str: string, size: number, anchor: 'start' | 'middle' = 'start', rot = 0) =>
    text(cx, cy, str, { size, fill: CHALK, anchor, family: HAND, weight: 700, rotate: rot });
  // Left: the lesson.
  s.push(chalk(x + 14, y + 24, 'Monday – English', 16));
  s.push(path(`M${x + 14} ${y + 30}h150`, { stroke: CHALK, sw: 1.6, opacity: 0.8 }));
  s.push(chalk(x + 14, y + 50, 'Open your books at page 7.', 11.5));
  s.push(chalk(x + 14, y + 72, 'Exercise 2:', 11.5));
  s.push(chalk(x + 14, y + 88, 'Choose the best title', 11.5));
  s.push(chalk(x + 14, y + 104, 'for the phone call.', 11.5));
  s.push(chalk(x + 14, y + 128, 'Then:', 11.5));
  s.push(chalk(x + 14, y + 144, "Kit's talk –", 11.5));
  s.push(chalk(x + 14, y + 160, 'My favourite animal', 11.5));
  // A divider, then the right: Kit's talk, written up fact by fact.
  s.push(path(`M${x + 206} ${y + 12}V${y + h - 12}`, { stroke: CHALK, sw: 1.2, opacity: 0.35 }));
  const rx = x + 220;
  if (facts > 0) {
    s.push(chalk(rx, y + 22, "KIT'S TALK", 13));
    s.push(path(`M${rx} ${y + 27}h86`, { stroke: CHALK, sw: 1.4, opacity: 0.8 }));
  }
  const lines: Array<[string, number]> = [
    ['KIT PLUM', 0],
    ['11', 0],
    ['PEANUT', 0],
    ['India', 1],
    ['1 day old', 1],
    ['peanuts', 2],
    ['mice', 3],
  ];
  lines.slice(0, facts).forEach(([str, mark], k) => {
    const ly = y + 46 + k * 16.5 + (k >= 2 ? 6 : 0);
    const lx = rx;
    s.push(chalk(lx + (mark >= 2 ? 16 : 0), ly, str, 13, 'start', k % 2 ? 1 : -1));
    if (mark === 2) s.push(path(`M${lx + 6} ${ly - 1}l-5 -5a3 3 0 0 1 5 -3a3 3 0 0 1 5 3z`, { fill: 'none', stroke: CHALK, sw: 1.6 }));
    if (mark === 3) s.push(path(`M${lx} ${ly - 10}l9 9M${lx + 9} ${ly - 10}l-9 9`, { stroke: CHALK, sw: 2 }));
  });
  // Kit (stick figure) and, from the third fact on, a chalk elephant.
  if (facts >= 2) s.push(path(`M${x + 352} ${y + 46}a6 6 0 1 0 0.1 0M${x + 352} ${y + 58}v14M${x + 344} ${y + 64}h16M${x + 352} ${y + 72}l-6 9M${x + 352} ${y + 72}l6 9`, { stroke: CHALK, sw: 1.6, opacity: 0.9 }));
  if (facts >= 3) {
    const e = { stroke: CHALK, sw: 1.6, opacity: 0.9 };
    const ex = x + 330;
    const ey = y + 96;
    s.push(
      ellipse(ex + 22, ey + 30, 20, 13, e) +
        circle(ex + 44, ey + 20, 11, e) +
        path(`M${ex + 40} ${ey + 14}q-9 2 -8 12q4 6 10 2`, e) +
        path(`M${ex + 54} ${ey + 22}q6 10 1 22q0 3 4 1`, e) +
        path(`M${ex + 9} ${ey + 39}v10M${ex + 17} ${ey + 42}v8M${ex + 28} ${ey + 42}v8M${ex + 36} ${ey + 39}v10M${ex + 2} ${ey + 26}q-6 2 -6 9`, e) +
        path(`M${ex + 42} ${ey + 9}q2 -6 6 -6`, e) +
        circle(ex + 49, ey + 17, 1.4, { fill: CHALK })
    );
  }
  return local(x, y, s.join(''));
}

/** The water in the fish tank, and Fish (orange) and Chips (yellow). */
export function tankWater(): string {
  const t = CL.tank;
  const s: string[] = [];
  s.push(rect(t.x + 1, t.y + 12, t.w - 2, t.h - 18, { fill: '#5ab8c8', opacity: 0.42 }));
  s.push(path(`M${t.x + 1} ${t.y + 12}q12 -3 24 0t24 0t24 0t23 0`, { stroke: '#e6fbff', sw: 1.6, opacity: 0.9 }));
  s.push(goldfish(t.x + 30, t.y + 34, '#f08a2a', 1) + goldfish(t.x + 66, t.y + 46, '#ffd23a', -1));
  return local(t.x, t.y, s.join(''));
}

/** A cartoon goldfish facing right (dir 1) or left (-1). */
export function goldfish(x: number, y: number, col: string, dir: number): string {
  return group(
    inked('M-9 0q4 -7 12 -6q6 1 7 6q-1 5 -7 6q-8 1 -12 -6z', col, 1.3) +
      inked('M-8 0l-7 -6v12z', col, 1.2) +
      circle(5, -1.6, 1.8, { fill: '#ffffff', stroke: INK, sw: 0.7 }) +
      circle(5.6, -1.6, 0.8, { fill: INK }) +
      path('M-2 -5q2 3 0 6', { stroke: INK, sw: 0.8 }),
    `translate(${x} ${y}) scale(${dir} 1)`
  );
}

/** Bubbles rising from the bubbler (an ambient layer). */
export const BUBBLES = { x: CL.tank.x + CL.tank.w - 18, y: CL.tank.y + 14, w: 20, h: 50 };
export function bubbles(): string {
  const b = BUBBLES;
  return local(b.x, b.y, [[10, 44, 2.4], [7, 32, 1.8], [12, 20, 2.2], [9, 8, 1.6]].map(([x, y, r]) => circle(b.x + x, b.y + y, r, { fill: '#f4ffff', stroke: '#2a6a7a', sw: 0.8, opacity: 0.9 })).join(''));
}

/** Mrs Twigg's mug: white with a grey elephant — after the finale, Fish and
 *  Chips peek out of it. */
export const MUG_BOX = { x: CL.mug.x - 22, y: CL.mug.y - 46, w: 48, h: 50 };
export function mug(withFish: boolean): string {
  const { x, y } = CL.mug;
  const s: string[] = [];
  s.push(ellipse(x, y, 13, 3, { fill: '#3a2414', opacity: 0.25 }));
  s.push(inked(`M${x + 10} ${y - 20}q12 0 12 8q0 8 -12 8`, 'none', 4));
  s.push(path(`M${x + 10} ${y - 20}q12 0 12 8q0 8 -12 8`, { stroke: '#ffffff', sw: 2 }));
  s.push(inked(`M${x - 12} ${y - 26}V${y - 3}q0 3 4 3h16q4 0 4 -3V${y - 26}Z`, '#fffdf6', 1.8));
  s.push(ellipse(x, y - 26, 12, 3, { fill: withFish ? '#5ab8c8' : '#7a4a2a', stroke: INK, sw: 1.4 }));
  // The elephant on it.
  s.push(inked(`M${x - 7} ${y - 8}q0 -10 8 -10q7 0 7 6q3 2 2 7l-2 -1v3h-3v-3h-7v3h-3z`, GREY, 1));
  s.push(inked(`M${x - 3} ${y - 17}q-4 0 -4 4q0 3 3 3z`, EAR, 0.8));
  s.push(circle(x + 4, y - 14, 0.8, { fill: INK }));
  s.push(path(`M${x - 9} ${y - 22}q2 8 0 18`, { stroke: '#e8eef2', sw: 2, opacity: 0.8 }));
  if (withFish) {
    s.push(group(goldfish(0, 0, '#f08a2a', 1), `translate(${x - 4} ${y - 31}) rotate(-60)`));
    s.push(group(goldfish(0, 0, '#ffd23a', -1), `translate(${x + 5} ${y - 32}) rotate(55)`));
    s.push(path(`M${x - 14} ${y - 36}l-3 -4M${x + 14} ${y - 38}l3 -4M${x} ${y - 44}v-3`, { stroke: '#5ab8c8', sw: 1.6 }));
  }
  return local(MUG_BOX.x, MUG_BOX.y, s.join(''));
}

/** Kit's school bag by her desk: closed (and wiggling now and then: the
 *  mouse is in it), or open and empty after the mouse climbed out. */
export const BAG_BOX = { x: CL.bag.x - 30, y: CL.bag.y - 44, w: 60, h: 48 };
export function schoolBag(open: boolean): string {
  const { x, y } = CL.bag;
  const s: string[] = [];
  s.push(ellipse(x, y, 22, 4, { fill: '#3a1e0a', opacity: 0.3 }));
  s.push(inked(`M${x - 18} ${y}q-3 -16 0 -32q18 -6 36 0q3 16 0 32z`, '#d8352a', 2));
  s.push(path(`M${x + 8} ${y - 30}q3 14 0 28`, { stroke: '#a82418', sw: 4, opacity: 0.6 }));
  s.push(inked(`M${x - 12} ${y - 30}q12 -14 24 0`, 'none', 3));
  if (open) {
    s.push(inked(`M${x - 18} ${y - 32}q18 -10 36 0q-2 6 -18 6q-16 0 -18 -6z`, '#3a1410', 1.8));
    s.push(inked(`M${x - 14} ${y - 34}l-8 -10l16 4z`, '#d8352a', 1.6));
    // The gold chocolate paper, crumpled at the opening.
    s.push(inked(`M${x + 2} ${y - 36}l5 -4l4 3l-2 4z`, '#f2c230', 1));
  } else {
    s.push(inked(`M${x - 19} ${y - 32}q19 -8 38 0v12q-19 6 -38 0z`, '#e8503a', 1.8));
    s.push(rect(x - 4, y - 24, 8, 7, { fill: '#f2d070', stroke: INK, sw: 1.2 }, 1.5));
  }
  // The school badge: a yellow sun on a red shield.
  s.push(inked(`M${x - 13} ${y - 14}h9v6q-4.5 4 -9 0z`, '#f4efe4', 1));
  s.push(circle(x - 8.5, y - 10, 2.2, { fill: '#ffd23a' }));
  return local(BAG_BOX.x, BAG_BOX.y, s.join(''));
}

/** A crumpled paper ball (an ambient layer, thrown across the back rows). */
export function paperBall(): string {
  return inked(blob([[2, 6], [6, 1], [12, 2], [14, 8], [10, 13], [4, 12]]), '#fbf8ee', 1.4) + path('M5 5l4 3l3 -3M6 10l3 -2', { stroke: '#9a9488', sw: 0.9 });
}

/** A pigeon on the window ledge outside (ambient). */
export const PIGEON = { x: CL.window.x + 76, y: CL.window.y + CL.window.h - 30, w: 44, h: 30 };
export function pigeon(): string {
  const p = PIGEON;
  return local(
    p.x,
    p.y,
    group(
      inked('M-12 0q0 -12 12 -12q8 0 10 -6q6 -2 8 4l4 1l-4 2q-2 6 -6 9q-4 4 -12 4h-10z', '#8a92a8', 1.4) +
        inked('M-12 -2l-8 -4l2 6z', '#6a7288', 1.2) +
        path('M2 -10q6 4 4 10', { stroke: '#5a6278', sw: 1.4 }) +
        path('M10 -14q2 2 4 1', { stroke: '#7ac0a0', sw: 2.4, opacity: 0.9 }) +
        circle(13, -17, 1, { fill: INK }) +
        path('M-2 0v6M3 0v6', { stroke: '#e8843a', sw: 1.4 }),
      `translate(${p.x + 22} ${p.y + 22})`
    )
  );
}

// ---- the finale -----------------------------------------------------------------------------

/** Fish and Chips in mid-air (a transient layer, tweened along an arc). */
/** Fish and Chips in mid-air (flying left, towards the mug), with a few
 *  drops of water. */
export const FISHJUMP = { w: 76, h: 46 };
export function fishJump(): string {
  return group([
    group(goldfish(0, 0, '#f08a2a', -1), 'translate(20 15) rotate(-20) scale(1.6)'),
    group(goldfish(0, 0, '#ffd23a', -1), 'translate(46 26) rotate(-10) scale(1.6)'),
    path('M56 8q-3 5 0 7q3 -2 0 -7zM62 18q-2 4 0 5q2 -1 0 -5zM36 6q-2 4 0 5q2 -1 0 -5z', { fill: '#8ad8f0', stroke: INK, sw: 0.9 }),
  ], 'translate(0 5)');
}

/** A standing classmate, front view, amazed (local units, feet at 0). */
function standingKid(look: PupilLook, seed: number, arms: 'up' | 'cheeks' | 'point'): string {
  const { hair, style, skin } = look;
  const r = rng(seed);
  const s: string[] = [];
  // Legs and shoes.
  s.push(path('M-6 -28V-3M6 -28V-3', { stroke: INK, sw: 6 }) + path('M-6 -28V-3M6 -28V-3', { stroke: '#8a8f98', sw: 3.6 }));
  s.push(inked('M-12 0q0 -5 6 -5h3v5zM12 0q0 -5 -6 -5h-3v5z', '#2a2030', 1));
  // Arms behind or in front of the body.
  const arm = (d: string) => path(d, { stroke: INK, sw: 6.4 }) + path(d, { stroke: NAVY, sw: 4 });
  if (arms === 'up') s.push(arm('M-12 -52l-10 -18M12 -52l10 -18') + circle(-23, -72, 3.4, { fill: skin, stroke: INK, sw: 1.2 }) + circle(23, -72, 3.4, { fill: skin, stroke: INK, sw: 1.2 }));
  // Blazer, shirt collar, tie.
  s.push(inked('M-13 -26Q-15 -50 -10 -56Q0 -60 10 -56Q15 -50 13 -26Z', NAVY, 1.6));
  s.push(path('M-4 -58l4 8l4 -8z', { fill: '#ffffff', stroke: INK, sw: 1 }) + path('M0 -52v14', { stroke: '#d8322a', sw: 2.6 }));
  s.push(path('M6 -56Q13 -50 12 -28H8Q9 -48 6 -56Z', { fill: NAVY_SHADE, opacity: 0.8 }));
  if (arms === 'cheeks') s.push(arm('M-11 -50q-8 6 -4 -18M11 -50q8 6 4 -18'));
  if (arms === 'point') s.push(arm('M-11 -50l-6 14M11 -52l14 -10') + circle(26, -63, 3.2, { fill: skin, stroke: INK, sw: 1.2 }));
  // Head, face: wide eyes, round "WOW" mouth.
  if (style === 'long' || style === 'plaits') s.push(inked('M-13 -66Q-15 -50 -12 -46H12Q15 -50 13 -66Z', hair, 1.4));
  s.push(circle(0, -70, 11, { fill: skin, stroke: INK, sw: 1.6 }));
  const hairPath: Record<string, string> = {
    afro: puff(0, -76, 15, 12, 8, seed, 0.14),
    curly: puff(0, -76, 13, 9, 7, seed, 0.2),
    spiky: 'M-11 -70l-2 -8l4 1l0 -7l5 3l2 -7l4 5l4 -6l2 7l5 -3l-1 7l4 1l-3 7q-8 -4 -23 0z',
    bob: 'M-12 -62Q-14 -84 0 -84Q14 -84 12 -62L9 -64Q8 -74 0 -75Q-8 -74 -9 -64Z',
    bun: 'M-11 -70Q-12 -84 0 -84Q12 -84 11 -70Q4 -76 -11 -70Z',
    long: 'M-11 -66Q-13 -84 0 -84Q13 -84 11 -66Q8 -74 0 -75Q-8 -74 -11 -66Z',
    plaits: 'M-11 -68Q-12 -84 0 -84Q12 -84 11 -68Q6 -76 0 -76Q-6 -76 -11 -68Z',
    pony: 'M-11 -70Q-12 -84 0 -84Q12 -84 11 -70Q4 -77 -11 -70Z',
    short: 'M-11 -70Q-12 -84 0 -84Q12 -84 11 -70Q4 -77 -11 -70Z',
  };
  s.push(path(hairPath[style], { fill: hair, stroke: INK, sw: 1.4 }));
  if (style === 'bun') s.push(circle(0, -86, 5, { fill: hair, stroke: INK, sw: 1.4 }));
  if (style === 'pony') s.push(inked('M9 -76q8 2 7 14q-4 2 -6 -2z', hair, 1.2));
  const ey = -70 + (r() - 0.5);
  s.push(circle(-4, ey, 2.6, { fill: '#ffffff', stroke: INK, sw: 1 }) + circle(4, ey, 2.6, { fill: '#ffffff', stroke: INK, sw: 1 }));
  s.push(circle(-4, ey, 1.2, { fill: INK }) + circle(4, ey, 1.2, { fill: INK }));
  s.push(ellipse(0, -63, 2.4, 3, { fill: '#7a2a2a', stroke: INK, sw: 1 }));
  s.push(circle(-7, -65, 1.8, { fill: '#f08a8a', opacity: 0.5 }) + circle(7, -65, 1.8, { fill: '#f08a8a', opacity: 0.5 }));
  return s.join('');
}

/** A desk shoved aside, tilted (local units, like desk()). */
function tippedDesk(rot: number): string {
  return group(desk(), `rotate(${rot})`);
}
function tippedChair(rot: number, upside: boolean): string {
  return group(chair(true), `rotate(${rot})${upside ? ' scale(1 -1) translate(0 46)' : ''}`);
}

/** The desks shoved to the walls by a growing elephant, the class standing
 *  behind them, staring (chapter 2, once the class has gone: the heap alone,
 *  `withKids` false). */
export function desksPushed(withKids = true): string {
  const s: string[] = [];
  // The class along the back wall.
  const kids: Array<[number, number, number, 'up' | 'cheeks' | 'point']> = [
    [372, 1, 0, 'cheeks'],
    [410, 4, 1, 'up'],
    [452, 7, 2, 'point'],
    [496, 2, 3, 'up'],
    [548, 9, 4, 'cheeks'],
    [596, 0, 5, 'up'],
    [640, 3, 6, 'point'],
    [688, 8, 7, 'up'],
    [732, 6, 8, 'cheeks'],
  ];
  if (withKids) for (const [x, li, k, arms] of kids) s.push(group(standingKid(LOOKS[li], 200 + k, arms), `translate(${x} ${CL.base + 2}) scale(0.78)`));
  // The desks and chairs in a heap in front of them.
  const heap: Array<[number, number, string]> = [
    [360, 336, tippedDesk(-8)],
    [430, 330, tippedDesk(6)],
    [500, 338, tippedChair(-14, false)],
    [536, 334, tippedDesk(-4)],
    [612, 336, tippedDesk(10)],
    [580, 352, tippedChair(20, true)],
    [690, 334, tippedDesk(-12)],
    [744, 350, tippedChair(-6, false)],
    [462, 356, tippedChair(8, true)],
    [660, 356, tippedDesk(4)],
  ];
  for (const [x, y, d] of heap) s.push(group(d, `translate(${x} ${y}) scale(0.7)`));
  // Exercise books and pencils all over the floor.
  const r = rng(61);
  const cols = ['#e8503a', '#4aa0d8', '#5aae4a', '#f2b632', '#8a6ad8'];
  for (let k = 0; k < 9; k++) {
    const x = 360 + r() * 420;
    const y = 368 + r() * 60;
    s.push(group(inked('M-8 -5h16v10h-16z', cols[k % cols.length], 1.1) + path('M0 -5v10', { stroke: INK, sw: 0.8 }), `translate(${n1(x)} ${n1(y)}) rotate(${n1((r() - 0.5) * 70)})`));
  }
  for (let k = 0; k < 6; k++) {
    const x = 380 + r() * 400;
    const y = 372 + r() * 60;
    s.push(group(inked('M-7 -1h12l3 1l-3 1h-12z', '#f2b632', 0.9), `translate(${n1(x)} ${n1(y)}) rotate(${n1(r() * 180)})`));
  }
  return s.join('');
}

/** Mrs Twigg sitting on the giant elephant's head, waving: the cast's `ride`
 *  frame (96×164; her seat, the bottom of the skirt, at (48, 126) in it),
 *  with the seat at (x, y) in room coordinates. Frame 1 has her "Wheee!"
 *  mouth. Each frame has its own ids: never put the same frame twice into
 *  one layer. */
const RIDE = { seatX: 48, seatY: 126, s: 0.95 };
function twiggRiding(x: number, y: number, f = 1): string {
  return group(TWIGG_ACTOR.draw('front', 'ride', f), `translate(${n1(x - RIDE.seatX * RIDE.s)} ${n1(y - RIDE.seatY * RIDE.s)}) scale(${RIDE.s})`);
}

/** Mrs Twigg in mid-air, whisked up onto the giant's head: the riding figure
 *  alone, for a transient tween. Its box: `TWIGG_FLY`, with her seat at
 *  (TWIGG_FLY.seat.x, TWIGG_FLY.seat.y) inside it — on the head that is
 *  (TWIGG_SEAT.x, TWIGG_SEAT.y) in the room; `top` is the top of her frame
 *  (bun and raised hands) in the box. */
export const TWIGG_SEAT = { x: 770, y: 126 };
export const TWIGG_FLY = { w: 128, h: 172, seat: { x: 80, y: 126 }, top: n1(126 - RIDE.seatY * RIDE.s) };
export function twiggFlying(): string {
  const { x, y } = TWIGG_FLY.seat;
  // A few whoosh lines trailing behind her.
  const whoosh = path(`M${x - 20} ${y + 30}l-14 6M${x - 18} ${y + 14}l-16 2M${x - 16} ${y - 2}l-12 -2`, { stroke: '#fbf4dc', sw: 2.4, opacity: 0.9 });
  return whoosh + twiggRiding(x, y, 0);
}

/** Kit's phone rings: comic ring marks and a RING! (a transient layer). */
export const RING_BOX = { w: 92, h: 46 };
export function ringRing(): string {
  const arcs = path('M12 30q-6 -8 0 -16M6 34q-10 -12 0 -24M80 30q6 -8 0 -16M86 34q10 -12 0 -24', { stroke: INK, sw: 2.4 }) +
    path('M12 30q-6 -8 0 -16M80 30q6 -8 0 -16', { stroke: '#fff6a8', sw: 1 });
  return arcs + text(46, 30, 'RING!', { size: 17, fill: '#f2c230', stroke: INK, sw: 3.2, rotate: -6 });
}

/** A tapering tube (a trunk) through centre points [x, y, width]: its
 *  outline as one smooth closed path. */
export function tube(pts: Array<[number, number, number]>): string {
  const left: Pt[] = [];
  const right: Pt[] = [];
  pts.forEach(([x, y, w], i) => {
    const [ax, ay] = pts[Math.max(0, i - 1)];
    const [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const nx = -(by - ay) / len;
    const ny = (bx - ax) / len;
    left.push([x + (nx * w) / 2, y + (ny * w) / 2]);
    right.push([x - (nx * w) / 2, y - (ny * w) / 2]);
  });
  return blob([...left, ...right.reverse()]);
}

/** The wrinkle rings across a tube, at its inner centre points. */
export function tubeRings(pts: Array<[number, number, number]>, opacity = 0.5): string {
  const s: string[] = [];
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y, w] = pts[i];
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i + 1];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const nx = (-(by - ay) / len) * w * 0.4;
    const ny = ((bx - ax) / len) * w * 0.4;
    const tx = ((bx - ax) / len) * 3;
    const ty = ((by - ay) / len) * 3;
    s.push(path(`M${n1(x + nx)} ${n1(y + ny)}Q${n1(x + tx)} ${n1(y + ty)} ${n1(x - nx)} ${n1(y - ny)}`, { stroke: INK, sw: 1.6, opacity }));
  }
  return s.join('');
}

/** One of giant Peanut's legs: a thick baby-elephant pillar with a flared
 *  foot and three toenails. */
function giantLeg(x: number, top: number, w: number, foot: number, col: string, shade: string): string {
  const s: string[] = [];
  const m = x + w / 2;
  s.push(inked(`M${x} ${top}C${x - 2} ${top + 60} ${x + 2} ${foot - 50} ${x - 6} ${foot - 8}Q${x - 6} ${foot + 2} ${m} ${foot + 2}Q${x + w + 6} ${foot + 2} ${x + w + 6} ${foot - 8}C${x + w - 2} ${foot - 50} ${x + w + 2} ${top + 60} ${x + w} ${top}Z`, col, 3.2));
  s.push(path(`M${x + w - 14} ${top + 10}C${x + w - 10} ${top + 60} ${x + w - 8} ${foot - 50} ${x + w} ${foot - 8}Q${x + w - 4} ${foot - 1} ${x + w - 16} ${foot}Z`, { fill: shade, opacity: 0.55 }));
  s.push(path(`M${x + 8} ${top + 20}C${x + 6} ${top + 60} ${x + 8} ${foot - 60} ${x + 4} ${foot - 24}`, { stroke: '#e2e8ee', sw: 5, opacity: 0.35 }));
  // Knee wrinkles.
  const k = top + (foot - top) * 0.45;
  s.push(path(`M${x + 8} ${n1(k)}q${n1(w / 2 - 8)} 6 ${w - 16} 0M${x + 12} ${n1(k + 9)}q${n1(w / 2 - 12)} 5 ${w - 24} 0`, { stroke: INK, sw: 1.8, opacity: 0.45 }));
  // Toenails.
  const nw = (w + 4) / 3;
  for (let i = 0; i < 3; i++) {
    const nx = x - 2 + nw * i + nw / 2;
    s.push(path(`M${n1(nx - nw / 2 + 3)} ${foot}q0 -13 ${n1(nw / 2 - 3)} -13q${n1(nw / 2 - 3)} 0 ${n1(nw / 2 - 3)} 13z`, { fill: '#f4ecd8', stroke: INK, sw: 1.6 }));
    s.push(path(`M${n1(nx - 3)} ${foot - 9}q3 -2 6 0`, { stroke: '#ffffff', sw: 1.4, opacity: 0.8 }));
  }
  return s.join('');
}

/** Giant Peanut: one drop too many. He fills the right half of the room, his
 *  back squashed against the ceiling, his head bowed — and, without Mrs
 *  Twigg, his trunk out of the open window. With her on his head the trunk
 *  is up in a big curl (he has just put her there), and nothing of the
 *  window is drawn: that layer gallops out mirrored. Drawn in the giant
 *  layer's box (CL.giant).
 *
 *  `outdoor` (chapter 2's canal, sitting in a lock): no floor shadow, no
 *  ceiling cracks, no window — without Mrs Twigg the trunk's end curls up
 *  in the open air. `rider: false` leaves Mrs Twigg off the curled-trunk
 *  pose (the canal draws her in a layer of her own). */
export function peanutGiant(withTwigg: boolean, scared = withTwigg, opts: { outdoor?: boolean; rider?: boolean } = {}): string {
  const outdoor = !!opts.outdoor;
  const s: string[] = [];
  const W = CL.window;
  s.push(defs(
    linear('gpBody', 0, 0, 0, 360, [[0, GREY_LIGHT], [0.5, GREY], [1, GREY_SHADE]]),
    radial('gpHead', 800, 190, 150, [[0, '#c6ced6'], [0.6, GREY], [1, GREY_SHADE]]),
    radial('gpEar', 680, 230, 110, [[0, '#f9c0cc'], [0.75, EAR], [1, EAR_SHADE]])
  ));
  // Floor shadow.
  if (!outdoor) s.push(ellipse(690, 440, 240, 12, { fill: '#2a1406', opacity: 0.35 }));

  if (!withTwigg && outdoor) {
    // In the open air: the trunk's end curls up, nothing in front of it.
    const out: Array<[number, number, number]> = [[916, 252, 30], [920, 222, 27], [926, 186, 24], [930, 150, 21], [924, 118, 19], [906, 104, 17], [896, 118, 16]];
    s.push(inked(tube(out), GREY, 2.6) + path('M934 196Q938 160 930 132', { stroke: GREY_LIGHT, sw: 4, opacity: 0.6 }) + tubeRings(out, 0.45) +
      ellipse(897, 122, 6, 4, { fill: '#3a3040', stroke: INK, sw: 1 }));
  } else if (!withTwigg) {
    // Outside, behind the glass: the end of the trunk out of the open
    // window, curling up over the street.
    const out: Array<[number, number, number]> = [[916, 252, 30], [920, 222, 27], [926, 186, 24], [930, 150, 21], [924, 118, 19], [906, 104, 17], [896, 118, 16]];
    s.push(`<clipPath id="gpPane"><rect x="${W.x + 6}" y="${W.y + 6}" width="${W.w - 12}" height="${W.h - 6}"/></clipPath>`);
    s.push(group(inked(tube(out), GREY, 2.6) + path('M934 196Q938 160 930 132', { stroke: GREY_LIGHT, sw: 4, opacity: 0.6 }) + tubeRings(out, 0.45) +
      ellipse(897, 122, 6, 4, { fill: '#3a3040', stroke: INK, sw: 1 }), '', 'clip-path="url(#gpPane)"'));
    // The window drawn back over it: the meeting rail, the bar, the upper
    // pane's glass sheen — it really is outside.
    const fr = '#fbf8f0';
    s.push(inked(`M${W.x + 4} ${W.y + 90}H${W.x + W.w - 4}V${W.y + 100}H${W.x + 4}Z`, fr, 1.6));
    s.push(path(`M${W.x + 76} ${W.y + 54}l26 -34M${W.x + 84} ${W.y + 62}l18 -22`, { stroke: '#ffffff', sw: 3, opacity: 0.45 }));
    // The spider plant on the sill is inside: in front of it.
    s.push(spiderPlant());
    // A startled pigeon on the sill outside.
    s.push(group(path(`M${W.x + 100} ${W.y + 182}q4 -12 14 -10q6 -6 10 0q-2 6 -6 6q2 6 -6 6z`, { fill: '#8a94a8', stroke: INK, sw: 1.2 }) +
      circle(W.x + 118, W.y + 174, 1.2, { fill: INK }) + path(`M${W.x + 124} ${W.y + 168}l4 -5M${W.x + 120} ${W.y + 166}l1 -6`, { stroke: INK, sw: 1 }), '', 'clip-path="url(#gpPane)"'));
  }

  // The far legs, darker, behind the body.
  s.push(giantLeg(594, 280, 58, 418, GREY_SHADE, '#545c66'));
  s.push(giantLeg(770, 300, 56, 416, GREY_SHADE, '#545c66'));
  // The tiny tail with its tuft.
  s.push(path('M496 196q-22 8 -26 34', { stroke: INK, sw: 8 }) + path('M496 196q-22 8 -26 34', { stroke: GREY, sw: 4.4 }) +
    path(puff(466, 236, 6, 8, 5, 3, 0.45), { fill: '#3a3040', stroke: INK, sw: 1.2 }));
  // The body: squashed flat against the ceiling.
  const body = blob([[492, 236], [494, 120], [512, 40], [548, 2], [640, -6], [730, 2], [776, 40], [790, 150], [780, 270], [720, 332], [600, 342], [528, 322], [498, 290]]);
  s.push(inked(body, 'url(#gpBody)', 3.4));
  s.push(path('M520 300Q600 344 720 330Q770 300 784 240', { stroke: GREY_SHADE, sw: 18, opacity: 0.4 }));
  s.push(path('M512 120Q526 50 560 20', { stroke: '#e2e8ee', sw: 10, opacity: 0.45 }));
  // Baby wrinkles on his bottom and side, a few freckles of dust.
  s.push(path('M506 210q14 4 14 18M512 244q12 4 12 16M560 280q10 8 26 6M610 292q12 6 26 2', { stroke: INK, sw: 2, opacity: 0.45 }));
  for (const [fx, fy] of [[600, 160], [640, 210], [690, 140], [560, 200], [720, 230]] as Pt[]) s.push(circle(fx, fy, 2.2, { fill: GREY_SHADE, opacity: 0.5 }));
  // The ceiling gives: cracks and falling plaster where his back presses.
  if (!outdoor) {
    s.push(path('M560 0l8 10l-4 8l6 6M640 0l-4 9l7 6M700 0l6 12l-3 6M600 0l-2 7', { stroke: INK, sw: 1.6, opacity: 0.8 }));
    for (const [px, py, r] of [[574, 30, 3], [628, 48, 2.4], [708, 36, 3.2], [662, 70, 2]] as Array<[number, number, number]>) {
      s.push(path(puff(px, py, r, r, 4, px), { fill: '#f6f0e0', stroke: INK, sw: 0.8 }));
    }
  }
  // The near hind leg.
  s.push(giantLeg(528, 276, 72, 436, GREY, GREY_SHADE));
  // The near front leg, under his chest.
  s.push(giantLeg(690, 296, 74, 434, GREY, GREY_SHADE));

  // The head, bowed under the ceiling.
  const head = blob([[686, 176], [722, 128], [790, 108], [850, 128], [882, 186], [884, 256], [858, 316], [800, 340], [740, 330], [700, 296], [680, 236]]);
  s.push(inked(head, 'url(#gpHead)', 3.4));
  s.push(path('M720 150Q770 118 830 126', { stroke: '#e6ecf0', sw: 7, opacity: 0.55 }));
  // The tuft of dark hair on top.
  s.push(path('M796 110q-8 -16 0 -28M804 108q2 -18 14 -22M812 110q10 -12 22 -8M788 112q-14 -8 -14 -22', { stroke: INK, sw: 3.4 }));
  // The huge floppy ear: grey outside, pink inside.
  const ear = blob([[730, 150], [690, 132], [636, 156], [612, 220], [616, 296], [652, 346], [708, 356], [740, 318], [748, 240]]);
  s.push(inked(ear, GREY, 3.2));
  s.push(path(blob([[724, 172], [700, 150], [660, 164], [636, 208], [630, 262], [646, 314], [684, 342], [716, 326], [730, 290], [736, 236]]), { fill: 'url(#gpEar)', stroke: INK, sw: 1.4 }));
  s.push(path('M700 190q-30 30 -40 80M712 230q-20 30 -24 70M690 170q-24 10 -36 40', { stroke: EAR_SHADE, sw: 3, opacity: 0.6 }));
  s.push(path('M644 210q8 -34 40 -46', { stroke: '#ffe0e8', sw: 5, opacity: 0.7 }));
  s.push(path('M700 352q-30 -6 -48 -26', { stroke: GREY_SHADE, sw: 5, opacity: 0.6 }));

  // The face: happy — or a bit scared (that mouse!).
  s.push(ellipse(830, 210, 17, 22, { fill: '#1a1220', stroke: INK, sw: 2 }));
  s.push(circle(836, 200, 6.4, { fill: '#ffffff' }) + circle(824, 220, 3, { fill: '#ffffff' }));
  s.push(path(scared ? 'M810 170q18 -14 38 -4' : 'M812 180q18 -8 34 0', { stroke: INK, sw: 3.2 }));
  s.push(ellipse(852, 250, 14, 8, { fill: '#f08a9a', opacity: 0.45 }));
  if (scared) s.push(path('M804 176q-4 6 0 9q4 -3 0 -9z', { fill: '#8ad8f0', stroke: INK, sw: 1 }) + path('M796 196q-4 6 0 9q4 -3 0 -9z', { fill: '#8ad8f0', stroke: INK, sw: 1 }));
  if (withTwigg) {
    // He has just put Mrs Twigg on his head: the trunk up in a big curl.
    s.push(ellipse(842, 304, 9, 11, { fill: '#5a2030', stroke: INK, sw: 2 }));
    const curl: Array<[number, number, number]> = [[866, 290, 40], [900, 286, 36], [930, 256, 32], [940, 214, 28], [930, 176, 25], [906, 160, 22], [890, 174, 20], [896, 194, 18]];
    s.push(inked(tube(curl), GREY, 3.2) + path('M934 250Q948 214 936 182', { stroke: GREY_LIGHT, sw: 6, opacity: 0.6 }) + tubeRings(curl));
    s.push(ellipse(899, 198, 7, 5, { fill: '#3a3040', stroke: INK, sw: 1.2 }));
  } else {
    // A smile (or an O of fright); the trunk hangs down, then curls up and
    // out of the window.
    if (scared) s.push(ellipse(836, 306, 8, 10, { fill: '#5a2030', stroke: INK, sw: 2 }));
    else s.push(path('M820 300q14 16 36 6', { stroke: INK, sw: 3 }) + path('M826 304q8 10 22 7q-6 6 -16 2z', { fill: '#e8607a', stroke: INK, sw: 1.4 }));
    const trunk: Array<[number, number, number]> = [[862, 282, 42], [886, 318, 38], [912, 356, 34], [940, 344, 32], [946, 304, 30], [930, 268, 30], [916, 250, 30]];
    s.push(inked(tube(trunk), GREY, 3.2) + path('M922 352Q950 330 940 290', { stroke: GREY_LIGHT, sw: 6, opacity: 0.55 }) + tubeRings(trunk));
    // A drop of fish-tank water, still on his trunk.
    s.push(path('M900 368q-4 6 0 9q4 -3 0 -9z', { fill: '#8ad8f0', stroke: INK, sw: 1 }));
  }
  if (withTwigg && opts.rider !== false) s.push(twiggRiding(TWIGG_SEAT.x, TWIGG_SEAT.y));
  return local(CL.giant.x, CL.giant.y, s.join(''));
}

/** Wanda, sitting calmly on her chair in the middle of it all — holding the
 *  mouse, once she has it (front view). Her chair stands a little in front of
 *  her desk's old place (chair feet at `WANDA_SIT.y`). `who`: Wanda alone,
 *  Wanda with the mouse, or (chapter 2, she is up and about) the empty chair. */
export const WANDA_BOX = { x: CL.wandaDesk - 40, y: CL.front.y - 104, w: 80, h: 120 };
/** Seated Wanda from the cast (`wanda-sit`, front view: 64×114, her seat 30 px
 *  above the frame bottom, which is about her whole leg: a high bench). On a
 *  classroom chair she sits lower: her feet stand `drop` frame px in front of
 *  the chair's feet, on a seat that much lower. And the seated frame is
 *  nearly as tall as her standing one, so she is drawn a little smaller than
 *  her room scale (0.8, not 0.92): sitting, her head is below standing Kit's. */
const WANDA_SIT = { cx: 32, h: 114, seat: 30, s: 0.8, drop: 10, y: CL.front.y + 4 };
export function wandaInRoom(who: 'wanda' | 'mouse' | 'none'): string {
  const s: string[] = [];
  const k = WANDA_SIT.s;
  const c = (CL.front.s + 0.1) * (k / 0.92);
  const dy = WANDA_SIT.drop * k;
  // Her chair (front view): the back behind her, the seat at her seat height,
  // short metal legs down to the floor.
  const legs = `M${n1(-20 * c)} ${n1(-24 * c + dy)}L${n1(-22 * c)} 0M${n1(20 * c)} ${n1(-24 * c + dy)}L${n1(22 * c)} 0`;
  s.push(path(legs, { stroke: INK, sw: 4.6 * c }) + path(legs, { stroke: METAL, sw: 2.4 * c }));
  const chair: string[] = [];
  chair.push(inked('M-20 -62H20V-44H-20Z', '#c8863e', 1.8) + path('M-16 -44V-34M16 -44V-34', { stroke: INK, sw: 3.4 }) + path('M-16 -44V-34M16 -44V-34', { stroke: METAL, sw: 1.6 }));
  chair.push(inked('M-24 -40H24V-26H-24Z', '#c8863e', 1.8));
  chair.push(inked('M-24 -30H24L22 -22H-22Z', '#b8763a', 1.6));
  s.push(group(chair, `translate(0 ${n1(dy)}) scale(${n1(c)})`));
  if (who !== 'none') s.push(group(WANDA_SIT_ASSET.draw('front', 'idle', 0), `translate(${n1(-WANDA_SIT.cx * k)} ${n1(-WANDA_SIT.h * k + dy)}) scale(${k})`));
  if (who === 'mouse') {
    // The mouse (the cast's, 64×34 with its feet at (32, 32)) sitting in her
    // lap, between her hands.
    const m = 0.9;
    s.push(group(MOUSE_ACTOR.draw('front', 'idle', 0), `translate(${n1(-32 * m)} ${n1(-(WANDA_SIT.seat * k + 32 * m) + dy)}) scale(${m})`));
  }
  return local(WANDA_BOX.x, WANDA_BOX.y, group(s, `translate(${CL.wandaDesk} ${WANDA_SIT.y})`));
}

/** Far down the high street in the window: a giant elephant trotting to the
 *  canal, Mrs Twigg waving on his head. */
export const WINDOW_ELEPHANT = { x: CL.window.x + 6, y: CL.window.y + 100, w: CL.window.w - 12, h: 60 };
/** The view out of the window after the finale: a giant elephant trots down
 *  the high street towards the canal, Mrs Twigg waving on his head. Drawn
 *  into the lower panes (above the fish tank's lid), with the bar and the
 *  glass sheen drawn again on top. */
export function windowElephant(): string {
  const W = CL.window;
  const s: string[] = [];
  const e: string[] = [];
  // Local units, feet at the origin, facing right (down the street).
  e.push(ellipse(0, 1, 44, 5, { fill: '#2a2030', opacity: 0.3 }));
  e.push(path(puff(-58, -10, 14, 9, 5, 2), { fill: '#f4ecd8', stroke: INK, sw: 1.4, opacity: 0.9 }));
  e.push(path(puff(-76, -18, 9, 6, 4, 5), { fill: '#f4ecd8', stroke: INK, sw: 1.2, opacity: 0.75 }));
  e.push(inked('M-30 -16v16h11v-16zM14 -16v16h11v-16z', GREY_SHADE, 2));
  e.push(path('M-40 -38q-8 2 -10 12', { stroke: INK, sw: 4 }) + path('M-40 -38q-8 2 -10 12', { stroke: GREY, sw: 2 }));
  e.push(inked(blob([[-40, -22], [-38, -48], [-12, -62], [18, -60], [36, -46], [38, -24], [24, -12], [-28, -12]]), GREY, 2.4));
  e.push(path('M-30 -18Q0 -8 30 -18', { stroke: GREY_SHADE, sw: 6, opacity: 0.5 }));
  e.push(inked('M-20 -16v16h12v-16zM24 -16v16h12v-16z', GREY, 2));
  e.push(inked(blob([[24, -60], [44, -70], [62, -58], [64, -38], [52, -26], [32, -28]]), GREY, 2.4));
  e.push(inked(blob([[36, -56], [24, -54], [20, -40], [28, -28], [38, -34]]), EAR, 1.8));
  // His trunk up: a toot!
  e.push(path('M60 -40q14 -4 12 -22q0 -8 6 -10', { stroke: INK, sw: 9 }) + path('M60 -40q14 -4 12 -22q0 -8 6 -10', { stroke: GREY, sw: 5.4 }));
  e.push(path('M84 -80l8 -6M86 -70l10 -1M80 -88l2 -9', { stroke: INK, sw: 2 }));
  e.push(circle(52, -52, 2.6, { fill: INK }) + circle(53, -53, 0.9, { fill: '#ffffff' }));
  // Mrs Twigg on his head, waving.
  e.push(inked('M36 -66l2 -20h10l2 20z', '#5f8a4a', 1.6));
  e.push(path('M48 -82l10 -12', { stroke: INK, sw: 4.4 }) + path('M48 -82l10 -12', { stroke: '#5f8a4a', sw: 2.4 }));
  e.push(circle(43, -92, 5.4, { fill: '#f2d0b0', stroke: INK, sw: 1.4 }) + circle(43, -99, 3.8, { fill: '#b8b8c0', stroke: INK, sw: 1.2 }));
  e.push(path('M40 -92h6', { stroke: '#2e8a4a', sw: 1.4 }));
  const B = WINDOW_ELEPHANT;
  s.push(`<clipPath id="weClip"><rect x="${B.x}" y="${B.y}" width="${B.w}" height="${B.h}"/></clipPath>`);
  const people = [[836, '#d8322a'], [843, '#4aa0d8'], [851, '#f2b632']].map(([px, col]) =>
    rect(Number(px), 210, 3, 7, { fill: String(col) }) + circle(Number(px) + 1.5, 208.5, 1.8, { fill: '#f2c9a0' })
  );
  s.push(group(people.join('') + group(e, 'translate(890 217) scale(0.46)'), '', 'clip-path="url(#weClip)"'));
  const bar = `M${W.x + W.w / 2 - 3} ${B.y - 2}V${B.y + B.h + 2}H${W.x + W.w / 2 + 3}V${B.y - 2}Z`;
  s.push(group(inked(bar, '#fbf8f0', 1.4) +
    [[W.x + 12, W.y + 108], [W.x + 74, W.y + 108]].map(([gx, gy]) => path(`M${gx} ${gy + 40}l26 -34M${gx + 8} ${gy + 48}l18 -22`, { stroke: '#ffffff', sw: 3, opacity: 0.35 })).join(''),
    '', 'clip-path="url(#weClip)"'));
  return local(B.x, B.y, s.join(''));
}

/** The morning sun through the big window: beams down to the floor (a
 *  FRONT layer, so it falls on everybody). */
export function sunbeams(): string {
  const W = CL.window;
  return (
    defs(linear('clBeam', W.x, W.y, 520, 450, [[0, '#fff6c8', 0.9], [1, '#fff6c8', 0]])) +
    path(poly([[W.x + 6, W.y + 10], [W.x + W.w - 6, W.y + 10], [760, 450], [430, 450]]), { fill: 'url(#clBeam)' }) +
    path(poly([[W.x + 30, W.y + 10], [W.x + 60, W.y + 10], [560, 450], [490, 450]]), { fill: '#ffffff', opacity: 0.25 })
  );
}

/** Dust in the sunbeam (an ambient layer). */
export function dust(): string {
  const r = rng(91);
  const s: string[] = [];
  for (let k = 0; k < 26; k++) {
    const t = r();
    const x = 820 - t * 260 + (r() - 0.5) * 120;
    const y = 80 + t * 330;
    s.push(circle(x, y, 0.8 + r() * 1.2, { fill: '#fffbe8', opacity: 0.5 + r() * 0.5 }));
  }
  return s.join('');
}

/** A big curly chalk "plip" sparkle and the POP star when the drop lands. */
export function popStar(): string {
  return path('M40 4l8 22l22 -6l-14 18l18 14l-24 2l2 24l-14 -18l-14 18l2 -24l-24 -2l18 -14l-14 -18l22 6z', { fill: '#fff6a8', stroke: INK, sw: 2.4 }) + text(40, 50, 'POP!', { size: 15, fill: '#d8322a', stroke: '#ffffff', sw: 3 });
}

// ---- chapter 2: the class at the door (spec §2.3) -------------------------------------------

/** The `classdoor` anim layer's box: the class crowds the door corner and the
 *  floor in front of Mrs Twigg's desk. */
export const CLASSDOOR = { x: 0, y: 196, w: 242, h: 230 };
/** The crowd, back to front: [x, feet y, scale, look, arms]. The back rows
 *  stand in the door corner (the door is hidden from its handle down), the
 *  front row in front of the teacher's desk, below its top. */
const CROWD: Array<[number, number, number, number, 'up' | 'cheeks' | 'point']> = [
  [28, 322, 0.98, 5, 'up'],
  [66, 320, 0.98, 10, 'up'],
  [102, 324, 0.98, 1, 'up'],
  [40, 364, 1.06, 11, 'up'],
  [86, 362, 1.06, 2, 'up'],
  [124, 414, 1.14, 3, 'up'],
  [168, 412, 1.14, 7, 'up'],
  [208, 416, 1.14, 4, 'up'],
];
/** Who jumps on which frame (indexes into CROWD). */
const JUMPERS = [1, 4];
/** One frame of the crowd: on frame `f` one of the two jumpers is in the air. */
function classDoor(f: number): string {
  const s: string[] = [];
  CROWD.forEach(([x, y, k, li, arms], i) => {
    const up = JUMPERS[f] === i ? 9 : 0;
    s.push(ellipse(x, y + 1, 15 * k, 3.4 * k, { fill: '#3a2414', opacity: up ? 0.16 : 0.26 }));
    s.push(group(standingKid(LOOKS[li], 300 + i, arms), `translate(${x} ${y - up}) scale(${k})`));
  });
  return local(CLASSDOOR.x, CLASSDOOR.y, s.join(''));
}
/** The two frames of `classdoor` (2 frames at 4 fps). */
export const CLASSDOOR_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `classroom-classdoor-${f}`, width: CLASSDOOR.w, height: CLASSDOOR.h, svg: classDoor(f) }));

/** Mrs Twigg's pointer on the floor, poking out from under the right end of
 *  her desk: a thin wooden stick with a red rubber tip (two thirds of it are
 *  under the desk, out of sight). */
export const POINTER_BOX = { x: 318, y: 366, w: 76, h: 24 };
export function pointerUnderDesk(): string {
  const { x1, feet } = CL.tdesk;
  const s: string[] = [];
  const a: Pt = [x1 - 1, feet - 2];
  const b: Pt = [x1 + 46, feet + 4];
  s.push(path(`M${a[0] + 2} ${a[1] + 3}L${b[0] + 2} ${b[1] + 3}`, { stroke: '#3a2414', sw: 3, opacity: 0.25 }));
  s.push(path(`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`, { stroke: INK, sw: 4.6 }));
  s.push(path(`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`, { stroke: '#c08a50', sw: 2.6 }));
  s.push(path(`M${a[0] + 4} ${a[1] - 0.2}L${b[0] - 6} ${b[1] - 1}`, { stroke: '#e8b878', sw: 0.9, opacity: 0.9 }));
  s.push(group(inked('M0 -2.6h7q3 0 3 2.6q0 2.6 -3 2.6h-7z', '#d8322a', 1.2), `translate(${b[0]} ${b[1]}) rotate(7.3)`));
  return local(POINTER_BOX.x, POINTER_BOX.y, s.join(''));
}

/** The pointer's inventory icon (64×48): diagonal, the red tip up. */
export function pointerIcon(): string {
  const d = 'M8 40L54 10';
  return (
    ellipse(32, 42, 24, 3.2, { fill: '#000000', opacity: 0.28 }) +
    path(d, { stroke: INK, sw: 6.4 }) +
    path(d, { stroke: '#c08a50', sw: 4 }) +
    path('M12 36L48 12', { stroke: '#e8b878', sw: 1.2, opacity: 0.9 }) +
    group(inked('M0 -3.6h8q4 0 4 3.6q0 3.6 -4 3.6h-8z', '#d8322a', 1.4), 'translate(52 11.3) rotate(-33)')
  );
}

/** The clock at nine o'clock, drawn over the backdrop's (layer `clock9`). */
export const CLOCK9_BOX = { x: CL.clock.x - 23, y: CL.clock.y - 23, w: 46, h: 46 };
export function clock9(): string {
  return local(CLOCK9_BOX.x, CLOCK9_BOX.y, clockDial(9, 0, false));
}

/** Far away over the roofs, in the window's upper pane: Peanut's head with
 *  his big, floppy elephant ears out to the sides (they flap: 2 frames), his
 *  trunk curled up with a little water spout, and Mrs Twigg's red umbrella
 *  on top; the window's sash bar hides the rest of him. */
export const WINDOW_EARS = { x: 822, y: 114, w: 62, h: 38 };
function windowEars(f: number): string {
  const bar = CL.window.y + 90;
  const cx = 853;
  const s: string[] = [];
  for (const side of [-1, 1]) {
    // Wide and flat, grey inside (a mouse's would be round and pink).
    const ear =
      inked('M0 -4q7 -6 16 -4q5 2 5 8q0 6 -4 9q-8 3 -17 -3z', GREY, 1.1) +
      path('M3 -2q6 -3 11 -2q3 1 3 5q0 4 -3 6q-5 1 -10 -2z', { fill: GREY_SHADE, opacity: 0.6 });
    s.push(group(ear, `translate(${cx + side * 8} ${bar - 11}) scale(${side} 1) rotate(${f ? -12 : 4})`));
  }
  s.push(inked(`M${cx - 11} ${bar}q0 -18 11 -18q11 0 11 18z`, GREY, 1.2));
  s.push(path(`M${cx - 6} ${bar - 14}q6 -4 12 0`, { stroke: GREY_LIGHT, sw: 1.2, opacity: 0.9 }));
  s.push(circle(cx - 5, bar - 11, 1.3, { fill: INK }) + circle(cx + 5, bar - 11, 1.3, { fill: INK }));
  // The trunk, curled up at its tip, and a little spout of canal water.
  const trunk = `M${cx} ${bar - 6}q-2 -3 -7 -4q-6 -1 -6 -7q0 -4 4 -4`;
  s.push(path(trunk, { stroke: INK, sw: 4.6 }) + path(trunk, { stroke: GREY, sw: 2.6 }));
  const drops: Array<[number, number]> = f ? [[-8, -22], [-12, -25], [-5, -26]] : [[-9, -21], [-11, -27], [-6, -24]];
  for (const [dx, dy] of drops) s.push(circle(cx + dx, bar + dy, 1.2, { fill: '#7ec8f0', stroke: INK, sw: 0.5 }));
  // The umbrella: a red dot on a stick.
  s.push(path(`M${cx + 4} ${bar - 18}v-7`, { stroke: INK, sw: 1.1 }));
  s.push(inked(`M${cx - 3} ${bar - 24}q7 -10 14 0z`, '#d8322a', 1.1));
  return local(WINDOW_EARS.x, WINDOW_EARS.y, s.join(''));
}
/** The two frames of `windowears` (2 fps). */
export const WINDOW_EARS_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `classroom-windowears-${f}`, width: WINDOW_EARS.w, height: WINDOW_EARS.h, svg: windowEars(f) }));
