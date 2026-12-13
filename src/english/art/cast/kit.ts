import type { ActorPose, ActorVariant, SvgActorAsset } from '../../../engine/types';
import { INK, circle, ellipse, group, path, poly, rng, type Pt } from '../../../game/art/toon';
import { OUT, limb, mix, step } from '../../../game/art/characters';

/**
 * Kit Plum, 11 — the player. A kid on her own rig (the demo's puppet rig
 * scaled to a child: shorter limbs, a bigger round head), drawn in the
 * house style: fat inked strokes, cel shading, light from the upper left.
 * Her silhouette is the hair: a huge scalloped cloud of orange curls, wider
 * than her shoulders. Navy blazer one size too big (the sleeves swallow half
 * her hands), grey pleated skirt, one red and one yellow knee sock, big red
 * trainers. Tie and scarf (red and yellow, diagonal stripes) are options of
 * the one drawing, so the four texture sets always match.
 *
 * The frame is 84×150: the feet stand at the bottom centre, and the top
 * ~40 px above the hair are empty — room for Peanut riding on her curls
 * (`peanutonkit` uses the same frame; `KIT_HAIR_TOP` says where he sits) —
 * so the player's ActorDef has `headroom` for the speech.
 *
 * Every frame is its own SVG document here (Kit is never drawn into room
 * art), so the fixed ids of the stripe pattern and the clip paths are fine.
 */

export const KIT_W = 84;
export const KIT_H = 150;
const CX = KIT_W / 2;
const GY = KIT_H - 3; // the soles
const ANK = GY - 5;
const THIGH = 12.5;
const SHIN = 12.5;
const UARM = 11;
const FARM = 10.5;

const C = {
  skin: '#f6cba2',
  skinShade: '#d99a72',
  hair: '#f08a2c',
  hairShade: '#c45f14',
  hairLight: '#ffb565',
  hairDark: '#9a440c',
  blazer: '#2b3a67',
  blazerShade: '#1c2748',
  blazerLight: '#3e5089',
  shirt: '#f7f4ec',
  shirtShade: '#d5d0c4',
  skirt: '#8a8f98',
  skirtShade: '#686d77',
  red: '#d8352a',
  redShade: '#a5231b',
  yellow: '#f6c632',
  yellowShade: '#cf9a1c',
  gold: '#e8b93c',
  freckle: '#c26a36',
  cheek: '#ef7676',
  mouth: '#6a1e2a',
  tongue: '#e8687e',
  iris: '#4a2a18',
};

export interface KitOpts {
  tie: boolean;
  scarf: boolean;
}

type KitMouth = 'grin' | 'ee' | 'a' | 'o';

interface KitRig {
  hipY: number;
  /** [far, near] in the side view, [left, right] (screen) from the front. */
  legs: Array<{ hip: Pt; knee: Pt; ankle: Pt; footRot: number; lift: number }>;
  arms: Array<{ shoulder: Pt; elbow: Pt; hand: Pt }>;
  headDy: number;
  tilt: number;
  breath: number;
  mouth: KitMouth;
  blink: boolean;
  /** Pupils sideways, -1..1. */
  look: number;
  /** The hair cloud lags the head on every bounce. */
  hairDy: number;
  /** Skirt hem and scarf ends swing, -1..1. */
  sway: number;
}

export const KIT_POSES = {
  idle: { frames: 8, frameRate: 4 }, // breathing, a glance (3–4), a blink (6)
  walk: { frames: 8, frameRate: 13 }, // quick and bouncy
  talk: { frames: 4, frameRate: 8 },
};

const TAU = Math.PI * 2;
const BREATH = [0, 0, 1, 1, 1, 1, 0, 0];
const TALK_MOUTH: KitMouth[] = ['a', 'ee', 'o', 'grin'];

// ---- rigs -----------------------------------------------------------------------------

/** Turn a lifted shoe no further than keeps its sole above the floor (the
 *  sole's corners in shoeSide's units, ankle at 0 0, the floor 5 below). */
function fitShoe(rot: number, lift: number): number {
  let a = rot;
  for (let i = 0; i < 12; i++) {
    if ([[-6.2, 5], [12.8, 5], [12.6, 1]].every(([x, y]) => x * Math.sin(a) + y * Math.cos(a) <= 5 + lift + 0.3)) return a;
    a *= 0.8;
  }
  return 0;
}

function sideRig(pose: ActorPose, f: number): KitRig {
  const walking = pose === 'walk';
  const ph = (f / 8) * TAU;
  const leg = (p: number) => (walking ? { th: 0.56 * Math.sin(p), k: 1.0 * Math.max(0, Math.cos(p)) ** 1.3 } : { th: 0.03, k: 0.04 });
  const far = leg(ph + Math.PI);
  const near = leg(ph);
  const rel = (l: { th: number; k: number }): Pt => step(step([0, 0], THIGH, l.th), SHIN, l.th - l.k);
  // The lowest foot stands on the ground: that alone makes the bounce.
  const hipY = ANK - Math.max(rel(far)[1], rel(near)[1]);
  const legs = [far, near].map((l, i) => {
    const hip: Pt = [CX + (i === 0 ? -1.5 : 1), hipY];
    const knee = step(hip, THIGH, l.th);
    const ankle = step(knee, SHIN, l.th - l.k);
    const lift = ANK - ankle[1];
    const footRot = lift > 0.6 ? fitShoe(Math.max(-0.5, Math.min(0.75, -(l.th - l.k) * 0.95)), lift) : 0;
    return { hip, knee, ankle, footRot, lift };
  });
  const breath = pose === 'idle' ? BREATH[f] : 0;
  const sy = hipY - 24 - breath * 0.7;
  const arm = (sh: Pt, a: number, b: number) => {
    const elbow = step(sh, UARM, a);
    return { shoulder: sh, elbow, hand: step(elbow, FARM, a + b) };
  };
  let arms;
  if (walking) {
    const s = Math.sin(ph);
    arms = [arm([CX - 1, sy + 1.5], 0.62 * s, 0.25 + 0.4 * Math.max(0, s)), arm([CX + 1, sy + 1.5], -0.62 * s, 0.25 + 0.4 * Math.max(0, -s))];
  } else if (pose === 'talk') {
    // The near hand comes up, palm out, bobbing with the words.
    arms = [arm([CX - 1, sy + 1.5], 0.1, 0.2), arm([CX + 1, sy + 1.5], 0.45 + (f % 2) * 0.1, 1.7 + (f % 2) * 0.3)];
  } else {
    arms = [arm([CX - 1, sy + 1.5], 0.06, 0.2), arm([CX + 1, sy + 1.5], 0.03, 0.22 + breath * 0.05)];
  }
  return {
    hipY,
    legs,
    arms,
    headDy: pose === 'talk' ? -(f % 2) : -breath * 0.6,
    tilt: pose === 'talk' ? [3, -1, 4, 0][f] : walking ? -2 : 0,
    breath,
    mouth: pose === 'talk' ? TALK_MOUTH[f] : 'grin',
    blink: pose === 'idle' && f === 6,
    look: 0,
    hairDy: walking ? 1.1 * Math.sin(ph * 2 - 1.1) : pose === 'talk' ? (f % 2) * 0.5 : breath * 0.3,
    sway: walking ? Math.sin(ph) : 0,
  };
}

function frontRig(pose: ActorPose, f: number): KitRig {
  const walking = pose === 'walk';
  const ph = (f / 8) * TAU;
  const hipY = ANK - THIGH - SHIN + 0.6 - (walking ? 2.4 * Math.abs(Math.sin(ph)) : 0);
  const legs = [-1, 1].map((side) => {
    const lift = walking ? 6.5 * Math.max(0, Math.sin(ph + (side < 0 ? 0 : Math.PI))) : 0;
    const hip: Pt = [CX + side * 4.5, hipY];
    const ankle: Pt = [CX + side * 5.2, ANK - lift];
    const knee: Pt = [(hip[0] + ankle[0]) / 2 + side * (0.4 + lift * 0.3), (hip[1] + ankle[1]) / 2 - lift * 0.15];
    return { hip, knee, ankle, footRot: 0, lift };
  });
  const breath = pose === 'idle' ? BREATH[f] : 0;
  const sy = hipY - 24 - breath * 0.7;
  const arms = [-1, 1].map((side) => {
    const shoulder: Pt = [CX + side * 12.2, sy + 2];
    if (pose === 'talk' && side > 0) {
      const elbow: Pt = [shoulder[0] + 6, shoulder[1] + 8.5];
      return { shoulder, elbow, hand: [shoulder[0] + 8.5 - (f % 2), shoulder[1] - 1.5 + (f % 2) * 2] as Pt };
    }
    const sw = walking ? Math.sin(ph + (side < 0 ? Math.PI : 0)) : 0;
    const elbow: Pt = [shoulder[0] + side * 2.6, shoulder[1] + 10.5 - Math.max(0, sw) * 2];
    const hand: Pt = [elbow[0] + side * 0.4 - side * Math.max(0, sw) * 3, elbow[1] + 9.8 - sw * 4];
    return { shoulder, elbow, hand };
  });
  return {
    hipY,
    legs,
    arms,
    headDy: pose === 'talk' ? -(f % 2) : -breath * 0.6,
    tilt: pose === 'talk' ? [3, -1, 2, 0][f] : walking ? Math.sin(ph) * 2.5 : 0,
    breath,
    mouth: pose === 'talk' ? TALK_MOUTH[f] : 'grin',
    blink: pose === 'idle' && f === 6,
    look: pose === 'idle' ? [0, 0, 0, -1, -1, 0, 0, 0][f] : 0,
    hairDy: walking ? 1.2 * Math.sin(ph * 2 - 1.2) : pose === 'talk' ? (f % 2) * 0.5 : breath * 0.3,
    sway: walking ? Math.sin(ph) : 0,
  };
}

// ---- the hair cloud ---------------------------------------------------------------------

interface Cloud {
  d: string;
  /** Bump tips (outward), for the curl echoes inside. */
  tips: Array<{ a: Pt; c: Pt; b: Pt }>;
  top: number;
}

/** A scalloped cloud: `n` round curls around an ellipse, meeting in sharp
 *  little notches — curly hair rather than a smooth puff. */
function scallop(cx: number, cy: number, rx: number, ry: number, n: number, seed: number, bulge = 0.62): Cloud {
  const r = rng(seed);
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * TAU + (r() - 0.5) * 0.22;
    const k = 1 + (r() - 0.5) * 0.07;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  const f = (v: number) => (Math.round(v * 10) / 10).toString();
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  const tips: Cloud['tips'] = [];
  let top = Infinity;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    const ox = (mx - cx) / rx;
    const oy = (my - cy) / ry;
    const ol = Math.hypot(ox, oy) || 1;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const h = len * bulge * (0.85 + r() * 0.35);
    const c: Pt = [mx + (ox / ol) * h, my + (oy / ol) * h];
    d += `Q${f(c[0])} ${f(c[1])} ${f(b[0])} ${f(b[1])}`;
    tips.push({ a, c, b });
    top = Math.min(top, 0.25 * a[1] + 0.5 * c[1] + 0.25 * b[1]);
  }
  return { d: d + 'Z', tips, top };
}

/** Scale about a point (cel-shading by a shrunken, offset copy). */
const about = (x: number, y: number, k: number): string => `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k}) translate(${(-x).toFixed(1)} ${(-y).toFixed(1)})`;

// Cloud geometry relative to the head centre, per view.
const CLOUD_FRONT = { dx: 0, dy: -7, rx: 26.5, ry: 21.5, n: 15, seed: 11 };
const CLOUD_SIDE = { dx: -8.5, dy: -8.5, rx: 24, ry: 21, n: 14, seed: 12 };
const CLOUD_BACK = { dx: 0, dy: -5.5, rx: 26.5, ry: 23, n: 15, seed: 13 };

function hairCloud(hx: number, hy: number, g: typeof CLOUD_FRONT, back = false): string {
  const cx = hx + g.dx;
  const cy = hy + g.dy;
  const cl = scallop(cx, cy, g.rx, g.ry, g.n, g.seed);
  const lx = cx - g.rx * 0.32;
  const ly = cy - g.ry * 0.4;
  const s: string[] = [path(cl.d, { fill: C.hairShade }), group(path(cl.d, { fill: C.hair }), about(lx, ly, 0.84))];
  // Curl echoes: an inner arc in a few bumps, shade on the lit side.
  cl.tips.forEach(({ a, c, b }, i) => {
    if (i % 2 === (back ? 0 : 1)) return;
    const k = 0.55;
    const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const ia: Pt = [m[0] + (a[0] - m[0]) * k + (cx - m[0]) * 0.12, m[1] + (a[1] - m[1]) * k + (cy - m[1]) * 0.12];
    const ib: Pt = [m[0] + (b[0] - m[0]) * k + (cx - m[0]) * 0.12, m[1] + (b[1] - m[1]) * k + (cy - m[1]) * 0.12];
    const ic: Pt = [m[0] + (c[0] - m[0]) * 0.7 + (cx - m[0]) * 0.12, m[1] + (c[1] - m[1]) * 0.7 + (cy - m[1]) * 0.12];
    const lit = (m[0] - cx) / g.rx + (m[1] - cy) / g.ry < 0.35;
    s.push(path(`M${ia[0].toFixed(1)} ${ia[1].toFixed(1)}Q${ic[0].toFixed(1)} ${ic[1].toFixed(1)} ${ib[0].toFixed(1)} ${ib[1].toFixed(1)}`, { stroke: lit ? C.hairShade : C.hairDark, sw: 1.3 }));
  });
  // Inner curls: little spirals scattered over the cloud.
  const r = rng(g.seed * 7);
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU;
    const d = 0.25 + r() * 0.5;
    const x = cx + Math.cos(a) * g.rx * d;
    const y = cy + Math.sin(a) * g.ry * d;
    if (!back && Math.abs(x - hx) < 14 && y > hy - 18) continue; // not on the face
    const lit = (x - cx) / g.rx + (y - cy) / g.ry < 0.3;
    const rr = 2 + r() * 1.2;
    s.push(path(`M${(x - rr).toFixed(1)} ${y.toFixed(1)}a${rr} ${rr} 0 1 1 ${(rr * 1.2).toFixed(1)} ${(rr * 0.9).toFixed(1)}`, { stroke: lit ? C.hairShade : C.hairDark, sw: 1.1 }));
  }
  // A shine on the upper left.
  s.push(path(`M${(cx - g.rx * 0.62).toFixed(1)} ${(cy - g.ry * 0.25).toFixed(1)}Q${(cx - g.rx * 0.55).toFixed(1)} ${(cy - g.ry * 0.72).toFixed(1)} ${(cx - g.rx * 0.12).toFixed(1)} ${(cy - g.ry * 0.82).toFixed(1)}`, { stroke: C.hairLight, sw: 2, opacity: 0.85 }));
  s.push(path(cl.d, { stroke: INK, sw: OUT }));
  return s.join('');
}

/** Where Peanut sits on Kit's hair (frame px, idle frame 0), per variant. */
export const KIT_HAIR_TOP: Record<ActorVariant, Pt> = (() => {
  const fr = frontRig('idle', 0);
  const sr = sideRig('idle', 0);
  const hyF = fr.hipY - 24 - 18.5;
  const hyS = sr.hipY - 24 - 18.5;
  const top = (hx: number, hy: number, g: typeof CLOUD_FRONT): Pt => [hx + g.dx, scallop(hx + g.dx, hy + g.dy, g.rx, g.ry, g.n, g.seed).top];
  return { front: top(CX, hyF, CLOUD_FRONT), side: top(CX + 1, hyS, CLOUD_SIDE), back: top(CX, hyF, CLOUD_BACK) };
})();

/** Kit's hair cloud alone, exactly as idle frame 0 draws it: `peanutonkit`
 *  redraws a clipped piece of it in front of Peanut's bottom, so he sits IN
 *  the curls (a ±1 px breath of Kit's just thickens the outline there). */
export function kitHairCloud(variant: ActorVariant): string {
  if (variant === 'side') return hairCloud(CX + 1, sideRig('idle', 0).hipY - 42.5, CLOUD_SIDE);
  const hy = frontRig('idle', 0).hipY - 42.5;
  return variant === 'back' ? hairCloud(CX, hy, CLOUD_BACK, true) : hairCloud(CX, hy, CLOUD_FRONT);
}

// ---- the face ---------------------------------------------------------------------------

const FACE: Pt[] = [
  [0, -16.5],
  [9.5, -14.8],
  [14.5, -6.5],
  [15, 2.5],
  [12.2, 10.5],
  [6.5, 15.6],
  [0, 17],
  [-6.5, 15.6],
  [-12.2, 10.5],
  [-15, 2.5],
  [-14.5, -6.5],
  [-9.5, -14.8],
];

function smoothClosed(p: Pt[]): string {
  // Catmull-Rom through the points (closed), like toon's blob().
  const m = p.length;
  const f = (v: number) => (Math.round(v * 10) / 10).toString();
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < m; i++) {
    const p0 = p[(i - 1 + m) % m];
    const p1 = p[i];
    const p2 = p[(i + 1) % m];
    const p3 = p[(i + 2) % m];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + 'Z';
}

/** Skin with a cel-shaded crescent away from the light. */
function skinShape(pts: Pt[], ax: number, ay: number, k = 0.9): string {
  const d = smoothClosed(pts);
  return path(d, { fill: C.skinShade }) + group(path(d, { fill: C.skin }), about(ax, ay, k)) + path(d, { stroke: INK, sw: OUT });
}

function mouthFront(m: KitMouth): string {
  const tooth = (y0: number, y1: number, w: number) =>
    path(`M${-w} ${y0}Q0 ${y0 + 1.4} ${w} ${y0}L${w - 0.5} ${y1}Q0 ${y1 + 1.2} ${-w + 0.5} ${y1}Z`, { fill: '#ffffff' }) +
    // The gap between her front teeth.
    path(`M0 ${y0 + 0.4}V${y1 + 1}`, { stroke: C.mouth, sw: 1.1 });
  if (m === 'grin') {
    return (
      path('M-5.8 9Q0 10.6 5.8 9Q4.2 14.2 0 14.4Q-4.2 14.2 -5.8 9Z', { fill: C.mouth }) +
      ellipse(0, 13, 2.4, 1, { fill: C.tongue }) +
      tooth(9.6, 11.4, 4.8) +
      path('M-5.8 9Q0 10.6 5.8 9Q4.2 14.2 0 14.4Q-4.2 14.2 -5.8 9Z', { stroke: INK, sw: 1.4 }) +
      path('M-7.2 8.4Q-6.6 9.8 -5.4 9.6M7.2 8.4Q6.6 9.8 5.4 9.6', { stroke: INK, sw: 1 })
    );
  }
  if (m === 'ee') {
    return (
      path('M-5.6 9.2Q0 10.6 5.6 9.2Q4 13.2 0 13.4Q-4 13.2 -5.6 9.2Z', { fill: C.mouth }) +
      tooth(9.8, 11.6, 4.8) +
      path('M-5.6 9.2Q0 10.6 5.6 9.2Q4 13.2 0 13.4Q-4 13.2 -5.6 9.2Z', { stroke: INK, sw: 1.4 })
    );
  }
  if (m === 'a') {
    return (
      path('M-5 8.8Q0 10 5 8.8Q4.4 16 0 16.2Q-4.4 16 -5 8.8Z', { fill: C.mouth }) +
      ellipse(0, 14.4, 2.6, 1.4, { fill: C.tongue }) +
      tooth(9.3, 11, 4.2) +
      path('M-5 8.8Q0 10 5 8.8Q4.4 16 0 16.2Q-4.4 16 -5 8.8Z', { stroke: INK, sw: 1.4 })
    );
  }
  return ellipse(0, 12.2, 2.6, 3.1, { fill: C.mouth, stroke: INK, sw: 1.4 }) + ellipse(0, 13.6, 1.5, 0.9, { fill: C.tongue });
}

/** An open line of round scallops through the notch points, each bump
 *  bulging towards `toward` (a point inside the face). */
function scallopLine(pts: Pt[], toward: Pt, bulge: number): string {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let nx = -(b[1] - a[1]) / len;
    let ny = (b[0] - a[0]) / len;
    if (nx * (toward[0] - m[0]) + ny * (toward[1] - m[1]) < 0) {
      nx = -nx;
      ny = -ny;
    }
    d += `Q${(m[0] + nx * len * bulge).toFixed(1)} ${(m[1] + ny * len * bulge).toFixed(1)} ${b[0]} ${b[1]}`;
  }
  return d;
}

function faceFront(r: KitRig): string {
  const s: string[] = [skinShape(FACE, -5, -6)];
  // Eyes: big and bright, with a lash flick at the outer corner.
  for (const x of [-5.7, 5.7]) {
    const o = Math.sign(x);
    if (r.blink) {
      s.push(path(`M${x - 3.4} -1Q${x} 2 ${x + 3.4} -1`, { stroke: INK, sw: 1.6 }));
      continue;
    }
    s.push(ellipse(x, -1.4, 3.6, 4.6, { fill: '#ffffff', stroke: INK, sw: 1.4 }));
    const px = x - o * 0.2 + r.look * 1.1;
    s.push(circle(px, -0.6, 2.75, { fill: C.iris }));
    s.push(circle(px, -0.6, 1.35, { fill: INK }));
    s.push(circle(px + 1, -1.8, 0.95, { fill: '#ffffff' }));
    s.push(circle(px - 0.9, 0.6, 0.45, { fill: '#ffffff' }));
    s.push(path(`M${x + o * 2.8} -4.6L${x + o * 4.6} -6.2`, { stroke: INK, sw: 1.2 }));
  }
  // Brows: up and happy.
  s.push(path('M-9.2 -8Q-5.8 -10.6 -2.4 -8.6M2.4 -8.6Q5.8 -10.6 9.2 -8', { stroke: C.hairDark, sw: 1.7 }));
  // Rosy cheeks and a splash of freckles over the nose.
  s.push(ellipse(-9.8, 7, 3, 1.8, { fill: C.cheek, opacity: 0.42 }));
  s.push(ellipse(9.8, 7, 3, 1.8, { fill: C.cheek, opacity: 0.42 }));
  for (const [x, y] of [[-9.6, 4.2], [-7.4, 5.4], [-10.6, 6.4], [-8.2, 3.2], [-3.2, 3.2], [-6.2, 7], [9.6, 4.2], [7.4, 5.4], [10.6, 6.4], [8.2, 3.2], [3.2, 3.2], [6.2, 7]]) {
    s.push(circle(x, y, 0.55, { fill: C.freckle }));
  }
  // A small button nose.
  s.push(ellipse(0.3, 4.4, 2.6, 2, { fill: C.skinShade, opacity: 0.55 }));
  s.push(path('M-2.2 4.6Q-1.6 6.6 0.3 6.4Q2.2 6.6 2.8 4.6', { stroke: INK, sw: 1.3 }));
  s.push(circle(-0.6, 3.4, 0.75, { fill: '#ffffff', opacity: 0.8 }));
  s.push(mouthFront(r.mouth));
  // Curls tumbling over the forehead: round scallops bulging down onto
  // the face; the fill reaches up into the (lit) cloud, only the edge is inked.
  const edge = scallopLine([[-15.6, -2], [-12.6, -10.4], [-6.6, -12.6], [0, -13.2], [6.6, -12.6], [12.6, -10.4], [15.6, -2]], [0, 0], 0.42);
  s.push(path(`${edge}L15 -13L9 -17.5L0 -19L-9 -17.5L-15 -13Z`, { fill: C.hair }));
  s.push(path(edge, { stroke: INK, sw: 1.6 }));
  s.push(path('M-10 -14.5Q-8 -16.5 -5.5 -15.5M-1.5 -16.2Q1 -18 3.5 -16.5', { stroke: C.hairShade, sw: 1.1 }));
  return s.join('');
}

const FACE_SIDE: Pt[] = [
  [0.5, -15.5],
  [8, -15],
  [13, -8.5],
  [14.6, -1],
  [13.8, 7],
  [10.5, 13],
  [4.5, 16.5],
  [-2.5, 16],
  [-6.5, 11],
  [-5.5, 4],
  [-4, -4],
  [-2.5, -11],
];

function mouthSide(m: KitMouth): string {
  if (m === 'o') return ellipse(11.4, 11.6, 1.8, 2.5, { fill: C.mouth, stroke: INK, sw: 1.3 });
  const open = m === 'a' ? 15.4 : m === 'grin' ? 13.6 : 12.4;
  const d = `M7.4 8.8Q11 9.8 13.6 8.4Q13.2 ${open} 10.2 ${open}Q8 ${open - 0.4} 7.4 8.8Z`;
  return (
    path(d, { fill: C.mouth }) +
    path(`M8 9.3Q11 10.2 13.2 9L12.9 10.7Q10.8 11.8 8.4 10.9Z`, { fill: '#ffffff' }) +
    (m === 'ee' ? '' : ellipse(10.6, open - 1.2, 1.6, 0.8, { fill: C.tongue })) +
    path(d, { stroke: INK, sw: 1.3 }) +
    path('M6.4 8Q6.6 9.4 7.8 9.4', { stroke: INK, sw: 1 })
  );
}

function faceSide(r: KitRig): string {
  const s: string[] = [skinShape(FACE_SIDE, 6, -6, 0.88)];
  // Ear, half buried in curls.
  s.push(ellipse(-3.6, 2.5, 2.8, 3.8, { fill: C.skin, stroke: INK, sw: 1.6 }));
  s.push(path('M-4 1Q-2.4 2.6 -4 4.2', { stroke: C.skinShade, sw: 1.1 }));
  if (r.blink) {
    s.push(path('M5.8 -1Q8.6 1.6 11.4 -1', { stroke: INK, sw: 1.5 }));
  } else {
    s.push(ellipse(8.6, -1.4, 3, 4.4, { fill: '#ffffff', stroke: INK, sw: 1.4 }));
    s.push(circle(9.7, -0.7, 2.3, { fill: C.iris }));
    s.push(circle(10, -0.7, 1.15, { fill: INK }));
    s.push(circle(10.6, -1.9, 0.8, { fill: '#ffffff' }));
    s.push(path('M10.4 -4.8L12.2 -6.4', { stroke: INK, sw: 1.2 }));
  }
  s.push(path('M5 -8.4Q8.4 -10.6 11.6 -8.6', { stroke: C.hairDark, sw: 1.6 }));
  s.push(ellipse(5.4, 7, 2.8, 1.8, { fill: C.cheek, opacity: 0.42 }));
  for (const [x, y] of [[4.4, 4.2], [6.4, 5.2], [3.8, 6.2], [7.6, 3.6], [12.4, 3]]) s.push(circle(x, y, 0.55, { fill: C.freckle }));
  // Button nose, a little upturned.
  s.push(path(smoothClosed([[13.2, 0], [16.6, 1.2], [17.4, 3.8], [15, 5.4], [12.8, 4.4]]), { fill: C.skin, stroke: INK, sw: 1.4 }));
  s.push(circle(15.2, 2, 0.6, { fill: '#ffffff', opacity: 0.75 }));
  s.push(mouthSide(r.mouth));
  // Curls over the forehead and in front of the ear.
  const edge = scallopLine([[-6, -2], [-3.6, -9.6], [1.4, -12.6], [6.6, -12.6], [11.4, -10], [15.4, -6.6]], [4, 4], 0.55);
  s.push(path(`${edge}L16 -12L10 -19L0 -21.5L-8 -17Z`, { fill: C.hair }));
  s.push(path(edge, { stroke: INK, sw: 1.6 }));
  s.push(path('M0 -16Q2.5 -18 5 -16.5M7 -15.5Q9.5 -16.5 11.5 -14', { stroke: C.hairShade, sw: 1.1 }));
  return s.join('');
}

// ---- clothes ----------------------------------------------------------------------------

const STRIPES = '#kitStripes';
const stripeDefs = (): string =>
  `<pattern id="kitStripes" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(-40)">` +
  `<rect width="5" height="5" fill="${C.red}"/><rect width="2.4" height="5" fill="${C.yellow}"/></pattern>`;

/** Big red trainers, seen from the front. */
function shoeFront(ankle: Pt, lift: number, side: number, back = false): string {
  const k = 1 + lift * 0.025;
  const shape: Pt[] = [[-5.2, -2.6], [5.2, -2.6], [7.4, 1.2], [7, 5], [-7, 5], [-7.4, 1.2]];
  if (back) {
    // From behind: the heel with its white tab.
    return group(
      [
        path(smoothClosed(shape), { fill: C.red, stroke: INK, sw: OUT }),
        path('M-6.8 3.9H6.8', { stroke: '#ffffff', sw: 2.2 }),
        path('M-7 5H7', { stroke: INK, sw: 1.2 }),
        path('M-1.6 -2.4V2.2H1.6V-2.4', { fill: '#ffffff', stroke: INK, sw: 0.9 }),
      ],
      `translate(${ankle[0].toFixed(1)} ${ankle[1].toFixed(1)}) scale(${k.toFixed(3)})`
    );
  }
  return group(
    [
      path(smoothClosed(shape), { fill: C.red, stroke: INK, sw: OUT }),
      path(`M${side < 0 ? 2 : -2} -2.2Q${side < 0 ? 6.5 : -6.5} -1 ${side < 0 ? 6.6 : -6.6} 3`, { stroke: C.redShade, sw: 1.6 }),
      ellipse(0, 2.2, 3.8, 1.9, { fill: '#ffffff', stroke: INK, sw: 1 }),
      path('M-6.8 3.9H6.8', { stroke: '#ffffff', sw: 2.2 }),
      path('M-7 5H7', { stroke: INK, sw: 1.2 }),
      path('M-1.8 -1.6H1.8M-1.6 -0.2H1.6', { stroke: '#ffffff', sw: 0.9 }),
    ],
    `translate(${ankle[0].toFixed(1)} ${ankle[1].toFixed(1)}) scale(${k.toFixed(3)})`
  );
}

/** A trainer in profile, toe to the right. */
function shoeSide(ankle: Pt, rot: number, dark: boolean): string {
  const fill = dark ? mix(C.red, INK, 0.25) : C.red;
  const shape: Pt[] = [[-5.8, -3.2], [1.5, -4.4], [7.5, -2.6], [12.6, 1], [12.8, 5], [-6.2, 5]];
  return group(
    [
      path(smoothClosed(shape), { fill, stroke: INK, sw: OUT }),
      path('M7.6 -1.2Q11.6 0.4 12.2 3.4L8 3.4Z', { fill: dark ? '#cfcac0' : '#ffffff' }),
      path('M-6 3.7H12.6', { stroke: dark ? '#cfcac0' : '#ffffff', sw: 2.2 }),
      path('M-6.2 5H12.8', { stroke: INK, sw: 1.2 }),
      path('M0.5 -3L2.2 0M3 -3.2L4.6 -0.4', { stroke: dark ? '#cfcac0' : '#ffffff', sw: 1 }),
      path('M-5.4 -2.4Q-3.6 0 -5.6 3', { stroke: dark ? '#cfcac0' : '#ffffff', sw: 1.4 }),
    ],
    `translate(${ankle[0].toFixed(1)} ${ankle[1].toFixed(1)}) rotate(${((rot * 180) / Math.PI).toFixed(1)})`
  );
}

/** A flat-ended band from a to b, `w` wide (a stripe across a limb). */
function band2(a: Pt, b: Pt, w: number, fill: string): string {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (w / 2);
  const ny = (dx / len) * (w / 2);
  return path(poly([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]), { fill });
}

/** A leg: skin to below the knee, then the knee sock with a contrast
 *  stripe at the top. */
function leg(l: KitRig['legs'][number], sock: string, stripe: string, dark = false): string {
  const dk = (c: string) => (dark ? mix(c, INK, 0.22) : c);
  const t = 0.24;
  const sockTop: Pt = [l.knee[0] + (l.ankle[0] - l.knee[0]) * t, l.knee[1] + (l.ankle[1] - l.knee[1]) * t];
  const band: Pt = [l.knee[0] + (l.ankle[0] - l.knee[0]) * (t + 0.08), l.knee[1] + (l.ankle[1] - l.knee[1]) * (t + 0.08)];
  return limb([l.hip, l.knee, sockTop, l.ankle], 5.6, [dk(C.skin), dk(C.skin), dk(sock)]) + band2(sockTop, band, 5.6, dk(stripe));
}

/** A sleeve one size too big: it swallows half the hand. */
function arm(a: KitRig['arms'][number], dark = false, wave = false): string {
  const dk = (c: string) => (dark ? mix(c, INK, 0.22) : c);
  const dx = a.hand[0] - a.elbow[0];
  const dy = a.hand[1] - a.elbow[1];
  const len = Math.hypot(dx, dy) || 1;
  const out = wave ? 4.2 : 2.4;
  const hand: Pt = [a.hand[0] + (dx / len) * out, a.hand[1] + (dy / len) * out];
  let s = '';
  if (wave) {
    // An open hand, fingers spread, past the cuff.
    const base = Math.atan2(dy, dx);
    for (const k of [-0.95, -0.32, 0.32, 0.95]) {
      const ang = base + k;
      const tip: Pt = [hand[0] + Math.cos(ang) * 3.6, hand[1] + Math.sin(ang) * 3.6];
      s += path(`M${hand[0].toFixed(1)} ${hand[1].toFixed(1)}L${tip[0].toFixed(1)} ${tip[1].toFixed(1)}`, { stroke: INK, sw: 3.6 });
    }
    for (const k of [-0.95, -0.32, 0.32, 0.95]) {
      const ang = base + k;
      const tip: Pt = [hand[0] + Math.cos(ang) * 3.6, hand[1] + Math.sin(ang) * 3.6];
      s += path(`M${hand[0].toFixed(1)} ${hand[1].toFixed(1)}L${tip[0].toFixed(1)} ${tip[1].toFixed(1)}`, { stroke: dk(C.skin), sw: 1.6 });
    }
  }
  s += circle(hand[0], hand[1], 3, { fill: dk(C.skin), stroke: INK, sw: OUT });
  s += limb([a.shoulder, a.elbow, a.hand], 7, [dk(C.blazer), dk(C.blazer)]);
  // The cuff: a slightly wider, lighter band at the sleeve's end.
  const cuff: Pt = [a.hand[0] - (dx / len) * 1.6, a.hand[1] - (dy / len) * 1.6];
  s += band2(cuff, a.hand, 7, dk(C.blazerLight));
  return s;
}

function skirtFront(r: KitRig): string {
  const y0 = r.hipY - 3;
  const y1 = r.hipY + 9.5;
  const sw = r.sway * 1.2;
  const hem: Pt[] = [];
  for (let i = 0; i <= 6; i++) {
    const x = -13.5 + (27 * i) / 6;
    hem.push([CX + x + sw, y1 + (i % 2 ? 0.8 : -0.4)]);
  }
  const shape: Pt[] = [[CX - 10, y0], [CX + 10, y0], ...hem.reverse()];
  const s: string[] = [path(poly(shape), { fill: C.skirt })];
  s.push(path(poly([[CX + 4, y0], [CX + 10, y0], hem[0], [CX + 6 + sw, y1]]), { fill: C.skirtShade }));
  for (const x of [-6.5, -2, 2.5, 7]) s.push(path(`M${CX + x * 0.75} ${y0 + 2}L${(CX + x + sw).toFixed(1)} ${y1}`, { stroke: C.skirtShade, sw: 1.1 }));
  s.push(path(poly(shape), { stroke: INK, sw: OUT }));
  return s.join('');
}

function skirtSide(r: KitRig): string {
  const y0 = r.hipY - 3;
  const y1 = r.hipY + 9.5;
  const xs = r.legs.map((l) => l.hip[0] + (l.knee[0] - l.hip[0]) * 0.75);
  const front = Math.max(CX + 8.5, ...xs.map((x) => x + 5.5));
  const back = Math.min(CX - 9.5, ...xs.map((x) => x - 5.5));
  const shape: Pt[] = [[CX - 7.5, y0], [CX + 6.5, y0], [front, y1], [(front + back) / 2, y1 + 0.8], [back, y1]];
  return (
    path(poly(shape), { fill: C.skirt }) +
    path(poly([[CX - 7.5, y0], [CX - 3, y0], [(front + back) / 2 - 2, y1 + 0.6], [back, y1]]), { fill: C.skirtShade }) +
    path(`M${CX} ${y0 + 2}L${((front + back) / 2 + 2).toFixed(1)} ${y1}M${CX + 3.5} ${y0 + 2}L${(front - 3).toFixed(1)} ${y1}`, { stroke: C.skirtShade, sw: 1.1 }) +
    path(poly(shape), { stroke: INK, sw: OUT })
  );
}

/** The blazer from the front (or back): boxy and long, collar and badge. */
function blazerFront(o: KitOpts, r: KitRig, back: boolean): string {
  const T = r.hipY - 24 - r.breath * 0.7;
  const body: Pt[] = [[CX - 12.5, T + 0.8], [CX - 5, T - 1.6], [CX + 5, T - 1.6], [CX + 12.5, T + 0.8], [CX + 14.2, T + 6], [CX + 13.8, T + 25.5], [CX - 13.8, T + 25.5], [CX - 14.2, T + 6]];
  const id = back ? 'kitBlzB' : 'kitBlzF';
  const s: string[] = [`<defs><clipPath id="${id}"><path d="${poly(body)}"/></clipPath></defs>`];
  s.push(path(poly(body), { fill: C.blazer }));
  s.push(group(path(poly([[CX + 7, T - 3], [CX + 16, T - 3], [CX + 16, T + 27], [CX + 8.5, T + 27]]), { fill: C.blazerShade }), undefined, `clip-path="url(#${id})"`));
  if (back) {
    s.push(path(`M${CX} ${T + 3}V${T + 25.5}`, { stroke: C.blazerShade, sw: 1.3 }));
    s.push(path(`M${CX} ${T + 20}L${CX + 2} ${T + 25.5}`, { stroke: INK, sw: 1 }));
    // Collar band at the neck.
    s.push(path(`M${CX - 7} ${T - 0.5}Q${CX} ${T + 3} ${CX + 7} ${T - 0.5}`, { stroke: C.blazerLight, sw: 2.4 }));
    s.push(path(poly(body), { stroke: INK, sw: OUT }));
    return s.join('');
  }
  // Shirt in the V, then the tie (clipped to the V).
  const vee: Pt[] = [[CX - 5, T - 1.6], [CX + 5, T - 1.6], [CX, T + 15]];
  s.push(path(poly(vee), { fill: C.shirt }));
  if (o.tie) {
    s.push(`<defs><clipPath id="kitVee"><path d="${poly(vee)}"/></clipPath></defs>`);
    s.push(
      group(
        path(poly([[CX - 1.4, T + 3], [CX + 1.4, T + 3], [CX + 3, T + 14], [CX, T + 17], [CX - 3, T + 14]]), { fill: `url(${STRIPES})`, stroke: INK, sw: 1.1 }),
        undefined,
        'clip-path="url(#kitVee)"'
      )
    );
    s.push(path(poly([[CX - 2.2, T - 0.4], [CX + 2.2, T - 0.4], [CX + 1.4, T + 3.2], [CX - 1.4, T + 3.2]]), { fill: C.red, stroke: INK, sw: 1.1 }));
  } else {
    s.push(circle(CX, T + 3.5, 0.6, { fill: C.shirtShade }));
  }
  // Lapels, notched.
  s.push(path(poly([[CX - 5, T - 1.6], [CX - 9.5, T + 1.4], [CX - 7, T + 4.6], [CX - 8.6, T + 6.6], [CX - 0.6, T + 15.4]]), { fill: C.blazerLight, stroke: INK, sw: 1.3 }));
  s.push(path(poly([[CX + 5, T - 1.6], [CX + 9.5, T + 1.4], [CX + 7, T + 4.6], [CX + 8.6, T + 6.6], [CX + 0.6, T + 15.4]]), { fill: mix(C.blazerLight, C.blazerShade, 0.5), stroke: INK, sw: 1.3 }));
  // White collar points over the lapels.
  s.push(path(poly([[CX - 0.3, T + 0.6], [CX - 5, T - 2.2], [CX - 3.6, T + 3.6]]), { fill: C.shirt, stroke: INK, sw: 1.1 }));
  s.push(path(poly([[CX + 0.3, T + 0.6], [CX + 5, T - 2.2], [CX + 3.6, T + 3.6]]), { fill: C.shirtShade, stroke: INK, sw: 1.1 }));
  // Buttons, pockets and the school badge: a yellow sun on a red shield.
  for (const y of [18, 22.5]) s.push(circle(CX + 0.6, T + y, 1.1, { fill: C.gold, stroke: INK, sw: 0.7 }));
  s.push(path(`M${CX - 12} ${T + 19.5}h6.5M${CX + 6} ${T + 19.5}h6`, { stroke: INK, sw: 1.1 }));
  s.push(path(`M${CX + 3.6} ${T + 16}h7`, { stroke: INK, sw: 1 }));
  s.push(
    group(
      [
        path('M-3.2 -3.6H3.2V0Q3.2 3.2 0 4.4Q-3.2 3.2 -3.2 0Z', { fill: C.red, stroke: INK, sw: 1 }),
        circle(0, -0.2, 1.5, { fill: C.yellow }),
        path('M0 -2.8V-2.1M-2.3 -0.2H-1.6M1.6 -0.2H2.3M-1.6 -1.9L-1.1 -1.4M1.6 -1.9L1.1 -1.4M-1.6 1.5L-1.1 1M1.6 1.5L1.1 1', { stroke: C.yellow, sw: 0.7 }),
      ],
      `translate(${CX + 6.9} ${(T + 12).toFixed(1)})`
    )
  );
  s.push(path(poly(body), { stroke: INK, sw: OUT }));
  return s.join('');
}

function blazerSide(o: KitOpts, r: KitRig): string {
  const T = r.hipY - 24 - r.breath * 0.7;
  const body: Pt[] = [[CX - 6.5, T + 0.5], [CX + 2, T - 1.8], [CX + 7.6, T + 1.6], [CX + 9.4, T + 12], [CX + 9, T + 25.5], [CX - 8.6, T + 25.5], [CX - 9, T + 12]];
  const s: string[] = [`<defs><clipPath id="kitBlzS"><path d="${poly(body)}"/></clipPath></defs>`];
  s.push(path(poly(body), { fill: C.blazer }));
  s.push(group(path(poly([[CX - 12, T - 3], [CX - 3, T - 3], [CX - 4, T + 27], [CX - 12, T + 27]]), { fill: C.blazerShade }), undefined, 'clip-path="url(#kitBlzS)"'));
  // Shirt front and tie peeking out at the chest.
  s.push(path(poly([[CX + 4, T - 1], [CX + 7.6, T + 1.6], [CX + 8.6, T + 10], [CX + 6.4, T + 9]]), { fill: C.shirt, stroke: INK, sw: 1 }));
  if (o.tie) s.push(path(poly([[CX + 6.2, T + 1.5], [CX + 8, T + 2], [CX + 8.8, T + 10.5], [CX + 7.2, T + 11]]), { fill: `url(${STRIPES})`, stroke: INK, sw: 1 }));
  s.push(path(poly([[CX + 3, T - 1.2], [CX + 7, T + 1.4], [CX + 5, T + 4]]), { fill: C.shirt, stroke: INK, sw: 1 }));
  s.push(path(`M${CX + 4.4} ${T + 4}L${CX + 6.6} ${T + 13}`, { stroke: INK, sw: 1.1 }));
  s.push(path(`M${CX + 1} ${T + 19.5}h7`, { stroke: INK, sw: 1.1 }));
  s.push(path(poly(body), { stroke: INK, sw: OUT }));
  return s.join('');
}

/** Grandma's scarf: wrapped once round the neck, two long fringed ends. */
function scarfFront(r: KitRig, back: boolean): string {
  const T = r.hipY - 24 - r.breath * 0.7;
  const sw = r.sway * 1.4;
  const fill = `url(${STRIPES})`;
  if (back) {
    return path(smoothClosed([[CX - 11, T - 1.5], [CX, T - 0.5], [CX + 11, T - 1.5], [CX + 12.5, T + 2.5], [CX, T + 4.8], [CX - 12.5, T + 2.5]]), { fill, stroke: INK, sw: 1.6 });
  }
  const fringe = (x0: number, x1: number, y: number) =>
    [0, 1, 2, 3].map((i) => {
      const x = x0 + ((x1 - x0) * (i + 0.5)) / 4;
      return path(`M${x.toFixed(1)} ${y.toFixed(1)}v2.4`, { stroke: i % 2 ? C.yellow : C.red, sw: 1.1 });
    }).join('');
  const endA: Pt[] = [[CX - 7.6, T + 1], [CX - 1.8, T + 1.5], [CX - 2.8 + sw, T + 22], [CX - 8.8 + sw, T + 21.4]];
  const endB: Pt[] = [[CX - 2.4, T + 2], [CX + 3.4, T + 1.6], [CX + 3.6 + sw * 0.7, T + 18.4], [CX - 2 + sw * 0.7, T + 18.8]];
  return (
    fringe(CX - 8.8 + sw, CX - 2.8 + sw, T + 21.6) +
    path(poly(endA), { fill, stroke: INK, sw: 1.4 }) +
    fringe(CX - 2 + sw * 0.7, CX + 3.6 + sw * 0.7, T + 18.6) +
    path(poly(endB), { fill, stroke: INK, sw: 1.4 }) +
    path(smoothClosed([[CX - 9.5, T - 2.6], [CX, T - 1.4], [CX + 9.5, T - 2.6], [CX + 10.4, T + 1.4], [CX, T + 4], [CX - 10.4, T + 1.4]]), { fill, stroke: INK, sw: 1.6 }) +
    // The knot.
    path(smoothClosed([[CX - 5, T + 0.2], [CX + 0.4, T - 0.2], [CX + 1, T + 4.2], [CX - 4.6, T + 4.6]]), { fill, stroke: INK, sw: 1.3 })
  );
}

function scarfSide(r: KitRig): string {
  const T = r.hipY - 24 - r.breath * 0.7;
  const fill = `url(${STRIPES})`;
  // The end trails a little behind when she runs.
  const a = -r.sway * 0.12 - (r.sway !== 0 ? 0.12 : 0);
  const top: Pt = [CX + 6, T + 1];
  const tip = step(top, 18, a);
  const n = [Math.cos(a) * 2.6, -Math.sin(a) * 2.6];
  const end: Pt[] = [[top[0] - n[0], top[1] - n[1]], [top[0] + n[0], top[1] + n[1]], [tip[0] + n[0], tip[1] + n[1]], [tip[0] - n[0], tip[1] - n[1]]];
  return (
    path(poly(end), { fill, stroke: INK, sw: 1.4 }) +
    path(`M${(tip[0] - 1.5).toFixed(1)} ${tip[1].toFixed(1)}v2.4M${(tip[0] + 1).toFixed(1)} ${tip[1].toFixed(1)}v2.4`, { stroke: C.red, sw: 1.1 }) +
    path(smoothClosed([[CX - 6.5, T - 2.4], [CX + 2, T - 3.4], [CX + 8.6, T - 1], [CX + 8.2, T + 2.6], [CX - 1, T + 3.4], [CX - 7, T + 2.2]]), { fill, stroke: INK, sw: 1.6 })
  );
}

// ---- whole figure -----------------------------------------------------------------------

function kitFront(o: KitOpts, r: KitRig, back: boolean): string {
  const s: string[] = [];
  if (o.tie || o.scarf) s.push(`<defs>${stripeDefs()}</defs>`);
  const T = r.hipY - 24 - r.breath * 0.7;
  const hx = CX;
  const hy = T - 18.5 + r.headDy;
  const head = (inner: string) => group(inner, `translate(${hx} ${hy.toFixed(1)}) rotate(${r.tilt.toFixed(1)})`);
  if (!back) s.push(group(hairCloud(hx, hy + r.hairDy, CLOUD_FRONT), `rotate(${(r.tilt * 0.6).toFixed(1)} ${hx} ${hy.toFixed(1)})`));
  // Wearer's right sock red, left yellow (from behind they swap sides).
  const [lft, rgt] = r.legs;
  s.push(back ? leg(lft, C.yellow, C.red) : leg(lft, C.red, C.yellow));
  s.push(back ? leg(rgt, C.red, C.yellow) : leg(rgt, C.yellow, C.red));
  s.push(shoeFront(lft.ankle, lft.lift, -1, back), shoeFront(rgt.ankle, rgt.lift, 1, back));
  s.push(skirtFront(r));
  // A short neck under the chin.
  s.push(limb([[CX, T - 4], [CX, T + 1]], 7, [back ? C.skin : C.skinShade]));
  s.push(blazerFront(o, r, back));
  if (o.scarf) s.push(scarfFront(r, back));
  s.push(arm(r.arms[0]), arm(r.arms[1], false, !back && r.arms[1].hand[1] < r.arms[1].elbow[1]));
  if (back) {
    s.push(group(hairCloud(hx, hy + r.hairDy, CLOUD_BACK, true), `rotate(${(-r.tilt * 0.6).toFixed(1)} ${hx} ${hy.toFixed(1)})`));
  } else {
    s.push(head(faceFront(r)));
  }
  return s.join('');
}

function kitSide(o: KitOpts, r: KitRig): string {
  const s: string[] = [];
  if (o.tie || o.scarf) s.push(`<defs>${stripeDefs()}</defs>`);
  const T = r.hipY - 24 - r.breath * 0.7;
  const [farArm, nearArm] = r.arms;
  const [farLeg, nearLeg] = r.legs;
  const hx = CX + 1;
  const hy = T - 18.5 + r.headDy;
  s.push(group(hairCloud(hx, hy + r.hairDy, CLOUD_SIDE), `rotate(${(r.tilt * 0.6).toFixed(1)} ${hx} ${hy.toFixed(1)})`));
  s.push(arm(farArm, true));
  s.push(leg(farLeg, C.red, C.yellow, true), shoeSide(farLeg.ankle, farLeg.footRot, true));
  s.push(leg(nearLeg, C.yellow, C.red), shoeSide(nearLeg.ankle, nearLeg.footRot, false));
  s.push(skirtSide(r));
  s.push(limb([[CX + 1, T - 4], [CX + 1, T + 1]], 7, [C.skinShade]));
  s.push(blazerSide(o, r));
  if (o.scarf) s.push(scarfSide(r));
  s.push(arm(nearArm, false, r.arms[1].hand[1] < r.arms[1].elbow[1]));
  s.push(group(faceSide(r), `translate(${hx} ${hy.toFixed(1)}) rotate(${r.tilt.toFixed(1)})`));
  return s.join('');
}

function kitDraw(o: KitOpts) {
  return (variant: ActorVariant, pose: string, f: number): string => {
    const p: ActorPose = pose === 'walk' || pose === 'talk' ? pose : 'idle';
    return variant === 'side' ? kitSide(o, sideRig(p, f)) : kitFront(o, frontRig(p, f), variant === 'back');
  };
}

const kitAsset = (key: string, o: KitOpts): SvgActorAsset => ({ key, width: KIT_W, height: KIT_H, poses: KIT_POSES, draw: kitDraw(o) });

/** Kit Plum, the player: four texture sets from one drawing — plain, with the
 *  tie, with the scarf, with both (`ACTORS.player.textureSet` picks one). */
export const KIT_CAST: SvgActorAsset[] = [
  kitAsset('kit', { tie: false, scarf: false }),
  kitAsset('kit-tie', { tie: true, scarf: false }),
  kitAsset('kit-scarf', { tie: false, scarf: true }),
  kitAsset('kit-tie-scarf', { tie: true, scarf: true }),
];

