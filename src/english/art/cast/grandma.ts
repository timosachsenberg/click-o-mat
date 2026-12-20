import type { ActorVariant, SvgActorAsset } from '../../../engine/types';
import { INK, blob, circle, curve, ellipse, group, path, puff, type Pt } from '../../../game/art/toon';
import { OUT, P, clipped, dirOf, eye, far, fist, idsFor, ik, limb, r1, rot, shaded, toward, type LegJ } from './people';

/**
 * Grandma Plum, 78: tiny, round and fast. White bun with two knitting needles
 * stuck in it, big round red glasses — pushed up on the bun (`grandma`) or on
 * her nose (`grandma-glasses`: she can see, and her eyes are huge behind the
 * lenses) —, pink tracksuit with white stripes, purple knee and elbow pads,
 * in-line skates with painted flames. She always holds her knitting (two
 * needles and a red-and-yellow strip of the new school scarf).
 *
 * Poses: idle (needles clicking, 8 frames), walk = SKATING (a glide with
 * alternating pushes, leaning forward, 8 frames), talk (wagging a needle
 * like a finger, 4 frames).
 */

const W = 76;
const H = 130;
const CX = 38;
const GROUND = 128;
/** The skate boots are tall: the ankle sits high above the wheels. */
const ANKLE = GROUND - 14.4;
const THIGH = 13.4;
const SHIN = 13;
/** Hip to shoulder line: a short, round little body. */
const TORSO = 25;
const UPPER = 10.5;
const FORE = 10.5;

const SKIN = '#f8d2b4';
const SKIN_SH = '#dea486';
const CHEEK = '#f0697a';
const HAIR = '#f6f6f8';
const HAIR_SH = '#c6cad6';
const SUIT = '#f28bb8';
const SUIT_SH = '#cf6596';
const SUIT_DK = '#b04f80';
const STRIPE = '#fff4f9';
const PAD = '#8d52c4';
const PAD_SH = '#60308f';
const BOOT = '#2f2a4a';
const FLAME = '#ff8a1e';
const FLAME_HI = '#ffd23a';
const WHEEL = '#b4e65a';
const WHEEL_SH = '#7cae2e';
const CHASSIS = '#c9ced8';
const GLASSES = '#e2302a';
const NEEDLE = '#d4dae4';
const KNOB = '#e2302a';
const WOOL_R = '#e2302a';
const WOOL_Y = '#f8c824';

type View = 'front' | 'back' | 'side';
type GMouth = 'smile' | 'a' | 'o' | 'grin';

interface GPose {
  view: View;
  /** Hip centre. */
  hip: Pt;
  legs: [LegJ, LegJ];
  /** Side view: body lean forward (degrees). */
  lean: number;
  breath: number;
  /** Hand targets (side: [far, near]; front/back: [screen-left, screen-right]). */
  hands: [Pt, Pt];
  /** 'both': knitting with both hands; 'wag': one hand holds the knitting,
   *  the other wags a needle (talk); 'can': both hands on the watering can
   *  (chapter 3's `water` pose, `can` says where). */
  knit: 'both' | 'wag' | 'can';
  can?: CanPose;
  click: number;
  wag: number;
  mouth: GMouth;
  blink: boolean;
  tilt: number;
  headDy: number;
  /** Speed lines behind her (skating). */
  whoosh: number;
  /** Chapter 4 (`grandma-phones`): the pocket CD player on her tracksuit
   *  and its curly cable up to the headphones. */
  phones?: boolean;
}

// ---- skates ------------------------------------------------------------------

function flames(): string {
  return (
    path('M10.6 4.8C8 4 6.5 5 4.4 4.2C3 2.6 1.4 3.6 -0.6 2.4C-2.2 1 -3.6 2.6 -5.2 1.2C-3.4 -0.4 -1.6 1 -0.8 -0.6C0.4 -2.6 2.4 -0.4 3.6 -2C5 -3.6 6.6 -1 8 -1.6C9.6 0 10.6 2.2 10.6 4.8Z', { fill: FLAME, stroke: INK, sw: 0.9 }) +
    path('M9.6 4.2C7.6 3.6 6 4.2 4.4 3.2C3.6 2.4 2.2 2.6 1.2 1.8C2.6 1.2 3.4 0.8 4.6 0.2C5.8 -0.6 7 0.8 8 0.6C9.2 1.6 9.6 2.8 9.6 4.2Z', { fill: FLAME_HI })
  );
}

/** Side view skate at the ankle (facing right), rotated by `rotRad`. */
function skateSide(ankle: Pt, rotRad: number, isFar: boolean): string {
  const b = isFar ? far(BOOT) : BOOT;
  const s: string[] = [];
  // Wheels and chassis first, the boot over them.
  s.push(path('M-7.2 6.2H11.8Q13 6.2 13 7.6Q13 9.4 11.6 9.4H-7Q-8.4 9.4 -8.4 7.8Q-8.4 6.2 -7.2 6.2Z', { fill: isFar ? far(CHASSIS) : CHASSIS, stroke: INK, sw: 1.3 }));
  for (const x of [-5, -0.2, 4.6, 9.4]) {
    s.push(circle(x, 11.8, 2.7, { fill: isFar ? far(WHEEL) : WHEEL, stroke: INK, sw: 1.3 }));
    s.push(circle(x, 11.8, 1, { fill: INK }));
  }
  const boot: Pt[] = [
    [-6, -9],
    [3.6, -9.6],
    [4.6, -3.6],
    [8.6, -0.2],
    [11.8, 2.4],
    [12, 6.4],
    [-6.6, 6.4],
    [-7.4, 2],
    [-7, -4],
  ];
  s.push(path(blob(boot), { fill: b, stroke: INK, sw: OUT }));
  if (!isFar) s.push(flames());
  // Toe cap shine and the padded cuff with its buckle strap.
  s.push(path('M7.4 0.8Q9.6 1.4 10.6 3.4', { stroke: '#5a5480', sw: 1.2 }));
  s.push(path('M-6.8 -9.6Q-1.6 -11.4 4 -10.2L4.4 -6.8Q-1.4 -8 -7 -6.4Z', { fill: isFar ? far(PAD) : PAD, stroke: INK, sw: 1.3 }));
  s.push(path('M-6.2 -1.6L3.8 -3.4', { stroke: isFar ? far(SUIT_SH) : SUIT_SH, sw: 2 }));
  s.push(path('M-6.2 -1.6L3.8 -3.4', { stroke: INK, sw: 0.6, opacity: 0.6 }));
  return group(s, `translate(${P(ankle)}) rotate(${r1((rotRad * 180) / Math.PI)})`);
}

/** Front (or back) view skate: the boot head-on, one wheel under it. */
function skateFront(ankle: Pt, side: number, back: boolean): string {
  const s: string[] = [];
  // An in-line skate head-on: a second wheel peeking out behind the front
  // one, both held in the grey frame's two side plates.
  s.push(path('M-1.2 6H2.2V11.2Q2.2 13.2 0.5 13.2Q-1.2 13.2 -1.2 11.2Z', { fill: WHEEL_SH, stroke: INK, sw: 1.1 }));
  s.push(path('M-1.7 6H1.7V12.2Q1.7 14.6 0 14.6Q-1.7 14.6 -1.7 12.2Z', { fill: WHEEL, stroke: INK, sw: 1.2 }));
  s.push(path('M-1.7 10.6H1.7', { stroke: WHEEL_SH, sw: 1 }));
  for (const o of [-1, 1]) s.push(path(`M${o * 1.8} 6.6L${o * 3.8} 6.6L${o * 3.4} 11.8L${o * 1.8} 12.2Z`, { fill: CHASSIS, stroke: INK, sw: 1 }));
  s.push(path('M-4 5.4H4V8H-4Z', { fill: CHASSIS, stroke: INK, sw: 1.1 }));
  s.push(circle(0, 11.6, 0.7, { fill: CHASSIS, stroke: INK, sw: 0.6 }));
  const boot: Pt[] = back
    ? [[-5.6, -9.4], [5.6, -9.4], [6.6, -2], [6.4, 4], [5.2, 6.6], [-5.2, 6.6], [-6.4, 4], [-6.6, -2]]
    : [[-5.6, -9.4], [5.6, -9.4], [6.2, -3], [7.4, 2.6], [6.4, 6.6], [-6.4, 6.6], [-7.4, 2.6], [-6.2, -3]];
  s.push(path(blob(boot), { fill: BOOT, stroke: INK, sw: OUT }));
  // Flames licking up the outer side.
  const o = side;
  s.push(path(`M${o * 6.6} 5.6C${o * 3.4} 5 ${o * 4.4} 2 ${o * 2.6} 0.4C${o * 4.6} 1 ${o * 4.4} -2 ${o * 4.2} -4C${o * 6} -2.6 ${o * 6.6} 0 ${o * 7} 2.4Z`, { fill: FLAME, stroke: INK, sw: 0.8 }));
  s.push(path(`M${o * 6.2} 5C${o * 4.6} 4.4 ${o * 5} 2.6 ${o * 4.4} 1.6C${o * 5.6} 2 ${o * 6} 3.4 ${o * 6.2} 5Z`, { fill: FLAME_HI }));
  if (!back) s.push(path('M-3.4 1.6Q0 0.4 3.4 1.6', { stroke: '#5a5480', sw: 1.1 }));
  s.push(path('M-6.2 -9.8Q0 -11.4 6.2 -9.8L6.4 -6.4Q0 -7.8 -6.4 -6.4Z', { fill: PAD, stroke: INK, sw: 1.3 }));
  return group(s, `translate(${P(ankle)})`);
}

// ---- limbs ---------------------------------------------------------------------

function legFront(l: LegJ, side: number, back: boolean): string {
  const s = limb([l.hip, l.knee, l.ankle], [8.4, 7.4], [SUIT, SUIT], [SUIT_SH, SUIT_SH], 1);
  // The tracksuit's white side stripe.
  const o = side * 3;
  const stripe = path(`M${P([l.hip[0] + o, l.hip[1] + 2])}L${P([l.knee[0] + o, l.knee[1]])}L${P([l.ankle[0] + o * 0.9, l.ankle[1] - 4])}`, { stroke: STRIPE, sw: 1.3 });
  const pad = back
    ? path(`M${r1(l.knee[0] - 4.4)} ${r1(l.knee[1] - 1)}Q${r1(l.knee[0])} ${r1(l.knee[1] + 1.4)} ${r1(l.knee[0] + 4.4)} ${r1(l.knee[1] - 1)}`, { stroke: PAD, sw: 2.2 })
    : ellipse(l.knee[0], l.knee[1], 4.8, 4.4, { fill: PAD, stroke: INK, sw: 1.5 }) +
      path(`M${r1(l.knee[0] - 2.8)} ${r1(l.knee[1] - 1.4)}Q${r1(l.knee[0] - 1)} ${r1(l.knee[1] - 3.2)} ${r1(l.knee[0] + 1.4)} ${r1(l.knee[1] - 2.8)}`, { stroke: '#c49af0', sw: 1.1 }) +
      path(`M${r1(l.knee[0] + 1)} ${r1(l.knee[1] + 3.6)}Q${r1(l.knee[0] + 4)} ${r1(l.knee[1] + 2)} ${r1(l.knee[0] + 4.2)} ${r1(l.knee[1] - 1)}`, { stroke: PAD_SH, sw: 1.3 });
  return s + stripe + pad;
}

function legSide(l: LegJ, isFar: boolean): string {
  const c = isFar ? far(SUIT) : SUIT;
  const cs = isFar ? far(SUIT_SH) : SUIT_SH;
  let s = limb([l.hip, l.knee, l.ankle], [8.4, 7.4], [c, c], [cs, cs], -1);
  s += path(`M${P(l.hip)}L${P(l.knee)}L${P(toward(l.knee, dirOf(l.knee, l.ankle), SHIN - 4))}`, { stroke: isFar ? far(STRIPE) : STRIPE, sw: 1.2 });
  // Knee pad on the front of the knee.
  const fwd = dirOf(l.hip, l.knee) - Math.PI / 2;
  const kp = toward(l.knee, fwd, 2.4);
  s += ellipse(kp[0], kp[1], 3.6, 4.6, { fill: isFar ? far(PAD) : PAD, stroke: INK, sw: 1.4, extra: `transform="rotate(${r1((dirOf(l.hip, l.knee) * 180) / Math.PI - 90)} ${P(kp)})"` });
  return s;
}

/** A tracksuit arm with its elbow pad, cuff and hand. */
function arm(shoulder: Pt, hand: Pt, bend: number, isFar: boolean, shadeSide: number, holding = true): { art: string; upper: string; end: Pt; dir: number } {
  const { mid, end } = ik(shoulder, hand, UPPER, FORE, bend);
  const c = isFar ? far(SUIT) : SUIT;
  const cs = isFar ? far(SUIT_SH) : SUIT_SH;
  let s = limb([shoulder, mid, end], [7.4, 6.8], [c, c], [cs, cs], shadeSide);
  const cuff = toward(end, dirOf(end, mid), 2.4);
  s += path(`M${P(cuff)}L${P(toward(cuff, dirOf(end, mid), 0.1))}`, { stroke: INK, sw: 8.6 });
  s += path(`M${P(cuff)}L${P(toward(cuff, dirOf(end, mid), 0.1))}`, { stroke: isFar ? far(SUIT_DK) : SUIT_DK, sw: 6.2 });
  const pad = circle(mid[0], mid[1], 4.1, { fill: isFar ? far(PAD) : PAD, stroke: INK, sw: 1.4 }) + circle(mid[0] - 1, mid[1] - 1.2, 1.2, { fill: '#c49af0', opacity: isFar ? 0.4 : 0.9 });
  s += pad;
  const dir = dirOf(mid, end);
  if (holding) s += fist(toward(end, dir, 1), dir, 3.4, isFar ? far(SKIN) : SKIN, SKIN_SH);
  // The upper arm and elbow pad alone: seen from behind they lie over her back.
  const upper = limb([shoulder, mid], [7.4], [c], [cs], shadeSide) + pad;
  return { art: s, upper, end: toward(end, dir, 1), dir };
}

// ---- knitting ------------------------------------------------------------------

function needle(from: Pt, to: Pt, knob = 1.9, pointed = false): string {
  if (pointed) {
    // A slim needle with a sharp point at `to`.
    const a = Math.atan2(to[1] - from[1], to[0] - from[0]);
    const base = toward(to, a + Math.PI, 2.6);
    const n = a + Math.PI / 2;
    const tip = `M${P(toward(base, n, 1.05))}L${P(toward(to, a, 0.6))}L${P(toward(base, n, -1.05))}Z`;
    return (
      path(`M${P(from)}L${P(base)}`, { stroke: INK, sw: 3 }) +
      path(tip, { fill: INK, stroke: INK, sw: 1.2 }) +
      path(`M${P(from)}L${P(base)}`, { stroke: NEEDLE, sw: 1.2 }) +
      path(`M${P(toward(base, n, 0.45))}L${P(toward(to, a, -0.6))}L${P(toward(base, n, -0.45))}Z`, { fill: NEEDLE }) +
      circle(from[0], from[1], knob, { fill: KNOB, stroke: INK, sw: 1 })
    );
  }
  return (
    path(`M${P(from)}L${P(to)}`, { stroke: INK, sw: 3.4 }) +
    path(`M${P(from)}L${P(to)}`, { stroke: NEEDLE, sw: 1.5 }) +
    circle(from[0], from[1], knob, { fill: KNOB, stroke: INK, sw: 1 })
  );
}

/** The knitted strip, hanging from a top edge (a → b) down by `len`, with
 *  red and yellow diagonal stripes (like Kit's tie). */
function strip(a: Pt, b: Pt, len: number, sway: number, id: string): string {
  const bl: Pt = [a[0] + sway, a[1] + len];
  const br: Pt = [b[0] + sway, b[1] + len + 0.6];
  const d = `M${P(a)}L${P(b)}Q${r1(b[0] + 0.8)} ${r1((b[1] + br[1]) / 2)} ${P(br)}Q${r1((bl[0] + br[0]) / 2)} ${r1(br[1] + 1.6)} ${P(bl)}Q${r1(a[0] - 0.8)} ${r1((a[1] + bl[1]) / 2)} ${P(a)}Z`;
  const minX = Math.min(a[0], bl[0]) - 2;
  const maxX = Math.max(b[0], br[0]) + 2;
  let stripes = '';
  for (let y = Math.min(a[1], b[1]) - 14; y < Math.max(bl[1], br[1]) + 4; y += 6) {
    stripes += path(`M${r1(minX)} ${r1(y)}L${r1(maxX)} ${r1(y + (maxX - minX) * 0.55)}L${r1(maxX)} ${r1(y + 3 + (maxX - minX) * 0.55)}L${r1(minX)} ${r1(y + 3)}Z`, { fill: WOOL_Y });
  }
  // Knit texture: little V stitches down the strip.
  let stitches = '';
  for (let i = 1; i < len / 3.2; i++) {
    const t = i / (len / 3.2);
    const m = [a[0] + (b[0] - a[0]) / 2 + sway * t, a[1] + (b[1] - a[1]) / 2 + len * t] as Pt;
    stitches += path(`M${r1(m[0] - 2)} ${r1(m[1] - 1)}L${r1(m[0])} ${r1(m[1] + 0.6)}L${r1(m[0] + 2)} ${r1(m[1] - 1)}`, { stroke: '#8a1e1a', sw: 0.6, opacity: 0.45 });
  }
  return `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>` + path(d, { fill: WOOL_R }) + clipped(id, stripes + stitches) + path(d, { stroke: INK, sw: 1.6 });
}

// ---- head ----------------------------------------------------------------------

const FACE: Pt[] = [
  [0, -16],
  [10, -14],
  [15, -6],
  [15.6, 3],
  [12.4, 11],
  [6.4, 16],
  [0, 17.6],
  [-6.4, 16],
  [-12.4, 11],
  [-15.6, 3],
  [-15, -6],
  [-10, -14],
];

const PROFILE: Pt[] = [
  [-13, -3],
  [-11, -12],
  [-3, -16.5],
  [7, -14.6],
  [13, -7.5],
  [14.6, 1],
  [13.4, 9],
  [8.6, 15],
  [1, 17.6],
  [-6, 15.6],
  [-11, 9.6],
  [-13.6, 3],
];

/** Two long knitting needles crossed through the bun in a flat X (bx, by =
 *  bun centre): a red knob sticks out on one side, the point on the other. */
function bunNeedles(bx: number, by: number, side = false): string {
  if (side) return needle([bx - 17, by - 7], [bx + 15.6, by + 1.6], 1.5, true) + needle([bx + 14.6, by - 9.6], [bx - 16.4, by + 1.4], 1.5, true);
  return needle([bx - 18.4, by - 7.4], [bx + 17.6, by + 1.6], 1.5, true) + needle([bx + 18.4, by - 7.4], [bx - 17.6, by + 1.6], 1.5, true);
}

function bun(bx: number, by: number, r: number): string {
  return (
    path(puff(bx, by, r, r * 0.92, 7, 11, 0.07), { fill: HAIR, stroke: INK, sw: OUT }) +
    path(`M${r1(bx - r * 0.55)} ${r1(by + r * 0.1)}Q${r1(bx - r * 0.2)} ${r1(by - r * 0.7)} ${r1(bx + r * 0.45)} ${r1(by - r * 0.35)}Q${r1(bx + r * 0.6)} ${r1(by + r * 0.2)} ${r1(bx + r * 0.05)} ${r1(by + r * 0.25)}`, { stroke: HAIR_SH, sw: 1.3 }) +
    path(`M${r1(bx + r * 0.25)} ${r1(by + r * 0.55)}Q${r1(bx + r * 0.75)} ${r1(by + r * 0.35)} ${r1(bx + r * 0.8)} ${r1(by - r * 0.15)}`, { stroke: HAIR_SH, sw: 1.3 })
  );
}

/** Big round red glasses; `lens` tints the glass. */
function specs(xs: number[], y: number, r: number): string {
  let s = '';
  for (const x of xs) {
    s += circle(x, y, r, { fill: '#d8f0ff', opacity: 0.28 });
    s += circle(x, y, r, { stroke: INK, sw: 3.6 });
    s += circle(x, y, r, { stroke: GLASSES, sw: 1.9 });
    s += path(`M${r1(x - r * 0.62)} ${r1(y - r * 0.2)}Q${r1(x - r * 0.5)} ${r1(y - r * 0.62)} ${r1(x - r * 0.1)} ${r1(y - r * 0.7)}`, { stroke: '#ffffff', sw: 1.1, opacity: 0.9 });
  }
  if (xs.length === 2) {
    const g = xs[1] - xs[0] - 2 * r;
    s += path(`M${r1(xs[0] + r)} ${r1(y)}Q${r1(xs[0] + r + g / 2)} ${r1(y - 1.6)} ${r1(xs[1] - r)} ${r1(y)}`, { stroke: INK, sw: 3.2 });
    s += path(`M${r1(xs[0] + r)} ${r1(y)}Q${r1(xs[0] + r + g / 2)} ${r1(y - 1.6)} ${r1(xs[1] - r)} ${r1(y)}`, { stroke: GLASSES, sw: 1.6 });
  }
  return s;
}

function mouthFront(m: GMouth, y: number): string {
  if (m === 'a' || m === 'grin') {
    const open = m === 'a' ? 5.2 : 4;
    return (
      path(`M-6.8 ${y - 0.6}Q0 ${y + 1.2} 6.8 ${y - 0.6}Q5.6 ${y + open + 1} 0 ${y + open + 1.4}Q-5.6 ${y + open + 1} -6.8 ${y - 0.6}Z`, { fill: '#6a1a2a', stroke: INK, sw: 1.5 }) +
      path(`M-5.6 ${y}Q0 ${y + 1.6} 5.6 ${y}L5 ${y + 1.4}Q0 ${y + 2.8} -5 ${y + 1.4}Z`, { fill: '#ffffff' }) +
      ellipse(0, y + open - 0.2, 3, 1.4, { fill: '#e8607a' })
    );
  }
  if (m === 'o') return ellipse(0, y + 2, 3, 3.4, { fill: '#6a1a2a', stroke: INK, sw: 1.5 }) + ellipse(0, y + 3.6, 1.6, 0.9, { fill: '#e8607a' });
  // A big closed smile, the corners tucked into dimples.
  return (
    path(`M-7.4 ${y - 1.4}Q0 ${y + 5.4} 7.4 ${y - 1.4}`, { stroke: INK, sw: 1.8 }) +
    path(`M-8.4 ${y - 2.4}Q-7.4 ${y - 0.6} -6.6 ${y - 0.2}M8.4 ${y - 2.4}Q7.4 ${y - 0.6} 6.6 ${y - 0.2}`, { stroke: INK, sw: 1.2 }) +
    path(`M-4 ${y + 1.6}Q0 ${y + 3.6} 4 ${y + 1.6}`, { stroke: '#c8506a', sw: 1, opacity: 0.6 })
  );
}

interface HeadOpts {
  glasses: boolean;
  blink: boolean;
  mouth: GMouth;
  /** Chapter 4: big red headphones over her hair, the glasses pushed up
   *  into her bun. */
  phones?: boolean;
}

// ---- chapter 4: the headphones and the pocket CD player -----------------------

const PHONES = '#e2302a';
const PHONES_SH = '#a8201c';
const PHONES_HI = '#ff8f80';
const CUSHION = '#2f2a4a';
const PLAYER = '#c9ced8';
const PLAYER_SH = '#8e95a4';
const STICKER = '#f8c824';

/** The headband over her crown, from ear to ear (head units). */
function phoneBand(d: string): string {
  return path(d, { stroke: INK, sw: 4.8 }) + path(d, { stroke: PHONES, sw: 2.8 }) + path(d, { stroke: PHONES_HI, sw: 0.8, opacity: 0.7 });
}

/** One big padded ear cup over her ear (head units); `out` is the side it
 *  bulges to (-1 left, 1 right, 0 seen straight on, in profile). */
function earCup(x: number, y: number, out: number): string {
  return (
    ellipse(x - out * 1.2, y, 4.6, 6.8, { fill: CUSHION, stroke: INK, sw: 1.5 }) +
    ellipse(x + out * 0.8, y, 4.4, 6.4, { fill: PHONES_SH, stroke: INK, sw: 1.6 }) +
    ellipse(x + out * 0.4, y - 0.4, 3.4, 5.2, { fill: PHONES }) +
    path(`M${r1(x - 1.8)} ${r1(y - 3.6)}Q${r1(x - 0.6)} ${r1(y - 4.8)} ${r1(x + 1)} ${r1(y - 4.2)}`, { stroke: PHONES_HI, sw: 1.1 })
  );
}

/** Her glasses pushed up into her bun (bun centre bx, by). */
function specsInBun(bx: number, by: number, side: boolean): string {
  if (side) {
    const t = `transform="rotate(-34 ${r1(bx + 5.4)} ${r1(by - 4.6)})"`;
    return (
      path(`M${r1(bx + 3.4)} ${r1(by - 3.4)}L${r1(bx - 6)} ${r1(by + 1)}`, { stroke: INK, sw: 3.2 }) +
      path(`M${r1(bx + 3.4)} ${r1(by - 3.4)}L${r1(bx - 6)} ${r1(by + 1)}`, { stroke: GLASSES, sw: 1.6 }) +
      ellipse(bx + 5.4, by - 4.6, 2.8, 4.6, { fill: '#d8f0ff', opacity: 0.3, extra: t }) +
      ellipse(bx + 5.4, by - 4.6, 2.8, 4.6, { stroke: INK, sw: 3.2, extra: t }) +
      ellipse(bx + 5.4, by - 4.6, 2.8, 4.6, { stroke: GLASSES, sw: 1.7, extra: t })
    );
  }
  return specs([bx - 5.2, bx + 5.2], by - 1.4, 4.4);
}

/** A curly cable from `a` to `b`: a coil of little loops. */
function coil(a: Pt, b: Pt): string {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const n = Math.max(8, Math.round(len * 3));
  const w = (Math.PI * 2) / 2.6;
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * len;
    const fade = Math.min(1, t / 3, (len - t) / 3);
    const r = 1.3 * fade;
    pts.push([a[0] + ux * t - uy * r * Math.sin(w * t) + ux * r * 0.8 * Math.cos(w * t), a[1] + uy * t + ux * r * Math.sin(w * t) + uy * r * 0.8 * Math.cos(w * t)]);
  }
  const d = 'M' + pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L');
  return path(d, { stroke: INK, sw: 1.5 }) + path(d, { stroke: '#4a4560', sw: 0.6 });
}

/** The pocket CD player clipped to her tracksuit, seen from the front
 *  (`side`: edge on), with its "SINGING VIKINGS" sticker. */
function cdPlayer(c: Pt, side: boolean): string {
  const [x, y] = c;
  if (side) {
    return (
      path(`M${r1(x - 1.6)} ${r1(y - 5.4)}h3.4v10.8h-3.4Z`, { fill: PLAYER, stroke: INK, sw: 1.3 }) +
      path(`M${r1(x + 0.2)} ${r1(y - 4.6)}v9.2`, { stroke: PLAYER_SH, sw: 0.9 }) +
      path(`M${r1(x + 1.8)} ${r1(y - 1.6)}h1v3.2h-1Z`, { fill: STICKER, stroke: INK, sw: 0.7 })
    );
  }
  return (
    circle(x, y, 5.6, { fill: PLAYER_SH, stroke: INK, sw: 1.4 }) +
    circle(x - 0.3, y - 0.3, 4.6, { fill: PLAYER }) +
    circle(x, y, 1.3, { fill: PLAYER_SH, stroke: INK, sw: 0.8 }) +
    path(`M${r1(x - 3.4)} ${r1(y - 2.4)}Q${r1(x - 2.2)} ${r1(y - 4)} ${r1(x - 0.4)} ${r1(y - 4.2)}`, { stroke: '#ffffff', sw: 0.9, opacity: 0.9 }) +
    // The sticker: a little horned helmet and the band's name.
    path(`M${r1(x - 4.2)} ${r1(y + 1.6)}h8.4v3.4h-8.4Z`, { fill: STICKER, stroke: INK, sw: 0.7 }) +
    path(`M${r1(x - 3.4)} ${r1(y + 4.2)}a1.3 1.2 0 0 1 2.6 0Z`, { fill: '#8f98a4', stroke: INK, sw: 0.4 }) +
    path(`M${r1(x - 3.6)} ${r1(y + 3.6)}l-0.6 -1.2M${r1(x - 0.6)} ${r1(y + 3.6)}l0.6 -1.2`, { stroke: '#fff8e8', sw: 0.6 }) +
    `<text x="${r1(x + 1.9)}" y="${r1(y + 3.2)}" font-family="Arial, sans-serif" font-size="1.2" font-weight="bold" fill="${INK}" text-anchor="middle">SINGING</text>` +
    `<text x="${r1(x + 1.9)}" y="${r1(y + 4.6)}" font-family="Arial, sans-serif" font-size="1.2" font-weight="bold" fill="${PHONES_SH}" text-anchor="middle">VIKINGS</text>`
  );
}

function headFront(o: HeadOpts, id: (n: string) => string): string {
  const s: string[] = [];
  // Behind the head: the needles, the bun, the puffy hair.
  s.push(bunNeedles(0, -27));
  s.push(bun(0, -27, 10.6));
  if (o.phones) s.push(specsInBun(0, -27, false));
  s.push(path(puff(0, -4, 17.6, 16, 9, 21, 0.12), { fill: HAIR, stroke: INK, sw: OUT }));
  // Ears with pearl earrings.
  for (const x of [-15.2, 15.2]) {
    s.push(ellipse(x, 3, 2.8, 4, { fill: SKIN, stroke: INK, sw: 1.6 }));
    s.push(circle(x * 1.02, 8.2, 1.6, { fill: '#fbf6ff', stroke: INK, sw: 0.9 }));
  }
  s.push(shaded(blob(FACE), SKIN, SKIN_SH, id('face'), 3.2, 1));
  // Rosy cheeks.
  s.push(ellipse(-9.4, 6.8, 3.9, 2.7, { fill: CHEEK, opacity: 0.5 }));
  s.push(ellipse(9.4, 6.8, 3.9, 2.7, { fill: CHEEK, opacity: 0.5 }));
  if (o.glasses) {
    // On her nose: huge, magnified, delighted eyes.
    s.push(eye(-6, -0.6, 4.2, 4.6, o.blink, [0.2, 0.25], 0.5));
    s.push(eye(6, -0.6, 4.2, 4.6, o.blink, [0.2, 0.25], 0.5));
    s.push(path('M-10 -8.4Q-6 -10.6 -2.4 -8.8M2.4 -8.8Q6 -10.6 10 -8.4', { stroke: HAIR_SH, sw: 1.7 }));
    s.push(specs([-6, 6], -0.6, 6.2));
  } else {
    // Without them: a friendly squint (she can't see a thing).
    for (const x of [-5.8, 5.8]) {
      if (o.blink) s.push(path(`M${x - 3} -0.6Q${x} 1.6 ${x + 3} -0.6`, { stroke: INK, sw: 1.6 }));
      else {
        s.push(ellipse(x, -0.4, 2.6, 2.4, { fill: '#ffffff', stroke: INK, sw: 1.3 }));
        s.push(circle(x + 0.2, 0, 1.5, { fill: INK }));
        s.push(circle(x + 0.7, -0.5, 0.5, { fill: '#ffffff' }));
        // Heavy, squinting upper lid.
        s.push(path(`M${x - 3.2} -0.2Q${x} -4.2 ${x + 3.2} -0.2Q${x} -1.6 ${x - 3.2} -0.2Z`, { fill: SKIN_SH, stroke: INK, sw: 1.3 }));
      }
      const o2 = Math.sign(x);
      s.push(path(`M${x + o2 * 3.6} -1.4l${o2 * 1.8} -1M${x + o2 * 3.8} 0.4l${o2 * 2} 0.2`, { stroke: SKIN_SH, sw: 0.9 }));
    }
    s.push(path('M-9.6 -6.4Q-6 -8.6 -2.6 -6.6M2.6 -6.6Q6 -8.6 9.6 -6.4', { stroke: HAIR_SH, sw: 1.7 }));
  }
  // Button nose.
  s.push(ellipse(0, 4.6, 3.3, 3, { fill: '#f6b49c', stroke: INK, sw: 1.5 }));
  s.push(circle(-1, 3.6, 0.9, { fill: '#ffffff', opacity: 0.75 }));
  s.push(mouthFront(o.mouth, 11));
  // The hairline: soft white waves swept up into the bun.
  s.push(
    path(blob([[-15.6, -1], [-16.4, -9], [-11, -16.6], [0, -19.6], [11, -16.6], [16.4, -9], [15.6, -1], [13.4, -6.4], [9.8, -9.6], [5.4, -8.8], [2, -11.4], [-2.4, -9.4], [-6, -11], [-10.4, -9], [-13.4, -6.2]]), {
      fill: HAIR,
      stroke: INK,
      sw: OUT,
    })
  );
  s.push(path(curve([[-11.4, -12.4], [-5, -15.6], [2, -15.4]]), { stroke: HAIR_SH, sw: 1.2 }));
  s.push(path(curve([[4, -15.2], [9, -13.8], [12.6, -10.4]]), { stroke: HAIR_SH, sw: 1.2 }));
  if (o.phones) s.push(phoneBand('M-16.8 -1Q-19.4 -21.6 0 -22.4Q19.4 -21.6 16.8 -1'), earCup(-16.6, 3.4, -1), earCup(16.6, 3.4, 1));
  else if (!o.glasses) s.push(specs([-5.8, 5.8], -18.6, 5.2));
  return s.join('');
}

/** From behind: the round head, the hair combed up from the nape into the
 *  bun, ears and neck (the collar, drawn over it, hides the neck's end). */
function headBack(o: HeadOpts, id: (n: string) => string): string {
  const s: string[] = [];
  // The neck going down into the collar, then the back of the head.
  s.push(shaded(blob([[0, -16], [10, -14], [15, -6], [15.4, 2], [12.4, 8], [7, 10.4], [-7, 10.4], [-12.4, 8], [-15.4, 2], [-15, -6], [-10, -14]]), SKIN, SKIN_SH, id('skull'), 3.2, 1));
  s.push(path('M-6.2 2H6.2L6.8 20H-6.8Z', { fill: SKIN }));
  s.push(path('M-6.2 5L-6.8 20M6.2 5L6.8 20', { stroke: INK, sw: 1.6 }));
  s.push(path('M3 6Q4 12 3.6 19', { stroke: SKIN_SH, sw: 1.8 }));
  // Hair: round over the skull, narrower at the nape, where it is combed
  // up and leaves the neck bare in a little arch.
  const cap = blob([[-13.6, 7.8], [-16.4, 0], [-16, -8.6], [-11, -16.6], [0, -19.8], [11, -16.6], [16, -8.6], [16.4, 0], [13.6, 7.8], [9.4, 6.6], [5.4, 4.6], [2.4, 4.2], [0, 3], [-2.4, 4.2], [-5.4, 4.6], [-9.4, 6.6]]);
  s.push(shaded(cap, HAIR, HAIR_SH, id('hair'), 3, 1.4));
  // A shadow of hair on the nape, and the swept-up waves curling round
  // the head to the bun.
  s.push(path('M-6.4 6.4Q0 4.4 6.4 6.4', { stroke: SKIN_SH, sw: 1.3, opacity: 0.6 }));
  s.push(path(curve([[-11.6, 6], [-14, -3], [-10.4, -11], [-4.6, -16]]), { stroke: HAIR_SH, sw: 1.3 }));
  s.push(path(curve([[-4.4, 4.2], [-7.6, -3.6], [-5.4, -11], [-1.6, -16.4]]), { stroke: HAIR_SH, sw: 1.2 }));
  s.push(path(curve([[3.2, 4.2], [5.6, -4.4], [3, -12]]), { stroke: HAIR_SH, sw: 1.2 }));
  s.push(path(curve([[10.6, 6], [13.4, -2], [10.6, -10.6], [5, -16]]), { stroke: HAIR_SH, sw: 1.3 }));
  s.push(path(curve([[-9, -4], [-9.4, -9], [-6.4, -13]]), { stroke: '#ffffff', sw: 1.2 }));
  // Ears from behind, with the pearls dangling.
  for (const x of [-15.6, 15.6]) {
    s.push(ellipse(x, 3, 2.8, 4.2, { fill: SKIN, stroke: INK, sw: 1.6 }));
    s.push(path(`M${x - Math.sign(x) * 0.4} 0Q${x + Math.sign(x) * 1.2} 3 ${x - Math.sign(x) * 0.2} 6`, { stroke: SKIN_SH, sw: 1 }));
    s.push(circle(x * 1.02, 8.4, 1.5, { fill: '#fbf6ff', stroke: INK, sw: 0.9 }));
  }
  if (o.phones) s.push(phoneBand('M-16.8 -1Q-19.4 -21.4 0 -22.2Q19.4 -21.4 16.8 -1'), earCup(-16.8, 3.4, -1), earCup(16.8, 3.4, 1));
  s.push(bunNeedles(0, -26));
  s.push(bun(0, -26, 10.6));
  if (!o.glasses) {
    // The red temples of the glasses peek out round the bun.
    s.push(path('M-12.6 -18Q-10 -22 -6.4 -24.6M12.6 -18Q10 -22 6.4 -24.6', { stroke: INK, sw: 3.2 }));
    s.push(path('M-12.6 -18Q-10 -22 -6.4 -24.6M12.6 -18Q10 -22 6.4 -24.6', { stroke: GLASSES, sw: 1.6 }));
  } else {
    // On her nose: the temples hook round behind the ears.
    s.push(path('M-17.4 -0.4Q-16.4 -1.4 -15 -1.4M17.4 -0.4Q16.4 -1.4 15 -1.4', { stroke: INK, sw: 3 }));
    s.push(path('M-17.4 -0.4Q-16.4 -1.4 -15 -1.4M17.4 -0.4Q16.4 -1.4 15 -1.4', { stroke: GLASSES, sw: 1.5 }));
  }
  return s.join('');
}

function headSide(o: HeadOpts, id: (n: string) => string): string {
  const s: string[] = [];
  s.push(bunNeedles(-5, -25, true));
  s.push(bun(-5, -25, 10.2));
  if (o.phones) s.push(specsInBun(-5, -25, true));
  s.push(path(puff(-3, -3, 16, 16, 8, 31, 0.12), { fill: HAIR, stroke: INK, sw: OUT }));
  s.push(shaded(blob(PROFILE), SKIN, SKIN_SH, id('face'), -3, 1));
  s.push(ellipse(-3, 3, 2.8, 4, { fill: SKIN, stroke: INK, sw: 1.6 }));
  s.push(circle(-3.2, 8.2, 1.6, { fill: '#fbf6ff', stroke: INK, sw: 0.9 }));
  s.push(ellipse(6.6, 7, 3.6, 2.6, { fill: CHEEK, opacity: 0.5 }));
  if (o.glasses) {
    s.push(eye(9.2, -1, 3.4, 4.4, o.blink, [0.6, 0.2], 0.5));
    s.push(circle(9.6, -1, 5.6, { fill: '#d8f0ff', opacity: 0.25 }));
    s.push(circle(9.6, -1, 5.6, { stroke: INK, sw: 3.4 }));
    s.push(circle(9.6, -1, 5.6, { stroke: GLASSES, sw: 1.8 }));
    s.push(path('M4 -1.4L-2 -0.4', { stroke: INK, sw: 3 }));
    s.push(path('M4 -1.4L-2 -0.4', { stroke: GLASSES, sw: 1.5 }));
  } else if (o.blink) {
    s.push(path('M6.4 -0.6Q8.6 1.4 11 -0.6', { stroke: INK, sw: 1.5 }));
  } else {
    s.push(ellipse(8.8, -0.4, 2, 2.4, { fill: '#ffffff', stroke: INK, sw: 1.2 }));
    s.push(circle(9.6, 0, 1.3, { fill: INK }));
    s.push(path('M6.4 -0.2Q8.8 -4 11.2 -0.6Q8.8 -1.6 6.4 -0.2Z', { fill: SKIN_SH, stroke: INK, sw: 1.2 }));
    s.push(path('M5.2 -1.2l-1.8 -0.8M5.2 0.6l-2 0.2', { stroke: SKIN_SH, sw: 0.9 }));
  }
  s.push(path('M6 -7.4Q9 -9.4 12 -7.4', { stroke: HAIR_SH, sw: 1.6 }));
  s.push(ellipse(15, 3.6, 2.6, 2.6, { fill: '#f6b49c', stroke: INK, sw: 1.5 }));
  if (o.mouth === 'a' || o.mouth === 'grin') {
    s.push(path('M8.4 9.6Q11.6 10 13.6 9Q13 14 10.2 14.6Q8 14 8.4 9.6Z', { fill: '#6a1a2a', stroke: INK, sw: 1.4 }));
    s.push(path('M9 10Q11.4 10.4 13 9.6L12.6 11Q10.8 11.6 9.2 11.2Z', { fill: '#ffffff' }));
  } else if (o.mouth === 'o') s.push(ellipse(11.6, 11.6, 2, 2.6, { fill: '#6a1a2a', stroke: INK, sw: 1.4 }));
  else s.push(path('M7.6 10.6Q10.6 13.4 13.6 9.4', { stroke: INK, sw: 1.7 }) + path('M7 9.6L7.8 11', { stroke: INK, sw: 1.1 }));
  // Hair over the crown, waves back to the bun.
  s.push(path(blob([[-13.6, 7], [-15.6, -6], [-10, -16.4], [1, -19.4], [10, -16.4], [14, -10.4], [10.6, -9.6], [6, -11], [2, -9.6], [-2.4, -6], [-5.6, 0], [-8.6, 7.6]]), { fill: HAIR, stroke: INK, sw: OUT }));
  s.push(path(curve([[-8, -12], [-2, -15.6], [6, -14.6]]), { stroke: HAIR_SH, sw: 1.2 }));
  if (o.phones) s.push(phoneBand('M-3.4 -3Q-4.6 -19.6 0.4 -21.6'), earCup(-3, 3.4, 0));
  else if (!o.glasses) {
    // Pushed up: one red lens on top of the head, the temple back into the bun.
    s.push(path('M3 -18.6L-9.6 -23.6', { stroke: INK, sw: 3.2 }) + path('M3 -18.6L-9.6 -23.6', { stroke: GLASSES, sw: 1.6 }));
    s.push(ellipse(5.4, -18.4, 3, 5.4, { fill: '#d8f0ff', opacity: 0.3, extra: 'transform="rotate(-62 5.4 -18.4)"' }));
    s.push(ellipse(5.4, -18.4, 3, 5.4, { stroke: INK, sw: 3.4, extra: 'transform="rotate(-62 5.4 -18.4)"' }));
    s.push(ellipse(5.4, -18.4, 3, 5.4, { stroke: GLASSES, sw: 1.8, extra: 'transform="rotate(-62 5.4 -18.4)"' }));
  }
  return s.join('');
}

// ---- body ----------------------------------------------------------------------

/** Round as a dumpling: almost as wide as she is tall. */
const BODY_FRONT: Pt[] = [
  [-11.4, -26.4],
  [-5.4, -28.2],
  [5.4, -28.2],
  [11.4, -26.4],
  [17, -20.4],
  [20.6, -10.6],
  [19, -2.4],
  [14, 2.4],
  [0, 4],
  [-14, 2.4],
  [-19, -2.4],
  [-20.6, -10.6],
  [-17, -20.4],
];

const BODY_SIDE: Pt[] = [
  [-7.6, -27],
  [5, -28],
  [13.4, -22.6],
  [19.6, -11.6],
  [18, -2],
  [11, 3],
  [-10, 3.6],
  [-15.8, -2.6],
  [-15, -13.6],
  [-12.2, -22.6],
];

function torsoFront(hip: Pt, breath: number, back: boolean, id: (n: string) => string): string {
  const pts = BODY_FRONT.map(([x, y]) => [hip[0] + x * (1 + breath * 0.012), hip[1] + y - (y < -20 ? breath * 0.6 : 0)] as Pt);
  const d = blob(pts);
  const s: string[] = [];
  s.push(`<defs><clipPath id="${id('body')}"><path d="${d}"/></clipPath></defs>`);
  s.push(path(d, { fill: SUIT }));
  const inner: string[] = [];
  inner.push(ellipse(hip[0] + 17, hip[1] - 11, 9.4, 21, { fill: SUIT_SH }));
  // Ribbed hem.
  inner.push(path(`M${r1(hip[0] - 22)} ${r1(hip[1] - 1.6)}Q${r1(hip[0])} ${r1(hip[1] + 0.8)} ${r1(hip[0] + 22)} ${r1(hip[1] - 1.6)}L${r1(hip[0] + 22)} ${r1(hip[1] + 9)}L${r1(hip[0] - 22)} ${r1(hip[1] + 9)}Z`, { fill: SUIT_DK }));
  for (let x = -14; x <= 14; x += 3.5) inner.push(path(`M${r1(hip[0] + x)} ${r1(hip[1] + 0.2)}V${r1(hip[1] + 5)}`, { stroke: SUIT_SH, sw: 0.9 }));
  if (back) {
    // A flame on her back: Hilltop In-line Skating Club.
    inner.push(group(flames(), `translate(${r1(hip[0] - 2.6)} ${r1(hip[1] - 16.4)}) scale(1.05)`));
  } else {
    // The zip, following the round tummy.
    inner.push(path(`M${r1(hip[0] + 0.4)} ${r1(hip[1] - 27.4)}Q${r1(hip[0] + 1.8)} ${r1(hip[1] - 13)} ${r1(hip[0] + 0.6)} ${r1(hip[1] + 1)}`, { stroke: SUIT_DK, sw: 1.3 }));
    inner.push(path(`M${r1(hip[0] - 0.6)} ${r1(hip[1] - 23.6)}l1 4l-2 0Z`, { fill: '#e8e8f0', stroke: INK, sw: 0.7 }));
  }
  s.push(clipped(id('body'), inner.join('')));
  s.push(path(d, { stroke: INK, sw: OUT }));
  // Stand-up collar.
  const ny = hip[1] - 28.2 - breath * 0.6;
  s.push(path(`M${r1(hip[0] - 6.6)} ${r1(ny + 1.4)}Q${r1(hip[0])} ${r1(ny + 3.4)} ${r1(hip[0] + 6.6)} ${r1(ny + 1.4)}L${r1(hip[0] + 6)} ${r1(ny - 2)}Q${r1(hip[0])} ${r1(ny - 0.4)} ${r1(hip[0] - 6)} ${r1(ny - 2)}Z`, { fill: SUIT_DK, stroke: INK, sw: 1.4 }));
  return s.join('');
}

function torsoSide(hip: Pt, breath: number, id: (n: string) => string): string {
  const pts = BODY_SIDE.map(([x, y]) => [hip[0] + x * (1 + breath * 0.015), hip[1] + y - (y < -20 ? breath * 0.6 : 0)] as Pt);
  const d = blob(pts);
  const inner =
    ellipse(hip[0] - 14.6, hip[1] - 11, 7.6, 21, { fill: SUIT_SH }) +
    path(`M${r1(hip[0] - 22)} ${r1(hip[1] - 1.4)}Q${r1(hip[0])} ${r1(hip[1] + 0.8)} ${r1(hip[0] + 22)} ${r1(hip[1] - 2)}L${r1(hip[0] + 22)} ${r1(hip[1] + 9)}L${r1(hip[0] - 22)} ${r1(hip[1] + 9)}Z`, { fill: SUIT_DK }) +
    path(`M${r1(hip[0] + 13.6)} ${r1(hip[1] - 24.4)}Q${r1(hip[0] + 18)} ${r1(hip[1] - 11)} ${r1(hip[0] + 13.4)} ${r1(hip[1] + 1)}`, { stroke: SUIT_DK, sw: 1.2 });
  return (
    `<defs><clipPath id="${id('body')}"><path d="${d}"/></clipPath></defs>` +
    path(d, { fill: SUIT }) +
    clipped(id('body'), inner) +
    path(d, { stroke: INK, sw: OUT }) +
    path(`M${r1(hip[0] - 5)} ${r1(hip[1] - 28.8)}Q${r1(hip[0] + 1)} ${r1(hip[1] - 26.8)} ${r1(hip[0] + 5.6)} ${r1(hip[1] - 28.6)}L${r1(hip[0] + 5)} ${r1(hip[1] - 31.2)}Q${r1(hip[0])} ${r1(hip[1] - 29.6)} ${r1(hip[0] - 4.6)} ${r1(hip[1] - 31.8)}Z`, { fill: SUIT_DK, stroke: INK, sw: 1.3 })
  );
}

// ---- whole figure ----------------------------------------------------------------

function knitBoth(hl: Pt, hr: Pt, click: number, id: string): { back: string; front: string } {
  const c = click ? 1.6 : -1.2;
  const tipL: Pt = [hl[0] + 12.6, hl[1] - 10 + c];
  const tipR: Pt = [hr[0] - 12.6, hr[1] - 10 - c];
  const top: [Pt, Pt] = [
    [hl[0] + 2.4, hl[1] - 2.4],
    [hr[0] - 2.4, hr[1] - 2.4],
  ];
  const sparks = click
    ? path(`M${r1((tipL[0] + tipR[0]) / 2 - 3)} ${r1(Math.min(tipL[1], tipR[1]) - 3)}l-2 -2M${r1((tipL[0] + tipR[0]) / 2)} ${r1(Math.min(tipL[1], tipR[1]) - 4.4)}v-2.6M${r1((tipL[0] + tipR[0]) / 2 + 3)} ${r1(Math.min(tipL[1], tipR[1]) - 3)}l2 -2`, { stroke: '#ffffff', sw: 1.2 })
    : '';
  return {
    back: strip([top[0][0] - 1, top[0][1]], [top[1][0] + 1, top[1][1]], 19, click ? 0.6 : -0.6, id),
    front: needle([hl[0] - 3.4, hl[1] + 2.6], tipL) + needle([hr[0] + 3.4, hr[1] + 2.6], tipR) + sparks,
  };
}

function drawFront(p: GPose, back: boolean, id: (n: string) => string): string {
  const s: string[] = [];
  const [ll, rl] = p.legs;
  s.push(legFront(ll, -1, back), legFront(rl, 1, back));
  s.push(skateFront(ll.ankle, -1, back), skateFront(rl.ankle, 1, back));
  const sy = p.hip[1] - TORSO - p.breath * 0.6;
  const shL: Pt = [p.hip[0] - 12, sy];
  const shR: Pt = [p.hip[0] + 12, sy];
  // A wagging arm bends its elbow down and out (in the back view the pose is
  // mirrored: the left arm wags).
  const wag = p.knit === 'wag';
  // The hand on the can's handle reaches in across her chest: its elbow
  // hangs down too (her right arm; the left one from behind).
  const armL = arm(shL, p.hands[0], back && wag ? 1 : -1, false, 1);
  const armR = arm(shR, p.hands[1], !back && wag ? -1 : 1, false, 1);
  let knitBack = '';
  let knitFront = '';
  let wagFront = '';
  if (p.knit === 'both') {
    const k = knitBoth(armL.end, armR.end, p.click, id('strip'));
    knitBack = k.back;
    knitFront = k.front;
  } else if (p.knit === 'can' && p.can) {
    // The can up in front of her chest, spout to her left (mirrored from
    // behind, where her body hides all but the spout and the water).
    knitBack = wateringCan(p.can, back, id('can'));
    const r = waterRose(p, back);
    knitFront = canDrops(r.at, r.ang, p.click);
  } else {
    // One hand holds the strip on its needle, the other wags a needle.
    const h = armL.end;
    knitBack = strip([h[0] - 3.4, h[1] + 1], [h[0] + 7.4, h[1] - 0.6], 18, 0.4, id('strip'));
    knitFront = needle([h[0] - 4.4, h[1] + 2.4], [h[0] + 11, h[1] - 0.4]);
    const w = armR.end;
    const a = -Math.PI / 2 + p.wag * 0.32;
    // Wagged in front of her face: over the head, the fist again over it.
    wagFront = needle(toward(w, a + Math.PI, 3.6), toward(w, a, 14)) + fist(w, armR.dir, 3.4, SKIN, SKIN_SH);
  }
  const hc: Pt = [p.hip[0], sy - 15.6 + p.headDy];
  const head = group(HEAD_FRONT_SLOT, `translate(${P(hc)}) rotate(${r1(p.tilt)})`);
  if (back) {
    // Held out in front of her: behind her body from here.
    if (p.knit === 'can') s.push(knitBack, knitFront);
    // Mirrored pose: the wagging hand is the screen-left one now.
    if (p.knit === 'wag') {
      const w = armL.end;
      const a = -Math.PI / 2 - p.wag * 0.32;
      s.push(needle(toward(w, a + Math.PI, 3.6), toward(w, a, 14)));
    }
    s.push(armL.art, armR.art);
    // The head before the body, so the collar closes round the neck; the
    // upper arms and elbow pads over the back.
    s.push(head);
    s.push(torsoFront(p.hip, p.breath, true, id));
    s.push(armL.upper, armR.upper);
    return s.join('');
  }
  s.push(torsoFront(p.hip, p.breath, false, id));
  if (p.phones) {
    // Clipped to her tracksuit on her left, the cable up to her left cup.
    const pc: Pt = [p.hip[0] + 13.4, p.hip[1] - 7.4];
    s.push(coil([hc[0] + 15.4, hc[1] + 9.6], [pc[0] + 0.6, pc[1] - 5]), cdPlayer(pc, false));
  }
  s.push(knitBack, knitFront);
  // Hands back on top of the needles.
  s.push(armL.art, armR.art);
  s.push(head, wagFront);
  return s.join('');
}

/** Placeholder replaced per texture set (glasses or not) in `figure`. */
const HEAD_FRONT_SLOT = '<!--head-->';

function drawSide(p: GPose, id: (n: string) => string): string {
  const s: string[] = [];
  const [fl, nl] = p.legs;
  const hip = p.hip;
  const sy = hip[1] - TORSO - p.breath * 0.6;
  const shF: Pt = [hip[0] - 1.6, sy + 0.6];
  const shN: Pt = [hip[0] + 0.8, sy];
  const armF = arm(shF, p.hands[0], -1, true, -1);
  const armN = arm(shN, p.hands[1], -1, false, -1);
  // Upper body (rotated by the lean about the hip).
  const upperBack = armF.art;
  let knit = '';
  if (p.knit === 'both') {
    const h = armN.end;
    const c = p.click ? 1.4 : -1;
    knit =
      strip([h[0] - 3.8, h[1] + 0.6], [h[0] + 3, h[1] - 0.2], 18, -1.6, id('strip')) +
      needle([armF.end[0] - 3, armF.end[1] + 2.6], [armF.end[0] + 6, armF.end[1] - 12 + c]) +
      needle([h[0] + 3, h[1] + 2.6], [h[0] - 6.4, h[1] - 12 - c]);
  } else if (p.knit === 'can' && p.can) {
    // Both hands on the handle: the far one behind the near one (drawn with
    // its arm, over everything).
    knit = wateringCan(p.can, false, id('can')) + fist(armF.end, armF.dir, 3.4, far(SKIN), SKIN_SH);
  } else {
    const h = armF.end;
    knit = strip([h[0] - 3.4, h[1] + 0.6], [h[0] + 3.4, h[1]], 17, -1, id('strip')) + needle([h[0] - 3.6, h[1] + 2.6], [h[0] + 9, h[1] - 3]);
    const w = armN.end;
    const a = -Math.PI / 2 + 0.25 + p.wag * 0.3;
    knit += needle(toward(w, a + Math.PI, 3.6), toward(w, a, 14));
  }
  const hc: Pt = [hip[0] + 1.4, sy - 15.6 + p.headDy];
  // Chapter 4: the CD player on her front, the cable up to the cup.
  const pc: Pt = [hip[0] + 14.6, hip[1] - 8.6];
  const player = p.phones ? coil([hc[0] - 2.6, hc[1] + 9.6], [pc[0], pc[1] - 5]) + cdPlayer(pc, true) : '';
  const upper =
    upperBack +
    torsoSide(hip, p.breath, id) +
    player +
    knit +
    // The far hand again, in front of the strip it holds.
    (p.knit === 'both' ? fist(armF.end, armF.dir, 3.4, far(SKIN), SKIN_SH) : '') +
    armN.art +
    group(HEAD_SIDE_SLOT, `translate(${P(hc)}) rotate(${r1(p.tilt)})`);
  s.push(legSide(fl, true), skateSide(fl.ankle, fl.rot, true));
  s.push(legSide(nl, false), skateSide(nl.ankle, nl.rot, false));
  s.push(rot(upper, p.lean, hip));
  if (p.can) {
    // The water flies on from the rose turned with her body about the hip.
    const r = waterRose(p, false);
    s.push(canDrops(r.at, r.ang, p.click));
  }
  if (p.whoosh) {
    const y0 = hip[1] - 20;
    for (let i = 0; i < 3; i++) {
      const y = y0 + i * 9;
      const x = hip[0] - 22 - (i % 2) * 3 - p.whoosh;
      s.push(path(`M${r1(x)} ${r1(y)}h-9`, { stroke: '#ffffff', sw: 1.6, opacity: 0.8 }));
    }
  }
  return s.join('');
}

const HEAD_SIDE_SLOT = '<!--headside-->';

// ---- poses ---------------------------------------------------------------------

function standLegs(view: View, hipX = CX): { legs: [LegJ, LegJ]; hip: Pt } {
  if (view === 'side') {
    const hip: Pt = [hipX, ANKLE - (THIGH + SHIN - 3.4)];
    const legs = [-1.4, 1.4].map((dx) => {
      const ankle: Pt = [hipX + dx - 1.2, ANKLE];
      const { mid } = ik([hipX + dx * 0.6, hip[1]], ankle, THIGH, SHIN, 1);
      return { hip: [hipX + dx * 0.6, hip[1]] as Pt, knee: mid, ankle, rot: 0, lift: 0 };
    }) as [LegJ, LegJ];
    return { legs, hip };
  }
  // Soft skater's knees, a little apart.
  const hip: Pt = [hipX, ANKLE - (THIGH + SHIN - 3)];
  const legs = [-1, 1].map((side) => {
    const h: Pt = [hipX + side * 6.4, hip[1]];
    const ankle: Pt = [hipX + side * 7.2, ANKLE];
    return { hip: h, knee: [(h[0] + ankle[0]) / 2 + side * 1.6, (h[1] + ankle[1]) / 2] as Pt, ankle, rot: 0, lift: 0 };
  }) as [LegJ, LegJ];
  return { legs, hip };
}

function base(view: View): GPose {
  const { legs, hip } = standLegs(view);
  const sy = hip[1] - TORSO;
  return {
    view,
    hip,
    legs,
    lean: 0,
    breath: 0,
    hands: view === 'side' ? [[hip[0] + 13.6, sy + 10], [hip[0] + 14.6, sy + 9]] : [[hip[0] - 7.6, sy + 15.6], [hip[0] + 7.6, sy + 14.6]],
    knit: 'both',
    click: 0,
    wag: 0,
    mouth: 'smile',
    blink: false,
    tilt: 0,
    headDy: 0,
    whoosh: 0,
  };
}

function idlePose(view: View, f: number): GPose {
  const p = base(view);
  const breath = [0, 0, 1, 1, 1, 1, 0, 0][f];
  p.breath = breath;
  p.click = f % 2;
  p.blink = f === 6;
  p.headDy = -breath * 0.5;
  p.tilt = view === 'side' ? 0 : [0, 0, 1, 1, 0, 0, -1, -1][f];
  // The hands follow the needles' rhythm.
  const dy = p.click ? -0.8 : 0.4;
  p.hands = [
    [p.hands[0][0] + (p.click ? 0.6 : 0), p.hands[0][1] + dy - breath * 0.4],
    [p.hands[1][0] - (p.click ? 0.6 : 0), p.hands[1][1] - dy - breath * 0.4],
  ];
  return p;
}

function talkPose(view: View, f: number): GPose {
  const p = base(view);
  const sy = p.hip[1] - TORSO;
  p.knit = 'wag';
  p.wag = [-1, 1, -0.6, 0.8][f];
  p.mouth = (['a', 'smile', 'o', 'grin'] as GMouth[])[f];
  p.tilt = [3, -1, 2, 0][f];
  p.headDy = -(f % 2) * 0.8;
  if (view === 'side') p.hands = [[p.hip[0] + 14, sy + 12], [p.hip[0] + 18.6 + p.wag * 0.6, sy + 0.6]];
  else p.hands = [[p.hip[0] - 5, sy + 15.4], [p.hip[0] + 21.4 + p.wag * 1.4, sy - 5.4]];
  return p;
}

/** One skate leg over the 8-frame stride: [dx from under the hip, lift]. */
const STRIDE: Array<[number, number]> = [
  [2, 0],
  [-5, 0],
  [-12, 0],
  [-17, 2.6],
  [-11, 5.2],
  [-3, 3.4],
  [4, 0.4],
  [3.6, 0],
];
const STRIDE_FRONT: Array<[number, number]> = [
  [0.4, 0],
  [-3.4, 0],
  [-7.6, 0],
  [-9.4, 2],
  [-6, 3.6],
  [-2, 2],
  [0.6, 0.2],
  [0.6, 0],
];

/** Skating: glide on one skate while the other pushes back (side) or out
 *  (front), then swap — leaning in, knitting all the way. */
function skatePose(view: View, f: number): GPose {
  const p = base(view);
  const sy0 = p.hip[1] - TORSO;
  const a = f % 8;
  const b = (f + 4) % 8;
  if (view === 'side') {
    const hipX = CX + 3;
    const L = THIGH + SHIN;
    const targets = [STRIDE[b], STRIDE[a]].map(([dx, lift]) => [hipX + dx, ANKLE - lift] as Pt);
    // The hips sink so both skates can reach the ground.
    let hipY = ANKLE - L * 0.88;
    for (const t of targets) hipY = Math.max(hipY, t[1] - Math.sqrt(Math.max(0, (L * 0.97) ** 2 - (t[0] - hipX) ** 2)));
    p.hip = [hipX, hipY];
    p.legs = targets.map((t, i) => {
      const h: Pt = [hipX + (i ? 0.8 : -0.8), hipY];
      const { mid, end } = ik(h, t, THIGH, SHIN, 1);
      const lift = ANKLE - end[1];
      return { hip: h, knee: mid, ankle: end, rot: lift > 1 ? -0.22 - lift * 0.03 : 0, lift };
    }) as [LegJ, LegJ];
    p.lean = 15 + Math.sin((f / 8) * Math.PI * 4) * 1.5;
    const sy = hipY - TORSO;
    p.hands = [[hipX + 13.6, sy + 10.6], [hipX + 14.6, sy + 9.6]];
    p.click = f % 2;
    p.whoosh = (f % 4) * 1.2;
  } else {
    const sway = Math.sin((f / 8) * Math.PI * 2) * 2.6;
    const hipX = CX + sway;
    const hipY = ANKLE - (THIGH + SHIN - 2.8) + Math.abs(Math.sin((f / 8) * Math.PI * 2)) * 0.8;
    p.hip = [hipX, hipY];
    p.legs = [-1, 1].map((side) => {
      const [dx, lift] = STRIDE_FRONT[side < 0 ? a : b];
      const h: Pt = [hipX + side * 6.4, hipY];
      const ankle: Pt = [CX + side * (7 - dx), ANKLE - lift];
      return { hip: h, knee: [(h[0] + ankle[0]) / 2 + side * 1.8, (h[1] + ankle[1]) / 2 - 0.4] as Pt, ankle, rot: 0, lift };
    }) as [LegJ, LegJ];
    const sy = hipY - TORSO;
    p.hands = [[hipX - 7.6, sy + 16.4], [hipX + 7.6, sy + 15.6]];
    p.tilt = -sway * 1.2;
    p.click = f % 2;
  }
  void sy0;
  p.mouth = 'smile';
  return p;
}

/** The back view mirrors the front pose about the frame centre, so the
 *  needle she wags is in the same hand when she turns round. */
function mirrored(p: GPose): GPose {
  const mx = (q: Pt): Pt => [2 * CX - q[0], q[1]];
  const ml = (l: LegJ): LegJ => ({ ...l, hip: mx(l.hip), knee: mx(l.knee), ankle: mx(l.ankle) });
  const m: GPose = { ...p, hip: mx(p.hip), legs: [ml(p.legs[1]), ml(p.legs[0])], hands: [mx(p.hands[1]), mx(p.hands[0])], tilt: -p.tilt };
  if (p.can) m.can = { ...p.can, c: mx(p.can.c) };
  return m;
}

// ---- chapter 3: the watering can ---------------------------------------------------

const CAN = '#ff4f9e';
const CAN_SH = '#c92f76';
const CAN_HI = '#ffb0d4';
const WATER = '#8fd8ff';
const WATER_HI = '#e8f8ff';
/** The can is drawn in its own units, upright with the spout to +x and the
 *  body's centre at 0 0, and scaled to her size. */
const CAN_SCALE = 0.9;
/** Can points: the top of its handle, the back of the body and the face of
 *  the rose the water comes out of. */
const CAN_GRIP: Pt = [-0.8, -13.4];
const CAN_BACK: Pt = [-8.8, 0.6];
const CAN_ROSE: Pt = [16.4, -8.6];

interface CanPose {
  /** The body's centre. */
  c: Pt;
  /** How far it is tipped forward (degrees). */
  ang: number;
}

/** A can point in frame coordinates (`flip`: the can seen mirrored). */
function canAt(cp: CanPose, q: Pt, flip: boolean): Pt {
  const a = (cp.ang * Math.PI) / 180;
  const x = q[0] * CAN_SCALE;
  const y = q[1] * CAN_SCALE;
  const rx = x * Math.cos(a) - y * Math.sin(a);
  return [cp.c[0] + (flip ? -rx : rx), cp.c[1] + x * Math.sin(a) + y * Math.cos(a)];
}

/** Grandma's pink watering can with white dots and a long spout. */
function wateringCan(cp: CanPose, flip: boolean, id: string): string {
  const s: string[] = [];
  // The arched handle over the top: its ends tuck under the body's rim.
  const arch = 'M-6.6 -5.4C-6.8 -16.6 5.4 -16.6 5.2 -5.8';
  s.push(path(arch, { stroke: INK, sw: 5 }), path(arch, { stroke: CAN, sw: 2.6 }), path('M-4.6 -10.6Q-2.6 -13.6 1 -13.4', { stroke: CAN_HI, sw: 0.9 }));
  // The long spout from low on the front up to the rose.
  s.push(path('M5.4 -0.6L12.6 -8.6L14.8 -6L6.8 4.4Z', { fill: CAN, stroke: INK, sw: 1.5 }));
  s.push(path('M7 1.4L13.4 -5.6', { stroke: CAN_SH, sw: 1.1 }));
  s.push(path('M6.4 -0.2L12.4 -7', { stroke: CAN_HI, sw: 0.8 }));
  // The rose: a flared sprinkler head with its holes.
  s.push(group(path('M-0.6 -2L3 -4.4Q4.6 0 3 4.4L-0.6 2Z', { fill: CAN_SH, stroke: INK, sw: 1.3 }) + ellipse(3.2, 0, 1.2, 4.2, { fill: CAN, stroke: INK, sw: 1.1 }) + circle(3.4, -2, 0.45, { fill: INK }) + circle(3.5, 0, 0.45, { fill: INK }) + circle(3.4, 2, 0.45, { fill: INK }), 'translate(13.8 -7.4) rotate(-42)'));
  // The round body, shaded at the front and bottom, with its white dots.
  const body = blob([[-7.4, -6.6], [0, -7.4], [7, -6.6], [8.2, 0], [7.8, 6.4], [0, 7.2], [-8, 6.4], [-8.4, 0]]);
  s.push(`<defs><clipPath id="${id}"><path d="${body}"/></clipPath></defs>`);
  s.push(path(body, { fill: CAN }));
  let inner = ellipse(7.4, 3.4, 6.4, 9.6, { fill: CAN_SH }) + path('M-10 4.6Q0 7.6 10 4.6V10H-10Z', { fill: CAN_SH });
  for (const [x, y] of [[-4.8, -3.2], [0.6, -4.4], [4.8, -1.8], [-2, 0.8], [2.6, 2.8], [-5.6, 3.6], [6, 4.6], [-0.8, 5.4]] as Pt[]) inner += circle(x, y, 1.25, { fill: '#ffffff' });
  s.push(clipped(id, inner));
  s.push(path(body, { stroke: INK, sw: OUT }));
  s.push(path('M-5.6 -3.8Q-6.4 0 -5 3.4', { stroke: '#ffffff', sw: 1.2, opacity: 0.75 }));
  // The filler hole on top.
  s.push(ellipse(-2, -7, 3.4, 1.4, { fill: CAN_SH, stroke: INK, sw: 1.2 }));
  return group(s, `translate(${P(cp.c)})${flip ? ' scale(-1 1)' : ''} rotate(${r1(cp.ang)}) scale(${CAN_SCALE})`);
}

/** The rose's face turned by the can's tip: the water leaves it at this
 *  angle (radians, screen y down; the can upright puts it 42 deg up). */
function roseAngle(cp: CanPose, flip: boolean): number {
  const a = ((cp.ang - 42) * Math.PI) / 180;
  return flip ? Math.PI - a : a;
}

/** The water out of the rose: a fan of spray and three drops flying out
 *  forward and up along the arc a throw makes, within the frame. */
function canDrops(rose: Pt, ang: number, f: number): string {
  const s: string[] = [];
  const dir = Math.cos(ang) < 0 ? -1 : 1;
  for (const da of [-0.3, 0, 0.3]) {
    const a = ang + da;
    s.push(path(`M${P(toward(rose, a, 1.4))}L${P(toward(rose, a, 7 - Math.abs(da) * 5))}`, { stroke: WATER, sw: 1.7 }));
  }
  // The arc: up at the launch angle, bending down. Room left to the frame
  // edge limits how far out the drops go.
  const slope = Math.tan(ang) * dir;
  const room = (dir > 0 ? W - 2.4 - rose[0] : rose[0] - 2.4) - 2.2;
  const k = -slope / (2 * room);
  const at = (d: number): Pt => [rose[0] + dir * d, rose[1] + slope * d + k * d * d];
  const drop = 'M-4 0C-2.2 -0.9 -1 -2.2 0.4 -2.2A2.2 2.2 0 0 1 0.4 2.2C-1 2.2 -2.2 0.9 -4 0Z';
  for (const u of f ? [0.68, 1] : [0.52, 0.86]) {
    const d = u * room;
    // Each drop's tail points back along its flight.
    const va = Math.atan2(slope + 2 * k * d, dir);
    s.push(group(path(drop, { fill: WATER, stroke: INK, sw: 0.9 }) + circle(0.9, -0.7, 0.6, { fill: WATER_HI }), `translate(${P(at(d))}) rotate(${r1((va * 180) / Math.PI)})`));
  }
  // A speck between them.
  s.push(circle(...at((f ? 0.4 : 0.26) * room + 2), 0.9, { fill: WATER, stroke: INK, sw: 0.6 }));
  return s.join('');
}

/** Chapter 3 (the roof): both arms forward, the can held up high and
 *  swung, the water flying out forward and up — and she is DELIGHTED.
 *  2 frames: the spout up, then tipped a little more. */
function waterPose(view: View, f: number): GPose {
  const p = base(view);
  const sy = p.hip[1] - TORSO;
  p.knit = 'can';
  p.click = f;
  p.breath = f;
  p.headDy = -f * 0.6;
  p.mouth = f ? 'a' : 'grin';
  const ang = f ? 10 : 2;
  if (view === 'side') {
    // Up in front of her chest, both hands on the handle; she leans back.
    p.lean = -6;
    const cp: CanPose = { c: [p.hip[0] + 9.4, sy + 7 + f * 0.6], ang };
    const g = canAt(cp, CAN_GRIP, false);
    p.can = cp;
    p.hands = [[g[0] - 2.6, g[1] + 1.2], g];
    p.tilt = -4;
  } else {
    // In front of her chest: one hand on the handle, the other on the back.
    const cp: CanPose = { c: [p.hip[0] + 5, sy + 15 + f * 0.6], ang };
    p.can = cp;
    p.hands = [canAt(cp, CAN_BACK, false), canAt(cp, CAN_GRIP, false)];
    p.tilt = 3 + f * 2;
  }
  return p;
}

/** The rose of the pose's can in frame coordinates, and the water's
 *  launch angle — in the side view turned with her lean about the hip. */
function waterRose(p: GPose, flip: boolean): { at: Pt; ang: number } {
  const cp = p.can as CanPose;
  const r = canAt(cp, CAN_ROSE, flip);
  if (p.view !== 'side') return { at: r, ang: roseAngle(cp, flip) };
  const a = (p.lean * Math.PI) / 180;
  const d: Pt = [r[0] - p.hip[0], r[1] - p.hip[1]];
  return { at: [p.hip[0] + d[0] * Math.cos(a) - d[1] * Math.sin(a), p.hip[1] + d[0] * Math.sin(a) + d[1] * Math.cos(a)], ang: roseAngle(cp, flip) + a };
}

// ---- texture sets ----------------------------------------------------------------

function figure(glasses: boolean, key: string, phones = false) {
  return (variant: ActorVariant, pose: string, f: number): string => {
    const id = idsFor(key, variant, pose, f);
    const view: View = variant;
    const p = pose === 'walk' ? skatePose(view, f) : pose === 'talk' ? talkPose(view, f) : pose === 'water' ? waterPose(view, f) : idlePose(view, f);
    if (phones) p.phones = true;
    const ho: HeadOpts = { glasses, blink: p.blink, mouth: p.mouth, phones };
    if (view === 'side') return drawSide(p, id).replace(HEAD_SIDE_SLOT, headSide(ho, id));
    if (view === 'back') return drawFront(mirrored(p), true, id).replace(HEAD_FRONT_SLOT, headBack(ho, id));
    return drawFront(p, false, id).replace(HEAD_FRONT_SLOT, headFront(ho, id));
  };
}

const POSES = {
  idle: { frames: 8, frameRate: 6 },
  walk: { frames: 8, frameRate: 10 },
  talk: { frames: 4, frameRate: 7 },
};

export const GRANDMA_CAST: SvgActorAsset[] = [
  { key: 'grandma', width: W, height: H, poses: POSES, draw: figure(false, 'grandma') },
  { key: 'grandma-glasses', width: W, height: H, poses: POSES, draw: figure(true, 'grandma-glasses') },
];

/** Chapter 3's `water` pose on both of her sets (2 frames: the can held up
 *  with the spout up, then tipped a little more; the water flies out of the
 *  rose forward and up, `GRANDMA_WATER_ROSE` says where). Room-only: a room that needs it
 *  loads this in its `assets.svgActors` — the frames she has from boot are
 *  kept, only the new pose is drawn. */
export const GRANDMA_WATER_CAST: SvgActorAsset[] = GRANDMA_CAST.map((a) => ({ ...a, poses: { ...POSES, water: { frames: 2, frameRate: 4 } } }));

/** Chapter 4's Grandma in the kitchen: big red over-ear headphones over her
 *  white hair (she hears nothing else), the curly cable down to the pocket
 *  CD player on her tracksuit ("SINGING VIKINGS" sticker), her glasses
 *  pushed up into her bun. Her poses plus `water`. Room-only: the kitchen. */
export const GRANDMA_PHONES_CAST: SvgActorAsset[] = [{ key: 'grandma-phones', width: W, height: H, poses: { ...POSES, water: { frames: 2, frameRate: 4 } }, draw: figure(false, 'grandma-phones', true) }];

/** `water`, frame px: where the water leaves the can's rose — per variant
 *  (`side` facing right, `front` to screen right, `back` to screen left) and
 *  frame — and the angle it flies off at (radians, screen y down: about
 *  40 deg up). The roof's `waterarc` takes the shower on from there: room
 *  x = her x + (fx − 38) × s (mirrored, − , when she faces left), room
 *  y = her y − (130 − fy) × s, with s her scale (baseScale 0.85 times the
 *  roof's scaling at her feet). */
export const GRANDMA_WATER_ROSE: Record<View, { at: Pt; ang: number }[]> = {
  front: [0, 1].map((f) => roseOut(waterPose('front', f), false)),
  side: [0, 1].map((f) => roseOut(waterPose('side', f), false)),
  back: [0, 1].map((f) => roseOut(mirrored(waterPose('back', f)), true)),
};

function roseOut(p: GPose, flip: boolean): { at: Pt; ang: number } {
  const r = waterRose(p, flip);
  return { at: [r1(r.at[0]), r1(r.at[1])], ang: Math.round(r.ang * 100) / 100 };
}
