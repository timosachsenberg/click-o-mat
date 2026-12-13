import type { ActorVariant, SvgActorAsset } from '../../../engine/types';
import { INK, blob, circle, ellipse, group, path, type Pt } from '../../../game/art/toon';
import { OUT, P, clipped, dirOf, far, fist, idsFor, ik, limb, openHand, r1, rot, seg, shaded, toward, walkFront, walkSide, type LegJ } from './people';

/**
 * Mrs Dollop, the dinner lady: very tall and broad, a former circus
 * strongwoman. A purple hairnet over a towering red beehive, red lipstick,
 * a green overall under a white apron, short sleeves over strong arms (the
 * right one has a heart tattoo that says BEANS), tan tights, white clogs and
 * a big ladle she holds like a sword.
 *  - `dollop`: at the counter, ladle held down; idle, walk, talk (a big laugh).
 *  - `dollop-eek`: scared stiff on the bench — knees together, on her toes,
 *    pinching up her hem, the ladle raised high; idle and talk are 2-frame
 *    shakes (walk = idle). A taller frame: the ladle reaches above the hive.
 */

const W = 104;
const H = 152;
/** The eek frames are taller (the raised ladle); feet stay at the bottom. */
const H_EEK = 168;
const CX = 52;
const SOLE = H - 2;
const ANKLE = SOLE - 6;
const THIGH = 19;
const SHIN = 18;
const UPPER = 19;
const FORE = 18;
const TORSO = 44;

const SKIN = '#f2c29c';
const SKIN_SH = '#d09270';
const LIPS = '#d8283e';
const HIVE = '#d8382e';
const HIVE_SH = '#a32418';
const HIVE_HI = '#f2685a';
const NET = '#a052e0';
const DRESS = '#4f9a5a';
const DRESS_SH = '#357a40';
const APRON = '#fbf8f0';
const APRON_SH = '#d8d0c0';
const TIGHTS = '#e2ac86';
const TIGHTS_SH = '#c08660';
const CLOG = '#f6f4f0';
const CLOG_SH = '#c8c4bc';
const STEEL = '#cfd6de';
const STEEL_SH = '#8e98a4';

type View = 'front' | 'back' | 'side';
type DMouth = 'smile' | 'laugh' | 'o' | 'eek' | 'scream';

interface DPose {
  hip: Pt;
  legs: [LegJ, LegJ];
  breath: number;
  /** Hand targets: side [far, near]; front/back [screen-left, screen-right]. */
  hands: [Pt, Pt];
  /** Which hand holds the ladle (index into hands) and where its bowl points. */
  ladleHand: number;
  ladleAng: number;
  /** The other hand: 'hip' fist, 'open' palm, 'pinch' (holding up the hem). */
  free: 'fist' | 'open' | 'pinch';
  mouth: DMouth;
  blink: boolean;
  scared: boolean;
  tilt: number;
  headDy: number;
  shake: number;
  /** Lift of the hem on the pinching side (eek), and which side (-1 = screen-left). */
  hemLift: number;
  hemSide?: number;
  tiptoe: boolean;
}

// ---- props -----------------------------------------------------------------------

/** The big steel ladle: handle from the hand (with a hook end behind it) to
 *  a deep bowl `len` px away in direction `ang`. */
function ladle(hand: Pt, ang: number, len = 34): string {
  const end0 = toward(hand, ang + Math.PI, 7);
  // The handle ends in a little hook, curled to one side.
  const hookTip = toward(toward(end0, ang + Math.PI / 2, 3.2), ang, 2.4);
  const hook = `M${P(toward(end0, ang, 1))}Q${P(toward(toward(end0, ang + Math.PI, 2.6), ang + Math.PI / 2, 2))} ${P(hookTip)}`;
  const bowl = toward(hand, ang, len);
  const neck = toward(hand, ang, len - 5);
  const a = (ang * 180) / Math.PI;
  return (
    path(hook, { stroke: INK, sw: 4 }) +
    path(hook, { stroke: STEEL, sw: 1.8 }) +
    seg(end0, neck, INK, 4.4) +
    seg(end0, neck, STEEL, 2.2) +
    group(
      path('M-6.4 -1.6Q-6.4 6.4 0 6.6Q6.4 6.4 6.4 -1.6Z', { fill: STEEL, stroke: INK, sw: OUT }) +
        path('M3 0.4Q3.6 3.8 0.6 5', { stroke: STEEL_SH, sw: 1.4 }) +
        ellipse(0, -1.6, 6.4, 2.2, { fill: '#5a6470', stroke: INK, sw: 1.6 }) +
        path('M-4.4 1.2Q-4 3.6 -2 4.6', { stroke: '#ffffff', sw: 1.2, opacity: 0.9 }),
      `translate(${P(bowl)}) rotate(${r1(a - 90)}) scale(1.25)`
    ) +
    seg(toward(hand, ang, 3), toward(hand, ang, len - 8), '#ffffff', 0.8, 'round', 0.7)
  );
}

// ---- head ------------------------------------------------------------------------

const FACE: Pt[] = [
  [0, -17],
  [11, -15.6],
  [16, -7],
  [16.8, 3],
  [15, 11],
  [9, 17],
  [0, 19.4],
  [-9, 17],
  [-15, 11],
  [-16.8, 3],
  [-16, -7],
  [-11, -15.6],
];

const HIVE_FRONT: Pt[] = [
  [-17, -5],
  [-18.6, -16],
  [-17, -27],
  [-11.4, -37],
  [0, -40.6],
  [11.4, -37],
  [17, -27],
  [18.6, -16],
  [17, -5],
  [12, -10.4],
  [5, -12.6],
  [-5, -12.6],
  [-12, -10.4],
];

function netGrid(x0: number, x1: number, y0: number, y1: number): string {
  let d = '';
  const span = y1 - y0;
  for (let x = x0 - span; x < x1; x += 6.4) d += `M${r1(x)} ${r1(y1)}L${r1(x + span)} ${r1(y0)}M${r1(x)} ${r1(y0)}L${r1(x + span)} ${r1(y1)}`;
  // Little knots where the threads cross, so it reads as a net on hair.
  let knots = '';
  const ym = (y0 + y1) / 2;
  for (let k = -Math.ceil(span / 6.4); k <= Math.ceil(span / 6.4); k++) {
    const y = ym + 3.2 * k;
    for (let x = x0 - span + (y1 - y) + (k % 2 ? 3.2 : 0) - 64; x < x1 + 6.4; x += 6.4) {
      if (x >= x0 && y >= y0 && y <= y1) knots += `M${r1(x - 0.65)} ${r1(y)}a0.65 0.65 0 1 0 1.3 0a0.65 0.65 0 1 0 -1.3 0`;
    }
  }
  return path(d, { stroke: '#7a2ab8', sw: 1.05, opacity: 0.6 }) + path(knots, { fill: NET, opacity: 0.85 });
}

function hive(shape: Pt[], id: string, hiX: number): string {
  const d = blob(shape);
  return (
    `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>` +
    path(d, { fill: HIVE }) +
    clipped(
      id,
      ellipse(hiX + 13, -24, 9, 26, { fill: HIVE_SH }) +
        path(`M${hiX - 10} -14Q${hiX - 13} -28 ${hiX - 6} -38`, { stroke: HIVE_HI, sw: 2.4 }) +
        path(`M${hiX - 4} -18Q${hiX - 2} -30 ${hiX + 4} -38M${hiX + 6} -16Q${hiX + 10} -26 ${hiX + 8} -34`, { stroke: HIVE_SH, sw: 1.2 }) +
        netGrid(-24, 24, -46, 20)
    ) +
    path(d, { stroke: INK, sw: OUT })
  );
}

function eyesFront(p: { blink: boolean; scared: boolean; mouth: DMouth }): string {
  const s: string[] = [];
  for (const x of [-6.4, 6.4]) {
    if (p.scared) {
      s.push(ellipse(x, -1.6, 4, 4.8, { fill: '#ffffff', stroke: INK, sw: 1.5 }));
      s.push(circle(x + (x < 0 ? 0.6 : -0.6), -1, 1.2, { fill: INK }));
    } else if (p.blink || p.mouth === 'laugh') {
      s.push(path(`M${x - 3.4} -1Q${x} -4 ${x + 3.4} -1`, { stroke: INK, sw: 1.8 }));
      s.push(path(`M${x + Math.sign(x) * 3.2} -1.6l${Math.sign(x) * 1.6} -1.6`, { stroke: INK, sw: 1.1 }));
    } else {
      s.push(ellipse(x, -1.4, 3.1, 3.7, { fill: '#ffffff', stroke: INK, sw: 1.4 }));
      s.push(circle(x + 0.5, -1, 1.9, { fill: '#3a7a4a' }));
      s.push(circle(x + 0.5, -1, 1.1, { fill: INK }));
      s.push(circle(x + 1, -1.8, 0.5, { fill: '#ffffff' }));
      // Lashes and a sweep of eyeshadow.
      s.push(path(`M${x - 3.4} -3.2Q${x} -6.4 ${x + 3.4} -3.2`, { stroke: INK, sw: 1.7 }));
      s.push(path(`M${x + Math.sign(x) * 3} -3.6l${Math.sign(x) * 1.6} -1.2`, { stroke: INK, sw: 1.1 }));
      s.push(path(`M${x - 3} -4.6Q${x} -7 ${x + 3} -4.6`, { stroke: '#9a62d0', sw: 1.2, opacity: 0.7 }));
    }
  }
  // Brows: high and worried when scared.
  s.push(
    p.scared
      ? path('M-11 -10.4Q-7 -12.4 -2.6 -9.4M2.6 -9.4Q7 -12.4 11 -10.4', { stroke: HIVE_SH, sw: 2.2 })
      : path('M-10.6 -7.6Q-6.6 -10.4 -2.6 -8.2M2.6 -8.2Q6.6 -10.4 10.6 -7.6', { stroke: HIVE_SH, sw: 2.2 })
  );
  return s.join('');
}

function mouthFront(m: DMouth): string {
  if (m === 'laugh') {
    return (
      path('M-8.4 8.6Q0 10.4 8.4 8.6Q7.6 17.6 0 18.4Q-7.6 17.6 -8.4 8.6Z', { fill: '#5a1420', stroke: LIPS, sw: 2.6 }) +
      path('M-8.4 8.6Q0 10.4 8.4 8.6Q7.6 17.6 0 18.4Q-7.6 17.6 -8.4 8.6Z', { stroke: INK, sw: 0.9 }) +
      path('M-7 9.6Q0 11.2 7 9.6L6.4 11.4Q0 12.8 -6.4 11.4Z', { fill: '#ffffff' }) +
      ellipse(0, 15.6, 4, 1.8, { fill: '#e8607a' })
    );
  }
  if (m === 'o') return ellipse(0, 12, 3.6, 4, { fill: '#5a1420', stroke: LIPS, sw: 2.4 }) + ellipse(0, 12, 3.6, 4, { stroke: INK, sw: 0.8 });
  if (m === 'eek') {
    // Teeth clenched in a stretched, wobbly "eek".
    return (
      path('M-8 11Q-4 8.6 0 10Q4 8.6 8 11Q6 15 0 14Q-6 15 -8 11Z', { fill: '#ffffff', stroke: LIPS, sw: 2.2 }) +
      path('M-8 11Q-4 8.6 0 10Q4 8.6 8 11Q6 15 0 14Q-6 15 -8 11Z', { stroke: INK, sw: 0.8 }) +
      path('M-6.4 11.6H6.4M-3 9.8V13.6M0 10V14M3 9.8V13.6', { stroke: '#b8b0a8', sw: 0.7 })
    );
  }
  if (m === 'scream') {
    return (
      path('M-6.4 8.4Q0 6.6 6.4 8.4Q7 18.6 0 19.6Q-7 18.6 -6.4 8.4Z', { fill: '#5a1420', stroke: LIPS, sw: 2.4 }) +
      path('M-6.4 8.4Q0 6.6 6.4 8.4Q7 18.6 0 19.6Q-7 18.6 -6.4 8.4Z', { stroke: INK, sw: 0.8 }) +
      path('M-4.6 9Q0 8 4.6 9L4.4 10.6Q0 9.8 -4.4 10.6Z', { fill: '#ffffff' }) +
      path('M-3.4 17.6Q0 14.4 3.4 17.6Z', { fill: '#e8607a' })
    );
  }
  // Closed: a broad red-lipped smile.
  return (
    path('M-7.6 10Q-4 8.8 0 9.8Q4 8.8 7.6 10Q4 14.6 0 14.4Q-4 14.6 -7.6 10Z', { fill: LIPS, stroke: INK, sw: 1.3 }) +
    path('M-7.2 10.2Q0 13 7.2 10.2', { stroke: '#6a1020', sw: 1.2 }) +
    ellipse(-2.4, 12.6, 1.8, 0.7, { fill: '#ff8a9a', opacity: 0.8 })
  );
}

interface HeadP {
  blink: boolean;
  scared: boolean;
  mouth: DMouth;
}

function headFront(h: HeadP, id: (n: string) => string): string {
  const s: string[] = [];
  s.push(hive(HIVE_FRONT, id('hive'), 0));
  // Red hair over the ears.
  for (const sg of [-1, 1]) s.push(path(blob([[sg * 15, -11], [sg * 19, -5], [sg * 18.4, 4], [sg * 15, 2]]), { fill: HIVE, stroke: INK, sw: 1.6 }));
  for (const x of [-16.4, 16.4]) {
    s.push(ellipse(x, 3, 3, 4.6, { fill: SKIN, stroke: INK, sw: 1.7 }));
    s.push(circle(x, 9.6, 2.4, { stroke: INK, sw: 2.6 }) + circle(x, 9.6, 2.4, { stroke: '#f2c230', sw: 1.2 }));
  }
  s.push(shaded(blob(FACE), SKIN, SKIN_SH, id('face'), 3.4, 1));
  s.push(ellipse(-10.4, 6.6, 4.2, 3, { fill: '#ea5a6a', opacity: 0.45 }));
  s.push(ellipse(10.4, 6.6, 4.2, 3, { fill: '#ea5a6a', opacity: 0.45 }));
  s.push(eyesFront(h));
  s.push(ellipse(0, 4.2, 3.4, 3.4, { fill: SKIN, stroke: INK, sw: 1.6 }));
  s.push(path('M1.4 2.4Q3 3.4 2.6 5.4', { stroke: SKIN_SH, sw: 1.2 }));
  s.push(circle(-1, 3, 0.9, { fill: '#ffffff', opacity: 0.7 }));
  s.push(mouthFront(h.mouth));
  // A beauty spot.
  s.push(circle(7.4, 12.4, 0.8, { fill: INK }));
  // The hairnet's purple edge along the hairline, a little bow at the side.
  s.push(path('M-16.6 -6Q-14 -11.6 0 -13.4Q14 -11.6 16.6 -6', { stroke: INK, sw: 3.8 }));
  s.push(path('M-16.6 -6Q-14 -11.6 0 -13.4Q14 -11.6 16.6 -6', { stroke: NET, sw: 2.2 }));
  s.push(path('M11.4 -12.4l4 -3.4l0.4 4.6ZM11.4 -12.4l-1.6 -4.8l4.4 1.4Z', { fill: NET, stroke: INK, sw: 1 }));
  // A kiss curl on the forehead.
  s.push(path('M-3 -12.6Q-6 -9 -3 -7.4Q-0.6 -6.6 -1 -9', { stroke: INK, sw: 2.8 }) + path('M-3 -12.6Q-6 -9 -3 -7.4Q-0.6 -6.6 -1 -9', { stroke: HIVE, sw: 1.4 }));
  if (h.scared) s.push(sweat(15, -14) + sweat(-17, -10));
  return s.join('');
}

function sweat(x: number, y: number): string {
  return path(`M${x} ${y}q-2.4 3.6 0 5q2.4 -1.4 0 -5Z`, { fill: '#bfe8ff', stroke: INK, sw: 1 });
}

const HIVE_BACK: Pt[] = [
  [-17, -4],
  [-18.6, -16],
  [-17, -27],
  [-11.4, -37],
  [0, -40.6],
  [11.4, -37],
  [17, -27],
  [18.6, -16],
  [17, -4],
  [0, -7],
];

/** The hair at the back of the head, swept up into the hive: its lower
 *  edge (the hairnet's) rises in the middle and leaves the nape bare. */
const NAPE_BACK: Pt[] = [
  [-17.4, -8],
  [-17.4, 1],
  [-15.4, 6.4],
  [-9, 7.4],
  [-3, 4.6],
  [0, 3],
  [3, 4.6],
  [9, 7.4],
  [15.4, 6.4],
  [17.4, 1],
  [17.4, -8],
  [0, -11],
];

function headBack(id: (n: string) => string): string {
  const s: string[] = [];
  for (const x of [-16.4, 16.4]) s.push(ellipse(x, 3, 3, 4.6, { fill: SKIN, stroke: INK, sw: 1.7 }));
  // The back of the head and the nape.
  s.push(shaded(blob(FACE), SKIN, SKIN_SH, id('skull'), -3, 1));
  s.push(path('M-3 12.6Q0 14.2 3 12.6', { stroke: SKIN_SH, sw: 1.2 }));
  s.push(hive(NAPE_BACK, id('nape'), 0));
  // The hair combed up from the nape into the roll, pinned with a purple slide.
  s.push(path('M0 2.4Q-1.6 -1.6 1.4 -5Q3.6 -8 2 -11M-6.4 6Q-9 1 -6.4 -5M6.4 6Q9.4 1 8.6 -5M-12.6 6Q-15 0 -12.6 -5M12.6 6Q15 0 12.6 -5', { stroke: HIVE_SH, sw: 1.1 }));
  s.push(path('M-2.4 -0.6l7 -1.6', { stroke: INK, sw: 3.4 }) + path('M-2.4 -0.6l7 -1.6', { stroke: NET, sw: 1.8 }));
  s.push(hive(HIVE_BACK, id('hive'), 0));
  // The hairnet's elastic edge over the nape.
  s.push(path('M-15.4 6.4Q-9 8.4 -3 4.6Q0 3 3 4.6Q9 8.4 15.4 6.4', { stroke: NET, sw: 1.6 }));
  return s.join('');
}

const PROFILE: Pt[] = [
  [-14, -3],
  [-12, -12],
  [-3, -17],
  [8, -15.6],
  [14.6, -8],
  [16, 1],
  [15.4, 9],
  [11, 16],
  [2, 19.4],
  [-6, 17],
  [-12, 11],
  [-14.6, 4],
];

const HIVE_SIDE: Pt[] = [
  [-14.4, 6],
  [-17.6, -6],
  [-18.4, -17],
  [-16.6, -28],
  [-11, -37],
  [-1, -40.4],
  [8, -37],
  [12.6, -29],
  [14, -18],
  [12.6, -9],
  [7, -12],
  [1, -11],
  [-5, -7],
  [-8.4, 1],
];

function headSide(h: HeadP, id: (n: string) => string): string {
  const s: string[] = [];
  s.push(shaded(blob(PROFILE), SKIN, SKIN_SH, id('face'), -3.4, 1));
  s.push(ellipse(-4, 3, 3, 4.6, { fill: SKIN, stroke: INK, sw: 1.7 }));
  s.push(circle(-4, 9.6, 2.4, { stroke: INK, sw: 2.6 }) + circle(-4, 9.6, 2.4, { stroke: '#f2c230', sw: 1.2 }));
  s.push(ellipse(8.6, 6.6, 4, 3, { fill: '#ea5a6a', opacity: 0.45 }));
  if (h.scared) {
    s.push(ellipse(10, -1.4, 3, 4.6, { fill: '#ffffff', stroke: INK, sw: 1.4 }));
    s.push(circle(11, -1, 1.2, { fill: INK }));
    s.push(path('M6.4 -9Q10 -12.4 13.6 -10.6', { stroke: HIVE_SH, sw: 2.2 }));
  } else if (h.blink || h.mouth === 'laugh') {
    s.push(path('M7 -1Q10 -4 13 -1', { stroke: INK, sw: 1.8 }));
    s.push(path('M6.4 -7.4Q10 -9.8 13.4 -7.6', { stroke: HIVE_SH, sw: 2.2 }));
  } else {
    s.push(ellipse(10, -1.4, 2.4, 3.6, { fill: '#ffffff', stroke: INK, sw: 1.3 }));
    s.push(circle(11, -1, 1.5, { fill: INK }));
    s.push(path('M7.4 -3.6Q10 -6.6 13 -3.8L14.4 -5', { stroke: INK, sw: 1.6 }));
    s.push(path('M6.4 -7.4Q10 -9.8 13.4 -7.6', { stroke: HIVE_SH, sw: 2.2 }));
  }
  s.push(path(blob([[14.6, -1], [19, 2.6], [18, 6.4], [14, 6]]), { fill: SKIN, stroke: INK, sw: 1.6 }));
  // Mouths are cut into the jaw, inside the profile (its edge runs from
  // x 15.4 at y 9 to x 11 at y 16).
  if (h.mouth === 'laugh' || h.mouth === 'scream') {
    s.push(path('M7.4 9.2Q11.4 9.8 14.8 8.8Q14.6 13.6 11.6 16.2Q7.6 15 7.4 9.2Z', { fill: '#5a1420', stroke: LIPS, sw: 2 }));
    s.push(path('M8 9.6Q11.4 10.2 14.4 9.3L14.3 10.8Q11.4 11.6 8.2 11.2Z', { fill: '#ffffff' }));
    s.push(path('M9 14.4Q11 12.6 12.8 14.2Q11.4 15.6 9 14.4Z', { fill: '#e8607a' }));
  } else if (h.mouth === 'o') s.push(ellipse(11.8, 11.8, 2, 2.8, { fill: '#5a1420', stroke: LIPS, sw: 2 }));
  else if (h.mouth === 'eek') s.push(path('M8 10.4Q11.4 9.2 14.6 9.8Q14 13 11 13.2Q8.4 12.8 8 10.4Z', { fill: '#ffffff', stroke: LIPS, sw: 1.8 }) + path('M8.8 11.4H13.8M10.4 10.2V12.8M12.4 10V12.6', { stroke: '#b8b0a8', sw: 0.6 }));
  else s.push(path('M8.6 10.4Q11.8 9.2 14.8 9.8Q13.8 12.8 11 12.8Q9 12.2 8.6 10.4Z', { fill: LIPS, stroke: INK, sw: 1.1 }));
  s.push(hive(HIVE_SIDE, id('hive'), -3));
  s.push(path('M-8.6 2Q-4 -9 8 -12.6L13.4 -9.6', { stroke: INK, sw: 3.8 }));
  s.push(path('M-8.6 2Q-4 -9 8 -12.6L13.4 -9.6', { stroke: NET, sw: 2.2 }));
  s.push(path('M9 -9.4Q6.6 -6 9.4 -4.6Q11.4 -4 11 -6.4', { stroke: INK, sw: 2.8 }) + path('M9 -9.4Q6.6 -6 9.4 -4.6Q11.4 -4 11 -6.4', { stroke: HIVE, sw: 1.4 }));
  if (h.scared) s.push(sweat(-16, -12) + sweat(14, -14));
  return s.join('');
}

// ---- body ------------------------------------------------------------------------

const BODY: Pt[] = [
  [-24, -45.4],
  [-13, -49],
  [0, -49.4],
  [13, -49],
  [24, -45.4],
  [28.6, -36],
  [26, -26],
  [22.4, -18],
  [25, -5],
  [27.4, 8],
  [28.4, 19.4],
  [14, 21.4],
  [0, 22],
  [-14, 21.4],
  [-28.4, 19.4],
  [-27.4, 8],
  [-25, -5],
  [-22.4, -18],
  [-26, -26],
  [-28.6, -36],
];

const APRON_FRONT: Pt[] = [
  [-12, -39.4],
  [12, -39.4],
  [14, -27],
  [16.6, -19],
  [21, -12],
  [22.6, 2],
  [23.4, 13],
  [0, 15.4],
  [-23.4, 13],
  [-22.6, 2],
  [-21, -12],
  [-16.6, -19],
  [-14, -27],
];

/** The hem pulled up under the pinching hand: a tent centred at x = `cx`
 *  (relative to the hip), `w` px to each side, highest under the hand. */
function liftHem(pts: Pt[], lift: number, cx: number, w = 18): Pt[] {
  if (!lift) return pts;
  return pts.map(([x, y]) => [x, y > 6 ? y - lift * Math.max(0, 1 - Math.abs(x - cx) / w) * Math.min(1, (y - 6) / 8) : y] as Pt);
}

function torsoFront(p: DPose, back: boolean, id: (n: string) => string): string {
  const hip = p.hip;
  const k = 1 + p.breath * 0.015;
  const at = (list: Pt[]) => list.map(([x, y]) => [hip[0] + x * k, hip[1] + y - (y < -30 ? p.breath * 0.7 : 0)] as Pt);
  const hemX = (p.hemSide ?? -1) * 15;
  const body = at(liftHem(BODY, p.hemLift, hemX));
  const d = blob(body);
  const s: string[] = [];
  s.push(`<defs><clipPath id="${id('body')}"><path d="${d}"/></clipPath></defs>`);
  s.push(path(d, { fill: DRESS }));
  s.push(clipped(id('body'), ellipse(hip[0] + 24, hip[1] - 14, 10, 40, { fill: DRESS_SH }) + path(`M${r1(hip[0] - 10)} ${r1(hip[1] + 4)}L${r1(hip[0] - 13)} ${r1(hip[1] + 22)}M${r1(hip[0] + 10)} ${r1(hip[1] + 4)}L${r1(hip[0] + 13)} ${r1(hip[1] + 22)}`, { stroke: DRESS_SH, sw: 1.2 })));
  s.push(path(d, { stroke: INK, sw: OUT }));
  const ny = hip[1] - 48.6 - p.breath * 0.7;
  if (back) {
    // Apron strings crossed on the back and tied in a big bow.
    s.push(path(`M${r1(hip[0] - 12)} ${r1(ny + 1)}L${r1(hip[0] + 18)} ${r1(hip[1] - 19)}M${r1(hip[0] + 12)} ${r1(ny + 1)}L${r1(hip[0] - 18)} ${r1(hip[1] - 19)}`, { stroke: INK, sw: 5.4 }));
    s.push(path(`M${r1(hip[0] - 12)} ${r1(ny + 1)}L${r1(hip[0] + 18)} ${r1(hip[1] - 19)}M${r1(hip[0] + 12)} ${r1(ny + 1)}L${r1(hip[0] - 18)} ${r1(hip[1] - 19)}`, { stroke: APRON, sw: 3 }));
    s.push(path(`M${r1(hip[0] - 21)} ${r1(hip[1] - 19)}H${r1(hip[0] + 21)}`, { stroke: INK, sw: 5.4 }) + path(`M${r1(hip[0] - 21)} ${r1(hip[1] - 19)}H${r1(hip[0] + 21)}`, { stroke: APRON, sw: 3 }));
    s.push(path(blob([[hip[0], hip[1] - 19], [hip[0] - 9, hip[1] - 25], [hip[0] - 10, hip[1] - 14]]), { fill: APRON, stroke: INK, sw: 1.4 }));
    s.push(path(blob([[hip[0], hip[1] - 19], [hip[0] + 9, hip[1] - 25], [hip[0] + 10, hip[1] - 14]]), { fill: APRON, stroke: INK, sw: 1.4 }));
    s.push(path(`M${r1(hip[0] - 1)} ${r1(hip[1] - 18)}l-4 14M${r1(hip[0] + 1)} ${r1(hip[1] - 18)}l4 13`, { stroke: INK, sw: 4.4 }) + path(`M${r1(hip[0] - 1)} ${r1(hip[1] - 18)}l-4 14M${r1(hip[0] + 1)} ${r1(hip[1] - 18)}l4 13`, { stroke: APRON, sw: 2.2 }));
    s.push(circle(hip[0], hip[1] - 19, 2.6, { fill: APRON_SH, stroke: INK, sw: 1.2 }));
    return s.join('');
  }
  // Round white collar and the neck.
  s.push(path(`M${r1(hip[0] - 9)} ${r1(ny + 0.4)}Q${r1(hip[0] - 7)} ${r1(ny + 6)} ${r1(hip[0] - 0.6)} ${r1(ny + 5.4)}L${r1(hip[0] - 0.6)} ${r1(ny + 1.6)}Z`, { fill: APRON, stroke: INK, sw: 1.3 }));
  s.push(path(`M${r1(hip[0] + 9)} ${r1(ny + 0.4)}Q${r1(hip[0] + 7)} ${r1(ny + 6)} ${r1(hip[0] + 0.6)} ${r1(ny + 5.4)}L${r1(hip[0] + 0.6)} ${r1(ny + 1.6)}Z`, { fill: APRON, stroke: INK, sw: 1.3 }));
  // The apron: neck strap, bib, waist string, pocket with a spoon.
  // (The apron, gathered in the same fist, is pulled up a little higher.)
  const ap = at(liftHem(APRON_FRONT, p.hemLift * 1.3, hemX));
  const da = blob(ap);
  s.push(path(`M${r1(hip[0] - 10)} ${r1(hip[1] - 39)}L${r1(hip[0] - 7)} ${r1(ny + 3)}M${r1(hip[0] + 10)} ${r1(hip[1] - 39)}L${r1(hip[0] + 7)} ${r1(ny + 3)}`, { stroke: INK, sw: 5 }));
  s.push(path(`M${r1(hip[0] - 10)} ${r1(hip[1] - 39)}L${r1(hip[0] - 7)} ${r1(ny + 3)}M${r1(hip[0] + 10)} ${r1(hip[1] - 39)}L${r1(hip[0] + 7)} ${r1(ny + 3)}`, { stroke: APRON, sw: 2.8 }));
  s.push(`<defs><clipPath id="${id('apron')}"><path d="${da}"/></clipPath></defs>`);
  s.push(path(da, { fill: APRON }));
  // Pinched up: the cloth pulls into her fist in a fan of folds.
  let pull = '';
  if (p.hemLift) {
    const h = p.hands[0];
    for (const dx of [-6, 1, 8]) {
      const hx = hip[0] + hemX + dx;
      const hy = hip[1] + 14 - p.hemLift * 1.1 * Math.max(0, 1 - Math.abs(dx) / 18);
      pull += `M${r1(h[0] + 1)} ${r1(h[1] + 2)}Q${r1((h[0] + hx) / 2 + 2)} ${r1((h[1] + hy) / 2 + 1)} ${r1(hx)} ${r1(hy)}`;
    }
  }
  s.push(clipped(id('apron'), ellipse(hip[0] + 21, hip[1] - 8, 7, 30, { fill: APRON_SH }) + path(`M${r1(hip[0] - 6)} ${r1(hip[1] + 2)}L${r1(hip[0] - 8)} ${r1(hip[1] + 18)}M${r1(hip[0] + 7)} ${r1(hip[1] + 2)}L${r1(hip[0] + 9)} ${r1(hip[1] + 18)}`, { stroke: APRON_SH, sw: 1.1 }) + (pull && path(pull, { stroke: APRON_SH, sw: 1.3 }))));
  s.push(path(da, { stroke: INK, sw: OUT }));
  s.push(path(`M${r1(hip[0] - 21)} ${r1(hip[1] - 18.6)}Q${r1(hip[0])} ${r1(hip[1] - 16.6)} ${r1(hip[0] + 21)} ${r1(hip[1] - 18.6)}`, { stroke: INK, sw: 4.6 }));
  s.push(path(`M${r1(hip[0] - 21)} ${r1(hip[1] - 18.6)}Q${r1(hip[0])} ${r1(hip[1] - 16.6)} ${r1(hip[0] + 21)} ${r1(hip[1] - 18.6)}`, { stroke: APRON, sw: 2.4 }));
  s.push(path(`M${r1(hip[0] + 5)} ${r1(hip[1] - 4)}l1.4 -9`, { stroke: INK, sw: 3 }) + circle(hip[0] + 6.6, hip[1] - 13.6, 2, { fill: STEEL, stroke: INK, sw: 1 }));
  s.push(path(`M${r1(hip[0] + 1)} ${r1(hip[1] - 6)}H${r1(hip[0] + 13)}V${r1(hip[1] + 3)}Q${r1(hip[0] + 7)} ${r1(hip[1] + 4.4)} ${r1(hip[0] + 1)} ${r1(hip[1] + 3)}Z`, { fill: APRON, stroke: INK, sw: 1.4 }));
  return s.join('');
}

/** A smooth (Catmull-Rom) curve through a table of [y, x] rows (sorted by
 *  y): the x of the contour at height y. */
function edgeAt(t: Pt[], y: number): number {
  if (y <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    if (y <= t[i][0]) {
      const x0 = t[Math.max(0, i - 2)][1];
      const [ya, x1] = t[i - 1];
      const [yb, x2] = t[i];
      const x3 = t[Math.min(t.length - 1, i + 1)][1];
      const u = (y - ya) / (yb - ya);
      return 0.5 * (2 * x1 + (x2 - x0) * u + (2 * x0 - 5 * x1 + 4 * x2 - x3) * u * u + (3 * x1 - x0 - 3 * x2 + x3) * u * u * u);
    }
  }
  return t[t.length - 1][1];
}

/** In profile she is as massive as from the front, the bulk in front: the
 *  front contour, [y, x] relative to the hip — a bust well ahead of her
 *  shoulders, a waist, a round belly and the skirt. */
const FRONT_SIDE: Pt[] = [
  [-48.4, 11],
  [-43.4, 20],
  [-37, 29.6],
  [-30.6, 34.4],
  [-24.6, 31.4],
  [-19, 26.4],
  [-11, 28.8],
  [-3, 31.6],
  [8, 31.4],
  [19.8, 32.4],
];
/** Her back, from the hem up to the neck ([x, y]; flatter than the front). */
const BACK_SIDE: Pt[] = [
  [3, 22.2],
  [-20.4, 19.8],
  [-19.6, 8],
  [-19.8, -4],
  [-16.2, -18],
  [-18, -33],
  [-15.6, -44.6],
  [-3, -49.6],
];
const BODY_SIDE: Pt[] = (() => {
  const pts: Pt[] = [];
  for (let y = -48.4; y < 19.8; y += 2.6) pts.push([edgeAt(FRONT_SIDE, y), y]);
  pts.push([32.4, 19.8], [29, 21.4]);
  return [...pts, ...BACK_SIDE];
})();

/** The apron in profile, [y, x] relative to the hip. Its front is her front
 *  contour; its back edge shows how far it wraps round her side: the bib is
 *  a narrow band over the bust (green dress above and behind it), the skirt
 *  part wraps round the hips to the side seam. */
const APRON_SIDE_BACK: Pt[] = [
  [-38, 21.4],
  [-31, 22.6],
  [-25, 21],
  [-20.4, 19],
  [-17, 16.6],
  [-8, 15.4],
  [4, 15.6],
  [16.6, 16.2],
];
const BIB_TOP = -38;
const APRON_HEM = 15.6;

function torsoSide(p: DPose, id: (n: string) => string): string {
  const hip = p.hip;
  const k = 1 + p.breath * 0.015;
  const bx = (x: number): number => x * (x > 0 ? k : 1);
  const by = (y: number): number => y - (y < -30 ? p.breath * 0.7 : 0);
  const at = (list: Pt[]) => list.map(([x, y]) => [hip[0] + bx(x), hip[1] + by(y)] as Pt);
  const body = at(liftHem(BODY_SIDE, p.hemLift, 24, 22));
  const d = blob(body);
  // The apron outline: bib top, down the front, the hem, up the back edge.
  const rel: Pt[] = [];
  const nFront = Math.ceil((APRON_HEM - BIB_TOP) / 2.6);
  for (let i = 0; i < nFront; i++) {
    const y = BIB_TOP + i * 2.6;
    rel.push([edgeAt(FRONT_SIDE, y) + 0.4, y]);
  }
  rel.push([edgeAt(FRONT_SIDE, APRON_HEM) + 0.6, APRON_HEM], [29.4, APRON_HEM + 0.8], [24.4, APRON_HEM + 1.2]);
  for (let y = 16.4; y > BIB_TOP; y -= 2.6) rel.push([edgeAt(APRON_SIDE_BACK, y), y]);
  rel.push([edgeAt(APRON_SIDE_BACK, BIB_TOP), BIB_TOP]);
  const ap = at(liftHem(rel, p.hemLift, 24, 22));
  const da = `M${ap.map(P).join('L')}Z`;
  const front = (y: number): number => hip[0] + bx(edgeAt(FRONT_SIDE, y));
  const back = (y: number): number => hip[0] + edgeAt(APRON_SIDE_BACK, y);
  const bodyBack = (y: number): number => hip[0] + (y < -18 ? -16.2 - (y + 18) * -0.12 : -16.2);
  // Folds running down the apron, curved with her form.
  const fold = (u: number, y0: number, y1: number): string => {
    const pts: Pt[] = [];
    for (let y = y0; y <= y1; y += 3) pts.push([back(y) + u * (front(y) - back(y)), hip[1] + by(y)]);
    return `M${pts.map(P).join('L')}`;
  };
  // The front edge as a line (for the shade where the apron turns away).
  const edge = (y0: number, y1: number, dx: number): string => {
    const pts: Pt[] = [];
    for (let y = y0; y <= y1; y += 2.6) pts.push([front(y) + dx, hip[1] + by(y)]);
    return `M${pts.map(P).join('L')}`;
  };
  const string = `M${r1(hip[0] - 16.4)} ${r1(hip[1] - 19)}Q${r1(hip[0] + 1)} ${r1(hip[1] - 17)} ${r1(back(-18) + 3)} ${r1(hip[1] - 18.6)}`;
  // (The neck strap runs from the bib's top up and back round her neck.)
  const strap = `M${r1(back(BIB_TOP) + 1.6)} ${r1(hip[1] + by(BIB_TOP) + 1)}Q${r1(hip[0] + 12)} ${r1(hip[1] + by(-45))} ${r1(hip[0] - 1)} ${r1(hip[1] + by(-48.6))}`;
  return (
    `<defs><clipPath id="${id('body')}"><path d="${d}"/></clipPath><clipPath id="${id('apron')}"><path d="${da}"/></clipPath></defs>` +
    path(d, { fill: DRESS }) +
    clipped(
      id('body'),
      ellipse(bodyBack(-12) - 1, hip[1] - 12, 7, 40, { fill: DRESS_SH }) +
        // The bust and the belly in the round: a shade under each.
        path(`M${r1(hip[0] + 10)} ${r1(hip[1] - 25)}Q${r1(hip[0] + 24)} ${r1(hip[1] - 19)} ${r1(hip[0] + 36)} ${r1(hip[1] - 25)}L${r1(hip[0] + 36)} ${r1(hip[1] - 18)}Q${r1(hip[0] + 22)} ${r1(hip[1] - 14)} ${r1(hip[0] + 10)} ${r1(hip[1] - 20)}Z`, { fill: DRESS_SH, opacity: 0.8 }) +
        path(`M${r1(hip[0] - 6)} ${r1(hip[1] + 2)}L${r1(hip[0] - 8)} ${r1(hip[1] + 22)}M${r1(hip[0] - 13)} ${r1(hip[1] + 4)}L${r1(hip[0] - 16)} ${r1(hip[1] + 21)}`, { stroke: DRESS_SH, sw: 1.2 }) +
        // The broad back's highlight, and one on the bust.
        path(`M${r1(hip[0] - 12)} ${r1(hip[1] - 42)}Q${r1(hip[0] - 4)} ${r1(hip[1] - 47)} ${r1(hip[0] + 8)} ${r1(hip[1] - 45.4)}`, { stroke: '#6fb878', sw: 1.6 }) +
        path(`M${r1(hip[0] + 15)} ${r1(hip[1] - 40)}Q${r1(hip[0] + 20)} ${r1(hip[1] - 37)} ${r1(hip[0] + 22)} ${r1(hip[1] - 33)}`, { stroke: '#6fb878', sw: 1.6 })
    ) +
    path(d, { stroke: INK, sw: OUT }) +
    // The waist string round her back to the bow, and the neck strap.
    path(string, { stroke: INK, sw: 4.6 }) +
    path(string, { stroke: APRON, sw: 2.4 }) +
    path(blob([[hip[0] - 16.4, hip[1] - 19], [hip[0] - 23, hip[1] - 24], [hip[0] - 23, hip[1] - 14]]), { fill: APRON, stroke: INK, sw: 1.3 }) +
    path(`M${r1(hip[0] - 17.4)} ${r1(hip[1] - 18)}l-2.6 12`, { stroke: INK, sw: 4 }) +
    path(`M${r1(hip[0] - 17.4)} ${r1(hip[1] - 18)}l-2.6 12`, { stroke: APRON, sw: 2 }) +
    path(strap, { stroke: INK, sw: 4.6 }) +
    path(strap, { stroke: APRON, sw: 2.4 }) +
    path(da, { fill: APRON }) +
    clipped(
      id('apron'),
      // Shade along the front where the apron turns away, under the bust
      // and under the belly, and the folds.
      path(edge(BIB_TOP, APRON_HEM, -1.6), { stroke: APRON_SH, sw: 3.6 }) +
        path(`M${r1(hip[0] + 14)} ${r1(hip[1] - 25.4)}Q${r1(hip[0] + 26)} ${r1(hip[1] - 19.4)} ${r1(hip[0] + 36)} ${r1(hip[1] - 25)}L${r1(hip[0] + 36)} ${r1(hip[1] - 17)}Q${r1(hip[0] + 24)} ${r1(hip[1] - 13.6)} ${r1(hip[0] + 14)} ${r1(hip[1] - 19)}Z`, { fill: APRON_SH, opacity: 0.8 }) +
        path(`M${r1(hip[0] + 16)} ${r1(hip[1] + 5)}Q${r1(hip[0] + 26)} ${r1(hip[1] + 9)} ${r1(hip[0] + 36)} ${r1(hip[1] + 4)}L${r1(hip[0] + 36)} ${r1(hip[1] + 10)}Q${r1(hip[0] + 25)} ${r1(hip[1] + 13)} ${r1(hip[0] + 16)} ${r1(hip[1] + 9)}Z`, { fill: APRON_SH, opacity: 0.55 }) +
        path(`M${r1(hip[0] + 22)} ${r1(hip[1] - 34)}Q${r1(hip[0] + 27)} ${r1(hip[1] - 32)} ${r1(hip[0] + 29)} ${r1(hip[1] - 28)}`, { stroke: '#ffffff', sw: 1.4 }) +
        path(fold(0.42, -12, 15), { stroke: APRON_SH, sw: 1.1 }) +
        path(fold(0.72, -10, 15), { stroke: APRON_SH, sw: 1.1 })
    ) +
    path(da, { stroke: INK, sw: OUT }) +
    // The pocket on the skirt part.
    path(`M${r1(back(-6) + 3)} ${r1(hip[1] - 6)}L${r1(front(-6) - 3)} ${r1(hip[1] - 6)}L${r1(front(3) - 3.4)} ${r1(hip[1] + 3)}Q${r1(back(3) + 8)} ${r1(hip[1] + 4.6)} ${r1(back(3) + 3)} ${r1(hip[1] + 3)}Z`, { fill: APRON, stroke: INK, sw: 1.3 }) +
    path(`M${r1(hip[0] + 4)} ${r1(hip[1] - 49)}Q${r1(hip[0] + 9)} ${r1(hip[1] - 43.4)} ${r1(hip[0] + 14)} ${r1(hip[1] - 47.4)}`, { fill: APRON, stroke: INK, sw: 1.3 })
  );
}

// ---- limbs -------------------------------------------------------------------------

function legArt(l: LegJ, isFar: boolean, shadeSide: number): string {
  const c = isFar ? far(TIGHTS) : TIGHTS;
  const cs = isFar ? far(TIGHTS_SH) : TIGHTS_SH;
  return limb([l.hip, l.knee, l.ankle], [12, 10], [c, c], [cs, cs], shadeSide);
}

function clogSide(ankle: Pt, rotRad: number, isFar: boolean): string {
  const c = isFar ? far(CLOG) : CLOG;
  return group(
    path('M-6 -1.6L4 -3Q11 -2.6 12.6 2.6L12 5.6H-6.6L-7 1Z', { fill: c, stroke: INK, sw: OUT }) +
      path('M-6.8 4H12.2', { stroke: isFar ? far(CLOG_SH) : CLOG_SH, sw: 2 }) +
      path('M2 -2.4Q6 -1.6 8 1.4', { stroke: CLOG_SH, sw: 1.1 }),
    `translate(${P(ankle)}) rotate(${r1((rotRad * 180) / Math.PI)})`
  );
}

function clogFront(ankle: Pt, lift: number, toe: number): string {
  return group(
    path(blob([[-6.4, -2.6], [6.4, -2.6], [8, 2], [7, 5.6], [-7, 5.6], [-8, 2]]), { fill: CLOG, stroke: INK, sw: OUT }) + path('M-7 4H7', { stroke: CLOG_SH, sw: 2 }) + path('M-4 0Q0 -1.6 4 0', { stroke: CLOG_SH, sw: 1.1 }),
    `translate(${P(ankle)}) rotate(${r1(toe)}) scale(${r1(1 + lift * 0.03)})`
  );
}

/** A short green sleeve, a strong bare arm (the right one tattooed), a hand. */
function arm(shoulder: Pt, hand: Pt, bend: number, kind: 'fist' | 'open' | 'pinch' | 'ladle', isFar: boolean, shadeSide: number, tattoo: boolean, muscle = 1, girth = 1): { art: string; end: Pt; dir: number } {
  const { mid, end } = ik(shoulder, hand, UPPER, FORE, bend);
  const sk = isFar ? far(SKIN) : SKIN;
  const sleeveEnd = toward(shoulder, dirOf(shoulder, mid), 4.6);
  let s = limb([shoulder, mid, end], [14.6 * girth, 12 * girth], [sk, sk], [SKIN_SH, SKIN_SH], shadeSide);
  // The biceps bulge.
  const bc = toward(shoulder, dirOf(shoulder, mid), 13);
  const out = dirOf(shoulder, mid) + (shadeSide * Math.PI) / 2;
  const bulge = toward(bc, out + Math.PI, 2.6 * muscle);
  const ba = r1((dirOf(shoulder, mid) * 180) / Math.PI - 90);
  s += ellipse(bulge[0], bulge[1], 8.4 * muscle, 8, { fill: sk, stroke: INK, sw: OUT, extra: `transform="rotate(${ba} ${P(bulge)})"` });
  s += ellipse(bulge[0], bulge[1], 8.4 * muscle - OUT * 0.6, 8 - OUT * 0.6, { fill: sk, extra: `transform="rotate(${ba} ${P(bulge)})"` });
  s += path(`M${P(toward(bulge, out, 3))}Q${P(toward(toward(bulge, out, 5.6), dirOf(shoulder, mid), 2))} ${P(toward(toward(bulge, out, 3), dirOf(shoulder, mid), 5))}`, { stroke: SKIN_SH, sw: 1.4 });
  if (tattoo && !isFar) {
    const t = toward(toward(bc, dirOf(shoulder, mid), 1.4), out + Math.PI, 2.6);
    s += path(`M${r1(t[0])} ${r1(t[1] + 3.6)}l-3.8 -4q-1.8 -3.2 1.2 -4.2q2 -0.4 2.6 1.6q0.6 -2 2.6 -1.6q3 1 1.2 4.2Z`, { fill: '#e0303e', stroke: '#24346e', sw: 0.8 });
    s += path(`M${r1(t[0] - 5.4)} ${r1(t[1] + 0.2)}l1 -1.2h8.8l1 1.2l-1 1.2h-8.8Z`, { fill: '#3a6ad8', stroke: '#24346e', sw: 0.6 });
    s += `<text x="${r1(t[0])}" y="${r1(t[1] + 1)}" font-family="Arial, sans-serif" font-size="2.3" font-weight="900" fill="#ffffff" text-anchor="middle">BEANS</text>`;
  }
  // The short sleeve with its white cuff.
  const sa = dirOf(shoulder, mid);
  s += seg(shoulder, sleeveEnd, INK, 13.2 * girth + 4.4);
  s += seg(shoulder, sleeveEnd, isFar ? far(DRESS) : DRESS, 13.2 * girth);
  const hem = toward(sleeveEnd, sa, 3.4);
  s += seg(toward(hem, sa + Math.PI / 2, 5), toward(hem, sa - Math.PI / 2, 5), DRESS_SH, 1.6);
  const dir = dirOf(mid, end);
  const hd = toward(end, dir, 1.6);
  if (kind === 'open') s += openHand(hd, dir, 4.6, sk, SKIN_SH, bend);
  else s += fist(hd, dir, kind === 'ladle' ? 5.2 : 4.8, sk, SKIN_SH);
  return { art: s, end: hd, dir };
}

// ---- poses -------------------------------------------------------------------------

function standLegs(view: View): { hip: Pt; legs: [LegJ, LegJ] } {
  if (view === 'side') {
    const hipY = ANKLE - (THIGH + SHIN - 1.4);
    const legs = [-3, 3].map((dx) => {
      const h: Pt = [CX - 2 + dx * 0.3, hipY];
      const ankle: Pt = [CX - 3 + dx, ANKLE];
      return { hip: h, knee: ik(h, ankle, THIGH, SHIN, 1).mid, ankle, rot: 0, lift: 0 };
    }) as [LegJ, LegJ];
    return { hip: [CX - 2, hipY], legs };
  }
  const hipY = ANKLE - (THIGH + SHIN - 1);
  const legs = [-1, 1].map((side) => {
    const h: Pt = [CX + side * 9, hipY];
    const ankle: Pt = [CX + side * 11, ANKLE];
    return { hip: h, knee: [(h[0] + ankle[0]) / 2 + side * 1.2, (h[1] + ankle[1]) / 2] as Pt, ankle, rot: 0, lift: 0 };
  }) as [LegJ, LegJ];
  return { hip: [CX, hipY], legs };
}

function basePose(view: View): DPose {
  const { hip, legs } = standLegs(view);
  return {
    hip,
    legs,
    breath: 0,
    hands: view === 'side' ? [[hip[0] + 2, hip[1] - 16], [hip[0] + 6, hip[1] - 9]] : [[hip[0] - 22, hip[1] - 15], [hip[0] + 28, hip[1] - 8]],
    ladleHand: 1,
    ladleAng: Math.PI / 2 + 0.06,
    free: 'fist',
    mouth: 'smile',
    blink: false,
    scared: false,
    tilt: 0,
    headDy: 0,
    shake: 0,
    hemLift: 0,
    tiptoe: false,
  };
}

function idlePose(view: View, f: number): DPose {
  const p = basePose(view);
  const breath = [0, 0, 1, 1, 1, 1, 0, 0][f];
  p.breath = breath;
  p.blink = f === 6;
  p.headDy = -breath * 0.7;
  // The ladle sways a little, like a pendulum.
  // (In profile it is held a little forward, the bowl clear of her clogs.)
  p.ladleAng = Math.PI / 2 + (view === 'side' ? -0.46 : 0) + [0.06, 0.08, 0.1, 0.08, 0.06, 0.04, 0.02, 0.04][f];
  return p;
}

function talkPose(view: View, f: number): DPose {
  const p = basePose(view);
  const sy = p.hip[1] - TORSO;
  p.breath = 1;
  p.mouth = (['laugh', 'smile', 'laugh', 'o'] as DMouth[])[f];
  p.tilt = view === 'side' ? [-6, -2, -7, -1][f] : [-4, 2, -5, 1][f];
  p.headDy = [-1.4, 0, -1.8, -0.4][f];
  p.free = 'open';
  if (view === 'side') {
    // The ladle raised like a toast, held well ahead of her face.
    p.hands = [[p.hip[0] + 4, p.hip[1] - 16], [p.hip[0] + 29, sy + 10 - (f % 2) * 3]];
    p.ladleAng = -Math.PI / 2 + 0.12 + (f % 2) * 0.1;
    p.free = 'fist';
  } else {
    // Holding her belly with laughter, the ladle raised like a toast.
    p.hands = [[p.hip[0] - 7, p.hip[1] - 13 + (f % 2) * 2], [p.hip[0] + 31, sy + 5 - (f % 2) * 2]];
    p.ladleAng = -Math.PI / 2 + 0.14 + (f % 2) * 0.08;
  }
  return p;
}

function walkPose(view: View, f: number): DPose {
  const p = basePose(view);
  if (view === 'side') {
    const w = walkSide(CX - 2, ANKLE, THIGH, SHIN, f, 8, 0.44, 0.8, 1.6);
    p.hip = [CX - 2, w.hipY];
    p.legs = w.legs;
    const sy = p.hip[1] - TORSO;
    const sw = Math.sin(w.phase);
    p.hands = [toward([p.hip[0] - 4, sy + 3], Math.PI / 2 + sw * 0.35, 34), toward([p.hip[0] - 2, sy + 3], Math.PI / 2 - sw * 0.5, 34)];
    p.ladleAng = Math.PI / 2 - sw * 0.35;
  } else {
    const w = walkFront(CX, ANKLE, THIGH + SHIN - 1, 9, f, 8, 5, 1.8, 11);
    p.hip = [CX, w.hipY];
    p.legs = w.legs;
    const sw = Math.sin(w.phase);
    p.hands = [[p.hip[0] - 27, p.hip[1] - 9 - sw * 3], [p.hip[0] + 28, p.hip[1] - 8 + sw * 3]];
    p.tilt = sw * 2;
  }
  return p;
}

/** Scared stiff on the bench. */
function eekPose(view: View, f: number, talk: boolean): DPose {
  const p = basePose(view);
  p.scared = true;
  p.tiptoe = true;
  p.shake = f % 2 ? 1.3 : -1.3;
  p.mouth = talk ? (f % 2 ? 'scream' : 'eek') : f % 2 ? 'o' : 'eek';
  p.free = 'pinch';
  p.breath = f % 2;
  p.tilt = p.shake * 1.5;
  const ankleY = ANKLE - 4;
  if (view === 'side') {
    const hipY = ankleY - (THIGH + SHIN - 3);
    p.hip = [CX - 3, hipY];
    // Knees together, bent a little forward; up on her toes.
    p.legs = [-1, 1].map((i) => {
      const h: Pt = [CX - 3 + i, hipY];
      const ankle: Pt = [CX - 6 + i * 1.6, ankleY];
      return { hip: h, knee: ik(h, ankle, THIGH, SHIN, 1).mid, ankle, rot: -0.4, lift: 4 };
    }) as [LegJ, LegJ];
    const sy = hipY - TORSO;
    // The ladle held up well ahead of her face (the scream stays free); the
    // far hand pinches her skirt up at the front.
    p.hands = [[p.hip[0] + 12, p.hip[1] - 6], [p.hip[0] + 33, sy - 15]];
    p.ladleAng = -Math.PI / 2 - 0.05 + (f % 2) * 0.07;
    p.hemLift = 7;
  } else {
    const hipY = ankleY - (THIGH + SHIN - 4);
    p.hip = [CX, hipY];
    // Knock-kneed: knees pressed together, feet apart and turned in.
    p.legs = [-1, 1].map((side) => {
      const h: Pt = [CX + side * 9, hipY];
      const ankle: Pt = [CX + side * 11.4, ankleY + 4];
      return { hip: h, knee: [CX + side * 4.4, (h[1] + ankle[1]) / 2 + 1] as Pt, ankle, rot: 0, lift: 0 };
    }) as [LegJ, LegJ];
    const sy = hipY - TORSO;
    // One fist gathers the skirt and apron at her side and pulls the hem
    // up over a knee (her arm is too short to reach the hem itself).
    p.hands = [[p.hip[0] - 20, p.hip[1] - 6], [p.hip[0] + 26, sy - 27]];
    p.ladleAng = -Math.PI / 2 + 0.2 + (f % 2) * 0.08;
    p.hemLift = 14;
  }
  return p;
}

// ---- assembly ------------------------------------------------------------------------

function shakeLines(cx: number, y: number, half: number): string {
  let s = '';
  for (const sg of [-1, 1]) {
    for (const dy of [0, 12]) {
      const x = cx + sg * half;
      s += path(`M${r1(x)} ${r1(y + dy)}q${sg * 3} 3 0 6`, { stroke: INK, sw: 2.6 }) + path(`M${r1(x)} ${r1(y + dy)}q${sg * 3} 3 0 6`, { stroke: '#ffffff', sw: 1.2 });
    }
  }
  return s;
}

function drawFront(p: DPose, back: boolean, id: (n: string) => string): string {
  // From behind, her right arm (tattoo) and left hand (ladle) swap screen sides.
  if (back) p = mirrored(p);
  const s: string[] = [];
  const [ll, rl] = p.legs;
  s.push(legArt(ll, false, 1), legArt(rl, false, 1));
  s.push(clogFront(ll.ankle, ll.lift, p.tiptoe ? 10 : 0), clogFront(rl.ankle, rl.lift, p.tiptoe ? -10 : 0));
  const sy = p.hip[1] - TORSO - p.breath * 0.7 + 1;
  const shL: Pt = [p.hip[0] - 24.6, sy];
  const shR: Pt = [p.hip[0] + 24.6, sy];
  const lad = p.ladleHand;
  // Screen-left is her right arm (the tattoo); the ladle is in her left.
  const aL = arm(shL, p.hands[0], -1, lad === 0 ? 'ladle' : p.free, false, 1, !back);
  const aR = arm(shR, p.hands[1], 1, lad === 1 ? 'ladle' : p.free, false, 1, back);
  const held = lad === 1 ? aR : aL;
  const ladleArt = ladle(held.end, p.ladleAng);
  const upper: string[] = [];
  if (back) upper.push(aL.art, aR.art, ladleArt, torsoFront(p, true, id));
  else {
    upper.push(torsoFront(p, false, id), ladleArt, aL.art, aR.art);
    // Re-draw the gripping fist over the handle.
    upper.push(fist(held.end, held.dir, 5.2, SKIN, SKIN_SH));
  }
  const hc: Pt = [p.hip[0], sy - 15.6 + p.headDy];
  upper.push(group(back ? headBack(id) : headFront(p, id), `translate(${P(hc)}) rotate(${r1(p.tilt)})`));
  if (back) {
    // The dress's back neckline over the nape, so she has a neck from behind.
    const ny = p.hip[1] - 48.6 - p.breath * 0.7;
    const nd = `M${r1(p.hip[0] - 15)} ${r1(ny + 4)}Q${r1(p.hip[0])} ${r1(ny - 0.4)} ${r1(p.hip[0] + 15)} ${r1(ny + 4)}L${r1(p.hip[0] + 17)} ${r1(ny + 12)}L${r1(p.hip[0] - 17)} ${r1(ny + 12)}Z`;
    upper.push(path(nd, { fill: DRESS }) + path(`M${r1(p.hip[0] - 15)} ${r1(ny + 4)}Q${r1(p.hip[0])} ${r1(ny - 0.4)} ${r1(p.hip[0] + 15)} ${r1(ny + 4)}`, { stroke: INK, sw: 1.8 }));
    // The apron's crossed straps start at the neckline.
    upper.push(path(`M${r1(p.hip[0] - 11)} ${r1(ny + 2.4)}L${r1(p.hip[0] - 4)} ${r1(ny + 11.6)}M${r1(p.hip[0] + 11)} ${r1(ny + 2.4)}L${r1(p.hip[0] + 4)} ${r1(ny + 11.6)}`, { stroke: INK, sw: 5.4 }) + path(`M${r1(p.hip[0] - 11)} ${r1(ny + 2.4)}L${r1(p.hip[0] - 4)} ${r1(ny + 11.6)}M${r1(p.hip[0] + 11)} ${r1(ny + 2.4)}L${r1(p.hip[0] + 4)} ${r1(ny + 11.6)}`, { stroke: APRON, sw: 3 }));
  }
  s.push(rot(upper.join(''), p.shake * 0.4, p.hip));
  if (p.scared) s.push(shakeLines(p.hip[0], p.hip[1] - 40, 34));
  return group(s.join(''), p.shake ? `translate(${r1(p.shake)} 0)` : undefined);
}

function mirrored(p: DPose): DPose {
  const m = (q: Pt): Pt => [2 * CX - q[0], q[1]];
  const leg = (l: LegJ): LegJ => ({ ...l, hip: m(l.hip), knee: m(l.knee), ankle: m(l.ankle) });
  return {
    ...p,
    hip: m(p.hip),
    legs: [leg(p.legs[1]), leg(p.legs[0])],
    hands: [m(p.hands[1]), m(p.hands[0])],
    ladleHand: 1 - p.ladleHand,
    ladleAng: Math.PI - p.ladleAng,
    tilt: -p.tilt,
    hemSide: -(p.hemSide ?? -1),
  };
}

function drawSide(p: DPose, id: (n: string) => string): string {
  const s: string[] = [];
  const [fl, nl] = p.legs;
  const sy = p.hip[1] - TORSO - p.breath * 0.7 + 1;
  const aF = arm([p.hip[0] - 1, sy + 2], p.hands[0], -1, p.free === 'open' ? 'open' : p.free, true, -1, false, 0.8, 1.08);
  // (Scared, the raised arm's biceps is under her chin: no tattoo there.)
  const aN = arm([p.hip[0] + 1, sy + 2.4], p.hands[1], -1, 'ladle', false, -1, !p.scared, 1.2, 1.18);
  s.push(aF.art);
  s.push(legArt(fl, true, -1), clogSide(fl.ankle, fl.rot, true));
  s.push(legArt(nl, false, -1), clogSide(nl.ankle, nl.rot, false));
  s.push(torsoSide(p, id));
  s.push(aN.art, ladle(aN.end, p.ladleAng), fist(aN.end, aN.dir, 5.2, SKIN, SKIN_SH));
  const hc: Pt = [p.hip[0] + 3, sy - 15.4 + p.headDy];
  s.push(group(headSide(p, id), `translate(${P(hc)}) rotate(${r1(p.tilt)})`));
  if (p.scared) s.push(shakeLines(p.hip[0] + 2, p.hip[1] - 40, 30));
  return group(s.join(''), p.shake ? `translate(${r1(p.shake)} 0)` : undefined);
}

const EEK_SIDE_SHIFT: Pt = [6, 3];

function render(key: string, eek: boolean) {
  return (variant: ActorVariant, pose: string, f: number): string => {
    const id = idsFor(key, variant, pose, f);
    const view: View = variant;
    const p = eek ? eekPose(view, f, pose === 'talk') : pose === 'walk' ? walkPose(view, f) : pose === 'talk' ? talkPose(view, f) : idlePose(view, f);
    const art = view === 'side' ? drawSide(p, id) : drawFront(p, view === 'back', id);
    // Scared, side view: on her toes — shift her so the toe tips stand on the
    // frame bottom, centred like the front view's feet.
    const [ex, ey] = eek && view === 'side' ? EEK_SIDE_SHIFT : [0, 0];
    return eek ? group(art, `translate(${ex} ${H_EEK - H + ey})`) : art;
  };
}

export const DOLLOP_CAST: SvgActorAsset[] = [
  {
    key: 'dollop',
    width: W,
    height: H,
    poses: { idle: { frames: 8, frameRate: 4 }, walk: { frames: 8, frameRate: 10 }, talk: { frames: 4, frameRate: 6 } },
    draw: render('dollop', false),
  },
  {
    key: 'dollop-eek',
    width: W,
    height: H_EEK,
    poses: { idle: { frames: 2, frameRate: 9 }, walk: { frames: 2, frameRate: 9 }, talk: { frames: 2, frameRate: 7 } },
    draw: render('dollop-eek', true),
  },
];
