import type { ActorVariant, AnimAsset, SvgActorAsset, SvgImageAsset } from '../../../engine/types';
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
  /** The cap blown off his head (chapter 3's loud poses): [dy, rotation°]. */
  cap?: [number, number];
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

export function moustache(open: boolean): string {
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

/** The cap, lifted off his head by `cap` ([dy, rotation°]; none: on his
 *  head as ever), with motion lines under it while it flies. */
function liftCap(art: string, cap?: [number, number]): string {
  if (!cap) return art;
  const [dy, rot] = cap;
  const lines = dy < -8 ? path(`M-9 -23v${r1(dy * 0.5)}M0 -26v${r1(dy * 0.55)}M9 -23v${r1(dy * 0.5)}`, { stroke: INK, sw: 1.3 }) : '';
  return lines + group(art, `translate(0 ${r1(dy)}) rotate(${r1(rot)} 0 -18)`);
}

function headFront(r: { mouth: BMouth; blink: boolean; cap?: [number, number] }, id: (n: string) => string, hair?: Hair): string {
  const s: string[] = [];
  const shout = r.mouth === 'shout';
  // The jaw drops when he shouts: the lower half of the head stretches.
  const shape = HEAD.map(([x, y]) => [x * (shout && y > 4 ? 0.97 : 1), y + (shout && y > 4 ? 2.6 : 0)] as Pt);
  if (hair) s.push(maneFront(hair.blown, id('mane')));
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
  if (!hair) {
    s.push(ellipse(-8, -11.6, 4.4, 2.4, { fill: '#ffffff', opacity: 0.7, extra: 'transform="rotate(-28 -8 -11.6)"' }));
    s.push(circle(-3.2, -14.6, 1.1, { fill: '#ffffff', opacity: 0.8 }));
  }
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
  if (hair) s.push(sideLocks(hair.blown));
  s.push(moustache(shout));
  // The nose: a big round red-tipped bulb.
  s.push(ellipse(0, 3, 5.4, 5, { fill: '#f0a080', stroke: INK, sw: 1.8 }));
  s.push(circle(-1.8, 1.4, 1.4, { fill: '#ffffff', opacity: 0.7 }));
  s.push(hair ? quiffFront(hair.blown) : liftCap(capFront(), r.cap));
  return s.join('');
}

function headBack(hair?: Hair, id?: (n: string) => string, cap?: [number, number]): string {
  if (hair && id) return headBackHair(hair, id('mane'));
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
  s.push(liftCap(capFront().replace(/#9a6a44/g, CAP_SH), cap));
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

function headSide(r: { mouth: BMouth; blink: boolean; cap?: [number, number] }, id: (n: string) => string, hair?: Hair): string {
  const s: string[] = [];
  const shout = r.mouth === 'shout';
  const shape = PROFILE.map(([x, y]) => [x, y + (shout && y > 4 ? 2.6 : 0)] as Pt);
  if (hair) s.push(maneSide(hair.blown, id('mane')));
  s.push(shaded(blob(shape), SKIN, SKIN_SH, id('head'), -3.4, 1.2));
  s.push(ellipse(-4, 2, 3.6, 5.4, { fill: SKIN, stroke: INK, sw: OUT }));
  s.push(path('M-4.6 0Q-2.4 2 -4.6 4.4', { stroke: SKIN_SH, sw: 1.3 }));
  if (!hair) {
    s.push(path(blob([[-15.4, -4], [-13.6, 6], [-8.6, 9.4], [-8.4, 4.6], [-11.4, -3]]), { fill: STACHE, stroke: INK, sw: 1.3 }));
    s.push(ellipse(0, -13, 5, 2.4, { fill: '#ffffff', opacity: 0.7, extra: 'transform="rotate(-12 0 -13)"' }));
  }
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
  if (hair) {
    s.push(sideLockSide(hair.blown), quiffSide(hair.blown));
    return s.join('');
  }
  // The cap from the side: a flat crown and the peak forward.
  s.push(
    liftCap(
      group(
        path('M-11 -17Q-10.6 -25.6 2 -26.4Q12 -26.6 14 -20Q13.6 -16.6 12 -16Q0 -14.6 -11 -17Z', { fill: CAP, stroke: INK, sw: OUT }) +
          path('M10.6 -16.4Q17 -16 21.6 -14Q20.4 -11.4 14 -12Q10.6 -12.6 10.6 -16.4Z', { fill: CAP_SH, stroke: INK, sw: OUT }) +
          path('M-6 -23Q2 -25.6 9 -23', { stroke: '#9a6a44', sw: 1.1 }),
        'rotate(-6 0 -18)'
      ),
      r.cap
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

function drawFront(p: BPose, back: boolean, id: (n: string) => string, hair?: Hair): string {
  const s: string[] = [];
  const [ll, rl] = p.legs;
  s.push(legArt(ll, false, 1), legArt(rl, false, 1));
  s.push(bootFront(ll.ankle, ll.lift), bootFront(rl.ankle, rl.lift));
  const sy = p.hip[1] - TORSO - p.breath * 0.8 + 3;
  const shL: Pt = [p.hip[0] - 22, sy];
  const shR: Pt = [p.hip[0] + 22, sy];
  const arms = arm(shL, p.hands[0], -1, p.open[0], false, 1) + arm(shR, p.hands[1], 1, p.open[1], false, 1);
  let upper = '';
  if (back) upper += arms + torsoFront(p.hip, p.breath, true, id) + (hair ? guitarFront(p, true, hair.front) : '');
  else upper += (hair && !hair.front ? guitarFront(p, false, false) : '') + torsoFront(p.hip, p.breath, false, id) + (hair ? strapFront(p, sy, hair.front) + (hair.front ? guitarFront(p, false, true) : '') : '') + arms;
  const hc: Pt = [p.hip[0], sy - 16 + p.headDy];
  upper += group(back ? headBack(hair, id, p.cap) : headFront({ mouth: p.mouth, blink: p.blink, cap: p.cap }, id, hair), `translate(${P(hc)}) rotate(${r1(p.tilt)})`);
  s.push(rot(upper, p.roll, p.hip));
  return s.join('');
}

function drawSide(p: BPose, id: (n: string) => string, hair?: Hair): string {
  const s: string[] = [];
  const [fl, nl] = p.legs;
  const sy = p.hip[1] - TORSO - p.breath * 0.8 + 3;
  if (hair && !hair.front) s.push(guitarSide(p, sy, false));
  s.push(arm([p.hip[0] - 3, sy + 1], p.hands[0], -1, p.open[0], true, -1));
  s.push(legArt(fl, true, -1), bootSide(fl.ankle, fl.rot, true));
  s.push(legArt(nl, false, -1), bootSide(nl.ankle, nl.rot, false));
  s.push(torsoSide(p.hip, p.breath, id));
  if (hair) s.push(strapSide(p, sy, hair.front), hair.front ? guitarSide(p, sy, true) : '');
  s.push(arm([p.hip[0], sy], p.hands[1], -1, p.open[1], false, -1));
  const hc: Pt = [p.hip[0] + 4, sy - 15 + p.headDy];
  s.push(group(headSide({ mouth: p.mouth, blink: p.blink, cap: p.cap }, id, hair), `translate(${P(hc)}) rotate(${r1(p.tilt)})`));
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

// ---- chapter 3: the rock-star mane (`bellows-hair`) ------------------------------------

/*
 * Grandpa's hair tonic and a lot of water: the same puppet without his cap
 * (Steve the silver man has it) under a HUGE ginger mane — big curls down to
 * his shoulders and a high quiff — and a small brown guitar on a strap, on
 * his back (in front of him in `shout`). The moustache, the apron, the rest
 * are his. The frame is 30 px taller for the quiff (the drawing is the old
 * one moved down 30 px); its width is unchanged, so his hotspot is too.
 * The joke is the hair's SIZE (and his pride in it), never his body.
 *
 * Poses: idle, walk, talk as `bellows`, and `shout` (2: chest out, both arms
 * up, mouth wide, the mane blown back, the guitar swung round in front).
 */

/** Frame px added on top for the mane's quiff. */
export const BELLOWS_HAIR_LIFT = 30;

interface Hair {
  /** 0: the mane at rest; 1: blown back by his own shout. */
  blown: number;
  /** The guitar in front of him (`shout`), else on his back. */
  front: boolean;
}

const GUITAR = '#b06a2c';
const GUITAR_SH = '#82481a';
const GUITAR_HI = '#d89050';
const NECK = '#6a3e1c';
const STRAP = '#5a3418';

/** Curls inside a mass of hair: little C-shaped strokes in shade and light,
 *  spread over an ellipse on a golden-angle spiral (deterministic). */
function curls(cx: number, cy: number, rx: number, ry: number, n: number, turn = 0): string {
  let sh = '';
  let hi = '';
  for (let i = 1; i <= n; i++) {
    const a = i * 2.39996 + turn;
    const r = Math.sqrt(i / n) * 0.82;
    const x = cx + Math.cos(a) * rx * r;
    const y = cy + Math.sin(a) * ry * r;
    const s = 2.6 + (i % 3) * 0.7;
    sh += `M${r1(x - s)} ${r1(y)}a${r1(s)} ${r1(s * 0.9)} 0 1 0 ${r1(s * 1.2)} ${r1(-s * 1.1)}`;
    if (i % 2) hi += `M${r1(x - s * 0.6)} ${r1(y - s * 0.9)}q${r1(s * 0.6)} ${r1(-s * 0.6)} ${r1(s * 1.3)} 0`;
  }
  return path(sh, { stroke: STACHE_SH, sw: 1.1 }) + path(hi, { stroke: STACHE_HI, sw: 1 });
}

/** A strand of hair streaming out (blown back): a fat, wavy, inked lock. */
function strand(a: Pt, b: Pt, w: number): string {
  const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 2.4];
  const d = `M${P(a)}Q${P(m)} ${P(b)}`;
  return path(d, { stroke: INK, sw: w + 2.6 }) + path(d, { stroke: STACHE, sw: w }) + path(d, { stroke: STACHE_HI, sw: w * 0.3, opacity: 0.8 });
}

/** A curly outline: scallops (one per curl) round an ellipse, their size
 *  varied a little (deterministic). */
function curlyCloud(cx: number, cy: number, rx: number, ry: number, n: number, seed: number): string {
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + seed * 0.37;
    const h = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
    const j = 0.94 + (h - Math.floor(h)) * 0.1;
    pts.push([cx + Math.cos(a) * rx * j, cy + Math.sin(a) * ry * j]);
  }
  let d = `M${P(pts[0])}`;
  for (let i = 0; i < n; i++) {
    const q = pts[(i + 1) % n];
    const p = pts[i];
    const r = Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.6;
    d += `A${r1(r)} ${r1(r)} 0 0 1 ${P(q)}`;
  }
  return d + 'Z';
}

/** A mass of mane: the cloud, shade on its lower right, curls inside. */
function maneMass(d: string, id: string, cx: number, cy: number, rx: number, ry: number, n: number, turn: number): string {
  return (
    `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>` +
    path(d, { fill: STACHE }) +
    clipped(id, ellipse(cx + rx * 0.45, cy + ry * 0.45, rx * 0.75, ry * 0.75, { fill: STACHE_SH, opacity: 0.5 }) + ellipse(cx - rx * 0.4, cy - ry * 0.5, rx * 0.4, ry * 0.3, { fill: STACHE_HI, opacity: 0.45 }) + curls(cx, cy, rx, ry, n, turn)) +
    path(d, { stroke: INK, sw: OUT })
  );
}

/** The mane behind his face (front view, head-local): a huge curly cloud
 *  from high over his head down to his shoulders. */
function maneFront(b: number, id: string): string {
  const rx = 30 + b * 6;
  const ry = 36 - b * 4;
  const cy = -12 - b * 1;
  let s = '';
  if (b > 0) {
    // Blown back: locks stream out at both sides.
    for (const sg of [-1, 1]) {
      for (const [y, len] of [[-22, 5], [-8, 7], [6, 6], [18, 4]] as Pt[]) s += strand([sg * (rx - 4), cy + y], [sg * (rx + len * b), cy + y - 5 * b], 4.2);
    }
  }
  return s + maneMass(curlyCloud(0, cy, rx, ry, 22, 5), id, 0, cy, rx, ry, 26, 0);
}

/** Curly locks hanging beside his face, over the ears (front view). */
function sideLocks(b: number): string {
  let s = '';
  for (const sg of [-1, 1]) {
    const cx = sg * (20.6 + b * 2.4);
    const d = curlyCloud(cx, 8, 6, 15, 9, sg > 0 ? 11 : 13);
    s += path(d, { fill: STACHE, stroke: INK, sw: 1.6 }) + curls(cx, 8, 5, 12, 4, sg) ;
  }
  return s;
}

/** The quiff: a big rolled wave over the bald dome, rising high into the
 *  mane (front view); blown back, it lies lower. */
function quiffFront(b: number): string {
  const k = 1 - b * 0.22;
  const at = ([x, y]: Pt): Pt => [x * (1 + b * 0.1), -12 + (y + 12) * k];
  const pts = ([[-18.4, -11], [-20.6, -22], [-15.6, -34], [-5, -42], [7, -43], [16.6, -37], [20, -26], [17.4, -14], [11, -17.6], [2, -19], [-8, -16.4]] as Pt[]).map(at);
  const d = blob(pts);
  const c = at([4, -30]);
  return (
    path(d, { fill: STACHE }) +
    path(`M${P(at([-15, -27]))}Q${P(at([-8, -41]))} ${P(at([6, -41]))}`, { stroke: STACHE_HI, sw: 2.4 }) +
    path(`M${P(at([16, -33]))}Q${P(at([19, -22]))} ${P(at([13, -15]))}`, { stroke: STACHE_SH, sw: 2.6 }) +
    // The big curl of the wave and two smaller ones.
    path(`M${r1(c[0] - 2)} ${r1(c[1] + 7)}C${r1(c[0] - 10)} ${r1(c[1] + 3)} ${r1(c[0] - 6)} ${r1(c[1] - 8)} ${r1(c[0] + 3)} ${r1(c[1] - 6)}C${r1(c[0] + 10)} ${r1(c[1] - 4)} ${r1(c[0] + 9)} ${r1(c[1] + 5)} ${r1(c[0] + 3)} ${r1(c[1] + 4)}`, { stroke: STACHE_SH, sw: 1.5 }) +
    path(`M${P(at([-13, -20]))}q3 -5 8 -6M${P(at([-15, -14]))}q2 -4 6 -5M${P(at([10, -21]))}q2 -3 6 -2`, { stroke: STACHE_SH, sw: 1.1 }) +
    path(d, { stroke: INK, sw: OUT })
  );
}

/** From behind: all mane, from high over his head down to his shoulders. */
function headBackHair(h: Hair, id: string): string {
  const b = h.blown;
  const s: string[] = [];
  s.push(path(blob(HEAD), { fill: SKIN, stroke: INK, sw: OUT }));
  const rx = 30 + b * 6;
  const ry = 37 - b * 4;
  const cy = -11 - b;
  if (b > 0) for (const sg of [-1, 1]) for (const [y, len] of [[-20, 5], [-6, 7], [8, 6]] as Pt[]) s.push(strand([sg * (rx - 4), cy + y], [sg * (rx + len * b), cy + y - 5 * b], 4.2));
  s.push(maneMass(curlyCloud(0, cy, rx, ry, 24, 9), id, 0, cy, rx, ry, 30, 1.3));
  return s.join('');
}

/** Side view, head-local (facing right): the mane behind the face. */
function maneSide(b: number, id: string): string {
  const cx = -9 - b * 3;
  const rx = 26 + b * 1.6;
  const ry = 36 - b * 7;
  const cy = -12 + b * 2;
  let s = '';
  if (b > 0) for (const [y, len] of [[-20, 3], [-8, 5], [4, 4], [14, 2]] as Pt[]) s += strand([cx - rx + 6, cy + y], [cx - rx - len * b, cy + y - 3 * b], 4.2);
  return s + maneMass(curlyCloud(cx, cy, rx, ry, 20, 3), id, cx, cy, rx, ry, 24, 0.7);
}

/** A curly lock over his ear (side view). */
function sideLockSide(b: number): string {
  const cx = -6 - b * 3;
  const d = curlyCloud(cx, 6, 7, 15, 9, 17);
  return path(d, { fill: STACHE, stroke: INK, sw: 1.6 }) + curls(cx, 6, 6, 12, 4, 2);
}

/** The quiff from the side: a wave rising off his forehead and rolling
 *  forward; blown back, it is swept back and lies lower. */
function quiffSide(b: number): string {
  const at = ([x, y]: Pt): Pt => {
    const t = Math.max(0, (-y - 12) / 32);
    return [x - b * 10 * t, y + b * 6 * t];
  };
  const pts = ([[-12, -11], [-14, -24], [-7, -36], [5, -42], [15.6, -38], [20, -29], [17, -22], [13.6, -15.6], [5, -17], [-4, -13]] as Pt[]).map(at);
  const d = blob(pts);
  const c = at([10, -30]);
  return (
    path(d, { fill: STACHE }) +
    path(`M${P(at([-10, -26]))}Q${P(at([-4, -39]))} ${P(at([8, -40]))}`, { stroke: STACHE_HI, sw: 2.4 }) +
    path(`M${r1(c[0] + 6)} ${r1(c[1] - 4)}C${r1(c[0])} ${r1(c[1] - 8)} ${r1(c[0] - 4)} ${r1(c[1] + 4)} ${r1(c[0] + 4)} ${r1(c[1] + 3)}`, { stroke: STACHE_SH, sw: 1.5 }) +
    path(`M${P(at([-6, -20]))}q4 -6 10 -7M${P(at([-10, -14]))}q3 -4 8 -5`, { stroke: STACHE_SH, sw: 1.1 }) +
    path(d, { stroke: INK, sw: OUT })
  );
}

/** The small brown guitar (local: the body round the origin, the neck up
 *  along -y), `back`: its back (no sound hole) toward us. */
function guitar(c: Pt, angDeg: number, back: boolean): string {
  const body = blob([[0, -12.4], [5.4, -10.6], [6.6, -6.4], [5, -2.2], [8, 1], [8.8, 6], [6.2, 10.8], [0, 12.6], [-6.2, 10.8], [-8.8, 6], [-8, 1], [-5, -2.2], [-6.6, -6.4], [-5.4, -10.6]]);
  let s = path('M-1.9 -11H1.9V-31H-1.9Z', { fill: NECK, stroke: INK, sw: 1.3 });
  s += path('M-2.8 -30.4H2.8L3.4 -37.6H-3.4Z', { fill: STRAP, stroke: INK, sw: 1.3 });
  for (const y of [-32.4, -35.4]) s += circle(-4.2, y, 1, { fill: '#e8e0c8', stroke: INK, sw: 0.7 }) + circle(4.2, y, 1, { fill: '#e8e0c8', stroke: INK, sw: 0.7 });
  s += path(body, { fill: back ? GUITAR_SH : GUITAR });
  s += path('M3.4 -9.4Q7 -4 5.4 -1.6Q8.6 2 8.2 6.4Q7 10.4 2 12', { stroke: back ? '#6a3a14' : GUITAR_SH, sw: 2.2 });
  s += path('M-4.6 -8.6Q-6 -5 -4.6 -2.6M-6.6 3Q-7.4 6 -5.4 9', { stroke: GUITAR_HI, sw: 1.3, opacity: back ? 0.5 : 1 });
  if (back) s += path('M0 -11.6V12', { stroke: '#6a3a14', sw: 0.9 });
  else {
    s += circle(0, -2.2, 2.8, { fill: '#3a2010', stroke: INK, sw: 1 });
    s += path('M-3.4 6.4H3.4', { stroke: INK, sw: 2.2 });
    s += path('M-0.9 6.2V-30.6M0.9 6.2V-30.6', { stroke: '#f0e6d0', sw: 0.45 });
  }
  s += path(body, { stroke: INK, sw: OUT });
  return group(s, `translate(${P(c)}) rotate(${r1(angDeg)})`);
}

const strapLine = (a: Pt, b: Pt): string => path(`M${P(a)}L${P(b)}`, { stroke: INK, sw: 4.6 }) + path(`M${P(a)}L${P(b)}`, { stroke: STRAP, sw: 2.6 });

/** Front (or back) view guitar: on his back its neck pokes up over his
 *  shoulder (front view) or it lies on his back (back view); in `shout` it
 *  hangs across his belly. */
function guitarFront(p: BPose, back: boolean, front: boolean): string {
  const h = p.hip;
  if (back) return front ? '' : guitar([h[0] - 3, h[1] - 15], -28, true);
  if (front) return guitar([h[0] - 10, h[1] - 11], 56, false);
  return guitar([h[0] + 17, h[1] - 31], 30, true);
}

function strapFront(p: BPose, sy: number, front: boolean): string {
  const h = p.hip;
  if (front) return strapLine([h[0] + 15, sy + 2], [h[0] + 1, h[1] - 18]) + strapLine([h[0] - 17, h[1] - 3], [h[0] - 31, h[1] - 16]);
  return strapLine([h[0] - 15, sy + 2], [h[0] + 29, h[1] - 9]);
}

function guitarSide(p: BPose, sy: number, front: boolean): string {
  const h = p.hip;
  void sy;
  return front ? guitar([h[0] + 27, h[1] - 13], 38, false) : guitar([h[0] - 15, h[1] - 27], -32, true);
}

function strapSide(p: BPose, sy: number, front: boolean): string {
  const h = p.hip;
  return front ? strapLine([h[0] + 2, sy - 1], [h[0] + 21, h[1] - 25]) : strapLine([h[0] + 2, sy - 1], [h[0] + 27, h[1] - 28]);
}

/** SHOUT: chest out, both arms flung up, head back, mouth wide. */
function shoutPose(view: View, f: number): BPose {
  const { hip, legs } = standLegs(view);
  const sy = hip[1] - TORSO;
  const hands: [Pt, Pt] = view === 'side'
    ? [[hip[0] + 21 + f * 2, sy - 15 - f * 5], [hip[0] + 30, sy - 7 - f * 6]]
    : [[hip[0] - 36, sy - 12 - f * 6], [hip[0] + 36, sy - 14 - f * 6]];
  return { hip, legs, breath: 1.6 + f * 0.4, hands, open: [true, true], mouth: 'shout', blink: false, tilt: view === 'side' ? -10 - f * 4 : f ? -3 : 3, headDy: -2.4 - f, roll: 0 };
}

function drawHair(variant: ActorVariant, pose: string, f: number): string {
  const id = idsFor('bellows-hair', variant, pose, f);
  const view: View = variant;
  const p = pose === 'shout' ? shoutPose(view, f) : pose === 'walk' ? walkPose(view, f) : pose === 'talk' ? talkPose(view, f) : idlePose(view, f);
  const hair: Hair = { blown: pose === 'shout' ? 0.75 + f * 0.25 : p.mouth === 'shout' ? 0.2 : 0, front: pose === 'shout' };
  const art = view === 'back' ? drawFront(mirrored(p), true, id, hair) : view === 'side' ? drawSide(p, id, hair) : drawFront(p, false, id, hair);
  return group(art, `translate(0 ${BELLOWS_HAIR_LIFT})`);
}

/** Mr Bellows with his rock-star mane (chapter 3, from `c3BellowsHair`). */
export const BELLOWS_HAIR_ACTOR: SvgActorAsset = {
  key: 'bellows-hair',
  width: W,
  height: H + BELLOWS_HAIR_LIFT,
  poses: {
    idle: { frames: 8, frameRate: 4 },
    walk: { frames: 8, frameRate: 9 },
    talk: { frames: 4, frameRate: 6 },
    shout: { frames: 2, frameRate: 4 },
  },
  draw: drawHair,
};

// ---- chapter 3: loud again, under his cap --------------------------------------------

/*
 * Grandma's tea gives him his voice back (market, HELLO, LONDON!!!): poses of
 * the capped `bellows` for chapter 3 only, as room images and animations
 * (`BELLOWS_LOUD_FRAMES`, `BELLOWS_LOUD_ANIMS`), not as poses of
 * `BELLOWS_ACTOR`, so chapters 1 and 2 load and draw him as before. The
 * frames are `BELLOWS_LOUD_LIFT` px taller (the drawing moved down): room
 * over his head for the cap he blows off; anchored at his feet, he stands
 * where he stood.
 *
 * - `inhale` (2): he fills his lungs — the chest swells, eyes shut, arms out;
 * - `shout` (2): chest out, both arms up, mouth wide, the cap on;
 * - `blast` (2): the same, and the cap blown off his head, hopping up there;
 * - `capland` (3): standing again as the cap drops back on: down, squash, up.
 */
export const BELLOWS_LOUD_LIFT = 30;

/** INHALE: the chest swells, the shoulders rise, eyes shut, arms out. */
function inhalePose(view: View, f: number): BPose {
  const { hip, legs } = standLegs(view);
  const breath = 3.5 + f * 3;
  const sy = hip[1] - TORSO - breath * 0.8;
  const hands: [Pt, Pt] = view === 'side'
    ? [[hip[0] + 12, sy + 14 - f * 3], [hip[0] + 18, sy + 10 - f * 3]]
    : [[hip[0] - 38, sy + 8 - f * 5], [hip[0] + 38, sy + 6 - f * 5]];
  return { hip, legs, breath, hands, open: [false, false], mouth: 'o', blink: true, tilt: view === 'side' ? -5 - f * 3 : 0, headDy: -2 - f * 2.4, roll: 0 };
}

const LOUD_POSES: Record<string, { frames: number; frameRate: number }> = {
  inhale: { frames: 2, frameRate: 3 },
  shout: { frames: 2, frameRate: 4 },
  blast: { frames: 2, frameRate: 6 },
  capland: { frames: 3, frameRate: 12 },
};
const BLAST_CAP: [number, number][] = [[-24, -14], [-31, 12]];
const LAND_CAP: [number, number][] = [[-12, 7], [2, -2], [-3, 0]];

function drawLoud(variant: ActorVariant, pose: string, f: number): string {
  const id = idsFor('bellows', variant, pose, f);
  const view: View = variant;
  let p: BPose;
  if (pose === 'inhale') p = inhalePose(view, f);
  else if (pose === 'capland') p = { ...idlePose(view, 0), cap: LAND_CAP[f] };
  else p = { ...shoutPose(view, f), cap: pose === 'blast' ? BLAST_CAP[f] : undefined };
  const art = view === 'back' ? drawFront(mirrored(p), true, id) : view === 'side' ? drawSide(p, id) : drawFront(p, false, id);
  return group(art, `translate(0 ${BELLOWS_LOUD_LIFT})`);
}

const LOUD_VIEWS: ActorVariant[] = ['front', 'back', 'side'];
const loudKey = (variant: ActorVariant, pose: string, f: number) => `bellows-${variant}-${pose}-${f}`;

/** The loud poses' frames (keys as an actor's: `bellows-<variant>-<pose>-<n>`). */
export const BELLOWS_LOUD_FRAMES: SvgImageAsset[] = LOUD_VIEWS.flatMap((v) =>
  Object.entries(LOUD_POSES).flatMap(([pose, { frames }]) =>
    Array.from({ length: frames }, (_, f) => ({ key: loudKey(v, pose, f), width: W, height: H + BELLOWS_LOUD_LIFT, svg: drawLoud(v, pose, f) }))
  )
);

/** …and their animations (`bellows-<pose>-<variant>`, for `ctx.animate`). */
export const BELLOWS_LOUD_ANIMS: AnimAsset[] = LOUD_VIEWS.flatMap((v) =>
  Object.entries(LOUD_POSES).map(([pose, { frames, frameRate }]) => ({ key: `bellows-${pose}-${v}`, frameRate, textures: Array.from({ length: frames }, (_, f) => loudKey(v, pose, f)) }))
);
