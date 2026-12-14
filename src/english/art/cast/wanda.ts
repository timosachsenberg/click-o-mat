import type { ActorVariant, SvgActorAsset } from '../../../engine/types';
import { INK, blob, circle, ellipse, group, path, rect, type Pt } from '../../../game/art/toon';
import { mouseRider } from './mouse';
import { OUT, P, clipped, dirOf, eye, far, idsFor, ik, limb, mitt, r1, seg, shaded, toward, walkFront, walkSide, type LegJ } from './people';

/**
 * Wanda Winter, 11, the new girl from Hamburg: a kid puppet (big head, short
 * limbs), a little taller and thinner than Kit. Two long blond plaits, pale
 * skin, a shy smile; the Hilltop uniform (navy blazer with the sun badge,
 * a red-and-yellow tie knotted a bit too tight, grey trousers, black shoes)
 * and a calculator on a string round her neck.
 *  - `wanda`: standing; idle (holding her calculator, toes turned in),
 *    walk, talk (fiddling with a plait).
 *  - `wanda-sit`: seated on the canteen bench, no bench drawn — the seat top
 *    is `SEAT` px above the frame bottom, her feet dangle above the floor;
 *    idle swings her legs (8 frames, one blink), talk seated, walk = idle,
 *    and `sip` (sipping from a juice box, 2 frames) for an ambient.
 *  - `wanda-mouse` (chapter 2): standing, as `wanda`, with Number Seven — the
 *    mouse from chapter 1 (`mouseRider()` in mouse.ts) — sitting on top of
 *    her head between the plaits, holding on to her hair. The frame is
 *    `MOUSE_ROOM` px taller (feet still at the bottom centre), so the
 *    actor's `headroom` grows by as much while she wears him.
 */

const W = 64;
const H = 120;
const CX = 32;
const SOLE = 118;
const ANKLE = SOLE - 4;
// Kid proportions next to Kit: a big head (HEAD_K), a short body and short
// limbs — she is only a little taller than Kit, her eyes just above Kit's.
const THIGH = 13.6;
const SHIN = 13.6;
const TORSO = 28;
const UPPER = 11.6;
const FORE = 10.6;
/** The head (drawn at 1:1 in its own coordinates) is scaled up by this. */
const HEAD_K = 1.2;
/** The blazer shapes are drawn for a 34 px torso and squashed to TORSO. */
const TORSO_K = TORSO / 34;
/** Seated she slumps a little (shy, and so she rises when she stands up):
 *  the torso is squashed a bit more. */
const SIT_SLUMP = 0.86;
const torsoK = (p: WPose): number => TORSO_K * (p.sit ? SIT_SLUMP : 1);
const torsoLen = (p: WPose): number => TORSO * (p.sit ? SIT_SLUMP : 1);

/** `wanda-mouse`: the extra frame height above her head for the mouse. */
export const MOUSE_ROOM = 16;
/** Number Seven's size on her head: frame px per mouse design unit (his ears
 *  span a little less than half her head's width). Chapter 1 draws him at
 *  about 0.56 of her frame units (the `mouse` actor, the lap mouse in the
 *  classroom); a bit smaller here, so he sits on her head, not over it. */
const MOUSE_K = 0.42;
/** His ink lines, thickened to match the `mouse` actor's at this size. */
const MOUSE_LW = 1.3;
/** Where he sits, in head units (before HEAD_K), per view: on top of her
 *  head, between the plaits. */
const MOUSE_SEAT: Record<View, Pt> = { front: [0, -19.4], side: [-2.2, -19], back: [0, -20.4] };

/** The seated frame is shorter; its bottom is the floor. */
const H_SIT = 114;
const SOLE_SIT = 112;
/** Seat top above the frame bottom (the bench is the room's). */
const SEAT = 30;

const SKIN = '#fde6d8';
const SKIN_SH = '#e7b9a4';
const CHEEK = '#f49aa6';
const HAIR = '#f1d36b';
const HAIR_SH = '#c9a43c';
const HAIR_HI = '#fff2b0';
const BLAZER = '#2b3a67';
const BLAZER_SH = '#1c2748';
const BLAZER_HI = '#40538a';
const SHIRT = '#fbfbf6';
const TIE_R = '#d8352a';
const TIE_Y = '#f6c624';
const TROUSERS = '#8a8f98';
const TROUSERS_SH = '#6c717a';
const SHOE = '#24202c';
const BADGE_R = '#d8352a';
const BADGE_Y = '#f6c624';
const CALC = '#4a5262';
const CALC_SH = '#2e3440';
const LCD = '#bfe6a8';
const IRIS = '#4a8ad8';

type View = 'front' | 'back' | 'side';
type WMouth = 'shy' | 'a' | 'o' | 'grin' | 'sip';

interface WPose {
  hip: Pt;
  legs: [LegJ, LegJ];
  /** Seated: thighs run forward (side) / toward the viewer (front). */
  sit: boolean;
  /** Front seated: how far each foot is swung toward the viewer (-1…1). */
  swing: [number, number];
  breath: number;
  /** Side: [far, near]; front/back: [screen-left, screen-right]. */
  hands: [Pt, Pt];
  /** What the hands do: hold the calculator, fiddle with a plait, a juice box. */
  grip: 'calc' | 'plait' | 'gesture' | 'lap' | 'juice' | 'swing';
  mouth: WMouth;
  blink: boolean;
  look: Pt;
  tilt: number;
  headDy: number;
  /** Plait and calculator sway (px). */
  sway: number;
  toesIn: boolean;
}

// ---- small parts -------------------------------------------------------------------

/** A plait: woven lobes down a gentle curve (scalloped outline, a crease
 *  across each lobe), a red band and a tuft at the end. */
function plait(top: Pt, bottom: Pt, bend: number, lobes: number, w = 3.1): string {
  const ctrl: Pt = [(top[0] + bottom[0]) / 2 + bend, (top[1] + bottom[1]) / 2];
  const at = (t: number): Pt => [
    (1 - t) * (1 - t) * top[0] + 2 * (1 - t) * t * ctrl[0] + t * t * bottom[0],
    (1 - t) * (1 - t) * top[1] + 2 * (1 - t) * t * ctrl[1] + t * t * bottom[1],
  ];
  const len = Math.hypot(bottom[0] - top[0], bottom[1] - top[1]);
  const ry = (len / lobes) * 0.66;
  const lobe = Array.from({ length: lobes }, (_, i) => {
    const t = (i + 0.55) / lobes;
    const a = dirOf(at(Math.max(0, t - 0.05)), at(Math.min(1, t + 0.05)));
    const c = toward(at(t), a + Math.PI / 2, i % 2 ? 0.7 : -0.7);
    return { c, a, deg: r1((a * 180) / Math.PI - 90) };
  });
  let ink = '';
  let fill = '';
  let marks = '';
  for (const [i, l] of lobe.entries()) {
    ink += ellipse(l.c[0], l.c[1], w + OUT, ry + OUT, { fill: INK, extra: `transform="rotate(${l.deg} ${P(l.c)})"` });
    fill += ellipse(l.c[0], l.c[1], w, ry, { fill: HAIR, extra: `transform="rotate(${l.deg} ${P(l.c)})"` });
    const sd = i % 2 ? 1 : -1;
    const n = l.a + Math.PI / 2;
    const p0 = toward(toward(l.c, n, sd * w * 0.95), l.a, -ry * 0.55);
    const p1 = toward(toward(l.c, n, -sd * w * 0.7), l.a, ry * 0.75);
    marks += path(`M${P(p0)}Q${P(toward(l.c, l.a, ry * 0.25))} ${P(p1)}`, { stroke: HAIR_SH, sw: 1.1 });
    marks += path(`M${P(toward(toward(l.c, n, -sd * w * 0.5), l.a, -ry * 0.45))}l${r1(Math.cos(l.a) * 1.6)} ${r1(Math.sin(l.a) * 1.6)}`, { stroke: HAIR_HI, sw: 1 });
  }
  let s = ink + fill + marks;
  const end = at(1);
  const a = dirOf(at(0.95), end);
  const band = toward(end, a, 0.6);
  s += group(
    path('M-1.6 0Q-3.6 4.4 -2.4 6.6L0 5.2L2.4 6.6Q3.6 4.4 1.6 0Z', { fill: HAIR, stroke: INK, sw: 1.1 }) + path('M-0.6 2.6L-1 5.6M0.8 2.4L1 5.4', { stroke: HAIR_SH, sw: 0.7 }),
    `translate(${P(band)}) rotate(${r1((a * 180) / Math.PI - 90)})`
  );
  s += ellipse(band[0], band[1], 2.6, 1.6, { fill: '#d8352a', stroke: INK, sw: 1, extra: `transform="rotate(${r1((a * 180) / Math.PI - 90)} ${P(band)})"` });
  return s;
}

/** The calculator on its string: front (face on) or side (edge on). */
function calculator(c: Pt, ang: number, edge: boolean): string {
  if (edge) {
    return group(rect(-1.6, -5.6, 3.2, 11.2, { fill: CALC, stroke: INK, sw: 1.2 }, 1) + path('M1.6 -4V4', { stroke: '#d8dce6', sw: 0.6 }), `translate(${P(c)}) rotate(${r1(ang)})`);
  }
  let keys = '';
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) keys += rect(-3.4 + k * 2.4, -0.6 + r * 2.1, 1.6, 1.3, { fill: r === 2 && k === 2 ? '#f08a2c' : '#d8dce6' }, 0.4);
  return group(
    rect(-4.8, -6, 9.6, 12.2, { fill: CALC, stroke: INK, sw: 1.3 }, 1.6) +
      rect(-3.6, -4.8, 7.2, 3.2, { fill: LCD, stroke: CALC_SH, sw: 0.6 }, 0.5) +
      path('M-1.8 -3.6v1.6M-0.4 -3.6v1.6M1.4 -3.6h1v1.6h-1', { stroke: '#2e4a2a', sw: 0.5 }) +
      keys +
      path('M3.6 -5.4V5', { stroke: CALC_SH, sw: 0.8 }),
    `translate(${P(c)}) rotate(${r1(ang)})`
  );
}

/** The red-and-yellow striped tie blade between a knot and a tip. */
function tie(knot: Pt, tip: Pt, id: string): string {
  const a = dirOf(knot, tip);
  const n = a + Math.PI / 2;
  const w0 = 1.4;
  const w1 = 2.6;
  const p0 = toward(knot, n, w0);
  const p1 = toward(knot, n, -w0);
  const q0 = toward(toward(tip, a, -2), n, w1);
  const q1 = toward(toward(tip, a, -2), n, -w1);
  const d = `M${P(p0)}L${P(q0)}L${P(tip)}L${P(q1)}L${P(p1)}Z`;
  let stripes = '';
  for (let y = knot[1] - 4; y < tip[1] + 4; y += 3.2) stripes += path(`M${r1(knot[0] - 8)} ${r1(y)}l16 6v1.5l-16 -6Z`, { fill: TIE_Y });
  return (
    `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>` +
    path(d, { fill: TIE_R }) +
    clipped(id, stripes) +
    path(d, { stroke: INK, sw: 1.1 }) +
    // The knot: small and pulled tight.
    path(blob([[knot[0] - 2.2, knot[1] - 2.2], [knot[0] + 2.2, knot[1] - 2.2], [knot[0] + 1.4, knot[1] + 1.2], [knot[0] - 1.4, knot[1] + 1.2]]), { fill: TIE_R, stroke: INK, sw: 1.1 }) +
    path(`M${r1(knot[0] - 1.6)} ${r1(knot[1] - 1.6)}l3 2.2`, { stroke: TIE_Y, sw: 0.9 })
  );
}

/** The school badge: a yellow sun on a red shield (`sx` squeezes it for
 *  the side view). */
function badge(c: Pt, k = 1, sx = 1): string {
  return group(
    path('M-2.4 -2.4H2.4V0Q2.4 2.4 0 3.2Q-2.4 2.4 -2.4 0Z', { fill: BADGE_R, stroke: INK, sw: 0.9 }) +
      circle(0, -0.1, 1.15, { fill: BADGE_Y }) +
      path('M0 -2V-1.4M-1.9 -0.1H-1.3M1.3 -0.1H1.9M-1.3 -1.4l0.4 0.4M1.3 -1.4l-0.4 0.4M0 1.2V1.8', { stroke: BADGE_Y, sw: 0.6 }),
    `translate(${P(c)}) scale(${r1(k * sx * 100) / 100} ${r1(k * 100) / 100})`
  );
}

// ---- head ------------------------------------------------------------------------

const FACE: Pt[] = [
  [0, -15],
  [9.6, -13],
  [14, -5],
  [14.4, 3],
  [12.4, 10],
  [7, 15.2],
  [0, 17],
  [-7, 15.2],
  [-12.4, 10],
  [-14.4, 3],
  [-14, -5],
  [-9.6, -13],
];

const HAIR_FRONT: Pt[] = [
  [-15.4, 4],
  [-16.4, -6],
  [-13.2, -15.6],
  [-6, -20.6],
  [0, -19.2],
  [6, -20.6],
  [13.2, -15.6],
  [16.4, -6],
  [15.4, 4],
  [13.6, -2],
  [10.6, -8.4],
  [5, -11.4],
  [0, -9.6],
  [-5, -11.4],
  [-10.6, -8.4],
  [-13.6, -2],
];

interface HeadP {
  mouth: WMouth;
  blink: boolean;
  look: Pt;
  sway: number;
}

function mouthFront(m: WMouth): string {
  if (m === 'a') return path('M-2.8 9.4Q0 8.8 2.8 9.4Q2.4 13 0 13.2Q-2.4 13 -2.8 9.4Z', { fill: '#7a2a36', stroke: INK, sw: 1.2 }) + path('M-1.4 12.2Q0 11.2 1.4 12.2', { stroke: '#f08a96', sw: 1 });
  if (m === 'o') return ellipse(0, 10.8, 1.8, 2.2, { fill: '#7a2a36', stroke: INK, sw: 1.2 });
  if (m === 'grin') return path('M-4 9Q0 10.4 4 9Q3.4 13.4 0 13.4Q-3.4 13.4 -4 9Z', { fill: '#7a2a36', stroke: INK, sw: 1.2 }) + path('M-3.2 9.6Q0 10.8 3.2 9.6L3 10.8Q0 11.8 -3 10.8Z', { fill: '#ffffff' });
  if (m === 'sip') return ellipse(0.6, 10.4, 1.4, 1.2, { fill: '#c46a74', stroke: INK, sw: 1.1 }) + path('M-4 7.6q-1 1.6 0.4 3M5.2 7.6q1 1.6 -0.4 3', { stroke: SKIN_SH, sw: 1 });
  // A small, shy smile, a little lopsided.
  return path('M-3.4 9.4Q-0.4 12.2 3 9', { stroke: INK, sw: 1.5 }) + path('M3 9l0.8 -0.6', { stroke: INK, sw: 1.1 });
}

function headFront(h: HeadP, id: (n: string) => string): string {
  const s: string[] = [];
  // Hair behind the face (the back of the head).
  s.push(path(blob([[-15.6, 6], [-16.6, -6], [-12.4, -18], [0, -21.2], [12.4, -18], [16.6, -6], [15.6, 6], [10, 9], [-10, 9]]), { fill: HAIR_SH, stroke: INK, sw: OUT }));
  for (const x of [-14.2, 14.2]) {
    s.push(ellipse(x, 2.6, 2.8, 3.8, { fill: SKIN, stroke: INK, sw: 1.5 }));
    s.push(path(`M${x} 1.2q${x < 0 ? 1.2 : -1.2} 1 0 2.6`, { stroke: SKIN_SH, sw: 0.9 }));
  }
  s.push(shaded(blob(FACE), SKIN, SKIN_SH, id('face'), 2.6, 1));
  s.push(ellipse(-8.4, 6.6, 3.2, 2.1, { fill: CHEEK, opacity: 0.55 }));
  s.push(ellipse(8.4, 6.6, 3.2, 2.1, { fill: CHEEK, opacity: 0.55 }));
  for (const [x, y] of [[-9.6, 5], [-7.6, 6.2], [8, 5.2]] as Pt[]) s.push(circle(x, y, 0.45, { fill: '#d89a7a' }));
  // Big shy eyes, glancing away; brows lifted in the middle.
  s.push(eye(-5.4, 1.2, 3.3, 3.9, h.blink, h.look, 0.58, IRIS));
  s.push(eye(5.4, 1.2, 3.3, 3.9, h.blink, h.look, 0.58, IRIS));
  if (!h.blink) s.push(path('M-8.6 -0.8l-1.3 -1.1M8.6 -0.8l1.3 -1.1', { stroke: INK, sw: 1 }));
  s.push(path('M-8.4 -4.6Q-5.6 -6.2 -2.6 -5.8M8.4 -4.6Q5.6 -6.2 2.6 -5.8', { stroke: HAIR_SH, sw: 1.5 }));
  s.push(path('M-0.4 3.8q1.6 1.2 0 2.6', { stroke: SKIN_SH, sw: 1.3 }));
  s.push(mouthFront(h.mouth));
  // The hair: parted in the middle, combed back to the plaits.
  s.push(`<defs><clipPath id="${id('hair')}"><path d="${blob(HAIR_FRONT)}"/></clipPath></defs>`);
  s.push(path(blob(HAIR_FRONT), { fill: HAIR }));
  s.push(clipped(id('hair'), ellipse(13, -2, 6, 16, { fill: HAIR_SH }) + path('M-11 -6Q-8 -13 -2 -15.4M3 -15.4Q9 -13 11.6 -7', { stroke: HAIR_HI, sw: 1.6 }) + path('M-7 -9Q-10 -4 -12.6 0M7 -9Q10 -4 12.6 0', { stroke: HAIR_SH, sw: 0.8 })));
  s.push(path(blob(HAIR_FRONT), { stroke: INK, sw: OUT }));
  s.push(path('M0 -19.2L0 -10', { stroke: HAIR_SH, sw: 1 }));
  // Hair clips: a little red slide on one side.
  s.push(path('M-12.4 -7.6l4 -2.2', { stroke: INK, sw: 2.8 }) + path('M-12.4 -7.6l4 -2.2', { stroke: '#d8352a', sw: 1.4 }));
  return s.join('');
}

/** The plaits in the front view (drawn over the shoulders, after the body). */
function plaitsFront(hc: Pt, sway: number, heldEnd?: Pt): string {
  const k = HEAD_K;
  return plait([hc[0] - 13.4 * k, hc[1] + 6 * k], heldEnd ?? [hc[0] - 14.4 * k + sway, hc[1] + 37], -1.6, 6, 3.1 * k) + plait([hc[0] + 13.4 * k, hc[1] + 6 * k], [hc[0] + 14.4 * k + sway, hc[1] + 37], 1.6, 6, 3.1 * k);
}

function headBack(id: (n: string) => string): string {
  const s: string[] = [];
  for (const x of [-14.2, 14.2]) s.push(ellipse(x, 2.6, 2.8, 3.8, { fill: SKIN, stroke: INK, sw: 1.5 }));
  const d = blob([[-15.6, 4], [-16.6, -6], [-13.4, -17], [0, -21.2], [13.4, -17], [16.6, -6], [15.6, 4], [11, 12], [0, 15], [-11, 12]]);
  s.push(`<defs><clipPath id="${id('hair')}"><path d="${d}"/></clipPath></defs>`);
  s.push(path(d, { fill: HAIR }));
  s.push(clipped(id('hair'), ellipse(12, 0, 7, 18, { fill: HAIR_SH }) + path('M-6 13Q-10 2 -6 -12M6 13Q10 2 6 -12M-12 4Q-12 -8 -8 -14M12 4Q12 -8 8 -14', { stroke: HAIR_SH, sw: 0.9 }) + path('M-9 -10Q-4 -16 0 -16.6', { stroke: HAIR_HI, sw: 1.6 })));
  s.push(path(d, { stroke: INK, sw: OUT }));
  s.push(path('M0 -20.6V14', { stroke: HAIR_SH, sw: 1.2 }));
  return s.join('');
}

function plaitsBack(hc: Pt, sway: number): string {
  const k = HEAD_K;
  return plait([hc[0] - 6 * k, hc[1] + 10 * k], [hc[0] - 9 * k + sway, hc[1] + 39], -1, 6, 3.1 * k) + plait([hc[0] + 6 * k, hc[1] + 10 * k], [hc[0] + 9 * k + sway, hc[1] + 39], 1, 6, 3.1 * k);
}

const PROFILE: Pt[] = [
  [-12.4, -4],
  [-9, -13],
  [0, -15.4],
  [8, -13],
  [12.4, -6],
  [13.6, 0],
  [13, 7],
  [10, 13],
  [3, 16.4],
  [-5, 15],
  [-11, 9],
  [-13, 2],
];

function headSide(h: HeadP, id: (n: string) => string): string {
  const s: string[] = [];
  s.push(shaded(blob(PROFILE), SKIN, SKIN_SH, id('face'), -2.6, 1));
  s.push(path(blob([[13.2, -0.4], [16.6, 3.2], [15.4, 5.6], [12.6, 5.4]]), { fill: SKIN, stroke: INK, sw: 1.4 }));
  s.push(ellipse(7.4, 7, 3, 2, { fill: CHEEK, opacity: 0.55 }));
  s.push(circle(9.6, 5.4, 0.45, { fill: '#d89a7a' }) + circle(7.6, 6, 0.45, { fill: '#d89a7a' }));
  if (h.blink) s.push(path('M5.6 1.8Q8 3.6 10.4 1.8', { stroke: INK, sw: 1.5 }));
  else {
    s.push(ellipse(8, 1.4, 2.6, 3.7, { fill: '#ffffff', stroke: INK, sw: 1.3 }));
    s.push(ellipse(8.8 + h.look[0] * 0.6, 1.8 + h.look[1], 1.6, 2, { fill: IRIS }));
    s.push(circle(9 + h.look[0] * 0.6, 1.9 + h.look[1], 1, { fill: INK }));
    s.push(circle(9.4, 0.8, 0.5, { fill: '#ffffff' }));
    s.push(path('M10.4 -0.8l1.4 -1', { stroke: INK, sw: 1 }));
  }
  s.push(path('M5 -4.6Q8 -6.2 11 -5', { stroke: HAIR_SH, sw: 1.5 }));
  if (h.mouth === 'a') s.push(path('M9.6 9.6Q11.8 9.2 13 9.8Q12.4 12.8 10.6 12.6Z', { fill: '#7a2a36', stroke: INK, sw: 1.1 }));
  else if (h.mouth === 'o') s.push(ellipse(11.6, 10.6, 1.4, 1.8, { fill: '#7a2a36', stroke: INK, sw: 1.1 }));
  else if (h.mouth === 'grin') s.push(path('M8.6 9.4Q11 10 13.2 9.2Q12.6 12.6 10 12.4Z', { fill: '#7a2a36', stroke: INK, sw: 1.1 }) + path('M9.4 9.8Q11 10.4 12.6 9.8L12.4 10.6Q11 11 9.6 10.6Z', { fill: '#ffffff' }));
  else if (h.mouth === 'sip') s.push(circle(12.4, 10.2, 1.2, { fill: '#c46a74', stroke: INK, sw: 1 }));
  else s.push(path('M9 9.6Q11 11 13 9.4', { stroke: INK, sw: 1.4 }));
  // Hair: back and top, combed to a plait behind the ear.
  const d = blob([[-13.4, 8], [-14, -4], [-11, -15.2], [-1, -19.8], [8.6, -17.2], [13, -9], [12.4, -6.4], [6, -9.6], [-1, -9], [-4.6, -3], [-5.6, 5]]);
  s.push(`<defs><clipPath id="${id('hair')}"><path d="${d}"/></clipPath></defs>`);
  s.push(path(d, { fill: HAIR }));
  s.push(clipped(id('hair'), ellipse(-12, 0, 6, 14, { fill: HAIR_SH }) + path('M-1 -12Q-9 -8 -11 4M4 -12.4Q-4 -8 -7 2', { stroke: HAIR_SH, sw: 0.9 }) + path('M-6 -14Q2 -17.6 8 -13.4', { stroke: HAIR_HI, sw: 1.6 })));
  s.push(path(d, { stroke: INK, sw: OUT }));
  s.push(ellipse(-3.4, 2.2, 2.6, 3.6, { fill: SKIN, stroke: INK, sw: 1.4 }));
  s.push(path('M-10 -7l3.6 2.4', { stroke: INK, sw: 2.8 }) + path('M-10 -7l3.6 2.4', { stroke: '#d8352a', sw: 1.4 }));
  return s.join('');
}

function plaitSide(hc: Pt, sway: number): string {
  const k = HEAD_K;
  return plait([hc[0] - 7.4 * k, hc[1] + 7 * k], [hc[0] - 8.6 * k + sway, hc[1] + 37], -1.4, 6, 3.1 * k);
}

// ---- body ------------------------------------------------------------------------

const BLAZER_FRONT: Pt[] = [
  [-10.6, -34.2],
  [-4.6, -35.6],
  [4.6, -35.6],
  [10.6, -34.2],
  [12.4, -29],
  [11.6, -16],
  [12.2, -2],
  [12.6, 6],
  [0, 7.4],
  [-12.6, 6],
  [-12.2, -2],
  [-11.6, -16],
  [-12.4, -29],
];

/** Squash torso art drawn for a 34 px torso to the pose's torso (about the hip). */
function squash(markup: string, hip: Pt, k: number): string {
  return group(markup, `translate(0 ${r1(hip[1])}) scale(1 ${k.toFixed(4)}) translate(0 ${r1(-hip[1])})`);
}
const squashPt = (q: Pt, hip: Pt, k: number): Pt => [q[0], hip[1] + (q[1] - hip[1]) * k];

function torsoFront(p: WPose, back: boolean, id: (n: string) => string): { body: string; neck: Pt; badge: string } {
  const t = torsoFront34(p, back, id);
  const k = torsoK(p);
  return { body: squash(t.body, p.hip, k), neck: squashPt(t.neck, p.hip, k), badge: t.badge && squash(t.badge, p.hip, k) };
}

function torsoFront34(p: WPose, back: boolean, id: (n: string) => string): { body: string; neck: Pt; badge: string } {
  const hip = p.hip;
  const lift = p.breath * 0.6;
  const at = (list: Pt[]) => list.map(([x, y]) => [hip[0] + x, hip[1] + y - (y < -20 ? lift : 0)] as Pt);
  const d = blob(at(p.sit ? BLAZER_FRONT.map(([x, y]) => [x, Math.min(y, 3)] as Pt) : BLAZER_FRONT));
  const neck: Pt = [hip[0], hip[1] - 35.6 - lift];
  const s: string[] = [];
  s.push(`<defs><clipPath id="${id('blazer')}"><path d="${d}"/></clipPath></defs>`);
  s.push(path(d, { fill: BLAZER }));
  s.push(clipped(id('blazer'), ellipse(hip[0] + 13, hip[1] - 14, 5, 26, { fill: BLAZER_SH }) + path(`M${r1(hip[0] - 9)} ${r1(hip[1] - 30)}Q${r1(hip[0] - 10.6)} ${r1(hip[1] - 20)} ${r1(hip[0] - 9.4)} ${r1(hip[1] - 10)}`, { stroke: BLAZER_HI, sw: 1.4 })));
  s.push(path(d, { stroke: INK, sw: OUT }));
  if (back) {
    // The back seam, a vent and the collar.
    s.push(path(`M${r1(hip[0])} ${r1(neck[1] + 2)}V${r1(hip[1] + (p.sit ? 3 : 6))}`, { stroke: BLAZER_SH, sw: 1.2 }));
    s.push(path(`M${r1(hip[0] - 5)} ${r1(neck[1] + 0.6)}Q${r1(hip[0])} ${r1(neck[1] + 3)} ${r1(hip[0] + 5)} ${r1(neck[1] + 0.6)}`, { stroke: BLAZER_SH, sw: 2 }));
    return { body: s.join(''), neck, badge: '' };
  }
  // Shirt V, the tight tie, lapels.
  const v = at([[-4.8, -35.4], [4.8, -35.4], [0, -16]]);
  s.push(path(`M${P(v[0])}L${P(v[1])}L${P(v[2])}Z`, { fill: SHIRT, stroke: INK, sw: 1.2 }));
  s.push(tie([neck[0], neck[1] + 2.4], [hip[0] + 0.4, hip[1] - 17.4], id('tie')));
  // Collar points pulled up by the tight knot.
  s.push(path(`M${r1(neck[0] - 1.8)} ${r1(neck[1] + 1.4)}L${r1(neck[0] - 5)} ${r1(neck[1] + 3.4)}L${r1(neck[0] - 4.4)} ${r1(neck[1] - 0.4)}Z`, { fill: SHIRT, stroke: INK, sw: 1 }));
  s.push(path(`M${r1(neck[0] + 1.8)} ${r1(neck[1] + 1.4)}L${r1(neck[0] + 5)} ${r1(neck[1] + 3.4)}L${r1(neck[0] + 4.4)} ${r1(neck[1] - 0.4)}Z`, { fill: SHIRT, stroke: INK, sw: 1 }));
  const l = at([[-4.8, -35.4], [-7.6, -27], [-6, -25.4], [0, -16]]);
  const r = at([[4.8, -35.4], [7.6, -27], [6, -25.4], [0, -16]]);
  s.push(path(`M${P(l[0])}L${P(l[1])}L${P(l[2])}L${P(l[3])}`, { fill: BLAZER_HI, stroke: INK, sw: 1.2 }));
  s.push(path(`M${P(r[0])}L${P(r[1])}L${P(r[2])}L${P(r[3])}`, { fill: BLAZER_HI, stroke: INK, sw: 1.2 }));
  s.push(path(`M${r1(hip[0])} ${r1(hip[1] - 16)}V${r1(hip[1] + (p.sit ? 3 : 7))}`, { stroke: INK, sw: 1.1 }));
  s.push(circle(hip[0] - 1.6, hip[1] - 12, 1, { fill: '#e8c040', stroke: INK, sw: 0.7 }) + circle(hip[0] - 1.6, hip[1] - 5, 1, { fill: '#e8c040', stroke: INK, sw: 0.7 }));
  // The breast pocket; its badge (a sun on a red shield, like Kit's) is
  // drawn over the arms by the caller, so her hands never hide it.
  s.push(path(`M${r1(hip[0] + 3.6)} ${r1(hip[1] - 23.4 - lift)}h6`, { stroke: BLAZER_SH, sw: 1.2 }));
  return { body: s.join(''), neck, badge: badge([hip[0] + 6.4, hip[1] - 26.6 - lift], 1.15) };
}

const BLAZER_SIDE: Pt[] = [
  [-7, -34.4],
  [2, -35.8],
  [6.6, -32],
  [8, -22],
  [7.4, -10],
  [8.4, 2],
  [8.8, 6.4],
  [-1, 7.6],
  [-8.8, 6.4],
  [-8.2, -6],
  [-7.6, -18],
  [-8.6, -28],
];

function torsoSide(p: WPose, id: (n: string) => string): { body: string; neck: Pt; badge: string } {
  const t = torsoSide34(p, id);
  const k = torsoK(p);
  return { body: squash(t.body, p.hip, k), neck: squashPt(t.neck, p.hip, k), badge: squash(t.badge, p.hip, k) };
}

function torsoSide34(p: WPose, id: (n: string) => string): { body: string; neck: Pt; badge: string } {
  const hip = p.hip;
  const lift = p.breath * 0.6;
  const pts = (p.sit ? BLAZER_SIDE.map(([x, y]) => [x + (y > -4 ? 3 : 0), Math.min(y, 2.4)] as Pt) : BLAZER_SIDE).map(([x, y]) => [hip[0] + x, hip[1] + y - (y < -20 ? lift : 0)] as Pt);
  const d = blob(pts);
  const neck: Pt = [hip[0] + 1.4, hip[1] - 35.4 - lift];
  const s =
    `<defs><clipPath id="${id('blazer')}"><path d="${d}"/></clipPath></defs>` +
    path(d, { fill: BLAZER }) +
    clipped(id('blazer'), ellipse(hip[0] - 8, hip[1] - 12, 4, 26, { fill: BLAZER_SH })) +
    path(d, { stroke: INK, sw: OUT }) +
    // Collar and the tie at the front edge.
    path(`M${r1(neck[0] + 1)} ${r1(neck[1] + 0.4)}L${r1(neck[0] + 5.4)} ${r1(neck[1] + 1.4)}L${r1(neck[0] + 3)} ${r1(neck[1] + 4)}Z`, { fill: SHIRT, stroke: INK, sw: 1 }) +
    path(`M${r1(neck[0] + 4.6)} ${r1(neck[1] + 2.4)}L${r1(hip[0] + 7.6)} ${r1(hip[1] - 22)}`, { stroke: INK, sw: 3.2 }) +
    path(`M${r1(neck[0] + 4.6)} ${r1(neck[1] + 2.4)}L${r1(hip[0] + 7.6)} ${r1(hip[1] - 22)}`, { stroke: TIE_R, sw: 1.6 }) +
    path(`M${r1(neck[0] - 4)} ${r1(neck[1] + 0.6)}Q${r1(neck[0])} ${r1(neck[1] + 3)} ${r1(neck[0] + 3)} ${r1(neck[1] + 1)}`, { stroke: BLAZER_SH, sw: 1.6 });
  return { body: s, neck, badge: badge([hip[0] + 5.2, hip[1] - 25.6 - lift], 1.1, 0.6) };
}

// ---- limbs -------------------------------------------------------------------------

function legArt(l: LegJ, isFar: boolean, shadeSide: number): string {
  const c = isFar ? far(TROUSERS) : TROUSERS;
  const cs = isFar ? far(TROUSERS_SH) : TROUSERS_SH;
  return limb([l.hip, l.knee, l.ankle], [7.6, 6.6], [c, c], [cs, cs], shadeSide) + seg(toward(l.ankle, dirOf(l.ankle, l.knee), 1.2), l.ankle, isFar ? far(TROUSERS_SH) : TROUSERS_SH, 7.4, 'butt');
}

function shoeSide(ankle: Pt, rotRad: number, isFar: boolean): string {
  return group(
    path('M-3.6 -2.4Q2 -3.4 5.4 -1.2Q8.4 0.2 8.2 3.2L7.6 4H-4.2Q-4.8 1 -3.6 -2.4Z', { fill: isFar ? far(SHOE) : SHOE, stroke: INK, sw: 1.4 }) +
      path('M-4 3.2H7.8', { stroke: '#4a4458', sw: 1.2 }) +
      path('M2.4 -1.8Q5 -1.4 6.6 0.4', { stroke: '#8a849c', sw: 0.9, opacity: isFar ? 0.4 : 0.9 }),
    `translate(${P(ankle)}) rotate(${r1((rotRad * 180) / Math.PI)})`
  );
}

function shoeFront(ankle: Pt, toe: number, scale = 1, back = false): string {
  return group(
    path(blob([[-3.8, -2.6], [3.8, -2.6], [4.8, 1.4], [4, 4], [-4, 4], [-4.8, 1.4]]), { fill: SHOE, stroke: INK, sw: 1.4 }) +
      (back ? path('M-3 1.6H3', { stroke: '#4a4458', sw: 1 }) : path('M-2.4 -0.6Q0 -1.6 2.4 -0.6', { stroke: '#8a849c', sw: 0.9 }) + ellipse(-1.4, 1, 1, 0.6, { fill: '#8a849c', opacity: 0.8 })),
    `translate(${P(ankle)}) rotate(${r1(toe)}) scale(${r1(scale)})`
  );
}

/** A blazer arm with a white shirt cuff and a hand. */
function arm(shoulder: Pt, hand: Pt, bend: number, isFar: boolean, shadeSide: number): { art: string; hand: string; end: Pt; dir: number } {
  const { mid, end } = ik(shoulder, hand, UPPER, FORE, bend);
  const c = isFar ? far(BLAZER) : BLAZER;
  const cs = isFar ? far(BLAZER_SH) : BLAZER_SH;
  let s = limb([shoulder, mid, end], [6.6, 6], [c, c], [cs, cs], shadeSide);
  const dir = dirOf(mid, end);
  const cuff = toward(end, dir, 0.6);
  s += seg(toward(cuff, dir + Math.PI, 0.8), cuff, INK, 6.6, 'butt');
  s += seg(toward(cuff, dir + Math.PI, 0.4), cuff, isFar ? far(SHIRT) : SHIRT, 4.6, 'butt');
  const hp = toward(end, dir, 2.6);
  const h = mitt(hp, dir, 2.7, isFar ? far(SKIN) : SKIN, SKIN_SH, shadeSide);
  return { art: s + h, hand: h, end: hp, dir };
}

// ---- poses -------------------------------------------------------------------------

function standLegs(view: View, toesIn: boolean): { hip: Pt; legs: [LegJ, LegJ] } {
  if (view === 'side') {
    const hipY = ANKLE - (THIGH + SHIN - 0.8);
    const legs = [-1.6, 1.6].map((dx) => {
      const h: Pt = [CX - 1 + dx * 0.4, hipY];
      const ankle: Pt = [CX - 1.6 + dx, ANKLE];
      return { hip: h, knee: ik(h, ankle, THIGH, SHIN, 1).mid, ankle, rot: 0, lift: 0 };
    }) as [LegJ, LegJ];
    return { hip: [CX - 1, hipY], legs };
  }
  const hipY = ANKLE - (THIGH + SHIN - 0.6);
  const legs = [-1, 1].map((side) => {
    const h: Pt = [CX + side * 5, hipY];
    // Shy: knees in a little, feet apart and toes turned in.
    const ankle: Pt = [CX + side * (toesIn ? 6.6 : 5.6), ANKLE];
    return { hip: h, knee: [CX + side * (toesIn ? 3.6 : 5.2), (h[1] + ankle[1]) / 2] as Pt, ankle, rot: 0, lift: 0 };
  }) as [LegJ, LegJ];
  return { hip: [CX, hipY], legs };
}

function base(view: View): WPose {
  const { hip, legs } = standLegs(view, true);
  return {
    hip,
    legs,
    sit: false,
    swing: [0, 0],
    breath: 0,
    hands: view === 'side' ? [[hip[0] + 8, hip[1] - 13], [hip[0] + 9, hip[1] - 12]] : [[hip[0] - 5.4, hip[1] - 9.6], [hip[0] + 5.4, hip[1] - 9.6]],
    grip: 'calc',
    mouth: 'shy',
    blink: false,
    look: [-0.35, 0.45],
    tilt: view === 'front' ? 4 : 2,
    headDy: 0,
    sway: 0,
    toesIn: view !== 'side',
  };
}

function idlePose(view: View, f: number): WPose {
  const p = base(view);
  const breath = [0, 0, 1, 1, 1, 1, 0, 0][f];
  p.breath = breath;
  p.headDy = -breath * 0.5;
  p.blink = f === 5;
  // She peeks up at you now and then, then looks shyly away again.
  p.look = f === 2 || f === 3 ? [0.1, 0] : [-0.35, 0.45];
  p.tilt = view === 'front' ? (f === 2 || f === 3 ? 2 : 4) : 2;
  return p;
}

function talkPose(view: View, f: number): WPose {
  const p = base(view);
  p.breath = 1;
  p.mouth = (['a', 'shy', 'o', 'grin'] as WMouth[])[f];
  p.look = f % 2 ? [0.1, 0.1] : [-0.2, 0.3];
  p.tilt = view === 'front' ? [3, 5, 2, 5][f] : [1, 3, 0, 3][f];
  p.headDy = [-0.4, 0, -0.6, 0][f];
  p.grip = 'plait';
  const sy = p.hip[1] - TORSO;
  if (view === 'side') {
    p.hands = [[p.hip[0] + 8, p.hip[1] - 13], [p.hip[0] + 12 + (f % 2), sy + 12 - (f % 2) * 2]];
    p.grip = 'gesture';
  } else {
    // One hand twiddles the end of a plait, the other holds the calculator.
    p.hands = [[p.hip[0] - 15 + (f % 2) * 0.8, p.hip[1] - 10 + (f % 2)], [p.hip[0] + 4.8, p.hip[1] - 12.6]];
  }
  return p;
}

function walkPose(view: View, f: number): WPose {
  const p = base(view);
  p.toesIn = false;
  p.tilt = 0;
  p.look = [0.3, 0.2];
  p.grip = 'swing';
  if (view === 'side') {
    const w = walkSide(CX - 1, ANKLE, THIGH, SHIN, f, 8, 0.44, 0.85, 1);
    p.hip = [CX - 1, w.hipY];
    p.legs = w.legs;
    const sy = p.hip[1] - TORSO;
    const sw = Math.sin(w.phase);
    p.hands = [toward([p.hip[0] - 1, sy + 1], Math.PI / 2 + sw * 0.5, 24), toward([p.hip[0] + 1, sy + 1], Math.PI / 2 - sw * 0.55, 24)];
    p.sway = -Math.cos(w.phase * 2) * 1.2 - 1;
  } else {
    const w = walkFront(CX, ANKLE, THIGH + SHIN - 0.6, 5, f, 8, 4.4, 1.4, 5.4);
    p.hip = [CX, w.hipY];
    p.legs = w.legs;
    const sw = Math.sin(w.phase);
    p.hands = [[p.hip[0] - 13.4, p.hip[1] - 6 - sw * 2.4], [p.hip[0] + 13.4, p.hip[1] - 6 + sw * 2.4]];
    p.sway = sw * 1.4;
    p.tilt = sw * 1.5;
  }
  return p;
}

/** Seated: hips on the (room's) bench, feet dangling. */
function sitPose(view: View, f: number, pose: string): WPose {
  const p = base(view);
  p.sit = true;
  p.toesIn = false;
  const hipY = SOLE_SIT - SEAT - 3.4;
  const talk = pose === 'talk';
  const sip = pose === 'sip';
  // The legs swing in turn from the knees (idle, 8 frames), passing through
  // the hanging pose she keeps while she talks or sips — so starting or
  // stopping a line never snaps the legs.
  const rest: [number, number] = [0.12, -0.04];
  const amp = talk || sip ? 0 : 0.62 * Math.sin((f / 8) * Math.PI * 2);
  const sw: [number, number] = [rest[0] + amp, rest[1] - amp];
  if (view === 'side') {
    const hx = CX - 9;
    p.hip = [hx, hipY];
    // [far, near]: thighs along the seat, shins hanging and swinging.
    p.legs = [0, 1].map((i) => {
      const h: Pt = [hx + (i ? 1 : -1), hipY];
      const knee: Pt = [hx + THIGH - 1 + (i ? 1 : -1), hipY + 0.6];
      const a = sw[i];
      const ankle: Pt = [knee[0] + Math.sin(a) * SHIN, knee[1] + Math.cos(a) * SHIN];
      return { hip: h, knee, ankle, rot: -a * 0.5 + 0.1, lift: 0 };
    }) as [LegJ, LegJ];
    const sy = hipY - TORSO * SIT_SLUMP;
    p.hands = [[hx + 13, hipY - 3], [hx + 14, hipY - 4]];
    p.grip = 'lap';
    if (talk) {
      p.hands = [[hx + 13, hipY - 3], [hx + 16 + (f % 2), sy + 13 - (f % 2) * 2]];
      p.grip = 'gesture';
    }
    if (sip) {
      p.hands = [[hx + 13, sy + 6], [hx + 14, sy + 7]];
      p.grip = 'juice';
    }
  } else {
    p.hip = [CX, hipY];
    // Front: thighs come toward us (foreshortened), shins hang from the knees.
    p.swing = sw;
    p.legs = [-1, 1].map((side, i) => {
      const h: Pt = [CX + side * 5, hipY];
      const knee: Pt = [CX + side * 6.4, hipY + 8];
      const a = sw[i];
      const len = SHIN * 0.86 * Math.cos(a) - Math.max(0, Math.sin(a)) * 3;
      const ankle: Pt = [knee[0] + side * 0.6, knee[1] + len];
      return { hip: h, knee, ankle, rot: 0, lift: 0 };
    }) as [LegJ, LegJ];
    const sy = hipY - TORSO * SIT_SLUMP;
    p.hands = [[CX - 6.4, hipY - 2], [CX + 6.4, hipY - 2]];
    p.grip = 'lap';
    if (talk) {
      p.hands = [[CX - 14 + (f % 2) * 0.8, sy + 22 + (f % 2)], [CX + 6.4, hipY - 2]];
      p.grip = 'plait';
    }
    if (sip) {
      p.hands = [[CX - 4.4, sy - 1], [CX + 4.4, sy - 1]];
      p.grip = 'juice';
    }
  }
  p.breath = sip ? f % 2 : 0;
  p.tilt = view === 'front' ? 3 : 1;
  p.look = talk ? (f % 2 ? [0.1, 0.1] : [-0.2, 0.3]) : sip ? [0.2, -0.2] : [-0.3, 0.4];
  // One blink per swing cycle (not every other frame: she is not dozing).
  p.blink = !talk && !sip && f === 6;
  // Seated, her head sinks a little between her shoulders (shy).
  p.headDy = 3.4;
  if (talk) {
    p.mouth = (['a', 'shy', 'o', 'grin'] as WMouth[])[f];
    p.headDy = 3.4 + [-0.4, 0, -0.6, 0][f];
  }
  if (sip) p.mouth = 'sip';
  return p;
}

// ---- assembly ------------------------------------------------------------------------

/** A bright juice box with a white label, its straw running up to `tip`
 *  (her mouth). */
function juiceBox(c: Pt, side: boolean, tip: Pt): string {
  const w = side ? 5.6 : 8;
  const h = 10.6;
  const x0 = c[0] - w / 2;
  const y0 = c[1] - h / 2;
  const top: Pt = [c[0] + (side ? 1 : 1.8), y0];
  return (
    seg(top, tip, INK, 2.4) +
    seg(top, tip, '#ffffff', 1.1) +
    path(`M${r1(x0)} ${r1(y0)}h${w}v${h}h${-w}Z`, { fill: '#ff9a1e', stroke: INK, sw: 1.3 }) +
    path(`M${r1(x0 + w)} ${r1(y0 + 0.8)}v${r1(h - 1.4)}`, { stroke: '#e0701a', sw: 1.4 }) +
    path(`M${r1(x0 + 1)} ${r1(c[1] - 1.8)}h${r1(w - 2.4)}v4.4h${r1(-(w - 2.4))}Z`, { fill: '#ffffff' }) +
    circle(c[0] - 0.4, c[1] + 0.4, side ? 1.2 : 1.5, { fill: '#e2302a' }) +
    path(`M${r1(c[0] - 0.4)} ${r1(c[1] - 1.1)}l0.6 -0.8`, { stroke: '#3a8a3a', sw: 0.8 })
  );
}

function legsFront(p: WPose, back: boolean): string {
  const s: string[] = [];
  const order = p.sit && !back ? [p.swing[0] < p.swing[1] ? 0 : 1, p.swing[0] < p.swing[1] ? 1 : 0] : [0, 1];
  for (const i of order) {
    const l = p.legs[i];
    const side = i ? 1 : -1;
    if (p.sit) {
      // The shin hangs from the knee; the foot swung toward us looks bigger.
      const fwd = p.swing[i];
      s.push(limb([l.knee, l.ankle], [6.6], [TROUSERS], [TROUSERS_SH], 1));
      s.push(seg(toward(l.ankle, -Math.PI / 2, 1.2), l.ankle, TROUSERS_SH, 7.4, 'butt'));
      s.push(shoeFront(l.ankle, side * fwd * -6, 1 + fwd * 0.16, back || fwd < -0.3));
      if (fwd > 0.3) s.push(path(`M${r1(l.ankle[0] - 3.8)} ${r1(l.ankle[1] + 4.8)}H${r1(l.ankle[0] + 3.8)}`, { stroke: '#5a5468', sw: 1.6 }));
    } else {
      s.push(legArt(l, false, 1));
      s.push(shoeFront(l.ankle, p.toesIn ? side * -14 : side * 4, 1, back));
    }
  }
  if (p.sit) {
    // The lap: both thighs come straight at us, knees at the front.
    for (const [i, l] of p.legs.entries()) {
      const side = i ? 1 : -1;
      const c: Pt = [(l.hip[0] + l.knee[0]) / 2, (l.hip[1] + l.knee[1]) / 2];
      s.push(ellipse(c[0] + side * 0.6, c[1], 6.4, 6.6, { fill: TROUSERS, stroke: INK, sw: OUT }));
      s.push(ellipse(c[0] + side * 2, c[1] + 1, 2.4, 4, { fill: TROUSERS_SH }));
      if (!back) s.push(path(`M${r1(c[0] - 3)} ${r1(c[1] + 3.4)}Q${r1(c[0])} ${r1(c[1] + 5.2)} ${r1(c[0] + 3)} ${r1(c[1] + 3.4)}`, { stroke: TROUSERS_SH, sw: 1.1 }));
    }
  }
  return s.join('');
}

/** Number Seven on her head, in head units (the head group's transform
 *  carries him along with every bob and tilt). */
function rider(view: View, pose: string, f: number): string {
  const [x, y] = MOUSE_SEAT[view];
  return group(mouseRider(view, pose, f, MOUSE_LW), `translate(${x} ${y}) scale(${r1((MOUSE_K / HEAD_K) * 1000) / 1000})`);
}

function drawFront(p: WPose, back: boolean, id: (n: string) => string, mouse = ''): string {
  const s: string[] = [];
  s.push(legsFront(p, back));
  const tor = torsoFront(p, back, id);
  const sy = p.hip[1] - torsoLen(p) - p.breath * 0.6 + 1.2;
  const shL: Pt = [p.hip[0] - 10, sy];
  const shR: Pt = [p.hip[0] + 10, sy];
  const hc: Pt = [p.hip[0], tor.neck[1] - 17.4 * HEAD_K + p.headDy];
  // Sipping: the juice box at her mouth, a hand at each side of it.
  const box: Pt = [p.hip[0] + 0.4, hc[1] + 25.6 * HEAD_K];
  const hands: [Pt, Pt] = p.grip === 'juice' && !back ? [[box[0] - 1.4, box[1] + 5.4], [p.hip[0] + 6.4, p.hip[1] - 2]] : p.hands;
  const aL = arm(shL, hands[0], -1, false, 1);
  const aR = arm(shR, hands[1], 1, false, 1);
  const head = group((back ? headBack(id) : headFront(p, id)) + mouse, `translate(${P(hc)}) rotate(${r1(p.tilt)}) scale(${HEAD_K})`);
  if (back) {
    s.push(aL.art, aR.art, tor.body, head, plaitsBack(hc, p.sway));
    return s.join('');
  }
  s.push(tor.body);
  // The calculator on its string: held up in both hands, held in one, or hanging.
  const both = p.grip === 'calc';
  const cc: Pt = both ? [p.hip[0], p.hip[1] - 15.4] : p.grip === 'plait' ? [aR.end[0] - 3.6, aR.end[1] - 0.6] : [p.hip[0] + p.sway * 0.6, p.hip[1] - 14 + (p.sit ? 1 : 0)];
  const calc =
    p.grip === 'juice'
      ? ''
      : path(`M${r1(tor.neck[0] - 4.6)} ${r1(tor.neck[1] + 1)}L${r1(cc[0] - 2.4)} ${r1(cc[1] - 5.6)}M${r1(tor.neck[0] + 4.6)} ${r1(tor.neck[1] + 1)}L${r1(cc[0] + 2.4)} ${r1(cc[1] - 5.6)}`, { stroke: '#f4f0e6', sw: 0.9 }) +
        calculator(cc, p.sway * 2, false);
  const held = both || p.grip === 'plait';
  if (held) s.push(aL.art, aR.art, tor.badge, calc, both ? aL.hand : '', aR.hand);
  else s.push(calc, aL.art, aR.art, tor.badge);
  s.push(head);
  if (p.grip === 'juice') s.push(juiceBox(box, false, [hc[0] + 0.6 * HEAD_K, hc[1] + 10.6 * HEAD_K]), aL.hand);
  // Plaits in front of the shoulders; a twiddling hand holds the end of one.
  s.push(plaitsFront(hc, p.sway, p.grip === 'plait' ? [aL.end[0], aL.end[1] - 1] : undefined));
  if (p.grip === 'plait') s.push(aL.hand);
  return s.join('');
}

function drawSide(p: WPose, id: (n: string) => string, mouse = ''): string {
  const s: string[] = [];
  const [fl, nl] = p.legs;
  const tor = torsoSide(p, id);
  const sy = p.hip[1] - torsoLen(p) - p.breath * 0.6 + 1.6;
  const hc: Pt = [tor.neck[0] + 1, tor.neck[1] - 17 * HEAD_K + p.headDy];
  const box: Pt = [hc[0] + 9.4 * HEAD_K, hc[1] + 23.4 * HEAD_K];
  const juice = p.grip === 'juice';
  const aF = arm([p.hip[0] - 1.4, sy + 0.6], juice ? [box[0] - 1, box[1] + 3] : p.hands[0], -1, true, -1);
  const aN = arm([p.hip[0] + 0.6, sy], juice ? [box[0] - 0.6, box[1] + 1.4] : p.hands[1], -1, false, -1);
  s.push(aF.art);
  s.push(legArt(fl, true, -1), shoeSide(fl.ankle, fl.rot, true));
  s.push(legArt(nl, false, -1), shoeSide(nl.ankle, nl.rot, false));
  s.push(tor.body);
  // The calculator hangs at the front, edge on (or held in her hands).
  if (p.grip !== 'juice') {
    const cc: Pt = p.grip === 'calc' || p.grip === 'lap' ? [aF.end[0] + 1.4, aF.end[1] - 1] : [p.hip[0] + 10 + p.sway * 0.4, p.hip[1] - 15 + (p.sit ? 2 : 0)];
    s.push(path(`M${r1(tor.neck[0] + 3)} ${r1(tor.neck[1] + 1)}L${r1(cc[0])} ${r1(cc[1] - 5.6)}`, { stroke: '#f4f0e6', sw: 0.9 }));
    s.push(calculator(cc, p.grip === 'calc' || p.grip === 'lap' ? 70 : p.sway * 3, p.grip !== 'calc' && p.grip !== 'lap'));
  }
  s.push(tor.badge, plaitSide(hc, p.sway));
  s.push(aN.art);
  s.push(group(headSide(p, id) + mouse, `translate(${P(hc)}) rotate(${r1(p.tilt)}) scale(${HEAD_K})`));
  if (juice) s.push(juiceBox(box, true, [hc[0] + 12.6 * HEAD_K, hc[1] + 10.4 * HEAD_K]), aN.hand);
  return s.join('');
}

function render(key: string, sit: boolean, withMouse = false) {
  return (variant: ActorVariant, pose: string, f: number): string => {
    const id = idsFor(key, variant, pose, f);
    const view: View = variant;
    const p = sit ? sitPose(view, f, pose) : pose === 'walk' ? walkPose(view, f) : pose === 'talk' ? talkPose(view, f) : idlePose(view, f);
    const mouse = withMouse ? rider(view, pose, f) : '';
    const art = view === 'side' ? drawSide(p, id, mouse) : drawFront(p, view === 'back', id, mouse);
    // With the mouse the frame is taller at the top: the feet stay at the bottom.
    return withMouse ? group(art, `translate(0 ${MOUSE_ROOM})`) : art;
  };
}

const STAND_POSES = { idle: { frames: 8, frameRate: 5 }, walk: { frames: 8, frameRate: 10 }, talk: { frames: 4, frameRate: 7 } };

/** Chapter 1's Wanda: standing and seated (the canteen and the classroom). */
export const WANDA_CAST: SvgActorAsset[] = [
  {
    key: 'wanda',
    width: W,
    height: H,
    poses: STAND_POSES,
    draw: render('wanda', false),
  },
  {
    key: 'wanda-sit',
    width: W,
    height: H_SIT,
    poses: { idle: { frames: 8, frameRate: 7 }, walk: { frames: 8, frameRate: 7 }, talk: { frames: 4, frameRate: 7 }, sip: { frames: 2, frameRate: 3 } },
    draw: render('wanda-sit', true),
  },
];

/** Chapter 2's Wanda with Number Seven on her head. Kept out of WANDA_CAST so
 *  the chapter-1 canteen does not rasterize frames it never shows; the
 *  chapter-2 rooms get it through `withC2Casts` (c2.ts). */
export const WANDA_MOUSE_CAST: SvgActorAsset[] = [
  {
    key: 'wanda-mouse',
    width: W,
    height: H + MOUSE_ROOM,
    poses: STAND_POSES,
    draw: render('wanda-mouse', false, true),
  },
];
