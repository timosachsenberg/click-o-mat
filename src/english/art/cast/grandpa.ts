import type { ActorVariant, SvgActorAsset } from '../../../engine/types';
import { INK, blob, circle, curve, ellipse, group, path, puff, text, type Pt } from '../../../game/art/toon';
import { OUT, ik, mix, toward } from './people';

/**
 * Grandpa Plum, eighty, inventor of the Grow-a-Pet capsules, back from a
 * year in India (chapter 4, spec §5.2): small, round and quick. A big
 * yellow sun hat with a floppy brim and one red feather over a shiny bald
 * head (three white hairs on top, a white fringe over the ears); a huge
 * white walrus moustache that hides his mouth and bobs when he talks; bushy
 * white eyebrows, small kind eyes, round pink cheeks and nose. A red
 * waistcoat with gold buttons over a white shirt with rolled-up sleeves,
 * baggy blue shorts, knobbly knees, long white socks in brown sandals, a
 * garland of orange marigolds and a brown satchel with a "FIRST CLASS"
 * luggage label; the book "English for Elephants" (grey, a gold elephant)
 * comes out for `present` and `read`.
 *
 * One drawing in design units (ground at y 0, body centred on x 0, about
 * 103 units to the top of the hat), scaled into his three texture sets —
 * the size baked into the frame, so their `baseScale` is 1 (0.85 for the
 * full-size one, like Grandma):
 *  - `grandpa` (84 × 140, ground 136): full size, in the kitchen;
 *  - `grandpa-tiny` (24 × 22, ground 21): 14 px tall, in the parcel;
 *  - `grandpa-under` (40 × 52, ground 50): 45 px, under the bed.
 * Line weights are set per size (the tiny one stays boldly inked and drops
 * the small details). No ids anywhere: shading is a shrunken, offset copy
 * of each shape, as on Peanut, so the drawing nests inside other art —
 * `grandpaRider()` puts him on Peanut's head for `peanut.ts`.
 */

type View = 'front' | 'side' | 'back';

interface Ink {
  /** Stroke-width multiplier. */
  lw: number;
  /** 2 full, 1 under the bed (no tiny print, fewer creases), 0 tiny. */
  detail: 0 | 1 | 2;
}

const PAL = {
  skin: '#f8d2b4',
  skinSh: '#dea486',
  cheek: '#f0697a',
  nose: '#f4a08e',
  noseSh: '#d9786a',
  hair: '#f6f6f8',
  hairSh: '#c6cad6',
  hat: '#f8c824',
  hatSh: '#d4980e',
  hatLt: '#ffe676',
  band: '#d8342a',
  feather: '#e8302a',
  featherSh: '#a81e1a',
  vest: '#d8342a',
  vestSh: '#a3201c',
  vestLt: '#f0604c',
  gold: '#f6c43a',
  goldSh: '#b8861a',
  shirt: '#fbf8f0',
  shirtSh: '#d4d0c6',
  shorts: '#3f72c8',
  shortsSh: '#2a4f96',
  shortsDk: '#21407c',
  sock: '#fbfbf6',
  sockSh: '#cfd2d8',
  sandal: '#8f5a2c',
  sandalSh: '#5e3418',
  sole: '#4a2a16',
  bag: '#a5672e',
  bagSh: '#73441c',
  bagLt: '#c6884a',
  label: '#fff4d6',
  labelRed: '#d8342a',
  mari: '#ff9a1e',
  mariSh: '#e0640a',
  mariLt: '#ffc94a',
  book: '#8f98a4',
  bookSh: '#68707e',
  bookGold: '#f2c84b',
  page: '#fffaf0',
  pageSh: '#ddd6c4',
  cap: '#9a5ad8',
  capSh: '#6a2aa8',
  capLt: '#e8c8ff',
  box: '#e8402e',
  boxSh: '#a92a1e',
  strike: '#7a4a2a',
};
type Pal = typeof PAL;

/** Under the bed, covered in dust (Peanut's `dusty`): every colour sunk
 *  into the same sooty grey. */
const DUSTY: Pal = Object.fromEntries(Object.entries(PAL).map(([k, v]) => [k, mix(v, '#3e383d', 0.62)])) as Pal;

const f1 = (v: number): string => (Math.round(v * 10) / 10).toString();
const P = (p: Pt): string => `${f1(p[0])} ${f1(p[1])}`;
const sw = (v: number): number => Math.round(v * 100) / 100;
const about = (x: number, y: number, k: number): string => `translate(${f1(x)} ${f1(y)}) scale(${k}) translate(${f1(-x)} ${f1(-y)})`;
const rotA = (deg: number, x: number, y: number): string => `rotate(${f1(deg)} ${f1(x)} ${f1(y)})`;
const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const dirOf = (a: Pt, b: Pt): number => Math.atan2(b[1] - a[1], b[0] - a[0]);
const deg = (r: number): number => (r * 180) / Math.PI;

/** Shade fill, a lit copy shrunk towards the upper left, then the ink. */
function cel(d: string, fill: string, shade: string, ax: number, ay: number, k: number, w: number): string {
  return path(d, { fill: shade }) + group(path(d, { fill }), about(ax, ay, k)) + path(d, { stroke: INK, sw: sw(w) });
}

function segL(a: Pt, b: Pt, color: string, w: number, cap: 'round' | 'butt' = 'round'): string {
  return `<path d="M${P(a)}L${P(b)}" fill="none" stroke="${color}" stroke-width="${f1(w)}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;
}

/** Fat round strokes inked underneath (people.ts's `limb`, with the ink
 *  weight of the size), and a shade stripe along one side. */
function limb(j: Pt[], widths: number[], colors: string[], shades: string[] | null, X: Ink, shadeSide = 1): string {
  const o = OUT * X.lw;
  let s = '';
  for (let i = 0; i < j.length - 1; i++) s += segL(j[i], j[i + 1], INK, widths[Math.min(i, widths.length - 1)] + o * 2);
  for (let i = 0; i < j.length - 1; i++) s += segL(j[i], j[i + 1], colors[Math.min(i, colors.length - 1)], widths[Math.min(i, widths.length - 1)]);
  if (shades && X.detail) {
    for (let i = 0; i < j.length - 1; i++) {
      const w = widths[Math.min(i, widths.length - 1)];
      const a = j[i];
      const b = j[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      let nx = -(b[1] - a[1]) / len;
      let ny = (b[0] - a[0]) / len;
      if (nx * shadeSide < 0 || (Math.abs(nx) < 0.2 && ny * shadeSide < 0)) {
        nx = -nx;
        ny = -ny;
      }
      const off = w * 0.27;
      const t = Math.min(0.35, (w * 0.25) / len);
      const a2: Pt = [a[0] + nx * off, a[1] + ny * off];
      const b2: Pt = [b[0] + nx * off, b[1] + ny * off];
      s += segL(lerp(a2, b2, t), lerp(a2, b2, 1 - t), shades[Math.min(i, shades.length - 1)], w * 0.42, 'butt');
    }
  }
  return s;
}

/** An inked stroke along a path (a strap, a thread). */
function strap(d: string, color: string, w: number, X: Ink): string {
  return path(d, { stroke: INK, sw: sw(w + OUT * X.lw * 2) }) + path(d, { stroke: color, sw: sw(w) });
}

// ---- hands ------------------------------------------------------------------------

type HandKind = 'mitt' | 'fist' | 'open' | 'point' | 'none';

/** A hand at `p`, the forearm pointing along `ang` (radians). */
function hand(p: Pt, ang: number, kind: HandKind, C: Pal, X: Ink, r = 3.5, thumb = 1): string {
  if (kind === 'none') return '';
  const o = OUT * X.lw;
  const rot = `transform="rotate(${f1(deg(ang))} ${P(p)})"`;
  if (!X.detail) return ellipse(p[0], p[1], r * 1.15, r, { fill: C.skin, stroke: INK, sw: sw(o), extra: rot });
  if (kind === 'fist') {
    const k1 = toward(p, ang - 0.9, r * 0.55);
    const k2 = toward(p, ang + 0.9, r * 0.55);
    return ellipse(p[0], p[1], r * 1.05, r * 0.95, { fill: C.skin, stroke: INK, sw: sw(o), extra: rot }) + path(`M${P(k1)}Q${P(toward(p, ang, r * 0.9))} ${P(k2)}`, { stroke: C.skinSh, sw: sw(1.1 * X.lw) });
  }
  if (kind === 'open' || kind === 'point') {
    const fingers = kind === 'open' ? [-0.6, -0.2, 0.2, 0.58] : [0];
    let s = '';
    const lines: Array<[Pt, Pt]> = fingers.map((da) => [toward(p, ang + da, r * 0.5), toward(p, ang + da, r * (kind === 'point' ? 2.1 : 1.75 - Math.abs(da) * 0.5))]);
    lines.push([toward(p, ang + thumb * 1.1, r * 0.5), toward(p, ang + thumb * 1.25, r * 1.4)]);
    for (const [a, b] of lines) s += segL(a, b, INK, r * 0.64 + o * 2);
    for (const [a, b] of lines) s += segL(a, b, C.skin, r * 0.64);
    s += ellipse(p[0], p[1], r, r * 0.92, { fill: C.skin, stroke: INK, sw: sw(o), extra: rot });
    s += ellipse(p[0], p[1], r * 0.8, r * 0.72, { fill: C.skin, extra: rot });
    return s;
  }
  // A relaxed mitten with its thumb.
  const t = toward(p, ang + thumb * 1.35, r * 0.72);
  return (
    ellipse(t[0], t[1], r * 0.5, r * 0.36, { fill: C.skin, stroke: INK, sw: sw(o * 0.8), extra: `transform="rotate(${f1(deg(ang) - thumb * 30)} ${P(t)})"` }) +
    ellipse(p[0], p[1], r * 1.1, r * 0.92, { fill: C.skin, stroke: INK, sw: sw(o), extra: rot })
  );
}

// ---- the head ---------------------------------------------------------------------

type Eyes = 'open' | 'blink' | 'happy' | 'wide' | 'down' | 'up' | 'squeeze';
/** The moustache: at rest, twitching one side up, lifted over an open
 *  mouth, over a small "o", over a big laugh, puffed out ("pfff"). */
type Mst = 'rest' | 'twitchL' | 'twitchR' | 'open' | 'o' | 'laugh' | 'smile';

interface Face {
  eyes: Eyes;
  /** Pupils left/right, -1..1. */
  look: number;
  /** Eyebrows up (+) or down (-). */
  brows: number;
  mst: Mst;
}

const face0 = (): Face => ({ eyes: 'open', look: 0, brows: 0, mst: 'rest' });

const FACE: Pt[] = [[0, -15.5], [9.6, -13.6], [14.2, -6.4], [15.2, 1.6], [14, 8.8], [9.4, 14], [0, 16], [-9.4, 14], [-14, 8.8], [-15.2, 1.6], [-14.2, -6.4], [-9.6, -13.6]];
const PROFILE: Pt[] = [[-13.6, -1], [-12.2, -10.4], [-4, -15.4], [5.6, -14.6], [11.6, -9], [13.4, -2], [13.6, 5], [12, 11.6], [6.4, 15.6], [-1.6, 16], [-8.6, 12.6], [-13, 6]];
/** The walrus moustache, head-local, front view: under the nose, drooping
 *  past the corners of the hidden mouth, a scalloped lower edge. */
const MST: Pt[] = [[0, 6.2], [-3.4, 4.8], [-7.6, 5.2], [-11.4, 7], [-13.8, 10.2], [-14.2, 13.6], [-12.4, 14.8], [-10.8, 12.8], [-9, 14.4], [-6.8, 12.8], [-4.4, 14.2], [-2, 12.6], [0, 13.8], [2, 12.6], [4.4, 14.2], [6.8, 12.8], [9, 14.4], [10.8, 12.8], [12.4, 14.8], [14.2, 13.6], [13.8, 10.2], [11.4, 7], [7.6, 5.2], [3.4, 4.8]];
const MST_SIDE: Pt[] = [[8, 5.4], [12.6, 5.4], [16.6, 7], [18.8, 10.4], [18.6, 13.8], [16.8, 14.8], [15.4, 13], [13.6, 14.8], [11.6, 13.2], [9.6, 14.6], [7.4, 13], [5.8, 9.8], [6, 6.8]];

/** How far the moustache's lower edge lifts, and per side. */
function mstLift(m: Mst): { all: number; l: number; r: number } {
  switch (m) {
    case 'open':
      return { all: 2.2, l: 0, r: 0 };
    case 'o':
      return { all: 1.6, l: 0, r: 0 };
    case 'laugh':
      return { all: 3, l: 0.6, r: 0.6 };
    case 'smile':
      return { all: 0.6, l: 1.2, r: 1.2 };
    case 'twitchL':
      return { all: 0, l: 1.6, r: 0 };
    case 'twitchR':
      return { all: 0, l: 0, r: 1.6 };
    default:
      return { all: 0, l: 0, r: 0 };
  }
}

function liftPts(pts: Pt[], m: Mst, top: number, cx: number): Pt[] {
  const L = mstLift(m);
  return pts.map(([x, y]) => {
    const k = Math.max(0, (y - top) / 9);
    const side = x < cx ? L.l * Math.min(1, (cx - x) / 12) : L.r * Math.min(1, (x - cx) / 12);
    return [x, y - (L.all * k) - side * (0.4 + k * 0.6)] as Pt;
  });
}

/** The mouth that shows under a lifted moustache (drawn before it). */
function mouthUnder(m: Mst, x: number, y: number, C: Pal, X: Ink): string {
  if (m === 'open') return ellipse(x, y, 4, 2.2, { fill: '#6a1a2a', stroke: INK, sw: sw(1.3 * X.lw) }) + ellipse(x, y + 1, 2.2, 0.9, { fill: '#e8607a' });
  if (m === 'o') return ellipse(x, y + 0.2, 2.2, 2.2, { fill: '#6a1a2a', stroke: INK, sw: sw(1.3 * X.lw) });
  if (m === 'laugh') return ellipse(x, y + 0.4, 5.4, 2.8, { fill: '#6a1a2a', stroke: INK, sw: sw(1.3 * X.lw) }) + ellipse(x, y + 1.6, 3, 1.1, { fill: '#e8607a' });
  void C;
  return '';
}

function moustache(pts: Pt[], C: Pal, X: Ink, strands: string): string {
  const d = blob(pts);
  const ys = pts.map((p) => p[1]);
  const top = Math.min(...ys);
  const xs = pts.map((p) => p[0]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  let s = cel(d, C.hair, C.hairSh, cx - 6, top, 0.84, 1.8 * X.lw);
  if (X.detail === 2) s += strands;
  return s;
}

function brow(x: number, y: number, dir: number, raise: number, C: Pal, X: Ink, seed: number): string {
  // A bushy caterpillar, its outer end a little lower (kind, not cross).
  const k = X.detail ? 1 : 1.25;
  const d = puff(x, y - raise * 1.6, 4.4 * k, 2.2 * k, 5, seed, 0.22);
  return group(path(d, { fill: C.hair, stroke: INK, sw: sw(1.3 * X.lw) }), rotA(dir * (8 - raise * 6), x, y));
}

function eyeAt(x: number, y: number, f: Face, C: Pal, X: Ink, side: number): string {
  const w = sw(1.5 * X.lw);
  const big = X.detail ? 1 : 1.35;
  switch (f.eyes) {
    case 'blink':
      return path(`M${f1(x - 2.2)} ${f1(y)}Q${f1(x)} ${f1(y + 1.6)} ${f1(x + 2.2)} ${f1(y)}`, { stroke: INK, sw: w });
    case 'happy':
      return path(`M${f1(x - 2.3)} ${f1(y + 0.8)}Q${f1(x)} ${f1(y - 1.8)} ${f1(x + 2.3)} ${f1(y + 0.8)}`, { stroke: INK, sw: w });
    case 'squeeze':
      return path(`M${f1(x - side * 2)} ${f1(y - 1.6)}L${f1(x + side * 1.6)} ${f1(y)}L${f1(x - side * 2)} ${f1(y + 1.6)}`, { stroke: INK, sw: w });
    case 'wide':
      return ellipse(x, y, 2.5 * big, 2.9 * big, { fill: '#ffffff', stroke: INK, sw: sw(1.2 * X.lw) }) + circle(x + f.look * 0.8, y + 0.2, 1.2 * big, { fill: INK });
    case 'down':
      return path(`M${f1(x - 2.2)} ${f1(y - 0.2)}Q${f1(x)} ${f1(y + 1.4)} ${f1(x + 2.2)} ${f1(y - 0.2)}`, { stroke: INK, sw: w }) + ellipse(x + f.look * 0.5, y + 0.9, 1.1, 0.8, { fill: INK });
    default: {
      const dy = f.eyes === 'up' ? -0.8 : 0;
      const lx = x + f.look * 0.8;
      return ellipse(lx, y + dy, 1.5 * big, 1.9 * big, { fill: C === DUSTY ? '#f4f0e8' : INK }) + (X.detail ? circle(lx + 0.5, y + dy - 0.7, 0.55, { fill: '#ffffff' }) : '');
    }
  }
}

/** The three white hairs and the shine of the bald head (no hat on). */
function baldTop(C: Pal, X: Ink, shine: boolean, side: boolean): string {
  const s: string[] = [];
  const hx = side ? 1 : 0;
  if (X.detail) {
    const hairs = [
      `M${hx - 1.6} -15.2Q${hx - 3.4} -19 ${hx - 1} -20.6`,
      `M${hx + 0.4} -15.5Q${hx + 0.4} -20.2 ${hx + 2.8} -21.4`,
      `M${hx + 2.2} -15.2Q${hx + 4.8} -17.8 ${hx + 5.2} -19.6`,
    ];
    for (const d of hairs) s.push(path(d, { stroke: INK, sw: sw(1.7 * X.lw) }));
    for (const d of hairs) s.push(path(d, { stroke: C.hair, sw: sw(0.8 * X.lw) }));
  }
  if (shine) {
    s.push(path(side ? 'M-6 -11.6Q-1 -15 5 -13.8' : 'M-8 -10.4Q-4.6 -13.8 0.4 -14.2', { stroke: '#ffffff', sw: sw(1.5 * X.lw), opacity: C === DUSTY ? 0.2 : 0.95 }));
    if (X.detail) s.push(path(side ? 'M7.6 -11.6Q9.6 -10.4 10.6 -8.6' : 'M3.6 -13.6Q5.8 -13.2 7.4 -11.8', { stroke: '#ffffff', sw: sw(1.3 * X.lw), opacity: C === DUSTY ? 0.2 : 0.9 }));
  }
  return s.join('');
}

function headFront(f: Face, hat: boolean, shine: boolean, C: Pal, X: Ink): string {
  const s: string[] = [];
  const o = OUT * X.lw;
  // Ears, and the white fringe over them, behind the face.
  for (const x of [-15, 15]) {
    s.push(ellipse(x, 1.6, 3.3, 4.8, { fill: C.skin, stroke: INK, sw: sw(o * 0.8) }));
    if (X.detail) s.push(path(`M${x - Math.sign(x) * 0.6} -1.2Q${x + Math.sign(x) * 1.4} 1.6 ${x - Math.sign(x) * 0.2} 4.6`, { stroke: C.skinSh, sw: sw(X.lw) }));
    s.push(path(puff(x * 0.93, -3.6, 4.4, 5, 5, x > 0 ? 3 : 4, 0.2), { fill: C.hair, stroke: INK, sw: sw(o * 0.8) }));
  }
  s.push(cel(blob(FACE), C.skin, C.skinSh, -6, -9, 0.88, o));
  if (!hat) s.push(baldTop(C, X, shine, false));
  else if (X.detail) s.push(ellipse(0, -9.4, 10.6, 2.6, { fill: C.skinSh, opacity: 0.45 }));
  // Rosy cheeks.
  s.push(ellipse(-9.6, 4.6, 3.7, 2.6, { fill: C.cheek, opacity: 0.55 }));
  s.push(ellipse(9.6, 4.6, 3.7, 2.6, { fill: C.cheek, opacity: 0.55 }));
  // Small kind eyes, crow's feet, bushy brows.
  s.push(eyeAt(-5.6, -1.4, f, C, X, -1), eyeAt(5.6, -1.4, f, C, X, 1));
  if (X.detail === 2 && f.eyes !== 'wide') s.push(path('M-8.6 -2.6l-1.6 -0.8M-8.8 -0.6l-1.8 0.3M8.6 -2.6l1.6 -0.8M8.8 -0.6l1.8 0.3', { stroke: C.skinSh, sw: sw(0.9 * X.lw) }));
  s.push(brow(-6.2, -6.4, -1, f.brows, C, X, 7), brow(6.2, -6.4, 1, f.brows, C, X, 8));
  // The moustache over the hidden mouth, the nose on top of it.
  s.push(mouthUnder(f.mst, 0, 13.2, C, X));
  const strands =
    path('M-1.4 7.6Q-6 8.2 -10 12.4M-2 10Q-4.8 10.8 -6.4 12.6M1.4 7.6Q6 8.2 10 12.4M2 10Q4.8 10.8 6.4 12.6', { stroke: C.hairSh, sw: sw(0.9 * X.lw) });
  s.push(moustache(liftPts(MST, f.mst, 4.8, 0), C, X, f.mst === 'rest' ? strands : ''));
  s.push(ellipse(0, 2.6, 4.4, 3.8, { fill: C.nose, stroke: INK, sw: sw(o * 0.75) }));
  if (X.detail) s.push(ellipse(1.4, 4, 2.2, 1.4, { fill: C.noseSh, opacity: 0.5 }) + circle(-1.4, 1.2, 1.1, { fill: '#ffffff', opacity: 0.8 }));
  return s.join('');
}

function headSide(f: Face, hat: boolean, shine: boolean, C: Pal, X: Ink): string {
  const s: string[] = [];
  const o = OUT * X.lw;
  s.push(cel(blob(PROFILE), C.skin, C.skinSh, 2, -9, 0.88, o));
  // The fringe round the back of the head, the ear in front of it.
  s.push(path(puff(-10.6, 1.4, 4.6, 6.8, 6, 5, 0.18), { fill: C.hair, stroke: INK, sw: sw(o * 0.8) }));
  s.push(ellipse(-2.6, 1.8, 3.2, 4.8, { fill: C.skin, stroke: INK, sw: sw(o * 0.8) }));
  if (X.detail) s.push(path('M-3.2 -1Q-1 1.8 -2.8 4.8', { stroke: C.skinSh, sw: sw(X.lw) }));
  if (!hat) s.push(baldTop(C, X, shine, true));
  else if (X.detail) s.push(ellipse(3, -9.4, 9.6, 2.4, { fill: C.skinSh, opacity: 0.45 }));
  s.push(ellipse(5.4, 4.8, 3.4, 2.4, { fill: C.cheek, opacity: 0.55 }));
  s.push(eyeAt(7.8, -1.4, f, C, X, 1));
  if (X.detail === 2 && f.eyes !== 'wide') s.push(path('M4.8 -2.8l-1.6 -0.8M4.6 -0.8l-1.8 0.3', { stroke: C.skinSh, sw: sw(0.9 * X.lw) }));
  s.push(brow(7.6, -6.4, 1, f.brows, C, X, 9));
  s.push(mouthUnder(f.mst, 13.4, 13.4, C, X));
  const strands = path('M9.6 7.4Q14 8.4 17 12.4M9.2 9.6Q12 10.8 13 13', { stroke: C.hairSh, sw: sw(0.9 * X.lw) });
  s.push(moustache(liftPts(MST_SIDE, f.mst, 5.4, 11), C, X, f.mst === 'rest' ? strands : ''));
  s.push(ellipse(14.4, 2.4, 4.3, 3.8, { fill: C.nose, stroke: INK, sw: sw(o * 0.75) }));
  if (X.detail) s.push(circle(13.4, 1, 1.1, { fill: '#ffffff', opacity: 0.8 }));
  return s.join('');
}

function headBack(hat: boolean, shine: boolean, C: Pal, X: Ink): string {
  const s: string[] = [];
  const o = OUT * X.lw;
  // The moustache's tips show past his cheeks even from behind.
  for (const m of [-1, 1]) s.push(path(puff(m * 14.8, 12.2, 3.2, 2.2, 4, 6, 0.2), { fill: C.hair, stroke: INK, sw: sw(o * 0.8) }));
  for (const x of [-15.2, 15.2]) s.push(ellipse(x, 1.6, 3.3, 4.8, { fill: C.skin, stroke: INK, sw: sw(o * 0.8) }));
  s.push(path('M-6 8H6L6.6 18H-6.6Z', { fill: C.skin, stroke: INK, sw: sw(o) }));
  s.push(cel(blob(FACE), C.skin, C.skinSh, -9, -12, 0.8, o));
  // The white fringe from ear to ear round the back.
  s.push(fringeBack(C, X));
  if (!hat) s.push(baldTop(C, X, shine, false));
  return s.join('');
}

/** The fringe from behind: a row of white curls round the back of his
 *  head at ear height, merged into one inked shape. */
function fringeBack(C: Pal, X: Ink): string {
  const top: Pt[] = [];
  const bot: Pt[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const x = -15.4 + t * 30.8;
    const y = -4.4 + 6.6 * Math.sin(t * Math.PI);
    top.push([x, y - (i === 0 || i === 10 ? 0 : 1.6)]);
    bot.push([x, y + 3.4 + (i % 2 ? 1.1 : -0.2)]);
  }
  const d = blob([...top, ...bot.reverse()]);
  let s = path(d, { fill: C.hair, stroke: INK, sw: sw(OUT * X.lw * 0.8) });
  if (X.detail) s += path(curve(top.slice(2, 9).map(([x, y]) => [x, y + 2.2] as Pt)), { stroke: C.hairSh, sw: sw(0.9 * X.lw) });
  return s;
}

// ---- the hat (origin: the brim's centre) --------------------------------------------

function brimPts(): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = 26.4 + (i % 2 ? -0.7 : 0.5);
    const c = Math.cos(a);
    // The floppy sides droop.
    pts.push([c * r, Math.sin(a) * 6.4 + 2.4 * c ** 4]);
  }
  return pts;
}
const BRIM = brimPts();
const CROWN: Pt[] = [[-12.4, -0.6], [-12.8, -7], [-10, -13.4], [-4, -16.2], [4, -16.2], [10, -13.4], [12.8, -7], [12.4, -0.6], [6, 0.8], [0, 1.2], [-6, 0.8]];
const BRIM_SIDE: Pt[] = [[-25, 1.4], [-14, -1.8], [0, -2.6], [14, -1.6], [25, 1.8], [26.8, 3.6], [22, 3.6], [12, 2.6], [0, 2.2], [-12, 2.8], [-22, 3.8], [-26.6, 3.2]];
const CROWN_SIDE: Pt[] = [[-12, -0.6], [-12.6, -7], [-9.4, -13.4], [-3, -16], [4, -15.6], [9.6, -12.6], [11.8, -6.4], [11.4, -0.4], [0, 0.8]];

function feather(flip: boolean, C: Pal, X: Ink): string {
  const d = 'M8.2 -1.4C8.6 -9 12 -17 20.4 -24.8C19.6 -15.6 16.4 -8.6 11 -0.6Z';
  let s = path(d, { fill: C.feather, stroke: INK, sw: sw(1.4 * X.lw) });
  if (X.detail) {
    s += path('M9.6 -1.4Q12.8 -12 19.6 -23.6', { stroke: C.featherSh, sw: sw(0.9 * X.lw) });
    if (X.detail === 2) s += path('M16.6 -14.6l2.4 -0.4M14.2 -9.4l2.4 -0.2M12.4 -4.8l2 0', { stroke: INK, sw: sw(0.8 * X.lw) });
  }
  return flip ? group(s, 'scale(-1 1)') : s;
}

function hatFront(C: Pal, X: Ink, back = false): string {
  const o = OUT * X.lw;
  const s: string[] = [];
  s.push(cel(blob(BRIM), C.hat, C.hatSh, -14, -5, 0.86, o));
  if (X.detail) s.push(path('M-24.6 -1.4Q-20 -5.4 -12 -6.2M12 -6.2Q20 -5.4 24.6 -1.4', { stroke: C.hatLt, sw: sw(1.2 * X.lw), opacity: 0.9 }));
  s.push(cel(blob(CROWN), C.hat, C.hatSh, -8, -14, 0.86, o));
  s.push(path('M-12.7 -4.4Q0 -2.4 12.7 -4.4L12.5 -0.8Q0 1.6 -12.5 -0.8Z', { fill: C.band, stroke: INK, sw: sw(o * 0.7) }));
  if (X.detail) s.push(path('M-7.6 -11.6Q-4 -14.4 1 -14.6', { stroke: C.hatLt, sw: sw(1.4 * X.lw) }));
  s.push(feather(back, C, X));
  return s.join('');
}

function hatSide(C: Pal, X: Ink): string {
  const o = OUT * X.lw;
  return (
    cel(blob(BRIM_SIDE), C.hat, C.hatSh, -14, -2, 0.86, o) +
    cel(blob(CROWN_SIDE), C.hat, C.hatSh, -8, -14, 0.86, o) +
    path('M-12.4 -4.4Q0 -3 11.7 -4.2L11.4 -0.6Q0 1.4 -12 -0.8Z', { fill: C.band, stroke: INK, sw: sw(o * 0.7) }) +
    (X.detail ? path('M-7 -11.6Q-3 -14.6 2 -14.6', { stroke: C.hatLt, sw: sw(1.4 * X.lw) }) : '') +
    feather(true, C, X)
  );
}

function hatAt(view: View, C: Pal, X: Ink): string {
  if (view === 'side') return hatSide(C, X);
  return hatFront(C, X, view === 'back');
}

// ---- props ------------------------------------------------------------------------

/** A gold elephant (the book's cover), centred at x y, `r` its size. */
function goldElephant(x: number, y: number, r: number, C: Pal): string {
  return group(
    path('M-5 1.6Q-5.6 -3.6 -1 -4Q2.4 -6.6 4.6 -3.4Q6.6 -1.4 5.4 2.4L6.2 4.6L4.6 4.6L4 2.8L-2.4 2.8L-3 4.6L-4.6 4.6Z', { fill: C.bookGold }) +
      path('M4.8 -2.6Q7.6 -1 6.6 2.2', { stroke: C.bookGold, sw: 1.3 }) +
      path('M-0.4 -3.2Q-2.6 -1.6 -1.2 0.8', { stroke: C.book, sw: 0.8 }),
    `translate(${f1(x)} ${f1(y)}) scale(${r})`
  );
}

/** The closed book, cover to the front: centre, width, height, tilt. */
function bookClosed(c: Pt, w: number, h: number, tilt: number, C: Pal, X: Ink): string {
  const o = OUT * X.lw;
  const s: string[] = [];
  // Pages showing at the top and right edge, the cover over them.
  s.push(path(`M${f1(-w / 2 + 1.4)} ${f1(-h / 2 - 1.4)}H${f1(w / 2 + 1.4)}V${f1(h / 2 - 1.4)}H${f1(w / 2)}V${f1(-h / 2)}H${f1(-w / 2)}Z`, { fill: C.page, stroke: INK, sw: sw(o * 0.6) }));
  s.push(cel(`M${f1(-w / 2)} ${f1(-h / 2)}H${f1(w / 2)}V${f1(h / 2)}H${f1(-w / 2)}Z`, C.book, C.bookSh, -w / 2, -h / 2, 0.88, o));
  s.push(path(`M${f1(-w / 2 + 2)} ${f1(-h / 2)}V${f1(h / 2)}`, { stroke: C.bookSh, sw: sw(X.lw) }));
  if (X.detail) {
    s.push(path(`M${f1(-w * 0.3)} ${f1(-h * 0.33)}H${f1(w * 0.36)}M${f1(-w * 0.22)} ${f1(-h * 0.22)}H${f1(w * 0.28)}`, { stroke: C.bookGold, sw: sw(1.1 * X.lw) }));
    if (X.detail === 2) s.push(text(1, h * 0.36, 'ENGLISH for ELEPHANTS', { size: 1.5, fill: C.bookGold, weight: 700 }));
  }
  s.push(goldElephant(1, h * 0.06, w / 15, C));
  return group(s, `translate(${P(c)}) rotate(${f1(tilt)})`);
}

/** The open book seen from in front of the reader (its back): the two
 *  covers in a shallow V, the spine down the middle; `turn` lifts a page
 *  over the top. */
function bookOpen(c: Pt, w: number, h: number, turn: number, C: Pal, X: Ink): string {
  const o = OUT * X.lw;
  const s: string[] = [];
  // Page edges over the top of the covers.
  s.push(path(`M${f1(-w / 2 + 0.6)} ${f1(-h / 2 + 0.6)}Q${f1(-w / 4)} ${f1(-h / 2 - 2.6)} 0 ${f1(-h / 2 - 0.4)}Q${f1(w / 4)} ${f1(-h / 2 - 2.6)} ${f1(w / 2 - 0.6)} ${f1(-h / 2 + 0.6)}Z`, { fill: C.page, stroke: INK, sw: sw(o * 0.6) }));
  if (turn) {
    // A page standing up as it turns over.
    s.push(path(`M0 ${f1(-h / 2 - 0.4)}Q${f1(-w * 0.1)} ${f1(-h / 2 - 9 * turn)} ${f1(-w * 0.34)} ${f1(-h / 2 - 7.4 * turn)}Q${f1(-w * 0.2)} ${f1(-h / 2 - 2.4)} 0 ${f1(-h / 2 - 0.4)}Z`, { fill: C.page, stroke: INK, sw: sw(o * 0.6) }));
  }
  const left = `M${f1(-w / 2)} ${f1(-h / 2 + 0.4)}Q${f1(-w / 4)} ${f1(-h / 2 - 1)} 0 ${f1(-h / 2 + 1.6)}V${f1(h / 2 + 0.6)}Q${f1(-w / 4)} ${f1(h / 2 - 1)} ${f1(-w / 2)} ${f1(h / 2)}Z`;
  const right = `M${f1(w / 2)} ${f1(-h / 2 + 0.4)}Q${f1(w / 4)} ${f1(-h / 2 - 1)} 0 ${f1(-h / 2 + 1.6)}V${f1(h / 2 + 0.6)}Q${f1(w / 4)} ${f1(h / 2 - 1)} ${f1(w / 2)} ${f1(h / 2)}Z`;
  s.push(cel(left, C.bookSh, mix(C.bookSh, INK, 0.3), -w / 2, -h / 2, 0.9, o));
  s.push(cel(right, C.book, C.bookSh, 0, -h / 2, 0.9, o));
  s.push(goldElephant(w / 4 + 0.2, 0.6, w / 26, C));
  return group(s, `translate(${P(c)})`);
}

/** The purple GROW-A-PET XXL capsule, centred, `ang` degrees. */
function capsule(c: Pt, len: number, ang: number, C: Pal, X: Ink, flipText = false): string {
  const o = OUT * X.lw;
  const r = len * 0.28;
  const hl = len / 2 - r;
  const d = `M${f1(-hl)} ${f1(-r)}H${f1(hl)}A${f1(r)} ${f1(r)} 0 0 1 ${f1(hl)} ${f1(r)}H${f1(-hl)}A${f1(r)} ${f1(r)} 0 0 1 ${f1(-hl)} ${f1(-r)}Z`;
  const s: string[] = [cel(d, C.cap, C.capSh, -hl, -r, 0.84, o)];
  s.push(path(`M0 ${f1(-r)}V${f1(r)}`, { stroke: C.capSh, sw: sw(X.lw) }));
  s.push(path(`M${f1(-hl - r * 0.4)} ${f1(-r * 0.5)}H${f1(-r * 0.2)}`, { stroke: C.capLt, sw: sw(Math.max(1, r * 0.3)), opacity: 0.9 }));
  if (X.detail) {
    const t = text(hl * 0.55, r * 0.42, 'XXL', { size: r * 1.05, fill: '#ffffff', weight: 900 });
    // `flipText`: turned half round in place, for a capsule that leans
    // back far enough to put its letters upside down.
    s.push(flipText ? group(t, `rotate(180 ${f1(hl * 0.55)} ${f1(r * 0.04)})`) : t);
  }
  return group(s, `translate(${P(c)}) rotate(${f1(ang)})`);
}

/** Grandpa's matchbox seat under the bed (front: its striking side, the
 *  label on top; side: its end). */
function matchbox(view: View, C: Pal, X: Ink): string {
  const o = OUT * X.lw;
  const hw = view === 'side' ? 9 : 22;
  const s: string[] = [];
  // The long side: a red box with a cream label (a flame on it), the brown
  // striking strip at its end; the top seen from just above.
  s.push(path(`M${-hw} -7L${-hw + 2.4} -11H${hw + 2.4}L${hw} -7Z`, { fill: C.boxSh, stroke: INK, sw: sw(o) }));
  s.push(cel(`M${-hw} -7H${hw}V0H${-hw}Z`, C.box, C.boxSh, -hw, -7, 0.9, o));
  if (view === 'side') s.push(path(`M${-hw + 1.6} -5.4H${hw - 1.6}V-1.6H${-hw + 1.6}Z`, { fill: C.strike, stroke: INK, sw: sw(0.7 * X.lw) }));
  else {
    s.push(path(`M${-hw + 4} -5.6H${hw - 4}V-1.4H${-hw + 4}Z`, { fill: C.label, stroke: INK, sw: sw(0.7 * X.lw) }));
    s.push(path('M0 -1.8C-1.8 -2.4 -1.6 -4 0 -5.2C0.2 -4 1.6 -3.6 1.2 -2.4C1 -2 0.6 -1.8 0 -1.8Z', { fill: C.band }));
    if (X.detail) s.push(path(`M${-hw + 6} -3.6H-3.4M3.4 -3.6H${hw - 6}`, { stroke: C.boxSh, sw: sw(0.8 * X.lw) }));
  }
  return s.join('');
}

// ---- the figure -------------------------------------------------------------------

interface Leg {
  hip: Pt;
  knee: Pt;
  ankle: Pt;
  /** Foot rotation (radians, + = toe up in the side view). */
  rot: number;
}

interface Arm {
  hand: Pt;
  /** Elbow bend side (see `ik`). */
  bend: number;
  kind: HandKind;
  /** The hand's direction (radians); default: along the forearm. */
  ang?: number;
  /** Back view: the arm is in front of his body (drawn behind it). */
  front?: boolean;
}

/** The hat, if it is not on his head: in the air or in his hands. */
interface FreeHat {
  at: Pt;
  rot: number;
}

interface GPose {
  view: View;
  /** The pelvis. */
  hip: Pt;
  /** Side: [far, near]; front/back: [screen left, screen right]. */
  legs: [Leg, Leg];
  /** Side view: the upper body's lean (degrees, + forward). */
  lean: number;
  breath: number;
  arms: [Arm, Arm];
  head: { dx: number; dy: number; tilt: number };
  face: Face;
  /** The hat: on his head, off (nowhere), or free. */
  hat: 'on' | 'off' | FreeHat;
  /** The bald head shines (two white strokes). */
  shine: boolean;
  /** Props in front of him (after the arms, before the hands). */
  props?: string;
  /** Behind everything (the matchbox). */
  under?: string;
  /** Over everything (motion lines). */
  over?: string;
  /** The side view's far leg is hidden (on Peanut's far side). */
  noFarLeg?: boolean;
  /** Seated: from the front his knees come in front of his tummy. */
  seated?: boolean;
}

/** Leg lengths, the standing ankle, the hip-to-shoulder line. */
const THIGH = 13;
const SHIN = 12.5;
const ANK = -6;
const TORSO = 30;
const UPPER = 13;
const FORE = 12.5;
const HEAD_UP = 15;

const shoulderY = (p: GPose): number => p.hip[1] - TORSO - p.breath * 0.6;

function legFront(l: Leg, side: number, C: Pal, X: Ink): string {
  const s: string[] = [limb([l.hip, l.knee, l.ankle], [7.2, 6.2], [C.skin, C.sock], [C.skinSh, C.sockSh], X, -side)];
  // A knobbly knee above the sock, the sock's turned-down top.
  const a = dirOf(l.knee, l.ankle);
  s.push(circle(l.knee[0], l.knee[1], 4.1, { fill: C.skin, stroke: INK, sw: sw(OUT * X.lw * 0.8) }));
  if (X.detail) s.push(path(`M${f1(l.knee[0] - 1.8)} ${f1(l.knee[1] - 0.6)}q1.2 1.4 3 0.4`, { stroke: C.skinSh, sw: sw(0.9 * X.lw) }));
  const t = toward(l.knee, a, 3.6);
  const n = a + Math.PI / 2;
  s.push(segL(toward(t, n, 3.9), toward(t, n, -3.9), INK, 2.6 + OUT * X.lw * 1.6));
  s.push(segL(toward(t, n, 3.5), toward(t, n, -3.5), C.sock, 2.4));
  return s.join('');
}

function legSide(l: Leg, isFar: boolean, C0: Pal, X: Ink): string {
  const C = isFar ? darkPal(C0) : C0;
  return legFront(l, -1, C, X);
}

const darkCache = new Map<Pal, Pal>();
function darkPal(C: Pal): Pal {
  let d = darkCache.get(C);
  if (!d) {
    d = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, mix(v, INK, 0.22)])) as Pal;
    darkCache.set(C, d);
  }
  return d;
}

function sandalFront(l: Leg, side: number, back: boolean, C: Pal, X: Ink): string {
  const o = OUT * X.lw;
  const [x, y] = l.ankle;
  const s: string[] = [];
  s.push(path(`M${f1(x - 5.2)} ${f1(y + 4.6)}Q${f1(x - 5.4)} ${f1(y + 6.6)} ${f1(x - 3.4)} ${f1(y + 6.6)}H${f1(x + 3.4)}Q${f1(x + 5.4)} ${f1(y + 6.6)} ${f1(x + 5.2)} ${f1(y + 4.6)}Z`, { fill: C.sole, stroke: INK, sw: sw(o) }));
  s.push(ellipse(x + side * 0.4, y + 3.2, 4.3, 2.9, { fill: C.sock, stroke: INK, sw: sw(o) }));
  if (X.detail) {
    if (back) s.push(strap(`M${f1(x - 3.2)} ${f1(y + 1.6)}Q${f1(x)} ${f1(y + 3)} ${f1(x + 3.2)} ${f1(y + 1.6)}`, C.sandal, 1.6, X));
    else {
      s.push(strap(`M${f1(x - 3.8)} ${f1(y + 3.6)}Q${f1(x)} ${f1(y + 2.2)} ${f1(x + 3.8)} ${f1(y + 3.6)}`, C.sandal, 1.7, X));
      s.push(strap(`M${f1(x)} ${f1(y + 2.8)}L${f1(x)} ${f1(y + 0.2)}`, C.sandal, 1.4, X));
    }
  } else s.push(path(`M${f1(x - 4)} ${f1(y + 3.6)}H${f1(x + 4)}`, { stroke: C.sandal, sw: sw(1.6 * X.lw) }));
  return s.join('');
}

function sandalSide(l: Leg, isFar: boolean, C0: Pal, X: Ink): string {
  const C = isFar ? darkPal(C0) : C0;
  const o = OUT * X.lw;
  const s: string[] = [];
  const g = -ANK; // ankle to ground
  s.push(path(`M-4.6 ${g - 1.6}H8.6Q10 ${g - 1.6} 10 ${g - 0.4}Q10 ${g + 0.4} 8.8 ${g + 0.4}H-4Q-5.4 ${g + 0.4} -5.4 ${g - 0.6}Q-5.4 ${g - 1.6} -4.6 ${g - 1.6}Z`, { fill: C.sole, stroke: INK, sw: sw(o) }));
  s.push(path(blob([[-3.6, -1.4], [0.4, -2.2], [3.4, 1.4], [7.4, 2.8], [9.2, 4], [8.4, 4.6], [-3, 4.6], [-4.4, 1.8]]), { fill: C.sock, stroke: INK, sw: sw(o) }));
  if (X.detail) {
    s.push(strap('M2.4 0.6L4.4 4.4', C.sandal, 1.6, X));
    s.push(strap('M6.6 2.6L7.4 4.4', C.sandal, 1.4, X));
    s.push(strap('M-3.2 0.8Q-0.4 1.8 2.6 0.8', C.sandal, 1.4, X));
  } else s.push(path('M1 2L5 4', { stroke: C.sandal, sw: sw(1.6 * X.lw) }));
  return group(s, `translate(${P(l.ankle)}) rotate(${f1(deg(-l.rot))})`);
}

/** One leg of the baggy shorts round the thigh (from hip towards knee). */
function shortsTube(l: Leg, C: Pal, X: Ink, len = 9.6): string {
  const a = dirOf(l.hip, l.knee);
  const thigh = Math.hypot(l.knee[0] - l.hip[0], l.knee[1] - l.hip[1]);
  const L = Math.min(len, thigh + 1.4);
  const n = a + Math.PI / 2;
  const top = toward(l.hip, a, -2.4);
  const hem = toward(l.hip, a, L);
  const pts: Pt[] = [toward(top, n, 6.8), toward(hem, n, 7.8), toward(toward(hem, a, 1), n, 0), toward(hem, n, -7.8), toward(top, n, -6.8)];
  const d = blob([pts[0], lerp(pts[0], pts[1], 0.5), pts[1], pts[2], pts[3], lerp(pts[3], pts[4], 0.5), pts[4]]);
  let s = cel(d, C.shorts, C.shortsSh, top[0] - 4, top[1] - 4, 0.84, OUT * X.lw);
  if (X.detail) s += path(`M${P(toward(toward(hem, a, -1.6), n, 6.4))}Q${P(toward(hem, a, -0.6))} ${P(toward(toward(hem, a, -1.6), n, -6.4))}`, { stroke: C.shortsDk, sw: sw(X.lw) });
  return s;
}

/** A shorts leg seen end-on (seated, from the front): a round blob over
 *  the thigh with the hem's opening round the knee. */
function kneeBlob(l: Leg, C: Pal, X: Ink): string {
  const c = lerp(l.hip, l.knee, 0.45);
  const side = Math.sign(l.knee[0] - l.hip[0]) || 1;
  let s = cel(blob([[c[0] - 7.6, c[1] - 1], [c[0] - 4, c[1] - 6.6], [c[0] + 4, c[1] - 6.6], [c[0] + 7.6, c[1] - 1], [c[0] + 6, c[1] + 5.4], [c[0], c[1] + 6.6], [c[0] - 6, c[1] + 5.4]]), C.shorts, C.shortsSh, c[0] - 5, c[1] - 5, 0.84, OUT * X.lw);
  if (X.detail) s += path(`M${f1(c[0] - 5.4)} ${f1(c[1] + 3.6)}Q${f1(c[0])} ${f1(c[1] + 6.4)} ${f1(c[0] + 5.4)} ${f1(c[1] + 3.6)}`, { stroke: C.shortsDk, sw: sw(X.lw) });
  void side;
  return s;
}

function shortsSeat(p: GPose, C: Pal, X: Ink): string {
  const [hx, hy] = p.hip;
  if (p.view === 'side') return cel(blob([[hx - 13, hy - 6.6], [hx, hy - 7.4], [hx + 12, hy - 6.4], [hx + 12.6, hy + 0.6], [hx + 4, hy + 4.4], [hx - 8, hy + 4.4], [hx - 13.8, hy + 0.4]]), C.shorts, C.shortsSh, hx - 10, hy - 6, 0.86, OUT * X.lw);
  return cel(blob([[hx - 17.4, hy - 7], [hx, hy - 7.6], [hx + 17.4, hy - 7], [hx + 18.4, hy - 0.6], [hx + 10, hy + 2.6], [hx, hy + 1.4], [hx - 10, hy + 2.6], [hx - 18.4, hy - 0.6]]), C.shorts, C.shortsSh, hx - 13, hy - 6, 0.86, OUT * X.lw);
}

const TORSO_F: Pt[] = [[-14, -30], [-7, -31.6], [7, -31.6], [14, -30], [19.4, -24], [22.4, -14], [21.6, -5.4], [17, -0.4], [8, 1.6], [0, 1.8], [-8, 1.6], [-17, -0.4], [-21.6, -5.4], [-22.4, -14], [-19.4, -24]];
const TORSO_S: Pt[] = [[-8, -31.4], [4, -31.8], [10.6, -27], [16.6, -18], [18.4, -8.6], [15, -1.4], [6, 1.6], [-6, 1.8], [-11.6, -1.6], [-13.2, -11.6], [-12, -23]];

function torsoPts(pts: Pt[], p: GPose): Pt[] {
  const [hx, hy] = p.hip;
  return pts.map(([x, y]) => [hx + x * (1 + p.breath * 0.02), hy + y - (y < -20 ? p.breath * 0.6 : 0)] as Pt);
}

function torsoFront(p: GPose, C: Pal, X: Ink): string {
  const [hx, hy] = p.hip;
  const o = OUT * X.lw;
  const s: string[] = [];
  const pts = torsoPts(TORSO_F, p);
  const top = hy - 31.6 - p.breath * 0.6;
  // The waistcoat's two points over the shorts.
  s.push(path(`M${f1(hx - 7)} ${f1(hy + 1)}L${f1(hx - 1.4)} ${f1(hy + 4.6)}L${f1(hx)} ${f1(hy + 1.6)}L${f1(hx + 1.4)} ${f1(hy + 4.6)}L${f1(hx + 7)} ${f1(hy + 1)}Z`, { fill: C.vestSh, stroke: INK, sw: sw(o * 0.8) }));
  s.push(cel(blob(pts), C.vest, C.vestSh, hx - 12, hy - 26, 0.86, o));
  // The white shirt in the V, its lapel edges inked.
  s.push(path(`M${f1(hx - 6.6)} ${f1(top + 0.6)}L${f1(hx)} ${f1(hy - 17)}L${f1(hx + 6.6)} ${f1(top + 0.6)}Z`, { fill: C.shirt }));
  s.push(path(`M${f1(hx - 6.6)} ${f1(top + 0.6)}L${f1(hx)} ${f1(hy - 17)}L${f1(hx + 6.6)} ${f1(top + 0.6)}`, { stroke: INK, sw: sw(o * 0.75) }));
  if (X.detail) {
    s.push(path(`M${f1(hx)} ${f1(hy - 17)}L${f1(hx)} ${f1(hy + 1.6)}`, { stroke: C.vestSh, sw: sw(1.1 * X.lw) }));
    const ys = [-13.6, -9, -4.4];
    for (const y of ys) s.push(circle(hx + 2, hy + y, 1.3, { fill: C.gold, stroke: INK, sw: sw(0.7 * X.lw) }));
    // Pocket welts and a gold watch chain.
    s.push(path(`M${f1(hx - 15.6)} ${f1(hy - 9)}h6M${f1(hx + 9.6)} ${f1(hy - 9)}h6`, { stroke: C.vestSh, sw: sw(1.4 * X.lw) }));
    if (X.detail === 2) s.push(path(`M${f1(hx + 2)} ${f1(hy - 9)}Q${f1(hx + 6.4)} ${f1(hy - 4.6)} ${f1(hx + 11)} ${f1(hy - 8.6)}`, { stroke: C.gold, sw: sw(0.9 * X.lw) }));
  }
  return s.join('');
}

function torsoSide(p: GPose, C: Pal, X: Ink): string {
  const [hx, hy] = p.hip;
  const o = OUT * X.lw;
  const s: string[] = [];
  s.push(path(`M${f1(hx + 6)} ${f1(hy + 0.6)}L${f1(hx + 12.6)} ${f1(hy + 3.8)}L${f1(hx + 14)} ${f1(hy - 1.6)}Z`, { fill: C.vestSh, stroke: INK, sw: sw(o * 0.8) }));
  s.push(cel(blob(torsoPts(TORSO_S, p)), C.vest, C.vestSh, hx - 8, hy - 26, 0.86, o));
  const top = hy - 31.4 - p.breath * 0.6;
  s.push(path(`M${f1(hx + 4)} ${f1(top)}Q${f1(hx + 9)} ${f1(top + 2)} ${f1(hx + 12.4)} ${f1(hy - 24.6)}L${f1(hx + 8.6)} ${f1(hy - 22.6)}Z`, { fill: C.shirt, stroke: INK, sw: sw(o * 0.6) }));
  if (X.detail) {
    s.push(path(`M${f1(hx + 12.4)} ${f1(hy - 24.6)}Q${f1(hx + 17.2)} ${f1(hy - 12)} ${f1(hx + 13.4)} ${f1(hy + 0.4)}`, { stroke: C.vestSh, sw: sw(1.1 * X.lw) }));
    for (const [x, y] of [[14.6, -18.6], [16, -12.4], [15.4, -6.4]] as Pt[]) s.push(circle(hx + x, hy + y, 1.3, { fill: C.gold, stroke: INK, sw: sw(0.7 * X.lw) }));
    s.push(path(`M${f1(hx + 4)} ${f1(hy - 9.4)}h6`, { stroke: C.vestSh, sw: sw(1.4 * X.lw) }));
  }
  return s.join('');
}

function torsoBack(p: GPose, C: Pal, X: Ink): string {
  const [hx, hy] = p.hip;
  const o = OUT * X.lw;
  let s = cel(blob(torsoPts(TORSO_F, p)), C.vest, C.vestSh, hx - 16, hy - 30, 0.8, o);
  if (X.detail) {
    // The half-belt and its little buckle at the back.
    s += path(`M${f1(hx - 9)} ${f1(hy - 7.4)}H${f1(hx + 9)}V${f1(hy - 4.4)}H${f1(hx - 9)}Z`, { fill: C.vestSh, stroke: INK, sw: sw(o * 0.6) });
    s += path(`M${f1(hx - 1.6)} ${f1(hy - 8)}h3.2v4.2h-3.2Z`, { fill: C.gold, stroke: INK, sw: sw(0.7 * X.lw) });
    s += path(`M${f1(hx)} ${f1(hy - 30)}V${f1(hy - 8)}`, { stroke: C.vestSh, sw: sw(X.lw) });
  }
  return s;
}

/** The satchel: its strap across his chest, the bag on his left hip and
 *  its luggage label. `side`: on which screen side the bag hangs (front
 *  +1, back -1); the side view shows it on the near hip. */
function satchel(p: GPose, C: Pal, X: Ink): string {
  const [hx, hy] = p.hip;
  const o = OUT * X.lw;
  const s: string[] = [];
  if (p.view === 'side') {
    s.push(strap(`M${f1(hx + 1)} ${f1(hy - 31)}Q${f1(hx + 1.6)} ${f1(hy - 18)} ${f1(hx + 2)} ${f1(hy - 6)}`, C.bag, 2.8, X));
    s.push(bagAt([hx + 3, hy - 1], 4, false, C, X, o));
    return s.join('');
  }
  const m = p.view === 'back' ? -1 : 1;
  s.push(strap(`M${f1(hx - m * 12.6)} ${f1(hy - 29.6)}Q${f1(hx + m * 4)} ${f1(hy - 22)} ${f1(hx + m * 17)} ${f1(hy - 6)}`, C.bag, 3, X));
  s.push(bagAt([hx + m * 20.6, hy - 2.6], m * -8, p.view === 'back', C, X, o));
  return s.join('');
}

function bagAt(c: Pt, tilt: number, back: boolean, C: Pal, X: Ink, o: number): string {
  const s: string[] = [];
  s.push(cel('M-5.6 -4.4H5.6Q6.8 -4.4 6.8 -3.2V3.8Q6.8 5.4 5.2 5.4H-5.2Q-6.8 5.4 -6.8 3.8V-3.2Q-6.8 -4.4 -5.6 -4.4Z', C.bag, C.bagSh, -6, -4, 0.88, o));
  if (!back) {
    s.push(path('M-6.8 -3.4Q-6.8 -4.4 -5.6 -4.4H5.6Q6.8 -4.4 6.8 -3.4V0.6Q0 2.4 -6.8 0.6Z', { fill: C.bagLt, stroke: INK, sw: sw(o * 0.7) }));
    if (X.detail) s.push(path('M-1.2 0.4h2.4v2.4h-2.4Z', { fill: C.gold, stroke: INK, sw: sw(0.6 * X.lw) }));
    if (X.detail) {
      // The luggage label on its string.
      s.push(path('M4.6 -2.6Q7.2 1 6 5.8', { stroke: INK, sw: sw(0.6 * X.lw) }));
      const lab = path('M-4.6 -2.6H4.6V2.6H-4.6Z', { fill: C.label, stroke: INK, sw: sw(0.7 * X.lw) }) + path('M-4.6 -2.6H4.6V-1.2H-4.6Z', { fill: C.labelRed }) + circle(-3.4, 0.4, 0.5, { fill: INK });
      const words = X.detail === 2 ? text(0.6, 0.2, 'FIRST', { size: 1.5, fill: C.labelRed, weight: 900 }) + text(0.6, 1.9, 'CLASS', { size: 1.5, fill: C.labelRed, weight: 900 }) : path('M-2 0.4H3.4M-2 1.6H3', { stroke: C.labelRed, sw: sw(0.7 * X.lw) });
      s.push(group(lab + words, 'translate(5.6 8.6) rotate(14)'));
    }
  }
  return group(s, `translate(${P(c)}) rotate(${f1(tilt)})`);
}

/** The marigold garland round his neck: flowers along a Bézier. */
function garland(p: GPose, C: Pal, X: Ink): string {
  const [hx] = p.hip;
  const ny = shoulderY(p) - 1;
  let ctrl: Pt[];
  let n: number;
  if (p.view === 'side') {
    ctrl = [[hx - 5, ny - 0.6], [hx + 2, ny + 4], [hx + 10, ny + 4.6], [hx + 14.4, ny + 13.4]];
    n = 6;
  } else if (p.view === 'back') {
    ctrl = [[hx - 12.4, ny + 0.6], [hx - 6, ny + 5], [hx + 6, ny + 5], [hx + 12.4, ny + 0.6]];
    n = 7;
  } else {
    ctrl = [[hx - 11.6, ny - 0.6], [hx - 10.4, ny + 13.6], [hx + 10.4, ny + 13.6], [hx + 11.6, ny - 0.6]];
    n = 9;
  }
  const at = (t: number): Pt => {
    const u = 1 - t;
    return [0, 1].map((i) => u * u * u * ctrl[0][i] + 3 * u * u * t * ctrl[1][i] + 3 * u * t * t * ctrl[2][i] + t * t * t * ctrl[3][i]) as unknown as Pt;
  };
  if (!X.detail) {
    const pts = [0, 0.25, 0.5, 0.75, 1].map(at);
    const d = curve(pts);
    return path(d, { stroke: INK, sw: sw(3.6 + OUT * X.lw * 2) }) + path(d, { stroke: C.mari, sw: 3.6 });
  }
  const s: string[] = [];
  for (let i = 0; i < n; i++) {
    const [x, y] = at(i / (n - 1));
    const r = 3.1;
    s.push(path(puff(x, y, r, r * 0.92, 6, 11 + i, 0.24), { fill: i % 2 ? C.mariLt : C.mari, stroke: INK, sw: sw(0.9 * X.lw) }));
    if (X.detail === 2) s.push(path(puff(x - 0.3, y - 0.3, r * 0.5, r * 0.46, 5, 3 + i, 0.3), { fill: C.mariSh }));
  }
  return s.join('');
}

/** An arm: the shirt sleeve rolled up to the elbow, the bare forearm. */
function armLimb(sh: Pt, a: Arm, C: Pal, X: Ink, shadeSide: number): { art: string; end: Pt; ang: number } {
  const { mid, end } = ik(sh, a.hand, UPPER, FORE, a.bend);
  let art = limb([sh, mid, end], [7.6, 5.8], [C.shirt, C.skin], [C.shirtSh, C.skinSh], X, shadeSide);
  if (X.detail) {
    // The rolled sleeve: a fat ring just above the elbow.
    const ua = dirOf(sh, mid);
    const r = toward(mid, ua, -1.6);
    art += ellipse(r[0], r[1], 2.1, 4.8, { fill: C.shirt, stroke: INK, sw: sw(OUT * X.lw * 0.75), extra: `transform="rotate(${f1(deg(ua))} ${P(r)})"` });
  }
  return { art, end, ang: a.ang ?? dirOf(mid, end) };
}

function drawFigure(p: GPose, C: Pal, X: Ink): string {
  const s: string[] = [];
  if (p.under) s.push(p.under);
  const sy = shoulderY(p);
  const [hx, hy] = p.hip;
  if (p.view === 'side') {
    const [fl, nl] = p.legs;
    const shF: Pt = [hx - 2, sy + 0.6];
    const shN: Pt = [hx + 1, sy];
    const aF = armLimb(shF, p.arms[0], darkPal(C), X, -1);
    const aN = armLimb(shN, p.arms[1], C, X, -1);
    const hc: Pt = [hx + 2 + p.head.dx, sy - HEAD_UP + p.head.dy];
    const head = group(headSide(p.face, p.hat === 'on', p.shine, C, X) + (p.hat === 'on' ? group(hatAt('side', C, X), 'translate(-1 -12.4) rotate(-3)') : ''), `translate(${P(hc)}) rotate(${f1(p.head.tilt)})`);
    const lower: string[] = [];
    if (!p.noFarLeg) lower.push(legSide(fl, true, C, X), sandalSide(fl, true, C, X), shortsTube(fl, darkPal(C), X));
    lower.push(legSide(nl, false, C, X), sandalSide(nl, false, C, X));
    lower.push(shortsSeat(p, C, X), shortsTube(nl, C, X));
    const upper: string[] = [aF.art, hand(aF.end, aF.ang, p.arms[0].kind, darkPal(C), X), torsoSide(p, C, X), satchel(p, C, X), garland(p, C, X), head, aN.art];
    const upperFront: string[] = [p.props ?? '', hand(aN.end, aN.ang, p.arms[1].kind, C, X)];
    s.push(...lower);
    const up = upper.join('') + upperFront.join('');
    s.push(p.lean ? group(up, rotA(p.lean, hx, hy)) : up);
  } else {
    const back = p.view === 'back';
    const [ll, rl] = p.legs;
    const legs = [legFront(ll, -1, C, X), legFront(rl, 1, C, X), sandalFront(ll, -1, back, C, X), sandalFront(rl, 1, back, C, X)];
    const kneesFront = p.seated && !back;
    // Seated, seen from the front, the thighs point at us: round blobs.
    const tubes = kneesFront ? [ll, rl].map((l) => kneeBlob(l, C, X)) : [shortsTube(ll, C, X), shortsTube(rl, C, X)];
    if (kneesFront) s.push(shortsSeat(p, C, X));
    else s.push(...legs, ...tubes, shortsSeat(p, C, X));
    const shL: Pt = [hx - 15, sy];
    const shR: Pt = [hx + 15, sy];
    const aL = armLimb(shL, p.arms[0], C, X, 1);
    const aR = armLimb(shR, p.arms[1], C, X, 1);
    const hc: Pt = [hx + p.head.dx, sy - HEAD_UP + p.head.dy];
    const headArt = back ? headBack(p.hat === 'on', p.shine, C, X) : headFront(p.face, p.hat === 'on', p.shine, C, X);
    const head = group(headArt + (p.hat === 'on' ? group(hatAt(p.view, C, X), 'translate(0 -12)') : ''), `translate(${P(hc)}) rotate(${f1(p.head.tilt)})`);
    const armsBehind: string[] = [];
    const armsFront: string[] = [];
    const handsFront: string[] = [];
    for (const [a, art] of [[p.arms[0], aL], [p.arms[1], aR]] as Array<[Arm, typeof aL]>) {
      const h = hand(art.end, art.ang, a.kind, C, X, 3.5, a === p.arms[0] ? 1 : -1);
      if (back && a.front) armsBehind.push(art.art + h);
      else {
        armsFront.push(art.art);
        handsFront.push(h);
      }
    }
    s.push(...armsBehind);
    if (back) s.push(torsoBack(p, C, X), satchel(p, C, X), garland(p, C, X), head);
    else s.push(torsoFront(p, C, X), satchel(p, C, X), ...(kneesFront ? [...legs, ...tubes] : []), garland(p, C, X), head);
    s.push(...armsFront, p.props ?? '', ...handsFront);
  }
  if (p.hat !== 'on' && p.hat !== 'off') s.push(group(hatAt(p.view, C, X), `translate(${P(p.hat.at)}) rotate(${f1(p.hat.rot)})`));
  if (p.over) s.push(p.over);
  return s.join('');
}

// ---- poses ------------------------------------------------------------------------

/** Standing legs (hip x), with soft knees. */
function stand(view: View, hipX = 0, ankleY = ANK): { hip: Pt; legs: [Leg, Leg] } {
  if (view === 'side') {
    const hip: Pt = [hipX, ankleY - (THIGH + SHIN - 1.2)];
    const legs = [-1.6, 1.6].map((dx) => {
      const h: Pt = [hipX + 2.4 + dx * 0.5, hip[1]];
      const ankle: Pt = [hipX + 2.4 + dx - 0.6, ankleY];
      return { hip: h, knee: ik(h, ankle, THIGH, SHIN, 1).mid, ankle, rot: 0 };
    }) as [Leg, Leg];
    return { hip, legs };
  }
  const hip: Pt = [hipX, ankleY - (THIGH + SHIN - 1.4)];
  const legs = [-1, 1].map((side) => {
    const h: Pt = [hipX + side * 7.2, hip[1]];
    const ankle: Pt = [hipX + side * 8.4, ankleY];
    return { hip: h, knee: [(h[0] + ankle[0]) / 2 + side * 1.4, (h[1] + ankle[1]) / 2] as Pt, ankle, rot: 0 };
  }) as [Leg, Leg];
  return { hip, legs };
}

function base(view: View): GPose {
  const { hip, legs } = stand(view);
  const sy = hip[1] - TORSO;
  // Thumbs hooked in his waistcoat pockets, elbows out.
  const arms: [Arm, Arm] =
    view === 'side'
      ? [{ hand: [hip[0] + 12, sy + 20], bend: -1, kind: 'mitt', front: true }, { hand: [hip[0] + 14.4, sy + 19], bend: -1, kind: 'mitt', front: true }]
      : [{ hand: [hip[0] - 12.4, sy + 21], bend: -1, kind: 'mitt', front: true }, { hand: [hip[0] + 12.4, sy + 21], bend: 1, kind: 'mitt', front: true }];
  return { view, hip, legs, lean: 0, breath: 0, arms, head: { dx: 0, dy: 0, tilt: 0 }, face: face0(), hat: 'on', shine: false };
}

/** The back view mirrors a front pose (so a raised right hand stays his
 *  right hand when he turns round). */
function mirrorPose(p: GPose): GPose {
  const m = (q: Pt): Pt => [-q[0], q[1]];
  const ml = (l: Leg): Leg => ({ ...l, hip: m(l.hip), knee: m(l.knee), ankle: m(l.ankle) });
  const ma = (a: Arm): Arm => ({ ...a, hand: m(a.hand), bend: -a.bend, ang: a.ang === undefined ? undefined : Math.PI - a.ang });
  const out: GPose = { ...p, hip: m(p.hip), legs: [ml(p.legs[1]), ml(p.legs[0])], arms: [ma(p.arms[1]), ma(p.arms[0])], head: { ...p.head, dx: -p.head.dx, tilt: -p.head.tilt } };
  if (p.hat !== 'on' && p.hat !== 'off') out.hat = { at: m(p.hat.at), rot: -p.hat.rot };
  return out;
}

const BREATH = [0, 0, 1, 1, 1, 1, 0, 0];

function idlePose(view: View, f: number): GPose {
  const p = base(view);
  const b = BREATH[f % 8];
  p.breath = b;
  p.head.dy = -b * 0.5;
  p.face.eyes = f === 6 ? 'blink' : 'open';
  p.face.mst = f === 2 ? 'twitchL' : f === 3 ? 'twitchR' : 'rest';
  p.face.look = view === 'side' ? 0.6 : [0, 0, 0, 0.6, 0.6, 0, 0, 0][f % 8];
  p.head.tilt = view === 'side' ? 0 : [0, 0, 1, 1, 0, 0, -1, -1][f % 8];
  p.arms = p.arms.map((a) => ({ ...a, hand: [a.hand[0], a.hand[1] - b * 0.6] as Pt })) as [Arm, Arm];
  return p;
}

function walkPose(view: View, f: number): GPose {
  const p = base(view);
  const ph = (f / 8) * Math.PI * 2;
  if (view === 'side') {
    // Short, quick steps; the far and the near leg swing in turn.
    const leg = (q: number) => ({ th: 0.42 * Math.sin(q), k: 0.85 * Math.max(0, Math.cos(q)) ** 1.4 });
    const legs = [leg(ph + Math.PI), leg(ph)];
    const rel = (l: { th: number; k: number }): Pt => [Math.sin(l.th) * THIGH + Math.sin(l.th - l.k) * SHIN, Math.cos(l.th) * THIGH + Math.cos(l.th - l.k) * SHIN];
    const hipY = ANK - Math.max(rel(legs[0])[1], rel(legs[1])[1]);
    p.hip = [1, hipY];
    p.legs = legs.map((l, i) => {
      const h: Pt = [3.4 + (i ? 0.8 : -0.8), hipY];
      const knee: Pt = [h[0] + Math.sin(l.th) * THIGH, h[1] + Math.cos(l.th) * THIGH];
      const ankle: Pt = [knee[0] + Math.sin(l.th - l.k) * SHIN, knee[1] + Math.cos(l.th - l.k) * SHIN];
      const lift = ANK - ankle[1];
      return { hip: h, knee, ankle, rot: lift < -0.6 ? Math.max(-0.45, Math.min(0.6, (l.th - l.k) * 0.9)) : 0 };
    }) as [Leg, Leg];
    const sy = hipY - TORSO;
    const sw2 = Math.sin(ph);
    p.arms = [
      { hand: [p.hip[0] - 2 + sw2 * 9, sy + 22 - Math.abs(sw2) * 2], bend: 1, kind: 'fist' },
      { hand: [p.hip[0] + 1 - sw2 * 9, sy + 22 - Math.abs(sw2) * 2], bend: 1, kind: 'fist' },
    ];
    p.lean = 5;
    p.head.dy = 0.6 * Math.sin(ph * 2);
    p.head.tilt = 2 * Math.sin(ph * 2);
    p.breath = 0.5 + 0.5 * Math.sin(ph * 2);
    p.face.look = 0.8;
  } else {
    const hipY = ANK - (THIGH + SHIN - 1.4) - 1.4 * Math.abs(Math.sin(ph));
    p.hip = [0, hipY];
    p.legs = [-1, 1].map((side) => {
      const lift = 4.4 * Math.max(0, Math.sin(ph + (side < 0 ? 0 : Math.PI)));
      const h: Pt = [side * 7.2, hipY];
      const ankle: Pt = [side * 8.4, ANK - lift];
      return { hip: h, knee: [(h[0] + ankle[0]) / 2 + side * (1.4 + lift * 0.3), (h[1] + ankle[1]) / 2] as Pt, ankle, rot: 0 };
    }) as [Leg, Leg];
    const sy = hipY - TORSO;
    const a = Math.sin(ph);
    p.arms = [
      { hand: [-21, sy + 21 - a * 3], bend: -1, kind: 'fist' },
      { hand: [21, sy + 21 + a * 3], bend: 1, kind: 'fist' },
    ];
    p.head.tilt = 2.4 * a;
    p.head.dy = -0.6 * Math.abs(a);
  }
  p.face.mst = f % 4 === 1 ? 'smile' : 'rest';
  return p;
}

function talkPose(view: View, f: number): GPose {
  const p = base(view);
  const sy = p.hip[1] - TORSO;
  p.face.mst = (['open', 'rest', 'o', 'smile'] as Mst[])[f % 4];
  p.face.brows = [0.6, 0, 0.9, 0.2][f % 4];
  p.head.tilt = [3, -1, 2, 0][f % 4];
  p.head.dy = -[1, 0, 1, 0][f % 4];
  if (view === 'side') {
    // The near hand up: a finger raised ("All part of my plan!"), then the palm.
    p.arms[1] = f % 2 ? { hand: [p.hip[0] + 19, sy + 4], bend: -1, kind: 'open', ang: -1.1 } : { hand: [p.hip[0] + 15, sy - 4], bend: -1, kind: 'point', ang: -1.5 };
    p.face.look = 0.7;
  } else {
    p.arms[1] = f % 2 ? { hand: [p.hip[0] + 24, sy + 2], bend: 1, kind: 'open', ang: -0.9 } : { hand: [p.hip[0] + 20, sy - 6], bend: 1, kind: 'point', ang: -1.5 };
  }
  return p;
}

/** Ta-da! Arms wide, chest out — the hat flies up (0), then he catches it
 *  in one hand, the bald head shining (1). */
function tadaPose(view: View, f: number, C: Pal, X: Ink): GPose {
  const p = base(view);
  const sy = p.hip[1] - TORSO;
  p.breath = 1.6;
  p.face = { eyes: 'happy', look: 0, brows: 1, mst: 'laugh' };
  p.shine = true;
  if (view === 'side') {
    // The near arm goes out low in front (palm up: ta-da!), clear of his
    // face; the far one up behind him catches the hat (1), which then hangs
    // behind his head, so the shining head and the moustache stay in view.
    p.lean = -6;
    p.arms = [
      f ? { hand: [p.hip[0] - 10, sy - 23], bend: 1, kind: 'fist', ang: -2 } : { hand: [p.hip[0] - 14, sy - 14], bend: 1, kind: 'open', ang: -2 },
      { hand: [p.hip[0] + 22, sy + 7], bend: -1, kind: 'open', ang: -0.15 },
    ];
    if (f) {
      p.hat = 'off';
      p.under = group(hatAt('side', C, X), `${rotA(p.lean, p.hip[0], p.hip[1])} translate(${P([p.hip[0] - 11, sy - 32])}) rotate(-32) scale(-1 1)`);
    } else p.hat = { at: [p.hip[0] + 3, sy - 38], rot: 10 };
  } else {
    p.arms = [
      { hand: [p.hip[0] - 30, sy - 14], bend: 1, kind: 'open', ang: -2.4 },
      f ? { hand: [p.hip[0] + 27, sy - 23], bend: -1, kind: 'fist', ang: -1.2 } : { hand: [p.hip[0] + 30, sy - 14], bend: -1, kind: 'open', ang: -0.7 },
    ];
    p.hat = f ? { at: [p.hip[0] + 5, sy - 37], rot: 25 } : { at: [p.hip[0] - 2, sy - 44.6], rot: 14 };
  }
  if (!f) {
    // Whoosh lines under the flying hat.
    const [hx, hy] = (p.hat as FreeHat).at;
    p.over = path(`M${f1(hx - 8)} ${f1(hy + 8)}l-2 4M${f1(hx)} ${f1(hy + 9)}v4.4M${f1(hx + 8)} ${f1(hy + 8)}l2 4`, { stroke: '#ffffff', sw: 1.6 });
  }
  return p;
}

/** Ta-da, held: the hat in his hand, the bald head shining, laughing. */
function baldPose(view: View, f: number, C: Pal, X: Ink): GPose {
  const p = tadaPose(view, 1, C, X);
  p.breath = f ? 1.6 : 0.8;
  p.face = { ...p.face, mst: f ? 'laugh' : 'smile' };
  return p;
}

/** The hat back on: held over his head in both hands (0), on and patted (1). */
function hatPose(view: View, f: number): GPose {
  const p = base(view);
  const sy = p.hip[1] - TORSO;
  p.face = { eyes: f ? 'happy' : 'up', look: 0, brows: f ? 0.4 : 1, mst: f ? 'smile' : 'rest' };
  if (view === 'side') {
    if (f === 0) {
      p.hat = { at: [p.hip[0] + 1, sy - 34], rot: -3 };
      p.shine = true;
      p.arms = [
        { hand: [p.hip[0] - 10, sy - 22], bend: 1, kind: 'fist' },
        { hand: [p.hip[0] + 12, sy - 22], bend: -1, kind: 'fist' },
      ];
    } else p.arms[1] = { hand: [p.hip[0] + 4, sy - 25], bend: -1, kind: 'open', ang: -1.9 };
  } else if (f === 0) {
    p.hat = { at: [p.hip[0], sy - 33], rot: 0 };
    p.shine = true;
    p.arms = [
      { hand: [p.hip[0] - 21, sy - 26.4], bend: -1, kind: 'fist', ang: -1.9 },
      { hand: [p.hip[0] + 21, sy - 26.4], bend: 1, kind: 'fist', ang: -1.2 },
    ];
  } else p.arms[1] = { hand: [p.hip[0] + 10, sy - 30], bend: 1, kind: 'open', ang: -2.2 };
  return p;
}

/** Holding the book up in both hands, cover to the front. */
function presentPose(view: View, f: number, C: Pal, X: Ink): GPose {
  const p = base(view);
  const sy = p.hip[1] - TORSO;
  p.breath = 1;
  p.face = { eyes: f ? 'happy' : 'open', look: 0, brows: 0.8, mst: f ? 'laugh' : 'smile' };
  const lift = f ? 2 : 0;
  if (view === 'side') {
    const c: Pt = [p.hip[0] + 21, sy + 2 - lift];
    p.props = group(bookClosed([0, 0], 4, 22, 0, C, X), `translate(${P(c)}) rotate(${f ? -6 : 0})`);
    p.arms = [
      { hand: [c[0] - 1, c[1] + 4], bend: -1, kind: 'fist' },
      { hand: [c[0] + 0.4, c[1] + 6], bend: -1, kind: 'fist' },
    ];
    p.face.look = 0.8;
  } else {
    const c: Pt = [p.hip[0], sy + 7 - lift];
    p.props = bookClosed(c, 18, 23, f ? -4 : 0, C, X);
    p.arms = [
      { hand: [c[0] - 9.6, c[1] + 3], bend: -1, kind: 'fist' },
      { hand: [c[0] + 9.6, c[1] + 3], bend: 1, kind: 'fist' },
    ];
  }
  return p;
}

/** Seated legs: thighs forward, shins down to the floor (`seat`: the
 *  height of the hip). */
function seatedLegs(view: View, hipY: number, kneeUp = 0): { hip: Pt; legs: [Leg, Leg] } {
  if (view === 'side') {
    const hip: Pt = [-3, hipY];
    const legs = [-0.8, 0.8].map((dx) => {
      const h: Pt = [hip[0] + dx, hipY];
      const knee: Pt = [h[0] + 12.2, hipY - 1.4 - kneeUp];
      const ankle: Pt = [knee[0] + 1.4, ANK];
      return { hip: h, knee, ankle, rot: 0 };
    }) as [Leg, Leg];
    return { hip, legs };
  }
  const hip: Pt = [0, hipY];
  const legs = [-1, 1].map((side) => {
    const h: Pt = [side * 7, hipY];
    const knee: Pt = [side * 10.4, hipY - 2 - kneeUp];
    const ankle: Pt = [side * 10.8, ANK];
    return { hip: h, knee, ankle, rot: 0 };
  }) as [Leg, Leg];
  return { hip, legs };
}

/** In his armchair (not drawn), hands on his tummy. */
function sitPose(view: View, f: number, talk: boolean): GPose {
  const p = base(view);
  const { hip, legs } = seatedLegs(view, ANK - SHIN - 1.6);
  p.hip = hip;
  p.legs = legs;
  p.seated = true;
  const sy = hip[1] - TORSO;
  const b = talk ? f % 2 : BREATH[f % 8];
  p.breath = b;
  p.lean = view === 'side' ? -5 : 0;
  p.arms =
    view === 'side'
      ? [{ hand: [hip[0] + 13, sy + 19 - b * 0.6], bend: -1, kind: 'mitt', front: true }, { hand: [hip[0] + 15.6, sy + 21 - b * 0.6], bend: -1, kind: 'mitt', ang: 0.2, front: true }]
      : [{ hand: [-7, sy + 21 - b * 0.6], bend: -1, kind: 'mitt', ang: 0.2, front: true }, { hand: [7, sy + 21 - b * 0.6], bend: 1, kind: 'mitt', ang: Math.PI - 0.2, front: true }];
  if (talk) {
    p.face.mst = (['open', 'rest', 'o', 'smile'] as Mst[])[f % 4];
    p.face.brows = [0.6, 0, 0.9, 0.2][f % 4];
    p.head.tilt = [3, -1, 2, 0][f % 4];
    if (f % 2 === 0) p.arms[1] = view === 'side' ? { hand: [hip[0] + 18, sy + 2], bend: -1, kind: 'point', ang: -1.4 } : { hand: [hip[0] + 21, sy + 2], bend: 1, kind: 'point', ang: -1.4 };
  } else {
    p.head.dy = -b * 0.5;
    p.face.eyes = f === 5 ? 'blink' : f === 6 ? 'happy' : 'open';
    p.face.mst = f === 6 ? 'smile' : f === 2 ? 'twitchL' : 'rest';
  }
  if (view === 'side') p.face.look = 0.6;
  return p;
}

/** One hand up, waving. */
function wavePose(view: View, f: number): GPose {
  const p = base(view);
  const sy = p.hip[1] - TORSO;
  p.face = { eyes: 'happy', look: 0, brows: 0.6, mst: 'smile' };
  if (view === 'side') p.arms[1] = { hand: [p.hip[0] + 12 + f * 4, sy - 22], bend: -1, kind: 'open', ang: -1.6 + (f ? 0.4 : -0.3) };
  else p.arms[1] = { hand: [p.hip[0] + 24 + f * 3, sy - 20], bend: 1, kind: 'open', ang: -1.6 + (f ? 0.45 : -0.35) };
  return p;
}

/** The tiny Grandpa's jump out of the parcel: crouch, take-off, in the air
 *  with his arms up, landing. */
function jumpPose(view: View, f: number): GPose {
  const p = base(view);
  const sy0 = p.hip[1] - TORSO;
  const crouch = [7, 0, -12, 6][f % 4];
  if (view === 'side') {
    const legs = [-1, 1].map((i) => {
      const h: Pt = [i * 0.8, ANK - (THIGH + SHIN - 1.2) + crouch];
      const ankle: Pt = f === 2 ? [h[0] - 4 + i * 2, h[1] + 17] : f === 1 ? [h[0] - 2 + i, ANK - 2] : [h[0] - 1 + i, ANK];
      return { hip: h, knee: ik(h, ankle, THIGH, SHIN, 1).mid, ankle, rot: f === 1 ? -0.4 : 0 };
    }) as [Leg, Leg];
    p.legs = legs;
  } else {
    p.legs = [-1, 1].map((side) => {
      const h: Pt = [side * 7.2, ANK - (THIGH + SHIN - 1.4) + crouch];
      const ankle: Pt = f === 2 ? [side * 9.4, h[1] + 16] : [side * (8.4 + (f === 1 ? -1 : 1.4)), ANK - (f === 1 ? 1.6 : 0)];
      const k = ik(h, ankle, THIGH, SHIN, side).mid;
      return { hip: h, knee: [k[0], k[1]] as Pt, ankle, rot: 0 };
    }) as [Leg, Leg];
  }
  p.hip = [view === 'side' ? 0 : 0, p.legs[0].hip[1]];
  const sy = p.hip[1] - TORSO;
  void sy0;
  const up = f === 2 || f === 1;
  const m = view === 'side' ? 1 : 0;
  if (view === 'side') {
    p.arms = up
      ? [{ hand: [p.hip[0] - 4, sy - 22], bend: 1, kind: 'open', ang: -1.8 }, { hand: [p.hip[0] + 8, sy - 22], bend: -1, kind: 'open', ang: -1.3 }]
      : [{ hand: [p.hip[0] - 12, sy + 16], bend: 1, kind: 'fist' }, { hand: [p.hip[0] - 9, sy + 18], bend: 1, kind: 'fist' }];
    p.lean = f === 0 ? 14 : f === 3 ? 8 : 0;
  } else {
    p.arms = up
      ? [{ hand: [p.hip[0] - 20, sy - 20], bend: 1, kind: 'open', ang: -2.2 }, { hand: [p.hip[0] + 20, sy - 20], bend: -1, kind: 'open', ang: -0.9 }]
      : [{ hand: [p.hip[0] - 22, sy + 14], bend: -1, kind: 'fist' }, { hand: [p.hip[0] + 22, sy + 14], bend: 1, kind: 'fist' }];
  }
  void m;
  p.face = { eyes: f === 2 ? 'happy' : f === 0 ? 'squeeze' : 'open', look: view === 'side' ? 0.8 : 0, brows: up ? 1 : -0.4, mst: f === 2 ? 'laugh' : f === 1 ? 'o' : 'rest' };
  if (f === 2) p.over = '';
  return p;
}

/** Under the bed, on his matchbox, the tiny book open on his knees: reading
 *  (`page` 0..1: a page turning over) or looking up over it. */
function readPose(view: View, f: number, look: boolean, C: Pal, X: Ink): GPose {
  const p = base(view);
  const { hip, legs } = seatedLegs(view, -13.6, 5);
  p.hip = hip;
  p.legs = legs;
  p.seated = true;
  p.under = matchbox(view, C, X);
  const sy = hip[1] - TORSO;
  const turn = look ? 0 : f === 5 ? 1 : f === 4 || f === 6 ? 0.45 : 0;
  if (view === 'side') {
    const c: Pt = [hip[0] + 13.6, sy + 13];
    const ow = sw(OUT * X.lw * 0.6);
    p.props = group(
      path('M-8.4 -2.4L0 1.8L8.4 -2.4L8.8 -0.4L0 3.8L-8.8 -0.4Z', { fill: C.book, stroke: INK, sw: ow }) +
        path('M-8 -3.6Q-3.8 -4.8 0 0.8Q3.8 -4.8 8 -3.6L8.4 -2.4L0 1.8L-8.4 -2.4Z', { fill: C.page, stroke: INK, sw: ow }) +
        (turn ? path(`M0 0.8Q${f1(1.6 - turn * 2)} ${f1(-5 - turn * 3)} ${f1(-1 - turn * 3)} ${f1(-6 - turn * 2)}Q${f1(-0.6 - turn)} -2 0 0.8Z`, { fill: C.page, stroke: INK, sw: ow }) : ''),
      `translate(${P(c)}) rotate(-30)`
    );
    p.arms = [
      { hand: [c[0] - 3, c[1] + 1], bend: -1, kind: 'fist' },
      { hand: [c[0] + 1, c[1] + 1.6], bend: -1, kind: 'fist' },
    ];
    p.lean = look ? 0 : 8;
    p.head = { dx: look ? 0 : 0.6, dy: look ? 0 : 1.4, tilt: look ? -4 : 12 };
    p.face = { eyes: look ? 'up' : f === 2 ? 'blink' : 'down', look: 0.8, brows: look ? 1 : 0, mst: look ? (f ? 'twitchR' : 'rest') : f === 3 ? 'twitchL' : 'rest' };
  } else {
    const c: Pt = [0, sy + 17];
    p.props = view === 'back' ? '' : bookOpen(c, 21, 14, turn, C, X);
    p.arms = [
      { hand: [c[0] - 10.6, c[1] + 2], bend: -1, kind: 'fist', front: true },
      { hand: [c[0] + 10.6, c[1] + 2], bend: 1, kind: 'fist', front: true },
    ];
    p.head = { dx: 0, dy: look ? 0 : 2, tilt: look ? 0 : [0, 0, 1, 2, 2, 1, 0, 0][f] * (view === 'back' ? -1 : 1) };
    p.face = { eyes: look ? 'up' : f === 2 ? 'blink' : 'down', look: look ? 0 : [-0.6, -0.2, 0.2, 0.6, 0.6, 0, -0.4, -0.6][f], brows: look ? 1 + f * 0.3 : 0, mst: look ? (f ? 'twitchR' : 'rest') : f === 3 ? 'twitchL' : 'rest' };
  }
  return p;
}

// ---- texture sets -----------------------------------------------------------------

interface Size {
  k: number;
  X: Ink;
  w: number;
  h: number;
  gy: number;
}

const FULL: Size = { k: 1.06, X: { lw: 1 / 1.06, detail: 2 }, w: 84, h: 140, gy: 136 };
const TINY: Size = { k: 0.136, X: { lw: 1.9, detail: 0 }, w: 24, h: 22, gy: 21 };
const UNDER: Size = { k: 0.42, X: { lw: 1.4, detail: 1 }, w: 40, h: 52, gy: 50 };

const viewOf = (v: ActorVariant): View => (v === 'back' ? 'back' : v === 'side' ? 'side' : 'front');

function poseFor(view: View, pose: string, f: number, C: Pal, X: Ink): GPose {
  switch (pose) {
    case 'walk':
      return walkPose(view, f);
    case 'talk':
      return talkPose(view, f);
    case 'tada':
      return tadaPose(view, f, C, X);
    case 'bald':
      return baldPose(view, f, C, X);
    case 'hat':
      return hatPose(view, f);
    case 'present':
      return presentPose(view, f, C, X);
    case 'sit':
      return sitPose(view, f, false);
    case 'sittalk':
      return sitPose(view, f, true);
    case 'wave':
      return wavePose(view, f);
    case 'jump':
      return jumpPose(view, f);
    case 'read':
      return readPose(view, f, false, C, X);
    case 'look':
      return readPose(view, f, true, C, X);
    default:
      return idlePose(view, f);
  }
}

function drawSet(sz: Size) {
  return (variant: ActorVariant, pose: string, f: number): string => {
    const view = viewOf(variant);
    let p = poseFor(view, pose, f, PAL, sz.X);
    if (view === 'back') p = { ...mirrorPose(p), view: 'back' };
    // In the air: the tiny jump lifts him off the ground in the frame.
    const lift = pose === 'jump' && f === 2 ? 14 : 0;
    return group(drawFigure(p, PAL, sz.X), `translate(${f1(sz.w / 2)} ${sz.gy}) scale(${sz.k}) translate(0 ${-lift})`);
  };
}

export const GRANDPA_POSES = {
  idle: { frames: 8, frameRate: 5 },
  walk: { frames: 8, frameRate: 8 },
  talk: { frames: 4, frameRate: 8 },
  tada: { frames: 2, frameRate: 4 },
  bald: { frames: 2, frameRate: 4 },
  hat: { frames: 2, frameRate: 4 },
  present: { frames: 2, frameRate: 3 },
  sit: { frames: 8, frameRate: 4 },
  sittalk: { frames: 4, frameRate: 8 },
  wave: { frames: 2, frameRate: 4 },
};

/** Grandpa, full size (actor `grandpa`, baseScale 0.85): the kitchen. */
export const GRANDPA_ACTOR: SvgActorAsset = { key: 'grandpa', width: FULL.w, height: FULL.h, poses: GRANDPA_POSES, draw: drawSet(FULL) };

/** Grandpa as small as a finger (actor `tinygrandpa`, baseScale 1), in the
 *  parcel and on the bedroom floor. */
export const GRANDPA_TINY: SvgActorAsset = {
  key: 'grandpa-tiny',
  width: TINY.w,
  height: TINY.h,
  poses: { idle: { frames: 4, frameRate: 4 }, walk: { frames: 4, frameRate: 8 }, talk: { frames: 4, frameRate: 8 }, wave: { frames: 2, frameRate: 4 }, jump: { frames: 4, frameRate: 8 } },
  draw: (variant, pose, f) => drawSet(TINY)(variant, pose, pose === 'idle' || pose === 'walk' ? f * 2 : f),
};

/** Tiny Grandpa under the bed, where everything is drawn bigger (actor
 *  `tinygrandpa` in `underbed`): `read` on his matchbox is his stance
 *  while he is lost. */
export const GRANDPA_UNDER: SvgActorAsset = {
  key: 'grandpa-under',
  width: UNDER.w,
  height: UNDER.h,
  poses: { idle: { frames: 4, frameRate: 4 }, walk: { frames: 4, frameRate: 8 }, talk: { frames: 4, frameRate: 8 }, read: { frames: 8, frameRate: 3 }, look: { frames: 2, frameRate: 4 } },
  draw: (variant, pose, f) => drawSet(UNDER)(variant, pose, pose === 'idle' || pose === 'walk' ? f * 2 : f),
};

/** Room-only casts: the kitchen loads `GRANDPA_CAST`, the bedroom
 *  `GRANDPA_TINY_CAST`, the underbed `GRANDPA_UNDER_CAST`. */
export const GRANDPA_CAST: SvgActorAsset[] = [GRANDPA_ACTOR];
export const GRANDPA_TINY_CAST: SvgActorAsset[] = [GRANDPA_TINY];
export const GRANDPA_UNDER_CAST: SvgActorAsset[] = [GRANDPA_UNDER];

// ---- the rider --------------------------------------------------------------------

/** Grandpa's size on Peanut: Peanut design units per Grandpa design unit
 *  (the same ratio as tiny Grandpa to tiny Peanut). */
export const RIDER_SCALE = 0.33;

/** What the rider does in one of Peanut's frames. */
export interface RiderFrame {
  /** Sideways sway (Grandpa units) — with Peanut's walk. */
  sway: number;
  /** Lean back (-) or forward (+), degrees. */
  lean: number;
  /** 'hold': one hand on Peanut, the other on his hat (or the capsule up);
   *  'ears': hands over his ears (TOOT); 'panic': leaning back, knees up,
   *  holding on; 'wheee': one arm up; 'jolt': the hat jumps (ACHOO). */
  act: 'hold' | 'ears' | 'panic' | 'wheee' | 'jolt';
  eyes: Eyes;
  mst: Mst;
  dusty?: boolean;
}

/** Grandpa sitting astride on Peanut's head (markup, no ids), in Grandpa
 *  design units with his seat at 0 0 — `peanut.ts` puts it on the crown of
 *  Peanut's head, scaled by `RIDER_SCALE`. `k`: frame px per Grandpa unit
 *  in the final texture (it picks the ink weight and the detail); `cap`:
 *  he holds the XXL capsule up like a prize instead of holding his hat.
 *  Legs to the sides, down over Peanut's head; one hand holds on to
 *  Peanut's head (his tuft — at this size his ears are out of reach). */
export function grandpaRider(view: View, fr: RiderFrame, k: number, cap = false): string {
  const X: Ink = k < 0.25 ? { lw: 0.26 / k, detail: 0 } : { lw: 0.6 / k, detail: 1 };
  const C = fr.dusty ? DUSTY : PAL;
  const hipY = -3;
  const knees = fr.act === 'panic' ? 6 : 0;
  const p: GPose = {
    view: view === 'back' ? 'front' : view,
    hip: [fr.sway, hipY],
    legs:
      view === 'side'
        ? ([-0.6, 0.6].map((dx) => ({ hip: [fr.sway + dx, hipY], knee: [fr.sway + dx + 10, hipY + 3 - knees], ankle: [fr.sway + dx + 8, hipY + 14 - knees * 1.4], rot: 0.2 })) as [Leg, Leg])
        : ([-1, 1].map((m) => ({ hip: [fr.sway + m * 7.4, hipY], knee: [fr.sway + m * 21, hipY + 1 - knees], ankle: [fr.sway + m * 23.4, hipY + 12 - knees * 1.6], rot: 0 })) as [Leg, Leg]),
    lean: 0,
    breath: 0,
    arms: [
      { hand: [0, 0], bend: -1, kind: 'fist' },
      { hand: [0, 0], bend: 1, kind: 'fist' },
    ],
    head: { dx: 0, dy: 0, tilt: 0 },
    face: { eyes: fr.eyes, look: view === 'side' ? 0.8 : 0, brows: fr.act === 'panic' ? 1 : 0, mst: fr.mst },
    hat: 'on',
    shine: false,
    noFarLeg: view === 'side',
  };
  const sy = hipY - TORSO;
  const x0 = fr.sway;
  // The capsule hand, straight up beside the hat (side: behind his head).
  const raised: Pt = view === 'side' ? [x0 - 11, sy - 23] : [x0 + 18, sy - 24.6];
  const holdHand: Arm = view === 'side' ? { hand: [x0 + 11, sy + 22], bend: -1, kind: 'fist' } : { hand: [x0 - 9, sy + 24], bend: -1, kind: 'fist' };
  const hatHand: Arm = view === 'side' ? { hand: [x0 + 3, sy - 22], bend: -1, kind: 'fist' } : { hand: [x0 + 16, sy - 23.6], bend: 1, kind: 'fist' };
  const capHand: Arm = view === 'side' ? { hand: raised, bend: -1, kind: 'fist' } : { hand: raised, bend: 1, kind: 'fist' };
  const other = cap ? capHand : hatHand;
  switch (fr.act) {
    case 'ears':
      p.arms =
        view === 'side'
          ? [{ hand: [x0 - 2, sy - 14], bend: 1, kind: 'mitt' }, cap ? capHand : { hand: [x0 - 1, sy - 15], bend: -1, kind: 'mitt', ang: -1.6 }]
          : [{ hand: [x0 - 15.6, sy - 13], bend: -1, kind: 'mitt', ang: -1.6 }, cap ? capHand : { hand: [x0 + 15.6, sy - 13], bend: 1, kind: 'mitt', ang: -1.6 }];
      break;
    case 'wheee':
      // With the capsule, its arm is the one up.
      if (view === 'side') p.arms = cap ? [capHand, holdHand] : [holdHand, { hand: [x0 + 12, sy - 22], bend: -1, kind: 'open', ang: -1.4 }];
      else p.arms = [holdHand, cap ? capHand : { hand: [x0 + 24, sy - 18], bend: 1, kind: 'open', ang: -1 }];
      break;
    default:
      p.arms = view === 'side' ? [other, holdHand] : [holdHand, other];
      if (view === 'side') p.arms = [{ ...other, kind: other.kind }, holdHand];
  }
  if (fr.act === 'jolt') p.hat = { at: [x0 + (view === 'side' ? -1 : 0), sy - HEAD_UP - 12 - 9], rot: view === 'side' ? -10 : 8 };
  if (fr.act === 'panic') p.face.eyes = 'wide';
  let art: string;
  if (view === 'side') {
    // Facing right with Peanut; the hat-or-capsule arm is the far one
    // (drawn behind him), the holding hand the near one.
    const q = { ...p, arms: [p.arms[0], p.arms[1]] as [Arm, Arm] };
    art = drawFigure(q, C, X);
  } else if (view === 'back') {
    const q = { ...mirrorPose(p), view: 'back' as View };
    art = drawFigure(q, C, X);
  } else art = drawFigure(p, C, X);
  if (cap) {
    // Held up like a prize by its lower end: nearly upright over his
    // raised fist (the arm at full stretch), well above his hat.
    const hp: Pt = view === 'back' ? [-raised[0], raised[1]] : raised;
    const tilt = view === 'side' ? -8 : view === 'back' ? -10 : 10;
    const len = 62;
    const c = toward(hp, ((tilt - 90) * Math.PI) / 180, len / 2 - 3);
    art += capsule(c, len, tilt - 90, C, X, view === 'side');
    // Its hand over it.
    art += hand(hp, -1.6, 'fist', C, X);
  }
  const lean = fr.lean;
  return lean ? group(art, rotA(lean * (view === 'back' ? -1 : 1), fr.sway, 0)) : art;
}
