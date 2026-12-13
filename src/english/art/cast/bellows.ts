import type { ActorVariant, SvgActorAsset } from '../../../engine/types';
import { INK, blob, circle, ellipse, group, path, type Pt } from '../../../game/art/toon';
import { OUT, P, clipped, far, fist, idsFor, ik, limb, openHand, r1, rot, shaded, toward, walkFront, walkSide, dirOf, type LegJ } from './people';

/**
 * Mr Bellows, the market man: a huge barrel of a man on short legs and small
 * boots. Bald and shiny under a brown flat cap one size too small, a giant
 * ginger handlebar moustache, big red cheeks, a white shirt with the sleeves
 * rolled up, a green-and-white striped apron (a banana in its pocket) and
 * brown trousers. Idle: fists on his hips, chest heaving. Talk: he SHOUTS —
 * a huge open mouth, one arm flung up and out.
 */

const W = 108;
const H = 130;
const CX = 54;
const SOLE = H - 2;
const ANKLE = SOLE - 5;
const THIGH = 16;
const SHIN = 14;
const UPPER = 17;
const FORE = 16;
const TORSO = 44;

const SKIN = '#f4c09a';
const SKIN_SH = '#d48f6a';
const CHEEK = '#ea4a44';
const STACHE = '#d9762b';
const STACHE_SH = '#a8521a';
const STACHE_HI = '#f4a05a';
const CAP = '#7a5232';
const CAP_SH = '#553820';
const SHIRT = '#f7f4ec';
const SHIRT_SH = '#d4ccbc';
const APRON_G = '#3f9a52';
const APRON_W = '#f2f6ee';
const APRON_SH = '#2c7a3e';
const TROUSERS = '#6e4a2e';
const TROUSERS_SH = '#4e3220';
const BOOT = '#3c2818';

type View = 'front' | 'back' | 'side';
type BMouth = 'grin' | 'shout' | 'o' | 'half';

interface BPose {
  hip: Pt;
  legs: [LegJ, LegJ];
  breath: number;
  /** Hand targets (side: [far, near]; front/back: [screen-left, screen-right]). */
  hands: [Pt, Pt];
  /** Which hands are open (thrown out) rather than fists. */
  open: [boolean, boolean];
  mouth: BMouth;
  blink: boolean;
  tilt: number;
  headDy: number;
  roll: number;
}

// ---- head ------------------------------------------------------------------------

const HEAD: Pt[] = [
  [0, -21],
  [11, -19],
  [17, -10],
  [18.6, 1],
  [18.4, 10],
  [13.6, 17.6],
  [0, 21],
  [-13.6, 17.6],
  [-18.4, 10],
  [-18.6, 1],
  [-17, -10],
  [-11, -19],
];

/** One half of the big bushy handlebar moustache (the right one; mirror for
 *  the left): a thick mass under the nose, tapering out to a tip that curls
 *  up beside the cheek. */
const STACHE_R = 'M-0.4 3.8C4 2.2 9.4 2.8 13.2 4.8C14.8 5.6 15.8 5 16.2 3.6C16.6 6.8 14.8 9.6 11.6 10.8C7.6 12.2 3.2 12 -0.4 10.6Z';
/** The tip's upward curl (a fat stroke). */
const CURL_R = 'M15.6 4.4C17.6 2.4 17.2 -0.8 15 -0.8C13.4 -0.8 13.2 1.2 14.6 1.6';

function stacheHalf(fill: string, shade: string, hi: string): string {
  return (
    path(CURL_R, { stroke: INK, sw: 4.6 }) +
    path(STACHE_R, { fill, stroke: INK, sw: 1.8 }) +
    path(CURL_R, { stroke: fill, sw: 2.2 }) +
    // Shade underneath, hair strokes, a highlight on top.
    path('M0.4 9.6C4.4 10.6 8.6 10.2 12.2 8.4C11 10 8 11 4.6 11.2C2.8 11.2 1.4 10.8 0.4 10.4Z', { fill: shade }) +
    path('M2.6 6.2l1.6 2.6M5.6 5.8l1.4 2.8M8.6 6.2l1 2.4M11.4 6.8l0.6 1.8', { stroke: shade, sw: 0.8 }) +
    path('M1.4 4.6C5 3.6 9 4 12.4 5.6', { stroke: hi, sw: 1 })
  );
}

function moustache(open: boolean): string {
  const half = stacheHalf(STACHE, STACHE_SH, STACHE_HI);
  return group(half + group(half, 'scale(-1 1)'), open ? 'translate(0 -2.6)' : undefined);
}

function mouthFront(m: BMouth): string {
  if (m === 'shout') {
    // A huge open shout: teeth, tongue, the jaw dropped.
    return (
      path('M-9.4 9.4Q0 12 9.4 9.4Q9 21.4 0 23.4Q-9 21.4 -9.4 9.4Z', { fill: '#5a1420', stroke: INK, sw: 1.8 }) +
      path('M-8.4 10.2Q0 12.4 8.4 10.2L7.8 12.6Q0 14.6 -7.8 12.6Z', { fill: '#ffffff' }) +
      path('M-5.4 20.6Q0 16.6 5.4 20.6Q0 23 -5.4 20.6Z', { fill: '#e8607a' })
    );
  }
  if (m === 'o') return ellipse(0, 14, 4.6, 5.2, { fill: '#5a1420', stroke: INK, sw: 1.7 }) + ellipse(0, 16.6, 2.6, 1.6, { fill: '#e8607a' });
  if (m === 'half') {
    return path('M-7 10Q0 12 7 10Q6 16.4 0 17Q-6 16.4 -7 10Z', { fill: '#5a1420', stroke: INK, sw: 1.6 }) + path('M-6 10.6Q0 12.2 6 10.6L5.6 12Q0 13.4 -5.6 12Z', { fill: '#ffffff' });
  }
  // A broad, toothy grin under the moustache.
  return path('M-8.4 10Q0 12.4 8.4 10Q6.4 15.6 0 16Q-6.4 15.6 -8.4 10Z', { fill: '#ffffff', stroke: INK, sw: 1.6 }) + path('M-6.6 12.6Q0 14 6.6 12.6', { stroke: '#c8bcae', sw: 0.8 });
}

/** The flat cap: too small, perched on the crown and tipped to one side. */
function capFront(): string {
  return group(
    path('M-13.4 -15.6Q-14 -24.4 -2 -26Q12 -27.4 14.6 -19Q15 -16.4 12.6 -15.2Q0 -13.4 -13.4 -15.6Z', { fill: CAP, stroke: INK, sw: OUT }) +
      path('M2 -25.4Q11 -25.6 13.6 -19.4Q12 -17 9.4 -16.4Q8.4 -21.4 2 -25.4Z', { fill: CAP_SH }) +
      path('M-9 -23.4Q-1 -26 8 -23.6', { stroke: '#9a6a44', sw: 1.1 }) +
      // The peak, sticking out over the forehead.
      path('M-12.6 -15.8Q0 -13 13 -15.6Q12.6 -11 0 -10.2Q-12.2 -11 -12.6 -15.8Z', { fill: CAP_SH, stroke: INK, sw: OUT }) +
      circle(1, -25.6, 1.6, { fill: CAP_SH, stroke: INK, sw: 1 }) +
      // Tweed flecks.
      [[-8, -20], [-2, -22], [5, -21], [9, -18.4], [-5, -17.6]].map(([x, y]) => circle(x, y, 0.5, { fill: '#a87a50' })).join(''),
    'rotate(9 0 -16)'
  );
}

function headFront(r: { mouth: BMouth; blink: boolean }, id: (n: string) => string): string {
  const s: string[] = [];
  const shout = r.mouth === 'shout';
  // The jaw drops when he shouts: the lower half of the head stretches.
  const shape = HEAD.map(([x, y]) => [x * (shout && y > 4 ? 0.97 : 1), y + (shout && y > 4 ? 2.6 : 0)] as Pt);
  // Ears, with the last ginger fuzz above them.
  for (const x of [-18.4, 18.4]) {
    s.push(ellipse(x, 2, 3.6, 5.4, { fill: SKIN, stroke: INK, sw: OUT }));
    s.push(path(`M${x * 0.98} 0Q${x * 1.05} 2 ${x * 0.98} 4.4`, { stroke: SKIN_SH, sw: 1.4 }));
  }
  s.push(shaded(blob(shape), SKIN, SKIN_SH, id('head'), 3.6, 1.2));
  for (const sg of [-1, 1]) {
    s.push(path(blob([[sg * 18.8, -6.4], [sg * 17.4, -1.6], [sg * 15.6, 1], [sg * 15.8, -4], [sg * 16.8, -8.6]]), { fill: STACHE, stroke: INK, sw: 1.3 }));
  }
  // Shine on the bald dome.
  s.push(ellipse(-8, -11.6, 4.4, 2.4, { fill: '#ffffff', opacity: 0.7, extra: 'transform="rotate(-28 -8 -11.6)"' }));
  s.push(circle(-3.2, -14.6, 1.1, { fill: '#ffffff', opacity: 0.8 }));
  // Forehead creases.
  s.push(path('M-6 -6.6Q0 -8 6 -6.6M-4 -9.4Q0 -10.4 4 -9.4', { stroke: SKIN_SH, sw: 1 }));
  // Big red cheeks: round apples above and outside the moustache's curls.
  for (const sg of [-1, 1]) {
    s.push(ellipse(sg * 12.8, 2.2, 5.6, 4.6, { fill: CHEEK, opacity: 0.8 }));
    s.push(circle(sg * 12.8 - 1.6, 0.6, 1.1, { fill: '#ffffff', opacity: 0.55 }));
  }
  // Small jolly eyes under bushy ginger brows.
  for (const x of [-7.2, 7.2]) {
    if (r.blink || shout) {
      s.push(path(shout ? `M${x - 3} -2.6L${x + 2.6 * Math.sign(-x)} -1.6L${x + 3} -2.6` : `M${x - 3} -2Q${x} 0.4 ${x + 3} -2`, { stroke: INK, sw: 1.7 }));
    } else {
      s.push(ellipse(x, -2.4, 2.6, 3, { fill: '#ffffff', stroke: INK, sw: 1.4 }));
      s.push(circle(x + 0.4, -2, 1.6, { fill: INK }));
      s.push(circle(x + 0.9, -2.6, 0.5, { fill: '#ffffff' }));
    }
  }
  const browY = shout ? -9.6 : -7.6;
  s.push(path(`M-12 ${browY + 1.6}Q-7.4 ${browY - 2.4} -2.6 ${browY + 0.4}L-2.8 ${browY + 2.4}Q-7.4 ${browY} -11.6 ${browY + 3.4}Z`, { fill: STACHE, stroke: INK, sw: 1.2 }));
  s.push(path(`M12 ${browY + 1.6}Q7.4 ${browY - 2.4} 2.6 ${browY + 0.4}L2.8 ${browY + 2.4}Q7.4 ${browY} 11.6 ${browY + 3.4}Z`, { fill: STACHE, stroke: INK, sw: 1.2 }));
  s.push(mouthFront(r.mouth));
  if (!shout) s.push(path('M-6 21Q0 23.4 6 21', { stroke: SKIN_SH, sw: 1.3 }));
  s.push(moustache(shout));
  // The nose: a big round red-tipped bulb.
  s.push(ellipse(0, 3, 5.4, 5, { fill: '#f0a080', stroke: INK, sw: 1.8 }));
  s.push(circle(-1.8, 1.4, 1.4, { fill: '#ffffff', opacity: 0.7 }));
  s.push(capFront());
  return s.join('');
}

function headBack(): string {
  const s: string[] = [];
  for (const x of [-18.4, 18.4]) s.push(ellipse(x, 2, 3.6, 5.4, { fill: SKIN, stroke: INK, sw: OUT }));
  // The moustache's curled tips stick out on both sides, even from behind.
  s.push(group(stacheHalf(STACHE, STACHE_SH, STACHE_HI), 'translate(3.4 0.6) scale(1.06)'));
  s.push(group(stacheHalf(STACHE, STACHE_SH, STACHE_HI), 'translate(-3.4 0.6) scale(-1.06 1.06)'));
  s.push(path(blob(HEAD), { fill: SKIN, stroke: INK, sw: OUT }));
  s.push(path(blob(HEAD.map(([x, y]) => [x * 0.9 + 1.6, y * 0.92] as Pt)), { fill: SKIN_SH, opacity: 0.35 }));
  // The ginger horseshoe round the back of the bald head, at ear level:
  // bushy over the ears, thin in the middle, tufty along its lower edge.
  const fringe: Pt[] = [
    [18.9, -6], [18.6, 0], [17.2, 4.8], [14.2, 8.2], [12.4, 6.6], [10, 9], [6.6, 7.2], [3.4, 8.4], [0, 6.8], [-3.4, 8.4], [-6.6, 7.2], [-10, 9], [-12.4, 6.6], [-14.2, 8.2], [-17.2, 4.8], [-18.6, 0], [-18.9, -6],
    [-16.6, -2.4], [-14.2, 2], [-9, 4.6], [-3.4, 5.2], [0, 4.6], [3.4, 5.2], [9, 4.6], [14.2, 2], [16.6, -2.4],
  ];
  s.push(path(`M${fringe.map(P).join('L')}Z`, { fill: STACHE, stroke: INK, sw: 1.4 }));
  s.push(path('M-16.4 0.6l-1 3M-12.4 3.6l-0.8 2.6M12.4 3.6l0.8 2.6M16.4 0.6l1 3M-6 5.6v1.6M6 5.6v1.6', { stroke: STACHE_SH, sw: 0.9 }));
  s.push(path('M-17.4 -3Q-15 2 -10 4M17.4 -3Q15 2 10 4', { stroke: STACHE_HI, sw: 0.9 }));
  s.push(ellipse(-7, -9, 5, 2.6, { fill: '#ffffff', opacity: 0.6, extra: 'transform="rotate(-22 -7 -9)"' }));
  s.push(path('M-6 18Q0 20 6 18', { stroke: SKIN_SH, sw: 1.3 }));
  s.push(capFront().replace(/#9a6a44/g, CAP_SH));
  return s.join('');
}

const PROFILE: Pt[] = [
  [-15, -2],
  [-13, -13],
  [-4, -20],
  [8, -19],
  [15.6, -11],
  [18, 0],
  [18.6, 10],
  [14, 18],
  [3, 21.6],
  [-7, 19],
  [-13, 12],
];

function headSide(r: { mouth: BMouth; blink: boolean }, id: (n: string) => string): string {
  const s: string[] = [];
  const shout = r.mouth === 'shout';
  const shape = PROFILE.map(([x, y]) => [x, y + (shout && y > 4 ? 2.6 : 0)] as Pt);
  s.push(shaded(blob(shape), SKIN, SKIN_SH, id('head'), -3.4, 1.2));
  s.push(ellipse(-4, 2, 3.6, 5.4, { fill: SKIN, stroke: INK, sw: OUT }));
  s.push(path('M-4.6 0Q-2.4 2 -4.6 4.4', { stroke: SKIN_SH, sw: 1.3 }));
  s.push(path(blob([[-15.4, -4], [-13.6, 6], [-8.6, 9.4], [-8.4, 4.6], [-11.4, -3]]), { fill: STACHE, stroke: INK, sw: 1.3 }));
  s.push(ellipse(0, -13, 5, 2.4, { fill: '#ffffff', opacity: 0.7, extra: 'transform="rotate(-12 0 -13)"' }));
  // A big red cheek in front of the ear, above the moustache.
  s.push(ellipse(5.6, 4.4, 5.6, 4.8, { fill: CHEEK, opacity: 0.8 }));
  s.push(circle(4.2, 2.6, 1.1, { fill: '#ffffff', opacity: 0.55 }));
  if (r.blink || shout) s.push(path(shout ? 'M7.4 -3L10.6 -1.6L13 -3' : 'M7.6 -2Q10.2 0.4 12.8 -2', { stroke: INK, sw: 1.6 }));
  else {
    s.push(ellipse(10.4, -2.4, 2.2, 3, { fill: '#ffffff', stroke: INK, sw: 1.3 }));
    s.push(circle(11.4, -2, 1.4, { fill: INK }));
  }
  const by = shout ? -9.4 : -7.4;
  s.push(path(`M6.4 ${by + 1}Q10.4 ${by - 2.6} 15 ${by + 0.6}L14.6 ${by + 2.4}Q10.4 ${by} 6.6 ${by + 3}Z`, { fill: STACHE, stroke: INK, sw: 1.2 }));
  if (shout) {
    s.push(path('M9.6 11Q15 11.6 19 9.6Q19.6 20 13 23.4Q8.6 21 9.6 11Z', { fill: '#5a1420', stroke: INK, sw: 1.7 }));
    s.push(path('M10.4 11.4Q15 12 18.6 10.2L18.2 12.4Q14.6 13.6 10.6 13.2Z', { fill: '#ffffff' }));
    s.push(path('M11.4 20.6Q15 17.6 17.6 19.6Q15 22.4 11.4 20.6Z', { fill: '#e8607a' }));
  } else if (r.mouth === 'o') s.push(ellipse(14.6, 13.6, 2.8, 3.8, { fill: '#5a1420', stroke: INK, sw: 1.5 }));
  else if (r.mouth === 'half') s.push(path('M11 11.2Q15 11.6 18 10.4Q17.6 16 14 16.6Q11 15.6 11 11.2Z', { fill: '#5a1420', stroke: INK, sw: 1.5 }));
  else s.push(path('M11.4 11Q15.4 11.4 18 10.6Q16.6 15 13.6 15Q11.6 14 11.4 11Z', { fill: '#ffffff', stroke: INK, sw: 1.4 }));
  // The far half pokes forward past the lip and curls up; the near half
  // sweeps back over the cheek, fat, its tip curled up beside the cheek.
  const sy0 = shout ? 1 : 2.6;
  s.push(group(stacheHalf(far(STACHE), far(STACHE_SH), STACHE), `translate(18.6 ${sy0 - 0.6}) scale(0.62 0.9)`));
  s.push(group(stacheHalf(STACHE, STACHE_SH, STACHE_HI), `translate(20 ${sy0}) scale(-0.72 0.92)`));
  s.push(ellipse(19.6, 2.6, 4.6, 4.8, { fill: '#f0a080', stroke: INK, sw: 1.8 }));
  s.push(circle(18.4, 1, 1.2, { fill: '#ffffff', opacity: 0.7 }));
  // The cap from the side: a flat crown and the peak forward.
  s.push(
    group(
      path('M-11 -17Q-10.6 -25.6 2 -26.4Q12 -26.6 14 -20Q13.6 -16.6 12 -16Q0 -14.6 -11 -17Z', { fill: CAP, stroke: INK, sw: OUT }) +
        path('M10.6 -16.4Q17 -16 21.6 -14Q20.4 -11.4 14 -12Q10.6 -12.6 10.6 -16.4Z', { fill: CAP_SH, stroke: INK, sw: OUT }) +
        path('M-6 -23Q2 -25.6 9 -23', { stroke: '#9a6a44', sw: 1.1 }),
      'rotate(-6 0 -18)'
    )
  );
  return s.join('');
}

// ---- body ------------------------------------------------------------------------

/** The front: a barrel — narrow at the shoulders, widest at the belly about
 *  40 px above his soles, tucked in again at the belt. */
const BODY: Pt[] = [
  [-19, -45.4],
  [-10, -48.8],
  [0, -49.6],
  [10, -48.8],
  [19, -45.4],
  [25.4, -38.6],
  [30.4, -28.4],
  [33.2, -16.6],
  [33.6, -6.4],
  [30.6, 1.6],
  [22.6, 7.2],
  [0, 9.4],
  [-22.6, 7.2],
  [-30.6, 1.6],
  [-33.6, -6.4],
  [-33.2, -16.6],
  [-30.4, -28.4],
  [-25.4, -38.6],
];

/** The apron's half-width down his front: the bib, then bowed out over the
 *  belly (the shirt shows past it at his sides), then hanging to the hem. */
const APRON_HW: Pt[] = [
  [-41, 13],
  [-33, 17.6],
  [-21, 24.6],
  [-9, 28.6],
  [2, 28],
  [11, 25.6],
  [18.6, 24.2],
];
const APRON_HEM = 18.6;

function apronHW(y: number): number {
  const t = APRON_HW;
  if (y <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    if (y <= t[i][0]) {
      const [y0, w0] = t[i - 1];
      const [y1, w1] = t[i];
      const u = (y - y0) / (y1 - y0);
      // Smooth (cosine) blend, so the bowed edge has no corners.
      return w0 + (w1 - w0) * (1 - Math.cos(u * Math.PI)) / 2;
    }
  }
  return t[t.length - 1][1];
}

/** The apron outline (relative to the hip): straight top, bowed sides, a hem
 *  that curves down in the middle round the belly. */
const APRON: Pt[] = (() => {
  const right: Pt[] = [];
  for (let y = -41; y <= APRON_HEM - 4; y += 4) right.push([apronHW(y), y]);
  right.push([apronHW(APRON_HEM - 1.6) - 0.6, APRON_HEM - 1.6]);
  const hem: Pt[] = [[13, APRON_HEM + 0.8], [0, APRON_HEM + 1.6], [-13, APRON_HEM + 0.8]];
  const left = right.map(([x, y]) => [-x, y] as Pt).reverse();
  return [...right, ...hem, ...left];
})();

/** Front stripes wrapped round the barrel: each band follows the apron's
 *  bowed edge, and the bands crowd together towards the sides (sin spacing),
 *  so they bend with his belly. */
function barrelStripes(hip: Pt, k: number, bands = 15): string {
  let s = '';
  const ys: number[] = [];
  for (let y = -52; y <= APRON_HEM + 6; y += 3) ys.push(y);
  const ux = (i: number) => Math.sin(-Math.PI / 2 + (i * Math.PI) / bands);
  for (let i = 1; i < bands; i += 2) {
    const u0 = ux(i);
    const u1 = ux(i + 1);
    const at = (u: number, y: number): string => `${r1(hip[0] + u * apronHW(y) * (y < 0 ? k : 1) * 1.04)} ${r1(hip[1] + y)}`;
    const down = ys.map((y) => at(u0, y));
    const up = ys.slice().reverse().map((y) => at(u1, y));
    s += path(`M${down.join('L')}L${up.join('L')}Z`, { fill: APRON_W });
  }
  return s;
}

/** Side stripes on the apron: bands between its back edge and its front edge
 *  (the belly's silhouette), crowding towards the front where the belly turns
 *  away. */
function sideStripes(back: (y: number) => number, front: (y: number) => number, y0: number, y1: number, bands = 8): string {
  let s = '';
  const ys: number[] = [];
  for (let y = y0; y <= y1; y += 2.5) ys.push(y);
  const ux = (i: number) => Math.sin((i * Math.PI) / 2 / bands);
  for (let i = 0; i < bands; i += 2) {
    const at = (u: number, y: number): string => `${r1(back(y) + u * (front(y) - back(y)))} ${r1(y)}`;
    const down = ys.map((y) => at(ux(i) - (i === 0 ? 0.08 : 0), y));
    const up = ys.slice().reverse().map((y) => at(ux(i + 1), y));
    s += path(`M${down.join('L')}L${up.join('L')}Z`, { fill: APRON_W });
  }
  return s;
}

function banana(x: number, y: number): string {
  return (
    path(`M${x} ${y}Q${x + 2} ${y - 9} ${x + 8} ${y - 11}Q${x + 5} ${y - 7} ${x + 4} ${y}Z`, { fill: '#f6d23a', stroke: INK, sw: 1.3 }) +
    path(`M${x + 7.4} ${y - 11}l1.6 -1`, { stroke: '#6a4a20', sw: 1.6 }) +
    path(`M${x + 1.6} ${y - 1}Q${x + 3} ${y - 6.6} ${x + 6.6} ${y - 9.6}`, { stroke: '#d8a820', sw: 0.9 })
  );
}

function torsoFront(hip: Pt, breath: number, back: boolean, id: (n: string) => string): string {
  const k = 1 + breath * 0.02;
  const body = BODY.map(([x, y]) => [hip[0] + x * k, hip[1] + y - (y < -30 ? breath * 0.8 : 0)] as Pt);
  const d = blob(body);
  const s: string[] = [];
  s.push(`<defs><clipPath id="${id('body')}"><path d="${d}"/></clipPath></defs>`);
  s.push(path(d, { fill: SHIRT }));
  s.push(
    clipped(
      id('body'),
      // Cel shade down the barrel's right side and under the belly.
      ellipse(hip[0] + 30, hip[1] - 16, 11, 34, { fill: SHIRT_SH }) +
        path(`M${r1(hip[0] - 36)} ${r1(hip[1] - 1)}Q${r1(hip[0])} ${r1(hip[1] + 6)} ${r1(hip[0] + 36)} ${r1(hip[1] - 1)}L${r1(hip[0] + 36)} ${r1(hip[1] + 12)}L${r1(hip[0] - 36)} ${r1(hip[1] + 12)}Z`, { fill: SHIRT_SH }) +
        path(`M${r1(hip[0] - 22)} ${r1(hip[1] - 34)}Q${r1(hip[0] - 31)} ${r1(hip[1] - 20)} ${r1(hip[0] - 29)} ${r1(hip[1] - 6)}`, { stroke: SHIRT_SH, sw: 1.2 })
    )
  );
  s.push(path(d, { stroke: INK, sw: OUT }));
  if (back) {
    // Apron straps crossing on his back, and the bow of the apron strings.
    s.push(path(`M${r1(hip[0] - 14)} ${r1(hip[1] - 46)}L${r1(hip[0] + 20)} ${r1(hip[1] - 14)}M${r1(hip[0] + 14)} ${r1(hip[1] - 46)}L${r1(hip[0] - 20)} ${r1(hip[1] - 14)}`, { stroke: INK, sw: 5.6 }));
    s.push(path(`M${r1(hip[0] - 14)} ${r1(hip[1] - 46)}L${r1(hip[0] + 20)} ${r1(hip[1] - 14)}M${r1(hip[0] + 14)} ${r1(hip[1] - 46)}L${r1(hip[0] - 20)} ${r1(hip[1] - 14)}`, { stroke: APRON_G, sw: 3 }));
    s.push(path(`M${r1(hip[0] - 29)} ${r1(hip[1] - 12)}Q${r1(hip[0])} ${r1(hip[1] - 8)} ${r1(hip[0] + 29)} ${r1(hip[1] - 12)}`, { stroke: INK, sw: 5.6 }));
    s.push(path(`M${r1(hip[0] - 29)} ${r1(hip[1] - 12)}Q${r1(hip[0])} ${r1(hip[1] - 8)} ${r1(hip[0] + 29)} ${r1(hip[1] - 12)}`, { stroke: APRON_G, sw: 3 }));
    s.push(path(blob(([[-7, -14], [-1, -10], [-7, -6], [-9, -10]] as Pt[]).map(([x, y]) => [hip[0] + x, hip[1] + y] as Pt)), { fill: APRON_G, stroke: INK, sw: 1.3 }));
    s.push(path(blob(([[7, -14], [1, -10], [7, -6], [9, -10]] as Pt[]).map(([x, y]) => [hip[0] + x, hip[1] + y] as Pt)), { fill: APRON_G, stroke: INK, sw: 1.3 }));
    s.push(path(`M${r1(hip[0] - 1)} ${r1(hip[1] - 9)}l-4 12M${r1(hip[0] + 1)} ${r1(hip[1] - 9)}l3 11`, { stroke: INK, sw: 4 }) + path(`M${r1(hip[0] - 1)} ${r1(hip[1] - 9)}l-4 12M${r1(hip[0] + 1)} ${r1(hip[1] - 9)}l3 11`, { stroke: APRON_G, sw: 2 }));
    s.push(circle(hip[0], hip[1] - 10, 2.4, { fill: APRON_SH, stroke: INK, sw: 1.2 }));
    return s.join('');
  }
  // Open collar, a tuft of ginger chest hair.
  const ny = hip[1] - 48.4 - breath * 0.8;
  s.push(path(`M${r1(hip[0] - 4)} ${r1(ny + 1)}L${r1(hip[0])} ${r1(ny + 7)}L${r1(hip[0] + 4)} ${r1(ny + 1)}Z`, { fill: SKIN_SH, stroke: INK, sw: 1.2 }));
  s.push(path(`M${r1(hip[0] - 1.4)} ${r1(ny + 3.4)}l1 1.6M${r1(hip[0] + 1.2)} ${r1(ny + 3)}l-0.8 1.8`, { stroke: STACHE, sw: 1.2 }));
  s.push(path(`M${r1(hip[0] - 10)} ${r1(ny - 0.6)}L${r1(hip[0] - 4)} ${r1(ny + 1)}L${r1(hip[0] - 3)} ${r1(ny + 6)}L${r1(hip[0] - 9)} ${r1(ny + 3.6)}Z`, { fill: SHIRT, stroke: INK, sw: 1.3 }));
  s.push(path(`M${r1(hip[0] + 10)} ${r1(ny - 0.6)}L${r1(hip[0] + 4)} ${r1(ny + 1)}L${r1(hip[0] + 3)} ${r1(ny + 6)}L${r1(hip[0] + 9)} ${r1(ny + 3.6)}Z`, { fill: SHIRT, stroke: INK, sw: 1.3 }));
  // The striped apron with its neck strap.
  const ap = APRON.map(([x, y]) => [hip[0] + x * (y < 0 ? k : 1), hip[1] + y - (y < -30 ? breath * 0.8 : 0)] as Pt);
  const da = blob(ap);
  s.push(path(`M${r1(hip[0] - 12)} ${r1(hip[1] - 41)}L${r1(hip[0] - 9)} ${r1(ny + 2)}M${r1(hip[0] + 12)} ${r1(hip[1] - 41)}L${r1(hip[0] + 9)} ${r1(ny + 2)}`, { stroke: INK, sw: 5.4 }));
  s.push(path(`M${r1(hip[0] - 12)} ${r1(hip[1] - 41)}L${r1(hip[0] - 9)} ${r1(ny + 2)}M${r1(hip[0] + 12)} ${r1(hip[1] - 41)}L${r1(hip[0] + 9)} ${r1(ny + 2)}`, { stroke: APRON_G, sw: 3 }));
  s.push(`<defs><clipPath id="${id('apron')}"><path d="${da}"/></clipPath></defs>`);
  s.push(path(da, { fill: APRON_G }));
  s.push(
    clipped(
      id('apron'),
      barrelStripes(hip, k) +
        // Shade round the right of the belly and a crescent under it; a
        // highlight where the belly meets the light.
        ellipse(hip[0] + 27, hip[1] - 14, 9, 36, { fill: APRON_SH, opacity: 0.5 }) +
        path(`M${r1(hip[0] - 32)} ${r1(hip[1] + 1)}Q${r1(hip[0])} ${r1(hip[1] + 9)} ${r1(hip[0] + 32)} ${r1(hip[1] + 1)}L${r1(hip[0] + 32)} ${r1(hip[1] + 24)}L${r1(hip[0] - 32)} ${r1(hip[1] + 24)}Z`, { fill: APRON_SH, opacity: 0.42 }) +
        path(`M${r1(hip[0] - 32)} ${r1(hip[1] + 1)}Q${r1(hip[0])} ${r1(hip[1] + 9)} ${r1(hip[0] + 32)} ${r1(hip[1] + 1)}`, { stroke: APRON_SH, sw: 1.4, opacity: 0.8 }) +
        path(`M${r1(hip[0] - 21)} ${r1(hip[1] - 24)}Q${r1(hip[0] - 25)} ${r1(hip[1] - 13)} ${r1(hip[0] - 23)} ${r1(hip[1] - 3)}`, { stroke: '#ffffff', sw: 1.8, opacity: 0.45 })
    )
  );
  s.push(path(da, { stroke: INK, sw: OUT }));
  // Pocket with a banana and a pencil in it.
  s.push(banana(hip[0] - 13, hip[1] - 10));
  s.push(path(`M${r1(hip[0] + 6)} ${r1(hip[1] - 9)}l2.4 -10`, { stroke: INK, sw: 3.4 }) + path(`M${r1(hip[0] + 6)} ${r1(hip[1] - 9)}l2.4 -10`, { stroke: '#f2c230', sw: 1.6 }));
  s.push(path(`M${r1(hip[0] - 15)} ${r1(hip[1] - 10)}Q${r1(hip[0] - 2)} ${r1(hip[1] - 11.6)} ${r1(hip[0] + 11)} ${r1(hip[1] - 10)}L${r1(hip[0] + 10.4)} ${r1(hip[1] + 1)}Q${r1(hip[0] - 2)} ${r1(hip[1] + 3.6)} ${r1(hip[0] - 14.4)} ${r1(hip[1] + 1)}Z`, { fill: APRON_SH, stroke: INK, sw: 1.5 }));
  s.push(path(`M${r1(hip[0] - 14.6)} ${r1(hip[1] - 8.4)}Q${r1(hip[0] - 2)} ${r1(hip[1] - 10)} ${r1(hip[0] + 10.6)} ${r1(hip[1] - 8.4)}`, { stroke: APRON_W, sw: 0.8, opacity: 0.6 }));
  return s.join('');
}

/** Cosine interpolation through a table of [y, x] rows (sorted by y). */
function edgeAt(t: Pt[], y: number): number {
  if (y <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    if (y <= t[i][0]) {
      const [y0, x0] = t[i - 1];
      const [y1, x1] = t[i];
      const u = (y - y0) / (y1 - y0);
      return x0 + (x1 - x0) * (1 - Math.cos(u * Math.PI)) / 2;
    }
  }
  return t[t.length - 1][1];
}

/** In profile he is a barrel too: a round chest and a huge belly pushing
 *  far out in front, a flatter back. */
const BODY_SIDE: Pt[] = [
  [-9.4, -45.4],
  [4, -48.8],
  [17, -45.4],
  [27.6, -38],
  [37, -27],
  [42, -15],
  [40.8, -3.6],
  [33.6, 3.6],
  [17, 7.2],
  [1, 6.6],
  [-7.6, 4.4],
  [-12.4, -4],
  [-13.4, -18],
  [-12.6, -33],
];

/** The apron in profile, [y, x] relative to the hip: its front runs over the
 *  chest and the belly and then hangs from the belly; its back edge is the
 *  side seam, bowed with the belly (the apron wraps him, it is no board). */
const APRON_SIDE_FRONT: Pt[] = [
  [-46.4, 17.6],
  [-38.6, 29.2],
  [-27, 38.8],
  [-14.6, 43.8],
  [-3, 42.4],
  [5.4, 36.8],
  [12, 33.6],
  [18.6, 31.8],
];
/** (Its back edge bows with the belly, wrapped round his side, so the
 *  stripes curve with the barrel.) */
const APRON_SIDE_BACK: Pt[] = [
  [-44.2, 9.4],
  [-35, 12],
  [-24, 15.6],
  [-12, 18],
  [-2, 18.4],
  [8, 17.6],
  [18.6, 17],
];

function torsoSide(hip: Pt, breath: number, id: (n: string) => string): string {
  const k = 1 + breath * 0.025;
  const bx = (x: number, y: number): number => (x > 8 && y < 6 ? 8 + (x - 8) * k : x);
  const by = (y: number): number => y - (y < -30 ? breath * 0.8 : 0);
  const at = (list: Pt[]): Pt[] => list.map(([x, y]) => [hip[0] + bx(x, y), hip[1] + by(y)] as Pt);
  const d = blob(at(BODY_SIDE));
  const front = (y: number): number => hip[0] + bx(edgeAt(APRON_SIDE_FRONT, y) + 0.4, y);
  const back = (y: number): number => hip[0] + edgeAt(APRON_SIDE_BACK, y);
  // The outline: the bib's top, down the front, the hem (a little lower in
  // the middle), up the back edge.
  const ap: Pt[] = [];
  for (let y = -46.4; y < 18.6; y += 3) ap.push([front(y), hip[1] + by(y)]);
  ap.push([front(18.6), hip[1] + 18.6]);
  ap.push([(front(18.6) + back(18.6)) / 2, hip[1] + 19.8]);
  for (let y = 18.6; y > -44.2; y -= 3) ap.push([back(y), hip[1] + by(y)]);
  ap.push([back(-44.2), hip[1] + by(-44.2)]);
  const da = `M${ap.map(P).join('L')}Z`;
  const s: string[] = [];
  s.push(`<defs><clipPath id="${id('body')}"><path d="${d}"/></clipPath><clipPath id="${id('apron')}"><path d="${da}"/></clipPath></defs>`);
  s.push(path(d, { fill: SHIRT }));
  s.push(
    clipped(
      id('body'),
      ellipse(hip[0] - 11.6, hip[1] - 20, 8, 30, { fill: SHIRT_SH }) +
        // The underside of the barrel in shade.
        path(`M${r1(hip[0] - 20)} ${r1(hip[1] - 4)}Q${r1(hip[0] + 8)} ${r1(hip[1] + 4)} ${r1(hip[0] + 36)} ${r1(hip[1] - 8)}L${r1(hip[0] + 40)} ${r1(hip[1] + 10)}L${r1(hip[0] - 20)} ${r1(hip[1] + 10)}Z`, { fill: SHIRT_SH }) +
        path(`M${r1(hip[0] - 6)} ${r1(hip[1] - 38)}Q${r1(hip[0] + 4)} ${r1(hip[1] - 42)} ${r1(hip[0] + 12)} ${r1(hip[1] - 38)}`, { stroke: SHIRT_SH, sw: 1.2 })
    )
  );
  s.push(path(d, { stroke: INK, sw: OUT }));
  // The apron string round his middle (under the apron's edge) and the bow
  // at the back.
  const str = `M${r1(hip[0] - 13.4)} ${r1(hip[1] - 13)}Q${r1(hip[0] + 2)} ${r1(hip[1] - 9)} ${r1(back(-12) + 3)} ${r1(hip[1] - 11.6)}`;
  s.push(path(str, { stroke: INK, sw: 5.4 }) + path(str, { stroke: APRON_G, sw: 3 }));
  s.push(path(blob([[hip[0] - 13, hip[1] - 13], [hip[0] - 19, hip[1] - 17.4], [hip[0] - 19.4, hip[1] - 8.6]]), { fill: APRON_G, stroke: INK, sw: 1.3 }));
  s.push(path(`M${r1(hip[0] - 14)} ${r1(hip[1] - 12)}l-3 10`, { stroke: INK, sw: 4 }) + path(`M${r1(hip[0] - 14)} ${r1(hip[1] - 12)}l-3 10`, { stroke: APRON_G, sw: 2 }));
  // The neck strap.
  s.push(path(`M${r1(hip[0] + 10)} ${r1(hip[1] - 45)}L${r1(hip[0] + 2)} ${r1(hip[1] - 49.4)}`, { stroke: INK, sw: 5.4 }) + path(`M${r1(hip[0] + 10)} ${r1(hip[1] - 45)}L${r1(hip[0] + 2)} ${r1(hip[1] - 49.4)}`, { stroke: APRON_G, sw: 3 }));
  // The apron: stripes bent with the belly, shade round the front and under it.
  s.push(path(da, { fill: APRON_G }));
  s.push(
    clipped(
      id('apron'),
      sideStripes(back, front, hip[1] - 52, hip[1] + 24) +
        path(`M${ap.slice(0, 22).map(P).join('L')}`, { stroke: APRON_SH, sw: 5, opacity: 0.55 }) +
        path(`M${r1(hip[0] + 10)} ${r1(hip[1] + 3)}Q${r1(hip[0] + 26)} ${r1(hip[1] + 10)} ${r1(hip[0] + 42)} ${r1(hip[1] - 1)}L${r1(hip[0] + 42)} ${r1(hip[1] + 24)}L${r1(hip[0] + 10)} ${r1(hip[1] + 24)}Z`, { fill: APRON_SH, opacity: 0.42 }) +
        path(`M${r1(hip[0] + 27)} ${r1(hip[1] - 34)}Q${r1(hip[0] + 35)} ${r1(hip[1] - 22)} ${r1(hip[0] + 34)} ${r1(hip[1] - 8)}`, { stroke: '#ffffff', sw: 1.6, opacity: 0.5 })
    )
  );
  s.push(path(da, { stroke: INK, sw: OUT }));
  // The pocket on the belly with the pencil in it.
  s.push(path(`M${r1(hip[0] + 36.4)} ${r1(hip[1] - 9)}l1.8 -9.4`, { stroke: INK, sw: 3.4 }) + path(`M${r1(hip[0] + 36.4)} ${r1(hip[1] - 9)}l1.8 -9.4`, { stroke: '#f2c230', sw: 1.6 }));
  s.push(path(`M${r1(hip[0] + 28.6)} ${r1(hip[1] - 10.8)}Q${r1(hip[0] + 35)} ${r1(hip[1] - 11.4)} ${r1(front(-10.6) - 0.8)} ${r1(hip[1] - 10.6)}Q${r1(front(-4) - 0.2)} ${r1(hip[1] - 4)} ${r1(front(0.6) - 1)} ${r1(hip[1] + 0.6)}Q${r1(hip[0] + 33)} ${r1(hip[1] + 1.6)} ${r1(hip[0] + 29.4)} ${r1(hip[1] + 0.4)}Z`, { fill: APRON_SH, stroke: INK, sw: 1.4 }));
  return s.join('');
}

// ---- limbs -------------------------------------------------------------------------

function legArt(l: LegJ, isFar: boolean, shadeSide: number): string {
  const c = isFar ? far(TROUSERS) : TROUSERS;
  const cs = isFar ? far(TROUSERS_SH) : TROUSERS_SH;
  return limb([l.hip, l.knee, l.ankle], [12, 10.6], [c, c], [cs, cs], shadeSide);
}

function bootSide(ankle: Pt, rotRad: number, isFar: boolean): string {
  const b = isFar ? far(BOOT) : BOOT;
  return group(
    path(blob([[-6, -3.6], [3, -4.4], [9.6, -1.4], [12.6, 2.4], [11.6, 5.4], [-6.6, 5.4], [-7.4, 1]]), { fill: b, stroke: INK, sw: OUT }) +
      path('M-6.6 3.8H12', { stroke: '#1e140c', sw: 1.6 }) +
      path('M1 -3.6l2 2.4M4 -3l1.6 2.4', { stroke: '#a8865a', sw: 0.9 }),
    `translate(${P(ankle)}) rotate(${r1((rotRad * 180) / Math.PI)})`
  );
}

function bootFront(ankle: Pt, lift: number): string {
  return group(
    path(blob([[-6.4, -3], [6.4, -3], [7.8, 2], [6.8, 5.4], [-6.8, 5.4], [-7.8, 2]]), { fill: BOOT, stroke: INK, sw: OUT }) + path('M-6.8 3.8H6.8', { stroke: '#1e140c', sw: 1.6 }) + path('M-1.6 -2.4l3.2 1.6M-1.6 -0.4l3.2 -1.6', { stroke: '#a8865a', sw: 0.9 }),
    `translate(${P(ankle)}) scale(${r1(1 + lift * 0.03)})`
  );
}

/** A rolled-up shirt sleeve, a hairy forearm, a big hand. */
function arm(shoulder: Pt, hand: Pt, bend: number, open: boolean, isFar: boolean, shadeSide: number): string {
  const { mid, end } = ik(shoulder, hand, UPPER, FORE, bend);
  const sh = isFar ? far(SHIRT) : SHIRT;
  const shS = isFar ? far(SHIRT_SH) : SHIRT_SH;
  const sk = isFar ? far(SKIN) : SKIN;
  let s = limb([shoulder, mid, end], [12.4, 10], [sh, sk], [shS, SKIN_SH], shadeSide);
  // The rolled cuff above the elbow.
  const c0 = toward(mid, dirOf(mid, shoulder), 1.6);
  const c1 = toward(mid, dirOf(mid, shoulder), 5);
  s += path(`M${P(c0)}L${P(c1)}`, { stroke: INK, sw: 16.4, extra: '' }).replace('stroke-linecap="round"', 'stroke-linecap="butt"');
  s += path(`M${P(c0)}L${P(c1)}`, { stroke: sh, sw: 12 }).replace('stroke-linecap="round"', 'stroke-linecap="butt"');
  // Ginger forearm hair.
  const fa = dirOf(mid, end);
  for (const t of [0.35, 0.55, 0.75]) {
    const q = toward(mid, fa, FORE * t);
    s += path(`M${P(toward(q, fa - 1.3, 1.6))}l${r1(Math.cos(fa) * 1.6)} ${r1(Math.sin(fa) * 1.6)}`, { stroke: STACHE_SH, sw: 0.8 });
  }
  const hd = toward(end, fa, 2);
  s += open ? openHand(hd, fa, 5, sk, SKIN_SH, bend) : fist(hd, fa, 5.6, sk, SKIN_SH);
  return s;
}

// ---- poses -------------------------------------------------------------------------

function standLegs(view: View): { hip: Pt; legs: [LegJ, LegJ] } {
  if (view === 'side') {
    const w = walkSide(CX - 2, ANKLE, THIGH, SHIN, 0, 8, 0, 0, 2);
    w.legs[0].ankle = [CX - 5, ANKLE];
    w.legs[1].ankle = [CX + 1, ANKLE];
    for (const l of w.legs) l.knee = ik(l.hip, l.ankle, THIGH, SHIN, 1).mid;
    return { hip: [CX - 2, w.hipY + 1], legs: w.legs };
  }
  const hipY = ANKLE - (THIGH + SHIN - 1);
  const legs = [-1, 1].map((side) => {
    const hip: Pt = [CX + side * 8.6, hipY];
    const ankle: Pt = [CX + side * 11, ANKLE];
    return { hip, knee: [(hip[0] + ankle[0]) / 2 + side * 1.4, (hip[1] + ankle[1]) / 2] as Pt, ankle, rot: 0, lift: 0 };
  }) as [LegJ, LegJ];
  return { hip: [CX, hipY], legs };
}

function akimbo(view: View, hip: Pt): [Pt, Pt] {
  return view === 'side' ? [[hip[0] + 4, hip[1] - 20], [hip[0] + 2, hip[1] - 19]] : [[hip[0] - 32.4, hip[1] - 22], [hip[0] + 32.4, hip[1] - 22]];
}

function idlePose(view: View, f: number): BPose {
  const { hip, legs } = standLegs(view);
  const breath = [0, 0, 1, 1, 1, 1, 0, 0][f];
  return { hip, legs, breath, hands: akimbo(view, [hip[0], hip[1] - breath * 0.4]), open: [false, false], mouth: 'grin', blink: f === 6, tilt: 0, headDy: -breath * 0.8, roll: 0 };
}

function talkPose(view: View, f: number): BPose {
  const { hip, legs } = standLegs(view);
  const sy = hip[1] - TORSO;
  const fling: Pt[] = view === 'side'
    ? [[hip[0] + 36, sy + 7], [hip[0] + 34, sy + 13], [hip[0] + 35, sy + 3], [hip[0] + 36, sy + 10]]
    : [[hip[0] + 34, sy - 16], [hip[0] + 35.4, sy - 7], [hip[0] + 31, sy - 19.6], [hip[0] + 34.6, sy - 11.4]];
  const hands = akimbo(view, hip);
  hands[1] = fling[f];
  return {
    hip,
    legs,
    breath: 1,
    hands,
    open: [false, true],
    mouth: (['shout', 'o', 'shout', 'half'] as BMouth[])[f],
    blink: false,
    tilt: view === 'side' ? [-7, -3, -8, -4][f] : [-4, 2, -5, 1][f],
    headDy: [-2, -1, -2.4, -0.6][f],
    roll: 0,
  };
}

function walkPose(view: View, f: number): BPose {
  if (view === 'side') {
    const w = walkSide(CX - 2, ANKLE, THIGH, SHIN, f, 8, 0.4, 0.75, 2);
    const hip: Pt = [CX - 2, w.hipY];
    const sy = hip[1] - TORSO;
    const sw = Math.sin(w.phase);
    return {
      hip,
      legs: w.legs,
      breath: 0,
      hands: [toward([hip[0] - 3, sy + 2], Math.PI / 2 + sw * 0.5, 30), toward([hip[0], sy + 2], Math.PI / 2 - sw * 0.5, 30)],
      open: [false, false],
      mouth: 'grin',
      blink: false,
      tilt: 0,
      headDy: 0,
      roll: 0,
    };
  }
  const w = walkFront(CX, ANKLE, THIGH + SHIN - 1, 8.6, f, 8, 5, 2, 11);
  const hip: Pt = [CX, w.hipY];
  const sw = Math.sin(w.phase);
  return {
    hip,
    legs: w.legs,
    breath: 0,
    hands: [[hip[0] - 37, hip[1] - 10 - sw * 3], [hip[0] + 37, hip[1] - 10 + sw * 3]],
    open: [false, false],
    mouth: 'grin',
    blink: false,
    tilt: sw * 2.4,
    headDy: 0,
    roll: sw * 1.6,
  };
}

// ---- assembly ------------------------------------------------------------------------

function drawFront(p: BPose, back: boolean, id: (n: string) => string): string {
  const s: string[] = [];
  const [ll, rl] = p.legs;
  s.push(legArt(ll, false, 1), legArt(rl, false, 1));
  s.push(bootFront(ll.ankle, ll.lift), bootFront(rl.ankle, rl.lift));
  const sy = p.hip[1] - TORSO - p.breath * 0.8 + 3;
  const shL: Pt = [p.hip[0] - 22, sy];
  const shR: Pt = [p.hip[0] + 22, sy];
  const arms = arm(shL, p.hands[0], -1, p.open[0], false, 1) + arm(shR, p.hands[1], 1, p.open[1], false, 1);
  let upper = '';
  if (back) upper += arms + torsoFront(p.hip, p.breath, true, id);
  else upper += torsoFront(p.hip, p.breath, false, id) + arms;
  const hc: Pt = [p.hip[0], sy - 16 + p.headDy];
  upper += group(back ? headBack() : headFront({ mouth: p.mouth, blink: p.blink }, id), `translate(${P(hc)}) rotate(${r1(p.tilt)})`);
  s.push(rot(upper, p.roll, p.hip));
  return s.join('');
}

function drawSide(p: BPose, id: (n: string) => string): string {
  const s: string[] = [];
  const [fl, nl] = p.legs;
  const sy = p.hip[1] - TORSO - p.breath * 0.8 + 3;
  s.push(arm([p.hip[0] - 3, sy + 1], p.hands[0], -1, p.open[0], true, -1));
  s.push(legArt(fl, true, -1), bootSide(fl.ankle, fl.rot, true));
  s.push(legArt(nl, false, -1), bootSide(nl.ankle, nl.rot, false));
  s.push(torsoSide(p.hip, p.breath, id));
  s.push(arm([p.hip[0], sy], p.hands[1], -1, p.open[1], false, -1));
  const hc: Pt = [p.hip[0] + 4, sy - 15 + p.headDy];
  s.push(group(headSide({ mouth: p.mouth, blink: p.blink }, id), `translate(${P(hc)}) rotate(${r1(p.tilt)})`));
  return s.join('');
}

function draw(variant: ActorVariant, pose: string, f: number): string {
  const id = idsFor('bellows', variant, pose, f);
  const view: View = variant;
  const p = pose === 'walk' ? walkPose(view, f) : pose === 'talk' ? talkPose(view, f) : idlePose(view, f);
  if (view === 'back') return drawFront(mirrored(p), true, id);
  return view === 'side' ? drawSide(p, id) : drawFront(p, false, id);
}

/** From behind, the arm he throws out is on the other side of the screen. */
function mirrored(p: BPose): BPose {
  const m = (q: Pt): Pt => [2 * CX - q[0], q[1]];
  const leg = (l: LegJ): LegJ => ({ ...l, hip: m(l.hip), knee: m(l.knee), ankle: m(l.ankle) });
  return { ...p, hip: m(p.hip), legs: [leg(p.legs[1]), leg(p.legs[0])], hands: [m(p.hands[1]), m(p.hands[0])], open: [p.open[1], p.open[0]], tilt: -p.tilt, roll: -p.roll };
}

export const BELLOWS_ACTOR: SvgActorAsset = {
  key: 'bellows',
  width: W,
  height: H,
  poses: {
    idle: { frames: 8, frameRate: 4 },
    walk: { frames: 8, frameRate: 9 },
    talk: { frames: 4, frameRate: 6 },
  },
  draw,
};
