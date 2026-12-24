import type { ActorVariant, SvgActorAsset } from '../../../engine/types';
import { INK, blob, circle, curve, ellipse, group, path, rng, type Pt } from '../../../game/art/toon';
import { OUT, P, clipped, dirOf, far, idsFor, ik, limb, mitt, openHand, r1, seg, shaded, toward, walkFront, walkSide, type LegJ } from './people';

/**
 * The guard at the foot of Big Ben (chapter 5): barrel chest, stick legs, a
 * bearskin half as tall as himself, a tiny moustache and the most serious
 * face in London. Without the hat he is about as tall as Mrs Twigg.
 *
 * Poses: idle (he does not move; only his eyes do, and once he blinks), walk
 * (a stiff march), talk (only the moustache and the mouth move), `attention`
 * (heels together, the hat jumps and lands over his eyes; one second a round),
 * `attentiontalk` (stiff as a post, a white glove at the hat: "Yes, Miss!" —
 * the talking variant for `ctx.animate(actor, 'attention', { talk })`) and
 * `silver` (the silver man's art: a living statue in mid-salute, all silver, a
 * glint running over him).
 *
 * The top `GUARD_HAT_TOP` px of the frame are air, for the jump.
 */

const W = 104;
const H = 226;
const CX = 52;
const SOLE = 222;
const ANKLE = SOLE - 5;
const THIGH = 28;
const SHIN = 28;
const TORSO = 42;
const UPPER = 21;
const FORE = 20;
/** The hat's top in the frame when he stands still: the air above it is for the jump. */
export const GUARD_HAT_TOP = 30;

type View = 'front' | 'back' | 'side';
type GMouth = 'firm' | 'small' | 'open' | 'o';

interface Colors {
  skin: string;
  skinSh: string;
  coat: string;
  coatSh: string;
  coatHi: string;
  dark: string;
  darkSh: string;
  darkHi: string;
  fur: string;
  furSh: string;
  furHi: string;
  gold: string;
  goldSh: string;
  white: string;
  whiteSh: string;
  stripe: string;
  stache: string;
  nose: string;
  eye: string;
}

const RED: Colors = {
  skin: '#f2c4a4',
  skinSh: '#d0946f',
  coat: '#e2352e',
  coatSh: '#a81f28',
  coatHi: '#ff7a62',
  dark: '#2e3350',
  darkSh: '#1c1f36',
  darkHi: '#5a628a',
  fur: '#3a3444',
  furSh: '#241f2c',
  furHi: '#6e6680',
  gold: '#f4c843',
  goldSh: '#b98a22',
  white: '#fbf8ee',
  whiteSh: '#c9c4ba',
  stripe: '#e2352e',
  stache: '#8a4a24',
  nose: '#ee9a80',
  eye: '#ffffff',
};

/** The market's silver man's three tones. */
const SILVER: Colors = {
  skin: '#d3d8e0',
  skinSh: '#979fae',
  coat: '#c9ced6',
  coatSh: '#8e96a4',
  coatHi: '#f4f6fa',
  dark: '#a9b0bd',
  darkSh: '#767e8d',
  darkHi: '#e4e8ee',
  fur: '#b7bdc8',
  furSh: '#838b9a',
  furHi: '#f4f6fa',
  gold: '#eef1f5',
  goldSh: '#9aa2b0',
  white: '#e9ecf1',
  whiteSh: '#a4abb8',
  stripe: '#eef1f5',
  stache: '#8e96a4',
  nose: '#dfe3ea',
  eye: '#f4f6fa',
};

interface GPose {
  hip: Pt;
  legs: [LegJ, LegJ];
  /** Side: [far, near]; front/back: [screen-left, screen-right]. */
  hands: [Pt, Pt];
  /** Hand kinds, the same order: down in a mitten, or flat at the hat. */
  salute: boolean;
  mouth: GMouth;
  /** The moustache's twitch, -1..1. */
  stache: number;
  blink: boolean;
  look: Pt;
  /** The hat: lifted, turned (degrees) and squashed in height. */
  hatDy: number;
  hatRot: number;
  hatSq: number;
  /** The chest pushed out, 0..1. */
  chest: number;
  /** The toes: turned out (degrees). */
  toes: number;
  glint?: number;
}

// ---- the bearskin ---------------------------------------------------------------------

/** The outline of a tall furry hat from its brim centre (0, 0) up `h` px and
 *  `w` px to each side, with small tufts all round. */
function furOutline(w: number, h: number, seed: number, lean = 0): string {
  const r = rng(seed);
  const pts: Pt[] = [];
  const n = 34;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI - (i / n) * Math.PI;
    // A superellipse: straight sides, a round top.
    const c = Math.cos(a);
    const s = Math.sin(a);
    const x = Math.sign(c) * Math.abs(c) ** 0.62 * w * (0.9 + 0.1 * s);
    const y = -(Math.abs(s) ** 0.74) * h;
    const k = i % 2 ? 0.8 + r() * 2 : -0.6 - r() * 0.5;
    pts.push([x + c * k + lean * (-y / h) ** 2, y - s * k]);
  }
  return `M${pts.map(P).join('L')}Q0 ${r1(5)} ${P(pts[0])}Z`;
}

function furHat(C: Colors, id: string, view: View, seed: number): string {
  const side = view === 'side';
  const w = side ? 18.6 : 17.8;
  const h = 58;
  const d = furOutline(w, h, seed, side ? -3 : 0);
  const r = rng(seed + 9);
  let strands = '';
  let hi = '';
  for (let i = 0; i < 34; i++) {
    const x = (r() * 2 - 1) * (w - 3);
    const y = -6 - r() * (h - 12);
    const l = 3.4 + r() * 3;
    const m = `M${r1(x)} ${r1(y)}q${r1(x * 0.06)} ${r1(l * 0.5)} ${r1(x * 0.04 - 0.8)} ${r1(l)}`;
    if (x < 0 && i % 2) hi += m;
    else strands += m;
  }
  return (
    `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>` +
    path(d, { fill: C.fur }) +
    clipped(
      id,
      ellipse(side ? -w : w, -h * 0.4, 9, h * 0.8, { fill: C.furSh }) +
        path(strands, { stroke: C.furSh, sw: 1.3 }) +
        path(hi, { stroke: C.furHi, sw: 1, opacity: 0.7 }) +
        path(side ? `M${r1(w * 0.55)} ${-h * 0.45}Q${r1(w * 0.5)} ${-h * 0.8} ${r1(w * 0.05)} ${-h * 0.9}` : `M${r1(-w * 0.62)} ${-h * 0.42}Q${r1(-w * 0.62)} ${-h * 0.78} ${r1(-w * 0.2)} ${-h * 0.9}`, { stroke: C.furHi, sw: 3, opacity: 0.75 })
    ) +
    path(d, { stroke: INK, sw: OUT })
  );
}

/** The hat put on: lifted, turned and squashed about its brim at (x, y). */
function hatOn(art: string, p: GPose, x: number, y: number): string {
  return group(art, `translate(${r1(x)} ${r1(y + p.hatDy)}) rotate(${r1(p.hatRot)}) scale(${r1((2 - p.hatSq) * 100) / 100} ${r1(p.hatSq * 100) / 100})`);
}

/** Little motion lines between the head and a hat in mid-air. */
function airLines(p: GPose): string {
  if (p.hatDy > -14) return '';
  const y = -15;
  return path(`M-8 ${y}v${r1(p.hatDy * 0.3)}M0 ${y - 1.4}v${r1(p.hatDy * 0.3)}M8 ${y}v${r1(p.hatDy * 0.3)}`, { stroke: INK, sw: 1.4 });
}

// ---- head -----------------------------------------------------------------------------

/** A long, square-jawed face (centre (0, 0); the chin at 17). */
const FACE: Pt[] = [
  [0, -14],
  [9, -12],
  [12, -4],
  [12, 5],
  [10.6, 12.6],
  [6, 17],
  [0, 17.8],
  [-6, 17],
  [-10.6, 12.6],
  [-12, 5],
  [-12, -4],
  [-9, -12],
];

/** Two tiny brushes of moustache under the nose. */
function stacheFront(C: Colors, t: number): string {
  const y = 6.6 - t * 1.2;
  const half = (m: number) => `M0 ${r1(y - 0.4)}Q${r1(m * 3)} ${r1(y - 2 - t * 0.6)} ${r1(m * (6 + Math.abs(t) * 0.5))} ${r1(y - 1.4 - t * 2.2)}Q${r1(m * 4)} ${r1(y + 2)} 0 ${r1(y + 1.8)}Z`;
  return path(half(-1), { fill: C.stache, stroke: INK, sw: 1.1 }) + path(half(1), { fill: C.stache, stroke: INK, sw: 1.1 });
}

function mouthArt(m: GMouth, x = 0, k = 1): string {
  const y = 10.8;
  if (m === 'firm') return path(`M${r1(x - 3.4 * k)} ${y + 0.6}Q${x} ${y - 0.4} ${r1(x + 3.4 * k)} ${y + 0.6}`, { stroke: INK, sw: 1.5 });
  if (m === 'small') return ellipse(x, y + 0.4, 2.8 * k, 1.1, { fill: '#6a2430', stroke: INK, sw: 1.1 });
  if (m === 'o') return ellipse(x, y + 1, 1.8 * k, 2.2, { fill: '#6a2430', stroke: INK, sw: 1.1 });
  return path(`M${r1(x - 3.6 * k)} ${y - 0.8}H${r1(x + 3.6 * k)}Q${r1(x + 3 * k)} ${y + 3.4} ${x} ${y + 3.4}Q${r1(x - 3 * k)} ${y + 3.4} ${r1(x - 3.6 * k)} ${y - 0.8}Z`, { fill: '#6a2430', stroke: INK, sw: 1.2 }) + path(`M${r1(x - 2.6 * k)} ${y - 0.2}H${r1(x + 2.6 * k)}`, { stroke: '#ffffff', sw: 1.2 });
}

function headFront(p: GPose, C: Colors, id: (n: string) => string, silver: boolean): string {
  const s: string[] = [];
  for (const m of [-1, 1]) {
    s.push(ellipse(m * 12.4, 0.6, 3, 4.4, { fill: C.skin, stroke: INK, sw: 1.5 }));
    s.push(path(`M${m * 12.6} -1.2q${m * 1.2} 1.8 0 3.4`, { stroke: C.skinSh, sw: 1.1 }));
  }
  s.push(shaded(blob(FACE), C.skin, C.skinSh, id('face'), 3, 1.2));
  // The hat's shadow on his forehead, and his cheekbones.
  s.push(clipped(id('face'), path('M-14 -14H14V-6.4Q0 -3 -14 -6.4Z', { fill: C.skinSh, opacity: 0.7 })));
  if (!silver) for (const m of [-1, 1]) s.push(ellipse(m * 8, 4.8, 2.6, 1.7, { fill: '#f0826e', opacity: 0.55 }));
  // The eyes: small, close together, half under heavy lids.
  for (const x of [-4.8, 4.8]) {
    if (p.blink) s.push(path(`M${x - 2.8} -0.4Q${x} 1.4 ${x + 2.8} -0.4`, { stroke: INK, sw: 1.6 }));
    else {
      s.push(ellipse(x, -0.6, 3, 2.8, { fill: C.eye, stroke: INK, sw: 1.3 }));
      s.push(circle(x + p.look[0] * 1.5, -0.3 + p.look[1] * 0.9, 1.45, { fill: INK }));
      s.push(path(`M${x - 3.4} -1.4A3.4 3.2 0 0 1 ${x + 3.4} -1.4Z`, { fill: C.skin, stroke: INK, sw: 1.2 }));
    }
  }
  // Two thick, level brows.
  s.push(path('M-8.8 -5.2L-1.8 -3.8M8.8 -5.2L1.8 -3.8', { stroke: INK, sw: 3 }) + path('M-8.6 -5.2L-2 -3.9M8.6 -5.2L2 -3.9', { stroke: C.stache, sw: 1.3 }));
  s.push(mouthArt(p.mouth));
  s.push(stacheFront(C, p.stache));
  // A big straight nose.
  s.push(path('M-1.9 -1.4Q-2.6 2.6 -3.2 4Q-2.6 6.4 0 6.4Q2.6 6.4 3.2 4Q2.6 2.6 1.9 -1.4', { fill: C.nose, stroke: INK, sw: 1.3 }));
  s.push(path('M-0.8 0.4V3', { stroke: '#ffffff', sw: 1.1, opacity: 0.6 }));
  // The chin's cleft.
  s.push(path('M0 14.6v1.6', { stroke: C.skinSh, sw: 1.3 }));
  // The hat's gold chain under his lower lip.
  const chain = 'M-12.4 -5Q-12 13.4 0 13.8Q12 13.4 12.4 -5';
  s.push(path(chain, { stroke: INK, sw: 3 }) + path(chain, { stroke: C.gold, sw: 1.7, extra: 'stroke-dasharray="1.6 1"' }));
  s.push(airLines(p), hatOn(furHat(C, id('fur'), 'front', 5), p, 0, -6.6));
  return s.join('');
}

function headBack(p: GPose, C: Colors, id: (n: string) => string): string {
  const s: string[] = [];
  for (const m of [-1, 1]) s.push(ellipse(m * 12.4, 0.6, 3, 4.4, { fill: C.skin, stroke: INK, sw: 1.5 }));
  s.push(shaded(blob(FACE.map(([x, y]) => [x * 0.96, y * 0.86] as Pt)), C.skin, C.skinSh, id('face'), 3, 1.2));
  // Short hair under the hat, and none at all on top.
  s.push(clipped(id('face'), path('M-14 -6.6Q0 -1 14 -6.6V4Q0 9 -14 4Z', { fill: C.stache, stroke: INK, sw: 0.9 })));
  s.push(path('M-11.6 4.6Q0 8 11.6 4.6', { stroke: INK, sw: 1.1 }));
  s.push(airLines(p), hatOn(furHat(C, id('fur'), 'back', 17), p, 0, -2.6));
  return s.join('');
}

const PROFILE: Pt[] = [
  [-10.6, -4],
  [-8.4, -12.6],
  [0, -14],
  [8.4, -12],
  [11, -5],
  [11.2, 3],
  [11, 9],
  [12.6, 13.4],
  [9, 17.4],
  [2, 17],
  [-6, 12.6],
  [-10.4, 5],
];

function headSide(p: GPose, C: Colors, id: (n: string) => string, silver: boolean): string {
  const s: string[] = [];
  s.push(shaded(blob(PROFILE), C.skin, C.skinSh, id('face'), -3, 1.2));
  s.push(clipped(id('face'), path('M-14 -15H14V-6Q0 -3 -14 -6Z', { fill: C.skinSh, opacity: 0.7 }) + path('M-14 -8H-4.6V1.6L-6 7H-14Z', { fill: C.stache })));
  s.push(ellipse(-3.6, 1.2, 2.8, 4.2, { fill: C.skin, stroke: INK, sw: 1.4 }) + path('M-4.4 -0.6q1.8 1.6 0.2 3.6', { stroke: C.skinSh, sw: 1.1 }));
  if (!silver) s.push(ellipse(5.4, 5, 2.6, 1.7, { fill: '#f0826e', opacity: 0.55 }));
  if (p.blink) s.push(path('M4.4 -0.4Q6.6 1.4 9 -0.4', { stroke: INK, sw: 1.6 }));
  else {
    s.push(ellipse(6.8, -0.6, 2.5, 2.8, { fill: C.eye, stroke: INK, sw: 1.3 }));
    s.push(circle(7.4 + p.look[0] * 0.9, -0.3 + p.look[1] * 0.9, 1.4, { fill: INK }));
    s.push(path('M3.9 -1.4A3 3.2 0 0 1 9.7 -1.4Z', { fill: C.skin, stroke: INK, sw: 1.2 }));
  }
  s.push(path('M3 -5L10.4 -3.8', { stroke: INK, sw: 3 }) + path('M3.2 -5L10.2 -3.8', { stroke: C.stache, sw: 1.3 }));
  // Nose, moustache, mouth.
  s.push(group(mouthArt(p.mouth, 8.6, 0.62)));
  s.push(path(blob([[9.8, -1.8], [13, 1.6], [16.4, 4.4], [14.6, 6.6], [10, 5.8]]), { fill: C.nose, stroke: INK, sw: 1.3 }));
  const t = p.stache;
  s.push(path(`M13.6 ${r1(6 - t)}Q9 ${r1(4.6 - t * 1.6)} 5 ${r1(5.8 - t * 2.4)}Q7.6 ${r1(8.8 - t)} 13 ${r1(8.6 - t)}Z`, { fill: C.stache, stroke: INK, sw: 1.1 }));
  const chain = 'M-1.6 -6Q-1 9.4 11.6 12.8';
  s.push(path(chain, { stroke: INK, sw: 3 }) + path(chain, { stroke: C.gold, sw: 1.7, extra: 'stroke-dasharray="1.6 1"' }));
  s.push(airLines(p), hatOn(furHat(C, id('fur'), 'side', 29), p, 0, -5.2));
  return s.join('');
}

// ---- body -----------------------------------------------------------------------------

/** The red tunic from the front or behind: a chest like a barrel, a white belt
 *  and a short skirt flaring over the hips. */
function tunicFront(p: GPose, C: Colors, back: boolean, id: (n: string) => string): string {
  const [hx, hy] = p.hip;
  const c = p.chest;
  const at = (l: Pt[]): Pt[] => l.map(([x, y]) => [hx + x, hy + y] as Pt);
  const s: string[] = [];
  const skirt = blob(at([[-9.6, -10], [0, -9], [9.6, -10], [14, 0], [16.4, 9.6], [8, 11.4], [0, 11.8], [-8, 11.4], [-16.4, 9.6], [-14, 0]]));
  s.push(shaded(skirt, C.coat, C.coatSh, id('skirt'), 4, 0.6));
  if (back) {
    // Two pleats with buttons down the tails.
    s.push(path(`M${hx} ${r1(hy - 8)}V${r1(hy + 11.4)}`, { stroke: INK, sw: 1.3 }));
    for (const m of [-1, 1]) s.push(path(`M${r1(hx + m * 5)} ${r1(hy - 6)}L${r1(hx + m * 7)} ${r1(hy + 10.4)}`, { stroke: C.white, sw: 1.2 }), circle(hx + m * 5, hy - 4.6, 1.5, { fill: C.gold, stroke: INK, sw: 0.8 }));
  } else s.push(path(`M${hx} ${r1(hy - 8)}Q${r1(hx + 1)} ${r1(hy + 2)} ${r1(hx - 1)} ${r1(hy + 11.4)}`, { stroke: C.white, sw: 2 }), path(`M${r1(hx + 1.4)} ${r1(hy - 8)}Q${r1(hx + 2.4)} ${r1(hy + 2)} ${r1(hx + 0.4)} ${r1(hy + 11.4)}`, { stroke: INK, sw: 1.1 }));
  const ch = blob(at([[-6, -44 - c], [6, -44 - c], [15, -41 - c], [17.6 + c, -31 - c], [15.4 + c, -20], [10.4, -9], [0, -7.6], [-10.4, -9], [-15.4 - c, -20], [-17.6 - c, -31 - c], [-15, -41 - c]]));
  s.push(shaded(ch, C.coat, C.coatSh, id('chest'), 4.6, 1));
  s.push(clipped(id('chest'), path(`M${r1(hx - 13)} ${r1(hy - 34)}Q${r1(hx - 15.6)} ${r1(hy - 26)} ${r1(hx - 11.6)} ${r1(hy - 17)}`, { stroke: C.coatHi, sw: 2.2, opacity: 0.85 })));
  if (back) s.push(path(`M${hx} ${r1(hy - 40)}V${r1(hy - 10)}M${r1(hx - 7)} ${r1(hy - 40)}Q${r1(hx - 6)} ${r1(hy - 22)} ${r1(hx - 3)} ${r1(hy - 10)}M${r1(hx + 7)} ${r1(hy - 40)}Q${r1(hx + 6)} ${r1(hy - 22)} ${r1(hx + 3)} ${r1(hy - 10)}`, { stroke: C.coatSh, sw: 1.2 }));
  else {
    // The white edge, and eight gold buttons in pairs.
    s.push(path(`M${hx} ${r1(hy - 42)}Q${r1(hx + 2 + c)} ${r1(hy - 26)} ${hx} ${r1(hy - 9)}`, { stroke: INK, sw: 1.2 }), path(`M${r1(hx - 1.6)} ${r1(hy - 42)}Q${r1(hx + 0.4 + c)} ${r1(hy - 26)} ${r1(hx - 1.6)} ${r1(hy - 9)}`, { stroke: C.white, sw: 1.4 }));
    for (const y of [-36, -32.4, -24.6, -21, -14]) s.push(circle(hx + 4.2, hy + y, 1.7, { fill: C.gold, stroke: INK, sw: 0.9 }));
    // Medals: he has got three. For standing still.
    for (const [i, col] of [C === SILVER ? C.white : '#4a8ad8', C.gold, C === SILVER ? C.white : '#5ab84a'].entries()) {
      const mx = hx - 12 + i * 3.4;
      s.push(path(`M${r1(mx - 1.3)} ${r1(hy - 31)}h2.6v3.4h-2.6z`, { fill: col, stroke: INK, sw: 0.7 }), circle(mx, hy - 26, 1.5, { fill: C.gold, stroke: INK, sw: 0.7 }));
    }
  }
  // The white belt with its big gold buckle.
  const belt = `M${r1(hx - 10.6)} ${r1(hy - 12.4)}Q${hx} ${r1(hy - 9.8)} ${r1(hx + 10.6)} ${r1(hy - 12.4)}L${r1(hx + 10.8)} ${r1(hy - 7.6)}Q${hx} ${r1(hy - 5)} ${r1(hx - 10.8)} ${r1(hy - 7.6)}Z`;
  s.push(path(belt, { fill: C.white, stroke: INK, sw: 1.4 }), path(`M${r1(hx - 9.4)} ${r1(hy - 7.8)}Q${hx} ${r1(hy - 5.6)} ${r1(hx + 9.4)} ${r1(hy - 7.8)}`, { stroke: C.whiteSh, sw: 1.1 }));
  if (!back) s.push(path(`M${r1(hx - 3.6)} ${r1(hy - 11.8)}h7.2v6h-7.2z`, { fill: C.gold, stroke: INK, sw: 1.2 }), circle(hx, hy - 8.8, 1.3, { fill: C.goldSh }));
  // The stiff dark collar with a gold edge.
  const cy = hy - 43 - c;
  s.push(path(`M${r1(hx - 7.6)} ${r1(cy + 1.6)}Q${hx} ${r1(cy + 4.4)} ${r1(hx + 7.6)} ${r1(cy + 1.6)}L${r1(hx + 7)} ${r1(cy - 5.4)}H${r1(hx - 7)}Z`, { fill: C.dark, stroke: INK, sw: 1.4 }), path(`M${r1(hx - 6.6)} ${r1(cy + 0.6)}Q${hx} ${r1(cy + 3)} ${r1(hx + 6.6)} ${r1(cy + 0.6)}`, { stroke: C.gold, sw: 1.1 }));
  return s.join('');
}

function tunicSide(p: GPose, C: Colors, id: (n: string) => string): string {
  const [hx, hy] = p.hip;
  const c = p.chest;
  const at = (l: Pt[]): Pt[] => l.map(([x, y]) => [hx + x, hy + y] as Pt);
  const s: string[] = [];
  s.push(shaded(blob(at([[-7, -11], [7, -11], [9.4, 0], [12.4, 9.4], [0, 11.6], [-13.4, 9.4], [-10.4, 0]])), C.coat, C.coatSh, id('skirt'), -4, 0.6));
  s.push(path(`M${r1(hx - 7)} ${r1(hy - 6)}Q${r1(hx - 7)} ${r1(hy + 3)} ${r1(hx - 9.4)} ${r1(hy + 10)}`, { stroke: C.white, sw: 1.2 }));
  const ch = blob(at([[-6.4, -43 - c], [3, -45 - c], [11 + c, -41 - c], [15.6 + c * 2, -31 - c], [13.6 + c, -20], [8.2, -10], [0, -8], [-7.4, -10], [-9.4, -22], [-10.4, -34]]));
  s.push(shaded(ch, C.coat, C.coatSh, id('chest'), -4.2, 1));
  // Buttons on the curve of his chest.
  for (const [x, y] of [[12.6, -37], [14.2, -30], [13, -22], [9.6, -14.6]] as Pt[]) s.push(circle(hx + x + c, hy + y - c * 0.5, 1.6, { fill: C.gold, stroke: INK, sw: 0.9 }));
  s.push(path(`M${r1(hx - 8)} ${r1(hy - 12.4)}Q${hx} ${r1(hy - 10.4)} ${r1(hx + 9.2)} ${r1(hy - 12.6)}L${r1(hx + 8.8)} ${r1(hy - 7.6)}Q${hx} ${r1(hy - 5.4)} ${r1(hx - 8)} ${r1(hy - 7.6)}Z`, { fill: C.white, stroke: INK, sw: 1.4 }));
  s.push(path(`M${r1(hx + 6)} ${r1(hy - 12.8)}h3.8v6.2h-3.8z`, { fill: C.gold, stroke: INK, sw: 1.1 }));
  const cy = hy - 43 - c;
  s.push(path(`M${r1(hx - 5)} ${r1(cy + 1.6)}Q${r1(hx + 1)} ${r1(cy + 3.6)} ${r1(hx + 7.4)} ${r1(cy + 0.4)}L${r1(hx + 7)} ${r1(cy - 6)}L${r1(hx - 5.4)} ${r1(cy - 5)}Z`, { fill: C.dark, stroke: INK, sw: 1.4 }), path(`M${r1(hx - 4.4)} ${r1(cy + 0.6)}Q${r1(hx + 1)} ${r1(cy + 2.4)} ${r1(hx + 6.6)} ${r1(cy - 0.4)}`, { stroke: C.gold, sw: 1.1 }));
  return s.join('');
}

function leg(l: LegJ, C: Colors, isFar: boolean, stripe: 'none' | -1 | 1 | 0): string {
  const c = isFar ? far(C.dark) : C.dark;
  const cs = isFar ? far(C.darkSh) : C.darkSh;
  let s = limb([l.hip, l.knee, l.ankle], [8.6, 7.6], [c, c], [cs, cs], 1);
  // The red stripe down the seam.
  if (stripe !== 'none') s += path(curve([[l.hip[0] + stripe * 2.6, l.hip[1] + 6], [l.knee[0] + stripe * 2.4, l.knee[1]], [l.ankle[0] + stripe * 2.2, l.ankle[1] - 3]]), { stroke: C.stripe, sw: 1.8 });
  return s;
}

function bootSide(ankle: Pt, rotRad: number, C: Colors, isFar: boolean): string {
  return group(
    path('M-4.6 -6H3.4L4 -2Q11.6 -1.4 12 5H-5Z', { fill: isFar ? far(C.furSh) : C.furSh, stroke: INK, sw: 1.5 }) + path('M5 0Q8.6 0.4 9.4 2.4', { stroke: C.furHi, sw: 1.6, opacity: isFar ? 0.4 : 0.9 }) + path('M-4.6 5H11.6', { stroke: INK, sw: 2 }),
    `translate(${P(ankle)}) rotate(${r1((rotRad * 180) / Math.PI)})`
  );
}

function bootFront(ankle: Pt, toe: number, C: Colors, back: boolean): string {
  return group(
    path(blob([[-4.2, -5], [4.2, -5], [5.4, 1.6], [4.8, 5], [-4.8, 5], [-5.4, 1.6]]), { fill: C.furSh, stroke: INK, sw: 1.5 }) +
      (back ? path('M-3.6 3.4H3.6', { stroke: INK, sw: 1.4 }) : ellipse(-1.4, 0.6, 1.9, 1.3, { fill: C.furHi, opacity: 0.9 })),
    `translate(${P(ankle)}) rotate(${r1(toe)})`
  );
}

/** A red sleeve with a dark cuff and a white glove. */
function arm(shoulder: Pt, hand: Pt, bend: number, C: Colors, isFar: boolean, shadeSide: number, salute = false): string {
  const { mid, end } = ik(shoulder, hand, UPPER, FORE, bend);
  const c = isFar ? far(C.coat) : C.coat;
  const cs = isFar ? far(C.coatSh) : C.coatSh;
  const w = isFar ? far(C.white) : C.white;
  const dir = dirOf(mid, end);
  let s = limb([shoulder, mid, end], [8.6, 7.4], [c, c], [cs, cs], shadeSide);
  s += seg(toward(end, dir, -3), toward(end, dir, 1.6), INK, 9.6, 'butt') + seg(toward(end, dir, -2), toward(end, dir, 0.8), isFar ? far(C.dark) : C.dark, 7.2, 'butt') + seg(toward(end, dir, -3), toward(end, dir, -2), C.gold, 7.2, 'butt');
  const hp = toward(end, dir, 4.6);
  s += salute ? openHand(hp, dir + (dir < -Math.PI / 2 || dir > Math.PI / 2 ? 0.2 : -0.2), 3.1, w, C.whiteSh, -shadeSide) : mitt(hp, dir, 3.5, w, C.whiteSh, shadeSide);
  return s;
}

/** The gold fringe on his shoulder. */
function epaulette(x: number, y: number, C: Colors, m: number): string {
  return group(
    path('M-6.6 0.8Q-1 -3.6 5.6 -0.4L6.4 3Q0 0.8 -6 4Z', { fill: C.dark, stroke: INK, sw: 1.3 }) + path('M-5.6 2.8Q0 -0.4 5.8 1.8', { stroke: C.gold, sw: 1.4 }) + path('M3 2l0.4 3M5.4 2.4l0.8 3M0.4 2l-0.2 2.8', { stroke: C.gold, sw: 1.4 }),
    `translate(${r1(x)} ${r1(y)}) scale(${m} 1)`
  );
}

// ---- poses ----------------------------------------------------------------------------

function stand(view: View, apart: number): { hip: Pt; legs: [LegJ, LegJ] } {
  const hipY = ANKLE - (THIGH + SHIN - 0.05);
  const hip: Pt = [view === 'side' ? CX - 2 : CX, hipY];
  const legs = [-1, 1].map((m) => {
    if (view === 'side') {
      const h: Pt = [hip[0] + m * 0.6, hipY];
      const ankle: Pt = [hip[0] - 0.6 + m * apart * 0.5, ANKLE];
      return { hip: h, knee: ik(h, ankle, THIGH, SHIN, 1).mid, ankle, rot: 0, lift: 0 };
    }
    const h: Pt = [CX + m * 5.4, hipY];
    const ankle: Pt = [CX + m * (4.6 + apart), ANKLE];
    return { hip: h, knee: [(h[0] + ankle[0]) / 2, (h[1] + ankle[1]) / 2] as Pt, ankle, rot: 0, lift: 0 };
  }) as [LegJ, LegJ];
  return { hip, legs };
}

function base(view: View, apart = 1.4): GPose {
  const { hip, legs } = stand(view, apart);
  return {
    hip,
    legs,
    hands: view === 'side' ? [[hip[0] + 1, hip[1] + 4], [hip[0] - 1, hip[1] + 4]] : [[hip[0] - 18.6, hip[1] + 1], [hip[0] + 18.6, hip[1] + 1]],
    salute: false,
    mouth: 'firm',
    stache: 0,
    blink: false,
    look: [0, 0.1],
    hatDy: 0,
    hatRot: 0,
    hatSq: 1,
    chest: 0,
    toes: 10,
  };
}

/** Only the eyes: straight on, left… right… and one blink. */
const LOOKS = [0, 0, 0, -1, -1, 0, 0, 1, 1, 1, 0, 0];

function pose(view: View, name: string, f: number): GPose {
  if (name === 'walk') {
    const p = base(view);
    if (view === 'side') {
      const w = walkSide(CX - 2, ANKLE, THIGH, SHIN, f, 8, 0.44, 0.6, 1);
      p.hip = [CX - 2, w.hipY];
      p.legs = w.legs;
      const sw = Math.sin(w.phase);
      const sy = p.hip[1] - TORSO + 6;
      p.hands = [toward([p.hip[0], sy], Math.PI / 2 - sw * 0.62, 39), toward([p.hip[0], sy], Math.PI / 2 + sw * 0.62, 39)];
      p.hatRot = -1.5 + Math.abs(sw) * 1.5;
    } else {
      const w = walkFront(CX, ANKLE, THIGH + SHIN - 0.4, 5.4, f, 8, 8, 2, 5);
      p.hip = [CX, w.hipY];
      p.legs = w.legs;
      const sw = Math.sin(w.phase);
      p.hands = [[p.hip[0] - 18.6, p.hip[1] + 1 - Math.max(0, -sw) * 5], [p.hip[0] + 18.6, p.hip[1] + 1 - Math.max(0, sw) * 5]];
      p.hatRot = sw * 1.4;
    }
    p.chest = 0.6;
    return p;
  }
  if (name === 'talk') {
    const p = base(view);
    p.mouth = (['small', 'open', 'firm', 'o'] as GMouth[])[f];
    p.stache = [0.3, 1, -0.2, 0.7][f];
    return p;
  }
  if (name === 'attention') {
    // Feet apart, down… UP! heels together, the hat flies, lands over his
    // eyes, and slips back into its place.
    const p = base(view, [6, 7, 1, 0, 0, 0, 0, 0][f]);
    const hop = [0, 0, 5, 2, 0, 0, 0, 0][f];
    if (f === 1) p.hip = [p.hip[0], p.hip[1] + 4];
    if (hop) {
      p.hip = [p.hip[0], p.hip[1] - hop];
      p.legs = p.legs.map((l) => ({ ...l, hip: [l.hip[0], l.hip[1] - hop] as Pt, knee: [l.knee[0], l.knee[1] - hop] as Pt, ankle: [l.ankle[0], l.ankle[1] - hop] as Pt })) as [LegJ, LegJ];
    }
    if (f === 1) p.legs = p.legs.map((l, i) => ({ ...l, hip: [l.hip[0], l.hip[1] + 4] as Pt, knee: ik([l.hip[0], l.hip[1] + 4], l.ankle, THIGH, SHIN, view === 'side' ? 1 : i ? 1 : -1).mid })) as [LegJ, LegJ];
    p.hatDy = [0, 1, -14, -22, -11, 5, 2, 0][f];
    p.hatRot = [0, 0, -5, 4, 7, 2, 1, 0][f];
    p.hatSq = [1, 0.95, 1.05, 1.03, 1, 0.92, 0.98, 1][f];
    p.look = [0, f > 1 && f < 5 ? -1 : 0.1];
    p.blink = f === 5;
    p.chest = [0, 0, 1.6, 1.6, 1.6, 1.6, 1.6, 1.6][f];
    p.stache = f === 2 || f === 3 ? 1 : 0;
    p.toes = [12, 14, 20, 24, 24, 24, 24, 24][f];
    p.mouth = f === 2 || f === 3 ? 'o' : 'firm';
    return p;
  }
  const salute = (p: GPose): void => {
    p.salute = true;
    if (view === 'side') p.hands[0] = [p.hip[0] + 15.6, p.hip[1] - 60.6];
    else if (view === 'back') p.hands[1] = [p.hip[0] + 16.6, p.hip[1] - 60.6];
    else p.hands[0] = [p.hip[0] - 16.6, p.hip[1] - 60.6];
  };
  if (name === 'attentiontalk') {
    const p = base(view, 0);
    p.toes = 24;
    p.chest = 1.6;
    p.mouth = (['open', 'small', 'o', 'firm'] as GMouth[])[f];
    p.stache = [1, 0.3, 0.8, -0.2][f];
    p.hatDy = [-2, 0, -1, 0][f];
    salute(p);
    return p;
  }
  if (name === 'silver') {
    const p = base(view, 0);
    p.toes = 24;
    p.chest = 1;
    p.look = [f === 4 ? 0.9 : 0, 0];
    p.glint = f;
    salute(p);
    return p;
  }
  const p = base(view);
  p.look = [LOOKS[f], 0.1];
  p.blink = f === 5;
  return p;
}

// ---- assembly ---------------------------------------------------------------------------

/** A four-pointed glint. */
function star(x: number, y: number, r: number): string {
  const q = r * 0.16;
  return path(`M${x} ${y - r}Q${x + q} ${y - q} ${x + r} ${y}Q${x + q} ${y + q} ${x} ${y + r}Q${x - q} ${y + q} ${x - r} ${y}Q${x - q} ${y - q} ${x} ${y - r}Z`, { fill: '#ffffff', stroke: '#8e96a4', sw: 0.8 });
}

function draw(variant: ActorVariant, name: string, f: number): string {
  const view: View = variant;
  const id = idsFor('guard', variant, name, f);
  const silver = name === 'silver';
  const C = silver ? SILVER : RED;
  const p = pose(view, name, f);
  const [ll, rl] = p.legs;
  const [hx, hy] = p.hip;
  const s: string[] = [];
  const sy = hy - TORSO + 4 - p.chest;
  if (view === 'side') {
    // He salutes with the far arm: it never hides his face.
    s.push(arm([hx + 2, sy + 1], p.hands[0], -1, C, true, -1, p.salute));
    s.push(leg(ll, C, true, 'none'), bootSide(ll.ankle, ll.rot, C, true));
    s.push(leg(rl, C, false, 0), bootSide(rl.ankle, rl.rot, C, false));
    s.push(tunicSide(p, C, id));
    s.push(arm([hx - 0.4, sy], p.hands[1], -1, C, false, -1), epaulette(hx - 1, sy - 5, C, 1));
    s.push(group(headSide(p, C, id, silver), `translate(${r1(hx + 2.4)} ${r1(hy - 61 - p.chest)})`));
  } else {
    const back = view === 'back';
    s.push(leg(ll, C, false, -1), leg(rl, C, false, 1));
    s.push(bootFront(ll.ankle, p.toes * (back ? 0.3 : 1), C, back), bootFront(rl.ankle, -p.toes * (back ? 0.3 : 1), C, back));
    const up = (i: number) => p.salute && i === (back ? 1 : 0);
    const arms = [-1, 1].map((m, i) => arm([hx + m * 15, sy + 1], p.hands[i], up(i) ? -m : m * 1, C, false, 1, up(i)) + epaulette(hx + m * 14.4, sy - 4.4, C, m));
    s.push(tunicFront(p, C, back, id));
    s.push(up(0) ? '' : arms[0], up(1) ? '' : arms[1]);
    s.push(group(back ? headBack(p, C, id) : headFront(p, C, id, silver), `translate(${r1(hx)} ${r1(hy - 61 - p.chest)})`));
    s.push(up(0) ? arms[0] : '', up(1) ? arms[1] : '');
  }
  // The glint wanders from the hat over the buckle to the boots.
  if (p.glint !== undefined) {
    const spots: Pt[] = [[-9, -104], [-11, -84], [10, -34], [0, -8], [-16, -40], [8, 48]];
    const g = spots[p.glint % spots.length];
    s.push(star(r1(hx + g[0] * (view === 'side' ? 0.6 : 1)), r1(hy + g[1]), 6.4));
  }
  return s.join('');
}

/** The guard: 104×226, feet (soles at y 222) at the bottom centre. */
export const GUARD_ACTOR: SvgActorAsset = {
  key: 'guard',
  width: W,
  height: H,
  poses: {
    idle: { frames: 12, frameRate: 3 },
    walk: { frames: 8, frameRate: 9 },
    talk: { frames: 4, frameRate: 7 },
    attention: { frames: 8, frameRate: 8 },
    attentiontalk: { frames: 4, frameRate: 7 },
    silver: { frames: 6, frameRate: 3 },
  },
  draw,
};

export const GUARD_CAST: SvgActorAsset[] = [GUARD_ACTOR];
