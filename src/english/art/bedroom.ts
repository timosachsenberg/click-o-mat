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
  puff,
  radial,
  rect,
  rng,
  text,
  vignette,
  wobble,
  type Pt,
} from '../../game/art/toon';

/**
 * Kit's bedroom: a cosy attic seen from the middle of the room. The back
 * wall is the gable — teal, with painted yellow stars and a big round window
 * — and the roof slopes down on both sides. Left to right: the bed under the
 * low slope (and the dark gap under it), the mouse hole in the skirting
 * board, the elephant poster, the desk under the window with the chair in
 * front, the round elephant carpet, Grandpa's photo, the tall shelf with
 * the six (!) elephants, the pale-yellow cupboard, and on the right side
 * wall, seen at an angle, the attic door to the stairs.
 *
 * One-point perspective from the vanishing point VP: the floor boards and
 * the roof's planks run towards it, the right side wall recedes to it. All
 * functions draw in room coordinates (960×450); small layers translate
 * themselves to their own box.
 */

export const VP: Pt = [480, 230];
/** Where the back wall meets the right side wall. */
export const CORNER = 852;

export const BR = {
  w: 960,
  h: 450,
  /** Where the back wall meets the floor. */
  base: 338,
  win: { cx: 480, cy: 132, r: 80, glass: 64 },
  bed: { x0: 0, x1: 242 },
  hole: { x: 276, y: 338 },
  poster: { x: 300, y: 140, w: 82, h: 108 },
  /** The desk top, seen a little from above, and its front edge; the front
   *  legs stand on the floor at `feet`. */
  desk: { x0: 362, x1: 602, top: 296, front: 308, feet: 352 },
  carpet: { cx: 480, cy: 400, rx: 152, ry: 38 },
  photo: { x: 590, y: 150, w: 52, h: 58 },
  shelf: { x0: 640, x1: 790, top: 116, boards: [156, 228, 300] },
  /** As tall as the door next to it. */
  cupboard: { x0: 798, x1: 848, top: 206 },
  /** The attic door, in the right side wall: its two jambs, and where the
   *  open leaf ends when it lies flat against the wall. */
  door: { back: 858, front: 898, leafEnd: 950 },
  /** Peanut's spot on the lowest board (feet). */
  peanut: { x: 771, y: 300 },
};

/** How far the desk top came down from its first drawing (Kit is a kid: the
 *  desk reaches her waist). The things on it, the lamp and the clock move with it. */
export const DESK_DY = 12;

// ---- small helpers --------------------------------------------------------------------

const n1 = (v: number) => Math.round(v * 10) / 10;

/** A point scaled away from the vanishing point (f > 1: nearer the viewer). */
const fromVp = (p: Pt, f: number): Pt => [n1(VP[0] + (p[0] - VP[0]) * f), n1(VP[1] + (p[1] - VP[1]) * f)];

/** A point on the right side wall, at screen x, at the height `yb` it
 *  would have at the back corner. */
export function sidePt(x: number, yb: number): Pt {
  const f = (x - VP[0]) / (CORNER - VP[0]);
  return [x, n1(VP[1] + (yb - VP[1]) * f)];
}

/** Floor y of a line running towards the viewer from the back wall at x0. */
const floorX = (x0: number, y: number) => VP[0] + ((x0 - VP[0]) * (y - VP[1])) / (BR.base - VP[1]);

const circlePath = (cx: number, cy: number, r: number) =>
  `M${n1(cx - r)} ${n1(cy)}a${r} ${r} 0 1 0 ${n1(2 * r)} 0a${r} ${r} 0 1 0 ${n1(-2 * r)} 0Z`;

/** A five-pointed star. */
function starPath(cx: number, cy: number, r: number, rot = 0, sx = 1): string {
  const pts: Pt[] = [];
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5 - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push([cx + Math.cos(a) * rr * sx, cy + Math.sin(a) * rr]);
  }
  return poly(pts);
}

/** Lettering squeezed into an exact width (the poster, the box). */
function fitText(x: number, y: number, str: string, size: number, fill: string, width: number, weight = 900): string {
  const esc = str.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<text x="${x}" y="${y}" font-family="'Arial Black', 'Trebuchet MS', Verdana, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="middle" textLength="${width}" lengthAdjust="spacingAndGlyphs">${esc}</text>`;
}

/** Wrap room-coordinate markup for a layer whose box starts at (x, y). */
const box = (x: number, y: number, body: string) => group(body, `translate(${-x} ${-y})`);

// ---- palette ----------------------------------------------------------------------------

const WALL = '#3f8f8a';
const STAR = '#f2d04a';
const FLOOR = '#c98b4a';
const PLANK_LINE = '#8a5226';
const TRIM = '#efe2c2';
const TRIM_SHADE = '#c9b68e';
const PINE = '#dcae74';
const RAFTER = '#8e5a32';
const RAFTER_LIGHT = '#c08550';
const BED_WOOD = '#a8643a';
const BED_WOOD_LIGHT = '#c98450';
const DESK_WOOD = '#b0703c';
const DESK_TOP = '#cf9058';
const SHELF = '#efe3c6';
const SHELF_SHADE = '#c2aa80';
const CUPBOARD = '#f4e3a1';
const CUPBOARD_SHADE = '#d6be72';
const DOOR_WOOD = '#b9773f';
const DOOR_SHADE = '#94592b';
const QUILT = ['#d8433a', '#f2c230', '#3a74c8', '#e86a4a', '#f7d86a', '#5a94de'];
const PEANUT = '#9aa3ad';
const PEANUT_SHADE = '#6f7882';
const PEANUT_EAR = '#f4a6b8';
const HAND = "'Comic Sans MS', 'Trebuchet MS', sans-serif";

// ---- the room shell -----------------------------------------------------------------------

/** The gable's two sloping edges (they leave the screen at the top). */
const L1: Pt = [412, -12];
const L2: Pt = [-12, 229];
const R1: Pt = [552, -12];
const R2: Pt = [CORNER, 78];
const sideTop = (x: number) => sidePt(x, 78)[1];
const sideFloor = (x: number) => sidePt(x, BR.base)[1];

const WALL_POLY: Pt[] = [L2, L1, R1, R2, [CORNER, BR.base], [-12, BR.base]];
const SIDE_POLY: Pt[] = [R2, [980, sideTop(980)], [980, sideFloor(980)], [CORNER, BR.base]];
const FLOOR_POLY: Pt[] = [[-12, BR.base], [CORNER, BR.base], [980, sideFloor(980)], [980, 470], [-12, 470]];
const CEIL_L: Pt[] = [[-20, -20], [L1[0], -20], L1, L2, [-20, L2[1]]];
const CEIL_R: Pt[] = [[R1[0], -20], [980, -20], [980, sideTop(980)], R2, R1];
const DOORWAY: Pt[] = [sidePt(BR.door.back, 214), sidePt(BR.door.front, 214), sidePt(BR.door.front, BR.base), sidePt(BR.door.back, BR.base)];

/** The two roof slopes: pine planks running towards the viewer, and rafters. */
function ceiling(): string {
  const s: string[] = [];
  for (const [area, a, b, id, rafters] of [
    [CEIL_L, L2, L1, 'brCeilLClip', [1.15, 1.42, 1.86]],
    [CEIL_R, R1, R2, 'brCeilRClip', [1.13, 1.34]],
  ] as Array<[Pt[], Pt, Pt, string, number[]]>) {
    s.push(defs(`<clipPath id="${id}"><path d="${poly(area)}"/></clipPath>`));
    s.push(path(poly(area), { fill: 'url(#brCeil)' }));
    const inner: string[] = [];
    // Plank seams: lines from the vanishing point through the gable edge.
    for (let k = 1; k < 16; k++) {
      const t = k / 16;
      const p: Pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      inner.push(line(p, fromVp(p, 3), '#a8743f', 1.3, 0.75));
      inner.push(line([p[0] + 3, p[1] + 1], fromVp([p[0] + 3, p[1] + 1], 3), '#f0c890', 1, 0.35));
    }
    // Rafters: the gable edge, repeated nearer the viewer.
    for (const f of rafters) {
      const f2 = f * 1.07;
      inner.push(inked(poly([fromVp(a, f), fromVp(b, f), fromVp(b, f2), fromVp(a, f2)]), RAFTER, 2.2));
      inner.push(line(fromVp(a, f * 1.012), fromVp(b, f * 1.012), RAFTER_LIGHT, 2, 0.8));
    }
    // Darker towards the eaves, away from the window's light.
    inner.push(path(poly(area), { fill: 'url(#brCeilShade)' }));
    s.push(group(inner, undefined, `clip-path="url(#${id})"`));
  }
  // The gable's edges, inked.
  s.push(path(`M${L2[0]} ${L2[1]}L${L1[0]} ${L1[1]}M${R1[0]} ${R1[1]}L${R2[0]} ${R2[1]}L980 ${sideTop(980)}`, { stroke: INK, sw: 2.6 }));
  return s.join('');
}

/** Is (x, y) on the back wall, clear of its edges and the window? */
function onWall(x: number, y: number, margin: number): boolean {
  const edgeL = L2[1] + ((x - L2[0]) * (L1[1] - L2[1])) / (L1[0] - L2[0]);
  const edgeR = R1[1] + ((x - R1[0]) * (R2[1] - R1[1])) / (R2[0] - R1[0]);
  if (y < edgeL + margin || y < edgeR + margin) return false;
  if (y > BR.base - 14 - margin || x > CORNER - margin) return false;
  return Math.hypot(x - BR.win.cx, y - BR.win.cy) > BR.win.r + margin + 6;
}

/** The back wall: teal, painted stars, the window's light. */
function backWall(): string {
  const s: string[] = [];
  s.push(path(poly(WALL_POLY), { fill: 'url(#brWall)' }));
  s.push(glow('brWinGlow', BR.win.cx, BR.win.cy + 20, 250, '#c8f4e4', 0.34, 200));
  // Painted stars, big and small, a little crooked — Kit painted them herself.
  const r = rng(31);
  for (let k = 0; k < 120; k++) {
    const x = r() * CORNER;
    const y = 10 + r() * 320;
    const big = r() < 0.55;
    const size = big ? 4.5 + r() * 4 : 1.6 + r() * 1.4;
    if (!onWall(x, y, size + 2)) continue;
    if (big) {
      s.push(path(starPath(x, y, size, r() * 0.8), { fill: STAR, stroke: '#c9932a', sw: 0.9 }));
      s.push(path(starPath(x - size * 0.15, y - size * 0.18, size * 0.38, 0.3), { fill: '#fff2a8', opacity: 0.8 }));
    } else {
      s.push(circle(x, y, size * 0.6, { fill: '#f7e08a', opacity: 0.75 }));
    }
  }
  return s.join('');
}

/** The right side wall, in perspective, with the doorway to the stairs. */
function sideWall(): string {
  const s: string[] = [];
  s.push(path(poly(SIDE_POLY), { fill: 'url(#brSide)' }));
  const r = rng(77);
  for (let k = 0; k < 14; k++) {
    const x = 906 + r() * 50;
    const yb = 110 + r() * 200;
    const [px, py] = sidePt(x, yb);
    if (py < sideTop(px) + 10 || x < 902) continue;
    s.push(path(starPath(px, py, 4 + r() * 3, r(), 0.7), { fill: '#e2c044', stroke: '#b0802a', sw: 0.8, opacity: 0.9 }));
  }
  // The corner, inked.
  s.push(line([CORNER, R2[1]], [CORNER, BR.base], INK, 2.4));
  // The door frame (architrave), then the stairwell seen through the doorway.
  const frame = [sidePt(BR.door.back - 6, 205), sidePt(BR.door.front + 6, 205), sidePt(BR.door.front + 6, BR.base), sidePt(BR.door.back - 6, BR.base)];
  s.push(inked(poly(frame), TRIM, 2.2));
  s.push(path(poly([sidePt(BR.door.front, 210), sidePt(BR.door.front + 6, 205), sidePt(BR.door.front + 6, BR.base), sidePt(BR.door.front, BR.base)]), { fill: TRIM_SHADE }));
  s.push(inked(poly(DOORWAY), 'url(#brStair)', 2.2));
  const st: string[] = [];
  // Warm light from the kitchen below, a banister post and the rail going down.
  st.push(ellipse(880, 352, 30, 26, { fill: '#ffb85a', opacity: 0.35 }));
  for (const [yb, o] of [[330, 0.55], [318, 0.4], [307, 0.28]] as Array<[number, number]>) {
    st.push(path(`M${sidePt(860, yb)[0]} ${sidePt(860, yb)[1]}L${sidePt(886, yb + 4)[0]} ${sidePt(886, yb + 4)[1]}`, { stroke: '#e8a050', sw: 2, opacity: o }));
  }
  st.push(inked(`M884 ${sidePt(884, 262)[1]}h5v${n1(sidePt(884, BR.base)[1] - sidePt(884, 262)[1])}h-5z`, '#7a4424', 1.4));
  st.push(circle(886.5, sidePt(886, 258)[1], 4, { fill: '#9a5a30', stroke: INK, sw: 1.2 }));
  st.push(path(`M886 ${sidePt(886, 264)[1]}L860 ${sidePt(860, 300)[1]}`, { stroke: '#7a4424', sw: 3.4 }));
  st.push(path(`M886 ${sidePt(886, 264)[1]}L860 ${sidePt(860, 300)[1]}`, { stroke: '#c07a44', sw: 1.2 }));
  s.push(group(st, undefined, `clip-path="url(#brDoorwayClip)"`));
  s.push(defs(`<clipPath id="brDoorwayClip"><path d="${poly(DOORWAY)}"/></clipPath>`));
  // The skirting board on the side wall, either side of the doorway.
  for (const [x0, x1] of [[CORNER, BR.door.back - 6], [BR.door.front + 6, 980]]) {
    s.push(inked(poly([sidePt(x0, 326), sidePt(x1, 326), sidePt(x1, BR.base), sidePt(x0, BR.base)]), TRIM, 1.8));
  }
  // The coat hook behind the door: where the school bag hangs.
  const [hx, hy] = sidePt(925, 262);
  s.push(inked(`M${hx - 3} ${hy - 6}h6v10h-6z`, '#c89a3a', 1.2));
  s.push(path(`M${hx} ${hy + 2}v7q0 5 5 4q3 -1 3 -4`, { stroke: INK, sw: 3.2 }));
  s.push(path(`M${hx} ${hy + 2}v7q0 5 5 4q3 -1 3 -4`, { stroke: '#e0b04a', sw: 1.6 }));
  return s.join('');
}

/** The round window: frame, cross bars, the sill with a little cactus. */
function windowArt(): string {
  const { cx, cy, r, glass } = BR.win;
  const s: string[] = [];
  s.push(defs(`<clipPath id="brGlass"><circle cx="${cx}" cy="${cy}" r="${glass + 1}"/></clipPath>`));
  // The deep reveal of the thick wall, lit from outside.
  s.push(path(circlePath(cx, cy, glass + 7) + circlePath(cx, cy, glass), { fill: '#2c6a66', extra: 'fill-rule="evenodd"' }));
  s.push(path(`M${cx - glass - 6} ${cy + 8}A${glass + 6} ${glass + 6} 0 0 0 ${cx + glass + 6} ${cy + 8}L${cx + glass} ${cy + 6}A${glass} ${glass} 0 0 1 ${cx - glass} ${cy + 6}Z`, { fill: '#7ac0b4', opacity: 0.55 }));
  // Glass glare and the cross bars.
  s.push(
    group(
      [
        path(`M${cx - 50} ${cy + 10}L${cx - 10} ${cy - 54}L${cx + 4} ${cy - 54}L${cx - 38} ${cy + 18}Z`, { fill: '#ffffff', opacity: 0.22 }),
        path(`M${cx + 18} ${cy + 50}L${cx + 52} ${cy - 2}L${cx + 58} ${cy + 6}L${cx + 26} ${cy + 54}Z`, { fill: '#ffffff', opacity: 0.16 }),
        inked(`M${cx - 4} ${cy - glass - 4}h8v${2 * glass + 8}h-8z`, TRIM, 1.8),
        inked(`M${cx - glass - 4} ${cy - 4}h${2 * glass + 8}v8h${-2 * glass - 8}z`, TRIM, 1.8),
        path(`M${cx + 2} ${cy - glass}v${2 * glass}M${cx - glass} ${cy + 2}h${2 * glass}`, { stroke: TRIM_SHADE, sw: 1.6 }),
      ],
      undefined,
      'clip-path="url(#brGlass)"'
    )
  );
  s.push(circle(cx, cy, 5, { fill: '#e8c050', stroke: INK, sw: 1.4 }));
  // The frame.
  s.push(path(circlePath(cx, cy, r) + circlePath(cx, cy, glass + 6), { fill: TRIM, stroke: INK, sw: 2.6, extra: 'fill-rule="evenodd"' }));
  s.push(path(`M${cx - r + 6} ${cy - 18}A${r - 6} ${r - 6} 0 0 1 ${cx + 18} ${cy - r + 6}`, { stroke: '#fffaf0', sw: 2.4, opacity: 0.8 }));
  s.push(path(`M${cx + r - 5} ${cy + 14}A${r - 5} ${r - 5} 0 0 1 ${cx - 14} ${cy + r - 5}`, { stroke: TRIM_SHADE, sw: 3 }));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    s.push(line([cx + Math.cos(a) * (glass + 7), cy + Math.sin(a) * (glass + 7)], [cx + Math.cos(a) * (r - 1), cy + Math.sin(a) * (r - 1)], TRIM_SHADE, 1.2, 0.8));
  }
  // The sill, and a cactus in a pot on it.
  s.push(inked(`M${cx - 62} ${cy + 72}h124l4 9h-132z`, TRIM, 2));
  s.push(rect(cx - 60, cy + 80, 120, 2.5, { fill: TRIM_SHADE }));
  const px = cx + 44;
  const py = cy + 72;
  s.push(inked(blob([[px - 3, py - 18], [px + 2, py - 26], [px + 7, py - 18], [px + 7, py - 6], [px - 3, py - 6]]), '#5aa84a', 1.4));
  s.push(inked(`M${px + 6} ${py - 14}q6 -2 6 -8q3 1 2 9q-2 3 -8 4z`, '#5aa84a', 1.2));
  s.push(path(`M${px + 1} ${py - 22}v12M${px - 1} ${py - 16}l-2 -1M${px + 4} ${py - 13}l2 -1`, { stroke: '#2f7a2f', sw: 1 }));
  s.push(circle(px + 2, py - 26, 2.2, { fill: '#f27aa8', stroke: INK, sw: 0.8 }));
  s.push(inked(`M${px - 8} ${py - 8}h18l-2 8h-14z`, '#d8743a', 1.6));
  s.push(rect(px - 8, py - 9, 18, 3, { fill: '#e8945a', stroke: INK, sw: 1 }));
  return s.join('');
}

/** Skirting board and the mouse hole (with a doormat the size of a stamp). */
function skirting(): string {
  const s: string[] = [];
  s.push(inked(`M-12 326H${CORNER}V${BR.base}H-12Z`, TRIM, 2));
  s.push(line([-12, 329], [CORNER, 329], '#fffaf0', 1.4, 0.8));
  s.push(line([-12, 335], [CORNER, 335], TRIM_SHADE, 1.2));
  const { x, y } = BR.hole;
  s.push(inked(`M${x - 14} ${y}V${y - 15}Q${x - 14} ${y - 28} ${x} ${y - 28}Q${x + 14} ${y - 28} ${x + 14} ${y - 15}V${y}Z`, '#120a10', 2.2));
  s.push(path(`M${x - 10} ${y}V${y - 14}Q${x - 10} ${y - 24} ${x} ${y - 24}`, { stroke: '#3a2a30', sw: 1.4 }));
  s.push(path(`M${x - 17} ${y}V${y - 15}Q${x - 17} ${y - 31} ${x} ${y - 31}Q${x + 17} ${y - 31} ${x + 17} ${y - 15}V${y}`, { stroke: '#a89470', sw: 1.2, opacity: 0.8 }));
  s.push(inked(`M${x - 9} ${y + 1}h18l1 3h-20z`, '#c84a3a', 1));
  return s.join('');
}

/** Honey wood floor boards, running towards the vanishing point. */
function floor(): string {
  const s: string[] = [];
  s.push(path(poly(FLOOR_POLY), { fill: 'url(#brFloor)' }));
  const inner: string[] = [];
  const r = rng(13);
  const seams: number[] = [];
  for (let x0 = -760; x0 <= CORNER + 40; x0 += 26) seams.push(x0);
  for (let i = 0; i < seams.length; i++) {
    const x0 = seams[i];
    inner.push(line([x0, BR.base], [floorX(x0, 470), 470], PLANK_LINE, 1.3, 0.55));
    inner.push(line([x0 + 2, BR.base], [floorX(x0 + 2, 470), 470], '#f0bc7c', 0.9, 0.4));
    // Board ends, two per plank, and a knot now and then.
    if (i < seams.length - 1) {
      const x1 = seams[i + 1];
      for (let k = 0; k < 2; k++) {
        const y = BR.base + 6 + r() * 112;
        inner.push(line([floorX(x0, y), y], [floorX(x1, y), y], PLANK_LINE, 1.1, 0.5));
      }
      if (r() < 0.22) {
        const y = BR.base + 14 + r() * 100;
        const xm = (floorX(x0, y) + floorX(x1, y)) / 2;
        inner.push(ellipse(xm, y, 3 + (y - BR.base) * 0.02, 1.4, { stroke: '#9a6030', sw: 1, opacity: 0.6 }));
      }
    }
  }
  // Shade where floor meets wall; light the window throws on the boards.
  inner.push(rect(-12, BR.base, 1000, 26, { fill: 'url(#brFloorShade)' }));
  s.push(group(inner, undefined, 'clip-path="url(#brFloorClip)"'));
  s.push(defs(`<clipPath id="brFloorClip"><path d="${poly(FLOOR_POLY)}"/></clipPath>`));
  return s.join('');
}

/** A little elephant silhouette, for the carpet's pattern. */
function tinyElephant(x: number, y: number, s: number, fill: string, flip = false): string {
  const d = 'M-6 2Q-7 -5 0 -5Q5 -5 6 -1Q9 -1 9 3Q9 6 8 7L7 5Q7 3 6 3L6 6H4V4H-3V6H-5V4Q-7 4 -6 2Z';
  return path(d, { fill, extra: `transform="translate(${n1(x)} ${n1(y)}) scale(${flip ? -s : s} ${s * 0.72})"` });
}

/** The round blue carpet with a ring of elephants. */
function carpet(): string {
  const { cx, cy, rx, ry } = BR.carpet;
  const s: string[] = [];
  s.push(ellipse(cx, cy + 4, rx + 4, ry + 3, { fill: '#5a3418', opacity: 0.35 }));
  s.push(ellipse(cx, cy, rx, ry, { fill: 'url(#brCarpet)', stroke: INK, sw: 2.6 }));
  s.push(ellipse(cx, cy, rx - 10, ry - 7, { stroke: '#a8c8f0', sw: 2.6 }));
  s.push(ellipse(cx, cy, rx - 15, ry - 10.5, { stroke: '#f2c230', sw: 1.4, extra: 'stroke-dasharray="5 4"' }));
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2 + 0.1;
    const x = cx + Math.cos(a) * (rx - 30);
    const y = cy + Math.sin(a) * (ry - 17);
    s.push(tinyElephant(x, y, 1.2 + (y - cy) * 0.012, '#8fb4e8', Math.cos(a) < 0));
  }
  s.push(ellipse(cx, cy, 44, 10, { fill: '#2f5aa0', stroke: '#a8c8f0', sw: 1.6 }));
  s.push(tinyElephant(cx, cy + 1, 2.4, '#f2c230'));
  // Fringe at both ends.
  for (const side of [-1, 1]) {
    for (let k = -3; k <= 3; k++) {
      const y = cy + k * 7;
      const x = cx + side * rx * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2));
      s.push(line([x, y], [x + side * 6, y + 1], '#e8e0c8', 1.4));
    }
  }
  return s.join('');
}

/** The bed under the slope: patchwork quilt, messy pillow, the dark gap. A
 *  low kid's bed: the quilt's front edge is about at Kit's waist. */
function bed(): string {
  const s: string[] = [];
  // Shadow, then the dark gap under the bed with a shoe and an old football.
  s.push(ellipse(122, 393, 132, 7, { fill: '#3a2010', opacity: 0.4 }));
  s.push(rect(10, 360, 224, 33, { fill: 'url(#brUnder)' }));
  s.push(path('M38 388q2 -10 14 -10l10 1q8 2 12 9z', { fill: '#7a2a24', stroke: '#2a1418', sw: 1.2 }));
  s.push(path('M40 388h34', { stroke: '#d8d0c0', sw: 2, opacity: 0.5 }));
  s.push(circle(198, 381, 10, { fill: '#5a5450', stroke: '#2a1418', sw: 1.2 }));
  s.push(path('M193 377l5 -2l4 3l-2 5h-5z', { fill: '#2a2224' }));
  s.push(path(puff(92, 388, 9, 4, 6, 3), { fill: '#6a5a58', opacity: 0.7 }));
  s.push(path(puff(232, 389, 6, 3, 5, 4), { fill: '#6a5a58', opacity: 0.6 }));
  // Headboard (left), with a heart cut-out.
  s.push(inked(wobble([[-8, 394], [-8, 294], [0, 278], [14, 280], [20, 292], [20, 394]], { seed: 3, wobble: 1 }), BED_WOOD, 2.6));
  s.push(path('M2 294v88', { stroke: BED_WOOD_LIGHT, sw: 3, opacity: 0.7 }));
  s.push(path('M6 304q-4 -6 1 -9q3 -1 4 2q1 -3 4 -2q5 3 1 9l-5 5z', { fill: '#6a3a1e', stroke: INK, sw: 1 }));
  // Side rail.
  s.push(inked('M14 352H236V364H14Z', BED_WOOD, 2.2));
  s.push(line([16, 355], [234, 355], BED_WOOD_LIGHT, 1.6, 0.8));
  // Mattress top (seen from above) and the quilt hanging over the front.
  const top: Pt[] = [[18, 316], [228, 316], [236, 334], [12, 334]];
  const drape = wobble([[12, 334], [236, 334], [238, 357], [180, 360], [120, 356], [60, 361], [10, 358]], { seed: 9, wobble: 1.4 });
  s.push(defs(`<clipPath id="brQuiltTop"><path d="${poly(top)}"/></clipPath><clipPath id="brQuiltDrape"><path d="${drape}"/></clipPath>`));
  const tp: string[] = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 10; col++) {
      const y0 = 316 + row * 9;
      const x0 = 8 + col * 24 - row * 3;
      tp.push(path(poly([[x0, y0], [x0 + 24, y0], [x0 + 21, y0 + 9], [x0 - 3, y0 + 9]]), { fill: QUILT[(col + row * 2) % 6] }));
    }
  }
  tp.push(path('M14 325H232', { stroke: '#fff4dc', sw: 1, opacity: 0.8, extra: 'stroke-dasharray="3 2"' }));
  s.push(path(poly(top), { fill: QUILT[2] }));
  s.push(group(tp, undefined, 'clip-path="url(#brQuiltTop)"'));
  s.push(path(poly(top), { stroke: INK, sw: 2.2 }));
  const dp: string[] = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 10; col++) {
      dp.push(rect(8 + col * 24 + row * 12, 334 + row * 13, 24, 13, { fill: QUILT[(col + row + 3) % 6] }));
    }
  }
  dp.push(path('M8 347H240', { stroke: '#fff4dc', sw: 1, opacity: 0.8, extra: 'stroke-dasharray="3 2"' }));
  for (let x = 32; x < 240; x += 24) dp.push(line([x, 334], [x + 2, 361], '#fff4dc', 0.8, 0.5));
  // Cel shading: folds, a shadow along the bottom.
  dp.push(path('M60 336q8 11 4 25M150 336q-6 12 0 25', { stroke: '#2a1a40', sw: 3, opacity: 0.25 }));
  dp.push(rect(8, 351, 236, 12, { fill: '#2a1a40', opacity: 0.22 }));
  s.push(group(dp, undefined, 'clip-path="url(#brQuiltDrape)"'));
  s.push(path(drape, { stroke: INK, sw: 2.4 }));
  // The quilt, kicked into a heap at the foot end.
  s.push(inked(puff(196, 320, 30, 11, 5, 21, 0.18), QUILT[0], 2.2));
  s.push(path('M176 317q12 -7 24 -2M188 327q10 -5 22 -2', { stroke: '#8a1a1a', sw: 1.6, opacity: 0.6 }));
  s.push(path('M184 313q8 -4 18 -2', { stroke: '#ff9a7a', sw: 2, opacity: 0.8 }));
  // The messy pillow, dented where a head was.
  s.push(inked(blob([[24, 320], [36, 304], [66, 302], [80, 314], [72, 328], [34, 330]]), '#eef4fa', 2.2));
  s.push(path('M30 318q20 -8 44 -2M34 325q16 -4 32 0', { stroke: '#8ab0d8', sw: 2, opacity: 0.7 }));
  s.push(path('M46 313q6 4 14 0', { stroke: '#9ab0c8', sw: 1.6 }));
  // A sock that escaped.
  s.push(inked('M98 320l10 -2l2 5l8 1l-1 5l-12 -1z', '#f2c230', 1.4));
  s.push(path('M100 322l8 -1', { stroke: '#d8433a', sw: 1.6 }));
  // Footboard (right).
  s.push(inked(wobble([[226, 394], [226, 322], [232, 312], [242, 314], [246, 324], [246, 394]], { seed: 5, wobble: 0.8 }), BED_WOOD, 2.4));
  s.push(circle(236, 310, 5, { fill: BED_WOOD_LIGHT, stroke: INK, sw: 1.6 }));
  s.push(path('M230 326v62', { stroke: BED_WOOD_LIGHT, sw: 2.4, opacity: 0.7 }));
  return s.join('');
}

/** Over the bed: fairy lights along the slope, a school pennant, a drawing,
 *  and a calendar (it's Monday). */
function overBed(): string {
  const s: string[] = [];
  const pts: Pt[] = [];
  for (let k = 0; k <= 30; k++) {
    const t = k / 30;
    const x = 4 + t * 300;
    const edge = L2[1] + ((x - L2[0]) * (L1[1] - L2[1])) / (L1[0] - L2[0]);
    pts.push([x, edge + 10 + Math.abs(Math.sin(t * Math.PI * 3)) * 16]);
  }
  s.push(path(curve(pts), { stroke: '#2a3a2a', sw: 1.2 }));
  const cols = ['#ffd34a', '#ff7a5a', '#7ad8ff', '#a8f07a'];
  pts.forEach(([x, y], i) => {
    if (i % 2) return;
    const c = cols[(i / 2) % 4];
    s.push(circle(x, y + 4, 5.5, { fill: c, opacity: 0.25 }));
    s.push(ellipse(x, y + 3.5, 2.2, 3, { fill: c, stroke: INK, sw: 0.8 }));
  });
  // HILLTOP pennant.
  s.push(inked('M50 236L130 248L50 260Z', '#d8352a', 1.8));
  s.push(rect(46, 232, 5, 32, { fill: '#8a5a2a', stroke: INK, sw: 1.2 }));
  s.push(text(82, 251, 'HILLTOP', { size: 8, fill: '#ffffff', rotate: 8, stroke: '#8a1a14', sw: 1.4 }));
  // Kit's elephant drawing, pinned up with tape.
  s.push(group([
    inked('M0 0h46v38h-46z', '#fffaf0', 1.6),
    path('M8 28q-2 -14 12 -16q10 0 14 6q8 0 8 8l-2 6h-4v-4h-4v4h-4v-4h-10v4h-4z', { fill: '#9ab8d8', stroke: '#3a5a8a', sw: 1.2 }),
    path('M34 18q6 6 4 14', { stroke: '#3a5a8a', sw: 1.6 }),
    circle(26, 18, 1.4, { fill: '#2a2a3a' }),
    path('M6 8l4 -3l2 4M36 6l3 3', { stroke: '#f2c230', sw: 1.6 }),
    rect(18, -3, 10, 6, { fill: '#f4f0c0', opacity: 0.8 }),
  ], 'translate(144 222) rotate(-4)'));
  // A calendar: MON, and today is circled in red.
  s.push(calendar('MON', 0));
  return s.join('');
}

/** The calendar over the bed: the day on top, today circled in red (in the
 *  first row of the grid, column `col`). */
function calendar(day: string, col: number): string {
  const grid: string[] = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) grid.push(rect(4 + c * 6, 16 + r * 5, 4, 3, { fill: '#c8c0b0' }));
  return group([
    path('M17 -6v6', { stroke: INK, sw: 1.2 }),
    circle(17, -7, 1.6, { fill: '#b0b0b8', stroke: INK, sw: 0.8 }),
    inked('M0 0h34v38h-34z', '#fffaf0', 1.6),
    rect(0, 0, 34, 12, { fill: '#d8352a', stroke: INK, sw: 1.4 }),
    text(17, 9.4, day, { size: 8.5, fill: '#ffffff', weight: 900 }),
    ...grid,
    ellipse(6 + col * 6, 22.5, 4.6, 3.6, { stroke: '#d8352a', sw: 1.4 }),
  ], 'translate(198 236) rotate(3)');
}

/** Chapter 3 (Saturday): the calendar over the bed says SAT; Monday, the
 *  talk, is crossed off. An overlay on the backdrop's calendar. */
export const CALENDAR3_BOX = { x: 186, y: 222, w: 54, h: 62 };
export function calendar3(): string {
  const cross = group(path('M2 19l8 7M10 19l-8 7', { stroke: '#d8352a', sw: 1.4 }), 'translate(198 236) rotate(3)');
  return box(CALENDAR3_BOX.x, CALENDAR3_BOX.y, calendar('SAT', 4) + cross);
}

/** Grandpa in a sun hat, riding a camel — framed. */
function photo(): string {
  const { x, y, w, h } = BR.photo;
  const s: string[] = [];
  s.push(path(`M${x + w / 2} ${y - 14}L${x + 6} ${y + 2}M${x + w / 2} ${y - 14}L${x + w - 6} ${y + 2}`, { stroke: '#5a3a1e', sw: 1.2 }));
  s.push(circle(x + w / 2, y - 14, 2, { fill: '#b0b0b8', stroke: INK, sw: 1 }));
  s.push(inked(`M${x} ${y}h${w}v${h}h${-w}z`, '#c8902a', 2.4));
  s.push(rect(x + 6, y + 6, w - 12, h - 12, { fill: 'url(#brDesert)', stroke: INK, sw: 1.4 }));
  s.push(path(`M${x + 6} ${y + 38}q14 -6 22 -1t18 -2V${y + h - 6}H${x + 6}Z`, { fill: '#e8b860' }));
  s.push(circle(x + 36, y + 15, 4, { fill: '#fff4a0' }));
  // The camel, and Grandpa on it.
  const cx = x + 24;
  const cy = y + 36;
  s.push(path(`M${cx - 10} ${cy}q2 -8 7 -7q3 -6 7 0q4 -2 6 2l4 -6l3 1l-2 8q-2 3 -5 2v8h-2v-7h-12v7h-2v-8q-4 -1 -4 0z`, { fill: '#9a6a3a', stroke: INK, sw: 0.9 }));
  s.push(path(`M${cx - 4} ${cy - 8}v-6`, { stroke: '#3a6ab8', sw: 3.4 }));
  s.push(circle(cx - 4, cy - 16, 2.6, { fill: '#f0c098', stroke: INK, sw: 0.7 }));
  s.push(ellipse(cx - 4, cy - 18.5, 5.5, 1.4, { fill: '#f4e090', stroke: INK, sw: 0.7 }));
  s.push(path(`M${cx - 6.5} ${cy - 19}q2.5 -4 5 0z`, { fill: '#f4e090', stroke: INK, sw: 0.7 }));
  s.push(path(`M${cx - 1} ${cy - 12}l4 -4`, { stroke: '#f0c098', sw: 1.4 }));
  s.push(path(`M${x + 8} ${y + 8}l10 0l-10 10z`, { fill: '#ffffff', opacity: 0.3 }));
  return s.join('');
}

/** The desk under the window (the lamp and the alarm clock are layers). */
function desk(): string {
  const { x0, x1, top, front, feet } = BR.desk;
  const s: string[] = [];
  s.push(ellipse((x0 + x1) / 2, feet, (x1 - x0) / 2 + 6, 5, { fill: '#3a2010', opacity: 0.35 }));
  // Under the desk: shadow, the back legs, a waste-paper basket.
  s.push(rect(x0 + 8, front + 16, x1 - x0 - 16, feet - front - 26, { fill: '#2a1a18', opacity: 0.35 }));
  for (const lx of [x0 + 14, x1 - 20]) s.push(inked(`M${lx} ${front + 14}h6V${feet - 10}h-6z`, '#7a4a24', 1.4));
  s.push(inked('M540 329h24l-3 20h-18z', '#6ab0c8', 1.8));
  s.push(path('M543 334h18M544 339h16M545 344h14', { stroke: '#3a7a98', sw: 1 }));
  s.push(inked(puff(548, 328, 6, 4, 5, 8), '#f4f0e0', 1.2));
  s.push(inked(puff(558, 327, 5, 4, 5, 9), '#f4f0e0', 1.2));
  // The top, seen a little from above, and its front edge with a drawer.
  s.push(inked(poly([[x0 + 6, top], [x1 - 6, top], [x1, front], [x0, front]]), DESK_TOP, 2.2));
  s.push(path(`M${x0 + 10} ${top + 3}L${x1 - 10} ${top + 3}`, { stroke: '#e8b07a', sw: 1.4, opacity: 0.8 }));
  s.push(inked(`M${x0} ${front}H${x1}V${front + 16}H${x0}Z`, DESK_WOOD, 2.2));
  s.push(rect(x0 + 2, front + 12, x1 - x0 - 4, 4, { fill: '#7a4422', opacity: 0.5 }));
  s.push(inked(`M${x1 - 76} ${front + 3}h62v10h-62z`, '#c07a42', 1.4));
  s.push(inked(`M${x1 - 49} ${front + 6}h8v4h-8z`, '#e8c050', 1));
  // A sticker on the drawer: an elephant, of course.
  s.push(circle(x0 + 30, front + 8, 5, { fill: '#f2c230', stroke: INK, sw: 1 }));
  s.push(tinyElephant(x0 + 30, front + 8.6, 0.55, '#3a74c8'));
  // Front legs, down to the floor.
  for (const lx of [x0 + 2, x1 - 12]) {
    s.push(inked(`M${lx} ${front + 16}h10l-1 ${feet - front - 16}h-8z`, DESK_WOOD, 2));
    s.push(line([lx + 3, front + 18], [lx + 3, feet - 4], '#d8985a', 1.4, 0.7));
  }
  return s.join('');
}

/** On the desk: the empty glass, the torn box, the postcard, the homework
 *  (drawn for the old desk height, moved down onto the lower top). `lastDrop`
 *  false: not one drop in the glass (chapter 4 looks for one). */
function deskThings(lastDrop: boolean): string {
  return group(deskThingsAt(lastDrop), `translate(0 ${DESK_DY})`);
}

function deskThingsAt(lastDrop: boolean): string {
  const s: string[] = [];
  // The empty glass — and one last drop at the bottom.
  s.push(ellipse(432, 289, 9, 2.4, { fill: '#2a1a18', opacity: 0.25 }));
  s.push(path('M424 262h16l-2 26h-12z', { fill: '#dff4ff', opacity: 0.45 }));
  s.push(path('M424 262h16l-2 26h-12z', { stroke: INK, sw: 1.8 }));
  s.push(ellipse(432, 262, 8, 2, { fill: '#f4fbff', stroke: INK, sw: 1.4 }));
  s.push(path('M427 266l1.5 18', { stroke: '#ffffff', sw: 2, opacity: 0.85 }));
  if (lastDrop) s.push(ellipse(432, 286, 4, 1.2, { fill: '#7ac8f0', opacity: 0.8 }));
  // The torn GROW-A-PET box: flaps ripped open, a cartoon elephant, the drop.
  s.push(ellipse(474, 291, 30, 3, { fill: '#2a1a18', opacity: 0.25 }));
  s.push(inked('M448 256h50v34h-50z', '#e0a868', 2));
  s.push(path('M492 256h6v34h-6z', { fill: '#b88048' }));
  s.push(inked('M448 256l-8 -12l18 -2l6 14z', '#d09858', 1.6));
  s.push(inked('M498 256l10 -9l-4 -6l-16 10z', '#c88c50', 1.6));
  s.push(path('M462 256l4 -5l3 4l4 -6l3 5l5 -4l3 6', { stroke: INK, sw: 1.4, fill: '#8a5a30' }));
  s.push(rect(451, 259, 44, 9, { fill: '#3a74c8', stroke: INK, sw: 1 }));
  s.push(fitText(473, 266.5, 'GROW-A-PET', 7, '#ffffff', 40));
  s.push(path('M458 286q-2 -10 7 -11q6 0 8 4q5 0 5 5l-1 2h-3v-2h-2v2h-3v-2h-6v2h-3z', { fill: '#9aa3ad', stroke: INK, sw: 1 }));
  s.push(path('M473 279q5 2 4 8', { stroke: INK, sw: 1.2 }));
  s.push(path('M486 272q4 6 4 9a4 4 0 0 1 -8 0q0 -3 4 -9z', { fill: '#5ab8f0', stroke: INK, sw: 1 }));
  s.push(path('M484.5 279a1.5 1.5 0 0 0 1.5 2', { stroke: '#ffffff', sw: 0.9 }));
  // Grandpa's postcard, leaning on the box: an elephant, a stamp.
  s.push(group([
    inked('M0 0h30v22h-30z', '#fff8e8', 1.6),
    rect(2, 2, 18, 18, { fill: '#f4a040' }),
    path('M2 14q6 -3 10 -1t8 -1V20H2Z', { fill: '#c86a2a' }),
    path('M5 16q-1 -7 5 -8q5 0 6 3q4 0 4 4l-1 2h-2v-2h-2v2h-2v-2h-4v2h-2z', { fill: '#7a8490', stroke: INK, sw: 0.7 }),
    rect(22, 3, 6, 7, { fill: '#5aa84a', stroke: INK, sw: 0.7 }),
    path('M22 14h6M22 17h5', { stroke: '#8a8aa0', sw: 0.8 }),
  ], 'translate(503 266) rotate(-8)'));
  // The homework sheet, hanging over the front edge.
  s.push(inked('M538 284l34 -2l4 16l-36 3z', '#fdfdf8', 1.6));
  s.push(path('M542 288l22 -1.3M543 292l26 -1.5M543.6 296l18 -1', { stroke: '#7a8ab8', sw: 1 }));
  s.push(path('M564 286l4 -0.3', { stroke: '#d8352a', sw: 1.2 }));
  s.push(text(556, 287, 'HOMEWORK', { size: 3.6, fill: '#d8352a', weight: 900 }));
  // A pencil, rolling about.
  s.push(path('M520 293l20 -3', { stroke: '#f2c230', sw: 3 }));
  s.push(path('M520 293l20 -3', { stroke: INK, sw: 4.4, opacity: 0.25 }));
  s.push(path('M540 290l3 -0.5', { stroke: '#e89a8a', sw: 3 }));
  return s.join('');
}

/** The tall shelf: frame and boards, the football, the five toy elephants. */
function shelf(): string {
  const { x0, x1, top, boards } = BR.shelf;
  const s: string[] = [];
  s.push(ellipse((x0 + x1) / 2, BR.base + 3, (x1 - x0) / 2 + 6, 4, { fill: '#2a1a18', opacity: 0.35 }));
  // Back panel, in shadow; side boards; crown.
  s.push(rect(x0 + 6, top + 4, x1 - x0 - 12, BR.base - top - 8, { fill: SHELF_SHADE, stroke: INK, sw: 1.6 }));
  s.push(defs(linear('brShelfBack', 0, 0, 0, 1, [[0, '#5a4430', 0.7], [0.4, '#8a7250', 0.25], [1, '#a08a64', 0]]).replace('userSpaceOnUse', 'objectBoundingBox')));
  // Each compartment: dark under the board above, lighter towards the bottom; dark inner corners.
  const tops = [top + 4, ...boards.map((b) => b + 7)];
  const bottoms = [...boards, BR.base - 10];
  tops.forEach((ty, i) => {
    s.push(rect(x0 + 6, ty, x1 - x0 - 12, bottoms[i] - ty, { fill: 'url(#brShelfBack)' }));
    s.push(rect(x0 + 6, ty, 7, bottoms[i] - ty, { fill: '#6a5438', opacity: 0.25 }));
    s.push(rect(x1 - 13, ty, 7, bottoms[i] - ty, { fill: '#6a5438', opacity: 0.18 }));
  });
  for (const sx of [x0, x1 - 8]) {
    s.push(inked(`M${sx} ${top}h8V${BR.base}h-8z`, SHELF, 2));
    s.push(line([sx + 2, top + 4], [sx + 2, BR.base - 4], '#fffaf0', 1.2, 0.8));
  }
  s.push(inked(`M${x0 - 6} ${top - 7}H${x1 + 6}V${top + 1}H${x0 - 6}Z`, SHELF, 2.2));
  // Boards: the top board seen from below, the lower ones from above.
  for (const b of boards) {
    const above = b > VP[1];
    s.push(inked(`M${x0 + 6} ${b}H${x1 - 6}V${b + 7}H${x0 + 6}Z`, SHELF, 1.8));
    if (above) s.push(path(`M${x0 + 8} ${b}L${x0 + 10} ${b - 4}H${x1 - 10}L${x1 - 8} ${b}Z`, { fill: '#fffaf0', stroke: INK, sw: 1.2 }));
    else s.push(path(`M${x0 + 8} ${b + 7}L${x0 + 10} ${b + 10}H${x1 - 10}L${x1 - 8} ${b + 7}Z`, { fill: SHELF_SHADE, stroke: INK, sw: 1 }));
  }
  // The plinth.
  s.push(inked(`M${x0} ${BR.base - 10}H${x1}V${BR.base}H${x0}Z`, SHELF, 2));
  // Under the lowest board: a shoebox with a hand-written label.
  s.push(inked(`M${x0 + 14} ${BR.base - 34}h50v24h-50z`, '#e86a4a', 1.6));
  s.push(rect(x0 + 24, BR.base - 28, 30, 10, { fill: '#fffaf0', stroke: INK, sw: 0.8 }));
  s.push(text(x0 + 39, BR.base - 20.5, 'STUFF', { size: 6.4, fill: '#3a2a40', family: HAND, weight: 700 }));
  s.push(inked(`M${x0 + 72} ${BR.base - 22}h44v12h-44z`, '#5a94de', 1.4));
  s.push(inked(`M${x0 + 76} ${BR.base - 32}h38v10h-38z`, '#f2c230', 1.4));
  // Middle board: the football, a little cup.
  const fb: Pt = [702, boards[1] - 19];
  s.push(circle(fb[0], fb[1], 17, { fill: '#fafaf6', stroke: INK, sw: 2.2 }));
  s.push(path(`M${fb[0] - 5} ${fb[1] - 6}l5 -3.5l5 3.5l-2 6h-6z`, { fill: '#2a2430' }));
  s.push(path(`M${fb[0] - 16} ${fb[1] + 2}l5 -3l3 4l-3 6h-3M${fb[0] + 16} ${fb[1] + 1}l-5 -3l-3 4l3 6h3M${fb[0] - 4} ${fb[1] + 16}l2 -6h6l2 6`, { fill: '#2a2430', stroke: '#2a2430', sw: 0.8 }));
  s.push(path(`M${fb[0] - 10} ${fb[1] - 10}a14 14 0 0 1 8 -5`, { stroke: '#ffffff', sw: 2.4 }));
  s.push(path(`M${fb[0] + 8} ${fb[1] + 10}a14 14 0 0 1 -12 5`, { stroke: '#c8c4b8', sw: 2.4 }));
  s.push(group([
    inked('M742 222h16v4h-16zM746 210h8l-1 12h-6zM742 206q-4 4 4 8M758 206q4 4 -4 8', '#e8c050', 1.4),
    inked('M743 203h14l-2 8h-10z', '#e8c050', 1.4),
    path('M760 224q2 -14 10 -16', { stroke: '#5aa84a', sw: 2 }),
    inked(blob([[766, 212], [774, 206], [778, 212], [772, 218]]), '#6ac05a', 1.2),
  ], `translate(0 ${boards[1] - 226})`));
  // Lowest board: the five toy elephants (the sixth is a layer).
  const y = boards[2];
  s.push(toyWooden(TOYS[0], y) + toyPink(TOYS[1], y) + toyHat(TOYS[2], y) + toyWobble(TOYS[3], y) + toyRubber(TOYS[4], y));
  return s.join('');
}

/** Where the five toy elephants stand on the lowest board (their middles). */
export const TOYS = [658, 680, 701, 724, 749];

function toyWooden(x: number, y: number): string {
  return [
    circle(x - 6, y - 3, 3, { fill: '#5a3418', stroke: INK, sw: 1 }),
    circle(x + 6, y - 3, 3, { fill: '#5a3418', stroke: INK, sw: 1 }),
    inked(`M${x - 10} ${y - 5}v-11h14v11z`, '#b07038', 1.4),
    inked(`M${x + 2} ${y - 20}h9v10h-3v5h-3v-5h-3z`, '#c88448', 1.4),
    rect(x - 13, y - 17, 5, 8, { fill: '#a06030', stroke: INK, sw: 1 }),
    circle(x + 8, y - 16, 1.1, { fill: INK }),
    line([x - 8, y - 12], [x + 2, y - 12], '#8a5028', 1),
    line([x - 9, y - 8], [x + 1, y - 8], '#8a5028', 1),
  ].join('');
}

function toyPink(x: number, y: number): string {
  return [
    inked(blob([[x - 9, y], [x - 10, y - 12], [x - 2, y - 17], [x + 6, y - 14], [x + 9, y - 6], [x + 8, y]]), '#f29ac0', 1.4),
    inked(blob([[x - 2, y - 20], [x + 6, y - 22], [x + 9, y - 14], [x + 2, y - 11]]), '#f6b0d0', 1.2),
    path(`M${x + 8} ${y - 15}q5 2 4 9q-1 2 -3 0`, { stroke: INK, sw: 1.2, fill: '#f29ac0' }),
    circle(x + 4, y - 17, 1.1, { fill: INK }),
    path(`M${x - 6} ${y - 4}q2 2 4 0`, { stroke: '#c86a98', sw: 1 }),
  ].join('');
}

function toyHat(x: number, y: number): string {
  return [
    inked(`M${x - 9} ${y}v-6q0 -8 8 -8q7 0 9 5v9h-3v-3h-3v3h-5v-3h-3v3z`, '#4caa58', 1.4),
    inked(`M${x + 1} ${y - 22}q8 -2 10 5q1 5 -3 6q-6 1 -8 -3z`, '#5ac066', 1.2),
    path(`M${x + 10} ${y - 15}q4 3 2 9`, { stroke: INK, sw: 1.3 }),
    circle(x + 6, y - 17, 1.1, { fill: INK }),
    inked(`M${x - 1} ${y - 22}h12l-2 -2h-8z`, '#d8352a', 1.1),
    inked(`M${x + 1} ${y - 24}h8v-6h-8z`, '#d8352a', 1.1),
    rect(x + 1, y - 26, 8, 2, { fill: '#f2c230' }),
    path(`M${x - 6} ${y - 9}q4 -4 10 -2`, { stroke: '#9ae0a0', sw: 1.4 }),
  ].join('');
}

/** Mr Wobble: big, soft and grey-blue, a floppy ear, a curled trunk, one
 *  sewn-on button eye (and a patch where the other one was). */
function toyWobble(x: number, y: number): string {
  const FUR = '#8aa0c8';
  return [
    // Body: a soft sitting lump, with stubby front legs.
    inked(blob([[x - 14, y], [x - 15, y - 13], [x - 8, y - 21], [x + 4, y - 22], [x + 12, y - 14], [x + 12, y]]), FUR, 1.8),
    inked(`M${x - 7} ${y}v-7q0 -3 3 -3q3 0 3 3v7z`, '#9cb0d4', 1.2),
    inked(`M${x + 2} ${y}v-7q0 -3 3 -3q3 0 3 3v7z`, '#9cb0d4', 1.2),
    path(`M${x - 6} ${y - 1.5}h4M${x + 3} ${y - 1.5}h4`, { stroke: '#5a7098', sw: 0.9 }),
    // A stitched seam down his tummy.
    path(`M${x - 10} ${y - 12}l2 2m1 -2l2 2m1 -2l2 2`, { stroke: '#5a7098', sw: 0.9 }),
    // Head, big and round.
    inked(blob([[x - 6, y - 21], [x - 3, y - 33], [x + 8, y - 36], [x + 16, y - 28], [x + 14, y - 19], [x + 3, y - 16]]), '#94aad0', 1.8),
    // The floppy ear, hanging down over the side.
    inked(blob([[x - 2, y - 32], [x - 13, y - 32], [x - 16, y - 22], [x - 10, y - 14], [x - 3, y - 20]]), '#a8bce0', 1.5),
    path(`M${x - 5} ${y - 29}q-6 1 -7 8`, { stroke: '#7088b0', sw: 1.1 }),
    // The trunk: down and curled up at the end.
    path(`M${x + 14} ${y - 23}q6 2 6 9q0 6 -5 5q-3 -1 -1 -4`, { stroke: INK, sw: 5.2 }),
    path(`M${x + 14} ${y - 23}q6 2 6 9q0 6 -5 5q-3 -1 -1 -4`, { stroke: FUR, sw: 3 }),
    // The button eye, sewn on with a cross of thread, and the patch.
    circle(x + 9, y - 28, 3, { fill: '#e8c050', stroke: INK, sw: 1 }),
    path(`M${x + 7.6} ${y - 29.4}l2.8 2.8m0 -2.8l-2.8 2.8`, { stroke: '#7a4a1a', sw: 0.8 }),
    path(`M${x + 1} ${y - 30}l3 -1l1 3l-3 1z`, { fill: '#c8a0c8', stroke: '#5a7098', sw: 0.7 }),
    path(`M${x + 6} ${y - 21}q3 2 6 0`, { stroke: INK, sw: 1 }),
    // Soft highlights.
    path(`M${x - 9} ${y - 17}q4 -4 10 -4`, { stroke: '#c0d0ec', sw: 1.6 }),
    path(`M${x + 1} ${y - 33}q4 -2 8 -1`, { stroke: '#d0dcf2', sw: 1.4 }),
  ].join('');
}

/** A small blue elephant-shaped rubber (eraser), a bit rubbed off at the trunk. */
function toyRubber(x: number, y: number): string {
  return group([
    inked(`M-7 0v-6q0 -5 6 -5q5 0 6 3l3 1v3l-2 0v4h-2v-2h-6v2z`, '#5aa0e8', 1.1),
    path('M5 -8l3 1v3l-2 0', { fill: '#f0f4fa', stroke: INK, sw: 0.8 }),
    circle(2.5, -8, 0.8, { fill: INK }),
    path('M-5 -3h7', { stroke: '#8ac0f4', sw: 1 }),
    path('M-4 -9q2 -1 4 -1', { stroke: '#c8e2fa', sw: 0.9 }),
  ], `translate(${x} ${y}) scale(1.2)`);
}

/** The pale-yellow cupboard, Grandpa's old suitcase on top of it, and on
 *  the suitcase a little globe (Grandpa marks his trips on it). */
function cupboard(): string {
  const { x0, x1, top } = BR.cupboard;
  const s: string[] = [];
  const mid = (x0 + x1) / 2;
  const knobY = Math.round((top + BR.base) / 2) - 4;
  s.push(ellipse(mid, BR.base + 2, (x1 - x0) / 2 + 5, 4, { fill: '#2a1a18', opacity: 0.35 }));
  s.push(inked(`M${x0} ${top}H${x1}V${BR.base - 2}H${x0}Z`, CUPBOARD, 2.4));
  s.push(path(`M${x1 - 7} ${top + 6}V${BR.base - 8}H${x1 - 2}V${top + 6}Z`, { fill: CUPBOARD_SHADE }));
  s.push(inked(`M${x0 - 4} ${top - 8}H${x1 + 4}V${top}H${x0 - 4}Z`, CUPBOARD, 2));
  s.push(line([mid, top + 6], [mid, BR.base - 14], INK, 1.8));
  for (const [dx0, dx1] of [[x0 + 4, mid - 3], [mid + 3, x1 - 4]]) s.push(rect(dx0, top + 10, dx1 - dx0, BR.base - top - 30, { stroke: CUPBOARD_SHADE, sw: 1.6 }, 2));
  s.push(circle(mid - 5, knobY, 2.6, { fill: '#e8c050', stroke: INK, sw: 1.2 }));
  s.push(circle(mid + 5, knobY, 2.6, { fill: '#e8c050', stroke: INK, sw: 1.2 }));
  s.push(inked(`M${x0} ${BR.base - 14}H${x1}V${BR.base - 2}H${x0}Z`, '#e8d088', 1.6));
  s.push(path(`M${x0 + 4} ${top + 4}V${BR.base - 18}`, { stroke: '#fff8d0', sw: 2, opacity: 0.8 }));
  // A sticker: a sun with a face (from Hilltop School).
  const sy = top + 30;
  s.push(circle(x0 + 12, sy, 5, { fill: '#f2c230', stroke: INK, sw: 1 }));
  s.push(path(`M${x0 + 10} ${sy - 1}h0.1M${x0 + 14} ${sy - 1}h0.1M${x0 + 10} ${sy + 2}q2 2 4 0`, { stroke: INK, sw: 1 }));
  // Grandpa's old suitcase with travel stickers.
  s.push(inked(`M${x0 - 2} ${top - 8}v-22h50v22z`, '#8a5a32', 2));
  s.push(path(`M${x0 + 16} ${top - 30}v-5h14v5`, { stroke: INK, sw: 2.2 }));
  s.push(circle(x0 + 10, top - 20, 5, { fill: '#e85a4a', stroke: INK, sw: 0.9 }));
  s.push(rect(x0 + 20, top - 25, 12, 8, { fill: '#5ab0e8', stroke: INK, sw: 0.9 }));
  s.push(circle(x0 + 39, top - 17, 4, { fill: '#f2c230', stroke: INK, sw: 0.9 }));
  s.push(path(`M${x0 - 2} ${top - 20}h50`, { stroke: '#5a3418', sw: 1.2 }));
  // The globe, on its little stand, behind the handle.
  const gx = x0 + 36;
  const gy = top - 52;
  s.push(inked(`M${gx - 7} ${top - 30}h14l-2 -3h-10z`, '#6a4a2a', 1.2));
  s.push(path(`M${gx} ${top - 33}v-6`, { stroke: INK, sw: 2.4 }));
  s.push(circle(gx, gy, 12, { fill: '#5aaee8', stroke: INK, sw: 1.8 }));
  s.push(path(`M${gx - 9} ${gy - 5}q4 -4 8 -2q2 4 -2 6q-4 1 -6 -4zM${gx + 2} ${gy + 2}q5 -2 7 2q-1 6 -5 6q-3 -3 -2 -8zM${gx - 6} ${gy + 4}q3 0 3 3l-2 3q-3 -2 -1 -6z`, { fill: '#6ac05a', stroke: '#2f7a2f', sw: 0.8 }));
  s.push(path(`M${gx - 8} ${gy - 8}a12 12 0 0 1 9 -4`, { stroke: '#ffffff', sw: 1.6, opacity: 0.7 }));
  s.push(path(`M${gx + 13} ${gy}a13 13 0 0 1 -11 13`, { stroke: '#c89a3a', sw: 2 }));
  s.push(circle(gx + 4, gy - 1, 1.6, { fill: '#e8352a', stroke: INK, sw: 0.6 }));
  return s.join('');
}

/** The sun patch on the carpet: the round window, thrown on the floor. */
function sunPatch(): string {
  const s: string[] = [];
  // Warm gold on the blue: a strong middle, soft edges.
  // Gold on the blue carpet only reads as gold when it is nearly opaque in
  // the middle (a thin yellow over blue turns grey); soft towards the edge.
  s.push(defs(radial('brPatch', 552, 404, 84, [[0, '#ffd56a', 0.8], [0.5, '#ffc650', 0.66], [0.8, '#f7b448', 0.3], [1, '#f7b448', 0]], 24)));
  s.push(ellipse(552, 404, 84, 24, { fill: 'url(#brPatch)' }));
  s.push(ellipse(548, 402, 40, 10, { fill: '#fff2c0', opacity: 0.3 }));
  s.push(path('M552 384L553 424M480 402L624 405', { stroke: '#3a64b0', sw: 4, opacity: 0.45 }));
  return s.join('');
}

// ---- the backdrop -----------------------------------------------------------------------

/** The room. `sunny` false (chapter 4, a rainy afternoon): no sun patch on
 *  the carpet, no drop left in the glass, and a cooler, darker vignette. */
export function bedroomBg(sunny = true): string {
  const { cx, cy, glass } = BR.win;
  return [
    defs(
      grainDefs(41),
      linear('brWall', 0, 0, 0, BR.base, [[0, '#55a8a0'], [0.45, WALL], [1, '#33807b']]),
      linear('brSide', CORNER, 0, 980, 0, [[0, '#2f7671'], [1, '#3a8580']]),
      linear('brCeil', 480, 120, 120, -40, [[0, '#e8bc84'], [1, PINE]]),
      linear('brCeilShade', 480, 160, 60, -20, [[0, '#3a1a10', 0], [1, '#3a1a10', 0.35]]),
      linear('brFloor', 0, BR.base, 0, 450, [[0, '#b27438'], [0.4, FLOOR], [1, '#d49a58']]),
      linear('brFloorShade', 0, BR.base, 0, BR.base + 26, [[0, '#3a1a10', 0.4], [1, '#3a1a10', 0]]),
      linear('brStair', 0, 214, 0, 350, [[0, '#2a1a1e'], [0.6, '#4a2a22'], [1, '#a8603a']]),
      linear('brUnder', 0, 360, 0, 393, [[0, '#120a0e'], [0.7, '#2a1a1a'], [1, '#4a2e22']]),
      linear('brDesert', 0, BR.photo.y, 0, BR.photo.y + BR.photo.h, [[0, '#7ac8f0'], [0.6, '#f8e0a0'], [1, '#e8b860']]),
      radial('brCarpet', BR.carpet.cx, BR.carpet.cy - 6, BR.carpet.rx, [[0, '#4a80c8'], [1, '#2f5aa0']], BR.carpet.ry),
      `<clipPath id="brWallClip"><path clip-rule="evenodd" d="${poly(WALL_POLY)}${circlePath(cx, cy, glass)}"/></clipPath>`,
      `<clipPath id="brOpaque"><path clip-rule="evenodd" d="M-20 -20H980V470H-20Z${circlePath(cx, cy, glass)}"/></clipPath>`
    ),
    ceiling(),
    group(backWall(), undefined, 'clip-path="url(#brWallClip)"'),
    sideWall(),
    windowArt(),
    skirting(),
    floor(),
    carpet(),
    sunny ? sunPatch() : '',
    bed(),
    overBed(),
    photo(),
    desk(),
    deskThings(sunny),
    shelf(),
    cupboard(),
    group([sunny ? vignette('brVig', BR.w, BR.h, 0.4, '#1a0e24') : vignette('brVigRain', BR.w, BR.h, 0.58, '#0c1426'), grainOverlay(BR.w, BR.h, 0.32, 0.24)], undefined, 'clip-path="url(#brOpaque)"'),
  ].join('');
}

// ---- the view through the window, and the pigeon ------------------------------------------

export const SKY = { x: 400, y: 52, w: 160, h: 160 };

/** Morning over London's roofs, seen through the round window. */
export function sky(): string {
  const s: string[] = [];
  s.push(defs(linear('brSky', 0, 52, 0, 212, [[0, '#6cb8ea'], [1, '#d4f0fc']])));
  s.push(rect(400, 52, 160, 160, { fill: 'url(#brSky)' }));
  s.push(glow('brSun', 424, 74, 60, '#fff6c8', 0.9));
  s.push(circle(424, 74, 13, { fill: '#fff8d8' }));
  s.push(inked(puff(500, 88, 26, 9, 5, 12, 0.3), '#ffffff', 1.4));
  s.push(path('M480 92q20 4 40 0', { stroke: '#c8dcec', sw: 2 }));
  s.push(inked(puff(440, 120, 16, 6, 4, 17, 0.3), '#f4faff', 1.2));
  // Far roofs, blue with distance; nearer roofs with chimney pots.
  // A church spire far away, then a row of terraced houses, blue with distance.
  s.push(path('M462 152L468 112L474 152Z', { fill: '#86a6c4', stroke: '#6e90b0', sw: 1 }));
  s.push(rect(461, 140, 14, 20, { fill: '#86a6c4', stroke: '#6e90b0', sw: 1 }));
  s.push(circle(468, 146, 2.6, { fill: '#e8f2fa' }));
  const houses: Array<[number, number, number, number]> = [[398, 26, 10, 152], [424, 22, 12, 147], [446, 30, 8, 158], [476, 24, 13, 150], [500, 28, 10, 155], [528, 34, 12, 149]];
  for (const [x, w, roof, top] of houses) {
    s.push(path(`M${x} ${top + roof}L${x + w / 2} ${top}L${x + w} ${top + roof}V212H${x}Z`, { fill: '#93b2cd', stroke: '#6e90b0', sw: 1 }));
    s.push(rect(x + w / 2 - 6, top + roof + 5, 4, 5, { fill: '#e2eef8' }));
    s.push(rect(x + w / 2 + 2, top + roof + 5, 4, 5, { fill: '#e2eef8' }));
    s.push(rect(x + 3, top + roof - 8, 4, 7, { fill: '#7f9fbf' }));
  }
  s.push(path(puff(450, 172, 14, 10, 6, 21, 0.3), { fill: '#7fae8a', stroke: '#5f8e6a', sw: 1 }));
  s.push(path(puff(548, 170, 12, 9, 6, 22, 0.3), { fill: '#86b490', stroke: '#5f8e6a', sw: 1 }));
  s.push(inked('M400 196L440 172L486 196Z', '#b85a42', 1.8));
  s.push(inked('M470 200L520 168L566 200Z', '#a84a38', 1.8));
  s.push(inked('M424 186h10v-16h-10z', '#c87a5a', 1.4));
  s.push(rect(423, 166, 5, 5, { fill: '#d8743a', stroke: INK, sw: 1 }));
  s.push(rect(429, 167, 5, 4, { fill: '#d8743a', stroke: INK, sw: 1 }));
  s.push(path('M426 164q-3 -8 3 -12q-2 -6 4 -10', { stroke: '#f4f8fc', sw: 3, opacity: 0.7 }));
  s.push(inked('M528 180h12v-18h-12z', '#b86a4a', 1.4));
  s.push(rect(529, 158, 5, 5, { fill: '#d8743a', stroke: INK, sw: 1 }));
  s.push(rect(535, 159, 4, 4, { fill: '#d8743a', stroke: INK, sw: 1 }));
  // The outside ledge of our window (where the pigeon lands).
  s.push(inked('M400 196H560V212H400Z', '#d8cdb8', 1.8));
  s.push(rect(400, 196, 160, 3, { fill: '#f4ecdc' }));
  return box(SKY.x, SKY.y, s.join(''));
}

export const PIGEON = { w: 36, h: 30 };

// ---- Kit's thought bubble in the opening: Grandpa's capsule, and her glass of water --------------

/** The cloud (its little bubbles lead down to the left, to Kit's head). */
export const THOUGHT = { w: 206, h: 146 };
/** In the cloud: where the capsule rests, where it drops to, and the glass. */
export const THOUGHT_CAPSULE = { w: 84, h: 44, x: 74, y: 44 };
export const THOUGHT_GLASS = { w: 64, h: 78, x: 84, y: 24 };

export function thoughtCloud(): string {
  return [
    inked('M52 104q-26 0 -26 -24q0 -18 18 -22q-2 -30 28 -32q12 -22 40 -18q26 -10 40 12q32 -2 32 26q18 6 16 26q-2 24 -30 24q-10 16 -32 10q-18 14 -36 2q-22 12 -50 -4z', '#ffffff', 2.4),
    inked(blob([[24, 112], [34, 106], [44, 112], [40, 120], [28, 120]]), '#ffffff', 2),
    inked(blob([[8, 132], [14, 128], [20, 132], [17, 138], [10, 138]]), '#ffffff', 1.8),
  ].join('');
}

/** One magic capsule: half yellow, half cream, with a little elephant on it, and it glitters. */
export function thoughtCapsule(): string {
  return [
    inked('M14 12h56q12 0 12 11t-12 11h-56q-12 0 -12 -11t12 -11z', '#fff4d0', 2.2),
    inked('M42 12h28q12 0 12 11t-12 11h-28z', '#f8c030', 2.2),
    path('M12 17h24M48 17h20', { stroke: '#ffffff', sw: 2.4, opacity: 0.9 }),
    // The elephant: body, ear, trunk, legs.
    inked('M13 28q-1 -11 9 -11q10 0 10 11z', '#8a9ab4', 1.4),
    path('M14 21q-6 0 -6 7', { stroke: '#6a7a94', sw: 2.4 }),
    path('M17 20q5 -2 5 3t-5 1z', { fill: '#b8c4d8', stroke: INK, sw: 0.9 }),
    circle(14.6, 20.6, 0.9, { fill: INK }),
    path('M60 2l2 5l5 2l-5 2l-2 5l-2 -5l-5 -2l5 -2z', { fill: '#fff07a', stroke: '#c88a10', sw: 1 }),
    path('M8 36l1.4 3l3 1.4l-3 1.4l-1.4 3l-1.4 -3l-3 -1.4l3 -1.4z', { fill: '#fff07a', stroke: '#c88a10', sw: 0.8 }),
  ].join('');
}

/** The glass, with water in it, or empty the next morning with a big "?". */
export function thoughtGlass(full: boolean): string {
  const s: string[] = [];
  if (full) s.push(path('M12 34q10 -4 20 0t20 0l-4 38h-32z', { fill: '#7ac4f0', opacity: 0.85 }));
  s.push(inked('M8 8h48l-7 66h-34z', full ? 'rgba(220,240,255,0.25)' : 'rgba(220,240,255,0.5)', 2.2));
  s.push(path('M16 16l4 44', { stroke: '#ffffff', sw: 3, opacity: 0.9 }));
  if (!full) s.push(text(32, 56, '?', { size: 40, fill: '#c8302a' }));
  return s.join('');
}

/** A London pigeon, side view, facing right (feet at the bottom middle). */
export function pigeon(): string {
  return [
    path('M14 28l-1 2M20 28l1 2', { stroke: '#e86a7a', sw: 1.6 }),
    inked(blob([[4, 18], [12, 12], [24, 12], [30, 18], [24, 26], [10, 27]]), '#9aa4b4', 1.6),
    inked('M2 17l8 -2l2 8l-9 1z', '#6a7488', 1.2),
    inked(blob([[12, 16], [20, 14], [24, 20], [16, 22]]), '#7a8498', 1.1),
    path('M14 18q4 -2 8 0', { stroke: '#5a6478', sw: 1 }),
    inked(blob([[22, 14], [24, 6], [30, 4], [33, 8], [30, 15]]), '#8a94a8', 1.4),
    path('M24 12q4 2 7 0', { stroke: '#5ac0a0', sw: 2.4, opacity: 0.8 }),
    path('M23 14q4 2 8 0', { stroke: '#b05ac8', sw: 1.6, opacity: 0.6 }),
    circle(29, 7.5, 1.6, { fill: '#f2a03a', stroke: INK, sw: 0.6 }),
    circle(29.2, 7.5, 0.6, { fill: INK }),
    path('M33 8l3 1l-3 1', { fill: '#d8a070', stroke: INK, sw: 0.8 }),
  ].join('');
}

// ---- state layers -------------------------------------------------------------------------

export const POSTER_BOX = { x: 290, y: 126, w: 110, h: 140 };

/** "ELEPHANTS ARE MY FAVOURITE ANIMALS" — crooked after Peanut's toot. */
export function poster(crooked: boolean): string {
  const { x, y, w, h } = BR.poster;
  const body = [
    path(`M${x + 3} ${y + 4}h${w}v${h}h${-w}z`, { fill: '#1a3a3a', opacity: 0.3 }),
    inked(wobble([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], { seed: 44, wobble: 0.8 }), '#fbf3df', 2.2),
    rect(x + 5, y + 5, w - 10, 66, { fill: '#f8d870', stroke: INK, sw: 1.2 }),
    glow('brPosterSun', x + w / 2, y + 40, 34, '#fff6c0', 0.9),
    // The big cartoon elephant, trunk up, trumpeting stars.
    inked(`M${x + 16} ${y + 66}q-4 -20 10 -30q14 -8 28 2q10 6 10 18l-2 10h-7v-8h-6v8h-7v-8h-14v8h-7z`, '#8a9ab8', 1.8),
    inked(blob([[x + 22, y + 34], [x + 12, y + 48], [x + 26, y + 54], [x + 32, y + 40]]), '#f4a6b8', 1.4),
    path(`M${x + 56} ${y + 44}q10 -2 12 -14q1 -8 -4 -12`, { stroke: INK, sw: 6 }),
    path(`M${x + 56} ${y + 44}q10 -2 12 -14q1 -8 -4 -12`, { stroke: '#8a9ab8', sw: 3.6 }),
    circle(x + 48, y + 42, 2.2, { fill: INK }),
    circle(x + 48.6, y + 41.2, 0.7, { fill: '#ffffff' }),
    path(`M${x + 44} ${y + 50}q4 3 8 0`, { stroke: INK, sw: 1.2 }),
    path(starPath(x + 64, y + 13, 4.5, 0.2), { fill: '#ffffff', stroke: INK, sw: 0.9 }),
    path(starPath(x + 72, y + 24, 3, 0.5), { fill: '#ffffff', stroke: INK, sw: 0.8 }),
    path(`M${x + 10} ${y + 70}h${w - 20}`, { stroke: '#c8a040', sw: 1 }),
    fitText(x + w / 2, y + 84, 'ELEPHANTS ARE', 10, '#d8352a', w - 12),
    fitText(x + w / 2, y + 95, 'MY FAVOURITE', 9, '#2b3a67', w - 16),
    fitText(x + w / 2, y + 105, 'ANIMALS', 10, '#3a8a4a', w - 26),
  ];
  const pins = crooked
    ? [circle(x + 4, y + 4, 3, { fill: '#d8352a', stroke: INK, sw: 1 })]
    : [circle(x + 4, y + 4, 3, { fill: '#d8352a', stroke: INK, sw: 1 }), circle(x + w - 4, y + 4, 3, { fill: '#3a74c8', stroke: INK, sw: 1 })];
  const extra = crooked ? [circle(x + w + 10, y + h + 4, 2.4, { fill: '#3a74c8', stroke: INK, sw: 1 })] : [];
  const g = crooked ? group([...body, ...pins], `rotate(11 ${x + 4} ${y + 4})`) : group([...body, ...pins]);
  return box(POSTER_BOX.x, POSTER_BOX.y, g + extra.join(''));
}

export const SHELFBOOKS_BOX = { x: 646, y: 118, w: 140, h: 40 };

const BOOK_COLS = ['#d8433a', '#3a74c8', '#f2c230', '#5aa84a', '#8a5ad8', '#e86a4a', '#3aa8a0', '#f29ac0', '#d8a040', '#5a94de', '#2a3a5a'];

/** The books on the top board: eleven upright, or five left after the toot. */
export function shelfBooks(fallen: boolean): string {
  const s: string[] = [];
  const base = BR.shelf.boards[0];
  if (!fallen) {
    let x = 652;
    BOOK_COLS.forEach((c, i) => {
      const w = 9 + ((i * 7) % 5);
      const h = 26 + ((i * 11) % 9);
      s.push(inked(`M${x} ${base}v${-h}h${w}v${h}z`, c, 1.4));
      s.push(rect(x + 2, base - h + 5, w - 4, 2, { fill: '#ffffff', opacity: 0.55 }));
      if (i === 10) s.push(circle(x + w / 2, base - h / 2, 2.6, { fill: '#fafaf6', stroke: '#ffffff', sw: 0.6 }));
      else if (i % 3 === 0) s.push(tinyElephant(x + w / 2, base - h / 2, 0.5, '#ffffff'));
      x += w + 1;
    });
    // A little plush elephant keeps them company… no, that's the bookend.
    s.push(inked(`M${x + 2} ${base}v-14h10v14z`, '#c8c0b0', 1.4));
  } else {
    // What's left: toppled over, leaning, gaps.
    s.push(inked(`M652 ${base}v-31h10v31z`, BOOK_COLS[0], 1.4));
    s.push(group(inked(`M0 0v-29h11v29z`, BOOK_COLS[1], 1.4), `translate(666 ${base}) rotate(14)`));
    s.push(inked(`M690 ${base}h40v-9h-40z`, BOOK_COLS[3], 1.4));
    s.push(inked(`M693 ${base - 9}h34v-8h-34z`, BOOK_COLS[6], 1.4));
    s.push(group(inked(`M0 0v-28h10v28z`, BOOK_COLS[10], 1.4), `translate(752 ${base}) rotate(-22)`));
    s.push(inked(`M766 ${base}v-14h10v14z`, '#c8c0b0', 1.4));
  }
  return box(SHELFBOOKS_BOX.x, SHELFBOOKS_BOX.y, s.join(''));
}

export const BOOKS_BOX = { x: 600, y: 330, w: 200, h: 60 };

/** Books on the floor in front of the shelf, after the big toot. */
export function floorBooks(): string {
  const s: string[] = [];
  const book = (x: number, y: number, rot: number, c: string, w = 26, h = 9) =>
    group([inked(`M0 0h${w}v${h}h${-w}z`, c, 1.6), rect(2, 2, w - 4, 2.4, { fill: '#fff8e8', opacity: 0.8 })], `translate(${x} ${y}) rotate(${rot})`);
  s.push(ellipse(700, 372, 80, 10, { fill: '#3a1a10', opacity: 0.2 }));
  s.push(book(614, 360, -8, BOOK_COLS[2]));
  s.push(book(648, 368, 16, BOOK_COLS[5], 24, 8));
  s.push(book(686, 352, -24, BOOK_COLS[4], 22, 8));
  s.push(book(728, 362, 6, BOOK_COLS[7]));
  s.push(book(762, 348, -12, BOOK_COLS[8], 22, 8));
  // One fell open.
  s.push(group([
    inked('M0 0l18 -4l2 12l-18 4z', '#fffaf0', 1.4),
    inked('M20 -4l18 4l-2 12l-14 -4z', '#fffaf0', 1.4),
    path('M4 2l12 -3M5 6l12 -3M24 2l10 2M24 6l9 2', { stroke: '#8a8aa0', sw: 0.8 }),
    tinyElephant(28, 8, 0.6, '#9aa3ad'),
  ], 'translate(694 368)'));
  return box(BOOKS_BOX.x, BOOKS_BOX.y, s.join(''));
}

export const FOOTPRINTS_BOX = { x: 560, y: 336, w: 160, h: 84 };

/** Tiny wet footprints: from the desk leg across the carpet to the shelf. */
export function footprints(): string {
  const s: string[] = [];
  const route: Pt[] = [[594, 352], [598, 368], [606, 384], [620, 396], [640, 398], [660, 390], [676, 376], [690, 362], [702, 350], [712, 342]];
  s.push(ellipse(592, 351, 7, 2.4, { fill: '#5ab8f0', opacity: 0.55 }));
  route.forEach(([x, y], i) => {
    const next = route[Math.min(i + 1, route.length - 1)];
    const prev = route[Math.max(i - 1, 0)];
    const a = Math.atan2(next[1] - prev[1], next[0] - prev[0]);
    const side = i % 2 ? 1 : -1;
    const px = x + Math.cos(a + Math.PI / 2) * 3.2 * side;
    const py = y + Math.sin(a + Math.PI / 2) * 1.8 * side;
    const sc = 0.8 + (y - 340) * 0.006;
    s.push(group([
      ellipse(0, 0, 3.4, 2.4, { fill: '#1a2a48', opacity: 0.55 }),
      circle(3.2, -1.6, 0.9, { fill: '#1a2a48', opacity: 0.55 }),
      circle(3.6, 0.2, 0.9, { fill: '#1a2a48', opacity: 0.55 }),
      circle(3.2, 1.9, 0.9, { fill: '#1a2a48', opacity: 0.55 }),
      ellipse(-0.8, -0.8, 1.4, 0.7, { fill: '#cfeeff', opacity: 0.7 }),
    ], `translate(${n1(px)} ${n1(py)}) rotate(${n1((a * 180) / Math.PI)}) scale(${n1(sc)} ${n1(sc * 0.7)})`));
  });
  return box(FOOTPRINTS_BOX.x, FOOTPRINTS_BOX.y, s.join(''));
}

export const CHOCOLATE_BOX = { x: 110, y: 364, w: 60, h: 28 };

/** The chocolate bar in its gold paper, under the bed. */
export function chocolate(): string {
  return box(CHOCOLATE_BOX.x, CHOCOLATE_BOX.y, [
    ellipse(140, 388, 20, 3, { fill: '#000000', opacity: 0.4 }),
    group([
      inked('M0 0h34v12h-34z', '#e8b830', 1.6),
      path('M0 0h34v4h-34z', { fill: '#fff0a0', opacity: 0.7 }),
      rect(10, 1, 14, 10, { fill: '#7a3a1e', stroke: INK, sw: 1 }),
      text(17, 8.6, 'CHOC', { size: 5, fill: '#f8d870', weight: 900 }),
      path('M3 9l4 -6M28 10l4 -7', { stroke: '#fff8c0', sw: 1, opacity: 0.8 }),
    ], 'translate(123 375) rotate(-6)'),
  ].join(''));
}

export const GLINT = { x: 140, y: 366, w: 22, h: 22 };

/** A sparkle (the chocolate glints in the dark). */
export function glint(): string {
  return [
    path('M11 0L13 9L22 11L13 13L11 22L9 13L0 11L9 9Z', { fill: '#fff8c0' }),
    circle(11, 11, 3, { fill: '#ffffff' }),
  ].join('');
}

export const TIE_BOX = { x: 260, y: 326, w: 62, h: 24 };

/** The end of Kit's tie, sticking out of the mouse hole. */
export function tieEnd(): string {
  // The wide end of the tie: it comes out of the dark hole, lies on the floor and points at Kit.
  const blade = 'M262 333Q282 332.5 300 333.5L317 340L300 346.5Q282 345 262 339.5Z';
  const s: string[] = [];
  s.push(ellipse(298, 347, 19, 2.2, { fill: '#000000', opacity: 0.35 }));
  s.push(defs(`<clipPath id="brTieClip"><path d="${blade}"/></clipPath>` + linear('brTieDark', 262, 0, 288, 0, [[0, '#0e0810', 0.95], [0.55, '#0e0810', 0.5], [1, '#0e0810', 0]])));
  s.push(path(blade, { fill: '#d8352a' }));
  const stripes: string[] = [];
  for (let k = -3; k < 9; k++) stripes.push(path(`M${266 + k * 8} 348l9 -17h4.5l-9 17z`, { fill: '#f2c230' }));
  stripes.push(path('M262 338Q284 343 300 344.5L312 342L300 346.5Q282 345 262 339.5Z', { fill: '#7a1a1a', opacity: 0.35 }));
  stripes.push(path('M268 334.4Q284 334 299 335', { stroke: '#ffd9c0', sw: 1.2, opacity: 0.7 }));
  stripes.push(rect(260, 330, 30, 20, { fill: 'url(#brTieDark)' }));
  s.push(group(stripes, undefined, 'clip-path="url(#brTieClip)"'));
  s.push(path('M276 332.8Q288 332.8 300 333.5L317 340L300 346.5Q290 346 278 344.6', { stroke: INK, sw: 1.8 }));
  return box(TIE_BOX.x, TIE_BOX.y, s.join(''));
}

// ---- Peanut on the shelf (4 frames: still, blink, ear flap, toot) -------------------------

/** Room for the flapping ear and the raised trunk around the 32×34 drawing. */
export const PEANUT_BOX = { x: BR.peanut.x - 22, y: BR.peanut.y - 42, w: 44, h: 44 };

/** The sixth elephant: tiny, grey, wet and shiny, pink ears, huge eyes. */
export function peanutShelf(frame: number): string {
  const blink = frame === 1;
  const flap = frame === 2;
  const toot = frame === 3;
  const s: string[] = [];
  s.push(ellipse(16, 32.5, 9, 1.6, { fill: '#5ab8f0', opacity: 0.6 }));
  // Ears (the right one flaps).
  s.push(inked(blob([[9, 10], [2, 8], [1, 17], [6, 21], [10, 17]]), PEANUT_EAR, 1.2));
  s.push(path('M8 12q-4 1 -4 5', { stroke: '#d87090', sw: 1 }));
  if (flap) s.push(inked(blob([[22, 11], [31, 5], [32, 13], [26, 18]]), PEANUT_EAR, 1.2));
  else s.push(inked(blob([[23, 10], [30, 8], [31, 17], [26, 21], [22, 17]]), PEANUT_EAR, 1.2));
  // Body and feet.
  s.push(inked(blob([[8, 32], [7, 24], [11, 19], [21, 19], [25, 24], [24, 32]]), PEANUT, 1.4));
  s.push(path('M20 21q4 3 3 10H18Z', { fill: PEANUT_SHADE, opacity: 0.6 }));
  s.push(inked('M9 32q0 -4 3 -4q3 0 3 4zM17 32q0 -4 3 -4q3 0 3 4z', '#a8b0ba', 1));
  s.push(path('M10 31.5h1M12 31.5h1M18 31.5h1M20 31.5h1', { stroke: INK, sw: 0.7 }));
  // Head with a tuft of hair.
  s.push(inked(blob([[9, 11], [12, 5], [20, 5], [23, 11], [21, 18], [11, 18]]), PEANUT, 1.4));
  s.push(path('M15 5q-1 -4 1 -5q0 2 2 1q-1 2 0 4', { fill: '#3a3438', stroke: INK, sw: 0.7 }));
  // Eyes: enormous, shiny, two highlights each.
  if (blink) {
    s.push(path('M11 11q2 2 4 0M17 11q2 2 4 0', { stroke: INK, sw: 1.2 }));
  } else {
    const big = toot ? 3 : 2.6;
    for (const ex of [13, 19]) {
      s.push(circle(ex, 10.5, big, { fill: '#141018' }));
      s.push(circle(ex - 0.9, 9.5, 0.9, { fill: '#ffffff' }));
      s.push(circle(ex + 0.9, 11.6, 0.45, { fill: '#ffffff' }));
    }
  }
  s.push(ellipse(11, 14.5, 1.6, 1, { fill: '#f48aa8', opacity: 0.6 }));
  s.push(ellipse(21, 14.5, 1.6, 1, { fill: '#f48aa8', opacity: 0.6 }));
  // The trunk: short and curly — or straight up, trumpeting.
  if (toot) {
    s.push(path('M16 15q1 -8 0 -14', { stroke: INK, sw: 4.6 }));
    s.push(path('M16 15q1 -8 0 -14', { stroke: PEANUT, sw: 2.8 }));
    s.push(ellipse(16, 1, 2.4, 1.2, { fill: '#f48aa8', stroke: INK, sw: 0.8 }));
    s.push(path('M10 0l-3 -3M22 0l3 -3M16 -2v0', { stroke: '#ffffff', sw: 1.2 }));
    s.push(ellipse(16, 16.8, 1.6, 1.2, { fill: '#5a1a2a' }));
  } else {
    s.push(path('M16 14q1 5 4 6q3 0 2 -3', { stroke: INK, sw: 4 }));
    s.push(path('M16 14q1 5 4 6q3 0 2 -3', { stroke: PEANUT, sw: 2.4 }));
  }
  // The wet shine.
  s.push(path('M11 8q2 -3 5 -3', { stroke: '#ffffff', sw: 1.2, opacity: 0.85 }));
  s.push(path('M9 25q1 -3 3 -4', { stroke: '#ffffff', sw: 1, opacity: 0.7 }));
  s.push(path('M25 26q2 2 1.5 4a1 1 0 0 1 -2 0q0 -2 0.5 -4z', { fill: '#7ac8f0', stroke: INK, sw: 0.5 }));
  return `<g transform="translate(6 10)">${s.join('')}</g>`;
}

export const PEANUT_FRAMES: SvgImageAsset[] = [0, 1, 2, 3].map((f) => ({
  key: `bedroom-peanut-${f}`,
  width: PEANUT_BOX.w,
  height: PEANUT_BOX.h,
  svg: peanutShelf(f),
}));

// ---- the lamp, its light, the alarm clock ---------------------------------------------------

export const LAMP_BOX = { x: 352, y: 212 + DESK_DY, w: 76, h: 80 };
/** Where the lamp stands (its pivot when it wobbles). */
export const LAMP_FOOT = { x: 378, y: 290 + DESK_DY };

/** The green elephant lamp: the elephant holds the shade with its trunk. */
export function lamp(): string {
  const s: string[] = [];
  s.push(ellipse(380, 290, 20, 2.6, { fill: '#2a1a18', opacity: 0.3 }));
  s.push(inked('M362 290q-2 -8 4 -8h24q6 0 4 8z', '#2f7f3f', 1.6));
  // Body, legs, ear, head.
  s.push(inked(blob([[364, 284], [362, 270], [372, 262], [386, 264], [392, 276], [390, 284]]), '#4fae5a', 1.8));
  s.push(path('M384 266q6 6 4 18H380Z', { fill: '#2f7f3f', opacity: 0.55 }));
  s.push(inked(blob([[386, 254], [398, 252], [404, 262], [398, 272], [386, 270]]), '#5cc068', 1.6));
  s.push(inked(blob([[384, 256], [376, 254], [374, 266], [382, 272], [388, 266]]), '#8ad890', 1.4));
  s.push(path('M380 260q-3 2 -2 6', { stroke: '#3a8a46', sw: 1 }));
  s.push(circle(397, 259, 1.6, { fill: INK }));
  s.push(circle(396.6, 258.4, 0.5, { fill: '#ffffff' }));
  // The trunk: up and over, holding the shade.
  const trunk = 'M402 264q8 -6 6 -20q-1 -12 8 -14';
  s.push(path(trunk, { stroke: INK, sw: 7 }));
  s.push(path(trunk, { stroke: '#4fae5a', sw: 4.4 }));
  s.push(path('M403 262q6 -6 4 -16', { stroke: '#8ad890', sw: 1.4 }));
  // The shade, a little cone pointing down at the homework.
  s.push(inked('M410 226l14 2l2 18l-22 -2z', '#f2c230', 1.8));
  s.push(path('M412 228l10 1.6', { stroke: '#fff4b0', sw: 1.4 }));
  s.push(ellipse(415, 245, 11, 2.4, { fill: '#fff4c8', stroke: INK, sw: 1.2 }));
  return box(LAMP_BOX.x, LAMP_BOX.y, group(s, `translate(0 ${DESK_DY})`));
}

export const LAMPGLOW_BOX = { x: 340, y: 196 + DESK_DY, w: 280, h: 120 };

/** The lamp switched on: warm light from the shade onto the desk. */
export function lampGlow(): string {
  const s: string[] = [];
  s.push(defs(linear('brCone', 0, 246, 0, 296, [[0, '#fff2b0', 0.55], [1, '#ffd77a', 0.05]])));
  s.push(glow('brLampHalo', 415, 244, 46, '#fff2b0', 0.75));
  s.push(path('M405 246L426 248L470 294L370 294Z', { fill: 'url(#brCone)' }));
  s.push(glow('brLampPool', 420, 292, 70, '#ffe08a', 0.5, 9));
  s.push(glow('brLampWall', 410, 238, 120, '#ffe7a0', 0.18, 80));
  return box(LAMPGLOW_BOX.x, LAMPGLOW_BOX.y, group(s, `translate(0 ${DESK_DY})`));
}

export const CLOCK_BOX = { x: 566, y: 244 + DESK_DY, w: 40, h: 48 };
const CLK = { x: 586, y: 271 + DESK_DY, r: 12.5 };

/** The red alarm clock with two bells, at ten to eight. */
export function alarmClock(): string {
  const { x, y, r } = CLK;
  const s: string[] = [];
  s.push(ellipse(x, y + 18, 14, 2, { fill: '#2a1a18', opacity: 0.3 }));
  s.push(path(`M${x - 8} ${y + 10}l-4 8M${x + 8} ${y + 10}l4 8`, { stroke: INK, sw: 3 }));
  s.push(path(`M${x - 8} ${y - 11}q8 -8 16 0`, { stroke: INK, sw: 2 }));
  for (const bx of [x - 9, x + 9]) {
    s.push(inked(`M${bx - 6} ${y - 11}a6 6 0 0 1 12 0z`, '#e8c050', 1.4));
    s.push(path(`M${bx - 3} ${y - 14}a3 3 0 0 1 3 -2`, { stroke: '#fff4b0', sw: 1.2 }));
  }
  s.push(rect(x - 1.5, y - 19, 3, 5, { fill: '#e8c050', stroke: INK, sw: 1 }));
  s.push(circle(x, y, r, { fill: '#d8352a', stroke: INK, sw: 2 }));
  s.push(path(`M${x + 5} ${y - 10}a12 12 0 0 1 5 14`, { stroke: '#ff8a6a', sw: 1.6 }));
  s.push(circle(x, y, r - 3.4, { fill: '#fffaf0', stroke: INK, sw: 1.2 }));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const r0 = k % 3 ? r - 5.6 : r - 6.6;
    s.push(line([x + Math.sin(a) * r0, y - Math.cos(a) * r0], [x + Math.sin(a) * (r - 4.4), y - Math.cos(a) * (r - 4.4)], INK, k % 3 ? 0.7 : 1.1));
  }
  // 7:50 — the hour hand just short of eight, the minute hand at ten.
  const hand = (deg: number, len: number, sw: number) => {
    const a = (deg * Math.PI) / 180;
    return line([x, y], [x + Math.sin(a) * len, y - Math.cos(a) * len], INK, sw);
  };
  s.push(hand(235, 4.6, 1.8));
  s.push(hand(300, 6.8, 1.3));
  return box(CLOCK_BOX.x, CLOCK_BOX.y, s.join(''));
}

/** The ticking second hand (12 frames, one a second). */
export const CLOCKHAND_FRAMES: SvgImageAsset[] = Array.from({ length: 12 }, (_, k) => {
  const a = (k / 12) * Math.PI * 2;
  const cx = CLK.x - CLOCK_BOX.x;
  const cy = CLK.y - CLOCK_BOX.y;
  return {
    key: `bedroom-second-${k}`,
    width: CLOCK_BOX.w,
    height: CLOCK_BOX.h,
    svg: line([cx, cy], [cx + Math.sin(a) * 7.6, cy - Math.cos(a) * 7.6], '#d8352a', 0.9) + circle(cx, cy, 1.1, { fill: INK }),
  };
});

// ---- the chair (an occluder) --------------------------------------------------------------

export const CHAIR_BOX = { x: 440, y: 298, w: 90, h: 92 };

/** Kit's red chair, pulled out from the desk, seen from behind (a kid's
 *  chair: the backrest comes up to the desk top). */
export function chair(): string {
  const s: string[] = [];
  s.push(ellipse(484, 386, 34, 4, { fill: '#2a1a18', opacity: 0.35 }));
  // Far legs (towards the desk), the seat, the near legs and the backrest.
  for (const lx of [462, 502]) s.push(inked(`M${lx} 354h5v18h-5z`, '#a8442a', 1.4));
  s.push(inked('M452 348L514 348L518 358L448 358Z', '#e2603e', 2));
  s.push(path('M456 350H510', { stroke: '#ff9a72', sw: 1.6 }));
  s.push(inked('M448 358H518V363H448Z', '#b8482c', 1.6));
  s.push(inked(blob([[456, 347], [466, 342], [500, 342], [510, 347], [500, 352], [466, 352]]), '#f2c230', 1.6));
  s.push(path('M470 346q12 -3 26 0', { stroke: '#fff0a0', sw: 1.4 }));
  for (const lx of [450, 510]) {
    s.push(inked(`M${lx} 312h7v74h-7z`, '#d8573a', 1.8));
    s.push(line([lx + 2, 316], [lx + 2, 382], '#ff9a72', 1.2, 0.8));
  }
  s.push(inked('M444 306q40 -10 78 0v11q-39 -8 -78 0z', '#d8573a', 2));
  s.push(path('M450 309q34 -7 66 0', { stroke: '#ff9a72', sw: 1.6 }));
  s.push(inked('M457 327h53v6h-53z', '#c84e32', 1.4));
  // A heart cut into the top rail.
  s.push(path('M480 312q-3 -4 0 -5.5q2 -0.6 3 1.2q1 -1.8 3 -1.2q3 1.5 0 5.5l-3 2.5z', { fill: '#7a2a1a', stroke: INK, sw: 0.8 }));
  return box(CHAIR_BOX.x, CHAIR_BOX.y, s.join(''));
}

// ---- the door: open (flat against the wall) or closed; the school bag ----------------------

export const DOOR_BOX = { x: 846, y: 200, w: 114, h: 172 };

/** Door panels between two side-wall x positions. */
function doorLeaf(xa: number, xb: number, knobX: number): string {
  const s: string[] = [];
  const corners = [sidePt(xa, 214), sidePt(xb, 214), sidePt(xb, BR.base), sidePt(xa, BR.base)];
  s.push(inked(poly(corners), DOOR_WOOD, 2.2));
  const lerp = (t: number) => xa + (xb - xa) * t;
  for (const [y0, y1] of [[224, 268], [278, 330]]) {
    const p = [sidePt(lerp(0.18), y0), sidePt(lerp(0.82), y0), sidePt(lerp(0.82), y1), sidePt(lerp(0.18), y1)];
    s.push(path(poly(p), { fill: DOOR_SHADE, stroke: INK, sw: 1.2 }));
    const q = [sidePt(lerp(0.24), y0 + 3), sidePt(lerp(0.76), y0 + 3), sidePt(lerp(0.76), y1 - 3), sidePt(lerp(0.24), y1 - 3)];
    s.push(path(poly(q), { fill: '#c8874a' }));
  }
  s.push(path(`M${sidePt(lerp(0.08), 218)[0]} ${sidePt(lerp(0.08), 218)[1]}L${sidePt(lerp(0.08), 334)[0]} ${sidePt(lerp(0.08), 334)[1]}`, { stroke: '#e0a060', sw: 1.4, opacity: 0.7 }));
  const [kx, ky] = sidePt(knobX, 276);
  s.push(inked(`M${kx - 1.6} ${ky - 6}h3.2v12h-3.2z`, '#c8a040', 1));
  s.push(circle(kx, ky, 3.2, { fill: '#e8c050', stroke: INK, sw: 1.2 }));
  s.push(circle(kx - 1, ky - 1, 0.9, { fill: '#fff4b0' }));
  return s.join('');
}

/** Open: swung right round and lying flat against the side wall (hiding the hook). */
export function doorOpen(): string {
  const { front, leafEnd } = BR.door;
  const s: string[] = [];
  // Its shadow on the wall, and the hinges on the jamb.
  s.push(path(poly([sidePt(front, 214), sidePt(leafEnd + 6, 214), sidePt(leafEnd + 6, BR.base), sidePt(front, BR.base)]), { fill: '#102a2a', opacity: 0.3 }));
  s.push(doorLeaf(front, leafEnd, leafEnd - 6));
  s.push(path(poly([sidePt(leafEnd, 214), sidePt(leafEnd + 3, 213), sidePt(leafEnd + 3, BR.base), sidePt(leafEnd, BR.base)]), { fill: '#e0a060', stroke: INK, sw: 1.2 }));
  for (const yb of [228, 320]) {
    const [hx, hy] = sidePt(front + 1, yb);
    s.push(rect(hx - 2, hy - 4, 4, 8, { fill: '#a8a8b0', stroke: INK, sw: 0.9 }));
  }
  return box(DOOR_BOX.x, DOOR_BOX.y, s.join(''));
}

/** Closed: the leaf fills the doorway. */
export function doorClosed(): string {
  const { back, front } = BR.door;
  return box(DOOR_BOX.x, DOOR_BOX.y, doorLeaf(back, front, back + 6));
}

export const BAG_BOX = { x: 900, y: 256, w: 52, h: 70 };

/** Kit's red school bag on the hook, with an elephant key ring. */
export function schoolBag(): string {
  const [hx, hy] = sidePt(925, 262);
  const s: string[] = [];
  s.push(path(`M${hx - 9} ${hy + 22}q9 -16 18 0`, { stroke: INK, sw: 3.6 }));
  s.push(path(`M${hx - 9} ${hy + 22}q9 -16 18 0`, { stroke: '#8a1a14', sw: 2 }));
  s.push(path(`M${hx - 14} ${hy + 24}l-3 24M${hx + 13} ${hy + 22}l3 26`, { stroke: '#2a2a3a', sw: 2.4 }));
  s.push(inked(wobble([[hx - 15, hy + 20], [hx + 14, hy + 17], [hx + 17, hy + 58], [hx - 15, hy + 60]], { seed: 6, wobble: 1 }), '#d8352a', 2.2));
  s.push(path(`M${hx + 10} ${hy + 19}l3 39h3l-2 -40z`, { fill: '#a3231c' }));
  s.push(inked(`M${hx - 15} ${hy + 20}L${hx + 14} ${hy + 17}L${hx + 15} ${hy + 36}Q${hx} ${hy + 42} ${hx - 15} ${hy + 38}Z`, '#e8483a', 1.8));
  s.push(path(`M${hx - 11} ${hy + 23}l22 -3`, { stroke: '#ff8a6a', sw: 1.4 }));
  s.push(inked(`M${hx - 3} ${hy + 34}h7v7h-7z`, '#e8c050', 1.2));
  s.push(path(`M${hx - 12} ${hy + 52}h26`, { stroke: '#f2f2f2', sw: 1.6, opacity: 0.7 }));
  // The key ring: a tiny grey elephant.
  s.push(path(`M${hx + 4} ${hy + 41}v5`, { stroke: '#c8c8d0', sw: 1 }));
  s.push(path(`M${hx + 1} ${hy + 51}q0 -4 4 -4q3 0 4 3l1 3h-2v-1h-5v1h-2z`, { fill: '#9aa3ad', stroke: INK, sw: 0.7 }));
  return box(BAG_BOX.x, BAG_BOX.y, s.join(''));
}

// ---- light, dust, the alarm's RRRING, the black screen --------------------------------------

/** The golden sunbeam from the window down to the carpet (a FRONT layer, faint). */
export function sunbeam(): string {
  return [
    defs(
      linear('brBeam', 480, 120, 556, 410, [[0, '#ffe9a0', 0.95], [0.6, '#ffd060', 0.8], [1, '#ffb83a', 0.45]]),
      `<filter id="brBeamBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>`
    ),
    path('M420 150L540 112L636 384L476 424Z', { fill: 'url(#brBeam)', extra: 'filter="url(#brBeamBlur)"' }),
    path('M452 140L520 120L590 396L506 412Z', { fill: '#fff4c8', opacity: 0.5, extra: 'filter="url(#brBeamBlur)"' }),
  ].join('');
}

/** Dust motes floating in the sunbeam (an ambient lets them drift). */
export function dust(): string {
  const r = rng(91);
  const s: string[] = [];
  for (let k = 0; k < 34; k++) {
    const t = r();
    const u = r();
    // A point inside the beam quad (bilinear).
    const top: Pt = [420 + (540 - 420) * u, 150 + (112 - 150) * u];
    const bot: Pt = [476 + (636 - 476) * u, 424 + (384 - 424) * u];
    const x = top[0] + (bot[0] - top[0]) * t;
    const y = top[1] + (bot[1] - top[1]) * t;
    s.push(circle(x, y, 0.8 + r() * 1.3, { fill: '#fffbe0', opacity: 0.55 + r() * 0.45 }));
  }
  return s.join('');
}

export const RING_BOX = { x: 520, y: 188, w: 150, h: 64 };

/** RRRING! — the alarm clock's noise, in cartoon letters. */
export function ringText(): string {
  return box(RING_BOX.x, RING_BOX.y, [
    path('M570 238l-10 -8M572 230l-6 -12M600 238l10 -8M598 230l6 -12', { stroke: '#ffffff', sw: 2.4 }),
    text(596, 218, 'RRRING!', { size: 26, fill: '#ffe066', stroke: INK, sw: 5, rotate: -6 }),
  ].join(''));
}

// ---- inventory icons (64×48) -----------------------------------------------------------------

const shadow = (cx: number, rx: number) => ellipse(cx, 42, rx, 3.2, { fill: '#000000', opacity: 0.28 });

/** Kit's mobile phone: a pink case with an elephant sticker. */
function iconPhone(): string {
  return [
    shadow(32, 13),
    group([
      rect(-11, -19, 22, 38, { fill: '#f27aa8', stroke: INK, sw: 2.4 }, 5),
      rect(-8, -15, 16, 26, { fill: '#2a3a5a', stroke: INK, sw: 1.4 }, 2),
      path('M-8 -15h16v8L-8 4Z', { fill: '#4a6a9a' }),
      path('M-4 4q0 -5 4 -5q3 0 4 3l2 0v3h-2v-1h-6v1h-2z', { fill: '#9aa3ad', stroke: INK, sw: 0.7 }),
      circle(0, 15, 2, { fill: '#fbd0e0', stroke: INK, sw: 1 }),
      path('M-7 -12v10', { stroke: '#ffffff', sw: 1.4, opacity: 0.5 }),
    ], 'translate(32 22) rotate(-10)'),
  ].join('');
}

/** Peanut: a little grey head with big pink ears and huge eyes. */
function iconPeanut(): string {
  return [
    shadow(32, 15),
    group([
      inked(blob([[-6, -4], [-17, -9], [-19, 4], [-12, 10], [-6, 6]]), PEANUT_EAR, 1.8),
      inked(blob([[6, -4], [17, -9], [19, 4], [12, 10], [6, 6]]), PEANUT_EAR, 1.8),
      inked(blob([[-10, -6], [-5, -15], [5, -15], [10, -6], [8, 6], [-8, 6]]), PEANUT, 2),
      path('M0 -15q-2 -5 1 -7q0 3 3 2q-2 2 -1 5', { fill: '#3a3438', stroke: INK, sw: 0.9 }),
      circle(-4, -6, 3.4, { fill: '#141018' }),
      circle(4, -6, 3.4, { fill: '#141018' }),
      circle(-5.2, -7.4, 1.2, { fill: '#ffffff' }),
      circle(2.8, -7.4, 1.2, { fill: '#ffffff' }),
      circle(-3, -4.6, 0.6, { fill: '#ffffff' }),
      circle(5, -4.6, 0.6, { fill: '#ffffff' }),
      path('M0 0q1 8 6 9q4 0 3 -4', { stroke: INK, sw: 5 }),
      path('M0 0q1 8 6 9q4 0 3 -4', { stroke: PEANUT, sw: 3 }),
      ellipse(-8, -1, 2, 1.2, { fill: '#f48aa8', opacity: 0.7 }),
      ellipse(8, -1, 2, 1.2, { fill: '#f48aa8', opacity: 0.7 }),
      path('M-7 -11q3 -3 7 -3', { stroke: '#ffffff', sw: 1.2, opacity: 0.8 }),
    ], 'translate(32 24)'),
  ].join('');
}

/** The old chocolate bar in gold paper, one end torn open. */
function iconChocolate(): string {
  return [
    shadow(32, 20),
    group([
      inked('M-22 -8h30v18h-30z', '#e8b830', 2.2),
      path('M-22 -8h30v6h-30z', { fill: '#fff0a0', opacity: 0.7 }),
      path('M-18 6l5 -12M0 8l5 -14', { stroke: '#fff8c0', sw: 1.2, opacity: 0.8 }),
      inked('M8 -8h14v18h-14z', '#6a321a', 2),
      path('M15 -8v18M8 1h14', { stroke: '#4a2010', sw: 1.2 }),
      path('M10 -6h3M17 -6h3', { stroke: '#9a5a3a', sw: 1.2 }),
      path('M8 -8l3 4l-3 3l3 4l-3 3l3 4l-3 0', { fill: '#e8b830', stroke: INK, sw: 1.4 }),
      rect(-15, -4, 16, 10, { fill: '#7a3a1e', stroke: INK, sw: 1 }),
      text(-7, 3.2, 'CHOC', { size: 6, fill: '#f8d870' }),
    ], 'translate(32 24) rotate(-8)'),
  ].join('');
}

/** Kit's school tie: red and yellow diagonal stripes. */
function iconTie(): string {
  const stripes: string[] = [];
  for (let k = -6; k < 8; k++) stripes.push(path(`M${-14 + k * 6} 26l18 -40h3l-18 40z`, { fill: '#f2c230' }));
  return [
    shadow(32, 14),
    group([
      defs(`<clipPath id="iconTieClip"><path d="M-4 -18h8l-1 5l6 22l-9 9l-9 -9l6 -22z"/></clipPath>`),
      path('M-4 -18h8l-1 5l6 22l-9 9l-9 -9l6 -22z', { fill: '#d8352a' }),
      group(stripes, undefined, 'clip-path="url(#iconTieClip)"'),
      path('M-4 -18h8l-1 5l6 22l-9 9l-9 -9l6 -22z', { stroke: INK, sw: 2.2 }),
      path('M-3 -13h6', { stroke: INK, sw: 1.6 }),
      path('M-2 -8l-3 12', { stroke: '#ffffff', sw: 1.2, opacity: 0.45 }),
    ], 'translate(32 22) rotate(-24)'),
  ].join('');
}

export const BEDROOM_ICONS: SvgImageAsset[] = [
  { key: 'icon-phone', width: 64, height: 48, svg: iconPhone() },
  { key: 'icon-peanut', width: 64, height: 48, svg: iconPeanut() },
  { key: 'icon-chocolate', width: 64, height: 48, svg: iconChocolate() },
  { key: 'icon-tie', width: 64, height: 48, svg: iconTie() },
];

// ---- chapter 2: the hatch to the attic (spec §2.6) ----------------------------------------------

/** The hatch in the right ceiling slope: its corners (back left, back right,
 *  front right, front left), foreshortened along the planks. It keeps left
 *  of x 820 above y 44, clear of the DE button in the top right corner
 *  (about x 828–866, y 13–42); its ring sits right of the middle of the
 *  lower edge, so the cord hangs just right of the shelf (x 798). */
export const HATCH: Pt[] = [[763, 1], [818, 17], [810, 58], [755, 43]];
const HATCH_RING: Pt = [796, 50];
const DAD_SKIN = '#f8d2b4';
export type HatchState = 'shut' | 'cracked' | 'open';

/** The hatch layer's box: the hatch, and the pointer hanging from its ring. */
export const HATCH_BOX = { x: 740, y: 0, w: 96, h: 160 };

/** A point between two corners. */
const mix = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** The quad shrunk towards its middle by `k` px (roughly). */
function inset(q: Pt[], k: number): Pt[] {
  const cx = q.reduce((a, p) => a + p[0], 0) / q.length;
  const cy = q.reduce((a, p) => a + p[1], 0) / q.length;
  return q.map(([x, y]) => {
    const d = Math.hypot(x - cx, y - cy);
    return [x + ((cx - x) * k) / d, y + ((cy - y) * k) / d] as Pt;
  });
}

/** Mrs Twigg's pointer: a long wooden stick with a red rubber tip. */
function pointerStick(tip: Pt, end: Pt): string {
  const s: string[] = [];
  s.push(line(tip, end, INK, 6.4));
  s.push(line(tip, end, '#b77a3e', 4));
  s.push(line([tip[0] + 1, tip[1]], [end[0] + 1, end[1]], '#e2aa66', 1.2, 0.8));
  const g = mix(tip, end, 0.82);
  s.push(line(g, end, INK, 7.2));
  s.push(line(g, end, '#2a2a30', 5));
  s.push(circle(tip[0], tip[1], 3.4, { fill: '#d8352a', stroke: INK, sw: 1.2 }));
  return s.join('');
}

/** The hatch: shut (both chapters), cracked with the pointer stuck in its
 *  ring (`hatchHooked`), or open with the attic's warm light (`hatchOpen`). */
export function hatch(state: HatchState): string {
  const s: string[] = [];
  const [A, B, C, D] = HATCH;
  s.push(defs(radial('brHatchGlow', 788, 30, 38, [[0, '#ffd890', 0.95], [0.55, '#c88a40', 0.55], [1, '#3a2010', 0]])));
  // A soft shadow round the frame on the planks.
  s.push(path(poly(inset(HATCH, -5)), { fill: '#3a2010', opacity: 0.22 }));
  // The frame.
  s.push(inked(poly(HATCH), '#6e4022', 2.4));
  s.push(path(`M${A[0]} ${A[1]}L${B[0]} ${B[1]}`, { stroke: '#a8703e', sw: 2, opacity: 0.8 }));
  const inner = inset(HATCH, 6);
  if (state === 'open') {
    // A dark square, warm and dusty inside: the attic's light.
    s.push(inked(poly(inner), '#1c1008', 1.6));
    s.push(path(poly(inner), { fill: 'url(#brHatchGlow)' }));
    // A rafter up there, and specks in the light.
    s.push(line(mix(inner[0], inner[3], 0.3), mix(inner[1], inner[2], 0.3), '#5a3418', 4, 0.8));
    const r = rng(77);
    for (let k = 0; k < 9; k++) {
      const u = 0.12 + r() * 0.76;
      const [x, y] = mix(mix(inner[0], inner[1], u), mix(inner[3], inner[2], u), 0.15 + r() * 0.7);
      s.push(circle(x, y, 0.9 + r(), { fill: '#fff0c0', opacity: 0.7 }));
    }
    // The inside of the frame, lit from above.
    s.push(path(`M${inner[3][0]} ${inner[3][1]}L${inner[2][0]} ${inner[2][1]}`, { stroke: '#e8a860', sw: 2.4 }));
    return box(HATCH_BOX.x, HATCH_BOX.y, s.join(''));
  }
  // The door: pine boards along the depth of the slope.
  const panel = state === 'cracked' ? [inner[0], inner[1], mix(inner[1], inner[2], 0.78), mix(inner[0], inner[3], 0.78)] : inner;
  if (state === 'cracked') {
    // The gap along the lower edge: dark, with a thin warm line of light.
    s.push(inked(poly(inner), '#1c1008', 1.4));
    s.push(line(mix(inner[3], inner[0], 0.12), mix(inner[2], inner[1], 0.12), '#e8a050', 1.4, 0.7));
  }
  s.push(inked(poly(panel), '#d6a466', 1.6));
  for (let k = 1; k < 4; k++) {
    const a = mix(panel[0], panel[1], k / 4);
    const b = mix(panel[3], panel[2], k / 4);
    s.push(line(a, b, '#9a6a36', 1.2));
    s.push(line([a[0] + 1.6, a[1] + 0.4], [b[0] + 1.6, b[1] + 0.4], '#f2c88a', 0.9, 0.6));
  }
  // Light on the back half, shade towards the front.
  s.push(path(poly([panel[0], panel[1], mix(panel[1], panel[2], 0.4), mix(panel[0], panel[3], 0.4)]), { fill: '#fff0c8', opacity: 0.18 }));
  s.push(path(poly([mix(panel[0], panel[3], 0.6), mix(panel[1], panel[2], 0.6), panel[2], panel[3]]), { fill: '#5a3418', opacity: 0.16 }));
  // Two hinges on the back edge.
  for (const t of [0.22, 0.74]) {
    const h = mix(panel[0], panel[1], t);
    s.push(inked(`M${h[0] - 5} ${h[1] - 1.5}l10 3l-0.6 3l-10 -3z`, '#8a8a92', 0.9));
  }
  // The brass ring on the front edge.
  const ring: Pt = state === 'cracked' ? [HATCH_RING[0], HATCH_RING[1] + 3] : HATCH_RING;
  s.push(inked(`M${ring[0] - 4} ${ring[1] - 3}h8v3h-8z`, '#b8862e', 0.9));
  s.push(circle(ring[0], ring[1] + 5, 4.6, { stroke: INK, sw: 3.6 }));
  s.push(circle(ring[0], ring[1] + 5, 4.6, { stroke: '#e8b84a', sw: 1.8 }));
  s.push(path(`M${ring[0] - 3} ${ring[1] + 2.4}a4 4 0 0 1 4 -1.4`, { stroke: '#fff0b0', sw: 0.9 }));
  if (state === 'cracked') s.push(pointerStick([ring[0] + 1, ring[1] + 8], [792, 150]));
  void C;
  void D;
  return box(HATCH_BOX.x, HATCH_BOX.y, s.join(''));
}

/** The cord from the hatch's ring, with a small wooden elephant at its end. */
export const CORD_BOX = { x: 788, y: 50, w: 28, h: 92 };
export function cord(): string {
  const s: string[] = [];
  const string = `M${HATCH_RING[0]} ${HATCH_RING[1] + 9}q-1 24 4 40t5 18`;
  s.push(path(string, { stroke: INK, sw: 2.6 }));
  s.push(path(string, { stroke: '#e8dcc0', sw: 1.2 }));
  // The bead: a wooden elephant, trunk down (drawn at its old spot, moved
  // under the cord's end).
  const bead: string[] = [];
  bead.push(inked('M806 126q0 -8 7 -8q6 0 6 8q0 6 -2 8h-2v-3h-4v3h-3q-2 -2 -2 -8z', '#c8945a', 1.1));
  bead.push(inked('M807 124q-3 4 -1 9q1 2 3 1', '#c8945a', 1));
  bead.push(inked('M812 121q-4 0 -4 4q0 3 3 3q3 -1 3 -4', '#b07a44', 0.9));
  bead.push(circle(810, 123, 0.9, { fill: INK }));
  bead.push(path('M815 120q2 -1 3 1', { stroke: '#e8b880', sw: 0.9 }));
  s.push(group(bead.join(''), 'translate(-7 -2)'));
  return box(CORD_BOX.x, CORD_BOX.y, s.join(''));
}

/** The folding ladder from the open hatch down to the floor in front of the
 *  cupboard: three sections, scuffed rungs (occludes Kit above y 352). */
export const LADDER_BOX = { x: 772, y: 52, w: 74, h: 302 };
export function ladder(): string {
  const s: string[] = [];
  // From the hatch's lower edge down to the floor in front of the cupboard:
  // it widens towards the viewer and leans a little to the right.
  const top = 56;
  const foot = 350;
  const L = (y: number): number => 780 + ((y - top) / (foot - top)) * 2;
  const R = (y: number): number => 806 + ((y - top) / (foot - top)) * 30;
  s.push(ellipse(810, foot + 1, 34, 4, { fill: '#3a2010', opacity: 0.28 }));
  // Rungs first, the rails over their ends.
  for (let k = 0; k < 12; k++) {
    const y = top + 18 + k * 23.6;
    const x0 = L(y) + 2;
    const x1 = R(y) - 2;
    s.push(inked(`M${x0} ${y}H${x1}v4.6H${x0}z`, '#c08550', 1.1));
    s.push(line([x0 + 1, y + 1], [x1 - 1, y + 1], '#ecc08a', 0.9, 0.8));
    // Scuffs where the feet go.
    if (k % 3 !== 1) s.push(path(`M${(x0 + x1) / 2 - 5} ${y + 2.6}h${4 + (k % 4)}`, { stroke: '#7a4a24', sw: 1, opacity: 0.6 }));
  }
  for (const side of [L, R]) {
    const xt = side(top);
    const xb = side(foot);
    s.push(inked(`M${xt - 3} ${top}L${xt + 3} ${top}L${xb + 3.6} ${foot}L${xb - 3.6} ${foot}z`, '#b07038', 1.6));
    s.push(line([xt - 0.6, top + 2], [xb - 0.8, foot - 2], '#e0a868', 1.1, 0.8));
    // The hinges between the three sections, and rubber feet.
    for (const y of [top + (foot - top) / 3, top + ((foot - top) * 2) / 3]) {
      const x = side(y);
      s.push(inked(`M${x - 4.4} ${y - 3}h8.8v6h-8.8z`, '#9a9aa4', 0.9));
      s.push(circle(x, y, 0.9, { fill: INK }));
    }
    s.push(inked(`M${xb - 4.4} ${foot - 4}h8.8v5h-8.8z`, '#3a3a40', 0.9));
  }
  return box(LADDER_BOX.x, LADDER_BOX.y, s.join(''));
}

/** A puff of dust round the hatch (the hatch drops, Dad's song shakes it). */
export const HATCHDUST_BOX = { x: 700, y: 0, w: 200, h: 200 };
export function hatchDust(): string {
  const s: string[] = [];
  const puffs: Array<[number, number, number, number]> = [[790, 64, 32, 15], [760, 86, 22, 12], [822, 90, 24, 12], [786, 114, 18, 10], [748, 54, 16, 9]];
  puffs.forEach(([x, y, rx, ry], k) => {
    s.push(path(puff(x, y, rx, ry, 6, 31 + k), { fill: '#d8ccb4', stroke: '#a89878', sw: 1.2, opacity: 0.75 }));
    s.push(path(puff(x - rx * 0.2, y - ry * 0.25, rx * 0.55, ry * 0.5, 5, 41 + k), { fill: '#f4ecdc', opacity: 0.7 }));
  });
  const r = rng(53);
  for (let k = 0; k < 26; k++) s.push(circle(714 + r() * 150, 36 + r() * 150, 0.8 + r() * 1.6, { fill: '#e8dcc4', opacity: 0.8 }));
  return box(HATCHDUST_BOX.x, HATCHDUST_BOX.y, s.join(''));
}

/** The alarm clock's face in chapter 2: 9:45, or 11:45 after the attic
 *  (the ticking second hand stays on top). */
export function clockC2(h: number, m: number): string {
  const { x, y, r } = CLK;
  const s: string[] = [];
  s.push(circle(x, y, r - 3.4, { fill: '#fffaf0', stroke: INK, sw: 1.2 }));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const r0 = k % 3 ? r - 5.6 : r - 6.6;
    s.push(line([x + Math.sin(a) * r0, y - Math.cos(a) * r0], [x + Math.sin(a) * (r - 4.4), y - Math.cos(a) * (r - 4.4)], INK, k % 3 ? 0.7 : 1.1));
  }
  const hand = (deg: number, len: number, sw: number) => {
    const a = (deg * Math.PI) / 180;
    return line([x, y], [x + Math.sin(a) * len, y - Math.cos(a) * len], INK, sw);
  };
  s.push(hand(((h % 12) + m / 60) * 30, 4.6, 1.8));
  s.push(hand(m * 6, 6.8, 1.3));
  return box(CLOCK_BOX.x, CLOCK_BOX.y, s.join(''));
}

/** Dad's cameo in the doorway (B2's "Bless you!"): up the stairs in his
 *  white bathrobe, a pink shower cap, foam on his ears, the shower head as a
 *  microphone. Two frames: mouth shut, mouth open (he sings). */
export const DADPEEK_BOX = { x: 846, y: 176, w: 66, h: 178 };
export function dadPeek(open: boolean): string {
  const s: string[] = [];
  const cx = 874;
  const cy = 218;
  // The bathrobe: shoulders, the lapels, the belt; the stairs hide his feet.
  s.push(inked(`M${cx - 19} 352q-3 -54 2 -84q3 -16 17 -20q14 4 17 20q5 30 2 84z`, '#f4f4f8', 1.8));
  s.push(path(`M${cx - 16} 352q-2 -50 3 -80`, { stroke: '#c8ccd8', sw: 3, opacity: 0.8 }));
  s.push(path(`M${cx - 7} 248l7 22l7 -22`, { stroke: INK, sw: 1.4, fill: '#e2e2ec' }));
  s.push(path(`M${cx} 270v82`, { stroke: '#b8bccb', sw: 1.2 }));
  s.push(inked(`M${cx - 18} 300q18 4 36 0v6q-18 4 -36 0z`, '#e8e8f0', 1.2));
  s.push(path(`M${cx + 4} 306q2 10 -2 18M${cx + 8} 306q4 9 2 16`, { stroke: INK, sw: 1.2, fill: 'none' }));
  // His left arm hangs; the right one holds the shower head up.
  s.push(inked(`M${cx - 17} 262q-7 20 -4 40l7 1q0 -18 4 -36z`, '#f4f4f8', 1.4));
  s.push(circle(cx - 16, 305, 4.4, { fill: DAD_SKIN, stroke: INK, sw: 1.3 }));
  s.push(inked(`M${cx + 15} 258q12 8 12 22l-8 2q-2 -10 -8 -14z`, '#f4f4f8', 1.4));
  // The head.
  s.push(circle(cx, cy, 15, { fill: DAD_SKIN, stroke: INK, sw: 2 }));
  s.push(path(`M${cx - 15} ${cy + 2}q2 10 10 13`, { stroke: '#dea486', sw: 2, opacity: 0.6 }));
  s.push(inked(`M${cx - 4} ${cy + 14}h8v9h-8z`, DAD_SKIN, 1.2));
  // Foam on his ears.
  for (const ex of [cx - 15, cx + 15]) s.push(path(puff(ex, cy + 2, 6, 5, 5, ex), { fill: '#ffffff', stroke: '#9ab4c8', sw: 1 }));
  // The pink shower cap with its frill.
  s.push(inked(`M${cx - 17} ${cy - 3}q0 -20 17 -20q17 0 17 20q-17 -6 -34 0z`, '#f08ab8', 1.8));
  s.push(path(`M${cx - 17} ${cy - 3}q4 3 8.5 0t8.5 0t8.5 0t8.5 0`, { stroke: INK, sw: 1.4, fill: '#f6a6cc' }));
  s.push(circle(cx - 6, cy - 15, 1.6, { fill: '#ffffff', opacity: 0.8 }));
  // Eyes shut with joy, a big nose, the mouth.
  s.push(path(`M${cx - 9} ${cy + 1}q3 -3 6 0M${cx + 3} ${cy + 1}q3 -3 6 0`, { stroke: INK, sw: 1.4 }));
  s.push(path(`M${cx} ${cy + 2}q4 4 0 6`, { stroke: INK, sw: 1.2 }));
  if (open) s.push(inked(`M${cx - 4} ${cy + 8}q4 -2 8 0q0 6 -4 6q-4 0 -4 -6z`, '#7a2a2a', 1.2));
  else s.push(path(`M${cx - 4} ${cy + 9}q4 3 8 0`, { stroke: INK, sw: 1.4 }));
  // The shower head in his hand, like a microphone, and a note when he sings.
  s.push(path(`M${cx + 23} 282l6 -40`, { stroke: INK, sw: 4.4 }));
  s.push(path(`M${cx + 23} 282l6 -40`, { stroke: '#c8c8d0', sw: 2.4 }));
  s.push(inked(`M${cx + 24} 240a7 4.5 -10 1 1 12 2a7 4.5 -10 1 1 -12 -2z`, '#c8c8d0', 1.2));
  s.push(circle(cx + 24, 280, 5, { fill: DAD_SKIN, stroke: INK, sw: 1.4 }));
  if (open) s.push(path(`M${cx + 36} 226v-10l6 -2v10M${cx + 36} 226a2 1.6 0 1 1 -0.1 0M${cx + 42} 224a2 1.6 0 1 1 -0.1 0`, { stroke: INK, sw: 1.3 }));
  return box(DADPEEK_BOX.x, DADPEEK_BOX.y, s.join(''));
}

// ---- chapter 3 -------------------------------------------------------------------------------

/** Chapter 3 (chapter3-spec.md §2.4): a curly green shoot of the giant
 *  plant hangs down through the open hatch, left of the ladder, with two
 *  leaves and a small yellow note stuck to it. It sways round the hatch's
 *  edge (`TENDRIL3_PIVOT`, an ambient). */
export const TENDRIL3_BOX = { x: 724, y: 30, w: 70, h: 164 };
export const TENDRIL3_PIVOT = { x: 764, y: 40 };
const PLANT = '#4aa84a';
const PLANT_DARK = '#2f7a36';
const PLANT_LIGHT = '#8ee07a';

/** A leaf from its base, `len` long, pointing at `deg` (0 = right, 90 = down). */
function plantLeaf(x: number, y: number, len: number, deg: number): string {
  const w = len * 0.38;
  const d = `M0 0Q${len * 0.45} ${-w} ${len} 0Q${len * 0.45} ${w} 0 0Z`;
  return group(
    [
      inked(d, '#5ac85a', 1.6),
      path(`M0 0Q${len * 0.45} ${w} ${len} 0Q${len * 0.5} ${w * 0.25} 0 0Z`, { fill: PLANT_DARK, opacity: 0.45 }),
      path(`M0 0L${len * 0.9} 0`, { stroke: PLANT_DARK, sw: 1 }),
      path(`M${len * 0.15} ${-w * 0.5}Q${len * 0.45} ${-w * 0.9} ${len * 0.75} ${-w * 0.45}`, { stroke: PLANT_LIGHT, sw: 1.4, opacity: 0.9 }),
    ],
    `translate(${x} ${y}) rotate(${deg})`
  );
}

export function tendril3(): string {
  const s: string[] = [];
  const d = 'M764 36C768 58 752 72 756 96C760 118 744 128 750 148C754 160 762 164 760 174';
  s.push(path(d, { stroke: INK, sw: 8.4 }) + path(d, { stroke: PLANT, sw: 5 }) + group(path(d, { stroke: PLANT_LIGHT, sw: 1.4, opacity: 0.85 }), 'translate(-1.4 0)'));
  // The curl at its end, and a side tendril.
  const curl = 'M760 174c-1 9 -13 10 -14 2c-1 -6 7 -8 9 -3';
  const side = 'M754 104q-14 0 -16 -10q-1 -8 7 -7';
  for (const c of [curl, side]) s.push(path(c, { stroke: INK, sw: 4.2 }) + path(c, { stroke: PLANT, sw: 2.2 }));
  s.push(plantLeaf(757, 86, 26, 150));
  s.push(plantLeaf(752, 140, 24, 30));
  // A small yellow music note, stuck to it.
  s.push(group([
    inked('M0 0v-12q5 2 6 6q-3 -2 -4 -2v8', '#ffd23a', 1.2),
    group(inked('M0 0m-3.6 0a3.6 2.7 0 1 0 7.2 0a3.6 2.7 0 1 0 -7.2 0', '#ffd23a', 1.2), 'translate(-2.6 0) rotate(-20)'),
  ], 'translate(768 128) rotate(10)'));
  return box(TENDRIL3_BOX.x, TENDRIL3_BOX.y, s.join(''));
}

// ---- chapter 4: Monday, four o'clock, rain (chapter4-spec.md §2.2) -----------------------------

/** The rain through the round window (one of the three frames of the `rain4`
 *  anim, drawn in SKY's box): a grey-blue afternoon, wet roofs, streaks and
 *  drops running down the glass. */
function rainSky(f: number): string {
  const s: string[] = [];
  s.push(defs(linear('brRainSky', 0, 52, 0, 212, [[0, '#56677f'], [0.55, '#7d8ea6'], [1, '#a3b0c2']])));
  s.push(rect(400, 52, 160, 160, { fill: 'url(#brRainSky)' }));
  // Heavy clouds.
  s.push(path(puff(436, 66, 54, 18, 6, 31, 0.25), { fill: '#4a5a70' }));
  s.push(path(puff(536, 76, 50, 16, 6, 32, 0.25), { fill: '#52627a' }));
  s.push(path(puff(486, 96, 40, 10, 5, 33, 0.25), { fill: '#64748c', opacity: 0.8 }));
  // The spire and the terraced houses, grey in the rain; one window is lit.
  s.push(path('M462 152L468 112L474 152Z', { fill: '#7a8698', stroke: '#646f82', sw: 1 }));
  s.push(rect(461, 140, 14, 20, { fill: '#7a8698', stroke: '#646f82', sw: 1 }));
  const houses: Array<[number, number, number, number]> = [[398, 26, 10, 152], [424, 22, 12, 147], [446, 30, 8, 158], [476, 24, 13, 150], [500, 28, 10, 155], [528, 34, 12, 149]];
  houses.forEach(([x, w, roof, top], i) => {
    s.push(path(`M${x} ${top + roof}L${x + w / 2} ${top}L${x + w} ${top + roof}V212H${x}Z`, { fill: '#8492a6', stroke: '#667388', sw: 1 }));
    s.push(rect(x + w / 2 - 6, top + roof + 5, 4, 5, { fill: i === 3 ? '#ffd98a' : '#b4c0d0' }));
    s.push(rect(x + w / 2 + 2, top + roof + 5, 4, 5, { fill: '#b4c0d0' }));
  });
  s.push(inked('M400 196L440 172L486 196Z', '#8a5a4e', 1.8));
  s.push(inked('M470 200L520 168L566 200Z', '#7e5046', 1.8));
  s.push(path('M404 194L440 174M474 198L520 170', { stroke: '#c8d4e2', sw: 1.2, opacity: 0.6 }));
  // The rain: slanting streaks, a little further down in each frame.
  const streaks: string[] = [];
  for (let k = 0; k < 34; k++) {
    const x = 398 + ((k * 47) % 172);
    const y = 48 + ((k * 61 + f * 22) % 170);
    const len = 10 + (k % 4) * 3;
    streaks.push(`M${x} ${y}l-3 ${len}`);
  }
  s.push(path(streaks.join(''), { stroke: '#e4ecf6', sw: 1.2, opacity: 0.75 }));
  // The wet ledge, with splashes.
  s.push(inked('M400 196H560V212H400Z', '#a7a39c', 1.8));
  s.push(rect(400, 196, 160, 3, { fill: '#dfe4ea' }));
  for (let k = 0; k < 5; k++) {
    const x = 412 + ((k * 37 + f * 19) % 140);
    s.push(path(`M${x - 4} 195q4 -6 8 0M${x - 1} 192l1 -4`, { stroke: '#eef4fa', sw: 1.1, opacity: 0.85 }));
  }
  // Drops on the glass, each with its trail; they slide down frame by frame.
  const drops: Array<[number, number]> = [[436, 92], [458, 150], [474, 104], [496, 168], [512, 84], [528, 132], [446, 176], [540, 160], [488, 126]];
  for (const [x, y0] of drops) {
    const y = y0 + f * 5;
    s.push(path(`M${x} ${y - 16}q-1 8 0 ${14}`, { stroke: '#d8e4f0', sw: 1.6, opacity: 0.45 }));
    s.push(ellipse(x, y, 2.6, 3.4, { fill: '#cddbea', stroke: '#5d6e86', sw: 0.8, opacity: 0.9 }));
    s.push(circle(x - 0.8, y - 1.2, 0.9, { fill: '#ffffff' }));
  }
  return box(SKY.x, SKY.y, s.join(''));
}

export const RAIN4_FRAMES: SvgImageAsset[] = [0, 1, 2].map((f) => ({
  key: `bedroom-rain4-${f}`,
  width: SKY.w,
  height: SKY.h,
  svg: rainSky(f),
}));

/** A heart-shaped leaf on its stalk at (x, y), pointing `deg` (0 = right). */
function heartLeaf(x: number, y: number, len: number, deg: number): string {
  const L = len;
  const d = `M0 0C${-L * 0.15} ${-L * 0.62} ${L * 0.62} ${-L * 0.66} ${L} 0C${L * 0.62} ${L * 0.66} ${-L * 0.15} ${L * 0.62} 0 0Z`;
  return group(
    [
      inked(d, '#56c256', 1.5),
      path(`M0 0C${-L * 0.1} ${L * 0.5} ${L * 0.6} ${L * 0.6} ${L} 0Z`, { fill: PLANT_DARK, opacity: 0.4 }),
      path(`M1 0L${L * 0.86} 0`, { stroke: PLANT_DARK, sw: 1 }),
      path(`M${L * 0.18} ${-L * 0.3}Q${L * 0.42} ${-L * 0.5} ${L * 0.7} ${-L * 0.28}`, { stroke: PLANT_LIGHT, sw: 1.3, opacity: 0.9 }),
      circle(L * 0.55, -L * 0.18, 1.4, { fill: '#eaf6ff', opacity: 0.9 }),
    ],
    `translate(${x} ${y}) rotate(${deg})`
  );
}

/** The roof plant's shoot outside the round window (Layer.BEHIND: only the
 *  glass shows it), with three heart-shaped leaves; an ambient sways it
 *  round its top (`SHOOT4_PIVOT`). It foreshadows the kitchen's leaf. */
export const SHOOT4_BOX = { x: 466, y: 40, w: 92, h: 172 };
export const SHOOT4_PIVOT = { x: 508, y: 42 };

export function shoot4(): string {
  const s: string[] = [];
  const d = 'M508 40C513 66 497 84 503 108C509 132 493 146 499 168C503 182 515 188 512 202';
  s.push(path(d, { stroke: INK, sw: 7.4 }) + path(d, { stroke: PLANT, sw: 4.4 }) + group(path(d, { stroke: PLANT_LIGHT, sw: 1.2, opacity: 0.85 }), 'translate(-1.2 0)'));
  const curl = 'M512 202c1 8 -10 10 -11 3c0 -5 6 -6 7 -2';
  const side = 'M501 120q-14 2 -17 -8q-1 -7 6 -6';
  for (const c of [curl, side]) s.push(path(c, { stroke: INK, sw: 3.8 }) + path(c, { stroke: PLANT, sw: 2 }));
  s.push(heartLeaf(505, 84, 22, -24));
  s.push(heartLeaf(500, 140, 24, 204));
  s.push(heartLeaf(506, 182, 19, -12));
  // Raindrops hanging from it.
  for (const [x, y] of [[528, 92], [478, 150], [524, 188]] as Pt[]) s.push(ellipse(x, y, 1.8, 2.6, { fill: '#dce8f4', stroke: '#5d6e86', sw: 0.6 }));
  return box(SHOOT4_BOX.x, SHOOT4_BOX.y, s.join(''));
}

/** The parcel from India on the desk (closed, or open with its flaps up):
 *  `parcel4` (Layer.BEHIND) and, once open, `parcelFront4` (an occluder
 *  over tiny Grandpa's feet: he stands IN the straw, at `PARCEL_TOP`). */
export const PARCEL_BOX = { x: 432, y: 192, w: 136, h: 116 };
/** Where tiny Grandpa stands in the open parcel (his feet; c4.ts places him there). */
export const PARCEL_TOP = { x: 500, y: 236 };
/** The open parcel's front: drawn over Grandpa (feet y 236). */
export const PARCEL_FRONT_DEPTH = 240;
const CARD = '#c8955a';
const CARD_TOP = '#ddb07a';
const CARD_SHADE = '#9c6a3a';
const STRING = '#f2e6c8';

/** The parcel's front panel (455–545 × 246–302) with its labels, stamps and air holes. */
function parcelFront(): string {
  const s: string[] = [];
  s.push(ellipse(500, 303, 52, 3.4, { fill: '#2a1a18', opacity: 0.35 }));
  s.push(inked('M455 246H545V302H455Z', CARD, 2.2));
  s.push(path('M530 246H545V302H530Z', { fill: CARD_SHADE, opacity: 0.45 }));
  s.push(rect(455, 296, 90, 6, { fill: CARD_SHADE, opacity: 0.35 }));
  s.push(path('M458 250h84', { stroke: '#e8c08a', sw: 1.4, opacity: 0.8 }));
  // "THIS WAY UP", with its arrow.
  s.push(inked('M459 254h36v14h-36z', '#fffaf0', 1));
  s.push(path('M463.5 266v-9M461 259.5l2.5 -3l2.5 3', { stroke: '#c8302a', sw: 1.4 }));
  s.push(fitText(481.5, 260, 'THIS WAY', 4.8, '#c8302a', 24));
  s.push(fitText(481.5, 266, 'UP', 5.4, '#c8302a', 9));
  // FIRST CLASS.
  s.push(inked('M459 272h34v8h-34z', '#3a6ec8', 0.8));
  s.push(fitText(476, 278.2, 'FIRST CLASS', 4.6, '#ffffff', 30));
  // AIR HOLES – DON'T CLOSE!
  s.push(inked('M459 284h40v12h-40z', '#f7d86a', 0.8));
  s.push(fitText(479, 289.2, 'AIR HOLES –', 4.1, '#c8302a', 34));
  s.push(fitText(479, 294.2, "DON'T CLOSE!", 4.1, '#c8302a', 35));
  // Two stamps: INDIA, and an elephant.
  s.push(rect(506, 254, 15, 13, { fill: '#fffaf0', stroke: '#a89a80', sw: 0.8, extra: 'stroke-dasharray="1 1"' }));
  s.push(rect(508, 256, 11, 9, { fill: '#f29a2a' }));
  s.push(fitText(513.5, 262.4, 'INDIA', 3.4, '#5a1a10', 9.5));
  s.push(rect(524, 254, 16, 14, { fill: '#fffaf0', stroke: '#a89a80', sw: 0.8, extra: 'stroke-dasharray="1 1"' }));
  s.push(rect(526, 256, 12, 10, { fill: '#d8433a' }));
  s.push(path('M528 264q0 -5 4 -5q4 0 5 3l0 2h-1v-1.5h-2v1.5h-1v-1.5h-3v1.5z', { fill: '#f7e0b0' }));
  s.push(path('M536.5 261.5q2 1 1.5 3', { stroke: '#f7e0b0', sw: 0.8 }));
  s.push(path('M531 253l14 9', { stroke: '#4a4a5a', sw: 0.6, opacity: 0.7 }));
  // Six air holes, straw poking out.
  for (const y of [278, 290]) {
    for (const x of [512, 524, 536]) {
      s.push(circle(x, y, 2.8, { fill: '#2e1a10', stroke: INK, sw: 0.9 }));
      s.push(path(`M${x - 1} ${y}l-2 -3M${x + 1} ${y + 0.5}l3 -2`, { stroke: '#e8c050', sw: 0.9 }));
    }
  }
  return s.join('');
}

/** Straw bits (seeded) in the open parcel, between y0 and y1. */
function strawBits(seed: number, y0: number, y1: number, count: number): string {
  const r = rng(seed);
  const bits: string[] = [];
  for (let k = 0; k < count; k++) {
    const x = 461 + r() * 80;
    const y = y0 + r() * (y1 - y0);
    const a = -0.9 - r() * 1.3;
    bits.push(`M${n1(x)} ${n1(y)}l${n1(Math.cos(a) * (6 + r() * 6))} ${n1(Math.sin(a) * (5 + r() * 5))}`);
  }
  return path(bits.join(''), { stroke: '#a8822a', sw: 1.8 }) + path(bits.join(''), { stroke: '#f2cc5a', sw: 1 });
}

export function parcel4(open: boolean): string {
  const s: string[] = [];
  if (!open) {
    s.push(parcelFront());
    s.push(inked('M459 232H541L545 246H455Z', CARD_TOP, 2));
    s.push(path('M492 232h16l1 14h-18z', { fill: '#b98a4e', opacity: 0.6 }));
    // The string, tied in a cross with a bow on top.
    s.push(path('M500 232V302M457 239H543', { stroke: INK, sw: 2.2 }));
    s.push(path('M500 232V302M457 239H543', { stroke: STRING, sw: 1.2 }));
    s.push(path('M500 238q-8 -8 -9 -2q1 4 9 2q8 -8 9 -2q-1 4 -9 2', { fill: STRING, stroke: INK, sw: 1 }));
    s.push(path('M500 239l-4 7M500 239l5 6', { stroke: STRING, sw: 1.1 }));
  } else {
    // The back flap and the side flaps, up.
    s.push(inked('M462 232H538L534 198H466Z', '#d6a66e', 1.8));
    s.push(path('M470 204h60', { stroke: '#b98a4e', sw: 1, opacity: 0.6 }));
    s.push(inked('M459 232L455 246L436 230L443 214Z', CARD_TOP, 1.8));
    s.push(inked('M541 232L545 246L564 230L557 214Z', '#cf9f66', 1.8));
    // Inside: dark, full of straw, with a tiny deckchair and a tiny suitcase.
    s.push(inked('M459 232H541L545 246H455Z', '#4a2e18', 2));
    s.push(strawBits(77, 232, 240, 18));
    s.push(path(puff(500, 236, 36, 3, 9, 78, 0.35), { fill: '#d8ae3a', stroke: '#8a6a20', sw: 0.8 }));
    // The deckchair (a matchbox big), striped, at the back left.
    s.push(path('M466 238l6 -12M478 238l-3 -9M466 230h12', { stroke: '#7a4a24', sw: 1.4 }));
    s.push(path('M468 233l5 -8l4 1l-3 9z', { fill: '#d8433a', stroke: INK, sw: 0.7 }));
    s.push(path('M470 230l4 0.6M469 233l5 0.6', { stroke: '#ffffff', sw: 1 }));
    // The suitcase (a sugar cube big), with a sticker.
    s.push(inked('M526 238v-8h10v8z', '#8a5a2a', 1));
    s.push(path('M529 230q2 -3 4 0', { stroke: INK, sw: 0.9 }));
    s.push(circle(531, 234.5, 1.6, { fill: '#f2c230' }));
  }
  return box(PARCEL_BOX.x, PARCEL_BOX.y, s.join(''));
}

/** The open parcel's front, over tiny Grandpa's feet (depth `PARCEL_FRONT_DEPTH`). */
export function parcelFront4(): string {
  const s: string[] = [];
  s.push(parcelFront());
  // The straw in front of him, spilling over the front edge.
  s.push(path(puff(500, 244, 44, 4, 11, 79, 0.4), { fill: '#e8be4a', stroke: '#8a6a20', sw: 0.9 }));
  s.push(strawBits(80, 238, 248, 16));
  // The front flap, folded down; the cut string hangs at the sides.
  s.push(inked('M455 246H545L549 254H451Z', '#e3b984', 1.6));
  s.push(path('M455 248q-6 8 -2 16M545 248q7 6 4 14', { stroke: STRING, sw: 1.2 }));
  return box(PARCEL_BOX.x, PARCEL_BOX.y, s.join(''));
}

/** Straw puffing up out of the parcel as it bursts open (S2, transient). */
export const STRAW_BOX = { x: 440, y: 186, w: 120, h: 76 };
export function straw4(): string {
  const r = rng(88);
  const bits: string[] = [];
  for (let k = 0; k < 30; k++) {
    const a = Math.PI + r() * Math.PI;
    const d = 16 + r() * 34;
    const x = 500 + Math.cos(a) * d;
    const y = 244 + Math.sin(a) * d * 0.9;
    const b = r() * Math.PI;
    bits.push(`M${n1(x)} ${n1(y)}l${n1(Math.cos(b) * 7)} ${n1(Math.sin(b) * 7)}`);
  }
  return box(STRAW_BOX.x, STRAW_BOX.y, [path(bits.join(''), { stroke: '#8a6a20', sw: 2.4 }), path(bits.join(''), { stroke: '#f2cc5a', sw: 1.3 })].join(''));
}

/** The elephant lamp on its side at the foot of the bed (`c4Lamp`, depth
 *  421), shining into the gap under the bed. */
export const FLOORLAMP_BOX = { x: 178, y: 384, w: 104, h: 48 };
export function floorLamp4(): string {
  const s: string[] = [];
  s.push(ellipse(234, 425, 40, 4, { fill: '#2a1a18', opacity: 0.35 }));
  s.push(glow('brFloorGlow', 196, 412, 24, '#fff2b0', 0.85));
  // The base, on its edge, and the cable's end.
  s.push(path('M272 416q10 2 6 10', { stroke: INK, sw: 3 }));
  s.push(path('M272 416q10 2 6 10', { stroke: '#3a3a44', sw: 1.6 }));
  s.push(inked('M262 403q9 0 9 11q0 11 -9 11q-4 0 -4 -11q0 -11 4 -11z', '#2f7f3f', 1.6));
  s.push(path('M265 406q3 8 0 16', { stroke: '#5ac068', sw: 1.2, opacity: 0.8 }));
  // The elephant, lying on its side: legs to the front, the ear up.
  s.push(inked(blob([[230, 405], [244, 398], [258, 402], [262, 414], [250, 422], [234, 421]]), '#4fae5a', 1.8));
  s.push(path('M236 418q12 6 24 -2', { stroke: '#2f7f3f', sw: 3, opacity: 0.5 }));
  for (const x of [240, 252]) s.push(inked(`M${x} 419h6v6q-3 2 -6 0z`, '#4fae5a', 1.2));
  s.push(inked(blob([[234, 398], [246, 394], [250, 404], [240, 410], [232, 406]]), '#8ad890', 1.4));
  s.push(circle(231, 408, 1.5, { fill: INK }));
  s.push(path('M227 406q-2 -2 -1 -5', { stroke: INK, sw: 1 }));
  // The trunk holds the shade; its mouth points into the gap.
  const trunk = 'M229 411q-6 2 -12 -1';
  s.push(path(trunk, { stroke: INK, sw: 6.4 }));
  s.push(path(trunk, { stroke: '#4fae5a', sw: 3.8 }));
  s.push(inked('M216 401L199 404L199 420L216 421Z', '#f2c230', 1.8));
  s.push(path('M214 403l-12 2.4', { stroke: '#fff4b0', sw: 1.3 }));
  s.push(ellipse(199, 412, 2.8, 8, { fill: '#fff4c8', stroke: INK, sw: 1.2 }));
  return box(FLOORLAMP_BOX.x, FLOORLAMP_BOX.y, s.join(''));
}

/** The lamp's cable, from the floor lamp back to the desk (Layer.BEHIND: Kit walks over it). */
export const CABLE_BOX = { x: 262, y: 340, w: 118, h: 96 };
export function cable4(): string {
  const d = 'M276 424C300 434 318 430 334 420C352 408 360 394 364 378C366 368 366 360 368 352';
  return box(CABLE_BOX.x, CABLE_BOX.y, [path(d, { stroke: INK, sw: 3.2 }), path(d, { stroke: '#3a3a44', sw: 1.6 }), path('M364 352h8v-4h-8z', { fill: '#efe8dc', stroke: INK, sw: 1 })].join(''));
}

/** The lamp's warm cone into the gap under the bed (`c4Lamp`, Layer.BEHIND). */
export const LIGHTCONE_BOX = { x: 0, y: 340, w: 232, h: 100 };
export function lightCone4(): string {
  return box(LIGHTCONE_BOX.x, LIGHTCONE_BOX.y, [
    defs(linear('brCone4', 200, 0, 14, 0, [[0, '#fff2b0', 0.7], [0.5, '#ffd77a', 0.38], [1, '#ffcf6a', 0.08]])),
    path('M200 404L200 420L16 397L16 361Z', { fill: 'url(#brCone4)' }),
    glow('brGapPool', 110, 389, 96, '#ffe08a', 0.5, 7),
    glow('brFloorPool', 196, 426, 44, '#ffe7a0', 0.4, 8),
  ].join(''));
}

/** The dark under the bed, before the lamp (Layer.BEHIND). */
export const UNDERDARK_BOX = { x: 14, y: 358, w: 216, h: 38 };
export function underDark4(): string {
  return box(UNDERDARK_BOX.x, UNDERDARK_BOX.y, [
    defs(linear('brDark4', 0, 362, 0, 394, [[0, '#04030a', 0.85], [1, '#0a0812', 0.5]])),
    rect(20, 362, 206, 32, { fill: 'url(#brDark4)' }),
  ].join(''));
}

/** The tutorial's fat yellow arrow, pointing up at a portrait (centre x `cx`). */
export const arrow4Box = (cx: number) => ({ x: cx - 22, y: 52, w: 44, h: 48 });
export function arrow4(cx: number): string {
  const b = arrow4Box(cx);
  const d = `M${cx} 58L${cx + 16} 76H${cx + 7}V94H${cx - 7}V76H${cx - 16}Z`;
  return box(b.x, b.y, [path(d, { fill: '#1e1424', opacity: 0.3, extra: 'transform="translate(2 2)"' }), inked(d, '#ffd23a', 2.6), path(`M${cx - 3} 92V76M${cx - 2} 70l-6 6`, { stroke: '#fff4b0', sw: 1.6 })].join(''));
}

/** D1 "IN the bed": Peanut under the patchwork quilt, a lump that rises and falls (transient). */
export const DUVET_BOX = { x: 10, y: 290, w: 104, h: 42 };
export function duvetLump4(): string {
  const s: string[] = [];
  const lump = puff(64, 318, 38, 12, 6, 41, 0.12);
  s.push(defs(`<clipPath id="brLump4"><path d="${lump}"/></clipPath>`));
  // The quilt's patches bulge over his back; pale stitches between them.
  const p: string[] = [];
  const rows = [300, 312, 322, 336];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      const x = 12 + col * 22 + (row % 2) * 8;
      p.push(path(`M${x} ${rows[row] + 3}q11 -6 22 0V${rows[row + 1] + 3}q-11 -6 -22 0Z`, { fill: QUILT[(col + row * 2 + 1) % 6] }));
    }
    if (row) p.push(path(`M12 ${rows[row] + 3}q52 -10 104 0`, { stroke: '#fff4dc', sw: 1, opacity: 0.8, extra: 'stroke-dasharray="3 2"' }));
  }
  // Folds, pulled in at the bottom; light on top.
  p.push(path('M34 332q2 -10 12 -14M62 334q-1 -9 4 -13M92 332q0 -9 -9 -13', { stroke: '#2a1a40', sw: 2.4, opacity: 0.35 }));
  p.push(path('M26 330q38 10 78 -1', { stroke: '#2a1a40', sw: 6, opacity: 0.25 }));
  p.push(path('M48 310q12 -6 28 -3', { stroke: '#ffffff', sw: 2.4, opacity: 0.45 }));
  s.push(group(p, undefined, 'clip-path="url(#brLump4)"'));
  s.push(path(lump, { stroke: INK, sw: 2 }));
  // The tip of a grey trunk, peeking out at the pillow end.
  s.push(inked('M28 318q-8 -2 -9 -8q-2 -3 -4 0q0 9 11 11z', PEANUT, 1.2));
  return box(DUVET_BOX.x, DUVET_BOX.y, s.join(''));
}

/** S3: Kit's phone skidding from her pocket under the bed (transient): pink, as in the inventory and under the bed. */
export const SKID_BOX = { x: 500, y: 386, w: 34, h: 16 };
export function skid4(): string {
  return box(SKID_BOX.x, SKID_BOX.y, [
    path('M520 392h12M522 397h10', { stroke: '#fffaf0', sw: 1.4, opacity: 0.8 }),
    inked('M502 390h16v9h-16z', '#f27aa8', 1.2),
    rect(504, 391.5, 12, 6, { fill: '#4a6a9a' }),
    path('M505 393l4 -1', { stroke: '#ffffff', sw: 1 }),
  ].join(''));
}

/** S33 in the bedroom: Seven's giant shadow on the wall above the bed,
 *  thrown by the floor lamp (transient); `wave` raises one paw. */
export const SHADOW4_BOX = { x: 8, y: 54, w: 244, h: 264 };
export function sevenShadow4(wave: boolean): string {
  const s: string[] = [];
  const C = '#07050d';
  // A mouse sitting up, 260 px tall: ears, head, body, tail.
  s.push(circle(84, 92, 30, { fill: C }));
  s.push(circle(176, 96, 28, { fill: C }));
  s.push(path(blob([[96, 104], [130, 84], [166, 104], [176, 140], [160, 172], [104, 172], [86, 140]]), { fill: C }));
  s.push(path('M150 150l40 -4M150 156l38 6M112 150l-40 -4M112 156l-38 6', { stroke: C, sw: 2 }));
  s.push(path(blob([[100, 166], [160, 166], [192, 220], [196, 280], [178, 314], [82, 314], [62, 280], [70, 220]]), { fill: C }));
  s.push(path('M178 300C226 300 240 260 232 226C226 200 238 182 246 176', { stroke: C, sw: 9 }));
  // The paws: up and scary, or one waving.
  s.push(path('M96 206C78 196 66 176 62 160l-6 -6M62 160l-8 2M62 160l2 -9', { stroke: C, sw: 12 }));
  s.push(wave ? path('M164 204C186 186 196 160 200 132l2 -9M200 132l8 -4M200 132l-7 -4', { stroke: C, sw: 12 }) : path('M164 206C182 196 194 176 198 160l6 -6M198 160l8 2M198 160l-2 -9', { stroke: C, sw: 12 }));
  return box(SHADOW4_BOX.x, SHADOW4_BOX.y, s.join(''));
}

/** A grey rain light over the whole room (Layer.FRONT: on the actors too),
 *  brightest by the window. */
export function rainTint4(): string {
  return [
    defs(radial('brRainTint', 480, 140, 640, [[0, '#a8bcd8', 0.04], [0.3, '#2a3a58', 0.12], [1, '#121a30', 0.3]], 520)),
    rect(0, 0, BR.w, BR.h, { fill: 'url(#brRainTint)' }),
  ].join('');
}

/** A blue glass marble (centre cx, cy; radius r), with its highlight. */
export function marbleArt(cx: number, cy: number, r: number, id = 'marbleG'): string {
  return [
    defs(radial(id, cx - r * 0.35, cy - r * 0.4, r * 1.3, [[0, '#bfe6ff'], [0.35, '#3d8fe0'], [0.8, '#1a4fa8'], [1, '#0e2f70']])),
    circle(cx, cy, r, { fill: `url(#${id})`, stroke: INK, sw: Math.max(1, r * 0.14) }),
    path(`M${cx - r * 0.55} ${cy + r * 0.1}q${r * 0.5} ${r * 0.55} ${r * 1.1} ${r * 0.1}`, { stroke: '#7fc4ff', sw: Math.max(0.8, r * 0.12), opacity: 0.8 }),
    ellipse(cx - r * 0.38, cy - r * 0.42, r * 0.28, r * 0.18, { fill: '#ffffff', opacity: 0.95 }),
  ].join('');
}

/** S21 in the bedroom: the marble rolling into the mouse hole (transient). */
export const MARBLE4_BOX = { x: 300, y: 330, w: 20, h: 20 };
export function marble4(): string {
  return box(MARBLE4_BOX.x, MARBLE4_BOX.y, marbleArt(310, 340, 6, 'brMarble4'));
}

/** S18 in the bedroom: dust puffing out of the mouse hole (transient). */
export const HOLEDUST4_BOX = { x: 226, y: 280, w: 120, h: 84 };
export function holeDust4(): string {
  const s: string[] = [];
  s.push(path(puff(286, 330, 44, 18, 9, 91, 0.35), { fill: '#d9cfc2', stroke: '#8a7f74', sw: 1.4, opacity: 0.9 }));
  s.push(path(puff(262, 312, 18, 10, 6, 92, 0.3), { fill: '#e6ddd1', stroke: '#8a7f74', sw: 1.1, opacity: 0.85 }));
  s.push(path(puff(314, 306, 16, 9, 6, 93, 0.3), { fill: '#e6ddd1', stroke: '#8a7f74', sw: 1.1, opacity: 0.85 }));
  for (const [x, y] of [[240, 300], [330, 292], [300, 286], [252, 344], [336, 340]] as Pt[]) s.push(circle(x, y, 2.4, { fill: '#cfc4b6', stroke: '#8a7f74', sw: 0.8 }));
  return box(HOLEDUST4_BOX.x, HOLEDUST4_BOX.y, s.join(''));
}
