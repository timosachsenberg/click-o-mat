import type { ActorVariant, SvgActorAsset } from '../../../engine/types';
import { INK, blob, circle, curve, ellipse, group, path, type Pt } from '../../../game/art/toon';
import { OUT, P, clipped, dirOf, far, fist, idsFor, ik, limb, mitt, openHand, r1, seg, shaded, step, toward, walkFront, walkSide, type LegJ } from './people';

/**
 * Mrs Twigg, the English teacher: very tall and thin, like a twig. A long
 * neck, grey hair in a tall bun with three pencils in it, green cat-eye
 * glasses on a chain, a green tweed suit (jacket and long skirt) over a
 * high-collared blouse, brown shoes, a silver whistle on a string and a
 * long wooden pointer in her hand.
 *
 * Poses: idle (tapping the pointer into her palm), walk (stiff and upright),
 * talk (a raised finger: "Rules are rules."), `point` (the pointer up and to
 * the side, at the board — to screen right in the front view; 2 frames), and
 * `ride` (front only: sitting with dangling legs, waving, "Wheee!" — for the
 * classroom finale, where room art draws her on the giant Peanut's head with
 * `TWIGG_ACTOR.draw('front', 'ride', f)` inside a `<g transform>`; her seat is
 * `RIDE_SEAT` px above the frame bottom, centred on x = W / 2).
 * Chapter 5 adds `skip`, `tootface`, `straight` and `hanky` (`TWIGG_C5_CAST`, at
 * the end of the file).
 * The markup has no fixed ids (all ids are per frame), so it can be embedded.
 */

const W = 96;
const H = 164;
const CX = 48;
const SOLE = 162;
const ANKLE = SOLE - 5;
const THIGH = 25;
const SHIN = 25;
const TORSO = 40;
const UPPER = 20;
const FORE = 19;
/** `ride`: the seat (bottom of the skirt) above the frame bottom. */
const RIDE_SEAT = 36;

const SKIN = '#f3d3bd';
const SKIN_SH = '#d6a88e';
const HAIR = '#bfc3cc';
const HAIR_SH = '#8d929e';
const HAIR_HI = '#eceef3';
const TWEED = '#4f8a4a';
const TWEED_SH = '#376536';
const TWEED_HI = '#79ad5c';
const SKIRT = '#457c42';
const BLOUSE = '#f8f4ea';
const BLOUSE_SH = '#d8d0c0';
const GLASS = '#2fae5a';
const GLASS_SH = '#1d7a3c';
const CHAIN = '#e3c25a';
const STOCKING = '#dcb39a';
const STOCKING_SH = '#b98e76';
const SHOE = '#7a4a2a';
const SHOE_SH = '#55301a';
const WOOD = '#c48a4c';
const WOOD_SH = '#8a5a2a';
const SILVER = '#dde3ea';
const PENCIL = '#f6c624';
const ERASER = '#f08aa0';

type View = 'front' | 'back' | 'side';
type TMouth = 'firm' | 'a' | 'o' | 'e' | 'wheee' | 'grin' | 'toot';

interface TPose {
  hip: Pt;
  legs: [LegJ, LegJ];
  breath: number;
  /** Side: [far, near]; front/back: [screen-left, screen-right]. */
  hands: [Pt, Pt];
  /** Pointer: the hand that holds it (index into hands) and its direction. */
  pHand: number;
  pAng: number;
  /** Visible pointer length ahead of the grip, and behind it (default 50 / 7). */
  pLen?: number;
  pBack?: number;
  /** Front view: the pointer passes behind her body (tucked under the arm). */
  pBehind?: boolean;
  /** The other hand: 'palm' (open, tapped), 'finger' (raised), 'hip', 'wave', 'skirt'. */
  free: 'palm' | 'finger' | 'hip' | 'wave' | 'skirt' | 'hang';
  freeAng?: number;
  mouth: TMouth;
  blink: boolean;
  happy: boolean;
  look: Pt;
  brows: number;
  tilt: number;
  headDy: number;
  /** Seated (the ride). */
  sit: boolean;
  /** Front walk: the skirt's hem swings this far toward the stepping leg. */
  hemSway?: number;
  // ---- chapter 5 (undefined everywhere else, so the older poses stay as they are) ----
  /** Front: the hem raised over a hiked knee, [screen-left, screen-right];
   *  side: its front corner. */
  hemUp?: [number, number];
  /** The free arm goes in front of her face (drawn after the head), its elbow
   *  bent this way (`ik`). */
  overBend?: number;
  /** Chin up (front): her face this far up on the head. */
  chinUp?: number;
  /** Front: the whole figure tips from side to side (degrees, about her feet). */
  roll?: number;
  /** Her hanky: over her nose, blown out this much, or (-1) in her hand. */
  hanky?: number;
  /** Art over everything, in frame px (mirrored with the pose from behind). */
  fx?: string;
}

// ---- props -------------------------------------------------------------------------

/** The long wooden pointer from a grip `g`, pointing along `ang`. */
function pointer(g: Pt, ang: number, len = 50, back = 7): string {
  len = len || 50;
  back = back || 7;
  const butt = toward(g, ang + Math.PI, back);
  const tip = toward(g, ang, len);
  const n = ang + Math.PI / 2;
  const d = `M${P(toward(butt, n, 1.7))}L${P(toward(tip, n, 0.8))}L${P(toward(tip, n, -0.8))}L${P(toward(butt, n, -1.7))}Z`;
  return (
    path(d, { fill: WOOD, stroke: INK, sw: 1.4 }) +
    seg(toward(butt, n, -0.6), toward(tip, n, -0.3), WOOD_SH, 0.8) +
    seg(toward(tip, ang, -3.4), tip, INK, 2.6) +
    circle(butt[0], butt[1], 2.2, { fill: WOOD_SH, stroke: INK, sw: 1.1 })
  );
}

/** A bony hand with the index finger raised (along `ang`). */
function fingerHand(p: Pt, ang: number, r: number, skin: string): string {
  const tip = toward(p, ang, r * 2.4);
  return seg(toward(p, ang, r * 0.4), tip, INK, r * 0.62 + OUT * 2) + seg(toward(p, ang, r * 0.4), tip, skin, r * 0.62) + fist(p, ang + Math.PI / 2, r, skin, SKIN_SH);
}

/** Tweed flecks inside a clip path. */
function tweed(id: string, x0: number, y0: number, x1: number, y1: number): string {
  let s = '';
  let k = 0;
  for (let y = y0; y < y1; y += 3.1) {
    for (let x = x0 + ((k * 1.7) % 3); x < x1; x += 3.4) {
      const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const v = h - Math.floor(h);
      if (v < 0.42) s += `M${r1(x)} ${r1(y)}l${v < 0.21 ? '1.2 0.6' : '0.6 -1'}`;
      k++;
    }
  }
  return clipped(id, path(s, { stroke: TWEED_HI, sw: 0.7, opacity: 0.8 }));
}

function whistle(c: Pt, ang: number): string {
  return group(
    path('M-3.4 -1.6H2.4Q4.2 -1.6 4.2 0.6Q4.2 2.8 2 2.8Q0 2.8 -0.4 1H-3.4Z', { fill: SILVER, stroke: INK, sw: 1 }) + circle(1.9, 0.6, 0.9, { fill: '#8e98a4' }) + path('M-3 -0.8H0', { stroke: '#ffffff', sw: 0.7 }),
    `translate(${P(c)}) rotate(${r1(ang)})`
  );
}

// ---- head ------------------------------------------------------------------------

const FACE: Pt[] = [
  [0, -13.4],
  [8, -11.6],
  [10.6, -4],
  [10.4, 4],
  [8, 10.4],
  [3.6, 14.4],
  [0, 15.4],
  [-3.6, 14.4],
  [-8, 10.4],
  [-10.4, 4],
  [-10.6, -4],
  [-8, -11.6],
];

interface HeadP {
  mouth: TMouth;
  blink: boolean;
  happy: boolean;
  look: Pt;
  brows: number;
  chinUp?: number;
}

/** Chapter 3's jogging head (`twigg-jog`): the sweatband, the pencils left in
 *  the bun, the glasses chain's swing (-1…1) and, side view, where the chain
 *  hangs to when she bends over (head-local offset from the ear). */
interface JogHead {
  pencils: number;
  chain: number;
  hang?: Pt;
}

/** The white towelling sweatband over her forehead: its outline `d` and the
 *  shade line along its lower edge (head-local). */
function sweatband(d: string, shade: string): string {
  return path(d, { fill: '#ffffff' }) + path(shade, { stroke: '#d5dbe3', sw: 1.2 }) + path(d, { stroke: INK, sw: 1.4 });
}

function pencils(bx: number, by: number, side: boolean, count = 3): string {
  let s = '';
  // Three pencils jabbed into the bun, any old how (`count` 1: only the
  // middle one, while she drums with the other two).
  const all: Array<[number, number, number, number]> = side
    ? [[-3, -6, -62, 12], [0.6, -11, -14, 10], [3, -4, 40, 11]]
    : [[-4, -6, -50, 12], [1.4, -11.4, 20, 9], [4, -4, 64, 11]];
  const set = count === 1 ? [all[1]] : all;
  for (const [dx, dy, a, len] of set) {
    const base: Pt = [bx + dx, by + dy];
    const ang = ((a - 90) * Math.PI) / 180;
    const top = toward(base, ang, len);
    s += seg(base, top, INK, 4.2) + seg(base, toward(top, ang, -3), PENCIL, 2.2) + seg(toward(top, ang, -3), toward(top, ang, -0.4), ERASER, 2.2);
    s += seg(toward(top, ang, -3.4), toward(top, ang, -2.6), '#c8ccd4', 2.4, 'butt');
  }
  return s;
}

function bun(bx: number, by: number, id: string): string {
  const d = blob([[bx - 7, by + 4], [bx - 7.6, by - 7], [bx - 6.4, by - 15], [bx - 2.6, by - 19.4], [bx + 2.6, by - 19.4], [bx + 6.4, by - 15], [bx + 7.6, by - 7], [bx + 7, by + 4]]);
  return (
    `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>` +
    path(d, { fill: HAIR }) +
    clipped(id, ellipse(bx + 6, by - 5, 4, 12, { fill: HAIR_SH }) + path(`M${r1(bx - 6)} ${r1(by - 1)}Q${r1(bx)} ${r1(by - 5)} ${r1(bx + 7)} ${r1(by - 2)}M${r1(bx - 6.6)} ${r1(by - 7.6)}Q${r1(bx)} ${r1(by - 11.6)} ${r1(bx + 7.2)} ${r1(by - 8.6)}M${r1(bx - 5.4)} ${r1(by - 14)}Q${r1(bx)} ${r1(by - 17.4)} ${r1(bx + 6)} ${r1(by - 14.6)}`, { stroke: HAIR_SH, sw: 1 }) + path(`M${r1(bx - 4.6)} ${r1(by - 12)}Q${r1(bx - 3.6)} ${r1(by - 17)} ${r1(bx - 0.6)} ${r1(by - 18.4)}`, { stroke: HAIR_HI, sw: 1.4 })) +
    path(d, { stroke: INK, sw: OUT })
  );
}

export function catEyes(xs: number[], y: number, side: boolean): string {
  let s = '';
  for (const x of xs) {
    const out = side ? 1 : Math.sign(x);
    // Upswept cat-eye frames.
    const d = `M${r1(x - out * 4.4)} ${r1(y - 0.6)}Q${r1(x - out * 4.2)} ${r1(y + 3.6)} ${r1(x)} ${r1(y + 3.6)}Q${r1(x + out * 4)} ${r1(y + 3.4)} ${r1(x + out * 4.6)} ${r1(y - 1.6)}L${r1(x + out * 6.4)} ${r1(y - 4.4)}Q${r1(x + out * 2)} ${r1(y - 3.4)} ${r1(x - out * 4.4)} ${r1(y - 0.6)}Z`;
    s += path(d, { fill: '#ffffff', opacity: 0.25 }) + path(d, { stroke: INK, sw: 2.8 }) + path(d, { stroke: GLASS, sw: 1.5 });
    s += path(`M${r1(x + out * 4.6)} ${r1(y - 2.4)}l${r1(out * 1.2)} -1.4`, { stroke: GLASS_SH, sw: 1 });
  }
  return s;
}

function headFront(h: HeadP, id: (n: string) => string, jog?: JogHead): string {
  const s: string[] = [];
  // Hair behind, pulled tight up to the bun.
  s.push(bun(0, -14, id('bun')));
  s.push(pencils(0, -14, false, jog?.pencils));
  s.push(path(blob([[-11.6, 4], [-12.4, -6], [-9, -14], [0, -16.6], [9, -14], [12.4, -6], [11.6, 4], [8, 0], [0, -2], [-8, 0]]), { fill: HAIR_SH, stroke: INK, sw: OUT }));
  for (const x of [-10.4, 10.4]) s.push(ellipse(x, 1.6, 2.4, 3.6, { fill: SKIN, stroke: INK, sw: 1.4 }));
  s.push(shaded(blob(FACE), SKIN, SKIN_SH, id('face'), 2.4, 1));
  // Hair: centre parting, combed tight.
  const hd = blob([[-11, 0], [-11.6, -7], [-8.6, -13.6], [0, -15.6], [8.6, -13.6], [11.6, -7], [11, 0], [9.4, -5.6], [5, -9.6], [0, -10.6], [-5, -9.6], [-9.4, -5.6]]);
  s.push(`<defs><clipPath id="${id('hair')}"><path d="${hd}"/></clipPath></defs>`);
  s.push(path(hd, { fill: HAIR }));
  s.push(clipped(id('hair'), ellipse(10, -6, 4, 10, { fill: HAIR_SH }) + path('M-2 -10Q-6 -12.6 -10 -6M2 -10Q6 -12.6 10 -6M-4 -12Q-1 -14.6 0 -15', { stroke: HAIR_SH, sw: 0.8 }) + path('M-8 -9.4Q-4 -13.4 -1 -14', { stroke: HAIR_HI, sw: 1.3 })));
  s.push(path(hd, { stroke: INK, sw: OUT }));
  if (jog) s.push(sweatband('M-12 -6.6Q0 -15.2 12 -6.6L11.8 -2.8Q0 -11.2 -11.8 -2.8Z', 'M-11.4 -3.6Q0 -11.8 11.4 -3.6'));
  const face = s.length;
  // Eyes behind the cat-eye glasses; brows arched high.
  for (const x of [-4.8, 4.8]) {
    if (h.happy || h.blink) s.push(path(`M${x - 2.4} ${h.happy ? 0.6 : 0}Q${x} ${h.happy ? -2 : 1.6} ${x + 2.4} ${h.happy ? 0.6 : 0}`, { stroke: INK, sw: 1.5 }));
    else {
      s.push(ellipse(x, 0, 2.4, 2.6, { fill: '#ffffff', stroke: INK, sw: 1.1 }));
      s.push(circle(x + h.look[0] * 0.9, 0.2 + h.look[1] * 0.8, 1.3, { fill: INK }));
      s.push(circle(x + h.look[0] * 0.9 + 0.5, -0.3 + h.look[1] * 0.8, 0.4, { fill: '#ffffff' }));
      s.push(path(`M${x - 2.4} -1.2Q${x} -3 ${x + 2.4} -1.4`, { stroke: INK, sw: 1.3 }));
    }
  }
  const b = h.brows;
  s.push(path(`M-8 ${-5.4 - b}Q-5 ${-8.4 - b * 1.4} -2 ${-6 - b * 0.6}M8 ${-5.4 - b}Q5 ${-8.4 - b * 1.4} 2 ${-6 - b * 0.6}`, { stroke: HAIR_SH, sw: 1.5 }));
  s.push(catEyes([-4.8, 4.8], 0.4, false));
  s.push(path('M-0.6 0.8L0 0.4L0.6 0.8', { stroke: INK, sw: 1.6 }));
  // A long thin nose.
  s.push(path('M0.4 1.4Q1.6 6 2 7.6Q0.8 8.8 -1 8', { stroke: INK, sw: 1.4 }) + path('M1.2 2.6Q2 5.6 2 7.2', { stroke: SKIN_SH, sw: 1 }));
  s.push(mouthFront(h.mouth));
  // The glasses chain loops down from the frames (bouncing while she jogs).
  if (jog) {
    const c = jog.chain;
    s.push(path(`M-10.8 -0.8Q${r1(-12.6 + c * 2)} ${r1(10 - Math.abs(c) * 2)} ${r1(-9.4 + c * 3)} ${r1(16 - Math.abs(c) * 3)}M10.8 -0.8Q${r1(12.6 + c * 2)} ${r1(10 - Math.abs(c) * 2)} ${r1(9.4 + c * 3)} ${r1(16 - Math.abs(c) * 3)}`, { stroke: CHAIN, sw: 0.8, extra: 'stroke-dasharray="1 0.8"' }));
  } else s.push(path('M-10.8 -0.8Q-12.6 10 -9.4 16M10.8 -0.8Q12.6 10 9.4 16', { stroke: CHAIN, sw: 0.8, extra: 'stroke-dasharray="1 0.8"' }));
  if (h.chinUp) s.push(group(s.splice(face).join(''), `translate(0 ${-h.chinUp})`));
  return s.join('');
}

const LIP = '#b8586a';
const BLUSH = '#ef8a80';

function mouthFront(m: TMouth): string {
  if (m === 'a') return path('M-3.2 10.2Q0 9.4 3.2 10.2Q2.4 13.6 0 13.6Q-2.4 13.6 -3.2 10.2Z', { fill: '#6a2430', stroke: INK, sw: 1.1 }) + path('M-2.4 10.4Q0 10 2.4 10.4L2.2 11.3Q0 10.9 -2.2 11.3Z', { fill: '#ffffff' });
  if (m === 'o') return ellipse(0, 11.2, 1.7, 2.2, { fill: '#6a2430', stroke: INK, sw: 1.1 });
  if (m === 'e') return path('M-3.4 10.3Q0 11.6 3.4 10.3Q2.8 12.2 0 12.4Q-2.8 12.2 -3.4 10.3Z', { fill: '#ffffff', stroke: INK, sw: 1 });
  if (m === 'wheee') return path('M-4 9.6Q0 8.8 4 9.6Q3.4 15.2 0 15.4Q-3.4 15.2 -4 9.6Z', { fill: '#6a2430', stroke: INK, sw: 1.2 }) + path('M-2.4 13.8Q0 12.4 2.4 13.8', { stroke: '#e8607a', sw: 1.2 });
  if (m === 'grin') return path('M-5.4 9.2Q0 11 5.4 9.2Q4 14.4 0 14.6Q-4 14.4 -5.4 9.2Z', { fill: '#6a2430', stroke: INK, sw: 1.2 }) + path('M-4.6 9.7Q0 11.2 4.6 9.7L4 11.4Q0 12.6 -4 11.4Z', { fill: '#ffffff' });
  // "Toot": puffed cheeks, the lips pushed out into a ring.
  if (m === 'toot') return [-6.6, 6.6].map((x) => ellipse(x, 8.4, 2.8, 2.6, { fill: BLUSH, opacity: 0.6 })).join('') + ellipse(0, 11.2, 3.5, 3.1, { fill: '#d86a7c', stroke: INK, sw: 1.1 }) + ellipse(0, 11.4, 1.5, 1.4, { fill: '#6a2430' });
  // Pursed: small, tight rose lips.
  return path('M-2.8 10.4Q-1.4 9.6 0 10Q1.4 9.6 2.8 10.4Q1.4 11.4 0 11.3Q-1.4 11.4 -2.8 10.4Z', { fill: LIP, stroke: INK, sw: 0.9 }) + path('M-2.4 10.4H2.4', { stroke: '#7a2a3a', sw: 0.6 });
}

function headBack(id: (n: string) => string, jog?: JogHead): string {
  const s: string[] = [];
  for (const x of [-10.4, 10.4]) s.push(ellipse(x, 1.6, 2.4, 3.6, { fill: SKIN, stroke: INK, sw: 1.4 }));
  // The back of her head is all hair, combed up from the nape into the bun.
  // Only the skull's outer contour is inked; at the nape the hair ends in a
  // few small tufts over the neck (drawn before the head), so the skin there
  // is only as wide as the neck.
  const outer: Pt[] = [[-5.6, 10.2], [-9.4, 7.4], [-11.4, 2], [-11.8, -6], [-8.6, -14], [0, -16.4], [8.6, -14], [11.8, -6], [11.4, 2], [9.4, 7.4], [5.6, 10.2]];
  const nape: Pt[] = [[3.8, 11.6], [2.1, 10], [0, 12], [-2.1, 10], [-3.8, 11.6]];
  const d = blob([...outer, ...nape]);
  s.push(`<defs><clipPath id="${id('hair')}"><path d="${d}"/></clipPath></defs>`);
  s.push(path(d, { fill: HAIR }));
  s.push(
    clipped(
      id('hair'),
      ellipse(10, -2, 4, 14, { fill: HAIR_SH }) +
        path('M-8.4 7Q-9.4 -6 -2.4 -13.6M8.4 7Q9.4 -6 2.4 -13.6M-3.4 10.6Q-4.4 -4 -0.8 -14M3.4 10.6Q4.4 -4 0.8 -14', { stroke: HAIR_SH, sw: 0.9 }) +
        path('M-7.4 2Q-7 -7 -3 -12.4', { stroke: HAIR_HI, sw: 1.3 })
    )
  );
  s.push(path(curve(outer), { stroke: INK, sw: OUT }));
  s.push(path(curve([[5.6, 10.2], ...nape, [-5.6, 10.2]]), { stroke: HAIR_SH, sw: 0.9 }));
  if (jog) s.push(sweatband('M-12 -6.8Q0 -3.2 12 -6.8L11.8 -3Q0 0.8 -11.8 -3Z', 'M-11.6 -3.8Q0 0 11.6 -3.8'));
  // A shadow where the bun sits on the skull.
  s.push(ellipse(0, -10.4, 7.6, 2.6, { fill: HAIR_SH, stroke: INK, sw: 1 }));
  s.push(bun(0, -14, id('bun')));
  s.push(pencils(0, -14, false, jog?.pencils));
  return s.join('');
}

/** Seen from behind, the glasses chain hangs from her ears down behind the
 *  neck and collar (drawn before them, so only its two strands show). */
function chainBack(swing = 0): string {
  if (swing) return path(`M-10.2 3.6Q${r1(-9.4 + swing * 2)} ${r1(15.4 - Math.abs(swing) * 2)} ${r1(swing * 3)} ${r1(19 - Math.abs(swing) * 3)}Q${r1(9.4 + swing * 2)} ${r1(15.4 - Math.abs(swing) * 2)} 10.2 3.6`, { stroke: CHAIN, sw: 0.9, extra: 'stroke-dasharray="1 0.8"' });
  return path('M-10.2 3.6Q-9.4 15.4 0 19Q9.4 15.4 10.2 3.6', { stroke: CHAIN, sw: 0.9, extra: 'stroke-dasharray="1 0.8"' });
}

const PROFILE: Pt[] = [
  [-9.6, -4],
  [-7.4, -12],
  [0, -14.4],
  [7, -12],
  [10, -5],
  [10.4, 1],
  [10, 7],
  [8.4, 12],
  [4.4, 15.2],
  [-2, 14],
  [-7.4, 9],
  [-10, 2],
];

function headSide(h: HeadP, id: (n: string) => string, jog?: JogHead): string {
  const s: string[] = [];
  s.push(bun(-5.4, -12.4, id('bun')));
  s.push(pencils(-5.4, -12.4, true, jog?.pencils));
  s.push(shaded(blob(PROFILE), SKIN, SKIN_SH, id('face'), -2.4, 1));
  // A long pointed nose, held high.
  s.push(path(blob([[9.6, -1.6], [16.4, 5.2], [15.6, 6.8], [9.8, 6.4]]), { fill: SKIN, stroke: INK, sw: 1.4 }));
  if (h.happy || h.blink) s.push(path(`M4.4 ${h.happy ? 0.6 : 0}Q6.6 ${h.happy ? -2 : 1.6} 8.6 ${h.happy ? 0.6 : 0}`, { stroke: INK, sw: 1.5 }));
  else {
    s.push(ellipse(6.6, 0, 2, 2.6, { fill: '#ffffff', stroke: INK, sw: 1.1 }));
    s.push(circle(7.4 + h.look[0] * 0.4, 0.2 + h.look[1] * 0.6, 1.2, { fill: INK }));
    s.push(path('M4.4 -1.6Q6.6 -3 8.8 -1.6', { stroke: INK, sw: 1.3 }));
  }
  s.push(path(`M3.4 ${-5.4 - h.brows}Q6.4 ${-8.4 - h.brows * 1.4} 9.6 ${-6.4 - h.brows}`, { stroke: HAIR_SH, sw: 1.5 }));
  s.push(catEyes([6.4], 0.4, true));
  s.push(path('M1.8 -0.6L-4 0.4', { stroke: INK, sw: 2.2 }) + path('M1.8 -0.6L-4 0.4', { stroke: GLASS, sw: 1 }));
  if (h.mouth === 'a') s.push(path('M5.4 9.8Q7.4 9.6 8.8 9.8Q8.4 12.8 6.6 12.6Q5.2 12 5.4 9.8Z', { fill: '#6a2430', stroke: INK, sw: 1 }));
  else if (h.mouth === 'o' || h.mouth === 'wheee') s.push(ellipse(7, 10.8, 1.3, h.mouth === 'wheee' ? 2.3 : 1.7, { fill: '#6a2430', stroke: INK, sw: 1 }));
  else if (h.mouth === 'e') s.push(path('M5.2 10Q7.2 10.8 8.8 10Q8.2 11.8 6.6 11.8Q5.4 11.4 5.2 10Z', { fill: '#ffffff', stroke: INK, sw: 0.9 }));
  else if (h.mouth === 'grin') s.push(path('M3.8 8.6Q6.8 10.2 9.4 9.2Q8.8 13.4 6.4 13.2Q4.4 12.6 3.8 8.6Z', { fill: '#6a2430', stroke: INK, sw: 1.1 }) + path('M4.4 9.4Q6.8 10.6 9 9.8L8.6 11.2Q6.6 11.8 4.8 11Z', { fill: '#ffffff' }));
  else if (h.mouth === 'toot') s.push(ellipse(4.6, 8.6, 3, 2.6, { fill: BLUSH, opacity: 0.6 }) + ellipse(10.6, 10.6, 3, 2.7, { fill: '#d86a7c', stroke: INK, sw: 1.1 }) + ellipse(12.4, 10.6, 0.9, 1.4, { fill: '#6a2430' }));
  else s.push(path('M5.4 10.2Q7 9.6 8.9 10.1Q7.4 11.2 5.6 10.8Z', { fill: LIP, stroke: INK, sw: 0.8 }));
  const hd = blob([[-9.6, 6], [-10.6, -4], [-8, -12.4], [0, -15.4], [7.4, -12.6], [10, -6], [8.6, -5], [4, -9], [-2, -8.6], [-4.4, -3], [-4.6, 4]]);
  s.push(`<defs><clipPath id="${id('hair')}"><path d="${hd}"/></clipPath></defs>`);
  s.push(path(hd, { fill: HAIR }));
  s.push(clipped(id('hair'), ellipse(-9, 0, 4, 12, { fill: HAIR_SH }) + path('M7 -10Q0 -12 -8 -8M6 -7Q0 -9 -6 -4', { stroke: HAIR_SH, sw: 0.8 }) + path('M-4 -12.6Q1 -14.6 6 -12', { stroke: HAIR_HI, sw: 1.3 })));
  s.push(path(hd, { stroke: INK, sw: OUT }));
  if (jog) s.push(sweatband('M-10.4 -5.6Q-1 -14.4 10.2 -8.4L10.6 -4.4Q-1 -10.4 -10.6 -1.8Z', 'M-10.4 -2.6Q-1 -11.2 10.4 -5.2'));
  s.push(ellipse(-2.6, 1.6, 2.2, 3.4, { fill: SKIN, stroke: INK, sw: 1.3 }));
  if (jog) {
    // The chain swings (and hangs straight down when she bends: `hang`).
    const c = jog.chain;
    const end: Pt = jog.hang ? [-4 + jog.hang[0], 0.6 + jog.hang[1]] : [-3 + c * 3, 16 - Math.abs(c) * 2.4];
    s.push(path(`M-4 0.6Q${r1((-4 + end[0]) / 2 - 2 + c * 1.6)} ${r1((0.6 + end[1]) / 2 + 2)} ${P(end)}`, { stroke: CHAIN, sw: 0.8, extra: 'stroke-dasharray="1 0.8"' }));
  } else s.push(path('M-4 0.6Q-6 10 -3 16', { stroke: CHAIN, sw: 0.8, extra: 'stroke-dasharray="1 0.8"' }));
  return s.join('');
}

// ---- body ------------------------------------------------------------------------

const JACKET: Pt[] = [
  [-11, -40.4],
  [-3.4, -41.6],
  [3.4, -41.6],
  [11, -40.4],
  [12.4, -36],
  [10.6, -24],
  [9.4, -12],
  [11, 2],
  [10.6, 4],
  [0, 5.4],
  [-10.6, 4],
  [-11, 2],
  [-9.4, -12],
  [-10.6, -24],
  [-12.4, -36],
];

function skirtFront(p: TPose): Pt[] {
  const [l, r] = p.legs;
  const hem = p.hip[1] + 32;
  const sw = p.hemSway ?? 0;
  const [ul, ur] = p.hemUp ?? [0, 0];
  return [
    [p.hip[0] - 9, p.hip[1] - 5],
    [p.hip[0] + 9, p.hip[1] - 5],
    [p.hip[0] + 10.6, p.hip[1] + 4],
    // The hem swings to the stepping side and rises a little over that knee.
    [Math.max(r.knee[0] + 5.6, p.hip[0] + 10.4) + sw, hem - Math.max(0, sw) * 0.8 - ur],
    [p.hip[0] + sw, hem + 1.4],
    [Math.min(l.knee[0] - 5.6, p.hip[0] - 10.4) + sw, hem - Math.max(0, -sw) * 0.8 - ul],
    [p.hip[0] - 10.6, p.hip[1] + 4],
  ];
}

function torsoFront(p: TPose, back: boolean, id: (n: string) => string): { art: string; neck: Pt } {
  const hip = p.hip;
  const lift = p.breath * 0.6;
  const at = (list: Pt[]) => list.map(([x, y]) => [hip[0] + x, hip[1] + y - (y < -20 ? lift : 0)] as Pt);
  const s: string[] = [];
  // Skirt first (the jacket hangs over its waist).
  if (!p.sit) {
    const sd = blob(skirtFront(p));
    s.push(`<defs><clipPath id="${id('skirt')}"><path d="${sd}"/></clipPath></defs>`);
    s.push(path(sd, { fill: SKIRT }));
    s.push(clipped(id('skirt'), ellipse(hip[0] + 10, hip[1] + 14, 4, 24, { fill: TWEED_SH })) + tweed(id('skirt'), hip[0] - 16, hip[1] - 6, hip[0] + 16, hip[1] + 36));
    s.push(path(sd, { stroke: INK, sw: OUT }));
    if (!back) s.push(path(`M${r1(hip[0] + 3)} ${r1(hip[1] + 18)}L${r1(hip[0] + 3.4)} ${r1(hip[1] + 32.6)}`, { stroke: TWEED_SH, sw: 1.1 }));
    else s.push(path(`M${r1(hip[0])} ${r1(hip[1] + 27.4)}V${r1(hip[1] + 33)}`, { stroke: TWEED_SH, sw: 1.1 }));
  }
  const d = blob(at(JACKET));
  s.push(`<defs><clipPath id="${id('jacket')}"><path d="${d}"/></clipPath></defs>`);
  s.push(path(d, { fill: TWEED }));
  s.push(clipped(id('jacket'), ellipse(hip[0] + 12, hip[1] - 18, 5, 26, { fill: TWEED_SH }) + path(`M${r1(hip[0] - 9)} ${r1(hip[1] - 36)}Q${r1(hip[0] - 10)} ${r1(hip[1] - 24)} ${r1(hip[0] - 8)} ${r1(hip[1] - 12)}`, { stroke: TWEED_HI, sw: 1.2 })) + tweed(id('jacket'), hip[0] - 14, hip[1] - 44, hip[0] + 14, hip[1] + 8));
  s.push(path(d, { stroke: INK, sw: OUT }));
  const neck: Pt = [hip[0], hip[1] - 41.6 - lift];
  if (back) {
    s.push(path(`M${r1(hip[0])} ${r1(neck[1] + 3)}V${r1(hip[1] + 4.6)}`, { stroke: TWEED_SH, sw: 1.1 }));
    s.push(path(`M${r1(hip[0] - 6)} ${r1(neck[1] + 0.6)}Q${r1(hip[0])} ${r1(neck[1] + 3.6)} ${r1(hip[0] + 6)} ${r1(neck[1] + 0.6)}`, { fill: TWEED_SH, stroke: INK, sw: 1.2 }));
    return { art: s.join(''), neck };
  }
  // Blouse V with a ruffle, lapels, buttons, a pocket square.
  const v = at([[-4, -41.4], [4, -41.4], [0, -26]]);
  s.push(path(`M${P(v[0])}L${P(v[1])}L${P(v[2])}Z`, { fill: BLOUSE, stroke: INK, sw: 1.2 }));
  for (let i = 0; i < 2; i++) s.push(path(`M${r1(hip[0] - 1.8)} ${r1(neck[1] + 5 + i * 3.6)}q1.8 1.6 3.6 0`, { stroke: BLOUSE_SH, sw: 1 }));
  const l = at([[-4, -41.4], [-7.4, -33], [-5.4, -31.6], [0, -26]]);
  const r = at([[4, -41.4], [7.4, -33], [5.4, -31.6], [0, -26]]);
  s.push(path(`M${P(l[0])}L${P(l[1])}L${P(l[2])}L${P(l[3])}`, { fill: TWEED_HI, stroke: INK, sw: 1.2 }));
  s.push(path(`M${P(r[0])}L${P(r[1])}L${P(r[2])}L${P(r[3])}`, { fill: TWEED_HI, stroke: INK, sw: 1.2 }));
  s.push(path(`M${r1(hip[0])} ${r1(hip[1] - 26)}V${r1(hip[1] + 5)}`, { stroke: INK, sw: 1.1 }));
  for (const y of [-21, -13, -5]) s.push(circle(hip[0] - 1.6, hip[1] + y, 1.1, { fill: '#8a5a2a', stroke: INK, sw: 0.7 }));
  s.push(path(`M${r1(hip[0] + 4)} ${r1(hip[1] - 31.4 - lift)}h5.6`, { stroke: TWEED_SH, sw: 1.2 }) + path(`M${r1(hip[0] + 5)} ${r1(hip[1] - 31.4 - lift)}l1 -2.4l1.2 1.6l1.4 -2l0.6 2.8Z`, { fill: '#f6c624', stroke: INK, sw: 0.8 }));
  return { art: s.join(''), neck };
}

function torsoSide(p: TPose, id: (n: string) => string): { art: string; neck: Pt } {
  const hip = p.hip;
  const lift = p.breath * 0.6;
  const s: string[] = [];
  if (!p.sit) {
    const [fl, nl] = p.legs;
    const hem = hip[1] + 32;
    const front = Math.max(fl.knee[0], nl.knee[0]) + 5;
    const backX = Math.min(fl.knee[0], nl.knee[0]) - 5;
    const sd = blob([
      [hip[0] - 8, hip[1] - 5],
      [hip[0] + 6, hip[1] - 5],
      [hip[0] + 8.4, hip[1] + 4],
      ...(p.hemUp?.[1] ? [[front - 1, hem - p.hemUp[1] - 15] as Pt] : []),
      [Math.max(front, hip[0] + 7.6), hem - (p.hemUp?.[1] ?? 0)],
      [(front + backX) / 2, hem + 1],
      [Math.min(backX, hip[0] - 8.4), hem],
      [hip[0] - 10, hip[1] + 6],
    ]);
    s.push(`<defs><clipPath id="${id('skirt')}"><path d="${sd}"/></clipPath></defs>`);
    s.push(path(sd, { fill: SKIRT }) + clipped(id('skirt'), ellipse(hip[0] - 8, hip[1] + 14, 4, 24, { fill: TWEED_SH })) + tweed(id('skirt'), hip[0] - 18, hip[1] - 6, hip[0] + 18, hip[1] + 36) + path(sd, { stroke: INK, sw: OUT }));
  }
  const d = blob(
    [
      [-7, -40.4],
      [1.4, -42],
      [6.4, -39],
      [8, -30],
      [6.6, -20],
      [6, -10],
      [7.6, 2],
      [7.4, 5],
      [-1, 6],
      [-8.4, 4.6],
      [-8, -6],
      [-6.6, -20],
      [-8.4, -32],
    ].map(([x, y]) => [hip[0] + x, hip[1] + y - (y < -20 ? lift : 0)] as Pt)
  );
  s.push(`<defs><clipPath id="${id('jacket')}"><path d="${d}"/></clipPath></defs>`);
  s.push(path(d, { fill: TWEED }) + clipped(id('jacket'), ellipse(hip[0] - 8, hip[1] - 16, 4, 26, { fill: TWEED_SH })) + tweed(id('jacket'), hip[0] - 12, hip[1] - 44, hip[0] + 12, hip[1] + 8) + path(d, { stroke: INK, sw: OUT }));
  const neck: Pt = [hip[0] + 1, hip[1] - 41.6 - lift];
  s.push(path(`M${r1(neck[0] + 2)} ${r1(neck[1] + 0.6)}L${r1(hip[0] + 7.6)} ${r1(hip[1] - 33)}L${r1(hip[0] + 4.4)} ${r1(hip[1] - 30)}Z`, { fill: TWEED_HI, stroke: INK, sw: 1.1 }));
  s.push(path(`M${r1(neck[0] + 2.6)} ${r1(neck[1] + 1)}Q${r1(neck[0] + 6.4)} ${r1(neck[1] + 4)} ${r1(hip[0] + 6.4)} ${r1(hip[1] - 33)}`, { stroke: BLOUSE, sw: 2.2 }));
  return { art: s.join(''), neck };
}

/** The long neck with the high blouse collar. */
function neckArt(neck: Pt, headC: Pt, side: boolean): string {
  const top = side ? [headC[0] - 2, headC[1] + 10] : [headC[0], headC[1] + 10];
  const n = side ? [neck[0] + 0.4, neck[1] + 2] : [neck[0], neck[1] + 2];
  return (
    seg(top as Pt, n as Pt, INK, 7.6 + OUT * 2) +
    seg(top as Pt, n as Pt, SKIN, 7.6) +
    seg([top[0] + (side ? -1.6 : 1.8), top[1] + 1], [n[0] + (side ? -1.6 : 1.8), n[1] - 3], SKIN_SH, 2.2) +
    // High ruffled collar.
    path(`M${r1(n[0] - 5)} ${r1(n[1] - 1.4)}Q${r1(n[0])} ${r1(n[1] + 1.4)} ${r1(n[0] + 5)} ${r1(n[1] - 1.4)}L${r1(n[0] + 4.6)} ${r1(n[1] - 6)}Q${r1(n[0])} ${r1(n[1] - 4)} ${r1(n[0] - 4.6)} ${r1(n[1] - 6)}Z`, { fill: BLOUSE, stroke: INK, sw: 1.2 }) +
    path(`M${r1(n[0] - 3.4)} ${r1(n[1] - 4.6)}v3M${r1(n[0])} ${r1(n[1] - 3.6)}v3.6M${r1(n[0] + 3.4)} ${r1(n[1] - 4.6)}v3`, { stroke: BLOUSE_SH, sw: 0.8 })
  );
}

// ---- limbs -------------------------------------------------------------------------

function shin(l: LegJ, isFar: boolean): string {
  const c = isFar ? far(STOCKING) : STOCKING;
  const cs = isFar ? far(STOCKING_SH) : STOCKING_SH;
  return limb([l.knee, l.ankle], [5.4], [c], [cs], 1);
}

function shoeSide(ankle: Pt, rotRad: number, isFar: boolean): string {
  return group(
    path('M-3.4 -2.4Q2.4 -2.6 6.4 0Q9.6 1.6 9.4 4.2H0.4L-1 2.6L-2.4 5H-4.2Z', { fill: isFar ? far(SHOE) : SHOE, stroke: INK, sw: 1.3 }) +
      path('M1 -1.6l1.6 1.4M3 -1.2l1.4 1.2', { stroke: SHOE_SH, sw: 0.8 }) +
      path('M4 0.4Q6.6 1 8 2.6', { stroke: '#b8845a', sw: 0.9, opacity: isFar ? 0.4 : 1 }),
    `translate(${P(ankle)}) rotate(${r1((rotRad * 180) / Math.PI)})`
  );
}

function shoeFront(ankle: Pt, toe: number, back: boolean): string {
  return group(
    path(blob([[-3.2, -2.4], [3.2, -2.4], [4, 2], [3.4, 5], [-3.4, 5], [-4, 2]]), { fill: SHOE, stroke: INK, sw: 1.3 }) +
      (back ? path('M-2.6 3.6H2.6', { stroke: SHOE_SH, sw: 1.4 }) : path('M-1.6 -0.4h3.2M-1.6 1.2h3.2', { stroke: SHOE_SH, sw: 0.8 }) + ellipse(-1.4, 3, 0.9, 0.6, { fill: '#b8845a' })),
    `translate(${P(ankle)}) rotate(${r1(toe)})`
  );
}

type HandKind = 'grip' | 'palm' | 'finger' | 'hip' | 'wave' | 'hang' | 'skirt';

function arm(shoulder: Pt, hand: Pt, bend: number, kind: HandKind, isFar: boolean, shadeSide: number, freeAng?: number): { art: string; hand: string; end: Pt; dir: number } {
  const { mid, end } = ik(shoulder, hand, UPPER, FORE, bend);
  const c = isFar ? far(TWEED) : TWEED;
  const cs = isFar ? far(TWEED_SH) : TWEED_SH;
  const sk = isFar ? far(SKIN) : SKIN;
  let s = limb([shoulder, mid, end], [6.4, 5.6], [c, c], [cs, cs], shadeSide);
  const dir = dirOf(mid, end);
  s += seg(toward(end, dir, -0.6), toward(end, dir, 1.4), INK, 6.4, 'butt') + seg(toward(end, dir, -0.2), toward(end, dir, 1.2), isFar ? far(BLOUSE) : BLOUSE, 4.4, 'butt');
  const hp = toward(end, dir, 3.6);
  let h = '';
  if (kind === 'grip') h = fist(hp, dir, 3, sk, SKIN_SH);
  else if (kind === 'palm') h = openHand(hp, freeAng ?? dir, 2.8, sk, SKIN_SH, shadeSide);
  else if (kind === 'wave') h = openHand(hp, freeAng ?? -Math.PI / 2, 3, sk, SKIN_SH, shadeSide);
  else if (kind === 'finger') h = fingerHand(hp, freeAng ?? -Math.PI / 2, 2.8, sk);
  else if (kind === 'hip') h = fist(hp, dir, 2.9, sk, SKIN_SH);
  else h = mitt(hp, dir, 2.9, sk, SKIN_SH, shadeSide);
  return { art: s + h, hand: h, end: hp, dir };
}

// ---- poses -------------------------------------------------------------------------

function standLegs(view: View): { hip: Pt; legs: [LegJ, LegJ] } {
  if (view === 'side') {
    const hipY = ANKLE - (THIGH + SHIN - 0.6);
    const legs = [-1.6, 1.6].map((dx) => {
      const h: Pt = [CX - 1 + dx * 0.3, hipY];
      const ankle: Pt = [CX - 1.4 + dx, ANKLE];
      return { hip: h, knee: ik(h, ankle, THIGH, SHIN, 1).mid, ankle, rot: 0, lift: 0 };
    }) as [LegJ, LegJ];
    return { hip: [CX - 1, hipY], legs };
  }
  const hipY = ANKLE - (THIGH + SHIN - 0.4);
  const legs = [-1, 1].map((side) => {
    const h: Pt = [CX + side * 4.4, hipY];
    const ankle: Pt = [CX + side * 4, ANKLE];
    return { hip: h, knee: [CX + side * 4.2, (h[1] + ankle[1]) / 2] as Pt, ankle, rot: 0, lift: 0 };
  }) as [LegJ, LegJ];
  return { hip: [CX, hipY], legs };
}

function base(view: View): TPose {
  const { hip, legs } = standLegs(view);
  return {
    hip,
    legs,
    breath: 0,
    hands: [[hip[0] - 10, hip[1] - 8], [hip[0] + 14, hip[1] - 10]],
    pHand: 0,
    pAng: -0.32,
    free: 'palm',
    mouth: 'firm',
    blink: false,
    happy: false,
    look: [0, 0.2],
    brows: 0,
    tilt: 0,
    headDy: 0,
    sit: false,
  };
}

function idlePose(view: View, f: number): TPose {
  const p = base(view);
  const breath = [0, 0, 1, 1, 1, 1, 0, 0][f];
  p.breath = breath;
  p.headDy = -breath * 0.5;
  p.blink = f === 6;
  // Tap, tap: the pointer's tip bounces in her palm.
  const tap = f % 2;
  if (view === 'side') {
    // Held at the hip, angled up in front of her (the tip stays in the frame).
    const grip: Pt = [p.hip[0] + 3, p.hip[1] - 6];
    p.pAng = -0.8 - tap * 0.07;
    const palm = toward(grip, p.pAng, 25);
    p.hands = [[palm[0] + 1.6, palm[1] + 4 + tap * 0.6], grip];
    p.pHand = 1;
    p.free = 'palm';
  } else {
    p.hands = [[p.hip[0] - 9, p.hip[1] - 7], [p.hip[0] + 16, p.hip[1] - 13 + tap * 1.4]];
    p.pAng = -0.34 - tap * 0.06;
  }
  p.look = f >= 3 && f <= 5 ? [0.5, 0.2] : [0, 0.3];
  p.brows = f >= 3 && f <= 5 ? 1 : 0;
  return p;
}

function talkPose(view: View, f: number): TPose {
  const p = base(view);
  const sy = p.hip[1] - TORSO;
  p.breath = 1;
  p.mouth = (['a', 'firm', 'o', 'e'] as TMouth[])[f];
  p.brows = [1.6, 0.6, 2, 0.8][f];
  p.tilt = view === 'side' ? -4 : [-2, 1, -3, 1][f];
  p.headDy = [-0.6, 0, -0.8, 0][f];
  p.free = 'finger';
  // A raised finger that wags; the pointer hangs from the other hand.
  if (view === 'side') {
    tuckSide(p, 0);
    p.hands[1] = [p.hip[0] + 14, sy + 4 + (f % 2) * 1.6];
    p.freeAng = -Math.PI / 2 + (f % 2 ? 0.25 : -0.05);
  } else {
    tuckFront(p);
    p.hands[1] = [p.hip[0] + 19, sy + 2 + (f % 2) * 1.6];
    p.freeAng = -Math.PI / 2 + (f % 2 ? 0.3 : -0.1);
  }
  return p;
}

/** The pointer tucked under her arm like a swagger stick: the fist at the
 *  waist, the stick running up behind the arm and out behind the shoulder
 *  (front view: hands[0]). */
function tuckFront(p: TPose): void {
  p.hands[0] = [p.hip[0] - 10.6, p.hip[1] - 5];
  p.pHand = 0;
  p.pAng = -Math.PI / 2 - 0.24;
  p.pLen = 50;
  p.pBack = 6;
  p.pBehind = true;
}

/** Side view: tucked under the far (0) or near (1) arm, the stick running
 *  back and up past the armpit. */
function tuckSide(p: TPose, hand: number): void {
  p.hands[hand] = [p.hip[0] + (hand ? 8 : 6), p.hip[1] - 10];
  p.pHand = hand;
  p.pAng = Math.PI + 1.02;
  p.pLen = 44;
  p.pBack = 7;
}

function walkPose(view: View, f: number): TPose {
  const p = base(view);
  p.look = [0.6, 0.1];
  p.tilt = view === 'side' ? -4 : 0;
  if (view === 'side') {
    // Stiff little steps (the long skirt), nose in the air.
    const w = walkSide(CX - 1, ANKLE, THIGH, SHIN, f, 8, 0.3, 0.55, 1.4);
    p.hip = [CX - 1, w.hipY];
    p.legs = w.legs;
    const sy = p.hip[1] - TORSO;
    const sw = Math.sin(w.phase);
    tuckSide(p, 1);
    p.hands[0] = toward([p.hip[0] - 1, sy + 1], Math.PI / 2 + sw * 0.3, 37);
    p.free = 'hang';
  } else {
    // Short steps under the long skirt: each shoe lifts well clear, the hem
    // swings to the stepping leg, the shoulders bob.
    const w = walkFront(CX, ANKLE, THIGH + SHIN - 0.4, 4.4, f, 8, 6.4, 1.8, 4);
    p.hip = [CX, w.hipY];
    p.legs = w.legs;
    const sw = Math.sin(w.phase);
    p.hemSway = -sw * 2;
    tuckFront(p);
    p.hands[1] = [p.hip[0] + 13, p.hip[1] - 2 + sw * 2.4];
    p.free = 'hang';
    p.tilt = sw * 1.2;
  }
  return p;
}

function pointPose(view: View, f: number): TPose {
  const p = base(view);
  const sy = p.hip[1] - TORSO;
  p.breath = 1;
  p.brows = 1.4;
  p.look = [0.8, -0.4];
  p.free = 'hip';
  const tap = f % 2;
  if (view === 'side') {
    p.hands = [[p.hip[0] - 6, p.hip[1] - 12], [p.hip[0] + 20, sy - 6 - tap]];
    p.pHand = 1;
    p.pAng = -1.22 - tap * 0.05;
    p.tilt = -6;
  } else {
    p.hands = [[p.hip[0] - 15, p.hip[1] - 14], [p.hip[0] + 21, sy - 13 - tap]];
    p.pHand = 1;
    p.pAng = -1.2 - tap * 0.05;
    p.tilt = 4;
  }
  return p;
}

/** The finale: sitting on the giant Peanut's head, waving. Front only. */
function ridePose(f: number): TPose {
  const p = base('front');
  p.sit = true;
  const seat = SOLE - RIDE_SEAT;
  p.hip = [CX, seat - 5];
  // Knees apart over his head, the shins kicking in turn.
  const kick = [1, 0, -1, 0][f];
  p.legs = [-1, 1].map((side) => {
    const h: Pt = [CX + side * 5, seat - 4];
    const knee: Pt = [CX + side * 12, seat + 1];
    const up = side * kick > 0 ? 1 : 0;
    const ankle: Pt = [knee[0] + side * (2 + up * 5), knee[1] + SHIN * 0.72 - up * 6];
    return { hip: h, knee, ankle, rot: 0, lift: 0 };
  }) as [LegJ, LegJ];
  const sy = p.hip[1] - TORSO;
  // One hand waves, the other holds the pointer up like a flag.
  p.hands = [[CX - 35, sy - 22 + (f % 2) * 1.4], [CX + 33 + [0, 1.4, 0, -1.4][f], sy - 24]];
  p.free = 'wave';
  p.freeAng = -Math.PI / 2 + [0.1, 0.5, 0.1, -0.3][f];
  p.pHand = 0;
  p.pAng = -Math.PI / 2 - 0.12 + (f % 2) * 0.06;
  p.mouth = f % 2 ? 'wheee' : 'o';
  p.happy = true;
  p.brows = 2;
  p.tilt = [3, -2, 3, 6][f];
  return p;
}

// ---- assembly ------------------------------------------------------------------------

function drawFront(p: TPose, back: boolean, id: (n: string) => string, bare = false): string {
  const s: string[] = [];
  const [ll, rl] = p.legs;
  if (p.sit) {
    // Seated: thighs toward us under the skirt, shins dangling.
    s.push(shin(ll, false), shin(rl, false));
    s.push(shoeFront(ll.ankle, 14, back), shoeFront(rl.ankle, -14, back));
    const seat = SOLE - RIDE_SEAT;
    // The skirt stretched over her knees.
    const sk = blob([[CX - 9, seat - 13], [CX + 9, seat - 13], [CX + 13, seat - 6], [CX + 18, seat + 2], [CX + 16.4, seat + 6], [CX, seat + 3.4], [CX - 16.4, seat + 6], [CX - 18, seat + 2], [CX - 13, seat - 6]]);
    s.push(`<defs><clipPath id="${id('lap')}"><path d="${sk}"/></clipPath></defs>`);
    s.push(path(sk, { fill: SKIRT }) + clipped(id('lap'), ellipse(CX + 11, seat, 4, 10, { fill: TWEED_SH })) + tweed(id('lap'), CX - 16, seat - 14, CX + 16, seat + 12) + path(sk, { stroke: INK, sw: OUT }));
    s.push(path(`M${r1(CX - 11)} ${r1(seat - 3)}Q${r1(CX - 5)} ${r1(seat)} ${r1(CX - 1)} ${r1(seat + 3)}M${r1(CX + 11)} ${r1(seat - 3)}Q${r1(CX + 5)} ${r1(seat)} ${r1(CX + 1)} ${r1(seat + 3)}`, { stroke: TWEED_SH, sw: 1.1 }));
  } else {
    s.push(shin(ll, false), shin(rl, false));
    s.push(shoeFront(ll.ankle, -4, back), shoeFront(rl.ankle, 4, back));
  }
  const tor = torsoFront(p, back, id);
  const sy = p.hip[1] - TORSO - p.breath * 0.6 + 1;
  const shL: Pt = [p.hip[0] - 10.4, sy];
  const shR: Pt = [p.hip[0] + 10.4, sy];
  const kinds: [HandKind, HandKind] = p.pHand === 0 ? ['grip', p.free] : [p.free, 'grip'];
  const aL = arm(shL, p.hands[0], back && p.overBend ? -p.overBend : -1, kinds[0], false, 1, p.free === 'palm' ? -0.3 : p.freeAng);
  const aR = arm(shR, p.hands[1], back ? 1 : (p.overBend ?? 1), kinds[1], false, 1, p.free === 'palm' ? Math.PI + 0.3 : p.freeAng);
  const held = p.pHand === 0 ? aL : aR;
  const ptr = bare ? '' : pointer(held.end, p.pAng, p.pLen ?? (p.sit ? 40 : 50), p.pBack);
  const hc: Pt = [p.hip[0], tor.neck[1] - 25.4 + p.headDy];
  const head = group(back ? headBack(id) : headFront(p, id), `translate(${P(hc)}) rotate(${r1(p.tilt)})`);
  if (back) {
    s.push(ptr, aL.art, aR.art, tor.art, group(chainBack(), `translate(${P(hc)}) rotate(${r1(p.tilt)})`), neckArt(tor.neck, hc, false), head);
    return s.join('');
  }
  if (p.pBehind) s.push(ptr);
  s.push(tor.art);
  // The whistle on its string.
  const wc: Pt = [p.hip[0] - 4.6, p.hip[1] - 23 - p.breath * 0.6];
  s.push(path(`M${r1(tor.neck[0] - 3.6)} ${r1(tor.neck[1] + 1)}Q${r1(wc[0] - 2)} ${r1(wc[1] - 8)} ${r1(wc[0] - 2.4)} ${r1(wc[1] - 1.2)}M${r1(tor.neck[0] + 3.6)} ${r1(tor.neck[1] + 1)}Q${r1(wc[0] + 2)} ${r1(wc[1] - 10)} ${r1(wc[0] - 2.2)} ${r1(wc[1] - 1.2)}`, { stroke: '#e2302a', sw: 0.8 }));
  s.push(whistle(wc, 74));
  s.push(neckArt(tor.neck, hc, false));
  if (p.free === 'palm') {
    // The pointer rests in her open palm: the palm under the tip, the grip on top.
    s.push(aL.art, aR.art, ptr, held.hand);
  } else s.push(p.pBehind ? '' : ptr, aL.art, p.overBend ? '' : aR.art);
  s.push(head);
  if (p.hanky !== undefined) s.push(p.hanky < 0 ? hankyArt([aR.end[0], aR.end[1] + 6], 0, false) : group(hankyArt([0.6, 10.4], p.hanky, false), `translate(${P(hc)}) rotate(${r1(p.tilt)})`));
  if (p.overBend) s.push(aR.art);
  return s.join('');
}

function drawSide(p: TPose, id: (n: string) => string, bare = false): string {
  const s: string[] = [];
  const [fl, nl] = p.legs;
  const tor = torsoSide(p, id);
  const sy = p.hip[1] - TORSO - p.breath * 0.6 + 1.4;
  const kinds: [HandKind, HandKind] = p.pHand === 0 ? ['grip', p.free] : [p.free, 'grip'];
  const aF = arm([p.hip[0] - 1.4, sy + 0.6], p.hands[0], -1, kinds[0], true, -1, p.free === 'palm' ? Math.PI - 0.2 : p.freeAng);
  const aN = arm([p.hip[0] + 0.6, sy], p.hands[1], p.overBend ?? -1, kinds[1], false, -1, p.free === 'palm' ? Math.PI - 0.2 : p.freeAng);
  const held = p.pHand === 0 ? aF : aN;
  const ptr = bare ? '' : pointer(held.end, p.pAng, p.pLen, p.pBack);
  const hc: Pt = [tor.neck[0] + 2.4, tor.neck[1] - 24.6 + p.headDy];
  if (p.pHand === 0) s.push(ptr);
  s.push(aF.art);
  s.push(shin(fl, true), shoeSide(fl.ankle, fl.rot, true));
  s.push(shin(nl, false), shoeSide(nl.ankle, nl.rot, false));
  s.push(tor.art);
  s.push(neckArt(tor.neck, hc, true));
  const wc: Pt = [p.hip[0] + 8.4, p.hip[1] - 25 - p.breath * 0.6];
  s.push(path(`M${r1(tor.neck[0] + 2)} ${r1(tor.neck[1] + 1)}Q${r1(wc[0])} ${r1(wc[1] - 8)} ${r1(wc[0] - 0.4)} ${r1(wc[1] - 1.4)}`, { stroke: '#e2302a', sw: 0.8 }));
  s.push(whistle(wc, 80));
  if (p.pHand === 1) {
    if (p.free === 'palm') s.push(aN.art, ptr, aN.hand);
    else s.push(ptr, aN.art);
  } else if (!p.overBend) s.push(aN.art);
  if (p.free === 'palm' && p.pHand === 1) s.push(aF.hand);
  s.push(group(headSide(p, id), `translate(${P(hc)}) rotate(${r1(p.tilt)})`));
  if (p.hanky !== undefined) s.push(p.hanky < 0 ? hankyArt([aN.end[0], aN.end[1] + 6], 0, true) : group(hankyArt([14.6, 9], p.hanky, true), `translate(${P(hc)}) rotate(${r1(p.tilt)})`));
  if (p.overBend) s.push(aN.art);
  return s.join('');
}

/** `bare`: without her pointer (chapter 2: Kit has it), the same hands. */
function draw(variant: ActorVariant, pose: string, f: number, bare = false): string {
  const id = idsFor(bare ? 'twigg-bare' : 'twigg', variant, pose, f);
  if (pose === 'ride') return drawFront(ridePose(f), variant === 'back', id, bare);
  const view: View = variant;
  const p = pose === 'walk' ? walkPose(view, f) : pose === 'talk' ? talkPose(view, f) : pose === 'point' ? pointPose(view, f) : idlePose(view, f);
  if (view === 'back') return drawFront(mirrored(p), true, id, bare);
  return view === 'side' ? drawSide(p, id, bare) : drawFront(p, false, id, bare);
}

/** Seen from behind, her right hand is on the screen's right: mirror the
 *  front pose about the centre line. */
function mirrored(p: TPose): TPose {
  const m = (q: Pt): Pt => [2 * CX - q[0], q[1]];
  const leg = (l: LegJ): LegJ => ({ ...l, hip: m(l.hip), knee: m(l.knee), ankle: m(l.ankle) });
  return {
    ...p,
    hip: m(p.hip),
    legs: [leg(p.legs[1]), leg(p.legs[0])],
    hands: [m(p.hands[1]), m(p.hands[0])],
    pHand: 1 - p.pHand,
    pAng: Math.PI - p.pAng,
    freeAng: p.freeAng === undefined ? undefined : Math.PI - p.freeAng,
    tilt: -p.tilt,
    hemUp: p.hemUp && [p.hemUp[1], p.hemUp[0]],
    roll: p.roll && -p.roll,
  };
}

export const TWIGG_ACTOR: SvgActorAsset = {
  key: 'twigg',
  width: W,
  height: H,
  poses: {
    idle: { frames: 8, frameRate: 5 },
    walk: { frames: 8, frameRate: 9 },
    talk: { frames: 4, frameRate: 6 },
    point: { frames: 2, frameRate: 3 },
    ride: { frames: 4, frameRate: 6 },
  },
  draw,
};

/** Mrs Twigg without her pointer (chapter 2, at the canal: Kit has it until
 *  she gives it back in the finale). The actor's `textureSet` getter picks it. */
export const TWIGG_BARE_ACTOR: SvgActorAsset = {
  key: 'twigg-bare',
  width: W,
  height: H,
  poses: {
    idle: { frames: 8, frameRate: 5 },
    walk: { frames: 8, frameRate: 9 },
    talk: { frames: 4, frameRate: 6 },
    point: { frames: 2, frameRate: 3 },
  },
  draw: (variant, pose, f) => draw(variant, pose, f, true),
};

// ---- chapter 3: the tracksuit (`twigg-jog`, `twigg-puff`, `twigg-sit`) ----------------------

/*
 * Saturday is her running day: the same puppet in a green tracksuit with two
 * white stripes down the arms and legs, white trainers and a white sweatband,
 * the bun with its three pencils, the glasses chain bouncing.
 *
 * Three texture sets, one per posture, so the posture holds while she
 * talks (a stance only replaces idle: she would jog again for every line —
 * the reason Mrs Dollop's `dollop-eek` is a set). Frames are W×H like her
 * other sets (the actor's hotspot keeps its width). The actor's getter
 * (actors.ts) picks the set from the flags:
 * - `twigg-jog` (chapter 3 until `c3TwiggStopped`): idle = jogging on the
 *   spot (4), walk = jogging (4), talk (2, still jogging on the spot);
 * - `twigg-puff` (from `c3TwiggStopped`): idle = `puff` (2: hands on knees,
 *   bent over, puffing like a train, steam from her mouth), talk = the same
 *   talking (2), walk = jogging (4), and `jog` / `jogtalk` (her jog on the
 *   spot and its talk, 4 + 2) for the start of the rule-seven scene, which
 *   sets the flag before she stops;
 * - `twigg-sit` (from `c3TwiggJoined`: the drum scene at the canal, the
 *   roof): idle = sitting on an upturned flower pot — part of the frame —
 *   with two pencils from her bun resting on her knees (2), talk = the same
 *   talking (2), walk = jogging (4), `drum` / `drumtalk` (2 + 2: drumming
 *   with the two pencils, one left in the bun; `drum` is her stance while
 *   the band plays) and `puff` (2: the drum scene starts while she still
 *   stands puffing).
 * A line said while she walks shows the set's talk frames (the engine's
 * talk pose wins over walk): under `twigg-puff` and `twigg-sit` a room
 * keeps her walking with `ctx.animate('twigg', 'walk', { talk: 'walk' })`
 * and ends it with `ctx.animate('twigg', null)` once she has arrived.
 */

const TRACK = '#2f9a56';
const TRACK_SH = '#1f6e3c';
const TRACK_HI = '#5cc47e';
const STRIPE = '#ffffff';
const TRAINER = '#f6f6f1';
const TRAINER_SH = '#c9ced8';
const TRAINER_SOLE = '#aeb5c0';
const POT = '#d2733e';
const POT_SH = '#a4512a';
const POT_HI = '#eb9a64';
const STEAM = '#ffffff';
/** `drum` / `sit`: the seat (the pot's upturned bottom) above the frame bottom. */
export const TWIGG_POT_SEAT = 27;
/** `drum`, frame px: where her pencils come down (facing right, and in the
 *  front view to screen right) — 42 px above her feet, 44 px right of her
 *  centre line; the other pencil lands up to 8 px left of it. Room art puts
 *  the drum's skin there: on the roof (feet (440, 380), scale 0.97) that is
 *  room (483, 339), so the drum art reaches left to about x 482 while its
 *  hotspot keeps x 500 (spec §2.8, clear of her actor hotspot). */
export const TWIGG_DRUM_HIT: Pt = [92, 120];

type JHand = 'fist' | 'knee' | 'pencil' | 'finger';

interface JPose {
  hip: Pt;
  legs: [LegJ, LegJ];
  /** Torso lean (radians): side view tips forward (toward +x); front view
   *  foreshortens the torso (bending toward us). */
  lean: number;
  /** Side: [far, near]; front/back: [screen-left, screen-right]. */
  hands: [Pt, Pt];
  kinds: [JHand, JHand];
  /** Pencil (or raised finger) direction per hand. */
  angs: [number, number];
  /** Elbow bend direction per arm (ik), default: outward. */
  bends?: [number, number];
  /** Front view: the forearms come toward us (running arms), drawn short. */
  foreshorten?: boolean;
  mouth: TMouth;
  blink: boolean;
  look: Pt;
  brows: number;
  tilt: number;
  headDy: number;
  /** Head offset forward/up from the neck (side view, bent over). */
  headDx?: number;
  chain: number;
  pencils: number;
  sit: boolean;
  /** Puffs of breath in front of her mouth (0 = none). */
  steam: number;
}

/** A point `len` px from p at angle `a` from straight down (+ = toward +x). */
const down = (p: Pt, len: number, a: number): Pt => [p[0] + Math.sin(a) * len, p[1] + Math.cos(a) * len];

/** Two white stripes along a limb (`side` +1/-1: which edge, in screen x;
 *  0: down its middle). */
function stripes(joints: Pt[], w: number, side: number, isFar: boolean): string {
  let s = '';
  const c = isFar ? far(STRIPE) : STRIPE;
  for (let i = 0; i < joints.length - 1; i++) {
    const a = joints[i];
    const b = joints[i + 1];
    const ang = dirOf(a, b);
    let n = ang + Math.PI / 2;
    if (side && Math.cos(n) * side < 0) n += Math.PI;
    const offs = side ? [w * 0.16, w * 0.36] : [-w * 0.15, w * 0.15];
    for (const o of offs) {
      const a2 = toward(toward(a, n, o), ang, i === 0 ? 1.4 : -0.4);
      const b2 = toward(toward(b, n, o), ang, i === joints.length - 2 ? -1.6 : 0.4);
      s += seg(a2, b2, c, 0.95, 'butt');
    }
  }
  return s;
}

/** A pencil in her fist: from the grip along `ang`, point first. */
function heldPencil(g: Pt, ang: number, isFar: boolean): string {
  const tail = toward(g, ang + Math.PI, 4.4);
  const tip = toward(g, ang, 10.6);
  const wood = toward(g, ang, 8);
  const y = isFar ? far(PENCIL) : PENCIL;
  return (
    seg(tail, tip, INK, 4.2) +
    seg(toward(tail, ang, 2.2), wood, y, 2.2, 'butt') +
    seg(tail, toward(tail, ang, 2.2), ERASER, 2.2, 'butt') +
    seg(toward(tail, ang, 2), toward(tail, ang, 2.9), '#c8ccd4', 2.4, 'butt') +
    seg(wood, toward(tip, ang, -0.6), '#f4d6a8', 2, 'butt') +
    seg(toward(tip, ang, -1.4), tip, INK, 1.4)
  );
}

function trackArm(shoulder: Pt, hand: Pt, bend: number, kind: JHand, isFar: boolean, shadeSide: number, ang: number, lens: [number, number] = [UPPER, FORE]): { art: string; hand: string; end: Pt } {
  const { mid, end } = ik(shoulder, hand, lens[0], lens[1], bend);
  const c = isFar ? far(TRACK) : TRACK;
  const cs = isFar ? far(TRACK_SH) : TRACK_SH;
  const sk = isFar ? far(SKIN) : SKIN;
  let s = limb([shoulder, mid, end], [6.8, 6], [c, c], [cs, cs], shadeSide);
  // The stripes run down the outside of the arm (away from the elbow's bend).
  const outer = Math.sign(mid[0] - (shoulder[0] + end[0]) / 2) || shadeSide;
  s += stripes([shoulder, mid, end], 6.4, outer, isFar);
  const dir = dirOf(mid, end);
  // The ribbed cuff.
  s += seg(toward(end, dir, -2.2), toward(end, dir, 0.4), INK, 7.6, 'butt') + seg(toward(end, dir, -1.8), toward(end, dir, 0), cs, 5.6, 'butt');
  const hp = toward(end, dir, 3.2);
  let h: string;
  if (kind === 'knee') h = mitt(hp, dir, 3, sk, SKIN_SH, shadeSide);
  else if (kind === 'finger') h = fingerHand(hp, ang, 2.8, sk);
  else if (kind === 'pencil') h = heldPencil(hp, ang, isFar) + fist(hp, ang - Math.PI / 2, 2.9, sk, SKIN_SH);
  else h = fist(hp, dir, 2.9, sk, SKIN_SH);
  return { art: s + h, hand: h, end: hp };
}

function trainerFront(ankle: Pt, toe: number, back: boolean): string {
  return group(
    path(blob([[-3.6, -2.6], [3.6, -2.6], [4.6, 1.6], [4.4, 5.2], [-4.4, 5.2], [-4.6, 1.6]]), { fill: TRAINER, stroke: INK, sw: 1.3 }) +
      path('M-4.2 3.4H4.2', { stroke: TRAINER_SOLE, sw: 1.6 }) +
      (back ? path('M-2 -1.4h4', { stroke: TRAINER_SH, sw: 1 }) : path('M-1.8 -1.2l3.6 0.8M-1.8 0.4l3.6 0.8', { stroke: TRAINER_SH, sw: 0.8 }) + path('M-3.8 1.6l1.6 -2.2', { stroke: TRACK, sw: 1 })),
    `translate(${P(ankle)}) rotate(${r1(toe)})`
  );
}

function trainerSide(ankle: Pt, rotRad: number, isFar: boolean): string {
  const c = isFar ? far(TRAINER) : TRAINER;
  return group(
    path('M-4 -2.8Q2 -3.2 6.6 -0.4Q10 1.4 10 4.4H-4.4Q-5.4 1 -4 -2.8Z', { fill: c, stroke: INK, sw: 1.3 }) +
      path('M-4.6 3.2H9.8', { stroke: isFar ? far(TRAINER_SOLE) : TRAINER_SOLE, sw: 1.8 }) +
      path('M-1 -1.8l2.6 3M1.6 -2l2.4 3', { stroke: isFar ? far(TRACK) : TRACK, sw: 1 }) +
      path('M4.4 -1.2l1 1.4', { stroke: TRAINER_SH, sw: 0.8 }),
    `translate(${P(ankle)}) rotate(${r1((rotRad * 180) / Math.PI)})`
  );
}

/** A tracksuit leg: baggy thigh and shin, the stripes, a ribbed ankle cuff. */
function trackLeg(l: LegJ, isFar: boolean, stripeSide: number): string {
  const c = isFar ? far(TRACK) : TRACK;
  const cs = isFar ? far(TRACK_SH) : TRACK_SH;
  let s = limb([l.hip, l.knee, l.ankle], [9, 7.6], [c, c], [cs, cs], stripeSide || 1);
  s += stripes([l.hip, l.knee, l.ankle], 8, stripeSide, isFar);
  const dir = dirOf(l.knee, l.ankle);
  s += seg(toward(l.ankle, dir, -3), toward(l.ankle, dir, -0.6), INK, 9.4, 'butt') + seg(toward(l.ankle, dir, -2.6), toward(l.ankle, dir, -0.9), cs, 7.4, 'butt');
  return s;
}

/** The upturned terracotta flower pot she sits on (`drum`). */
function potArt(cx: number): string {
  const top = SOLE - TWIGG_POT_SEAT;
  const d = `M${r1(cx - 10)} ${r1(top)}L${r1(cx + 10)} ${r1(top)}L${r1(cx + 13.4)} ${r1(SOLE - 6)}L${r1(cx - 13.4)} ${r1(SOLE - 6)}Z`;
  return (
    path(d, { fill: POT, stroke: INK, sw: OUT }) +
    path(`M${r1(cx + 5)} ${r1(top + 1)}L${r1(cx + 8)} ${r1(SOLE - 7)}`, { stroke: POT_SH, sw: 3 }) +
    path(`M${r1(cx - 6)} ${r1(top + 2)}L${r1(cx - 8)} ${r1(SOLE - 8)}`, { stroke: POT_HI, sw: 1.6 }) +
    // The rim, on the ground.
    path(`M${r1(cx - 15)} ${r1(SOLE - 7)}H${r1(cx + 15)}V${r1(SOLE - 0.6)}H${r1(cx - 15)}Z`, { fill: POT, stroke: INK, sw: OUT }) +
    path(`M${r1(cx + 6)} ${r1(SOLE - 6)}H${r1(cx + 14)}`, { stroke: POT_SH, sw: 2.4 }) +
    // The drainage hole on top, under her.
    ellipse(cx, top, 10, 2, { fill: POT_SH, stroke: INK, sw: 1.2 })
  );
}

/** Her puffs of breath: small white clouds ahead of her mouth (room for
 *  them is inside the frame: `at` is where the first one sits). */
function steamArt(at: Pt, n: number, dir: number): string {
  let s = '';
  for (let i = 0; i < n; i++) {
    const c: Pt = [at[0] + dir * i * 6, at[1] - i * 3.4];
    const r = 2.6 + i * 0.9;
    s += circle(c[0], c[1], r + 0.9, { fill: '#9ab4c8' }) + circle(c[0], c[1], r, { fill: STEAM }) + circle(c[0] + dir * r * 0.5, c[1] - r * 0.4, r * 0.62, { fill: '#9ab4c8' }) + circle(c[0] + dir * r * 0.5, c[1] - r * 0.4, r * 0.62 - 0.9, { fill: STEAM });
  }
  return s;
}

/** The tracksuit top, front (or back): the jacket's cut, a zip, a ribbed hem. */
function jogTorsoFront(p: JPose, back: boolean, id: (n: string) => string): { art: string; neck: Pt } {
  const hip = p.hip;
  const k = Math.cos(p.lean);
  const at = (list: Pt[]) => list.map(([x, y]) => [hip[0] + x * (y < -8 ? 1 : 1.06), hip[1] + y * k] as Pt);
  const s: string[] = [];
  // The trousers' seat, under the top's hem.
  if (!p.sit) {
    const seat = blob([[hip[0] - 9.6, hip[1] - 5], [hip[0] + 9.6, hip[1] - 5], [hip[0] + 10.6, hip[1] + 4], [hip[0] + 4, hip[1] + 7], [hip[0], hip[1] + 8.4], [hip[0] - 4, hip[1] + 7], [hip[0] - 10.6, hip[1] + 4]]);
    s.push(path(seat, { fill: TRACK, stroke: INK, sw: OUT }));
  }
  const body: Pt[] = [[-11, -40.4], [-3.4, -41.6], [3.4, -41.6], [11, -40.4], [12.6, -36], [11, -24], [10.4, -12], [11.6, 2], [0, 3.4], [-11.6, 2], [-10.4, -12], [-11, -24], [-12.6, -36]];
  const d = blob(at(body));
  s.push(`<defs><clipPath id="${id('top')}"><path d="${d}"/></clipPath></defs>`);
  s.push(path(d, { fill: TRACK }));
  s.push(clipped(id('top'), ellipse(hip[0] + (back ? -12 : 12), hip[1] - 18 * k, 5, 26 * k, { fill: TRACK_SH }) + path(`M${r1(hip[0] - 9)} ${r1(hip[1] - 36 * k)}Q${r1(hip[0] - 10)} ${r1(hip[1] - 24 * k)} ${r1(hip[0] - 8.4)} ${r1(hip[1] - 12 * k)}`, { stroke: TRACK_HI, sw: 1.3 })));
  // The ribbed hem.
  s.push(clipped(id('top'), path(`M${r1(hip[0] - 13)} ${r1(hip[1] - 2 * k)}H${r1(hip[0] + 13)}`, { stroke: TRACK_SH, sw: 3.4 }) + path(`M${r1(hip[0] - 8)} ${r1(hip[1] - 3.4 * k)}v3M${r1(hip[0] - 4)} ${r1(hip[1] - 3.4 * k)}v3M${r1(hip[0] + 4)} ${r1(hip[1] - 3.4 * k)}v3M${r1(hip[0] + 8)} ${r1(hip[1] - 3.4 * k)}v3`, { stroke: TRACK_HI, sw: 0.7 })));
  s.push(path(d, { stroke: INK, sw: OUT }));
  const neck: Pt = [hip[0], hip[1] - 41.6 * k];
  if (back) {
    s.push(path(`M${r1(hip[0] - 7)} ${r1(neck[1] + 6)}Q${r1(hip[0])} ${r1(neck[1] + 8)} ${r1(hip[0] + 7)} ${r1(neck[1] + 6)}`, { stroke: TRACK_SH, sw: 1.1 }));
    return { art: s.join(''), neck };
  }
  // The zip down the middle, and a white stripe of piping either side of it.
  s.push(path(`M${r1(hip[0])} ${r1(neck[1] + 2)}V${r1(hip[1] + 2.4)}`, { stroke: '#dfe4ea', sw: 1.3 }) + path(`M${r1(hip[0])} ${r1(neck[1] + 2)}V${r1(hip[1] + 2.4)}`, { stroke: INK, sw: 0.5, extra: 'stroke-dasharray="0.8 0.8"' }));
  // A pocket each side.
  for (const sg of [-1, 1]) s.push(path(`M${r1(hip[0] + sg * 3.6)} ${r1(hip[1] - 12 * k)}L${r1(hip[0] + sg * 8.6)} ${r1(hip[1] - 9 * k)}`, { stroke: TRACK_SH, sw: 1.2 }));
  return { art: s.join(''), neck };
}

function jogTorsoSide(p: JPose, id: (n: string) => string): { art: string; neck: Pt } {
  const hip = p.hip;
  const ca = Math.cos(p.lean);
  const sa = Math.sin(p.lean);
  const rotP = ([x, y]: Pt): Pt => [hip[0] + x * ca - y * sa, hip[1] + x * sa + y * ca];
  const s: string[] = [];
  if (!p.sit) {
    const seat = blob(([[-8.4, -4], [6.4, -4], [8.6, 4], [2, 8], [-6, 8], [-10, 4]] as Pt[]).map(rotP));
    s.push(path(seat, { fill: TRACK, stroke: INK, sw: OUT }));
  }
  const pts: Pt[] = [[-7, -40.4], [1.4, -42], [6.6, -39], [8.4, -30], [7, -20], [6.6, -10], [8, 2], [7.6, 4], [-1, 5], [-8.8, 3.6], [-8.4, -6], [-7, -20], [-8.6, -32]];
  const d = blob(pts.map(rotP));
  s.push(`<defs><clipPath id="${id('top')}"><path d="${d}"/></clipPath></defs>`);
  s.push(path(d, { fill: TRACK }));
  const hemA = rotP([-12, 0.6]);
  const hemB = rotP([12, 0.6]);
  s.push(clipped(id('top'), group(ellipse(-8, -16, 4, 26, { fill: TRACK_SH }), `translate(${P(hip)}) rotate(${r1((p.lean * 180) / Math.PI)})`) + seg(hemA, hemB, TRACK_SH, 3.4, 'butt')));
  s.push(path(d, { stroke: INK, sw: OUT }));
  // The zip at the front edge, the collar's piping.
  const z0 = rotP([6, -38]);
  const z1 = rotP([7.2, 2]);
  s.push(seg(z0, z1, '#dfe4ea', 1.2));
  // A pocket.
  s.push(seg(rotP([1, -12]), rotP([5.4, -9.6]), TRACK_SH, 1.2));
  return { art: s.join(''), neck: rotP([1, -41.6]) };
}

/** The long neck in the tracksuit's stand-up collar (white piping, zip pull). */
function jogNeck(neck: Pt, headC: Pt, side: boolean): string {
  const top: Pt = side ? [headC[0] - 2, headC[1] + 10] : [headC[0], headC[1] + 10];
  const n: Pt = side ? [neck[0] + 0.4, neck[1] + 2] : [neck[0], neck[1] + 2];
  return (
    seg(top, n, INK, 7.6 + OUT * 2) +
    seg(top, n, SKIN, 7.6) +
    seg([top[0] + (side ? -1.6 : 1.8), top[1] + 1], [n[0] + (side ? -1.6 : 1.8), n[1] - 3], SKIN_SH, 2.2) +
    path(`M${r1(n[0] - 6)} ${r1(n[1] - 0.6)}Q${r1(n[0])} ${r1(n[1] + 2)} ${r1(n[0] + 6)} ${r1(n[1] - 0.6)}L${r1(n[0] + 5.4)} ${r1(n[1] - 5.4)}Q${r1(n[0])} ${r1(n[1] - 3.4)} ${r1(n[0] - 5.4)} ${r1(n[1] - 5.4)}Z`, { fill: TRACK, stroke: INK, sw: 1.2 }) +
    path(`M${r1(n[0] - 5.2)} ${r1(n[1] - 4.4)}Q${r1(n[0])} ${r1(n[1] - 2.4)} ${r1(n[0] + 5.2)} ${r1(n[1] - 4.4)}`, { stroke: STRIPE, sw: 1 }) +
    (side ? '' : path(`M${r1(n[0])} ${r1(n[1] - 2.6)}V${r1(n[1] + 2.4)}`, { stroke: '#dfe4ea', sw: 1.2 }) + path(`M${r1(n[0] - 0.9)} ${r1(n[1] + 1.4)}h1.8v2.6h-1.8Z`, { fill: SILVER, stroke: INK, sw: 0.6 }))
  );
}

// ---- jog poses ----------------------------------------------------------------------

function jogBase(view: View): JPose {
  const { hip, legs } = standLegs(view);
  return {
    hip,
    legs,
    lean: 0,
    hands: [[hip[0] - 12, hip[1] - 20], [hip[0] + 12, hip[1] - 20]],
    kinds: ['fist', 'fist'],
    angs: [0, 0],
    mouth: 'firm',
    blink: false,
    look: [0, 0.2],
    brows: 0,
    tilt: 0,
    headDy: 0,
    chain: 0,
    pencils: 3,
    sit: false,
    steam: 0,
  };
}

/** Jogging on the spot: knees up in turn (f 0 and 2), landing in between
 *  (f 1 and 3) with the knees bent; the arms pump the other way. */
function jogSpot(view: View, f: number): JPose {
  const p = jogBase(view);
  const up = f === 0 ? 0 : f === 2 ? 1 : -1; // which leg is up (-1: none)
  const land = up < 0;
  const hipY = ANKLE - (THIGH + SHIN - 0.4) - (land ? -2.2 : 0.8);
  if (view === 'side') {
    p.hip = [CX - 1, hipY];
    p.legs = [0, 1].map((i) => {
      const h: Pt = [CX - 1 + (i ? 1.2 : -1.2), hipY];
      if (i === up) {
        const knee = down(h, THIGH, 1.15);
        const ankle = down(knee, SHIN, -0.35);
        return { hip: h, knee, ankle, rot: 0.25, lift: ANKLE - ankle[1] };
      }
      const ankle: Pt = [CX - 1.6 + (i ? 1.6 : -1.6), ANKLE];
      return { hip: h, knee: ik(h, ankle, THIGH, SHIN, 1).mid, ankle, rot: 0, lift: 0 };
    }) as [LegJ, LegJ];
    const sy = hipY - TORSO;
    // Bent arms: the arm on the far side forward when the near knee is up.
    const fw = up === 1 ? 1 : up === 0 ? -1 : 0;
    p.hands = [[p.hip[0] + 4 + fw * 6, sy + 22 - fw * 2], [p.hip[0] + 4 - fw * 6, sy + 22 + fw * 2]];
    p.bends = [-1, -1];
    p.tilt = -3;
  } else {
    p.hip = [CX, hipY];
    p.legs = [-1, 1].map((side, i) => {
      const h: Pt = [CX + side * 4.4, hipY];
      if (i === up) {
        // The knee comes up toward us: a short thigh, the shin hanging.
        const knee: Pt = [h[0] + side * 0.6, hipY + 15];
        const ankle: Pt = [h[0] + side * 0.2, ANKLE - 9];
        return { hip: h, knee, ankle, rot: 0, lift: 9 };
      }
      const ankle: Pt = [CX + side * 4.6, ANKLE];
      const knee: Pt = [(h[0] + ankle[0]) / 2 + side * (land ? 1.6 : 0.6), (h[1] + ankle[1]) / 2];
      return { hip: h, knee, ankle, rot: 0, lift: 0 };
    }) as [LegJ, LegJ];
    const sy = hipY - TORSO;
    // Running arms, forearms toward us: the fist up and in when it swings
    // forward, down and out when it swings back.
    const sw = up === 0 ? 1 : up === 1 ? -1 : 0;
    const fist = (side: number, fwd: number): Pt => [p.hip[0] + side * (10.4 - fwd * 2.2), sy + 20 - fwd * 4.4];
    p.hands = [fist(-1, -sw), fist(1, sw)];
    p.foreshorten = true;
    p.tilt = sw * 1.4;
  }
  p.chain = [0.8, 0, -0.8, 0][f];
  p.headDy = land ? 0.8 : 0;
  p.mouth = f % 2 ? 'firm' : 'o';
  p.look = [0.4, 0.2];
  return p;
}

function jogTalk(view: View, f: number): JPose {
  const p = jogSpot(view, f * 2);
  p.mouth = f ? 'e' : 'a';
  p.brows = f ? 0.6 : 1.6;
  p.look = view === 'side' ? [0.6, 0] : [0.2, 0.1];
  return p;
}

function jogRun(view: View, f: number): JPose {
  const p = jogBase(view);
  p.look = [0.6, 0.1];
  p.mouth = f % 2 ? 'o' : 'firm';
  if (view === 'side') {
    // Long, springy strides, leaning in, the arms pumping (elbows bent).
    const w = walkSide(CX - 3, ANKLE, THIGH, SHIN, f, 4, 0.6, 1.45, 1.4);
    p.hip = [CX - 3, w.hipY - 1.6 * Math.abs(Math.cos(w.phase))];
    p.legs = w.legs.map((l) => ({ ...l, hip: [l.hip[0], p.hip[1]] as Pt, knee: [l.knee[0], l.knee[1] - (w.hipY - p.hip[1])] as Pt, ankle: [l.ankle[0], l.ankle[1] - (w.hipY - p.hip[1])] as Pt })) as [LegJ, LegJ];
    p.lean = 0.16;
    const sw = Math.sin(w.phase);
    const sy = p.hip[1] - TORSO;
    p.hands = [[p.hip[0] + 8 - sw * 10, sy + 22 + sw * 3], [p.hip[0] + 8 + sw * 10, sy + 22 - sw * 3]];
    p.bends = [-1, -1];
    p.tilt = -2;
    p.headDx = 3;
    p.chain = -0.6 + Math.cos(w.phase) * 0.4;
  } else {
    const w = walkFront(CX, ANKLE, THIGH + SHIN - 0.4, 4.4, f, 4, 8.4, 2.6, 4.8);
    p.hip = [CX, w.hipY];
    p.legs = w.legs.map((l) => (l.lift > 1 ? { ...l, knee: [l.knee[0], l.knee[1] - l.lift * 0.5] as Pt } : l)) as [LegJ, LegJ];
    const sw = Math.sin(w.phase);
    const sy = p.hip[1] - TORSO;
    const fist = (side: number, fwd: number): Pt => [p.hip[0] + side * (10.4 - fwd * 2.4), sy + 20 - fwd * 5];
    p.hands = [fist(-1, sw), fist(1, -sw)];
    p.foreshorten = true;
    p.tilt = sw * 1.6;
    p.chain = sw * 0.9;
  }
  return p;
}

/** Stopped: hands on knees, bent over, puffing like a train. */
function puffPose(view: View, f: number, talk: boolean): JPose {
  const p = jogBase(view);
  p.mouth = talk ? (f ? 'e' : 'a') : f ? 'o' : 'a';
  p.steam = talk ? 0 : f ? 2 : 1;
  p.brows = talk ? 1.4 : 2;
  p.blink = !talk && f === 1;
  p.look = [0.5, -0.4];
  const breath = f ? 1.2 : 0;
  if (view === 'side') {
    // Hips back over the heels, knees bent forward, so the bent-over torso
    // and the head looking ahead stay inside the frame.
    const hip: Pt = [CX - 23, ANKLE - 41 + breath * 0.2];
    p.hip = hip;
    p.legs = [0, 1].map((i) => {
      const h: Pt = [hip[0] + (i ? 1 : -1), hip[1]];
      const ankle: Pt = [CX - 8 + (i ? 1.6 : -2), ANKLE];
      return { hip: h, knee: ik(h, ankle, THIGH, SHIN, 1).mid, ankle, rot: 0, lift: 0 };
    }) as [LegJ, LegJ];
    p.lean = 0.86 - breath * 0.04;
    const knee = p.legs[1].knee;
    p.hands = [[knee[0] + 1, knee[1] - 3.4], [knee[0] + 2.4, knee[1] - 2]];
    p.kinds = ['knee', 'knee'];
    p.bends = [-1, -1];
    // Head up, looking ahead (the neck tips back up from the bent torso).
    p.tilt = -6;
    p.headDx = 2;
    p.headDy = -2 - breath;
    p.chain = 0;
  } else {
    // Knees bent and out, hands on them, elbows out; the torso bends
    // toward us, so the head comes down in front of her chest.
    const hip: Pt = [CX, ANKLE - 39 + breath * 0.2];
    p.hip = hip;
    p.legs = [-1, 1].map((side) => {
      const h: Pt = [CX + side * 5, hip[1]];
      const ankle: Pt = [CX + side * 8.4, ANKLE];
      return { hip: h, knee: [CX + side * 12, (h[1] + ankle[1]) / 2 - 1.6] as Pt, ankle, rot: 0, lift: 0 };
    }) as [LegJ, LegJ];
    p.lean = 1.12;
    p.hands = [[p.legs[0].knee[0] + 1.6, p.legs[0].knee[1] - 3.4], [p.legs[1].knee[0] - 1.6, p.legs[1].knee[1] - 3.4]];
    p.kinds = ['knee', 'knee'];
    p.tilt = f ? 2 : -2;
    p.headDy = 3 - breath * 0.6;
    p.chain = 0;
  }
  return p;
}

/** Drumming, sitting on the upturned flower pot, two pencils from her bun
 *  (one is left in it): up (f 0), down on the drum (f 1). */
function drumPose(view: View, f: number, talk: boolean): JPose {
  const p = jogBase(view);
  p.sit = true;
  p.pencils = 1;
  p.mouth = talk ? (f ? 'e' : 'a') : f ? 'o' : 'firm';
  p.brows = f ? 1.6 : 0.6;
  p.look = [0.8, 0.5];
  p.kinds = ['pencil', 'pencil'];
  const seat = SOLE - TWIGG_POT_SEAT;
  const hit = TWIGG_DRUM_HIT;
  if (view === 'side') {
    const hip: Pt = [CX - 3, seat - 3];
    p.hip = hip;
    p.legs = [0, 1].map((i) => {
      const h: Pt = [hip[0] + (i ? 1 : -1), hip[1]];
      const knee: Pt = [h[0] + THIGH - 1, h[1] - 1.4];
      const ankle: Pt = [knee[0] + 3 + (i ? 1 : -1.6), ANKLE];
      return { hip: h, knee, ankle, rot: 0, lift: 0 };
    }) as [LegJ, LegJ];
    p.lean = 0.2;
    p.bends = [-1, -1];
    if (f) {
      // The grip sits 3 px on from the forearm's end, the tip 10.6 px on.
      p.hands = [[hit[0] - 15, hit[1] - 7], [hit[0] - 11, hit[1] - 8.4]];
      p.angs = [0.5, 0.78];
    } else {
      p.hands = [[hit[0] - 17.4, hit[1] - 18], [hit[0] - 14, hit[1] - 20]];
      p.angs = [-0.5, -0.24];
    }
    p.tilt = f ? 3 : -2;
    p.headDx = 2;
  } else {
    const hip: Pt = [CX, seat - 3];
    p.hip = hip;
    p.legs = [-1, 1].map((side) => {
      const h: Pt = [CX + side * 5, hip[1]];
      const knee: Pt = [CX + side * 11, hip[1] + 3];
      const ankle: Pt = [CX + side * 12.6, ANKLE];
      return { hip: h, knee, ankle, rot: 0, lift: 0 };
    }) as [LegJ, LegJ];
    p.bends = [1, 1];
    if (f) {
      p.hands = [[hit[0] - 17, hit[1] - 8.6], [hit[0] - 9.6, hit[1] - 8]];
      p.angs = [0.62, 0.8];
    } else {
      p.hands = [[hit[0] - 21, hit[1] - 18], [hit[0] - 12, hit[1] - 20]];
      p.angs = [-0.42, -0.2];
    }
    p.tilt = f ? 4 : 1;
  }
  return p;
}

/** On her pot between songs: the pencils rest on her knees (talking, one
 *  of them wags like a pointer). */
function sitPose(view: View, f: number, talk: boolean): JPose {
  const p = drumPose(view, 0, talk);
  p.mouth = talk ? (f ? 'e' : 'a') : 'firm';
  p.brows = talk ? (f ? 1.2 : 0.2) : 0.4;
  p.look = talk ? [0.5, 0] : [0.6, 0.3];
  p.headDy = talk ? 0 : -f * 0.6;
  const wag = f ? 0.25 : -0.2;
  if (view === 'side') {
    const kf = p.legs[0].knee;
    const kn = p.legs[1].knee;
    p.hands = [[kf[0] - 6, kf[1] - 3.4], talk ? [kn[0] - 3, kn[1] - 15] : [kn[0] - 3.4, kn[1] - 3.2]];
    p.angs = [-0.5, talk ? -1 + wag : -0.3];
    p.tilt = talk ? (f ? 2 : -1) : f;
    p.headDx = 1;
  } else {
    const hy = p.hip[1];
    p.hands = [[CX - 10, hy - 1.6], talk ? [CX + 15, hy - 15] : [CX + 10, hy - 1.6]];
    p.angs = [-2.04, talk ? -1.3 + wag : -1.1];
    p.tilt = talk ? (f ? 3 : -1) : f;
  }
  return p;
}

// ---- jog assembly ---------------------------------------------------------------------

function jogHead(p: JPose, view: View, id: (n: string) => string): string {
  const h: HeadP = { mouth: p.mouth, blink: p.blink, happy: false, look: p.look, brows: p.brows };
  const jog: JogHead = { pencils: p.pencils, chain: p.chain };
  if (view === 'side' && p.lean > 0.6) jog.hang = [-p.tilt * 0.3 + 1, 12];
  if (view === 'back') return headBack(id, jog);
  return view === 'side' ? headSide(h, id, jog) : headFront(h, id, jog);
}

function drawJogFront(p: JPose, back: boolean, id: (n: string) => string): string {
  const s: string[] = [];
  const [ll, rl] = p.legs;
  if (p.sit) s.push(potArt(CX));
  s.push(trackLeg(ll, false, -1), trackLeg(rl, false, 1));
  s.push(trainerFront(ll.ankle, p.sit ? -10 : -4, back), trainerFront(rl.ankle, p.sit ? 10 : 4, back));
  const tor = jogTorsoFront(p, back, id);
  const k = Math.cos(p.lean);
  const sy = p.hip[1] - TORSO * k + 1;
  const shL: Pt = [p.hip[0] - 10.4, sy];
  const shR: Pt = [p.hip[0] + 10.4, sy];
  const bends = p.bends ?? [-1, 1];
  const lens: [number, number] = p.foreshorten ? [17, 10] : [UPPER, FORE];
  const aL = trackArm(shL, p.hands[0], bends[0], p.kinds[0], false, 1, p.angs[0], lens);
  const aR = trackArm(shR, p.hands[1], bends[1], p.kinds[1], false, 1, p.angs[1], lens);
  const hc: Pt = [p.hip[0], tor.neck[1] - 25.4 * (p.lean > 0.6 ? 0.62 : 1) + p.headDy];
  const head = group(jogHead(p, back ? 'back' : 'front', id), `translate(${P(hc)}) rotate(${r1(p.tilt)})`);
  if (back) {
    s.push(aL.art, aR.art, tor.art, group(chainBack(p.chain), `translate(${P(hc)}) rotate(${r1(p.tilt)})`), jogNeck(tor.neck, hc, false), head);
    return s.join('');
  }
  s.push(tor.art);
  if (p.lean < 0.6) {
    // The whistle on its string (it swings out of sight when she bends over).
    const wc: Pt = [p.hip[0] - 4.6, p.hip[1] - 23 * k];
    s.push(path(`M${r1(tor.neck[0] - 3.6)} ${r1(tor.neck[1] + 1)}Q${r1(wc[0] - 2)} ${r1(wc[1] - 8)} ${r1(wc[0] - 2.4)} ${r1(wc[1] - 1.2)}M${r1(tor.neck[0] + 3.6)} ${r1(tor.neck[1] + 1)}Q${r1(wc[0] + 2)} ${r1(wc[1] - 10)} ${r1(wc[0] - 2.2)} ${r1(wc[1] - 1.2)}`, { stroke: '#e2302a', sw: 0.8 }));
    s.push(whistle(wc, 74));
    s.push(jogNeck(tor.neck, hc, false));
    s.push(head, aL.art, aR.art);
  } else {
    // Bent over toward us: the head comes down in front of the collar,
    // the straight arms down to her knees beside it.
    s.push(aL.art, aR.art, jogNeck(tor.neck, hc, false), head);
  }
  if (p.steam) s.push(steamArt([hc[0] + 8, hc[1] + 12], p.steam, 1));
  return s.join('');
}

function drawJogSide(p: JPose, id: (n: string) => string): string {
  const s: string[] = [];
  const [fl, nl] = p.legs;
  if (p.sit) s.push(potArt(CX - 4));
  const tor = jogTorsoSide(p, id);
  const ca = Math.cos(p.lean);
  const sa = Math.sin(p.lean);
  const shoulderAt = (x: number, y: number): Pt => [p.hip[0] + x * ca - y * sa, p.hip[1] + x * sa + y * ca];
  const shF = shoulderAt(-1.4, -TORSO + 1.4);
  const shN = shoulderAt(0.6, -TORSO + 0.6);
  const bends = p.bends ?? [-1, -1];
  const aF = trackArm(shF, p.hands[0], bends[0], p.kinds[0], true, -1, p.angs[0]);
  const aN = trackArm(shN, p.hands[1], bends[1], p.kinds[1], false, -1, p.angs[1]);
  const bentOver = p.lean > 0.6;
  // Bent over, the head sits forward of the neck (she looks up and ahead).
  const hc: Pt = bentOver ? [tor.neck[0] + 9 + (p.headDx ?? 0), tor.neck[1] - 13 + p.headDy] : [tor.neck[0] + 2.4 + (p.headDx ?? 0), tor.neck[1] - 24.6 + p.headDy];
  s.push(aF.art);
  s.push(trackLeg(fl, true, 0), trainerSide(fl.ankle, fl.rot, true));
  s.push(trackLeg(nl, false, 0), trainerSide(nl.ankle, nl.rot, false));
  s.push(tor.art);
  s.push(jogNeck(tor.neck, hc, true));
  if (!bentOver) {
    const wc: Pt = shoulderAt(8.4, -25);
    s.push(path(`M${r1(tor.neck[0] + 2)} ${r1(tor.neck[1] + 1)}Q${r1(wc[0])} ${r1(wc[1] - 8)} ${r1(wc[0] - 0.4)} ${r1(wc[1] - 1.4)}`, { stroke: '#e2302a', sw: 0.8 }));
    s.push(whistle(wc, 80));
  }
  s.push(group(jogHead(p, 'side', id), `translate(${P(hc)}) rotate(${r1(p.tilt)})`));
  s.push(aN.art);
  if (p.steam) s.push(steamArt([hc[0] + 13, hc[1] + 15], p.steam, 1));
  return s.join('');
}

/** Seen from behind: the front pose mirrored about the centre line. */
function jogMirrored(p: JPose): JPose {
  const m = (q: Pt): Pt => [2 * CX - q[0], q[1]];
  const leg = (l: LegJ): LegJ => ({ ...l, hip: m(l.hip), knee: m(l.knee), ankle: m(l.ankle) });
  return {
    ...p,
    hip: m(p.hip),
    legs: [leg(p.legs[1]), leg(p.legs[0])],
    hands: [m(p.hands[1]), m(p.hands[0])],
    kinds: [p.kinds[1], p.kinds[0]],
    angs: [Math.PI - p.angs[1], Math.PI - p.angs[0]],
    bends: p.bends ? [-p.bends[1], -p.bends[0]] : undefined,
    tilt: -p.tilt,
    chain: -p.chain,
    steam: 0,
  };
}

function jogPoseFor(view: View, pose: string, f: number): JPose {
  switch (pose) {
    case 'walk':
      return jogRun(view, f);
    case 'talk':
      return jogTalk(view, f);
    case 'puff':
      return puffPose(view, f, false);
    case 'pufftalk':
      return puffPose(view, f, true);
    case 'drum':
      return drumPose(view, f, false);
    case 'drumtalk':
      return drumPose(view, f, true);
    case 'sit':
      return sitPose(view, f, false);
    case 'sittalk':
      return sitPose(view, f, true);
    default:
      return jogSpot(view, f);
  }
}

function drawJog(key: string, map: Record<string, string> = {}) {
  return (variant: ActorVariant, pose: string, f: number): string => {
    const id = idsFor(key, variant, pose, f);
    const view: View = variant;
    const p = jogPoseFor(view, map[pose] ?? pose, f);
    if (view === 'back') return drawJogFront(jogMirrored(p), true, id);
    return view === 'side' ? drawJogSide(p, id) : drawJogFront(p, false, id);
  };
}

const JOG_POSES = {
  idle: { frames: 4, frameRate: 8 },
  walk: { frames: 4, frameRate: 9 },
  talk: { frames: 2, frameRate: 6 },
};
const PUFF = { frames: 2, frameRate: 3 };

/** Mrs Twigg in her tracksuit (chapter 3): idle = jogging on the spot,
 *  walk = jogging, talk. */
export const TWIGG_JOG_ACTOR: SvgActorAsset = { key: 'twigg-jog', width: W, height: H, poses: JOG_POSES, draw: drawJog('twigg-jog') };

/** Stopped, out of breath (from `c3TwiggStopped`): idle = puff, talk =
 *  puffing talk, walk = jogging; `jog` / `jogtalk` jog on the spot
 *  (`ctx.animate('twigg', 'jog', { talk: 'jogtalk' })`). */
export const TWIGG_PUFF_ACTOR: SvgActorAsset = {
  key: 'twigg-puff',
  width: W,
  height: H,
  poses: { idle: PUFF, walk: JOG_POSES.walk, talk: { frames: 2, frameRate: 5 }, jog: JOG_POSES.idle, jogtalk: JOG_POSES.talk },
  draw: drawJog('twigg-puff', { idle: 'puff', talk: 'pufftalk', jog: 'idle', jogtalk: 'talk' }),
};

/** On her flower pot (from `c3TwiggJoined`): idle = sitting, talk = sitting
 *  talk, walk = jogging; `drum` / `drumtalk` (her stance while the band
 *  plays; `ctx.animate('twigg', 'drum', { talk: 'drumtalk' })` in a scene)
 *  and `puff` (standing, out of breath: `ctx.animate('twigg', 'puff')`). */
export const TWIGG_SIT_ACTOR: SvgActorAsset = {
  key: 'twigg-sit',
  width: W,
  height: H,
  poses: { idle: { frames: 2, frameRate: 2 }, walk: JOG_POSES.walk, talk: { frames: 2, frameRate: 5 }, drum: { frames: 2, frameRate: 4 }, drumtalk: { frames: 2, frameRate: 5 }, puff: PUFF },
  draw: drawJog('twigg-sit', { idle: 'sit', talk: 'sittalk' }),
};

/** What the canal loads for Mrs Twigg in chapter 3 (all three postures). */
export const TWIGG_JOG_CAST: SvgActorAsset[] = [TWIGG_JOG_ACTOR, TWIGG_PUFF_ACTOR, TWIGG_SIT_ACTOR];
/** What the roof loads (she is on her pot there: `c3TwiggJoined`). */
export const TWIGG_ROOF_CAST: SvgActorAsset[] = [TWIGG_SIT_ACTOR];

// ---- chapter 5: her habits, and Peanut's in her body ------------------------------------------

/*
 * Four poses more for `twigg` (and `twigg-bare`, once Kit carries the
 * pointer): Peanut's mind in her body skips and toots, her own stands
 * straight and blows its nose.
 */

/** Little curved lines round a tooting tip, opening along `ang`. */
function tootMarks(at: Pt, ang: number, k: number): string {
  let s = '';
  for (let i = 0; i < 3; i++) {
    const r = 4.4 + i * 3 + k;
    s += path(`M${P(toward(at, ang - 0.6, r))}Q${P(toward(at, ang, r * 1.2))} ${P(toward(at, ang + 0.6, r))}`, { stroke: INK, sw: 1.5 - i * 0.2, opacity: 0.9 - i * 0.2 });
  }
  return s;
}

/** Skipping like a happy child: step (0), up (1), hop with the knee high
 *  (2), down (3), then the same on the other foot (4-7). The pointer swings
 *  along, held by its middle. */
function skipPose(view: View, f: number): TPose {
  const p = base(view);
  const k = f % 4;
  const hiked = f < 4 ? 1 : 0; // the leg that goes up
  const hipY = ANKLE - (THIGH + SHIN - 0.4) + [2.6, 0.4, -1.4, 0][k];
  const swing = [-0.25, 0.4, 1, 0.7][k] * (hiked ? 1 : -1); // + : leg 1 forward, arm 0 forward
  p.free = 'hang';
  p.mouth = 'grin';
  p.happy = k === 2 || k === 3;
  p.brows = 1.8;
  p.headDy = [1.2, 0.6, 0, 0.4][k];
  p.pLen = 26;
  p.pBack = 24;
  if (view === 'side') {
    p.hip = [CX - 1, hipY];
    const stand = [[0.12, 0.34], [0, 0.12], [-0.16, 0.12], [-0.2, 0.2]][k];
    const up = [[-0.3, 0.8], [0.55, 1.2], [1.15, 1.45], [0.85, 0.95]][k];
    const legs = [0, 1].map((i) => {
      const [th, bend] = i === hiked ? up : stand;
      const h: Pt = [p.hip[0] + (i ? 1.4 : -1.4), hipY];
      const knee = step(h, THIGH, th);
      const ankle = step(knee, SHIN, th - bend);
      return { hip: h, knee, ankle, rot: 0, lift: 0 };
    });
    // The step's foot stands on the floor; in the air the toes point down.
    const st = legs[1 - hiked];
    const drop = ANKLE - [0, 0, 5, 2][k] - st.ankle[1];
    st.ankle = [st.ankle[0], st.ankle[1] + drop];
    st.knee = [st.knee[0], st.knee[1] + drop * 0.5];
    st.rot = [0, 0.1, 0.34, 0.1][k];
    legs[hiked].rot = [0.7, 0.3, 0.1, -0.1][k];
    p.legs = legs as [LegJ, LegJ];
    p.hemUp = [0, [0, 7, 15, 11][k]];
    const sy = hipY - TORSO + 1;
    p.hands = [toward([p.hip[0] - 1.4, sy], Math.PI / 2 - swing * 1.05, 35), toward([p.hip[0] + 0.6, sy], Math.PI / 2 + swing * (swing > 0 ? 0.85 : 1.05), 34)];
    p.pHand = 1;
    p.pAng = -1.4 + swing * 0.2;
    p.tilt = -5 + k;
    p.look = [0.6, 0];
  } else {
    p.hip = [CX, hipY];
    p.legs = [-1, 1].map((side, i) => {
      const h: Pt = [CX + side * 4.4, hipY];
      const lift = i === hiked ? [9, 13, 19, 12][k] : [0, 0, 5, 2][k];
      const ankle: Pt = [CX + side * (i === hiked ? 5.6 : 2.6), ANKLE - lift];
      const knee: Pt = [h[0] + side * (i === hiked ? 1.6 + lift * 0.1 : 0), i === hiked ? hipY + 25 - lift * 0.55 : (h[1] + ankle[1]) / 2];
      return { hip: h, knee, ankle, rot: 0, lift };
    }) as [LegJ, LegJ];
    const up = [2, 5, 9, 5][k];
    if (k < 2) p.legs[1 - hiked].ankle[1] -= 1.2; // the roll must not push the foot out of the frame
    p.hemUp = hiked ? [0, up] : [up, 0];
    p.hemSway = (hiked ? 1 : -1) * [0, 1, 2.4, 1.4][k];
    const sy = hipY - TORSO;
    // Both arms out, one up and one down, like a seesaw (bent a little where
    // they pass the horizontal, so the hands stay inside the frame).
    const out = (side: number, up: number): Pt => {
      const a = 0.15 - up * 0.85;
      return [p.hip[0] + side * (10.4 + Math.cos(a) * (29 - 4 * Math.cos(a) ** 3)), sy + 1 + Math.sin(a) * 35];
    };
    p.hands = [out(-1, swing), out(1, -swing)];
    p.pHand = 0;
    p.pAng = -Math.PI / 2 + 0.06 - swing * 0.06;
    p.tilt = -swing * 7;
    p.roll = -swing * 1.6;
  }
  return p;
}

/** Peanut's "Toot!" in her body: lips out, her arm a trunk that starts at her
 *  mouth; it swings up and trumpets (frames 1 and 2). */
function tootfacePose(view: View, f: number): TPose {
  const p = base(view);
  const up = [0, 1, 1.15, 0.5][f];
  const loud = f === 1 || f === 2;
  p.breath = 1;
  p.mouth = 'toot';
  p.blink = loud;
  p.brows = 1 + up;
  p.look = [0.5, -0.2];
  p.free = 'hang';
  p.headDy = -0.6 * up;
  const sy = p.hip[1] - TORSO;
  if (view === 'side') {
    tuckSide(p, 0);
    p.hands[1] = [p.hip[0] + 27 - up * 1.5, sy - 12 - up * 9];
    p.overBend = -1; // the elbow low, so the lips show above it
    p.tilt = -3 - up * 4;
    if (loud) p.fx = tootMarks([p.hip[0] + 29, sy - 30], -1.05, f - 1);
  } else {
    tuckFront(p);
    p.hands[1] = [p.hip[0] + 27 - up * 1.4, sy - 15 - up * 9];
    p.overBend = 1;
    p.tilt = -2 - up * 2;
    if (loud) p.fx = tootMarks([p.hip[0] + 29.4, sy - 31], -1.05, f - 1);
  }
  return p;
}

/** Her own posture, whatever body she has just come from: straight as a
 *  ruler, chin up, heels together, a hand at the seam. */
function straightPose(view: View, f: number, talk: boolean): TPose {
  const p = base(view);
  p.breath = f && !talk ? 1.6 : 1.2;
  p.brows = talk ? [2.2, 1.4][f] : 1.8;
  p.mouth = talk ? (['a', 'e'] as TMouth[])[f] : 'firm';
  p.free = 'hang';
  p.headDy = talk && f ? 0.4 : -0.2;
  if (view === 'side') {
    tuckSide(p, 0);
    p.hands[1] = [p.hip[0] - 3.4, p.hip[1] - 1.4];
    p.tilt = talk ? [-11, -8][f] : -10;
    p.look = [0.6, 0.7];
  } else {
    tuckFront(p);
    p.hands[1] = [p.hip[0] + 11.6, p.hip[1] - 1.4];
    p.legs = p.legs.map((l, i) => ({ ...l, ankle: [CX + (i ? 3.4 : -3.4), ANKLE] as Pt })) as [LegJ, LegJ];
    p.chinUp = talk && f ? 1.8 : 2.4;
    p.look = [0, 0.9];
  }
  return p;
}

/** The hanky at her nose (centre `c`), blown out by `puffed`. */
function hankyArt(c: Pt, puffed: number, side: boolean): string {
  const w = (side ? 6.2 : 8.2) + puffed * 2.4;
  const h = 8 + puffed * 1.6;
  const pts: Pt[] = [[-w * 0.5, -h * 0.62], [w * 0.5, -h * 0.62], [w, h * 0.1], [w * 0.72, h * 1.06], [w * 0.2, h * 0.74], [-w * 0.26, h * 1.12], [-w * 0.78, h * 0.8], [-w, 0]];
  const d = blob(pts.map(([x, y]) => [c[0] + x, c[1] + y] as Pt));
  return (
    path(d, { fill: '#ffffff', stroke: INK, sw: 1.5 }) +
    path(`M${r1(c[0] - w * 0.2)} ${r1(c[1] - h * 0.2)}Q${r1(c[0] - w * 0.42)} ${r1(c[1] + h * 0.3)} ${r1(c[0] - w * 0.34)} ${r1(c[1] + h * 0.76)}M${r1(c[0] + w * 0.3)} ${r1(c[1] - h * 0.1)}Q${r1(c[0] + w * 0.54)} ${r1(c[1] + h * 0.3)} ${r1(c[0] + w * 0.5)} ${r1(c[1] + h * 0.7)}`, { stroke: '#b9c4d2', sw: 1.1 }) +
    // A green dotted border along the hanging edge.
    path(`M${r1(c[0] - w * 0.66)} ${r1(c[1] + h * 0.56)}Q${r1(c[0] - w * 0.26)} ${r1(c[1] + h * 0.9)} ${r1(c[0] + w * 0.12)} ${r1(c[1] + h * 0.5)}Q${r1(c[0] + w * 0.4)} ${r1(c[1] + h * 0.78)} ${r1(c[0] + w * 0.72)} ${r1(c[1] + h * 0.7)}`, { stroke: GLASS, sw: 1, extra: 'stroke-dasharray="1.6 1.4"' })
  );
}

/** Blowing her nose: a big breath (0), TOOOT (1, 2), a dab (3). */
function hankyPose(view: View, f: number): TPose {
  const p = base(view);
  const blow = f === 1 || f === 2;
  p.breath = f === 0 ? 1.6 : blow ? 0 : 0.8;
  p.mouth = f === 0 ? 'o' : 'firm';
  p.blink = f !== 0;
  p.brows = f === 0 ? 2.2 : blow ? -0.4 : 1.4;
  p.look = [0, 0.8];
  p.free = 'hip';
  const sy = p.hip[1] - TORSO;
  p.hanky = [-0.2, 0.6, 1.4, 0][f];
  if (view === 'side') {
    tuckSide(p, 0);
    p.hands[1] = f === 0 ? [p.hip[0] + 18, sy - 3] : [p.hip[0] + 17, sy - 13 + (f === 3 ? 1 : 0)];
    p.overBend = -1;
    p.tilt = [-7, 7, 8, 2][f];
  } else {
    tuckFront(p);
    p.hands[1] = f === 0 ? [p.hip[0] + 3, sy + 3] : [p.hip[0] + 6, sy - 13 + (f === 3 ? 1.4 : 0)];
    p.overBend = f === 0 ? 1 : -1;
    p.tilt = [2, -4, -6, -2][f];
    p.headDy = [-0.6, 1.4, 1.8, 0.6][f];
  }
  return p;
}

/** She shakes a small trunk as if it were a hand: bent forward, the arm out
 *  in front, up and down (2, in profile). */
function shakePose(view: View, f: number): TPose {
  const p = base(view);
  p.breath = 0.6;
  p.mouth = f ? 'a' : 'grin';
  p.brows = 1.6;
  p.free = 'hang';
  p.look = [0.6, 0.9];
  const sy = p.hip[1] - TORSO;
  if (view === 'side') {
    tuckSide(p, 0);
    p.hands[1] = [p.hip[0] + 29, sy + (f ? 14 : 8)];
    p.tilt = 9;
  } else {
    tuckFront(p);
    p.hands[1] = [p.hip[0] + 22, sy + (f ? 18 : 12)];
  }
  p.overBend = 1;
  return p;
}

/** On the clock room's stairs: seated as in the finale (`RIDE_SEAT` above the
 *  frame bottom), feet on the floor, one hand on the step, the other over her shut eyes. */
function stairsPose(f: number, talk: boolean): TPose {
  const p = base('front');
  p.sit = true;
  const seat = SOLE - RIDE_SEAT;
  p.hip = [CX, seat - 5];
  p.legs = [-1, 1].map((side) => {
    const ankle: Pt = [CX + side * 5.4, ANKLE];
    const knee: Pt = [CX + side * 8.6, seat + 1];
    return { hip: [CX + side * 5, seat - 4] as Pt, knee, ankle, rot: 0, lift: 0 };
  }) as [LegJ, LegJ];
  p.free = 'hang';
  p.hands = [[CX - 22, seat + 1], [CX + 6, seat - 70]];
  p.overBend = -1;
  p.blink = true;
  p.breath = talk ? 1 : [0.6, 1.8][f];
  p.mouth = talk ? (['a', 'e'] as TMouth[])[f] : 'firm';
  p.brows = talk ? [2.2, 1.2][f] : 1.8;
  p.headDy = talk ? [0, -0.6][f] : 0;
  p.tilt = talk ? [-3, 2][f] : [-2, -3][f];
  return p;
}

const C5_POSES = {
  shake: { frames: 2, frameRate: 5 },
  sit: { frames: 2, frameRate: 1.4 },
  sittalk: { frames: 2, frameRate: 6 },
  skip: { frames: 8, frameRate: 12 },
  tootface: { frames: 4, frameRate: 7 },
  straight: { frames: 2, frameRate: 1.5 },
  straighttalk: { frames: 2, frameRate: 6 },
  hanky: { frames: 4, frameRate: 5 },
};

function drawC5(key: string, bare: boolean) {
  return (variant: ActorVariant, pose: string, f: number): string => {
    if (!(pose in C5_POSES)) return draw(variant, pose, f, bare);
    const id = idsFor(key, variant, pose, f);
    const view: View = variant;
    const back = view === 'back';
    const p = pose === 'skip' ? skipPose(view, f) : pose === 'tootface' ? tootfacePose(view, f) : pose === 'hanky' ? hankyPose(view, f) : pose === 'shake' ? shakePose(view, f) : pose.startsWith('sit') ? stairsPose(f, pose === 'sittalk') : straightPose(view, f, pose === 'straighttalk');
    const q = back ? mirrored(p) : p;
    let art = view === 'side' && !q.sit ? drawSide(q, id, bare) : drawFront(q, back, id, bare);
    if (p.fx) art += back ? group(p.fx, `translate(${2 * CX} 0) scale(-1 1)`) : p.fx;
    return q.roll ? group(art, `rotate(${r1(q.roll)} ${CX} ${SOLE})`) : art;
  };
}

/** Chapter 5's Mrs Twigg, for a room's `assets.svgActors`: the `twigg` and
 *  `twigg-bare` sets (`twigg-bare` while Kit has the pointer) with their old
 *  poses, the same frames, and
 *  - `shake` (2): bent forward, she shakes Peanut's trunk like a hand;
 *  - `skip` (8, a walk-like loop): Peanut's mind in her skips along;
 *  - `tootface` (4): lips out, one arm as a trunk, tooting; for a line
 *    `ctx.animate('twigg', 'tootface', { talk: 'tootface' })`;
 *  - `straight` (2) and `straighttalk` (2): very upright, chin up;
 *  - `hanky` (4): she blows her nose;
 *  - `sit` (2) and `sittalk` (2): on the clock room's stairs, eyes shut.
 *  The loader skips frames that are in already and rasterizes the new ones. */
export const TWIGG_C5_CAST: SvgActorAsset[] = [TWIGG_ACTOR, TWIGG_BARE_ACTOR].map((a) => ({ ...a, poses: { ...a.poses, ...C5_POSES }, draw: drawC5(a.key, a.key === 'twigg-bare') }));
