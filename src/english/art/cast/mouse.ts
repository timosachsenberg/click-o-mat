import type { ActorVariant, SvgActorAsset } from '../../../engine/types';
import { INK, circle, ellipse, group, path, poly, rng, type Pt } from '../../../game/art/toon';

/**
 * The bedroom mouse ("Squeak!"), later a stowaway in Kit's school bag: a
 * small brown mouse with big round pink ears, a long pink tail, whiskers and
 * two buck teeth, cel-shaded like Peanut.
 *
 * Drawn in design units with the ground at y 0 (about 44 units tall to the
 * ear tips) and scaled by K into a 64×34 frame — about 22 px tall at scale 1.
 * The markup has no ids, so a room may reuse `MOUSE_ACTOR.draw(...)` inside a
 * `<g transform>` of its own (e.g. Wanda holding the mouse).
 *
 * Poses: idle, walk (a scurry), talk, `peek` (head and front paws only, as if
 * looking out of a mouse hole at floor level: place the actor on the hole's
 * floor line) and `wrapped` (asleep in the gold chocolate paper, chocolate
 * on its face).
 *
 * `mouseRider()` is the same mouse as Number Seven, riding on Wanda's head
 * (her `wanda-mouse` texture set in wanda.ts).
 */

const BASE_M = {
  fur: '#8a5a3c',
  shade: '#66402a',
  light: '#a87250',
  belly: '#d9b28c',
  ear: '#f4a6b8',
  earShade: '#d9809a',
  nose: '#ec7590',
  pink: '#f2a7b3',
  pinkShade: '#d07f8f',
  eye: '#1a1321',
  cheek: '#f58ea5',
  tooth: '#fffaf0',
  choc: '#4a2412',
  chocLight: '#8a4f2c',
  gold: '#f2c84b',
  goldShade: '#c99124',
  goldLight: '#fff2ae',
  goldDark: '#8f6212',
  foilFold: '#a35d14',
  foilShine: '#fff8d6',
  foilBack: '#ffe9a0',
};
/** The colours in use: the chapter-1 mouse's, or a Mouse Town mouse's fur
 *  while `dressed()` draws one (it puts them back). */
let M: typeof BASE_M = BASE_M;

const K = 0.5;
/** The ink line width factor of every stroke. `mouseRider()` thickens it
 *  while it draws (he is drawn smaller on Wanda's head), then resets it. */
const LW_BASE = 1.15;
let LW = LW_BASE;
const W = 64;
const H = 34;
const GY = 32;

type View = 'front' | 'side' | 'back';
type Eyes = 'open' | 'blink' | 'half' | 'shut';
type Mouth = 'none' | 'smile' | 'open' | 'o' | 'wide';

interface MouseFrame {
  bob: number;
  head: { dx: number; dy: number; tilt: number };
  ear: number;
  eyes: Eyes;
  look: number;
  mouth: Mouth;
  /** Nose twitch (head units forward/up). */
  nose: number;
  /** Whisker angle offset (degrees). */
  whisk: number;
  /** Feet: near hind, near front, far hind, far front — x swing and lift. */
  feet: { x: number; lift: number }[];
  /** Tail wave phase (radians). */
  tail: number;
  /** Only the head and the front paws (looking out of the hole). */
  peek: boolean;
  /** Wrapped in the gold chocolate paper. */
  wrapped: boolean;
  /** Scurrying on all fours (front and back views; the side view always is). */
  scurry?: boolean;
  /** Chocolate smeared round the mouth and on a cheek. */
  choc?: boolean;
  breath: number;
  extra?: string;
  /** Chapter 4, Mouse Town: a helmet or cap in head units (drawn over the
   *  head, in profile and from behind under the ears). */
  hat?: string;
  /** Cheeks puffed (0..1), the bead whistle in the mouth, its sad "pfff". */
  puff?: number;
  pipe?: boolean;
  pfff?: boolean;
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

/** Shade fill, a lit copy shrunk towards the upper left, the ink line. */
function shaded(d: string, fill: string, shadeC: string, ax: number, ay: number, k: number, sw = 2.2): string {
  return path(d, { fill: shadeC }) + group(path(d, { fill }), about(ax, ay, k)) + path(d, { stroke: INK, sw: sw * LW });
}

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

/** The long pink tail: a tapering tube along a centre line, round tip. */
function tail(pts: Pt[], w0 = 3.6, w1 = 1.3): string {
  const c = sample(pts, 6);
  const n = c.length;
  const left: Pt[] = [];
  const right: Pt[] = [];
  const shadeL: Pt[] = [];
  let nx = 0;
  let ny = 0;
  for (let i = 0; i < n; i++) {
    const a = c[Math.max(0, i - 1)];
    const b = c[Math.min(n - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    nx = -(b[1] - a[1]) / l;
    ny = (b[0] - a[0]) / l;
    const w = (w0 + (w1 - w0) * (i / (n - 1))) / 2;
    left.push([c[i][0] + nx * w, c[i][1] + ny * w]);
    right.push([c[i][0] - nx * w, c[i][1] - ny * w]);
    // The shade on the lower side of the tube.
    const s = nx + ny * 2 > 0 ? 0.45 : -0.45;
    shadeL.push([c[i][0] + nx * w * s, c[i][1] + ny * w * s]);
  }
  const tip = c[n - 1];
  const cap: Pt[] = [];
  for (let k = 1; k < 5; k++) {
    const a = (k / 5) * Math.PI;
    cap.push([tip[0] + (nx * Math.cos(a) + ny * Math.sin(a)) * (w1 / 2), tip[1] + (ny * Math.cos(a) - nx * Math.sin(a)) * (w1 / 2)]);
  }
  const d = poly([...left, ...cap, ...right.reverse()]);
  return (
    path(d, { fill: M.pink }) +
    path(poly(shadeL.slice(0, n - 2), false), { stroke: M.pinkShade, sw: w1 * 0.7 }) +
    path(d, { stroke: INK, sw: 1.7 * LW })
  );
}

/** A foot or paw: a pink oval with two toe lines. */
function foot(x: number, y: number, rx: number, ry: number, dark = false, toes = true): string {
  const s = [ellipse(x, y, rx, ry, { fill: dark ? M.pinkShade : M.pink, stroke: INK, sw: 1.5 * LW })];
  if (toes && !dark) s.push(path(`M${f1(x + rx * 0.2)} ${f1(y - ry * 0.9)}v${f1(ry * 0.9)}M${f1(x + rx * 0.6)} ${f1(y - ry * 0.7)}v${f1(ry * 0.7)}`, { stroke: M.pinkShade, sw: 0.7 * LW }));
  return s.join('');
}

function eye(x: number, y: number, rx: number, ry: number, e: Eyes, look: number): string {
  if (e === 'blink' || e === 'shut') {
    // Shut: a happy, sleepy arc with a lash.
    return path(`M${f1(x - rx)} ${f1(y + 0.4)}Q${f1(x)} ${f1(y + ry * 0.9)} ${f1(x + rx)} ${f1(y + 0.4)}`, { stroke: INK, sw: 1.4 * LW });
  }
  const s = [ellipse(x, y, rx, ry, { fill: M.eye })];
  s.push(circle(x - rx * 0.28 + look * 0.5, y - ry * 0.35, rx * 0.42, { fill: '#fff' }));
  s.push(circle(x + rx * 0.35 + look * 0.5, y + ry * 0.35, rx * 0.18, { fill: '#fff' }));
  if (e === 'half') {
    // A heavy lid over the top half.
    s.push(path(`M${f1(x - rx * 1.15)} ${f1(y - ry * 0.05)}A${f1(rx * 1.15)} ${f1(ry * 1.15)} 0 0 1 ${f1(x + rx * 1.15)} ${f1(y - ry * 0.05)}Z`, { fill: M.fur }));
    s.push(path(`M${f1(x - rx * 1.1)} ${f1(y - ry * 0.05)}L${f1(x + rx * 1.1)} ${f1(y - ry * 0.05)}`, { stroke: INK, sw: 1.3 * LW }));
  }
  return s.join('');
}

/** A big round ear: fur rim, pink inside with a shade crescent. */
function ear(x: number, y: number, r: number, inX: number, inY: number, back: boolean, dark = false): string {
  const s = [circle(x, y, r, { fill: dark ? M.shade : M.fur })];
  if (back) {
    // From behind: fur, a lighter rim at the top.
    s.push(group(circle(x, y, r, { fill: M.light }), about(x - r * 0.3, y - r * 0.5, 0.55)));
  } else {
    s.push(circle(x + inX, y + inY, r * 0.7, { fill: dark ? M.earShade : M.ear }));
    s.push(path(`M${f1(x + inX - r * 0.5)} ${f1(y + inY + r * 0.42)}A${f1(r * 0.7)} ${f1(r * 0.7)} 0 0 0 ${f1(x + inX + r * 0.62)} ${f1(y + inY + r * 0.2)}`, { stroke: M.earShade, sw: 1.6 * LW }));
  }
  s.push(circle(x, y, r, { stroke: INK, sw: 1.8 * LW }));
  return s.join('');
}

function whiskers(x: number, y: number, dir: number, angle: number): string {
  const s: string[] = [];
  [-16, 0, 16].forEach((a, i) => {
    const t = ((a + angle) * Math.PI) / 180;
    const len = 9.5 - Math.abs(i - 1) * 1.2;
    const ex = x + dir * Math.cos(t) * len;
    const ey = y + Math.sin(t) * len;
    s.push(path(`M${f1(x)} ${f1(y)}Q${f1((x + ex) / 2 + dir * 0.4)} ${f1((y + ey) / 2 - 1)} ${f1(ex)} ${f1(ey)}`, { stroke: INK, sw: 0.75 * LW, opacity: 0.85 }));
  });
  return s.join('');
}

/** Mouth under the nose; the two buck teeth show whenever it is open. */
function mouth(x: number, y: number, m: Mouth, front: boolean): string {
  if (m === 'none') return '';
  if (m === 'smile') {
    return front
      ? path(`M${f1(x - 2.6)} ${f1(y)}q1.3 1.5 2.6 0q1.3 1.5 2.6 0`, { stroke: INK, sw: 1.1 * LW })
      : path(`M${f1(x - 2.4)} ${f1(y)}q1.6 1.4 3.2 -0.2`, { stroke: INK, sw: 1.1 * LW });
  }
  const rx = m === 'o' ? 1.6 : m === 'wide' ? 3.4 : 2.3;
  const ry = m === 'o' ? 2 : m === 'wide' ? 3.7 : 2.5;
  const cx = front ? x : x - 0.4;
  return (
    ellipse(cx, y + ry * 0.6, rx, ry, { fill: '#5a1f2a', stroke: INK, sw: 1.1 * LW }) +
    path(`M${f1(cx - 1.3)} ${f1(y - 0.2)}h2.6v2.1h-2.6Z`, { fill: M.tooth, stroke: INK, sw: 0.6 * LW }) +
    path(`M${f1(cx)} ${f1(y - 0.2)}v2.1`, { stroke: INK, sw: 0.5 * LW })
  );
}

/** A chocolate smear: a wobbly brown blob with a glint, `rx` × `ry`. */
function chocSmear(x: number, y: number, rx: number, ry: number, seed: number): string {
  const r = rng(seed);
  const pts: Pt[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const k = 0.75 + r() * 0.45;
    pts.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]);
  }
  return path(smooth(pts), { fill: M.choc, opacity: 0.92 }) + ellipse(x - rx * 0.35, y - ry * 0.35, rx * 0.28, ry * 0.2, { fill: M.chocLight });
}

function zees(x: number, y: number, f: number): string {
  const s: string[] = [];
  for (let i = 0; i < 2; i++) {
    const k = ((f + i * 2) % 4) / 4;
    const zx = x + k * 6 + i * 2;
    const zy = y - k * 9 - i * 2;
    const r = 1.6 + k * 1.4;
    s.push(path(`M${f1(zx - r)} ${f1(zy - r)}h${f1(r * 2)}l${f1(-r * 2)} ${f1(r * 2)}h${f1(r * 2)}`, { stroke: INK, sw: 1 * LW, opacity: Math.round((1 - k * 0.6) * 100) / 100 }));
  }
  return s.join('');
}

// ---- the gold paper ---------------------------------------------------------------------

/** A crinkled outline: every edge broken into little zig-zags. */
function crinkle(pts: Pt[], amp: number, seed: number): Pt[] {
  const r = rng(seed);
  const out: Pt[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const k = Math.max(1, Math.round(len / 2.8));
    const nx = -(b[1] - a[1]) / len;
    const ny = (b[0] - a[0]) / len;
    for (let j = 0; j < k; j++) {
      const t = j / k;
      const o = j === 0 ? 0 : (j % 2 ? 1 : -0.5) * amp * (0.6 + r() * 0.8);
      out.push([a[0] + (b[0] - a[0]) * t + nx * o, a[1] + (b[1] - a[1]) * t + ny * o]);
    }
  }
  return out;
}

/** Crumpled gold foil: a crinkled edge, cel-shaded, with creases — each a
 *  fold shadow beside a pale shine, the contrast that makes it metal. */
function foil(pts: Pt[], seed: number, light: Pt, creases: Pt[][], fill = M.gold): string {
  const d = poly(crinkle(pts, 1.2, seed));
  const s = [path(d, { fill: M.goldShade }), group(path(d, { fill }), about(light[0], light[1], 0.84))];
  for (const c of creases) {
    s.push(path(poly(c, false), { stroke: M.foilFold, sw: 1.1 * LW }));
    s.push(path(poly(c.map(([x, y]) => [x + 0.8, y - 0.7] as Pt), false), { stroke: M.foilShine, sw: 0.9 * LW }));
  }
  return s.join('') + path(d, { stroke: INK, sw: 1.8 * LW });
}

/** A turned-back corner: the paler reverse of the foil. */
function foilCorner(pts: Pt[]): string {
  return path(poly(pts), { fill: M.foilBack, stroke: INK, sw: 1.4 * LW }) + path(poly([pts[0], pts[2]], false), { stroke: M.goldShade, sw: 0.9 * LW });
}

function glints(pts: Pt[]): string {
  return pts.map(([x, y], i) => path(`M${f1(x)} ${f1(y - (i ? 1.8 : 2.6))}l0.6 ${i ? 1.2 : 1.8}l${i ? 1.2 : 1.8} 0.6l${i ? -1.2 : -1.8} 0.6l-0.6 ${i ? 1.2 : 1.8}l-0.6 ${i ? -1.2 : -1.8}l${i ? -1.2 : -1.8} -0.6l${i ? 1.2 : 1.8} -0.6Z`, { fill: M.goldLight })).join('');
}

// ---- side view (facing right) -----------------------------------------------------------

/** Heads a size too big: it is a cartoon mouse. */
const HEAD_K = 1.12;
const HEAD_SIDE: Pt = [10.5, -18.5];
const HEAD_SHAPE_SIDE: Pt[] = [[-8.5, -1], [-5, -8.5], [2, -9.5], [8, -6], [13.5, -1.6], [16.4, 1.2], [13, 4.4], [5, 6.4], [-3, 6.6], [-8, 4]];

function headSide(fr: MouseFrame): string {
  const s: string[] = [];
  // Far ear behind the head.
  s.push(group(ear(2.6, -12, 6.4, 0.6, 0.4, false, true), rot(fr.ear * 0.6, 2, -6)));
  s.push(shaded(smooth(HEAD_SHAPE_SIDE), M.fur, M.shade, -4, -7, 0.84));
  // A lighter muzzle and chin.
  s.push(path(`M5.5 5.6Q11 6 13.6 3.6Q15.4 1.8 15.6 1.2Q12 2.6 8 2.4Q5 3 5.5 5.6Z`, { fill: M.belly }));
  s.push(path(`M5 6.4Q10.5 6.2 13 4.4`, { stroke: INK, sw: 1.2 * LW }));
  if (fr.hat) s.push(fr.hat);
  // The near ear.
  s.push(group(ear(-2.6, -10.8, 7.9, 0.9, 0.7, false), rot(fr.ear, -3, -4)));
  s.push(ellipse(6.8, 2.6, 2.3, 1.3, { fill: M.cheek, opacity: 0.7 }));
  if (fr.puff) s.push(cheek(7.6, 3, fr.puff));
  if (fr.choc) s.push(chocSmear(12, 4.6, 3.6, 2.3, 7), chocSmear(5.8, 2.6, 2.4, 1.6, 9));
  s.push(eye(5.6, -2.6, 2.9, 3.5, fr.eyes, fr.look));
  s.push(mouth(12.6, 4.2, fr.mouth, false));
  if (fr.pipe) s.push(pipeSide(!!fr.pfff));
  // The nose with its twitch, then the whiskers.
  const nx = 16.4 + fr.nose * 0.6;
  const ny = 0.6 - fr.nose * 0.4;
  s.push(circle(nx, ny, 2.3, { fill: M.nose, stroke: INK, sw: 1.3 * LW }));
  s.push(circle(nx - 0.6, ny - 0.8, 0.7, { fill: '#fff', opacity: 0.85 }));
  s.push(whiskers(12.6, 1.8, 1, fr.whisk));
  return group(s, `translate(${f1(HEAD_SIDE[0] + fr.head.dx)} ${f1(HEAD_SIDE[1] + fr.head.dy + fr.bob)}) rotate(${f1(fr.head.tilt)}) scale(${HEAD_K})`);
}

function tailSide(fr: MouseFrame): string {
  const w = Math.sin(fr.tail);
  const v = Math.cos(fr.tail);
  return tail([
    [-12.5, -6 + fr.bob],
    [-20, -4.5 + w],
    [-31, -6 + w * 2.4],
    [-38, -11 + v * 2],
    [-40, -18 + w * 1.6],
    [-36, -21 + v],
  ]);
}

function bodySide(fr: MouseFrame, withTail = true): string {
  const s: string[] = [];
  const [nh, nf, fh, ff] = fr.feet;
  const b = fr.bob;
  if (withTail) s.push(tailSide(fr));
  // Far feet, darker, behind the body.
  s.push(foot(-4.5 + fh.x, -1 - fh.lift, 4.2, 1.8, true, false));
  s.push(foot(12 + ff.x, -1 - ff.lift, 3, 1.6, true, false));
  const body = smooth([[-14, -9.5 + b], [-10.5, -17.5 + b], [-1.5, -21.5 + b], [7.5, -19 + b], [12.5, -12 + b], [10, -4 + b], [2, -1.6 + b], [-8.5, -1.8 + b], [-13.5, -4 + b]]);
  s.push(path(body, { fill: M.shade }), group(path(body, { fill: M.fur }), about(-8, -18 + b, 0.86)));
  // Belly and the haunch.
  s.push(path(`M-6 ${f1(-2 + b)}Q2 ${f1(-1.2 + b)} 10.5 ${f1(-5 + b)}Q8 ${f1(-9 + b)} 1 ${f1(-8 + b)}Q-4 ${f1(-6 + b)} -6 ${f1(-2 + b)}Z`, { fill: M.belly }));
  s.push(path(body, { stroke: INK, sw: 2.2 * LW }));
  s.push(path(`M-13 ${f1(-8.5 + b)}Q-9.5 ${f1(-15 + b)} -4 ${f1(-11 + b)}`, { stroke: M.shade, sw: 1.4 * LW }));
  // Near feet.
  s.push(foot(-7.5 + nh.x, -1.1 - nh.lift, 4.6, 2, false));
  // A short foreleg to the paw.
  s.push(path(`M${f1(8 + nf.x * 0.4)} ${f1(-8 + b)}Q${f1(10 + nf.x * 0.8)} ${f1(-4 - nf.lift)} ${f1(11 + nf.x)} ${f1(-2 - nf.lift)}`, { stroke: INK, sw: 4.6 * LW }));
  s.push(path(`M${f1(8 + nf.x * 0.4)} ${f1(-8 + b)}Q${f1(10 + nf.x * 0.8)} ${f1(-4 - nf.lift)} ${f1(11 + nf.x)} ${f1(-2 - nf.lift)}`, { stroke: M.fur, sw: 2.2 * LW }));
  s.push(foot(12.5 + nf.x, -1.1 - nf.lift, 3.2, 1.7, false));
  return s.join('');
}

function sideFigure(fr: MouseFrame): string {
  if (fr.peek) {
    // Out of the hole to the right: the head low, one paw on the floor.
    const s: string[] = [];
    s.push(foot(9, -1.2, 3.2, 1.7, true, false));
    s.push(headSide({ ...fr, bob: 0, head: { dx: fr.head.dx - 6, dy: fr.head.dy + 9, tilt: fr.head.tilt } }));
    s.push(foot(13.5, -1.2, 3.4, 1.8, false));
    return s.join('');
  }
  if (fr.wrapped) {
    // Tucked up in the crumpled chocolate paper like a blanket: the lump of
    // the body, the head on top, the hem pulled up under the chin with its
    // corner turned back, two paws holding it.
    const br = fr.breath;
    const b = (y: number) => y - br;
    const s: string[] = [];
    s.push(tail([[-12, -2], [-19, -0.6], [-25, -2.4], [-26, -7.4], [-22, -9]], 3.4, 1.4));
    s.push(
      foil(
        [[-14, 0.4], [-16.2, -6], [-14, b(-13)], [-7.5, b(-17)], [2, b(-17.4)], [10.5, b(-13)], [14.6, -7], [14, -1.6], [10, 0.6], [0, 1]],
        1,
        [-10, -14],
        [[[-11, -1.6], [-8.6, -6], [-10.6, -9.4]], [[2.6, -0.6], [5.6, -4.6], [9.6, -5.4]], [[-4, -2], [-1.6, -6.4]]],
      ),
    );
    s.push(group(headSide({ ...fr, bob: 0 }), `translate(-6 ${f1(4.5 - br)})`));
    s.push(foil([[-14, b(-15.6)], [-4, b(-14.2)], [6, b(-10)], [15.2, b(-6.8)], [15.6, b(-3.2)], [6, b(-5.8)], [-4, b(-10)], [-13.6, b(-11.2)]], 4, [-10, -15], [[[-8, b(-11.6)], [-5.6, b(-14.4)]], [[4, b(-7)], [6.6, b(-9.8)]]]));
    s.push(foilCorner([[14.6, b(-7)], [20.2, b(-1.4)], [13.2, b(-2.6)]]));
    // Paws clutching the hem.
    s.push(foot(10, b(-7.6), 2.4, 1.7, false, false), foot(4.2, b(-10), 2.4, 1.7, false, false));
    s.push(glints([[-7.5, -4], [11.5, -3]]));
    return s.join('');
  }
  return bodySide(fr) + headSide(fr);
}

// ---- front view -------------------------------------------------------------------------

const HEAD_FRONT: Pt = [0, -27];
const HEAD_SHAPE_FRONT: Pt[] = [[-11, -0.5], [-9, -7.5], [0, -10.5], [9, -7.5], [11, -0.5], [7.5, 5.6], [0, 8.4], [-7.5, 5.6]];

function headFront(fr: MouseFrame): string {
  const s: string[] = [];
  s.push(group(ear(-10.5, -9, 8, 0.8, 0.6, false), rot(-fr.ear, -7, -5)));
  s.push(group(ear(10.5, -9, 8, -0.8, 0.6, false), rot(fr.ear, 7, -5)));
  s.push(shaded(smooth(HEAD_SHAPE_FRONT), M.fur, M.shade, -4, -6, 0.86));
  s.push(path(`M-5.6 4.6Q0 9.8 5.6 4.6Q4 1.6 0 1.6Q-4 1.6 -5.6 4.6Z`, { fill: M.belly }));
  s.push(path(smooth(HEAD_SHAPE_FRONT), { stroke: INK, sw: 2.2 * LW }));
  s.push(ellipse(-7.2, 3, 2.2, 1.3, { fill: M.cheek, opacity: 0.7 }), ellipse(7.2, 3, 2.2, 1.3, { fill: M.cheek, opacity: 0.7 }));
  if (fr.puff) s.push(cheek(-7.4, 3.4, fr.puff), cheek(7.4, 3.4, fr.puff));
  if (fr.choc) s.push(chocSmear(-0.6, 5.6, 4.4, 2.5, 7), chocSmear(7.4, 2.8, 2.5, 1.7, 9));
  s.push(eye(-4.6, -1.8, 2.6, 3.3, fr.eyes, fr.look), eye(4.6, -1.8, 2.6, 3.3, fr.eyes, fr.look));
  s.push(mouth(0, 4.6, fr.mouth, true));
  if (fr.pipe) s.push(pipeFront(!!fr.pfff));
  const ny = 2.4 - fr.nose * 0.6;
  s.push(ellipse(0, ny, 2.5, 2, { fill: M.nose, stroke: INK, sw: 1.3 * LW }));
  s.push(circle(-0.7, ny - 0.7, 0.7, { fill: '#fff', opacity: 0.85 }));
  s.push(whiskers(-4, 3.4, -1, fr.whisk), whiskers(4, 3.4, 1, fr.whisk));
  if (fr.hat) s.push(fr.hat);
  return group(s, `translate(${f1(HEAD_FRONT[0] + fr.head.dx)} ${f1(HEAD_FRONT[1] + fr.head.dy + fr.bob)}) rotate(${f1(fr.head.tilt)}) scale(${HEAD_K})`);
}

function tailFront(fr: MouseFrame): string {
  const w = Math.sin(fr.tail);
  return tail([
    [6, -4],
    [13, -2.5],
    [19.5, -5 + w],
    [21.5, -12 + w * 1.4],
    [18, -16.5 + w],
    [14.5, -14],
  ]);
}

function frontFigure(fr: MouseFrame): string {
  const s: string[] = [];
  const b = fr.bob;
  if (fr.peek) {
    // Only the head and the front paws, low over the floor.
    s.push(headFront({ ...fr, bob: 0, head: { dx: fr.head.dx, dy: fr.head.dy + 15.5, tilt: fr.head.tilt } }));
    s.push(foot(-6.5, -1.2, 3.4, 1.9, false), foot(6.5, -1.2, 3.4, 1.9, false));
    return s.join('');
  }
  if (fr.wrapped) {
    const br = fr.breath;
    const y = (v: number) => v - br;
    s.push(tail([[8, -2], [14, -1], [19, -3], [20, -8], [16.5, -9.5]], 3.4, 1.4));
    s.push(
      foil(
        [[-13.4, 0.8], [-15.4, -6.6], [-14, y(-14)], [-8, y(-19)], [0, y(-19.6)], [8, y(-19)], [14, y(-14)], [15.4, -6.6], [13.4, 0.8], [0, 1.2]],
        2,
        [-9, -16],
        [[[-10.4, -1.4], [-7.6, -5.6], [-9.6, -9]], [[3, -0.8], [6.6, -5], [10.6, -6.6]], [[-2.6, -1.6], [0, -6]]],
      ),
    );
    s.push(group(headFront({ ...fr, bob: 0 }), `translate(0 ${f1(4 - br)})`));
    s.push(foil([[-14, y(-14.6)], [0, y(-12.8)], [14, y(-14.6)], [14.4, y(-10.6)], [0, y(-8.8)], [-14.2, y(-10.6)]], 5, [-10, -15], [[[-7, y(-10)], [-5, y(-13)]], [[6, y(-10)], [8.4, y(-13.2)]]]));
    s.push(foilCorner([[-14.2, y(-14.8)], [-19.2, y(-7.6)], [-12.2, y(-9.4)]]));
    // Paws holding the hem up on both sides of the chin.
    s.push(foot(-7.4, y(-12.6), 2.3, 1.7, false, false), foot(7.4, y(-12.6), 2.3, 1.7, false, false));
    s.push(glints([[-6.5, -4], [9.5, -3]]));
    return s.join('');
  }
  if (fr.scurry) {
    // On all fours, coming towards us: the head low and forward over the
    // front paws, the haunches either side behind it, the tail waving up
    // behind — the same low scurry as in profile.
    const [nh, nf, fh, ff] = fr.feet;
    const w = Math.sin(fr.tail);
    s.push(tail([[6, -8 + b], [14, -9 + b], [20, -12 + w], [22.4, -18 + w * 1.4], [20, -22.4 + w], [17.2, -20.6]]));
    for (const [m, ft] of [[-1, nh], [1, fh]] as const) {
      s.push(shaded(ellD(m * 8.6, -6.4 + b - ft.lift * 0.5, 5.2, 5), M.fur, M.shade, m * 8.6 - 2, -9 + b, 0.8));
      s.push(foot(m * 10.2, -1.1 - ft.lift, 3.4, 1.7, true, false));
    }
    s.push(shaded(ellD(0, -10.5 + b, 9.6, 8.2), M.fur, M.shade, -4, -15 + b, 0.84));
    s.push(headFront({ ...fr, head: { dx: fr.head.dx, dy: fr.head.dy + 13.5, tilt: fr.head.tilt } }));
    s.push(foot(-5.4 + nf.x * 0.2, -1.2 - nf.lift, 3.3, 1.8, false), foot(5.4 + ff.x * 0.2, -1.2 - ff.lift, 3.3, 1.8, false));
    return s.join('');
  }
  s.push(tailFront(fr));
  const [l, r] = [fr.feet[0], fr.feet[1]];
  const body = smooth([[0, -22 + b], [8.5, -18.5 + b], [11.5, -9.5 + b], [9, -2 + b], [0, -0.8 + b], [-9, -2 + b], [-11.5, -9.5 + b], [-8.5, -18.5 + b]]);
  s.push(path(body, { fill: M.shade }), group(path(body, { fill: M.fur }), about(-5, -17 + b, 0.86)));
  s.push(ellipse(0, -8.5 + b, 6.4, 6.8, { fill: M.belly }));
  s.push(path(body, { stroke: INK, sw: 2.2 * LW }));
  s.push(foot(-5.5, -1.1 - l.lift, 3.8, 2, false), foot(5.5, -1.1 - r.lift, 3.8, 2, false));
  // Little arms, the pink hands held up at the chest.
  for (const m of [-1, 1]) {
    const arm = `M${f1(m * 8.2)} ${f1(-17 + b)}Q${f1(m * 7.4)} ${f1(-12.5 + b)} ${f1(m * 3.9)} ${f1(-12.6 + b)}`;
    s.push(path(arm, { stroke: INK, sw: 4.4 * LW }), path(arm, { stroke: M.fur, sw: 2.1 * LW }));
    s.push(circle(m * 3.4, -12.9 + b, 1.7, { fill: M.pink, stroke: INK, sw: 1.2 * LW }));
  }
  s.push(headFront(fr));
  return s.join('');
}

// ---- back view --------------------------------------------------------------------------

function headBack(fr: MouseFrame, dy = 0, whisk = true): string {
  const s: string[] = [];
  if (whisk) s.push(whiskers(-8, 2.4, -1, fr.whisk + 6), whiskers(8, 2.4, 1, fr.whisk + 6));
  const head = ellD(0, 0, 10.5, 9.4);
  s.push(shaded(head, M.fur, M.shade, -4, -5, 0.84));
  if (fr.hat) s.push(fr.hat);
  s.push(group(ear(-10, -9, 8, 0, 0, true), rot(-fr.ear, -7, -5)));
  s.push(group(ear(10, -9, 8, 0, 0, true), rot(fr.ear, 7, -5)));
  return group(s, `translate(${f1(fr.head.dx)} ${f1(HEAD_FRONT[1] + fr.head.dy + fr.bob + dy)}) rotate(${f1(fr.head.tilt)}) scale(${HEAD_K})`);
}

function backFigure(fr: MouseFrame): string {
  const s: string[] = [];
  const b = fr.bob;
  if (fr.peek) {
    // Turned away into the hole: the back of the head and the ears.
    s.push(foot(-6.5, -1.2, 3.4, 1.9, true, false), foot(6.5, -1.2, 3.4, 1.9, true, false));
    s.push(headBack({ ...fr, bob: 0 }, 15.5));
    return s.join('');
  }
  if (fr.wrapped) {
    const br = fr.breath;
    const y = (v: number) => v - br;
    s.push(
      foil(
        [[-13.4, 0.8], [-15.4, -6.6], [-14, y(-14)], [-8, y(-19)], [0, y(-19.6)], [8, y(-19)], [14, y(-14)], [15.4, -6.6], [13.4, 0.8], [0, 1.2]],
        3,
        [-9, -16],
        [[[-9.6, -1.4], [-6.6, -6], [-8.6, -10]], [[4, -0.8], [7.6, -5.4], [11, -7]]],
      ),
    );
    s.push(headBack({ ...fr, bob: 0 }, 4 - br));
    s.push(foil([[-14, y(-14.6)], [0, y(-13.4)], [14, y(-14.6)], [14.4, y(-10.6)], [0, y(-9.4)], [-14.2, y(-10.6)]], 6, [-10, -15], [[[-5, y(-10.4)], [-3, y(-13.4)]]]));
    s.push(glints([[7, -4]]));
    s.push(tail([[3, -2], [8, -0.4], [15, -1.2], [18.5, -5.4], [15.5, -8]], 3.4, 1.4));
    return s.join('');
  }
  if (fr.scurry) {
    // On all fours, running away: the head low beyond the round back (its
    // ears showing over it), the hind feet kicking, the tail trailing.
    const [nh, , fh] = fr.feet;
    s.push(headBack({ ...fr, bob: 0 }, 14 + b, false));
    s.push(foot(-7, -0.9 - nh.lift, 3.6, 1.8, true, false), foot(7, -0.9 - fh.lift, 3.6, 1.8, true, false));
    // The long back, foreshortened: the round rump nearest, the shoulders
    // narrowing away towards the head.
    const back = smooth([[0, -19.5 + b], [6.8, -17.6 + b], [11.4, -10 + b], [10.6, -3 + b], [0, -0.6 + b], [-10.6, -3 + b], [-11.4, -10 + b], [-6.8, -17.6 + b]]);
    s.push(shaded(back, M.fur, M.shade, -5, -15 + b, 0.84));
    s.push(path(`M0 ${f1(-17 + b)}Q-0.8 ${f1(-12 + b)} 0 ${f1(-7 + b)}`, { stroke: M.shade, sw: 1.2 * LW }));
    s.push(path(`M-6 ${f1(-3.4 + b)}Q0 ${f1(-1 + b)} 6 ${f1(-3.4 + b)}`, { stroke: M.shade, sw: 1.3 * LW }));
    const w = Math.sin(fr.tail);
    s.push(tail([[0, -4 + b], [1.4, -0.8], [7, 0.4], [14, -0.6 + w * 0.8], [18.5, -4.6 + w], [16, -8.6 + w]]));
    return s.join('');
  }
  const [l, r] = [fr.feet[0], fr.feet[1]];
  s.push(foot(-5.5, -0.9 - l.lift, 3.6, 1.7, true, false), foot(5.5, -0.9 - r.lift, 3.6, 1.7, true, false));
  const body = smooth([[0, -22 + b], [8.5, -18.5 + b], [11.5, -9.5 + b], [9, -2 + b], [0, -0.8 + b], [-9, -2 + b], [-11.5, -9.5 + b], [-8.5, -18.5 + b]]);
  s.push(shaded(body, M.fur, M.shade, -5, -17 + b, 0.86));
  s.push(headBack(fr));
  // The tail comes towards us and curls on the floor.
  const w = Math.sin(fr.tail);
  s.push(tail([[0, -6 + b], [1, -2.4], [7, -0.6], [14, -1.2 + w * 0.6], [18.5, -5.4 + w], [16, -9.2 + w]]));
  return s.join('');
}

function mouseFigure(view: View, fr: MouseFrame): string {
  return (view === 'side' ? sideFigure(fr) : view === 'back' ? backFigure(fr) : frontFigure(fr)) + (fr.extra ?? '');
}

// ---- poses ------------------------------------------------------------------------------

const still = () => [0, 1, 2, 3].map(() => ({ x: 0, lift: 0 }));

const base = (): MouseFrame => ({
  bob: 0,
  head: { dx: 0, dy: 0, tilt: 0 },
  ear: 0,
  eyes: 'open',
  look: 0,
  mouth: 'smile',
  nose: 0,
  whisk: 0,
  feet: still(),
  tail: 0,
  peek: false,
  wrapped: false,
  breath: 0,
});

function idleFrame(f: number): MouseFrame {
  const fr = base();
  fr.head.dy = [0, 0, -0.4, -0.6, -0.6, -0.4, 0, 0][f];
  // Sniff-sniff on 1–2 and 4–5, an ear flick on 3, a blink on 6.
  fr.nose = [0, 1, 0.3, 0, 1, 0.3, 0, 0][f];
  fr.whisk = [0, 8, 3, 0, 8, 3, 0, 0][f];
  fr.ear = [0, 0, 0, 14, 4, 0, 0, 0][f];
  fr.eyes = f === 6 ? 'blink' : 'open';
  fr.look = [0, 0, 0, 0, 0.8, 0.8, 0.8, 0][f];
  fr.tail = (f / 8) * Math.PI * 2;
  return fr;
}

function walkFrame(f: number): MouseFrame {
  const fr = base();
  const ph = (f / 4) * Math.PI * 2;
  const a = Math.sin(ph);
  fr.bob = -1.3 * Math.abs(Math.cos(ph));
  fr.head.dy = fr.bob * 0.3;
  fr.head.tilt = 2 * a;
  fr.feet = [
    { x: 4 * a, lift: Math.max(0, Math.cos(ph)) * 1.6 },
    { x: -4 * a, lift: Math.max(0, -Math.cos(ph)) * 1.6 },
    { x: -4 * a, lift: Math.max(0, -Math.cos(ph)) * 1.6 },
    { x: 4 * a, lift: Math.max(0, Math.cos(ph)) * 1.6 },
  ];
  fr.ear = -8 + 4 * a;
  fr.whisk = -6;
  fr.tail = ph * 1.5;
  fr.nose = 0.5;
  fr.scurry = true;
  return fr;
}

function talkFrame(f: number): MouseFrame {
  const fr = base();
  fr.mouth = (['open', 'smile', 'o', 'smile'] as Mouth[])[f];
  fr.head.tilt = [4, -2, 5, 0][f];
  fr.head.dy = -[1, 0, 1.2, 0][f];
  fr.ear = [10, 0, 12, 2][f];
  fr.whisk = [8, 0, 10, 2][f];
  fr.nose = [1, 0, 1, 0][f];
  fr.tail = f * 1.2;
  return fr;
}

function peekFrame(f: number): MouseFrame {
  const fr = base();
  fr.peek = true;
  // Looks left, sniffs, looks right, blinks.
  fr.look = [-0.9, -0.9, 0, 0.9, 0.9, 0][f];
  fr.head.dx = [-1, -1, 0, 1, 1, 0][f];
  fr.head.tilt = [-6, -6, 0, 6, 6, 0][f];
  fr.nose = [0, 1, 0, 0, 1, 0][f];
  fr.whisk = [0, 8, 0, 0, 8, 0][f];
  fr.ear = [0, 0, 8, 0, 0, 0][f];
  fr.eyes = f === 5 ? 'blink' : 'open';
  return fr;
}

function wrappedFrame(view: View, f: number): MouseFrame {
  const fr = base();
  fr.wrapped = true;
  fr.breath = [0, 0.6, 1, 0.6][f];
  // Fast asleep: relaxed closed eyes, a contented smile, chocolate round
  // the mouth and on a cheek, the "z"s rising.
  fr.eyes = 'shut';
  fr.mouth = 'smile';
  fr.choc = true;
  fr.head.tilt = view === 'back' ? -6 : view === 'side' ? -8 : -5;
  fr.ear = -6 + (f === 2 ? 3 : 0);
  fr.whisk = 6;
  fr.nose = f === 2 ? 0.5 : 0;
  fr.extra = zees(view === 'side' ? 14 : view === 'back' ? 9 : 10, view === 'back' ? -40 : -38, f);
  return fr;
}

// ---- Number Seven, riding on Wanda's head --------------------------------------------------

/** Which way his head is turned: at us (or ahead, in profile), or to the
 *  screen's left or right. */
type Turn = 'ahead' | 'left' | 'right';

/** The profile head (facing right) or, mirrored, facing left, centred where
 *  the front head would be (`at`, in figure units). */
function turnedHead(fr: MouseFrame, at: Pt, turn: 'left' | 'right'): string {
  const head = headSide({ ...fr, head: { dx: at[0] - HEAD_SIDE[0] - 3, dy: at[1] - HEAD_SIDE[1], tilt: fr.head.tilt } });
  return turn === 'right' ? head : group(head, `translate(${f1(2 * at[0])} 0) scale(-1 1)`);
}

/** His long tail, hanging from `root` and swinging: `dir` +1 hangs to the
 *  right, -1 to the left, 0 straight down; `w` the swing (-1..1). */
function hangingTail(root: Pt, dir: number, w: number): string {
  const [x, y] = root;
  return tail(
    [
      [x, y],
      [x + dir * 6, y + 1],
      [x + dir * 10.5 + w * 0.6, y + 6],
      [x + dir * 12 + w * 2.6, y + 14],
      [x + dir * 11 + w * 5.2, y + 22],
      [x + dir * 8 + w * 7, y + 27],
    ],
    5.4,
    2.6
  );
}

/** Sitting up on her hair, seen from the front: the hind feet splayed, the
 *  paws down at his sides holding on to her hair, the tail hanging over the
 *  side of her head. */
function riderFront(fr: MouseFrame, turn: Turn, w: number): string {
  const s: string[] = [];
  const b = fr.bob;
  s.push(hangingTail([7, -3 + b], 1, w));
  const body = smooth([[0, -21 + b], [8.4, -17.8 + b], [11.4, -9 + b], [9.4, -1.4], [0, -0.4], [-9.4, -1.4], [-11.4, -9 + b], [-8.4, -17.8 + b]]);
  s.push(path(body, { fill: M.shade }), group(path(body, { fill: M.fur }), about(-5, -16 + b, 0.86)));
  s.push(ellipse(0, -8.2 + b * 0.6, 6.2, 6.4, { fill: M.belly }));
  s.push(path(body, { stroke: INK, sw: 2.2 * LW }));
  // Hind feet sticking out in front of him, soles to us.
  s.push(foot(-6.4, -0.6, 3.6, 2.2, false), foot(6.4, -0.6, 3.6, 2.2, false));
  // Arms down to the paws gripping her hair either side.
  for (const m of [-1, 1]) {
    const arm = `M${f1(m * 8)} ${f1(-16 + b)}Q${f1(m * 12)} ${f1(-11 + b)} ${f1(m * 12.4)} ${f1(-4.4)}`;
    s.push(path(arm, { stroke: INK, sw: 4.4 * LW }), path(arm, { stroke: M.fur, sw: 2.1 * LW }));
    s.push(ellipse(m * 12.2, -3.4, 2.2, 1.7, { fill: M.pink, stroke: INK, sw: 1.2 * LW }));
    s.push(path(`M${f1(m * 11.4)} -4.4v1.6M${f1(m * 12.8)} -4.6v1.6`, { stroke: M.pinkShade, sw: 0.6 * LW }));
  }
  const at: Pt = [0, HEAD_FRONT[1] + 4 + b];
  s.push(turn === 'ahead' ? headFront({ ...fr, bob: 0, head: { ...fr.head, dy: fr.head.dy + 4 + b } }) : turnedHead({ ...fr, bob: 0 }, at, turn));
  return s.join('');
}

/** In profile, facing right: crouched on her hair, front paws holding on,
 *  the tail hanging down the back of her head. */
function riderSide(fr: MouseFrame, turn: Turn, w: number): string {
  const s: string[] = [];
  s.push(hangingTail([-12, -5 + fr.bob], -1, w));
  s.push(bodySide({ ...fr, feet: still() }, false));
  if (turn === 'ahead') s.push(headSide(fr));
  else if (turn === 'left') {
    // Turned round to us.
    s.push(headFront({ ...fr, head: { dx: fr.head.dx + HEAD_SIDE[0] - 1, dy: fr.head.dy + HEAD_SIDE[1] - HEAD_FRONT[1], tilt: fr.head.tilt } }));
  } else {
    // Looking back over his shoulder.
    s.push(group(headSide({ ...fr, head: { ...fr.head, dx: fr.head.dx - 6 } }), `translate(${f1(2 * (HEAD_SIDE[0] - 6) + 4)} 0) scale(-1 1)`));
  }
  return s.join('');
}

/** From behind: his round back, the tail hanging down the back of her head
 *  towards us; turning his head, he shows his profile. */
function riderBack(fr: MouseFrame, turn: Turn, w: number): string {
  const s: string[] = [];
  const b = fr.bob;
  s.push(foot(-6, -0.9, 3.4, 1.7, true, false), foot(6, -0.9, 3.4, 1.7, true, false));
  const body = smooth([[0, -21 + b], [8.4, -17.8 + b], [11.4, -9 + b], [9.4, -1.4], [0, -0.4], [-9.4, -1.4], [-11.4, -9 + b], [-8.4, -17.8 + b]]);
  s.push(shaded(body, M.fur, M.shade, -5, -16 + b, 0.86));
  const at: Pt = [0, HEAD_FRONT[1] + 4 + b];
  s.push(turn === 'ahead' ? headBack({ ...fr, bob: 0 }, 4 + b) : turnedHead({ ...fr, bob: 0 }, at, turn));
  s.push(hangingTail([0, -4 + b], 0, w));
  return s.join('');
}

/** Number Seven on Wanda's head, in her pose and frame (`wanda-mouse`):
 *  idle (8 frames) — his tail swings, he sniffs, flicks an ear, blinks;
 *  walk (8) — he bobs a beat behind her steps, ears flapping; talk (4) —
 *  he looks about, ahead and to both sides. The markup is in his own design
 *  units with his seat at 0 0 (scale and place it on her head); no ids.
 *  `lw` multiplies his ink lines: drawn smaller than the `mouse` actor, he
 *  needs bolder lines to match it (and Wanda's) on screen. */
export function mouseRider(variant: ActorVariant, pose: string, f: number, lw = 1): string {
  const fr = base();
  let turn: Turn = 'ahead';
  let w = 0;
  if (pose === 'walk') {
    const ph = (f / 8) * Math.PI * 2;
    // A beat behind her bounce: up as she lands, squashed on her push-off.
    fr.bob = -2.4 * Math.abs(Math.sin(ph - 0.9));
    fr.head.dy = fr.bob * 0.4;
    fr.head.tilt = 3 * Math.sin(ph);
    fr.ear = -6 + 9 * Math.sin(ph * 2 - 0.9);
    fr.whisk = -4 + 6 * Math.sin(ph * 2);
    fr.look = 0.4;
    w = Math.sin(ph * 2 - 1.6);
  } else if (pose === 'talk') {
    turn = (['ahead', 'ahead', 'left', 'right'] as Turn[])[f];
    fr.nose = [1, 0, 0.6, 0][f];
    fr.whisk = [8, 0, 4, 0][f];
    fr.ear = [0, 6, 10, 10][f];
    fr.look = turn === 'left' ? -0.8 : turn === 'right' ? 0.8 : 0;
    w = [0.5, 0.2, -0.3, -0.6][f];
  } else {
    // Idle: sniff-sniff, an ear flick, a blink (not when she blinks), and
    // the tail swinging like a pendulum.
    fr.head.dy = [0, 0, -0.4, -0.6, -0.6, -0.4, 0, 0][f];
    fr.nose = [0, 1, 0.3, 0, 1, 0.3, 0, 0][f];
    fr.whisk = [0, 8, 3, 0, 8, 3, 0, 0][f];
    fr.ear = [0, 0, 0, 14, 4, 0, 0, 0][f];
    fr.eyes = f === 2 ? 'blink' : 'open';
    fr.look = [0, 0, 0, 0, 0.8, 0.8, 0.8, 0][f];
    w = Math.sin((f / 8) * Math.PI * 2);
  }
  const v = viewOf(variant);
  LW = LW_BASE * lw;
  try {
    return v === 'side' ? riderSide(fr, turn, w) : v === 'back' ? riderBack(fr, turn, w) : riderFront(fr, turn, w);
  } finally {
    LW = LW_BASE;
  }
}

// ---- the asset --------------------------------------------------------------------------

const viewOf = (v: ActorVariant): View => (v === 'back' ? 'back' : v === 'side' ? 'side' : 'front');

export const MOUSE_ACTOR: SvgActorAsset = {
  key: 'mouse',
  width: W,
  height: H,
  poses: {
    idle: { frames: 8, frameRate: 5 },
    walk: { frames: 4, frameRate: 14 },
    talk: { frames: 4, frameRate: 8 },
    peek: { frames: 6, frameRate: 3 },
    wrapped: { frames: 4, frameRate: 2 },
  },
  draw: (variant, pose, f) => {
    const v = viewOf(variant);
    const fr =
      pose === 'walk' ? walkFrame(f) : pose === 'talk' ? talkFrame(f) : pose === 'peek' ? peekFrame(f) : pose === 'wrapped' ? wrappedFrame(v, f) : idleFrame(f);
    return group(mouseFigure(v, fr), `translate(${W / 2} ${GY}) scale(${K})`);
  },
};

// ---- chapter 4: Number Seven's sets and the Mouse Town mice ---------------------------------

/**
 * Number Seven (`seven`, `seven-big`) is the chapter-1 mouse: his idle, walk,
 * talk and peek are `MOUSE_ACTOR`'s frames. His new poses — `kick`, `climb`,
 * `cheer`, `wave` — and all of the Mouse Town mice stand up on their hind
 * legs: the same body, head, ears, tail and paws as the chapter-1 mouse,
 * upright. The Mouse Town mice are told apart by their fur and what they
 * wear: the guard grey-blue with a silver thimble for a helmet and a
 * matchstick for a spear, the coach sandy in a tracksuit cut from a blue
 * sock with a bead whistle on a thread, the keeper ("Big Brian", the
 * smallest) white with two red pompoms for goalkeeper gloves and a cap on
 * backwards.
 */

/** What a Mouse Town mouse wears, and the colours of its fur. */
interface Outfit {
  fur?: Partial<typeof BASE_M>;
  thimble?: boolean;
  spear?: boolean;
  sock?: boolean;
  whistle?: boolean;
  gloves?: boolean;
  cap?: boolean;
}

const SILVER = { fill: '#c6ccd6', shade: '#8f97a6', light: '#f0f3f8', dimple: '#7b8394' };
const MATCH = { wood: '#efd49e', woodShade: '#c69c5c', head: '#d8342a', headLight: '#ff8a6a' };
const SOCK = { fill: '#3f6fc8', shade: '#2b4f9a', rib: '#f4f1e8', heel: '#22386c' };
const POM = { fill: '#e8402e', shade: '#a92a1e', dark: '#7a1e16', light: '#ff9a7c' };
const CAP = { fill: '#52a6e2', shade: '#2f78b4', peak: '#2a64a0' };
const BEAD = { fill: '#f2c84b', shade: '#c99124', thread: '#e8402e' };

/** Draws with an outfit's fur and the ink lines times `lw`, then puts the
 *  chapter-1 mouse's colours and lines back. */
function dressed(o: Outfit, lw: number, fn: () => string): string {
  const pm = M;
  const pl = LW;
  M = o.fur ? { ...BASE_M, ...o.fur } : BASE_M;
  LW = LW_BASE * lw;
  try {
    return fn();
  } finally {
    M = pm;
    LW = pl;
  }
}

/** A puffed cheek (head units). */
function cheek(x: number, y: number, k: number): string {
  const r = 2.6 + k * 1.6;
  return circle(x, y, r, { fill: M.fur, stroke: INK, sw: 1.3 * LW }) + group(circle(x, y, r, { fill: M.light }), about(x - r * 0.4, y - r * 0.5, 0.45)) + ellipse(x, y + r * 0.25, r * 0.55, r * 0.32, { fill: M.cheek, opacity: 0.7 });
}

/** A sad little puff: three drooping blobs (head units). */
function sadPuff(x: number, y: number): string {
  const st = { fill: '#f4f1ea', stroke: INK, sw: 0.8 * LW };
  return circle(x, y, 1.7, st) + circle(x + 2.2, y + 2, 1.3, st) + circle(x + 3, y + 4.4, 0.9, st);
}

/** The bead whistle in the mouth, pointing at us (head units). */
function pipeFront(pfff: boolean): string {
  return (
    path('M-1 4.4h2v2.6h-2Z', { fill: BEAD.shade, stroke: INK, sw: 0.8 * LW }) +
    circle(0, 8.2, 2.5, { fill: BEAD.fill, stroke: INK, sw: 1.2 * LW }) +
    circle(-0.8, 7.4, 0.7, { fill: '#fff', opacity: 0.85 }) +
    circle(0.3, 8.6, 0.8, { fill: INK }) +
    (pfff ? sadPuff(3.6, 9.8) : '')
  );
}

/** The bead whistle in the mouth, in profile (head units). */
function pipeSide(pfff: boolean): string {
  return (
    path('M12.2 3.4l3.6 1-0.6 2-3.6-1Z', { fill: BEAD.shade, stroke: INK, sw: 0.8 * LW }) +
    circle(17.6, 5.8, 2.4, { fill: BEAD.fill, stroke: INK, sw: 1.2 * LW }) +
    circle(16.9, 5, 0.7, { fill: '#fff', opacity: 0.85 }) +
    circle(19.4, 6.2, 0.7, { fill: INK }) +
    (pfff ? sadPuff(21.6, 7.6) : '')
  );
}

/** The guard's helmet: a silver thimble, dimpled, with a rolled rim
 *  (head units; the ears stick out at its sides). */
function thimble(view: View): string {
  const dome = 'M-10 -5.2C-10.2 -12.6 -8.2 -20.4 0 -20.6C8.2 -20.4 10.2 -12.6 10 -5.2Q0 -3.2 -10 -5.2Z';
  const s = [shaded(dome, SILVER.fill, SILVER.shade, -4, -16, 0.8, 1.9)];
  const rows: Pt[] = [[-8.8, 8], [-12.2, 7.4], [-15.6, 6], [-18.6, 3]];
  rows.forEach(([y, hw], i) => {
    for (let x = -hw + (i % 2) * 1.5; x <= hw + 0.01; x += 3) s.push(circle(x, y, 0.72, { fill: SILVER.dimple }));
  });
  s.push(path('M-10.6 -4.6Q0 -2.4 10.6 -4.6L10.3 -7.2Q0 -5 -10.3 -7.2Z', { fill: SILVER.light, stroke: INK, sw: 1.3 * LW }));
  if (view !== 'back') s.push(path('M-6.8 -9Q-7.4 -14.6 -4.2 -18.2', { stroke: '#fff', sw: 1.2 * LW, opacity: 0.85 }));
  const art = s.join('');
  return view === 'side' ? group(art, 'translate(0.6 -1.6) rotate(-8)') : art;
}

/** The keeper's cap, on backwards: the strap over his forehead from the
 *  front, the peak behind his head in profile, towards us from behind. */
function cap(view: View): string {
  const crown = 'M-10.2 -5.4C-10.6 -13 -6.4 -18.8 0 -18.8C6.4 -18.8 10.6 -13 10.2 -5.4Q0 -7.6 -10.2 -5.4Z';
  const s: string[] = [];
  if (view === 'side') s.push(path('M-8 -6.6Q-14.8 -7.4 -20.6 -3.6Q-14.6 -2.4 -7.6 -3.6Z', { fill: CAP.peak, stroke: INK, sw: 1.4 * LW }));
  s.push(shaded(crown, CAP.fill, CAP.shade, -4, -15, 0.8, 1.9));
  s.push(path('M0 -18.6Q-0.6 -12 0 -6.8', { stroke: CAP.shade, sw: 0.9 * LW }));
  s.push(circle(0, -18.6, 1.3, { fill: CAP.fill, stroke: INK, sw: 1 * LW }));
  if (view === 'front') {
    s.push(path('M-3.4 -6.9A3.4 3.8 0 0 1 3.4 -6.9Z', { fill: M.fur, stroke: INK, sw: 1.1 * LW }));
    s.push(path('M-4.2 -7.4h8.4v1.8h-8.4Z', { fill: CAP.peak, stroke: INK, sw: 0.9 * LW }));
  }
  if (view === 'back') s.push(path('M-9.6 -6.2Q0 3.6 9.6 -6.2Q0 -3.4 -9.6 -6.2Z', { fill: CAP.peak, stroke: INK, sw: 1.4 * LW }));
  const art = s.join('');
  return view === 'side' ? group(art, 'translate(0.4 -1.6) rotate(-8)') : art;
}

/** The guard's matchstick, upright from `y0` (bottom) to its red head at
 *  `y1` (figure units). */
function matchstick(x: number, y0: number, y1: number): string {
  const d = `M${f1(x - 1.5)} ${f1(y0)}L${f1(x - 1.5)} ${f1(y1 + 2)}L${f1(x + 1.5)} ${f1(y1 + 2)}L${f1(x + 1.5)} ${f1(y0)}Z`;
  return (
    path(d, { fill: MATCH.wood }) +
    path(`M${f1(x + 0.6)} ${f1(y0)}V${f1(y1 + 2)}`, { stroke: MATCH.woodShade, sw: 1.1 * LW }) +
    path(d, { stroke: INK, sw: 1.3 * LW }) +
    ellipse(x, y1, 2.8, 3.9, { fill: MATCH.head, stroke: INK, sw: 1.4 * LW }) +
    ellipse(x - 0.9, y1 - 1.3, 0.9, 1.3, { fill: MATCH.headLight })
  );
}

/** A red pompom: the keeper's glove. */
function pompom(x: number, y: number, r: number, dark = false): string {
  const pts: Pt[] = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const k = i % 2 ? 0.9 : 1;
    pts.push([x + Math.cos(a) * r * k, y + Math.sin(a) * r * k]);
  }
  const d = smooth(pts);
  const lit = dark ? '' : path(`M${f1(x - r * 0.5)} ${f1(y - r * 0.05)}q${f1(r * 0.3)} ${f1(-r * 0.5)} ${f1(r * 0.7)} ${f1(-r * 0.55)}`, { stroke: POM.light, sw: 0.9 * LW });
  return shaded(d, dark ? POM.shade : POM.fill, dark ? POM.dark : POM.shade, x - r * 0.35, y - r * 0.4, 0.74, 1.5) + lit;
}

/** An upright pose. Paws and feet: screen left first in the front and back
 *  views, far then near in profile (facing right). */
interface UpFrame {
  b: number;
  lift: number;
  lean: number;
  head: { dx: number; dy: number; tilt: number };
  ear: number;
  eyes: Eyes;
  look: number;
  mouth: Mouth;
  nose: number;
  whisk: number;
  tail: number;
  /** Tail curled up (cheering), or hanging down. */
  curl?: boolean;
  hang?: boolean;
  /** From behind, climbing: the tail swung out to one side (-1..1) and
   *  curling up, clear of the ground. */
  sway?: number;
  paws: [Pt, Pt];
  /** Elbow (the arm's bend) of each paw, where it is not the default. */
  elbows?: [Pt | null, Pt | null];
  feet: [{ x: number; lift: number }, { x: number; lift: number }];
  /** A foot swung out on its leg (a kick): which, where, in front of the
   *  body (`front`, nearer to us) or behind it, and how big. */
  swing?: { i: 0 | 1; at: Pt; front: boolean; big?: number };
  puff?: number;
  pipe?: boolean;
  pfff?: boolean;
  /** Every arm behind the head (in profile the near one too): both paws
   *  up over it. */
  armsBehind?: boolean;
  /** The whole figure turned (a dive): degrees about (x, y), then moved. */
  spin?: [number, number, number, number, number];
  extra?: string;
}

const REST: Record<View, [Pt, Pt]> = {
  front: [[-3.4, -12.9], [3.4, -12.9]],
  side: [[4.6, -13.4], [6.8, -12.8]],
  back: [[-3.4, -12.9], [3.4, -12.9]],
};

const up = (v: View): UpFrame => ({
  b: 0,
  lift: 0,
  lean: 0,
  head: { dx: 0, dy: 0, tilt: 0 },
  ear: 0,
  eyes: 'open',
  look: 0,
  mouth: 'smile',
  nose: 0,
  whisk: 0,
  tail: 0,
  paws: [...REST[v]] as [Pt, Pt],
  feet: [
    { x: 0, lift: 0 },
    { x: 0, lift: 0 },
  ],
});

function upHead(u: UpFrame, o: Outfit, v: View): MouseFrame {
  const fr = base();
  fr.head = { ...u.head };
  fr.ear = u.ear;
  fr.eyes = u.eyes;
  fr.look = u.look;
  fr.mouth = u.mouth;
  fr.nose = u.nose;
  fr.whisk = u.whisk;
  fr.puff = u.puff;
  fr.pipe = u.pipe;
  fr.pfff = u.pfff;
  fr.hat = o.thimble ? thimble(v) : o.cap ? cap(v) : undefined;
  return fr;
}

function upArm(sh: Pt, p: Pt, m: number, colour: string, elbow?: Pt | null): string {
  const c: Pt = elbow ?? [(sh[0] + p[0]) / 2 + m * 2.4, (sh[1] + p[1]) / 2 + 1];
  const d = `M${f1(sh[0])} ${f1(sh[1])}Q${f1(c[0])} ${f1(c[1])} ${f1(p[0])} ${f1(p[1])}`;
  return path(d, { stroke: INK, sw: 4.4 * LW }) + path(d, { stroke: colour, sw: 2.1 * LW });
}

function upPaw(p: Pt, o: Outfit, dark = false): string {
  if (o.gloves) return pompom(p[0], p[1], 4.8, dark);
  return circle(p[0], p[1], 1.8, { fill: dark ? M.pinkShade : M.pink, stroke: INK, sw: 1.2 * LW });
}

/** A swung foot on its leg, from the hip. */
function swungFoot(hip: Pt, at: Pt, big: number, dark: boolean, colour: string): string {
  const d = `M${f1(hip[0])} ${f1(hip[1])}L${f1(at[0])} ${f1(at[1])}`;
  return path(d, { stroke: INK, sw: 5 * LW }) + path(d, { stroke: colour, sw: 2.6 * LW }) + foot(at[0], at[1], 3.8 * big, 2 * big, dark, !dark);
}

function bodyColours(o: Outfit): [string, string] {
  return o.sock ? [SOCK.fill, SOCK.shade] : [M.fur, M.shade];
}

function placed(u: UpFrame, art: string, pivot: Pt): string {
  let g = art;
  if (u.lean) g = group(g, rot(u.lean, pivot[0], pivot[1]));
  if (u.spin) {
    const [d, x, y, tx, ty] = u.spin;
    g = group(g, `translate(${f1(tx)} ${f1(ty)}) ${rot(d, x, y)}`);
  }
  if (u.lift) g = group(g, `translate(0 ${f1(-u.lift)})`);
  return g + (u.extra ?? '');
}

function upFront(u: UpFrame, o: Outfit): string {
  const s: string[] = [];
  const b = u.b;
  const w = Math.sin(u.tail);
  const [fill, shadeC] = bodyColours(o);
  if (u.curl) s.push(tail([[6, -5 + b], [13, -5.5 + b], [18.4, -10], [17.4, -16.4], [12.4, -17], [11, -12.6], [14, -10.8]], 3.6, 1.5));
  else if (u.hang) s.push(hangingTail([4, -3 + b], 1, w));
  else s.push(tail([[6, -4], [13, -2.5], [19.5, -5 + w], [21.5, -12 + w * 1.4], [18, -16.5 + w], [14.5, -14]]));
  const sw = u.swing;
  if (sw && !sw.front) s.push(swungFoot([sw.i ? 4.6 : -4.6, -5 + b], sw.at, sw.big ?? 0.9, true, M.shade));
  const body = smooth([[0, -22 + b], [8.5, -18.5 + b], [11.5, -9.5 + b], [9, -2 + b * 0.3], [0, -0.8], [-9, -2 + b * 0.3], [-11.5, -9.5 + b], [-8.5, -18.5 + b]]);
  s.push(path(body, { fill: shadeC }), group(path(body, { fill }), about(-5, -17 + b, 0.86)));
  if (o.sock) {
    s.push(path(`M-8.6 ${f1(-3.6 + b * 0.3)}Q0 -0.8 8.6 ${f1(-3.6 + b * 0.3)}`, { stroke: SOCK.rib, sw: 2.4 * LW }));
    s.push(path(`M-6.6 ${f1(-19.8 + b)}Q0 ${f1(-16.8 + b)} 6.6 ${f1(-19.8 + b)}`, { stroke: SOCK.rib, sw: 2.2 * LW }));
    s.push(path(`M0 ${f1(-17.4 + b)}V-2.8`, { stroke: SOCK.shade, sw: 1 * LW }), path(`M-0.9 ${f1(-16.6 + b)}h1.8v2.4h-1.8Z`, { fill: SOCK.rib }));
    for (const m of [-1, 1]) s.push(path(`M${f1(m * 10.2)} ${f1(-15 + b)}Q${f1(m * 11.2)} ${f1(-9 + b)} ${f1(m * 9.2)} -4`, { stroke: SOCK.rib, sw: 1.1 * LW }));
  } else s.push(ellipse(0, -8.5 + b * 0.7, 6.4, 6.8 - b * 0.2, { fill: M.belly }));
  s.push(path(body, { stroke: INK, sw: 2.2 * LW }));
  u.feet.forEach((ft, i) => {
    if (sw && sw.i === i) return;
    s.push(foot((i ? 5.5 : -5.5) + ft.x, -1.1 - ft.lift, 3.8, 2, false));
  });
  if (sw && sw.front) s.push(swungFoot([sw.i ? 4.6 : -4.6, -5 + b], sw.at, sw.big ?? 1.2, false, M.fur));
  const armCol = o.sock ? SOCK.fill : M.fur;
  const shoulder = (i: number): Pt => [(i ? 1 : -1) * 8.2, -17 + b];
  const arm = (i: number) => upArm(shoulder(i), u.paws[i], i ? 1 : -1, armCol, u.elbows?.[i]) + upPaw(u.paws[i], o);
  const raised = (i: number) => u.paws[i][1] < -24;
  if (o.spear) s.push(matchstick(u.paws[1][0] + 0.4, u.paws[1][1] + 14, u.paws[1][1] - 49));
  [0, 1].forEach((i) => (raised(i) && !u.armsBehind) || s.push(arm(i)));
  if (o.whistle && !u.pipe) {
    s.push(path(`M-5.6 ${f1(-20.4 + b)}L0 ${f1(-14.6 + b)}L5.6 ${f1(-20.4 + b)}`, { stroke: BEAD.thread, sw: 0.8 * LW }));
    s.push(circle(0, -13.2 + b, 2.3, { fill: BEAD.fill, stroke: INK, sw: 1.1 * LW }), circle(-0.7, -13.9 + b, 0.6, { fill: '#fff', opacity: 0.85 }));
  }
  if (o.whistle && u.pipe) {
    const mx = u.head.dx;
    const my = HEAD_FRONT[1] + u.head.dy + b + 8 * HEAD_K;
    s.push(path(`M-5.6 ${f1(-20.4 + b)}Q${f1(mx - 4)} ${f1(my + 2)} ${f1(mx - 1.6)} ${f1(my)}M5.6 ${f1(-20.4 + b)}Q${f1(mx + 4)} ${f1(my + 2)} ${f1(mx + 1.6)} ${f1(my)}`, { stroke: BEAD.thread, sw: 0.8 * LW }));
  }
  const fr = upHead(u, o, 'front');
  fr.head.dy += b;
  s.push(headFront(fr));
  [0, 1].forEach((i) => raised(i) && !u.armsBehind && s.push(arm(i)));
  return placed(u, s.join(''), [0, 0]);
}

function upSide(u: UpFrame, o: Outfit): string {
  const s: string[] = [];
  const b = u.b;
  const w = Math.sin(u.tail);
  const [fill, shadeC] = bodyColours(o);
  const [far, near] = u.paws;
  // The far arm, darker, behind the body.
  s.push(upArm([0, -17.5 + b], far, 1, o.sock ? SOCK.shade : M.shade, u.elbows?.[0]) + upPaw(far, o, true));
  if (u.curl) s.push(tail([[-7, -4 + b], [-14, -4.6 + b], [-19, -9.4], [-17.8, -15.6], [-12.6, -16], [-11.6, -11.8], [-14.4, -10.2]], 3.6, 1.5));
  else if (u.hang) s.push(hangingTail([-6, -3 + b], -1, w));
  else s.push(tail([[-7, -4 + b], [-14, -2.5], [-21, -4 + w], [-25.5, -9 + w * 1.6], [-24, -15 + w], [-20, -16.5]]));
  const [ff, nf] = u.feet;
  s.push(foot(-2 + ff.x, -1 - ff.lift, 4.2, 1.8, true, false));
  const body = smooth([[-7.5, -2 + b * 0.3], [-9.6, -9.5 + b], [-7.6, -17.6 + b], [-1, -22.6 + b], [5.6, -19.6 + b], [8.2, -11 + b], [6.6, -3 + b * 0.3], [0, -0.6]]);
  s.push(path(body, { fill: shadeC }), group(path(body, { fill }), about(-6, -18 + b, 0.86)));
  if (o.sock) {
    s.push(ellipse(-5.4, -10.4 + b, 2.6, 4.6, { fill: SOCK.heel }));
    s.push(path(`M-7.4 ${f1(-3.8 + b * 0.3)}Q0 -1.2 6.4 ${f1(-4 + b * 0.3)}`, { stroke: SOCK.rib, sw: 2.4 * LW }));
    s.push(path(`M-5 ${f1(-20.6 + b)}Q0 ${f1(-18.2 + b)} 4.6 ${f1(-19.6 + b)}`, { stroke: SOCK.rib, sw: 2.2 * LW }));
    s.push(path(`M7.6 ${f1(-14 + b)}Q8.4 ${f1(-9 + b)} 6.4 -4.6`, { stroke: SOCK.shade, sw: 1 * LW }));
  } else s.push(ellipse(3.8, -10 + b * 0.7, 3.4, 7 - b * 0.2, { fill: M.belly }));
  s.push(path(body, { stroke: INK, sw: 2.2 * LW }));
  s.push(path(`M-8.6 ${f1(-5.4 + b * 0.5)}Q-4.6 ${f1(-10 + b)} -0.4 -5`, { stroke: o.sock ? SOCK.shade : M.shade, sw: 1.4 * LW }));
  const sw = u.swing;
  if (sw) s.push(swungFoot([0.6, -5 + b], sw.at, sw.big ?? 1, false, o.sock ? SOCK.fill : M.fur));
  else s.push(foot(1.6 + nf.x, -1.1 - nf.lift, 4.8, 2, false));
  if (o.spear) s.push(matchstick(near[0] + 0.4, near[1] + 14, near[1] - 49));
  if (o.whistle && !u.pipe) {
    s.push(path(`M-1.6 ${f1(-21 + b)}Q3.4 ${f1(-17 + b)} 6 ${f1(-14.4 + b)}`, { stroke: BEAD.thread, sw: 0.8 * LW }));
    s.push(circle(6.6, -13.2 + b, 2.3, { fill: BEAD.fill, stroke: INK, sw: 1.1 * LW }));
  }
  if (o.whistle && u.pipe) s.push(path(`M-1.6 ${f1(-21 + b)}Q8 ${f1(-20 + b)} ${f1(14 + u.head.dx)} ${f1(-24.4 + u.head.dy + b)}`, { stroke: BEAD.thread, sw: 0.8 * LW }));
  const fr = upHead(u, o, 'side');
  fr.head = { dx: u.head.dx - 8.5, dy: u.head.dy - 11.5 + b, tilt: u.head.tilt };
  const nearArm = upArm([2.6, -17 + b], near, 1, o.sock ? SOCK.fill : M.fur, u.elbows?.[1]) + upPaw(near, o);
  if (u.armsBehind) s.push(nearArm);
  s.push(headSide(fr));
  if (!u.armsBehind) s.push(nearArm);
  return placed(u, s.join(''), [-2, 0]);
}

function upBack(u: UpFrame, o: Outfit): string {
  const s: string[] = [];
  const b = u.b;
  const w = Math.sin(u.tail);
  const [fill, shadeC] = bodyColours(o);
  const sw = u.swing;
  if (sw && !sw.front) s.push(swungFoot([sw.i ? 4.6 : -4.6, -5 + b], sw.at, sw.big ?? 0.9, true, M.shade));
  u.feet.forEach((ft, i) => {
    if (sw && sw.i === i) return;
    s.push(foot((i ? 5.5 : -5.5) + ft.x, -0.9 - ft.lift, 3.6, 1.7, true, false));
  });
  const body = smooth([[0, -22 + b], [8.5, -18.5 + b], [11.5, -9.5 + b], [9, -2 + b * 0.3], [0, -0.8], [-9, -2 + b * 0.3], [-11.5, -9.5 + b], [-8.5, -18.5 + b]]);
  s.push(shaded(body, fill, shadeC, -5, -17 + b, 0.86));
  if (o.sock) {
    s.push(ellipse(0, -10 + b, 5.2, 5.6, { fill: SOCK.heel }));
    s.push(path(`M-8.6 ${f1(-3.6 + b * 0.3)}Q0 -0.8 8.6 ${f1(-3.6 + b * 0.3)}`, { stroke: SOCK.rib, sw: 2.4 * LW }));
    s.push(path(body, { stroke: INK, sw: 2.2 * LW }));
  }
  const armCol = o.sock ? SOCK.fill : M.fur;
  // From behind a paw shows only when it is out beside or above the body;
  // raised, it is drawn over the back of the head.
  const arm = (i: number) => upArm([(i ? 1 : -1) * 8.2, -17 + b], u.paws[i], i ? 1 : -1, armCol, u.elbows?.[i]) + upPaw(u.paws[i], o, true);
  const shows = (i: number) => !(Math.abs(u.paws[i][0]) < 10 && u.paws[i][1] > -22);
  const raised = (i: number) => u.paws[i][1] < -24;
  if (o.spear) s.push(matchstick(u.paws[0][0] - 0.4, u.paws[0][1] + 14, u.paws[0][1] - 49));
  [0, 1].forEach((i) => shows(i) && !raised(i) && s.push(arm(i)));
  if (o.whistle) s.push(path(`M-6.4 ${f1(-20 + b)}Q0 ${f1(-17.6 + b)} 6.4 ${f1(-20 + b)}`, { stroke: BEAD.thread, sw: 0.8 * LW }));
  if (u.armsBehind) [0, 1].forEach((i) => raised(i) && s.push(arm(i)));
  s.push(headBack(upHead(u, o, 'back'), 0 + b));
  if (!u.armsBehind) [0, 1].forEach((i) => raised(i) && s.push(arm(i)));
  if (u.curl) s.push(tail([[0, -5 + b], [2, -1.6], [8, -1.2], [12.8, -5.2], [10.6, -9.8], [6.8, -8.2], [8.2, -5.6]], 3.6, 1.5));
  else if (u.hang) s.push(hangingTail([0, -4 + b], 0, w));
  else if (u.sway !== undefined) {
    const m = u.sway;
    s.push(tail([[0, -4 + b], [m * 4, -2.6], [m * 9, -3.6], [m * 13, -7.2], [m * 14, -12], [m * 12, -15]]));
  }
  else s.push(tail([[0, -6 + b], [1, -2.4], [7, -0.6], [14, -1.2 + w * 0.6], [18.5, -5.4 + w], [16, -9.2 + w]]));
  if (sw && sw.front) s.push(swungFoot([sw.i ? 4.6 : -4.6, -5 + b], sw.at, sw.big ?? 1.2, false, M.fur));
  return placed(u, s.join(''), [0, 0]);
}

function upFigure(v: View, u: UpFrame, o: Outfit): string {
  return v === 'side' ? upSide(u, o) : v === 'back' ? upBack(u, o) : upFront(u, o);
}

// ---- the upright poses ------------------------------------------------------------------------

/** Idle on two feet: sniff, an ear flick, a blink, the tail swinging. */
function upIdle(v: View, f: number): UpFrame {
  const u = up(v);
  u.head.dy = [0, 0, -0.4, -0.6, -0.6, -0.4, 0, 0][f];
  u.nose = [0, 1, 0.3, 0, 1, 0.3, 0, 0][f];
  u.whisk = [0, 8, 3, 0, 8, 3, 0, 0][f];
  u.ear = [0, 0, 0, 14, 4, 0, 0, 0][f];
  u.eyes = f === 6 ? 'blink' : 'open';
  u.look = [0, 0, 0, 0, 0.8, 0.8, 0.8, 0][f];
  u.tail = (f / 8) * Math.PI * 2;
  return u;
}

function upTalk(v: View, f: number, wide = false): UpFrame {
  const u = up(v);
  u.mouth = ((wide ? ['wide', 'smile', 'wide', 'o'] : ['open', 'smile', 'o', 'smile']) as Mouth[])[f];
  u.head.tilt = [4, -2, 5, 0][f];
  u.head.dy = -[1, 0, 1.2, 0][f];
  u.ear = [10, 0, 12, 2][f];
  u.whisk = [8, 0, 10, 2][f];
  u.nose = [1, 0, 1, 0][f];
  u.tail = f * 1.2;
  return u;
}

/** A waddle on the hind legs. */
function upWalk(v: View, f: number): UpFrame {
  const u = up(v);
  const ph = (f / 4) * Math.PI * 2;
  const a = Math.sin(ph);
  u.b = -1.4 * Math.abs(Math.cos(ph));
  u.head.tilt = 3 * a;
  u.lean = v === 'side' ? 4 : 2.5 * a;
  u.feet =
    v === 'side'
      ? [
          { x: -3 * a, lift: Math.max(0, -Math.cos(ph)) * 2.6 },
          { x: 3 * a, lift: Math.max(0, Math.cos(ph)) * 2.6 },
        ]
      : [
          { x: 0, lift: Math.max(0, Math.cos(ph)) * 2.6 },
          { x: 0, lift: Math.max(0, -Math.cos(ph)) * 2.6 },
        ];
  u.tail = ph * 1.5;
  u.ear = -4 + 4 * a;
  u.whisk = -4;
  return u;
}

/** Seven's kick (S23): the wind-up, his right foot back, the kick, the
 *  follow-through. Facing right his right side is the near one; facing us
 *  his right foot is on the screen's left, from behind on its right. */
function sevenKick(v: View, f: number): UpFrame {
  const u = up(v);
  u.lift = [0, 1, 1, 0][f];
  u.mouth = (['none', 'none', 'open', 'o'] as Mouth[])[f];
  u.ear = [-4, -8, 6, 10][f];
  u.whisk = [0, -4, 8, 6][f];
  u.tail = [0.5, 1, 2.6, 3.4][f];
  if (v === 'side') {
    u.lean = [-4, -9, 7, -5][f];
    u.look = 0.8;
    u.swing = { i: 1, at: ([[-9, -4.6], [-15, -10], [14, -6.4], [16, -15]] as Pt[])[f], front: true, big: 1.1 };
    u.paws = ([[[9, -20], [-4, -14]], [[11, -24], [-6, -18]], [[10, -15], [-7, -21]], [[12, -26], [-4, -26]]] as [Pt, Pt][])[f];
  } else {
    const m = v === 'front' ? 1 : -1;
    u.lean = m * [3, 6, -4, 2][f];
    const i = v === 'front' ? 0 : 1;
    const at = ([[-4.6, -5], [-4, -9], [-4.4, -7.4], [-3.6, -12.6]] as Pt[])[f];
    const toUs = v === 'front' ? f >= 2 : f < 2;
    u.swing = { i, at: [at[0] * m, at[1]], front: toUs, big: toUs ? 1.25 : 0.9 };
    const paws = ([[[-12, -18], [12, -18]], [[-13, -21], [13, -16]], [[-12, -14], [13, -21]], [[-13, -25], [13, -25]]] as [Pt, Pt][])[f];
    u.paws = v === 'front' ? paws : [[-paws[1][0], paws[1][1]], [-paws[0][0], paws[0][1]]];
  }
  return u;
}

/** Climbing (the ladder, the pipe, the leaf): seen from behind in every
 *  view, paws up in turn, the tail swinging from side to side. */
function sevenClimb(f: number): UpFrame {
  const u = up('back');
  u.sway = [1, 0.45, -1, -0.45][f];
  u.paws = ([[[-11, -37], [11, -28]], [[-11, -32], [11, -32]], [[-11, -28], [11, -37]], [[-11, -32], [11, -32]]] as [Pt, Pt][])[f];
  u.elbows = [[-16, -24], [16, -24]];
  u.feet = [
    { x: 0, lift: [0, 2.4, 5, 2.4][f] },
    { x: 0, lift: [5, 2.4, 0, 2.4][f] },
  ];
  u.b = [-1, -2.6, -1, -2.6][f];
  u.head.dy = -1.2;
  u.ear = [4, 0, -4, 0][f];
  u.lean = [-3, 0, 3, 0][f];
  return u;
}

/** Cheering, carried on the fans' paws: both paws up in a V (in front,
 *  out past his ears), mouth open, the tail curled, feet off the ground. */
function sevenCheer(v: View, f: number): UpFrame {
  const u = up(v);
  u.lift = [5, 7, 5, 7][f];
  u.curl = true;
  u.mouth = (['open', 'o', 'open', 'o'] as Mouth[])[f];
  u.eyes = f % 2 ? 'shut' : 'open';
  u.ear = [6, 12, 6, 12][f];
  u.whisk = [6, 10, 6, 10][f];
  u.head.tilt = [-4, 0, 4, 0][f];
  u.feet = [
    { x: -1, lift: 0 },
    { x: 1, lift: 0 },
  ];
  if (v === 'side') {
    u.paws = ([[[13, -41], [-3, -42]], [[14, -44], [-4, -45]], [[13, -41], [-3, -42]], [[14, -44], [-4, -45]]] as [Pt, Pt][])[f];
    u.elbows = [null, [-6, -28]];
  } else {
    u.paws = ([[[-19, -42], [19, -42]], [[-20, -46], [20, -46]], [[-18, -43], [20, -47]], [[-20, -47], [18, -43]]] as [Pt, Pt][])[f];
    u.elbows = [[-18, -27], [18, -27]];
  }
  return u;
}

/** One paw up, waving (S33: Seven waves, his shadow waves). */
function sevenWave(v: View, f: number): UpFrame {
  const u = up(v);
  u.mouth = f ? 'open' : 'smile';
  u.head.tilt = f ? 4 : -2;
  u.tail = f * 2;
  if (v === 'side') u.paws = [f ? [18, -40] : [14, -44], u.paws[1]];
  else if (v === 'front') u.paws = [u.paws[0], f ? [17, -37] : [13, -40]];
  else u.paws = [f ? [-17, -37] : [-13, -40], u.paws[1]];
  return u;
}

// ---- Number Seven -------------------------------------------------------------------------------

const SEVEN_POSES = {
  idle: { frames: 8, frameRate: 5 },
  walk: { frames: 4, frameRate: 14 },
  talk: { frames: 4, frameRate: 8 },
  peek: { frames: 6, frameRate: 3 },
  kick: { frames: 4, frameRate: 10 },
  climb: { frames: 4, frameRate: 10 },
  cheer: { frames: 4, frameRate: 8 },
  wave: { frames: 2, frameRate: 4 },
};

const PLAIN: Outfit = {};

function sevenDraw(v: View, pose: string, f: number): string {
  switch (pose) {
    case 'kick':
      return upFigure(v, sevenKick(v, f), PLAIN);
    case 'climb':
      return upFigure('back', sevenClimb(f), PLAIN);
    case 'cheer':
      return upFigure(v, sevenCheer(v, f), PLAIN);
    case 'wave':
      return upFigure(v, sevenWave(v, f), PLAIN);
    default:
      return mouseFigure(v, pose === 'walk' ? walkFrame(f) : pose === 'talk' ? talkFrame(f) : pose === 'peek' ? peekFrame(f) : idleFrame(f));
  }
}

function mouseSet(key: string, w: number, h: number, gy: number, k: number, lw: number, o: Outfit, poses: SvgActorAsset['poses'], draw: (v: View, pose: string, f: number) => string): SvgActorAsset {
  return {
    key,
    width: w,
    height: h,
    poses,
    draw: (variant, pose, f) => group(dressed(o, lw, () => draw(viewOf(variant), pose, f)), `translate(${w / 2} ${gy}) scale(${k})`),
  };
}

/** The scale of the Mouse Town sets (the mouse drawing ×2.7) and their ink
 *  lines, scaled back so they are about as bold as the big Peanut's. */
const BIG_K = K * 2.7;
const BIG_LW = 0.7;

/** Number Seven at Kit's scale (as the chapter-1 mouse, 64×34). */
export const SEVEN_ACTOR = mouseSet('seven', W, H, GY, K, 1, PLAIN, SEVEN_POSES, sevenDraw);
/** Number Seven in Mouse Town and under the bed (×2.7). */
export const SEVEN_BIG_ACTOR = mouseSet('seven-big', 172, 92, 86, BIG_K, BIG_LW, PLAIN, SEVEN_POSES, sevenDraw);
/** Room-only (`C4_PARTY_CAST`, chapter 4's rooms); the portrait strip shows a head of its own (`C4_PORTRAITS`). */
export const SEVEN_CAST: SvgActorAsset[] = [SEVEN_ACTOR, SEVEN_BIG_ACTOR];

// ---- the Mouse Town mice ------------------------------------------------------------------------

const GUARD: Outfit = { fur: { fur: '#7d8ca6', shade: '#5b6884', light: '#a2b2ca', belly: '#d3dbe6' }, thimble: true, spear: true };
const COACH: Outfit = { fur: { fur: '#d4a462', shade: '#ac7f40', light: '#ecc382', belly: '#f3e0b8' }, sock: true, whistle: true };
const KEEPER: Outfit = { fur: { fur: '#eee8de', shade: '#c7bcad', light: '#fffdf8', belly: '#fff8ee' }, gloves: true, cap: true };

/** The guard holds his matchstick at his side: in his right paw, so on the
 *  screen's right facing us, in front facing right, on the left from behind. */
function guardDraw(v: View, pose: string, f: number): string {
  const u = pose === 'talk' ? upTalk(v, f) : pose === 'walk' ? upWalk(v, f) : upIdle(v, f);
  if (pose !== 'talk') u.mouth = 'none';
  if (pose === 'idle') u.eyes = f === 6 ? 'blink' : f === 3 || f === 4 ? 'half' : 'open';
  const b = u.b;
  if (v === 'front') u.paws = [[-3.4, -12.9 + b], [13.4, -14 + b]];
  else if (v === 'side') u.paws = [[4.6, -13.4 + b], [17, -14 + b]];
  else u.paws = [[-13.4, -14 + b], [3.4, -12.9 + b]];
  if (v === 'side') u.elbows = [null, [10, -12 + b]];
  return upFigure(v, u, GUARD);
}

/** The coach: paws on his hips, a big voice (a wide mouth), the whistle. */
function coachDraw(v: View, pose: string, f: number): string {
  let u: UpFrame;
  const hips: [Pt, Pt] = v === 'side' ? [[-3, -9], [1.4, -8.6]] : [[-11.8, -9.4], [11.8, -9.4]];
  if (pose === 'walk') {
    u = upWalk(v, f);
    const a = Math.sin((f / 4) * Math.PI * 2);
    u.paws = v === 'side' ? [[3 - 4 * a, -11 + u.b], [5 + 4 * a, -11 + u.b]] : [[-10.4, -11 + 2 * a + u.b], [10.4, -11 - 2 * a + u.b]];
  } else if (pose === 'talk') {
    u = upTalk(v, f, true);
    const pt: Pt = f % 2 ? [13, -23] : [15, -28];
    u.paws = v === 'side' ? [hips[0], [pt[0] - 1, pt[1]]] : v === 'front' ? [hips[0], pt] : [[-pt[0], pt[1]], hips[1]];
    if (v === 'side') u.elbows = [[-6, -12], null];
  } else if (pose === 'whistle') {
    u = up(v);
    u.pipe = true;
    u.paws = [...hips] as [Pt, Pt];
    if (v === 'side') u.elbows = [[-6, -12], [-4.6, -12.4]];
    if (f === 0) {
      u.puff = 1;
      u.eyes = 'shut';
      u.ear = 8;
      u.head.dy = -1;
      u.mouth = 'none';
    } else {
      u.puff = 0.2;
      u.pfff = true;
      u.eyes = 'half';
      u.ear = -16;
      u.head.dy = 1;
      u.whisk = -8;
      u.mouth = 'none';
      u.b = 0.6;
    }
  } else {
    u = upIdle(v, f);
    u.paws = [...hips] as [Pt, Pt];
    if (v === 'side') u.elbows = [[-6, -12], [-4.6, -12.4]];
    u.head.tilt = [0, 0, -3, -3, 0, 0, 2, 0][f];
  }
  return upFigure(v, u, COACH);
}

/** Big Brian, the keeper: crouched a little, gloves up, bouncing; `jumpleft`
 *  dives to the screen's left from the front and from behind (in profile he
 *  dives the way he faces). */
function keeperDraw(v: View, pose: string, f: number): string {
  let u: UpFrame;
  const gloves = (b: number): [Pt, Pt] => (v === 'side' ? [[9, -18 + b], [12.6, -16 + b]] : [[-12.6, -17 + b], [12.6, -17 + b]]);
  if (pose === 'jumpleft') {
    u = up(v);
    const m = v === 'side' ? 1 : -1;
    if (f === 0) {
      u.b = 4;
      u.paws = v === 'side' ? [[8, -9], [11, -8]] : [[-9, -9], [9, -9]];
      u.lean = v === 'side' ? 6 : 0;
      u.look = v === 'side' ? 0.8 : -0.9;
      u.head.tilt = m * 6;
      u.mouth = 'none';
      u.ear = -6;
      u.feet = [
        { x: -1.6, lift: 0 },
        { x: 1.6, lift: 0 },
      ];
    } else if (f === 1) {
      u.spin = v === 'side' ? [58, 0, -10, 8, -12] : [-58, 0, -10, -14, -12];
      u.paws = v === 'side' ? [[12, -50], [7, -54]] : [[-7, -57], [7, -57]];
      u.armsBehind = true;
      u.mouth = 'o';
      u.ear = -14;
      u.whisk = -8;
      u.feet = [
        { x: -2, lift: 2 },
        { x: 2, lift: 1 },
      ];
    } else {
      u.spin = v === 'side' ? [84, 0, 0, 0, -15.6] : [-84, 0, 0, -10, -14.6];
      // Lying on his side, both gloves up (towards the figure's upper side);
      // in profile his head turns up off the ground, the snout clear of it.
      u.paws = v === 'side' ? [[-23, -27], [-18, -12]] : v === 'front' ? [[18, -12], [23, -27]] : [[23, -27], [18, -12]];
      if (v === 'side') u.head.tilt = -38;
      u.mouth = 'smile';
      u.eyes = 'shut';
      u.ear = 4;
      const st = { fill: '#efe6d6', stroke: INK, sw: 1 * LW };
      u.extra = [[-2, -2.8, 2.6], [3.4, -2.4, 2], [-38, -2.6, 2.2]].map(([x, y, r]) => circle(m * -x, y, r, st)).join('');
    }
  } else if (pose === 'talk') {
    u = upTalk(v, f);
    u.b = 1.4;
    u.paws = ([gloves(1.4), v === 'side' ? [[7, -24], [10, -22]] : [[-6, -21], [6, -21]], gloves(1.4), v === 'side' ? [[9, -20], [14, -24]] : [[-12.6, -17], [15, -24]]] as [Pt, Pt][])[f];
  } else if (pose === 'walk') {
    u = upWalk(v, f);
    u.b += 1.2;
    u.paws = gloves(u.b);
  } else {
    u = upIdle(v, f);
    u.b = 1.4 + [0, 0.6, 1.2, 0.6, 0, 0.6, 1.2, 0.6][f];
    u.paws = gloves(u.b);
  }
  return upFigure(v, u, KEEPER);
}

const MOUSETOWN_POSES = {
  idle: { frames: 8, frameRate: 5 },
  walk: { frames: 4, frameRate: 10 },
  talk: { frames: 4, frameRate: 8 },
};

/** The Mouse Town guard (grey-blue, thimble, matchstick). */
export const MOUSE_GUARD = mouseSet('mouse-guard', 172, 104, 98, BIG_K, BIG_LW, GUARD, MOUSETOWN_POSES, guardDraw);
/** The coach (sandy, a blue-sock tracksuit, the bead whistle). */
export const MOUSE_COACH = mouseSet('mouse-coach', 172, 96, 90, BIG_K, BIG_LW, COACH, { ...MOUSETOWN_POSES, whistle: { frames: 2, frameRate: 4 } }, coachDraw);
/** Big Brian, the keeper: the smallest (the mouse ×2.3), pompom gloves, cap
 *  on backwards. */
export const MOUSE_KEEPER = mouseSet('mouse-keeper', 150, 84, 78, K * 2.3, 0.82, KEEPER, { ...MOUSETOWN_POSES, jumpleft: { frames: 3, frameRate: 8 } }, keeperDraw);
/** Room-only: Mouse Town. */
export const MOUSETOWN_CAST: SvgActorAsset[] = [MOUSE_GUARD, MOUSE_COACH, MOUSE_KEEPER];
