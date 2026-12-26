import type { ActorVariant, SvgActorAsset } from '../../../engine/types';
import { INK, circle, ellipse, group, path, poly, type Pt } from '../../../game/art/toon';
import { KIT_BASE_SCALE, KIT_H, KIT_HAIR, KIT_HAIR_TOP, KIT_W } from './kit';
import { RIDER_SCALE, grandpaRider, type RiderFrame } from './grandpa';

/**
 * Peanut, the baby elephant from Grandpa's GROW-A-PET capsule: chubby, grey,
 * cel-shaded, huge pink ears, enormous shiny black eyes with two highlights,
 * a tuft of dark hair, a short curly trunk and a tiny tail. One parametric
 * drawing in "design units" (Peanut standing is ~72 units tall, ground at
 * y = 0, body centred on x = 0), scaled to his three sizes:
 *  - `peanut`: tiny, ~30 px tall (hamster-sized, on floors and desks);
 *  - `peanutonkit`: the tiny one sitting on Kit's hair, in a frame exactly as
 *    big as Kit's (placed at her feet with her baseScale);
 *  - `peanutcat`: as big as a cat, ~75 px.
 * Line weights are set per size (in screen px), so the tiny one stays as
 * boldly inked as the big one.
 *
 * No ids anywhere in the markup (cel shading is a shrunken, offset copy of
 * each shape, not a clip path), so rooms can reuse the drawing: e.g.
 * `group(PEANUT_CAT.draw('side', 'idle', 0), 'translate(x y) scale(s)')`
 * — the frame's (0,0) is its top left, the feet stand at the bottom centre.
 * `peanutFigure()` draws him directly in design units for bigger art.
 */

const P = {
  grey: '#9aa3ad',
  shade: '#6f7882',
  light: '#c5ccd4',
  shine: '#eef2f6',
  ear: '#f4a6b8',
  earShade: '#d9809a',
  eye: '#1a1321',
  eyeRim: '#45394f',
  tuft: '#3a3142',
  nail: '#f2e6cc',
  pad: '#c7a9a4',
  mouth: '#5a1a2c',
  tongue: '#ef6f88',
  cheek: '#f58ea5',
  puff: '#e3dccf',
  puffShade: '#bdb3a4',
  coin: '#f4f7fa',
  coinShade: '#8593a6',
  spark: '#fff7c4',
};
const DUST = {
  grey: '#3e383d',
  shade: '#2a252b',
  light: '#575056',
  ear: '#6e5560',
  earShade: '#4d3c45',
  tuft: '#1e1a20',
};

type View = 'front' | 'side' | 'back';
type Eyes = 'open' | 'blink' | 'squeeze' | 'happy' | 'half' | 'white' | 'whiteShut' | 'stern';
type Mouth = 'smile' | 'open' | 'o' | 'grin' | 'firm';

/** One frame of Peanut, in design units. */
export interface PeanutFrame {
  /** Seated on his bottom (`coin`, riding on Kit). */
  sit: boolean;
  /** Body offset (negative = up). */
  bob: number;
  head: { dx: number; dy: number; tilt: number };
  /** Ear flap, degrees outward/back; earScale spreads them. */
  ear: number;
  earScale: number;
  /** Trunk centreline in head-local coordinates (side view: facing right). */
  trunk: Pt[];
  /** Trunk width at the base and at the tip. */
  trunkW?: [number, number];
  /** A trumpet's bell at the tip (toot). */
  bell?: boolean;
  /** From behind: the trunk is raised, so it shows past the head. */
  trunkUp?: boolean;
  /** The tuft's lean (a twitch). */
  tuft?: number;
  mouth: Mouth;
  eyes: Eyes;
  /** Pupil/eye direction, -1..1. */
  look: number;
  /** Leg swing, -1..1: side [farBack, farFront, nearBack, nearFront],
   *  front/back [backLeft, backRight, frontLeft, frontRight]. */
  legs: number[];
  /** Tail wag, -1..1. */
  tail: number;
  dusty?: boolean;
  /** Extra art over everything, in body coordinates (puffs, sparkles…). */
  extra?: (view: View) => string;
  /** Extra art behind him (ripples round his feet seen from behind…). */
  under?: (view: View) => string;
  /** Sitting: the front legs raised (degrees, `slide`). */
  frontUp?: number;
  /** The whole figure leans back (-) or forward (+), degrees, about his feet. */
  lean?: number;
  /** Art riding on his head, in head-local units (Grandpa). */
  rider?: string;
  /** Front/back: the ears blown back — squeezed to this share of their
   *  width (`slide`). */
  earFlat?: number;
  /** Chapter 5: Kit's red and yellow scarf round his neck; its ends swing by
   *  this much (-1..1, 0 at rest). */
  scarf?: number;
  /** The whole figure lifted (design units), so nothing dips under the
   *  ground line (`slide` leans back about his feet). */
  rise?: number;
}

interface Ink {
  /** Stroke-width multiplier (design units per "1 px at cat size"). */
  lw: number;
  detail: boolean;
}

const f1 = (v: number): string => (Math.round(v * 10) / 10).toString();
const about = (x: number, y: number, k: number): string => `translate(${f1(x)} ${f1(y)}) scale(${k}) translate(${f1(-x)} ${f1(-y)})`;
const rot = (deg: number, x: number, y: number): string => `rotate(${f1(deg)} ${f1(x)} ${f1(y)})`;

function smooth(p: Pt[]): string {
  const m = p.length;
  let d = `M${f1(p[0][0])} ${f1(p[0][1])}`;
  for (let i = 0; i < m; i++) {
    const p0 = p[(i - 1 + m) % m];
    const p1 = p[i];
    const p2 = p[(i + 1) % m];
    const p3 = p[(i + 2) % m];
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d + 'Z';
}

const ellD = (cx: number, cy: number, rx: number, ry: number): string =>
  `M${f1(cx - rx)} ${f1(cy)}A${f1(rx)} ${f1(ry)} 0 1 0 ${f1(cx + rx)} ${f1(cy)}A${f1(rx)} ${f1(ry)} 0 1 0 ${f1(cx - rx)} ${f1(cy)}Z`;

/** A cel-shaded shape: shade fill, a lit copy shrunk towards the upper left,
 *  then the ink line. */
function shaded(d: string, fill: string, shadeC: string, ax: number, ay: number, k: number, sw: number): string {
  return path(d, { fill: shadeC }) + group(path(d, { fill }), about(ax, ay, k)) + path(d, { stroke: INK, sw });
}

// ---- trunk ------------------------------------------------------------------------------

function cr(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const t2 = t * t;
  const t3 = t2 * t;
  const c = (a: number, b: number, c2: number, d: number) => 0.5 * (2 * b + (-a + c2) * t + (2 * a - 5 * b + 4 * c2 - d) * t2 + (-a + 3 * b - 3 * c2 + d) * t3);
  return [c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])];
}

function sample(pts: Pt[], per = 5): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < per; j++) out.push(cr(p0, pts[i], pts[i + 1], p3, j / per));
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function trunk(fr: PeanutFrame, col: typeof P, X: Ink): string {
  // The tiny one gets a fatter trunk, or the ink swallows it.
  const tw = X.detail ? 1 : 1.22;
  const [w0, w1] = (fr.trunkW ?? [9.6, 4.2]).map((w) => w * tw);
  const c = sample(fr.trunk);
  const n = c.length;
  const left: Pt[] = [];
  const right: Pt[] = [];
  const nor: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = c[Math.max(0, i - 1)];
    const b = c[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    const w = (w0 + (w1 - w0) * (i / (n - 1)) ** 0.8) / 2;
    nor.push([-dy / l, dx / l]);
    left.push([c[i][0] - (dy / l) * w, c[i][1] + (dx / l) * w]);
    right.push([c[i][0] + (dy / l) * w, c[i][1] - (dx / l) * w]);
  }
  // Round cap at the tip.
  const tip = c[n - 1];
  const [tnx, tny] = nor[n - 1];
  const cap: Pt[] = [];
  for (let k = 1; k < 6; k++) {
    const a = (k / 6) * Math.PI;
    // From the left side round the front to the right side.
    const fx = tny; // forward direction = rotate normal by -90°
    const fy = -tnx;
    cap.push([tip[0] + (tnx * Math.cos(a) + fx * Math.sin(a)) * (w1 / 2), tip[1] + (tny * Math.cos(a) + fy * Math.sin(a)) * (w1 / 2)]);
  }
  const outline = [...left, ...cap, ...right.reverse()];
  const d = poly(outline);
  // The base melts into the face: no ink across it.
  const inkD = poly(outline.slice(1, -1), false);
  const s: string[] = [path(d, { fill: col.grey })];
  // Shade along the side facing down/right.
  const sideL = nor.reduce((acc, [x, y]) => acc + x + y, 0) > 0;
  const shadeLine = c.map((p, i) => {
    const w = (w0 + (w1 - w0) * (i / (n - 1)) ** 0.8) / 2;
    const k = sideL ? 0.5 : -0.5;
    return [p[0] + nor[i][0] * w * k, p[1] + nor[i][1] * w * k] as Pt;
  });
  s.push(path(poly(shadeLine.slice(0, n - 1), false), { stroke: col.shade, sw: w1 * 0.55 }));
  if (X.detail || w0 > 6) {
    // Wrinkles across the trunk.
    for (const t of [0.3, 0.45, 0.6, 0.75]) {
      const i = Math.round(t * (n - 1));
      const w = (w0 + (w1 - w0) * (i / (n - 1)) ** 0.8) / 2;
      const a: Pt = [c[i][0] + nor[i][0] * w * 0.8, c[i][1] + nor[i][1] * w * 0.8];
      const b: Pt = [c[i][0] - nor[i][0] * w * 0.8, c[i][1] - nor[i][1] * w * 0.8];
      const fwd: Pt = [c[Math.min(n - 1, i + 1)][0] - c[i][0], c[Math.min(n - 1, i + 1)][1] - c[i][1]];
      s.push(path(`M${f1(a[0])} ${f1(a[1])}Q${f1(c[i][0] + fwd[0] * 1.2)} ${f1(c[i][1] + fwd[1] * 1.2)} ${f1(b[0])} ${f1(b[1])}`, { stroke: col.shade, sw: 0.9 * X.lw }));
    }
  }
  s.push(path(inkD, { stroke: INK, sw: 2.2 * X.lw }));
  if (fr.bell) {
    // The trumpet: a flared rim and the dark opening.
    const fx = tny;
    const fy = -tnx;
    const bx = tip[0] + fx * 1.5;
    const by = tip[1] + fy * 1.5;
    const ang = (Math.atan2(fy, fx) * 180) / Math.PI;
    s.push(group(ellipse(0, 0, 1.8, w1 * 0.95, { fill: col.grey, stroke: INK, sw: 1.8 * X.lw }) + ellipse(0.4, 0, 0.9, w1 * 0.55, { fill: P.eye }), `translate(${f1(bx)} ${f1(by)}) rotate(${f1(ang)})`));
  } else {
    // Nostrils at the tip.
    s.push(circle(tip[0] + tny * 0.6, tip[1] - tnx * 0.6, w1 * 0.2, { fill: INK }));
  }
  return s.join('');
}

// ---- head -------------------------------------------------------------------------------

function eye(x: number, y: number, rx: number, ry: number, e: Eyes, look: number, X: Ink, col: typeof P, inner = 1): string {
  const sw = 1.5 * X.lw;
  switch (e) {
    case 'blink':
      return path(`M${x - rx} ${y + 0.5}Q${x} ${y + ry * 0.75} ${x + rx} ${y + 0.5}`, { stroke: INK, sw: 1.8 * X.lw });
    case 'happy':
      return path(`M${x - rx} ${y + 1.5}Q${x} ${y - ry * 0.75} ${x + rx} ${y + 1.5}`, { stroke: INK, sw: 1.9 * X.lw });
    case 'squeeze':
      return path(`M${x - rx * 0.9} ${y - ry * 0.55}L${x + rx * 0.6} ${y}L${x - rx * 0.9} ${y + ry * 0.55}`, { stroke: INK, sw: 1.9 * X.lw });
    case 'white':
    case 'whiteShut':
      if (e === 'whiteShut') return path(`M${x - rx} ${y}Q${x} ${y + ry * 0.5} ${x + rx} ${y}`, { stroke: '#f4f0e8', sw: 1.6 * X.lw });
      return ellipse(x, y, rx * 0.95, ry * 0.95, { fill: '#f7f3ea' }) + circle(x + look * rx * 0.25, y + 0.5, rx * 0.38, { fill: INK });
    default: {
      const s: string[] = [];
      s.push(ellipse(x, y, rx, ry, { fill: P.eye, stroke: INK, sw }));
      // A gloss at the bottom, two highlights at the top.
      s.push(path(`M${f1(x - rx * 0.7)} ${f1(y + ry * 0.35)}Q${f1(x)} ${f1(y + ry * 1.02)} ${f1(x + rx * 0.7)} ${f1(y + ry * 0.35)}Q${f1(x)} ${f1(y + ry * 0.72)} ${f1(x - rx * 0.7)} ${f1(y + ry * 0.35)}Z`, { fill: P.eyeRim }));
      const lx = x + look * rx * 0.2;
      s.push(ellipse(lx - rx * 0.32, y - ry * 0.4, rx * 0.36, ry * 0.3, { fill: '#ffffff' }));
      s.push(circle(lx + rx * 0.38, y + ry * 0.12, rx * 0.17, { fill: '#ffffff' }));
      if (e === 'half') s.push(path(`M${f1(x - rx * 1.05)} ${f1(y - 0.5)}A${f1(rx * 1.05)} ${f1(ry * 1.05)} 0 0 1 ${f1(x + rx * 1.05)} ${f1(y - 0.5)}Z`, { fill: col.grey, stroke: INK, sw }));
      if (e === 'stern') {
        // A lid and a heavy brow slanting down to the nose (`inner` side).
        const a: Pt = [x - inner * rx * 1.08, y - ry * 0.72];
        const b: Pt = [x + inner * rx * 1.08, y - ry * 0.02];
        s.push(path(`M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}Q${f1(x + inner * rx * 0.5)} ${f1(y - ry * 1.5)} ${f1(a[0])} ${f1(a[1])}Z`, { fill: col.grey, stroke: INK, sw }));
        s.push(path(`M${f1(a[0] - inner)} ${f1(a[1] - 0.6)}L${f1(b[0] + inner)} ${f1(b[1] - 0.6)}`, { stroke: INK, sw: 2.6 * X.lw }));
      }
      return s.join('');
    }
  }
}

function tuft(x: number, y: number, X: Ink, col: typeof P, lean = 0): string {
  const strands = [
    `M${x - 1} ${y + 2}Q${x - 4 + lean} ${y - 4} ${x - 6 + lean} ${y - 4.5}`,
    `M${x} ${y + 2}Q${x + 0.5 + lean} ${y - 6} ${x + 3 + lean} ${y - 7.5}`,
    `M${x + 1} ${y + 2}Q${x + 4 + lean} ${y - 3} ${x + 6.5 + lean} ${y - 2.5}`,
  ];
  return strands.map((d) => path(d, { stroke: INK, sw: 3.6 * X.lw })).join('') + strands.map((d) => path(d, { stroke: col.tuft, sw: 1.6 * X.lw })).join('');
}

function mouthAt(x: number, y: number, m: Mouth, X: Ink, wide: number): string {
  if (m === 'firm') return path(`M${x - wide * 0.8} ${y + wide * 0.45}Q${x} ${y + wide * 0.05} ${x + wide * 0.8} ${y + wide * 0.45}`, { stroke: INK, sw: 1.7 * X.lw });
  if (m === 'smile') return path(`M${x - wide} ${y}Q${x} ${y + wide * 0.7} ${x + wide} ${y - 0.3}`, { stroke: INK, sw: 1.5 * X.lw });
  const h = m === 'o' ? wide * 0.9 : m === 'grin' ? wide * 0.6 : wide * 1.05;
  const w = m === 'o' ? wide * 0.6 : wide;
  return (
    path(`M${f1(x - w)} ${y}Q${x} ${f1(y + 1)} ${f1(x + w)} ${y}Q${f1(x + w * 0.7)} ${f1(y + h)} ${x} ${f1(y + h)}Q${f1(x - w * 0.7)} ${f1(y + h)} ${f1(x - w)} ${y}Z`, { fill: P.mouth, stroke: INK, sw: 1.3 * X.lw }) +
    (m === 'o' ? '' : ellipse(x, y + h * 0.7, w * 0.5, h * 0.22, { fill: P.tongue }))
  );
}

const EAR_SIDE: Pt[] = [[0.5, -11.5], [-6.5, -15.5], [-15, -11.5], [-19, -1.5], [-15.5, 9], [-7.5, 13.5], [-0.5, 10.5], [1.4, 0]];
const EAR_FRONT: Pt[] = [[-11, -13], [-21, -18], [-31.5, -12.5], [-34.5, 0], [-30.5, 11.5], [-21, 16.5], [-12.5, 10.5], [-14, -1]];

function earShape(pts: Pt[], inner: boolean, col: typeof P, X: Ink, cx: number, cy: number): string {
  const d = smooth(pts);
  let s = shaded(d, col.grey, col.shade, cx - 6, cy - 7, 0.9, 2.2 * X.lw);
  if (inner) {
    s += group(path(d, { fill: col.earShade }), about(cx, cy, 0.72));
    s += group(path(d, { fill: col.ear }), about(cx - 1.5, cy - 2, 0.62));
  }
  return s;
}

function headSide(fr: PeanutFrame, col: typeof P, X: Ink): string {
  const s: string[] = [];
  const head = ellD(0, 0, 19, 18.4);
  s.push(shaded(head, col.grey, col.shade, -8, -9, 0.86, 2.2 * X.lw));
  // Wet shine on the crown.
  s.push(path('M-11 -9Q-6 -16 3 -16.5', { stroke: P.shine, sw: 2.2 * X.lw, opacity: fr.dusty ? 0 : 0.75 }));
  s.push(tuft(-1, -18, X, col, fr.tuft ?? 1));
  // The big ear lies against the back of the head, well behind the eye.
  s.push(group(group(earShape(EAR_SIDE, true, col, X, -8.5, -1), 'translate(-3.4 0)'), `${rot(-fr.ear, -2.9, -2)} ${about(-2.9, -2, fr.earScale)}`));
  if (!fr.dusty) s.push(ellipse(8.4, 9, 3.6, 2.2, { fill: P.cheek, opacity: 0.55 }));
  s.push(mouthAt(12.8, 9.6, fr.mouth, X, 3));
  s.push(trunk(fr, col, X));
  // The eye is as enormous as from the front: a tall oval from the brow
  // down to the trunk's root.
  s.push(eye(8.4, -4.4, 7.4, 9.6, fr.eyes, fr.look, X, col));
  return s.join('');
}

/** Squeeze an ear sideways about its root (blown back, seen head-on). */
const flat = (fr: PeanutFrame, x: number, y: number): string => (fr.earFlat ? ` translate(${f1(x)} ${f1(y)}) scale(${fr.earFlat} 1) translate(${f1(-x)} ${f1(-y)})` : '');

function headFront(fr: PeanutFrame, col: typeof P, X: Ink): string {
  const s: string[] = [];
  const sc = fr.earScale;
  s.push(group(earShape(EAR_FRONT, true, col, X, -23, -1), `${rot(fr.ear, -13, -2)} ${about(-13, -2, sc)}${flat(fr, -13, -2)}`));
  s.push(group(group(earShape(EAR_FRONT, true, col, X, -23, -1), 'scale(-1 1)'), `${rot(-fr.ear, 13, -2)} ${about(13, -2, sc)}${flat(fr, 13, -2)}`));
  const head = ellD(0, 0, 19.5, 18.6);
  s.push(shaded(head, col.grey, col.shade, -8, -9, 0.86, 2.2 * X.lw));
  s.push(path('M-12 -9Q-7 -16 1 -17', { stroke: P.shine, sw: 2.2 * X.lw, opacity: fr.dusty ? 0 : 0.75 }));
  s.push(tuft(0, -18.4, X, col, fr.tuft ?? 0));
  if (!fr.dusty) {
    s.push(ellipse(-12.5, 6.5, 3.6, 2.2, { fill: P.cheek, opacity: 0.55 }));
    s.push(ellipse(12.5, 6.5, 3.6, 2.2, { fill: P.cheek, opacity: 0.55 }));
  }
  s.push(mouthAt(0, 8, fr.mouth, X, 6));
  s.push(trunk(fr, col, X));
  s.push(eye(-8, -3.5, 5.8, 7.1, fr.eyes, fr.look, X, col));
  s.push(eye(8, -3.5, 5.8, 7.1, fr.eyes, fr.look, X, col, -1));
  return s.join('');
}

/** An ear from behind: the shade-toned back, a light rim along its upper
 *  edge and a sliver of the pink front curling round the outer edge. */
function earBack(col: typeof P, X: Ink): string {
  const d = smooth(EAR_FRONT);
  return (
    path(d, { fill: col.ear }) +
    group(path(d, { fill: col.shade }), about(-11.5, -1, 0.87)) +
    path('M-13.4 -11.4Q-21 -16.4 -29.4 -11.2', { stroke: col.light, sw: 1.7 * X.lw, opacity: 0.9 }) +
    path(d, { stroke: INK, sw: 2.2 * X.lw })
  );
}

/** Cel shading for the views from behind: the lit copy shrinks further
 *  towards the upper left, so the lower right falls clearly into shade. */
function shadedBack(d: string, col: typeof P, ax: number, ay: number, sw: number): string {
  return path(d, { fill: col.shade }) + group(path(d, { fill: col.grey }), about(ax, ay, 0.78)) + path(d, { stroke: INK, sw });
}

function headBack(fr: PeanutFrame, col: typeof P, X: Ink): string {
  const s: string[] = [];
  // A raised trunk shows above the head, behind it.
  if (fr.bell || fr.trunkUp) s.push(trunk(fr, col, X));
  const head = ellD(0, 0, 19.5, 18.6);
  s.push(shadedBack(head, col, -12, -13, 2.2 * X.lw));
  s.push(path('M-12 -9Q-7 -16 1 -17', { stroke: P.shine, sw: 2.2 * X.lw, opacity: fr.dusty ? 0 : 0.6 }));
  s.push(tuft(0, -18.4, X, col, fr.tuft ?? 0));
  const sc = fr.earScale;
  for (const m of [1, -1]) {
    const e = group(earBack(col, X), m < 0 ? 'scale(-1 1)' : undefined);
    s.push(group(e, `${rot(m * fr.ear, m * -13, -2)} ${about(m * -13, -2, sc)}${flat(fr, m * -13, -2)}`));
  }
  return s.join('');
}

// ---- body -------------------------------------------------------------------------------

function legD(x: number, top: number, w: number, h: number): string {
  const r = w * 0.35;
  return `M${f1(x - w / 2)} ${f1(top)}L${f1(x - w / 2 - 0.4)} ${f1(top + h - r)}Q${f1(x - w / 2 - 0.4)} ${f1(top + h)} ${f1(x - w / 2 + r)} ${f1(top + h)}L${f1(x + w / 2 - r)} ${f1(top + h)}Q${f1(x + w / 2 + 0.4)} ${f1(top + h)} ${f1(x + w / 2 + 0.4)} ${f1(top + h - r)}L${f1(x + w / 2)} ${f1(top)}Z`;
}

/** A stubby leg standing on the ground. In the side view it swings about
 *  its top (`turn`); from the front it only lifts. */
function legAt(x: number, top: number, swing: number, col: typeof P, X: Ink, dark: boolean, nails: 'side' | 'front' | 'none', turn: boolean, w = 9.4): string {
  const lift = 2.6 * Math.max(0, swing);
  const h = -top - lift;
  const fill = dark ? col.shade : col.grey;
  const shadeC = dark ? mixHex(col.shade, INK, 0.3) : col.shade;
  let s = shaded(legD(x, top, w, h), fill, shadeC, x - w / 2, top, 0.82, 2.1 * X.lw);
  if (X.detail && nails !== 'none') {
    const y = top + h;
    const xs = nails === 'side' ? [x + 1.6, x + 4.4] : [x - 2.6, x, x + 2.6];
    for (const nx of xs) s += path(`M${f1(nx - 1.2)} ${f1(y - 0.3)}Q${f1(nx)} ${f1(y - 2.8)} ${f1(nx + 1.2)} ${f1(y - 0.3)}Z`, { fill: P.nail, stroke: INK, sw: 0.8 * X.lw });
  }
  return turn ? group(s, rot(swing * 18, x, top)) : s;
}

function mixHex(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

function tail(x: number, y: number, wag: number, col: typeof P, X: Ink, dir = -1, down = 1): string {
  const tip: Pt = [x + dir * (5 + wag * 1.5), y + 7 * down - Math.abs(wag) * 1.5];
  const mid: Pt = [x + dir * (4 + wag), y + 1.5 * down];
  const d = `M${x} ${y}Q${f1(mid[0])} ${f1(mid[1])} ${f1(tip[0])} ${f1(tip[1])}`;
  return (
    path(d, { stroke: INK, sw: 4.2 * X.lw }) +
    path(d, { stroke: col.grey, sw: 1.8 * X.lw }) +
    path(smooth([[tip[0] - 2, tip[1] - 0.5], [tip[0] + 2, tip[1] - 0.5], [tip[0] + 1.2, tip[1] + 3.2], [tip[0], tip[1] + 4.2], [tip[0] - 1.2, tip[1] + 3.2]]), { fill: col.tuft, stroke: INK, sw: 1.2 * X.lw })
  );
}

const HEAD_SIDE: Pt = [11, -37.5];
const HEAD_FRONT: Pt = [0, -37];
const SIT_SIDE: Pt = [6, -40];
const SIT_FRONT: Pt = [0, -39];

/** Kit's scarf round his neck (chapter 5): it was very, very long on Kit, on
 *  him it goes round four times. Bands of red and yellow, no pattern and no
 *  id; drawn between body and head (which hides the top roll). */
function scarfArt(view: View, sway: number, b: number, X: Ink): string {
  const RED = '#d8352a';
  const YELLOW = '#f6c632';
  const w = 4.4;
  // The ends first (behind the rolls), each a sampled centre line.
  const rolls: Pt[][] = [];
  const ends: Pt[][] = [];
  const k = sway;
  if (view === 'side') {
    // Across the neck, from behind his ears down to his chest.
    for (const [d, h] of [[15, 15], [20, 15.4], [25, 13.6]]) {
      const c: Pt = [11 - 0.61 * d, -37 + 0.79 * d];
      rolls.push([[c[0] - 0.79 * h, c[1] - 0.61 * h], [c[0] - 0.61 * 2.6, c[1] + 0.79 * 2.6], [c[0] + 0.79 * h, c[1] + 0.61 * h]]);
    }
    // One end down his chest, one down his flank (they fly back when he runs).
    ends.push([[5, -13], [6.4 - k * 3, -7], [6 - k * 6, -1.6 - Math.abs(k) * 1.6]]);
    ends.push([[-12, -25], [-17.4 - Math.abs(k) * 5, -18 - Math.abs(k) * 3], [-18.6 - Math.abs(k) * 9, -9 - Math.abs(k) * 8 - k * 2]]);
  } else {
    const back = view === 'back';
    for (const [y, h] of back ? [[-24, 14.6], [-19, 15.6]] : [[-21, 14.4], [-16, 15.6], [-11, 14]]) rolls.push([[-h, y - 2.4], [0, y + 2.2], [h, y - 2.4]]);
    const m = back ? -1 : 1;
    ends.push([[m * 8, -14], [m * (10.4 + k * 1.6), -8], [m * (10.6 + k * 3.4), -1.8]]);
    ends.push([[m * 11.6, -15], [m * (16.6 + k), -10.4], [m * (18.6 + k * 2.6), -5]]);
  }
  const line = (pts: Pt[]) => sample(pts, 8).map(([x, y]) => [x, y + b] as Pt);
  const stripes = (c: Pt[]): string => {
    let s = '';
    // Three steps of red, two of yellow: it reads as Kit's red scarf.
    for (let i = 0; i < c.length - 1; i += 5) {
      s += path(poly(c.slice(i, i + 4), false), { stroke: RED, sw: w, extra: 'style="stroke-linecap:butt"' });
      if (i + 3 < c.length - 1) s += path(poly(c.slice(i + 3, i + 6), false), { stroke: YELLOW, sw: w, extra: 'style="stroke-linecap:butt"' });
    }
    return s;
  };
  const ink = (c: Pt[]) => path(poly(c, false), { stroke: INK, sw: w + 2.4 * X.lw });
  // The fringe at an end.
  const fringe = (c: Pt[]) => {
    const t = c[c.length - 1];
    const u = c[c.length - 3];
    const l = Math.hypot(t[0] - u[0], t[1] - u[1]) || 1;
    const [dx, dy] = [(t[0] - u[0]) / l, (t[1] - u[1]) / l];
    return [-1, 0, 1].map((i) => path(`M${f1(t[0] - dy * i * 1.7)} ${f1(t[1] + dx * i * 1.7)}l${f1(dx * 3)} ${f1(dy * 3)}`, { stroke: i ? RED : YELLOW, sw: 1.3 * X.lw })).join('');
  };
  const el = ends.map(line);
  const rl = rolls.map(line);
  return el.map((c) => ink(c) + fringe(c) + stripes(c)).join('') + rl.map(ink).join('') + rl.map(stripes).join('');
}

/** Peanut in design units (ground at y = 0). */
export function peanutFigure(view: View, fr: PeanutFrame, X: Ink = { lw: 1, detail: true }): string {
  const col = fr.dusty ? { ...P, ...DUST } : P;
  const s: string[] = fr.under ? [fr.under(view)] : [];
  const b = fr.bob;
  const L = fr.legs;
  if (view === 'side') {
    if (!fr.sit) {
      s.push(legAt(-12.5, -14 + b, L[0], col, X, true, 'none', true));
      s.push(legAt(5.5, -14 + b, L[1], col, X, true, 'none', true));
      s.push(tail(-19, -22 + b, fr.tail, col, X));
      const body = ellD(-3, -18.5 + b, 18, 14);
      s.push(shaded(body, col.grey, col.shade, -10, -27 + b, 0.85, 2.2 * X.lw));
      s.push(path(`M-14 ${-25 + b}Q-8 ${-31.5 + b} 0 ${-31 + b}`, { stroke: P.shine, sw: 2 * X.lw, opacity: fr.dusty ? 0 : 0.6 }));
      s.push(legAt(-9.5, -13 + b, L[2], col, X, false, 'side', true));
      s.push(legAt(8.5, -13 + b, L[3], col, X, false, 'side', true));
      if (fr.scarf !== undefined) s.push(scarfArt(view, fr.scarf, b, X));
      const [hx, hy] = HEAD_SIDE;
      s.push(group(headSide(fr, col, X) + (fr.rider ?? ''), `translate(${f1(hx + fr.head.dx)} ${f1(hy + b + fr.head.dy)}) rotate(${fr.head.tilt})`));
    } else {
      s.push(tail(-17, -4, fr.tail, col, X, -1, 0.3));
      s.push(legAt(3, -17, 0, col, X, true, 'none', false));
      const body = smooth([[-6, -33], [4, -30], [9, -18], [7, -5], [-4, 0], [-17, -3], [-21, -14], [-16, -27]]);
      s.push(shaded(body, col.grey, col.shade, -12, -26, 0.85, 2.2 * X.lw));
      // The near hind leg folded under, foot poking forward.
      s.push(shaded(ellD(-6, -8, 9, 7.6), col.grey, col.shade, -11, -13, 0.84, 2.1 * X.lw));
      s.push(shaded(ellD(2, -3.6, 6.6, 3.8), col.grey, col.shade, -2, -6, 0.84, 2 * X.lw));
      if (X.detail) for (const nx of [6.2, 8]) s.push(path(`M${nx - 0.6} -5.2Q${nx + 1.8} -3.6 ${nx - 0.6} -2`, { fill: P.nail, stroke: INK, sw: 0.8 * X.lw }));
      s.push(fr.frontUp ? group(legAt(7, -18, 0, col, X, false, 'side', false), rot(-fr.frontUp * 1.6, 7, -18)) : legAt(7, -18, 0, col, X, false, 'side', false));
      const [hx, hy] = SIT_SIDE;
      s.push(group(headSide(fr, col, X) + (fr.rider ?? ''), `translate(${f1(hx + fr.head.dx)} ${f1(hy + fr.head.dy)}) rotate(${fr.head.tilt})`));
    }
  } else if (view === 'front') {
    if (!fr.sit) {
      s.push(legAt(-12.4, -10 + b, L[0], col, X, true, 'none', false, 8.6));
      s.push(legAt(12.4, -10 + b, L[1], col, X, true, 'none', false, 8.6));
      s.push(shaded(ellD(0, -16 + b, 17.5, 13), col.grey, col.shade, -8, -23 + b, 0.85, 2.2 * X.lw));
      s.push(legAt(-6, -11 + b, L[2], col, X, false, 'front', false, 10));
      s.push(legAt(6, -11 + b, L[3], col, X, false, 'front', false, 10));
      if (fr.scarf !== undefined) s.push(scarfArt(view, fr.scarf, b, X));
      const [hx, hy] = HEAD_FRONT;
      s.push(group(headFront(fr, col, X) + (fr.rider ?? ''), `translate(${f1(hx + fr.head.dx)} ${f1(hy + b + fr.head.dy)}) rotate(${fr.head.tilt})`));
    } else {
      s.push(shaded(ellD(0, -15, 15, 14), col.grey, col.shade, -7, -23, 0.85, 2.2 * X.lw));
      // Hind feet sticking forward: round soles with toenails.
      for (const m of [-1, 1]) {
        s.push(ellipse(m * 10.5, -4.6, 5.4, 4.8, { fill: col.grey, stroke: INK, sw: 2 * X.lw }));
        s.push(ellipse(m * 10.5, -4, 3.6, 3, { fill: fr.dusty ? col.shade : P.pad }));
        if (X.detail) for (const k of [-1, 0, 1]) s.push(circle(m * 10.5 + k * 2.6, -8.4 + Math.abs(k) * 0.8, 1, { fill: P.nail, stroke: INK, sw: 0.7 * X.lw }));
      }
      if (!fr.frontUp) {
        s.push(legAt(-4.4, -16, 0, col, X, false, 'front', false, 8.6));
        s.push(legAt(4.4, -16, 0, col, X, false, 'front', false, 8.6));
      }
      const [hx, hy] = SIT_FRONT;
      s.push(group(headFront(fr, col, X) + (fr.rider ?? ''), `translate(${f1(hx + fr.head.dx)} ${f1(hy + fr.head.dy)}) rotate(${fr.head.tilt})`));
      // Raised at us, over the hind feet: four soles to the camera ("wheee!").
      if (fr.frontUp) for (const m of [-1, 1]) s.push(raisedFoot(m * 14.6, -18.6, m, col, X, fr.dusty));
    }
  } else {
    if (!fr.sit) {
      s.push(legAt(-6, -11 + b, L[2], col, X, true, 'none', false, 10));
      s.push(legAt(6, -11 + b, L[3], col, X, true, 'none', false, 10));
      s.push(shadedBack(ellD(0, -17 + b, 17.5, 13.4), col, -11, -26 + b, 2.2 * X.lw));
      s.push(legAt(-8.6, -10 + b, L[0], col, X, false, 'none', false, 10));
      s.push(legAt(8.6, -10 + b, L[1], col, X, false, 'none', false, 10));
      if (fr.scarf !== undefined) s.push(scarfArt(view, fr.scarf, b, X));
      s.push(tail(0, -14 + b, fr.tail, col, X, fr.tail >= 0 ? 1 : -1, 1));
      const [hx, hy] = HEAD_FRONT;
      s.push(group(headBack(fr, col, X) + (fr.rider ?? ''), `translate(${f1(hx + fr.head.dx)} ${f1(hy + b + fr.head.dy)}) rotate(${fr.head.tilt})`));
    } else {
      if (fr.frontUp) {
        // His raised front feet poke out at his sides, below the ears.
        for (const m of [-1, 1]) s.push(group(legAt(m * 9, -17, 0, col, X, true, 'none', false, 8.6), rot(-m * 62, m * 9, -17)));
      }
      s.push(shadedBack(ellD(0, -15, 15, 14), col, -10, -25, 2.2 * X.lw));
      s.push(tail(0, -5, fr.tail, col, X, fr.tail >= 0 ? 1 : -1, 0.5));
      const [hx, hy] = SIT_FRONT;
      s.push(group(headBack(fr, col, X) + (fr.rider ?? ''), `translate(${f1(hx + fr.head.dx)} ${f1(hy + fr.head.dy)}) rotate(${fr.head.tilt})`));
    }
  }
  if (fr.extra) s.push(fr.extra(view));
  const out = fr.lean ? group(s.join(''), rot(fr.lean * (view === 'side' ? 1 : 0), 0, 0)) : s.join('');
  return fr.rise ? group(out, `translate(0 ${f1(-fr.rise)})`) : out;
}

/** A front foot raised towards the camera (`slide`): the stubby leg seen
 *  end-on, the pink sole and three toenails. */
function raisedFoot(x: number, y: number, m: number, col: typeof P, X: Ink, dusty?: boolean): string {
  return (
    ellipse(x - m * 1.6, y + 2.4, 5.2, 5, { fill: col.shade, stroke: INK, sw: 2 * X.lw }) +
    ellipse(x, y, 5.4, 5, { fill: col.grey, stroke: INK, sw: 2 * X.lw }) +
    ellipse(x, y + 0.6, 3.6, 3, { fill: dusty ? col.shade : P.pad }) +
    (X.detail ? [-1, 0, 1].map((k) => circle(x + k * 2.6, y - 3.8 + Math.abs(k) * 0.8, 1, { fill: P.nail, stroke: INK, sw: 0.7 * X.lw })).join('') : '')
  );
}

// ---- trunks for the poses (head-local; side faces right) ---------------------------------

const TRUNK = {
  side: {
    rest: [[15.5, 0], [21, 4], [23.2, 10], [21.6, 15.2], [18, 15.8], [17.4, 12.6]] as Pt[],
    curlUp: [[15.5, 0], [21.5, 3.5], [24, 9], [23.4, 13.8], [20, 14.2], [20.4, 11]] as Pt[],
    curlDown: [[15.5, 0], [20.6, 4.6], [22.4, 11], [21, 16.4], [17.6, 16.4], [16.6, 13.4]] as Pt[],
    up: [[15, -1], [20, -6], [22.4, -14], [22.8, -23], [22, -30]] as Pt[],
    sniff: [[15.5, 0.5], [21, 6], [24.8, 12.6], [27.6, 18.6], [30.8, 22.6]] as Pt[],
    windup: [[15.5, 0], [21, -2], [23, -8], [20.4, -12.6], [16.8, -11.4]] as Pt[],
    achoo: [[15, 0], [21.5, -3.5], [28.5, -8], [35, -13]] as Pt[],
    droop: [[15.5, 0.5], [20, 6], [21.4, 13], [20.6, 19]] as Pt[],
    coin: [[15.5, 1], [21.4, 1.8], [26.2, -1.6], [28.6, -7.4], [27.8, -12.8]] as Pt[],
    forward: [[15.5, 0.5], [22, 1.5], [28, 1], [33, -0.5]] as Pt[],
    drink: [[15.5, 1], [20.6, 7.2], [22.2, 15], [22.6, 22.5], [22.6, 29]] as Pt[],
    waveA: [[15, -1], [20.6, -5.4], [24.4, -11.6], [28.2, -16.4], [32.4, -18], [34.6, -15.6]] as Pt[],
    waveB: [[15, -1], [19.6, -6.6], [21.2, -13.6], [20, -20.4], [16.6, -24.6], [13.2, -24]] as Pt[],
  },
  front: {
    rest: [[0, -2], [0.3, 5], [0, 11], [1.8, 15.6], [5, 16.4], [7.2, 14.2]] as Pt[],
    curlUp: [[0, -2], [0.5, 4.6], [1, 10], [3.4, 13.6], [6.6, 13], [8, 10.4]] as Pt[],
    curlDown: [[0, -2], [0.2, 5.6], [-0.2, 12], [1.4, 17], [4.6, 18.4], [6.8, 16.8]] as Pt[],
    up: [[0, 0], [0.2, -6], [0.6, -13], [0.4, -21], [0, -28]] as Pt[],
    sniff: [[0, -2], [0.4, 6], [0, 14], [-0.6, 21], [-1, 27]] as Pt[],
    windup: [[0, -2], [0.6, 3.6], [4, 5], [7.6, 2.4], [8.2, -1.8]] as Pt[],
    achoo: [[0, 0], [0.4, -5], [1.4, -11], [2.6, -17]] as Pt[],
    droop: [[0, -2], [0.4, 7], [0.4, 13], [0, 19]] as Pt[],
    coin: [[0, 0], [1.2, -6.4], [4.6, -12.6], [9.4, -17.2], [13.8, -19.8]] as Pt[],
    forward: [[0, -2], [0.5, 4], [0.8, 8.4], [0.8, 12]] as Pt[],
    drink: [[0, -2], [0.3, 8], [0.2, 17], [0, 24.5], [0, 31.5]] as Pt[],
    waveA: [[0, 0], [-0.8, -7], [-4, -14.4], [-9.6, -20.4], [-16.4, -23.6], [-22.4, -23], [-24.6, -19.4]] as Pt[],
    waveB: [[0, 0], [0.8, -7], [4, -14.4], [9.6, -20.4], [16.4, -23.6], [22.4, -23], [24.6, -19.4]] as Pt[],
  },
};

type TrunkKey = keyof typeof TRUNK.side;
const trunkFor = (view: View, key: TrunkKey, dx = 0, dy = 0): Pt[] => (view === 'side' ? TRUNK.side[key] : TRUNK.front[key]).map(([x, y]) => [x + dx, y + dy] as Pt);

// ---- effects ----------------------------------------------------------------------------

/** A dust cloud (sneeze), centred at (x, y), `r` big, `t` 0..1 spreading:
 *  soft scalloped greys and khaki without ink, so it reads as dust, not as a
 *  bang; it grows and fades as it spreads. */
function dustPuff(x: number, y: number, r: number, t: number, X: Ink, seed: number, alpha: number): string {
  const k = 0.75 + t * 0.7;
  // A cluster of round billows (one group opacity, so overlaps don't darken).
  const lobes: Array<[number, number, number]> = [[0, 0, 0.56]];
  for (let i = 0; i < 6; i++) {
    const a = seed + (i / 6) * Math.PI * 2;
    lobes.push([Math.cos(a) * 0.52, Math.sin(a) * 0.4, 0.4 + ((i * 7 + seed) % 3) * 0.06]);
  }
  const blob = (dx: number, dy: number, sc: number, fill: string) =>
    lobes.map(([lx, ly, lr]) => circle(x + (lx * r + dx) * k, y + (ly * r + dy) * k, lr * r * k * sc, { fill })).join('');
  const specks: string[] = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + seed;
    const d = r * (1.05 + t * 1.1) * (0.9 + (i % 3) * 0.15);
    specks.push(circle(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, (0.8 + (i % 2) * 0.5) * X.lw, { fill: i % 2 ? '#8f8574' : P.puffShade }));
  }
  return group(
    blob(0, 0, 1, P.puffShade) + blob(-r * 0.12, -r * 0.12, 0.84, P.puff) + circle(x - r * 0.3 * k, y - r * 0.24 * k, r * 0.2 * k, { fill: '#f6f2ea' }) + specks.join(''),
    undefined,
    `opacity="${Math.round(alpha * 100) / 100}"`,
  );
}

/** Sound waves round a trumpeting trunk tip. */
function tootLines(x: number, y: number, f: number, X: Ink): string {
  const s: string[] = [];
  for (let i = 0; i < 3; i++) {
    const r = 5 + i * 3.6 + f * 1.2;
    s.push(path(`M${f1(x - r * 0.8)} ${f1(y - r * 0.35)}A${f1(r)} ${f1(r)} 0 0 1 ${f1(x + r * 0.8)} ${f1(y - r * 0.35)}`, { stroke: INK, sw: (1.8 - i * 0.3) * X.lw, opacity: 0.85 - i * 0.2 }));
  }
  return s.join('');
}

/** A four-point star (a glint popping). */
function sparkle(x: number, y: number, r: number, X: Ink): string {
  const k = r * 0.2;
  return path(`M${f1(x)} ${f1(y - r)}Q${f1(x + k)} ${f1(y - k)} ${f1(x + r)} ${f1(y)}Q${f1(x + k)} ${f1(y + k)} ${f1(x)} ${f1(y + r)}Q${f1(x - k)} ${f1(y + k)} ${f1(x - r)} ${f1(y)}Q${f1(x - k)} ${f1(y - k)} ${f1(x)} ${f1(y - r)}Z`, { fill: P.spark, stroke: INK, sw: 0.8 * X.lw });
}

/** Fifty pence: a silver heptagon, face on — a near-white face inside a
 *  steel-blue rim, a full ink line and a hard white glint, so it reads as a
 *  coin against grey elephant and any background. */
function coin50(x: number, y: number, r: number, X: Ink): string {
  const hept = (rr: number): Pt[] =>
    [...Array(7).keys()].map((i) => {
      const a = -Math.PI / 2 + (i / 7) * Math.PI * 2;
      return [x + Math.cos(a) * rr, y + Math.sin(a) * rr] as Pt;
    });
  return (
    path(poly(hept(r)), { fill: P.coinShade }) +
    path(poly(hept(r * 0.74)), { fill: P.coin }) +
    path(poly(hept(r)), { stroke: INK, sw: 1.4 * X.lw }) +
    path(`M${f1(x - r * 0.42)} ${f1(y + r * 0.05)}L${f1(x - r * 0.05)} ${f1(y - r * 0.42)}`, { stroke: '#ffffff', sw: 1.1 * X.lw })
  );
}

// ---- poses ------------------------------------------------------------------------------

const base = (view: View): PeanutFrame => ({
  sit: false,
  bob: 0,
  head: { dx: 0, dy: 0, tilt: 0 },
  ear: 0,
  earScale: 1,
  trunk: trunkFor(view, 'rest'),
  mouth: 'smile',
  eyes: 'open',
  look: view === 'side' ? 0.6 : 0,
  legs: [0, 0, 0, 0],
  tail: 0,
});

const BREATH = [0, 0, -0.5, -0.8, -0.8, -0.5, 0, 0];

function idleFrame(view: View, f: number, sit = false): PeanutFrame {
  const fr = base(view);
  fr.sit = sit;
  fr.bob = sit ? 0 : BREATH[f] * 0.6;
  fr.head.dy = BREATH[f];
  fr.eyes = f === 6 ? 'blink' : 'open';
  // An ear flap on frames 2–3, the trunk curling up and back.
  fr.ear = [0, 0, 16, 8, 0, 0, 0, 0][f];
  fr.earScale = [1, 1, 1.08, 1.04, 1, 1, 1, 1][f];
  fr.trunk = trunkFor(view, f === 3 || f === 4 ? 'curlUp' : 'rest');
  fr.tail = [0, 0.4, 0.8, 0.4, 0, -0.4, -0.8, -0.4][f];
  fr.look = (view === 'side' ? 0.6 : 0) + [0, 0, 0, 0, 0.6, 0.6, 0, 0][f];
  return fr;
}

function walkFrame(view: View, f: number, frames = 6): PeanutFrame {
  const fr = base(view);
  const ph = (f / frames) * Math.PI * 2;
  const a = Math.sin(ph);
  const b = -a;
  fr.bob = -1.4 * Math.abs(Math.cos(ph));
  fr.head.dy = fr.bob * 0.4 + 0.6 * Math.sin(ph * 2);
  fr.head.tilt = view === 'side' ? 2 * Math.sin(ph * 2) : 2.5 * a;
  // Diagonal pairs: near front with far back.
  fr.legs = view === 'side' ? [a, b, b, a] : [b, a, a, b];
  fr.ear = 8 + 7 * Math.sin(ph * 2);
  fr.trunk = trunkFor(view, Math.sin(ph * 2) > 0 ? 'curlUp' : 'rest');
  fr.tail = Math.sin(ph * 2);
  fr.mouth = 'smile';
  return fr;
}

function talkFrame(view: View, f: number, sit = false): PeanutFrame {
  const fr = base(view);
  fr.sit = sit;
  fr.mouth = (['open', 'smile', 'o', 'smile'] as Mouth[])[f];
  fr.trunk = trunkFor(view, (['curlUp', 'rest', 'curlDown', 'rest'] as TrunkKey[])[f]);
  fr.head.tilt = [3, -2, 4, 0][f];
  fr.head.dy = -[1, 0, 1, 0][f];
  fr.ear = [6, 0, 10, 2][f];
  return fr;
}

function tootFrame(view: View, f: number, sit = false): PeanutFrame {
  const fr = base(view);
  fr.sit = sit;
  fr.trunk = trunkFor(view, 'up');
  fr.trunkW = [9.6, 4.8];
  fr.bell = true;
  fr.ear = 26;
  fr.earScale = 1.16;
  fr.eyes = 'squeeze';
  fr.mouth = 'open';
  fr.head.tilt = view === 'side' ? -10 : 0;
  fr.head.dy = -1.5;
  fr.bob = sit ? 0 : -0.8;
  fr.tail = f ? 1 : -1;
  fr.legs = [0, 0, 0, 0];
  const [hx, hy] = sit ? (view === 'side' ? SIT_SIDE : SIT_FRONT) : view === 'side' ? HEAD_SIDE : HEAD_FRONT;
  fr.extra = (v) => {
    // The bell's position (head-local tip, tilted with the head).
    const tip = fr.trunk[fr.trunk.length - 1];
    const t = (fr.head.tilt * Math.PI) / 180;
    const x = hx + fr.head.dx + tip[0] * Math.cos(t) - tip[1] * Math.sin(t);
    const y = hy + fr.head.dy + fr.bob + tip[0] * Math.sin(t) + tip[1] * Math.cos(t) - 3;
    return v === 'back' && !fr.bell ? '' : tootLines(x, y, f, { lw: 1, detail: true });
  };
  return fr;
}

function sniffFrame(view: View, f: number): PeanutFrame {
  const fr = base(view);
  fr.head = { dx: view === 'side' ? 2 : 0, dy: 5, tilt: view === 'side' ? 16 : 0 };
  const w = [0, 1.6, 0, -1.6][f];
  fr.trunk = trunkFor(view, 'sniff').map(([x, y], i, arr) => [x + (view === 'side' ? w * 0.6 : w) * (i / (arr.length - 1)) ** 2, y - (view === 'side' ? Math.abs(w) * 0.5 * (i / (arr.length - 1)) : 0)] as Pt);
  fr.eyes = f % 2 ? 'half' : 'open';
  fr.look = view === 'side' ? 1 : 0;
  fr.ear = 4;
  fr.bob = 0.5;
  fr.legs = view === 'side' ? [0, 0.15, 0, -0.1] : [0, 0, 0, 0];
  fr.tail = [0.6, -0.6, 0.6, -0.6][f];
  return fr;
}

function sneezeFrame(view: View, f: number, X: Ink): PeanutFrame {
  const fr = base(view);
  const [hx, hy] = view === 'side' ? HEAD_SIDE : HEAD_FRONT;
  if (f === 0) {
    // "Ah… ah…": head back, trunk curled up, eyes squeezed.
    fr.head = { dx: view === 'side' ? -2 : 0, dy: -2, tilt: view === 'side' ? -14 : 0 };
    fr.trunk = trunkFor(view, 'windup');
    fr.eyes = 'squeeze';
    fr.mouth = 'o';
    fr.ear = -6;
  } else if (f === 1) {
    // CHOO! The trunk whips up and forward, a dust cloud bursts out.
    fr.head = { dx: view === 'side' ? 2.5 : 0, dy: 2, tilt: view === 'side' ? 6 : 0 };
    fr.trunk = trunkFor(view, 'achoo');
    fr.trunkW = [9.6, 5];
    fr.eyes = 'squeeze';
    fr.mouth = 'open';
    fr.ear = 30;
    fr.earScale = 1.15;
    fr.bob = 1;
    fr.tail = 1;
    fr.extra = (v) => {
      // Out of the trunk's tip (from behind: above his head, to the side).
      if (v === 'back') return dustPuff(hx - 6, hy - 32, 12, 0.2, X, 3, 0.95);
      const tip = fr.trunk[fr.trunk.length - 1];
      return dustPuff(hx + fr.head.dx + tip[0] + (v === 'side' ? 3 : 7), hy + fr.head.dy + tip[1] - (v === 'side' ? 7 : 12), 12, 0.2, X, 3, 0.95);
    };
  } else {
    // Dazed (held for frames 2–5, so a longer animate stays one ACHOO), the
    // cloud drifting off sideways and up, growing and fading.
    const k = (f - 2) / 3;
    fr.head = { dx: 0, dy: 1, tilt: view === 'side' ? 4 : -4 };
    fr.trunk = trunkFor(view, 'droop');
    fr.eyes = f === 4 ? 'blink' : 'half';
    fr.mouth = 'smile';
    fr.ear = 10 - k * 4;
    const t = 0.45 + k * 0.55;
    const alpha = [0.8, 0.6, 0.4, 0.2][f - 2];
    fr.extra = (v) => {
      if (v === 'back') return dustPuff(hx - 14 - k * 9, hy - 32 - k * 6, 12, t, X, 5, alpha);
      return dustPuff(hx + (v === 'side' ? 30 + k * 4 : 15 + k * 9), hy - (v === 'side' ? 22 + k * 6 : 30 + k * 6), 12, t, X, 5, alpha);
    };
  }
  return fr;
}

function dustyFrame(view: View, f: number): PeanutFrame {
  const fr = idleFrame(view, f % 2 ? 2 : 0);
  fr.dusty = true;
  fr.eyes = f === 2 ? 'whiteShut' : 'white';
  fr.look = [0, 0, 0, 0.8][f];
  fr.trunk = trunkFor(view, 'droop');
  fr.ear = [0, 4, 0, 6][f];
  fr.mouth = 'smile';
  fr.extra = () => {
    // Soot motes hanging in the air round him.
    const pts: Pt[] = [[-20, -48], [22, -56], [-26, -30], [28, -34], [-6, -64], [16, -20]];
    return pts.map(([x, y], i) => circle(x + Math.sin(f + i) * 1.5, y - f * 0.8 - (i % 3), 1 + (i % 2) * 0.6, { fill: '#4a4448', opacity: 0.8 })).join('');
  };
  return fr;
}

function coinFrame(view: View, f: number, X: Ink): PeanutFrame {
  const fr = base(view);
  fr.sit = true;
  fr.head = { dx: 0, dy: -1, tilt: view === 'side' ? -8 : 0 };
  fr.trunk = trunkFor(view, 'coin');
  fr.eyes = 'happy';
  fr.mouth = 'grin';
  fr.ear = 10;
  fr.tail = f ? 0.6 : -0.6;
  const [hx, hy] = view === 'side' ? SIT_SIDE : SIT_FRONT;
  const t = (fr.head.tilt * Math.PI) / 180;
  // Held up at the trunk's tip like a trophy, clear of his head: up and to
  // the side from the front (and from behind), out in front of his face in
  // profile.
  let at: Pt = view === 'side' ? [28.6, -19.6] : [18.6, -24.4];
  if (view === 'back') {
    // His raised trunk, seen from behind, is on the other side.
    fr.trunk = fr.trunk.map(([x, y]) => [-x, y] as Pt);
    fr.trunkUp = true;
    at = [-at[0], at[1]];
  }
  const cx = hx + at[0] * Math.cos(t) - at[1] * Math.sin(t);
  const cy = hy + fr.head.dy + at[0] * Math.sin(t) + at[1] * Math.cos(t);
  // A sparkle pops on one frame and is gone on the other.
  fr.extra = () => coin50(cx, cy, 7.4, X) + (f === 0 ? sparkle(cx + (view === 'back' ? -7.6 : 7.6), cy - 7.6, 6.4, X) : '');
  return fr;
}

/** Head-local trunk of the drink seen from behind: up past his head and
 *  over into the water in front of him (the classroom's fish tank). */
const DRINK_BACK: Pt[] = [[1, 2], [2.2, -12], [1.4, -26.6], [2.6, -40.2], [6.4, -50], [11.8, -53.6], [16.2, -51.4], [17.6, -46.8]];

function drinkFrame(view: View, f: number): PeanutFrame {
  const fr = base(view);
  if (view === 'back') {
    // From behind (facing a tank on a cupboard, as in the classroom): the
    // trunk goes up over his head and dips in; a gulp travels down it.
    fr.head = { dx: 0, dy: -1, tilt: 0 };
    fr.trunk = DRINK_BACK.map(([x, y], i) => [x + (f ? 0.6 : 0) * (i / 7), y + (f ? 0.8 : 0) * (i / 7)] as Pt);
    fr.trunkUp = true;
    fr.trunkW = [9.6, 5];
    fr.ear = f ? 12 : 4;
    fr.earScale = f ? 1.05 : 1;
    fr.tail = f ? 1 : -1;
    fr.bob = f ? -0.5 : 0;
    const [hx, hy] = HEAD_FRONT;
    const ox = hx + fr.head.dx;
    const oy = hy + fr.bob + fr.head.dy;
    fr.extra = () => {
      const c = sample(fr.trunk);
      const n = c.length;
      const tip = c[n - 1];
      // The gulp: a bulge on the trunk, high up on one frame, lower on the other.
      const i = Math.round((f ? 0.42 : 0.66) * (n - 1));
      const a = c[i - 1];
      const b = c[i + 1];
      const ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
      const gulp = group(
        ellipse(0, 0, 4.6, 5.4, { fill: P.grey, stroke: INK, sw: 1.8 }) + path('M1.6 -3.6Q3.6 0 1.6 3.6', { stroke: P.shade, sw: 1.6 }) + path('M-2.4 -2.8Q-3.4 -1 -2.8 0.8', { stroke: P.shine, sw: 1.2, opacity: 0.8 }),
        `translate(${f1(ox + c[i][0])} ${f1(oy + c[i][1])}) rotate(${f1(ang)})`,
      );
      // Ripples where the tip dips in; drops flying off on the slurp.
      const x = ox + tip[0] + 0.6;
      const y = oy + tip[1] + 1.6;
      return (
        gulp +
        ellipse(x, y, 6 + f * 1.4, 1.7 + f * 0.3, { stroke: '#7fd0f0', sw: 1.6, opacity: 0.95 }) +
        ellipse(x, y, 9.4 + f * 1.4, 2.6 + f * 0.3, { stroke: '#7fd0f0', sw: 1.1, opacity: 0.55 }) +
        (f ? circle(x - 9, y - 6, 1.3, { fill: '#9fe0fa', stroke: INK, sw: 0.6 }) + circle(x + 8, y - 8, 1, { fill: '#9fe0fa', stroke: INK, sw: 0.6 }) : circle(x + 3, y - 5, 1, { fill: '#9fe0fa', stroke: INK, sw: 0.6 }))
      );
    };
    return fr;
  }
  fr.head = { dx: view === 'side' ? 1 : 0, dy: 3, tilt: view === 'side' ? 8 : 0 };
  fr.trunk = trunkFor(view, 'drink');
  // Slurp: the trunk pumps, cheeks puff, eyes close with pleasure.
  fr.trunkW = f ? [10.6, 5] : [9.6, 4.2];
  fr.eyes = f ? 'happy' : 'half';
  fr.mouth = 'smile';
  fr.ear = f ? 10 : 2;
  fr.tail = f ? 1 : -1;
  fr.bob = f ? 0.4 : 0;
  const [hx, hy] = view === 'side' ? HEAD_SIDE : HEAD_FRONT;
  fr.extra = () => {
    // From the front and side: from a bowl or puddle on the floor.
    // Ripples where the tip dips in, and drops on the slurp.
    const tip = fr.trunk[fr.trunk.length - 1];
    const x = hx + fr.head.dx + tip[0] + (view === 'side' ? 1 : 0);
    const y = hy + fr.head.dy + tip[1];
    return (
      ellipse(x, y, 6.5 + f * 1.5, 1.6 + f * 0.4, { stroke: '#7fd0f0', sw: 1.6, opacity: 0.9 }) +
      ellipse(x, y, 10 + f * 1.5, 2.3 + f * 0.4, { stroke: '#7fd0f0', sw: 1.2, opacity: 0.55 }) +
      (f ? circle(x - 4, y - 6, 1.2, { fill: '#9fe0fa', stroke: INK, sw: 0.6 }) + circle(x + 5, y - 8, 0.9, { fill: '#9fe0fa', stroke: INK, sw: 0.6 }) : '')
    );
  };
  return fr;
}

/** Riding on Kit: sniffing, leaning forward with the trunk stretched out. */
function sniffSitFrame(view: View, f: number): PeanutFrame {
  const fr = base(view);
  fr.sit = true;
  fr.head = { dx: view === 'side' ? 3 : 0, dy: 2.5, tilt: view === 'side' ? 8 : 0 };
  const w = [0, 1.2, 0, -1.2][f];
  fr.trunk = trunkFor(view, 'forward').map(([x, y], i, arr) => [x + (view === 'side' ? 0 : w), y + (view === 'side' ? w : 0) * (i / (arr.length - 1))] as Pt);
  fr.eyes = f % 2 ? 'half' : 'open';
  fr.look = view === 'side' ? 1 : 0;
  fr.ear = [6, 12, 6, 0][f];
  fr.tuft = [0, 2, 0, -2][f] + (view === 'side' ? 1 : 0);
  if (view === 'back') {
    // From behind the trunk is hidden: the sniffing shows in his head
    // dipping forward and wagging, the ears and the tuft.
    fr.head = { dx: [0, 1, 0, -1][f], dy: [2.5, 3.5, 2.5, 3.5][f], tilt: [0, 5, 0, -5][f] };
    fr.earScale = [1, 1.05, 1, 1.05][f];
    fr.tail = [0.6, -0.6, 0.6, -0.6][f];
  }
  fr.extra = (v) => {
    if (v === 'back' || f % 2 === 0) return '';
    // "Sniff": two little air marks at the tip.
    const [hx, hy] = view === 'side' ? SIT_SIDE : SIT_FRONT;
    const tip = fr.trunk[fr.trunk.length - 1];
    const x = hx + fr.head.dx + tip[0] + (view === 'side' ? 3 : 0);
    const y = hy + fr.head.dy + tip[1] + (view === 'side' ? 0 : 4);
    return path(`M${x + 1} ${y - 3}q2 -1 3 -3M${x + 1.5} ${y + 2.5}q2 1 3 3`, { stroke: INK, sw: 1.2 });
  };
  return fr;
}

/** Chapter 4: the panic gallop — all four feet off the ground on frames
 *  1 and 3, the ears flapping, the trunk straight up, the eyes huge. */
function panicFrame(view: View, f: number, X: Ink): PeanutFrame {
  const fr = base(view);
  const air = f % 2 === 1;
  fr.bob = air ? (f === 1 ? -6 : -4.4) : 0;
  // Side legs: [farBack, farFront, nearBack, nearFront]; + swings back.
  if (view === 'side') fr.legs = f === 1 ? [1, -1, 1, -1] : f === 3 ? [-0.7, 0.7, -0.6, 0.8] : f === 0 ? [0.3, 0.2, 0.2, 0.3] : [-0.2, -0.3, -0.3, -0.2];
  else fr.legs = air ? [0.9, 0.9, 1, 1] : f === 0 ? [0.6, 0, 0, 0.6] : [0, 0.6, 0.6, 0];
  fr.ear = [34, -8, 30, -4][f];
  fr.earScale = [1.18, 1.05, 1.16, 1.04][f];
  fr.trunk = trunkFor(view, 'up');
  fr.trunkW = [9.6, 5];
  fr.eyes = 'white';
  fr.look = view === 'side' ? 0.6 : 0;
  fr.mouth = 'open';
  fr.tail = [1, -1, 1, -1][f];
  fr.tuft = [3, -3, 3, -3][f];
  fr.head = { dx: 0, dy: [1.5, -1.5, 1, -1][f], tilt: view === 'side' ? [-6, -10, -6, -10][f] : [3, -3, 3, -3][f] };
  fr.extra = (v) => {
    // Sweat drops flying off and dust kicked up behind.
    const s: string[] = [];
    const dx = v === 'side' ? -1 : 1;
    const drop = (x: number, y: number) => path(`M${f1(x)} ${f1(y - 2.6)}Q${f1(x + 1.8)} ${f1(y)} ${f1(x)} ${f1(y + 1)}Q${f1(x - 1.8)} ${f1(y)} ${f1(x)} ${f1(y - 2.6)}Z`, { fill: '#bfe8ff', stroke: INK, sw: 0.9 * X.lw });
    if (f % 2 === 0) s.push(drop(dx * 22, -58), drop(-dx * 14 + (v === 'side' ? 26 : 0), -62));
    if (v === 'side' && !air) s.push(dustPuff(-24, -7.4, 6, 0.3, X, 2 + f, 0.7));
    return s.join('');
  };
  return fr;
}

/** Chapter 4: sliding down the banister on his bottom, front legs up, the
 *  ears blown back (frame 1: trunk up, mouth open, "wheee!"). */
function slideFrame(view: View, f: number, X: Ink): PeanutFrame {
  const fr = base(view);
  fr.sit = true;
  fr.frontUp = 70;
  fr.lean = -12;
  fr.rise = view === 'side' ? 5 : 0;
  // Blown back: from the side swept up behind his head; head-on lifted and
  // squeezed narrow.
  fr.ear = view === 'side' ? 40 : 30;
  fr.earScale = view === 'side' ? 1.12 : 1;
  if (view !== 'side') fr.earFlat = 0.62;
  fr.trunk = trunkFor(view, f ? 'up' : 'forward');
  if (f) fr.trunkW = [9.6, 4.8];
  fr.mouth = f ? 'open' : 'grin';
  fr.eyes = f ? 'happy' : 'open';
  fr.tuft = view === 'side' ? -4 : 0;
  fr.head = { dx: 0, dy: 0, tilt: view === 'side' ? -6 : 0 };
  fr.tail = f ? 0.8 : -0.8;
  fr.extra = (v) => {
    const line = (d: string) => path(d, { stroke: '#ffffff', sw: 1.6 * X.lw, opacity: 0.85 });
    // Speed lines behind him (head-on: the air rushing past at his sides).
    if (v === 'side') return [0, 1, 2].map((i) => line(`M${-24 - (i % 2) * 3 - f * 2} ${-34 + i * 9}h-9`)).join('');
    return [-1, 1].map((m) => [0, 1].map((i) => line(`M${f1(m * (21 + i * 3 + f * 1.5))} ${-12 + i * 7}l${f1(m * 6)} -3`)).join('')).join('');
  };
  return fr;
}

/** Chapter 4: waving his trunk at the camera — trunk up and swung to one
 *  side (0), then a little hop with it swung to the other (1). */
function trunkwaveFrame(view: View, f: number, X: Ink): PeanutFrame {
  const fr = base(view);
  fr.trunk = trunkFor(view, f ? 'waveB' : 'waveA');
  fr.trunkUp = true;
  fr.bob = f ? -3.2 : 0;
  fr.legs = f ? (view === 'side' ? [0.4, 0.4, 0.4, 0.4] : [0.8, 0.8, 0.9, 0.9]) : [0, 0, 0, 0];
  fr.head = { dx: 0, dy: f ? -1.4 : 0.6, tilt: view === 'side' ? (f ? -6 : -2) : f ? 4 : -4 };
  fr.ear = f ? 14 : 4;
  fr.earScale = f ? 1.08 : 1;
  fr.mouth = 'open';
  fr.eyes = f ? 'happy' : 'open';
  fr.look = view === 'side' ? 0.6 : 0;
  fr.tail = f ? 1 : -1;
  fr.tuft = f ? 2 : -2;
  const [hx, hy] = view === 'side' ? HEAD_SIDE : HEAD_FRONT;
  fr.extra = (v) => {
    if (v === 'back') return '';
    // Two little swish marks beside the trunk's tip.
    const tip = fr.trunk[fr.trunk.length - 2];
    const x = hx + fr.head.dx + tip[0];
    const y = hy + fr.head.dy + fr.bob + tip[1];
    const m = v === 'side' ? (f ? -1 : 1) : f ? 1 : -1;
    return path(`M${f1(x + m * 5)} ${f1(y - 6)}q${f1(m * 3)} 2 ${f1(m * 3)} 6M${f1(x + m * 8.6)} ${f1(y - 4)}q${f1(m * 2)} 2 ${f1(m * 1.6)} 5`, { stroke: INK, sw: 1.3 * X.lw, opacity: 0.8 });
  };
  return fr;
}

// ---- assets -----------------------------------------------------------------------------

interface Size {
  k: number;
  X: Ink;
  w: number;
  h: number;
  /** Ground line in the frame. */
  gy: number;
}

const TINY: Size = { k: 0.41, X: { lw: 1.55, detail: false }, w: 62, h: 46, gy: 44 };
const CAT: Size = { k: 1.02, X: { lw: 1, detail: true }, w: 108, h: 104, gy: 101 };

const viewOf = (v: ActorVariant): View => (v === 'back' ? 'back' : v === 'side' ? 'side' : 'front');

function framed(sz: Size, view: View, fr: PeanutFrame, shake = 0): string {
  return group(peanutFigure(view, fr, sz.X), `translate(${f1(sz.w / 2 + shake)} ${sz.gy}) scale(${sz.k})`);
}

/** Peanut's poses as the tiny `peanut` has them (chapter 4 adds `panic`,
 *  `slide` and `trunkwave`), shared by every chapter-4 Peanut set. */
const POSES = {
  idle: { frames: 8, frameRate: 4 },
  walk: { frames: 6, frameRate: 12 },
  talk: { frames: 4, frameRate: 8 },
  sniff: { frames: 4, frameRate: 8 },
  sneeze: { frames: 6, frameRate: 6 }, // wind-up, CHOO, dazed ×4: one ACHOO a second
  dusty: { frames: 4, frameRate: 4 },
  coin: { frames: 2, frameRate: 3 },
  toot: { frames: 2, frameRate: 14 },
  panic: { frames: 4, frameRate: 14 },
  slide: { frames: 2, frameRate: 6 },
  trunkwave: { frames: 2, frameRate: 4 },
};

/** A pose's frame, and how far the frame shakes (design units). */
function poseFrame(v: View, pose: string, f: number, X: Ink): { fr: PeanutFrame; shake: number } {
  switch (pose) {
    case 'walk':
      return { fr: walkFrame(v, f), shake: 0 };
    case 'talk':
      return { fr: talkFrame(v, f), shake: 0 };
    case 'sniff':
      return { fr: sniffFrame(v, f), shake: 0 };
    case 'sneeze':
      return { fr: sneezeFrame(v, f, X), shake: 0 };
    case 'dusty':
      return { fr: dustyFrame(v, f), shake: 0 };
    case 'coin':
      return { fr: coinFrame(v, f, X), shake: 0 };
    case 'toot':
      return { fr: tootFrame(v, f), shake: f ? 1.7 : -1.7 };
    case 'panic':
      return { fr: panicFrame(v, f, X), shake: 0 };
    case 'slide':
      return { fr: slideFrame(v, f, X), shake: 0 };
    case 'trunkwave':
      return { fr: trunkwaveFrame(v, f, X), shake: 0 };
    default:
      return { fr: idleFrame(v, f), shake: 0 };
  }
}

/** Grandpa on Peanut's head in this pose's frame. */
function riderFor(pose: string, f: number): RiderFrame {
  const r: RiderFrame = { sway: 0, lean: 0, act: 'hold', eyes: 'open', mst: 'rest' };
  switch (pose) {
    case 'walk':
      // He sways one of Peanut's design units with the walk.
      r.sway = Math.sin((f / 6) * Math.PI * 2) / RIDER_SCALE;
      r.mst = f % 3 === 1 ? 'smile' : 'rest';
      break;
    case 'talk':
      r.eyes = f === 2 ? 'happy' : 'open';
      break;
    case 'sniff':
      r.lean = 8;
      break;
    case 'sneeze':
      if (f === 0) r.eyes = 'squeeze';
      else if (f === 1) Object.assign(r, { act: 'jolt', eyes: 'wide', mst: 'o', lean: -8 });
      else Object.assign(r, { eyes: f === 4 ? 'blink' : 'squeeze', mst: 'twitchL' });
      break;
    case 'dusty':
      Object.assign(r, { dusty: true, eyes: f === 2 ? 'blink' : 'open' });
      break;
    case 'coin':
      Object.assign(r, { eyes: 'happy', mst: 'smile' });
      break;
    case 'toot':
      Object.assign(r, { act: 'ears', eyes: 'squeeze', mst: 'o' });
      break;
    case 'panic':
      Object.assign(r, { act: 'panic', lean: -14 + (f % 2) * -4, eyes: 'wide', mst: 'o' });
      break;
    case 'slide':
      Object.assign(r, { act: f ? 'wheee' : 'hold', lean: -10, eyes: 'happy', mst: 'laugh' });
      break;
    case 'trunkwave':
      Object.assign(r, { eyes: 'happy', mst: f ? 'laugh' : 'smile', lean: f ? -4 : 0 });
      break;
    default:
      r.eyes = f === 3 ? 'blink' : 'open';
      r.mst = f === 5 ? 'twitchL' : 'rest';
  }
  return r;
}

/** Where Grandpa sits on Peanut's head (head-local): on the crown, just
 *  behind the tuft. */
const SEAT: Record<View, Pt> = { side: [-4.6, -17.4], front: [0, -17.8], back: [0, -17.8] };

/** A Peanut set of chapter 4: plain, with Grandpa riding, or with Grandpa
 *  holding up the XXL capsule. */
function chapter4Set(key: string, sz: Size, rider: 'none' | 'rider' | 'cap'): SvgActorAsset {
  return {
    key,
    width: sz.w,
    height: sz.h,
    poses: POSES,
    draw: (variant, pose, f) => {
      const v = viewOf(variant);
      const { fr, shake } = poseFrame(v, pose, f, sz.X);
      if (rider !== 'none') {
        const [sx, sy] = SEAT[v];
        fr.rider = group(grandpaRider(v, riderFor(pose, f), sz.k * RIDER_SCALE, rider === 'cap'), `translate(${sx} ${sy}) scale(${RIDER_SCALE})`);
      }
      return framed(sz, v, fr, shake * sz.k);
    },
  };
}

/** Tiny Peanut (actor `peanut`), on floors and desks. */
export const PEANUT_TINY: SvgActorAsset = {
  key: 'peanut',
  width: TINY.w,
  height: TINY.h,
  poses: POSES,
  draw: (variant, pose, f) => {
    const v = viewOf(variant);
    if (pose === 'toot') return framed(TINY, v, tootFrame(v, f), f ? 0.7 : -0.7);
    return framed(TINY, v, poseFrame(v, pose, f, TINY.X).fr);
  },
};

// Riding on Kit: the tiny Peanut at the same on-screen size, so drawn
// 1/KIT_BASE_SCALE as big in Kit's frame (`peanutonkit` has Kit's baseScale,
// the tiny `peanut` none).
const ONKIT_K = TINY.k / KIT_BASE_SCALE;
// (Same on-screen line weight: the scale already matches.)
const ONKIT_X: Ink = { lw: TINY.X.lw, detail: false };
/** How deep his bottom sinks into the curls (frame px, per view). */
const SINK: Record<View, number> = { front: 3.6, side: 3.2, back: 3.6 };

/** A nest of curls round his bottom, self-contained (inked bumps, no clip):
 *  it sits on the top of Kit's cloud, so when her hair bobs a pixel under
 *  it, it reads as curls moving rather than as a seam. `x`/`y`: the cloud's
 *  top under him; `l`/`r`: how far it reaches left and right. */
function curlNest(x: number, y: number, l: number, r: number, seed: number): string {
  const H = KIT_HAIR;
  const n = 4;
  const w = l + r;
  const bumps = [...Array(n).keys()].map((i) => {
    const cx = x - l + (w * (i + 0.5)) / n;
    const edge = Math.abs(cx - x) / Math.max(l, r); // 0 in the middle, 1 at the ends
    const rr = w / n / 2 + 0.7;
    return { cx, cy: y + 1.2 + edge * edge * 1.8 + ((i + seed) % 2) * 0.5, rr };
  });
  const f = (v: number) => f1(v);
  const first = bumps[0];
  const last = bumps[n - 1];
  // The top: one arc per bump, meeting in little notches.
  let top = `M${f(first.cx - first.rr + 0.2)} ${f(first.cy + 0.6)}`;
  top += `Q${f(first.cx - first.rr)} ${f(first.cy - first.rr)} ${f(first.cx)} ${f(first.cy - first.rr)}`;
  for (let i = 0; i < n - 1; i++) {
    const a = bumps[i];
    const b = bumps[i + 1];
    const nx = (a.cx + b.cx) / 2;
    const ny = (a.cy + b.cy) / 2 - 0.2;
    top += `Q${f(nx - 0.3)} ${f(a.cy - a.rr)} ${f(nx)} ${f(ny)}Q${f(nx + 0.3)} ${f(b.cy - b.rr)} ${f(b.cx)} ${f(b.cy - b.rr)}`;
  }
  top += `Q${f(last.cx + last.rr)} ${f(last.cy - last.rr)} ${f(last.cx + last.rr - 0.2)} ${f(last.cy + 0.6)}`;
  // The fill reaches on down into her hair; only the top is inked, and its
  // ends stop where they meet the cloud's outline.
  const body = `${top}L${f(last.cx + last.rr - 0.8)} ${f(last.cy + 2.6)}Q${f(x + r * 0.5)} ${f(y + 6.4)} ${f(x)} ${f(y + 6.2)}Q${f(x - l * 0.5)} ${f(y + 6.4)} ${f(first.cx - first.rr + 0.8)} ${f(first.cy + 2.6)}Z`;
  const s: string[] = [path(body, { fill: H.hair })];
  bumps.forEach((b, i) => {
    // A curl echo in each bump, shade on the right half, a shine on the left.
    s.push(path(`M${f(b.cx - b.rr * 0.5)} ${f(b.cy + 0.6)}Q${f(b.cx)} ${f(b.cy - b.rr * 0.75)} ${f(b.cx + b.rr * 0.55)} ${f(b.cy + 0.2)}`, { stroke: i < n / 2 ? H.shade : H.dark, sw: 0.9 }));
    if (i === 0) s.push(path(`M${f(b.cx - b.rr * 0.7)} ${f(b.cy - 0.2)}Q${f(b.cx - b.rr * 0.5)} ${f(b.cy - b.rr * 0.8)} ${f(b.cx)} ${f(b.cy - b.rr * 0.95)}`, { stroke: H.light, sw: 1.1, opacity: 0.85 }));
  });
  s.push(path(top, { stroke: INK, sw: 1.5 }));
  return s.join('');
}

/** Peanut on top of the cloud, sitting in a nest of curls. Nothing in it
 *  depends on Kit's own frame, so it may be out of step with her breathing. */
function onKit(variant: ActorVariant, fr: PeanutFrame, shake = 0): string {
  const v = viewOf(variant);
  const [tx, ty] = KIT_HAIR_TOP[variant];
  // Side view: a little towards the back of the cloud (it faces right).
  const x = tx + (v === 'side' ? -3 : 0);
  const y = ty + SINK[v];
  const k = Math.round(ONKIT_K * 1000) / 1000;
  const nest = v === 'side' ? curlNest(x - 1, ty + 0.4, 10, 8, 1) : curlNest(x, ty, 10.5, 10.5, v === 'back' ? 1 : 0);
  return group(peanutFigure(v, fr, ONKIT_X), `translate(${f1(x + shake)} ${f1(y)}) scale(${k})`) + nest;
}

/** Peanut riding on Kit's hair (actor `peanutonkit`): Kit's frame, empty
 *  but for him. */
export const PEANUT_ON_KIT: SvgActorAsset = {
  key: 'peanutonkit',
  width: KIT_W,
  height: KIT_H,
  poses: {
    idle: { frames: 8, frameRate: 4 },
    walk: { frames: 8, frameRate: 4 },
    talk: { frames: 4, frameRate: 8 },
    sniff: { frames: 4, frameRate: 8 },
    toot: { frames: 2, frameRate: 14 },
  },
  draw: (variant, pose, f) => {
    const v = viewOf(variant);
    if (pose === 'talk') return onKit(variant, talkFrame(v, f, true));
    if (pose === 'sniff') return onKit(variant, sniffSitFrame(v, f));
    if (pose === 'toot') return onKit(variant, tootFrame(v, f, true), f ? 0.6 : -0.6);
    return onKit(variant, idleFrame(v, f, true));
  },
};

/** Peanut after one drop of water: as big as a cat (actor `peanutcat`). */
export const PEANUT_CAT: SvgActorAsset = {
  key: 'peanutcat',
  width: CAT.w,
  height: CAT.h,
  poses: {
    idle: { frames: 8, frameRate: 4 },
    walk: { frames: 6, frameRate: 10 },
    talk: { frames: 4, frameRate: 8 },
    toot: { frames: 2, frameRate: 14 },
    drink: { frames: 2, frameRate: 4 },
  },
  draw: (variant, pose, f) => {
    const v = viewOf(variant);
    switch (pose) {
      case 'walk':
        return framed(CAT, v, walkFrame(v, f));
      case 'talk':
        return framed(CAT, v, talkFrame(v, f));
      case 'toot':
        return framed(CAT, v, tootFrame(v, f), f ? 1.2 : -1.2);
      case 'drink':
        return framed(CAT, v, drinkFrame(v, f));
      default:
        return framed(CAT, v, idleFrame(v, f));
    }
  },
};

/** Peanut the baby elephant as he travels with Kit: tiny (`peanut`) and
 *  riding on her hair (`peanutonkit`: a frame as tall as Kit, Peanut at the
 *  very top). As big as a cat (`PEANUT_CAT`) he is only seen in the
 *  classroom, which loads him. */
export const PEANUT_CAST: SvgActorAsset[] = [PEANUT_TINY, PEANUT_ON_KIT];

// ---- chapter 4 ------------------------------------------------------------------------

/** Peanut with tiny Grandpa riding on his head (Grandpa 12 px, as tiny as
 *  in the parcel), and the same with Grandpa holding up the XXL capsule. */
export const PEANUT_RIDER = chapter4Set('peanut-rider', { ...TINY, h: 58, gy: 56 }, 'rider');
export const PEANUT_RIDER_CAP = chapter4Set('peanut-rider-cap', { ...TINY, h: 64, gy: 62 }, 'cap');

/** Under the bed everything is drawn bigger: Peanut about 100 px tall,
 *  full detail. */
const BIG: Size = { k: 1.37, X: { lw: 0.8, detail: true }, w: 208, h: 154, gy: 150 };
export const PEANUT_BIG = chapter4Set('peanut-big', BIG, 'none');
export const PEANUT_BIG_RIDER = chapter4Set('peanut-big-rider', { ...BIG, h: 194, gy: 190 }, 'rider');
export const PEANUT_BIG_RIDER_CAP = chapter4Set('peanut-big-rider-cap', { ...BIG, h: 210, gy: 206 }, 'cap');

/** Room-only (`C4_PARTY_CAST`, chapter 4's rooms): the rider sets. */
export const PEANUT_RIDER_CAST: SvgActorAsset[] = [PEANUT_RIDER, PEANUT_RIDER_CAP];
/** Room-only (underbed): the big sets. */
export const PEANUT_BIG_CAST: SvgActorAsset[] = [PEANUT_BIG, PEANUT_BIG_RIDER, PEANUT_BIG_RIDER_CAP];

// ---- chapter 5 --------------------------------------------------------------------------

/** A head-local point in body coordinates (the head's place and tilt). */
function onHead(view: View, fr: PeanutFrame, p: Pt): Pt {
  const [hx, hy] = view === 'side' ? HEAD_SIDE : HEAD_FRONT;
  const t = (fr.head.tilt * Math.PI) / 180;
  return [hx + fr.head.dx + p[0] * Math.cos(t) - p[1] * Math.sin(t), hy + fr.head.dy + fr.bob + p[0] * Math.sin(t) + p[1] * Math.cos(t)];
}

/** Mrs Twigg's mind in him: very straight, heavy brows, the trunk raised like
 *  a warning finger that wags (`talk`: the mouth goes too). */
function strictFrame(view: View, f: number, talk: boolean): PeanutFrame {
  const fr = base(view);
  const wag = f % 2 ? 1 : -1;
  fr.bob = -1.6;
  fr.eyes = 'stern';
  fr.mouth = talk ? (f % 2 ? 'o' : 'open') : 'firm';
  fr.ear = -8;
  fr.earScale = 0.92;
  fr.tuft = 0;
  fr.look = view === 'side' ? 0.8 : 0;
  fr.head = { dx: view === 'side' ? -1.5 : 0, dy: -2.4 - (talk && f % 2 ? 0.8 : 0), tilt: view === 'side' ? -5 : 0 };
  fr.trunkW = [9.6, 4.8];
  if (view === 'side') fr.trunk = [[15.5, 0], [21.6, 5], [27.4, 2.4], [29 + wag * 0.4, -5], [29.4 + wag * 1.6, -13], [29.4 + wag * 3.4, -21]];
  else {
    const m = view === 'back' ? -1 : 1;
    fr.trunk = ([[0, -1], [3, 6.4], [11, 9.6], [18.6, 5], [20.6 + wag * 0.4, -4], [20.8 + wag * 1.6, -13], [20.8 + wag * 3.6, -21.6]] as Pt[]).map(([x, y]) => [m * x, y] as Pt);
    fr.trunkUp = true;
  }
  return fr;
}

/** A stub of white chalk at the trunk's tip, pointing along the trunk, and
 *  the dust falling from it. */
function chalkArt(tip: Pt, dir: Pt, f: number, X: Ink): string {
  const e: Pt = [tip[0] + dir[0] * 9, tip[1] + dir[1] * 9];
  const c = `M${f1(tip[0] - dir[0] * 2)} ${f1(tip[1] - dir[1] * 2)}L${f1(e[0])} ${f1(e[1])}`;
  return (
    path(c, { stroke: INK, sw: 4.4 + 2.2 * X.lw, extra: 'style="stroke-linecap:butt"' }) +
    path(`M${f1(tip[0] - dir[0] * 1.2)} ${f1(tip[1] - dir[1] * 1.2)}L${f1(e[0] - dir[0] * 1.4)} ${f1(e[1] - dir[1] * 1.4)}`, { stroke: '#ffffff', sw: 4.4, extra: 'style="stroke-linecap:butt"' }) +
    [0, 1, 2].map((i) => circle(e[0] - 3 + ((i * 5 + f * 3) % 8), e[1] + 6 + ((i * 6 + f * 5) % 15), 1.1, { fill: '#ffffff', opacity: 0.85 })).join('')
  );
}

/** Writing on the board with the trunk: stretched up, the tip going round in
 *  small letters (4). From behind he faces a board on the wall (the trunk
 *  goes up past his head), in profile one in front of him. */
function chalkFrame(view: View, f: number, X: Ink): PeanutFrame {
  const fr = base(view);
  const a = (f / 4) * Math.PI * 2;
  const wx = Math.cos(a) * 2.8;
  const wy = Math.sin(a) * 2.4;
  const line: Pt[] =
    view === 'side'
      ? [[15.5, -1], [22, -2.6], [27, -9], [29.6, -17], [32, -25]]
      : view === 'back'
        ? [[1, 2], [3, -12], [6.4, -23], [11, -32], [15, -40]]
        : [[0, 0], [0.8, -8], [3.6, -17], [8, -25], [12, -32]];
  fr.trunk = line.map(([x, y], i) => [x + wx * (i / 4) ** 2, y + wy * (i / 4) ** 2] as Pt);
  fr.trunkUp = true;
  fr.trunkW = [9.6, 4.8];
  fr.eyes = view === 'side' && f === 3 ? 'half' : 'stern';
  fr.mouth = 'firm';
  fr.ear = [0, 5, 2, 6][f];
  fr.tail = [0.6, 0, -0.6, 0][f];
  fr.head = { dx: wx * 0.3, dy: -2.4, tilt: view === 'side' ? -12 : 0 };
  fr.look = view === 'side' ? 1 : 0;
  fr.extra = () => {
    const tip = onHead(view, fr, fr.trunk[4]);
    const q = onHead(view, fr, fr.trunk[3]);
    const l = Math.hypot(tip[0] - q[0], tip[1] - q[1]) || 1;
    return chalkArt(tip, [(tip[0] - q[0]) / l, (tip[1] - q[1]) / l], f, X);
  };
  return fr;
}

/** Pulling with all his might: the trunk taut, eyes squeezed, feet braced,
 *  leaning back, sweat flying (4). In profile the trunk goes straight ahead;
 *  from the front and behind out to the screen's right. */
function pullFrame(view: View, f: number, X: Ink): PeanutFrame {
  const fr = base(view);
  const t = [0, 0.6, 1, 0.7][f]; // the heave
  fr.eyes = 'squeeze';
  fr.mouth = 'grin';
  fr.ear = view === 'side' ? 18 + t * 10 : 12 + t * 8;
  fr.earScale = 1 + t * 0.08;
  fr.tuft = -3;
  fr.tail = f % 2 ? 1 : -1;
  fr.trunkUp = true;
  fr.trunkW = [9.6 - t, 5];
  if (view === 'side') {
    fr.lean = -7 - t * 7;
    fr.rise = 2.4 + t * 1.8;
    fr.legs = [-0.9, -1, -1.1, -0.8].map((v) => v * (0.8 + t * 0.3));
    fr.bob = 1;
    fr.head = { dx: 2.4 - t * 1.6, dy: 1.5, tilt: 0 };
    // Straight ahead on the screen, whatever the lean.
    const s = -Math.tan((fr.lean * Math.PI) / 180);
    fr.trunk = [15.5, 25, 34, 42.5 + (1 - t)].map((x, i) => [x, 1 + (x - 15.5) * s + (i % 2 ? 0.5 : -0.3) * (f % 2 ? 1 : -1)] as Pt);
  } else {
    fr.head = { dx: -2 - t * 3.4, dy: 1.6, tilt: -4 - t * 4 };
    fr.legs = [0, 0.4 * t, 0, 0];
    fr.trunk = ([[0, 0], [8, 6.4], [20, 7.6], [34, 7 + t * 2], [46 + t * 2, 7 + t * 4]] as Pt[]);
  }
  fr.extra = (v) => {
    const drop = (x: number, y: number) => path(`M${f1(x)} ${f1(y - 3)}Q${f1(x + 2.2)} ${f1(y)} ${f1(x)} ${f1(y + 1.4)}Q${f1(x - 2.2)} ${f1(y)} ${f1(x)} ${f1(y - 3)}Z`, { fill: '#bfe8ff', stroke: INK, sw: 0.8 * X.lw });
    const m = v === 'side' ? -14 : -30;
    return drop(m - t * 4, -57 - t * 5) + (f % 2 ? drop(m + 10, -64) : drop(m - 9, -48));
  };
  return fr;
}

const C5_POSES = {
  strict: { frames: 2, frameRate: 3 },
  stricttalk: { frames: 2, frameRate: 6 },
  chalk: { frames: 4, frameRate: 8 },
  pull: { frames: 4, frameRate: 8 },
};

/** Chapter 5's tiny Peanut, for a room's `assets.svgActors`: the `peanut` set
 *  with its old poses (the same frames, which the loader skips) and `strict`
 *  / `stricttalk` (Mrs Twigg's mind in him), `chalk` (she writes with his
 *  trunk) and `pull` (the capsule out of the flower's nose). */
const PEANUT_C5: SvgActorAsset = {
  ...PEANUT_TINY,
  poses: { ...POSES, ...C5_POSES },
  draw: (variant, pose, f) => {
    if (!(pose in C5_POSES)) return PEANUT_TINY.draw(variant, pose, f);
    const v = viewOf(variant);
    return framed(TINY, v, pose === 'chalk' ? chalkFrame(v, f, TINY.X) : pose === 'pull' ? pullFrame(v, f, TINY.X) : strictFrame(v, f, pose === 'stricttalk'));
  },
};
export const PEANUT_C5_CAST: SvgActorAsset[] = [PEANUT_C5];

/** Peanut with Kit's scarf (from G2 on): idle, walk, talk, toot, and
 *  chapter 4's `trunkwave` for the goodbye. */
export const PEANUT_SCARF: SvgActorAsset = {
  key: 'peanut-scarf',
  width: TINY.w,
  height: TINY.h,
  poses: { idle: POSES.idle, walk: POSES.walk, talk: POSES.talk, toot: POSES.toot, trunkwave: POSES.trunkwave },
  draw: (variant, pose, f) => {
    const v = viewOf(variant);
    const { fr } = poseFrame(v, pose, f, TINY.X);
    fr.scarf = pose === 'walk' ? 0.55 + 0.45 * Math.sin((f / 6) * Math.PI * 4) : pose === 'toot' ? (f ? 0.35 : -0.1) : pose === 'trunkwave' ? (f ? 0.6 : 0) : [0, 0, 0.1, 0.2, 0.2, 0.1, 0, 0][f] ?? 0;
    return framed(TINY, v, fr, pose === 'toot' ? (f ? 0.7 : -0.7) : 0);
  },
};
export const PEANUT_SCARF_CAST: SvgActorAsset[] = [PEANUT_SCARF];

/** The same Peanut `k` times as big as in the rooms, his feet at (0, 0), for
 *  a picture of its own: the whole detail, and an outline `line` px wide. */
export function peanutScarfBig(k: number, line: number): string {
  const s = TINY.k * k;
  const X: Ink = { lw: line / (2.2 * s), detail: true };
  const { fr } = poseFrame('front', 'idle', 0, X);
  fr.scarf = 0;
  return group(peanutFigure('front', fr, X), `scale(${s.toFixed(3)})`);
}
