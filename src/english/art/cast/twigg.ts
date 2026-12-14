import type { ActorVariant, SvgActorAsset } from '../../../engine/types';
import { INK, blob, circle, curve, ellipse, group, path, type Pt } from '../../../game/art/toon';
import { OUT, P, clipped, dirOf, far, fist, idsFor, ik, limb, mitt, openHand, r1, seg, shaded, toward, walkFront, walkSide, type LegJ } from './people';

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
type TMouth = 'firm' | 'a' | 'o' | 'e' | 'wheee';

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
}

function pencils(bx: number, by: number, side: boolean): string {
  let s = '';
  // Three pencils jabbed into the bun, any old how.
  const set: Array<[number, number, number, number]> = side
    ? [[-3, -6, -62, 12], [0.6, -11, -14, 10], [3, -4, 40, 11]]
    : [[-4, -6, -50, 12], [1.4, -11.4, 20, 9], [4, -4, 64, 11]];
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

function catEyes(xs: number[], y: number, side: boolean): string {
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

function headFront(h: HeadP, id: (n: string) => string): string {
  const s: string[] = [];
  // Hair behind, pulled tight up to the bun.
  s.push(bun(0, -14, id('bun')));
  s.push(pencils(0, -14, false));
  s.push(path(blob([[-11.6, 4], [-12.4, -6], [-9, -14], [0, -16.6], [9, -14], [12.4, -6], [11.6, 4], [8, 0], [0, -2], [-8, 0]]), { fill: HAIR_SH, stroke: INK, sw: OUT }));
  for (const x of [-10.4, 10.4]) s.push(ellipse(x, 1.6, 2.4, 3.6, { fill: SKIN, stroke: INK, sw: 1.4 }));
  s.push(shaded(blob(FACE), SKIN, SKIN_SH, id('face'), 2.4, 1));
  // Hair: centre parting, combed tight.
  const hd = blob([[-11, 0], [-11.6, -7], [-8.6, -13.6], [0, -15.6], [8.6, -13.6], [11.6, -7], [11, 0], [9.4, -5.6], [5, -9.6], [0, -10.6], [-5, -9.6], [-9.4, -5.6]]);
  s.push(`<defs><clipPath id="${id('hair')}"><path d="${hd}"/></clipPath></defs>`);
  s.push(path(hd, { fill: HAIR }));
  s.push(clipped(id('hair'), ellipse(10, -6, 4, 10, { fill: HAIR_SH }) + path('M-2 -10Q-6 -12.6 -10 -6M2 -10Q6 -12.6 10 -6M-4 -12Q-1 -14.6 0 -15', { stroke: HAIR_SH, sw: 0.8 }) + path('M-8 -9.4Q-4 -13.4 -1 -14', { stroke: HAIR_HI, sw: 1.3 })));
  s.push(path(hd, { stroke: INK, sw: OUT }));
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
  // The glasses chain loops down from the frames.
  s.push(path('M-10.8 -0.8Q-12.6 10 -9.4 16M10.8 -0.8Q12.6 10 9.4 16', { stroke: CHAIN, sw: 0.8, extra: 'stroke-dasharray="1 0.8"' }));
  return s.join('');
}

const LIP = '#b8586a';

function mouthFront(m: TMouth): string {
  if (m === 'a') return path('M-3.2 10.2Q0 9.4 3.2 10.2Q2.4 13.6 0 13.6Q-2.4 13.6 -3.2 10.2Z', { fill: '#6a2430', stroke: INK, sw: 1.1 }) + path('M-2.4 10.4Q0 10 2.4 10.4L2.2 11.3Q0 10.9 -2.2 11.3Z', { fill: '#ffffff' });
  if (m === 'o') return ellipse(0, 11.2, 1.7, 2.2, { fill: '#6a2430', stroke: INK, sw: 1.1 });
  if (m === 'e') return path('M-3.4 10.3Q0 11.6 3.4 10.3Q2.8 12.2 0 12.4Q-2.8 12.2 -3.4 10.3Z', { fill: '#ffffff', stroke: INK, sw: 1 });
  if (m === 'wheee') return path('M-4 9.6Q0 8.8 4 9.6Q3.4 15.2 0 15.4Q-3.4 15.2 -4 9.6Z', { fill: '#6a2430', stroke: INK, sw: 1.2 }) + path('M-2.4 13.8Q0 12.4 2.4 13.8', { stroke: '#e8607a', sw: 1.2 });
  // Pursed: small, tight rose lips.
  return path('M-2.8 10.4Q-1.4 9.6 0 10Q1.4 9.6 2.8 10.4Q1.4 11.4 0 11.3Q-1.4 11.4 -2.8 10.4Z', { fill: LIP, stroke: INK, sw: 0.9 }) + path('M-2.4 10.4H2.4', { stroke: '#7a2a3a', sw: 0.6 });
}

function headBack(id: (n: string) => string): string {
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
  // A shadow where the bun sits on the skull.
  s.push(ellipse(0, -10.4, 7.6, 2.6, { fill: HAIR_SH, stroke: INK, sw: 1 }));
  s.push(bun(0, -14, id('bun')));
  s.push(pencils(0, -14, false));
  return s.join('');
}

/** Seen from behind, the glasses chain hangs from her ears down behind the
 *  neck and collar (drawn before them, so only its two strands show). */
function chainBack(): string {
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

function headSide(h: HeadP, id: (n: string) => string): string {
  const s: string[] = [];
  s.push(bun(-5.4, -12.4, id('bun')));
  s.push(pencils(-5.4, -12.4, true));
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
  else s.push(path('M5.4 10.2Q7 9.6 8.9 10.1Q7.4 11.2 5.6 10.8Z', { fill: LIP, stroke: INK, sw: 0.8 }));
  const hd = blob([[-9.6, 6], [-10.6, -4], [-8, -12.4], [0, -15.4], [7.4, -12.6], [10, -6], [8.6, -5], [4, -9], [-2, -8.6], [-4.4, -3], [-4.6, 4]]);
  s.push(`<defs><clipPath id="${id('hair')}"><path d="${hd}"/></clipPath></defs>`);
  s.push(path(hd, { fill: HAIR }));
  s.push(clipped(id('hair'), ellipse(-9, 0, 4, 12, { fill: HAIR_SH }) + path('M7 -10Q0 -12 -8 -8M6 -7Q0 -9 -6 -4', { stroke: HAIR_SH, sw: 0.8 }) + path('M-4 -12.6Q1 -14.6 6 -12', { stroke: HAIR_HI, sw: 1.3 })));
  s.push(path(hd, { stroke: INK, sw: OUT }));
  s.push(ellipse(-2.6, 1.6, 2.2, 3.4, { fill: SKIN, stroke: INK, sw: 1.3 }));
  s.push(path('M-4 0.6Q-6 10 -3 16', { stroke: CHAIN, sw: 0.8, extra: 'stroke-dasharray="1 0.8"' }));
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
  return [
    [p.hip[0] - 9, p.hip[1] - 5],
    [p.hip[0] + 9, p.hip[1] - 5],
    [p.hip[0] + 10.6, p.hip[1] + 4],
    // The hem swings to the stepping side and rises a little over that knee.
    [Math.max(r.knee[0] + 5.6, p.hip[0] + 10.4) + sw, hem - Math.max(0, sw) * 0.8],
    [p.hip[0] + sw, hem + 1.4],
    [Math.min(l.knee[0] - 5.6, p.hip[0] - 10.4) + sw, hem - Math.max(0, -sw) * 0.8],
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
      [Math.max(front, hip[0] + 7.6), hem],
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
  const aL = arm(shL, p.hands[0], -1, kinds[0], false, 1, p.free === 'palm' ? -0.3 : p.freeAng);
  const aR = arm(shR, p.hands[1], 1, kinds[1], false, 1, p.free === 'palm' ? Math.PI + 0.3 : p.freeAng);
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
  } else s.push(p.pBehind ? '' : ptr, aL.art, aR.art);
  s.push(head);
  return s.join('');
}

function drawSide(p: TPose, id: (n: string) => string, bare = false): string {
  const s: string[] = [];
  const [fl, nl] = p.legs;
  const tor = torsoSide(p, id);
  const sy = p.hip[1] - TORSO - p.breath * 0.6 + 1.4;
  const kinds: [HandKind, HandKind] = p.pHand === 0 ? ['grip', p.free] : [p.free, 'grip'];
  const aF = arm([p.hip[0] - 1.4, sy + 0.6], p.hands[0], -1, kinds[0], true, -1, p.free === 'palm' ? Math.PI - 0.2 : p.freeAng);
  const aN = arm([p.hip[0] + 0.6, sy], p.hands[1], -1, kinds[1], false, -1, p.free === 'palm' ? Math.PI - 0.2 : p.freeAng);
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
  } else s.push(aN.art);
  if (p.free === 'palm' && p.pHand === 1) s.push(aF.hand);
  s.push(group(headSide(p, id), `translate(${P(hc)}) rotate(${r1(p.tilt)})`));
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
